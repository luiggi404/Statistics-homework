// HW11 — the multinomial with p_i = λ_i/n, and its Poisson limit. Pure computation, no DOM (Node: module.exports).
(function (root) {
  "use strict";
  const S = root.HW10S || (typeof require !== "undefined" ? require("../hw10/spec.js") : null);
  const lg = S.lgamma;
  const lfact = (k) => lg(k + 1);

  // Multinomial(n; p_1, …, p_k, p_0 = 1 − Σp_i) probability of counts c = (c_1, …, c_k) in the first k cells
  function multiPmf(c, n, lam) {
    let s = 0, L = 0, lp = lfact(n);
    for (let i = 0; i < c.length; i++) { s += c[i]; L += lam[i]; lp += c[i] * Math.log(lam[i] / n) - lfact(c[i]); }
    if (s > n || L >= n) return 0;
    return Math.exp(lp - lfact(n - s) + (n - s) * Math.log1p(-L / n));
  }
  const poisPmf = (k, l) => Math.exp(k * Math.log(l) - l - lfact(k));
  const prodPois = (c, lam) => c.reduce((p, ci, i) => p * poisPmf(ci, lam[i]), 1);

  // Exact total variation distance between the joint law of (N_1, …, N_k) and the product of Poisson(λ_i),
  // summed over the box 0 ≤ c_i ≤ cap; the mass outside the box is added as an upper bound for its contribution.
  function tvJoint(n, lam, cap) {
    const k = lam.length, c = new Array(k).fill(0);
    let tv = 0, mMulti = 0, mPois = 0;
    for (;;) {
      const a = multiPmf(c, n, lam), b = prodPois(c, lam);
      tv += Math.abs(a - b); mMulti += a; mPois += b;
      let i = 0;
      while (i < k && ++c[i] > cap) { c[i] = 0; i++; }
      if (i === k) break;
    }
    const outside = (1 - mMulti) + (1 - mPois);
    return { tv: 0.5 * (tv + Math.max(0, outside)), inBox: 0.5 * tv, outside };
  }
  // Binomial(n, λ/n) vs Poisson(λ) in one dimension (a cell's marginal), exact up to cap
  function tvMarginal(n, l, cap) {
    let tv = 0, ma = 0, mb = 0;
    for (let x = 0; x <= Math.min(cap, n); x++) {
      const a = Math.exp(lfact(n) - lfact(x) - lfact(n - x) + x * Math.log(l / n) + (n - x) * Math.log1p(-l / n));
      const b = poisPmf(x, l);
      tv += Math.abs(a - b); ma += a; mb += b;
    }
    return 0.5 * (tv + Math.max(0, 1 - ma) + Math.max(0, 1 - mb));
  }

  // Simulation: M multinomial samples, each as n independent categorical trials (direct, for n ≤ 2000) or by
  // sequential conditional binomials (N_1 ~ Bin(n, p_1), N_2 | N_1 ~ Bin(n − N_1, p_2/(1 − p_1)), …), the binomials drawn by inversion.
  function binom(U, n, p) {
    if (n <= 0 || p <= 0) return 0;
    if (p >= 1) return n;
    // inversion from 0 upward: fine because the mean n·p stays small here (≤ a few tens)
    const q = 1 - p, r = p / q;
    let pk = Math.exp(n * Math.log1p(-p)), cdf = pk, k = 0;
    const v = U();
    while (v > cdf && k < n) { pk *= (r * (n - k)) / (k + 1); k++; cdf += pk; }
    return k;
  }
  function sample({ n, lam, M, seed }) {
    const u = root.HW4 ? root.HW4.rng(seed) : require("../hw4/sim.js").rng(seed);
    const U = () => (u() + 0.5) / 4294967296, k = lam.length;
    const out = Array.from({ length: k }, () => new Int32Array(M));
    const p = lam.map((l) => l / n);
    const cum = []; p.reduce((a, b, i) => (cum[i] = a + b), 0);
    const direct = n <= 2000;
    for (let m = 0; m < M; m++) {
      if (direct) {
        for (let t = 0; t < n; t++) {
          const v = U();
          if (v >= cum[k - 1]) continue;              // the "nothing" cell
          let i = 0; while (v >= cum[i]) i++;
          out[i][m]++;
        }
      } else {
        let left = n, rest = 1;
        for (let i = 0; i < k; i++) { const c = binom(U, left, p[i] / rest); out[i][m] = c; left -= c; rest -= p[i]; }
      }
    }
    return { n, lam, M, out, direct };
  }

  const API = { multiPmf, poisPmf, prodPois, tvJoint, tvMarginal, sample };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.HW11M = API;
})(typeof window !== "undefined" ? window : globalThis);
