// HW10 — page wiring: controls, tables and charts. Computation lives in spec.js, pois.js and quad.js.
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const S = window.HW10S, P = window.HW10P, Q = window.HW10Q, D = window.HW9_DATA;
  const NS = "http://www.w3.org/2000/svg";
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const nn = (n) => Math.round(n).toLocaleString("en");
  const f = (v, d = 4) => {
    if (!Number.isFinite(v)) return v === Infinity ? "∞" : "—";
    const a = Math.abs(v);
    if (a !== 0 && (a < 1e-4 || a >= 1e7)) return v.toExponential(3).replace("e-", "e−").replace("e+", "e").replace(/^-/, "−");
    return (+v.toFixed(d)).toLocaleString("en", { maximumFractionDigits: d }).replace("-", "−");
  };
  const g = (v, p = 10) => (Number.isFinite(v) ? Number(v.toPrecision(p)).toString().replace("-", "−").replace("e-", "e−") : "—");
  const pv = (p) => (!Number.isFinite(p) ? "—" : p < 1e-4 ? (p === 0 ? "< 1e−300" : p.toExponential(1).replace("e-", "e−")) : f(p, 4));
  const pct = (v, d = 1) => (Number.isFinite(v) ? (v * 100).toFixed(d) + "%" : "—");
  const tile = (lbl, v) => `<div class="tile"><div class="lbl">${lbl}</div><div class="v">${v}</div></div>`;
  const ok = (b) => (b ? '<span class="yes">✓</span>' : '<span class="no">✗</span>');
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const quantile = (a, q) => { const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  const grid = (lo, hi, k) => Array.from({ length: k + 1 }, (_, i) => lo + ((hi - lo) * i) / k);
  const fracStr = (q, max = 70) => {
    if (!q) return "—";
    const s = q.d === 1n ? q.n.toString() : q.n.toString() + " / " + q.d.toString();
    if (s.length <= max) return s.replace("-", "−");
    const dn = q.n.toString().replace("-", "").length, dd = q.d.toString().length;
    return `${q.n < 0n ? "−" : ""}(${dn}-digit integer) / (${dd}-digit integer) ≈ ${g(Q.fnum(q), 15)}`;
  };

  // ======================================================================
  // Exercise 1 · Poisson process
  // ======================================================================
  let SIM = null;
  const METHOD = { bern: "A · Bernoulli slots", exp: "B · exponential gaps", unif: "C · Poisson + uniform" };

  function pParams() {
    const lambda = Math.max(0.1, Math.min(50, +$("#p-lambda").value || 2));
    const T = Math.max(0.1, Math.min(100, +$("#p-T").value || 5));
    const K = Math.max(1, Math.min(60, +$("#p-K").value | 0 || 20));
    const M = +$("#p-M").value, method = $("#p-method").value, p = +$("#p-p").value, seed = +$("#p-seed").value | 0;
    return { lambda, T, K, M, method, p, seed };
  }
  function runP() {
    const prm = pParams();
    $("#p-p-l").classList.toggle("hide", prm.method !== "bern");
    if (prm.lambda * prm.T > 60) { $("#p-status").textContent = "λT is capped at 60 here (Poisson counts by inversion): lower λ or T."; return; }
    const est = prm.method === "bern" ? (prm.M * (Math.max(prm.K, prm.lambda * prm.T) + 2)) / prm.p : 0;
    if (est > 4e8) { $("#p-status").textContent = `That is about ${g(est, 2)} Bernoulli slots: too many. Use a larger p, fewer paths or a smaller K, λT.`; return; }
    const t0 = performance.now();
    SIM = P.simulate(prm);
    const ms = performance.now() - t0;
    $("#p-status").innerHTML = `${METHOD[prm.method]}: ${nn(prm.M)} paths, ${nn(prm.M * prm.K)} interarrival times, ${nn(SIM.inT.length)} arrivals in [0, T]` +
      (prm.method === "bern" ? `, ${nn(SIM.slots)} Bernoulli trials with p = ${prm.p} (dt = ${g(SIM.dt, 4)})` : "") + ` · ${f(ms, 0)} ms.`;
    // selectors that depend on K and on the observed N(T)
    const sk = $("#s-k"), prev = +sk.value || 5;
    sk.innerHTML = Array.from({ length: prm.K }, (_, i) => `<option${i + 1 === Math.min(prev, prm.K) ? " selected" : ""}>${i + 1}</option>`).join("");
    const freq = new Map(); for (const c of SIM.NT) freq.set(c, (freq.get(c) || 0) + 1);
    const cand = [...freq.entries()].filter(([n, c]) => n >= 1 && c >= 30).sort((a, b) => a[0] - b[0]);
    const mode = [...freq.entries()].filter(([n]) => n >= 1).sort((a, b) => b[1] - a[1])[0];
    $("#u-n").innerHTML = cand.map(([n, c]) => `<option value="${n}"${mode && n === mode[0] ? " selected" : ""}>${n}  (${c} paths)</option>`).join("");
    paths(); counts(); gaps(); memo(); arrivals(); cond();
  }

  function paths() {
    const L = SIM.lambda, T = SIM.T, layers = [], tt = grid(0, T, 120);
    layers.push({ type: "band", x: tt, lo: tt.map((t) => Math.max(0, L * t - 2 * Math.sqrt(L * t))), hi: tt.map((t) => L * t + 2 * Math.sqrt(L * t)), color: css("--fg2"), opacity: 0.1 });
    const cols = [css("--s1"), css("--s2")];
    SIM.paths.slice(0, 10).forEach((arr, j) => {
      const x = [0], y = [0];
      arr.forEach((t, i) => { x.push(t, t); y.push(i, i + 1); });
      x.push(T); y.push(arr.length);
      layers.push({ type: "line", x, y, color: cols[j % 2], width: 1.6, opacity: 0.75 });
    });
    layers.push({ type: "line", x: [0, T], y: [0, L * T], color: css("--fg"), dash: "6 4", width: 1.5 });
    plot($("#paths"), { title: "Ten sample paths of N(t)", height: 280, xMin: 0, xMax: T, yMin: 0, xLabel: "t", yLabel: "N(t)", layers,
      legend: [["paths (" + METHOD[SIM.method] + ")", css("--s1")], ["λt", css("--fg"), true], ["λt ± 2√(λt)", css("--fg2")]] });
  }

  function counts() {
    const s = +$("#c-t").value / 100, t = SIM.T * s, m = SIM.lambda * t;
    $("#c-tval").textContent = `${g(t, 4)}  (λt = ${g(m, 4)})`;
    const c = P.countsAt(SIM, t), mv = S.meanVar(c);
    let max = 0; for (const v of c) max = Math.max(max, v);
    max = Math.max(max, Math.ceil(m + 4 * Math.sqrt(m) + 2));
    const h = S.hist(c, -0.5, max + 0.5, max + 1);
    const ks = Array.from({ length: max + 1 }, (_, k) => k);
    const isB = SIM.method === "bern";
    const slots = isB ? Math.floor(t / SIM.dt + 1e-9) : 0;
    const binom = (k) => (k > slots ? 0 : Math.exp(S.lgamma(slots + 1) - S.lgamma(k + 1) - S.lgamma(slots - k + 1) + k * Math.log(SIM.p) + (slots - k) * Math.log1p(-SIM.p)));
    const layers = [
      { type: "hist", edges: h.edges, dens: h.dens, color: css("--s1"), opacity: 0.75, tip: (i) => `N(t) = ${i}: ${nn(h.counts[i])} paths (${pct(h.dens[i], 2)}), Poisson ${pct(P.poisPmf(i, m), 2)}` },
      { type: "points", x: ks, y: ks.map((k) => P.poisPmf(k, m)), color: css("--s2"), r: 3.5, tip: (i) => `P(N = ${i}) = ${f(P.poisPmf(i, m), 5)}` },
    ];
    if (isB) layers.push({ type: "points", x: ks, y: ks.map(binom), color: css("--fg"), r: 1.6 });
    plot($("#counts"), { title: `Distribution of N(t) over ${nn(SIM.M)} paths`, height: 250, xLabel: "n", yLabel: "relative frequency", yMin: 0, layers,
      legend: [["empirical", css("--s1")], ["Poisson(λt) pmf", css("--s2")], ...(isB ? [[`exact Binomial(${nn(slots)}, ${SIM.p}) of construction A`, css("--fg")]] : [])] });
    const chi = P.chi2Poisson(c, m);
    $("#c-tiles").innerHTML = tile("mean of N(t)", f(mv.mean, 3) + ` <span class="note">vs λt = ${f(m, 3)}</span>`) +
      tile("variance of N(t)", f(mv.var, 3) + ` <span class="note">vs λt = ${f(m, 3)}</span>`) +
      tile("dispersion var/mean", f(mv.var / mv.mean, 3) + ' <span class="note">vs 1</span>') +
      tile(`χ² goodness of fit (${chi.df} df)`, `${f(chi.X2, 2)} · p = ${pv(chi.p)}`);
    $("#c-note").innerHTML = `Equal mean and variance (dispersion index 1) is the fingerprint of the Poisson law; counts of real events are often <i>over</i>-dispersed (bursts), which is the first thing to check before assuming a Poisson model. The χ² test merges tail cells until every expected count is at least 5.` +
      (isB ? ` In construction A, N(t) is exactly Binomial(⌊t/dt⌋, p) with variance λt(1 − p): with p = ${SIM.p} that is ${f(m * (1 - SIM.p), 3)}, which a large simulation can tell apart from λt when p is not small.` : "");
  }

  function gaps() {
    const L = SIM.lambda, all = P.allGaps(SIM), mv = S.meanVar(all), N = all.length;
    const hi = 6 / L;
    let w = hi / 60;
    if (SIM.method === "bern") w = SIM.dt * Math.max(1, Math.round(w / SIM.dt));
    const bins = Math.max(10, Math.round(hi / w));
    const lo = SIM.method === "bern" ? SIM.dt / 2 : 0;          // bin edges between slots, so every slot falls inside one bin
    const h = S.hist(all, lo, lo + w * bins, bins);
    const tt = grid(0, w * bins, 200);
    plot($("#g-hist"), { title: "Histogram of the interarrival times", caption: `all M·K = ${nn(N)} gaps pooled`, height: 240, yMin: 0, xMin: 0, xLabel: "t", yLabel: "density",
      layers: [{ type: "hist", edges: h.edges, dens: h.dens, color: css("--s1"), opacity: 0.75, tip: (i) => `[${g(h.edges[i], 3)}, ${g(h.edges[i + 1], 3)}): ${nn(h.counts[i])}` },
        { type: "line", x: tt, y: tt.map((t) => P.expPdf(t, L)), color: css("--s2"), width: 2.2 }],
      legend: [["empirical", css("--s1")], ["λe^(−λt)", css("--s2")]] });
    const ks = S.ksD(all, (t) => P.expCdf(t, L)), p = S.ksP(ks.D, N);
    const sorted = Float64Array.from(all).sort(), step = Math.max(1, Math.floor(N / 600)), ex = [], ey = [];
    for (let i = 0; i < N; i += step) { ex.push(sorted[i]); ey.push((i + 1) / N); }
    plot($("#g-ecdf"), { title: "Empirical vs theoretical CDF", caption: `KS distance D = ${f(ks.D, 5)} at t = ${g(ks.at, 4)}`, height: 240, xMin: 0, xMax: hi, yMin: 0, yMax: 1, xLabel: "t", yLabel: "P(T ≤ t)",
      layers: [{ type: "line", x: tt.filter((t) => t <= hi), y: tt.filter((t) => t <= hi).map((t) => P.expCdf(t, L)), color: css("--s2"), width: 4, opacity: 0.45 },
        { type: "line", x: ex, y: ey, color: css("--s1"), width: 1.4 }, { type: "vline", x: ks.at, color: css("--fg2") }],
      legend: [["empirical F_n", css("--s1")], ["1 − e^(−λt)", css("--s2")]] });
    // independence: lag-1 correlation of consecutive gaps within paths
    const a = [], b = [];
    for (let j = 0; j < SIM.M; j++) for (let k = 1; k < SIM.K; k++) { a.push(all[j * SIM.K + k - 1]); b.push(all[j * SIM.K + k]); }
    const r1 = a.length > 2 ? S.pearson(a, b) : NaN, z = r1 * Math.sqrt(a.length), pz = 2 * S.normSf(Math.abs(z));
    $("#g-tiles").innerHTML = tile("mean gap", f(mv.mean, 4) + ` <span class="note">vs 1/λ = ${f(1 / L, 4)}</span>`) +
      tile("std. dev. of gaps", f(Math.sqrt(mv.var), 4) + ` <span class="note">vs 1/λ = ${f(1 / L, 4)}</span>`) +
      tile("KS distance D", f(ks.D, 5) + ` <span class="note">√N·D = ${f(Math.sqrt(N) * ks.D, 3)}</span>`) +
      tile("KS p-value", pv(p)) +
      tile("corr(T<sub>k</sub>, T<sub>k+1</sub>)", f(r1, 4) + ` <span class="note">p = ${pv(pz)}</span>`);
    // per-k table
    let rej = 0;
    const rows = [];
    for (let k = 1; k <= SIM.K; k++) {
      const v = P.gap(SIM, k), m = S.meanVar(v), d = S.ksD(v, (t) => P.expCdf(t, L)), pk = S.ksP(d.D, v.length);
      if (pk < 0.05) rej++;
      rows.push(`<tr><td>T<sub>${k}</sub></td><td>${f(m.mean, 4)}</td><td>${f(Math.sqrt(m.var), 4)}</td><td>${f(v.filter((t) => t > 1 / L).length / v.length, 4)}</td><td>${f(d.D, 4)}</td><td class="${pk < 0.05 ? "no" : ""}">${pv(pk)}</td></tr>`);
    }
    $("#g-table").innerHTML = `<thead><tr><th>gap</th><th>mean (1/λ = ${f(1 / L, 4)})</th><th>sd (1/λ)</th><th>P(T &gt; 1/λ) (e<sup>−1</sup> = ${f(Math.exp(-1), 4)})</th><th>KS D</th><th>KS p</th></tr></thead><tbody>${rows.join("")}</tbody>`;
    SIM.gapReport = { rej, K: SIM.K };
  }

  function memo() {
    const L = SIM.lambda, all = P.allGaps(SIM), tt = grid(0, 3 / L, 60);
    const ss = [0, 0.5 / L, 1 / L, 2 / L], cols = [css("--s1"), css("--s2"), css("--ok"), css("--fg2")];
    const layers = [], leg = [], bases = [];
    ss.forEach((s, i) => {
      const r = P.memoryless(all, s, tt);
      bases.push(r.base);
      layers.push({ type: "line", x: tt, y: r.y, color: cols[i], width: 1.8 });
      leg.push([`s = ${["0", "0.5/λ", "1/λ", "2/λ"][i]}`, cols[i]]);
    });
    layers.push({ type: "line", x: tt, y: tt.map((t) => Math.exp(-L * t)), color: css("--fg"), dash: "6 4", width: 1.5 });
    leg.push(["e^(−λt)", css("--fg"), true]);
    plot($("#memo"), { title: "P(T > s + t | T > s) for four ages s", height: 240, xMin: 0, yMin: 0, yMax: 1, xLabel: "extra waiting time t", yLabel: "conditional survival", layers, legend: leg });
    $("#memo-note").innerHTML = `Each curve uses only the gaps that already lasted longer than s (${bases.map((b) => nn(b)).join(", ")} of ${nn(all.length)}), and measures how much longer they last. They lie on top of each other and on e<sup>−λt</sup>: having waited s does not change the law of the remaining wait. For a non-memoryless law (say uniform waits) the curves would separate.`;
  }

  function arrivals() {
    const L = SIM.lambda, k = +$("#s-k").value || 1, v = P.arrival(SIM, k), mv = S.meanVar(v);
    const hi = Math.max(quantile(v, 0.999), k / L + 4 * Math.sqrt(k) / L);
    const h = S.hist(v, 0, hi, 60), tt = grid(0, hi, 240);
    plot($("#s-hist"), { title: `Arrival time S_${k}: histogram`, height: 240, xMin: 0, yMin: 0, xLabel: "t", yLabel: "density",
      layers: [{ type: "hist", edges: h.edges, dens: h.dens, color: css("--s1"), opacity: 0.75, tip: (i) => `[${g(h.edges[i], 3)}, ${g(h.edges[i + 1], 3)}): ${nn(h.counts[i])}` },
        { type: "line", x: tt, y: tt.map((t) => P.erlangPdf(t, k, L)), color: css("--s2"), width: 2.2 },
        { type: "line", x: tt, y: tt.map((t) => Math.exp(-0.5 * ((t - k / L) / (Math.sqrt(k) / L)) ** 2) / (Math.sqrt(2 * Math.PI * k) / L)), color: css("--fg2"), dash: "5 4", width: 1.4 }],
      legend: [["empirical", css("--s1")], [`Gamma(${k}, λ)`, css("--s2")], ["normal N(k/λ, k/λ²)", css("--fg2"), true]] });
    // several k at once: empirical density polygons over the Erlang curves
    const ks = [1, 2, 3, 5, 10, 20, 40].filter((q) => q <= SIM.K), cols = [css("--s1"), css("--s2"), css("--ok"), css("--fg2"), css("--bad"), "#8e6bd6", "#c49a00"];
    const hiA = Math.max(...ks.map((q) => q / L + 4 * Math.sqrt(q) / L)), tA = grid(0, hiA, 300), layers = [], leg = [];
    ks.forEach((q, i) => {
      const hh = S.hist(P.arrival(SIM, q), 0, hiA, 80), mid = hh.edges.slice(0, -1).map((e) => e + hh.w / 2);
      layers.push({ type: "line", x: tA, y: tA.map((t) => P.erlangPdf(t, q, L)), color: cols[i], width: 1.2, dash: "5 3" });
      layers.push({ type: "line", x: mid, y: hh.dens, color: cols[i], width: 1.8 });
      leg.push(["S_" + q, cols[i]]);
    });
    plot($("#s-all"), { title: "S₁, S₂, … together", caption: "solid: empirical density · dashed: Erlang", height: 240, xMin: 0, yMin: 0, xLabel: "t", yLabel: "density", layers, legend: leg });
    const rows = [];
    let rej = 0;
    for (let q = 1; q <= SIM.K; q++) {
      const w = P.arrival(SIM, q), m = S.meanVar(w), d = S.ksD(w, (t) => P.erlangCdf(t, q, L)), p = S.ksP(d.D, w.length);
      if (p < 0.05) rej++;
      let sk = 0; for (const t of w) sk += ((t - m.mean) / Math.sqrt(m.var)) ** 3; sk /= w.length;
      rows.push(`<tr${q === k ? ' class="active"' : ""}><td>S<sub>${q}</sub></td><td>${f(m.mean, 4)}</td><td>${f(q / L, 4)}</td><td>${f(m.var, 4)}</td><td>${f(q / L / L, 4)}</td><td>${f(sk, 3)}</td><td>${f(2 / Math.sqrt(q), 3)}</td><td>${f(d.D, 4)}</td><td class="${p < 0.05 ? "no" : ""}">${pv(p)}</td></tr>`);
    }
    $("#s-table").innerHTML = `<thead><tr><th></th><th>mean</th><th>k/λ</th><th>variance</th><th>k/λ²</th><th>skewness</th><th>2/√k</th><th>KS D</th><th>KS p</th></tr></thead><tbody>${rows.join("")}</tbody>`;
    const gr = SIM.gapReport;
    $("#s-note").innerHTML = `Means grow like k/λ and variances like k/λ² (the variances add because the gaps are independent); the skewness of Gamma(k, λ) is 2/√k, so the histograms become symmetric and the normal approximation takes over as k grows (CLT). ` +
      `KS rejections at 5%: ${rej} of ${SIM.K} arrival times and ${gr.rej} of ${gr.K} gaps; with ${SIM.K} tests about ${f(0.05 * SIM.K, 1)} rejections are expected by chance alone even when every law is right (and the S<sub>k</sub> are not independent of each other, the T<sub>k</sub> are).` +
      (SIM.method === "bern" && SIM.p >= 0.01 ? ` With p = ${SIM.p}, systematic rejections are the discretisation of construction A, not a failure of the theorem: see §4.6.` : "");
  }

  function cond() {
    const n = +$("#u-n").value;
    if (!n) { ["#u-hist", "#u-mean", "#u-table"].forEach((q) => ($(q).innerHTML = "")); $("#u-note").textContent = "No value of N(T) occurs in at least 30 paths: increase M."; return; }
    const T = SIM.T, c = P.conditional(SIM, n);
    const pooled = [];
    for (let j = 0; j < SIM.M; j++) if (SIM.NT[j] === n) for (let i = SIM.off[j]; i < SIM.off[j + 1]; i++) pooled.push(SIM.inT[i]);
    const h = S.hist(pooled, 0, T, 25), d = S.ksD(pooled.map((t) => t / T), (u) => u);
    plot($("#u-hist"), { title: `All arrival times of the ${nn(c.paths)} paths with N(T) = ${n}`, caption: `KS vs Uniform(0, T): D = ${f(d.D, 4)}, p = ${pv(S.ksP(d.D, pooled.length))}`, height: 240, xMin: 0, xMax: T, yMin: 0, xLabel: "t", yLabel: "density",
      layers: [{ type: "hist", edges: h.edges, dens: h.dens, color: css("--s1"), opacity: 0.75 }, { type: "hline", y: 1 / T, color: css("--s2"), dash: "" }],
      legend: [["empirical", css("--s1")], ["1/T", css("--s2")]] });
    const ks = c.rows.map((r) => r.k);
    plot($("#u-mean"), { title: "E[S_k / T | N(T) = n] against k", caption: "points: empirical means · line and band: k/(n + 1) ± 1 Beta standard deviation", height: 240, xMin: 0.5, xMax: n + 0.5, yMin: 0, yMax: 1, xLabel: "k", yLabel: "S_k / T",
      layers: [{ type: "band", x: ks, lo: c.rows.map((r) => r.theory - r.sdTheory), hi: c.rows.map((r) => r.theory + r.sdTheory), color: css("--s2"), opacity: 0.15 },
        { type: "line", x: ks, y: c.rows.map((r) => r.theory), color: css("--s2"), width: 1.6 },
        { type: "points", x: ks, y: c.rows.map((r) => r.mean), color: css("--s1"), r: 4, tip: (i) => `k = ${ks[i]}: mean ${f(c.rows[i].mean, 4)}, theory ${f(c.rows[i].theory, 4)}` }] });
    $("#u-table").innerHTML = `<thead><tr><th></th><th>mean S<sub>k</sub>/T</th><th>k/(n+1)</th><th>sd</th><th>Beta sd</th><th>KS D vs Beta(k, n−k+1)</th><th>KS p</th></tr></thead><tbody>` +
      c.rows.map((r) => `<tr><td>S<sub>${r.k}</sub></td><td>${f(r.mean, 4)}</td><td>${f(r.theory, 4)}</td><td>${f(r.sd, 4)}</td><td>${f(r.sdTheory, 4)}</td><td>${f(r.D, 4)}</td><td class="${r.p < 0.05 ? "no" : ""}">${pv(r.p)}</td></tr>`).join("") + "</tbody>";
    $("#u-note").innerHTML = `Only paths with exactly N(T) = ${n} are used (${nn(c.paths)} of ${nn(SIM.M)}). The n arrivals split [0, T] into n + 1 pieces of equal expected length T/(n + 1), and nothing in the table depends on λ: rerun with another rate and, conditioning on the same n, the numbers do not move (apart from sampling noise).`;
  }

  function discretisation() {
    const prm = pParams(), L = prm.lambda, K = 20, M = 1000, N = K * M;
    if (L * prm.T > 60) return;
    $("#d-status").textContent = "running…";
    setTimeout(() => {
      const rows = [], res = [];
      for (const [method, p] of [["bern", 0.1], ["bern", 0.01], ["bern", 0.001], ["exp", 0], ["unif", 0]]) {
        const sim = P.simulate({ lambda: L, T: prm.T, K, M, method, p, seed: prm.seed + 1 });
        const a = P.allGaps(sim), m = S.meanVar(a), d = S.ksD(a, (t) => P.expCdf(t, L)), pk = S.ksP(d.D, N);
        res.push({ method, p, rej: pk < 0.05 });
        rows.push(`<tr><td>${METHOD[method]}${method === "bern" ? `, p = ${p}` : ""}</td><td>${f(m.mean * L, 4)}</td><td>${f(m.var * L * L, 4)}</td><td>${method === "bern" ? f(1 - p, 3) : "1"}</td><td>${f(d.D, 4)}</td><td>${method === "bern" ? f(1 - Math.exp(-p), 4) : "0"}</td><td>${f(Math.sqrt(N) * d.D, 2)}</td><td class="${pk < 0.05 ? "no" : "yes"}">${pv(pk)}</td></tr>`);
      }
      $("#d-table").innerHTML = `<thead><tr><th>construction</th><th>λ · mean gap</th><th>λ² · var gap</th><th>theory</th><th>KS D</th><th>D predicted</th><th>√N·D</th><th>KS p</th></tr></thead><tbody>${rows.join("")}</tbody>`;
      $("#d-status").textContent = `${nn(M)} paths × ${K} gaps = ${nn(N)} gaps per row, λ = ${L}.`;
      $("#d-note").innerHTML = `The mean gap is exactly right at every p (λ·mean ≈ 1). What gives the slots away is the shape: the variance is (1 − p)/λ² and the CDF is a staircase, at KS distance ≈ 1 − e<sup>−p</sup> ≈ p from the exponential. With ${nn(N)} gaps the 5% test rejects once √N·D &gt; 1.36, i.e. once p &gt; 1.36/√N ≈ ${f(1.36 / Math.sqrt(N), 4)}. In this run the test rejects for ${res.filter((r) => r.rej).map((r) => r.method === "bern" ? "p = " + r.p : METHOD[r.method]).join(", ") || "no row"} (p = 0.01 sits right at the threshold, so it can go either way with another seed). Below the threshold, the axioms alone produce exponential gaps that the test cannot tell apart from the exact constructions B and C.`;
    }, 20);
  }

  // ======================================================================
  // Exercise 2 · Lab: line vs parabola
  // ======================================================================
  let CUR = null, VIEW = null, DRAG = null, MAP = null;
  window.addEventListener("pointermove", (e) => {
    if (!DRAG || !MAP) return;
    const [nx, ny] = MAP.toData(e);
    if (String(nx) === CUR.xs[DRAG.i] && String(ny) === CUR.ys[DRAG.i]) return;
    DRAG.moved = true; clearTimeout(DRAG.t);
    CUR.xs[DRAG.i] = String(nx); CUR.ys[DRAG.i] = String(ny);
    renderLab(true);
  });
  const endDrag = () => { if (!DRAG) return; clearTimeout(DRAG.t); const mv = DRAG.moved; DRAG = null; if (mv) renderLab(); };
  window.addEventListener("pointerup", endDrag); window.addEventListener("pointercancel", endDrag);

  function synth(n, c, s, seed) {
    const u = window.HW4.rng(seed), U = () => (u() + 0.5) / 4294967296;
    const xs = [], ys = [];
    for (let i = 0; i < n; i++) {
      const x = Math.round(U() * 1000) / 100;
      const e = Math.sqrt(-2 * Math.log(U())) * Math.cos(2 * Math.PI * U());
      xs.push(String(x)); ys.push(String(Math.round((2 + 1.5 * x + c * x * x + s * e) * 100) / 100));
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
      if (p.length >= 2 && Q.parseDec(p[0]) && Q.parseDec(p[1])) { xs.push(p[0].replace(/^\+/, "")); ys.push(p[1].replace(/^\+/, "")); } else bad++;
    }
    return { names, xs, ys, bad };
  }
  function load() {
    const k = $("#ds").value;
    $("#syn-ctl").classList.toggle("hide", k !== "synth");
    $("#custom-ctl").classList.toggle("hide", k !== "custom");
    let o;
    if (k === "synth") {
      const n = Math.max(4, Math.min(2000, +$("#syn-n").value | 0)), c = +$("#syn-c").value || 0, s = Math.max(0, +$("#syn-s").value || 0), seed = +$("#syn-seed").value | 0;
      o = { X: "x", Y: "y", ...synth(n, c, s, seed), about: `Synthetic: x uniform on [0, 10] (2 decimals), y = 2 + 1.5x + ${c}·x² + ${s}·N(0, 1), rounded to 2 decimals, n = ${nn(n)}, seed ${seed}.` };
    } else if (k === "wiggle") {
      o = { X: "x", Y: "y", xs: ["0", "1", "2", "3", "4"], ys: ["-1", "4", "4", "4", "9"], about: "Constructed: y = 2x + (−1, 2, 0, −2, 1). The added vector is orthogonal to 1, x and x² on these five points, so it is invisible to the parabola: ĉ = 0 and R² of the parabola equals r² exactly, both below 1." };
    } else if (k === "custom") {
      const p = parseCustom($("#csv").value, $("#csv-h").checked);
      o = { X: p.names[0], Y: p.names[1], xs: p.xs, ys: p.ys, about: `Your data${p.bad ? ` (${p.bad} line${p.bad > 1 ? "s" : ""} skipped)` : ""}.` };
    } else {
      const d = D[k];
      o = { X: d.X, Y: d.Y, xs: d.x.slice(), ys: d.y.slice(), about: "Source: " + d.source + (k === "cars" ? " Physics predicts a parabola here: reaction distance is proportional to speed, braking distance to speed squared." : "") };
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
    const px = (x1 - x0) * 0.08, py = (y1 - y0) * 0.12;
    VIEW = { x0: x0 - px, x1: x1 + px, y0: y0 - py, y1: y1 + py };
  }

  function renderLab(fast) {
    if (!VIEW) setView();
    const x = CUR.xs.map(Number), y = CUR.ys.map(Number);
    const fit = x.length >= 2 && Q.distinct(x) >= 2 && new Set(y).size >= 2 ? Q.fit(x, y) : null;
    CUR.f = fit;
    scatter(fit);
    if (!fit) {
      $("#status").textContent = x.length < 2 ? "Need at least two points: click on the plot to add some." : "All x (or all y) values are equal: r is undefined.";
      ["#lab-tiles", "#calc", "#verify"].forEach((q) => ($(q).innerHTML = "")); $("#res-lin").innerHTML = $("#res-quad").innerHTML = ""; $("#res-note").textContent = "";
      return;
    }
    $("#status").textContent = `${nn(fit.n)} points, ${fit.nd} distinct x values.` + (fit.quad.ok ? "" : " Fewer than 3 distinct x values: the parabola is not unique (Theorem 7) and every least-squares parabola gives the line's fitted values.");
    tiles(fit);
    if (!fast) { calc(fit); verify(); residuals(fit); }
  }

  function scatter(fit) {
    const box = $("#lab"); box.innerHTML = ""; box.classList.add("chart");
    const lg = document.createElement("div"); lg.className = "legend";
    lg.innerHTML = `<span style="--c:${css("--s1")}" class="dash">line y = a + bx</span><span style="--c:${css("--s2")}">parabola y = a + bx + cx²</span><span style="--c:${css("--fg2")}">data (drag me)</span>`;
    box.appendChild(lg);
    const W = 640, H = 380, m = { l: 52, r: 12, t: 10, b: 40 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
    const V = VIEW, X = (v) => m.l + ((v - V.x0) / (V.x1 - V.x0)) * pw, Y = (v) => m.t + ph - ((v - V.y0) / (V.y1 - V.y0)) * ph;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "editable scatter with line and parabola" }, box);
    const nice = (lo, hi) => { const raw = (hi - lo) / 6, e = Math.pow(10, Math.floor(Math.log10(raw))); let st = 10 * e; for (const k of [1, 2, 2.5, 5, 10]) if (k * e >= raw) { st = k * e; break; } const out = []; for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) out.push(+v.toPrecision(10)); return out; };
    nice(V.y0, V.y1).forEach((v) => { el("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: "var(--line)" }, svg); el("text", { x: m.l - 6, y: Y(v) + 4, "text-anchor": "end", "font-size": 11, fill: "var(--fg2)" }, svg).textContent = String(v).replace("-", "−"); });
    nice(V.x0, V.x1).forEach((v) => el("text", { x: X(v), y: H - m.b + 16, "text-anchor": "middle", "font-size": 10.5, fill: "var(--fg2)" }, svg).textContent = String(v).replace("-", "−"));
    el("text", { x: m.l + pw / 2, y: H - 4, "text-anchor": "middle", "font-size": 11, fill: "var(--fg2)" }, svg).textContent = CUR.X;
    el("text", { x: 12, y: m.t + ph / 2, "text-anchor": "middle", "font-size": 11, fill: "var(--fg2)", transform: `rotate(-90 12 ${m.t + ph / 2})` }, svg).textContent = CUR.Y;
    const cid = "lc" + Math.random().toString(36).slice(2);
    el("rect", { x: m.l, y: m.t, width: pw, height: ph }, el("clipPath", { id: cid }, el("defs", {}, svg)));
    const bg = el("rect", { x: m.l, y: m.t, width: pw, height: ph, fill: "transparent" }, svg);
    const body = el("g", { "clip-path": `url(#${cid})` }, svg);
    if (fit) {
      const xs = grid(V.x0, V.x1, 200);
      const path = (fn) => xs.map((v, i) => (i ? "L" : "M") + X(v).toFixed(1) + "," + Math.max(-1e4, Math.min(1e4, Y(fn(v)))).toFixed(1)).join("");
      el("path", { d: path((v) => fit.lin.a + fit.lin.b * v), fill: "none", stroke: css("--s1"), "stroke-width": 2, "stroke-dasharray": "7 5" }, body);
      if (fit.quad.ok) el("path", { d: path((v) => fit.quad.a + fit.quad.b * v + fit.quad.c * v * v), fill: "none", stroke: css("--s2"), "stroke-width": 2.4 }, body);
    }
    const dec = (r) => Math.max(0, Math.min(6, 2 - Math.floor(Math.log10(r))));
    const dx = dec(V.x1 - V.x0), dy = dec(V.y1 - V.y0);
    const toData = (e) => {
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W, py = ((e.clientY - r.top) / r.height) * H;
      const vx = V.x0 + ((px - m.l) / pw) * (V.x1 - V.x0), vy = V.y0 + ((m.t + ph - py) / ph) * (V.y1 - V.y0);
      return [+vx.toFixed(dx), +vy.toFixed(dy)];
    };
    MAP = { toData };
    bg.addEventListener("pointerdown", (e) => {
      const [vx, vy] = toData(e);
      CUR.xs.push(String(vx)); CUR.ys.push(String(vy)); renderLab();
    });
    const rad = CUR.xs.length > 300 ? 2.5 : 5;
    CUR.xs.forEach((sx, i) => {
      const c = el("circle", { cx: X(+sx), cy: Y(+CUR.ys[i]), r: rad, fill: css("--fg2"), stroke: "var(--bg)", "stroke-width": 1.5, style: "cursor:grab" }, svg);
      const t = el("title", {}, c); t.textContent = `(${sx}, ${CUR.ys[i]})`;
      c.addEventListener("pointerdown", (e) => {
        e.preventDefault(); e.stopPropagation();
        DRAG = { i, moved: false, t: setTimeout(() => { if (DRAG && !DRAG.moved) { const k = DRAG.i; DRAG = null; del(k); } }, 650) };
      });
      c.addEventListener("dblclick", (e) => { e.preventDefault(); del(i); });
    });
  }
  function del(i) { CUR.xs.splice(i, 1); CUR.ys.splice(i, 1); renderLab(); }

  function tiles(F) {
    const q = F.quad, r2 = F.r * F.r;
    let h = tile("r(x, y)²", f(r2, 5)) + tile("R² line", f(F.lin.R2, 5));
    if (q.ok) {
      h += tile("R² parabola", f(q.R2, 5)) + tile("r(y, ŷ<sub>par</sub>)²", f(q.ryh ** 2, 5)) +
        tile("gain R²<sub>par</sub> − r²", f(F.gain, 5)) + tile("partial r<sub>yz·x</sub>", f(F.partial, 4)) +
        tile("ĉ (curvature)", g(q.c, 5)) + tile("F (1, n−3) for c = 0", `${f(F.F, 3)} · p = ${pv(F.Fp)}`) +
        tile("adjusted R̄² line / par", `${f(F.lin.R2adj, 4)} / ${f(q.R2adj, 4)}`) + tile("R² of x on y: line / par", `${f(F.reverse.lin, 4)} / ${f(F.reverse.quad, 4)}`);
    }
    $("#lab-tiles").innerHTML = h;
  }

  function calc(F) {
    const L = F.lin, P2 = F.quad, has = P2.ok;
    const row = (name, formula, a, b, hl) => `<tr${hl ? ' class="hl"' : ""}><td>${name}</td><td>${formula}</td><td>${a}</td><td>${b}</td></tr>`;
    const v = (q, fn) => (has ? fn(q) : "—");
    $("#calc").innerHTML = `<thead><tr><th>quantity</th><th>formula</th><th>line</th><th>parabola</th></tr></thead><tbody>` +
      row("a", "intercept", g(L.a, 7), v(P2, (q) => g(q.a, 7))) +
      row("b", "coefficient of x", g(L.b, 7), v(P2, (q) => g(q.b, 7))) +
      row("c", "coefficient of x²", "0", v(P2, (q) => g(q.c, 7))) +
      row("SST", "Σ(y − ȳ)²", g(L.SST, 8), v(P2, (q) => g(q.SST, 8))) +
      row("SSR", "Σ(ŷ − ȳ)²", g(L.SSR, 8), v(P2, (q) => g(q.SSR, 8))) +
      row("SSE", "Σ(y − ŷ)²", g(L.SSE, 8), v(P2, (q) => g(q.SSE, 8))) +
      row("SSR + SSE − SST", "Pythagoras", g(L.SSR + L.SSE - L.SST, 3), v(P2, (q) => g(q.SSR + q.SSE - q.SST, 3))) +
      row("Σe, Σe·x, Σe·x²", "normal equations", `${g(L.sumE, 2)}, ${g(L.sumEx, 2)}, <b>${g(L.sumEz, 5)}</b>`, v(P2, (q) => `${g(q.sumE, 2)}, ${g(q.sumEx, 2)}, ${g(q.sumEz, 2)}`)) +
      row("R² = 1 − SSE/SST", "definition 1", f(L.R2, 10), v(P2, (q) => f(q.R2, 10)), true) +
      row("R² = SSR/SST", "definition 2", f(L.R2b, 10), v(P2, (q) => f(q.R2b, 10)), true) +
      row("r(y, ŷ)²", "definition 3", f(L.ryh ** 2, 10), v(P2, (q) => f(q.ryh ** 2, 10)), true) +
      row("r(x, y)²", "S<sub>xy</sub>²/(S<sub>xx</sub>S<sub>yy</sub>)", f(F.r ** 2, 10), f(F.r ** 2, 10)) +
      row("r<sub>yx</sub>, r<sub>yz</sub>, r<sub>xz</sub>", "pairwise, z = x²", "", `${f(F.r, 5)}, ${f(F.ryz, 5)}, ${f(F.rxz, 5)}`) +
      row("(r<sub>yx</sub>² + r<sub>yz</sub>² − 2r<sub>yx</sub>r<sub>yz</sub>r<sub>xz</sub>)/(1 − r<sub>xz</sub>²)", "Theorem 10", "", v(F, (q) => f(q.R2formula, 10)), true) +
      row("r² + (1 − r²) r<sub>yz·x</sub>²", "Theorem 10", "", v(F, (q) => f(q.R2decomp, 10)), true) +
      row("R̄²", "1 − [SSE/(n−p−1)]/[SST/(n−1)]", f(L.R2adj, 6), v(P2, (q) => f(q.R2adj, 6))) +
      "</tbody>";
  }

  function verify() {
    const E = Q.exact(CUR.xs, CUR.ys);
    const box = $("#verify");
    if (!E || !E.r2) { box.innerHTML = '<p class="note">Exact check unavailable for these data.</p>'; return; }
    if (E.rankDeficient) {
      box.innerHTML = `<table class="calc"><tbody><tr><td>D = K<sub>xx</sub>K<sub>zz</sub> − K<sub>xz</sub>²</td><td>exact integer</td><td>0</td><td>${ok(true)}</td></tr><tr><td>R² of the line = r²</td><td></td><td class="frac">${fracStr(E.r2)}</td><td></td></tr></tbody></table><p class="note">D = 0 exactly: x² is an affine function of x on these data (only two distinct x values), XᵀX is singular, the parabola is not identified, and its fitted values and R² are those of the line, r².</p>`;
      return;
    }
    const F = (q) => `<span class="frac">${fracStr(q)}</span>`;
    const eq = (q) => ok(Q.feq(q, E.R2ssr));
    box.innerHTML = `<table class="calc"><thead><tr><th>route to R²<sub>parabola</sub></th><th>exact value</th><th></th><th>= (1)?</th></tr></thead><tbody>
      <tr class="hl"><td>(1) SSR/SST via the normal equations</td><td colspan="2">${F(E.R2ssr)}</td><td></td></tr>
      <tr><td>(2) 1 − SSE/SST from the n residuals</td><td colspan="2">${F(E.R2res)}</td><td>${eq(E.R2res)}</td></tr>
      <tr><td>(3) r(y, ŷ)²</td><td colspan="2">${F(E.ryh2)}</td><td>${eq(E.ryh2)}</td></tr>
      <tr><td>(4) from r<sub>yx</sub>, r<sub>yz</sub>, r<sub>xz</sub></td><td colspan="2">${F(E.R2corr)}</td><td>${eq(E.R2corr)}</td></tr>
      <tr><td>(5) r² + (1 − r²) r<sub>yz·x</sub>²</td><td colspan="2">${F(E.R2dec)}</td><td>${eq(E.R2dec)}</td></tr>
      <tr><td>Σe = Σe·x = Σe·x² = 0</td><td colspan="2">integer identities</td><td>${ok(E.normal)}</td></tr>
      <tr><td>SSE + SSR = SST</td><td colspan="2">integer identity</td><td>${ok(E.pythagoras)}</td></tr>
      <tr><td>r(x, y)² = R²<sub>line</sub></td><td colspan="2">${F(E.r2)}</td><td></td></tr>
      <tr class="hl"><td>R²<sub>parabola</sub> − r(x, y)²</td><td colspan="2">${F(E.gain)}</td><td>${E.equalsR2lin ? "= 0" : "&gt; 0"}</td></tr>
      </tbody></table>
      <p class="note">${E.allEqual ? "All five routes give the same rational number, to the last digit of numerator and denominator." : "Mismatch: this should not happen."} ${E.equalsR2lin
        ? `Here R²<sub>parabola</sub> = r(x, y)² <b>exactly</b>: ${E.Kxy * E.Kxy === E.Kxx * E.Kyy ? "the data lie on a line (r² = 1)" : "ĉ = 0, the line's residuals are orthogonal to x² (Theorem 12, condition 3)"}.`
        : `Here R²<sub>parabola</sub> &gt; r(x, y)², and the difference equals (1 − r²)·r<sub>yz·x</sub>² with r<sub>yz·x</sub>² = ${fracStr(E.partial2, 50)}.`}</p>`;
  }

  function residuals(F) {
    const x = CUR.xs.map(Number), L = F.lin, P2 = F.quad;
    const x0 = Math.min(...x), x1 = Math.max(...x), pad = (x1 - x0) * 0.04 || 1;
    const mk = (id, e, title, col) => plot($(id), { title, height: 220, xLabel: CUR.X, yLabel: "residual", xMin: x0 - pad, xMax: x1 + pad,
      layers: [{ type: "hline", y: 0 }, { type: "points", x, y: e, color: col, r: x.length > 300 ? 2 : 3.8, tip: (i) => `x = ${CUR.xs[i]}, e = ${g(e[i], 5)}` }] });
    mk("#res-lin", L.e, "Residuals of the line", css("--s1"));
    if (P2.ok) mk("#res-quad", P2.e, "Residuals of the parabola", css("--s2")); else $("#res-quad").innerHTML = "";
    $("#res-note").innerHTML = `A U-shaped (or ∩-shaped) pattern in the line's residuals is the visual signature of curvature, and it is exactly what Σe<sub>line</sub>·x² = ${g(L.sumEz, 5)} measures: by Theorem 12 the parabola improves on the line if and only if this number is nonzero. The parabola's residuals are orthogonal to 1, x and x² by construction.`;
  }

  // ======================================================================
  // Exercise 2 · Monte Carlo
  // ======================================================================
  function mc() {
    const n = +$("#m-n").value, c = +$("#m-c").value || 0, sigma = Math.max(0.1, +$("#m-s").value || 1), M = +$("#m-M").value, seed = +$("#m-seed").value | 0;
    const R = Q.monteCarlo({ n, c, sigma, M, seed });
    const a = 0.5, b = (n - 3) / 2, hi = Math.max(quantile(R.G, 0.99), 1e-6);
    const h = S.hist(R.G, 0, hi, 50), tt = grid(hi / 400, hi, 300);
    plot($("#m-hist"), { title: "Relative gain G = (R²_par − r²)/(1 − r²)", caption: c === 0 ? "the true model is a line: the curve is the exact law" : "c ≠ 0: the curve is the law G would have under a true line", height: 240, xMin: 0, yMin: 0,
      yMax: Math.max(...h.dens) * 1.25, xLabel: "G", yLabel: "density",
      layers: [{ type: "hist", edges: h.edges, dens: h.dens, color: css("--s1"), opacity: 0.75 }, { type: "line", x: tt, y: tt.map((t) => S.betaPdf(t, a, b)), color: css("--s2"), width: 2 }],
      legend: [["simulated", css("--s1")], [`Beta(1/2, ${b})`, css("--s2")]] });
    const lo = Math.min(quantile(R.Rl, 0.002), quantile(R.Rq, 0.002)), up = 1;
    const h1 = S.hist(R.Rl, lo, up, 60), h2 = S.hist(R.Rq, lo, up, 60);
    plot($("#m-r2"), { title: "R² of the line (= r²) and of the parabola", height: 240, yMin: 0, xLabel: "R²", yLabel: "density",
      layers: [{ type: "hist", edges: h1.edges, dens: h1.dens, color: css("--s1"), opacity: 0.55 }, { type: "hist", edges: h2.edges, dens: h2.dens, color: css("--s2"), opacity: 0.55 }],
      legend: [["line", css("--s1")], ["parabola", css("--s2")]] });
    const mG = S.meanVar(R.G).mean;
    let adjUp = 0; for (let i = 0; i < M; i++) if (R.Aq[i] > R.Al[i]) adjUp++;
    const ks = c === 0 ? S.ksD(R.G, (t) => S.betaCdf(t, a, b)) : null;
    $("#m-tiles").innerHTML = tile("mean G", f(mG, 4) + ` <span class="note">null: 1/(n−2) = ${f(1 / (n - 2), 4)}</span>`) +
      (ks ? tile("KS vs Beta(1/2, (n−3)/2)", `D = ${f(ks.D, 4)} · p = ${pv(S.ksP(ks.D, M))}`) : "") +
      tile("mean r² / mean R²<sub>par</sub>", `${f(S.meanVar(R.Rl).mean, 4)} / ${f(S.meanVar(R.Rq).mean, 4)}`) +
      tile("mean R̄² line / par", `${f(S.meanVar(R.Al).mean, 4)} / ${f(S.meanVar(R.Aq).mean, 4)}`) +
      tile("R̄² prefers the parabola", pct(adjUp / M) + ` <span class="note">null: P(F &gt; 1) = ${pct(S.fSf1(1, n - 3))}</span>`) +
      tile("F test rejects c = 0 (5%)", pct(R.rej) + (c === 0 ? ' <span class="note">size, should be 5%</span>' : ' <span class="note">power</span>')) +
      tile("max |r(y, ŷ)² − R²|", g(R.maxDiff, 2));
    $("#m-note").innerHTML = c === 0
      ? `The true relation is a straight line, yet in every one of the ${nn(M)} samples the parabola has R² ≥ r², with an average relative gain of ${f(mG, 4)} ≈ 1/(n − 2): pure overfitting. The adjusted R² prefers the parabola whenever F &gt; 1, about ${pct(S.fSf1(1, n - 3), 0)} of the time, while the F test, calibrated at 5%, keeps its level. The last tile is Theorem 9 checked on every sample, for both models.`
      : `With c = ${c} the curvature is real. The gain G is now much larger than the null law allows, and the F test detects the quadratic term in ${pct(R.rej)} of the samples. Try lowering c or raising σ: the power falls, R²<sub>par</sub> and r² get closer, and the two histograms merge. The last tile is Theorem 9 checked on every sample, for both models.`;
  }

  // ======================================================================
  // wiring
  // ======================================================================
  $("#p-go").addEventListener("click", runP);
  $("#p-method").addEventListener("change", () => $("#p-p-l").classList.toggle("hide", $("#p-method").value !== "bern"));
  $("#c-t").addEventListener("input", () => SIM && counts());
  $("#s-k").addEventListener("change", () => SIM && arrivals());
  $("#u-n").addEventListener("change", () => SIM && cond());
  $("#d-go").addEventListener("click", discretisation);
  $("#ds").addEventListener("change", load);
  $("#ds-reset").addEventListener("click", load);
  $("#csv-go").addEventListener("click", load);
  ["#syn-n", "#syn-c", "#syn-s", "#syn-seed"].forEach((q) => $(q).addEventListener("change", load));
  $("#m-go").addEventListener("click", mc);

  runP();
  discretisation();
  load();
  mc();
})();
