// サンライズパーク: レールとボックスの配置、キッカーの造成。物理と描画が同じ線を使う
import { W, cx, height } from './world.js';
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const PARK = { d0: 2725, d1: 3228, medal: [5000, 12000, 22000] }, RAMP = 4;
// d=始まり u=中心線からの横位置 L=長さ w=半幅 c=色
export const LAY = [
  { d: 266, u: 9, L: 20, t: 'log', w: .22 }, { d: 126, u: 21, L: 32, t: 'pipe', w: .2 }, { d: 1098, u: 9, L: 20, t: 'pipe', w: .2 }, { d: 2076, u: -11, L: 36, t: 'pipe', w: .2 },
  // 続けて乗れる列(レールギャップ)、沢に渡した丸太、木の柵
  { d: 168, u: 21, L: 20, t: 'pipe', w: .2 }, { d: 244, u: -20, L: 30, t: 'fence', w: .13 }, { d: 504, u: -18, L: 30, t: 'fence', w: .13 }, { d: 720, u: -20, L: 32, t: 'fence', w: .13 }, { d: 1389, u: 2, L: 20, t: 'log', w: .24, n: '一本橋' }, { d: 2072, u: 14, L: 26, t: 'fence', w: .13 }, { d: 2106, u: 14, L: 22, t: 'fence', w: .13 }, { d: 3240, u: -7, L: 30, t: 'fence', w: .13 },
  { d: 1362, u: 5, L: 18, t: 'log', w: .22 },
  { d: 2748, u: -8, L: 26, t: 'box', w: .42, c: 0 }, { d: 2748, u: 8, L: 30, t: 'rail', w: .14, c: 1 },
  { d: 2888, u: 14, L: 38, t: 'kink', w: .14, c: 0 }, { d: 2992, u: -9, L: 34, t: 'wave', w: .42, c: 1 },
  { d: 2998, u: 9.5, L: 28, t: 'rainbow', w: .42, c: 0 }, { d: 3070, u: -12, L: 34, t: 'log', w: .24 }, { d: 3190, u: 4, L: 30, t: 'rail', w: .14, c: 1 },
];
export const NAME = { log: '丸太', pipe: 'パイプライン', fence: '木の柵', box: 'ボックス', rail: 'レール', kink: 'キンクレール', wave: 'ウェーブボックス', rainbow: 'レインボーボックス' };
const KICK = [[2836, -11, 1.5, 8], [2836, 10, 2.1, 9]], ROLL = { d: 3050, u: 5, n: 3, p: 16, h: 1.0, w: 7 };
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
  return rails;
}
export const local = (r, p) => { const dx = p.x - r.x0, dz = p.z - r.z0; return [dx * r.tx + dz * r.tz, -dx * r.tz + dz * r.tx]; }; // [沿う距離, 右へのずれ]
