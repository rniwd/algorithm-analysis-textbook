/* Benchmark implementations. Independent from the educational animation. */
(function (root) {
  "use strict";
  function createEngine() {
    const ALGORITHMS = ["dijkstra", "prim", "kruskal"];
    const SIZES = [100, 500, 1000, 2500, 5000, 10000, 20000, 0];
    const MODELS = ["frequency", "log", "unit"];
    const NONE = 0xffffffff;
    const close = (a,b) => Math.abs(a-b) <= 1e-9 * Math.max(1,Math.abs(a),Math.abs(b));
    const below = (a,b) => a < b && !close(a,b);
    function hash(x) { x = Math.imul(x ^ (x >>> 16), 0x7feb352d); x = Math.imul(x ^ (x >>> 15), 0x846ca68b); return (x ^ (x >>> 16)) >>> 0; }
    const weight = (frequency, model) => model === "unit" ? 1 : model === "log" ? 1 / Math.log1p(frequency) : 1 / frequency;
    function adjacency(n,u,v) {
      const offset = new Uint32Array(n+1);
      for(let e=0;e<u.length;e++){offset[u[e]+1]++;offset[v[e]+1]++;}
      for(let i=1;i<=n;i++)offset[i]+=offset[i-1];
      const cursor=offset.slice(), neighbors=new Uint32Array(2*u.length), edge=new Uint32Array(2*u.length);
      for(let e=0;e<u.length;e++) {let i=cursor[u[e]]++;neighbors[i]=v[e];edge[i]=e;i=cursor[v[e]]++;neighbors[i]=u[e];edge[i]=e;}
      return {offset,neighbors,edge};
    }
    function decode(buffer) {
      const view=new DataView(buffer);
      if(buffer.byteLength<16 || view.getUint32(0,true)!==0x4d4f5631 || view.getUint32(12,true)!==1)throw Error("Неверный формат MathOverflow.");
      const n=view.getUint32(4,true),m=view.getUint32(8,true);
      if(buffer.byteLength!==16+4*n+12*m)throw Error("Размер файла MathOverflow не совпадает с заголовком.");
      const column=(offset,length)=>{
        // DataView keeps the on-disk little-endian format portable.
        const a=new Uint32Array(length);for(let i=0;i<length;i++)a[i]=view.getUint32(offset+4*i,true);return a;
      };
      const ids=column(16,n),u=column(16+4*n,m),v=column(16+4*n+4*m,m),frequency=column(16+4*n+8*m,m);
      for(let e=0;e<m;e++)if(u[e]>=n||v[e]>=n||u[e]===v[e]||!frequency[e])throw Error("Некорректное ребро MathOverflow.");
      return {n,m,ids,u,v,frequency,...adjacency(n,u,v)};
    }
    function normalize(input={}) {
      const p={size:1000,fraction:1,sourceMode:"high",sourceID:0,model:"frequency",repeats:5,seed:42,algorithm:"all",suite:"all",...input};
      if(!Number.isInteger(p.size)||p.size<0||p.size>100000)throw Error("Число вершин должно быть целым неотрицательным.");
      if(!(p.fraction>0&&p.fraction<=1))throw Error("Доля рёбер должна быть от 0 до 1.");
      if(!Number.isInteger(p.seed)||p.seed<0||p.seed>0xffffffff)throw Error("Seed: целое число от 0 до 4294967295.");
      if(!Number.isInteger(p.repeats)||p.repeats<1||p.repeats>30)throw Error("Число повторов: от 1 до 30.");
      if(!MODELS.includes(p.model)||!["low","median","high","random","custom"].includes(p.sourceMode))throw Error("Неизвестная модель весов или стартовая вершина.");
      if(!["all",...ALGORITHMS].includes(p.algorithm)||!["single","all","scale","density","start","weight"].includes(p.suite))throw Error("Неизвестная серия или алгоритм.");
      if(p.algorithm==="kruskal"&&p.suite==="start")throw Error("Крускал не использует стартовую вершину. Выберите Дейкстру, Прима или все алгоритмы.");
      if(p.sourceMode==="custom"&&(!Number.isInteger(p.sourceID)||p.sourceID<0))throw Error("Укажите исходный ID пользователя.");
      return p;
    }
    function prepare(full,input) {
      const started=performance.now(),p=normalize(input),n=Math.min(p.size||full.n,full.n);
      if(n<2)throw Error("Для эксперимента нужны хотя бы две вершины.");
      let root=hash(p.seed^0x9e3779b9)%full.n;
      const samplingID=p.samplingRootID??(p.sourceMode==="custom"?p.sourceID:null);
      if(samplingID!==null) {root=full.ids.indexOf(samplingID);if(root<0)throw Error("Указанный ID отсутствует в крупнейшей компоненте.");}
      const order=new Uint32Array(n),index=new Int32Array(full.n).fill(-1),backbone=new Uint8Array(full.m);
      order[0]=root;index[root]=0;let length=1;
      for(let head=0;head<length&&length<n;head++) {
        const v=order[head],begin=full.offset[v],degree=full.offset[v+1]-begin,rotate=degree?hash(v^p.seed)%degree:0;
        for(let i=0;i<degree&&length<n;i++) {
          const pos=begin+(i+rotate)%degree,u=full.neighbors[pos];
          if(index[u]<0){index[u]=length;order[length++]=u;backbone[full.edge[pos]]=1;}
        }
      }
      if(length!==n)throw Error("Не удалось сформировать связную выборку.");
      const available=[],tree=[],other=[];
      for(let e=0;e<full.m;e++)if(index[full.u[e]]>=0&&index[full.v[e]]>=0){available.push(e);(backbone[e]?tree:other).push(e);}
      const target=Math.max(n-1,Math.round(available.length*p.fraction));
      other.sort((a,b)=>hash(a^p.seed)-hash(b^p.seed)||a-b);
      const selected=target===available.length?available:tree.concat(other.slice(0,target-tree.length)).sort((a,b)=>a-b);
      const m=selected.length,ids=new Uint32Array(n),u=new Uint32Array(m),v=new Uint32Array(m),w=new Float64Array(m),frequency=new Uint32Array(m);
      for(let i=0;i<n;i++)ids[i]=full.ids[order[i]];
      let fingerprint=hash(n^p.seed);
      for(let e=0;e<m;e++){
        const raw=selected[e];u[e]=Math.min(index[full.u[raw]],index[full.v[raw]]);v[e]=Math.max(index[full.u[raw]],index[full.v[raw]]);
        frequency[e]=full.frequency[raw];w[e]=weight(frequency[e],p.model);fingerprint=hash(fingerprint^raw^frequency[e]);
      }
      const samplingMs=performance.now()-started,building=performance.now(),csr=adjacency(n,u,v),adjacencyMs=performance.now()-building;
      const sourceStarted=performance.now(),degrees=Array.from({length:n},(_,i)=>i).sort((a,b)=>(csr.offset[a+1]-csr.offset[a])-(csr.offset[b+1]-csr.offset[b])||ids[a]-ids[b]);
      let source=p.sourceMode==="low"?degrees[0]:p.sourceMode==="median"?degrees[Math.floor(n/2)]:p.sourceMode==="high"?degrees[n-1]:p.sourceMode==="random"?hash(p.seed^0xcafebabe)%n:0;
      return {n,m,ids,u,v,w,frequency,...csr,source,parameters:p,availableEdges:available.length,samplingMs,adjacencyMs,sourceSelectionMs:performance.now()-sourceStarted,
        signature:"mix32-"+hash(fingerprint^hash(MODELS.indexOf(p.model))).toString(16).padStart(8,"0")};
    }
    class Heap {
      constructor(track){this.keys=new Float64Array(16);this.vertices=new Uint32Array(16);this.length=0;this.peak=0;this.track=track;}
      less(k,v,i){return k<this.keys[i]||(k===this.keys[i]&&v<this.vertices[i]);}
      push(k,v){
        if(this.length===this.keys.length){const keys=new Float64Array(this.keys.length*2),vs=new Uint32Array(keys.length);keys.set(this.keys);vs.set(this.vertices);this.keys=keys;this.vertices=vs;}
        let i=this.length++;
        while(i>0){const p=(i-1)>>1;if(!this.less(k,v,p))break;this.keys[i]=this.keys[p];this.vertices[i]=this.vertices[p];i=p;}
        this.keys[i]=k;this.vertices[i]=v;if(this.track&&this.length>this.peak)this.peak=this.length;
      }
      pop(){
        this.key=this.keys[0];this.vertex=this.vertices[0];const size=--this.length;if(!size)return;
        const k=this.keys[size],v=this.vertices[size];let i=0;
        while(2*i+1<size){let c=2*i+1;if(c+1<size&&this.less(this.keys[c+1],this.vertices[c+1],c))c++;
          if(k<this.keys[c]||(k===this.keys[c]&&v<=this.vertices[c]))break;
          this.keys[i]=this.keys[c];this.vertices[i]=this.vertices[c];i=c;}
        this.keys[i]=k;this.vertices[i]=v;
      }
    }
    class DSU {
      constructor(n,ops){this.parent=Uint32Array.from({length:n},(_,i)=>i);this.rank=new Uint8Array(n);this.ops=ops;}
      find(v){if(this.ops)this.ops.finds++;while(v!==this.parent[v]){this.parent[v]=this.parent[this.parent[v]];v=this.parent[v];}return v;}
      union(u,v){let a=this.find(u),b=this.find(v);if(a===b)return false;if(this.rank[a]<this.rank[b])[a,b]=[b,a];this.parent[b]=a;if(this.rank[a]===this.rank[b])this.rank[a]++;if(this.ops)this.ops.unions++;return true;}
    }
    function solve(g,algorithm,instrument=false) {
      const {n,m,u,v,w,source}=g,tree=new Uint32Array(n-1);
      const ops={edgeChecks:0,verticesProcessed:0,relaxAttempts:0,successfulRelaxations:0,keyComparisons:0,keyUpdates:0,heapPush:0,heapPop:0,maxQueueSize:0,sortComparisons:0,finds:0,unions:0,rejected:0,accepted:0};
      let count=0,totalWeight=0,estimatedBytes=0,sortMs=0;
      if(algorithm==="kruskal"){
        const order=Uint32Array.from({length:m},(_,i)=>i),dsu=new DSU(n,instrument?ops:null),start=performance.now();
        order.sort((a,b)=>{if(instrument)ops.sortComparisons++;return w[a]-w[b]||u[a]-u[b]||v[a]-v[b];});
        sortMs=performance.now()-start;
        for(let i=0;i<m;i++){
          const e=order[i];if(instrument)ops.edgeChecks++;
          if(dsu.union(u[e],v[e])){tree[count++]=e;totalWeight+=w[e];if(instrument)ops.accepted++;if(count===n-1)break;}
          else if(instrument)ops.rejected++;
        }
        if(instrument)ops.verticesProcessed=n;
        estimatedBytes=4*m+5*n+tree.byteLength;
        return {tree,count,totalWeight,ops,estimatedBytes,sortMs};
      }
      if(algorithm!=="dijkstra"&&algorithm!=="prim")throw Error("Неизвестный алгоритм");
      const dist=new Float64Array(n).fill(Infinity),parentEdge=new Uint32Array(n).fill(NONE),done=new Uint8Array(n),heap=new Heap(instrument);
      dist[source]=0;heap.push(0,source);if(instrument)ops.heapPush++;
      while(heap.length){
        heap.pop();if(instrument)ops.heapPop++;
        const key=heap.key,node=heap.vertex;if(done[node]||key!==dist[node])continue;
        done[node]=1;if(instrument)ops.verticesProcessed++;
        if(parentEdge[node]!==NONE){const e=parentEdge[node];tree[count++]=e;totalWeight+=w[e];}
        for(let pos=g.offset[node];pos<g.offset[node+1];pos++){
          const neighbor=g.neighbors[pos],e=g.edge[pos];
          if(instrument)ops.edgeChecks++;
          if(done[neighbor])continue;
          if(instrument){if(algorithm==="dijkstra")ops.relaxAttempts++;else ops.keyComparisons++;}
          const candidate=algorithm==="dijkstra"?key+w[e]:w[e];
          if(candidate<dist[neighbor]){
            dist[neighbor]=candidate;parentEdge[neighbor]=e;heap.push(candidate,neighbor);
            if(instrument){ops.heapPush++;if(algorithm==="dijkstra")ops.successfulRelaxations++;else ops.keyUpdates++;}
          }
        }
      }
      if(instrument)ops.maxQueueSize=heap.peak;
      estimatedBytes=dist.byteLength+parentEdge.byteLength+done.byteLength+tree.byteLength+heap.keys.byteLength+heap.vertices.byteLength;
      return {tree,count,totalWeight,dist,parentEdge,ops,estimatedBytes,sortMs};
    }
    function treeDistances(g,result){
      const edges=result.tree.subarray(0,result.count),u=Uint32Array.from(edges,e=>g.u[e]),v=Uint32Array.from(edges,e=>g.v[e]),csr=adjacency(g.n,u,v);
      const dist=new Float64Array(g.n).fill(Infinity),queue=new Uint32Array(g.n);let length=1;queue[0]=g.source;dist[g.source]=0;
      for(let head=0;head<length;head++){
        const node=queue[head];for(let i=csr.offset[node];i<csr.offset[node+1];i++){const next=csr.neighbors[i];if(!Number.isFinite(dist[next])){dist[next]=dist[node]+g.w[edges[csr.edge[i]]];queue[length++]=next;}}
      }
      return {dist,reached:length};
    }
    function validate(g,result,algorithm){
      function fail(message){return {passed:false,message};}
      if(result.count!==g.n-1)return fail("В связном графе ожидается V − 1 ребро.");
      const seen=new Set(),dsu=new DSU(g.n);let sum=0;
      for(let i=0;i<result.count;i++){
        const e=result.tree[i];if(e>=g.m||seen.has(e))return fail("В дереве есть отсутствующее или повторное ребро.");seen.add(e);
        if(!dsu.union(g.u[e],g.v[e]))return fail("В дереве обнаружен цикл.");sum+=g.w[e];
      }
      if(!close(sum,result.totalWeight))return fail("Суммарный вес не соответствует рёбрам дерева.");
      const paths=treeDistances(g,result);if(paths.reached!==g.n)return fail("Дерево не связывает все вершины.");
      if(algorithm==="dijkstra"){
        if(result.dist[g.source]!==0)return fail("Расстояние источника не равно нулю.");
        for(let i=0;i<g.n;i++)if(!Number.isFinite(result.dist[i])||result.dist[i]<0||!close(result.dist[i],paths.dist[i]))return fail("Восстановленный путь не соответствует расстоянию.");
        for(let e=0;e<g.m;e++)if(below(result.dist[g.u[e]]+g.w[e],result.dist[g.v[e]])||below(result.dist[g.v[e]]+g.w[e],result.dist[g.u[e]]))return fail("Нарушено условие оптимальности ребра.");
        return {passed:true,message:"Passed · пути восстановлены, условия оптимальности выполнены (ε = 10⁻⁹)."};
      }
      // Independent MST certificate: every graph edge is at least as heavy as
      // the maximum tree edge on its endpoints' path (binary lifting).
      const n=g.n,levels=Math.ceil(Math.log2(n))+1,edges=result.tree.subarray(0,result.count);
      const csr=adjacency(n,Uint32Array.from(edges,e=>g.u[e]),Uint32Array.from(edges,e=>g.v[e]));
      const up=Array.from({length:levels},()=>new Uint32Array(n)),mx=Array.from({length:levels},()=>new Float64Array(n));
      const depth=new Int32Array(n).fill(-1),queue=new Uint32Array(n);queue[0]=g.source;depth[g.source]=0;let length=1;up[0][g.source]=g.source;
      for(let head=0;head<length;head++){const node=queue[head];for(let i=csr.offset[node];i<csr.offset[node+1];i++){const next=csr.neighbors[i];if(depth[next]<0){depth[next]=depth[node]+1;up[0][next]=node;mx[0][next]=g.w[edges[csr.edge[i]]];queue[length++]=next;}}}
      for(let k=1;k<levels;k++)for(let node=0;node<n;node++){const mid=up[k-1][node];up[k][node]=up[k-1][mid];mx[k][node]=Math.max(mx[k-1][node],mx[k-1][mid]);}
      function maximum(a,b){let answer=0;if(depth[a]<depth[b])[a,b]=[b,a];const diff=depth[a]-depth[b];
        for(let k=0;k<levels;k++)if(diff&(1<<k)){answer=Math.max(answer,mx[k][a]);a=up[k][a];}
        if(a===b)return answer;
        for(let k=levels-1;k>=0;k--)if(up[k][a]!==up[k][b]){answer=Math.max(answer,mx[k][a],mx[k][b]);a=up[k][a];b=up[k][b];}
        return Math.max(answer,mx[0][a],mx[0][b]);}
      for(let e=0;e<g.m;e++)if(below(g.w[e],maximum(g.u[e],g.v[e])))return fail("Остов не минимален: нарушено свойство цикла.");
      return {passed:true,message:"Passed · V − 1, связность, отсутствие циклов и независимый сертификат минимальности (ε = 10⁻⁹)."};
    }
    function statistics(samples){
      const sorted=samples.slice().sort((a,b)=>a-b),n=samples.length,mean=samples.reduce((s,x)=>s+x,0)/n;
      const quantile=q=>{const pos=(n-1)*q,lo=Math.floor(pos),hi=Math.ceil(pos);return sorted[lo]+(sorted[hi]-sorted[lo])*(pos-lo);};
      return {samples,mean,median:quantile(.5),min:sorted[0],max:sorted[n-1],stddev:n>1?Math.sqrt(samples.reduce((s,x)=>s+(x-mean)**2,0)/(n-1)):null,q1:quantile(.25),q3:quantile(.75)};
    }
    async function measure(g,algorithms,repeats){
      const samples={},sortSamples={},rows={},batches={},treeEdges={};
      for(const a of algorithms){samples[a]=[];sortSamples[a]=[];const start=performance.now();solve(g,a,false);const elapsed=performance.now()-start;batches[a]=elapsed<.5?Math.min(64,Math.max(1,Math.ceil(2/Math.max(elapsed,.01)))):1;}
      for(let repeat=0;repeat<repeats;repeat++){
        for(let offset=0;offset<algorithms.length;offset++){
          const a=algorithms[(repeat+offset)%algorithms.length],start=performance.now();let sorting=0;
          for(let batch=0;batch<batches[a];batch++)sorting+=solve(g,a,false).sortMs;
          const ms=(performance.now()-start)/batches[a];samples[a].push(ms);if(a==="kruskal")sortSamples[a].push(sorting/batches[a]);
        }
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      const validationStart=performance.now();
      for(const a of algorithms){
        const result=solve(g,a,true),validation=validate(g,result,a),paths=treeDistances(g,result),timing=statistics(samples[a]);
        treeEdges[a]=result.tree.slice(0,result.count);
        const distance=Array.from(paths.dist).filter((_,i)=>i!==g.source),meanDistance=distance.reduce((s,x)=>s+x,0)/distance.length;
        timing.batchSize=batches[a];
        rows[a]={timing,ops:result.ops,estimatedBytes:result.estimatedBytes,memoryMethod:"estimated-numeric-capacity-excludes-runtime-overhead",
          throughput:timing.median>0?result.ops.edgeChecks/(timing.median/1000):null,
          sorting:a==="kruskal"?statistics(sortSamples[a]):null,validation,
          result:{vertices:paths.reached,edges:result.count,weight:result.totalWeight,meanDistance,maxDistance:Math.max(...distance),
            edgeSignature:hash(Array.from(result.tree.subarray(0,result.count)).sort((x,y)=>x-y).reduce((s,e)=>hash(s^e),0)).toString(16)}};
      }
      if(rows.prim&&rows.kruskal&&!close(rows.prim.result.weight,rows.kruskal.result.weight)){
        rows.prim.validation={passed:false,message:"Failed · веса Прима и Крускала не совпали."};rows.kruskal.validation=rows.prim.validation;
      }
      return {algorithms:rows,validationMs:performance.now()-validationStart,treeEdges};
    }
    function describe(g){return {n:g.n,m:g.m,density:2*g.m/(g.n*(g.n-1)),availableEdges:g.availableEdges,actualFraction:g.m/g.availableEdges,
      sourceLocal:g.source,sourceID:g.ids[g.source],sourceDegree:g.offset[g.source+1]-g.offset[g.source],signature:g.signature,
      samplingMs:g.samplingMs,adjacencyMs:g.adjacencyMs,sourceSelectionMs:g.sourceSelectionMs,parameters:g.parameters};}
    function compareTrees(full,input){
      const g=prepare(full,{...input,size:18,fraction:1}),trees={},sets={};
      const shortest=solve(g,"dijkstra",true),reference=treeDistances(g,shortest).dist;
      for(const a of ALGORITHMS){
        const result=a==="dijkstra"?shortest:solve(g,a,true),paths=treeDistances(g,result).dist,stretch=[];
        for(let i=0;i<g.n;i++)if(i!==g.source)stretch.push(paths[i]/reference[i]);
        const distances=Array.from(paths).filter((_,i)=>i!==g.source);
        trees[a]={edges:Array.from(result.tree.subarray(0,result.count)),weight:result.totalWeight,
          meanDistance:distances.reduce((s,x)=>s+x,0)/distances.length,maxDistance:Math.max(...distances),
          meanStretch:stretch.reduce((s,x)=>s+x,0)/stretch.length,maxStretch:Math.max(...stretch),
          distances:Array.from(paths),validation:validate(g,result,a)};
        sets[a]=new Set(trees[a].edges);
      }
      const overlap={};
      for(const a of ALGORITHMS)for(const b of ALGORITHMS)overlap[a+":"+b]=trees[a].edges.filter(e=>sets[b].has(e)).length/(g.n-1);
      return {graph:describe(g),ids:Array.from(g.ids),edges:Array.from({length:g.m},(_,e)=>[g.u[e],g.v[e],g.w[e],g.frequency[e]]),trees,overlap};
    }
    async function run(full,input,progress){
      const p=normalize(input);if(p.sourceMode==="custom")p.samplingRootID=p.sourceID;
      const algs=p.algorithm==="all"?ALGORITHMS:[p.algorithm],plan=[{kind:"baseline",params:p}];
      const includes=kind=>p.suite==="all"||p.suite===kind;
      if(includes("scale"))for(const size of SIZES)if(!size||size<=full.n)plan.push({kind:"scale",params:{...p,size}});
      if(includes("density"))for(const fraction of [.25,.5,1])plan.push({kind:"density",params:{...p,fraction}});
      if(includes("start"))for(const sourceMode of ["low","median","high","random"])plan.push({kind:"start",params:{...p,sourceMode},algs:algs.filter(a=>a!=="kruskal")});
      if(includes("weight"))for(const model of MODELS)plan.push({kind:"weight",params:{...p,model}});
      const records=[],baselineEdges={};
      for(let i=0;i<plan.length;i++){
        const item=plan[i],selectedAlgs=item.algs||algs;if(!selectedAlgs.length)continue;
        if(progress)progress({progress:i/plan.length,kind:item.kind,stage:"prepare",size:item.params.size});
        const g=prepare(full,item.params),measured=await measure(g,selectedAlgs,p.repeats),{treeEdges,...result}=measured;
        if(item.kind==="baseline")for(const a of selectedAlgs)baselineEdges[a]=new Set(treeEdges[a]);
        if(["baseline","start","weight"].includes(item.kind))for(const a of selectedAlgs)if(baselineEdges[a]){
          result.algorithms[a].result.edgeOverlapBaseline=Array.from(treeEdges[a]).filter(e=>baselineEdges[a].has(e)).length/(g.n-1);
        }
        records.push({kind:item.kind,graph:describe(g),...result});
        if(progress)progress({progress:(i+1)/plan.length,kind:item.kind,stage:"measured",size:g.n});
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      const treeComparison=compareTrees(full,p);
      return {schemaVersion:2,createdAt:new Date().toISOString(),parameters:p,records,treeComparison,
        method:{warmups:1,repeats:p.repeats,primary:"median",adaptiveBatch:"1..64 complete algorithm calls per sample; normalized per call; batchSize recorded",stddev:"sample (n-1); null when repeats=1",counters:"separate untimed run",memory:"estimated numeric buffer capacities; not RSS or measured peak",tolerance:1e-9}};
    }
    function makeGraph(n,edges,source=0){const u=Uint32Array.from(edges,e=>e[0]),v=Uint32Array.from(edges,e=>e[1]),w=Float64Array.from(edges,e=>e[2]);return {n,m:edges.length,u,v,w,source,...adjacency(n,u,v)};}
    return {decode,normalize,prepare,solve,validate,statistics,measure,describe,treeDistances,compareTrees,run,makeGraph,close,weight,hash,ALGORITHMS,SIZES,MODELS};
  }
  const engine=createEngine();
  engine.workerSource="const engine=("+createEngine.toString()+")();let full=null;onmessage=async function(e){try{const input=e.data;let downloadMs=0,decodeMs=0;if(!full){postMessage({stage:'loading',progress:0});let buffer=input.buffer;if(!buffer){const start=performance.now(),response=await fetch(input.url);if(!response.ok)throw Error('HTTP '+response.status+' при загрузке MathOverflow');buffer=await response.arrayBuffer();downloadMs=performance.now()-start;}const start=performance.now();full=engine.decode(buffer);decodeMs=performance.now()-start;}const result=await engine.run(full,input.parameters,p=>postMessage(p));result.loading={downloadMs,decodeMs,reused:downloadMs===0&&decodeMs===0};postMessage({result});}catch(error){postMessage({error:error.message});}};";
  root.MathOverflowEngine=engine;
  if(typeof module!=="undefined"&&module.exports)module.exports=engine;
})(globalThis);
