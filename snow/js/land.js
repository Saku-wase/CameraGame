// 地形の彫り分け: 尾根、沢のハーフパイプ、崖の段々、岩の峡谷、青氷、大きなバンク。高さデータと日陰を読み込み直後に一度だけ書き換える
import { W, cx, width, height, way, route, SEC, WAVE } from './world.js';
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PAD = { ridge: 26, pipe: 30, step: 14, gorge: 24, bank: 26, wood: 0, rock: 0 };
/** 崖の段: [d, 横の中心からの巻き道の位置]。巻き道だけは段差がなく、なだらかに下りられる */
export const STEPS = [[982, -15], [1024, 16], [1066, -14]], SH = 3.6, SP = 42;
export const lip = (sd, u) => sd + 2.2 * Math.sin(u * .23 + sd) + 1.1 * Math.sin(u * .61 + sd * .3);
const wob = (x, d) => Math.sin(x * .31 + d * .17) * .5 + Math.sin(d * .43 - x * .12) * .3 + Math.sin(x * .9 + d * .71) * .2;
/** 足す高さ。v は道の中心からの横のずれ */
function carve(x, d, o) {
  let h = 0; o.rock = 0; const u = x - cx(d), v = u - way(d), a = Math.abs(v);
  for (const [t, a0, b0] of SEC) { const p = PAD[t]; if (p === undefined || d < a0 - p || d > b0 + p) continue; const k = ss(a0 - p, a0 + 4, d) * (1 - ss(b0 - 4, b0 + p, d));
    if (t === 'ridge') h += k * (5.2 * (1 - ss(2, 10.5, a)) - 1.6 * ss(6, 11, a) * (1 - ss(15, 30, a)));
    else if (t === 'pipe') { const q = Math.min(1, Math.max(0, (a - 3.2) / 9.5)); h += k * (7.4 * q * q * (1 - ss(17, 36, a)) - 1.8 * (1 - ss(6, 13, a))); }
    // 木立と岩場: 掘れた道が分かれては合流する。道のあいだは小山で、越えれば近道になる
    else if (t === 'wood' || t === 'rock') { if (Math.abs(v) > 46) continue; const q = ss(a0 + (a0 > 2600 ? 14 : 0), a0 + (a0 > 2600 ? 36 : 22), d) * (1 - ss(b0 - 22, b0, d)) * W.m.kick.reduce((s, [kd, ku, , kw]) => s * (1 - ss(kd - 48, kd - 36, d) * (1 - ss(kd + 30, kd + 45, d)) * (1 - ss(kw + 3, kw + 9, Math.abs(u - ku)))), 1); if (!q) continue; const { a: e, f } = route(x, d), hill = ss(3, 8.5, e), top = (t === 'rock' ? 4.6 : 3.4) + .8 * wob(x, d); h += q * (1 - ss(26, 44, a)) * ((f - 1.3) * (1 - hill) + top * hill * (1 - ss(10, 22, e) * .6)); if (t === 'rock' && hill > .35) o.rock = q * (1 - ss(26, 44, a)); }
    else if (t === 'gorge') { const w = 7.2 + 13 * (1 - k); h += k * (12 + 3.4 * wob(x, d)) * (.62 * ss(w, w + 3.2, a + 1.3 * wob(d * 1.7, x)) + .38 * ss(w + 4.5, w + 7.5, a + 1.6 * wob(d, x * 1.3))) * (1 - ss(20, 38, a)) + k * .9 * ss(2, 6, a); if (a > w + .5 && a < 20) o.rock = k; }
    else if (t === 'bank') { const s = Math.sin(d / WAVE.bank[1]); h += k * (9.5 * Math.pow(Math.max(0, s * Math.sign(v)), .7) * ss(2, 13, a) * (1 - ss(16, 34, a)) - 1.6 * (1 - ss(4, 12, a))); }
    else if (t === 'step') { const f = 1 - ss(.72, .98, Math.abs(u) / width(d)); for (const [sd, cu] of STEPS) { const e = d - lip(sd, u), g = ss(3.5, 7, Math.abs(u - cu)), r = d - sd; if (r < -SP - 4 || r > 14) continue; const up = Math.max(0, 1 + e / SP); h += f * SH * ((e < 0 ? up : Math.max(0, 1 - e / 1.6)) * g + Math.min(Math.max(0, 1 + (r + 14) / (SP - 14)), 1 - ss(-16, 12, r)) * .55 * (1 - g)); if (e > -1.5 && e < 5 && g > .6) o.rock = f; } } }
  return h;
}
/** 青氷の濃さ 0〜1。島のように固まり、あいだに雪の筋が残る */
function iceK(x, d) { const S = SEC.find(s => s[0] === 'ice'), k = ss(S[1] - 8, S[1] + 8, d) * (1 - ss(S[2] - 8, S[2] + 8, d)); if (!k) return 0; const u = x - cx(d), q = Math.sin(u * .17 + d * .05) + Math.sin(d * .11 - u * .09 + 2) * .8 + Math.sin(u * .31 + d * .19) * .35; return k * ss(-.25, .15, q) * (1 - ss(.8, 1, Math.abs(u) / width(d))); }
export const iceAt = (x, d) => { const m = W.m, u = (x - m.x0) / m.cell, v = (d - m.d0) / m.cell, i = u | 0, j = v | 0, f = u - i, g = v - j, A = (a, b) => W.auxL[((j + b) * m.nx + i + a) * 4 + 3]; return ((A(0, 0) * (1 - f) + A(1, 0) * f) * (1 - g) + (A(0, 1) * (1 - f) + A(1, 1) * f) * g) / 255; };
/** コースを横切る車道 {d, h: 中心から端まで}。中心線は roadD(r, x) */
export const ROADS = [{ d: 791, h: 92 }, { d: 2583, h: 96 }];
/** 雪の下を流れる沢 [d, 深さ]。飛び越えるか、木橋を渡る */
export const CREEKS = [[323, 3.6], [1396, 3.4], [2399, 3.0]];
export const roadD = (r, x) => r.d + 5 * Math.sin((x - r.x) / 34), creekD = (c, x) => c[0] + 2.4 * Math.sin((x - cx(c[0])) * .11 + c[0]) + .8 * Math.sin(x * .37);
function cut(L, A, hit, dh) {
  const m = W.m, n = m.nx, c = m.cell, each = (d0, d1, x0, x1, f) => { for (let j = Math.round((d0 - m.d0) / c); j <= (d1 - m.d0) / c; j++) for (let i = Math.max(3, Math.round((x0 - m.x0) / c)); i < Math.min(n - 3, (x1 - m.x0) / c); i++) f(j * n + i, m.x0 + i * c, m.d0 + j * c); }, put = (q, h) => { dh[q] += h - L[q]; L[q] = h; hit[q] = 1; };
  for (const r of ROADS) { r.x = cx(r.d); const N = Math.ceil(r.h + 24), H = [], S = []; for (let i = -N; i <= N; i++) H.push(height(r.x + i, -roadD(r, r.x + i))); for (let i = 0; i < H.length; i++) { let s = 0, k = 0; for (let e = -14; e <= 14; e++) { const w = 15 - Math.abs(e); s += H[Math.min(H.length - 1, Math.max(0, i + e))] * w; k += w; } S.push(s / k); } r.y = x => { const t = Math.min(H.length - 1.01, Math.max(0, x - r.x + N)), i = t | 0; return S[i] + (S[i + 1] - S[i]) * (t - i); };
    each(r.d - 18, r.d + 18, r.x - r.h - 10, r.x + r.h + 10, (q, x, d) => { const e = Math.abs(d - roadD(r, x)), k = (1 - ss(4.9, 10, e)) * (1 - ss(r.h, r.h + 9, Math.abs(x - r.x))); if (k > 0) put(q, L[q] + (r.y(x) - L[q]) * k); }); }
  for (const k of CREEKS) { const X = cx(k[0]), w = width(k[0]) * .95; each(k[0] - 12, k[0] + 12, X - w, X + w, (q, x, d) => { const e = Math.abs(d - creekD(k, x)), g = (1 - ss(1.5, 4.2, e)) * (1 - ss(w * .8, w, Math.abs(x - X))); if (g > .01) { put(q, L[q] - k[1] * g); A[q * 4 + 2] *= 1 - ss(.15, .5, g); } }); }
}
/** 洞窟の手前の急カーブをゆるい弧に引き直し、道幅を広げ、段差とジャンプ台をならす。氷壁の落ち口も丸める。ほかの造成より先に一度だけ呼ぶ */
export function reroute(cave) {
  const m = W.m, L = W.loc, A = W.auxL, n = m.nx, c = m.cell, C0 = [...m.cx], D0 = 1380, D1 = 1700, old = d => { const t = d / 10, i = Math.min(C0.length - 2, t | 0); return C0[i] + (C0[i + 1] - C0[i]) * (t - i); };
  const a = C0[138], b = C0[170], s = (C0[139] - C0[137]) / 20 * (D1 - D0); for (let i = 138; i <= 170; i++) { const t = (i - 138) / 32, q = t * t; m.cx[i] = a * (2 * q * t - 3 * q + 1) + s * (q * t - 2 * q + t) + b * (3 * q - 2 * q * t); }
  const sh = d => d <= D0 || d >= D1 ? 0 : cx(d) - old(d), fade = u => 1 - ss(110, 330, Math.abs(u)), wide = d => .28 * ss(1410, 1470, d) * (1 - ss(1615, 1652, d));
  const J = d => Math.round((d - m.d0) / c), sh4 = (T, W0) => { for (let i = 0; i < T.length; i += W0) { const d = -T[i + 2]; if (d <= D0 || d >= D1) continue; const u = T[i] - old(d), y = height(T[i], T[i + 2]); T[i] += sh(d) * fade(u) + u * .2 * (wide(d) / .28) * (1 - ss(20, 60, Math.abs(u))); T[i + 1] -= y; } };
  for (const T of [W.trees, W.rocks]) sh4(T, 4);
  const row = new Float32Array(n), ar = new Uint8Array(n * 4); for (let j = J(D0); j <= J(D1); j++) { const d = m.d0 + j * c, D = sh(d), K = wide(d); row.set(L.subarray(j * n, j * n + n)); ar.set(A.subarray(j * n * 4, j * n * 4 + n * 4));
    for (let i = 0; i < n; i++) { const u = m.x0 + i * c - cx(d), t = Math.min(n - 3.001, Math.max(1, i - (D * fade(u) + u * K * (1 - ss(10, 52, Math.abs(u)))) / c)), k = t | 0, f = t - k, [p, q, r, s] = [row[k - 1], row[k], row[k + 1], row[k + 2]]; L[j * n + i] = q + .5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p))); for (let e = 0; e < 3; e++) A[(j * n + i) * 4 + e] = ar[k * 4 + e] * (1 - f) + ar[k * 4 + 4 + e] * f; } }
  for (let i = 146; i < 165; i++) m.w[i] *= 1 + .35 * ss(1450, 1480, i * 10) * (1 - ss(1620, 1650, i * 10));
  // 縦の凹凸をならす
  const H = [], j0 = J(1500), j1 = J(1710); for (let j = j0; j <= j1; j++) H.push(height(cx(m.d0 + j * c), -(m.d0 + j * c))); H.forEach((h, k) => { const d = m.d0 + (j0 + k) * c, e = ss(1525, 1545, d) * (1 - ss(1672, 1700, d)); if (!e) return; let q = 0, w = 0; for (let g = -14; g <= 14; g++) { const v = H[k + g]; if (v === undefined) continue; const z = Math.exp(-g * g / 60); q += v * z; w += z; } const D = (q / w - h) * e; for (let i = 0; i < n; i++) L[(j0 + k) * n + i] += D * (1 - ss(14, 30, Math.abs(m.x0 + i * c - cx(d)))); }); m.kick = m.kick.filter(k => k[0] !== 1556);
  // 氷壁: 垂直の縁をなくし、丸い落ち込みから斜面へつなぐ
  { const e = J(2016), h0 = height(cx(2016), -2016); let t = h0; for (let j = e; j <= J(2190); j++) { const d = m.d0 + j * c; t -= c * .80 * Math.min(1, Math.max(0, (d - 2018) / 66)); for (let i = 0; i < n; i++) { const q = j * n + i, g = t - L[q]; if (g > 0) L[q] += g * (1 - ss(50, 84, Math.abs(m.x0 + i * c - cx(d)))); } } }
  for (const T of [W.trees, W.rocks]) for (let i = 0; i < T.length; i += 4) { const d = -T[i + 2]; if (d > D0 && d < D1) T[i + 1] += height(T[i], T[i + 2]); else if (d > 2016 && d < 2190) T[i + 1] = Math.max(T[i + 1], height(T[i], T[i + 2]) - .05 * T[i + 3]); }
  // 氷の洞窟の入り口側も、同じだけ横へ動かす
  for (const k of ['inner', 'outer', 'icicle']) { const P = cave.geo[k].attributes.position, N = cave.geo[k].attributes.normal; for (let i = 0; i < P.count; i++) { const d = -P.getZ(i), g = (sh(d + 1) - sh(d - 1)) / 2, x = N.getX(i), y = N.getY(i), z = N.getZ(i) + g * x, l = Math.hypot(x, y, z) || 1; P.setX(i, P.getX(i) + sh(d)); N.setXYZ(i, x / l, y / l, z / l); } } for (const h of cave.meta.holes) h[1] += sh(h[0]);
}
export function shapeLand() {
  const m = W.m, L = W.loc, A = W.auxL, n = m.nx, c = m.cell, hit = new Uint8Array(L.length), dh = new Float32Array(L.length), o = {};
  for (let i = 3; i < A.length; i += 4) A[i] = 0;
  const J = d => Math.round((d - m.d0) / c); for (let j = J(60); j < J(2760); j++) { const d = m.d0 + j * c, i0 = Math.max(2, Math.floor((cx(d) - 62 - m.x0) / c)); for (let i = i0; i < i0 + 62 && i < n - 2; i++) { const x = m.x0 + i * c, q = j * n + i, h = carve(x, d, o), ic = iceK(x, d); if (ic) A[q * 4 + 3] = 255 * ic; if (Math.abs(h) < .004) continue; L[q] += h; dh[q] = h; hit[q] = 1; if (o.rock) A[q * 4 + 2] *= 1 - o.rock; } }
  cut(L, A, hit, dh);
  // 日陰(太陽の方位の地平角)と、くぼみの暗さを作り直す
  const sx = Math.sin(m.az), sd = Math.cos(m.az); for (let j = J(40); j < J(2760); j++) for (let i = 40; i < n - 40; i++) {
    const q = j * n + i; let near = hit[q]; if (!near) for (let s = 4; s < 40 && !near; s += 6) near = hit[Math.round(j + sd * s / c) * n + Math.round(i + sx * s / c)]; if (!near) continue;
    const h = L[q] + .3; let t = -.1; for (let s = 3; s < 60; s += s < 20 ? 2 : 5) { const fx = i + sx * s / c, fj = j + sd * s / c, a = fx | 0, b = fj | 0, f = fx - a, g = fj - b, r = b * n + a; t = Math.max(t, ((L[r] * (1 - f) + L[r + 1] * f) * (1 - g) + (L[r + n] * (1 - f) + L[r + n + 1] * f) * g - h) / s); }
    A[q * 4] = Math.max(A[q * 4], Math.min(255, (t + .1) / .9 * 255)); let e = 0; for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, 3], [3, -3], [-3, -3]]) e += Math.max(0, dh[q + b * n + a] - dh[q]); A[q * 4 + 1] *= 1 - Math.min(.5, e / 8 * .075); }
  // 元からある木と岩を、変わった地面に合わせる
  for (const [T, k] of [[W.trees, .1], [W.rocks, .05]]) for (let i = 0; i < T.length; i += 4) { const a = Math.round((T[i] - m.x0) / c), b = Math.round((-T[i + 2] - m.d0) / c); if (a > 0 && b > 0 && a < n && b < m.nd && hit[b * n + a]) T[i + 1] = height(T[i], T[i + 2]) - k * T[i + 3]; }
  W.tLoc.needsUpdate = W.tAuxL.needsUpdate = true;
}
