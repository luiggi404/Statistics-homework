// HW8 — page wiring: controls, tables and charts. Computation lives in conv.js and bayes.js.
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const C = window.HW8C, B = window.HW8B, H4 = window.HW4;
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const col = () => ({ s1: css("--s1"), s2: css("--s2"), fg: css("--fg"), fg2: css("--fg2"), ok: css("--ok"), bad: css("--bad"), line: css("--line"), bg: css("--bg") });
  const nn = (n) => Math.round(n).toLocaleString("en");
  const f = (v, d = 3) => (Number.isFinite(v) ? (+v.toFixed(d)).toLocaleString("en", { maximumFractionDigits: d, minimumFractionDigits: 0 }).replace("-", "−") : "—");
  const pct = (v, d = 1) => (Number.isFinite(v) ? (v * 100).toFixed(d) + "%" : "—");
  const sci = (v) => (v === 0 ? "0" : v >= 0.01 ? pct(v, v < 0.1 ? 2 : 1) : v.toExponential(1).replace("e-", "e−"));
  const tile = (lbl, v, o) => `<div class="tile"><div class="lbl">${lbl}</div><div class="v${o ? " o" : ""}">${v}</div></div>`;
  const debounce = (fn, ms = 120) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };

  function hist(arr, lo, hi, bins) {
    const w = (hi - lo) / bins, c = new Float64Array(bins);
    let k = 0;
    for (const v of arr) { const i = Math.floor((v - lo) / w); if (i >= 0 && i < bins) { c[i]++; } k++; }
    const edges = []; for (let i = 0; i <= bins; i++) edges.push(lo + i * w);
    return { edges, dens: Array.from(c, (x) => x / (k * w)) };
  }
  const npdf = (x, sd = 1) => Math.exp(-0.5 * (x / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));

  // ======================================================================
  // §2 modes experiment
  // ======================================================================
  const EXK = Object.keys(C.EXAMPLES);
  $("#m-ex").innerHTML = EXK.map((k) => `<option value="${k}"${k === "bern1n" ? " selected" : ""}>${C.EXAMPLES[k].name}</option>`).join("");
  const MODE_NAMES = { as: "Almost sure", p: "In probability", l2: "Mean square (L²)", d: "In distribution" };

  function matrix(sel) {
    let h = `<thead><tr><th>Sequence</th>${Object.values(MODE_NAMES).map((m) => `<th>${m}</th>`).join("")}</tr></thead><tbody>`;
    for (const k of EXK) {
      const md = C.EXAMPLES[k].modes;
      h += `<tr class="${k === sel ? "sel" : ""}"><td>${C.EXAMPLES[k].name}</td>${Object.keys(MODE_NAMES).map((m) => `<td class="${md[m][0] ? "y" : "n"}">${md[m][0] ? "✓" : "✗"}</td>`).join("")}</tr>`;
    }
    $("#m-matrix").innerHTML = h + "</tbody>";
  }

  function raster(box, r) {
    const K = col();
    box.innerHTML = ""; box.classList.add("chart");
    const t = document.createElement("p"); t.className = "ttl"; t.textContent = `Exceedances |Xₙ − X| > ${r.eps} for the first ${r.raster.length} paths`; box.appendChild(t);
    const cv = document.createElement("canvas");
    const W = 640, rowH = 7, top = 6, L = 44, R = 10, bot = 30, Hh = top + r.raster.length * rowH + bot;
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = Hh * dpr; box.appendChild(cv);
    const g = cv.getContext("2d"); g.scale(dpr, dpr);
    const pw = W - L - R, cw = pw / r.cols;
    g.fillStyle = K.line; g.fillRect(L, top, pw, r.raster.length * rowH);
    g.fillStyle = K.bg; g.fillRect(L + 0.5, top + 0.5, pw - 1, r.raster.length * rowH - 1);
    r.raster.forEach((row, i) => {
      g.fillStyle = K.s1;
      for (let c = 0; c < r.cols; c++) if (row[c]) g.fillRect(L + c * cw, top + i * rowH + 1, Math.max(1.2, cw), rowH - 2);
    });
    g.fillStyle = K.fg2; g.font = "11px system-ui, sans-serif"; g.textAlign = "center";
    for (let e = 0; Math.pow(10, e) <= r.N; e++) {
      const n = Math.pow(10, e), x = L + (r.N === 1 ? 0 : (Math.log(n) / Math.log(r.N)) * pw);
      g.fillRect(x, top + r.raster.length * rowH, 1, 4);
      g.fillText(n >= 1000 ? n / 1000 + "k" : String(n), x, top + r.raster.length * rowH + 16);
    }
    g.fillText("n (log scale)", L + pw / 2, Hh - 2);
    g.save(); g.translate(12, top + (r.raster.length * rowH) / 2); g.rotate(-Math.PI / 2); g.fillText("path ω", 0, 0); g.restore();
  }

  function runModes() {
    const key = $("#m-ex").value, ex = C.EXAMPLES[key];
    const N = +$("#m-N").value, M = +$("#m-M").value, eps = +$("#m-eps").value, seed = +$("#m-seed").value | 0;
    $("#m-def").innerHTML = ex.def;
    $("#m-verdict").innerHTML = `<thead><tr><th>Mode</th><th>Converges?</th><th>Why</th></tr></thead><tbody>` +
      Object.keys(MODE_NAMES).map((m) => `<tr><td>${MODE_NAMES[m]}</td><td class="${ex.modes[m][0] ? "yes" : "no"}">${ex.modes[m][0] ? "yes" : "no"}</td><td>${ex.modes[m][1]}</td></tr>`).join("") + "</tbody>";
    matrix(key);
    const r = C.modes({ key, N, M, eps, seed });
    const K = col();
    raster($("#m-raster"), r);
    const settled = r.lastEx.filter((v) => v < N / 10).length / M;
    $("#m-raster-note").innerHTML = `Among all ${nn(M)} paths, ${pct(settled)} had their last exceedance before n = ${nn(N / 10)} (one tenth of the horizon). ` +
      (ex.modes.as[0] ? "Rows go blank: each path settles, at its own random time." : "Rows keep getting dots: the deviations never stop, even though they become rarer at each fixed n.");
    const L = [
      { type: "line", x: r.grid, y: r.pP, color: K.s1, width: 1.2, opacity: 0.55 },
      { type: "line", x: r.grid, y: r.exactP, color: K.s1, width: 2 },
      { type: "line", x: r.grid, y: r.pSup, color: K.s2, width: 2 },
    ];
    if (r.exactSup) L.push({ type: "line", x: r.grid, y: r.exactSup, color: K.s2, width: 1.3, dash: "5 4" });
    window.plot($("#m-prob"), {
      title: "Probability of a deviation larger than ε", xLog: true, yMin: 0, yMax: 1.02, height: 240, xLabel: "n", layers: L,
      legend: [["P(|Xₙ − X| > ε): exact", K.s1], ["simulated", K.s1 + "88"], ["P(sup k≥n |Xₖ − X| > ε): simulated", K.s2]].concat(r.exactSup ? [["exact (infinite horizon)", K.s2, true]] : []),
    });
    const mseSim = r.mse.map((v) => Math.max(v, 1e-12)), mseEx = r.exactMse.map((v) => Math.max(v, 1e-12));
    const lo = Math.max(1e-8, Math.min(...mseEx.filter((v) => v > 0)) / 2);
    window.plot($("#m-mse"), {
      title: "Mean square error E|Xₙ − X|²", xLog: true, yLog: true, yMin: lo, height: 240, xLabel: "n",
      layers: [{ type: "line", x: r.grid, y: mseSim.map((v) => (v < lo ? NaN : v)), color: K.s1, width: 1.2, opacity: 0.55 }, { type: "line", x: r.grid, y: mseEx, color: K.s1, width: 2 }],
      legend: [["exact", K.s1], ["simulated", K.s1 + "88"]],
    });
  }
  ["#m-ex", "#m-eps", "#m-N", "#m-M", "#m-seed"].forEach((s) => $(s).addEventListener("change", runModes));
  $("#m-new").addEventListener("click", () => { $("#m-seed").value = Math.floor(Math.random() * 1e6); runModes(); });

  // ======================================================================
  // §3.2 CLT: Z_n vs Z_2n
  // ======================================================================
  function runCLT() {
    const key = $("#c-dist").value, n = +$("#c-n").value, M = +$("#c-M").value, seed = +$("#c-seed").value | 0;
    const r = C.cltPairs({ key, n, M, seed }), K = col();
    const diff = Float64Array.from(r.z2n, (v, i) => v - r.zn[i]);
    const sdd = Math.sqrt(2 - Math.SQRT2);
    let s2 = 0; for (const v of diff) s2 += v * v;
    let mad = 0; for (const v of r.mean) mad += Math.abs(v); mad /= M;
    $("#c-tiles").innerHTML =
      tile("KS distance Zₙ vs N(0,1)", f(C.ksToNormal(r.zn), 4)) +
      tile("noise floor ≈ 0.87/√M", f(0.87 / Math.sqrt(M), 4)) +
      tile("corr(Zₙ, Z₂ₙ)  (theory 0.7071)", f(C.corr(r.zn, r.z2n), 4), true) +
      tile("SD(Z₂ₙ − Zₙ)  (theory 0.7654)", f(Math.sqrt(s2 / M), 4), true) +
      tile("mean |X̄ₙ − μ|  (theory ≈ 0.798σ/√n)", f(mad, 4));
    const lat = key === "rad" || key === "bern";
    const bins = lat ? Math.min(60, Math.max(8, Math.round(Math.sqrt(n) * 3))) : 60;
    const hz = hist(r.zn, -4, 4, bins), xs = []; for (let x = -4; x <= 4.0001; x += 0.05) xs.push(x);
    window.plot($("#c-hist"), {
      title: `Distribution of Zₙ over ${nn(M)} paths, n = ${n}`, xMin: -4, xMax: 4, yMin: 0, height: 240, xLabel: "Zₙ",
      layers: [{ type: "hist", edges: hz.edges, dens: hz.dens, color: K.s1, opacity: 0.55 }, { type: "line", x: xs, y: xs.map((x) => npdf(x)), color: K.fg, width: 1.5, dash: "5 4" }],
      legend: [["simulated", K.s1], ["N(0,1) density", K.fg, true]],
    });
    const P = Math.min(M, 1500);
    window.plot($("#c-scatter"), {
      title: "Same path, twice the data: Zₙ vs Z₂ₙ", xMin: -4, xMax: 4, yMin: -4, yMax: 4, height: 240, xLabel: "Zₙ", yLabel: "Z₂ₙ",
      layers: [{ type: "points", x: Array.from(r.zn.slice(0, P)), y: Array.from(r.z2n.slice(0, P)), color: K.s2, r: 1.6 },
        { type: "line", x: [-4, 4], y: [-4, 4], color: K.fg2, width: 1, dash: "4 4" }],
      legend: [[`first ${nn(P)} paths`, K.s2], ["Z₂ₙ = Zₙ (what convergence in probability would need)", K.fg2, true]],
    });
    const hd = hist(diff, -3.5, 3.5, 56);
    const xd = []; for (let x = -3.5; x <= 3.5001; x += 0.05) xd.push(x);
    window.plot($("#c-diff"), {
      title: "Z₂ₙ − Zₙ does not shrink: its law is N(0, 2 − √2) for every n", xMin: -3.5, xMax: 3.5, yMin: 0, height: 220, xLabel: "Z₂ₙ − Zₙ",
      layers: [{ type: "hist", edges: hd.edges, dens: hd.dens, color: K.s2, opacity: 0.55 }, { type: "line", x: xd, y: xd.map((x) => npdf(x, sdd)), color: K.fg, width: 1.5, dash: "5 4" }],
      legend: [["simulated", K.s2], ["N(0, 2 − √2)", K.fg, true]],
    });
  }
  ["#c-dist", "#c-n", "#c-M", "#c-seed"].forEach((s) => $(s).addEventListener("change", runCLT));

  // ======================================================================
  // §4.2 spread of S_n under dependence
  // ======================================================================
  function runSpread() {
    const key = $("#s-model").value;
    $("#s-rho-l").classList.toggle("hide", key !== "ar");
    $("#s-c-l").classList.toggle("hide", key !== "shock");
    const rho = Math.max(-0.95, Math.min(0.99, +$("#s-rho").value || 0)), c = Math.max(0, Math.min(1, +$("#s-c").value || 0));
    const N = +$("#s-N").value, M = +$("#s-M").value, seed = +$("#s-seed").value | 0;
    const r = C.spread({ key, N, M, seed, rho, c }), K = col();
    const ratio = r.sdTrue / r.sdNaive;
    $("#s-tiles").innerHTML =
      tile("fitted slope of log IQR(Sₙ)", f(r.slope, 3)) +
      tile(`true SD of X̄ at n = ${nn(N)}`, key === "cauchy" ? "∞" : f(r.sdTrue, 4), true) +
      tile("naive σ/√n", key === "cauchy" ? "—" : f(r.sdNaive, 4)) +
      tile("naive 95% CI coverage", pct(r.coverage, 1), r.coverage < 0.93);
    const x0 = r.grid[0], y0 = r.theory[0] || r.iqr[0];
    window.plot($("#s-plot"), {
      title: `Spread of Sₙ (interquartile range over ${nn(M)} replications), log–log`, xLog: true, yLog: true, height: 260, xLabel: "n",
      layers: [
        { type: "line", x: [x0, N], y: [y0, y0 * Math.sqrt(N / x0)], color: K.fg2, width: 1, dash: "2 4" },
        { type: "line", x: [x0, N], y: [y0, y0 * (N / x0)], color: K.fg2, width: 1, dash: "8 4" },
        { type: "line", x: r.grid, y: r.theory.map((v) => (v > 0 ? v : NaN)), color: K.s1, width: 2 },
        { type: "points", x: r.grid, y: r.iqr, color: K.s2, r: 3, tip: (i) => `n = ${nn(r.grid[i])}: IQR ${f(r.iqr[i], 2)} (theory ${f(r.theory[i], 2)})` },
      ],
      legend: [["slope ½ (√n)", K.fg2, true], ["slope 1 (n)", K.fg2, true], ["theory", K.s1], ["simulated", K.s2]],
    });
    const notes = {
      iid: "Slope ½: the √n law. The naive interval has its nominal 95% coverage.",
      ar: `Slope still ½, but the line is shifted up: the long-run variance is (1 + ρ)/(1 − ρ) = ${f((1 + rho) / (1 - rho), 2)} times σ², so the true standard error is ${f(Math.sqrt((1 + rho) / (1 - rho)), 2)}× the naive one and the effective sample size is about n·(1 − ρ)/(1 + ρ) = ${nn((N * (1 - rho)) / (1 + rho))}. ${rho > 0 ? "The naive interval is too narrow." : "With ρ &lt; 0 the naive interval is too wide (conservative)."}`,
      anti: "Slope 0: the pairs cancel, the sum never exceeds one term (odd n only are shown; for even n, Sₙ = 0 exactly). The naive interval is far too wide.",
      shock: `For small n the private noise dominates (slope ½), for n ≳ (1 − c)/c = ${f((1 - c) / Math.max(c, 1e-9), 0)} the shared shock does (slope 1). The mean does not converge to 0: SD(X̄) → √c = ${f(Math.sqrt(c), 3)}, whatever n. No LLN, and the naive interval misses most of the time.`,
      cauchy: "Slope 1: the IQR of Sₙ is exactly 2n, i.e. X̄ₙ has the same Cauchy law as one observation. There is no σ, the √n law does not apply, and the 'interval' x̄ ± 1.96 s/√n has no theoretical justification (its coverage here is an accident of s being huge too).",
    };
    $("#s-note").innerHTML = notes[key] + (key !== "cauchy" && key !== "anti" ? ` True/naive standard error ratio: ${f(ratio, 2)}.` : "");
  }
  ["#s-model", "#s-rho", "#s-c", "#s-N", "#s-M", "#s-seed"].forEach((s) => $(s).addEventListener("change", runSpread));

  // ======================================================================
  // §7 IDS alert
  // ======================================================================
  function runIDS() {
    const prior = Math.pow(10, +$("#i-prior").value), sens = +$("#i-sens").value, fpr = Math.pow(10, +$("#i-fpr").value), k = +$("#i-k").value;
    $("#i-prior-v").textContent = sci(prior); $("#i-sens-v").textContent = pct(sens, 1); $("#i-fpr-v").textContent = sci(fpr);
    const r = B.alertPosterior(prior, sens, fpr, k), K = col();
    $("#i-tiles").innerHTML =
      tile("prior P(attack)", sci(prior)) +
      tile(`likelihood ratio${k > 1 ? " (all " + k + " alerts)" : ""}`, f(r.lr, r.lr < 100 ? 1 : 0)) +
      tile(`posterior P(attack | ${k > 1 ? k + " alerts" : "alert"})`, pct(r.post, r.post < 0.1 ? 2 : 1), true) +
      tile("alerts that are false alarms", pct(1 - r.post, 1));
    const T = 1e6, att = T * prior, ben = T - att;
    if (k === 1) {
      $("#i-nf").innerHTML = `<thead><tr><th></th><th>alert</th><th>no alert</th><th>total</th></tr></thead><tbody>
        <tr><td>attack</td><td>${nn(att * sens)}</td><td>${nn(att * (1 - sens))}</td><td>${nn(att)}</td></tr>
        <tr><td>benign</td><td>${nn(ben * fpr)}</td><td>${nn(ben * (1 - fpr))}</td><td>${nn(ben)}</td></tr>
        <tr class="tot"><td>total</td><td>${nn(att * sens + ben * fpr)}</td><td>${nn(att * (1 - sens) + ben * (1 - fpr))}</td><td>${nn(T)}</td></tr></tbody>`;
    } else {
      $("#i-nf").innerHTML = `<thead><tr><th></th><th>all ${k} alert</th><th>total</th></tr></thead><tbody>
        <tr><td>attack</td><td>${f(att * Math.pow(sens, k), 1)}</td><td>${nn(att)}</td></tr>
        <tr><td>benign</td><td>${f(ben * Math.pow(fpr, k), 1)}</td><td>${nn(ben)}</td></tr>
        <tr class="tot"><td>total</td><td>${f(att * Math.pow(sens, k) + ben * Math.pow(fpr, k), 1)}</td><td>${nn(T)}</td></tr></tbody>`;
    }
    $("#i-formula").innerHTML =
      `P(attack | ${k > 1 ? k + " alerts" : "alert"}) = ${f(sens, 3)}${k > 1 ? "^" + k : ""}·${sci(prior)} / (${f(sens, 3)}${k > 1 ? "^" + k : ""}·${sci(prior)} + ${sci(fpr)}${k > 1 ? "^" + k : ""}·${f(1 - prior, 5)}) = <b>${pct(r.post, 2)}</b>\n` +
      `log₁₀ odds:  ${f(Math.log10(r.priorOdds), 2)} (prior)  + ${k} × ${f(Math.log10(sens / fpr), 2)} (log LR per alert)  = ${f(Math.log10(r.postOdds), 2)}`;
    const xs = []; for (let e = -5; e <= -0.3001; e += 0.05) xs.push(Math.pow(10, e));
    const P = [K.s1, K.s2, K.ok];
    window.plot($("#i-plot"), {
      title: "Posterior P(attack | alerts) against the base rate", xLog: true, yMin: 0, yMax: 1.02, height: 270, xLabel: "prior P(attack)",
      layers: [1, 2, 3].map((j) => ({ type: "line", x: xs, y: xs.map((p) => B.alertPosterior(p, sens, fpr, j).post), color: P[j - 1], width: j === k ? 2.4 : 1.2, opacity: j === k ? 1 : 0.6 }))
        .concat([{ type: "vline", x: prior, color: K.fg2 }, { type: "points", x: [prior], y: [r.post], color: P[k - 1], r: 5 }]),
      legend: [["1 alert", P[0]], ["2 independent alerts", P[1]], ["3 independent alerts", P[2]]],
    });
    $("#i-note").innerHTML = `Out of ${nn(T)} connections, ${nn(att)} are attacks and ${nn(ben)} benign. A ${pct(fpr, 2)} false-positive rate applied to the benign majority produces ${nn(ben * fpr)} false alarms, against ${nn(att * sens)} true detections: that ratio, not the detector's accuracy, is what the posterior measures.`;
  }
  ["#i-prior", "#i-sens", "#i-fpr", "#i-k"].forEach((s) => $(s).addEventListener("input", runIDS));

  // ======================================================================
  // §8 Beta–binomial
  // ======================================================================
  const PK = Object.keys(B.PRIORS);
  $("#b-prior").innerHTML = PK.map((k) => `<option value="${k}">${B.PRIORS[k].name}</option>`).join("") + `<option value="custom">Custom Beta(a, b)</option>`;
  let stream = null, streamKey = "";
  function getStream() {
    const th = Math.min(0.99, Math.max(0.01, +$("#b-theta").value || 0.12)), seed = +$("#b-seed").value | 0, key = th + ":" + seed;
    if (key !== streamKey) { const s = C.streams(seed * 7919 + 1); stream = Array.from({ length: 500 }, () => (s.unif() < th ? 1 : 0)); streamKey = key; }
    return { th, x: stream };
  }
  function curPrior() {
    const k = $("#b-prior").value;
    $("#b-a-l").classList.toggle("hide", k !== "custom"); $("#b-b-l").classList.toggle("hide", k !== "custom");
    if (k === "custom") { const a = Math.max(0.1, +$("#b-a").value || 1), b = Math.max(0.1, +$("#b-b").value || 1); return { name: `Custom Beta(${a}, ${b})`, a, b }; }
    return B.PRIORS[k];
  }
  function runBeta() {
    const man = $("#b-mode").value === "man";
    $("#b-sim").classList.toggle("hide", man); $("#b-man").classList.toggle("hide", !man);
    const pr = curPrior(), t = Math.min(0.99, Math.max(0.01, +$("#b-t").value || 0.15)), K = col();
    let k, n, th = NaN, x = null;
    if (man) {
      n = Math.max(0, Math.floor(+$("#b-nn").value || 0)); k = Math.min(n, Math.max(0, Math.floor(+$("#b-k").value || 0)));
      $("#b-data").textContent = `${k} clicks out of ${n} emails.`;
    } else {
      const s = getStream(); th = s.th; x = s.x; n = +$("#b-n").value; k = 0; for (let i = 0; i < n; i++) k += x[i];
      $("#b-n-v").textContent = n;
      $("#b-data").textContent = `Simulated campaign with true θ = ${th}: ${k} clicks among the first ${n} employees (` + (n ? x.slice(0, Math.min(n, 60)).join("") + (n > 60 ? "…" : "") : "no data yet") + ").";
    }
    const r = B.betaBinomial(pr.a, pr.b, k, n);
    $("#b-tiles").innerHTML =
      tile("posterior", `Beta(${f(r.A, 1)}, ${f(r.B, 1)})`) +
      tile("posterior mean", pct(r.mean, 1), true) +
      tile("95% credible interval", `${pct(r.lo, 1)} – ${pct(r.hi, 1)}`, true) +
      tile("MLE k/n", n ? pct(r.mle, 1) : "—") +
      tile("weight of prior w", f(r.w, 3)) +
      tile(`P(θ > ${t} | data)`, pct(r.tail(t), 1), true);
    // densities
    const xs = []; for (let i = 1; i < 400; i++) xs.push(i / 400);
    const post = xs.map((v) => B.betaPdf(v, r.A, r.B)), prior = xs.map((v) => B.betaPdf(v, pr.a, pr.b));
    const lik = n ? xs.map((v) => B.betaPdf(v, k + 1, n - k + 1)) : null;   // likelihood normalised to integrate to 1 in θ
    const top = Math.max(...post.filter(Number.isFinite), ...(lik || []).filter(Number.isFinite), 1) * 1.08;
    const clip = (a) => a.map((v) => (Number.isFinite(v) ? Math.min(v, top * 1.5) : top * 1.5));
    const layers = [{ type: "line", x: xs, y: clip(prior), color: K.fg2, width: 1.6, dash: "5 4" }];
    if (lik) layers.push({ type: "line", x: xs, y: clip(lik), color: K.s2, width: 1.6 });
    layers.push({ type: "band", x: xs.filter((v) => v >= r.lo && v <= r.hi), lo: xs.filter((v) => v >= r.lo && v <= r.hi).map(() => 0), hi: xs.filter((v) => v >= r.lo && v <= r.hi).map((v) => B.betaPdf(v, r.A, r.B)), color: K.s1, opacity: 0.18 });
    layers.push({ type: "line", x: xs, y: clip(post), color: K.s1, width: 2.4 });
    if (Number.isFinite(th)) layers.push({ type: "vline", x: th, color: K.fg });
    window.plot($("#b-dens"), {
      title: "Prior × likelihood → posterior", xMin: 0, xMax: man ? 1 : Math.min(1, Math.max(0.5, th * 3)), yMin: 0, yMax: top, height: 260, xLabel: "click probability θ",
      xFmt: (v) => Math.round(v * 100) + "%",
      layers,
      legend: [["prior " + pr.name, K.fg2, true]].concat(lik ? [["likelihood (rescaled)", K.s2]] : []).concat([["posterior, 95% credible region shaded", K.s1]]).concat(Number.isFinite(th) ? [["true θ", K.fg, true]] : []),
    });
    // sensitivity table
    const rows = PK.map((key) => ({ key, p: B.PRIORS[key] }));
    if ($("#b-prior").value === "custom") rows.push({ key: "custom", p: pr });
    let h = `<thead><tr><th>Method</th><th class="num">prior mean</th><th class="num">prior worth (a+b)</th><th class="num">estimate</th><th class="num">95% interval</th><th class="num">P(θ &gt; ${t})</th></tr></thead><tbody>`;
    for (const { key, p } of rows) {
      const q = B.betaBinomial(p.a, p.b, k, n);
      h += `<tr class="${key === $("#b-prior").value ? "sel" : ""}"><td>${p.name}<div class="note">${p.why || ""}</div></td><td class="num">${pct(p.a / (p.a + p.b), 1)}</td><td class="num">${f(p.a + p.b, 1)}</td><td class="num">${pct(q.mean, 1)}</td><td class="num">${pct(q.lo, 1)} – ${pct(q.hi, 1)}</td><td class="num">${pct(q.tail(t), 1)}</td></tr>`;
    }
    if (n) {
      const w = B.waldCI(k, n), wi = B.wilsonCI(k, n);
      h += `<tr><td>Frequentist: MLE with Wald interval</td><td class="num">—</td><td class="num">0</td><td class="num">${pct(k / n, 1)}</td><td class="num">${pct(w[0], 1)} – ${pct(w[1], 1)}</td><td class="num">—</td></tr>`;
      h += `<tr><td>Frequentist: Wilson score interval</td><td class="num">—</td><td class="num">0</td><td class="num">${pct(k / n, 1)}</td><td class="num">${pct(wi[0], 1)} – ${pct(wi[1], 1)}</td><td class="num">—</td></tr>`;
    }
    $("#b-sens").innerHTML = h + "</tbody>";
    const qs = PK.map((key) => B.betaBinomial(B.PRIORS[key].a, B.PRIORS[key].b, k, n).mean);
    $("#b-sens-note").innerHTML = `With n = ${n}, the four posterior means span ${pct(Math.min(...qs), 1)} – ${pct(Math.max(...qs), 1)}. ` +
      (n < 50 ? "With this little data the prior still drives the conclusion: report which prior was used, and how much the answer moves under the alternatives." : n < 300 ? "The three reasonable priors now agree closely; only the confident wrong prior is still visibly pulled away." : "Even the confident wrong prior is being overruled; all reasonable analyses agree.") +
      (k === 0 && n > 0 ? ` With zero clicks the MLE is 0 and the Wald interval collapses to a point, while every posterior still gives a positive upper bound.` : "");
    // trajectories (simulated mode only)
    if (man) { $("#b-path").innerHTML = '<p class="note">Switch to the simulated campaign to see the posterior evolve with n.</p>'; $("#b-sd").innerHTML = ""; return; }
    const ns = []; for (let i = 0; i <= 500; i += 5) ns.push(i);
    const cum = [0]; for (let i = 0; i < 500; i++) cum.push(cum[i] + x[i]);
    const traj = (p) => ns.map((m) => B.betaBinomial(p.a, p.b, cum[m], m));
    const tA = traj(pr), tW = traj(B.PRIORS.wrong);
    window.plot($("#b-path"), {
      title: "Posterior mean and 95% credible band as data arrive", xMin: 0, xMax: 500, yMin: 0, yMax: 1, height: 250, xLabel: "employees n", xFmt: (v) => String(Math.round(v)), yFmt: (v) => Math.round(v * 100) + "%",
      layers: [
        { type: "band", x: ns, lo: tW.map((q) => q.lo), hi: tW.map((q) => q.hi), color: K.s2, opacity: 0.15 },
        { type: "line", x: ns, y: tW.map((q) => q.mean), color: K.s2, width: 1.8 },
        { type: "band", x: ns, lo: tA.map((q) => q.lo), hi: tA.map((q) => q.hi), color: K.s1, opacity: 0.2 },
        { type: "line", x: ns, y: tA.map((q) => q.mean), color: K.s1, width: 2 },
        { type: "hline", y: th, color: K.fg },
        { type: "vline", x: n, color: K.fg2, dash: "2 3" },
      ],
      legend: [[pr.name, K.s1], [B.PRIORS.wrong.name, K.s2], ["true θ", K.fg, true]],
    });
    const ns2 = ns.filter((m) => m > 0);
    const sdA = ns2.map((m) => B.betaBinomial(pr.a, pr.b, cum[m], m).sd);
    const ref = ns2.map((m) => Math.sqrt((th * (1 - th)) / m));
    window.plot($("#b-sd"), {
      title: "Posterior standard deviation, log–log", xLog: true, yLog: true, height: 250, xLabel: "employees n",
      layers: [{ type: "line", x: ns2, y: ref, color: K.fg2, width: 1.3, dash: "5 4" }, { type: "line", x: ns2, y: sdA, color: K.s1, width: 2 }],
      legend: [[`posterior SD, ${pr.name}`, K.s1], ["√(θ(1−θ)/n): slope −½", K.fg2, true]],
    });
  }
  ["#b-prior", "#b-a", "#b-b", "#b-mode", "#b-theta", "#b-seed", "#b-k", "#b-nn", "#b-t"].forEach((s) => $(s).addEventListener("change", runBeta));
  $("#b-n").addEventListener("input", runBeta);

  // ---------- go ----------
  const all = () => { runModes(); runCLT(); runSpread(); runIDS(); runBeta(); };
  all();
  if (window.matchMedia) window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", debounce(all));
})();
