/* Theory-only growth charts. No dataset, measured timings or background jobs. */
(function(){
 "use strict";
 document.addEventListener('DOMContentLoaded',function(){
  const $=id=>document.getElementById(id);
  const fmt=(n,d=0)=>n.toLocaleString('ru-RU',{maximumFractionDigits:d});
  const colors={dijkstra:'var(--dijkstra)',prim:'var(--prim)',kruskal:'var(--kruskal)'};
  const names={dijkstra:'Дейкстра',prim:'Прим',kruskal:'Крускал'};
  function edges(n,dense){return dense?n*(n-1)/2:Math.min(3*n,n*(n-1)/2);}
  function plot(id,points,memory){
   const W=440,H=290,L=61,T=37,pw=357,ph=194;
   const maximum=Math.max(...points.flatMap(p=>Object.values(memory?p.memory:p.work)))*1.12;
   const x=v=>L+(v-100)/(points[points.length-1].n-100)*pw,y=v=>T+ph-v/maximum*ph;
   let s='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+(memory?'Теоретический рост дополнительной памяти':'Теоретический рост вычислительной работы')+'"><title>Нормированные функции сложности: базовое значение при V=100 равно 1</title>';
   for(let i=0;i<=4;i++){const v=maximum*i/4,yy=y(v);s+='<line class="gl-grid" x1="'+L+'" x2="418" y1="'+yy+'" y2="'+yy+'"/><text x="53" y="'+(yy+5)+'" text-anchor="end">'+fmt(v,v<10?1:0)+'</text>';}
   s+='<text x="61" y="18">Рост относительно V = 100</text>';
   let prev=-Infinity;
   points.forEach((p,i)=>{if(x(p.n)-prev<56&&i!==points.length-1)return;prev=x(p.n);s+='<text x="'+x(p.n)+'" y="254" text-anchor="middle">'+fmt(p.n)+'</text>';});
   s+='<text x="240" y="280" text-anchor="middle">Вершины V</text>';
   // Draw solid Dijkstra first, then dashed Prim to keep their overlap visible.
   ['kruskal','dijkstra','prim'].forEach(a=>{
    const values=points.map(p=>(memory?p.memory:p.work)[a]);
    const dash=a==='prim'?' stroke-dasharray="8 6"':memory&&a==='dijkstra'?' stroke-dasharray="2 5"':'';
    s+='<polyline stroke="'+colors[a]+'"'+dash+' points="'+points.map((p,i)=>x(p.n)+','+y(values[i])).join(' ')+'"/>';
    points.forEach((p,i)=>{s+='<circle cx="'+x(p.n)+'" cy="'+y(values[i])+'" r="3.5" fill="'+colors[a]+'"><title>'+names[a]+': V='+p.n+', E='+p.e+', рост ×'+fmt(values[i],3)+'</title></circle>';});
   });
   $(id).innerHTML=s+'</svg>';
  }
  function render(){
   const dense=$('gg-density').value==='dense',max=Number($('gg-size').value);
   const ns=[...new Set([100,250,500,1000,2000,5000,10000,15000,20000,max].filter(n=>n<=max))].sort((a,b)=>a-b);
   const e0=edges(100,dense),baseDP=(100+e0)*Math.log2(100),baseK=e0*Math.log2(e0)+100,baseM=100+e0;
   const points=ns.map(n=>{const e=edges(n,dense),dp=(n+e)*Math.log2(n)/baseDP,k=(e*Math.log2(e)+n)/baseK,m=(n+e)/baseM;return {n,e,work:{dijkstra:dp,prim:dp,kruskal:k},memory:{dijkstra:m,prim:m,kruskal:m}};});
   $('gg-size-value').textContent=fmt(max);
   plot('gg-time-chart',points,false);plot('gg-memory-chart',points,true);
   $('gg-explanation').textContent=dense?'В полном графе E растёт как V². Для сравниваемых версий время имеет порядок V² log V, дополнительная память — V². Рост рёбер определяет основную нагрузку.':'В разреженном графе E пропорционально V. У всех трёх алгоритмов время имеет порядок V log V, а дополнительная память растёт линейно. Близкие оценки сложности не гарантируют одинакового времени на устройстве.';
   $('gg-values').innerHTML='<table><caption>Теоретические значения · при V = 100 рост равен 1</caption><thead><tr><th>V</th><th>E</th><th>Работа: Дейкстра / Прим</th><th>Работа: Крускал</th><th>Память: все три</th></tr></thead><tbody>'+points.map(p=>'<tr><td>'+fmt(p.n)+'</td><td>'+fmt(p.e)+'</td><td>×'+fmt(p.work.dijkstra,2)+'</td><td>×'+fmt(p.work.kruskal,2)+'</td><td>×'+fmt(p.memory.dijkstra,2)+'</td></tr>').join('')+'</tbody></table>';
  }
  $('gg-density').addEventListener('change',render);$('gg-size').addEventListener('input',render);render();
 });
})();
