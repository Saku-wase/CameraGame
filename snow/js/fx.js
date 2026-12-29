// 滑り跡(雪面を実際にへこませるテクスチャ)と雪煙・氷の粒
import * as THREE from 'three';
import { U, COMMON, SHADOW, depthMat } from './shaders.js';
import { height } from './world.js';
const SZ = 48;
export class Trail {
  constructor(r, res = 2048) {
    this.r = r; this.res = res; this.rt = new THREE.WebGLRenderTarget(res, res, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }); U.tTrail.value = this.rt.texture;
    this.max = 64; this.a = new Float32Array(this.max * 9 * 4 * 1); const g = new THREE.BufferGeometry(); this.p = new Float32Array(this.max * 9 * 12); this.q = new Float32Array(this.max * 9 * 16); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aD', new THREE.BufferAttribute(this.q, 4)); const ix = []; for (let i = 0; i < this.max * 9; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); g.setIndex(ix); this.g = g;
    const m = new THREE.ShaderMaterial({ vertexShader: `attribute vec4 aD;varying vec4 vD;void main(){vD=aD;gl_Position=vec4(position.xy*2.-1.,0.,1.);}`, fragmentShader: `varying vec4 vD;void main(){float a=abs(vD.x);float t=smoothstep(1.,.42,a)*vD.z;float b=smoothstep(.92,1.12,a)*smoothstep(1.9,1.25,a)*vD.w;gl_FragColor=vec4(t,b,vD.w*smoothstep(1.9,.6,a),1.);}`, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide });
    this.s = new THREE.Scene(); this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.s.add(this.m); this.c = new THREE.Camera(); this.n = 0; this.tx = null; this.reset();
  }
  reset() { const r = this.r, cc = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0, 1); this.rt.scissorTest = false; r.setRenderTarget(this.rt); r.clear(true, false, false); r.setRenderTarget(null); r.setClearColor(cc, a); this.tx = null; this.n = 0; }
  // a→b の帯を刻む。w:半幅 d:深さ b:盛り上がり
  seg(ax, az, bx, bz, w, d0, d1, b0, b1) {
    let dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz); if (l < 1e-4 || l > 6 || this.n >= this.max) return; dx /= l; dz /= l; const e = 1.9, px = -dz * w * e, pz = dx * w * e, ox = Math.floor(bx / SZ), oz = Math.floor(bz / SZ); ax -= dx * .02; az -= dz * .02;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const x0 = ax / SZ - ox + i, z0 = az / SZ - oz + j; if (x0 < -.2 || x0 > 1.2 || z0 < -.2 || z0 > 1.2) { if ((i || j)) continue; } const k = this.n * 9 + (i + 1) * 3 + j + 1; const X = (x, z) => [x / SZ - ox + i, z / SZ - oz + j, 0]; this.p.set([...X(ax + px, az + pz), ...X(ax - px, az - pz), ...X(bx - px, bz - pz), ...X(bx + px, bz + pz)], k * 12); this.q.set([e, 0, d0, b0, -e, 0, d0, b0, -e, 0, d1, b1, e, 0, d1, b1], k * 16); }
    this.n++;
  }
  flush(x, z) {
    const r = this.r, T = 4, tx = Math.floor(x / T), tz = Math.floor(z / T), n = SZ / T, px = this.res / n; U.uTrailC.value.set(x, z, SZ, 0); r.setRenderTarget(this.rt); const ac = r.autoClear; r.autoClear = false;
    if (this.tx === null) { this.tx = tx; this.tz = tz; } const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setClearColor(0, 1); const mod = a => ((a % n) + n) % n;
    if (tx !== this.tx || tz !== this.tz) { this.rt.scissorTest = true; const clr = (a, b, w, h) => { this.rt.scissor.set(a, b, w, h); r.setRenderTarget(this.rt); r.clear(true, false, false); };
      for (let i = Math.min(tx, this.tx) + 1; i <= Math.max(tx, this.tx) && i - Math.min(tx, this.tx) <= n; i++) clr(mod((tx > this.tx ? i : i - 1) + n / 2) * px, 0, px, this.res); for (let i = Math.min(tz, this.tz) + 1; i <= Math.max(tz, this.tz) && i - Math.min(tz, this.tz) <= n; i++) clr(0, mod((tz > this.tz ? i : i - 1) + n / 2) * px, this.res, px); this.rt.scissorTest = false; r.setRenderTarget(this.rt); this.tx = tx; this.tz = tz; }
    if (this.n) { this.p.fill(-9, this.n * 108); this.g.setDrawRange(0, this.n * 54); this.g.attributes.position.needsUpdate = this.g.attributes.aD.needsUpdate = true; r.render(this.s, this.c); this.n = 0; this.p.fill(-9); }
    r.setRenderTarget(null); r.setClearColor(cc, ca); r.autoClear = ac;
  }
}
const MAX = 3600;
export class Spray {
  constructor(max = MAX) {
    this.max = max; this.scene = new THREE.Scene(); this.i = 0; this.P = new Float32Array(max * 4); this.K = new Float32Array(max * 4); this.V = new Float32Array(max * 3); this.A = new Float32Array(max * 4); // life,max,grow,drag
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.aP = new THREE.InstancedBufferAttribute(this.P, 4); this.aK = new THREE.InstancedBufferAttribute(this.K, 4); this.aP.setUsage(THREE.DynamicDrawUsage); this.aK.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', this.aP); g.setAttribute('iK', this.aK); this.g = g; this.live = 0;
    this.uD = { value: null }; this.uR = { value: new THREE.Vector4() }; this.uInv = { value: new THREE.Matrix4() }; const un = { tDepth: this.uD, uRes: this.uR, uIPV: this.uInv };
    this.m = new THREE.ShaderMaterial({ uniforms: { ...U, ...un }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: COMMON + `attribute vec4 iP,iK;varying vec2 vU;varying vec4 vK;varying vec3 vP;varying float vS;void main(){float a=iK.x*6.283;vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy;vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),T=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);vP=iP.xyz+(R*q.x+T*q.y)*iP.w;vU=position.xy;vK=iK;vS=iP.w;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);if(iK.y<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: '#define SH_TAPS 4\n' + COMMON + SHADOW + `uniform sampler2D tDepth;uniform vec4 uRes;uniform mat4 uIPV;varying vec2 vU;varying vec4 vK;varying vec3 vP;varying float vS;
void main(){float r=length(vU);if(r>1.)discard;vec2 sc=gl_FragCoord.xy*uRes.zw;float z=texture2D(tDepth,sc).r;vec4 w=uIPV*vec4(sc*2.-1.,z*2.-1.,1.);float sd=distance(w.xyz/w.w,uCam),pd=distance(vP,uCam);float so=sat((sd-pd)/(.12+vS*.5))*sat((pd-.35)/1.1);if(so<=0.)discard;
 vec2 u=vU*.16+vK.x*7.3;float a;if(vK.w<.5){float n=texture2D(tNoise,u).g*.5+texture2D(tNoise,u*2.7+vK.z*.10).g*.38+texture2D(tNoise,u*7.1).g*.30;a=smoothstep(.85,.18,r+(n-.55)*2.7)*smoothstep(1.,.75,r);a*=.55+.9*texture2D(tNoise,u*13.).a;}else{float n=texture2D(tNoise,u*3.).a;a=smoothstep(1.,.2,r)*(.6+.6*n);}
 a*=vK.y*so;if(a<.003)discard;vec3 aux=auxAt(vP.xz);float sun=sunVis(vP,vec3(0.,.4,0.),aux,gl_FragCoord.xy);vec3 V=normalize(vP-uCam);float ph=hg(dot(V,uSunDir),.72)*3.2+.20-.09*smoothstep(.2,-.5,dot(V,uSunDir));float cv=mix(1.,.2,caveIn(vP));
 vec3 c=uSunCol*sun*ph*(1.-.55*a)+(skyAmb(vec3(0.,1.,0.))*.72+bounce(vec3(0.,-1.,0.),sun,1.)*.22)*cv+caveIn(vP)*(vec3(.05,.17,.27)*.85+(uZen+uHor)*.10);gl_FragColor=vec4(c*a,a);}` });
    const me = new THREE.Mesh(g, this.m); me.frustumCulled = false; this.scene.add(me);
    // 空気中の氷の粒(ダイヤモンドダスト)。速度に応じて流れる
    const N = 1500, s = new Float32Array(N * 3); let q = 99; const rn = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < N * 3; i++) s[i] = rn(); const f = new THREE.InstancedBufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); f.setIndex([0, 1, 2, 0, 2, 3]); f.setAttribute('iS', new THREE.InstancedBufferAttribute(s, 3)); this.uV = { value: new THREE.Vector3() }; this.uA = { value: 1 };
    const fm = new THREE.ShaderMaterial({ uniforms: { ...U, ...un, uV: this.uV, uA: this.uA }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
      vertexShader: COMMON + `attribute vec3 iS;uniform vec3 uV;uniform float uA;varying vec2 vU;varying float vB;varying vec3 vP;void main(){vec3 B=vec3(34.,18.,34.);vec3 w=iS*B+vec3(sin(uTime*.5+iS.x*40.)*.5,-uTime*.35,uTime*.3);vec3 p=mod(w-uCam,B)-B*.5+uCam;vec3 V=p-uCam;float L=length(V);vec3 st=uV*.011;float l=length(st);vec3 ax=l>.012?st:vec3(0.,.012,0.);vec3 sd=normalize(cross(V,ax))*(.0045+.0007*L);vP=p+ax*(position.y-.5)+sd*position.x;vU=vec2(position.x,position.y*2.-1.);
       float tw=pow(sat(sin(uTime*(3.+iS.z*9.)+iS.y*50.)*.5+.5),6.);float s=sat(dot(V/L,uSunDir));vB=(.10+.9*pow(s,6.)+tw*.8*pow(s,2.))*smoothstep(17.,9.,L)*smoothstep(.8,2.5,L)*uA*(1.-caveIn(p));gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
      fragmentShader: COMMON + `uniform sampler2D tDepth;uniform vec4 uRes;uniform mat4 uIPV;varying vec2 vU;varying float vB;varying vec3 vP;void main(){vec2 sc=gl_FragCoord.xy*uRes.zw;vec4 w=uIPV*vec4(sc*2.-1.,texture2D(tDepth,sc).r*2.-1.,1.);if(distance(w.xyz/w.w,uCam)<distance(vP,uCam))discard;vec3 a=auxAt(vP.xz);float sun=smoothstep(-.01,.03,uSunTan-a.r);float k=smoothstep(1.,0.,abs(vU.x))*smoothstep(1.,.3,abs(vU.y))*vB;gl_FragColor=vec4((uSunCol*sun*.22+uHor*.05)*k,0.);}` });
    const fme = new THREE.Mesh(f, fm); fme.frustumCulled = false; this.scene.add(fme); f.instanceCount = N; this.rn = rn;
  }
  // kind 0: 煙 1: 粒
  add(x, y, z, vx, vy, vz, size, life, alpha, kind = 0, grow = 1, drag = 1) { const i = this.i = (this.i + 1) % this.max; this.P.set([x, y, z, size], i * 4); this.V.set([vx, vy, vz], i * 3); this.K.set([this.rn(), 0, 0, kind], i * 4); this.A.set([life, life, grow, drag], i * 4); this.al ??= new Float32Array(this.max); this.al[i] = alpha; }
  clear() { this.A.fill(0); this.K.fill(0); }
  update(dt, wind = 1.2) { for (let i = 0; i < this.max; i++) { const a = i * 4, b = i * 3; if (this.A[a] <= 0) continue; const L = this.A[a] -= dt; if (L <= 0) { this.K[a + 1] = 0; continue; } const k = this.K[a + 3], t = 1 - L / this.A[a + 1], d = Math.exp(-this.A[a + 3] * dt); this.V[b] = (this.V[b] - wind * .4) * d + wind * .4; this.V[b + 1] = this.V[b + 1] * d - (k ? 9 : 1.5) * dt; this.V[b + 2] *= d; this.P[a] += this.V[b] * dt; this.P[a + 1] += this.V[b + 1] * dt; this.P[a + 2] += this.V[b + 2] * dt; if (!k) this.P[a + 3] += this.A[a + 2] * dt * (1 - t * .6); this.K[a + 1] = this.al[i] * Math.min(1, t * 14) * (1 - t) ** (k ? .5 : 1.5); this.K[a + 2] = t; } this.aP.needsUpdate = this.aK.needsUpdate = true; }
}
