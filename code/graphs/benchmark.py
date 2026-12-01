#!/usr/bin/env python3
"""Reproducible SNAP experiments. Python standard library only.

Run from any directory: python3 code/graphs/benchmark.py
Downloads use curl with the system certificate store. Loading, graph preparation,
validation and tracemalloc are excluded from timing. Memory gets its own run.
"""
import argparse
from collections import deque
from datetime import datetime, timezone
from functools import cmp_to_key
import gc
import gzip
import hashlib
import heapq
import json
from pathlib import Path
import platform
import statistics
import subprocess
import time
import tracemalloc

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'data' / 'graphs'
SOURCES = [
    ('grqc', 'ca-GrQc', 'ca-GrQc.txt.gz', 'ca-GrQc.html', 5242, 14496),
    ('hepth', 'ca-HepTh', 'ca-HepTh.txt.gz', 'ca-HepTh.html', 9877, 25998),
    ('facebook', 'Facebook', 'facebook_combined.txt.gz', 'ego-Facebook.html', 4039, 88234),
]
ALGORITHMS = ('dijkstra', 'prim', 'kruskal')
SIZES = (250, 500, 1000, 2000, 0)  # 0 = the entire largest connected component
FRACTIONS = (0.25, 0.5, 1)


def load_source(spec):
    key, name, filename, page, published_v, published_e = spec
    raw_dir = DATA / 'raw'
    raw_dir.mkdir(parents=True, exist_ok=True)
    path = raw_dir / filename
    if not path.exists():
        subprocess.run(['curl', '--fail', '--location', '--silent', '--show-error',
                        'https://snap.stanford.edu/data/' + filename, '-o', str(path)], check=True)
    vertices, pairs = set(), set()
    loops = rows = 0
    with gzip.open(path, 'rt') as f:
        for line in f:
            if not line.strip() or line.startswith('#'):
                continue
            a, b = map(int, line.split()[:2])
            vertices.update((a, b))
            rows += 1
            if a == b:
                loops += 1
                continue
            pairs.add((min(a, b), max(a, b)))
    adj = {v: [] for v in sorted(vertices)}
    for a, b in sorted(pairs):
        adj[a].append(b)
        adj[b].append(a)
    for neighbors in adj.values():
        neighbors.sort()
    unseen = set(vertices)
    components = []
    for start in sorted(vertices):
        if start not in unseen:
            continue
        unseen.remove(start)
        q = deque([start])
        component = []
        while q:
            v = q.popleft()
            component.append(v)
            for u in adj[v]:
                if u in unseen:
                    unseen.remove(u)
                    q.append(u)
        components.append(component)
    largest = max(components, key=len)
    start = min(largest, key=lambda v: (-len(adj[v]), v))
    ids, seen, parents = [start], {start}, {}
    for v in ids:
        for u in adj[v]:
            if u not in seen:
                seen.add(u)
                parents[u] = v
                ids.append(u)
    index = {v: i for i, v in enumerate(ids)}
    edges = []
    for a, b in sorted(pairs):
        if a not in index or b not in index:
            continue
        u, v = sorted((index[a], index[b]))
        weight = 1 + ((a * 2654435761 ^ b * 2246822519) & 0xffffffff) % 100
        tree = int(parents.get(a) == b or parents.get(b) == a)
        edges.append([u, v, weight, tree])
    edges.sort(key=lambda e: (e[0], e[1]))
    return dict(id=key, name=name, url='https://snap.stanford.edu/data/' + page,
                file=filename, sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                publishedV=published_v, publishedE=published_e, rawV=len(vertices),
                rawE=len(pairs), rawRows=rows, removedLoops=loops,
                components=len(components), n=len(ids), ids=ids, edges=edges)


def prepare(dataset, size, fraction):
    n = min(size or dataset['n'], dataset['n'])
    available = [e for e in dataset['edges'] if e[0] < n and e[1] < n]
    tree = [e for e in available if e[3]]
    other = sorted((e for e in available if not e[3]),
                   key=lambda e: (((e[0] * 73856093) ^ (e[1] * 19349663)) & 0xffffffff, e[0], e[1]))
    target = max(n - 1, int(len(available) * fraction + 0.5))
    edges = sorted(tree + other[:max(0, target - len(tree))], key=lambda e: (e[0], e[1]))
    adj = [[] for _ in range(n)]
    for u, v, w, _ in edges:
        adj[u].append((v, w))
        adj[v].append((u, w))
    return dict(n=n, edges=edges, adj=adj, available=len(available))


