"""Unit, parity, HTTP, SQLite, and ASGI tests for the Python Fundamentals of AI backend."""

from __future__ import annotations

import asyncio
import http.client
import json
import threading
import unittest

import backend.server as server_mod

from backend.fai import (
    ALGORITHMS,
    classify,
    default_graph,
    dispatch_ai,
    edge_key,
    fit_tree,
    infer,
    lcg_rng,
    mcts,
    minimax_game,
    plan,
    predict,
    recommend_best_route,
    schedule,
    search,
    train_episode,
)
from backend.server import AppStore, app as asgi_app, handle_request, start_server


class FundamentalsOfAITests(unittest.TestCase):
    def test_searches_and_astar_optimality(self) -> None:
        g = default_graph()
        for alg_id in range(len(ALGORITHMS)):
            res = search(g, 0, 11, alg_id, limit=6, width=3)
            self.assertEqual(res['p'][-1], 11, ALGORITHMS[alg_id])
        self.assertEqual(search(g, 0, 11, 3, limit=4)['p'], [])

        rng = lcg_rng(123)
        for _ in range(40):
            for edge in g.values():
                edge['load'] = 100.0 * rng()
                edge['blocked'] = rng() < 0.22
            astar = search(g, 0, 11, 6)
            ucs = search(g, 0, 11, 2)
            self.assertAlmostEqual(astar['c'], ucs['c'], places=7)
            for idx in range(1, len(astar['p'])):
                self.assertFalse(g[edge_key(astar['p'][idx - 1], astar['p'][idx])]['blocked'])

    def test_route_advisor_follows_selected_algorithm(self) -> None:
        g = default_graph()
        baseline = search(g, 0, 11, 6, 12, 2, 'Clear')['p']
        bottleneck = edge_key(baseline[0], baseline[1])
        g[bottleneck]['extra'] = 100.0

        rec_astar = recommend_best_route(g, 0, 11, baseline, 'Clear', 6, 6, 2)
        self.assertIsNotNone(rec_astar)
        assert rec_astar is not None
        self.assertFalse(rec_astar['matchesSelected'])
        self.assertGreater(rec_astar['saving'], 0)

        bfs = recommend_best_route(default_graph(), 0, 11, None, 'Clear', 0, 6, 2)
        assert bfs is not None
        self.assertEqual(bfs['alg'], 0)
        self.assertEqual(bfs['algName'], 'Breadth-first')
        self.assertEqual(bfs['bestPath'], search(default_graph(), 0, 11, 0, 6, 2, 'Clear')['p'])

        dls = recommend_best_route(default_graph(), 0, 11, None, 'Clear', 3, 3, 2)
        assert dls is not None
        self.assertEqual(dls['bestPath'], [])
        self.assertGreaterEqual(len(dls['optimal']['p']), 4)

    def test_csp_logic_bayes_tree_games_and_rl(self) -> None:
        csp = schedule([8, 4], [8, 24])
        self.assertEqual(len(csp['values']), 2)
        self.assertLessEqual(sum(csp['values']), 34)

        cyc = infer(['Emergency'], 'A', [('A', 'B'), ('B', 'A'), ('Emergency', 'A')])
        self.assertTrue(cyc['ok'])
        self.assertIn('A', cyc['facts'])

        bayes = predict([1, 1, 0, 0, 0, 1])
        self.assertAlmostEqual(sum(bayes['p']), 1.0, places=9)
        self.assertIn(bayes['choice'], (0, 1, 2))

        rows = [
            {'x': [1, 0], 'y': 0},
            {'x': [2, 0], 'y': 0},
            {'x': [8, 1], 'y': 1},
            {'x': [9, 1], 'y': 1},
        ]
        cart = fit_tree(rows, 3)
        self.assertEqual(classify(cart['root'], [1, 0]), 0)
        self.assertEqual(classify(cart['root'], [9, 1]), 1)

        leaves = [3, 5, 6, 9, 1, 2, 0, 4]
        mm = minimax_game(leaves, False)
        ab = minimax_game(leaves, True)
        self.assertEqual(mm['result'], ab['result'])
        self.assertLessEqual(ab['visited'], mm['visited'])

        rollouts = mcts(leaves, 25, 42)
        self.assertEqual(len(rollouts), 25)
        self.assertEqual(rollouts[-1]['counts'][0], 25)

        rl = train_episode({}, {}, 190)
        self.assertEqual(len(rl['trace']), 20)
        self.assertGreater(len(rl['Q']), 0)
        planned = plan(default_graph(), 0, 11)
        self.assertEqual(len(planned['actions']), len(planned['p']) * 2)

    def test_dispatcher_validation(self) -> None:
        for op in ('search', 'plan', 'advise', 'schedule', 'infer', 'knowledge', 'predict', 'tree', 'minimax', 'mcts', 'qlearn', 'concepts'):
            out = dispatch_ai(op, {})
            self.assertTrue(out['ok'])
            self.assertEqual(out['backend'], 'python')
        with self.assertRaises(KeyError):
            dispatch_ai('nonexistent', {})


