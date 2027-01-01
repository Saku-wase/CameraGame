// 深い森: 湖の岸から氷壁の上まで。大木、くぐれる大木のうろ、溝に渡った倒木、落ち葉の地面、木もれ日、鹿
import * as THREE from 'three';
import { W, cx, height, way, LANE, laneU, WOODS } from './world.js';
import { mat } from './shaders.js';
import { CULL } from './props.js';
import { rails } from './park.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2;
const rng = q => () => (q = q * 16807 % 2147483647) / 2147483647, [D0, D1] = WOODS, TR = LANE.findIndex(l => l.t === 'trunk'), BR = LANE.findIndex(l => l.t === 'brook');
/** 中央の道に横たわる、中をくぐれる大木。d: 入り口 L: 長さ R: 内側の半径 */
export const HOLLOW = { d: 1838, u: 0, L: 15, R: 2.75, y: 1.35 };
const onPath = (x, d, m = 0) => { const u = x - cx(d); if (Math.abs(u) < 9.5 + m) return true; for (const [i, w] of [[TR, 5.5], [BR, 7]]) if (d > LANE[i].d[0] && d < LANE[i].d[3] && Math.abs(u - laneU(i, d)) < w + m) return true; return false; };
/** 木を植え、落ち葉の色を地面に置く。tree(x, d, 大きさ) rock(x, d, 大きさ, 沈み) */
export function growWoods({ tree, rock, busy, nearRail, G }) {
  const r = rng(4711), at = [], giants = W.giants = [], put = (x, d, s, big = 0) => { if (busy(x, -d) || nearRail(x, -d, 4.5) || G.some(g => Math.abs(d - g.d) < 5 && Math.abs(x - g.x) < g.h + 1.2)) return; const up = big ? 6.2 + r() * 3.2 : 0; tree(x, d, s, up); at.push([x, d, s]); if (up) giants.push([x, d, s, up]); };
  // 道どうしのあいだ: 数は少なく、一本ずつ大きく
  for (let d = D0 + 4; d < D1 + 4; d += 6) for (const s of [-1, 1]) { if (r() < .2) continue; const e = d + (r() - .5) * 4, x = cx(e) + s * (12.5 + r() * 4); if (!onPath(x, e, 1)) r() < .8 ? put(x, e, 1.5 + r() * .7, 1) : put(x, e, .8 + r() * .7); }
  // 外側: 奥へ行くほど暗い森
  for (let d = D0 - 8; d < WOODS[1] + 14; d += 6) for (let u = 30; u < 118; u += 6) for (const s of [-1, 1]) { const e = d + (r() - .5) * 5, x = cx(e) + s * (u + (r() - .5) * 5); if (r() < .16 || onPath(x, e, 1.5)) continue; r() < (u < 74 ? .62 : .3) ? put(x, e, 1.5 + r() * .8, 1) : put(x, e, .8 + r() * 1.1); }
  // 若木
  for (let i = 0; i < 150; i++) { const d = D0 + r() * (D1 - D0), x = cx(d) + (r() < .5 ? -1 : 1) * (11 + r() * 34); if (!onPath(x, d, 1.2)) put(x, d, .2 + r() * .3); }
  for (let i = 0; i < 46; i++) { const d = D0 + r() * (D1 - D0), x = cx(d) + (r() < .5 ? -1 : 1) * (11 + r() * 30), s = .7 + r() * 1.5; if (!onPath(x, d, s + .6) && !busy(x, -d) && !nearRail(x, -d, 4) && !G.some(g => Math.abs(d - g.d) < 6 && Math.abs(x - g.x) < g.h + 1.5)) rock(x, d, s, .15); }
  const m = W.m, A = W.auxL; for (let j = Math.round((D0 + 6 - m.d0) / m.cell); j < (D1 - m.d0) / m.cell; j++) { const D = m.d0 + j * m.cell, c = cx(D); for (let i = Math.round((c - 110 - m.x0) / m.cell); i < (c + 110 - m.x0) / m.cell; i++) { const x = m.x0 + i * m.cell, u = Math.abs(x - c), q = (j * m.nx + i) * 4; A[q + 3] = Math.max(A[q + 3], (onPath(x, D) ? 58 : 130) * ss(D0 + 6, D0 + 30, D) * ss(D1, D1 - 20, D)); A[q + 1] *= 1 - .22 * ss(4, 16, u); } } for (const [x, d, s] of at) { const R = 2.2 + s * 2.4, i0 = Math.round((x - m.x0) / m.cell), j0 = Math.round((d - m.d0) / m.cell), K = Math.ceil(R / m.cell); for (let j = -K; j <= K; j++) for (let i = -K; i <= K; i++) { const X = m.x0 + (i0 + i) * m.cell, D = m.d0 + (j0 + j) * m.cell, q = ((j0 + j) * m.nx + i0 + i) * 4, k = 1 - ss(.3, R, Math.hypot(X - x, D - d)); A[q + 3] = Math.max(A[q + 3], 235 * k); A[q + 1] = Math.max(70, A[q + 1] * (1 - .30 * k)); } }
  // うろの両脇は固い
  { const H = HOLLOW; for (let s = 0; s <= H.L; s += 1.1) for (const k of [-1, 1]) { const d = H.d + s, x = cx(d) + H.u + k * (H.R + .55), y = height(x, -d); W.objs.push([x, y - 1, -d, .62, y + 3.6, '大木', 0]); } }
}
const BARK = `float gr=texture2D(tNoise,vP.xz*.21+vP.y*.13).g;if(vM<.5){vec4 t=tx(vUv,0.);s.alb=t.rgb*(.8+.6*gr);vec3 G=N;N=bumpN(N,vP,t.a*.06);float sn=smoothstep(.55,.80,G.y+(t.a-.5)*.22+(texture2D(tNoise,vP.xz*.5).g-.5)*.8);float mo=smoothstep(.45,.7,gr)*(1.-sn)*smoothstep(-.3,.5,G.y);s.alb=mix(s.alb,vec3(.10,.13,.035),mo*.6);s.alb=mix(s.alb,vec3(.88,.91,.95),sn);s.rough=.85;}
 else if(vM<1.5){vec4 t=tx(vUv*vec2(.7,.35),1.);s.alb=t.rgb*vec3(.72,.46,.28)*(.55+.7*gr);N=bumpN(N,vP,t.a*.06);s.rough=.9;s.ao=.6;}
 else if(vM<2.5){float q=length(vUv-.5)*2.;s.alb=mix(vec3(.74,.47,.24),vec3(.40,.22,.10),smoothstep(.15,.85,fract(q*46.+gr*2.5)));s.alb*=(.75+.5*gr)*(.55+.45*smoothstep(.02,.10,abs(fract(atan(vUv.y-.5,vUv.x-.5)*2.9+gr*.6)-.5)));s.rough=.9;}
 else{s.alb=vec3(.90,.925,.955);s.rough=.62;s.sss=.45;s.sssCol=vec3(.35,.5,.75);vec4 a=texture2D(tNoise,vP.xz*.7);N=normalize(N+vec3(a.r-.5,0.,a.g-.5)*.5);}`;