def counters():
    return dict(edgeChecks=0, heapPush=0, heapPop=0, sortComparisons=0, finds=0, unions=0)


class DSU:
    def __init__(self, n, c=None):
        self.parent = list(range(n))
        self.rank = [0] * n
        self.c = c

    def find(self, v):
        if self.c is not None:
            self.c['finds'] += 1
        while v != self.parent[v]:
            self.parent[v] = self.parent[self.parent[v]]
            v = self.parent[v]
        return v

    def union(self, u, v):
        a, b = self.find(u), self.find(v)
        if a == b:
            return False
        if self.rank[a] < self.rank[b]:
            a, b = b, a
        self.parent[b] = a
        if self.rank[a] == self.rank[b]:
            self.rank[a] += 1
        if self.c is not None:
            self.c['unions'] += 1
        return True


def solve(graph, algorithm):
    n, edges, adj = graph['n'], graph['edges'], graph['adj']
    c = counters()
    if algorithm == 'kruskal':
        def compare(a, b):
            c['sortComparisons'] += 1
            return (a[2] - b[2]) or (a[0] - b[0]) or (a[1] - b[1])
        ordered = sorted(edges, key=cmp_to_key(compare))
        dsu, tree = DSU(n, c), []
        for u, v, w, _ in ordered:
            c['edgeChecks'] += 1
            if dsu.union(u, v):
                tree.append((u, v, w))
                if len(tree) == n - 1:
                    break
        return dict(tree=tree, weight=sum(e[2] for e in tree), ops=c)
    dist, parent, done = [float('inf')] * n, [-1] * n, [False] * n
    dist[0] = 0
    queue, tree = [(0, 0)], []
    c['heapPush'] = 1
    while queue:
        key, v = heapq.heappop(queue)
        c['heapPop'] += 1
        if done[v] or key != dist[v]:
            continue
        done[v] = True
        if parent[v] >= 0:
            tree.append((parent[v], v, key if algorithm == 'prim' else key - dist[parent[v]]))
        for u, w in adj[v]:
            c['edgeChecks'] += 1
            candidate = key + w if algorithm == 'dijkstra' else w
            if not done[u] and candidate < dist[u]:
                dist[u], parent[u] = candidate, v
                heapq.heappush(queue, (candidate, u))
                c['heapPush'] += 1
    return dict(tree=tree, weight=sum(e[2] for e in tree), dist=dist, parent=parent, ops=c)


def verify_paths(graph, result):
    """Feasible distances + tight rooted predecessor tree certify optimality."""
    d, p = result['dist'], result['parent']
    if d[0] != 0 or p[0] != -1 or any(x == float('inf') for x in d):
        return False
    tight = [False] * graph['n']
    tight[0] = True
    for u, v, w, _ in graph['edges']:
        if d[v] > d[u] + w or d[u] > d[v] + w:
            return False
        if p[v] == u and d[v] == d[u] + w:
            tight[v] = True
        if p[u] == v and d[u] == d[v] + w:
            tight[u] = True
    # Positive weights imply strictly descending parent distances, hence no cycles.
    return all(tight)


def verify_mst(graph, result):
    """Independent cycle-property certificate with binary lifting: O(E log V)."""
    n, tree = graph['n'], result['tree']
    if len(tree) != n - 1:
        return False
    original = {(u, v): w for u, v, w, _ in graph['edges']}
    dsu, adj = DSU(n), [[] for _ in range(n)]
    for u, v, w in tree:
        if original.get((min(u, v), max(u, v))) != w or not dsu.union(u, v):
            return False
        adj[u].append((v, w))
        adj[v].append((u, w))
    levels = max(1, n.bit_length())
    up, mx = [[0] * n for _ in range(levels)], [[0] * n for _ in range(levels)]
    depth, queue = [-1] * n, [0]
    depth[0] = 0
    for v in queue:
        for u, w in adj[v]:
            if depth[u] < 0:
                depth[u] = depth[v] + 1
                up[0][u], mx[0][u] = v, w
                queue.append(u)
    if len(queue) != n:
        return False
    for k in range(1, levels):
        for v in range(n):
            mid = up[k - 1][v]
            up[k][v] = up[k - 1][mid]
            mx[k][v] = max(mx[k - 1][v], mx[k - 1][mid])

    def maximum(u, v):
        answer = 0
        if depth[u] < depth[v]:
            u, v = v, u
        diff = depth[u] - depth[v]
        for k in range(levels):
            if diff & (1 << k):
                answer = max(answer, mx[k][u])
                u = up[k][u]
        if u == v:
            return answer
        for k in reversed(range(levels)):
            if up[k][u] != up[k][v]:
                answer = max(answer, mx[k][u], mx[k][v])
                u, v = up[k][u], up[k][v]
        return max(answer, mx[0][u], mx[0][v])
    return all(w >= maximum(u, v) for u, v, w, _ in graph['edges'])


