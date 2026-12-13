// HW11 — Brownian motion, geometric Brownian motion and the Ornstein–Uhlenbeck process.
// Pure computation, no DOM: also runs under Node for testing (module.exports).
(function (root) {
  "use strict";
  const HW4 = root.HW4 || (typeof require !== "undefined" ? require("../hw4/sim.js") : null);
  const TWO32 = 4294967296;

  // Seeded uniform and standard normal (Box–Muller) on top of HW4's xoshiro128**
  function gen(seed) {
    const u = HW4.rng(seed), U = () => (u() + 0.5) / TWO32;
    let spare = null;
    const N = () => {
      if (spare !== null) { const s = spare; spare = null; return s; }
      const r = Math.sqrt(-2 * Math.log(U())), t = 2 * Math.PI * U();
      spare = r * Math.sin(t); return r * Math.cos(t);
    };
    return { U, N, R: () => (u() & 1 ? 1 : -1) };
  }

  // ---------- theory ----------
  const Z = { q05: -1.6448536269514722, q25: -0.6744897501960817, q50: 0, q75: 0.6744897501960817, q95: 1.6448536269514722 };
  const gbm = {
    mean: (p, t) => p.s0 * Math.exp(p.mu * t),
    var: (p, t) => p.s0 * p.s0 * Math.exp(2 * p.mu * t) * Math.expm1(p.sigma * p.sigma * t),
    q: (p, t, z) => p.s0 * Math.exp((p.mu - 0.5 * p.sigma * p.sigma) * t + p.sigma * Math.sqrt(t) * z),
    // density of S_t (lognormal)
    pdf: (p, t, s) => {
      if (s <= 0 || t <= 0) return 0;
      const m = Math.log(p.s0) + (p.mu - 0.5 * p.sigma * p.sigma) * t, v = p.sigma * p.sigma * t;
      return Math.exp(-((Math.log(s) - m) ** 2) / (2 * v)) / (s * Math.sqrt(2 * Math.PI * v));
    },
    // corr(ln S_t, ln S_{t+h}) = √(t/(t+h)): the log is a Brownian motion with drift
    corr: (p, t, h) => Math.sqrt(t / (t + h)),
  };
  const ou = {
    mean: (p, t) => p.m + (p.x0 - p.m) * Math.exp(-p.theta * t),
    var: (p, t) => (p.sigma * p.sigma * -Math.expm1(-2 * p.theta * t)) / (2 * p.theta),
    q: (p, t, z) => ou.mean(p, t) + Math.sqrt(ou.var(p, t)) * z,
    pdf: (p, t, x) => { const v = ou.var(p, t); return Math.exp(-((x - ou.mean(p, t)) ** 2) / (2 * v)) / Math.sqrt(2 * Math.PI * v); },
    // corr(X_t, X_{t+h}) = e^{−θh} √(Var X_t / Var X_{t+h})
    corr: (p, t, h) => Math.exp(-p.theta * h) * Math.sqrt(ou.var(p, t) / ou.var(p, t + h)),
  };

  // ---------- simulation ----------
  // Both processes are driven by the SAME Brownian increments ΔW (common random numbers), so that
  // path j of GBM and path j of OU feel exactly the same shocks and differ only by their drift structure.
  // noise "gauss": ΔW = √dt·Z;   noise "rw": ΔW = ±√dt, the random walk of HW4 (Donsker: → BM as dt → 0).
  // scheme "exact": GBM S_{t+dt} = S_t exp((μ − σ²/2)dt + σΔW);  OU X_{t+dt} = m + (X_t − m)e^{−θdt} + σ√((1 − e^{−2θdt})/(2θ))·ΔW/√dt
  // scheme "euler": S += μS dt + σS ΔW;  X += θ(m − X)dt + σΔW.
  // Values are stored at G + 1 equally spaced checkpoints for every path; the first `keep` paths are stored at every step.
  function simulate({ g, o, T, steps, M, seed, noise = "gauss", scheme = "exact", G = 100, keep = 12 }) {
    const R = gen(seed), dt = T / steps, sdt = Math.sqrt(dt);
    const every = Math.max(1, Math.round(steps / G)), Gn = Math.floor(steps / every);
    const S = new Float64Array(M * (Gn + 1)), X = new Float64Array(M * (Gn + 1)), W = new Float64Array(M * (Gn + 1));
    const tGrid = Array.from({ length: Gn + 1 }, (_, i) => i * every * dt);
    const pathsS = [], pathsX = [], pathsW = [];
    const aG = (g.mu - 0.5 * g.sigma * g.sigma) * dt;
    const eT = Math.exp(-o.theta * dt), sT = o.sigma * Math.sqrt(-Math.expm1(-2 * o.theta * dt) / (2 * o.theta));
    let ruin = 0;
    for (let j = 0; j < M; j++) {
      let s = g.s0, x = o.x0, w = 0, ls = Math.log(g.s0);
      const keepS = j < keep ? [s] : null, keepX = j < keep ? [x] : null, keepW = j < keep ? [0] : null;
      S[j * (Gn + 1)] = s; X[j * (Gn + 1)] = x; W[j * (Gn + 1)] = 0;
      for (let i = 1; i <= steps; i++) {
        const z = noise === "rw" ? R.R() : R.N(), dW = sdt * z;
        w += dW;
        if (scheme === "exact") {
          ls += aG + g.sigma * dW; s = Math.exp(ls);
          x = o.m + (x - o.m) * eT + sT * z;
        } else {
          s += g.mu * s * dt + g.sigma * s * dW;
          x += o.theta * (o.m - x) * dt + o.sigma * dW;
        }
        if (keepS) { keepS.push(s); keepX.push(x); keepW.push(w); }
        if (i % every === 0 && i / every <= Gn) { const c = j * (Gn + 1) + i / every; S[c] = s; X[c] = x; W[c] = w; }
      }
      if (s <= 0) ruin++;
      if (keepS) { pathsS.push(keepS); pathsX.push(keepX); pathsW.push(keepW); }
    }
    return { T, steps, dt, M, Gn, tGrid, S, X, W, pathsS, pathsX, pathsW, every, ruin, noise, scheme };
  }
  const column = (sim, arr, c) => Float64Array.from({ length: sim.M }, (_, j) => arr[j * (sim.Gn + 1) + c]);

  // ---------- strong error of Euler–Maruyama: E|Euler − exact| at T, same Brownian path ----------
  function strongError({ g, o, T, M, seed, stepsList }) {
    const R = gen(seed), fine = stepsList[stepsList.length - 1];
    const res = stepsList.map((n) => ({ n, eG: 0, eO: 0 }));
    for (let j = 0; j < M; j++) {
      const dz = new Float64Array(fine);
      for (let i = 0; i < fine; i++) dz[i] = R.N();
      for (const r of res) {
        const k = fine / r.n, dt = T / r.n;
        let s = g.s0, x = o.x0, xe = o.x0, w = 0;
        const eT = Math.exp(-o.theta * dt);
        let sumInt = 0;  // for the exact OU on the coarse grid we need ∫e^{−θ(T−u)}dW, computed on the fine grid
        for (let i = 0; i < r.n; i++) {
          let dW = 0;
          for (let q = 0; q < k; q++) dW += dz[i * k + q];
          dW *= Math.sqrt(T / fine);
          w += dW;
          s += g.mu * s * dt + g.sigma * s * dW;
          x += o.theta * (o.m - x) * dt + o.sigma * dW;
        }
        // exact values driven by the same fine Brownian path
        const sEx = g.s0 * Math.exp((g.mu - 0.5 * g.sigma * g.sigma) * T + g.sigma * w);
        const dtf = T / fine;
        for (let i = 0; i < fine; i++) sumInt += Math.exp(-o.theta * (T - (i + 0.5) * dtf)) * dz[i] * Math.sqrt(dtf);
        xe = o.m + (o.x0 - o.m) * Math.exp(-o.theta * T) + o.sigma * sumInt;
        r.eG += Math.abs(s - sEx) / M; r.eO += Math.abs(x - xe) / M;
      }
    }
    return res;
  }

  const API = { gen, Z, gbm, ou, simulate, column, strongError };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.HW11P = API;
})(typeof window !== "undefined" ? window : globalThis);
