"""Zero-dependency HTTP + SQLite + ASGI server for the TrafficSense Python AI backend."""

from __future__ import annotations

import argparse
import json
import mimetypes
import os
import platform
import re
import sqlite3
import threading
import time
import urllib.parse
import uuid
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from .fai import ALGORITHMS, dispatch_ai

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / 'public'
DEFAULT_DB = ROOT / 'backend' / 'traffic.db'
DATASET = 'TomTom Traffic Index 2025 • City v2'

MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.json': 'application/json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.png': 'image/png',
}


def load_profiles() -> dict[str, Any]:
    """Load city profiles directly from public/profiles.js to avoid duplication."""
    src = (PUBLIC_DIR / 'profiles.js').read_text(encoding='utf-8')
    match = re.search(r'export const profiles=(\{.*?\n\})', src, re.S)
    if not match:
        return {}
    return json.loads(match.group(1))


PROFILES = load_profiles()


class AppStore:
    """Thread-safe SQLite store mirroring the D1 schema for local Python runs."""

    def __init__(self, db_path: str | Path = ':memory:') -> None:
        self.db_path = str(db_path)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        with self._lock:
            self._conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS city_profiles (
                  city TEXT PRIMARY KEY NOT NULL,
                  dataset TEXT NOT NULL,
                  record TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS weather_readings (
                  city TEXT NOT NULL,
                  measured INTEGER NOT NULL,
                  rainfall REAL NOT NULL,
                  temperature REAL NOT NULL,
                  PRIMARY KEY(city, measured)
                );
                CREATE TABLE IF NOT EXISTS scenario_runs (
                  id TEXT PRIMARY KEY NOT NULL,
                  city TEXT NOT NULL,
                  created INTEGER NOT NULL,
                  scenario TEXT NOT NULL,
                  seed INTEGER NOT NULL,
                  stopped REAL NOT NULL,
                  processed INTEGER NOT NULL,
                  avg_wait REAL NOT NULL
                );
                """
            )
            self._conn.commit()

    def get_city(self, city: str) -> dict[str, Any]:
        profile = PROFILES[city]
        with self._lock:
            row = self._conn.execute(
                'SELECT dataset, record FROM city_profiles WHERE city=?', (city,)
            ).fetchone()
            if not row or row['dataset'] != DATASET:
                self._conn.execute(
                    'INSERT OR REPLACE INTO city_profiles(city, dataset, record) VALUES (?, ?, ?)',
                    (city, DATASET, json.dumps(profile)),
                )
                self._conn.commit()
                stored = profile
            else:
                stored = json.loads(row['record'])
            runs = [
                dict(r)
                for r in self._conn.execute(
                    'SELECT * FROM scenario_runs WHERE city=? ORDER BY created DESC LIMIT 12',
                    (city,),
                ).fetchall()
            ]
        return {'profile': stored, 'runs': runs, 'dataset': DATASET}

    def save_run(self, city: str, data: dict[str, Any]) -> None:
        now = int(time.time())
        with self._lock:
            self._conn.execute(
                'INSERT INTO scenario_runs (id, city, created, scenario, seed, stopped, processed, avg_wait) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                (
                    str(uuid.uuid4()), city, now, data['scenario'], int(data['seed']),
                    float(data['stopped']), int(data['processed']), float(data['avg_wait']),
                ),
            )
            self._conn.execute(
                'DELETE FROM scenario_runs WHERE id IN (SELECT id FROM scenario_runs WHERE city=? ORDER BY created DESC LIMIT -1 OFFSET 100)',
                (city,),
            )
            self._conn.commit()

    def get_weather(self, city: str) -> dict[str, Any]:
        with self._lock:
            rows = [
                dict(r)
                for r in self._conn.execute(
                    'SELECT measured, rainfall, temperature FROM weather_readings WHERE city=? ORDER BY measured DESC LIMIT 12',
                    (city,),
                ).fetchall()
            ]
        return {'current': rows[0] if rows else None, 'history': rows}

    def close(self) -> None:
        with self._lock:
            self._conn.close()


def _json_response(payload: Any, status: int = 200) -> tuple[int, dict[str, str], bytes]:
    body = json.dumps(payload, allow_nan=False).encode('utf-8')
    headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
    }
    return status, headers, body


def _parse_json(body: bytes) -> dict[str, Any] | None:
    if not body:
        return {}
    try:
        data = json.loads(body.decode('utf-8'))
        return data if isinstance(data, dict) else None
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None


def _static_asset(path: str, method: str) -> tuple[int, dict[str, str], bytes]:
    rel = 'index.html' if path in ('', '/') else path.lstrip('/')
    try:
        target = (PUBLIC_DIR / rel).resolve()
        target.relative_to(PUBLIC_DIR.resolve())
    except (ValueError, OSError):
        return 404, {'Content-Type': 'text/plain; charset=utf-8'}, b'Not found'
    if not target.is_file():
        return 404, {'Content-Type': 'text/plain; charset=utf-8'}, b'Not found'
    ctype = MIME_TYPES.get(target.suffix.lower()) or mimetypes.guess_type(str(target))[0] or 'application/octet-stream'
    headers = {
        'Content-Type': ctype,
        'Cache-Control': 'private, max-age=0, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
    }
    return 200, headers, b'' if method == 'HEAD' else target.read_bytes()


def handle_request(
    method: str,
    raw_path: str,
    body: bytes = b'',
    headers: dict[str, str] | None = None,
    store: AppStore | None = None,
) -> tuple[int, dict[str, str], bytes]:
    """Unified request dispatcher shared by stdlib HTTP server, ASGI, and tests."""
    parsed = urllib.parse.urlsplit(raw_path)
    path = parsed.path
    query = urllib.parse.parse_qs(parsed.query)
    req_headers = {k.lower(): v for k, v in (headers or {}).items()}

    if not path.startswith('/api/'):
        if method not in ('GET', 'HEAD'):
            return _json_response({'error': 'Method not allowed'}, 405)
        return _static_asset(path, method)

    if method == 'OPTIONS' and (path == '/api/health' or path.startswith('/api/ai/')):
        return 204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
        }, b''

    if method == 'GET' and path == '/api/health':
        status, hdrs, out = _json_response({
            'ok': True,
            'runtime': 'python',
            'version': platform.python_version(),
            'backend': 'fai-python',
            'algorithms': ALGORITHMS,
            'endpoints': [
                'search', 'plan', 'advise', 'schedule', 'infer',
                'knowledge', 'predict', 'tree', 'minimax', 'mcts', 'qlearn', 'concepts',
            ],
        })
        return status, {**hdrs, 'Access-Control-Allow-Origin': '*'}, out

    if method == 'GET' and path == '/api/ai/concepts':
        status, hdrs, out = _json_response(dispatch_ai('concepts'))
        return status, {**hdrs, 'Access-Control-Allow-Origin': '*'}, out

    if path.startswith('/api/ai/'):
        if method != 'POST':
            return _json_response({'error': 'Use POST for AI computation endpoints'}, 405)
        op = path[len('/api/ai/'):].strip('/')
        if len(body) > 1_048_576:
            return _json_response({'error': 'Payload too large'}, 413)
        payload = _parse_json(body)
        if payload is None:
            return _json_response({'error': 'Invalid JSON payload'}, 400)
        try:
            result = dispatch_ai(op, payload)
        except KeyError as exc:
            if exc.args and str(exc.args[0]).startswith('Unknown AI operation'):
                return _json_response({'error': 'Unknown AI operation'}, 404)
            return _json_response({'error': f'Invalid AI input: {exc}'}, 400)
        except (TypeError, ValueError, IndexError) as exc:
            return _json_response({'error': f'Invalid AI input: {exc}'}, 400)
        status, hdrs, out = _json_response(result)
        return status, {**hdrs, 'Access-Control-Allow-Origin': '*'}, out

    city = (query.get('city') or [''])[0]
    if city not in PROFILES:
        return _json_response({'error': 'Unknown city'}, 400)

    db = store or _default_store()
    if method == 'GET' and path == '/api/city':
        return _json_response(db.get_city(city))
    if method == 'GET' and path == '/api/weather':
        return _json_response(db.get_weather(city))
    if method == 'POST' and path == '/api/runs':
        if 'application/json' not in req_headers.get('content-type', '') or req_headers.get('sec-fetch-site') == 'cross-site':
            return _json_response({'error': 'Invalid submission'}, 400)
        data = _parse_json(body)
        if (
            not data
            or data.get('scenario') not in ('daily', 'rain', 'peak')
            or not all(isinstance(data.get(k), (int, float)) and not isinstance(data.get(k), bool) and 0 <= data[k] <= 1_000_000 for k in ('seed', 'stopped', 'processed', 'avg_wait'))
            or data['stopped'] > 100
            or not isinstance(data['processed'], int)
            or not isinstance(data['seed'], int)
        ):
            return _json_response({'error': 'Invalid simulation result'}, 400)
        db.save_run(city, data)
        return _json_response({'saved': True}, 201)

    return _json_response({'error': 'Not found'}, 404)


_STORE_SINGLETON: AppStore | None = None


def _default_store() -> AppStore:
    global _STORE_SINGLETON
    if _STORE_SINGLETON is None:
        _STORE_SINGLETON = AppStore(os.environ.get('TRAFFICSENSE_DB') or DEFAULT_DB)
    return _STORE_SINGLETON


def make_handler(store: AppStore) -> type[BaseHTTPRequestHandler]:
    """Create a request handler bound to the given AppStore instance."""

    class Handler(BaseHTTPRequestHandler):
        def _serve(self) -> None:
            length = int(self.headers.get('Content-Length') or 0)
            body = self.rfile.read(max(0, min(length, 1_048_577))) if length > 0 else b''
            status, hdrs, out = handle_request(self.command, self.path, body, dict(self.headers), store)
            self.send_response(status)
            for k, v in hdrs.items():
                self.send_header(k, v)
            self.send_header('Content-Length', str(len(out)))
            self.end_headers()
            if self.command != 'HEAD' and out:
                self.wfile.write(out)

        def do_GET(self) -> None:
            self._serve()

        def do_HEAD(self) -> None:
            self._serve()

        def do_POST(self) -> None:
            self._serve()

        def do_OPTIONS(self) -> None:
            self._serve()

        def log_message(self, format: str, *args: Any) -> None:
            return

    return Handler


def start_server(host: str = '127.0.0.1', port: int = 8080, db_path: str | Path | None = None) -> tuple[ThreadingHTTPServer, AppStore]:
    """Start the local Python server and return (server, store)."""
    store = AppStore(db_path or os.environ.get('TRAFFICSENSE_DB') or DEFAULT_DB)
    httpd = ThreadingHTTPServer((host, port), make_handler(store))
    return httpd, store


async def app(scope: dict[str, Any], receive: Any, send: Any) -> None:
    """Zero-dependency ASGI 3.0 entrypoint compatible with uvicorn/hypercorn."""
    if scope['type'] != 'http':
        return
    chunks: list[bytes] = []
    more = True
    while more:
        msg = await receive()
        chunks.append(msg.get('body', b''))
        more = bool(msg.get('more_body', False))
    raw_path = scope.get('path', '/')
    qs = scope.get('query_string', b'')
    if qs:
        raw_path += '?' + qs.decode('latin-1')
    hdrs = {k.decode('latin-1'): v.decode('latin-1') for k, v in scope.get('headers', [])}
    status, res_hdrs, body = handle_request(scope['method'], raw_path, b''.join(chunks), hdrs, _default_store())
    await send({
        'type': 'http.response.start',
        'status': status,
        'headers': [(k.lower().encode('latin-1'), v.encode('latin-1')) for k, v in res_hdrs.items()],
    })
    await send({'type': 'http.response.body', 'body': body})


def create_fastapi_app() -> Any:
    """Build an optional FastAPI instance backed by handle_request when fastapi is installed."""
    from fastapi import FastAPI, Request
    from fastapi.responses import Response

    api_app = FastAPI(title='TrafficSense AI — Python FAI Backend')

    @api_app.api_route('/{full_path:path}', methods=['GET', 'HEAD', 'POST'])
    async def route_all(request: Request, full_path: str = '') -> Response:
        raw = '/' + full_path
        if request.url.query:
            raw += '?' + request.url.query
        body = await request.body()
        status, hdrs, out = handle_request(request.method, raw, body, dict(request.headers), _default_store())
        return Response(content=out, status_code=status, headers=hdrs)

    return api_app


def main() -> None:
    parser = argparse.ArgumentParser(description='TrafficSense AI Python Fundamentals of AI server')
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=int(os.environ.get('PORT', 8080)))
    parser.add_argument('--db', default=str(DEFAULT_DB))
    args = parser.parse_args()
    httpd, store = start_server(args.host, args.port, args.db)
    print(f'TrafficSense AI Python FAI backend running on http://{args.host}:{httpd.server_address[1]} (Python {platform.python_version()})', flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
        store.close()


if __name__ == '__main__':
    main()