def measure(graph, repeats):
    results = {}
    for algorithm in ALGORITHMS:
        solve(graph, algorithm)  # warm-up
        results[algorithm] = dict(samples=[])
    for repeat in range(repeats):
        for offset in range(3):
            algorithm = ALGORITHMS[(repeat + offset) % 3]
            start = time.perf_counter_ns()
            solve(graph, algorithm)
            results[algorithm]['samples'].append((time.perf_counter_ns() - start) / 1e6)
    for algorithm in ALGORITHMS:
        gc.collect()
        tracemalloc.start()
        result = solve(graph, algorithm)
        _, peak = tracemalloc.get_traced_memory()
        tracemalloc.stop()
        valid = verify_paths(graph, result) if algorithm == 'dijkstra' else verify_mst(graph, result)
        if not valid:
            raise AssertionError('Invalid result: ' + algorithm)
        row = results[algorithm]
        row.update(ms=statistics.median(row['samples']), minMs=min(row['samples']),
                   maxMs=max(row['samples']), peakBytes=peak, ops=result['ops'], valid=valid,
                   result=dict(edges=len(result['tree']), weight=result['weight'],
                               reached=graph['n'], maxDistance=max(result['dist']) if algorithm == 'dijkstra' else None))
    assert results['prim']['result']['weight'] == results['kruskal']['result']['weight']
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repeats', type=int, default=5)
    parser.add_argument('--data-only', action='store_true')
    args = parser.parse_args()
    if args.repeats < 1:
        parser.error('--repeats must be positive')
    datasets = [load_source(spec) for spec in SOURCES]
    payload = dict(datasets=datasets)
    (DATA / 'snap-data.js').write_text('/* Real SNAP edges; generated by code/graphs/benchmark.py. */\n'
                                     'globalThis.SNAP_DATA=' + json.dumps(payload, separators=(',', ':')) + ';\n')
    if args.data_only:
        return
    report = dict(schemaVersion=1, generatedAt=datetime.now(timezone.utc).isoformat(),
                  environment=dict(python=platform.python_version(), system=platform.system(),
                                   release=platform.release(), machine=platform.machine(),
                                   processor=platform.processor()),
                  repeats=args.repeats, sizes=list(SIZES), fractions=list(FRACTIONS),
                  method='Instrumented implementations; median after one warm-up; rotated order; '
                         'separate tracemalloc peak; graph loading/preparation/validation excluded.',
                  experiments=[])
    for dataset in datasets:
        print(dataset['name'], 'original:', dataset['rawV'], dataset['rawE'],
              'largest component:', dataset['n'], len(dataset['edges']), flush=True)
        for fraction in FRACTIONS:
            for size in SIZES:
                graph = prepare(dataset, size, fraction)
                rows = measure(graph, args.repeats)
                report['experiments'].append(dict(dataset=dataset['id'], size=size, fraction=fraction,
                                                  n=graph['n'], m=len(graph['edges']),
                                                  density=2 * len(graph['edges']) / (graph['n'] * (graph['n'] - 1)),
                                                  algorithms=rows))
            print('  fraction', fraction, 'verified', flush=True)
    (DATA / 'benchmark.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    (DATA / 'benchmark.js').write_text('globalThis.SNAP_REPORT=' + json.dumps(report, separators=(',', ':')) + ';\n')
    print('Saved data/graphs/{snap-data.js,benchmark.js,benchmark.json}', flush=True)


if __name__ == '__main__':
    main()
