"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const E=require("../../assets/viz/mathoverflow-engine.js");
const data=path.resolve(__dirname,"../../data/graphs"),meta=JSON.parse(fs.readFileSync(path.join(data,"mathoverflow-meta.json")));
const bytes=fs.readFileSync(path.join(data,"mathoverflow.bin"));
assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),meta.binarySha256);
const full=E.decode(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
assert.equal(full.n,24668);assert.equal(full.m,187939);
assert.equal(meta.preprocessing.retainedInteractions,meta.original.temporalInteractions-meta.preprocessing.removedSelfLoops);
assert.equal(meta.preprocessing.mergedInteractions+meta.preprocessing.uniqueUndirectedEdges,meta.preprocessing.retainedInteractions);
let seed=123;const random=()=>{seed=E.hash(seed+1);return seed/2**32;};
function floyd(g){const d=Array.from({length:g.n},(_,u)=>Array.from({length:g.n},(_,v)=>u===v?0:Infinity));for(let e=0;e<g.m;e++)d[g.u[e]][g.v[e]]=d[g.v[e]][g.u[e]]=g.w[e];for(let k=0;k<g.n;k++)for(let u=0;u<g.n;u++)for(let v=0;v<g.n;v++)d[u][v]=Math.min(d[u][v],d[u][k]+d[k][v]);return d[g.source];}
function brute(g){let best=Infinity;for(let mask=0;mask<2**g.m;mask++){const es=[];for(let e=0;e<g.m;e++)if(mask&(1<<e))es.push(e);if(es.length!==g.n-1)continue;const seen=new Set([0]);for(let pass=0;pass<g.n;pass++)for(const e of es){if(seen.has(g.u[e]))seen.add(g.v[e]);if(seen.has(g.v[e]))seen.add(g.u[e]);}if(seen.size===g.n)best=Math.min(best,es.reduce((s,e)=>s+g.w[e],0));}return best;}
for(let test=0;test<36;test++){
 const n=2+test%6,edges=[];for(let v=1;v<n;v++)edges.push([v-1,v,1/(1+Math.floor(random()*30))]);
 for(let u=0;u<n;u++)for(let v=u+2;v<n&&edges.length<10;v++)if(random()<.4)edges.push([u,v,1/(1+Math.floor(random()*30))]);
 const g=E.makeGraph(n,edges,test%n),reference=floyd(g),mst=brute(g);
 for(const a of E.ALGORITHMS){const counted=E.solve(g,a,true),fast=E.solve(g,a,false);assert(E.close(counted.totalWeight,fast.totalWeight));assert(E.validate(g,counted,a).passed);if(a==="dijkstra")counted.dist.forEach((x,i)=>assert(E.close(x,reference[i])));else assert(E.close(counted.totalWeight,mst));
  const o=counted.ops;assert.equal(o.verticesProcessed,n);
  if(a!=="kruskal"){assert.equal(o.edgeChecks,2*g.m);assert.equal(o.heapPush,o.heapPop);assert.equal(o.heapPush,1+(a==="dijkstra"?o.successfulRelaxations:o.keyUpdates));assert.equal(a==="dijkstra"?o.relaxAttempts:o.keyComparisons,g.m);}
  else {assert.equal(o.finds,2*o.edgeChecks);assert.equal(o.unions,n-1);assert.equal(o.rejected+o.accepted,o.edgeChecks);}
 }
}
const bad=E.makeGraph(3,[[0,1,1],[1,2,2],[0,2,9]]),nonoptimal={tree:Uint32Array.from([0,2]),count:2,totalWeight:10};
assert.deepEqual(Array.from(E.solve(bad,"dijkstra").dist),[0,1,3]);
assert.equal(E.solve(bad,"prim").totalWeight,3);assert.equal(E.solve(bad,"kruskal").totalWeight,3);
assert(!E.validate(bad,nonoptimal,"prim").passed);
const invalid=E.solve(bad,"dijkstra",true);invalid.dist[2]+=1;assert(!E.validate(bad,invalid,"dijkstra").passed);
const a=E.prepare(full,{size:500,seed:42,fraction:.5}),b=E.prepare(full,{size:500,seed:42,fraction:.5}),c=E.prepare(full,{size:500,seed:43,fraction:.5});
assert.deepEqual(a.u,b.u);assert.deepEqual(a.v,b.v);assert.deepEqual(a.w,b.w);assert.notEqual(a.signature,c.signature);
const prefix=E.prepare(full,{size:1000,seed:42});assert.deepEqual(a.ids,prefix.ids.slice(0,500));
for(const model of E.MODELS)for(const sourceMode of ["low","median","high","random"]){
 const g=E.prepare(full,{size:100,seed:42,model,sourceMode,fraction:.25});const d=E.solve(g,"dijkstra",true),p=E.solve(g,"prim",true),k=E.solve(g,"kruskal",true);
 assert(E.validate(g,d,"dijkstra").passed);assert(E.validate(g,p,"prim").passed);assert(E.validate(g,k,"kruskal").passed);assert(E.close(p.totalWeight,k.totalWeight));
}
const custom=E.prepare(full,{size:100,sourceMode:"custom",sourceID:full.ids[1000]});assert.equal(custom.ids[custom.source],full.ids[1000]);
for(const sourceMode of ["low","median","high","random"]){const same=E.prepare(full,{size:100,sourceMode,samplingRootID:full.ids[1000]});assert.deepEqual(same.ids,custom.ids);assert.equal(same.signature,custom.signature);}
for(const algorithm of E.ALGORITHMS){const g=E.prepare(full,{size:0}),result=E.solve(g,algorithm,true);assert(E.validate(g,result,algorithm).passed);assert.equal(result.count,g.n-1);}
assert.throws(()=>E.normalize({repeats:0}));assert.throws(()=>E.normalize({seed:-1}));assert.throws(()=>E.decode(new ArrayBuffer(16)));
assert.equal(E.statistics([1,2,3,4]).median,2.5);assert.equal(E.statistics([1]).stddev,null);
const trees=E.compareTrees(full,{seed:42});assert(E.close(trees.trees.prim.weight,trees.trees.kruskal.weight));assert(trees.trees.prim.meanStretch>=1-1e-9);
console.log("PASS: dataset SHA-256 and conservation; 36 independent Floyd–Warshall / exhaustive MST tests; invalid certificates; seeded nested sampling; 3 weight models × 4 sources; full LCC certificates for all algorithms; SPT/MST and statistics.");
