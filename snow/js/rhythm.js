// リズムモード: 曲の拍に合わせて進み、ターン・ジャンプ・技の入力が旋律になる
import * as THREE from 'three';
import { U, COMMON } from './shaders.js';
import { W, cx, width, height, normal } from './world.js';
import { rails } from './park.js';
import { mogul, mogulY, humps } from './objects.js';
const V3 = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = t => t * t * (3 - 2 * t), PI = Math.PI;
export const BPM = 112, BT = 60 / BPM, END = 208; const WIN = [.052, .098, .155]; // PERFECT / GREAT / OK (秒)

// ---------- 譜面 ----------
// l r: ターン  j: ジャンプ(放す)  u d g: 空中の技  f: 分かれ道
const alt = (a, b, s, k) => { const o = []; for (let i = a; i <= b + 1e-6; i += s) { o.push([i, k]); k = k === 'l' ? 'r' : 'l'; } return o; };
const JUMPS = [[20, 2, 300], [32, 4, 520], [48, 4, 760], [68, 2, 1090], [84, 4, 1330], [96, 2, 1556], [120, 8, 0], [140, 4, 2390], [152, 4, 2560], [172, 4, 2905], [188, 4, 3130]]; // 拍, 滞空(拍), 台の位置
const MAIN = [...alt(8, 18, 2, 'r'), ...alt(24, 30, 2, 'r'), [34, 'g'], [49, 'd'], ...alt(54, 60, 2, 'r'), ...alt(61, 64, 1, 'r'), [66, 'r'], [69, 'g'], [72, 'r'], [74, 'l'], [75, 'r'], [76, 'l'], [78, 'r'], [79, 'l'], [80, 'r'], [82, 'l'], [85, 'u'], [87, 'g'], [90, 'r'], [92, 'l'], [93, 'r'], [94, 'l'], [97, 'g'],
  ...alt(100, 110, 2, 'r'), ...alt(111, 116, 1, 'r'), [121, 'd'], [123, 'r'], [125, 'g'], [141, 'd'], [143, 'g'], ...alt(146, 150, 1, 'r'), [153, 'l'], [155, 'g'], [173, 'u'], [175, 'g'], ...alt(178, 184, 1, 'r'), [186, 'l'], [189, 'd'], [191, 'g'], ...alt(194, 204, 1, 'r')];
// 分かれ道: 選ぶ拍, 終わる拍, むずかしい道の側(-1 左 / 1 右), やさしい譜面, むずかしい譜面
const FORKS = [[38, 47, 1, alt(40, 46, 2, 'r'), alt(40, 46, 1, 'l')], [130, 139, -1, alt(132, 138, 2, 'l'), alt(132, 138, 1, 'r')], [158, 171, 1, alt(160, 170, 2, 'r'), alt(160, 170, 1, 'l')]];

// ---------- 曲 ----------
const CH = [[57, 64, 69, 72, 76], [53, 60, 69, 72, 77], [48, 64, 67, 72, 79], [55, 62, 67, 71, 74]], CB = [[53, 60, 69, 72, 77], [55, 62, 67, 71, 79], [52, 64, 67, 71, 76], [57, 64, 69, 72, 81]];
const MA = [76, 74, 72, 69, 72, 71, 69, 65, 67, 72, 76, 79, 74, 71, 67, 74], MB = [77, 76, 77, 81, 79, 77, 74, 79, 76, 74, 71, 76, 72, 76, 81, 84], hz = m => 440 * 2 ** ((m - 69) / 12);
const drop = b => b >= 128 || b >= 64 && b < 96, chord = b => (drop(b) ? CB : CH)[(Math.floor(b / 4) % 4 + 4) % 4];

