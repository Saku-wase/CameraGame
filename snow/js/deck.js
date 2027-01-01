// 地面の上に重なる滑れる面: 山小屋の屋根、木橋、木道。上にいるときだけ床になる
import * as THREE from 'three';
import { W, cx, height as ground, normal as gnormal } from './world.js';
export const DECKS = [], KEEP = [], NETS = []; // KEEP: 木や岩を置かない所 [x, d, 半径]
const B = new Map(), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const loc = (D, x, z) => { const dx = x - D.x0, dz = z - D.z0; return [dx * D.tx + dz * D.tz, -dx * D.tz + dz * D.tx]; };
export const frame = (d, u) => { const dx = cx(d + 10) - cx(d - 10), l = Math.hypot(dx, 20), tx = dx / l, tz = -20 / l, x0 = cx(d) + u, z0 = -d; return { x0, z0, tx, tz, P: (s, q, y = 0) => [x0 + tx * s - tz * q, y, z0 + tz * s + tx * q], g: (s, q) => ground(x0 + tx * s - tz * q, z0 + tz * s + tx * q) }; };
function add(D) { D.id = DECKS.length; DECKS.push(D); const a = D.P(D.a, 0), b = D.P(D.L, 0); for (let k = Math.floor((Math.min(a[2], b[2]) - 6) / 16); k <= (Math.max(a[2], b[2]) + 6) / 16; k++) (B.get(k) || B.set(k, []).get(k)).push(D); return D; }
/** 雪の積もった屋根。s: 0〜L が屋根、手前 7m は雪の坂 */
function roof(d, u, L = 13, w = 4.7) { const f = frame(d, u), y0 = f.g(0, 0) + 1.15, top = (s, l) => y0 - .14 * s - .30 * Math.abs(l) * ss(-3, 1, s); return add({ ...f, kind: 'roof', d, u, a: -8, L, w, y: (s, l) => s >= 0 ? top(s, l) : Math.max(f.g(s, l), f.g(s, l) * (1 - ss(-8, 0, s)) + top(s, l) * ss(-8, 0, s)) }); }
/** 止めてある車。手前の雪の坂から屋根に乗れる */
function car(d, u, L = 4.1, w = .92) { const f = frame(d, u), y0 = Math.max(f.g(0, 0), f.g(L, 0)) + 1.56, b = f.g(L / 2, 0); return add({ ...f, kind: 'car', d, u, b, a: -5, L, w, y: s => s >= 0 ? y0 : Math.max(f.g(s, 0), f.g(s, 0) * (1 - ss(-5, 0, s)) + y0 * ss(-5, 0, s)) }); }
/** 板張り。両端の高さをまっすぐ結ぶ(橋) か、雪面に沿って少し浮く(木道) */
function plank(d, u, L, w, kind) { const f = frame(d, u), n = Math.ceil(L), T = []; if (kind === 'bridge') { const a = f.g(0, 0) + .10, b = f.g(L, 0) + .12; for (let i = 0; i <= n; i++) T.push(a + (b - a) * i / n + .25 * Math.sin(Math.PI * i / n)); } else { const M = []; for (let i = 0; i <= n; i++) { let h = -1e9; for (const q of [-w, 0, w]) h = Math.max(h, f.g(i / n * L, q)); M.push(h); } for (let i = 0; i <= n; i++) { let s = 0, k = 0; for (let e = -4; e <= 4; e++) if (M[i + e] !== undefined) { s += M[i + e]; k++; } T.push(s / k + .30); } // 端は雪面にすりつける
    for (let i = 0; i < 10; i++) { const k = 1 - ss(0, 10, i); T[i] += (M[i] + .06 - T[i]) * k; T[n - i] += (M[n - i] + .06 - T[n - i]) * k; } }
  return add({ ...f, kind, d, u, a: 0, L, w, y: s => { const t = Math.min(n - .001, Math.max(0, s / L * n)), i = t | 0; return T[i] + (T[i + 1] - T[i]) * (t - i); } }); }
export function layDecks() {
  DECKS.length = 0; B.clear();
  roof(695, 15); roof(922, 33); roof(2327, -14); for (const d of [2708, 2752, 2796]) roof(d, -20); // 車道の手前の 2 軒、柵の列の途中、村の屋根づたい
  for (const [d, u] of [[229, 4], [229, -15], [1071, -9], [1071, 11], [2057, 5], [2057, -14]]) plank(d, u, 14, 1.5, 'bridge');
  plank(2150, -10, 78, 1.5, 'walk'); for (const d of [2812, 2821, 2830]) car(d, 18);
  for (const D of DECKS) for (let s = D.a - 22; s < D.L + (D.kind === 'roof' ? 24 : 6); s += 4) { const p = D.P(s, 0); KEEP.push([p[0], -p[2], D.w + 3]); }
}
/** y より下にある滑れる面を探す */
export function deckAt(x, z, y) { const L = B.get(Math.floor(z / 16)); if (!L) return null; for (const D of L) { const [s, l] = loc(D, x, z); if (s >= D.a && s <= D.L && Math.abs(l) <= D.w) { const h = D.y(s, l); if (y > h - .8 && h > ground(x, z)) return { D, s, l, h }; } } return null; }
export const floorH = (x, z, y) => { const k = deckAt(x, z, y); return k ? k.h : ground(x, z); };
export function floorN(x, z, o, y) { const k = deckAt(x, z, y); if (!k) return gnormal(x, z, o); const { D, s, l } = k, e = .3, a = (D.y(Math.min(D.L, s + e), l) - D.y(Math.max(D.a, s - e), l)) / (Math.min(D.L, s + e) - Math.max(D.a, s - e)), b = D.kind === 'roof' ? (D.y(s, l + e) - D.y(s, l - e)) / (2 * e) : 0; return o.set(-(a * D.tx - b * D.tz), 1, -(a * D.tz + b * D.tx)).normalize(); }
export const kept = (x, d) => KEEP.some(k => Math.abs(k[1] - d) < k[2] && Math.hypot(k[0] - x, k[1] - d) < k[2]);
