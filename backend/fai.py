"""Fundamentals of AI (FAI) algorithms for TrafficSense AI."""

from __future__ import annotations

import copy
import math
import time
from dataclasses import dataclass, field
from typing import Any, Callable

POINTS = [
    [71, 108], [253, 62], [458, 89], [680, 49],
    [107, 250], [290, 201], [486, 231], [701, 184],
    [153, 395], [335, 341], [513, 377], [744, 319],
]
IDS = list(range(len(POINTS)))
AXES = ['N–S', 'E–W']
VEHICLE_SIZES = [4, 2.3, 9, 7, 5, 8, 4]
ALGORITHMS = [
    'Breadth-first',
    'Depth-first',
    'Uniform cost',
    'Depth-limited',
    'Iterative deepening',
    'Greedy best-first',
    'A*',
    'Hill climbing',
    'Beam search',
]
RULES = [
    ('Dense', 'Priority'),
    ('Overdue', 'Priority'),
    ('Emergency', 'Preempt'),
    ('Preempt', 'Priority'),
    ('Blocked', 'Exclude'),
    ('Conflict', 'Hold'),
]
INPUT_NAMES = [
    'Density', 'Weather', 'Period', 'Collision', 'Closure', 'Previous congestion'
]
CLASSES = ['Low', 'Moderate', 'High']
AGENT_INFO = [
    ('Vehicle Detection', 'Simple reflex', 'Scan lanes and classify vehicles', 'ScanLine', 'cyan'),
    ('Route Search', 'Goal-based', 'Explore connected roads', 'Network', 'blue'),
    ('Route Optimization', 'Utility-based', 'Minimize travel time', 'Route', 'purple'),
    ('Signal Scheduling', 'Utility-based', 'Allocate safe green intervals', 'TrafficCone', 'green'),
    ('Logical Reasoning', 'Rule-based', 'Infer priorities and restrictions', 'BrainCircuit', 'amber'),
    ('Traffic Knowledge', 'Knowledge-based', 'Link roads, signals and vehicles', 'Database', 'blue'),
    ('Emergency Planning', 'Goal-based planning', 'Coordinate green corridors', 'Siren', 'red'),
    ('Congestion Prediction', 'Probabilistic', 'Forecast congestion risk', 'ChartNoAxesCombined', 'cyan'),
    ('Adaptive Learning', 'Learning', 'Estimate action values', 'GraduationCap', 'purple'),
    ('Route Advisor', 'Utility-based', 'Suggest best route from initial to final path', 'Navigation', 'green'),
]
DEFAULTS: dict[str, Any] = {
    'seed': 42,
    'rates': [12, 15, 11, 13],
    'weather': 'Clear',
    'mode': 'Adaptive',
    'speed': 1,
    'min': 6,
    'max': 28,
    'fixed': 16,
    'wait': 40,
    'priority': 2,
    'alpha': 0.2,
    'gamma': 0.92,
    'epsilon': 0.18,
    'episodes': 50,
    'limit': 6,
    'width': 2,
}


def clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


def lcg_rng(seed: int) -> Callable[[], float]:
    """Return a deterministic 32-bit LCG pseudo-random generator matching JS AI engine."""
    state = int(seed) & 0xFFFFFFFF

    def next_float() -> float:
        nonlocal state
        state = (1664525 * state + 1013904223) & 0xFFFFFFFF
        return state / 4294967296.0

    return next_float


def junction_label(i: int) -> str:
    return f'J{i + 1:02d}'


def edge_key(i: int, j: int) -> str:
    return f'{min(i, j)}-{max(i, j)}'


def neighbor(i: int, d: int) -> int:
    return (i - 4 if i >= 4 else -1, i + 1 if i % 4 < 3 else -1, i + 4 if i < 8 else -1, i - 1 if i % 4 else -1)[d]


def direction(i: int, j: int) -> int | None:
    for d in range(4):
        if neighbor(i, d) == j:
            return d
    return None


def default_graph() -> dict[str, dict[str, Any]]:
    """Build the default 12-junction, 17-road road graph."""
    g: dict[str, dict[str, Any]] = {}
    for i in IDS:
        for d in (1, 2):
            j = neighbor(i, d)
            if j < 0:
                continue
            length = round(math.hypot(POINTS[i][0] - POINTS[j][0], POINTS[i][1] - POINTS[j][1]) * 1.2)
            g[edge_key(i, j)] = {
                'i': i, 'j': j, 'length': length,
                'load': 0.0, 'extra': 0.0, 'blocked': False, 'accident': False,
            }
    return g


