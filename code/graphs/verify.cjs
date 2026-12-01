/* Independent small-graph oracles + cross-language verification of all SNAP cases. */
"use strict";
const assert = require("node:assert/strict");
const engine = require("../../assets/viz/graphs-engine.js");
require("../../data/graphs/snap-data.js");
const report = require("../../data/graphs/benchmark.json");

function graph(n, edges) {
  const adj = Array.from({length: n}, () => []);
  for (const [u, v, w] of edges) { adj[u].push([v, w]); adj[v].push([u, w]); }
  return {n, edges, adj};
}
function floyd(g) {
  const d = Array.from({length: g.n}, (_, u) => Array.from({length: g.n}, (_, v) => u === v ? 0 : Infinity));
  for (const [u,v,w] of g.edges) d[u][v] = d[v][u] = w;
  for (let k=0; k<g.n; k++) for (let u=0; u<g.n; u++) for (let v=0; v<g.n; v++) d[u][v] = Math.min(d[u][v], d[u][k]+d[k][v]);
  return d[0];
}
function bruteMST(g) {
  let best = Infinity;
  for (let mask=0; mask < (1 << g.edges.length); mask++) {
    const edges = g.edges.filter((_,i) => mask & (1 << i));
    if (edges.length !== g.n-1) continue;
    const reached = new Set([0]);
    for (let pass=0; pass<g.n; pass++) for (const [u,v] of edges) {
      if (reached.has(u)) reached.add(v);
      if (reached.has(v)) reached.add(u);
    }
    if (reached.size === g.n) best = Math.min(best, edges.reduce((s,e) => s+e[2],0));
  }
  return best;
}
let seed = 76413;
function random() { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
for (let test=0; test<36; test++) {
  const n=2+test%6, edges=[];
  for (let v=1; v<n; v++) edges.push([v-1,v,1+Math.floor(random()*20)]);
  for (let u=0; u<n; u++) for (let v=u+2; v<n && edges.length<10; v++) if (random()<.5) edges.push([u,v,1+Math.floor(random()*20)]);
  const g=graph(n,edges), shortest=floyd(g), optimum=bruteMST(g);
  const d=engine.solve(g,"dijkstra");
  assert.deepEqual(d.dist,shortest);
  assert(engine.verifyPaths(g,d));
  d.dist[n-1]++;
  assert(!engine.verifyPaths(g,d),"corrupt distances must be rejected");
  for (const a of ["prim","kruskal"]) {
    const result=engine.solve(g,a);
    assert.equal(result.weight,optimum);
    assert(engine.verifyMST(g,result));
  }
}
const triangle=graph(3,[[0,1,1],[1,2,2],[0,2,9]]);
assert(!engine.verifyMST(triangle,{tree:[[0,1,1],[0,2,9]]}),"nonminimal spanning tree must be rejected");
assert(!engine.verifyMST(triangle,{tree:[[0,1,1],[0,1,1]]}),"duplicate edges must be rejected");
for (const e of report.experiments) {
  const dataset=globalThis.SNAP_DATA.datasets.find(d => d.id === e.dataset);
  const g=engine.prepare(dataset,e.size,e.fraction);
  assert.equal(g.n,e.n);
  assert.equal(g.edges.length,e.m);
  assert.equal(2*g.edges.length/(g.n*(g.n-1)),e.density);
  for (const a of engine.algorithms) {
    const result=engine.solve(g,a), expected=e.algorithms[a];
    assert.equal(result.weight,expected.result.weight,`${e.dataset}/${e.size}/${e.fraction}/${a}`);
    if (a === "dijkstra") {
      assert.equal(Math.max(...result.dist),expected.result.maxDistance);
      assert(engine.verifyPaths(g,result));
    } else assert(engine.verifyMST(g,result));
    for (const key of ["edgeChecks","heapPush","heapPop","finds","unions"]) assert.equal(result.ops[key],expected.ops[key]);
  }
}
console.log("PASS: 36 small graphs vs Floyd–Warshall and exhaustive MST; rejected invalid certificates; 45 SNAP experiments / 135 algorithm results match Python.");
