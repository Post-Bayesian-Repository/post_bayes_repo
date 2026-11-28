/* Papers per year: a stacked bar chart under the citation graph (graph.html).
   One bar per year, split by topic. Only the three post-Bayesian topics are shown (PAC-Bayes is left out);
   a paper with more than one of them would count once in each, but none currently does. */
(function () {
  "use strict";
  const { CLASS_STYLE, esc, loadPapers } = window.PBR;
  const TOPICS = ["Generalised Bayes", "Predictively Oriented Posteriors", "Martingale Posteriors"]; // stack order, bottom up
  const $ = (id) => document.getElementById(id);
  const box = $("years-box"), svgEl = $("years-chart"), tip = $("years-tip");
  if (!box || !window.d3) return;
  const css = getComputedStyle(document.documentElement);
  // Fallbacks keep the chart readable even if an older cached style.css is served without these variables.
  const FALLBACK = { gb: "#1f4eb6", pro: "#b02a5b", mp: "#2f9e77" };
  const cssVar = (n) => css.getPropertyValue(n).trim();
  const colour = (t) => { const k = CLASS_STYLE[t]; return cssVar("--c-" + k + "-mark") || FALLBACK[k] || cssVar("--c-" + k); };
  const INK = "#343a40", MUTED = "#636b72", GRID = "#eef0f2", FONT = "'Source Sans Pro', -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

  let rows = [];

  // A rect whose top corners are rounded (the data end); the bottom stays square on the baseline.
  function topRounded(x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }

  function render() {
    const W = Math.max(300, box.clientWidth || 800);
    const small = W < 520;
    const H = small ? 240 : 300;
    const m = { top: 22, right: 8, bottom: 26, left: 32 };
    const svg = d3.select(svgEl).attr("viewBox", `0 0 ${W} ${H}`).attr("width", W).attr("height", H);
    svg.selectAll("*").remove();

    const x = d3.scaleBand().domain(rows.map((r) => r.year)).range([m.left, W - m.right]).paddingInner(0.25).paddingOuter(0.1);
    const yMax = d3.max(rows, (r) => r.total) || 1;
    const y = d3.scaleLinear().domain([0, yMax]).nice().range([H - m.bottom, m.top]);

    svg.append("g").attr("class", "grid").selectAll("line").data(y.ticks(5)).join("line")
      .attr("x1", m.left).attr("x2", W - m.right).attr("y1", (d) => y(d)).attr("y2", (d) => y(d)).attr("stroke", GRID);
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.left},0)`)
      .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format("d")).tickSize(0).tickPadding(6))
      .call((g) => g.select(".domain").remove())
      .call(axisStyle);
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.bottom})`)
      .call(d3.axisBottom(x).tickSize(0).tickPadding(8)
        .tickFormat((d) => (small && +d % 2 ? "" : d)))
      .call(axisStyle)
      .call((g) => g.select(".domain").attr("stroke", "#dee2e6"));

    const bars = svg.append("g").selectAll("g.bar").data(rows).join("g").attr("class", "bar");
    bars.each(function (r) {
      const g = d3.select(this);
      let acc = 0;
      const shown = TOPICS.filter((t) => r[t] > 0);
      shown.forEach((t, i) => {
        const y0 = y(acc), y1 = y(acc + r[t]);
        acc += r[t];
        const isTop = i === shown.length - 1;
        g.append("path").attr("class", "seg").attr("fill", colour(t)).attr("stroke", "#fff").attr("stroke-width", 2)
          .attr("d", isTop ? topRounded(x(r.year), y1, x.bandwidth(), y0 - y1, 4)
                           : `M${x(r.year)},${y0}V${y1}H${x(r.year) + x.bandwidth()}V${y0}Z`);
      });
      if (r.total) g.append("text").attr("class", "total").attr("x", x(r.year) + x.bandwidth() / 2).attr("y", y(r.total) - 6)
        .attr("text-anchor", "middle").attr("fill", INK).attr("font-family", FONT).attr("font-size", 12).text(r.total);
      // Hit target: the whole column, wider than the bar, so small bars are easy to hover.
      g.append("rect").attr("class", "hit").attr("fill", "transparent")
        .attr("x", x(r.year) - (x.step() - x.bandwidth()) / 2).attr("width", x.step())
        .attr("y", m.top).attr("height", H - m.top - m.bottom)
        .attr("tabindex", 0).attr("role", "img")
        .attr("aria-label", `${r.year}: ${r.total} papers` + TOPICS.filter((t) => r[t]).map((t) => `, ${r[t]} ${t}`).join(""))
        .on("mouseenter focus", (e) => show(e, r, bars))
        .on("mousemove", (e) => place(e))
        .on("mouseleave blur", () => hide(bars));
    });
  }

  function axisStyle(g) {
    g.selectAll("text").attr("fill", MUTED).attr("font-family", FONT).attr("font-size", 12);
  }

  function show(e, r, bars) {
    bars.classed("dim", (q) => q !== r).selectAll(".seg").attr("opacity", function () { return d3.select(this.parentNode).classed("dim") ? 0.35 : 1; });
    tip.innerHTML = `<strong>${esc(r.year)}: ${r.total} paper${r.total === 1 ? "" : "s"}</strong>` +
      TOPICS.slice().reverse().filter((t) => r[t]).map((t) =>
        `<span><i class="dot" style="background:${colour(t)}"></i> ${esc(t)}: ${r[t]}</span>`).join("");
    tip.hidden = false;
    place(e);
  }
  function place(e) {
    const b = box.getBoundingClientRect();
    let cx = e.clientX, cy = e.clientY;
    if (cx == null || e.type === "focus") { const t = e.target.getBoundingClientRect(); cx = t.left + t.width / 2; cy = t.top + t.height / 3; }
    let left = cx - b.left + 14;
    const tw = tip.offsetWidth;
    if (left + tw > b.width - 4) left = Math.max(4, cx - b.left - tw - 14);
    tip.style.left = left + "px";
    tip.style.top = Math.max(0, cy - b.top - 10) + "px";
  }
  function hide(bars) { bars.classed("dim", false).selectAll(".seg").attr("opacity", 1); tip.hidden = true; }

  function legend() {
    $("years-legend").innerHTML = TOPICS.slice().map((t) =>
      `<span class="chip legend-chip"><span class="dot" style="background:${colour(t)}"></span>${esc(t)} <span class="n">${d3.sum(rows, (r) => r[t])}</span></span>`).join("");
  }
  function table() {
    $("years-table").innerHTML =
      `<thead><tr><th scope="col">Year</th>${TOPICS.map((t) => `<th scope="col">${esc(t)}</th>`).join("")}<th scope="col">Total</th></tr></thead>` +
      `<tbody>${rows.map((r) => `<tr><td>${r.year}</td>${TOPICS.map((t) => `<td>${r[t]}</td>`).join("")}<td>${r.total}</td></tr>`).join("")}</tbody>`;
  }

  loadPapers().then((papers) => {
    const tagged = papers.filter((p) => p._year && p._classes.some((c) => TOPICS.includes(c)));
    const [lo, hi] = d3.extent(tagged, (p) => p._year);
    rows = d3.range(lo, hi + 1).map((yr) => {
      const r = { year: String(yr), total: 0 };
      const ps = tagged.filter((p) => p._year === yr);
      TOPICS.forEach((t) => { r[t] = ps.filter((p) => p._classes.includes(t)).length; });
      r.total = ps.length;
      return r;
    });
    legend(); table(); render();
    let lastW = box.clientWidth;
    new ResizeObserver(() => { if (Math.abs(box.clientWidth - lastW) > 20) { lastW = box.clientWidth; render(); } }).observe(box);
  }).catch(() => { box.innerHTML = `<p class="muted">Could not load the paper list.</p>`; });
})();