def normalize_graph(raw: dict[str, Any] | None) -> dict[str, dict[str, Any]]:
    """Merge optional client road overrides onto a fresh default graph."""
    g = default_graph()
    if not isinstance(raw, dict):
        return g
    for k, edge in g.items():
        ov = raw.get(k)
        if not isinstance(ov, dict):
            continue
        for fld in ('length', 'load', 'extra'):
            if fld in ov and isinstance(ov[fld], (int, float)) and math.isfinite(ov[fld]):
                edge[fld] = float(ov[fld])
        for fld in ('blocked', 'accident'):
            if fld in ov:
                edge[fld] = bool(ov[fld])
    return g


def is_blocked(edge: dict[str, Any] | None) -> bool:
    return bool(edge and (edge.get('blocked') or edge.get('accident')))


def edge_load(edge: dict[str, Any]) -> float:
    return clamp(float(edge.get('load', 0.0)) + float(edge.get('extra', 0.0)), 0.0, 100.0)


def edge_cost(edge: dict[str, Any], weather: str = 'Clear') -> float:
    factor = 1.0 if weather == 'Clear' else 1.45
    return float(edge['length']) / 12.0 * (1.0 + edge_load(edge) / 52.0) * factor


def _json_num(val: float) -> float | None:
    return val if math.isfinite(val) else None


def search(
    g: dict[str, dict[str, Any]],
    start: int,
    end: int,
    alg: int = 6,
    limit: int = 5,
    width: int = 2,
    weather: str = 'Clear',
) -> dict[str, Any]:
    """Run one of nine uninformed or informed graph searches from start to end."""
    t0 = time.perf_counter()
    trace: list[dict[str, Any]] = []
    edges = list(g.values())
    min_cost = min((edge_cost(e, weather) for e in edges), default=1.0)

    def h(node: int) -> float:
        return (abs(node % 4 - end % 4) + abs((node >> 2) - (end >> 2))) * min_cost

    def score(item: dict[str, Any]) -> float:
        if alg == 2:
            return item['c']
        if alg == 6:
            return item['c'] + h(item['i'])
        return h(item['i'])

    def visit(depth: float) -> dict[str, Any] | None:
        frontier: list[dict[str, Any]] = [{'i': start, 'p': [start], 'c': 0.0, 'l': 0.0}]
        seen: dict[int, float] = {}
        next_level: list[dict[str, Any]] = []

        while frontier:
            if alg in (2, 5, 6, 7):
                frontier.sort(key=score)
            cur = frontier.pop(0)
            i, p, c, total_len = cur['i'], cur['p'], cur['c'], cur['l']
            metric = float(len(p)) if alg in (3, 4) else c
            if alg != 1 and i in seen and seen[i] <= metric:
                continue
            if alg == 1 and i in seen:
                continue
            seen[i] = metric

            children: list[dict[str, Any]] = []
            if i != end and len(p) <= depth:
                for e in edges:
                    if is_blocked(e) or (e['i'] != i and e['j'] != i):
                        continue
                    nxt = e['j'] if e['i'] == i else e['i']
                    if nxt in p:
                        continue
                    nc = c + edge_cost(e, weather)
                    if nxt in seen:
                        prev = seen[nxt]
                        if (prev <= len(p) + 1) if alg in (3, 4) else (prev <= nc):
                            continue
                    children.append({'i': nxt, 'p': [*p, nxt], 'c': nc, 'l': total_len + float(e['length'])})

            if alg in (1, 3, 4):
                frontier = [*children, *frontier]
            elif alg == 7:
                cur_h = h(i)
                better = sorted((x for x in children if h(x['i']) < cur_h), key=score)
                frontier = better[:1]
            elif alg == 8:
                next_level.extend(children)
                if not frontier:
                    dedup: list[dict[str, Any]] = []
                    visited_beam: set[int] = set()
                    for cand in sorted(next_level, key=score):
                        if cand['i'] not in visited_beam:
                            visited_beam.add(cand['i'])
                            dedup.append(cand)
                    frontier = dedup[:max(1, int(width))]
                    next_level = []
            else:
                frontier.extend(children)

            seen_front: list[int] = []
            for x in (*frontier, *next_level):
                if x['i'] not in seen_front:
                    seen_front.append(x['i'])
            trace.append({
                'i': i, 'p': p, 'c': c,
                'depth': None if math.isinf(depth) else depth,
                'frontier': seen_front,
            })
            if i == end:
                return cur
        return None

    result = None
    if alg == 4:
        for d in range(int(limit) + 1):
            result = visit(d)
            if result is not None:
                break
    else:
        result = visit(int(limit) if alg == 3 else math.inf)

    ms = (time.perf_counter() - t0) * 1000.0
    base = {'p': result['p'], 'l': result['l'], 'c': result['c']} if result else {'p': [], 'l': 0, 'c': 0}
    return {'alg': alg, **base, 'trace': trace, 'ms': ms}


