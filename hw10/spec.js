// HW10 — special functions shared by the Poisson and regression pages: incomplete beta, Kolmogorov, histograms, ECDF.
// Pure computation, no DOM: also runs under Node for testing (module.exports). lgamma and gammaQ come from HW7.
(function (root) {
  "use strict";
  const HW7 = root.HW7 || (typeof require !== "undefined" ? require("../hw7/indep.js") : null);
  const { lgamma, gammaQ } = HW7;

  // ---------- Beta function and regularized incomplete beta I_x(a, b) (Lentz continued fraction) ----------
  const lbeta = (a, b) => lgamma(a) + lgamma(b) - lgamma(a + b);
  function betacf(x, a, b) {
    const FPMIN = 1e-300, EPS = 1e-15;
    const qab = a + b, qap = a + 1, qam = a - 1;
    let c = 1, d = 1 - (qab * x) / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d; let h = d;
    for (let m = 1; m <= 1000; m++) {
      const m2 = 2 * m;
      let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; h *= d * c;
      aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; const del = d * c; h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }
  function betaCdf(x, a, b) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(a * Math.log(x) + b * Math.log1p(-x) - lbeta(a, b));
    return x < (a + 1) / (a + b + 2) ? (bt * betacf(x, a, b)) / a : 1 - (bt * betacf(1 - x, b, a)) / b;
  }
  const betaPdf = (x, a, b) => (x <= 0 || x >= 1 ? 0 : Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log1p(-x) - lbeta(a, b)));
  // P(F(d1, d2) > f) for d1 = 1: = P(|t_{d2}| > √f) = I_{d2/(d2+f)}(d2/2, 1/2)
  const fSf1 = (f, d2) => (f <= 0 ? 1 : betaCdf(d2 / (d2 + f), d2 / 2, 0.5));

  // ---------- Kolmogorov–Smirnov ----------
  // D = sup |F_n − F| for a sample (sorted in place on a copy) and a continuous CDF F.
  function ksD(values, cdf) {
    const v = Float64Array.from(values).sort();
    const n = v.length;
    let D = 0, at = 0;
    for (let i = 0; i < n; i++) {
      const F = cdf(v[i]);
      const d = Math.max((i + 1) / n - F, F - i / n);
      if (d > D) { D = d; at = v[i]; }
    }
    return { D, at, n };
  }
  // Asymptotic p-value with Stephens' finite-n correction: P(D_n > d) ≈ Q_KS((√n + 0.12 + 0.11/√n) d)
  function ksP(D, n) {
    const s = Math.sqrt(n), l = (s + 0.12 + 0.11 / s) * D;
    if (l < 0.2) return 1;
    let q = 0;
    for (let j = 1; j <= 100; j++) {
      const t = 2 * (j % 2 ? 1 : -1) * Math.exp(-2 * j * j * l * l);
      q += t; if (Math.abs(t) < 1e-16) break;
    }
    return Math.max(0, Math.min(1, q));
  }

  // ---------- histograms ----------
  function hist(values, lo, hi, bins) {
    const counts = new Float64Array(bins), w = (hi - lo) / bins;
    let n = 0;
    for (const v of values) {
      n++;
      if (v < lo || v > hi) continue;
      counts[Math.min(bins - 1, Math.floor((v - lo) / w))]++;
    }
    const edges = Array.from({ length: bins + 1 }, (_, i) => lo + i * w);
    return { edges, counts: Array.from(counts), dens: Array.from(counts, (c) => c / (n * w)), n, w };
  }
  function meanVar(a) {
    let m = 0, s = 0, k = 0;
    for (const v of a) { k++; const d = v - m; m += d / k; s += d * (v - m); }   // Welford (HW5)
    return { n: k, mean: m, var: k > 1 ? s / (k - 1) : NaN };
  }
  function pearson(x, y) {
    const n = x.length; let mx = 0, my = 0;
    for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; }
    mx /= n; my /= n;
    let sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < n; i++) { const dx = x[i] - mx, dy = y[i] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    return sxy / Math.sqrt(sxx * syy);
  }
  // Standard normal upper tail (for two-sided z tests), via the complementary error function from gammaQ
  const normSf = (z) => (z >= 0 ? 0.5 * gammaQ(0.5, (z * z) / 2) : 1 - 0.5 * gammaQ(0.5, (z * z) / 2));

  const API = { lgamma, gammaQ, lbeta, betaCdf, betaPdf, fSf1, ksD, ksP, hist, meanVar, pearson, normSf };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.HW10S = API;
})(typeof window !== "undefined" ? window : globalThis);
