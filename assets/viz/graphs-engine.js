/* Shared by the page, a background Worker and the Node verification script. */
(function (root) {
  "use strict";
  function createEngine() {
    const algorithms = ["dijkstra", "prim", "kruskal"];
    const sizes = [250, 500, 1000, 2000, 0];
    function prepare(dataset, size, fraction) {
      const n = Math.min(size || dataset.n, dataset.n);
      const available = dataset.edges.filter(e => e[0] < n && e[1] < n);
      const tree = available.filter(e => e[3]);
      const hash = e => (Math.imul(e[0], 73856093) ^ Math.imul(e[1], 19349663)) >>> 0;
      const other = available.filter(e => !e[3]).sort((a, b) => hash(a) - hash(b) || a[0] - b[0] || a[1] - b[1]);
      const target = Math.max(n - 1, Math.round(available.length * fraction));
      const edges = tree.concat(other.slice(0, Math.max(0, target - tree.length))).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const adj = Array.from({length: n}, () => []);
      edges.forEach(([u, v, w]) => { adj[u].push([v, w]); adj[v].push([u, w]); });
      return {n, edges, adj, available: available.length};
    }
    function counters() {
      return {edgeChecks: 0, heapPush: 0, heapPop: 0, sortComparisons: 0, finds: 0, unions: 0};
    }
    class Heap {
      constructor() { this.items = []; }
      less(a, b) { return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]); }
      push(item) {
        const a = this.items;
        let i = a.length;
        a.push(item);
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (!this.less(item, a[p])) break;
          a[i] = a[p]; i = p;
        }
        a[i] = item;
      }
      pop() {
        const a = this.items, first = a[0], last = a.pop();
        if (a.length) {
          let i = 0;
          while (2 * i + 1 < a.length) {
            let child = 2 * i + 1;
            if (child + 1 < a.length && this.less(a[child + 1], a[child])) child++;
            if (!this.less(a[child], last)) break;
            a[i] = a[child]; i = child;
          }
          a[i] = last;
        }
        return first;
      }
    }
    class DSU {
      constructor(n, c) { this.parent = Array.from({length: n}, (_, i) => i); this.rank = new Uint8Array(n); this.c = c; }
      find(v) {
        if (this.c) this.c.finds++;
        while (v !== this.parent[v]) { this.parent[v] = this.parent[this.parent[v]]; v = this.parent[v]; }
        return v;
      }
      union(u, v) {
        let a = this.find(u), b = this.find(v);
        if (a === b) return false;
        if (this.rank[a] < this.rank[b]) [a, b] = [b, a];
        this.parent[b] = a;
        if (this.rank[a] === this.rank[b]) this.rank[a]++;
        if (this.c) this.c.unions++;
        return true;
      }
    }
    function solve(graph, algorithm, trace) {
      const {n, adj, edges} = graph, ops = counters(), tree = [];
      if (algorithm === "kruskal") {
        const sorted = edges.slice().sort((a, b) => { ops.sortComparisons++; return a[2] - b[2] || a[0] - b[0] || a[1] - b[1]; });
        const dsu = new DSU(n, ops);
        for (const [u, v, w] of sorted) {
          ops.edgeChecks++;
          const accepted = dsu.union(u, v);
          if (accepted) tree.push([u, v, w]);
          if (trace) trace({tree: tree.slice(), edge: [u, v, w], accepted});
          if (tree.length === n - 1) break;
        }
        return {tree, weight: tree.reduce((s, e) => s + e[2], 0), ops};
      }
      const dist = new Array(n).fill(Infinity), parent = new Array(n).fill(-1), done = new Uint8Array(n);
      const heap = new Heap();
      dist[0] = 0; heap.push([0, 0]); ops.heapPush++;
      while (heap.items.length) {
        const [key, v] = heap.pop(); ops.heapPop++;
        if (done[v] || key !== dist[v]) continue;
        done[v] = 1;
        if (parent[v] >= 0) tree.push([parent[v], v, algorithm === "prim" ? key : key - dist[parent[v]]]);
        for (const [u, w] of adj[v]) {
          ops.edgeChecks++;
          const candidate = algorithm === "dijkstra" ? key + w : w;
          if (!done[u] && candidate < dist[u]) {
            dist[u] = candidate; parent[u] = v;
            heap.push([candidate, u]); ops.heapPush++;
          }
        }
        if (trace) trace({tree: tree.slice(), node: v, dist: dist.slice(), done: Array.from(done)});
      }
      return {tree, weight: tree.reduce((s, e) => s + e[2], 0), dist, parent, ops};
    }
    function verifyPaths(graph, result) {
      const {dist: d, parent: p} = result;
      if (d[0] !== 0 || p[0] !== -1 || d.some(x => !Number.isFinite(x))) return false;
      const tight = new Uint8Array(graph.n); tight[0] = 1;
      for (const [u, v, w] of graph.edges) {
        if (d[v] > d[u] + w || d[u] > d[v] + w) return false;
        if (p[v] === u && d[v] === d[u] + w) tight[v] = 1;
        if (p[u] === v && d[u] === d[v] + w) tight[u] = 1;
      }
      return tight.every(Boolean);
    }
    function verifyMST(graph, result) {
      const {n} = graph;
      if (result.tree.length !== n - 1) return false;
      const originals = new Map(graph.edges.map(([u, v, w]) => [Math.min(u, v) * n + Math.max(u, v), w]));
      const dsu = new DSU(n), adj = Array.from({length: n}, () => []);
      for (const [u, v, w] of result.tree) {
        if (originals.get(Math.min(u, v) * n + Math.max(u, v)) !== w || !dsu.union(u, v)) return false;
        adj[u].push([v, w]); adj[v].push([u, w]);
      }
      const levels = Math.max(1, Math.ceil(Math.log2(n)) + 1);
      const up = Array.from({length: levels}, () => new Int32Array(n));
      const mx = Array.from({length: levels}, () => new Float64Array(n));
      const depth = new Int32Array(n).fill(-1), queue = [0]; depth[0] = 0;
      for (let i = 0; i < queue.length; i++) {
        const v = queue[i];
        for (const [u, w] of adj[v]) if (depth[u] < 0) {
          depth[u] = depth[v] + 1; up[0][u] = v; mx[0][u] = w; queue.push(u);
        }
      }
      if (queue.length !== n) return false;
      for (let k = 1; k < levels; k++) for (let v = 0; v < n; v++) {
        const mid = up[k - 1][v];
        up[k][v] = up[k - 1][mid]; mx[k][v] = Math.max(mx[k - 1][v], mx[k - 1][mid]);
      }
      function maximum(u, v) {
        let answer = 0;
        if (depth[u] < depth[v]) [u, v] = [v, u];
        const diff = depth[u] - depth[v];
        for (let k = 0; k < levels; k++) if (diff & (1 << k)) {
          answer = Math.max(answer, mx[k][u]); u = up[k][u];
        }
        if (u === v) return answer;
        for (let k = levels - 1; k >= 0; k--) if (up[k][u] !== up[k][v]) {
          answer = Math.max(answer, mx[k][u], mx[k][v]); u = up[k][u]; v = up[k][v];
        }
        return Math.max(answer, mx[0][u], mx[0][v]);
      }
      return graph.edges.every(([u, v, w]) => w >= maximum(u, v));
    }
    async function benchmark(dataset, fraction, repeats, progress) {
      const experiments = [];
      for (const size of sizes) {
        const graph = prepare(dataset, size, fraction), rows = {};
        for (const algorithm of algorithms) { solve(graph, algorithm); rows[algorithm] = {samples: []}; }
        for (let repeat = 0; repeat < repeats; repeat++) for (let offset = 0; offset < 3; offset++) {
          const algorithm = algorithms[(repeat + offset) % 3], start = performance.now();
          solve(graph, algorithm);
          rows[algorithm].samples.push(performance.now() - start);
        }
        for (const algorithm of algorithms) {
          const result = solve(graph, algorithm);
          const valid = algorithm === "dijkstra" ? verifyPaths(graph, result) : verifyMST(graph, result);
          if (!valid) throw new Error("Проверка результата не пройдена: " + algorithm);
          const row = rows[algorithm], ordered = row.samples.slice().sort((a, b) => a - b);
          Object.assign(row, {ms: ordered[Math.floor(repeats / 2)], minMs: ordered[0], maxMs: ordered[repeats - 1],
            peakBytes: null, valid, ops: result.ops, result: {edges: result.tree.length, weight: result.weight,
              reached: graph.n, maxDistance: algorithm === "dijkstra" ? Math.max(...result.dist) : null}});
        }
        if (rows.prim.result.weight !== rows.kruskal.result.weight) throw new Error("Веса остовов не совпали");
        experiments.push({dataset: dataset.id, size, fraction, n: graph.n, m: graph.edges.length,
          density: 2 * graph.edges.length / (graph.n * (graph.n - 1)), algorithms: rows});
        if (progress) progress(experiments.length / sizes.length);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      return experiments;
    }
    return {prepare, solve, verifyPaths, verifyMST, benchmark, algorithms, sizes};
  }
  const engine = createEngine();
  engine.workerSource = "const engine=(" + createEngine.toString() + ")();onmessage=async function(e){try{let rows=[];const fractions=[0.25,0.5,1];for(let i=0;i<fractions.length;i++){rows=rows.concat(await engine.benchmark(e.data.dataset,fractions[i],5,p=>postMessage({progress:(i+p)/3})));}postMessage({rows});}catch(error){postMessage({error:error.message});}};";
  root.GraphEngine = engine;
  if (typeof module !== "undefined" && module.exports) module.exports = engine;
})(globalThis);
