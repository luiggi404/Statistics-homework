// HW10 — least-squares line vs parabola, R² and its relation to Pearson's r. Computation only, no DOM.
// Also runs under Node (module.exports).
(function (root) {
  "use strict";
  const HW4 = root.HW4 || (typeof require !== "undefined" ? require("../hw4/sim.js") : null);
  const S = root.HW10S || (typeof require !== "undefined" ? require("./spec.js") : null);

  // ---------- floating point ----------
  // Centred sums S_ab = Σ(a − ā)(b − b̄), two-pass with the usual correction term.
  function centred(cols) {
    const n = cols[0].length, k = cols.length, m = cols.map((c) => c.reduce((s, v) => s + v, 0) / n);
    const Sm = Array.from({ length: k }, () => new Array(k).fill(0)), corr = new Array(k).fill(0);
    for (let i = 0; i < n; i++) {
      const d = cols.map((c, j) => c[i] - m[j]);
      for (let a = 0; a < k; a++) { corr[a] += d[a]; for (let b = a; b < k; b++) Sm[a][b] += d[a] * d[b]; }
    }
    for (let a = 0; a < k; a++) for (let b = a; b < k; b++) { Sm[a][b] -= (corr[a] * corr[b]) / n; Sm[b][a] = Sm[a][b]; }
    return { m, S: Sm };
  }
  const distinct = (x) => new Set(x.map((v) => +v)).size;

  // Fit y = a + b x and y = a + b x + c x². The parabola is computed in the centred variable u = x − x̄
  // (much better conditioned than raw powers) and converted back to coefficients of 1, x, x².
  function fit(x, y) {
    const n = x.length, z = x.map((v) => v * v);
    const C3 = centred([x, y, z]), [mx, my, mz] = C3.m, Sx = C3.S;
    const Sxx = Sx[0][0], Syy = Sx[1][1], Szz = Sx[2][2], Sxy = Sx[0][1], Sxz = Sx[0][2], Syz = Sx[1][2];
    const out = { n, mx, my, Sxx, Syy, Szz, Sxy, Sxz, Syz, nd: distinct(x) };
    out.r = Sxy / Math.sqrt(Sxx * Syy);
    out.rxz = Sxz / Math.sqrt(Sxx * Szz);
    out.ryz = Syz / Math.sqrt(Syy * Szz);
    // ---- line ----
    const b1 = Sxy / Sxx, a1 = my - b1 * mx;
    const lin = { a: a1, b: b1, yhat: x.map((v) => a1 + b1 * v) };
    lin.e = y.map((v, i) => v - lin.yhat[i]);
    // ---- parabola in u = x − x̄, w = u² ----
    const u = x.map((v) => v - mx), w = u.map((v) => v * v);
    const C2 = centred([u, w, y]), T = C2.S, mw = C2.m[1];
    const Suu = T[0][0], Sww = T[1][1], Suw = T[0][1], Suy = T[0][2], Swy = T[1][2];
    const D = Suu * Sww - Suw * Suw;
    const quad = { ok: out.nd >= 3 && D > 1e-12 * Suu * Sww };
    if (quad.ok) {
      const be = (Sww * Suy - Suw * Swy) / D, ce = (Suu * Swy - Suw * Suy) / D, al = my - ce * mw; // ŷ = α + β u + γ u²
      quad.c = ce; quad.b = be - 2 * mx * ce; quad.a = al - be * mx + ce * mx * mx;
      quad.vertex = -quad.b / (2 * quad.c);
      quad.yhat = u.map((v) => al + be * v + ce * v * v);
      quad.e = y.map((v, i) => v - quad.yhat[i]);
    }
    for (const [M, p] of [[lin, 1], [quad, 2]]) {
      if (!M.yhat) continue;
      let sse = 0, ssr = 0, se = 0;
      for (let i = 0; i < n; i++) { sse += M.e[i] ** 2; ssr += (M.yhat[i] - my) ** 2; se += M.e[i]; }
      M.SSE = sse; M.SSR = ssr; M.SST = Syy; M.sumE = se; M.p = p;
      M.R2 = 1 - sse / Syy;                                // definition 1
      M.R2b = ssr / Syy;                                   // definition 2 (needs SST = SSR + SSE)
      M.ryh = S.pearson(y, M.yhat);                        // definition 3: r(y, ŷ)
      M.R2adj = n - p - 1 > 0 ? 1 - (sse / (n - p - 1)) / (Syy / (n - 1)) : NaN;
      M.sumEx = M.e.reduce((s, e, i) => s + e * x[i], 0);
      M.sumEz = M.e.reduce((s, e, i) => s + e * z[i], 0);
    }
    out.lin = lin; out.quad = quad;
    if (quad.ok) {
      // R² of the parabola from the three pairwise correlations, and the partial correlation of y and x² given x
      const r = out.r, ryz = out.ryz, rxz = out.rxz;
      out.R2formula = (r * r + ryz * ryz - 2 * r * ryz * rxz) / (1 - rxz * rxz);
      out.partial = (ryz - r * rxz) / Math.sqrt((1 - r * r) * (1 - rxz * rxz));
      out.R2decomp = r * r + (1 - r * r) * out.partial ** 2;
      out.gain = quad.R2 - lin.R2;
      out.F = n > 3 ? (lin.SSE - quad.SSE) / (quad.SSE / (n - 3)) : NaN;
      out.Fp = n > 3 ? S.fSf1(out.F, n - 3) : NaN;
      out.Ip = 1 - out.Fp;
      out.reverse = reverseR2(y, x);                       // parabola of x on y: not the same R²
    }
    return out;
  }
  // R² of the parabola x = a + b y + c y² (roles swapped)
  function reverseR2(y, x) {
    const u = y.map((v) => v - y.reduce((s, t) => s + t, 0) / y.length), w = u.map((v) => v * v);
    const C = centred([u, w, x]).S;
    const D = C[0][0] * C[1][1] - C[0][1] ** 2;
    if (!(D > 1e-12 * C[0][0] * C[1][1])) return { lin: NaN, quad: NaN };
    const b = (C[1][1] * C[0][2] - C[0][1] * C[1][2]) / D, c = (C[0][0] * C[1][2] - C[0][1] * C[0][2]) / D;
    return { lin: (C[0][2] ** 2) / (C[0][0] * C[2][2]), quad: (b * C[0][2] + c * C[1][2]) / C[2][2] };
  }

  // ---------- exact rational arithmetic ----------
  const babs = (a) => (a < 0n ? -a : a);
  const gcd = (a, b) => { a = babs(a); b = babs(b); while (b) [a, b] = [b, a % b]; return a; };
  function frac(n, d) {
    if (d === 0n) return null;
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d) || 1n;
    return { n: n / g, d: d / g };
  }
  const feq = (a, b) => !!a && !!b && a.n === b.n && a.d === b.d;
  function fnum(f) {
    if (!f) return NaN;
    const ln = babs(f.n).toString().length, ld = f.d.toString().length, k = 20 - (ln - ld);
    const q = k >= 0 ? (f.n * 10n ** BigInt(k)) / f.d : f.n / (f.d * 10n ** BigInt(-k));
    return Number(q) / Math.pow(10, k);
  }
  function parseDec(s) {
    const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(String(s).trim());
    if (!m || (m[2] === "" && !m[3])) return null;
    const fr = m[3] || "";
    let scale = fr.length - (m[4] ? +m[4] : 0), I = BigInt((m[2] || "") + fr || "0");
    if (scale < 0) { I *= 10n ** BigInt(-scale); scale = 0; }
    return { I: m[1] === "-" ? -I : I, scale };
  }
  function toInts(vals) {
    const p = vals.map((v) => parseDec(v));
    if (p.some((q) => !q)) return null;
    const d = Math.max(...p.map((q) => q.scale));
    return p.map((q) => q.I * 10n ** BigInt(d - q.scale));
  }
  // Every quantity below is invariant under rescaling x and y, so the data can be replaced by the integers
  // X_i = 10^dx x_i, Y_i = 10^dy y_i, Z_i = X_i². With K_ab = nΣAB − ΣAΣB (= n² × covariance):
  //   r² = K_xy² / (K_xx K_yy),  D = K_xx K_zz − K_xz²,  B = K_zz K_xy − K_xz K_zy,  C = K_xx K_zy − K_xz K_xy
  //   (b, c) = (B, C)/D in integer units, and the centred residual times nD is the integer
  //   E_i = D(nY_i − ΣY) − B(nX_i − ΣX) − C(nZ_i − ΣZ).
  function exact(xs, ys) {
    const X = toInts(xs), Y = toInts(ys);
    if (!X || !Y) return null;
    const N = X.length, n = BigInt(N), Z = X.map((v) => v * v);
    let sX = 0n, sY = 0n, sZ = 0n, sXX = 0n, sYY = 0n, sZZ = 0n, sXY = 0n, sXZ = 0n, sZY = 0n;
    for (let i = 0; i < N; i++) {
      const a = X[i], b = Y[i], c = Z[i];
      sX += a; sY += b; sZ += c; sXX += a * a; sYY += b * b; sZZ += c * c; sXY += a * b; sXZ += a * c; sZY += c * b;
    }
    const K = (sab, sa, sb) => n * sab - sa * sb;
    const Kxx = K(sXX, sX, sX), Kyy = K(sYY, sY, sY), Kzz = K(sZZ, sZ, sZ), Kxy = K(sXY, sX, sY), Kxz = K(sXZ, sX, sZ), Kzy = K(sZY, sZ, sY);
    const out = { Kxx, Kyy, Kxy, Kxz, Kzz, Kzy };
    if (Kxx === 0n || Kyy === 0n) return out;
    out.r2 = frac(Kxy * Kxy, Kxx * Kyy);
    // the line: R² = SSR/SST = b·S_xy / S_yy = K_xy² / (K_xx K_yy)
    out.R2lin = frac(Kxy * Kxy * 1n, Kxx * Kyy);
    const D = Kxx * Kzz - Kxz * Kxz;
    out.D = D;
    if (D === 0n) { out.rankDeficient = true; return out; }
    const B = Kzz * Kxy - Kxz * Kzy, C = Kxx * Kzy - Kxz * Kxy;
    out.c0 = C === 0n;
    // (1) R² = SSR/SST from the normal equations
    out.R2ssr = frac(B * Kxy + C * Kzy, D * Kyy);
    // (2) R² = 1 − SSE/SST from the residuals themselves
    let SE = 0n, SF = 0n, sE = 0n, sEX = 0n, sEZ = 0n;
    for (let i = 0; i < N; i++) {
      const cx = n * X[i] - sX, cy = n * Y[i] - sY, cz = n * Z[i] - sZ;
      const F = B * cx + C * cz, E = D * cy - F;
      SE += E * E; SF += F * F; sE += E; sEX += E * X[i]; sEZ += E * Z[i];
    }
    const SST = n * Kyy * D * D;                       // Σ(nD(y_i − ȳ))²
    out.R2res = frac(SST - SE, SST);
    out.pythagoras = SE + SF === SST;                   // SSE + SSR = SST, exactly
    out.normal = sE === 0n && sEX === 0n && sEZ === 0n; // Σe = Σe·x = Σe·x² = 0
    // (3) r(y, ŷ)² with ŷ − ȳ ∝ B(X − X̄) + C(Z − Z̄)
    const cov = B * Kxy + C * Kzy, vh = B * B * Kxx + 2n * B * C * Kxz + C * C * Kzz;
    out.ryh2 = vh === 0n ? null : frac(cov * cov, Kyy * vh);
    // (4) from pairwise correlations: (r_yx² + r_yz² − 2 r_yx r_yz r_xz)/(1 − r_xz²)
    out.R2corr = frac(Kxy * Kxy * Kzz + Kzy * Kzy * Kxx - 2n * Kxy * Kzy * Kxz, Kyy * D);
    // (5) r² + (1 − r²)·(partial correlation)², with partial² = C² / ((K_xx K_yy − K_xy²) D)
    const P2n = C * C, P2d = (Kxx * Kyy - Kxy * Kxy) * D;
    out.partial2 = P2d === 0n ? null : frac(P2n, P2d);
    out.R2dec = P2d === 0n ? out.R2lin : frac(Kxy * Kxy * P2d + (Kxx * Kyy - Kxy * Kxy) * P2n, Kxx * Kyy * P2d);
    out.allEqual = [out.R2res, out.ryh2, out.R2corr, out.R2dec].every((q) => feq(q, out.R2ssr));
    out.equalsR2lin = feq(out.R2ssr, out.R2lin);
    out.gain = frac(out.R2ssr.n * out.R2lin.d - out.R2lin.n * out.R2ssr.d, out.R2ssr.d * out.R2lin.d);
    return out;
  }

  // ---------- Monte Carlo: how much does x² add when the truth is (or is not) a line? ----------
  // Fixed design x_i equally spaced on [0, 10], y_i = 2 + 1.5 x_i + c x_i² + σ ε_i, ε_i ~ N(0, 1).
  // Under c = 0 and normal errors, G = (R²_quad − R²_lin)/(1 − R²_lin) = (SSE_lin − SSE_quad)/SSE_lin ~ Beta(1/2, (n − 3)/2).
  function monteCarlo({ n, c, sigma, M, seed }) {
    const u = HW4.rng(seed), U = () => (u() + 0.5) / 4294967296;
    let spare = null;
    const N = () => { if (spare !== null) { const s = spare; spare = null; return s; } const r = Math.sqrt(-2 * Math.log(U())), t = 2 * Math.PI * U(); spare = r * Math.sin(t); return r * Math.cos(t); };
    const x = Array.from({ length: n }, (_, i) => (10 * i) / (n - 1));
    const G = new Float64Array(M), Rl = new Float64Array(M), Rq = new Float64Array(M), Al = new Float64Array(M), Aq = new Float64Array(M), r2 = new Float64Array(M), ryh = new Float64Array(M);
    let rej = 0, maxDiff = 0;
    let keep = null;
    for (let m = 0; m < M; m++) {
      const y = x.map((v) => 2 + 1.5 * v + c * v * v + sigma * N());
      const f = fit(x, y);
      G[m] = (f.lin.SSE - f.quad.SSE) / f.lin.SSE;
      Rl[m] = f.lin.R2; Rq[m] = f.quad.R2; Al[m] = f.lin.R2adj; Aq[m] = f.quad.R2adj; r2[m] = f.r * f.r; ryh[m] = f.quad.ryh ** 2;
      maxDiff = Math.max(maxDiff, Math.abs(ryh[m] - Rq[m]), Math.abs(r2[m] - Rl[m]));
      if (f.Fp < 0.05) rej++;
      if (m === 0) keep = { x, y, f };
    }
    return { n, c, sigma, M, G, Rl, Rq, Al, Aq, r2, ryh, rej: rej / M, maxDiff, keep };
  }

  const API = { fit, exact, frac, fnum, feq, parseDec, monteCarlo, reverseR2, distinct };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.HW10Q = API;
})(typeof window !== "undefined" ? window : globalThis);
