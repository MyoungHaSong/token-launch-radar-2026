// KILN model 1/6: the arithmetic every term shares. Classic scripts with no imports: the page loads them
// with <script> and main.ts runs the very same files, so the board and the page compute one model.
(function (K) {
  'use strict';
  const S = (K.stats = {});

  /** mulberry32: a seeded generator, so the bootstrap gives the same ranges on every run. */
  S.rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  S.clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  S.mean = (xs) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
  S.sigmoid = (z) => 1 / (1 + Math.exp(-z));
  S.dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  S.quantile = (xs, q) => {
    const s = xs.slice().sort((a, b) => a - b);
    const at = (s.length - 1) * q;
    const lo = Math.floor(at);
    return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (at - lo);
  };
  S.median = (xs) => S.quantile(xs, 0.5);

  /** Solve A x = b (small, square) by Gauss-Jordan elimination with partial pivoting. */
  S.solve = (A, b) => {
    const n = b.length;
    const M = A.map((row, i) => row.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        const f = r === c ? 0 : M[r][c] / (M[c][c] || 1e-12);
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((row, i) => row[n] / (row[i] || 1e-12));
  };

  /** The normal equations of weighted least squares, with a ridge on every slope (never the intercept). */
  function normal(X, y, w, ridge) {
    const p = X[0].length;
    const A = Array.from({ length: p }, () => new Array(p).fill(0));
    const b = new Array(p).fill(0);
    X.forEach((x, i) => {
      for (let j = 0; j < p; j++) {
        b[j] += w[i] * x[j] * y[i];
        for (let k = 0; k < p; k++) A[j][k] += w[i] * x[j] * x[k];
      }
    });
    for (let j = 1; j < p; j++) A[j][j] += ridge;
    return S.solve(A, b);
  }

  /** Huber regression by iteratively reweighted least squares: one outlier cap cannot bend the curve. */
  S.huber = (X, y, ridge) => {
    let beta = normal(X, y, y.map(() => 1), ridge);
    for (let it = 0; it < 30; it++) {
      const r = y.map((v, i) => v - S.dot(X[i], beta));
      const cut = (1.345 * S.median(r.map(Math.abs))) / 0.6745 || 1;
      const next = normal(X, y, r.map((v) => Math.min(1, cut / Math.abs(v))), ridge);
      const moved = Math.max(...next.map((v, i) => Math.abs(v - beta[i])));
      beta = next;
      if (moved < 1e-9) break;
    }
    return beta;
  };

  /** Logistic regression by Newton steps, with a ridge on the slopes. */
  S.logistic = (X, y, ridge) => {
    const p = X[0].length;
    let beta = new Array(p).fill(0);
    for (let it = 0; it < 40; it++) {
      const A = Array.from({ length: p }, () => new Array(p).fill(0));
      const g = new Array(p).fill(0);
      X.forEach((x, i) => {
        const m = S.sigmoid(S.dot(x, beta));
        const w = Math.max(m * (1 - m), 1e-9);
        for (let j = 0; j < p; j++) {
          g[j] += x[j] * (y[i] - m);
          for (let k = 0; k < p; k++) A[j][k] += w * x[j] * x[k];
        }
      });
      for (let j = 1; j < p; j++) (A[j][j] += ridge), (g[j] -= ridge * beta[j]);
      const step = S.solve(A, g);
      beta = beta.map((v, i) => v + step[i]);
      if (Math.max(...step.map(Math.abs)) < 1e-10) break;
    }
    return beta;
  };

  /** Brier: mean squared gap between a probability and what happened. AUC: P(positive outranks negative). */
  S.brier = (p, y) => S.mean(p.map((v, i) => (v - y[i]) ** 2));
  S.auc = (p, y) => {
    const neg = p.filter((_, i) => !y[i]);
    let hits = 0;
    let pos = 0;
    p.forEach((v, i) => y[i] && (pos++, neg.forEach((n) => (hits += v > n ? 1 : v === n ? 0.5 : 0))));
    return pos && neg.length ? hits / (pos * neg.length) : 0.5;
  };
  /** k folds by a fixed stride: the same split on every run and in every browser. */
  S.folds = (n, k) => Array.from({ length: n }, (_, i) => (i * 7) % k);
})(globalThis.KILN || (globalThis.KILN = {}));
