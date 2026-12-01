/* Original educational graph and step-by-step animation, preserved. */
(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    const $ = id => document.getElementById(id), engine = globalThis.GraphEngine;
    const names = {dijkstra: "Дейкстра", prim: "Прим", kruskal: "Крускал"};
    const colors = {dijkstra: "var(--dijkstra)", prim: "var(--prim)", kruskal: "var(--kruskal)"};
    // Animation is deliberately separate from the timed SNAP experiments.
    const demoEdges = [[0,1,4],[0,2,3],[1,2,1],[1,3,2],[2,3,2],[2,4,6],[3,4,2],[3,5,5],[4,5,1],[4,6,5],[5,6,2],[5,7,6],[6,7,3]];
    const positions = [[42,145],[140,62],[140,226],[250,62],[250,226],[355,62],[355,226],[455,145]];
    const demo = {n: 8, edges: demoEdges, adj: Array.from({length: 8}, () => [])};
    demoEdges.forEach(([u,v,w]) => { demo.adj[u].push([v,w]); demo.adj[v].push([u,w]); });
    const letter = v => String.fromCharCode(65 + v);
    let algorithm = "dijkstra", frames = [], demoResult, step = 0, timer = null;
    function pause() { if (timer) clearTimeout(timer); timer = null; $("gl-play").textContent = "Пуск"; }
    function drawDemo() {
      const frame = step ? frames[step - 1] : {tree: [], dist: [0, ...new Array(7).fill(Infinity)], done: new Array(8).fill(0)};
      const edgeKey = (u,v) => Math.min(u,v) + ":" + Math.max(u,v);
      const treeKeys = new Set(frame.tree.map(([u,v]) => edgeKey(u,v)));
      const visited = new Set(frame.tree.flatMap(([u,v]) => [u,v]));
      let svg = '<svg viewBox="0 0 500 290" role="img" aria-label="Учебный граф. ' + names[algorithm] + ', шаг ' + step + ' из ' + frames.length + '"><title>Учебный граф: веса рёбер и выбранное дерево</title>';
      for (const [u,v,w] of demoEdges) {
        const [x1,y1] = positions[u], [x2,y2] = positions[v];
        const rejected = frame.edge && !frame.accepted && edgeKey(u,v) === edgeKey(frame.edge[0],frame.edge[1]);
        svg += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" class="gl-edge' + (treeKeys.has(edgeKey(u,v)) ? " selected" : rejected ? " rejected" : "") + '"/>';
        svg += '<text x="' + ((x1+x2)/2) + '" y="' + ((y1+y2)/2 + 5) + '" text-anchor="middle" class="gl-weight">' + w + '</text>';
      }
      positions.forEach(([x,y], v) => {
        const done = algorithm === "kruskal" ? visited.has(v) : frame.done && frame.done[v];
        const active = frame.node === v;
        svg += '<circle cx="' + x + '" cy="' + y + '" r="19" class="gl-node' + (done ? " visited" : "") + (active ? " active" : "") + '"/><text x="' + x + '" y="' + y + '" class="gl-node-label' + (active ? " active" : "") + '">' + letter(v) + '</text>';
        if (algorithm === "dijkstra") svg += '<text x="' + x + '" y="' + (y + 39) + '" class="gl-node-distance">d=' + (Number.isFinite(frame.dist[v]) ? frame.dist[v] : "∞") + '</text>';
      });
      $("gl-graph").innerHTML = svg + '</svg>';
      $("gl-graph").style.setProperty("--algorithm", colors[algorithm]);
      $("gl-timeline").value = step;
      $("gl-step-count").textContent = step + " / " + frames.length;
      $("gl-step").disabled = step === frames.length;
      if (algorithm === "dijkstra") {
        $("gl-demo-goal").textContent = "Кратчайшие пути от A";
        $("gl-demo-state").innerHTML = '<table aria-label="Расстояния от A"><tbody>' + frame.dist.map((d,v) => '<tr><th scope="row">' + letter(v) + '</th><td>' + (Number.isFinite(d) ? d : "∞") + '</td></tr>').join("") + '</tbody></table>';
        $("gl-demo-note").textContent = "d — известное расстояние. При извлечении ближайшей вершины оно становится окончательным. ∞ — путь пока не найден.";
      } else {
        $("gl-demo-goal").textContent = "Соединить все вершины";
        $("gl-demo-state").innerHTML = '<div class="gl-demo-number">' + frame.tree.reduce((sum,e) => sum + e[2],0) + '</div><div class="gl-caption">Текущий вес · ' + frame.tree.length + ' из 7 рёбер</div>';
        $("gl-demo-note").textContent = algorithm === "prim" ? "Растим одно дерево от A. Следующая вершина подключается самым лёгким доступным ребром." : "Рассматриваем рёбра по весу. Соединяем разные компоненты; ребро внутри одной компоненты создаёт цикл.";
      }
      let status;
      if (!step) status = algorithm === "kruskal" ? "Начало: 8 отдельных компонент. Сортируем рёбра по весу." : "Начало: стартуем в A. Нажмите «Пуск» или «Шаг».";
      else if (algorithm === "kruskal") status = "Ребро " + letter(frame.edge[0]) + "–" + letter(frame.edge[1]) + " весом " + frame.edge[2] + ": " + (frame.accepted ? "добавляем, оно соединяет разные компоненты." : "отклоняем — возникает цикл.");
      else status = algorithm === "dijkstra" ? "Зафиксировали " + letter(frame.node) + ": кратчайшее расстояние от A = " + frame.dist[frame.node] + ". Обновили соседей." : "Добавили " + letter(frame.node) + (frame.node === 0 ? ": начальная вершина дерева." : " через самое лёгкое ребро на границе дерева.");
      if (step === frames.length) status += algorithm === "dijkstra" ? " Все кратчайшие пути найдены. Вес дерева путей: " + demoResult.weight + "." : " Остов готов. Минимальный вес: " + demoResult.weight + ".";
      $("gl-demo-status").textContent = status;
    }
    function setAlgorithm(next) {
      pause(); algorithm = next; step = 0; frames = [];
      demoResult = engine.solve(demo, algorithm, frame => frames.push(frame));
      $("gl-timeline").max = frames.length;
      document.querySelectorAll("[data-algorithm]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.algorithm === algorithm)));
      drawDemo();
    }
    function tick() {
      if (step >= frames.length) { pause(); return; }
      step++; drawDemo();
      if (step === frames.length) { pause(); return; }
      timer = setTimeout(tick, Number($("gl-speed").value));
    }
    $("gl-play").addEventListener("click", () => {
      if (timer) { pause(); return; }
      if (step === frames.length) { step = 0; drawDemo(); }
      $("gl-play").textContent = "Пауза";
      timer = setTimeout(tick, 0);
    });
    $("gl-step").addEventListener("click", () => { pause(); if (step < frames.length) step++; drawDemo(); });
    $("gl-reset").addEventListener("click", () => { pause(); step = 0; drawDemo(); });
    $("gl-timeline").addEventListener("input", () => { pause(); step = Number($("gl-timeline").value); drawDemo(); });
    $("gl-algorithms").addEventListener("click", e => { const button = e.target.closest("[data-algorithm]"); if (button) setAlgorithm(button.dataset.algorithm); });
    document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
    window.addEventListener("pagehide", () => { pause(); });
    setAlgorithm("dijkstra");
  });
})();