def plan(g: dict[str, dict[str, Any]], start: int, end: int, weather: str = 'Clear') -> dict[str, Any]:
    """Generate a state-space plan of signal reservations along the optimal open path."""
    route = search(g, start, end, 6, 12, 2, weather)
    actions: list[dict[str, Any]] = []
    path = route['p']
    for k, node_id in enumerate(path):
        actions.append({
            'i': node_id,
            'pre': 'Approach detected',
            'action': f'Request priority at {junction_label(node_id)}',
            'effect': 'Reserve phase after clearance',
        })
        actions.append({
            'i': node_id,
            'pre': 'Green granted and exit free',
            'action': f'Arrive at {junction_label(node_id)}' if k == len(path) - 1 else f'Proceed to {junction_label(path[k + 1])}',
            'effect': f'Release {junction_label(node_id)} to normal control',
        })
    route['actions'] = actions
    return route


def path_summary(g: dict[str, dict[str, Any]], path: list[int] | None, weather: str = 'Clear') -> dict[str, Any]:
    """Compute weighted travel cost, length, closure flag, and slow edges along a path."""
    if not path:
        return {'cost': math.inf, 'dist': 0.0, 'blocked': True, 'hot': []}
    total, dist, closed, hot = 0.0, 0.0, False, []
    for idx in range(1, len(path)):
        e = g.get(edge_key(path[idx - 1], path[idx]))
        if not e or is_blocked(e):
            closed = True
            if e:
                hot.append(e)
            continue
        if edge_load(e) >= 60:
            hot.append(e)
        total += edge_cost(e, weather)
        dist += float(e['length'])
    return {'cost': math.inf if closed else total, 'dist': dist, 'blocked': closed, 'hot': hot}


def recommend_best_route(
    g: dict[str, dict[str, Any]],
    from_node: int,
    to_node: int,
    selected_path: list[int] | None = None,
    weather: str = 'Clear',
    alg: int = 6,
    limit: int = 12,
    width: int = 2,
) -> dict[str, Any] | None:
    """Compare selected/initial path against the selected Search algorithm and A* optimal."""
    if from_node == to_node:
        return None
    suggested = search(g, from_node, to_node, alg, limit, width, weather)
    optimal = suggested if alg == 6 else search(g, from_node, to_node, 6, 12, 2, weather)
    baseline = {
        k: {**e, 'load': 0.0, 'extra': 0.0, 'blocked': False, 'accident': False}
        for k, e in g.items()
    }
    valid_selected = bool(selected_path and len(selected_path) >= 2 and selected_path[0] == from_node and selected_path[-1] == to_node)
    initial_path = selected_path if valid_selected else search(baseline, from_node, to_node, alg, limit, width, weather)['p']
    if not initial_path:
        initial_path = search(baseline, from_node, to_node, 6, 12, 2, weather)['p']

    initial = path_summary(g, initial_path, weather)
    matches = bool(suggested['p'] and suggested['p'] == initial_path)
    best_cost = suggested['c'] if suggested['p'] else math.inf
    if not suggested['p']:
        saving = 0.0
    elif initial['blocked']:
        saving = math.inf
    else:
        saving = initial['cost'] - suggested['c']

    next_best = None
    if len(suggested['p']) > 1:
        candidates = []
        for idx in range(1, len(suggested['p'])):
            k = edge_key(suggested['p'][idx - 1], suggested['p'][idx])
            alt_g = {**g, k: {**g[k], 'blocked': True}}
            alt = search(alt_g, from_node, to_node, alg, limit, width, weather)
            if alt['p']:
                candidates.append(alt)
        candidates.sort(key=lambda r: r['c'])
        if candidates:
            next_best = candidates[0]

    return {
        'from': from_node,
        'to': to_node,
        'alg': alg,
        'algName': ALGORITHMS[alg],
        'initialPath': initial_path,
        'initialCost': _json_num(initial['cost']),
        'initialInfinite': not math.isfinite(initial['cost']),
        'initialDist': initial['dist'],
        'initialBlocked': initial['blocked'],
        'bestPath': suggested['p'],
        'bestCost': _json_num(best_cost),
        'bestInfinite': not math.isfinite(best_cost),
        'bestDist': suggested['l'],
        'bestExpansions': len(suggested['trace']),
        'optimal': optimal,
        'matchesSelected': matches,
        'saving': _json_num(saving),
        'savingInfinite': not math.isfinite(saving),
        'nextBest': next_best,
        'hot': initial['hot'][0] if initial['hot'] else None,
    }


