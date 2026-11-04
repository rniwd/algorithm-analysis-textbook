/* Визуализация раздела «Кузнечик»: лестница с числом способов W(k), список всех путей, прыжки по выбранному пути */
(function () {
  "use strict";
  var V = window.Viz, svg = V.svg, html = V.html, T = V.T;

  var C1 = "#3b82f6", C2 = "#f59e0b";   // прыжок на 1 — синий, на 2 — оранжевый

  function allPaths(n) {
    if (n === 0) return [[]];
    var res = allPaths(n - 1).map(function (p) { return [1].concat(p); });
    if (n >= 2) res = res.concat(allPaths(n - 2).map(function (p) { return [2].concat(p); }));
    return res;
  }
  function waysTable(n) {
    var w = [1, 1];
    for (var k = 2; k <= n; k++) w.push(w[k - 1] + w[k - 2]);
    return w;
  }

  function grasshopper(root) {
    var n = 5, paths = [], sel = 0, W = [];
    var stage = html("div", { class: "viz-stage" }, root);
    var box = html("div", null, stage);
    var status = html("div", { class: "viz-status", "aria-live": "polite" }, stage);
    var summary = html("div", { class: "viz-status" }, stage);
    var top = html("div", { class: "viz-controls" }, root);
    var lab = html("label", null, top);
    lab.appendChild(document.createTextNode(T("до ступеньки", "to step")));
    var inp = html("select", { "aria-label": T("Номер ступеньки", "Step number") }, lab);
    for (var v = 1; v <= 8; v++) html("option", { value: v }, inp, v);
    inp.value = n;
    var ctl = html("div", { class: "viz-controls" }, root);
    var list = html("div", { class: "hop-list", role: "list" }, root);
    var hopper, arcs, sx, sy;

    function build() {
      box.innerHTML = "";
      // ступенька k — блок высотой (k + 1)·h; сверху запас под дуги прыжков и кузнечика
      var w = 64, h = 22, base = 78 + (n + 1) * h, Wd = (n + 1) * w + 16, H = base + 36;
      sx = function (k) { return 8 + k * w + w / 2; };
      sy = function (k) { return base - (k + 1) * h; };
      var s = svg("svg", { viewBox: "0 0 " + Wd + " " + H, role: "img", "aria-label": T("Лестница: на каждой ступеньке — число способов до неё добраться", "Staircase: each step shows the number of ways to reach it") }, box);
      s.style.maxWidth = Math.min(640, Wd * 1.15) + "px"; s.style.margin = "0 auto";
      for (var k = 0; k <= n; k++) {
        var hue = 200 - k * 22;
        svg("rect", { x: 8 + k * w + 1, y: sy(k), width: w - 2, height: base - sy(k), rx: 6, fill: "hsl(" + hue + ",75%,60%)", "fill-opacity": k === n ? 0.45 : 0.22, stroke: "hsl(" + hue + ",60%,45%)", "stroke-width": k === n ? 2.5 : 1.2 }, s);
        var t = svg("text", { x: sx(k), y: sy(k) + 19, "text-anchor": "middle", "font-size": 16, "font-weight": 700 }, s);
        t.textContent = W[k];
        var i = svg("text", { x: sx(k), y: base + 22, "text-anchor": "middle", "font-size": 13, class: "muted-text" }, s);
        i.textContent = k === n ? "★ " + k : k;
      }
      arcs = svg("g", null, s);
      hopper = svg("text", { x: 0, y: 0, "text-anchor": "middle", "font-size": 30 }, s);
      hopper.textContent = "🦗";
      hopper.style.transition = "transform 0.35s cubic-bezier(.3,1.6,.5,1)";
    }
    function place(k) { hopper.style.transform = "translate(" + sx(k) + "px," + (sy(k) - 6) + "px)"; }

    function drawList() {
      list.innerHTML = "";
      var best = Math.ceil(n / 2);
      paths.forEach(function (p, idx) {
        var b = html("button", { type: "button", role: "listitem", class: "hop-path" + (idx === sel ? " on" : ""), "aria-pressed": idx === sel ? "true" : "false" }, list);
        var bar = html("span", { class: "hop-bar" }, b);
        p.forEach(function (j) { html("span", { class: "hop-seg j" + j }, bar); });
        html("span", { class: "hop-txt" }, b, p.join(" + "));
        if (p.length === best) html("span", { class: "hop-best" }, b, T("★ минимум", "★ fewest"));
        b.addEventListener("click", function () { sel = idx; drawList(); player.reset(); });
      });
    }
    function render(k) {
      var p = paths[sel], pos = 0;
      arcs.innerHTML = "";
      for (var i = 0; i < k; i++) {
        var a = pos, b = pos + p[i], mx = (sx(a) + sx(b)) / 2, my = Math.min(sy(a), sy(b)) - 34 - 10 * p[i];
        svg("path", { d: "M" + sx(a) + "," + (sy(a) - 4) + " Q" + mx + "," + my + " " + sx(b) + "," + (sy(b) - 4), fill: "none", stroke: p[i] === 1 ? C1 : C2, "stroke-width": 3, "stroke-linecap": "round" }, arcs);
        pos = b;
      }
      place(pos);
      var txt = T("Путь ", "Path ") + "<b>" + p.join(" + ") + "</b>";
      if (k === 0) txt += T(" — кузнечик на ступеньке 0. Нажмите «пуск».", " — the grasshopper is on step 0. Press “play”.");
      else txt += T(" &nbsp;·&nbsp; прыжок ", " &nbsp;·&nbsp; jump ") + k + T(" из ", " of ") + p.length + T(": на +", ": +") + p[k - 1] + T(", теперь на ступеньке ", ", now on step ") + pos + (k === p.length ? T(" — цель!", " — goal!") : "");
      status.innerHTML = txt;
    }
    var player = new V.Player({ controls: ctl, total: function () { return paths[sel].length; }, render: render, speed: 650 });

    function reset() {
      n = +inp.value; W = waysTable(n);
      paths = allPaths(n).sort(function (a, b) { return a.length - b.length || b.join("").localeCompare(a.join("")); });
      sel = 0;
      build(); drawList(); player.reset();
      var best = Math.ceil(n / 2), nb = paths.filter(function (p) { return p.length === best; }).length;
      summary.innerHTML = T("Способов дойти до ступеньки ", "Ways to reach step ") + n + ": <b>" + W[n] + "</b>" +
        (n >= 2 ? " = " + W[n - 1] + " + " + W[n - 2] : "") +
        T(" &nbsp;·&nbsp; наименьшее число прыжков: <b>", " &nbsp;·&nbsp; fewest jumps: <b>") + best + "</b> = ⌈" + n + "/2⌉" +
        T(" (таких путей: ", " (such paths: ") + nb + ")";
    }
    inp.addEventListener("change", reset);
    reset();
  }

  V.onReady(function () {
    document.querySelectorAll("[data-viz='grasshopper']").forEach(grasshopper);
  });
})();
