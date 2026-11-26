// HW8 — Bayes' theorem and Bayesian updating: the math behind the widgets.
// Pure computation, no DOM: also runs under Node for testing (module.exports).
(function (root) {
  "use strict";
  const C = root.HW8C || (typeof require !== "undefined" ? require("./conv.js") : null);
  const { lgamma } = C;

  // ---------- discrete Bayes: does an IDS alert mean an attack? ----------
  // prior π = P(attack), sensitivity = P(alert | attack), fpr = P(alert | benign).
  // k alerts from k detectors that are independent given the true state.
  function alertPosterior(prior, sens, fpr, k = 1) {
    const la = Math.pow(sens, k), lb = Math.pow(fpr, k);     // likelihoods of "k alerts"
    const ev = prior * la + (1 - prior) * lb;                // evidence P(k alerts)
    const post = (prior * la) / ev;
    return { post, ev, lr: la / lb, priorOdds: prior / (1 - prior), postOdds: post / (1 - post) };
  }

  // ---------- Beta distribution ----------
  const lbeta = (a, b) => lgamma(a) + lgamma(b) - lgamma(a + b);
  function betaPdf(x, a, b) {
    if (x <= 0 || x >= 1) {
      if ((x === 0 && a === 1) || (x === 1 && b === 1)) return Math.exp(-lbeta(a, b));
      return (x === 0 && a < 1) || (x === 1 && b < 1) ? Infinity : 0;
    }
    return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log1p(-x) - lbeta(a, b));
  }
  // Regularized incomplete beta I_x(a, b): Lentz continued fraction (Numerical Recipes betacf).
  function betacf(x, a, b) {
    const FPMIN = 1e-300, EPS = 1e-15;
    let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - (qab * x) / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d; let h = d;
    for (let m = 1; m <= 500; m++) {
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
  function betaQuantile(p, a, b) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (betaCdf(m, a, b) < p) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }

  // Beta(a, b) prior + k successes in n Bernoulli trials → Beta(a + k, b + n − k).
  function betaBinomial(a, b, k, n) {
    const A = a + k, B = b + n - k;
    const priorMean = a / (a + b), mle = n ? k / n : NaN, w = (a + b) / (a + b + n);
    return {
      A, B, mean: A / (A + B), mode: A > 1 && B > 1 ? (A - 1) / (A + B - 2) : NaN,
      sd: Math.sqrt((A * B) / ((A + B) ** 2 * (A + B + 1))),
      lo: betaQuantile(0.025, A, B), hi: betaQuantile(0.975, A, B),
      priorMean, mle, w,                                  // mean = w·priorMean + (1 − w)·mle
      tail: (t) => 1 - betaCdf(t, A, B),                  // P(θ > t | data)
    };
  }
  // Frequentist companions for the same data: Wald and Wilson 95% intervals.
  function waldCI(k, n) { const p = k / n, h = 1.959963984540054 * Math.sqrt((p * (1 - p)) / n); return [Math.max(0, p - h), Math.min(1, p + h)]; }
  function wilsonCI(k, n) {
    const z = 1.959963984540054, p = k / n, d = 1 + (z * z) / n, c = (p + (z * z) / (2 * n)) / d;
    const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
    return [Math.max(0, c - h), Math.min(1, c + h)];
  }

  const PRIORS = {
    flat:   { name: "Uniform Beta(1, 1)", a: 1, b: 1, why: "every θ equally plausible: one success and one failure of pseudo-data" },
    jeff:   { name: "Jeffreys Beta(½, ½)", a: 0.5, b: 0.5, why: "invariant under reparametrisation; weight one pseudo-observation in total" },
    expert: { name: "Informed Beta(4, 36)", a: 4, b: 36, why: "past campaigns: mean 10%, worth 40 pseudo-observations" },
    wrong:  { name: "Confident & wrong Beta(90, 10)", a: 90, b: 10, why: "mean 90%, worth 100 pseudo-observations, far from the truth" },
  };

  const API = { alertPosterior, lbeta, betaPdf, betaCdf, betaQuantile, betaBinomial, waldCI, wilsonCI, PRIORS };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.HW8B = API;
})(typeof window !== "undefined" ? window : globalThis);
