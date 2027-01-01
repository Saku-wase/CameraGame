// スワイプゲート: 旗門に架けた LED の矢印と、その下の雪に描いた矢印。くぐる瞬間に同じ向きへスワイプすると、加速と得点
import * as THREE from 'three';
import { mat } from './shaders.js';
import { cx, way, height } from './world.js';
import { inst, merge, CULL } from './props.js';
// [旗の距離, 分かれ道の番号(c は 1 本道、-1 は中央), 向き]
const SPOT = [[120, 'c', 'r'], [470, -1, 'l'], [470, 0, 'l'], [560, -1, 'u'], [560, 1, 'l'], [815, -1, 'r'], [815, 2, 'r'], [925, -1, 'l'], [1020, -1, 'u'], [1020, 3, 'l'], [1262, 'c', 'r'], [1345, 'c', 'l'], [1410, 'c', 'u'], [1758, -1, 'r'], [1758, 11, 'u'], [1886, -1, 'l'], [2105, -1, 'u'], [2105, 5, 'l'], [2175, -1, 'r'], [2245, 5, 'r'], [2450, -1, 'l'], [2692, -1, 'u'], [2692, 8, 'l'], [2692, 9, 'r'], [2776, -1, 'r']];
const BACK = .5, W2 = 2.5, L2 = 4.2, RE = 5.2; // 旗からのずれ、半幅、半長、受け付ける前後の幅(m)
export class Cues {
  constructor(scene, shadow, gates) {
    this.L = []; const P = [], U = [], K = [], I = [], NX = 10, NY = 14;
    for (const [gd, l, k] of SPOT) { const g = gates.find(g => Math.round(g.d) === gd && (g.l ?? 'c') === l); if (!g) continue; const d = g.d - BACK, at = e => g.x - cx(g.d) - way(g.d) + cx(e) + way(e), x = at(d), a = Math.atan2(at(d + 4) - at(d - 4), 8), c = Math.cos(a), s = Math.sin(a), o = P.length / 3, i = this.L.length;
      this.L.push({ x, d, k, c, s, hit: 0 });
      for (let p = 0; p <= NY; p++) for (let q = 0; q <= NX; q++) { const u = (q / NX * 2 - 1) * W2, v = (p / NY * 2 - 1) * L2, X = x + u * c + v * s, D = d + v * c - u * s; P.push(X, height(X, -D) + .09, -D); U.push(u, v); K.push(k === 'l' ? -1 : k === 'r' ? 1 : 0, i); }
      for (let p = 0; p < NY; p++) for (let q = 0; q < NX; q++) { const b = o + p * (NX + 1) + q; I.push(b, b + 1, b + NX + 1, b + 1, b + NX + 2, b + NX + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 2)); g.setIndex(I); g.computeBoundingSphere();
    // 看板: 細い柱 2 本と梁、光る板
    { const cyl = (a, b, r) => { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), g = new THREE.CylinderGeometry(r, r, d.length(), 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); return g.translate(...d.multiplyScalar(.5).add(new THREE.Vector3(...a)).toArray()); }, G = [];
      const X = 4.5, H = 6.1; for (const s of [-1, 1]) G.push([cyl([s * X, -1.5, 0], [s * X, H + .05, 0], .06), 0], [cyl([s * X, .05, 0], [s * X, 1.5, 0], .17), 2], [cyl([s * X, H - 1.2, 0], [s * (X - .9), H - .05, 0], .03), 0]); for (const y of [H, H - .3]) G.push([cyl([-X, y, 0], [X, y, 0], .035), 0]); for (let x = -X; x < X - .1; x += .75) G.push([cyl([x, H - .3, 0], [x + .75, H, 0], .018), 0]);
      G.push([new THREE.BoxGeometry(3.9, 1.32, .12).translate(0, H - 1, .02), 0], [new THREE.PlaneGeometry(3.72, 1.16).translate(0, H - 1, .16), 1], [new THREE.BoxGeometry(3.96, .07, .2).translate(0, H - .32, .02), 3]);
      const n = this.L.length, A = new Float32Array(this.L.flatMap(c => [c.x, Math.min(height(c.x + 4.5 * c.c, -c.d), height(c.x - 4.5 * c.c, -c.d), height(c.x, -c.d) + .2), -c.d, Math.atan2(c.s, c.c)])), K2 = new Float32Array(this.L.flatMap(c => [c.k === 'l' ? -1 : c.k === 'r' ? 1 : 0, 0]));
      this.sign = inst(scene, shadow, merge(G), { iPos: A, iK: K2 }, n, 'p.xz=rot(-iPos.w)*p.xz;n.xz=rot(-iPos.w)*n.xz;vC=vec3(iK,iPos.x);', `if(smoothstep(3.5,7.5,distance(vP,uCam))<=ign(gl_FragCoord.xy))discard;if(vM<.5){s.alb=vec3(.045,.05,.06);s.rough=.4;s.metal=.5;}else if(vM<1.5){vec2 q=(vUv-.5)*vec2(3.72,1.16);float t=uTime*1.7,a;if(abs(vC.x)>.5){float x=q.x*vC.x;a=step(fract((x+abs(q.y)*.95)/.93-t),.46)*step(abs(q.y),.50)*step(abs(x),1.74);a*=.30+.70*fract((x+1.9)/3.8-t*.5);}else{a=step(fract((q.y+abs(q.x)*.62)/.58-t),.50)*step(abs(q.x),.78);}
  vec2 c=q/.062,f=fract(c)-.5;float w=max(fwidth(c.x),fwidth(c.y));float dot_=mix(smoothstep(.46,.30,length(f)),.42,smoothstep(.35,.9,w));vec3 L=vC.y>.5?vec3(.6,8.,1.8):abs(vC.x)>.5?vec3(.9,5.5,8.5):vec3(9.,3.6,.35);s.alb=vec3(.012)+L*a*dot_*5.;s.rough=.5;}else if(vM<2.5){s.alb=vC.y>.5?vec3(.05,.55,.16):vec3(.9,.16,.03);s.rough=.7;}else{s.alb=vec3(.9,.92,.95);s.sss=.6;s.sssCol=vec3(.3,.5,.8);}`); CULL.splice(-2); this.kA = this.sign.geometry.attributes.iK; this.kA.setUsage(THREE.DynamicDrawUsage); }
    this.hit = { value: new Float32Array(32) };
    // 雪の色に掛け算するので、影も光も雪のまま染まる
    const m = mat(`attribute vec2 aK;uniform float uHit[32];varying vec2 vU,vQ;varying float vK,vH;varying vec3 vP;void main(){vU=uv;vQ=position.xz;vK=aK.x;vH=uHit[int(aK.y)];vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);gl_Position.z-=.00015*gl_Position.w;}`,
      `varying vec2 vU,vQ;varying float vK,vH;varying vec3 vP;
float arrow(vec2 p){float q=abs(p.x);float sh=max(q-.34,abs(p.y+.55)-.95);float hd=max(dot(vec2(q,p.y-1.55),vec2(.80,.60)),.30-p.y);return min(sh,hd);}
float chev(vec2 p){float y=p.y+abs(p.x)*.75;return max(abs(y)-.30,abs(p.x)-1.25);}
void main(){vec4 n=texture2D(tNoise,vQ*.23),n2=texture2D(tNoise,vQ*.9);vec2 p=vU;float d;
 if(abs(vK)>.5){p=vec2(-p.y*vK,p.x*vK);p*=vec2(.62,.84);d=arrow(p);}else{p*=vec2(.72,.62);d=min(chev(p-vec2(0.,-1.1)),min(chev(p-vec2(0.,.2)),chev(p-vec2(0.,1.5))));}
 float w=.10+fwidth(d);float a=smoothstep(w,-w,d+(n.g-.5)*.22+(n2.g-.5)*.10)*(.62+.38*n2.r);a=max(a,smoothstep(.55,.0,d)*.16*n.r);a*=smoothstep(260.,150.,distance(vP,uCam));
 vec3 dye=abs(vK)>.5?vec3(.05,.27,.92):vec3(1.,.30,.05);a*=1.-.75*vH;gl_FragColor=vec4(mix(vec3(1.),dye,a),1.);}`,
      { transparent: true, depthWrite: false, uniforms: { uHit: this.hit }, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor });
    m.extensions = { derivatives: true }; const e = new THREE.Mesh(g, m); e.frustumCulled = false; e.renderOrder = 2; scene.add(e); this.m = e;
  }
  mark(i, v) { this.hit.value[i] = v; this.kA.setY(i, v); this.kA.needsUpdate = true; }
  reset() { this.L.forEach((c, i) => { c.hit = 0; this.mark(i, 0); }); this.n = this.ok = this.just = 0; }
  /** 操作している人だけ。S.sq は直前のスワイプ { k, t } */
  step(S) {
    if (S.ai) return; const d = -S.p.z, q = S.sq; for (let i = 0; i < this.L.length; i++) { const c = this.L[i]; if (c.hit) continue; const a = d - c.d; if (a < -RE || a > RE + 8) continue; const x = S.p.x - c.x, v = a * c.c + x * c.s, u = x * c.c - a * c.s;
      if (v > RE) { c.hit = 2; this.n = 0; continue; } if (v < -RE || Math.abs(u) > W2 + .9 || !q || q.k !== c.k) continue;
      c.hit = 1; this.mark(i, 1); S.sq = null; this.n++; const just = Math.abs(v) < 2.5; this.ok++; if (just) this.just++; S.addScore((just ? 400 : 200) + 50 * Math.min(this.n - 1, 6), just ? 'ジャスト！' : 'スワイプゲート', just ? 1 : 0); S.addFlow(just ? .16 : .09); S.bumpCombo(); S.boost = Math.max(S.boost, just ? .7 : .35); S.emit('cue', { just, n: this.n }); if (this.n === 5) S.emit('goal', { k: 'cue' }); }
    if (q && S.time - q.t > .06) S.sq = null;
  }
}