def schedule(
    q: list[float],
    w: list[float],
    priority: int = -1,
    min_g: int = 6,
    max_g: int = 28,
) -> dict[str, Any]:
    """Allocate N-S and E-W green intervals via backtracking CSP with cycle-budget pruning."""
    best: dict[str, Any] | None = None
    trace: list[dict[str, Any]] = []
    scores = [n * 2 + min(90.0, w[i]) * 0.45 + (100.0 if priority == i else 0.0) for i, n in enumerate(q)]
    domain = [min_g, round((max_g + min_g) / 2), max_g]
    budget = min_g + max_g

    def backtrack(values: list[int]) -> None:
        nonlocal best
        if len(values) == 2:
            u = sum(min(q[i], s / 1.25) * 3 + scores[i] * math.sqrt(s) - 0.25 * s for i, s in enumerate(values))
            trace.append({'values': list(values), 'u': u, 'msg': f'Utility {u:.1f}'})
            if best is None or u > best['u']:
                best = {'values': list(values), 'u': u}
            return
        for v in domain:
            candidate = [*values, v]
            remaining = budget - sum(candidate)
            if remaining < (1 - len(values)) * min_g:
                trace.append({'values': candidate, 'msg': 'Pruned by cycle budget'})
                continue
            trace.append({'values': candidate, 'msg': f'Assign {v} s • {remaining} s left'})
            backtrack(candidate)

    backtrack([])
    assert best is not None
    return {**best, 'trace': trace, 'scores': scores}


def infer(
    observed: list[str],
    goal: str = 'Priority',
    rule_set: list[tuple[str, str]] | None = None,
) -> dict[str, Any]:
    """Run forward chaining and cycle-safe backward chaining proof over propositional rules."""
    rules = rule_set if rule_set is not None else RULES
    facts_list = list(dict.fromkeys(observed))
    facts = set(facts_list)
    steps: list[str] = []
    proof: list[str] = []
    changed = True
    while changed:
        changed = False
        for prem, conc in rules:
            if prem in facts and conc not in facts:
                steps.append(f'{prem} ⇒ {conc}')
                facts.add(conc)
                facts_list.append(conc)
                changed = True

    visited: set[str] = set()

    def prove(target: str) -> bool:
        proof.append(f'Check {target}')
        if target in observed:
            proof.append(f'{target} observed')
            return True
        if target in visited:
            proof.append(f'Skip cycle at {target}')
            return False
        visited.add(target)
        ok = any(prove(prem) for prem, conc in rules if conc == target)
        visited.remove(target)
        return ok

    ok = prove(goal)
    proof.append(f'{goal} {"proved" if ok else "unproved"}')
    return {'facts': facts_list, 'steps': steps, 'proof': proof, 'ok': ok}


def congestion_level(n: float) -> int:
    return 0 if n < 23 else 1 if n < 50 else 2


def synthetic_samples(seed: int = 71, n: int = 1500) -> list[dict[str, Any]]:
    """Generate deterministic synthetic traffic samples matching the browser model."""
    rng = lcg_rng(seed)

    def bit(prob: float) -> int:
        return int(rng() < prob)

    rows = []
    for _ in range(n):
        x = [math.floor(rng() * 3), bit(0.24), bit(0.38), bit(0.13), bit(0.16), math.floor(rng() * 3)]
        score = -8 + 11 * x[0] + 7 * x[1] + 9 * x[2] + 16 * x[3] + 12 * x[4] + 12 * x[5] + 24 * (rng() - 0.5)
        rows.append({'x': x, 'y': congestion_level(score)})
    return rows


