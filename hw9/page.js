// HW9 — page wiring: controls, tables and charts. Computation lives in reg.js.
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const R = window.HW9, D = window.HW9_DATA, H4 = window.HW4;
  const NS = "http://www.w3.org/2000/svg";
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const nn = (n) => Math.round(n).toLocaleString("en");
  const f = (v, d = 4) => {
    if (!Number.isFinite(v)) return "—";
    const a = Math.abs(v);
    if (a !== 0 && (a < 1e-4 || a >= 1e7)) return v.toExponential(3).replace("e-", "e−").replace("e+", "e").replace(/^-/, "−");
    return (+v.toFixed(d)).toLocaleString("en", { maximumFractionDigits: d }).replace("-", "−");
  };
  const g = (v, p = 10) => (Number.isFinite(v) ? Number(v.toPrecision(p)).toString().replace("-", "−").replace("e-", "e−") : "—");
  const full = (v) => (Number.isFinite(v) ? String(v).replace("-", "−").replace("e-", "e−") : "—");
  const sci = (v) => (v === 0 ? "0" : Number.isFinite(v) ? v.toExponential(2).replace("e-", "e−").replace("e+", "e") : "—");
  const pct = (v, d = 1) => (Number.isFinite(v) ? (v * 100).toFixed(d) + "%" : "—");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const tile = (lbl, v) => `<div class="tile"><div class="lbl">${lbl}</div><div class="v">${v}</div></div>`;
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const fracStr = (q, max = 90) => {
    if (!q) return "—";
    const s = q.d === 1n ? q.n.toString() : q.n.toString() + " / " + q.d.toString();
    if (s.length <= max) return s.replace("-", "−");
    const dn = q.n.toString().replace("-", "").length, dd = q.d.toString().length;
    return `${q.n < 0n ? "−" : ""}(${dn}-digit integer) / (${dd}-digit integer) ≈ ${g(R.fnum(q), 15)}`;
  };
  const niceTicks = (lo, hi, k = 5) => {
    const raw = (hi - lo) / k, e = Math.pow(10, Math.floor(Math.log10(raw)));
    let st = 10 * e; for (const m of [1, 2, 2.5, 5, 10]) if (m * e >= raw) { st = m * e; break; }
    const out = []; for (let v = Math.ceil(lo / st) * st; v <= hi + st * 1e-9; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : +v.toPrecision(12));
    return out;
  };
  const tfmt = (v) => { const a = Math.abs(v); return (a >= 1e4 ? v.toExponential(0) : String(+v.toPrecision(6))).replace("-", "−"); };

  // ======================================================================
  // §1.2 Anscombe
  // ======================================================================
  function anscombe() {
    const box = $("#anscombe"); box.innerHTML = "";
    const rows = [];
    ["ans1", "ans2", "ans3", "ans4"].forEach((k, i) => {
      const d = D[k], x = d.x.map(Number), y = d.y.map(Number), s = R.stats(x, y);
      const c = document.createElement("div"); box.appendChild(c);
      plot(c, { title: ["I", "II", "III", "IV"][i], height: 220, xMin: 2, xMax: 20, yMin: 2, yMax: 14,
        caption: `r = ${f(s.r, 3)}, y = ${f(s.ayx, 2)} + ${f(s.byx, 3)}x`,
        layers: [
          { type: "line", x: [2, 20], y: [s.ayx + 2 * s.byx, s.ayx + 20 * s.byx], color: css("--s1"), dash: "6 4", width: 2 },
          { type: "points", x, y, color: css("--fg2"), r: 4.5, tip: (j) => `(${d.x[j]}, ${d.y[j]})` },
        ] });
      rows.push(s);
    });
    $("#anscombe-note").innerHTML = `Means of x: ${rows.map((s) => f(s.mx, 2)).join(", ")} · means of y: ${rows.map((s) => f(s.my, 2)).join(", ")} · variances of y: ${rows.map((s) => f(s.syy / (s.n - 1), 2)).join(", ")} (with n − 1) · r: ${rows.map((s) => f(s.r, 3)).join(", ")}.`;
  }

  // ======================================================================
  // §4 Lab
  // ======================================================================
  let CUR = null, VIEW = null, DRAG = null, MAP = null;
  window.addEventListener("pointermove", (e) => {
    if (!DRAG || !MAP) return;
    const [nx, ny] = MAP.toData(e);
    if (String(nx) === CUR.xs[DRAG.i] && String(ny) === CUR.ys[DRAG.i]) return;
    DRAG.moved = true; clearTimeout(DRAG.t);
    CUR.xs[DRAG.i] = String(nx); CUR.ys[DRAG.i] = String(ny);
    renderLabFast();
  });
  const endDrag = () => { if (!DRAG) return; clearTimeout(DRAG.t); const mv = DRAG.moved; DRAG = null; if (mv) renderLab(); };
  window.addEventListener("pointerup", endDrag); window.addEventListener("pointercancel", endDrag);

  function synth(kind, n, rho, seed) {
    const G = R.gen(seed), xs = [], ys = [];
    const c = Math.sqrt(1 - rho * rho);
    for (let i = 0; i < n; i++) {
      const z1 = G.N(), z2 = G.N();
      if (kind === "heights") {
        xs.push(String(R.round(170 + 7 * z1, 1))); ys.push(String(R.round(170 + 7 * (rho * z1 + c * z2), 1)));
      } else {
        xs.push(String(R.round(Math.exp(2 + 0.4 * z1), 1))); ys.push(String(Math.max(0, Math.round(30 + 10 * (rho * z1 + c * z2)))));
      }
    }
    return { xs, ys };
  }

  function parseCustom(text, header) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const split = (l) => (l.includes(",") ? l.split(",") : l.includes(";") ? l.split(";") : l.includes("\t") ? l.split("\t") : l.split(/\s+/)).map((s) => s.trim());
    let names = ["x", "y"];
    if (header && lines.length) names = split(lines.shift()).slice(0, 2).map((s) => s || "?");
    const xs = [], ys = []; let bad = 0;
    for (const l of lines) {
      const p = split(l);
      if (p.length >= 2 && R.parseDec(p[0]) && R.parseDec(p[1])) { xs.push(p[0].replace(/^\+/, "")); ys.push(p[1].replace(/^\+/, "")); } else bad++;
    }
    return { names, xs, ys, bad };
  }

  function load() {
    const k = $("#ds").value;
    $("#syn-ctl").classList.toggle("hide", k !== "heights" && k !== "ids");
    $("#custom-ctl").classList.toggle("hide", k !== "custom");
    let o;
    if (k === "heights" || k === "ids") {
      const n = Math.max(3, Math.min(5000, +$("#syn-n").value | 0)), rho = Math.max(-0.99, Math.min(0.99, +$("#syn-rho").value || 0)), seed = +$("#syn-seed").value | 0;
      const s = synth(k, n, rho, seed);
      o = k === "heights"
        ? { X: "parent height (cm)", Y: "child height (cm)", ...s, about: `Synthetic, bivariate normal: both heights N(170, 7²) with correlation ρ = ${rho} in the model, n = ${nn(n)}, seed ${seed}, rounded to 0.1 cm. Galton's real data showed r ≈ 0.5 and the same regression toward the mean.` }
        : { X: "traffic (GB/hour)", Y: "IDS alerts per hour", ...s, about: `Synthetic: traffic log-normal (e<sup>2 + 0.4Z₁</sup>), alerts = round(30 + 10(ρZ₁ + √(1 − ρ²)Z₂)) with ρ = ${rho}, n = ${nn(n)}, seed ${seed}. The relation is linear in log-traffic, not in traffic, so the fitted r is a bit below ρ.` };
    } else if (k === "custom") {
      const p = parseCustom($("#csv").value, $("#csv-h").checked);
      o = { X: p.names[0], Y: p.names[1], xs: p.xs, ys: p.ys, about: `Your data${p.bad ? ` (${p.bad} line${p.bad > 1 ? "s" : ""} skipped: not two numbers)` : ""}.` };
    } else {
      const d = D[k]; o = { X: d.X, Y: d.Y, xs: d.x.slice(), ys: d.y.slice(), about: "Source: " + d.source };
    }
    CUR = { key: k, ...o };
    VIEW = null;
    $("#ds-about").innerHTML = CUR.about;
    renderLab();
  }

  function setView() {
    const x = CUR.xs.map(Number), y = CUR.ys.map(Number);
    let x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y);
    if (!(x1 > x0)) { x0 -= 1; x1 += 1; } if (!(y1 > y0)) { y0 -= 1; y1 += 1; }
    const px = (x1 - x0) * 0.08, py = (y1 - y0) * 0.1;
    VIEW = { x0: x0 - px, x1: x1 + px, y0: y0 - py, y1: y1 + py };
  }

  function renderLab() {
    if (CUR.xs.length < 2) { $("#status").textContent = "Need at least two points: click on the plot to add some."; }
    if (!VIEW) setView();
    const x = CUR.xs.map(Number), y = CUR.ys.map(Number);
    const s = CUR.xs.length >= 2 ? R.stats(x, y) : null;
    CUR.s = s;
    scatter(s);
    if (!s) { ["#lab-tiles", "#calc", "#verify", "#resid-table"].forEach((q) => ($(q).innerHTML = "")); $("#resid-plot").innerHTML = ""; return; }
    $("#status").textContent = s.degX ? "All x values are equal: S_xx = 0, the slope of y on x is undefined." : s.degY ? "All y values are equal: S_yy = 0, r and the slope of x on y are undefined." : `${nn(s.n)} points.`;
    if (!DRAG) { tiles(s); calc(s); verify(s); residuals(s); landscape(); }
    else { tiles(s); }
  }

  function tiles(s) {
    $("#lab-tiles").innerHTML = tile("n", nn(s.n)) + tile("centroid (x̄, ȳ)", `(${f(s.mx, 3)}, ${f(s.my, 3)})`) + tile("r", f(s.r, 4)) +
      tile("b<sub>yx</sub> (y on x)", f(s.byx, 4)) + tile("b<sub>xy</sub> (x on y)", f(s.bxy, 4)) +
      tile("±√(b<sub>yx</sub>b<sub>xy</sub>)", f(s.geo, 4)) + tile("R² = r²", f(s.R2, 4)) + tile("angle between lines", Number.isFinite(s.angle) ? f((s.angle * 180) / Math.PI, 2) + "°" : "—");
  }

  function scatter(s) {
    const box = $("#lab"); box.innerHTML = ""; box.classList.add("chart");
    const K = { s1: css("--s1"), s2: css("--s2"), fg: css("--fg"), fg2: css("--fg2"), line: css("--line"), bg: css("--bg") };
    const t = document.createElement("p"); t.className = "ttl"; t.textContent = `${CUR.Y} against ${CUR.X}`; box.appendChild(t);
    const lg = document.createElement("div"); lg.className = "legend";
    lg.innerHTML = `<span style="--c:${K.s1}">regression of y on x (vertical errors)</span><span class="dash" style="--c:${K.s2}">regression of x on y (horizontal errors)</span><span style="--c:${K.fg2}">data · ✕ centroid</span>`;
    box.appendChild(lg);
    const tip = document.createElement("div"); tip.className = "tip"; box.appendChild(tip);
    const W = 640, H = 400, m = { l: 56, r: 14, t: 10, b: 44 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
    const V = VIEW;
    const X = (v) => m.l + ((v - V.x0) / (V.x1 - V.x0)) * pw, Y = (v) => m.t + ph - ((v - V.y0) / (V.y1 - V.y0)) * ph;
    const Xi = (px) => V.x0 + ((px - m.l) / pw) * (V.x1 - V.x0), Yi = (py) => V.y0 + ((m.t + ph - py) / ph) * (V.y1 - V.y0);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Editable scatter plot with both regression lines" }, box);
    const clip = "lc" + Math.random().toString(36).slice(2);
    el("rect", { x: m.l, y: m.t, width: pw, height: ph }, el("clipPath", { id: clip }, el("defs", {}, svg)));
    const bgRect = el("rect", { x: m.l, y: m.t, width: pw, height: ph, fill: "transparent" }, svg);
    niceTicks(V.y0, V.y1).forEach((v) => {
      el("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: K.line }, svg);
      el("text", { x: m.l - 6, y: Y(v) + 4, "text-anchor": "end", "font-size": 11, fill: K.fg2 }, svg).textContent = tfmt(v);
    });
    niceTicks(V.x0, V.x1, 6).forEach((v) => {
      el("line", { x1: X(v), x2: X(v), y1: m.t + ph, y2: m.t + ph + 4, stroke: K.fg2 }, svg);
      el("text", { x: X(v), y: m.t + ph + 16, "text-anchor": "middle", "font-size": 10.5, fill: K.fg2 }, svg).textContent = tfmt(v);
    });
    el("text", { x: m.l + pw / 2, y: H - 6, "text-anchor": "middle", "font-size": 11, fill: K.fg2 }, svg).textContent = CUR.X;
    el("text", { x: 12, y: m.t + ph / 2, "text-anchor": "middle", "font-size": 11, fill: K.fg2, transform: `rotate(-90 12 ${m.t + ph / 2})` }, svg).textContent = CUR.Y;
    el("line", { x1: m.l, x2: W - m.r, y1: m.t + ph, y2: m.t + ph, stroke: K.fg2 }, svg);
    const body = el("g", { "clip-path": `url(#${clip})`, "pointer-events": "none" }, svg);
    if (s && !s.degX && CUR.xs.length <= 300 && $("#show-res")?.checked !== false) {
      CUR.xs.forEach((_, i) => {
        const xi = +CUR.xs[i], yi = +CUR.ys[i];
        el("line", { x1: X(xi), x2: X(xi), y1: Y(yi), y2: Y(s.ayx + s.byx * xi), stroke: K.s1, "stroke-opacity": 0.35, "stroke-width": 1 }, body);
      });
    }
    if (s) {
      if (!s.degX) el("line", { x1: X(V.x0), x2: X(V.x1), y1: Y(s.ayx + s.byx * V.x0), y2: Y(s.ayx + s.byx * V.x1), stroke: K.s1, "stroke-width": 2.2 }, body);
      if (!s.degY) el("line", { x1: X(s.axy + s.bxy * V.y0), x2: X(s.axy + s.bxy * V.y1), y1: Y(V.y0), y2: Y(V.y1), stroke: K.s2, "stroke-width": 2.2, "stroke-dasharray": "7 5" }, body);
      const cx = X(s.mx), cy = Y(s.my);
      el("path", { d: `M${cx - 7},${cy - 7}L${cx + 7},${cy + 7}M${cx - 7},${cy + 7}L${cx + 7},${cy - 7}`, stroke: K.bg, "stroke-width": 5 }, body);
      el("path", { d: `M${cx - 7},${cy - 7}L${cx + 7},${cy + 7}M${cx - 7},${cy + 7}L${cx + 7},${cy - 7}`, stroke: K.fg, "stroke-width": 2 }, body);
    }
    const big = CUR.xs.length > 600, rad = big ? 2.5 : CUR.xs.length > 150 ? 3.5 : 5;
    const pts = el("g", {}, svg);
    const toSVG = (evt) => { const p = svg.createSVGPoint(); p.x = evt.clientX; p.y = evt.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
    const span = Math.max(V.x1 - V.x0, 1e-12), spanY = Math.max(V.y1 - V.y0, 1e-12);
    const dec = (sp) => Math.max(0, Math.min(10, 2 - Math.floor(Math.log10(sp))));
    const showTip = (evt, text) => {
      const r = box.getBoundingClientRect(); tip.textContent = text; tip.style.opacity = 1;
      let x = evt.clientX - r.left + 12; if (x + tip.offsetWidth > r.width) x = evt.clientX - r.left - tip.offsetWidth - 12;
      tip.style.left = x + "px"; tip.style.top = evt.clientY - r.top - 30 + "px";
    };
    const hideTip = () => (tip.style.opacity = 0);
    CUR.xs.forEach((_, i) => {
      const c = el("circle", { cx: X(+CUR.xs[i]), cy: Y(+CUR.ys[i]), r: rad, fill: K.fg2, "fill-opacity": big ? 0.55 : 0.85, stroke: K.bg, "stroke-width": big ? 0.5 : 1.5, style: "cursor:grab" }, pts);
      // invisible larger hit target
      const hit = el("circle", { cx: X(+CUR.xs[i]), cy: Y(+CUR.ys[i]), r: Math.max(rad + 5, 9), fill: "transparent", style: "cursor:grab" }, pts);
      hit.addEventListener("pointermove", (e) => { if (!DRAG) showTip(e, `(${CUR.xs[i]}, ${CUR.ys[i]})` + (s && Number.isFinite(s.byx) ? ` · residual ${f(+CUR.ys[i] - s.ayx - s.byx * +CUR.xs[i], 3)}` : "")); });
      hit.addEventListener("pointerleave", hideTip);
      hit.addEventListener("pointerdown", (e) => {
        e.preventDefault(); e.stopPropagation(); hideTip();
        DRAG = { i, moved: false, t: setTimeout(() => { if (DRAG && !DRAG.moved) { remove(i); } }, 650) };
      });
      hit.addEventListener("dblclick", (e) => { e.preventDefault(); remove(i); });
    });
    function remove(i) {
      if (DRAG) clearTimeout(DRAG.t); DRAG = null;
      CUR.xs.splice(i, 1); CUR.ys.splice(i, 1); renderLab();
    }
    MAP = { toData: (evt) => { const sv = $("#lab svg"); const p = sv.createSVGPoint(); p.x = evt.clientX; p.y = evt.clientY; const q = p.matrixTransform(sv.getScreenCTM().inverse());
      return [R.round(Xi(Math.max(m.l, Math.min(m.l + pw, q.x))), dec(span)), R.round(Yi(Math.max(m.t, Math.min(m.t + ph, q.y))), dec(spanY))]; } };
    bgRect.addEventListener("click", (e) => {
      const p = toSVG(e);
      CUR.xs.push(String(R.round(Xi(p.x), dec(span)))); CUR.ys.push(String(R.round(Yi(p.y), dec(spanY))));
      renderLab();
    });
  }
  let raf = 0;
  function renderLabFast() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const x = CUR.xs.map(Number), y = CUR.ys.map(Number); const s = R.stats(x, y); CUR.s = s; const d = DRAG; scatter(s); DRAG = d; tiles(s); }); }

  function calc(s) {
    const x = CUR.xs.map(Number), y = CUR.ys.map(Number);
    let Sx = 0, Sy = 0; for (let i = 0; i < s.n; i++) { Sx += x[i]; Sy += y[i]; }
    const rows = [
      ["n", "number of points", nn(s.n)],
      ["Σx<sub>i</sub>, Σy<sub>i</sub>", "", `${g(Sx)}, ${g(Sy)}`],
      ["x̄, ȳ", `${g(Sx)} / ${s.n},  ${g(Sy)} / ${s.n}`, `${g(s.mx)}, ${g(s.my)}`],
      ["S<sub>xx</sub> = Σ(x<sub>i</sub> − x̄)²", "two-pass, with correction", g(s.sxx)],
      ["S<sub>yy</sub> = Σ(y<sub>i</sub> − ȳ)²", "", g(s.syy)],
      ["S<sub>xy</sub> = Σ(x<sub>i</sub> − x̄)(y<sub>i</sub> − ȳ)", "", g(s.sxy)],
      ["s<sub>x</sub>, s<sub>y</sub>, s<sub>xy</sub>", "√(S<sub>xx</sub>/n), √(S<sub>yy</sub>/n), S<sub>xy</sub>/n", `${g(s.sx, 6)}, ${g(s.sy, 6)}, ${g(s.cov, 6)}`],
      ["<b>r</b> = S<sub>xy</sub> / √(S<sub>xx</sub>S<sub>yy</sub>)", `${g(s.sxy, 6)} / √(${g(s.sxx, 6)} · ${g(s.syy, 6)})`, full(s.r), true],
      ["<b>b<sub>yx</sub></b> = S<sub>xy</sub> / S<sub>xx</sub>", `${g(s.sxy, 6)} / ${g(s.sxx, 6)}`, full(s.byx)],
      ["<b>a</b> = ȳ − b<sub>yx</sub> x̄", `${g(s.my, 6)} − ${g(s.byx, 6)} · ${g(s.mx, 6)}`, full(s.ayx)],
      ["<b>b<sub>xy</sub></b> = S<sub>xy</sub> / S<sub>yy</sub>", `${g(s.sxy, 6)} / ${g(s.syy, 6)}`, full(s.bxy)],
      ["<b>a′</b> = x̄ − b<sub>xy</sub> ȳ", `${g(s.mx, 6)} − ${g(s.bxy, 6)} · ${g(s.my, 6)}`, full(s.axy)],
      ["b<sub>yx</sub> · b<sub>xy</sub>", `${g(s.byx, 6)} · ${g(s.bxy, 6)}`, full(s.prod)],
      ["r²", "", full(s.r * s.r)],
      ["<b>sign(b<sub>yx</sub>) · √(b<sub>yx</sub>b<sub>xy</sub>)</b>", `${s.byx < 0 ? "−" : "+"}√${g(s.prod, 6)}`, full(s.geo), true],
      ["|r − sign·√(b<sub>yx</sub>b<sub>xy</sub>)|", "", sci(s.diff)],
      ["SSE<sub>min</sub>, S<sub>yy</sub>(1 − r²)", "two ways", `${g(s.sse, 8)}, ${g(s.syy * (1 - s.r * s.r), 8)}`],
    ];
    $("#calc").innerHTML = `<thead><tr><th>Quantity</th><th>Substitution</th><th class="num">Value</th></tr></thead><tbody>` +
      rows.map((r) => `<tr class="${r[3] ? "hl" : ""}"><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("") + "</tbody>" +
      `<caption style="caption-side:bottom;text-align:left" class="note">Fitted lines: <b>y = ${g(s.ayx, 6)} ${s.byx < 0 ? "−" : "+"} ${g(Math.abs(s.byx), 6)} x</b> and <b>x = ${g(s.axy, 6)} ${s.bxy < 0 ? "−" : "+"} ${g(Math.abs(s.bxy), 6)} y</b>, the latter drawn in the plot as y = ${g(s.my, 5)} + ${g(1 / s.bxy, 5)}(x − ${g(s.mx, 5)}).</caption>`;
  }

  function verify(s) {
    const ulp = (v) => Math.pow(2, Math.floor(Math.log2(Math.abs(v))) - 52);
    let h = `<div class="tiles">` + tile("r, directly", full(s.r)) + tile("±√(b<sub>yx</sub>b<sub>xy</sub>)", full(s.geo)) +
      tile("difference", s.diff === 0 ? "0 (bit-identical)" : `${sci(s.diff)} = ${f(s.diff / ulp(s.r), 1)} ulp`) +
      tile("signs of b<sub>yx</sub>, b<sub>xy</sub>, r", [s.byx, s.bxy, s.r].map((v) => (v > 0 ? "+" : v < 0 ? "−" : "0")).join(" ")) + "</div>";
    const ex = CUR.xs.length <= 20000 ? R.exact(CUR.xs, CUR.ys) : null;
    if (ex && ex.r2) {
      h += `<div style="overflow-x:auto"><table><thead><tr><th>Exact value (reduced fraction)</th><th></th></tr></thead><tbody>
        <tr><td>b<sub>yx</sub></td><td class="frac">${fracStr(ex.byx)}</td></tr>
        <tr><td>a</td><td class="frac">${fracStr(ex.ayx)}</td></tr>
        <tr><td>b<sub>xy</sub></td><td class="frac">${fracStr(ex.bxy)}</td></tr>
        <tr><td>a′</td><td class="frac">${fracStr(ex.axy)}</td></tr>
        <tr><td>b<sub>yx</sub> · b<sub>xy</sub></td><td class="frac">${fracStr(ex.prod)}</td></tr>
        <tr><td>r² = S<sub>xy</sub>² / (S<sub>xx</sub>S<sub>yy</sub>)</td><td class="frac">${fracStr(ex.r2)}</td></tr>
      </tbody></table></div>
      <p class="result">${ex.equal ? '<span class="yes">✓</span> b<sub>yx</sub> · b<sub>xy</sub> = r² exactly' : '<span class="no">✗</span> not equal'} · ${ex.signsAgree ? '<span class="yes">✓</span> both slopes have the sign of S<sub>xy</sub>' : (ex.sign === 0 ? "S<sub>xy</sub> = 0: both slopes are 0 and r = 0" : '<span class="no">✗</span> signs differ')}</p>
      <p class="note">Data scaled to integers by 10<sup>${ex.dx}</sup> (x) and 10<sup>${ex.dy}</sup> (y). r itself is ${isSquare(ex.r2) ? "rational here (r² is a perfect square)" : "irrational here (r² is not the square of a rational), so only r² can be compared exactly"}.</p>`;
    } else if (ex) h += `<p class="note">Exact check needs S<sub>xx</sub> &gt; 0 and S<sub>yy</sub> &gt; 0.</p>`;
    $("#verify").innerHTML = h;
  }
  function isqrt(n) { if (n < 2n) return n; let x = BigInt(Math.floor(Math.sqrt(Number(n)))); if (x === 0n) x = 1n; for (;;) { const y = (x + n / x) >> 1n; if (y >= x) { while (x * x > n) x--; while ((x + 1n) * (x + 1n) <= n) x++; return x; } x = y; } }
  function isSquare(q) { const a = isqrt(q.n < 0n ? -q.n : q.n), b = isqrt(q.d); return a * a === (q.n < 0n ? -q.n : q.n) && b * b === q.d; }

  function residuals(s) {
    if (s.degX) { $("#resid-plot").innerHTML = ""; $("#resid-table").innerHTML = ""; $("#resid-note").textContent = ""; return; }
    const x = CUR.xs.map(Number);
    plot($("#resid-plot"), { title: "Residuals eᵢ = yᵢ − (a + b xᵢ) against x", height: 240, xLabel: CUR.X,
      layers: [{ type: "hline", y: 0, color: css("--fg2") }, { type: "points", x, y: s.e, color: css("--s1"), r: x.length > 150 ? 2.5 : 4, tip: (i) => `x = ${CUR.xs[i]}, e = ${f(s.e[i], 4)}` }] });
    const m = Math.min(s.n, 300);
    let h = `<thead><tr><th class="num">i</th><th class="num">x</th><th class="num">y</th><th class="num">ŷ</th><th class="num">e</th></tr></thead><tbody>`;
    for (let i = 0; i < m; i++) h += `<tr><td class="num">${i + 1}</td><td class="num">${CUR.xs[i]}</td><td class="num">${CUR.ys[i]}</td><td class="num">${f(s.ayx + s.byx * x[i], 3)}</td><td class="num">${f(s.e[i], 3)}</td></tr>`;
    $("#resid-table").innerHTML = h + "</tbody>";
    $("#resid-note").innerHTML = `Σeᵢ = ${sci(s.sumE)} and Σxᵢeᵢ = ${sci(s.sumXE)}: zero up to rounding, as the normal equations require. SST = ${g(s.sst, 8)}, SSR = ${g(s.ssr, 8)}, SSE = ${g(s.sse, 8)}, SSR + SSE = ${g(s.ssr + s.sse, 8)}${m < s.n ? ` · table shows the first ${m} points` : ""}.`;
  }

  // ======================================================================
  // §2.4 SSE landscape + gradient descent
  // ======================================================================
  function landscape() {
    const s = CUR.s, box = $("#landscape");
    if (!s || s.degX || s.n < 2) { box.innerHTML = `<p class="note">Needs a dataset with S<sub>xx</sub> &gt; 0.</p>`; $("#gd-tiles").innerHTML = ""; $("#gd-note").textContent = ""; return; }
    const x = CUR.xs.map(Number), y = CUR.ys.map(Number);
    const gd = R.gradientDescent(x, y, 0, 0, 400000, 1e-7);
    const as = s.ayx, bs = s.byx;
    let a0 = Math.min(0, as), a1 = Math.max(0, as), b0 = Math.min(0, bs), b1 = Math.max(0, bs);
    for (const [a, b] of gd.path) { if (Number.isFinite(a) && Number.isFinite(b)) { a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); } }
    const da = (a1 - a0) || Math.max(1, Math.abs(as)), db = (b1 - b0) || Math.max(1, Math.abs(bs));
    a0 -= 0.12 * da; a1 += 0.12 * da; b0 -= 0.12 * db; b1 += 0.12 * db;
    box.innerHTML = ""; box.classList.add("chart");
    const t = document.createElement("p"); t.className = "ttl"; t.textContent = "SSE(a, b), log colour scale: darker = smaller"; box.appendChild(t);
    const lg = document.createElement("div"); lg.className = "legend";
    lg.innerHTML = `<span style="--c:${css("--s2")}">gradient-descent path from (0, 0)</span><span style="--c:${css("--fg")}">✕ closed-form (a, b)</span>`; box.appendChild(lg);
    const cv = document.createElement("canvas"); box.appendChild(cv);
    const W = 640, H = 340, L = 60, Rm = 12, T = 8, B = 42, pw = W - L - Rm, ph = H - T - B, dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr;
    const c = cv.getContext("2d"); c.scale(dpr, dpr);
    const PX = (a) => L + ((a - a0) / (a1 - a0)) * pw, PY = (b) => T + ph - ((b - b0) / (b1 - b0)) * ph;
    // SSE = SSEmin + n(a + b x̄ − ȳ)² + Sxx (b − b*)²
    const sse = (a, b) => s.sse + s.n * (a + b * s.mx - s.my) ** 2 + s.sxx * (b - bs) ** 2;
    const hexRGB = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim()); if (!m) return [42, 120, 214]; const v = parseInt(m[1], 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
    const C1 = hexRGB(css("--s1")), C0 = hexRGB(css("--bg"));
    const img = c.createImageData(Math.round(pw * dpr), Math.round(ph * dpr));
    const iw = img.width, ih = img.height;
    const lo = Math.log10(s.sse + 1e-12 * (s.sst || 1) + 1e-300), corners = [sse(a0, b0), sse(a0, b1), sse(a1, b0), sse(a1, b1)];
    const hi = Math.log10(Math.max(...corners));
    const bands = 14;
    for (let j = 0; j < ih; j++) {
      const b = b1 - ((j + 0.5) / ih) * (b1 - b0);
      for (let i = 0; i < iw; i++) {
        const a = a0 + ((i + 0.5) / iw) * (a1 - a0);
        let u = (Math.log10(sse(a, b)) - lo) / (hi - lo || 1); u = Math.max(0, Math.min(1, u));
        const q = Math.floor(u * bands) / bands, w = 0.08 + 0.85 * (1 - q);
        const k = (j * iw + i) * 4;
        img.data[k] = C0[0] + (C1[0] - C0[0]) * w; img.data[k + 1] = C0[1] + (C1[1] - C0[1]) * w; img.data[k + 2] = C0[2] + (C1[2] - C0[2]) * w; img.data[k + 3] = 255;
      }
    }
    c.putImageData(img, L * dpr, T * dpr);
    c.strokeStyle = css("--line"); c.lineWidth = 1; c.strokeRect(L, T, pw, ph);
    c.fillStyle = css("--fg2"); c.font = "11px system-ui, sans-serif"; c.textAlign = "center";
    niceTicks(a0, a1, 6).forEach((v) => { c.fillRect(PX(v), T + ph, 1, 4); c.fillText(tfmt(v), PX(v), T + ph + 16); });
    c.textAlign = "right";
    niceTicks(b0, b1, 5).forEach((v) => { c.fillRect(L - 4, PY(v), 4, 1); c.fillText(tfmt(v), L - 7, PY(v) + 4); });
    c.textAlign = "center"; c.fillText("intercept a", L + pw / 2, H - 6);
    c.save(); c.translate(13, T + ph / 2); c.rotate(-Math.PI / 2); c.fillText("slope b", 0, 0); c.restore();
    c.save(); c.beginPath(); c.rect(L, T, pw, ph); c.clip();
    c.strokeStyle = css("--s2"); c.lineWidth = 1.6; c.lineJoin = "round"; c.beginPath();
    gd.path.forEach(([a, b], i) => (i ? c.lineTo(PX(a), PY(b)) : c.moveTo(PX(a), PY(b)))); c.stroke();
    c.fillStyle = css("--s2"); c.beginPath(); c.arc(PX(0), PY(0), 4.5, 0, 7); c.fill();
    const cx = PX(as), cy = PY(bs);
    c.strokeStyle = css("--bg"); c.lineWidth = 5; c.beginPath(); c.moveTo(cx - 7, cy - 7); c.lineTo(cx + 7, cy + 7); c.moveTo(cx - 7, cy + 7); c.lineTo(cx + 7, cy - 7); c.stroke();
    c.strokeStyle = css("--fg"); c.lineWidth = 2; c.stroke();
    c.restore();
    $("#gd-tiles").innerHTML = tile("closed form (a, b)", `(${g(as, 6)}, ${g(bs, 6)})`) + tile("gradient descent ends at", `(${g(gd.a, 6)}, ${g(gd.b, 6)})`) +
      tile("iterations", (gd.converged ? "" : "&gt; ") + nn(gd.it)) + tile("condition number κ of H", f(gd.kappa, 1));
    const rate = 1 - 1 / gd.kappa;
    $("#gd-note").innerHTML = `Stopping rule: distance to the closed-form solution below 10<sup>−7</sup> of its norm. With step 1/λ<sub>max</sub> the error along the steep axis of the ellipses is removed in one step, while along the flat axis it shrinks only by a factor 1 − 1/κ = ${f(rate, 6)} per step, so about ${nn(Math.log(1e-7) / Math.log(rate))} steps are needed: the same order as observed. ${gd.converged ? "" : "The run was stopped at the iteration cap. "}x̄/s<sub>x</sub> = ${f(s.mx / s.sx, 2)} here.`;
  }

  // ======================================================================
  // §4.4 batch
  // ======================================================================
  function batch() {
    $("#b-go").disabled = true; $("#b-note").textContent = "Running…";
    setTimeout(() => {
      const M = +$("#b-M").value, b = R.batch(M, +$("#b-seed").value | 0);
      $("#b-tiles").innerHTML = tile("datasets", nn(b.M)) + tile("max |r − ±√(b<sub>yx</sub>b<sub>xy</sub>)|", sci(b.maxAbs)) + tile("max relative difference", sci(b.maxRel)) +
        tile("bit-identical", pct(b.zero / b.M)) + tile("signs agree", `${nn(b.signOk)} / ${nn(b.M)}`) + tile("exact check (integer sets)", `${nn(b.exactOk)} / ${nn(b.exactTried)} ✓`);
      const lo = -18, hi = -14, bins = 16, w = (hi - lo) / bins, cnt = new Array(bins).fill(0);
      for (const v of b.logs) { const i = Math.max(0, Math.min(bins - 1, Math.floor((v - lo) / w))); cnt[i]++; }
      const edges = []; for (let i = 0; i <= bins; i++) edges.push(lo + i * w);
      plot($("#b-plot"), { title: "Size of the non-zero floating-point differences", caption: `log₁₀|r − ±√(b<sub>yx</sub>b<sub>xy</sub>)| over the ${nn(b.logs.length)} datasets where the two are not bit-identical`, height: 220,
        xLabel: "log₁₀ of the difference", yLabel: "datasets", xFmt: (v) => String(v).replace("-", "−"),
        layers: [{ type: "hist", edges, dens: cnt, color: css("--s1"), tip: (i) => `${f(edges[i], 2)} to ${f(edges[i + 1], 2)}: ${nn(cnt[i])} datasets` },
          { type: "vline", x: Math.log10(Number.EPSILON / 2), color: css("--fg2") }] });
      $("#b-note").innerHTML = `Dashed line: the unit roundoff 2<sup>−53</sup> ≈ 1.1 × 10<sup>−16</sup>. Every difference is a few units in the last place of a double, i.e. pure rounding (one square root, two divisions and a product take different rounding paths), and in the integer-valued datasets, where the arithmetic can be done exactly, b<sub>yx</sub>·b<sub>xy</sub> and r² are the same rational number every time.`;
      $("#b-go").disabled = false;
    }, 20);
  }

  // ======================================================================
  // §5.1 factorised table
  // ======================================================================
  const FT = { xv: ["1", "2", "3", "4"], rw: [1, 3, 2, 4], yv: ["10", "20", "30"], cw: [2, 1, 5], perturb: false };
  function ftRender() {
    const O = FT.rw.map((a) => FT.cw.map((b) => a * b));
    if (FT.perturb && O[0][0] > 0) { O[0][0]--; O[0][1]++; }
    const xs = [], ys = [];
    O.forEach((row, i) => row.forEach((c, j) => { for (let k = 0; k < c; k++) { xs.push(FT.xv[i]); ys.push(FT.yv[j]); } }));
    const n = xs.length;
    const rt = O.map((r) => r.reduce((a, b) => a + b, 0)), ct = FT.cw.map((_, j) => O.reduce((a, r) => a + r[j], 0));
    let h = `<div class="panel"><div style="overflow-x:auto"><table class="ft"><thead><tr><th>x \\ y</th>${FT.yv.map((v, j) => `<th><input data-k="yv" data-i="${j}" value="${esc(v)}"></th>`).join("")}<th>n<sub>i·</sub></th><th>row weight</th></tr></thead><tbody>`;
    O.forEach((row, i) => {
      h += `<tr><td><input data-k="xv" data-i="${i}" value="${esc(FT.xv[i])}"></td>${row.map((c) => `<td>${c}</td>`).join("")}<td><b>${rt[i]}</b></td><td><input data-k="rw" data-i="${i}" type="number" min="0" max="50" value="${FT.rw[i]}"></td></tr>`;
    });
    h += `<tr class="tot"><td>n<sub>·j</sub></td>${ct.map((c) => `<td>${c}</td>`).join("")}<td>${n}</td><td></td></tr>`;
    h += `<tr><td>column weight</td>${FT.cw.map((c, j) => `<td><input data-k="cw" data-i="${j}" type="number" min="0" max="50" value="${c}"></td>`).join("")}<td></td><td></td></tr></tbody></table></div>
      <div class="controls" style="margin-top:8px"><label style="flex-direction:row;align-items:center;gap:6px"><input id="ft-p" type="checkbox"${FT.perturb ? " checked" : ""}> move one record from the first cell to its right neighbour (breaks the factorisation)</label></div></div>`;
    $("#ft").innerHTML = h;
    $("#ft").querySelectorAll("input[data-k]").forEach((inp) => inp.addEventListener("change", () => {
      const k = inp.dataset.k, i = +inp.dataset.i;
      if (k === "rw" || k === "cw") FT[k][i] = Math.max(0, Math.min(50, Math.round(+inp.value) || 0));
      else if (R.parseDec(inp.value)) FT[k][i] = inp.value.trim();
      ftRender();
    }));
    $("#ft-p").addEventListener("change", (e) => { FT.perturb = e.target.checked; ftRender(); });
    if (n < 2) { $("#ft-note").textContent = "Give the table at least two records."; return; }
    const ex = R.exact(xs, ys), st = R.stats(xs.map(Number), ys.map(Number));
    // does f_ij = f_i. f_.j hold in every cell?  ⇔  n·n_ij = n_i. n_.j
    const fact = O.every((row, i) => row.every((c, j) => n * c === rt[i] * ct[j]));
    $("#ft-note").innerHTML = `${fact ? '<span class="yes">Factorises</span>: n·n<sub>ij</sub> = n<sub>i·</sub>n<sub>·j</sub> in every cell.' : '<span class="no">Does not factorise</span> any more.'} n = ${n}. Exact covariance s<sub>xy</sub> = <b>${fracStr(ex.cov)}</b>; floating point: ${sci(st.cov)}${Number.isFinite(st.r) ? `; r = ${fact ? "0" : f(st.r, 5)}` : ""}.`;
  }

  // ======================================================================
  // §6.1 pairs
  // ======================================================================
  const PK = Object.keys(R.PAIRS);
  $("#p-key").innerHTML = PK.map((k) => `<option value="${k}"${k === "sign" ? " selected" : ""}>${R.PAIRS[k].name}</option>`).join("");
  function pairs() {
    const key = $("#p-key").value, P = R.PAIRS[key];
    $("#p-desc").innerHTML = `${P.desc} <span class="pill">ρ = ${P.rho}</span> <span class="pill">${P.indep ? "independent" : "dependent"}</span>`;
    $("#p-go").disabled = true; $("#p-note").textContent = "Simulating…";
    setTimeout(() => {
      const n = +$("#p-n").value, M = +$("#p-M").value, seed = +$("#p-seed").value | 0;
      const r = R.simulatePairs(key, n, M, seed);
      const sm = r.sample, k = Math.min(n, 1000);
      plot($("#p-scatter"), { title: `One sample of n = ${n}`, caption: `r = ${f(sm.s.r, 3)} · χ² (quartile bins) = ${f(r.sampleChi.chi2, 1)}, p = ${r.sampleChi.p < 1e-4 ? sci(r.sampleChi.p) : f(r.sampleChi.p, 4)}`, height: 260,
        layers: [{ type: "points", x: sm.x.slice(0, k), y: sm.y.slice(0, k), color: css("--s1"), r: n > 300 ? 2 : 3 }] });
      const c = P.rho, sd = Math.sqrt(P.tau2);
      const vals = Array.from(r.rs, (v) => Math.sqrt(n) * (v - c));
      const lim = Math.max(4, 4 * sd), bins = 40, w = (2 * lim) / bins, cnt = new Array(bins).fill(0);
      for (const v of vals) { const i = Math.floor((v + lim) / w); if (i >= 0 && i < bins) cnt[i]++; }
      const edges = []; for (let i = 0; i <= bins; i++) edges.push(-lim + i * w);
      const dens = cnt.map((q) => q / (M * w));
      const xs = []; for (let i = 0; i <= 200; i++) xs.push(-lim + (i * 2 * lim) / 200);
      const ph = (z, s0) => Math.exp(-0.5 * (z / s0) ** 2) / (s0 * Math.sqrt(2 * Math.PI));
      const lab = c === 0 ? "√n · r" : `√n · (r − ${c})`;
      plot($("#p-hist"), { title: `${lab} over ${nn(M)} samples`, height: 260,
        legend: c === 0 ? [["simulated", css("--s1")], ["N(0, 1): the law under independence", css("--fg2"), true], [`N(0, τ²), τ² = ${f(P.tau2, 3)}`, css("--s2")]] : [["simulated", css("--s1")], [`N(0, (1 − ρ²)²)`, css("--s2")]],
        layers: [{ type: "hist", edges, dens, color: css("--s1"), opacity: 0.55, tip: (i) => `${f(edges[i], 2)} to ${f(edges[i + 1], 2)}: ${cnt[i]}` },
          ...(c === 0 ? [{ type: "line", x: xs, y: xs.map((z) => ph(z, 1)), color: css("--fg2"), dash: "5 4", width: 2 }] : []),
          { type: "line", x: xs, y: xs.map((z) => ph(z, sd)), color: css("--s2"), width: 2 }] });
      $("#p-tiles").innerHTML = tile("ρ in the model", String(P.rho)) + tile("mean of r", f(r.meanR, 4)) + tile("n · Var(r) vs τ²", `${f(n * r.varR, 3)} vs ${f(P.tau2, 3)}`) +
        tile("z test of ρ = 0 rejects", pct(r.rejR)) + tile("χ² independence test rejects", pct(r.rejChi));
      $("#p-note").innerHTML = P.indep ? "Independent model: both tests should reject about 5% of the time (their level)." : c === 0 ? `Uncorrelated but dependent: r is centred at 0, yet the χ² test rejects independence in ${pct(r.rejChi)} of the samples.` : "Correlated, hence dependent (contrapositive of the theorem): both tests reject.";
      $("#p-go").disabled = false;
    }, 20);
  }

  // ---------------- wiring ----------------
  const resBox = document.createElement("label");
  resBox.style.cssText = "flex-direction:row;align-items:center;gap:6px";
  resBox.innerHTML = `<input id="show-res" type="checkbox" checked> show residuals`;
  $("#ds-reset").parentNode.appendChild(resBox);
  $("#show-res").addEventListener("change", () => renderLab());
  $("#ds").addEventListener("change", load);
  ["#syn-n", "#syn-rho", "#syn-seed"].forEach((q) => $(q).addEventListener("change", load));
  $("#ds-reset").addEventListener("click", load);
  $("#csv-go").addEventListener("click", load);
  $("#b-go").addEventListener("click", batch);
  $("#p-go").addEventListener("click", pairs);
  $("#p-key").addEventListener("change", pairs);

  anscombe(); load(); batch(); ftRender(); pairs();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { anscombe(); renderLab(); batch(); pairs(); });
})();
