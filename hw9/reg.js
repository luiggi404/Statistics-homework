// HW9 — correlation and regression: computation only, no DOM. Also runs under Node (module.exports).
(function (root) {
  "use strict";
  const HW4 = root.HW4 || (typeof require !== "undefined" ? require("../hw4/sim.js") : null);
  const HW7 = root.HW7 || (typeof require !== "undefined" ? require("../hw7/indep.js") : null);

  // ---------- random numbers ----------
  function gen(seed) {
    const u = HW4.rng(seed);
    const U = () => (u() + 0.5) / 4294967296;            // in (0, 1)
    let spare = null;
    const N = () => {                                     // Box–Muller, polar-free form
      if (spare !== null) { const s = spare; spare = null; return s; }
      const r = Math.sqrt(-2 * Math.log(U())), t = 2 * Math.PI * U();
      spare = r * Math.sin(t); return r * Math.cos(t);
    };
    return { U, N };
  }
  const round = (v, d) => { const k = Math.pow(10, d); return Math.round(v * k) / k; };

  // ---------- descriptive statistics, two-pass with a correction term ----------
  // S_xx = Σ(x−x̄)², S_yy = Σ(y−ȳ)², S_xy = Σ(x−x̄)(y−ȳ). The correction removes the error
  // left by rounding the means (Σ(x − x̄) is not exactly 0 in floating point).
  function stats(x, y) {
    const n = x.length;
    let mx = 0, my = 0;
    for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; }
    mx /= n; my /= n;
    let sxx = 0, syy = 0, sxy = 0, cx = 0, cy = 0;
    for (let i = 0; i < n; i++) {
      const dx = x[i] - mx, dy = y[i] - my;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy; cx += dx; cy += dy;
    }
    sxx -= (cx * cx) / n; syy -= (cy * cy) / n; sxy -= (cx * cy) / n;
    const out = { n, mx, my, sxx, syy, sxy, degX: !(sxx > 0), degY: !(syy > 0) };
    out.varx = sxx / n; out.vary = syy / n; out.cov = sxy / n;           // descriptive (divide by n)
    out.sx = Math.sqrt(out.varx); out.sy = Math.sqrt(out.vary);
    out.r = out.degX || out.degY ? NaN : sxy / (Math.sqrt(sxx) * Math.sqrt(syy));
    out.byx = out.degX ? NaN : sxy / sxx; out.ayx = my - out.byx * mx;     // y = a + b x
    out.bxy = out.degY ? NaN : sxy / syy; out.axy = mx - out.bxy * my;     // x = a' + b' y
    out.prod = out.byx * out.bxy;
    out.geo = Math.sign(out.byx) * Math.sqrt(out.prod);                   // signed geometric mean
    out.diff = Math.abs(out.r - out.geo);
    if (!out.degX) {
      let sse = 0, se = 0, sxe = 0;
      const e = new Array(n);
      for (let i = 0; i < n; i++) { e[i] = y[i] - out.ayx - out.byx * x[i]; sse += e[i] * e[i]; se += e[i]; sxe += x[i] * e[i]; }
      out.e = e; out.sse = sse; out.sumE = se; out.sumXE = sxe;
      out.ssr = out.byx * sxy; out.sst = syy;
      out.R2 = syy > 0 ? 1 - sse / syy : NaN;
    }
    // acute angle between the two lines in the (x, y) plane
    if (!out.degX && !out.degY) {
      const m1 = out.byx, m2 = out.bxy === 0 ? Infinity : 1 / out.bxy;
      out.angle = !Number.isFinite(m2) ? Math.abs(Math.PI / 2 - Math.atan(Math.abs(m1))) : Math.atan(Math.abs((m2 - m1) / (1 + m1 * m2)));
      if (1 + m1 * m2 < 0) out.angle = Math.PI - out.angle; // keep it acute
      out.angle = Math.min(out.angle, Math.PI - out.angle);
    }
    return out;
  }

  // ---------- exact rational arithmetic on decimal data ----------
  const babs = (a) => (a < 0n ? -a : a);
  const gcd = (a, b) => { a = babs(a); b = babs(b); while (b) { [a, b] = [b, a % b]; } return a; };
  const pow10 = (k) => 10n ** BigInt(k);
  function frac(n, d) {
    if (d === 0n) return null;
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d) || 1n;
    return { n: n / g, d: d / g };
  }
  const fmul = (a, b) => frac(a.n * b.n, a.d * b.d);
  const feq = (a, b) => a && b && a.n === b.n && a.d === b.d;
  function fnum(f) {                       // to a double, even when n and d have hundreds of digits
    if (!f) return NaN;
    const ln = babs(f.n).toString().length, ld = f.d.toString().length;
    const k = 20 - (ln - ld);
    const q = k >= 0 ? (f.n * pow10(k)) / f.d : f.n / (f.d * pow10(-k));
    return Number(q) / Math.pow(10, k);
  }
  function parseDec(s) {
    const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(String(s).trim());
    if (!m || (m[2] === "" && !m[3])) return null;
    const fr = m[3] || "";
    let scale = fr.length - (m[4] ? +m[4] : 0);
    let I = BigInt((m[2] || "") + fr || "0");
    if (scale < 0) { I *= pow10(-scale); scale = 0; }
    return { I: m[1] === "-" ? -I : I, scale };
  }
  function toInts(vals) {
    const p = vals.map((v) => parseDec(typeof v === "number" ? String(v) : v));
    if (p.some((q) => !q)) return null;
    const d = Math.max(...p.map((q) => q.scale));
    return { d, I: p.map((q) => q.I * pow10(d - q.scale)) };
  }
  // x_i = X_i / 10^dx, y_i = Y_i / 10^dy with integers X_i, Y_i. Then
  //   n·S_xx = nΣX² − (ΣX)²  (over 10^{2dx}),  n·S_xy = nΣXY − ΣXΣY  (over 10^{dx+dy}), …
  function exact(xv, yv) {
    const X = toInts(xv), Y = toInts(yv);
    if (!X || !Y) return null;
    const n = BigInt(xv.length);
    let sx = 0n, sy = 0n, sxx = 0n, syy = 0n, sxy = 0n;
    for (let i = 0; i < xv.length; i++) {
      const a = X.I[i], b = Y.I[i];
      sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b;
    }
    const Kxx = n * sxx - sx * sx, Kyy = n * syy - sy * sy, Kxy = n * sxy - sx * sy;
    const dx = X.d, dy = Y.d;
    const out = { dx, dy, Kxx, Kyy, Kxy, sign: Kxy > 0n ? 1 : Kxy < 0n ? -1 : 0 };
    out.mx = frac(sx, n * pow10(dx)); out.my = frac(sy, n * pow10(dy));
    out.cov = frac(Kxy, n * n * pow10(dx + dy));
    if (Kxx !== 0n) {
      out.byx = frac(Kxy * pow10(dx), Kxx * pow10(dy));
      out.ayx = frac(sy * Kxx - Kxy * sx, n * pow10(dy) * Kxx);
    }
    if (Kyy !== 0n) {
      out.bxy = frac(Kxy * pow10(dy), Kyy * pow10(dx));
      out.axy = frac(sx * Kyy - Kxy * sy, n * pow10(dx) * Kyy);
    }
    if (Kxx !== 0n && Kyy !== 0n) {
      out.prod = fmul(out.byx, out.bxy);
      out.r2 = frac(Kxy * Kxy, Kxx * Kyy);
      out.equal = feq(out.prod, out.r2);
      out.signsAgree = Math.sign(fnum(out.byx)) === Math.sign(fnum(out.bxy)) && Math.sign(fnum(out.byx)) === out.sign;
    }
    return out;
  }

  // ---------- least squares as an optimisation problem ----------
  const sse = (x, y, a, b) => { let s = 0; for (let i = 0; i < x.length; i++) { const e = y[i] - a - b * x[i]; s += e * e; } return s; };
  // Gradient descent on SSE(a, b) with fixed step 1/λmax of the (constant) Hessian.
  function gradientDescent(x, y, a0, b0, maxIt, tol) {
    const n = x.length;
    let Sx = 0, Sxx = 0, Sy = 0, Sxy = 0;
    for (let i = 0; i < n; i++) { Sx += x[i]; Sxx += x[i] * x[i]; Sy += y[i]; Sxy += x[i] * y[i]; }
    // H = 2 [[n, Σx], [Σx, Σx²]]
    const tr = 2 * (n + Sxx), det = 4 * (n * Sxx - Sx * Sx), disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    const lmax = tr / 2 + disc, lmin = det / lmax;
    const eta = 1 / lmax;
    const st = stats(x, y), as = st.ayx, bs = st.byx;
    const scale = Math.hypot(as, bs) || 1;
    let a = a0, b = b0, it = 0;
    const path = [[a, b]];
    let keep = 1;
    for (; it < maxIt; it++) {
      if (Math.hypot(a - as, b - bs) <= tol * scale) break;
      const ga = -2 * (Sy - n * a - b * Sx), gb = -2 * (Sxy - a * Sx - b * Sxx);
      a -= eta * ga; b -= eta * gb;
      if (it < 200 || it % keep === 0) path.push([a, b]);
      if (path.length > 4000) { keep *= 2; }
    }
    path.push([a, b]);
    return { path, it, converged: Math.hypot(a - as, b - bs) <= tol * scale, kappa: lmax / lmin, eta, lmax, lmin, a, b };
  }

  // ---------- many random datasets: is r = ±√(b_yx·b_xy) always? ----------
  function batch(M, seed) {
    const g = gen(seed);
    const rows = [];
    let maxAbs = 0, maxRel = 0, zero = 0, exactTried = 0, exactOk = 0, signOk = 0, cnt = 0;
    const logs = [];
    for (let k = 0; k < M; k++) {
      const n = 3 + Math.floor(g.U() * g.U() * 400);
      let rho = 2 * g.U() - 1;
      const kind = g.U();
      if (kind < 0.1) rho = (g.U() < 0.5 ? -1 : 1) * (1 - Math.pow(10, -2 - 8 * g.U()));   // nearly a line
      const sx = Math.pow(10, 6 * g.U() - 3), sy = Math.pow(10, 6 * g.U() - 3);
      const ox = (g.U() - 0.5) * Math.pow(10, 6 * g.U() - 1), oy = (g.U() - 0.5) * Math.pow(10, 6 * g.U() - 1);
      const integer = kind > 0.7;
      const x = [], y = [];
      for (let i = 0; i < n; i++) {
        const z1 = g.N(), z2 = g.N();
        let xi = ox + sx * z1, yi = oy + sy * (rho * z1 + Math.sqrt(1 - rho * rho) * z2);
        if (integer) { xi = Math.round(xi / sx * 20); yi = Math.round(yi / sy * 20); }
        x.push(xi); y.push(yi);
      }
      const s = stats(x, y);
      if (!Number.isFinite(s.r)) continue;
      cnt++;
      const d = Math.abs(s.r - s.geo), rel = d / Math.abs(s.r);
      if (Math.sign(s.byx) === Math.sign(s.bxy) && Math.sign(s.byx) === Math.sign(s.r)) signOk++;
      if (d === 0) zero++; else logs.push(Math.log10(d));
      if (d > maxAbs) maxAbs = d;
      if (rel > maxRel) maxRel = rel;
      if (integer && exactTried < 400) {
        exactTried++;
        const ex = exact(x, y);
        if (ex && ex.equal && ex.signsAgree) exactOk++;
      }
      if (rows.length < 12) rows.push({ n, r: s.r, byx: s.byx, bxy: s.bxy, geo: s.geo, d, integer });
    }
    return { M: cnt, maxAbs, maxRel, zero, logs, exactTried, exactOk, signOk, rows, eps: Number.EPSILON };
  }

  // ---------- independence vs uncorrelation ----------
  const PAIRS = {
    indep: { name: "Independent normals", rho: 0, indep: true, tau2: 1,
      gen: (g) => [g.N(), g.N()], desc: "X, Y ~ N(0, 1) drawn separately." },
    indepNN: { name: "Independent, non-normal", rho: 0, indep: true, tau2: 1,
      gen: (g) => [-Math.log(g.U()), g.U()], desc: "X ~ Exp(1) and Y ~ U(0, 1), drawn separately." },
    parab: { name: "Parabola Y = X² + noise", rho: 0, indep: false,
      tau2: (1 / 7 - 2 / 15 + 1 / 27 + 0.0025 / 3) / ((1 / 3) * (4 / 45 + 0.0025)),
      gen: (g) => { const x = 2 * g.U() - 1; return [x, x * x + 0.05 * g.N()]; },
      desc: "X ~ U(−1, 1), Y = X² + 0.05·ε. Y is almost a function of X, yet Cov(X, Y) = E[X³] = 0." },
    circle: { name: "Uniform on the unit circle", rho: 0, indep: false, tau2: 0.5,
      gen: (g) => { const t = 2 * Math.PI * g.U(); return [Math.cos(t), Math.sin(t)]; },
      desc: "(X, Y) = (cos Θ, sin Θ), Θ ~ U(0, 2π). X² + Y² = 1 always, yet Cov = E[sin 2Θ]/2 = 0." },
    sign: { name: "Y = S·X, random sign", rho: 0, indep: false, tau2: 3,
      gen: (g) => { const x = g.N(); return [x, g.U() < 0.5 ? x : -x]; },
      desc: "X ~ N(0, 1), S = ±1 with probability ½ independent of X, Y = S·X. Both marginals are N(0, 1), |Y| = |X|, Cov = E[S]E[X²] = 0." },
    corr: { name: "Correlated normals, ρ = 0.6", rho: 0.6, indep: false, tau2: (1 - 0.36) ** 2,
      gen: (g) => { const a = g.N(), b = g.N(); return [a, 0.6 * a + 0.8 * b]; },
      desc: "Bivariate normal with ρ = 0.6: dependent and correlated." },
  };

  function rankBins(v, k) {
    const idx = v.map((_, i) => i).sort((a, b) => v[a] - v[b]);
    const out = new Array(v.length);
    idx.forEach((i, r) => (out[i] = Math.min(k - 1, Math.floor((r * k) / v.length))));
    return out;
  }
  function chiQuantileTable(x, y, k = 4) {
    const bx = rankBins(x, k), by = rankBins(y, k);
    const O = Array.from({ length: k }, () => new Array(k).fill(0));
    for (let i = 0; i < x.length; i++) O[bx[i]][by[i]]++;
    const rowTot = O.map((r) => r.reduce((a, b) => a + b, 0)), colTot = O[0].map((_, j) => O.reduce((a, r) => a + r[j], 0));
    const t = { O, rowTot, colTot, n: x.length, r: k, c: k };
    return { O, ...HW7.chiSquare(t) };
  }
  // Fisher's z test of ρ = 0 (exact null for normal data up to O(1/n²)): z = atanh(r)·√(n − 3)
  const fisherP = (r, n) => { const z = Math.atanh(r) * Math.sqrt(n - 3); return 2 * (1 - HW4.Phi(Math.abs(z))); };

  function simulatePairs(key, n, M, seed) {
    const P = PAIRS[key], g = gen(seed);
    const rs = new Float64Array(M);
    let rejR = 0, rejChi = 0, sample = null, sampleChi = null;
    for (let m = 0; m < M; m++) {
      const x = new Array(n), y = new Array(n);
      for (let i = 0; i < n; i++) { const p = P.gen(g); x[i] = p[0]; y[i] = p[1]; }
      const s = stats(x, y);
      rs[m] = s.r;
      if (fisherP(s.r, n) < 0.05) rejR++;
      const c = chiQuantileTable(x, y);
      if (c.p < 0.05) rejChi++;
      if (m === 0) { sample = { x, y, s }; sampleChi = c; }
    }
    let mr = 0; for (const v of rs) mr += v; mr /= M;
    let vr = 0; for (const v of rs) vr += (v - mr) ** 2; vr /= M - 1;
    return { P, n, M, rs, meanR: mr, varR: vr, rejR: rejR / M, rejChi: rejChi / M, sample, sampleChi };
  }

  // Exact null density of r for an independent bivariate-normal sample of size n.
  function rNullPdf(r, n) {
    if (Math.abs(r) >= 1) return 0;
    const lB = HW7.lgamma(0.5) + HW7.lgamma((n - 2) / 2) - HW7.lgamma((n - 1) / 2);
    return Math.exp(((n - 4) / 2) * Math.log(1 - r * r) - lB);
  }

  // ---------- descriptive version: a joint frequency table that factorises ----------
  // n_ij = r_i · c_j  ⇒  f_ij = f_i· f_·j exactly ⇒ s_xy = 0 exactly.
  function factorisedTable(xv, yv, rc, cc) {
    const O = rc.map((a) => cc.map((b) => a * b));
    const xs = [], ys = [];
    O.forEach((row, i) => row.forEach((c, j) => { for (let k = 0; k < c; k++) { xs.push(xv[i]); ys.push(yv[j]); } }));
    return { O, n: xs.length, exact: exact(xs, ys), st: stats(xs, ys) };
  }

  const API = { gen, round, stats, exact, frac, fnum, parseDec, sse, gradientDescent, batch, PAIRS,
    chiQuantileTable, fisherP, simulatePairs, rNullPdf, factorisedTable };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.HW9 = API;
})(typeof window !== "undefined" ? window : globalThis);
