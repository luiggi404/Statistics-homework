// HW10 — the Poisson process: simulation and the theoretical distributions it is compared with.
// Pure computation, no DOM: also runs under Node for testing (module.exports).
(function (root) {
  "use strict";
  const HW4 = root.HW4 || (typeof require !== "undefined" ? require("../hw4/sim.js") : null);
  const S = root.HW10S || (typeof require !== "undefined" ? require("./spec.js") : null);
  const TWO32 = 4294967296;

  // ---------- theoretical laws ----------
  const poisPmf = (n, m) => (m === 0 ? (n === 0 ? 1 : 0) : Math.exp(n * Math.log(m) - m - S.lgamma(n + 1)));
  const expPdf = (t, l) => (t < 0 ? 0 : l * Math.exp(-l * t));
  const expCdf = (t, l) => (t <= 0 ? 0 : -Math.expm1(-l * t));
  // Erlang = Gamma(k, λ) with integer shape: density λ^k t^{k−1} e^{−λt}/(k−1)!, CDF P(N(t) ≥ k) = 1 − Q(k, λt)
  const erlangPdf = (t, k, l) => (t <= 0 ? (k === 1 ? l : 0) : Math.exp(k * Math.log(l) + (k - 1) * Math.log(t) - l * t - S.lgamma(k)));
  const erlangCdf = (t, k, l) => (t <= 0 ? 0 : 1 - S.gammaQ(k, l * t));
  // geometric gaps of the Bernoulli-slot construction, as a function of t: P(G·dt ≤ t) = 1 − (1 − p)^{⌊t/dt⌋}
  const geomCdf = (t, p, dt) => (t < dt ? 0 : 1 - Math.pow(1 - p, Math.floor(t / dt + 1e-9)));

  // ---------- simulation ----------
  // M independent paths. Each path is run until it has at least K arrivals AND has passed time T, so that
  //  · S_1 … S_K (the first K arrival times) are complete for every path, and
  //  · N(t) is known exactly for every t ≤ T.
  // method "bern": time cut into slots of width dt = p/λ, each slot an independent Bernoulli(p) trial
  //                (the axioms P(1 arrival in dt) ≈ λdt, P(≥ 2) ≈ 0, independent increments, taken literally;
  //                no exponential distribution is assumed anywhere). An arrival in slot j happens at time j·dt.
  // method "exp":  T_k = −ln(U_k)/λ, i.i.d. exponential gaps (inverse transform).
  // method "unif": N(T) ~ Poisson(λT) by inversion, then N(T) uniform points on [0, T], sorted;
  //                continued past T with exponential gaps when fewer than K arrivals fell in [0, T].
  function simulate({ lambda, K, T, M, method, p = 0.01, seed, keep = 12 }) {
    const u = HW4.rng(seed);
    const U = () => (u() + 0.5) / TWO32;
    const Sk = new Float64Array(M * K);
    const NT = new Int32Array(M);
    const inT = [];               // all arrival times ≤ T, path after path
    const off = new Int32Array(M + 1);
    const paths = [];
    const dt = p / lambda, thr = Math.round(p * TWO32);
    let slots = 0;
    for (let j = 0; j < M; j++) {
      const mine = j < keep ? [] : null;
      let n = 0;
      const push = (t) => {
        if (n < K) Sk[j * K + n] = t;
        if (t <= T) { inT.push(t); if (mine) mine.push(t); }
        n++;
      };
      if (method === "bern") {
        let slot = 0;
        while (n < K || slot * dt <= T) {
          slot++;
          if (u() < thr) push(slot * dt);
        }
        slots += slot;
      } else if (method === "exp") {
        let t = 0;
        for (;;) {
          t += -Math.log(U()) / lambda;
          if (n >= K && t > T) break;
          push(t);
        }
      } else {
        // Poisson(λT) by sequential inversion of the CDF (λT ≤ 60 here, so e^{−λT} does not underflow)
        const m = lambda * T, v = U();
        let k = 0, pk = Math.exp(-m), cdf = pk;
        while (v > cdf && k < 10000) { k++; pk *= m / k; cdf += pk; }
        const pts = new Float64Array(k);
        for (let i = 0; i < k; i++) pts[i] = U() * T;
        pts.sort();
        for (let i = 0; i < k; i++) push(pts[i]);
        let t = T;                                   // memorylessness: the next arrival after T is T + Exp(λ)
        while (n < K) { t += -Math.log(U()) / lambda; push(t); }
      }
      NT[j] = Math.min(n, inT.length - off[j]);
      off[j + 1] = inT.length;
      if (mine) paths.push(mine);
    }
    return { lambda, K, T, M, method, p, dt, seed, Sk, NT, inT: Float64Array.from(inT), off, paths, slots };
  }

  // N(t) for every path at a given t ≤ T
  function countsAt(sim, t) {
    const out = new Int32Array(sim.M);
    for (let j = 0; j < sim.M; j++) {
      let c = 0;
      for (let i = sim.off[j]; i < sim.off[j + 1]; i++) if (sim.inT[i] <= t) c++; else break;
      out[j] = c;
    }
    return out;
  }
  // the k-th arrival time of every path (k = 1 … K)
  const arrival = (sim, k) => Float64Array.from({ length: sim.M }, (_, j) => sim.Sk[j * sim.K + k - 1]);
  // the k-th interarrival time T_k = S_k − S_{k−1} (S_0 = 0)
  const gap = (sim, k) => Float64Array.from({ length: sim.M }, (_, j) => sim.Sk[j * sim.K + k - 1] - (k > 1 ? sim.Sk[j * sim.K + k - 2] : 0));
  function allGaps(sim) {
    const out = new Float64Array(sim.M * sim.K);
    for (let j = 0; j < sim.M; j++) for (let k = 0; k < sim.K; k++) out[j * sim.K + k] = sim.Sk[j * sim.K + k] - (k ? sim.Sk[j * sim.K + k - 1] : 0);
    return out;
  }

  // χ² goodness of fit of integer counts to Poisson(m); tail cells merged until every expected count is ≥ 5
  function chi2Poisson(counts, m) {
    const N = counts.length;
    let max = 0; for (const c of counts) if (c > max) max = c;
    const obs = new Float64Array(max + 2);
    for (const c of counts) obs[c]++;
    const cells = []; let o = 0, e = 0, lo = 0;
    for (let k = 0; k <= max; k++) {
      o += obs[k]; e += N * poisPmf(k, m);
      if (e >= 5) { cells.push({ lo, hi: k, o, e }); o = 0; e = 0; lo = k + 1; }
    }
    // the right tail {N ≥ lo}
    e = N * (1 - cells.reduce((s, c) => s + c.e, 0) / N); o = N - cells.reduce((s, c) => s + c.o, 0);
    if (e >= 5 || !cells.length) cells.push({ lo, hi: Infinity, o, e });
    else { const L = cells[cells.length - 1]; L.hi = Infinity; L.o += o; L.e += e; }
    let X2 = 0; for (const c of cells) X2 += ((c.o - c.e) ** 2) / c.e;
    const df = cells.length - 1;
    return { X2, df, p: df > 0 ? S.gammaQ(df / 2, X2 / 2) : NaN, cells };
  }

  // empirical P(T > s + t | T > s) on a grid of t, from a pooled sample of gaps
  function memoryless(gaps, s, tGrid) {
    let base = 0; for (const g of gaps) if (g > s) base++;
    const sorted = Float64Array.from(gaps).sort();
    const above = (x) => { let lo = 0, hi = sorted.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] > x) hi = mid; else lo = mid + 1; } return sorted.length - lo; };
    return { base, y: tGrid.map((t) => (base ? above(s + t) / base : NaN)) };
  }

  // Given N(T) = n, the arrival times are the order statistics of n uniforms on [0, T]: S_k/T ~ Beta(k, n − k + 1)
  function conditional(sim, n) {
    const rows = [];
    const idx = []; for (let j = 0; j < sim.M; j++) if (sim.NT[j] === n) idx.push(j);
    for (let k = 1; k <= n; k++) {
      const v = idx.map((j) => sim.inT[sim.off[j] + k - 1] / sim.T);
      const mv = S.meanVar(v);
      const ks = v.length >= 5 ? S.ksD(v, (x) => S.betaCdf(x, k, n - k + 1)) : null;
      rows.push({ k, m: v.length, mean: mv.mean, theory: k / (n + 1), sd: Math.sqrt(mv.var), sdTheory: Math.sqrt((k * (n - k + 1)) / ((n + 1) ** 2 * (n + 2))),
        D: ks ? ks.D : NaN, p: ks ? S.ksP(ks.D, v.length) : NaN });
    }
    return { n, paths: idx.length, rows };
  }

  const API = { poisPmf, expPdf, expCdf, erlangPdf, erlangCdf, geomCdf, simulate, countsAt, arrival, gap, allGaps, chi2Poisson, memoryless, conditional };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.HW10P = API;
})(typeof window !== "undefined" ? window : globalThis);
