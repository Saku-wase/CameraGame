// サンライズパーク: レールとボックスの配置、キッカーの造成。物理と描画が同じ線を使う
import { W, cx, height } from './world.js';
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const PARK = { d0: 2385, d1: 2658, medal: [4000, 10000, 20000] }, RAMP = 4;
// d=始まり u=中心線からの横位置 L=長さ w=半幅 c=色
export const LAY = [
  { d: 126, u: 21, L: 32, t: 'pipe', w: .2 }, { d: 168, u: 21, L: 20, t: 'pipe', w: .2 }, { d: 340, u: 10, L: 20, t: 'log', w: .22 }, { d: 440, u: 11, L: 28, t: 'fence', w: .13 }, { d: 560, u: -11, L: 28, t: 'pipe', w: .2 },
  // 斜面2 の右: 柵と丸太が続き、山小屋の屋根を越えてまた柵へ
  { d: 832, u: 33, L: 28, t: 'fence', w: .13 }, { d: 872, u: 33, L: 22, t: 'log', w: .22 }, { d: 966, u: 33, L: 20, t: 'log', w: .22 }, { d: 998, u: 33, L: 24, t: 'fence', w: .13 },
  { d: 1071, u: 1, L: 20, t: 'log', w: .24, n: '一本橋' }, // 深い森の左: 大倒木
  { d: 1772, u: -25, L: 36, t: 'log', w: .46, n: '大倒木' }, { d: 1830, u: -25, L: 32, t: 'log', w: .46, n: '大倒木' },
  { d: 1988, u: -12, L: 32, t: 'pipe', w: .2 }, { d: 2240, u: 12, L: 26, t: 'fence', w: .13 },
  // パークの左: レールの列
  { d: 2436, u: -17, L: 24, t: 'box', w: .42, c: 0 }, { d: 2472, u: -17, L: 28, t: 'rail', w: .14, c: 1 }, { d: 2514, u: -17, L: 30, t: 'kink', w: .14, c: 0 }, { d: 2558, u: -17, L: 30, t: 'wave', w: .42, c: 1 }, { d: 2602, u: -17, L: 24, t: 'rainbow', w: .42, c: 0 },
  // 村の右: 階段の手すり
  { d: 2708, u: 20, L: 24, t: 'rail', w: .14, c: 1, n: '階段の手すり' }, { d: 2744, u: 20, L: 24, t: 'rail', w: .14, c: 0, n: '階段の手すり' }, { d: 2780, u: 20, L: 24, t: 'rail', w: .14, c: 1, n: '階段の手すり' },
];
export const NAME = { log: '丸太', pipe: 'パイプライン', fence: '木の柵', box: 'ボックス', rail: 'レール', kink: 'キンクレール', wave: 'ウェーブボックス', rainbow: 'レインボーボックス', zip: 'ジップライン' };
// ジャンプ台 [d, 横位置, 高さ, 半幅]。2380m より先はパークの右の列
const KICK = [[305, 7, 1.7, 8], [520, 4, 2.0, 9], [800, -4, 1.8, 9], [1044, 9, 1.8, 8], [2118, 9, 2.2, 9], [2468, 17, 1.5, 8], [2530, 17, 2.1, 9], [2594, 17, 1.6, 8]], ROLL = { d: 2500, u: 0, n: 3, p: 16, h: .9, w: 7 };
/** 高さデータにキッカーとウェーブを足す(地形を読み込んだ直後に一度だけ) */
export function shapePark() {
  const m = W.m, at = (d0, d1, f) => { for (let j = Math.floor((d0 - m.d0) / m.cell); j <= (d1 - m.d0) / m.cell; j++) for (let i = 0; i < m.nx; i++) { const d = m.d0 + j * m.cell, u = m.x0 + i * m.cell - cx(d), h = f(d, u); if (h) W.loc[j * m.nx + i] += h; } };
  for (const k of KICK) { const [kd, ku, kh, kw] = k; at(kd - 18, kd + 6, (d, u) => { const r = d - kd; return kh * (r < 0 ? Math.max(0, (r + 16) / 16) ** 1.9 : 1 - ss(0, 4.5, r)) * (1 - ss(kw * .6, kw, Math.abs(u - ku))); }); m.kick.push(k); }
  const R = ROLL; at(R.d, R.d + R.n * R.p, (d, u) => R.h * (.5 - .5 * Math.cos((d - R.d) / R.p * 2 * Math.PI)) * (1 - ss(R.w * .6, R.w, Math.abs(u - R.u))));
}
export const rails = [];
export function buildRails() {
  rails.length = 0; for (const o of LAY) {
    const x0 = cx(o.d) + o.u, x1 = cx(o.d + o.L) + o.u, l = Math.hypot(x1 - x0, o.L), tx = (x1 - x0) / l, tz = -o.L / l, r = { ...o, L: l, x0, z0: -o.d, tx, tz, yaw: Math.atan2(tx, -tz) }, g = s => height(x0 + tx * s, -o.d + tz * s);
    // 雪面を 2 次曲線でならし、どこでも雪から出る高さに持ち上げる
    const N = 20; let a = 0, b = 0, c = 0; { const S = [0, 0, 0, 0, 0], Y = [0, 0, 0]; for (let i = 0; i <= N; i++) { const q = i / N, y = g(q * l); for (let k = 0; k < 5; k++) S[k] += q ** k; for (let k = 0; k < 3; k++) Y[k] += y * q ** k; } const D = (p, q, r) => p[0] * (q[1] * r[2] - q[2] * r[1]) - q[0] * (p[1] * r[2] - p[2] * r[1]) + r[0] * (p[1] * q[2] - p[2] * q[1]), A = [S[0], S[1], S[2]], B = [S[1], S[2], S[3]], C = [S[2], S[3], S[4]], d = D(A, B, C); a = D(Y, B, C) / d; b = D(A, Y, C) / d; c = D(A, B, Y) / d; }
    const pf = q => o.t === 'rainbow' ? 1.25 * Math.sin(Math.PI * q) : o.t === 'wave' ? .42 * (1 - Math.cos(q * 6 * Math.PI)) * .5 : o.t === 'kink' ? .75 * (ss(.30, .38, q) - ss(.62, .80, q)) : 0, base = q => a + b * q + c * q * q + pf(q);
    let up = -9; for (let i = 0; i <= 40; i++) up = Math.max(up, g(i / 40 * l) + (o.t === 'log' ? .34 : .46) - base(i / 40)); const top = base(0) + up;
    r.y = s => { if (s >= 0) return base(Math.min(1, s / l)) + up; const e = g(s), k = ss(-RAMP, 0, s); return e + (top - g(0)) * k; };
    r.g = g; rails.push(r);
  }
  { const d0 = 1941, d1 = 2045, u = -8, x0 = cx(d0) + u, x1 = cx(d1) + u, L = Math.hypot(x1 - x0, d1 - d0), tx = (x1 - x0) / L, tz = (d0 - d1) / L, g = s => height(x0 + tx * s, -d0 + tz * s), a = g(0) + .5, b = g(L) + 1.3; rails.push({ d: d0, u, L, t: 'zip', w: .1, n: 'ジップライン', x0, z0: -d0, tx, tz, yaw: Math.atan2(tx, -tz), g, y: s => { const q = Math.max(0, s / L); return a + (b - a) * q - 6 * q * (1 - q) * .6; } }); } // y は足の高さ。索はその 2.15m 上
  return rails;
}
export const local = (r, p) => { const dx = p.x - r.x0, dz = p.z - r.z0; return [dx * r.tx + dz * r.tz, -dx * r.tz + dz * r.tx]; }; // [沿う距離, 右へのずれ]
