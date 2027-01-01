// 斜面をにぎやかにするもの: 縫って滑る木立、岩の迷路、林の島、倒木、切り株、リフト
import * as THREE from 'three';
import { W, cx, width, height, normal, way, route, LANE, laneU, laneAt, WAVE, PARK_D, TOWN } from './world.js';
import { rails, local } from './park.js';
import { roomy } from './props.js';
import { STEPS, lip, ROADS, CREEKS, roadD, creekD } from './land.js';
import { kept } from './deck.js';
import { growWoods, woods } from './woods.js';
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = q => () => (q = q * 16807 % 2147483647) / 2147483647;
const kickWay = (d, u, m = 2, back = 48, len = 105) => W.m.kick.some(([kd, ku, , kw]) => d > kd - back && d < kd + len && Math.abs(u - ku) < kw + m);
// リフト [上の d, 下の d, 上の x, 下の x]。コースの右の外側を通り、最後の一本は村の広場で終わる
export const LIFT = [[92, 1050, 95, 80], [2000, 2600, 15, -22], [2664, 2924, -38, -116]]; const liftX = d => { for (const [a, b, x0, x1] of LIFT) if (d > a - 12 && d < b + 12) return x0 + (x1 - x0) * (d - a) / (b - a); return 1e9; };
const shut = (x, d) => kept(x, d) || d > 1380 && d < 1530 && Math.abs(x - cx(d)) < 19 || d > 1938 && d < 2000 && Math.abs(x - cx(d)) < 32 || (d > 2360 && d < 2390 || d > 726 && d < 760) && Math.abs(x - cx(d)) < 24 || ROADS.some(r => Math.abs(d - r.d) < 18 && Math.abs(d - roadD(r, x)) < 9.5 && Math.abs(x - r.x) < r.h + 12) || CREEKS.some(c => Math.abs(d - c[0]) < 12 && Math.abs(d - creekD(c, x)) < 5);
const nearRail = (x, z, m) => rails.some(r => { const [s, l] = local(r, { x, z }); return s > -34 && s < r.L + 40 && Math.abs(l) < m; });
/** 木・岩・倒木・切り株を植える。旗の道、ジャンプ台、レール、リフトの下は空ける */
export function plant(G) {
  // 道をふさぐ倒木は、木立と峡谷の、道がまっすぐになる所だけに置く。hop: [d, x, 道の傾き]
  const WOOD = LANE.findIndex(l => l.t === 'wood'), ROCK = LANE.findIndex(l => l.t === 'rock'), hop = []; W.hop = [];
  for (const [t, a, b, y] of [['gorge', 1125, 1290, way], ['wood', LANE[WOOD].d[1], LANE[WOOD].d[2], d => laneU(WOOD, d)]]) { const l = WAVE[t][1] * Math.PI, X = e => cx(e) + y(e); for (let n = Math.ceil((a + 30) / l); n * l < b - 20; n++) { const d = Math.round(n * l); if (shut(X(d), d) || d - (hop.filter(h => h[3] === t).at(-1)?.[0] || -99) < 60 || G.some(g => g.d > d - 9 && g.d < d + 16 && Math.abs(g.x - X(d)) < 9) || nearRail(X(d), -d, 6)) continue; hop.push([d, X(d), (X(d + 2) - X(d - 2)) / 4, t]); W.hop.push(d); } }
  const hopWay = (x, d) => hop.some(([h, hx, k]) => d > h - 3 && d < h + 30 && Math.abs(x - hx - k * (d - h)) < 3.2), one = (x, d) => d > 50 && d < 245 && Math.abs(x - cx(d) - way(d)) < 11 || d > 1095 && d < 1320 && Math.abs(x - cx(d) - way(d)) < 17;
  // 元からある木と岩: 木立の道の上、レールとジャンプ台の先を空ける
  const TR = 4.6, fix = a => { const o = []; for (let i = 0; i < a.length; i += 4) { const x = a[i], d = -a[i + 2]; if (d > 1688 && d < 1945 && Math.abs(x - cx(d)) < 124 || one(x, d) || shut(x, d) || rails.some(q => { const [s, l] = local(q, { x, z: -d }); return s > -24 && s < q.L + 42 && Math.abs(l) < 6; }) || hopWay(x, d) || laneAt(x, d, 18) === WOOD && (route(x, d) < TR + a[i + 3] * .7 || (i >> 2) % 3) || Math.abs(x - liftX(d)) < 5) continue; o.push(x, a[i + 1], a[i + 2], a[i + 3]); } return new Float32Array(o); }; W.trees = fix(W.trees); W.rocks = fix(W.rocks);
  const r = rnd(20261), T = [], cells = new Map(), key = (x, z) => (x >> 1) + ',' + (z >> 1), put = (x, z) => { cells.set(key(x, z), 1); }, busy = (x, z) => { if (shut(x, -z)) return true; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (cells.has(((x >> 1) + a) + ',' + ((z >> 1) + b))) return true; return false; };
  for (let i = 0; i < W.trees.length; i += 4) if (W.trees[i + 3] > .55) put(W.trees[i], W.trees[i + 2]); for (let i = 0; i < W.rocks.length; i += 4) put(W.rocks[i], W.rocks[i + 2]);
  const n = new THREE.Vector3(), free = (x, d, m = 1) => { const u = x - cx(d); if (d < 62 || d > PARK_D[0] - 20 && Math.abs(u) < 46 || d > 2850 || d > 1235 && d < 1960 || one(x, d) || !roomy(x, d, m) || Math.abs(x - liftX(d)) < 5.5 || kickWay(d, u) || nearRail(x, -d, 7) || G.some(g => Math.abs(d - g.d) < 17 && Math.abs(x - g.x) < g.h + 3)) return false; return !busy(x, -d) && normal(x, -d, n).y > .74; };
  const tree = (x, d, s, up = 0) => { T.push(x, height(x, -d) - .10 + up, -d, s); put(x, -d); };
  // 林の島: 斜面のふちと、道どうしのあいだに固まって立つ
  const isle = (d0, d1, step) => { for (let d = d0; d < d1; d += step * (.7 + r() * .6)) for (const s of [-1, 1]) { if (r() < .2) continue; const u = s * (17 + r() * (width(d) - 12)), R = 2.5 + r() * 4.5, c = 3 + r() * 9 | 0; for (let k = 0; k < c; k++) { const a = r() * 6.28, q = Math.sqrt(r()) * R, x = cx(d) + u + Math.cos(a) * q, e = d + Math.sin(a) * q * 1.4; if (free(x, e, 1)) tree(x, e, (.42 + r() * .72) * (k ? .9 : 1.12)); } } };
  isle(78, 1090, 8.5); isle(1960, 2380, 8.5);
  // 仕切り: 中央の雪面と左右の道のあいだに、切れ目のある木の列。切れ目からはどこでも乗り換えられる
  for (const i of [0, 1, 2, 3, 4, 5]) { const [, a, b] = LANE[i].d, s = Math.sign(LANE[i].u); for (let d = a - 20; d < b + 10; d += 3.4 + r() * 3) { if (Math.sin(d / 11 + i * 2) < -.25) continue; const x = cx(d) + s * (17.5 + r() * 4.5); if (Math.abs(x - cx(d) - laneU(i, d)) > 9 && !busy(x, -d) && !kickWay(d, x - cx(d)) && !nearRail(x, -d, 6) && !G.some(g => Math.abs(d - g.d) < 6 && Math.abs(x - g.x) < g.h + 1.5)) tree(x, d, .38 + r() * .55); } }
  // 木立: 道の両脇の小山に、まばらに立つ
  { const [, a, b] = LANE[WOOD].d, CELL = 7; for (let d = a - 12, j = 0; d < b + 12; d += CELL, j++) for (let v = -17 + (j & 1) * CELL / 2; v < 17; v += CELL) { const e = d + (r() - .5) * 2.6, x = cx(e) + laneU(WOOD, e) + v + (r() - .5) * 2.6, s = .45 + r() * .6; if (r() < .18 || Math.abs(x - cx(e)) < 17 || route(x, e) < TR + .6 || hopWay(x, e) || G.some(g => Math.abs(e - g.d) < 5 && Math.abs(x - g.x) < g.h + 1.2) || busy(x, -e)) continue; tree(x, e, s); } }
  // 両脇の森。コースの縁をはっきりさせる
  for (let i = 0; i < 9000; i++) { const up = r() < .62, d = up ? 66 + r() * 1020 : 1960 + r() * 880, s = r() < .5 ? -1 : 1, w = width(d), u = s * (w * .96 + r() * r() * 75), x = cx(d) + u, c = Math.sin(x * .061 + d * .017) + Math.sin(d * .053 - x * .023) + (r() - .5); if (c < (up ? .15 : -.2) || d > TOWN[0] - 10 && Math.abs(u) < 74 || !free(x, d, 1)) continue; tree(x, d, .5 + r() * r() * .85); }
  W.objs = []; const K = [], rock = (x, d, h, k = .05) => { K.push(x, height(x, -d) - h * k, -d, h); put(x, -d); };
  growWoods({ tree, rock, busy, nearRail, G });
  { const t = new Float32Array(W.trees.length + T.length); t.set(W.trees); t.set(T, W.trees.length); W.trees = t; }
  for (let i = 0; i < 190; i++) { const d = r() < .7 ? 90 + r() * 1000 : 1990 + r() * 380, x = cx(d) + (r() * 2 - 1) * width(d) * .98; if (free(x, d, 1)) rock(x, d, .5 + r() * r() * 1.7); }
  // 岩場: 背丈を超える岩を互い違いに並べる
  { const [, a, b] = LANE[ROCK].d; for (let d = a + 4, j = 0; d < b; d += 14, j++) for (const v of j & 1 ? [-15, 9] : [-9, 15]) { const e = d + (r() - .5) * 3, x = cx(e) + laneU(ROCK, e) + v + (r() - .5) * 2, s = 2 + r(); if (r() < .12 || route(x, e) < 4.6 + s * .72 || Math.abs(x - cx(e)) < 19 || G.some(g => Math.abs(e - g.d) < 6 && Math.abs(x - g.x) < g.h + s * .6 + .4)) continue; rock(x, e, s, .1); } }
  // 崖のふち: 道の両脇に岩。段差の位置が上からも分かる
  { const i = LANE.findIndex(l => l.t === 'step'); for (const sd of STEPS) for (const v of [-13.5, 13.5, -16]) { const u = laneU(i, sd) + v, d = lip(sd, u) - 1.2, s = 1 + r() * .7; if (Math.abs(u) > 17) rock(cx(d) + u, d, s, .25); } }
  { const q = new Float32Array(W.rocks.length + K.length); q.set(W.rocks); q.set(K, W.rocks.length); W.rocks = q; }
  // 倒木(跳び越えられる)と切り株。W.objs: x,底,z,半径,上端,名前,跳び越え点の対象か
  W.logs = []; W.stumps = []; const log = (x, d, L, a, R, top = 9) => { const dx = Math.cos(a) * L / 2, dz = Math.sin(a) * L / 2, y0 = height(x - dx, -d - dz) + R * .7, y1 = height(x + dx, -d + dz) + R * .7, ym = Math.min(height(x, -d) + top, Math.max((y0 + y1) / 2, height(x, -d) + R * .5)); W.logs.push([x, ym, -d, dx, (y1 - y0) / 2, dz, R]); const g = [x, x]; for (let k = -L / 2 + .3; k <= L / 2 - .2; k += .55) { const t = k / L * 2, y = ym + (y1 - y0) / 2 * t; W.objs.push([x + dx * t, y - R, -d + dz * t, R, y + R * .7, '倒木', W.logs.length]); put(x + dx * t, -d + dz * t); } };
  const any = () => r() < .68 ? 100 + r() * 980 : 1990 + r() * 380;
  for (let i = 0; i < 900 && W.logs.length < 22; i++) { const d = any(), x = cx(d) + (r() * 2 - 1) * width(d) * .9, L = 4.2 + r() * 2.8, a = (r() - .5) * .9; if (!free(x, d, 3) || W.logs.some(q => Math.hypot(q[0] - x, q[2] + d) < 26)) continue; log(x, d, L, a, .22 + r() * .10); }
  for (const [d, x, k] of hop) log(x, d, 6.4, Math.atan(k), .23, .32); // 道をふさぐ倒木
  for (let i = 0; i < 900 && W.stumps.length < 80; i++) { const d = any(), x = cx(d) + (r() * 2 - 1) * width(d) * .95; if (!free(x, d, 1)) continue; const s = .75 + r() * .7, y = height(x, -d); W.stumps.push([x, y, -d, s]); W.objs.push([x, y, -d, .30 * s, y + .68 * s, '切り株', 0]); put(x, -d); }
}
// ---------- 形 ----------
const cyl = (a, b, r0, r1, S = 8) => { const v = b.clone().sub(a), l = v.length(), g = new THREE.CylinderGeometry(r1, r0, l, S, 1), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * Math.max(1, Math.round(r0 * 6.28)), U.getY(i) * l); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())); return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
const box = (w, h, l, x, y, z) => new THREE.BoxGeometry(w, h, l).translate(x, y, z), V = (x, y, z) => new THREE.Vector3(x, y, z);
const WOOD = `float gr=texture2D(tNoise,vec2(vUv.x*2.,vUv.y*.35)).g;if(vM<.5){vec4 t=tx(vUv*vec2(1.,.8),0.);s.alb=t.rgb*(.75+.6*gr);vec3 G=N;N=bumpN(N,vP,t.a*.03);float sn=smoothstep(.60,.84,G.y+(t.a-.5)*.25+(texture2D(tNoise,vP.xz*.6).g-.5)*.9);s.alb=mix(s.alb,vec3(.88,.91,.95),sn);s.rough=.8;}else if(vM<1.5){float q=length(vUv-.5);s.alb=mix(vec3(.62,.44,.26),vec3(.40,.26,.14),step(.5,fract(q*16.+gr*.6)));s.rough=.85;}else{s.alb=vec3(.90,.925,.955);s.rough=.62;s.sss=.45;s.sssCol=vec3(.35,.5,.75);vec4 a=texture2D(tNoise,vP.xz*.9);N=normalize(N+vec3(a.r-.5,0.,a.g-.5)*.4);}`;
/** 倒木・切り株・リフトを置く。戻り値は毎コマの更新 */
export function objects(scene, shadow, inst, merge) {
  { const L = []; W.logs.forEach(([x, y, z, dx, dy, dz, R], i) => { const a = V(x - dx, y - dy, z - dz), b = V(x + dx, y + dy, z + dz); L.push([cyl(a, b, R, R * .72, 11), 0]); const e = b.clone().sub(a).normalize(); for (const [p, q, f] of [[a, R, -1], [b, R * .72, 1]]) { const c = new THREE.CircleGeometry(q * .98, 11); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), e.clone().multiplyScalar(f))); c.translate(p.x + e.x * f * .012, p.y + e.y * f * .012, p.z + e.z * f * .012); L.push([c, 1]); } const rr = rnd(i * 91 + 7); for (let k = 0; k < 6; k++) { const t = .3 + rr() * .65, p = a.clone().lerp(b, t), n = V((rr() - .5) * .8, .5 + rr() * .7, (rr() - .5) * 1.8).normalize(); L.push([cyl(p, p.clone().addScaledVector(n, R + .25 + rr() * .55), .045, .015, 5), 0]); } });
    inst(scene, shadow, merge(L), { iPos: new Float32Array(4) }, 1, 'vC=p;', WOOD); }
  { const cap = new THREE.SphereGeometry(.36, 12, 6, 0, 6.2832, 0, 1.5708).scale(1, .62, 1).translate(0, .50, 0), g = merge([[new THREE.CylinderGeometry(.27, .36, .75, 11, 1).translate(0, .16, 0), 0], [cap, 2]]), A = new Float32Array(W.stumps.flat()); inst(scene, shadow, g, { iPos: A }, W.stumps.length, 'p*=iPos.w;float q=iPos.x*3.;p.xz=rot(q)*p.xz;n.xz=rot(q)*n.xz;vC=p;', WOOD); }
  woods(scene, shadow, inst, merge);
  // リフト: 柱、2 本の索、動く椅子
  const L = [], ways = []; for (const [a, b] of LIFT) {
    const N = Math.round((b - a) / 62), P = [], dir = V(liftX(b) - liftX(a), 0, -(b - a)).normalize(), side = V(-dir.z, 0, dir.x); for (let i = 0; i <= N; i++) { const d = a + (b - a) * i / N, x = liftX(d), y = height(x, -d); P.push(V(x, y + 8.6, -d)); const B = V(x, y - .5, -d), T = V(x, y + 8.9, -d); L.push([cyl(B, T, .27, .19, 12), 0]); L.push([cyl(T.clone().addScaledVector(side, -2.3), T.clone().addScaledVector(side, 2.3), .10, .10, 7), 0]); L.push([new THREE.CylinderGeometry(.62, .85, .9, 12, 1).translate(x, y + .1, -d), 2]); L.push([new THREE.CylinderGeometry(.42, .42, 1.8, 12, 1).translate(x, y + 1.35, -d), 3]); for (const g of [-1, 1]) for (const f of [-.55, 0, .55]) { const c = T.clone().addScaledVector(side, 2.1 * g).addScaledVector(dir, f); L.push([cyl(c.clone().addScaledVector(side, -.05), c.clone().addScaledVector(side, .05), .19, .19, 9), 1]); } W.objs.push([x, y, -d, .44, y + 9, 'リフトの柱', 0]); }
    for (const g of [-1, 1]) for (let i = 0; i < N; i++) { let p = P[i].clone().addScaledVector(side, 2.1 * g); for (let k = 1; k <= 6; k++) { const t = k / 6, q = P[i].clone().lerp(P[i + 1], t).addScaledVector(side, 2.1 * g); q.y -= 4 * t * (1 - t) * 1.1; L.push([cyl(p, q, .026, .026, 5), 1]); p = q; } }
    ways.push({ P, side, N, yaw: Math.atan2(dir.x, -dir.z), len: b - a });
  }
  inst(scene, shadow, merge(L), { iPos: new Float32Array(4) }, 1, 'vC=p;', `if(vM<.5){s.alb=vec3(.34,.37,.40);s.metal=.6;s.rough=.45;float fr=smoothstep(.45,.7,texture2D(tNoise,vP.xy*.5).g)*smoothstep(-.2,.6,-N.z);s.alb=mix(s.alb,vec3(.86),fr*.6);}else if(vM<1.5){s.alb=vec3(.05);s.rough=.5;s.metal=.5;}else if(vM<2.5){s.alb=vec3(.9,.92,.95);s.rough=.6;}else{float st=step(.5,fract(vUv.y*2.+vUv.x*3.));s.alb=mix(vec3(.93,.50,.02),vec3(.03),st);s.rough=.8;}`);
  const cg = merge([[cyl(V(0, 0, 0), V(0, -1.9, -.1), .035, .035, 6), 1], [box(1.9, .07, .52, 0, -2.42, .12), 0], [box(1.9, .55, .06, 0, -2.10, -.16), 0], [cyl(V(-.95, -1.88, -.1), V(.95, -1.88, -.1), .03, .03, 6), 1], [cyl(V(-.95, -1.88, -.1), V(-.95, -2.42, .35), .025, .025, 6), 1], [cyl(V(.95, -1.88, -.1), V(.95, -2.42, .35), .025, .025, 6), 1], [box(1.8, .06, .45, 0, -2.36, .10), 2], [box(.16, .22, .42, 0, .03, 0), 1]]);
  const C = []; ways.forEach((w, k) => { const n = Math.round(w.len / 21); for (let i = 0; i < n * 2; i++) C.push([k, i < n ? 1 : -1, (i % n) / n]); }); const A = new Float32Array(C.length * 4), q = V(0, 0, 0);
  const move = t => { C.forEach(([k, g, o], i) => { const w = ways[k], f = (((o + g * t * 2.3 / w.len) % 1 + 1) % 1) * w.N, j = Math.min(w.N - 1, f | 0), e = f - j; q.copy(w.P[j]).lerp(w.P[j + 1], e).addScaledVector(w.side, 2.1 * g); A[i * 4] = q.x; A[i * 4 + 1] = q.y - 4 * e * (1 - e) * 1.1; A[i * 4 + 2] = q.z; A[i * 4 + 3] = w.yaw + (g > 0 ? 0 : Math.PI); }); }; move(0);
  const m = inst(scene, shadow, cg, { iPos: A }, C.length, `float sw=sin(uTime*1.1+iPos.z*.2)*.035;p.z+=p.y*sw;p.xz=rot(iPos.w)*vec2(p.x,-p.z);n.xz=rot(iPos.w)*vec2(n.x,-n.z);vC=p;`, `if(vM<.5){s.alb=vec3(.02,.12,.42);s.rough=.45;s.coat=.4;}else if(vM<1.5){s.alb=vec3(.40);s.metal=.8;s.rough=.4;}else{s.alb=vec3(.9,.92,.95);s.rough=.6;}`);
  const at = m.geometry.attributes.iPos; at.setUsage(THREE.DynamicDrawUsage); return t => { move(t); at.needsUpdate = true; };
}
