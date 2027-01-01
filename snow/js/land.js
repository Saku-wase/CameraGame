// 地形の彫り分け: 尾根、沢のハーフパイプ、崖の段々、岩の峡谷、青氷、大きなバンク。高さデータと日陰を読み込み直後に一度だけ書き換える
import { W, cx, width, height, way, SEC, LANE, WAVE, laneU, SHIFT, CAVE, WALL, LAKE, FINISH } from './world.js';
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PAD = { ridge: 26, gorge: 24 };
/** 崖の段。左の道だけにある */
export const STEPS = [862, 904, 946, 988], SH = 3.6, SP = 42;
export const lip = (sd, u) => sd + 1.6 * Math.sin(u * .23 + sd) + .8 * Math.sin(u * .61 + sd * .3);
const wob = (x, d) => Math.sin(x * .31 + d * .17) * .5 + Math.sin(d * .43 - x * .12) * .3 + Math.sin(x * .9 + d * .71) * .2;
/** 足す高さ。v は道の中心からの横のずれ */
function carve(x, d, o) {
  let h = 0; o.rock = 0; const u = x - cx(d);
  for (const [t, a0, b0] of SEC) { const p = PAD[t]; if (d < a0 - p || d > b0 + p) continue; const v = u - way(d), a = Math.abs(v), k = ss(a0 - p, a0 + 4, d) * (1 - ss(b0 - 4, b0 + p, d));
    if (t === 'ridge') h += k * (5.2 * (1 - ss(2, 10.5, a)) - 1.6 * ss(6, 11, a) * (1 - ss(15, 30, a)));
    else { const w = 7.6 + 13 * (1 - k); h += k * (12 + 3.4 * wob(x, d)) * (.62 * ss(w, w + 3.2, a + 1.3 * wob(d * 1.7, x)) + .38 * ss(w + 4.5, w + 7.5, a + 1.6 * wob(d, x * 1.3))) * (1 - ss(20, 38, a)) + k * .9 * ss(2, 6, a); if (a > w + .5 && a < 20) o.rock = k; } }
  // 村の路地: 石の階段。一段 0.5m ずつ下りる
  if (d > 2690 && d < 2826) { const a = Math.abs(u - 20), f = 1 - ss(6.5, 8, a), e = (d - 2700) % 14, q = (1 - ss(2800, 2822, d)) * ss(2690, 2704, d); if (f) { h += f * q * .62 * (e < 11.4 ? e / 11.4 : 1 - ss(11.4, 13, e)); if (e > 10.6 && e < 13.6) o.rock = Math.max(o.rock, f * q); } }
  for (let i = 0; i < LANE.length; i++) { const { t, d: [, b, c] } = LANE[i]; if (!WAVE[t] || d < b - 30 || d > c + 30) continue; const v = u - laneU(i, d), a = Math.abs(v); if (a > 30) continue; const k = ss(b - 28, b + 6, d) * (1 - ss(c - 6, c + 28, d));
    if (t === 'brook') { const q = Math.min(1, Math.max(0, (a - 2.4) / 7)); h += k * (4.2 * q * q * (1 - ss(11, 19, a)) - 1.9 * (1 - ss(4.5, 10, a))); if (a < 1.6) o.rock = Math.max(o.rock, k * .5); }
    else if (t === 'pipe') { const q = Math.min(1, Math.max(0, (a - 3) / 8.6)); h += k * (6.4 * q * q * (1 - ss(13.5, 24, a)) - 1.8 * (1 - ss(6, 12, a))); }
    // 木立と岩場: 掘れた道の両脇が小山になる。越えれば近道
    else if (t === 'wood' || t === 'rock') { const hill = ss(3.2, 8.5, a); h += k * (1 - ss(13, 21, a)) * (-1.3 * (1 - hill) + ((t === 'rock' ? 4.2 : 3) + .8 * wob(x, d)) * hill * (1 - ss(10, 20, a) * .6)); if (t === 'rock' && hill > .35) o.rock = k * (1 - ss(13, 20, a)); }
    else if (t === 'bank') { const s = Math.sin(d / WAVE.bank[1]); h += k * (7.6 * Math.pow(Math.max(0, s * Math.sign(v)), .7) * ss(2, 12, a) * (1 - ss(14, 25, a)) - 1.4 * (1 - ss(4, 11, a))); }
    else if (t === 'step') { const f = 1 - ss(12, 18, a); for (const sd of STEPS) { const e = d - lip(sd, u), r = d - sd; if (r < -SP - 4 || r > 8) continue; h += f * SH * (e < 0 ? Math.max(0, 1 + e / SP) : Math.max(0, 1 - e / 1.6)); if (e > -1.5 && e < 5 && f > .5) o.rock = f; } } }
  return h;
}
/** コースを横切る車道 {d, h: 中心から端まで}。中心線は roadD(r, x) */
export const ROADS = [{ d: 722, h: 92 }, { d: 2355, h: 96 }];
/** 雪の下を流れる沢 [d, 深さ]。飛び越えるか、木橋を渡る */
export const CREEKS = [[236, 3.2], [1078, 3.2], [2064, 3.0]];
/** 深い森の谷川の流れ。溝の底を細かく蛇行する */
export const BROOK = [1752, 1884], brookX = d => cx(d) + way(d) + laneU(11, d) + 2.3 * Math.sin(d / 6.7) + .9 * Math.sin(d / 2.9 + 1);
export const roadD = (r, x) => r.d + 5 * Math.sin((x - r.x) / 34), creekD = (c, x) => c[0] + 2.4 * Math.sin((x - cx(c[0])) * .11 + c[0]) + .8 * Math.sin(x * .37);
function cut(L, A, hit, dh) {
  const m = W.m, n = m.nx, c = m.cell, each = (d0, d1, x0, x1, f) => { for (let j = Math.round((d0 - m.d0) / c); j <= (d1 - m.d0) / c; j++) for (let i = Math.max(3, Math.round((x0 - m.x0) / c)); i < Math.min(n - 3, (x1 - m.x0) / c); i++) f(j * n + i, m.x0 + i * c, m.d0 + j * c); }, put = (q, h) => { dh[q] += h - L[q]; L[q] = h; hit[q] = 1; };
  for (const r of ROADS) { r.x = cx(r.d); const N = Math.ceil(r.h + 24), H = [], S = []; for (let i = -N; i <= N; i++) H.push(height(r.x + i, -roadD(r, r.x + i))); for (let i = 0; i < H.length; i++) { let s = 0, k = 0; for (let e = -14; e <= 14; e++) { const w = 15 - Math.abs(e); s += H[Math.min(H.length - 1, Math.max(0, i + e))] * w; k += w; } S.push(s / k); } r.y = x => { const t = Math.min(H.length - 1.01, Math.max(0, x - r.x + N)), i = t | 0; return S[i] + (S[i + 1] - S[i]) * (t - i); };
    each(r.d - 18, r.d + 18, r.x - r.h - 10, r.x + r.h + 10, (q, x, d) => { const e = Math.abs(d - roadD(r, x)), k = (1 - ss(4.9, 10, e)) * (1 - ss(r.h, r.h + 9, Math.abs(x - r.x))); if (k > 0) put(q, L[q] + (r.y(x) - L[q]) * k); }); }
  for (const k of CREEKS) { const X = cx(k[0]), w = width(k[0]) * .95; each(k[0] - 12, k[0] + 12, X - w, X + w, (q, x, d) => { const e = Math.abs(d - creekD(k, x)), g = (1 - ss(1.5, 4.2, e)) * (1 - ss(w * .8, w, Math.abs(x - X))); if (g > .01) { put(q, L[q] - k[1] * g); A[q * 4 + 2] *= 1 - ss(.15, .5, g); } }); }
}
const TAB = (T, d) => { for (let i = 1; i < T.length; i++) if (d < T[i][0]) { const [a, p] = T[i - 1], [b, q] = T[i]; return p + (q - p) * Math.max(0, (d - a) / (b - a)); } return T.at(-1)[1]; }, INV = T => T.map(([a, b]) => [b, a]);
// 新しい d → 元の地形データの d。上は少し詰め、洞窟から氷壁までは SHIFT だけ手前へ、その下はゆるく伸ばす
const SRC = [[-200, -200], [0, 0], [1250, 1420], [2020, 2190], [2620, 2620], [4000, 4000]];
// 蛇行: 250m ごとに左右へ。値は曲がりの強さ(1 で約 29 度)。洞窟の手前はまっすぐ入れるように弱める
const BEND = [[40, 0], [150, .9], [1230, 1], [1370, .42], [1410, .16], [1480, .16], [1560, .4], [1640, .5], [1700, .9], [1800, .7], [1880, .42], [1960, .6], [2060, 1], [2330, .95], [2420, .72], [2640, .72], [2700, .85], [2800, .6], [2880, 0]];
const GRADE = [[20, .24], [70, .40], [200, .46], [260, .42], [700, .42], [1330, .39]];
const WIDE = [[0, 26], [50, 50], [240, 58], [300, 62], [690, 62], [780, 60], [1040, 58], [1110, 40], [1250, 40]], WIDE2 = [[2000, 68], [2330, 66], [2420, 50], [2640, 48], [2700, 46], [2840, 44], [2900, 40], [3000, 40]];
/** コースを引き直す。高さと日陰の格子、木、岩、氷の洞窟を、新しい中心線に合わせて動かす。ほかの造成より先に一度だけ呼ぶ */
export function reroute(cave) {
  const m = W.m, L = W.loc, A = W.auxL, n = m.nx, c = m.cell, lut = T => d => { const t = Math.max(0, d / 10), i = Math.min(T.length - 2, t | 0); return T[i] + (T[i + 1] - T[i]) * Math.min(1, t - i); }, ox = lut([...m.cx]), ow = lut([...m.w]), src = d => TAB(SRC, d), inv = d => TAB(INV(SRC), d), J = d => Math.round((d - m.d0) / c);
  // 元のデータに焼き込まれたジャンプ台を消す
  for (const [kd, ku, kh, kw] of m.kick) for (let j = J(kd - 18); j <= J(kd + 6); j++) for (let i = 0; i < n; i++) { const d = m.d0 + j * c, r = d - kd, v = Math.abs(m.x0 + i * c - ox(d) - ku); if (v < kw) L[j * n + i] -= kh * (r < 0 ? Math.max(0, (r + 16) / 16) ** 1.9 : 1 - ss(0, 4.5, r)) * (1 - ss(kw * .6, kw, v)); } m.kick = [];
  // 中心線と道幅
  { let x = 0; for (let i = 0; i < m.cx.length; i++) { m.cx[i] = x; for (let k = 0; k < 5; k++) { const d = i * 10 + k * 2 + 1; x += 2 * .56 * TAB(BEND, d) * Math.cos((d - 1440) / 250 * Math.PI); } } } for (let i = 0; i < m.w.length; i++) { const d = i * 10; m.w[i] = d < 1250 ? TAB(WIDE, d) : d > 2000 ? TAB(WIDE2, d) : ow(src(d)) * (1 + .35 * ss(1280, 1310, d) * (1 - ss(1450, 1480, d))); }
  m.finish = FINISH;
  const fade = u => 1 - ss(120, 330, Math.abs(u)), K = d => d < 1240 || d > 2020 ? Math.min(1, ow(src(d)) / width(d)) : 1 - .28 * ss(1240, 1300, d) * (1 - ss(1445, 1482, d)), sq = (u, d) => { const q = Math.abs(u), w = d < 1240 || d > 2020 ? width(d) * 1.2 : 20, k = K(d); return u * k + (q > w ? Math.sign(u) * (q - w) * (1 - k) * Math.min(1, (q - w) / 60) : 0); };
  // 木と岩: 元の場所 → 新しい場所
  for (const T of [W.trees, W.rocks]) for (let i = 0; i < T.length; i += 4) { const d = -T[i + 2], u = T[i] - ox(d), f = fade(u), y = height(T[i], -d), e = d + f * (inv(d) - d); T[i] += f * (cx(e) - ox(d)) + u * (1 / K(e) - 1) * (1 - ss(40, 110, Math.abs(u))); T[i + 2] = -e; T[i + 1] -= y; }
  { const L0 = L.slice(), A0 = A.slice(), w = (f, o) => { o[0] = f * (-.5 + f * (1 - .5 * f)); o[1] = 1 + f * f * (-2.5 + 1.5 * f); o[2] = f * (.5 + f * (2 - 1.5 * f)); o[3] = f * f * (-.5 + .5 * f); }, a = [0, 0, 0, 0], b = [0, 0, 0, 0];
    for (let j = J(0); j < J(3750); j++) { const d = m.d0 + j * c, D = src(d) - d, X = (ox(d + D) - cx(d)) * (1 - ss(3250, 3740, d)); for (let i = 2; i < n - 2; i++) { const x = m.x0 + i * c, u = x - cx(d), f = fade(u); if (!f && u) continue; const s = Math.min(n - 3.001, Math.max(1, (x + f * X + (sq(u, d) - u) * f - m.x0) / c)), t = Math.min(m.nd - 3.001, Math.max(1, (d + f * D - m.d0) / c)), p = s | 0, q = t | 0; w(s - p, a); w(t - q, b); let h = 0; for (let y = 0; y < 4; y++) { const o = (q + y - 1) * n + p - 1; h += b[y] * (L0[o] * a[0] + L0[o + 1] * a[1] + L0[o + 2] * a[2] + L0[o + 3] * a[3]); } L[j * n + i] = h; const o = (Math.round(t) * n + Math.round(s)) * 4, e = (j * n + i) * 4; A[e] = A0[o]; A[e + 1] = A0[o + 1]; A[e + 2] = A0[o + 2]; } } }
  // 上の斜面の勾配をそろえる: 出だしだけ急で途中が緩い、をなくす
  { const S = [], N = J(1330) - J(20), j0 = J(20), y0 = height(cx(20), -20), y1 = height(cx(1330), -1330); let y = 0; for (let k = 0; k <= N; k++) { S.push(y); y += c * TAB(GRADE, m.d0 + (j0 + k) * c); } const z = (y0 - y1) / S[N], H = S.map((_, k) => { const d = m.d0 + (j0 + k) * c; return height(cx(d), -d); }); S.forEach((s, k) => { const d = m.d0 + (j0 + k) * c, D = (y0 - s * z - H[k]) * ss(20, 60, d) * (1 - ss(1270, 1330, d)); for (let i = 0; i < n; i++) L[(j0 + k) * n + i] += D * (1 - ss(70, 240, Math.abs(m.x0 + i * c - cx(d)))); }); }
  // 縦の凹凸をならす: 洞窟の手前と、消したジャンプ台の跡
  const even = (d0, d1, S, hw) => { const H = [], j0 = J(d0 - 40), N = J(d1 + 40) - j0; for (let k = 0; k <= N; k++) { const d = m.d0 + (j0 + k) * c; H.push(height(cx(d), -d)); } H.forEach((h, k) => { const d = m.d0 + (j0 + k) * c, e = ss(d0, d0 + 20, d) * (1 - ss(d1 - 28, d1, d)); if (!e) return; let q = 0, w = 0; for (let g = -Math.round(3 * S); g <= 3 * S; g++) { const v = H[k + g]; if (v === undefined) continue; const z = Math.exp(-g * g / (2 * S * S)); q += v * z; w += z; } const D = (q / w - h) * e; for (let i = 0; i < n; i++) L[(j0 + k) * n + i] += D * (1 - ss(hw, hw * 2.2, Math.abs(m.x0 + i * c - cx(d)))); }); };
  even(1355, 1530, 5.5, 14); even(2040, 2880, 9, 60);
  // 湖は洞窟の出口のすぐ先まで。岸から深い森の斜面をつくり、その先を短い氷壁で谷底へ落とす
  { const e = LAKE[1] - 14, H = m.water ?? m.waterY; let t = H - 1.1; for (let j = J(e); j <= J(2040); j++) { const d = m.d0 + j * c; // 岸の上がり → 起伏のある森 → 氷壁
      const g = d < LAKE[1] + 4 ? -.10 : d < WALL[0] ? (.302 + .10 * Math.sin(d / 15.5)) * ss(LAKE[1] + 4, LAKE[1] + 22, d) : .30 + .50 * ss(WALL[0], WALL[0] + 20, d) * (1 - ss(2004, 2036, d)); t -= c * g;
      for (let i = 0; i < n; i++) { const q = j * n + i, u = Math.abs(m.x0 + i * c - cx(d)), k = (1 - ss(54, 112, u)) * (1 - ss(2002, 2040, d)) * ss(e, e + 8, d); if (k > 0) { L[q] += (t + .0016 * u * u - L[q]) * k; A[q * 4 + 2] += (255 * (1 - ss(46, 70, u)) - A[q * 4 + 2]) * k; } if (d < LAKE[1] + 10 && d > LAKE[1] - 6 && L[q] < H + .5) L[q] = H + .5 * ss(LAKE[1] - 6, LAKE[1], d); } } }
  for (const T of [W.trees, W.rocks]) for (let i = 0; i < T.length; i += 4) T[i + 1] += height(T[i], T[i + 2]);
  // 氷の洞窟も同じだけ動かす
  const sh = d => cx(d - SHIFT) - ox(d); for (const k of ['inner', 'outer', 'icicle']) { const P = cave.geo[k].attributes.position, N = cave.geo[k].attributes.normal; for (let i = 0; i < P.count; i++) { const d = -P.getZ(i), g = (sh(d + 1) - sh(d - 1)) / 2, x = N.getX(i), y = N.getY(i), z = N.getZ(i) + g * x, l = Math.hypot(x, y, z) || 1; P.setX(i, P.getX(i) + sh(d)); P.setZ(i, SHIFT - d); N.setXYZ(i, x / l, y / l, z / l); } } for (const h of cave.meta.holes) { h[1] += sh(h[0]); h[0] -= SHIFT; }
}
export function shapeLand() {
  const m = W.m, L = W.loc, A = W.auxL, n = m.nx, c = m.cell, hit = new Uint8Array(L.length), dh = new Float32Array(L.length), o = {};
  for (let i = 3; i < A.length; i += 4) A[i] = 0;
  const J = d => Math.round((d - m.d0) / c); for (let j = J(40); j < J(2830); j++) { const d = m.d0 + j * c, i0 = Math.max(2, Math.floor((cx(d) - 70 - m.x0) / c)); for (let i = i0; i < i0 + 70 && i < n - 2; i++) { const x = m.x0 + i * c, q = j * n + i, h = carve(x, d, o); if (Math.abs(h) < .004) continue; L[q] += h; dh[q] = h; hit[q] = 1; if (o.rock) A[q * 4 + 2] *= 1 - o.rock; } }
  for (let j = J(1690); j < J(2020); j++) { const d = m.d0 + j * c, i0 = Math.round((cx(d) - 112 - m.x0) / c); for (let i = Math.max(0, i0); i < Math.min(n, i0 + 112); i++) hit[j * n + i] = 1; }
  cut(L, A, hit, dh);
  // ゴールの先は広場。なだらかにしてから、下の谷へつなぐ
  { const e = 2868, j0 = J(e); let t = height(cx(e), -e); for (let j = j0; j < J(3090); j++) { const d = m.d0 + j * c, g = d < 2885 ? .30 - .2 * ss(e, 2885, d) : d < 2975 ? .10 : .10 + .5 * ss(2975, 3000, d); t -= g * c; for (let i = 0; i < n; i++) { const q = j * n + i, u = Math.abs(m.x0 + i * c - cx(d)), k = (1 - ss(46, 120, u)) * (1 - ss(3050, 3088, d)); if (k > .001) { const D = (t - L[q]) * k; L[q] += D; hit[q] = 1; } } } }
  // 日陰(太陽の方位の地平角)と、くぼみの暗さを作り直す
  const sx = Math.sin(m.az), sd = Math.cos(m.az); for (let j = J(40); j < J(2920); j++) for (let i = 40; i < n - 40; i++) {
    const q = j * n + i; let near = hit[q]; if (!near) for (let s = 4; s < 40 && !near; s += 6) near = hit[Math.round(j + sd * s / c) * n + Math.round(i + sx * s / c)]; if (!near) continue;
    const h = L[q] + .3; let t = -.1; for (let s = 3; s < 60; s += s < 20 ? 2 : 5) { const fx = i + sx * s / c, fj = j + sd * s / c, a = fx | 0, b = fj | 0, f = fx - a, g = fj - b, r = b * n + a; t = Math.max(t, ((L[r] * (1 - f) + L[r + 1] * f) * (1 - g) + (L[r + n] * (1 - f) + L[r + n + 1] * f) * g - h) / s); }
    A[q * 4] = Math.max(A[q * 4], Math.min(255, (t + .1) / .9 * 255)); let e = 0; for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, 3], [3, -3], [-3, -3]]) e += Math.max(0, dh[q + b * n + a] - dh[q]); A[q * 4 + 1] *= 1 - Math.min(.5, e / 8 * .075); }
  // 元からある木と岩を、変わった地面に合わせる
  for (const [T, k] of [[W.trees, .1], [W.rocks, .05]]) for (let i = 0; i < T.length; i += 4) { const a = Math.round((T[i] - m.x0) / c), b = Math.round((-T[i + 2] - m.d0) / c); if (a > 0 && b > 0 && a < n && b < m.nd && hit[b * n + a]) T[i + 1] = height(T[i], T[i + 2]) - k * T[i + 3]; }
  W.tLoc.needsUpdate = W.tAuxL.needsUpdate = true;
}
