// HW11 — page wiring. Computation lives in proc.js (GBM/OU), multi.js (multinomial) and ineq.js (Markov/Chebyshev).
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const S = window.HW10S, P = window.HW11P, MU = window.HW11M, I = window.HW11I;
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const nn = (n) => Math.round(n).toLocaleString("en");
  const f = (v, d = 4) => {
    if (!Number.isFinite(v)) return v === Infinity ? "∞" : "—";
    const a = Math.abs(v);
    if (a !== 0 && (a < 1e-4 || a >= 1e7)) return v.toExponential(2).replace("e-", "e−").replace("e+", "e").replace(/^-/, "−");
    return (+v.toFixed(d)).toLocaleString("en", { maximumFractionDigits: d }).replace("-", "−");
  };
  const g = (v, p = 4) => (Number.isFinite(v) ? Number(v.toPrecision(p)).toString().replace("-", "−").replace("e-", "e−") : "—");
  const pct = (v, d = 1) => (Number.isFinite(v) ? (v * 100).toFixed(d) + "%" : "—");
  const tile = (lbl, v) => `<div class="tile"><div class="lbl">${lbl}</div><div class="v">${v}</div></div>`;
  const vs = (v) => ` <span class="note">vs ${v}</span>`;
  const grid = (lo, hi, k) => Array.from({ length: k + 1 }, (_, i) => lo + ((hi - lo) * i) / k);
  const qs = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))];
  const num = (id, d, lo = -Infinity, hi = Infinity) => { const v = +$(id).value; return Number.isFinite(v) && $(id).value !== "" ? Math.max(lo, Math.min(hi, v)) : d; };
  const Phi = I.Phi;

  // ======================================================================
  // Exercise 1
  // ======================================================================
  let SIM = null, PRM = null;
  function params() {
    const gp = { s0: num("#g-s0", 100, 1e-6), mu: num("#g-mu", 0.08, -5, 5), sigma: num("#g-sig", 0.3, 0, 5) };
    const op = { x0: num("#o-x0", 100), m: num("#o-m", 80), theta: num("#o-th", 1.5, 1e-3, 100), sigma: num("#o-sig", 20, 0) };
    return { g: gp, o: op, T: num("#s-T", 5, 0.01, 100), steps: +$("#s-n").value, M: +$("#s-M").value, noise: $("#s-noise").value, scheme: $("#s-sch").value, seed: num("#s-seed", 9) | 0 };
  }
  function runS() {
    PRM = params();
    const t0 = performance.now();
    SIM = P.simulate({ ...PRM, G: 100 });
    const cols = (arr) => Array.from({ length: SIM.Gn + 1 }, (_, c) => P.column(SIM, arr, c).sort());
    SIM.cs = cols(SIM.S); SIM.cx = cols(SIM.X);
    $("#s-status").innerHTML = `${nn(PRM.M)} paths × ${nn(PRM.steps)} steps (dt = ${g(SIM.dt)}), ${PRM.noise === "rw" ? "random-walk shocks ±√dt" : "Gaussian shocks"}, ${PRM.scheme === "exact" ? "exact transitions" : "Euler–Maruyama"} · ${f(performance.now() - t0, 0)} ms.` +
      (SIM.ruin ? ` <span class="no">${nn(SIM.ruin)} Euler GBM paths ended at or below 0</span>, impossible for the true process: reduce dt.` : "");
    one(); fans(); tiles(); meanVar(); laws(); memory();
  }
  const stepT = () => Array.from({ length: SIM.steps + 1 }, (_, i) => i * SIM.dt);
  const thin = (x, y, max = 600) => { const k = Math.max(1, Math.floor(x.length / max)); const a = [], b = []; for (let i = 0; i < x.length; i += k) { a.push(x[i]); b.push(y[i]); } a.push(x[x.length - 1]); b.push(y[y.length - 1]); return [a, b]; };

  function one() {
    const t = stepT();
    const mk = (id, y, title, col, extra = []) => { const [a, b] = thin(t, y, 800); plot($(id), { title, height: 200, xMin: 0, xMax: SIM.T, xLabel: "t", layers: [...extra, { type: "line", x: a, y: b, color: col, width: 1.5 }] }); };
    mk("#one-w", SIM.pathsW[0], "Brownian motion W_t", css("--fg2"), [{ type: "hline", y: 0 }]);
    mk("#one-s", SIM.pathsS[0], "GBM S_t", css("--s1"), [{ type: "hline", y: PRM.g.s0 }]);
    mk("#one-x", SIM.pathsX[0], "OU X_t", css("--s2"), [{ type: "hline", y: PRM.o.m }]);
  }

  function fan(id, which) {
    const isG = which === "g", p = isG ? PRM.g : PRM.o, th = isG ? P.gbm : P.ou, cs = isG ? SIM.cs : SIM.cx, paths = isG ? SIM.pathsS : SIM.pathsX;
    const tg = SIM.tGrid, t = stepT(), col = isG ? css("--s1") : css("--s2");
    const tt = grid(0, SIM.T, 150), tq = (z) => tt.map((u) => (u === 0 ? (isG ? p.s0 : p.x0) : th.q(p, u, z)));
    const layers = [{ type: "band", x: tg, lo: cs.map((c) => qs(c, 0.05)), hi: cs.map((c) => qs(c, 0.95)), color: col, opacity: 0.18 }];
    paths.forEach((y) => { const [a, b] = thin(t, y, 400); layers.push({ type: "line", x: a, y: b, color: col, width: 1, opacity: 0.5 }); });
    for (const z of [P.Z.q05, P.Z.q50, P.Z.q95]) layers.push({ type: "line", x: tt, y: tq(z), color: css("--fg"), dash: "5 4", width: 1.3 });
    layers.push({ type: "line", x: tt, y: tt.map((u) => th.mean(p, u)), color: css("--fg"), width: 2 });
    const hiQ = Math.max(...cs.map((c) => qs(c, 0.97)), ...tq(P.Z.q95), th.mean(p, SIM.T));
    const loQ = Math.min(...cs.map((c) => qs(c, 0.03)), ...tq(P.Z.q05));
    plot($(id), { title: isG ? "Geometric Brownian motion" : "Ornstein–Uhlenbeck", height: 280, xMin: 0, xMax: SIM.T, yMin: isG ? 0 : loQ - 0.05 * (hiQ - loQ), yMax: hiQ * (isG ? 1.1 : 1) + (isG ? 0 : 0.05 * (hiQ - loQ)),
      xLabel: "t", layers, legend: [["paths, 5–95% band", col], ["theoretical quantiles", css("--fg"), true], ["theoretical mean", css("--fg")]] });
  }
  function fans() { fan("#fan-s", "g"); fan("#fan-x", "o"); }

  function tiles() {
    const T = SIM.T, gp = PRM.g, op = PRM.o, c = SIM.Gn;
    const sT = SIM.cs[c], xT = SIM.cx[c], ms = S.meanVar(sT), mx = S.meanVar(xT);
    const below0 = sT.filter((v) => v < gp.s0).length / sT.length, belowM = sT.filter((v) => v < P.gbm.mean(gp, T)).length / sT.length;
    const d = gp.mu - gp.sigma ** 2 / 2;
    const sd = Math.sqrt(op.sigma ** 2 / (2 * op.theta));
    const inBand = xT.filter((v) => Math.abs(v - op.m) <= 2 * sd).length / xT.length;
    $("#s-tiles").innerHTML =
      tile("GBM: mean S<sub>T</sub>", f(ms.mean, 2) + vs(f(P.gbm.mean(gp, T), 2))) +
      tile("GBM: median S<sub>T</sub>", f(qs(sT, 0.5), 2) + vs(f(P.gbm.q(gp, T, 0), 2))) +
      tile("GBM: paths below their mean", pct(belowM) + vs(pct(Phi((gp.sigma * Math.sqrt(T)) / 2)))) +
      tile("GBM: S<sub>T</sub> &lt; S<sub>0</sub>", pct(below0) + vs(pct(gp.sigma > 0 ? Phi((-d * Math.sqrt(T)) / gp.sigma) : d < 0 ? 1 : 0))) +
      tile("OU: mean X<sub>T</sub>", f(mx.mean, 2) + vs(f(P.ou.mean(op, T), 2))) +
      tile("OU: sd X<sub>T</sub>", f(Math.sqrt(mx.var), 2) + vs(f(Math.sqrt(P.ou.var(op, T)), 2))) +
      tile("OU: half-life ln2/θ", f(Math.LN2 / op.theta, 3)) +
      tile("OU: within m ± 2σ/√(2θ)", pct(inBand) + vs(pct(Phi((op.m + 2 * sd - P.ou.mean(op, T)) / Math.sqrt(P.ou.var(op, T))) - Phi((op.m - 2 * sd - P.ou.mean(op, T)) / Math.sqrt(P.ou.var(op, T))))));
  }

  function meanVar() {
    const tg = SIM.tGrid, tt = grid(0, SIM.T, 150);
    const mk = (id, cs, p, th, col, title) => {
      const m = cs.map((c) => S.meanVar(c)), sd = m.map((q) => Math.sqrt(q.var || 0));
      plot($(id), { title, height: 240, xMin: 0, xMax: SIM.T, xLabel: "t",
        layers: [
          { type: "line", x: tg, y: m.map((q) => q.mean), color: col, width: 2.2 },
          { type: "line", x: tg, y: m.map((q, i) => q.mean + sd[i]), color: col, width: 1.4, opacity: 0.6 },
          { type: "line", x: tg, y: m.map((q, i) => q.mean - sd[i]), color: col, width: 1.4, opacity: 0.6 },
          { type: "line", x: tt, y: tt.map((u) => th.mean(p, u)), color: css("--fg"), dash: "5 4", width: 1.3 },
          { type: "line", x: tt, y: tt.map((u) => th.mean(p, u) + Math.sqrt(th.var(p, u))), color: css("--fg"), dash: "2 3", width: 1.1 },
          { type: "line", x: tt, y: tt.map((u) => th.mean(p, u) - Math.sqrt(th.var(p, u))), color: css("--fg"), dash: "2 3", width: 1.1 },
        ], legend: [["empirical mean ± sd", col], ["theory mean", css("--fg"), true]] });
    };
    mk("#mv-s", SIM.cs, PRM.g, P.gbm, css("--s1"), "GBM: E[S_t] ± sd(S_t)");
    mk("#mv-x", SIM.cx, PRM.o, P.ou, css("--s2"), "OU: E[X_t] ± sd(X_t)");
  }

  function laws() {
    const T = SIM.T, gp = PRM.g, op = PRM.o, c = SIM.Gn, sT = SIM.cs[c], xT = SIM.cx[c];
    const hiS = qs(sT, 0.995), hs = S.hist(sT, 0, hiS, 60), ts = grid(hiS / 600, hiS, 300);
    plot($("#h-s"), { title: "GBM: S_T", caption: `lognormal density; ${pct(1 - 0.995, 1)} of paths beyond the right edge`, height: 230, xMin: 0, yMin: 0, xLabel: "S_T", yLabel: "density",
      layers: [{ type: "hist", edges: hs.edges, dens: hs.dens, color: css("--s1"), opacity: 0.75 }, { type: "line", x: ts, y: ts.map((s) => P.gbm.pdf(gp, T, s)), color: css("--fg"), width: 2 }] });
    const lo = qs(xT, 0.001), hi = qs(xT, 0.999), hx = S.hist(xT, lo, hi, 50), tx = grid(lo, hi, 200);
    plot($("#h-x"), { title: "OU: X_T", caption: `normal density N(${f(P.ou.mean(op, T), 2)}, ${f(Math.sqrt(P.ou.var(op, T)), 2)}²)`, height: 230, yMin: 0, xLabel: "X_T", yLabel: "density",
      layers: [{ type: "hist", edges: hx.edges, dens: hx.dens, color: css("--s2"), opacity: 0.75 }, { type: "line", x: tx, y: tx.map((x) => P.ou.pdf(op, T, x)), color: css("--fg"), width: 2 }] });
    const ls = Array.from(sT, (v) => Math.log(v)).filter(Number.isFinite), m = Math.log(gp.s0) + (gp.mu - gp.sigma ** 2 / 2) * T, sd = gp.sigma * Math.sqrt(T);
    if (ls.length > 10 && sd > 0) {
      const a = Math.min(...ls), b = Math.max(...ls), hl = S.hist(ls, a, b, 50), tl = grid(a, b, 200);
      plot($("#h-ls"), { title: "GBM: ln S_T", caption: `normal N(ln S₀ + (μ − σ²/2)T, σ²T) = N(${f(m, 3)}, ${f(sd, 3)}²)`, height: 230, yMin: 0, xLabel: "ln S_T", yLabel: "density",
        layers: [{ type: "hist", edges: hl.edges, dens: hl.dens, color: css("--s1"), opacity: 0.75 }, { type: "line", x: tl, y: tl.map((x) => Math.exp(-((x - m) ** 2) / (2 * sd * sd)) / (sd * Math.sqrt(2 * Math.PI))), color: css("--fg"), width: 2 }] });
    } else $("#h-ls").innerHTML = "";
  }

  function memory() {
    const c0 = Math.max(1, Math.round(SIM.Gn / 4)), t0 = SIM.tGrid[c0];
    const ln0 = P.column(SIM, SIM.S, c0).map(Math.log), x0 = P.column(SIM, SIM.X, c0);
    const hs = [], eg = [], eo = [];
    for (let c = c0; c <= SIM.Gn; c += Math.max(1, Math.round(SIM.Gn / 40))) {
      hs.push(SIM.tGrid[c] - t0);
      eg.push(S.pearson(ln0, P.column(SIM, SIM.S, c).map(Math.log)));
      eo.push(S.pearson(x0, P.column(SIM, SIM.X, c)));
    }
    const hh = grid(0, SIM.T - t0, 150);
    plot($("#acf"), { title: `Memory: correlation with the value at t₀ = ${g(t0, 3)}`, height: 230, xMin: 0, yMin: Math.min(0, ...eo) - 0.05, yMax: 1.02, xLabel: "lag h", yLabel: "correlation",
      layers: [{ type: "line", x: hh, y: hh.map((h) => P.gbm.corr(PRM.g, t0, h)), color: css("--s1"), dash: "5 4", width: 1.3 },
        { type: "line", x: hh, y: hh.map((h) => P.ou.corr(PRM.o, t0, h)), color: css("--s2"), dash: "5 4", width: 1.3 },
        { type: "points", x: hs, y: eg, color: css("--s1"), r: 3 }, { type: "points", x: hs, y: eo, color: css("--s2"), r: 3 }, { type: "hline", y: 0 }],
      legend: [["GBM: corr(ln S_t₀, ln S_t₀+h)", css("--s1")], ["OU: corr(X_t₀, X_t₀+h)", css("--s2")], ["theory", css("--fg2"), true]] });
    $("#acf-note").innerHTML = `Points are correlations across the ${nn(SIM.M)} paths; dashed lines are √(t₀/(t₀ + h)) for GBM and e<sup>−θh</sup>√(Var X<sub>t₀</sub>/Var X<sub>t₀+h</sub>) for OU. The log of GBM is a Brownian motion: whatever happened by t₀ stays in every later value, and the correlation decays only like 1/√h. OU's spring erases the past exponentially fast: after a few half-lives (here ln 2/θ = ${f(Math.LN2 / PRM.o.theta, 3)}), X<sub>t₀+h</sub> is practically independent of X<sub>t₀</sub>.`;
  }

  function errors() {
    const prm = params(), list = [8, 16, 32, 64, 128, 256, 2048];
    $("#e-status").textContent = "running…";
    setTimeout(() => {
      const t0 = performance.now();
      const r = P.strongError({ g: prm.g, o: prm.o, T: 1, M: 300, seed: prm.seed + 7, stepsList: list }).slice(0, -1);
      $("#e-status").textContent = `300 Brownian paths on [0, 1], each simulated on a 2048-step grid and coarsened · ${f(performance.now() - t0, 0)} ms.`;
      const dt = r.map((q) => 1 / q.n);
      const ref = (e, k) => dt.map((h) => e * Math.pow(h / dt[0], k));
      plot($("#e-plot"), { title: "E|Euler − exact| at T = 1", height: 250, xLog: true, yLog: true, xLabel: "dt", yLabel: "strong error",
        layers: [{ type: "line", x: dt, y: ref(r[0].eG, 0.5), color: css("--s1"), dash: "4 4", width: 1 }, { type: "line", x: dt, y: ref(r[0].eO, 1), color: css("--s2"), dash: "4 4", width: 1 },
          { type: "line", x: dt, y: r.map((q) => q.eG), color: css("--s1"), width: 2 }, { type: "points", x: dt, y: r.map((q) => q.eG), color: css("--s1"), r: 3.5 },
          { type: "line", x: dt, y: r.map((q) => q.eO), color: css("--s2"), width: 2 }, { type: "points", x: dt, y: r.map((q) => q.eO), color: css("--s2"), r: 3.5 }],
        legend: [["GBM", css("--s1")], ["OU", css("--s2")], ["slopes ½ and 1", css("--fg2"), true]] });
      const rows = r.map((q, i) => `<tr><td>${q.n}</td><td>${g(1 / q.n, 3)}</td><td>${g(q.eG, 4)}</td><td>${i ? f(q.eG / r[i - 1].eG, 3) : ""}</td><td>${g(q.eO, 4)}</td><td>${i ? f(q.eO / r[i - 1].eO, 3) : ""}</td></tr>`);
      $("#e-table").innerHTML = `<thead><tr><th>steps</th><th>dt</th><th>GBM error</th><th>ratio</th><th>OU error</th><th>ratio</th></tr></thead><tbody>${rows.join("")}</tbody>`;
      const sl = (k) => Math.log(r[r.length - 1][k] / r[0][k]) / Math.log(dt[dt.length - 1] / dt[0]);
      $("#e-note").innerHTML = `Halving dt multiplies the GBM error by about 1/√2 ≈ 0.71 and the OU error by about 1/2: fitted slopes ${f(sl("eG"), 2)} and ${f(sl("eO"), 2)} on the log-log plot. Both use the very same Brownian paths, so the difference is entirely due to the noise being multiplicative (σS dW) in one case and additive (σ dW) in the other. The exact reference for OU is the stochastic integral evaluated on the fine grid.`;
    }, 20);
  }

  // ======================================================================
  // Exercise 2
  // ======================================================================
  function runMu() {
    const lam = ["#mu-1", "#mu-2", "#mu-3"].map((q) => num(q, 1, 0.01, 30)), L = lam.reduce((a, b) => a + b, 0);
    const n = +$("#mu-n").value, M = +$("#mu-M").value, seed = num("#mu-seed", 9) | 0;
    const cols = [css("--s1"), css("--s2"), css("--ok")];
    if (L >= n) { $("#mu-status").innerHTML = `<span class="no">Λ = ${f(L, 3)} must be smaller than n for the cell probabilities λ<sub>i</sub>/n to sum below 1.</span>`; }
    else {
      const t0 = performance.now(), sm = MU.sample({ n, lam, M, seed });
      $("#mu-status").textContent = `${nn(M)} multinomial samples with n = ${nn(n)}, p = (${lam.map((l) => g(l / n, 3)).join(", ")}), ${sm.direct ? "each built trial by trial" : "by sequential conditional binomials"} · ${f(performance.now() - t0, 0)} ms.`;
      const box = $("#mu-hists"); box.innerHTML = "";
      const tl = [];
      lam.forEach((l, i) => {
        const v = sm.out[i], mv = S.meanVar(v); let mx = 0; for (const c of v) mx = Math.max(mx, c);
        mx = Math.max(mx, Math.ceil(l + 4 * Math.sqrt(l) + 2));
        const h = S.hist(v, -0.5, mx + 0.5, mx + 1), ks = Array.from({ length: mx + 1 }, (_, k) => k);
        const bin = (k) => (k > n ? 0 : Math.exp(S.lgamma(n + 1) - S.lgamma(k + 1) - S.lgamma(n - k + 1) + k * Math.log(l / n) + (n - k) * Math.log1p(-l / n)));
        const d = document.createElement("div"); box.appendChild(d);
        plot(d, { title: `N${i + 1}, λ${i + 1} = ${g(l)}`.replace(/N(\d)/, "N_$1").replace(/λ(\d)/, "λ_$1"), height: 200, yMin: 0, xLabel: "count",
          layers: [{ type: "hist", edges: h.edges, dens: h.dens, color: cols[i], opacity: 0.7 },
            { type: "points", x: ks, y: ks.map((k) => MU.poisPmf(k, l)), color: css("--fg"), r: 3.2, tip: (j) => `Poisson ${f(MU.poisPmf(j, l), 4)}, Binomial ${f(bin(j), 4)}, simulated ${f(h.dens[j], 4)}` }] });
        tl.push(tile(`N<sub>${i + 1}</sub>: mean / var`, `${f(mv.mean, 3)} / ${f(mv.var, 3)}` + vs(`${g(l)} / ${f(l * (1 - l / n), 3)}`)));
      });
      const pr = [[0, 1], [0, 2], [1, 2]].map(([i, j]) => {
        const pi = lam[i] / n, pj = lam[j] / n, th = -Math.sqrt((pi * pj) / ((1 - pi) * (1 - pj)));
        return tile(`corr(N<sub>${i + 1}</sub>, N<sub>${j + 1}</sub>)`, f(S.pearson(sm.out[i], sm.out[j]), 4) + vs(f(th, 4)));
      });
      $("#mu-tiles").innerHTML = tl.join("") + pr.join("");
    }
    // exact total variation distance as a function of n
    const cap = Math.ceil(Math.max(...lam) + 7 * Math.sqrt(Math.max(...lam)) + 8);
    const ns = [5, 10, 20, 50, 100, 200, 500, 1000, 1e4, 1e5, 1e6].filter((q) => q > L);
    const tv = ns.map((q) => MU.tvJoint(q, lam, cap).tv), bnd = ns.map((q) => q * (L / q) * -Math.expm1(-L / q));
    plot($("#tv-plot"), { title: "Exact d_TV(multinomial, product of Poissons)", height: 260, xLog: true, yLog: true, xLabel: "n", yLabel: "total variation",
      layers: [{ type: "line", x: ns, y: bnd, color: css("--fg2"), dash: "5 4", width: 1.4 }, { type: "line", x: ns, y: tv, color: css("--s1"), width: 2 }, { type: "points", x: ns, y: tv, color: css("--s1"), r: 3.5 }],
      legend: [["exact", css("--s1")], ["Le Cam bound n·p(1 − e^(−p)) ≈ Λ²/n", css("--fg2"), true]] });
    $("#tv-table").innerHTML = `<thead><tr><th>n</th><th>d<sub>TV</sub></th><th>n · d<sub>TV</sub></th><th>bound</th><th>Cov(N₁, N₂)</th></tr></thead><tbody>` +
      ns.map((q, i) => `<tr${q === n ? ' class="active"' : ""}><td>${nn(q)}</td><td>${g(tv[i], 3)}</td><td>${f(q * tv[i], 3)}</td><td>${g(bnd[i], 3)}</td><td>${g(-(lam[0] * lam[1]) / q, 3)}</td></tr>`).join("") + "</tbody>";
    const C = ns[ns.length - 1] * tv[tv.length - 1];
    $("#tv-note").innerHTML = `d<sub>TV</sub> = ½Σ|P<sub>multinomial</sub>(c) − P<sub>Poisson</sub>(c)| over all count vectors c, computed exactly on the box 0 ≤ c<sub>i</sub> ≤ ${cap} (the tiny mass outside the box is added as an upper bound). The column n·d<sub>TV</sub> settles at about ${f(C, 3)}: the distance decays exactly like 1/n, as Le Cam's bound predicts, with a smaller constant than the bound's Λ² = ${f(L * L, 3)}. The histograms show the marginals; the dots are the Poisson(λ<sub>i</sub>) probabilities (hover for the exact binomial marginal too). Try n = 5: the counts are visibly under-dispersed (variance λ(1 − λ/n) &lt; λ) and negatively correlated, both of which vanish as n grows.`;
  }

  // ======================================================================
  // Exercise 3
  // ======================================================================
  let SAMP = {};
  function sampleLaw(key, M, seed) {
    const id = key + ":" + M + ":" + seed;
    if (SAMP[id]) return SAMP[id];
    const R = P.gen(seed), d = I.L[key], out = new Float64Array(M);
    for (let i = 0; i < M; i++) out[i] = d.draw(R.U, R.N);
    out.sort();
    return (SAMP = { [id]: out })[id];
  }
  const empGe = (s, a) => { let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] >= a) hi = m; else lo = m + 1; } return (s.length - lo) / s.length; };
  const empLe = (s, a) => { let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] > a) hi = m; else lo = m + 1; } return lo / s.length; };

  function runI() {
    const key = $("#i-law").value, d = I.L[key], M = +$("#i-M").value, seed = num("#i-seed", 9) | 0, s = sampleLaw(key, M, seed);
    const sig = Math.sqrt(d.v), eMean = S.meanVar(s);
    const absMode = !d.nonneg, mAbs = absMode ? d.absMean : d.mu, m2 = d.m2;
    const geY = absMode ? (a) => d.ge(a) + d.le(-a) - (a === 0 ? 1 : 0) : d.ge;
    const empY = absMode ? (a) => empGe(s, a) + empLe(s, -a) : (a) => empGe(s, a);
    $("#i-desc").innerHTML = `${d.name}: mean μ = ${g(d.mu)}, standard deviation σ = ${g(sig)}${absMode ? `, E|X| = ${g(mAbs)}` : ""}. Sample of ${nn(M)}: mean ${f(eMean.mean, 3)}, sd ${f(Math.sqrt(eMean.var), 3)}.` +
      (absMode ? " X can be negative, so Markov is applied to |X| (P(|X| ≥ a) ≤ E|X|/a)." : "");
    const amax = key === "unif" ? 1.5 : key === "two" ? 6 : key === "pareto" ? 12 : absMode ? 4.5 : d.mu + 5 * sig;
    const aa = grid(amax / 300, amax, 300), ap = grid(amax / 25, amax, 24);
    const cap1 = (v) => Math.min(1, v);
    const lay = [{ type: "line", x: aa, y: aa.map((a) => cap1(mAbs / a)), color: css("--s2"), width: 2 },
      { type: "line", x: aa, y: aa.map((a) => cap1(m2 / (a * a))), color: css("--ok"), width: 1.5, dash: "6 4" }];
    const leg = [["exact P(" + (absMode ? "|X|" : "X") + " ≥ a)", css("--s1")], ["Markov E/a", css("--s2")], ["E[X²]/a²", css("--ok"), true]];
    if (d.chernoff && !absMode) { lay.push({ type: "line", x: aa, y: aa.map((a) => cap1(d.chernoff(a))), color: css("--fg2"), width: 1.5, dash: "2 3" }); leg.push(["Chernoff " + d.chernoffF, css("--fg2"), true]); }
    lay.push({ type: "line", x: aa, y: aa.map(geY), color: css("--s1"), width: 2.4 });
    lay.push({ type: "points", x: ap, y: ap.map(empY), color: css("--s1"), r: 3, tip: (i) => `a = ${g(ap[i], 3)}: simulated ${f(empY(ap[i]), 4)}, exact ${f(geY(ap[i]), 4)}, Markov ${f(cap1(mAbs / ap[i]), 4)}` });
    leg.push(["simulated", css("--s1")]);
    plot($("#i-markov"), { title: "Markov: tail vs bounds", caption: "log scale; bounds capped at 1", height: 270, xMin: 0, xMax: amax, yLog: true, yMin: 1e-4, yMax: 1, xLabel: "a", yLabel: "probability", layers: lay, legend: leg });
    const kk = grid(0.05, 5, 300), kp = grid(0.2, 5, 25);
    const empDev = (k) => empGe(s, d.mu + k * sig) + empLe(s, d.mu - k * sig);
    plot($("#i-cheb"), { title: "Chebyshev: P(|X − μ| ≥ kσ) vs 1/k²", caption: "log scale; bound capped at 1", height: 270, xMin: 0, xMax: 5, yLog: true, yMin: 1e-4, yMax: 1, xLabel: "k", yLabel: "probability",
      layers: [{ type: "line", x: kk, y: kk.map((k) => cap1(1 / (k * k))), color: css("--s2"), width: 2 }, { type: "line", x: kk, y: kk.map((k) => I.dev(d, k)), color: css("--s1"), width: 2.4 },
        { type: "points", x: kp, y: kp.map(empDev), color: css("--s1"), r: 3, tip: (i) => `k = ${g(kp[i], 3)}: simulated ${f(empDev(kp[i]), 4)}, exact ${f(I.dev(d, kp[i]), 4)}, bound ${f(cap1(1 / kp[i] ** 2), 4)}` }],
      legend: [["exact", css("--s1")], ["1/k²", css("--s2")], ["simulated", css("--s1")]] });
    const ks = [1.5, 2, 2.5, 3, 4];
    $("#i-table").innerHTML = `<thead><tr><th>k</th><th>P(|X − μ| ≥ kσ)</th><th>simulated</th><th>Chebyshev 1/k²</th><th>bound / exact</th><th>P(X − μ ≥ kσ)</th><th>Cantelli 1/(1+k²)</th></tr></thead><tbody>` +
      ks.map((k) => { const e = I.dev(d, k); return `<tr><td>${k}</td><td>${f(e, 5)}</td><td>${f(empDev(k), 5)}</td><td>${f(1 / k / k, 4)}</td><td>${e > 0 ? f(1 / k / k / e, 2) : "∞"}</td><td>${f(d.ge(d.mu + k * sig), 5)}</td><td>${f(1 / (1 + k * k), 4)}</td></tr>`; }).join("") + "</tbody>";
    const notes = {
      two: "Markov's bound E[X]/a = 1/a meets the exact tail at a = 4, where P(X ≥ 4) = 1/4 exactly. For a &lt; 4 the bound is above the true 1/4, for a &gt; 4 the probability is 0. No law with mean 1 can have P(X ≥ 4) above 1/4, and this one reaches it.",
      three: "At k = 2 the three-point law makes Chebyshev an equality: P(|X| ≥ 2) = 1/4 = 1/k². This is the law that shows 1/k² cannot be improved without more information than μ and σ.",
      pareto: "The Pareto tail decays only like a<sup>−3</sup>: Markov (1/a) and the second-moment bound (1/a²) are the only power laws available, and there is no Chernoff bound because E[e<sup>sX</sup>] = ∞ for every s &gt; 0. Heavy tails are where moment bounds are closest to the truth.",
      norm: "For the normal, Chebyshev overestimates the 2σ tail more than fivefold and the 3σ tail about forty times: Gaussian tails decay like e<sup>−k²/2</sup>, which Chernoff captures and Chebyshev cannot.",
    };
    $("#i-note").innerHTML = (notes[key] || "Every exact curve lies below its bounds, as the theorems require; the simulated points (from the seeded sample) scatter around the exact curves.") +
      " The bounds use only one or two numbers about the law, so they hold for all laws with those moments at once; the gap between bound and truth is the information they throw away.";
    allTable();
  }
  function allTable() {
    const rows = Object.entries(I.L).map(([k, d]) => {
      const mA = d.nonneg ? d.mu : d.absMean, a = 3 * mA;
      const pa = d.nonneg ? d.ge(a) : d.ge(a) + d.le(-a);
      return `<tr><td>${d.name}</td><td>${f(I.dev(d, 2), 5)}</td><td>${f(I.dev(d, 3), 5)}</td><td>${f(pa, 5)}${d.nonneg ? "" : " <span class='note'>(|X|)</span>"}</td></tr>`;
    });
    $("#i-all").innerHTML = `<thead><tr><th>law</th><th>P(|X − μ| ≥ 2σ)  [≤ 0.25]</th><th>P(|X − μ| ≥ 3σ)  [≤ 0.111]</th><th>P(X ≥ 3E[X])  [≤ 0.333]</th></tr></thead><tbody>${rows.join("")}</tbody>`;
  }

  // ======================================================================
  $("#s-go").addEventListener("click", runS);
  $("#e-go").addEventListener("click", errors);
  $("#mu-go").addEventListener("click", runMu);
  ["#i-law", "#i-M", "#i-seed"].forEach((q) => $(q).addEventListener("change", runI));
  runS(); errors(); runMu(); runI();
})();
