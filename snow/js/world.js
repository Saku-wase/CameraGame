// 地形データの読み込みと高さの問い合わせ(物理と描画で同じ B スプライン補間を使う)
import * as THREE from 'three';
const url = f => new URL('../assets/' + f, import.meta.url);
async function gz(f) {
  const r = await fetch(url(f)); if (!r.ok) throw new Error(f + ' ' + r.status);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
/** 画像を画素の並びとして読む */
async function pix(f) { const im = await createImageBitmap(await (await fetch(url(f))).blob(), { colorSpaceConversion: 'none' }), c = new OffscreenCanvas(im.width, im.height).getContext('2d', { willReadFrequently: true }); c.drawImage(im, 0, 0); const r = c.getImageData(0, 0, im.width, im.height); im.close(); return r; }
const json = f => fetch(url(f)).then(r => r.json());
function un16(buf, w, h, lo, hi) {
  const a = new Uint8Array(buf), sh = a[0], b = a.subarray(1), n = w * h, o = new Float32Array(n), q = new Int32Array(n), k = (hi - lo) * (1 << sh) / 65535; // 作り方は tools/pack_heights.py
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const z = b[i] << 8 | b[n + i], e = z & 1 ? -(z + 1) / 2 : z / 2; q[i] = 65535 & e + (x && y ? q[i - 1] + q[i - w] - q[i - w - 1] : x ? q[i - 1] : y ? q[i - w] : 0); o[i] = lo + q[i] * k; }
  return o;
}
function planar(buf, n, ch) { const b = buf.data, o = new Uint8Array(n * 4).fill(255); for (let c = 0; c < ch; c++) for (let i = 0; i < n; i++) o[i * 4 + c] = b[(c * n + i) * 4]; return o; }
const TY = { pos: Float32Array, uv: Float32Array, nor: Int16Array, col: Uint8Array, joint: Uint8Array, weight: Uint8Array, mat: Uint8Array };
const SZ = { pos: 3, uv: 2, nor: 3, col: 4, joint: 4, weight: 4, mat: 1 };
// 詰め方は tools/pack_meshes.mjs
const zz = v => v & 1 ? -(v + 1) / 2 : v / 2;
function unV(b, [at, mn, st], n, s, T, k) { const o = new T(n * s), m = n * s; for (let c = 0; c < s; c++) { let l = 0; for (let i = 0; i < n; i++) { const q = at + c * n + i; l += zz(b[q] << 8 | b[q + m]); if (st) { l &= 65535; o[i * s + c] = mn[c] + l * st[c]; } else o[i * s + c] = Math.min(l * k, 32767); } } return o; }
function unI(b, [at, n]) { const o = new Uint16Array(n); let h = 0; for (let i = 0; i < n; i++) { const v = o[i] = h - zz(b[at + i] << 8 | b[at + n + i]); if (v >= h) h = v + 1; } return new THREE.BufferAttribute(o, 1); }
/** 同じ頂点を使い、三角形の一覧だけを替えた形 */
export const light = (g, ix) => { const q = g.isInstancedBufferGeometry ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(ix); if (g.isInstancedBufferGeometry) q.instanceCount = g.instanceCount; return q; };
export async function loadMesh(name) {
  const [m, b] = await Promise.all([json(name + '.json'), gz(name + '.bin')]); const g = {};
  for (const p of m.parts) {
    const ge = new THREE.BufferGeometry();
    for (const k in SZ) if (p[k]) ge.setAttribute({ pos: 'position', nor: 'normal', uv: 'uv', col: 'aCol', joint: 'aJoint', weight: 'aWeight', mat: 'aMat' }[k],
      new THREE.BufferAttribute(unV(new Uint8Array(b), p[k], p.n, SZ[k], TY[k], k === 'nor' ? 64 : 1), SZ[k], k === 'nor' || k === 'weight' || k === 'col'));
    ge.setIndex(unI(new Uint8Array(b), p.idx)); g[p.name] = ge; if (p.lo) ge.lo = light(ge, unI(new Uint8Array(b), p.lo)); // 遠くと影のための軽い形(頂点は共通)
  }
  return { meta: m, geo: g };
}
export async function loadTex(f, srgb, aniso = 8) {
  const im = await createImageBitmap(await (await fetch(url(f))).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new THREE.Texture(im); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t;
}
/** 縦に n 枚並んだ色と高さの画像を、1 枚の配列テクスチャにまとめる */
export async function loadMats(d, h, aniso = 4) {
  const [a, b] = await Promise.all([d, h].map(pix));
  const w = a.width, o = new Uint8Array(a.data.buffer); for (let i = 3; i < o.length; i += 4) o[i] = b.data[i - 1]; const t = new THREE.DataArrayTexture(o, w, w, a.height / w);
  t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
const ftex = (d, w, h) => { const t = new THREE.DataTexture(d, w, h, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return t; };
const btex = (d, w, h) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

function unP(buf) { const h = new Float32Array(buf, 0, 8), b = new Uint8Array(buf, 32), n = b.length / 7, o = new Float32Array(n * 4); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) o[i * 4 + c] = h[c] + (b[c * 2 * n + i] << 8 | b[(c * 2 + 1) * n + i]) * h[4 + c]; o[i * 4 + 3] = h[3] + b[6 * n + i] * h[7]; } return o; } // 詰め方は tools/pack_props.py

export const W = {};
export async function loadWorld(tick) {
  const m = W.m = await json('world.json');
  const jobs = [gz('local.bin'), gz('far.bin'), pix('localaux.webp'), pix('faraux.webp'), gz('props.bin')].map(p => p.then(r => (tick(), r)));
  const [a, b, c, d, p] = await Promise.all(jobs);
  W.loc = un16(a, m.nx, m.nd, m.lo, m.hi); W.far = un16(b, m.fn, m.fn, m.flo, m.fhi);
  W.tLoc = ftex(W.loc, m.nx, m.nd); W.tFar = ftex(W.far, m.fn, m.fn);
  W.auxL = planar(c, m.nx * m.nd, 3); W.tAuxL = btex(W.auxL, m.nx, m.nd); W.tAuxF = btex(planar(d, m.fn * m.fn, 2), m.fn, m.fn);
  const pr = unP(p); W.trees = pr.subarray(0, m.trees * 4); W.rocks = pr.subarray(m.trees * 4);
}
const lut = (a, d) => { d = Math.min(Math.max(d / 10, 0), a.length - 1.001); const i = d | 0; return a[i] + (a[i + 1] - a[i]) * (d - i); };
export const cx = d => lut(W.m.cx, d), width = d => lut(W.m.w, d);
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 決まった場所の範囲 [始まり, 終わり]。洞窟・湖・氷壁は元の地形データから SHIFT m 手前に移してある */
export const SHIFT = 170, CAVE = [1480, 1636], LAKE = [1530, 1694], WOODS = [1706, 1930], WALL = [1936, 2020], PARK_D = [2380, 2660], TOWN = [2660, 2900], FINISH = 2900;
// 一本道の区間 [種類, 始まり, 終わり]。way(d) の線(中心線からの横位置)が滑る道になる
export const SEC = [['ridge', 80, 215], ['gorge', 1125, 1290]];
/** 分かれ道。広い斜面の中央は開けた雪面で、左右に難しいラインがある。d: [分かれる所, 道になる所, 終わる所, 合流する所] u: 中心線からの横位置 lv: 難しさ k: 雪の抵抗の倍率(中央は新雪で重く、難しい道ほど速い) */
export const LANE = [
  { t: 'wood', k: .68, d: [255, 350, 590, 695], u: -36, n: '木立の近道', lv: 2 }, { t: 'pipe', k: .8, d: [255, 350, 590, 695], u: 36, n: '沢のハーフパイプ', lv: 2 },
  { t: 'step', k: .74, d: [745, 835, 1000, 1088], u: -34, n: '崖の段々', lv: 3 }, { t: 'line', k: .76, d: [745, 835, 1000, 1088], u: 33, n: '柵と丸太と屋根', lv: 2 },
  { t: 'rock', k: .68, d: [1995, 2085, 2240, 2330], u: -36, n: '岩場の近道', lv: 3 }, { t: 'bank', k: .82, d: [1995, 2085, 2240, 2330], u: 36, n: 'ビッグバンク', lv: 1 },
  { t: 'rail', k: .72, d: [2388, 2430, 2605, 2655], u: -17, n: 'レールの列', lv: 2 }, { t: 'jump', k: .8, d: [2388, 2430, 2605, 2655], u: 17, n: 'ジャンプ台の列', lv: 2 },
  { t: 'roof', k: .62, d: [2650, 2702, 2822, 2878], u: -20, n: '屋根づたい', lv: 3 }, { t: 'alley', k: .66, d: [2650, 2702, 2822, 2878], u: 20, n: '路地と階段', lv: 2 },
  // 深い森。番号が変わらないように最後に足す
  { t: 'trunk', k: .72, d: [1708, 1756, 1878, 1926], u: -25, n: '大倒木の橋', lv: 3 }, { t: 'brook', k: .76, d: [1708, 1756, 1878, 1926], u: 25, n: '谷川の溝', lv: 2 },
];
// 道の曲がり方: [振れ幅, 波の長さ(rad あたり m), ゆるい揺れの幅]
export const WAVE = { ridge: [7, 30, 0], gorge: [7, 21, 0], wood: [6, 17, 0], pipe: [4, 27, 0], step: [2, 30, 0], rock: [6, 16, 0], bank: [9, 22, 0], brook: [4, 19, 0] };
/** 木や岩をかわして進む種類 */
const TIGHT = { wood: 1, rock: 1, gorge: 1 };
/** i 番の分かれ道の、中心線からの横位置 */
export const laneU = (i, d) => { const { t, d: [a, b, c, e], u } = LANE[i]; if (d <= a || d >= e) return 0; const w = WAVE[t]; return u * sst(a, b, d) * (1 - sst(c, e, d)) + (w ? w[0] * Math.sin(d / w[1]) * sst(b - 30, b + 10, d) * (1 - sst(c - 10, c + 30, d)) : 0); };
/** x がどの分かれ道の上にいるか。いなければ -1 */
export const laneAt = (x, d, m = 15, pad = 0) => { for (let i = 0; i < LANE.length; i++) { const q = LANE[i].d; if (d > q[1] - 45 - pad && d < q[2] + 45 + pad && Math.abs(x - cx(d) - laneU(i, d)) < m && Math.abs(laneU(i, d)) > 9) return i; } return -1; };
/** 分かれ道のある広い斜面か */
export const split = d => LANE.some(l => d > l.d[0] && d < l.d[3]);
const at = (d, m, f) => SEC.some(s => d > s[1] - m && d < s[2] + m && f(s[0]));
/** 道の決まった区間 / そのうち障害物を縫う区間。x を渡すと分かれ道も見る */
export const inSec = (d, m = 0, x) => at(d, m, () => true) || x !== undefined && laneAt(x, d, 15, m) >= 0;
export const inForest = (d, m = 0, x) => at(d, m, t => TIGHT[t]) || x !== undefined && TIGHT[LANE[laneAt(x, d, 15, m)]?.t] === 1;
export const secAt = (d, m = 0) => (SEC.find(s => d > s[1] - m && d < s[2] + m) || [])[0];
export const way = d => { let y = 0; for (const [t, a, b] of SEC) if (d > a - 40 && d < b + 40) { const k = Math.max(0, Math.min(1, (d - a + 40) / 40, (b + 40 - d) / 40)), [A, l, B] = WAVE[t]; y += k * k * (3 - 2 * k) * (A * Math.sin(d / l) + B * Math.sin(d / 41 + 1)); } return y; };
/** いちばん近い道(一本道か分かれ道)までの距離 */
export function route(x, d) { const u = x - cx(d), c = (cx(d + 2) - cx(d - 2)) / 4, D = (y, s) => Math.abs(u - y) / Math.hypot(1, c + s); let a = D(way(d), (way(d + 2) - way(d - 2)) / 4); LANE.forEach((l, i) => { if (d > l.d[0] && d < l.d[3]) a = Math.min(a, D(laneU(i, d), (laneU(i, d + 2) - laneU(i, d - 2)) / 4)); }); return a; }
const w0 = new Float64Array(4), w1 = new Float64Array(4);
function bs(f, w) { const a = 1 - f; w[0] = a * a * a / 6; w[1] = (3 * f * f * f - 6 * f * f + 4) / 6; w[2] = (3 * a * a * a - 6 * a * a + 4) / 6; w[3] = f * f * f / 6; }
function bic(D, w, h, u, v) {
  u = Math.min(Math.max(u, 1), w - 3.001); v = Math.min(Math.max(v, 1), h - 3.001); const i = u | 0, j = v | 0; bs(u - i, w0); bs(v - j, w1); let r = 0;
  for (let b = 0; b < 4; b++) { const o = (j + b - 1) * w + i - 1; r += w1[b] * (D[o] * w0[0] + D[o + 1] * w0[1] + D[o + 2] * w0[2] + D[o + 3] * w0[3]); } return r;
}
export function height(x, z) {
  const m = W.m, d = -z, u = (x - m.x0) / m.cell, v = (d - m.d0) / m.cell;
  if (u > 2 && v > 2 && u < m.nx - 4 && v < m.nd - 4) return bic(W.loc, m.nx, m.nd, u, v);
  return bic(W.far, m.fn, m.fn, (x - m.fx0) / m.fc, (d - m.fd0) / m.fc);
}
export function normal(x, z, o, e = .45) { o.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)); return o.normalize(); }
export function aux(x, z) { const m = W.m, u = Math.round((x - m.x0) / m.cell), v = Math.round((-z - m.d0) / m.cell); if (u < 0 || v < 0 || u >= m.nx || v >= m.nd) return [0, 255]; const i = (v * m.nx + u) * 4; return [W.auxL[i] / 255 * .9 - .1, W.auxL[i + 1]]; }