def fit_bayes(samples: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Fit discrete Naive Bayes conditional probability tables with Laplace smoothing."""
    sizes = [3, 2, 2, 2, 2, 3]
    out = []
    for c in range(3):
        rows = [s for s in samples if s['y'] == c]
        out.append({
            'prior': (len(rows) + 1) / (len(samples) + 3),
            'table': [
                [(1 + sum(1 for r in rows if r['x'][j] == k)) / (len(rows) + n) for k in range(n)]
                for j, n in enumerate(sizes)
            ],
        })
    return out


MODEL = fit_bayes(synthetic_samples())


def predict(x: list[int], bayes_model: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    """Compute step-by-step Naive Bayes posterior probabilities over 6 traffic evidence nodes."""
    mdl = bayes_model or MODEL
    scores = [m['prior'] for m in mdl]
    trace = [list(scores)]
    for j, v in enumerate(x):
        scores = [s * mdl[c]['table'][j][int(v)] for c, s in enumerate(scores)]
        denom = sum(scores) or 1.0
        trace.append([val / denom for val in scores])
    p = trace[-1]
    return {'p': p, 'trace': trace, 'choice': p.index(max(p))}


def fit_tree(rows: list[dict[str, Any]], max_depth: int = 3) -> dict[str, Any]:
    """Fit a binary CART decision tree minimizing weighted Gini impurity."""
    trace: list[dict[str, Any]] = []
    if not rows:
        return {'root': {'n': 0, 'label': 0}, 'trace': trace}

    def gini_weighted(subset: list[dict[str, Any]]) -> float:
        if not subset:
            return 0.0
        c = sum(s['y'] for s in subset)
        return 2.0 * c * (1.0 - c / len(subset))

    def grow(subset: list[dict[str, Any]], depth: int) -> dict[str, Any]:
        count = sum(s['y'] for s in subset)
        label = int(count > len(subset) / 2)
        node: dict[str, Any] = {'n': len(subset), 'label': label}
        best = gini_weighted(subset)
        if depth < max_depth and best:
            for j in range(len(subset[0]['x'])):
                values = list(dict.fromkeys(s['x'][j] for s in subset))
                for v in values:
                    left = [s for s in subset if s['x'][j] <= v]
                    right = [s for s in subset if s['x'][j] > v]
                    score = gini_weighted(left) + gini_weighted(right)
                    if left and right and score < best - 1e-6:
                        best = score
                        node.update({'j': j, 'v': v, 'a': left, 'b': right})
        trace.append({'depth': depth, 'n': node['n'], 'label': label, 'j': node.get('j'), 'v': node.get('v'), 'loss': best})
        if 'a' in node:
            node['a'] = grow(node['a'], depth + 1)
            node['b'] = grow(node['b'], depth + 1)
        return node

    return {'root': grow(rows, 0), 'trace': trace}


def classify(node: dict[str, Any], x: list[float]) -> int:
    while 'a' in node:
        node = node['a'] if x[node['j']] <= node['v'] else node['b']
    return int(node['label'])


def minimax_game(leaves: list[float], prune: bool = False) -> dict[str, Any]:
    """Evaluate a 3-ply MAX/MIN/MAX tree with optional alpha-beta pruning."""
    trace: list[dict[str, Any]] = []
    visited = 0

    def _fmt(val: float) -> str:
        if val == math.inf:
            return 'Infinity'
        if val == -math.inf:
            return '-Infinity'
        return str(int(val) if float(val).is_integer() else val)

    def play(i: int, d: int, a: float, b: float) -> float:
        nonlocal visited
        if d == 3:
            visited += 1
            val = leaves[i - 7]
            trace.append({'i': i, 'value': val, 'msg': 'Evaluate leaf'})
            return val
        is_max = d % 2 == 0
        v = -math.inf if is_max else math.inf
        for k in (1, 2):
            r = play(i * 2 + k, d + 1, a, b)
            if is_max:
                v = max(r, v)
                a = max(a, v)
            else:
                v = min(r, v)
                b = min(b, v)
            cut = prune and a >= b and k == 1
            role = 'MAX' if is_max else 'MIN'
            trace.append({
                'i': i, 'value': v,
                'msg': f'{role} • α {_fmt(a)} • β {_fmt(b)}' + (' • Prune remaining branch' if cut else ''),
            })
            if cut:
                break
        return v

    result = play(0, 0, -math.inf, math.inf)
    return {'result': result, 'visited': visited, 'trace': trace}


def mcts(leaves: list[float], n: int = 25, seed: int = 42) -> list[dict[str, Any]]:
    """Run Monte Carlo tree search with UCT selection and random rollouts."""
    rng = lcg_rng(seed)
    counts = [0] * 15
    pay = [0.0] * 15
    trace: list[dict[str, Any]] = []

    for t in range(1, int(n) + 1):
        i = 0
        path = [0]
        while i < 7:
            a, b = i * 2 + 1, i * 2 + 2
            sign = -1 if i in (1, 2) else 1

            def uct(j: int) -> float:
                if not counts[j]:
                    return math.inf
                return sign * pay[j] / counts[j] + math.sqrt(2.0 * math.log(1.0 + counts[i]) / counts[j])

            ua, ub = uct(a), uct(b)
            if ua == ub:
                i = a if rng() < 0.5 else b
            else:
                i = a if ua > ub else b
            path.append(i)
            if not counts[i]:
                while i < 7:
                    i = i * 2 + 1 + int(rng() < 0.5)
                    path.append(i)
                break

        ret = leaves[i - 7]
        for j in path:
            counts[j] += 1
            pay[j] += ret / 10.0
        trace.append({
            'path': path,
            'counts': list(counts),
            'values': [(10.0 * pay[k] / counts[k]) if counts[k] else None for k in range(15)],
            'msg': f'Rollout {t} • return {ret}',
        })
    return trace


def encode_state(q: list[int], w: list[float], axis: int) -> str:
    bins = ['0' if v < 2 else '1' if v < 6 else '2' for v in q]
    waits = [str(int(v > 15)) for v in w]
    return '·'.join([*bins, str(axis), *waits])


def q_update(
    Q: dict[str, list[float]],
    s: str,
    action: int,
    reward: float,
    next_state: str,
    alpha: float,
    gamma: float,
) -> dict[str, float]:
    """Perform a single off-policy Q-learning tabular update."""
    row = Q.setdefault(s, [0.0, 0.0])
    before = row[action]
    target = reward + gamma * max(Q.get(next_state, [0.0, 0.0]))
    row[action] += alpha * (target - before)
    return {'before': before, 'target': target, 'after': row[action]}


def safety_step(signal: dict[str, Any], want: int | None, cfg: dict[str, Any], occupied: bool) -> None:
    if signal['phase'] == 'Green' and signal['age'] >= cfg['min'] and want != signal['axis'] and want in (0, 1):
        signal['phase'] = 'Yellow'
        signal['age'] = 0
        signal['target'] = want
    elif signal['phase'] == 'Yellow' and signal['age'] >= 3:
        signal['phase'] = 'All red'
        signal['age'] = 0
    elif signal['phase'] == 'All red' and signal['age'] >= 2 and not occupied:
        signal['axis'] = signal['target']
        signal['phase'] = 'Green'
        signal['age'] = 0


@dataclass
class _SimCity:
    """Headless Python replica of the 12-junction City simulation used by Q-learning."""

    cfg: dict[str, Any]
    Q: dict[str, list[float]] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.cfg = {**DEFAULTS, **self.cfg}
        self.rng = lcg_rng(self.cfg['seed'])
        self.g = default_graph()
        self.time = 0
        self.serial = 0
        self.lanes: dict[str, dict[str, Any]] = {}
        self.entries: list[dict[str, Any]] = []
        self.signals = [
            {
                'axis': i % 2, 'phase': 'Green', 'age': 0, 'target': 1 - i % 2,
                'manual': None, 'served': 0, 'holds': [0, 0], 'timing': [16, 16],
                'q': [0, 0], 'w': [0.0, 0.0], 'density': [0, 0], 'occupied': False, 'request': i % 2,
            }
            for i in IDS
        ]
        for i in IDS:
            for d in range(4):
                j = neighbor(i, d)
                prev = neighbor(i, (d + 2) % 4)
                lane = {
                    'i': i, 'd': d, 'j': j,
                    'road': self.g.get(edge_key(i, j)),
                    'len': 100.0 if j < 0 else float(self.g[edge_key(i, j)]['length']),
                    'cars': [],
                }
                self.lanes[f'{i}:{d}'] = lane
                if prev < 0:
                    entry = {'i': -1, 'j': i, 'd': d, 'len': 112.0, 'cars': [], 'road': None}
                    self.entries.append(entry)
                    self.lanes[f'in{i}:{d}'] = entry
        self.all_lanes = list(self.lanes.values())
        self.inbound = [[l for l in self.all_lanes if l['j'] == i] for i in IDS]
        self.scan()

    def scan(self) -> None:
        for i, sig in enumerate(self.signals):
            q = [0, 0]
            w = [0.0, 0.0]
            density = [0, 0]
            occ = False
            for lane in self.inbound[i]:
                ax = lane['d'] % 2
                density[ax] += len(lane['cars'])
                for car in lane['cars']:
                    if car['p'] > lane['len'] - 10:
                        occ = True
                    elif car['p'] >= lane['len'] - 70:
                        q[ax] += 1
                    w[ax] = max(w[ax], car['wait'])
            sig['q'], sig['w'], sig['density'], sig['occupied'] = q, w, density, occ
            sig['request'] = sig['manual'] if sig['manual'] in (0, 1) else sig['axis']

    def spawn(self, lane: dict[str, Any], vtype: int) -> None:
        tail = lane['cars'][-1] if lane['cars'] else None
        pos = min(0.0, tail['p'] - VEHICLE_SIZES[tail['type']] - 3.0) if tail else 0.0
        if pos < 0:
            return
        self.serial += 1
        lane['cars'].append({'id': self.serial, 'type': vtype, 'p': pos, 'wait': 0.0, 'stopped': 0.0})

    def tick(self) -> None:
        self.scan()
        for entry in self.entries:
            r, k = self.rng(), self.rng()
            if r < self.cfg['rates'][entry['d']] / 60.0:
                vtype = 0 if k < 0.72 else 1 if k < 0.85 else 2 if k < 0.93 else 3
                self.spawn(entry, vtype)
        for sig in self.signals:
            safety_step(sig, sig['request'], self.cfg, sig['occupied'])
            sig['age'] += 1
        speed = 12.0 if self.cfg['weather'] == 'Clear' else 9.0 if self.cfg['weather'] == 'Rain' else 7.0
        for _ in range(4):
            transfers = []
            for lane in self.all_lanes:
                ahead = math.inf
                for car in lane['cars']:
                    sig = self.signals[lane['j']] if lane['j'] >= 0 else None
                    limit = ahead
                    nxt = self.lanes.get(f"{lane['j']}:{lane['d']}") if sig else None
                    tail = nxt['cars'][-1] if nxt and nxt['cars'] else None
                    if tail:
                        limit = min(limit, lane['len'] + tail['p'] - VEHICLE_SIZES[tail['type']] - 2.5)
                    if sig and car['p'] <= lane['len'] - 10:
                        green = sig['phase'] == 'Green' and sig['axis'] == lane['d'] % 2
                        nxt_open = not nxt or not is_blocked(nxt.get('road'))
                        if not green or not nxt_open or (tail and tail['p'] - VEHICLE_SIZES[tail['type']] < 14):
                            limit = min(limit, lane['len'] - 10)
                    move = max(0.0, min(speed * 0.25, limit - car['p']))
                    car['p'] += move
                    if move < 0.01:
                        car['wait'] += 0.25
                        car['stopped'] += 0.25
                    else:
                        car['stopped'] = 0.0
                    ahead = car['p'] - VEHICLE_SIZES[car['type']] - 2.5
                    if car['p'] >= lane['len']:
                        transfers.append((lane, car, nxt))
            for lane, car, nxt in transfers:
                if not lane['cars'] or lane['cars'][0] is not car:
                    continue
                if lane['j'] >= 0:
                    self.signals[lane['j']]['served'] += 1
                lane['cars'].pop(0)
                car['p'] -= lane['len']
                if nxt is not None:
                    nxt['cars'].append(car)
        self.time += 1

    def run(self, steps: int) -> _SimCity:
        for _ in range(steps):
            self.tick()
        self.scan()
        return self


def train_episode(cfg: dict[str, Any] | None = None, Q: dict[str, list[float]] | None = None, seed: int | None = None) -> dict[str, Any]:
    """Run a 12-junction seeded Q-learning training episode."""
    merged = {**DEFAULTS, **(cfg or {}), 'mode': 'Manual'}
    ep_seed = int(seed if seed is not None else merged['seed'])
    merged['seed'] = ep_seed
    q_table: dict[str, list[float]] = {k: list(v) for k, v in (Q or {}).items()}
    rng = lcg_rng(ep_seed + 93)
    city = _SimCity(merged, q_table).run(20)
    reward_sum = 0.0
    changes = 0
    trace: list[dict[str, Any]] = []

    for _ in range(20):
        rows = []
        for i, sig in enumerate(city.signals):
            k = encode_state(sig['q'], sig['w'], sig['axis'])
            row = q_table.get(k, [0.0, 0.0])
            explore = rng() < merged['epsilon']
            action = int(rng() < 0.5) if explore else int(row[1] > row[0])
            sig['manual'] = 1 - sig['axis'] if action else sig['axis']
            rows.append({
                'i': i, 'k': k, 'a': action, 'explore': explore,
                'servedBefore': sig['served'],
                'invalid': bool(action and (sig['age'] < merged['min'] or sig['phase'] != 'Green')),
                'q': sum(sig['q']),
                'w': max(sig['w']),
            })
        city.run(4)
        for x in rows:
            sig = city.signals[x['i']]
            ns = encode_state(sig['q'], sig['w'], sig['axis'])
            served = sig['served'] - x['servedBefore']
            queue = sum(sig['q'])
            wait = max(sig['w'])
            stopped_share = queue / max(1, sum(sig['density']))
            r = (
                served + (x['q'] - queue) + 0.1 * (x['w'] - wait)
                - 0.12 * queue - stopped_share
                - (2.0 if x['invalid'] else 0.0)
                - (3.0 if wait > merged['wait'] else 0.0)
            )
            upd = q_update(q_table, x['k'], x['a'], r, ns, merged['alpha'], merged['gamma'])
            reward_sum += r
            changes += 1
            if x['i'] == 0:
                trace.append({**x, **upd, 'r': r, 'ns': ns, 'served': served, 'queue': queue, 'wait': wait, 'stoppedShare': stopped_share})

    return {'reward': reward_sum / changes, 'trace': trace, 'Q': q_table}


def knowledge_traverse(g: dict[str, dict[str, Any]], origin: int = 0, depth: int = 3) -> dict[str, Any]:
    """Perform breadth-first knowledge graph traversal over typed road links."""
    queue: list[tuple[int, int]] = [(int(origin), 0)]
    seen = {int(origin)}
    trace: list[dict[str, Any]] = []
    edges = list(g.values())
    while queue:
        i, d = queue.pop(0)
        links: list[str] = []
        for e in edges:
            if e['i'] != i and e['j'] != i:
                continue
            n = e['j'] if e['i'] == i else e['i']
            links.append(f"{junction_label(i)}{' closed to ' if is_blocked(e) else ' connects to '}{junction_label(n)}")
            if not is_blocked(e) and n not in seen and d < int(depth):
                queue.append((n, d + 1))
                seen.add(n)
        trace.append({'i': i, 'links': links, 'd': d, 'frontier': [v[0] for v in queue]})
    return {'trace': trace}


def _op_search(payload: dict[str, Any]) -> dict[str, Any]:
    g = normalize_graph(payload.get('g'))
    return search(
        g, int(payload.get('start', 0)), int(payload.get('end', 11)),
        int(payload.get('alg', 6)), int(payload.get('limit', 6)),
        int(payload.get('width', 2)), str(payload.get('weather', 'Clear')),
    )


def _op_plan(payload: dict[str, Any]) -> dict[str, Any]:
    g = normalize_graph(payload.get('g'))
    return plan(g, int(payload.get('start', 0)), int(payload.get('end', 11)), str(payload.get('weather', 'Clear')))


def _op_advise(payload: dict[str, Any]) -> dict[str, Any]:
    g = normalize_graph(payload.get('g'))
    res = recommend_best_route(
        g,
        int(payload.get('from', 0)),
        int(payload.get('to', 11)),
        payload.get('selectedPath'),
        str(payload.get('weather', 'Clear')),
        int(payload.get('alg', 6)),
        int(payload.get('limit', 12)),
        int(payload.get('width', 2)),
    )
    return res if res is not None else {'from': int(payload.get('from', 0)), 'to': int(payload.get('to', 11)), 'empty': True}


def _op_schedule(payload: dict[str, Any]) -> dict[str, Any]:
    q = [float(v) for v in payload.get('q', [8, 4])]
    w = [float(v) for v in payload.get('w', [8, 24])]
    return schedule(q, w, int(payload.get('priority', -1)), int(payload.get('min', 6)), int(payload.get('max', 28)))


def _op_infer(payload: dict[str, Any]) -> dict[str, Any]:
    observed = [str(v) for v in payload.get('facts', [])]
    goal = str(payload.get('goal', 'Priority'))
    res = infer(observed, goal)
    return {**res, 'trace': [*[f'Observed {x}' for x in observed], *res['steps'], *res['proof']]}


def _op_knowledge(payload: dict[str, Any]) -> dict[str, Any]:
    return knowledge_traverse(normalize_graph(payload.get('g')), int(payload.get('origin', 0)), int(payload.get('depth', 3)))


def _op_predict(payload: dict[str, Any]) -> dict[str, Any]:
    x = [int(v) for v in payload.get('x', [1, 1, 0, 0, 0, 1])]
    return predict(x)


def _op_tree(payload: dict[str, Any]) -> dict[str, Any]:
    samples = payload.get('samples')
    if not samples:
        samples = [{'x': [int(s['x'][0]), int(s['x'][1]), int(s['x'][5]), int(s['x'][2])], 'y': int(s['y'] == 2)} for s in synthetic_samples(71, 60)]
    return fit_tree(samples, int(payload.get('depth', 3)))


def _op_minimax(payload: dict[str, Any]) -> dict[str, Any]:
    leaves = [float(v) for v in payload.get('leaves', [3, 5, 6, 9, 1, 2, 0, 4])]
    return minimax_game(leaves, bool(payload.get('prune', False)))


def _op_mcts(payload: dict[str, Any]) -> dict[str, Any]:
    leaves = [float(v) for v in payload.get('leaves', [3, 5, 6, 9, 1, 2, 0, 4])]
    return {'trace': mcts(leaves, int(payload.get('n', 25)), int(payload.get('seed', 42)))}


def _op_qlearn(payload: dict[str, Any]) -> dict[str, Any]:
    return train_episode(payload.get('cfg'), payload.get('Q'), payload.get('seed'))


def _op_concepts(_: dict[str, Any]) -> dict[str, Any]:
    return {
        'algorithms': ALGORITHMS,
        'rules': RULES,
        'agents': [
            {'id': idx, 'name': row[0], 'type': row[1], 'task': row[2]}
            for idx, row in enumerate(AGENT_INFO)
        ],
        'endpoints': sorted(k for k in _DISPATCH if k != 'concepts'),
    }


_DISPATCH: dict[str, Callable[[dict[str, Any]], dict[str, Any]]] = {
    'search': _op_search,
    'plan': _op_plan,
    'advise': _op_advise,
    'schedule': _op_schedule,
    'infer': _op_infer,
    'knowledge': _op_knowledge,
    'predict': _op_predict,
    'tree': _op_tree,
    'minimax': _op_minimax,
    'mcts': _op_mcts,
    'qlearn': _op_qlearn,
    'concepts': _op_concepts,
}


def dispatch_ai(op: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    """Execute any Fundamentals of AI backend operation by name."""
    handler = _DISPATCH.get(op)
    if handler is None:
        raise KeyError(f'Unknown AI operation: {op}')
    t0 = time.perf_counter()
    data = handler(payload or {})
    elapsed = (time.perf_counter() - t0) * 1000.0
    return {**copy.deepcopy(data), 'ok': True, 'backend': 'python', 'ms': round(elapsed, 4)}
