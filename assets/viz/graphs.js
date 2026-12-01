/* MathOverflow laboratory controller. The dataset is loaded only on demand. */
(function(){
 "use strict";
 document.addEventListener('DOMContentLoaded',function(){
  const $=id=>document.getElementById(id),E=globalThis.MathOverflowEngine,M=globalThis.MATHOVERFLOW_META,reference=globalThis.MATHOVERFLOW_REFERENCE;
  if(!E||!M||!reference){$('mo-status').textContent='Не удалось загрузить метаданные или отчёт. Проверьте папки assets и data.';$('mo-run').disabled=true;return;}
  const names={dijkstra:'Дейкстра',prim:'Прим',kruskal:'Крускал'},colors={dijkstra:'var(--dijkstra)',prim:'var(--prim)',kruskal:'var(--kruskal)'};
  const kinds={baseline:'Один граф',scale:'Масштабируемость',density:'Плотность',start:'Стартовая вершина',weight:'Модели весов'};
  const models={frequency:'1 / frequency',log:'1 / log(1 + frequency)',unit:'w = 1'};
  const sources={low:'минимальная степень',median:'медианная степень',high:'максимальная степень',random:'случайный старт',custom:'свой ID'};
  const opNames={edgeChecks:'Просмотры рёбер',verticesProcessed:'Обработанные вершины',relaxAttempts:'Попытки релаксации',successfulRelaxations:'Успешные релаксации',keyComparisons:'Проверки ключа',keyUpdates:'Улучшения ключа',heapPush:'Добавления в очередь',heapPop:'Извлечения из очереди',maxQueueSize:'Максимальный размер очереди',sortComparisons:'Сравнения сортировки',finds:'DSU find',unions:'Успешные DSU union',rejected:'Отклонённые рёбра (цикл)',accepted:'Принятые рёбра'};
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=(n,d=3)=>n==null?'—':!Number.isFinite(n)?'∞':n!==0&&Math.abs(n)<.0001?n.toExponential(2).replace('.',','):n.toLocaleString('ru-RU',{maximumFractionDigits:d});
  const tick=n=>Math.abs(n)>=1e6?fmt(n/1e6,1)+'M':Math.abs(n)>=1e3?fmt(n/1e3,1)+'k':fmt(n,2);
  const date=s=>new Date(s).toLocaleString('ru-RU',{timeZone:'Asia/Almaty'})+' · Алматы';
  let report=reference,live=null,recordIndex=0,worker=null,workerURL=null,workerReady=false,running=false,job=0,fallbackPromise=null;
  const selected=()=>report.records[recordIndex]||report.records[0];
  const algorithms=record=>E.ALGORITHMS.filter(a=>record.algorithms[a]);
  function table(headers,rows,caption=''){
   return '<table class="mo-stat-table">'+(caption?'<caption>'+esc(caption)+'</caption>':'')+'<thead><tr>'+headers.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((x,i)=>i?'<td>'+x+'</td>':'<th scope="row">'+x+'</th>').join('')+'</tr>').join('')+'</tbody></table>';
  }
  function empty(id,message){$(id).innerHTML='<div class="mo-empty">'+esc(message)+'</div>';}
  function svgStart(title,width=420,height=260){return '<svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+esc(title)+'"><title>'+esc(title)+'</title>';}
  function barChart(id,entries,unit,title){
   if(!entries.length){empty(id,'Для выбранных алгоритмов этот показатель не используется.');return;}
   const W=420,H=260,L=60,R=20,T=34,B=48,pw=W-L-R,ph=H-T-B,max=Math.max(...entries.map(e=>e.value),0)*1.18||1;
   let svg=svgStart(title),y=v=>T+ph-v/max*ph;
   for(let i=0;i<=4;i++){const v=max*i/4;svg+='<line class="gl-grid" x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'"/><text x="'+(L-8)+'" y="'+(y(v)+5)+'" text-anchor="end">'+tick(v)+'</text>';}
   svg+='<text x="'+L+'" y="18">'+esc(unit)+'</text>';
   const slot=pw/entries.length,bw=Math.min(60,slot*.65),stride=Math.max(1,Math.ceil(entries.length/5));
   entries.forEach((entry,i)=>{const x=L+slot*(i+.5),yy=y(entry.value),tip=entry.tip||entry.label+': '+fmt(entry.value,5)+' '+unit;
    svg+='<rect x="'+(x-bw/2)+'" y="'+yy+'" width="'+bw+'" height="'+Math.max(0,T+ph-yy)+'" rx="3" fill="'+(entry.color||'var(--accent)')+'"><title>'+esc(tip)+'</title></rect>';
    if(entries.length<=3)svg+='<text class="mo-chart-value" x="'+x+'" y="'+(yy-8)+'" text-anchor="middle">'+fmt(entry.value)+'</text>';
    if(i%stride===0||entries.length<=3)svg+='<text x="'+x+'" y="'+(H-20)+'" text-anchor="middle">'+esc(entry.label)+'</text>';
   });
   $(id).innerHTML=svg+'</svg>';
  }
  function lineChart(id,records,metric,xkey,title){
   if(!records.length){empty(id,'Запустите соответствующую серию экспериментов.');return;}
   const value=row=>metric==='memory'?row.estimatedBytes/1024:metric==='edges'?row.ops.edgeChecks:row.timing.median;
   const unit=metric==='memory'?'КиБ · оценка':metric==='edges'?'просмотры':'мс';
   const xvalue=r=>xkey==='density'?r.graph.density*100:r.graph[xkey];
   records=records.slice().sort((a,b)=>xvalue(a)-xvalue(b));
   const entries=records.flatMap(r=>algorithms(r).map(a=>value(r.algorithms[a]))),maxY=Math.max(...entries,0)*1.12||1;
   const xs=records.map(xvalue),minX=Math.min(...xs),maxX=Math.max(...xs),L=60,T=34,pw=340,ph=178;
   const x=v=>L+(maxX===minX?.5:(v-minX)/(maxX-minX))*pw,y=v=>T+ph-v/maxY*ph;
   let svg=svgStart(title,420,280);
   for(let i=0;i<=4;i++){const v=maxY*i/4;svg+='<line class="gl-grid" x1="'+L+'" x2="400" y1="'+y(v)+'" y2="'+y(v)+'"/><text x="52" y="'+(y(v)+5)+'" text-anchor="end">'+tick(v)+'</text>';}
   svg+='<text x="60" y="18">'+unit+'</text>';
   let last=-Infinity;
   xs.forEach((v,i)=>{if(x(v)-last<54&&i!==xs.length-1)return;if(i&&v===xs[i-1])return;last=x(v);svg+='<text x="'+x(v)+'" y="239" text-anchor="middle">'+tick(v)+'</text>';});
   svg+='<text x="230" y="269" text-anchor="middle">'+(xkey==='density'?'Плотность ρ, %':xkey==='n'?'Вершины V':'Рёбра E')+'</text>';
   E.ALGORITHMS.forEach(a=>{
    const points=records.filter(r=>r.algorithms[a]);if(!points.length)return;
    svg+='<polyline stroke="'+colors[a]+'" points="'+points.map(r=>x(xvalue(r))+','+y(value(r.algorithms[a]))).join(' ')+'"/>';
    points.forEach(r=>{const row=r.algorithms[a],tip=names[a]+': '+fmt(value(row),5)+' '+unit+'; V='+r.graph.n+'; E='+r.graph.m+'; ρ='+fmt(r.graph.density*100,5)+' %';svg+='<circle fill="'+colors[a]+'" cx="'+x(xvalue(r))+'" cy="'+y(value(row))+'" r="4"><title>'+esc(tip)+'</title></circle>';});
   });
   $(id).innerHTML=svg+'</svg>';
  }
  function runtimeChart(record){
   const list=algorithms(record),max=Math.max(...list.map(a=>record.algorithms[a].timing.max))*1.1||1,x=v=>118+v/max*280;
   let svg=svgStart('Разброс времени выполнения: минимум, квартили, медиана, максимум',420,230);
   list.forEach((a,i)=>{const t=record.algorithms[a].timing,y=48+i*52;
    svg+='<text x="108" y="'+(y+5)+'" text-anchor="end">'+names[a]+'</text><line stroke="'+colors[a]+'" x1="'+x(t.min)+'" x2="'+x(t.max)+'" y1="'+y+'" y2="'+y+'"/><rect x="'+x(t.q1)+'" y="'+(y-11)+'" width="'+Math.max(1,x(t.q3)-x(t.q1))+'" height="22" fill="'+colors[a]+'" fill-opacity=".18" stroke="'+colors[a]+'"/><line stroke="'+colors[a]+'" stroke-width="3" x1="'+x(t.median)+'" x2="'+x(t.median)+'" y1="'+(y-13)+'" y2="'+(y+13)+'"/>';
    for(const v of [t.min,t.max])svg+='<line stroke="'+colors[a]+'" x1="'+x(v)+'" x2="'+x(v)+'" y1="'+(y-7)+'" y2="'+(y+7)+'"/>';
    for(const v of t.samples)svg+='<circle fill="'+colors[a]+'" cx="'+x(v)+'" cy="'+(y+20)+'" r="2.5"><title>'+esc(names[a]+': '+fmt(v,5)+' мс')+'</title></circle>';
   });
   for(let i=0;i<=4;i++)svg+='<text x="'+x(max*i/4)+'" y="216" text-anchor="middle">'+fmt(max*i/4,2)+'</text>';
   $('mo-runtime-chart').innerHTML=svg+'</svg>';
  }
  function renderDataset(){
   const o=M.original,p=M.preprocessing;
   $('mo-dataset-stats').innerHTML=[[o.vertices,'Пользователей'],[o.temporalInteractions,'Временных событий'],[o.uniqueDirectedEdges,'Направленных пар'],[o.publishedSpanDays,'Дней наблюдений · SNAP']].map(([n,label])=>'<div><strong>'+fmt(n,0)+'</strong><span>'+label+'</span></div>').join('');
   $('mo-period').textContent=o.firstUTC.replace('T',' ').replace('+00:00',' UTC')+' — '+o.lastUTC.replace('T',' ').replace('+00:00',' UTC')+'. По официальной странице — 2 350 дней; точный размах файла — '+fmt(o.exactSpanDays,3)+' суток.';
   $('mo-raw-lines').textContent='SRC DST UNIXTS\n'+M.examples.map(e=>e.source+' '+e.destination+' '+e.timestamp).join('\n');
   $('mo-raw-table').innerHTML=table(['SRC','DST','UNIXTS','Дата UTC'],M.examples.map(e=>[e.source,e.destination,e.timestamp,esc(e.utc)]));
   $('mo-preprocessing-table').innerHTML=table(['Характеристика','Исходный файл','После агрегации','Крупнейшая компонента'],[
    ['Вершины',fmt(o.vertices,0),fmt(p.vertices,0),fmt(p.lccVertices,0)],
    ['События / сумма частот',fmt(o.temporalInteractions,0),fmt(p.retainedInteractions,0),fmt(p.lccInteractions,0)],
    ['Уникальные рёбра',fmt(o.uniqueDirectedEdges,0)+' · направленные',fmt(p.uniqueUndirectedEdges,0)+' · неориентированные',fmt(p.lccEdges,0)+' · неориентированные'],
    ['Слабые / обычные компоненты¹',fmt(p.components,0),fmt(p.components,0),'1'],
    ['События self-loop',fmt(p.removedSelfLoops,0),'0','0'],
    ['Объединено повторных событий','—',fmt(p.mergedInteractions,0),fmt(p.lccInteractions-p.lccEdges,0)],
   ],'Фактический расчёт Python · ¹ слабые компоненты исходного графа считаются без направления и с сохранением всех вершин');
   $('mo-data-version').textContent='Версия: '+M.version+'. SHA-256 исходного архива: '+M.sourceSha256+'. Исключено вне LCC: '+p.excludedVertices+' вершин и '+p.excludedEdges+' неориентированных рёбер. Сумма частот после удаления петель совпадает с числом оставшихся событий.';
   barChart('mo-degree-chart',M.degreeHistogram.map(b=>({label:b.label,value:b.count,tip:'Степень '+b.label+': '+fmt(b.count,0)+' пользователей'})),'пользователи','Распределение степеней крупнейшей компоненты');
  }
  function renderWeightHistogram(model){
   const bins=model==='unit'?[{label:'1',value:M.preprocessing.lccEdges,tip:'Все '+M.preprocessing.lccEdges+' рёбер имеют вес 1'}]:M.frequencyHistogram.slice().reverse().map(b=>{
    const low=E.weight(b.hi-1,model),high=E.weight(b.lo,model);
    return {label:fmt(high,3),value:b.count,tip:'Частота '+b.label+'; вес от '+fmt(low,6)+' до '+fmt(high,6)+'; рёбер '+fmt(b.count,0)};
   });
   $('mo-weight-hist-caption').textContent='Вся LCC · модель '+models[model]+' · подписи: верхняя граница веса';
   barChart('mo-weight-chart',bins,'рёбра','Распределение весов, модель '+models[model]);
  }
  function renderCards(record){
   $('gl-results').innerHTML=algorithms(record).map(a=>{const row=record.algorithms[a],t=row.timing;
    return '<article class="gl-result" style="--algorithm:'+colors[a]+'"><h3>'+names[a]+'</h3><p class="gl-task">'+(a==='dijkstra'?'SSSP · дерево путей':'MST · минимальный остов')+'</p><div class="gl-time">'+fmt(t.median)+' <small>мс</small></div><dl><div><dt>Память · оценка</dt><dd>'+fmt(row.estimatedBytes/1024)+' КиБ</dd></div><div><dt>Вес '+(a==='dijkstra'?'SPT':'MST')+'</dt><dd>'+fmt(row.result.weight)+'</dd></div><div><dt>Станд. отклонение</dt><dd>'+fmt(t.stddev)+' мс</dd></div></dl><div class="'+(row.validation.passed?'gl-valid':'gl-invalid')+'">'+(row.validation.passed?'✓ Passed':'✕ Failed')+'</div></article>';
   }).join('');
  }
  function applicable(a,key){return key==='edgeChecks'||key==='verticesProcessed'||['heapPush','heapPop','maxQueueSize'].includes(key)&&a!=='kruskal'||['relaxAttempts','successfulRelaxations'].includes(key)&&a==='dijkstra'||['keyComparisons','keyUpdates'].includes(key)&&a==='prim'||['sortComparisons','finds','unions','rejected','accepted'].includes(key)&&a==='kruskal';}
  function renderOperations(){
   const r=selected(),algs=algorithms(r),key=$('mo-operation').value;
   barChart('mo-operations-chart',algs.filter(a=>applicable(a,key)).map(a=>({label:names[a],value:r.algorithms[a].ops[key],color:colors[a]})),'операции',opNames[key]);
   $('mo-operations-table').innerHTML=table(['Операция',...algs.map(a=>names[a])],Object.keys(opNames).map(k=>[opNames[k],...algs.map(a=>applicable(a,k)?fmt(r.algorithms[a].ops[k],0):'—')]));
  }
  function renderSeries(){
   const metric=$('mo-chart-metric').value,axis=$('mo-scale-axis').value,scale=report.records.filter(r=>r.kind==='scale'),density=report.records.filter(r=>r.kind==='density');
   lineChart('mo-scale-chart',scale,metric,axis,'Масштабируемость: '+metric);
   lineChart('mo-density-chart',density,metric,'density','Влияние плотности: '+metric);
   $('mo-scale-interpretation').textContent=scale.length?'Различаются V и E; остальные опорные параметры отчёта фиксированы. Модель '+models[scale[0].graph.parameters.model]+', seed '+scale[0].graph.parameters.seed+'.':'Для зависимости от размера нужна серия «Масштабируемость».';
   $('mo-density-interpretation').textContent=density.length?'Фиксированы '+density[0].graph.n+' вершин и модель '+models[density[0].graph.parameters.model]+'. Фактические плотности учитывают сохранение BFS-дерева.':'Для зависимости от плотности нужна серия «Плотность».';
   const list=[...scale,...density];
   $('mo-chart-table').innerHTML=list.length?table(['Серия','V','E','ρ, %','Модель','Источник ID','Алгоритм','Медиана, мс','Память, КиБ · оценка','Просмотры рёбер'],list.flatMap(r=>algorithms(r).map(a=>[kinds[r.kind],fmt(r.graph.n,0),fmt(r.graph.m,0),fmt(r.graph.density*100,5),models[r.graph.parameters.model],r.graph.sourceID,names[a],fmt(r.algorithms[a].timing.median),fmt(r.algorithms[a].estimatedBytes/1024),fmt(r.algorithms[a].ops.edgeChecks,0)]))):'<p>В этом отчёте нет серий масштабируемости и плотности.</p>';
   for(const [kind,id,caption] of [['start','mo-start-table','Стартовая вершина · один граф'],['weight','mo-model-table','Модель весов · одни вершины и рёбра']]){
    const records=report.records.filter(r=>r.kind===kind);
    $(id).innerHTML=records.length?table(['Сценарий','Источник ID / степень','Алгоритм','Медиана, мс','Очередь: + / − / max','Вес дерева','Среднее расстояние','Общие рёбра с опорным деревом','Отпечаток дерева'],records.flatMap(r=>algorithms(r).map(a=>{
     const row=r.algorithms[a],o=row.ops;
     return [kind==='start'?sources[r.graph.parameters.sourceMode]:models[r.graph.parameters.model],r.graph.sourceID+' / '+r.graph.sourceDegree,names[a],fmt(row.timing.median),a==='kruskal'?'—':fmt(o.heapPush,0)+' / '+fmt(o.heapPop,0)+' / '+fmt(o.maxQueueSize,0),fmt(row.result.weight),fmt(row.result.meanDistance),fmt(row.result.edgeOverlapBaseline*100,1)+' %',esc(row.result.edgeSignature)];
    })),caption):'<p class="gl-caption">Серия «'+(kind==='start'?'Стартовая вершина':'Модели весов')+'» не выполнялась. Выберите её или «Все серии» в параметрах.</p>';
   }
  }
  function renderTrees(){
   const comparison=report.treeComparison,a=$('mo-tree-algorithm').value,g=comparison.graph,tree=comparison.trees[a],source=g.sourceLocal;
   const positions=comparison.ids.map((_,i)=>i===source?[350,205]:null);let index=0;
   comparison.ids.forEach((_,i)=>{if(i===source)return;const angle=2*Math.PI*index++/(g.n-1)-Math.PI/2;positions[i]=[350+275*Math.cos(angle),205+165*Math.sin(angle)];});
   let svg=svgStart('Реальный подграф MathOverflow: '+names[a]+', '+g.n+' пользователей',700,420);
   function edge(e,overlay){const [u,v,w,f]=comparison.edges[e],[x1,y1]=positions[u],[x2,y2]=positions[v];return '<line class="'+(overlay?'mo-spt-overlay':'mo-tree-edge')+'" x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'"><title>'+esc('ID '+comparison.ids[u]+' – '+comparison.ids[v]+': частота '+f+', вес '+fmt(w,6))+'</title></line>';}
   if($('mo-tree-overlay').checked&&a!=='dijkstra')for(const e of comparison.trees.dijkstra.edges)svg+=edge(e,true);
   for(const e of tree.edges)svg+=edge(e,false);
   positions.forEach(([x,y],i)=>{svg+='<g tabindex="0"><title>'+esc('Вершина '+i+', пользователь ID '+comparison.ids[i]+', расстояние '+fmt(tree.distances[i],6)+(i===source?', источник':''))+'</title><circle class="mo-tree-node'+(i===source?' mo-tree-source':'')+'" cx="'+x+'" cy="'+y+'" r="14"/><text'+(i===source?' class="mo-source-label"':'')+' x="'+x+'" y="'+y+'">'+i+'</text></g>';});
   $('mo-tree-graph').style.setProperty('--algorithm',colors[a]);$('mo-tree-graph').innerHTML=svg+'</svg>';
   $('mo-tree-caption').textContent='Источник: вершина '+source+' / пользователь ID '+g.sourceID+'. V = '+g.n+', E исходного подграфа = '+g.m+'. Модель '+models[g.parameters.model]+', seed '+g.parameters.seed+'. Числа в узлах — локальные индексы; исходный ID, частота и вес — в подсказках. SPT и все MST используют один источник.';
   $('mo-tree-table').innerHTML=table(['Показатель',...E.ALGORITHMS.map(x=>names[x])],[
    ['Вершины',...E.ALGORITHMS.map(()=>g.n)],['Рёбра дерева',...E.ALGORITHMS.map(x=>comparison.trees[x].edges.length)],
    ['Суммарный вес',...E.ALGORITHMS.map(x=>fmt(comparison.trees[x].weight,5))],['Среднее расстояние от источника',...E.ALGORITHMS.map(x=>fmt(comparison.trees[x].meanDistance,5))],
    ['Максимальное расстояние',...E.ALGORITHMS.map(x=>fmt(comparison.trees[x].maxDistance,5))],['Средний stretch',...E.ALGORITHMS.map(x=>fmt(comparison.trees[x].meanStretch,5))],
    ['Максимальный stretch',...E.ALGORITHMS.map(x=>fmt(comparison.trees[x].maxStretch,5))],['Рёбра, совпавшие с SPT',...E.ALGORITHMS.map(x=>fmt(comparison.overlap[x+':dijkstra']*100,1)+' %')],
   ]);
   $('mo-overlap-table').innerHTML=table(['Совпадение рёбер',...E.ALGORITHMS.map(x=>names[x])],E.ALGORITHMS.map(x=>[names[x],...E.ALGORITHMS.map(y=>fmt(comparison.overlap[x+':'+y]*100,1)+' %')]),'Число общих рёбер / (V − 1)');
   $('mo-tree-ids').innerHTML=table(['Локальная вершина','Исходный ID MathOverflow'],comparison.ids.map((id,i)=>[i,id]));
  }
  function renderComparison(){
   const r=selected(),algs=algorithms(r),row=(title,fn)=>[title,...algs.map(a=>fn(r.algorithms[a],a))];
   $('mo-comparison-table').innerHTML=table(['Метрика',...algs.map(a=>names[a])],[
    row('Задача',(_,a)=>a==='dijkstra'?'SSSP':'MST'),row('Медиана времени, мс',x=>fmt(x.timing.median)),row('Среднее время, мс',x=>fmt(x.timing.mean)),
    row('Минимум, мс',x=>fmt(x.timing.min)),row('Максимум, мс',x=>fmt(x.timing.max)),row('Выборочное стандартное отклонение, мс',x=>fmt(x.timing.stddev)),
    row('Повторы',x=>x.timing.samples.length),row('Память, КиБ · Estimated',x=>fmt(x.estimatedBytes/1024)),row('Просмотры рёбер',x=>fmt(x.ops.edgeChecks,0)),
    row('Обработанные вершины',x=>fmt(x.ops.verticesProcessed,0)),row('Выбранные рёбра',x=>fmt(x.result.edges,0)),row('Throughput, просмотров/с',x=>fmt(x.throughput,0)),
    row('Вес результата', (x,a)=>(a==='dijkstra'?'SPT: ':'MST: ')+fmt(x.result.weight,5)),row('Достижимые / включённые вершины',x=>fmt(x.result.vertices,0)),
    row('Среднее расстояние по дереву',x=>fmt(x.result.meanDistance,5)),row('Максимальное расстояние по дереву',x=>fmt(x.result.maxDistance,5)),
    row('Медиана сортировки, мс',(x,a)=>a==='kruskal'?fmt(x.sorting.median):'—'),
    row('Масштабируемость',(_,a)=>{const runs=report.records.filter(x=>x.kind==='scale'&&x.algorithms[a]);return runs.length?runs.length+' измеренных размеров':'Серия не выполнялась';}),
    row('Корректность',x=>x.validation.passed?'Passed':'Failed: '+esc(x.validation.message)),
   ],'Один фактически измеренный граф · источник и модель указаны над результатами');
   renderAllRuns();
  }
  function renderAllRuns(){
   const runs=report.records.flatMap(r=>algorithms(r).map(a=>({record:r,a,row:r.algorithms[a]}))),sort=$('mo-sort').value;
   runs.sort((x,y)=>sort==='median'?x.row.timing.median-y.row.timing.median:sort==='memory'?x.row.estimatedBytes-y.row.estimatedBytes:sort==='vertices'?x.record.graph.n-y.record.graph.n:x.a.localeCompare(y.a));
   $('mo-all-runs').innerHTML=table(['Серия','Алгоритм','V','E','Модель','Источник ID','Медиана, мс','σ, мс','Память, КиБ · оценка','Вес SPT / MST','Проверка'],runs.map(({record:r,a,row})=>[kinds[r.kind],names[a],fmt(r.graph.n,0),fmt(r.graph.m,0),models[r.graph.parameters.model],r.graph.sourceID,fmt(row.timing.median),fmt(row.timing.stddev),fmt(row.estimatedBytes/1024),fmt(row.result.weight),row.validation.passed?'Passed':'Failed']));
  }
  function renderFindings(){
   const r=selected(),items=[],p=r.algorithms.prim,k=r.algorithms.kruskal;
   if(p&&k)items.push(E.close(p.result.weight,k.result.weight)?'На выбранном графе Прим и Крускал получили одинаковый оптимальный вес '+fmt(p.result.weight,5)+'. Различие наборов рёбер допустимо.':'Проверка обнаружила различие весов MST: требуется разбор ошибки.');
   if(k)items.push('В выбранном запуске Крускала медиана сортировки '+fmt(k.sorting.median)+' мс при медиане всего алгоритма '+fmt(k.timing.median)+' мс — около '+fmt(k.sorting.median/Math.max(k.timing.median,1e-12)*100,1)+' %.');
   for(const a of algorithms(r)){
    const row=r.algorithms[a],s=row.timing.stddev;
    items.push(names[a]+': '+(s==null?'один повтор — разброс не оценён.':'выборочное σ = '+fmt(s)+' мс; коэффициент вариации '+fmt(s/Math.max(row.timing.mean,1e-12)*100,1)+' %.')+(a==='kruskal'?'':' Максимум элементов в очереди: '+fmt(row.ops.maxQueueSize,0)+'.'));
   }
   for(const a of E.ALGORITHMS){
    const scale=report.records.filter(x=>x.kind==='scale'&&x.algorithms[a]).sort((x,y)=>x.graph.n-y.graph.n);
    if(scale.length>1){const low=scale[0],high=scale[scale.length-1];items.push(names[a]+': при росте от '+fmt(low.graph.n,0)+' V / '+fmt(low.graph.m,0)+' E до '+fmt(high.graph.n,0)+' V / '+fmt(high.graph.m,0)+' E медианное время изменилось с '+fmt(low.algorithms[a].timing.median)+' до '+fmt(high.algorithms[a].timing.median)+' мс.');}
    const density=report.records.filter(x=>x.kind==='density'&&x.algorithms[a]).sort((x,y)=>x.graph.m-y.graph.m);
    if(density.length>1){const low=density[0],high=density[density.length-1];items.push(names[a]+': в серии плотности при фиксированных '+fmt(low.graph.n,0)+' вершинах рост E с '+fmt(low.graph.m,0)+' до '+fmt(high.graph.m,0)+' изменил время с '+fmt(low.algorithms[a].timing.median)+' до '+fmt(high.algorithms[a].timing.median)+' мс.');}
   }
   const starts=report.records.filter(x=>x.kind==='start'&&x.algorithms.prim);
   if(starts.length>1){const weights=starts.map(x=>x.algorithms.prim.result.weight);items.push('У Прима '+(weights.every(w=>E.close(w,weights[0]))?'вес MST сохранился':'обнаружено изменение веса MST')+' при всех '+starts.length+' стартовых сценариях. Структур дерева: '+new Set(starts.map(x=>x.algorithms.prim.result.edgeSignature)).size+'.');}
   const dStarts=report.records.filter(x=>x.kind==='start'&&x.algorithms.dijkstra);
   if(dStarts.length>1)items.push('У Дейкстры средние кратчайшие расстояния для разных источников лежат в диапазоне '+fmt(Math.min(...dStarts.map(x=>x.algorithms.dijkstra.result.meanDistance)),5)+'…'+fmt(Math.max(...dStarts.map(x=>x.algorithms.dijkstra.result.meanDistance)),5)+'. Сопоставляются источники на одном и том же графе.');
   const t=report.treeComparison.trees;items.push('На отдельном реальном подграфе из 18 вершин средний stretch MST Прима равен '+fmt(t.prim.meanStretch,4)+', максимальный — '+fmt(t.prim.maxStretch,4)+'. Вес SPT: '+fmt(t.dijkstra.weight,5)+', MST: '+fmt(t.prim.weight,5)+'.');
   const weightRuns=report.records.filter(x=>x.kind==='weight');if(weightRuns.length)items.push('Серия моделей весов выполнена для '+weightRuns.length+' моделей. Структура, расстояния и время показаны в таблице; суммы весов разных моделей не трактуются как эквивалентные величины.');
   $('mo-findings').innerHTML=items.map(s=>'<li>'+esc(s)+'</li>').join('');
  }
  function renderRecord(){
   const r=selected(),g=r.graph;
   $('mo-graph-facts').innerHTML=[[fmt(g.n,0),'Вершины · V'],[fmt(g.m,0),'Рёбра · E'],[fmt(g.density*100,5)+' %','Плотность · ρ']].map(([v,l])=>'<div><span>'+l+'</span><strong>'+v+'</strong></div>').join('');
   $('mo-stage-times').textContent='Граф '+g.signature+' · модель '+models[g.parameters.model]+' · seed '+g.parameters.seed+' · источник ID '+g.sourceID+' (степень '+g.sourceDegree+'). Фактически оставлено '+fmt(g.actualFraction*100,2)+' % рёбер. Выборка и веса '+fmt(g.samplingMs)+' мс; CSR '+fmt(g.adjacencyMs)+' мс; выбор источника '+fmt(g.sourceSelectionMs)+' мс; инструментирование и проверки '+fmt(r.validationMs)+' мс — вне времени алгоритма.';
   renderCards(r);
   barChart('mo-time-chart',algorithms(r).map(a=>({label:names[a],value:r.algorithms[a].timing.median,color:colors[a]})),'мс','Медианное время выполнения');
   barChart('mo-memory-chart',algorithms(r).map(a=>({label:names[a],value:r.algorithms[a].estimatedBytes/1024,color:colors[a]})),'КиБ · оценка','Расчётная дополнительная память');
   barChart('mo-mst-chart',algorithms(r).filter(a=>a!=='dijkstra').map(a=>({label:names[a],value:r.algorithms[a].result.weight,color:colors[a]})),'условный вес','Вес минимального остова');
   runtimeChart(r);renderOperations();renderWeightHistogram(g.parameters.model);renderComparison();renderFindings();
   const ordered=algorithms(r).slice().sort((a,b)=>r.algorithms[a].timing.median-r.algorithms[b].timing.median),largest=algorithms(r).slice().sort((a,b)=>r.algorithms[b].estimatedBytes-r.algorithms[a].estimatedBytes)[0];
   $('mo-time-interpretation').textContent=ordered.length>1?'На этом входе наименьшая медиана у '+names[ordered[0]]+': '+fmt(r.algorithms[ordered[0]].timing.median)+' мс. Это вычислительная метрика, задачи алгоритмов различаются.':'Показано время одного выбранного алгоритма.';
   $('mo-memory-interpretation').textContent='Наибольшая расчётная ёмкость: '+names[largest]+', '+fmt(r.algorithms[largest].estimatedBytes/1024)+' КиБ. Память движка, GC и скрытые буферы сортировки не учтены.';
   $('mo-runtime-interpretation').textContent='Ширина прямоугольника — межквартильный диапазон; вертикальная черта — медиана. Все '+r.algorithms[ordered[0]].timing.samples.length+' наблюдений показаны точками.';
   $('mo-mst-interpretation').textContent=r.algorithms.prim&&r.algorithms.kruskal?(E.close(r.algorithms.prim.result.weight,r.algorithms.kruskal.result.weight)?'Веса совпадают с допуском ε = 10⁻⁹. Структуры оптимальных деревьев могут различаться.':'Веса не совпали: смотрите статус валидации.'):'Для сопоставления весов запустите оба алгоритма MST.';
   $('mo-validation').innerHTML=algorithms(r).map(a=>'<div class="mo-validation'+(r.algorithms[a].validation.passed?'':' failed')+'"><strong>'+names[a]+' · '+(r.algorithms[a].validation.passed?'Passed':'Failed')+'</strong>'+esc(r.algorithms[a].validation.message.replace(/^Passed · /,''))+'</div>').join('');
   $('mo-performance-note').textContent='Графики выше: V='+g.n+', E='+g.m+', модель '+models[g.parameters.model]+', источник ID '+g.sourceID+'. Точки под box plot — все реальные повторы. Для коротких запусков применяется пакет 1–64 вычислений с нормировкой на один вызов; размер пакета сохранён в отчёте. Память рассчитана, а не измерена. Графики серий ниже относятся к опорным параметрам отчёта: '+models[report.parameters.model]+', V='+(report.parameters.size||M.preprocessing.lccVertices)+', доля '+fmt(report.parameters.fraction*100,0)+' %.';
  }
  function renderReport(){
   recordIndex=0;$('mo-record').innerHTML=report.records.map((r,i)=>'<option value="'+i+'">'+esc(kinds[r.kind]+' · V='+r.graph.n+' · E='+r.graph.m+' · '+models[r.graph.parameters.model]+' · ID '+r.graph.sourceID+' · '+sources[r.graph.parameters.sourceMode])+'</option>').join('');
   $('mo-reference').setAttribute('aria-pressed',String(report===reference));$('mo-live').setAttribute('aria-pressed',String(report===live));$('mo-live').disabled=!live;
   const env=report.environment;$('mo-environment').textContent='Среда: '+env.runtime+' · '+(env.cpu||env.userAgent||'')+' · '+(env.platform||'')+' / '+(env.arch||'')+'. Измерено '+date(report.createdAt)+'. Seed '+report.parameters.seed+', повторов '+report.parameters.repeats+'. '+report.records.length+' графов. Параметры результатов зафиксированы в отчёте.';
   if(!running)$('mo-status').textContent=report===reference?'Показаны реальные сохранённые замеры Node.js. '+(workerReady?'Полный граф уже загружен для новых запусков.':'Полный граф будет загружен при запуске эксперимента.'):'Показаны результаты вашего завершённого запуска. Загрузка '+fmt(report.loading.downloadMs)+' мс, декодирование '+fmt(report.loading.decodeMs)+' мс'+(report.loading.reused?' (данные использованы повторно)':'')+'.';
   renderRecord();renderSeries();renderTrees();
  }
  function parameters(){return E.normalize({size:Number($('mo-size').value),fraction:Number($('mo-fraction').value),sourceMode:$('mo-source').value,sourceID:Number($('mo-source-id').value),model:$('mo-model').value,repeats:Number($('mo-repeats').value),seed:Number($('mo-seed').value),algorithm:$('mo-algorithm').value,suite:$('mo-suite').value});}
  function cleanWorker(){if(worker)worker.terminate();worker=null;workerReady=false;if(workerURL)URL.revokeObjectURL(workerURL);workerURL=null;}
  function finish(){running=false;for(const el of $('mo-form').elements)el.disabled=false;$('mo-source-id').disabled=$('mo-source').value!=='custom';$('mo-cancel').hidden=true;$('mo-progress').hidden=true;}
  async function fallbackBuffer(){
   if(!fallbackPromise)fallbackPromise=new Promise((resolve,reject)=>{
    if(globalThis.MATHOVERFLOW_BASE64){resolve();return;}const script=document.createElement('script');script.src='data/graphs/mathoverflow-fallback.js';script.onload=resolve;script.onerror=()=>{fallbackPromise=null;script.remove();reject(Error('Не удалось загрузить локальный граф MathOverflow.'));};document.head.appendChild(script);
   });
   await fallbackPromise;const text=atob(globalThis.MATHOVERFLOW_BASE64),bytes=new Uint8Array(text.length);for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i);return bytes.buffer;
  }
  async function run(){
   if(running)return;if(!$('mo-form').reportValidity())return;
   let p;try{p=parameters();}catch(error){$('mo-status').textContent=error.message;return;}
   if(typeof Worker==='undefined'){$('mo-status').textContent='Для нового запуска нужен браузер с Web Workers. Сохранённый отчёт и учебная демонстрация доступны.';return;}
   running=true;const id=++job;for(const el of $('mo-form').elements)el.disabled=true;$('mo-cancel').disabled=false;$('mo-cancel').hidden=false;$('mo-progress').hidden=false;$('mo-progress').value=0;
   $('mo-status').textContent='Подготовка запуска. Загружаем только реальные данные MathOverflow…';
   let fallbackLoadMs=0;
   try{
    if(!worker){workerURL=URL.createObjectURL(new Blob([E.workerSource],{type:'text/javascript'}));worker=new Worker(workerURL);}
    const input={parameters:p,url:new URL('data/graphs/mathoverflow.bin',location.href).href};
    if(location.protocol==='file:'&&!workerReady){const start=performance.now();input.buffer=await fallbackBuffer();fallbackLoadMs=performance.now()-start;if(id!==job)return;}
    worker.onmessage=event=>{
     if(id!==job)return;const message=event.data;
     if(message.error){cleanWorker();finish();$('mo-status').textContent='Эксперимент не завершён: '+message.error;return;}
     if(message.result){
      workerReady=true;live=message.result;live.kind='browser';live.environment={runtime:'JavaScript · браузер',userAgent:navigator.userAgent,platform:navigator.platform};live.dataset=M;
      if(fallbackLoadMs)live.loading={...live.loading,downloadMs:fallbackLoadMs,fallback:true};report=live;finish();renderReport();return;
     }
     if(message.stage==='prepare')workerReady=true;
     $('mo-progress').value=message.progress||0;
     $('mo-status').textContent=message.stage==='loading'?'Загружаем бинарный граф '+fmt(M.binaryBytes/1048576,2)+' МиБ. Это время не входит в benchmark.':fmt((message.progress||0)*100,0)+' % · '+(kinds[message.kind]||'Подготовка')+' · '+(message.size||'вся LCC')+' вершин. Тайминг, затем отдельные счётчики и проверка.';
    };
    worker.onerror=()=>{if(id!==job)return;cleanWorker();finish();$('mo-status').textContent='Фоновый обработчик завершился с ошибкой. Повторите запуск; для локальной разработки используйте HTTP-сервер.';};
    worker.postMessage(input,input.buffer?[input.buffer]:[]);
   }catch(error){if(id!==job)return;cleanWorker();finish();$('mo-status').textContent='Не удалось запустить эксперимент: '+error.message;}
  }
  function exportResults(){
   const format=$('mo-export-format').value;let content,type;
   if(format==='json'){content=JSON.stringify(report,null,2);type='application/json';}
   else{
    const opKeys=Object.keys(opNames),headers=['dataset','dataset_version','source_sha256','binary_sha256','runtime','environment','measured_at','series','algorithm','seed','repeats','batch_size','sampling_root_id','requested_vertices','V','E','requested_fraction','actual_fraction','density','weight_model','source_mode','source_id','graph_signature','mean_ms','median_ms','min_ms','max_ms','sample_stddev_ms','q1_ms','q3_ms','samples_ms','estimated_bytes','memory_method','throughput_edges_per_second','sort_median_ms','vertices_reached','tree_edges','tree_weight','mean_tree_distance','max_tree_distance','tree_signature','edge_overlap_baseline','correct','validation',...opKeys];
    const rows=report.records.flatMap(r=>algorithms(r).map(a=>{const x=r.algorithms[a],g=r.graph,p=g.parameters,t=x.timing;return [M.dataset,M.version,M.sourceSha256,M.binarySha256,report.environment.runtime,JSON.stringify(report.environment),report.createdAt,r.kind,a,p.seed,p.repeats,t.batchSize,p.samplingRootID??null,p.size,g.n,g.m,p.fraction,g.actualFraction,g.density,p.model,p.sourceMode,g.sourceID,g.signature,t.mean,t.median,t.min,t.max,t.stddev,t.q1,t.q3,JSON.stringify(t.samples),x.estimatedBytes,x.memoryMethod,x.throughput,x.sorting?.median,x.result.vertices,x.result.edges,x.result.weight,x.result.meanDistance,x.result.maxDistance,x.result.edgeSignature,x.result.edgeOverlapBaseline,x.validation.passed,x.validation.message,...opKeys.map(k=>x.ops[k])];}));
    content='\ufeff'+[headers,...rows].map(row=>row.map(v=>v==null?'':'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');type='text/csv;charset=utf-8';
   }
   const url=URL.createObjectURL(new Blob([content],{type})),link=document.createElement('a');link.href=url;link.download='mathoverflow-'+(report===reference?'node-reference':'browser')+'-seed'+report.parameters.seed+'.'+format;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  $('mo-form').addEventListener('submit',event=>{event.preventDefault();run();});
  $('mo-compare').addEventListener('click',()=>{$('mo-algorithm').value='all';run();});
  $('mo-cancel').addEventListener('click',()=>{++job;cleanWorker();finish();$('mo-status').textContent='Запуск остановлен. Сохранены только результаты последней завершённой серии.';});
  $('mo-reset').addEventListener('click',()=>{$('mo-form').reset();$('mo-source-id').disabled=true;$('mo-status').textContent='Параметры сброшены. Показанные результаты относятся к прежнему завершённому отчёту; запустите новый эксперимент.';});
  $('mo-form').addEventListener('change',()=>{$('mo-source-id').disabled=$('mo-source').value!=='custom';if(!running)$('mo-status').textContent='Параметры изменены. Результаты ниже относятся к зафиксированному отчёту; нажмите «Запустить эксперимент» для новых измерений.';});
  $('mo-reference').addEventListener('click',()=>{report=reference;renderReport();});$('mo-live').addEventListener('click',()=>{if(live){report=live;renderReport();}});
  $('mo-record').addEventListener('change',()=>{recordIndex=Number($('mo-record').value);renderRecord();});
  $('mo-chart-metric').addEventListener('change',renderSeries);$('mo-scale-axis').addEventListener('change',renderSeries);$('mo-operation').addEventListener('change',renderOperations);
  $('mo-tree-algorithm').addEventListener('change',renderTrees);$('mo-tree-overlay').addEventListener('change',renderTrees);$('mo-sort').addEventListener('change',renderAllRuns);$('mo-export').addEventListener('click',exportResults);
  window.addEventListener('pagehide',()=>{++job;cleanWorker();});
  renderDataset();renderReport();
 });
})();