// 敷き詰め可能なノイズ: R=低周波 G=fbm B=細胞(ウォーリー) A=白色
export function noiseTex() {
  const N = 256, o = new Uint8Array(N * N * 4); let s = 1234567; const rnd = () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0, (s ^ s >>> 13) >>> 0) / 4294967296);
  const lay = c => { const g = new Float32Array(c * c); for (let i = 0; i < c * c; i++) g[i] = rnd() * 6.2832; return (x, y) => { x *= c / N; y *= c / N; const i = x | 0, j = y | 0, f = x - i, h = y - j, q = (a, b) => { const t = g[((j + b) % c) * c + (i + a) % c]; return Math.cos(t) * (f - a) + Math.sin(t) * (h - b); }, u = f * f * f * (f * (f * 6 - 15) + 10), v = h * h * h * (h * (h * 6 - 15) + 10); const a = q(0, 0), b = q(1, 0), cc = q(0, 1), d = q(1, 1); return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v; }; };
  const L = [4, 8, 16, 32, 64, 128].map(lay), C = 12, P = []; for (let i = 0; i < C * C; i++) P.push([(i % C + rnd()) * N / C, ((i / C | 0) + rnd()) * N / C]);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
    const lo = L[0](x, y) + .5 * L[1](x, y); let f = 0, a = 1; for (let k = 1; k < 6; k++) { f += a * L[k](x, y); a *= .55; }
    let m = 1e9; const ci = x / N * C | 0, cj = y / N * C | 0; for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) { const p = P[((cj + q + C) % C) * C + (ci + r + C) % C]; let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y); dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy); m = Math.min(m, dx * dx + dy * dy); }
    o[i] = 128 + lo * 150; o[i + 1] = 128 + f * 125; o[i + 2] = Math.min(255, Math.sqrt(m) * C / N * 235); o[i + 3] = rnd() * 255;
  }
  const t = new THREE.DataTexture(o, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

