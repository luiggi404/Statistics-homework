// HW8 — modes of convergence, LLN/CLT and the √n scaling: simulation engine.
// Pure computation, no DOM: also runs under Node for testing (module.exports).
// Uses the seeded xoshiro128** generator and Φ from ../hw4/sim.js.
(function (root) {
  "use strict";
  const H4 = root.HW4 || (typeof require !== "undefined" ? require("../hw4/sim.js") : null);
  const { rng, Phi } = H4;

  // ---------- uniform and normal variates from a seeded 32-bit generator ----------
  function streams(seed) {
    const next = rng(seed);
    const unif = () => (next() + 0.5) / 4294967296;            // in (0, 1), never 0 or 1
    let spare = null;
    const norm = () => {                                         // Marsaglia polar method
      if (spare !== null) { const s = spare; spare = null; return s; }
      let u, v, s;
      do { u = 2 * unif() - 1; v = 2 * unif() - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
      const k = Math.sqrt(-2 * Math.log(s) / s);
      spare = v * k; return u * k;
    };
    return { next, unif, norm };
  }

  function lgamma(x) { // Lanczos, g = 7, n = 9 (≈ 15 digits for x > 0)
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
      -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
    x -= 1;
    let a = c[0];
    const t = x + 7.5;
    for (let i = 1; i < 9; i++) a += c[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }

  // Typewriter (sliding hump) sequence: n = 1, 2, 3, … is mapped to block k and position j,
  // block k has k intervals [j/k, (j+1)/k), j = 0..k−1.  X_n(U) = 1{U ∈ [j/k, (j+1)/k)}.
  function typewriter(n) {
    const k = Math.floor((Math.sqrt(8 * (n - 1) + 1) - 1) / 2) + 1; // smallest k with k(k+1)/2 ≥ n
    const j = n - 1 - (k * (k - 1)) / 2;
    return { k, j };
  }

  // Exact P(|S_n/n| > ε) for S_n a sum of n Rademacher signs: S_n = 2B − n, B ~ Bin(n, 1/2).
  function radMeanTail(n, eps) {
    let p = 0;
    const l0 = lgamma(n + 1) - n * Math.LN2;
    for (let b = 0; b <= n; b++) {
      if (Math.abs(2 * b - n) > eps * n + 1e-12) p += Math.exp(l0 - lgamma(b + 1) - lgamma(n - b + 1));
    }
    return Math.min(1, p);
  }

  // The examples. Each has: a sampler of one path (array of X_n − X for n = 1..N),
  // exact P(|X_n − X| > ε) and E|X_n − X|², and the verdict for each mode.
  const EXAMPLES = {
    mean: {
      name: "Sample mean of ±1 signs (LLN)",
      def: "X<sub>n</sub> = (ξ<sub>1</sub> + … + ξ<sub>n</sub>)/n with ξ<sub>i</sub> i.i.d. ±1 with probability ½ each; limit X = 0 = E[ξ].",
      path(s, N, out) { let S = 0, w = 0, b = 0; for (let n = 1; n <= N; n++) { if (!b) { w = s.next(); b = 32; } S += (w & 1) ? 1 : -1; w >>>= 1; b--; out[n - 1] = S / n; } },
      pP: (n, e) => radMeanTail(n, e), mse: (n) => 1 / n,
      modes: { as: [1, "strong LLN (Kolmogorov): needs only E|ξ| < ∞"], p: [1, "weak LLN; Chebyshev: P ≤ 1/(nε²)"], l2: [1, "E[X̄²] = σ²/n = 1/n → 0"], d: [1, "implied by convergence in probability"] },
    },
    bern1n: {
      name: "Independent Bernoulli(1/n)",
      def: "X<sub>n</sub> ~ Bernoulli(1/n), independent; limit X = 0. Rare events, but not rare enough.",
      path(s, N, out) { for (let n = 1; n <= N; n++) out[n - 1] = s.unif() < 1 / n ? 1 : 0; },
      pP: (n, e) => (e < 1 ? 1 / n : 0), mse: (n) => 1 / n, pSup: (n, e) => (e < 1 ? 1 : 0),
      modes: { as: [0, "Σ 1/n = ∞ and independence: by the 2nd Borel–Cantelli lemma X<sub>n</sub> = 1 infinitely often, with probability 1"], p: [1, "P(X<sub>n</sub> ≠ 0) = 1/n → 0"], l2: [1, "E[X<sub>n</sub>²] = 1/n → 0"], d: [1, "implied by convergence in probability"] },
    },
    bern1n2: {
      name: "Independent Bernoulli(1/n²)",
      def: "X<sub>n</sub> ~ Bernoulli(1/n²), independent; limit X = 0. Same idea, events summably rare.",
      path(s, N, out) { for (let n = 1; n <= N; n++) out[n - 1] = s.unif() < 1 / (n * n) ? 1 : 0; },
      pP: (n, e) => (e < 1 ? 1 / (n * n) : 0), mse: (n) => 1 / (n * n), pSup: (n, e) => (e < 1 ? 1 / n : 0),
      modes: { as: [1, "Σ 1/n² < ∞: by the 1st Borel–Cantelli lemma only finitely many X<sub>n</sub> = 1, a.s. Exactly: P(sup<sub>k≥n</sub> X<sub>k</sub> = 1) = 1/n"], p: [1, "P(X<sub>n</sub> ≠ 0) = 1/n² → 0"], l2: [1, "E[X<sub>n</sub>²] = 1/n² → 0"], d: [1, "implied"] },
    },
    spike: {
      name: "Growing spike n·1{U < 1/n}",
      def: "One uniform U on (0,1) and X<sub>n</sub> = n if U &lt; 1/n, 0 otherwise; limit X = 0. The whole path is decided by a single U.",
      path(s, N, out) { const u = s.unif(); for (let n = 1; n <= N; n++) out[n - 1] = u < 1 / n ? n : 0; },
      pP: (n, e) => (n > e ? 1 / n : 0), mse: (n) => n, pSup: (n, e) => 1 / Math.max(n, Math.floor(e) + 1),
      modes: { as: [1, "for every U &gt; 0, X<sub>n</sub>(U) = 0 as soon as n &gt; 1/U"], p: [1, "P(X<sub>n</sub> ≠ 0) = 1/n → 0"], l2: [0, "E[X<sub>n</sub>²] = n² · (1/n) = n → ∞ (even E|X<sub>n</sub>| = 1 for all n)"], d: [1, "implied"] },
    },
    typewriter: {
      name: "Typewriter (sliding hump)",
      def: "One uniform U and X<sub>n</sub> = 1{U ∈ [j/k, (j+1)/k)}, where n runs through blocks k = 1, 2, 3, … and within block k through j = 0 … k−1; limit X = 0. Each block sweeps a hump of width 1/k across (0,1).",
      path(s, N, out) { const u = s.unif(); for (let n = 1; n <= N; n++) { const { k, j } = typewriter(n); out[n - 1] = u >= j / k && u < (j + 1) / k ? 1 : 0; } },
      pP: (n, e) => (e < 1 ? 1 / typewriter(n).k : 0), mse: (n) => 1 / typewriter(n).k, pSup: (n, e) => (e < 1 ? 1 : 0),
      modes: { as: [0, "every block covers (0,1), so for every U the hump passes over it once per block: X<sub>n</sub>(U) = 1 infinitely often, X<sub>n</sub>(U) converges for no U at all"], p: [1, "P(X<sub>n</sub> ≠ 0) = 1/k ≈ 1/√(2n) → 0"], l2: [1, "E[X<sub>n</sub>²] = 1/k → 0"], d: [1, "implied"] },
    },
    flip: {
      name: "Mirror image −Z",
      def: "Z ~ N(0,1) and X<sub>n</sub> = −Z for every n; target X = Z. Every X<sub>n</sub> has exactly the distribution of X, yet X<sub>n</sub> is never close to X.",
      path(s, N, out) { const z = s.norm(); for (let n = 1; n <= N; n++) out[n - 1] = -2 * z; },
      pP: (n, e) => 2 * (1 - Phi(e / 2)), mse: () => 4, pSup: (n, e) => 2 * (1 - Phi(e / 2)),
      modes: { as: [0, "|X<sub>n</sub> − X| = 2|Z| for every n"], p: [0, "P(|X<sub>n</sub> − X| &gt; ε) = P(|Z| &gt; ε/2), constant in n"], l2: [0, "E|X<sub>n</sub> − X|² = 4"], d: [1, "X<sub>n</sub> ~ N(0,1) = law of X for every n (symmetry)"] },
    },
  };

  // Log-spaced evaluation points 1..N.
  function logGrid(N, pts = 70) {
    const set = new Set([1, N]);
    for (let i = 0; i <= pts; i++) set.add(Math.max(1, Math.round(Math.pow(N, i / pts))));
    return [...set].sort((a, b) => a - b);
  }

  // Simulate M paths of example `key` up to N. Returns, at the grid points n:
  //   pP[n]   = fraction of paths with |X_n − X| > ε            (convergence in probability)
  //   pSup[n] = fraction with max_{n ≤ k ≤ N} |X_k − X| > ε     (a.s.: must → 0; finite horizon N)
  //   mse[n]  = average of (X_n − X)²                            (mean square)
  // and the raster of exceedances of the first R paths, binned into `cols` log-spaced columns.
  function modes({ key, N, M, eps, seed, R = 40, cols = 300 }) {
    const ex = EXAMPLES[key], s = streams(seed);
    const grid = logGrid(N), G = grid.length;
    const cP = new Float64Array(G), cS = new Float64Array(G), sq = new Float64Array(G);
    const colOf = new Int32Array(N + 1);
    for (let n = 1; n <= N; n++) colOf[n] = N === 1 ? 0 : Math.min(cols - 1, Math.floor((Math.log(n) / Math.log(N)) * cols));
    const raster = [];
    const x = new Float64Array(N);
    let lastEx = new Int32Array(M);                 // last n with an exceedance (0 if none)
    for (let m = 0; m < M; m++) {
      ex.path(s, N, x);
      let last = 0;
      for (let n = 1; n <= N; n++) if (Math.abs(x[n - 1]) > eps) last = n;
      lastEx[m] = last;
      for (let g = 0; g < G; g++) {
        const n = grid[g], v = x[n - 1];
        if (Math.abs(v) > eps) cP[g]++;
        if (last >= n) cS[g]++;
        sq[g] += v * v;
      }
      if (m < R) {
        const row = new Uint8Array(cols);
        for (let n = 1; n <= N; n++) if (Math.abs(x[n - 1]) > eps) row[colOf[n]] = 1;
        raster.push(row);
      }
    }
    return {
      ex, grid, N, M, eps,
      pP: Array.from(cP, (c) => c / M), pSup: Array.from(cS, (c) => c / M), mse: Array.from(sq, (c) => c / M),
      exactP: grid.map((n) => ex.pP(n, eps)), exactMse: grid.map((n) => ex.mse(n)),
      exactSup: ex.pSup ? grid.map((n) => ex.pSup(n, eps)) : null,
      raster, cols, lastEx,
    };
  }

  // ---------- CLT: Z_n and Z_2n on the same path ----------
  const STEPS = {
    rad: { name: "±1 signs", mu: 0, sd: 1, draw: (s) => (s.unif() < 0.5 ? -1 : 1) },
    exp: { name: "Exponential(1)", mu: 1, sd: 1, draw: (s) => -Math.log(s.unif()) },
    unif: { name: "Uniform(0,1)", mu: 0.5, sd: Math.sqrt(1 / 12), draw: (s) => s.unif() },
    bern: { name: "Bernoulli(0.1)", mu: 0.1, sd: Math.sqrt(0.09), draw: (s) => (s.unif() < 0.1 ? 1 : 0) },
  };
  function cltPairs({ key, n, M, seed }) {
    const st = STEPS[key], s = streams(seed);
    const zn = new Float64Array(M), z2n = new Float64Array(M), mean = new Float64Array(M);
    const k = st.sd * Math.sqrt(n), k2 = st.sd * Math.sqrt(2 * n);
    for (let m = 0; m < M; m++) {
      let S = 0;
      for (let i = 0; i < n; i++) S += st.draw(s) - st.mu;
      zn[m] = S / k; mean[m] = S / n;
      for (let i = 0; i < n; i++) S += st.draw(s) - st.mu;
      z2n[m] = S / k2;
    }
    return { st, n, M, zn, z2n, mean };
  }
  // Kolmogorov distance between an empirical sample and the standard normal scaled by sd.
  function ksToNormal(arr, sd = 1) {
    const a = Float64Array.from(arr).sort(), n = a.length;
    let d = 0;
    for (let i = 0; i < n; i++) {
      const F = Phi(a[i] / sd);
      d = Math.max(d, Math.abs(F - i / n), Math.abs((i + 1) / n - F));
    }
    return d;
  }
  function corr(x, y) {
    const n = x.length; let mx = 0, my = 0;
    for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; }
    mx /= n; my /= n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { const a = x[i] - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
    return sxy / Math.sqrt(sxx * syy);
  }

  // ---------- the √n law: how the spread of S_n grows under different dependence ----------
  // All Gaussian except Cauchy, so IQR = 1.349 · SD exactly and theory is closed form.
  const IQR_N = 2 * 0.6744897501960817; // IQR of N(0,1)
  const DEPS = {
    iid: { name: "i.i.d. N(0,1)", varS: (n) => n,
      gen(s, N, out) { for (let i = 0; i < N; i++) out[i] = s.norm(); } },
    ar: { name: "AR(1), corr ρ between neighbours", varS: (n, p) => { const r = p.rho; return r === 1 ? n * n : n * (1 + r) / (1 - r) - 2 * r * (1 - Math.pow(r, n)) / ((1 - r) * (1 - r)); },
      gen(s, N, out, p) { const r = p.rho, c = Math.sqrt(1 - r * r); let x = s.norm(); for (let i = 0; i < N; i++) { if (i) x = r * x + c * s.norm(); out[i] = x; } } },
    anti: { name: "Alternating pairs: X<sub>2k</sub> = −X<sub>2k−1</sub>", varS: (n) => (n % 2 ? 1 : 0),
      gen(s, N, out) { for (let i = 0; i < N; i += 2) { const z = s.norm(); out[i] = z; if (i + 1 < N) out[i + 1] = -z; } } },
    shock: { name: "Common shock: X<sub>i</sub> = √c·W + √(1−c)·e<sub>i</sub>", varS: (n, p) => n * (1 - p.c) + n * n * p.c,
      gen(s, N, out, p) { const w = Math.sqrt(p.c) * s.norm(), k = Math.sqrt(1 - p.c); for (let i = 0; i < N; i++) out[i] = w + k * s.norm(); } },
    cauchy: { name: "i.i.d. Cauchy (no mean, no variance)", iqrS: (n) => 2 * n,
      gen(s, N, out) { for (let i = 0; i < N; i++) out[i] = Math.tan(Math.PI * (s.unif() - 0.5)); } },
  };

  function quantile(sorted, q) {
    const h = (sorted.length - 1) * q, i = Math.floor(h), f = h - i;
    return i + 1 < sorted.length ? sorted[i] * (1 - f) + sorted[i + 1] * f : sorted[i];
  }
  function spread({ key, N, M, seed, rho = 0.5, c = 0.05 }) {
    const d = DEPS[key], p = { rho, c }, s = streams(seed);
    const grid = logGrid(N, 40).filter((n) => !(key === "anti" && n % 2 === 0)); // even n: S_n ≡ 0 under "anti"
    const G = grid.length, cols = grid.map(() => new Float64Array(M));
    const x = new Float64Array(N);
    let cover = 0;                               // naive 95% CI for the mean at n = N
    const z975 = 1.959963984540054;
    for (let m = 0; m < M; m++) {
      d.gen(s, N, x, p);
      let S = 0, g = 0, Q = 0;
      for (let n = 1; n <= N; n++) { S += x[n - 1]; Q += x[n - 1] * x[n - 1]; if (n === grid[g]) { cols[g][m] = S; g++; } }
      const mean = S / N, sd = Math.sqrt(Math.max(0, (Q - N * mean * mean) / (N - 1)));
      if (Math.abs(mean) <= z975 * sd / Math.sqrt(N)) cover++;
    }
    const iqr = cols.map((col) => { const a = Float64Array.from(col).sort(); return quantile(a, 0.75) - quantile(a, 0.25); });
    const theory = grid.map((n) => (d.iqrS ? d.iqrS(n) : IQR_N * Math.sqrt(d.varS(n, p))));
    // least-squares slope of log IQR on log n over the upper half of the grid (n ≥ √N)
    const pts = grid.map((n, i) => [Math.log(n), Math.log(iqr[i])]).filter(([ln, li], i) => grid[i] >= Math.sqrt(N) && Number.isFinite(li));
    let slope = NaN;
    if (pts.length > 2) {
      const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
      let sxy = 0, sxx = 0; for (const [a, b] of pts) { sxy += (a - mx) * (b - my); sxx += (a - mx) ** 2; }
      slope = sxy / sxx;
    }
    const sdN = d.iqrS ? Infinity : Math.sqrt(d.varS(N, p)) / N;  // true SD of the sample mean at N
    return { d, grid, iqr, theory, slope, coverage: cover / M, M, N, sdTrue: sdN, sdNaive: d.iqrS ? NaN : 1 / Math.sqrt(N) };
  }

  const API = { streams, lgamma, typewriter, radMeanTail, EXAMPLES, logGrid, modes, STEPS, cltPairs, ksToNormal, corr, DEPS, spread, quantile, IQR_N };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.HW8C = API;
})(typeof window !== "undefined" ? window : globalThis);
