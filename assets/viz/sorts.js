/* Визуализации раздела «Сортировки»: сортировка вставками и сортировка слиянием */
(function () {
  "use strict";
  var V = window.Viz, svg = V.svg, html = V.html, T = V.T;

  var LEVITIN_INS = [89, 45, 68, 90, 29, 34, 17];
  var LEVITIN_MERGE = [8, 3, 2, 9, 7, 1, 5, 4];

  function randomArray(n) {
    var a = [];
    while (a.length < n) {
      var x = 1 + Math.floor(Math.random() * 99);
      if (a.indexOf(x) < 0) a.push(x);
    }
    return a;
  }

  // кнопки выбора входа; при нажатии вызывается set(массив)
  function inputButtons(controls, inputs, set) {
    var btns = [];
    inputs.forEach(function (inp, idx) {
      var b = html("button", { type: "button", "aria-pressed": idx === 0 ? "true" : "false" }, controls, inp[0]);
      b.addEventListener("click", function () {
        btns.forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        set(inp[1]());
      });
      btns.push(b);
    });
  }

  // ---------- сортировка вставками ----------
  // Каждый шаг — снимок: массив (с «дыркой» на месте v), где висит v, что сравниваем, сколько сравнений.
  function traceInsertion(a0) {
    var a = a0.slice(), n = a.length, steps = [], c = 0;
    function snap(o) {
      o.arr = a.slice(); o.comps = c;
      steps.push(o);
    }
    snap({ hole: -1, v: null, at: -1, cmp: -1, sorted: 1, msg: T("Начало. Первый элемент сам по себе уже «отсортирован» (серая рамка — готовая часть).", "Start. The first element alone is already \"sorted\" (the grey frame marks the sorted part).") });
    for (var i = 1; i < n; i++) {
      var v = a[i], j = i - 1;
      a[i] = null;
      snap({ hole: i, v: v, at: i, cmp: -1, sorted: i, msg: T("Берём v = A[", "Take v = A[") + i + "] = <b>" + v + "</b>" + T(" и ищем ему место в готовой части слева.", " and look for its place in the sorted part on the left.") });
      while (j >= 0) {
        c++;
        if (a[j] > v) {
          snap({ hole: j + 1, v: v, at: j + 1, cmp: j, sorted: i, res: true, msg: T("Сравнение ", "Comparison ") + c + ": A[" + j + "] = " + a[j] + " &gt; " + v + "? <b>" + T("да", "yes") + "</b>" + T(" — сдвигаем ", " — shift ") + a[j] + T(" вправо.", " to the right.") });
          a[j + 1] = a[j]; a[j] = null;
          j--;
        } else {
          snap({ hole: j + 1, v: v, at: j + 1, cmp: j, sorted: i, res: false, msg: T("Сравнение ", "Comparison ") + c + ": A[" + j + "] = " + a[j] + " &gt; " + v + "? <b>" + T("нет", "no") + "</b>" + T(" — место найдено.", " — the place is found.") });
          break;
        }
      }
      a[j + 1] = v;
      snap({ hole: -1, v: null, at: -1, cmp: -1, sorted: i + 1, put: j + 1, msg: (j < 0 ? T("Дошли до начала массива. ", "Reached the start of the array. ") : "") + T("Ставим ", "Put ") + v + T(" на место A[", " into A[") + (j + 1) + "]." });
    }
    snap({ hole: -1, v: null, at: -1, cmp: -1, sorted: n, done: true, msg: T("Готово: массив отсортирован.", "Done: the array is sorted.") });
    return steps;
  }

  function insertion(root) {
    var stage = html("div", { class: "viz-stage" }, root);
    var box = html("div", null, stage);
    var status = html("div", { class: "viz-status", "aria-live": "polite" }, stage);
    var count = html("div", { class: "viz-status" }, stage);
    var controls = html("div", { class: "viz-controls" }, root);
    var ctl = html("div", { class: "viz-controls" }, root);
    var steps = [], arr0 = LEVITIN_INS.slice();
    var s, cells = [], key;

    function build() {
      box.innerHTML = "";
      var n = arr0.length, cw = 80, W = n * cw, H = 150;
      s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": T("Сортировка вставками по шагам", "Insertion sort step by step") }, box);
      s.style.maxWidth = "640px"; s.style.margin = "0 auto";
      cells = [];
      for (var i = 0; i < n; i++) {
        var g = svg("g", null, s);
        var r = svg("rect", { x: i * cw + 5, y: 78, width: cw - 10, height: 48, rx: 6, "stroke-width": 2 }, g);
        var t = svg("text", { x: i * cw + cw / 2, y: 109, "text-anchor": "middle", "font-size": 22, "font-weight": 600 }, g);
        var idx = svg("text", { x: i * cw + cw / 2, y: 145, "text-anchor": "middle", "font-size": 13, class: "muted-text" }, s);
        idx.textContent = i;
        cells.push({ r: r, t: t });
      }
      var kg = svg("g", null, s);
      var kr = svg("rect", { x: 5, y: 8, width: cw - 10, height: 44, rx: 22, fill: "var(--accent)", stroke: "none" }, kg);
      var kt = svg("text", { x: cw / 2, y: 37, "text-anchor": "middle", "font-size": 20, "font-weight": 700, fill: "#fff" }, kg);
      kg.style.transition = "transform 0.25s ease";
      key = { g: kg, r: kr, t: kt, cw: cw };
    }
    function render(k) {
      var st = steps[k], n = arr0.length;
      for (var i = 0; i < n; i++) {
        var c = cells[i], val = st.arr[i];
        var inSorted = i < st.sorted;
        c.t.textContent = val === null ? "" : val;
        var fill = "var(--surface)", stroke = "var(--line)";
        if (inSorted) { fill = "var(--bg)"; stroke = "var(--muted)"; }
        if (st.done) { fill = "var(--ok-soft)"; stroke = "var(--ok)"; }
        if (i === st.hole) { fill = "transparent"; stroke = "var(--accent)"; c.r.setAttribute("stroke-dasharray", "5 4"); }
        else c.r.removeAttribute("stroke-dasharray");
        if (i === st.cmp) { fill = st.res ? "var(--bad-soft)" : "var(--ok-soft)"; stroke = st.res ? "var(--bad)" : "var(--ok)"; }
        if (i === st.put) { fill = "var(--accent-soft)"; stroke = "var(--accent)"; }
        c.r.setAttribute("fill", fill);
        c.r.setAttribute("stroke", stroke);
        c.t.setAttribute("fill", "var(--fg)");
      }
      if (st.v === null) key.g.style.opacity = "0";
      else {
        key.g.style.opacity = "1";
        key.t.textContent = "v = " + st.v;
        key.g.style.transform = "translateX(" + st.at * key.cw + "px)";
      }
      status.innerHTML = st.msg;
      var w = n * (n - 1) / 2;
      count.innerHTML = T("Сравнений: <b>", "Comparisons: <b>") + st.comps + "</b>" + T(" &nbsp;·&nbsp; худший случай n(n − 1)/2 = ", " &nbsp;·&nbsp; worst case n(n − 1)/2 = ") + w + T(", лучший n − 1 = ", ", best n − 1 = ") + (n - 1);
    }
    var player = new V.Player({ controls: ctl, total: function () { return steps.length - 1; }, render: render, speed: 700, speedControl: true });
    function set(a) { arr0 = a; steps = traceInsertion(arr0); build(); player.reset(); }
    inputButtons(controls, [
      [T("пример Левитина", "Levitin's example"), function () { return LEVITIN_INS.slice(); }],
      [T("случайный", "random"), function () { return randomArray(7); }],
      [T("по убыванию (худший)", "descending (worst)"), function () { return [90, 80, 70, 60, 50, 40, 30]; }],
      [T("уже отсортирован (лучший)", "already sorted (best)"), function () { return [10, 20, 30, 40, 50, 60, 70]; }]
    ], set);
    set(LEVITIN_INS.slice());
  }

  // ---------- сортировка слиянием ----------
  // Узлы — вызовы Mergesort на отрезках [lo, hi). Шаги идут в порядке выполнения рекурсии.
  function traceMerge(a0) {
    var nodes = [], steps = [], comps = 0;
    function build(lo, hi, depth, parent) {
      var nd = { id: nodes.length, lo: lo, hi: hi, depth: depth, kids: [] };
      nodes.push(nd);
      if (parent) parent.kids.push(nd);
      if (hi - lo > 1) {
        var mid = lo + Math.floor((hi - lo) / 2);
        build(lo, mid, depth + 1, nd);
        build(mid, hi, depth + 1, nd);
      }
      return nd;
    }
    var root = build(0, a0.length, 0, null);
    // состояние каждого узла: hidden | open | merging | sorted; vals — что в нём сейчас; used — сколько элементов уже взято родителем
    var state = nodes.map(function () { return { status: "hidden", vals: [], used: 0 }; });
    function snap(o) {
      o.state = state.map(function (x) { return { status: x.status, vals: x.vals.slice(), used: x.used }; });
      o.comps = comps;
      steps.push(o);
    }
    function fmt(a) { return a.join(" "); }
    function rec(nd, vals) {
      var st = state[nd.id];
      st.status = "open"; st.vals = vals.slice(); st.used = 0;
      if (vals.length === 1) {
        st.status = "sorted";
        snap({ node: nd.id, msg: T("Mergesort(", "Mergesort(") + vals[0] + T(") — один элемент уже отсортирован, рекурсия останавливается.", ") — a single element is already sorted; the recursion stops.") });
        return vals;
      }
      var m = Math.floor(vals.length / 2);
      snap({ node: nd.id, msg: T("Вызов Mergesort(", "Call Mergesort(") + fmt(vals) + T(") — делим пополам: ", ") — split in half: ") + fmt(vals.slice(0, m)) + " | " + fmt(vals.slice(m)) + "." });
      var b = rec(nd.kids[0], vals.slice(0, m));
      var c = rec(nd.kids[1], vals.slice(m));
      st.status = "merging"; st.vals = [];
      var sb = state[nd.kids[0].id], sc = state[nd.kids[1].id];
      snap({ node: nd.id, msg: T("Обе половины отсортированы. Сливаем ", "Both halves are sorted. Merge ") + fmt(b) + T(" и ", " and ") + fmt(c) + "." });
      var i = 0, j = 0;
      while (i < b.length && j < c.length) {
        comps++;
        var takeB = b[i] <= c[j];
        var msg = T("Сравнение ", "Comparison ") + comps + ": " + b[i] + " ≤ " + c[j] + "? <b>" + (takeB ? T("да", "yes") : T("нет", "no")) + "</b>" + T(" — меньшее ", " — the smaller one, ") + (takeB ? b[i] : c[j]) + T(", кладём в результат.", ", goes to the result.");
        snap({ node: nd.id, cmpB: [nd.kids[0].id, i], cmpC: [nd.kids[1].id, j], take: takeB ? "b" : "c", msg: msg });
        if (takeB) { st.vals.push(b[i]); i++; sb.used = i; }
        else { st.vals.push(c[j]); j++; sc.used = j; }
      }
      var restFrom = i < b.length ? b.slice(i) : c.slice(j);
      var who = i < b.length ? T("правая", "right") : T("левая", "left");
      st.vals = st.vals.concat(restFrom);
      sb.used = b.length; sc.used = c.length;
      st.status = "sorted";
      snap({ node: nd.id, msg: T("Одна половина (", "One half (") + who + T(") кончилась — остаток ", ") is used up — the rest, ") + fmt(restFrom) + T(", дописываем без сравнений. Результат: ", ", is copied without comparisons. Result: ") + "<b>" + fmt(st.vals) + "</b>." });
      return st.vals.slice();
    }
    state[root.id].status = "open"; state[root.id].vals = a0.slice();
    snap({ node: -1, msg: T("Начало: массив ", "Start: the array ") + fmt(a0) + T(". Шаг → запускает рекурсию.", ". Step → starts the recursion.") });
    rec(root, a0);
    steps.push({ node: -1, done: true, state: steps[steps.length - 1].state, comps: comps, msg: T("Готово: ", "Done: ") + "<b>" + fmt(state[root.id].vals) + "</b>" + T(". Сравнений: ", ". Comparisons: ") + comps + "." });
    return { nodes: nodes, steps: steps };
  }

  function mergeViz(root) {
    var stage = html("div", { class: "viz-stage" }, root);
    var box = html("div", null, stage);
    var status = html("div", { class: "viz-status", "aria-live": "polite" }, stage);
    var count = html("div", { class: "viz-status" }, stage);
    var controls = html("div", { class: "viz-controls" }, root);
    var ctl = html("div", { class: "viz-controls" }, root);
    var data, arr0 = LEVITIN_MERGE.slice(), els = [];
    var cw = 80, rowH = 66;

    function build() {
      box.innerHTML = "";
      var n = arr0.length, depthMax = 0;
      data.nodes.forEach(function (nd) { depthMax = Math.max(depthMax, nd.depth); });
      var W = n * cw, H = (depthMax + 1) * rowH + 6;
      var s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": T("Дерево вызовов сортировки слиянием", "Merge sort call tree") }, box);
      s.style.maxWidth = "640px"; s.style.margin = "0 auto";
      els = data.nodes.map(function (nd) {
        var g = svg("g", null, s), y = nd.depth * rowH + 6;
        var frame = svg("rect", { x: nd.lo * cw + 3, y: y, width: (nd.hi - nd.lo) * cw - 6, height: 50, rx: 8, fill: "none", "stroke-width": 2 }, g);
        var cells = [];
        for (var i = nd.lo; i < nd.hi; i++) {
          var r = svg("rect", { x: i * cw + 9, y: y + 6, width: cw - 18, height: 38, rx: 5, "stroke-width": 1.5 }, g);
          var t = svg("text", { x: i * cw + cw / 2, y: y + 32, "text-anchor": "middle", "font-size": 20, "font-weight": 600 }, g);
          cells.push({ r: r, t: t });
        }
        return { g: g, frame: frame, cells: cells };
      });
    }
    function render(k) {
      var st = data.steps[k];
      data.nodes.forEach(function (nd, idx) {
        var ns = st.state[idx], e = els[idx];
        e.g.style.opacity = ns.status === "hidden" ? "0" : "1";
        var active = idx === st.node;
        e.frame.setAttribute("stroke", active ? "var(--accent)" : ns.status === "sorted" ? "var(--ok)" : "var(--line)");
        e.frame.setAttribute("stroke-dasharray", ns.status === "merging" ? "6 4" : "");
        e.cells.forEach(function (c, i) {
          var val = ns.vals[i];
          c.t.textContent = val === undefined ? "" : val;
          // элементы, которые родитель уже забрал при слиянии, бледнеют
          var used = ns.status === "sorted" && i < ns.used;
          var fill = val === undefined ? "transparent" : ns.status === "sorted" ? "var(--ok-soft)" : "var(--surface)";
          var stroke = "var(--line)";
          if (st.cmpB && st.cmpB[0] === idx && st.cmpB[1] === i) { fill = st.take === "b" ? "var(--accent)" : "var(--accent-soft)"; stroke = "var(--accent)"; }
          if (st.cmpC && st.cmpC[0] === idx && st.cmpC[1] === i) { fill = st.take === "c" ? "var(--accent)" : "var(--accent-soft)"; stroke = "var(--accent)"; }
          c.r.setAttribute("fill", fill);
          c.r.setAttribute("stroke", stroke);
          c.r.setAttribute("stroke-dasharray", val === undefined ? "4 4" : "");
          c.t.setAttribute("fill", fill === "var(--accent)" ? "#fff" : "var(--fg)");
          c.r.style.opacity = c.t.style.opacity = used ? "0.35" : "1";
        });
      });
      status.innerHTML = st.msg;
      var n = arr0.length, L = Math.ceil(Math.log2(n));
      count.innerHTML = T("Сравнений: <b>", "Comparisons: <b>") + st.comps + "</b>" + T(" &nbsp;·&nbsp; худший случай n·log₂n − n + 1 = ", " &nbsp;·&nbsp; worst case n·log₂n − n + 1 = ") + (n * L - Math.pow(2, L) + 1) + T(", лучший (n/2)·log₂n = ", ", best (n/2)·log₂n = ") + (n / 2 * L);
    }
    var player = new V.Player({ controls: ctl, total: function () { return data.steps.length - 1; }, render: render, speed: 900, speedControl: true });
    function set(a) { arr0 = a; data = traceMerge(arr0); build(); player.reset(); }
    inputButtons(controls, [
      [T("пример Левитина", "Levitin's example"), function () { return LEVITIN_MERGE.slice(); }],
      [T("случайный", "random"), function () { return randomArray(8); }],
      [T("худший случай", "worst case"), function () { return [8, 4, 6, 2, 7, 3, 5, 1]; }],
      [T("уже отсортирован (лучший)", "already sorted (best)"), function () { return [1, 2, 3, 4, 5, 6, 7, 8]; }]
    ], set);
    set(LEVITIN_MERGE.slice());
  }

  V.onReady(function () {
    document.querySelectorAll("[data-viz='insertion']").forEach(insertion);
    document.querySelectorAll("[data-viz='merge']").forEach(mergeViz);
  });
})();