export class Rhythm {
  constructor(sim, audio, spray) { this.S = sim; this.a = audio; this.on = false; this.spray = spray; this.cal = 0; this.built = false; }
  // ---------- 道筋 ----------
  build() {
    if (this.built) return; this.built = true; const rowsD = 4, NR = 865, NU = 81, U0 = -40;
    { let best = 0; for (let d = 2008; d < 2030; d += .5) { const g = height(cx(d), -d); if (g > best) { best = g; this.lip = d + .6; } } } const lips = JUMPS.map(([b, , k]) => [b, (k || this.lip) - .6]);
    // 拍 → 距離。踏み切りがちょうど拍に乗るように速さを変える
    const AL = this.AL = new Float32Array(1760); for (let i = 1; i < 1760; i++) AL[i] = AL[i - 1] + Math.hypot(2, cx(i * 2) - cx(i * 2 - 2)); const al = d => { const q = clamp(d / 2, 0, 1758.9), i = q | 0; return lerp(AL[i], AL[i + 1], q - i); };
    const K = [[-8, 6], [0, 7], [4, 32], [8, 88], ...lips, [128, 2212], [END, W.m.finish + 1], [END + 8, W.m.finish + 40], [END + 30, W.m.finish + 46]].map(([b, d]) => [b, al(d)]).sort((a, b) => a[0] - b[0]), n = K.length, s = [], m = []; for (let i = 0; i < n - 1; i++) s.push((K[i + 1][1] - K[i][1]) / (K[i + 1][0] - K[i][0])); for (let i = 0; i < n; i++) m.push(i === 0 ? 0 : i === n - 1 ? 0 : s[i - 1] * s[i] <= 0 ? 0 : 2 * s[i - 1] * s[i] / (s[i - 1] + s[i])); this.K = K; this.mK = m;
    // 障害物を行ごとに集める
    const ob = Array.from({ length: NR }, () => []), add = (x, d, r) => { const j = Math.round(d / rowsD); for (let k = -1; k <= 1; k++) if (ob[j + k]) ob[j + k].push([x - cx(d), r]); };
    for (const L of this.S.grid.values()) for (const o of L) if (Math.abs(o[0] - cx(-o[2])) < 52) add(o[0], -o[2], o[3]); for (const r of rails) for (let q = -10; q < r.L + 4; q += 3) add(r.x0 + r.tx * q, -(r.z0 + r.tz * q), .5); for (const [d, u, , R] of humps) for (let q = -4; q <= 4; q += 4) add(cx(d) + u, d + q, R * .35);
    const ku = JUMPS.map(([b, l, k], i) => { const q = W.m.kick.find(o => o[0] === k); return [lips[i][1], q ? q[1] : 0, this.dist(b + l)]; });
    const fz = FORKS.map(([a, b]) => [this.dist(a), this.dist(b)]);
    const solve = (pref, fix) => { const C = new Float32Array(NR * NU), F = new Int8Array(NR * NU); let prev = new Float32Array(NU);
      for (let j = 0; j < NR; j++) { const d = j * rowsD, w = width(d), k = ku.find(q => d > q[0] - 26 && d < q[2] + 5), cur = new Float32Array(NU), pf = pref(d), narrow = d > 820 && d < 1700 ? 3.1 : 4.2; for (let i = 0; i < NU; i++) { const u = U0 + i; let c = pf[1] * Math.abs(u - pf[0]) + Math.max(0, Math.abs(u) - w + 6) * 9; if (k) c += 60 * Math.abs(u - k[1]); if (d > 1420 && d < 2050) c += 6 * Math.abs(u); if (fix) { const q = fix(d); if (q !== null) c += 80 * Math.abs(u - q); } for (const [x, r] of ob[j]) { const e = narrow + 1.0 + r - Math.abs(u - x); if (e > 0) c += e * e * 5 + (e > narrow ? 60 : 0); } c += mogul(cx(d) + u, d)[0] * 1.2; let bm = 1e9, bk = 0; for (let t = -2; t <= 2; t++) { const y = i + t; if (y < 0 || y >= NU) continue; const v = prev[y] + t * t * 2.2; if (v < bm) { bm = v; bk = t; } } cur[i] = c + (j ? bm : Math.abs(u) * 50); F[j * NU + i] = bk; } prev = cur; }
      let i = prev.indexOf(Math.min(...prev)); const o = new Float32Array(NR); for (let j = NR - 1; j >= 0; j--) { o[j] = U0 + i; i += F[j * NU + i]; } const q = new Float32Array(NR); for (let j = 0; j < NR; j++) { let a = 0, b = 0; for (let t = -6; t <= 6; t++) { const w = Math.exp(-t * t / 9), y = clamp(j + t, 0, NR - 1); a += o[y] * w; b += w; } q[j] = a / b; } return q; };
    const fk = d => fz.findIndex(([a, b]) => d > a && d < b), lane = d => d > 830 && d < 1300 ? [13 * Math.sin(d / 38), 1.4] : [0, .05], side = s => d => { const i = fk(d); if (i < 0) return lane(d); const [a, b] = fz[i], t = (d - a) / (b - a); return [s * FORKS[i][2] * 12, t > .22 && t < .72 ? 1.6 : .1]; };
    this.B = [solve(side(-1))]; const E = this.B[0], ev = d => { const q = clamp(d / rowsD, 0, NR - 1.01), j = q | 0; return lerp(E[j], E[j + 1], q - j); }; this.B.push(solve(side(1), d => fk(d) < 0 ? ev(d) : null)); this.fz = fz;
    { const H = this.B[1]; for (let j = 0; j < NR; j++) { const d = j * rowsD, i = fk(d); let k = 0; if (i >= 0) { const [a, b] = fz[i], bt = this.dist(FORKS[i][0] + .4), be = this.dist(FORKS[i][1] - .3); k = ss(clamp((d - bt - 2) / 22, 0, 1)) * ss(clamp((be - d - 2) / 22, 0, 1)); } H[j] = lerp(E[j], H[j], k); } }
    // 音符。v: 0 どちらの道でも / 1 やさしい / 2 むずかしい
    const N = []; for (const [b, k] of MAIN) N.push({ b, k, f: -1, v: 0 }); for (const [b, l] of JUMPS) N.push({ b, k: 'j', f: -1, v: 0, l }); FORKS.forEach(([b, , , e, h], f) => { N.push({ b, k: 'f', f: -1, v: 0, i: f }); for (const [q, k] of e) N.push({ b: q, k, f, v: 1 }); for (const [q, k] of h) N.push({ b: q, k, f, v: 2 }); }); N.sort((a, b) => a.b - b.b || a.v - b.v); this.N = N;
    // 左右の振れ: 音符の拍で折り返す
    this.knots = [1, 2].map(v => { const L = N.filter(n => n.v === 0 || n.v === v), o = [[-9, 0], [4, 0]]; const T = L.filter(n => (n.k === 'l' || n.k === 'r') && !this.jumpAt(n.b)); T.forEach((n, i) => { const g = Math.min(n.b - (T[i - 1]?.b ?? -9), (T[i + 1]?.b ?? 999) - n.b), d = this.dist(n.b), A = (g < 1.5 ? 1.75 : 3.5) * (d > 820 && d < 1700 ? .8 : 1); o.push([n.b, n.k === 'r' ? -A : A]); }); for (const [b, l] of JUMPS) o.push([b - .7, 0], [b + l + .4, 0]); for (const [b] of FORKS) o.push([b, 0]); o.push([END - 1, 0], [END + 40, 0]); return o.sort((a, b) => a[0] - b[0]); });
    this.meshes();
  }
  /** 拍 → 距離(コースに沿った道のりで補間) */
  dist(b) { const s = this.arc(b), A = this.AL; let lo = 0, hi = A.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (A[m] <= s) lo = m; else hi = m; } return (lo + (s - A[lo]) / (A[hi] - A[lo])) * 2; }
  arc(b) { const K = this.K, m = this.mK; if (b <= K[0][0]) return K[0][1]; let i = 0; while (i < K.length - 2 && b > K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], t = Math.min(1, (b - K[i][0]) / h), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * K[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * K[i + 1][1] + (t3 - t2) * h * m[i + 1]; }
  jumpAt(b) { return JUMPS.find(j => b > j[0] && b < j[0] + j[1]); }
  variant(d) { const i = this.fz.findIndex(([a, b]) => d > a && d < b); return i < 0 ? 0 : this.ch[i] === 2 ? 1 : 0; }
  px(b, v) { const d = this.dist(b), q = clamp(d / 4, 0, this.B[0].length - 1.01), j = q | 0, B = this.B[v]; const L = this.knots[v]; let i = 0; while (i < L.length - 2 && b > L[i + 1][0]) i++; const t = clamp((b - L[i][0]) / Math.max(.01, L[i + 1][0] - L[i][0]), 0, 1); return cx(d) + lerp(B[j], B[j + 1], q - j) + lerp(L[i][1], L[i + 1][1], .5 - .5 * Math.cos(PI * t)); }
  ground(x, d) { const h = height(x, -d); return d > 1700 && d < 2018 ? Math.max(h, W.m.waterY - .02) : h; }
  /** 高さ。跳んでいる間は、着地がちょうど拍になる放物線 */
  py(b, v, k = 1) { const J = this.jumpAt(b); if (!J) return this.ground(this.px(b, v), this.dist(b)); const [a, l] = J, t = (b - a) / l, y0 = this.ground(this.px(a, v), this.dist(a)), y1 = this.ground(this.px(a + l, v), this.dist(a + l)), H = 9.4 * (l * BT) ** 2 / 8; return Math.max(this.ground(this.px(b, v), this.dist(b)) + .02, lerp(y0, y1, t) + 4 * H * k * t * (1 - t)); }
  // ---------- 見た目 ----------
  meshes() {
    const un = { ...U, tDepth: this.spray.uD, uRes: this.spray.uR, uIPV: this.spray.uInv, uBeat: this.uBeat = { value: -9 }, uCh: this.uCh = { value: new V3() }, uEn: this.uEn = { value: 0 } }, st = { uniforms: un, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };
    const OCC = `uniform sampler2D tDepth;uniform vec4 uRes;uniform mat4 uIPV;float occ(vec3 P,float s){s+=distance(P,uCam)*.11;vec2 sc=gl_FragCoord.xy*uRes.zw;vec4 w=uIPV*vec4(sc*2.-1.,texture2D(tDepth,sc).r*2.-1.,1.);return smoothstep(-s,-s*.3,distance(w.xyz/w.w,uCam)-distance(P,uCam));}`;
    const P = [], A = [], I = [], strip = (b0, b1, v, f) => { let p = -1; for (let b = b0; b <= b1 + 1e-6; b += 1 / 14) { const J = this.jumpAt(b), x = this.px(b, v), x2 = this.px(b + .05, v), d = this.dist(b), d2 = this.dist(b + .05), l = Math.hypot(x2 - x, d2 - d) || 1, nx = (d2 - d) / l, nz = (x2 - x) / l, w = .62, y = this.py(b, v) + (J ? .15 : .07), k = P.length / 3; for (const s of [-1, 1]) { const X = x + nx * s * w, D = d - nz * s * w; P.push(X, J ? y : Math.max(this.ground(X, D) + .07, y - .3), -D); A.push(b, s, f, J ? 1 : 0); } if (p >= 0) I.push(p, p + 1, k, p + 1, k + 1, k); p = k; } };
    let b = 4; FORKS.forEach(([a, e], i) => { strip(b, a, 0, 0); strip(a, e, 0, i * 2 + 1); strip(a, e, 1, i * 2 + 2); b = e; }); strip(b, END + 1, 0, 0);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I);
    const rib = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...st, vertexShader: COMMON + `attribute vec4 aA;uniform vec3 uCh;varying vec4 vA;varying vec3 vP;varying float vH;void main(){vA=aA;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);vH=0.;if(aA.z>.5){float f=floor((aA.z-1.)/2.),h=mod(aA.z-1.,2.);float c=f<.5?uCh.x:f<1.5?uCh.y:uCh.z;vH=h;if(c>.5&&abs(c-1.-h)>.5)gl_Position=vec4(2.,2.,2.,1.);}}`,
      fragmentShader: COMMON + OCC + `uniform float uBeat,uEn;varying vec4 vA;varying vec3 vP;varying float vH;void main(){float t=vA.x-uBeat;if(t<-.6||t>13.)discard;float e=1.-abs(vA.y);float ln=smoothstep(0.,.25,e)*.30+smoothstep(.35,.0,e)*smoothstep(0.,.08,e)*.9;float bt=abs(fract(vA.x+.5)-.5);float tick=smoothstep(.07,.03,bt);float run=smoothstep(.35,0.,abs(fract(vA.x*.5-uBeat*.5)-.5))*.35;vec3 c=mix(vec3(.02,.36,1.),vec3(1.,.26,.02),vH);float pu=exp(-fract(uBeat)*4.);float a=clamp(ln*1.3+tick*.9+run*step(.1,e),0.,1.)*smoothstep(13.,9.,t)*smoothstep(-.6,0.,t)*occ(vP,.7);c*=1.1+.9*pu+.5*uEn;gl_FragColor=vec4(c*a,a*.92);}` }));
    const n = this.N.length, q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); const iA = new Float32Array(n * 4), iB = this.iB = new Float32Array(n * 4); const ty = { l: 0, r: 1, u: 2, d: 3, j: 4, g: 5, f: 6 };
    this.N.forEach((o, i) => { o.id = i; const v = o.v === 2 ? 1 : 0, x = this.px(o.b, v); iA.set([x, this.py(o.b, v) + .95, -this.dist(o.b), o.b], i * 4); iB.set([ty[o.k], 0, 0, o.v ? o.f * 2 + o.v : 0], i * 4); }); q.setAttribute('iA', new THREE.InstancedBufferAttribute(iA, 4)); this.aB = new THREE.InstancedBufferAttribute(iB, 4); q.setAttribute('iB', this.aB); q.instanceCount = n;
    // iB: 種類, 結果(0 未 / 1 成功 / 2 失敗 / 3 消す), 判定した拍, 道
    const mk = new THREE.Mesh(q, new THREE.ShaderMaterial({ ...st, vertexShader: COMMON + `attribute vec4 iA,iB;uniform vec3 uCh;uniform float uBeat;varying vec2 vU;varying vec4 vB;varying float vT;varying vec3 vP;void main(){vB=iB;vT=iA.w-uBeat;vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),T=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);float far=clamp(distance(uCam,iA.xyz)/26.,1.,3.2);vU=position.xy*2.6;vP=iA.xyz+(R*vU.x+T*vU.y)*.98*far+vec3(0.,(far-1.)*1.1+.15,0.);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);bool h=iB.y>2.5||vT>9.||vT<-1.2;if(iB.w>.5){float f=floor((iB.w-1.)/2.),k=mod(iB.w-1.,2.);float c=f<.5?uCh.x:f<1.5?uCh.y:uCh.z;if(c>.5&&abs(c-1.-k)>.5)h=true;}if(h)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: COMMON + OCC + `uniform float uBeat;varying vec2 vU;varying vec4 vB;varying float vT;varying vec3 vP;
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,r=b-a;return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.));}
float arrow(vec2 p){return min(seg(p,vec2(-.42,0.),vec2(.42,0.)),min(seg(p,vec2(.42,0.),vec2(.05,.36)),seg(p,vec2(.42,0.),vec2(.05,-.36))));}
void main(){float k=vB.x,r=length(vU),d;vec2 p=vU;vec3 c;
 if(k<.5){d=arrow(vec2(-p.x,p.y));c=vec3(.08,.60,1.);}else if(k<1.5){d=arrow(p);c=vec3(1.,.38,.05);}else if(k<2.5){d=arrow(vec2(p.y,p.x));c=vec3(.20,.95,.35);}else if(k<3.5){d=arrow(vec2(-p.y,p.x));c=vec3(.20,.95,.35);}
 else if(k<4.5){vec2 q=vec2(abs(p.x),p.y);d=min(seg(q,vec2(0.,.45),vec2(.42,.08)),seg(q,vec2(0.,.02),vec2(.42,-.35)));c=vec3(1.,.78,.18);}else if(k<5.5){vec2 q=abs(p);d=seg(q,vec2(0.),vec2(.34));c=vec3(1.,.20,.70);}else{d=min(seg(vec2(abs(p.x),p.y),vec2(0.,-.40),vec2(0.,-.05)),min(seg(vec2(abs(p.x),p.y),vec2(0.,-.05),vec2(.42,.34)),seg(vec2(abs(p.x),p.y),vec2(.42,.34),vec2(.16,.34))));c=vec3(.95);}
 float aa=max(fwidth(r),.01);float a=0.;vec3 o=vec3(0.);float ap=smoothstep(9.,6.5,vT);
 if(vB.y<.5){float disc=smoothstep(.86+aa,.86-aa,r);float ring=smoothstep(.09+aa,.07,abs(r-.90));float gl=smoothstep(.16+aa,.12,d);
  a=disc*.90;o=vec3(.004,.010,.03)*a+c*disc*.22;o+=c*1.9*ring;a=max(a,ring);o=mix(o,mix(c,vec3(1.),.72)*2.8,gl*disc);a=max(a,gl);
  float R=.90+max(vT,0.)*.78;float cr=smoothstep(.055+aa,.03,abs(r-R))*step(0.,vT)*smoothstep(2.2,1.4,vT);o+=c*3.2*cr;a=max(a,cr*.8);float now=smoothstep(.16,0.,abs(vT));o+=c*ring*now*4.;a*=smoothstep(-.32,-.12,vT);o*=smoothstep(-.32,-.12,vT);}
 else{float t=uBeat-vB.z;if(vB.y<1.5){float R=.9+t*2.6;float w=.16*exp(-t*2.);float ring=smoothstep(w+aa,w*.4,abs(r-R));float f=exp(-t*4.5);o=c*ring*5.*f+mix(c,vec3(1.),.6)*3.*smoothstep(.14+aa,.10,d)*exp(-t*9.);a=ring*f*.5;}else{float f=exp(-t*3.);float m=max(smoothstep(.07+aa,.05,abs(r-.9)),smoothstep(.13+aa,.10,d));o=vec3(.30,.33,.38)*m*f;a=m*f;}}
 float z=occ(vP,1.6)*ap;gl_FragColor=vec4(o*z,a*z);if(a*z<.004&&dot(o,o)<1e-5)discard;}` }));
    rib.frustumCulled = mk.frustumCulled = false; rib.renderOrder = 1; mk.renderOrder = 2; this.vis = [rib, mk]; this.spray.scene.add(rib, mk); this.show(false);
  }
  show(v) { this.vis?.forEach(m => m.visible = v); }
  // ---------- 進行 ----------
  start() {
    this.build(); const S = this.S; this.on = true; this.show(true); this.t = -4 * BT; this.ch = [0, 0, 0]; this.uCh.value.set(0, 0, 0); for (const n of this.N) n.j = 0; for (let i = 0; i < this.N.length; i++) { this.iB[i * 4 + 1] = 0; this.iB[i * 4 + 2] = 0; } this.aB.needsUpdate = true;
    this.q = [0, 0, 0, 0]; this.combo = this.maxC = 0; this.en = .25; this.dev = this.dv = 0; this.hk = 1; this.air = null; this.act = []; this.sb = -4; this.lean = 0; this.held = 0; this.err = []; this.t0 = null; this.hard = 0; this.gT = 0; this.lt = performance.now();
    const c = this.a.on ? this.a.c : null; if (c) this.t0 = Math.max(c.currentTime + .12, 1.2) + 4 * BT; S.toGround = () => this.air ? Math.max(0, (this.air.e - this.t / BT) * BT) : 0; S.go = false; S.time = 0; this.place(-4, 1 / 60, true);
  }
  stop() { if (!this.on) return; this.on = false; this.show(false); delete this.S.toGround; }
  /** 途中の拍へ飛ぶ(確認用) */
  seek(b) { this.t = b * BT; for (const n of this.N) if (n.b < b) { n.j = 9; this.iB[n.id * 4 + 1] = 3; } this.place(b, 1 / 60, true); }
  get beat() { return this.t / BT; }
  has(n) { return n.v === 0 || (this.ch[n.f] || 1) === n.v; }
  update(rdt, inp) {
    const c = this.a.on ? this.a.c : null; this.t += rdt; const a = this.now(); if (a !== null) { const e = a - this.t; this.t += Math.abs(e) > .06 ? e : e * .12; } this.lt = performance.now(); const b = this.beat; if (c) this.music(c);
    this.uBeat.value = b; this.uEn.value = this.en;
    for (const n of this.N) { if (n.b > b + 1) break; if (!n.j && this.t - this.cal > n.b * BT + WIN[2] + .04) { if (!this.has(n)) { n.j = 9; continue; } this.judge(n, 3, 0); } }
    this.place(b, rdt, false, inp); return rdt;
  }
  /** 音の時計から見た、いまの曲の位置(秒) */
  now() { const c = this.a.on && !this.free ? this.a.c : null; return c && c.state === 'running' && this.t0 !== null ? c.currentTime - this.t0 - (c.outputLatency || c.baseLatency || 0) : null; }
  /** 入力の瞬間。k: l r u d g jp(押す) jr(放す) */
  press(k, ago, lag = 0) {
    if (!this.on) return; const tn = (ago === undefined ? this.now() ?? this.t + clamp((performance.now() - this.lt) / 1000, 0, .05) : this.t + ago) - clamp(lag, 0, .2) - this.cal; if (k === 'jp') this.held = 1; if (k === 'jr') this.held = 0; const m = k[0]; let best = null, be = WIN[2];
    for (const n of this.N) { const e = n.b * BT - tn; if (e > WIN[2]) break; if (n.j || !this.has(n) || -e > WIN[2]) continue; if (!(n.k === m || n.k === 'f' && (m === 'l' || m === 'r'))) continue; if (Math.abs(e) < be) { be = Math.abs(e); best = n; } }
    if (!best) return; if (best.k === 'f') this.choose(best.i, (m === 'l' ? -1 : 1) === FORKS[best.i][2] ? 2 : 1); this.err.push(tn - best.b * BT); this.judge(best, be < WIN[0] ? 0 : be < WIN[1] ? 1 : 2, m);
  }
  choose(i, v) { this.ch[i] = v; this.uCh.value.setComponent(i, v); this.S.emit('fork', { v }); if (v === 2) this.hard++; }
  judge(n, q, m) {
    const S = this.S, b = this.beat; n.j = q + 1; this.iB[n.id * 4 + 1] = q < 3 ? 1 : 2; this.iB[n.id * 4 + 2] = b; this.aB.needsUpdate = true; if (n.k === 'f' && q === 3) { this.choose(n.i, 1); n.j = 9; return; } this.q[q]++;
    if (q < 3) { this.combo++; this.maxC = Math.max(this.maxC, this.combo); this.en = clamp(this.en + [.045, .03, .01][q], 0, 1); const mul = (1 + Math.min(this.combo, 60) / 30) * (n.v === 2 ? 1.5 : 1); S.score += Math.round([1000, 650, 300][q] * mul); S.combo = 1 + Math.min(7, this.combo >> 3); this.voice(n, q); }
    else { if (this.combo > 7) this.a.tone({ f: 180, f2: 90, t: .25, v: .16, type: 'triangle' }); this.combo = 0; S.combo = 1; this.en = clamp(this.en - .14, 0, 1); if ((n.k === 'l' || n.k === 'r') && !this.air) this.dv += (n.k === 'r' ? -1 : 1) * 6.5; }
    S.comboT = 8; S.emit('hit', { q, k: n.k, combo: this.combo }); if (n.k === 'j') { this.hk = q < 3 ? 1 : .42; } if (q < 3 && this.air && 'udlrg'.includes(n.k)) { const l = this.air.e - .28 - b; if (n.k === 'g') { const T = S.kind === 'board' ? ['indy', 'melon', 'stale', 'nose', 'tail', 'mute'] : ['safety', 'mute', 'japan', 'tail', 'nose', 'cross']; S.gk = T[n.id % 6]; S.gh = 0; this.gT = Math.min(1.5, l); S.emit('grab', { k: S.gk }); } else this.act.push({ k: n.k, a: b, l: clamp(l, .5, 2) }); }
  }
  // 決めた入力が、そのまま主旋律になる
  voice(n, q) { const b = n.b, M = drop(b) ? MB : MA, i = ((Math.floor(b) % 16) + 16) % 16, m = M[i], v = [.20, .16, .11][q], o = this.a.mus; if (!this.a.on) return; const T = (f, t, vv, type, at = 0, lp) => this.a.tone({ f, t, v: vv, type, at, out: o, lp }); T(hz(m), .55, v, 'sawtooth', 0, 2600 + 2400 * this.en); T(hz(m) * 1.004, .55, v * .7, 'square', 0, 1900); T(hz(m + 12), .5, v * .45, 'triangle'); T(hz(m), .4, v * .28, 'triangle', BT * .75); T(hz(m), .3, v * .14, 'triangle', BT * 1.5); if (n.v === 2) T(hz(m + 7), .4, v * .5, 'sawtooth', 0, 2200); if ('udg'.includes(n.k)) chord(b).slice(1).forEach((c, k) => T(hz(c + 12), .5, .07, 'triangle', k * .035)); if (n.k === 'j') { this.a.burst({ f: 400, f2: 2600, t: .4, v: .4 }); chord(b).forEach(c => T(hz(c), .8, .06, 'sawtooth', 0, 3000)); } else this.a.burst({ f: 2300, f2: 900, t: .09, v: .22 }); }
  music(c) {
    const a = this.a, O = a.mus, T = (f, t, v, type, at, lp, f2, att) => a.tone({ f, t, v, type, at, lp, f2, out: O, a: att ?? .005 }); if (this.t0 + this.sb * BT < c.currentTime - .5) this.sb = Math.ceil((c.currentTime - this.t0) / BT * 4) / 4;
    while (this.t0 + this.sb * BT < c.currentTime + .22) { const b = this.sb, t = this.t0 + b * BT, st = Math.round(b * 4), s4 = ((st % 4) + 4) % 4, bar = ((Math.floor(b) % 4) + 4) % 4, C = chord(b), E = this.en; this.sb += .25; if (b < 0) { if (s4 === 0) T(b === -1 ? 1760 : 1320, .09, .22, 'square', t, 4000); continue; } if (b > END + 6) continue;
      const cave = b >= 97 && b < 109, fly = b >= 120 && b < 128, end = b >= END, D = drop(b), L = cave ? .3 : 1; if (end) { if (st === END * 4) [57, 64, 69, 72, 76, 81].forEach(m => T(hz(m), 5, .09, 'sawtooth', t, 1800)); continue; }
      if (s4 === 0 && bar === 0) for (const m of C.slice(0, 4)) for (const q of [-.07, .07]) T(hz(m + q), BT * 4.4, D ? .034 : .026, 'sawtooth', t, 700 + 1500 * E + (D ? 500 : 0), 0, D ? .06 : .4);
      if (fly) { if (b === 120) { a.burst({ f: 300, f2: 7000, t: BT * 7.8, v: .30, a: BT * 6.5, at: t - c.currentTime }); } if (b >= 124 && (b < 126 ? s4 % 2 === 0 : true)) a.hat(t, .05 + (b - 124) * .045, .07, 1800); continue; }
      if (s4 === 0 && b >= 4 && !(cave && bar % 2)) T(132, .26, .62 * L + .1, 'sine', t, 0, 43); if (s4 === 0 && bar % 2 && b >= 16 && !cave) { a.hat(t, .24, .15, 1700); a.hat(t, .10, .10, 3200); }
      if (b >= 8 && s4 === 2) a.hat(t, .10 * L, .06); if (E > .35 && !cave && s4 % 2) a.hat(t, .035, .03);
      if (b >= 8 && !cave && s4 !== 0) T(hz(C[0] - (C[0] > 54 ? 24 : 12)), BT * .24, D ? .24 : .18, 'sawtooth', t, 300 + 700 * E); if (cave && s4 === 0) T(hz(C[1 + (Math.floor(b) * 2) % 4] + 12), 1.6, .10, 'sine', t);
      if (E > .5 || D && E > .3) T(hz(C[[1, 2, 3, 4, 3, 2, 4, 3][((st % 8) + 8) % 8]] + 12), BT * .5, .035 + .03 * E, 'square', t, 1500 + 2500 * E); if (E > .78 && D && s4 === 0) T(hz(C[4] + 12), BT * .9, .05, 'sawtooth', t, 3600);
      if (b === 128 || b === 64 || b === 32) { a.hat(t, .30, 1.6, 6200); T(60, 1.2, .55, 'sine', t, 0, 32); } }
  }
  // ---------- 滑る人を拍の位置に置く ----------
  place(b, dt, first, inp) {
    const S = this.S, v = this.variant(this.dist(b)), d = this.dist(b), p0 = S.p.clone(), J = this.jumpAt(b); if (first) { this.dev = this.dv = 0; }
    // ミスで外へ流れ、ばねで戻る。左右入力で少しだけ寄れる
    const tg = inp && !J ? inp.steer * .45 : 0; for (let i = 0; i < 2; i++) { const h = dt / 2; this.dv += ((tg - this.dev) * 34 - this.dv * 8) * h; this.dev += this.dv * h; }
    const x = this.px(b, v) + this.dev, e = .10, ax = (this.px(b + e, v) - 2 * this.px(b, v) + this.px(b - e, v)) / (e * BT) ** 2; let y;
    if (J && b < END) { if (!this.air) { this.air = { e: J[0] + J[1], a: b }; S.on = false; S.air = 0; S.spin = S.flip = S.sv = S.fv = 0; S.charge = 0; this.act = []; S.emit('jump', { pw: 4 }); S.emit('take', {}); } y = this.py(b, v, this.hk); S.air = (b - this.air.a) * BT; }
    else { y = this.ground(x, d); if (this.air) { this.air = null; S.on = true; S.spin = S.flip = S.sv = S.fv = 0; S.gk = null; S.gh = 0; this.gT = 0; S.emit('land', { hit: J ? 3 : clamp(S.air * 3, 3, 7), air: S.air, sk: 0 }); if (S.air > 3) S.emit('drop'); S.bestAir = Math.max(S.bestAir, S.air); S.air = 0; this.hk = 1; } }
    if (this.air) { let sp = 0, fl = 0; for (const a of this.act) { const t = clamp((b - a.a) / a.l, 0, 1), q = lerp(t, ss(t), .6) * 2 * PI; if (a.k === 'l' || a.k === 'r') sp += (a.k === 'r' ? 1 : -1) * q; else fl += (a.k === 'd' ? 1 : -1) * q; } S.sv = (sp - S.spin) / dt; S.fv = (fl - S.flip) / dt; S.spin = sp; S.flip = fl; if (this.gT > 0) { this.gT -= dt / BT; S.gh += dt; } S.grab += ((this.gT > 0 ? 1 : 0) - S.grab) * Math.min(1, dt * 10); if (this.gT <= 0 && S.grab < .05) S.gk = null; } else S.grab *= Math.max(0, 1 - dt * 9);
    S.p.set(x, y, -d); if (first) { S.v.set(0, 0, -.01); S.yaw = Math.atan2(cx(d + 25) - cx(d), 25); } else if (dt > 1e-4) { const k = 1 - Math.exp(-dt * 26); S.v.lerp(S.p.clone().sub(p0).divideScalar(dt), k); }
    S.speed = S.v.length(); S.max = Math.max(S.max, S.speed); if (S.speed > 1) { const a = Math.atan2(S.v.x, -S.v.z) - S.yaw; S.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * (1 - Math.exp(-dt * 16)); }
    const ln = this.air ? 0 : clamp(Math.atan((ax + (tg - this.dev) * 12) / 26) * 1.15, -1, 1); this.lean += (ln - this.lean) * (1 - Math.exp(-dt * 15)); S.lean = this.lean; S.slip = ln * 3; S.carve = Math.abs(ln) * .8; S.dist = d; S.flow = this.en; S.go = d > 8; S.time = Math.max(0, this.t); S.water = d > 1700 && d < 2018 && height(x, -d) < W.m.waterY && !this.air ? 1 : 0; if (S.water || this.air) S.n.lerp(new V3(0, 1, 0), .1).normalize(); else normal(x, -d, S.n); S.onT = S.on ? 1 : 0;
    const nj = JUMPS.find(j => j[0] > b); S.charge = S.on && nj ? clamp((b - nj[0] + 2) / 2, 0, 1) * (this.held ? 1 : .45) : 0; S.tuck += ((S.speed > 30 && S.on ? .7 : 0) - S.tuck) * Math.min(1, dt * 3); S.mg = S.on ? mogul(x, d)[0] : 0; S.mh = S.mg ? mogulY(x, d) : 0; S.brake = 0; if (b > END && !S.fin) { S.fin = true; S.emit('finish'); }
  }
  /** 画面上の譜面。左の輪に重なる瞬間が拍 */
  lane(c) {
    const r = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (!w) return; if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } const x = c.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h);
    const b = (this.t - this.cal) / BT, X = h * .72, Y = h / 2, sp = (w - X - h * .3) / 5.6, R = h * .27, pu = Math.exp(-(((b % 1) + 1) % 1) * 5); x.fillStyle = 'rgba(8,18,34,.62)'; x.beginPath(); x.roundRect(0, h * .12, w, h * .76, h * .38); x.fill(); x.lineCap = x.lineJoin = 'round';
    for (let i = Math.ceil(b); i < b + 6; i++) { x.globalAlpha = .28 * Math.min(1, b + 5.8 - i); x.fillStyle = '#fff'; x.fillRect(X + (i - b) * sp - 1, h * (i % 4 ? .34 : .22), i % 4 ? 1 : 2, h * (i % 4 ? .32 : .56)); }
    x.globalAlpha = 1; x.strokeStyle = '#fff'; x.lineWidth = 3 + pu * 3; x.beginPath(); x.arc(X, Y, R + 4, 0, 7); x.stroke(); const COL = { l: '#1f9bff', r: '#ff7a1c', u: '#35d95f', d: '#35d95f', j: '#ffc83a', g: '#ff4fb8', f: '#f4f8fc' }, L = []; for (const n of this.N) { if (n.b > b + 5.8) break; if (n.b > b - .5 && (n.v === 0 || this.ch[n.f] === n.v)) L.push(n); }
    for (const n of L.reverse()) { const t = n.b - b, q = X + t * sp; if (n.j && n.j < 4 || n.j === 9) continue; x.globalAlpha = Math.min(1, (5.8 - t) * 2, n.j === 4 || t < 0 ? Math.max(0, 1 + t * 2.2) : 1) * (n.j === 4 ? .35 : 1); if (x.globalAlpha <= 0) continue; if (n.k === 'j') { const a = Math.max(X, q - 2 * sp); x.strokeStyle = this.held && t < 2 ? '#fff0b8' : 'rgba(255,200,58,.55)'; x.lineWidth = h * .16; if (q > a) { x.beginPath(); x.moveTo(a, Y); x.lineTo(q, Y); x.stroke(); } }
      x.fillStyle = COL[n.k]; x.beginPath(); x.arc(q, Y, R, 0, 7); x.fill(); x.strokeStyle = '#0b1626'; x.lineWidth = Math.max(2.5, h * .065); x.save(); x.translate(q, Y); const e = R * .5, k = n.k; x.beginPath(); if ('lrud'.includes(k)) { x.rotate({ r: 0, d: PI / 2, l: PI, u: -PI / 2 }[k]); x.moveTo(-e, 0); x.lineTo(e, 0); x.moveTo(e * .1, -e * .8); x.lineTo(e, 0); x.lineTo(e * .1, e * .8); } else if (k === 'j') { x.moveTo(-e, 0); x.lineTo(0, -e); x.lineTo(e, 0); x.moveTo(-e, e * .9); x.lineTo(0, -e * .1); x.lineTo(e, e * .9); } else if (k === 'g') { x.moveTo(-e * .8, -e * .8); x.lineTo(e * .8, e * .8); x.moveTo(e * .8, -e * .8); x.lineTo(-e * .8, e * .8); } else { x.moveTo(0, e); x.lineTo(0, .1 * e); x.lineTo(-e * .9, -e * .8); x.moveTo(0, .1 * e); x.lineTo(e * .9, -e * .8); } x.stroke(); x.restore(); }
    x.globalAlpha = 1;
  }
  acc() { const [a, b, c, d] = this.q, n = a + b + c + d; return n ? (a + b * .75 + c * .4) / n : 0; }
  rank() { const a = this.acc(); return a >= .95 ? 'S' : a >= .85 ? 'A' : a >= .7 ? 'B' : a >= .5 ? 'C' : 'D'; }
  /** お手本の自動演奏。sd: ばらつき(秒) miss: 失敗率 hard: むずかしい道 */
  auto(o = {}) { const t = this.t; for (const n of this.N) { if (n.j || !this.has(n)) continue; n.r ??= (Math.sin(n.id * 78.233) * 43758.5 % 1 + 1) % 1; if (n.b * BT + (n.r - .5) * 2 * (o.sd || 0) > t) { if (n.b * BT > t + .3) break; continue; } if (n.r < (o.miss || 0)) continue; const k = n.k === 'f' ? ((o.hard ? 1 : -1) * FORKS[n.i][2] > 0 ? 'r' : 'l') : n.k === 'j' ? 'jr' : n.k; this.press(k, 0); } }
}