const geo = (P, U, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; };
const grid = (n, m, f) => { const P = [], U = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const [p, u] = f(i / n, j / m); P.push(...p); U.push(...u); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } return geo(P, U, I); };
export function woods(scene, shadow, inst, merge) {
  const c0 = CULL.length;
  const L = [], r = rng(99), n3 = (a, s) => Math.sin(a * 3 + s * .7) * .5 + Math.sin(a * 7 - s * 1.3) * .3 + Math.sin(a * 13 + s * 2.9) * .2;
  // ---- うろ: 外は樹皮、中は朽ちた木肌、口は年輪
  { const H = HOLLOW, c = s => { const d = H.d + s * H.L, x = cx(d) + H.u; return [x, height(x, -d) + H.y, -d]; }, N = 48, edge = (a, e) => (e ? 1 : -1) * (.5 + .45 * Math.sin(a * 2 + 1 + e * 2) + .3 * Math.sin(a * 5)) / H.L, sh = (R, k) => (s, t) => { const a = t * TAU, q = s < .01 ? edge(a, 0) : s > .99 ? edge(a, 1) : 0, S = s + q, p = c(S), ro = R + k * n3(a, S * H.L); return [[p[0] + Math.cos(a) * ro, p[1] + Math.sin(a) * ro, p[2]], [t * 7, S * H.L * .55]]; };
    const o = grid(14, N, sh(H.R + .62, .11)), i = grid(14, N, sh(H.R, .08)); i.index.array.reverse(); i.computeVertexNormals(); L.push([o, 0], [i, 1]);
    for (const e of [0, 1]) { const a = sh(H.R, .08), b = sh(H.R + .62, .11), g = grid(1, N, (s, t) => [(s ? b : a)(e, t)[0], [.5 + Math.cos(t * TAU) * (.38 + .12 * s), .5 + Math.sin(t * TAU) * (.38 + .12 * s)]]); if (!e) { g.index.array.reverse(); g.computeVertexNormals(); } L.push([g, 2]); }
    L.push([grid(12, 10, (s, t) => { const a = Math.PI * (.5 + (t - .5) * .62 * (.8 + .2 * Math.sin(s * 19))), p = c(s * .96 + .02), e = Math.min(t, 1 - t) * 2, ro = H.R + .58 + .42 * Math.sqrt(e) + .06 * Math.sin(s * 31); return [[p[0] + Math.cos(a) * ro, p[1] + Math.sin(a) * ro, p[2]], [s, t]]; }), 3]);
    // 折れた枝と根
    for (let k = 0; k < 4; k++) { const s = .15 + r() * .7, a = k & 1 ? .15 + r() * .5 : 2.5 + r() * .5, p = c(s), R = H.R + .5, A = V(p[0] + Math.cos(a) * R, p[1] + Math.sin(a) * R, p[2]), l = .8 + r() * 1.8; L.push([cone(A, A.clone().add(V(Math.cos(a) * l, Math.sin(a) * l + .3, (r() - .5) * l)), .24 + r() * .12, .07), 0]); } }
  // ---- 溝の上に渡った倒木(頭の上を通る)
  for (const [d, a, h] of [[1776, .35, 5.1], [1812, -.4, 5.5], [1846, .2, 4.9], [1868, -.15, 5.3]]) { const x = cx(d) + laneU(BR, d), z = -d, y = height(x, z) + h, l = 13, A = V(x - Math.cos(a) * l, y + 1.1, z - Math.sin(a) * l), B = V(x + Math.cos(a) * l, y - .5, z + Math.sin(a) * l); L.push([cone(A, B, .5, .34, 14), 0]); for (let k = 0; k < 7; k++) { const p = A.clone().lerp(B, .15 + r() * .7); L.push([cone(p, p.clone().add(V((r() - .5) * 1.6, .5 + r() * 1.5, (r() - .5) * 2)), .09, .02, 5), 0]); } }
  // ---- 巨木の幹: 枝は頭のずっと上から。根もとが広がり、道から森の奥まで見通せる
  { const g = grid(9, 12, (h, t) => { const a = t * TAU, y = -.6 + h * 11, f = Math.exp(-Math.max(0, y) * 1.3), R = .235 + .17 * (1 - h) + f * (.20 + .26 * Math.pow(Math.abs(Math.cos(a * 2.5 + .6)), 3)) + .025 * n3(a, y); return [[Math.cos(a) * R, y, Math.sin(a) * R], [t * 4, y * .5]]; }), K = [[g, 0]];
    for (let k = 0; k < 8; k++) { const y = 2.6 + k * .85, a = k * 2.4, l = .5 + r() * .9; K.push([cone(V(Math.cos(a) * .3, y, Math.sin(a) * .3), V(Math.cos(a) * l, y - .1 + r() * .3, Math.sin(a) * l), .05, .015, 5), 0]); }
    const A = new Float32Array(W.giants.flatMap(([x, d, s, up]) => [x, height(x, -d), -d, s])), U = new Float32Array(W.giants.map(g => g[3])); inst(scene, shadow, merge(K), { iPos: A, iUp: U }, U.length, 'float a0=iPos.x*3.7;p.xz=rot(a0)*p.xz;n.xz=rot(a0)*n.xz;p.y*=p.y>0.?(iUp+.8)/10.4:1.;p.xz*=iPos.w*.5;vC=p;', BARK); }
  inst(scene, shadow, merge(L), { iPos: new Float32Array(4) }, 1, 'vC=p;', BARK);
  // ---- 木もれ日: 太陽の方を向いた光の帯
  { const A = []; for (let i = 0; i < 46; i++) { const d = D0 + 6 + r() * (D1 - D0), x = cx(d) + (r() * 2 - 1) * 38; A.push(x, height(x, -d), -d, .5 + r()); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.instanceCount = A.length / 4;
    const m = new THREE.Mesh(g, mat(`attribute vec4 iPos;varying vec3 vP;varying vec2 vQ;varying float vS;void main(){vec3 D=normalize(vec3(uSunDir.x,.55,uSunDir.z));vec3 c=iPos.xyz+D*(position.y*24.-1.);vec3 s=normalize(cross(D,uCam-c));vP=c+s*position.x*iPos.w*3.4;vQ=vec2(position.x*2.,position.y);vS=iPos.w*7.;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
      `varying vec3 vP;varying vec2 vQ;varying float vS;void main(){if(vP.y<uClipY)discard;float L=distance(uCam,vP),e=1.-vQ.x*vQ.x;float n=texture2D(tNoise,vec2(vQ.x*.16+vS,vQ.y*.05+uTime*.006)).g;float a=e*e*smoothstep(.34,.72,n)*smoothstep(0.,.12,vQ.y)*smoothstep(1.,.45,vQ.y)*smoothstep(3.,14.,L)*smoothstep(150.,70.,L);a*=.35+.65*pow(sat(dot(normalize(vP-uCam),uSunDir)*.5+.5),3.);gl_FragColor=vec4(uSunCol*a*.11,0.);}`, { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation })); m.frustumCulled = false; m.renderOrder = 6; scene.add(m); shaft = m; }
  zipline(scene, shadow, inst, merge); deer(scene, shadow, inst, merge); parts = CULL.slice(c0); // 森から遠いときは描かない
}
let grip = null, parts = [], shaft = null, herd = null;
const cone = (a, b, r0, r1, S = 8) => { const v = b.clone().sub(a), l = v.length(), g = new THREE.CylinderGeometry(r1, r0, l, S, 1), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * Math.max(1, Math.round(r0 * 5)), U.getY(i) * l * .6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), v.normalize())); return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
// ---- ジップライン: 門、索、持ち手
function zipline(scene, shadow, inst, merge) {
  const r = rails.find(q => q.t === 'zip'), L = [], at = (s, l, y) => V(r.x0 + r.tx * s - r.tz * l, y, r.z0 + r.tz * s + r.tx * l), C = s => r.y(s) + 2.15, post = (s, l, top) => { const p = at(s, l, 0), y = height(p.x, p.z); L.push([cone(V(p.x, y - .6, p.z), at(s, l * .9, top), .17, .13, 10), 0]); W.objs.push([p.x, y - 1, p.z, .2, top, '柱', 0]); };
  for (const [s, w] of [[-1.2, 2.5], [r.L + 7, 2.2]]) { const top = C(Math.min(s, r.L)) + .5; for (const k of [-1, 1]) { post(s, k * w, top + .3); L.push([cone(at(s, k * w, top - 1.1), at(s, k * (w - 1), top), .08, .08, 7), 0]); } L.push([cone(at(s, -w - .5, top), at(s, w + .5, top), .15, .15, 10), 0], [new THREE.BoxGeometry(w * 2 + 1, .14, .36).rotateY(-r.yaw).translate(...at(s, 0, top + .2).toArray()), 3]); if (s < 0) for (const k of [-1, 1]) for (let i = 0; i < 2; i++) { const a = at(s + .22, k * (1.0 + i * .55), top - .05), b = a.clone(); b.y -= .55; L.push([new THREE.PlaneGeometry(.42, .55).rotateY(-r.yaw).translate(a.x, a.y - .3, a.z), 4]); } }
  { let p = null; for (let i = 0; i <= 40; i++) { const s = -1.2 + (r.L + 8.2) * i / 40, q = at(s, 0, s > r.L ? C(r.L) + (s - r.L) * .05 : C(s)); if (p) L.push([cone(p, q, .022, .022, 5), 5]); p = q; } }
  const F = BARK.replace('else{s.alb=vec3(.90', 'else if(vM>4.5){s.alb=vec3(.10,.105,.115);s.metal=.8;s.rough=.35;}else if(vM>3.5){s.alb=vec3(.95,.25,.03);s.rough=.6;s.sss=.5;s.sssCol=vec3(1.,.4,.1);}else{s.alb=vec3(.90'); inst(scene, shadow, merge(L), { iPos: new Float32Array(4) }, 1, 'vC=p;', F);
  const H = [[cone(V(-.3, 1.88, 0), V(.3, 1.88, 0), .022, .022, 8), 4], [cone(V(-.2, 1.88, 0), V(0, 2.10, 0), .012, .012, 5), 5], [cone(V(.2, 1.88, 0), V(0, 2.10, 0), .012, .012, 5), 5], [new THREE.BoxGeometry(.06, .16, .26).translate(0, 2.13, 0), 5]], A = new Float32Array(4), m = inst(scene, shadow, merge(H), { iPos: A }, 1, 'p.xz=rot(-iPos.w)*p.xz;n.xz=rot(-iPos.w)*n.xz;vC=p;', F); m.geometry.attributes.iPos.setUsage(THREE.DynamicDrawUsage); grip = { r, A, a: m.geometry.attributes.iPos, s: 1.5 };
}
// ---- 鹿: 近づくと跳ねて森の奥へ逃げる
function deer(scene, shadow, inst, merge) {
  const E = (x, y, z, a, b, c, m) => { const g = new THREE.SphereGeometry(1, 14, 10).scale(a, b, c).translate(x, y, z); return [g, m]; }, L = [E(.02, 1.02, 0, .55, .27, .21, 0), E(.38, 1.06, 0, .26, .29, .20, 0), E(-.40, 1.04, 0, .25, .26, .21, 0), [cone(V(.50, 1.10, 0), V(.82, 1.62, 0), .15, .085, 10), 0], E(.93, 1.70, 0, .17, .10, .085, 0), [cone(V(.98, 1.69, 0), V(1.17, 1.60, 0), .075, .045, 8), 0], E(1.17, 1.60, 0, .035, .035, .035, 2), E(-.66, 1.10, 0, .07, .11, .06, 1)];
  for (const s of [-1, 1]) { L.push([cone(V(.84, 1.76, s * .06), V(.74, 1.93, s * .20), .045, .012, 6), 0], E(.98, 1.73, s * .075, .018, .018, .012, 2)); const a = V(.86, 1.78, s * .05), b = V(.72, 2.10, s * .24), c = V(.86, 2.38, s * .34); L.push([cone(a, b, .022, .018, 5), 3], [cone(b, c, .018, .008, 5), 3], [cone(b, V(1.0, 2.18, s * .27), .014, .006, 5), 3], [cone(b.clone().lerp(c, .5), V(.68, 2.40, s * .34), .012, .005, 5), 3]); }
  // 脚: part 4〜7。付け根で振る
  for (const [i, x, z] of [[4, .40, .11], [5, .40, -.11], [6, -.46, .12], [7, -.46, -.12]]) { const b = x < 0 ? -.10 : 0; L.push([cone(V(x, .98, z), V(x + b, .50, z), x < 0 ? .12 : .085, .045, 7), i], [cone(V(x + b, .50, z), V(x + b * .3, .03, z), .042, .028, 7), i]); }
  const N = 5, A = new Float32Array(N * 4), K = new Float32Array(N * 2), H = [[1752, 15], [1760, 17], [1803, -14], [1862, 15.5], [1868, 13.5]];
  const m = inst(scene, shadow, merge(L), { iPos: A, iRun: K }, N, `float run=iRun.y,ph=iRun.x;if(vM>3.5){float i=vM-4.;vec2 c=vec2(i<1.5?.40:-.46,.98);float w=sin(ph+(i<1.5?0.:2.4)+mod(i,2.)*.5)*.85*run;p.xy=c+rot(w)*(p.xy-c);}else{float w=sin(ph+.9)*.10*run;p.xy=rot(w)*p.xy;if(run<.1&&p.x>.45){vec2 c=vec2(.45,1.1);float h=smoothstep(.1,.6,sin(uTime*.35+iPos.x))*1.55;p.xy=c+rot(h)*(p.xy-c);n.xy=rot(h)*n.xy;}}p.y+=abs(sin(ph*.5))*.45*run;p*=1.12;p.xz=rot(-iPos.w)*p.xz;n.xz=rot(-iPos.w)*n.xz;vC=position;`,
    `vec4 q=texture2D(tNoise,vC.xy*2.1+vC.z);if(vM<.5||vM>3.5){s.alb=mix(vec3(.23,.135,.075),vec3(.36,.24,.15),q.g);s.alb=mix(s.alb,vec3(.55,.47,.38),smoothstep(.95,.78,vC.y)*step(vM,.5)*.7);s.alb*=vM>3.5?mix(.45,1.,smoothstep(.1,.7,vC.y)):1.;s.sheen=.8;s.rough=.8;}else if(vM<1.5)s.alb=vec3(.8,.78,.74);else if(vM<2.5){s.alb=vec3(.015);s.rough=.2;}else{s.alb=vec3(.38,.29,.19);s.rough=.6;}`);
  for (const k of ['iPos', 'iRun']) m.geometry.attributes[k].setUsage(THREE.DynamicDrawUsage); herd = { m, A, K, H, L: [] }; resetWoods();
}
export function resetWoods() { if (!herd) return; herd.L = herd.H.map(([d, u], i) => ({ x: cx(d) + u, z: -d, yaw: i * 2.1, v: 0, ph: i, go: 0, s: Math.sign(u) })); }
/** 毎コマ。S: 滑走者 emit される 'deer' は、近くで鹿が逃げたとき */
export function stepWoods(S, dt) {
  if (grip) { const g = grip, r = g.r, z = S.rail === r; if (z) g.s = S.rs; else if (S.dist < 1900) g.s = 1.5; const q = Math.min(g.s, r.L); g.A.set([r.x0 + r.tx * q - (z ? r.tz * S.rl : 0), r.y(q), r.z0 + r.tz * q + (z ? r.tx * S.rl : 0), r.yaw + (z ? S.spin : 0)]); g.a.needsUpdate = true; }
  const on = S.dist > D0 - 260 && S.dist < D1 + 60; const far = S.dist > D0 - 420 && S.dist < D1 + 190; for (const m of parts) m.visible = far; if (shaft) shaft.visible = on; if (on && S.dist > D0 && !S.fin && Math.random() < dt * .10) S.emit('owl'); if (!herd) return; if (!on) return;
  herd.L.forEach((q, i) => { const a = q.x - S.p.x, b = q.z - S.p.z, r = Math.hypot(a, b); if (!q.go && r < 26 + S.speed * .5) { q.go = 1; if (S.ev && r < 40) S.emit('deer'); } if (q.go) { q.v = Math.min(10.5, q.v + 14 * dt); const w = Math.atan2(-.55, q.s), e = Math.atan2(Math.sin(w - q.yaw), Math.cos(w - q.yaw)); q.yaw += e * Math.min(1, dt * 5); q.x += Math.cos(q.yaw) * q.v * dt; q.z += Math.sin(q.yaw) * q.v * dt; q.ph += q.v * dt * 1.15; }
    herd.A.set([q.x, height(q.x, q.z), q.z, q.yaw], i * 4); herd.K.set([q.ph, Math.min(1, q.v / 7)], i * 2); });
  for (const k of ['iPos', 'iRun']) herd.m.geometry.attributes[k].needsUpdate = true;
}