class ServerAndAsgiTests(unittest.TestCase):
    def test_live_http_endpoints_and_sqlite_store(self) -> None:
        httpd, store = start_server('127.0.0.1', 0, ':memory:')
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()

        def req(method: str, path: str, body: dict | None = None) -> tuple[int, bytes]:
            conn = http.client.HTTPConnection('127.0.0.1', port, timeout=3)
            try:
                raw = json.dumps(body).encode('utf-8') if body is not None else b''
                hdrs = {'Content-Type': 'application/json'} if body is not None else {}
                conn.request(method, path, body=raw, headers=hdrs)
                res = conn.getresponse()
                return res.status, res.read()
            finally:
                conn.close()

        try:
            st, raw = req('GET', '/api/health')
            self.assertEqual(st, 200)
            health = json.loads(raw.decode('utf-8'))
            self.assertTrue(health['ok'])
            self.assertEqual(health['runtime'], 'python')
            self.assertEqual(len(health['algorithms']), 9)

            st, raw = req('GET', '/index.html')
            self.assertEqual(st, 200)
            self.assertIn('TrafficSense AI', raw.decode('utf-8'))

            st, raw = req('POST', '/api/ai/advise', {'from': 0, 'to': 11, 'alg': 0})
            self.assertEqual(st, 200)
            advised = json.loads(raw.decode('utf-8'))
            self.assertTrue(advised['ok'])
            self.assertEqual(advised['algName'], 'Breadth-first')
            self.assertEqual(advised['bestPath'][-1], 11)

            st, _ = req('POST', '/api/runs?city=hyderabad', {'scenario': 'daily', 'seed': 42, 'stopped': 12.5, 'processed': 88, 'avg_wait': 19.2})
            self.assertEqual(st, 201)

            st, raw = req('GET', '/api/city?city=hyderabad')
            self.assertEqual(st, 200)
            city_data = json.loads(raw.decode('utf-8'))
            self.assertEqual(city_data['profile']['name'], 'Hyderabad')
            self.assertEqual(len(city_data['runs']), 1)

            status, _, _ = handle_request('GET', '/../backend/server.py', store=store)
            self.assertEqual(status, 404)
            bad_ai, _, _ = handle_request('POST', '/api/ai/unknown', b'{}', store=store)
            self.assertEqual(bad_ai, 404)
        finally:
            httpd.shutdown()
            httpd.server_close()
            store.close()

    def test_asgi_callable(self) -> None:
        mem_store = AppStore(':memory:')
        prev_singleton = server_mod._STORE_SINGLETON
        server_mod._STORE_SINGLETON = mem_store

        async def run_asgi() -> tuple[int, dict[str, str], bytes]:
            sent: list[dict] = []
            payload = json.dumps({'facts': ['Dense', 'Emergency'], 'goal': 'Priority'}).encode('utf-8')
            events = iter([{'type': 'http.request', 'body': payload, 'more_body': False}])

            async def receive() -> dict:
                return next(events)

            async def send(msg: dict) -> None:
                sent.append(msg)

            scope = {'type': 'http', 'method': 'POST', 'path': '/api/ai/infer', 'query_string': b'', 'headers': []}
            await asgi_app(scope, receive, send)
            return sent[0]['status'], {k.decode(): v.decode() for k, v in sent[0]['headers']}, sent[1]['body']

        try:
            status, _, body = asyncio.run(run_asgi())
            self.assertEqual(status, 200)
            parsed = json.loads(body.decode('utf-8'))
            self.assertTrue(parsed['ok'])
        finally:
            server_mod._STORE_SINGLETON = prev_singleton
            mem_store.close()


if __name__ == '__main__':
    unittest.main()
