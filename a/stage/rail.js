// The rail: one long surface S(sigma, v). It starts as the exact folds of the logo, runs through
// Berlin, Utrecht and Paris, and ends in the folds of the logo again. The ribbon slides along it.
export const NV = 41;                       // points across the ribbon
export const U = 2 / 1151;                  // logo pixels -> world units (the mark is 2 units tall)
export const V = Float32Array.from({ length: NV }, (_, j) => -Math.cos(Math.PI * j / (NV - 1)));
export const X = { a: 0, berlin: 6.3, utrecht: 12.7, paris: 19.2, b: 25.4 };
const STEP = .02;

const lerp = (a, b, t) => a + (b - a) * t;
// cubic through the evenly spaced points of a row (Catmull-Rom)
export function across(p, v, out) {
  const n = p.length - 1, f = (v + 1) * n / 2, i = Math.min(n - 1, Math.floor(f)), t = f - i;
  for (let k = 0; k < 3; k++) {
    const b = p[i][k], c = p[i + 1][k], a = i ? p[i - 1][k] : 2 * b - c, d = i < n - 1 ? p[i + 2][k] : 2 * c - b;
    out[k] = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  }
}
const cr = (p0, p1, p2, p3, t0, t1, t2, t3, t) => {
  const a1 = p0 + (p1 - p0) * (t - t0) / (t1 - t0), a2 = p1 + (p2 - p1) * (t - t1) / (t2 - t1), a3 = p2 + (p3 - p2) * (t - t2) / (t3 - t2);
  const b1 = a1 + (a2 - a1) * (t - t0) / (t2 - t0), b2 = a2 + (a3 - a2) * (t - t1) / (t3 - t1);
  return b1 + (b2 - b1) * (t - t1) / (t2 - t1);
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// rows of 9 points across, tail -> head, in logo pixels. Returns dense rows in world units.
export function logoRows(rows) {
  const w = rows.map(r => r.map(q => [(q[0] - 501) * U, -(q[1] - 596) * U, q[2] * U]));
  const n = w.length, k = [0];
  for (let i = 1; i < n; i++) k[i] = k[i - 1] + [0, 2, 4, 6, 8].reduce((s, c) => s + dist(w[i][c], w[i - 1][c]), 0) / 5;
  const total = k[n - 1], N = Math.round(total / STEP), out = [], knots = k.map(x => x / total * N * STEP);
  let i = 0;
  for (let r = 0; r <= N; r++) {
    const t = r * STEP; while (i < n - 2 && knots[i + 1] < t) i++;
    const nine = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(c => [0, 1, 2].map(d => {
      const b = w[i][c][d], e = w[i + 1][c][d], a = i ? w[i - 1][c][d] : 2 * b - e, f = i < n - 2 ? w[i + 2][c][d] : 2 * e - b;
      const tb = knots[i], te = knots[i + 1], ta = i ? knots[i - 1] : tb - (te - tb), tf = i < n - 2 ? knots[i + 2] : te + (te - tb);
      return cr(a, b, e, f, ta, tb, te, tf, t);
    }));
    out.push(nine);
  }
  return { rows: out, knots };
}

// Flow part: centre line with roll (degrees) and width.
function flowRows(from, to) {
  const { berlin: B, utrecht: T, paris: P, b: E } = X;
  // x, y, z, roll, width
  const c = [
    ...from,
    [1.75, 1.05, -.1, 0, 1.04], [2.7, .78, -.45, 6, 1], [3.7, .12, -.2, 0, 1.02],
    [B - 1.75, -.28, .3, -8, 1.06], [B - .85, -.1, .5, 0, 1.1], [B + .05, .4, .0, 12, 1.1], [B + 1, .22, -.5, 0, 1.08], [B + 1.9, -.34, -.1, -10, 1.04],
    [T - 2.9, -0.38, .1, 0, 1], [T - 1.7, -0.43, .3, 0, 1.02], [T - .55, -0.38, .46, 0, 1.04], [T + .5, -0.24, .36, 8, 1.05], [T + 1, -0.09, 0, 14, 1.05], [T + .5, 0.06, -.4, 8, 1.05],
    [T - .45, 0.25, -.4, -8, 1.05], [T - .98, 0.4, 0, -14, 1.05], [T - .5, 0.55, .36, -8, 1.05], [T + .55, 0.67, .44, 0, 1.04], [T + 1.7, 0.67, .2, 0, 1.02], [T + 2.8, 0.48, -.1, 0, 1],
    [P - 2.6, .02, .1, 0, 1.02], [P - 1.8, -.32, .3, 30, 1.08], [P - 1, -.34, .3, 110, 1.14], [P - .25, -.02, .05, 180, 1.16], [P + .5, .36, -.15, 196, 1.16], [P + 1.25, .38, .1, 270, 1.12], [P + 1.95, .02, .3, 340, 1.06], [P + 2.7, -.5, .2, 360, 1],
    [E - 2.7, -1.12, .05, 360, 1], [E - 1.75, -1.2, 0, 360, 1.04],
    ...to
  ];
  const k = [0]; for (let i = 1; i < c.length; i++) k[i] = k[i - 1] + Math.sqrt(dist(c[i], c[i - 1]));
  const at = (i, t) => [0, 1, 2, 3, 4].map(d => cr(c[i - 1][d], c[i][d], c[i + 1][d], c[i + 2][d], k[i - 1], k[i], k[i + 1], k[i + 2], t));
  const pts = []; for (let i = 1; i < c.length - 2; i++) for (let s = 0; s < 80; s++) pts.push(at(i, lerp(k[i], k[i + 1], s / 80)));
  pts.push(c[c.length - 2]);
  const L = [0]; for (let i = 1; i < pts.length; i++) L[i] = L[i - 1] + dist(pts[i], pts[i - 1]);
  const N = Math.round(L[L.length - 1] / STEP), ev = []; let j = 0;
  for (let r = 0; r <= N; r++) { const t = r / N * L[L.length - 1]; while (j < pts.length - 2 && L[j + 1] < t) j++; const f = (t - L[j]) / (L[j + 1] - L[j]); ev.push([0, 1, 2, 3, 4].map(d => lerp(pts[j][d], pts[j + 1][d], f))); }
  const out = [], hw = 156 * U, bow = 34 * U;
  for (let r = 1; r < N; r++) {
    const a = ev[r - 1], b = ev[r + 1], p = ev[r];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l;
    let wx = -ty * tx, wy = 1 - ty * ty, wz = -ty * tz; const wl = Math.hypot(wx, wy, wz); wx /= wl; wy /= wl; wz /= wl;
    let nx = ty * wz - tz * wy, ny = tz * wx - tx * wz, nz = tx * wy - ty * wx;
    const R = p[3] * Math.PI / 180, cs = Math.cos(R), sn = Math.sin(R);
    const w = [wx * cs + nx * sn, wy * cs + ny * sn, wz * cs + nz * sn], n = [nx * cs - wx * sn, ny * cs - wy * sn, nz * cs - wz * sn];
    out.push([-1, -.75, -.5, -.25, 0, .25, .5, .75, 1].map(v => [0, 1, 2].map(d => p[d] - w[d] * v * hw * p[4] + n[d] * bow * (1 - v * v))));
  }
  return out;
}

export function buildRail(logo) {
  const L = logoRows(logo.rows), n = L.rows.length;
  const mid = (r, dx) => [r[4][0] + dx, r[4][1], 0, dx ? 360 : 0, 1.09];
  // the cubic needs one point before and one after the open ends, taken from the logo rail itself
  const flow = flowRows([mid(L.rows[n - 26], 0), mid(L.rows[n - 1], 0)], [mid(L.rows[0], X.b), mid(L.rows[25], X.b)]);
  const all = [...L.rows, ...flow, ...L.rows.map(r => r.map(q => [q[0] + X.b, q[1], q[2]]))];
  const N = all.length, P = new Float32Array(N * NV * 3), o = [0, 0, 0];
  for (let r = 0; r < N; r++) for (let j = 0; j < NV; j++) { across(all[r], V[j], o); P.set(o, (r * NV + j) * 3); }
  // soften the seams between the logo folds and the flow
  for (const seam of [n, n + flow.length]) for (let pass = 0; pass < 14; pass++) for (let r = seam - 9; r < seam + 9; r++) for (let j = 0; j < NV * 3; j++) { const i = r * NV * 3 + j; P[i] = P[i] * .5 + (P[i - NV * 3] + P[i + NV * 3]) * .25; }
  const Nn = new Float32Array(P.length);
  for (let r = 0; r < N; r++) for (let j = 0; j < NV; j++) {
    const a = (Math.max(0, r - 1) * NV + j) * 3, b = (Math.min(N - 1, r + 1) * NV + j) * 3, c = (r * NV + Math.max(0, j - 1)) * 3, d = (r * NV + Math.min(NV - 1, j + 1)) * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[d], vy = P[c + 1] - P[d + 1], vz = P[c + 2] - P[d + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; const i = (r * NV + j) * 3;
    Nn[i] = x / l; Nn[i + 1] = y / l; Nn[i + 2] = z / l;
  }
  return { P, N: Nn, count: N, step: STEP, logoLen: n, shift: (n + flow.length) * STEP, knots: L.knots };
}
