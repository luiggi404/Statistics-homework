// HW11 — Markov and Chebyshev: exact tails of a few laws, the bounds, and samplers. Pure computation (Node: module.exports).
(function (root) {
  "use strict";
  const S = root.HW10S || (typeof require !== "undefined" ? require("../hw10/spec.js") : null);
  const Phi = (x) => 1 - S.normSf(x);
  const lf = (k) => S.lgamma(k + 1);
  const poisCdf = (k, l) => { if (k < 0) return 0; let s = 0; for (let j = 0; j <= Math.floor(k); j++) s += Math.exp(j * Math.log(l) - l - lf(j)); return Math.min(1, s); };

  // Each law: mean mu, variance v, second moment m2, ge(a) = P(X ≥ a), le(a) = P(X ≤ a), sampler, optional Chernoff bound for P(X ≥ a)
  const L = {
    exp: { name: "Exponential(1)", nonneg: true, mu: 1, v: 1, m2: 2, discrete: false,
      ge: (a) => (a <= 0 ? 1 : Math.exp(-a)), le: (a) => (a < 0 ? 0 : -Math.expm1(-a)),
      draw: (U) => -Math.log(U()), chernoff: (a) => (a <= 1 ? 1 : a * Math.exp(1 - a)), chernoffF: "a·e^(1−a)" },
    unif: { name: "Uniform(0, 1)", nonneg: true, mu: 0.5, v: 1 / 12, m2: 1 / 3, discrete: false,
      ge: (a) => Math.min(1, Math.max(0, 1 - a)), le: (a) => Math.min(1, Math.max(0, a)), draw: (U) => U() },
    pois: { name: "Poisson(3)", nonneg: true, mu: 3, v: 3, m2: 12, discrete: true,
      ge: (a) => 1 - poisCdf(Math.ceil(a) - 1, 3), le: (a) => poisCdf(Math.floor(a), 3),
      draw: (U) => { const v = U(); let k = 0, p = Math.exp(-3), c = p; while (v > c) { k++; p *= 3 / k; c += p; } return k; },
      chernoff: (a) => (a <= 3 ? 1 : Math.exp(-3) * Math.pow((3 * Math.E) / a, a)), chernoffF: "e^(−λ)(eλ/a)^a" },
    pareto: { name: "Pareto(α = 3, xₘ = 1)", nonneg: true, mu: 1.5, v: 0.75, m2: 3, discrete: false,
      ge: (a) => (a <= 1 ? 1 : Math.pow(a, -3)), le: (a) => (a < 1 ? 0 : 1 - Math.pow(a, -3)), draw: (U) => Math.pow(U(), -1 / 3) },
    norm: { name: "Normal(0, 1)", nonneg: false, absMean: Math.sqrt(2 / Math.PI), mu: 0, v: 1, m2: 1, discrete: false,
      ge: (a) => S.normSf(a), le: (a) => Phi(a), draw: (U, N) => N(), chernoff: (a) => (a <= 0 ? 1 : Math.exp(-a * a / 2)), chernoffF: "e^(−a²/2)" },
    two: { name: "Two-point {0, 4}, mean 1 (Markov's extremal law)", nonneg: true, mu: 1, v: 3, m2: 4, discrete: true,
      ge: (a) => (a <= 0 ? 1 : a <= 4 ? 0.25 : 0), le: (a) => (a < 0 ? 0 : a < 4 ? 0.75 : 1), draw: (U) => (U() < 0.25 ? 4 : 0) },
    three: { name: "Three-point {−2, 0, 2} (Chebyshev's extremal law at k = 2)", nonneg: false, absMean: 0.5, mu: 0, v: 1, m2: 1, discrete: true,
      ge: (a) => (a <= -2 ? 1 : a <= 0 ? 0.875 : a <= 2 ? 0.125 : 0), le: (a) => (a < -2 ? 0 : a < 0 ? 0.125 : a < 2 ? 0.875 : 1),
      draw: (U) => { const v = U(); return v < 0.125 ? -2 : v < 0.25 ? 2 : 0; } },
  };
  // the exact two-sided deviation probability P(|X − μ| ≥ kσ)
  function dev(d, k) {
    const s = Math.sqrt(d.v), hi = d.mu + k * s, lo = d.mu - k * s;
    if (k <= 0) return 1;
    // P(X ≥ hi) + P(X ≤ lo); for discrete laws both use closed inequalities, which le/ge already do
    return Math.min(1, d.ge(hi) + d.le(lo));
  }
  // Cantelli (one-sided Chebyshev): P(X − μ ≥ kσ) ≤ 1/(1 + k²)
  const cantelli = (k) => 1 / (1 + k * k);

  const API = { L, dev, cantelli, Phi };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.HW11I = API;
})(typeof window !== "undefined" ? window : globalThis);
