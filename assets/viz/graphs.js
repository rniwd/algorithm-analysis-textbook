(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    const $ = id => document.getElementById(id), engine = globalThis.GraphEngine;
    const data = globalThis.SNAP_DATA, report = globalThis.SNAP_REPORT;
    if (!engine || !data || !report) {
      $("gl-status").textContent = "Не удалось загрузить данные. Проверьте, что папки assets и data находятся рядом с graphs.html, и обновите страницу.";
      $("gl-run").disabled = true;
      return;
    }
    const names = {dijkstra: "Дейкстра", prim: "Прим", kruskal: "Крускал"};
    const colors = {dijkstra: "var(--dijkstra)", prim: "var(--prim)", kruskal: "var(--kruskal)"};
    const datasets = new Map(data.datasets.map(d => [d.id, d]));
    const browserReports = new Map();
    const fmt = (n, digits = 0) => n.toLocaleString("ru-RU", {maximumFractionDigits: digits});
    const ms = n => n < 0.001 ? "< 0,001" : fmt(n, 3);
    const memory = n => n == null ? "недоступна" : fmt(n / 1048576, 3) + " МиБ";
    const escape = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
    let mode = "python", worker = null, workerURL = null, job = 0, running = false;
    const currentDataset = () => datasets.get($("gl-dataset").value);
    const selectedSize = () => Number($("gl-size").value);
    const selectedFraction = () => Number($("gl-fraction").value);
    function rows() {
      return mode === "python" ? report.experiments.filter(e => e.dataset === currentDataset().id) : browserReports.get(currentDataset().id).rows;
    }
    const selected = () => rows().find(e => e.size === selectedSize() && e.fraction === selectedFraction());
    function metricValue(row, metric) { return metric === "edgeChecks" ? row.ops.edgeChecks : metric === "peakBytes" ? row.peakBytes / 1048576 : row.ms; }
    const metricLabel = metric => ({ms: "мс", peakBytes: "МиБ", edgeChecks: "проверки"}[metric]);

    function renderChart(container, points, metric, densityAxis) {
      const width = 420, height = 280, left = 57, right = 22, top = 36, bottom = 52;
      const pw = width - left - right, ph = height - top - bottom;
      const xs = points.map(e => densityAxis ? e.density * 100 : e.n);
      let maximum = Math.max(...points.flatMap(e => engine.algorithms.map(a => metricValue(e.algorithms[a], metric))));
      maximum = maximum > 0 ? maximum * 1.12 : 1;
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const x = v => left + (maxX === minX ? .5 : (v - minX) / (maxX - minX)) * pw;
      const y = v => top + ph - v / maximum * ph;
      const title = (densityAxis ? "Влияние плотности" : "Масштабируемость") + ": " + metricLabel(metric) + ". Источник: " + (mode === "python" ? "Python" : "браузер");
      let svg = '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + escape(title) + '"><title>' + escape(title) + '</title>';
      for (let i = 0; i <= 4; i++) {
        const value = maximum * i / 4, yy = y(value);
        svg += '<line class="gl-grid" x1="' + left + '" x2="' + (width - right) + '" y1="' + yy + '" y2="' + yy + '"/><text x="' + (left - 9) + '" y="' + (yy + 5) + '" text-anchor="end">' + fmt(value, value < 10 ? 2 : 0) + '</text>';
      }
      svg += '<text x="' + left + '" y="18">' + metricLabel(metric) + '</text>';
      let lastLabelX = -Infinity;
      xs.forEach((value, i) => {
        // A minimum spanning tree may make two requested densities identical.
        if (i && Math.abs(value - xs[i - 1]) < 1e-8) return;
        // Keep the real numeric scale; omit crowded tick labels, not data points.
        if (x(value) - lastLabelX < 50 && i !== xs.length - 1) return;
        lastLabelX = x(value);
        svg += '<text x="' + x(value) + '" y="' + (height - bottom + 25) + '" text-anchor="middle">' + fmt(value, densityAxis ? 2 : 0) + '</text>';
      });
      svg += '<text x="' + (left + pw / 2) + '" y="' + (height - 6) + '" text-anchor="middle">' + (densityAxis ? "Плотность ρ, %" : "Вершины V") + '</text>';
      engine.algorithms.forEach(a => {
        const coords = points.map((e, i) => x(xs[i]) + "," + y(metricValue(e.algorithms[a], metric))).join(" ");
        svg += '<g style="color:' + colors[a] + '"><polyline stroke="currentColor" points="' + coords + '"/>';
        points.forEach((e, i) => {
          const value = metricValue(e.algorithms[a], metric), highlight = e.size === selectedSize() && e.fraction === selectedFraction();
          const label = names[a] + ": " + fmt(value, metric === "edgeChecks" ? 0 : 3) + " " + metricLabel(metric) + "; V=" + fmt(e.n) + "; E=" + fmt(e.m);
          svg += '<circle cx="' + x(xs[i]) + '" cy="' + y(value) + '" r="' + (highlight ? 5 : 3.5) + '" fill="currentColor"><title>' + escape(label) + '</title></circle>';
        });
        svg += '</g>';
      });
      container.innerHTML = svg + '</svg>';
    }

    function updateCharts() {
      const metric = $("gl-metric").value;
      const scale = rows().filter(e => e.fraction === selectedFraction()).sort((a, b) => a.n - b.n);
      const density = rows().filter(e => e.size === selectedSize()).sort((a, b) => a.density - b.density);
      renderChart($("gl-scale-chart"), scale, metric, false);
      renderChart($("gl-density-chart"), density, metric, true);
      function table(points, caption) {
        return '<table><caption>' + caption + ' · ' + (mode === "python" ? "Python" : "браузер") + '</caption><thead><tr><th>V</th><th>E</th><th>ρ, %</th>' + engine.algorithms.map(a => '<th class="num">' + names[a] + ', ' + metricLabel(metric) + '</th>').join("") + '</tr></thead><tbody>' + points.map(e => '<tr><td>' + fmt(e.n) + '</td><td>' + fmt(e.m) + '</td><td>' + fmt(e.density * 100, 4) + '</td>' + engine.algorithms.map(a => '<td class="num">' + fmt(metricValue(e.algorithms[a], metric), metric === "edgeChecks" ? 0 : 3) + '</td>').join("") + '</tr>').join("") + '</tbody></table>';
      }
      $("gl-chart-table").innerHTML = table(scale, "Рост графа") + table(density, "Влияние плотности");
    }

    function render() {
      const dataset = currentDataset();
      if (mode === "browser" && !browserReports.has(dataset.id)) mode = "python";
      $("gl-browser").disabled = !browserReports.has(dataset.id);
      $("gl-python").setAttribute("aria-pressed", String(mode === "python"));
      $("gl-browser").setAttribute("aria-pressed", String(mode === "browser"));
      const memoryOption = $("gl-metric").querySelector('[value="peakBytes"]');
      memoryOption.disabled = mode === "browser";
      if (mode === "browser" && $("gl-metric").value === "peakBytes") $("gl-metric").value = "ms";
      const experiment = selected();
      $("gl-v").textContent = fmt(experiment.n);
      $("gl-e").textContent = fmt(experiment.m);
      $("gl-density").textContent = fmt(experiment.density * 100, 4) + " %";
      $("gl-source").innerHTML = '<a href="' + dataset.url + '" target="_blank" rel="noopener">SNAP · ' + escape(dataset.name) + '</a> · после удаления петель и дублей: ' + fmt(dataset.rawV) + ' вершин, ' + fmt(dataset.rawE) + ' рёбер. Крупнейшая компонента: ' + fmt(dataset.n) + ' / ' + fmt(dataset.edges.length) + '.';
      $("gl-results").innerHTML = engine.algorithms.map(a => {
        const r = experiment.algorithms[a], task = a === "dijkstra" ? "Кратчайшие пути" : "Минимальный остов";
        const answer = a === "dijkstra" ? '<div><dt>Макс. расстояние</dt><dd>' + fmt(r.result.maxDistance) + '</dd></div>' : '<div><dt>Вес остова</dt><dd>' + fmt(r.result.weight) + '</dd></div>';
        return '<article class="gl-result" style="--algorithm:' + colors[a] + '"><h3>' + names[a] + '</h3><p class="gl-task">' + task + '</p><div class="gl-time">' + ms(r.ms) + ' <small>мс</small></div><dl><div><dt>Пик памяти</dt><dd>' + memory(r.peakBytes) + '</dd></div>' + answer + '<div><dt>Мин. / макс., мс</dt><dd>' + ms(r.minMs) + ' / ' + ms(r.maxMs) + '</dd></div></dl><div class="' + (r.valid ? 'gl-valid' : 'gl-invalid') + '">' + (r.valid ? '✓ Корректность проверена' : 'Ошибка проверки') + '</div></article>';
      }).join("");
      const p = experiment.algorithms.prim, k = experiment.algorithms.kruskal;
      const faster = p.ms <= k.ms ? "Прим" : "Крускал";
      const ratio = Math.max(p.ms, k.ms) / Math.max(Math.min(p.ms, k.ms), .000001);
      $("gl-conclusion").textContent = "Прим и Крускал получили одинаковый вес остова: " + fmt(p.result.weight) + ". В этом замере " + faster + " быстрее" + (ratio >= 1.05 ? " в " + fmt(ratio, 2) + " раза." : "; разница менее 5 %." ) + " Это результат выбранной реализации на данном графе. Дейкстра решает другую задачу.";
      $("gl-ops").innerHTML = engine.algorithms.map(a => {
        const o = experiment.algorithms[a].ops;
        return '<tr><th scope="row" style="color:' + colors[a] + '">' + names[a] + '</th><td class="num">' + fmt(o.edgeChecks) + '</td><td class="num">' + (a === "kruskal" ? "—" : fmt(o.heapPush) + " / " + fmt(o.heapPop)) + '</td><td class="num">' + (a === "kruskal" ? fmt(o.sortComparisons) : "—") + '</td><td class="num">' + (a === "kruskal" ? fmt(o.finds) + " / " + fmt(o.unions) : "—") + '</td></tr>';
      }).join("");
      if (!running) {
        const date = new Date(mode === "python" ? report.generatedAt : browserReports.get(dataset.id).at);
        $("gl-status").textContent = (mode === "python" ? "Python " + report.environment.python + " · " + report.environment.system + " / " + report.environment.machine : "JavaScript · ваше устройство") + " · " + date.toLocaleString("ru-RU", {timeZone: "Asia/Almaty"}) + " (Алматы) · медиана 5 запусков после прогрева. " + (mode === "python" ? "Память: отдельный запуск tracemalloc." : "Пиковая память в браузере недоступна.");
      }
      updateCharts();
    }

    function cleanWorker() {
      if (worker) { worker.terminate(); worker = null; }
      if (workerURL) { URL.revokeObjectURL(workerURL); workerURL = null; }
    }
    function finishRun() {
      cleanWorker(); running = false;
      $("gl-run").disabled = false; $("gl-dataset").disabled = false;
      $("gl-cancel").hidden = true; $("gl-progress").hidden = true;
    }
    async function run() {
      if (running) return;
      const dataset = currentDataset(), id = ++job;
      running = true;
      $("gl-run").disabled = true; $("gl-dataset").disabled = true;
      $("gl-cancel").hidden = false; $("gl-progress").hidden = false; $("gl-progress").value = 0;
      $("gl-status").textContent = "Выполняем 15 экспериментов: 5 размеров × 3 доли рёбер. Подготовка и проверка не входят во время.";
      const progress = p => {
        if (id !== job) return;
        $("gl-progress").value = p;
        $("gl-status").textContent = "Выполнено " + fmt(p * 100) + " %. Для каждого алгоритма: прогрев, 5 замеров и проверка корректности.";
      };
      try {
        let measured;
        if (typeof Worker !== "undefined") {
          // A blob Worker works both over HTTP and when opening graphs.html as a file.
          workerURL = URL.createObjectURL(new Blob([engine.workerSource], {type: "text/javascript"}));
          worker = new Worker(workerURL);
          measured = await new Promise((resolve, reject) => {
            worker.onmessage = e => {
              if (e.data.error) reject(new Error(e.data.error));
              else if (e.data.rows) resolve(e.data.rows);
              else if (e.data.progress !== undefined) progress(e.data.progress);
            };
            worker.onerror = () => reject(new Error("Не удалось запустить фоновый обработчик. Откройте сайт через локальный HTTP-сервер и повторите запуск."));
            worker.postMessage({dataset});
          });
        } else {
          measured = [];
          const fractions = [.25, .5, 1];
          for (let i = 0; i < fractions.length; i++) {
            const batch = await engine.benchmark(dataset, fractions[i], 5, p => {
              if (id !== job) throw new Error("Отменено");
              progress((i + p) / 3);
            });
            measured.push(...batch);
          }
        }
        if (id !== job) return;
        browserReports.set(dataset.id, {rows: measured, at: new Date().toISOString(), userAgent: navigator.userAgent});
        mode = "browser"; finishRun(); render();
      } catch (error) {
        if (id !== job) return;
        finishRun(); render(); $("gl-status").textContent = "Замер не завершён. " + error.message;
      }
    }
    $("gl-run").addEventListener("click", run);
    $("gl-cancel").addEventListener("click", () => {
      ++job; finishRun(); render(); $("gl-status").textContent = "Запуск отменён. Показаны последние завершённые результаты.";
    });
    ["gl-dataset", "gl-size", "gl-fraction"].forEach(id => $(id).addEventListener("change", render));
    $("gl-metric").addEventListener("change", updateCharts);
    $("gl-python").addEventListener("click", () => { mode = "python"; render(); });
    $("gl-browser").addEventListener("click", () => { if (browserReports.has(currentDataset().id)) { mode = "browser"; render(); } });
    $("gl-export").addEventListener("click", () => {
      const header = ["runtime", "dataset", "measured_at", "V", "E", "fraction", "density", "algorithm", "median_ms", "min_ms", "max_ms", "peak_bytes", "edge_checks", "heap_push", "heap_pop", "sort_comparisons", "find_calls", "successful_unions", "correct", "mst_weight", "max_distance"];
      const when = mode === "python" ? report.generatedAt : browserReports.get(currentDataset().id).at;
      const csv = [header, ...rows().flatMap(e => engine.algorithms.map(a => {
        const r = e.algorithms[a], o = r.ops;
        return [mode, e.dataset, when, e.n, e.m, e.fraction, e.density, a, r.ms, r.minMs, r.maxMs, r.peakBytes,
          o.edgeChecks, o.heapPush, o.heapPop, o.sortComparisons, o.finds, o.unions, r.valid,
          a === "dijkstra" ? "" : r.result.weight, a === "dijkstra" ? r.result.maxDistance : ""];
      }))].map(row => row.map(v => v == null ? "" : '"' + String(v).replace(/"/g, '""') + '"').join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob(["\ufeff", csv], {type: "text/csv;charset=utf-8"}));
      const link = document.createElement("a"); link.href = url; link.download = "snap-" + currentDataset().id + "-" + mode + ".csv";
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    $("gl-environment").textContent = "Сохранённый отчёт: Python " + report.environment.python + ", " + report.environment.system + " " + report.environment.release + ", " + report.environment.machine + ". " + report.experiments.length + " экспериментов; " + report.repeats + " повторов. SHA-256 исходных архивов записаны в snap-data.js.";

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
    window.addEventListener("pagehide", () => { pause(); ++job; cleanWorker(); });
    render(); setAlgorithm("dijkstra");
  });
})();
