// 木・岩・氷の洞窟・湖・山小屋・旗
import * as THREE from 'three';
import { U, mat, depthMat } from './shaders.js';
import { light, W, cx, width, height, normal, way, inForest, inSec, LANE, laneU, PARK_D } from './world.js';
import { rails, local, RAMP } from './park.js';
const nearRail = (x, z, m) => rails.some(r => { const [s, l] = local(r, { x, z }); return s > -30 && s < r.L + 22 && Math.abs(l) < m; });

const ROT = `mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}`;
const TREE_V = /* glsl */`${ROT}
attribute vec4 aCol; attribute vec4 iPos; varying vec3 vP,vN; varying vec4 vC; varying vec2 vUv; varying float vFade; uniform vec2 uFadeR;
void main(){float a=iPos.x*3.7+iPos.z*1.3;vec3 p=position*iPos.w;p.xz=rot(a)*p.xz;vec3 n=normal;n.xz=rot(a)*n.xz;
 float w=aCol.b*iPos.w;p.x+=(sin(uTime*1.3+iPos.x*.3+p.y*.4)*.045+sin(uTime*3.1+iPos.z+aCol.a*20.)*.018)*w;p.z+=cos(uTime*1.1+iPos.z*.3)*.03*w;
 vP=p+iPos.xyz;vN=n;vC=aCol;vUv=uv;float d=distance(uCam.xz,iPos.xz);vFade=smoothstep(uFadeR.x,uFadeR.x+6.,d)*(1.-smoothstep(uFadeR.y,uFadeR.y+6.,d));gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const TREE_LIT = /* glsl */`
vec3 treeCol(vec3 P,vec3 N,vec3 V,vec3 alb,float snow,float ao,vec2 fc,float wood){vec3 aux=auxAt(P.xz);float sun=sunVis(P,vec3(0.,.2,0.),aux,fc);
 Surf s;s.P=P;s.N=N;s.V=V;s.alb=mix(alb,vec3(.90,.925,.955),snow);s.rough=mix(.72,.6,snow);s.metal=0.;s.ao=ao;float fr=sat(distance(P,uCam)/260.);alb*=1.-.45*fr;s.alb=mix(alb,vec3(.90,.925,.955),snow*(1.-.35*fr));s.sss=mix(mix(.8,.2,fr),.45,snow)*(1.-wood);s.sssCol=mix(mix(vec3(.55,.72,.24),vec3(.38,.42,.26),fr),vec3(.35,.5,.75),snow);s.coat=0.;s.sheen=0.;return shadeObj(s,sun*mix(ao,1.,.45),aux);}`;
const TREE_F = /* glsl */`
uniform sampler2D tBranch; varying vec3 vP,vN; varying vec4 vC; varying vec2 vUv; varying float vFade;uniform vec2 uFadeR;${TREE_LIT}
void main(){if(vP.y<uClipY)discard;float dc=distance(vP,uCam);float th=ign(gl_FragCoord.xy);if(uFadeR.x>0.&&dc<uFadeR.x+12.)th=1.-th;if(vFade*smoothstep(.9,1.7,dc)<th+.002)discard;
 vec3 V=normalize(uCam-vP),N=normalize(vN);vec3 alb;float snow=0.,al=1.,wood=0.;vec4 n=texture2D(tNoise,vP.xz*.31+vP.y*.17);
 if(vC.r<.2){vec4 t=tx(vec2(vUv.x*3.,vP.y*.55),0.);alb=t.rgb*1.25;if(dc<30.)N=bumpN(N,vP,t.a*.05);snow=smoothstep(.55,.75,n.r*.5+.35*dot(N.xz,vec2(.6,-.5))+.1);wood=1.;}
 else if(vC.r<.6){vec4 t=texture2D(tBranch,vUv);al=t.a;vec2 w=fwidth(vUv)*1024.;al=sat((al-.38)/max(fwidth(al),.0001)+.5);if(al<.08)discard;alb=t.rgb*mix(.75,1.2,vC.a);if(!gl_FrontFacing)N=normalize(N*vec3(-1.,1.,-1.)+vec3(0.,.3,0.));snow=smoothstep(.42,.66,n.g*.8+.22*N.y)*.72;}
 else {alb=vec3(1.);snow=1.;vec3 b=vec3(texture2D(tNoise,vP.xz*.9).g-.5,0.,texture2D(tNoise,vP.zy*.9).g-.5);N=normalize(N+b*1.1);}
 gl_FragColor=vec4(finish(treeCol(vP,N,V,alb,snow,vC.g,gl_FragCoord.xy,wood),vP),al);}`;
const TREE_DV = `${ROT} attribute vec4 aCol; attribute vec4 iPos; varying vec2 vUv; varying float vK; void main(){float a=iPos.x*3.7+iPos.z*1.3;vec3 p=position*iPos.w;p.xz=rot(a)*p.xz;vUv=uv;vK=aCol.r;gl_Position=projectionMatrix*viewMatrix*vec4(p+iPos.xyz,1.);}`;
const TREE_DF = `uniform sampler2D tBranch; varying vec2 vUv; varying float vK; void main(){if(vK>.2&&vK<.6&&texture2D(tBranch,vUv).a<.45)discard;gl_FragColor=vec4(gl_FragCoord.z);}`;
const CARD_DV = `attribute vec4 iPos; varying vec2 vUv; void main(){float s=iPos.w;vec3 f=normalize(vec3(uSunDir.x,0.,uSunDir.z)),r=vec3(f.z,0.,-f.x);vUv=vec2((position.x+.5+step(.5,fract(iPos.x*7.31)))*.5,position.y);gl_Position=projectionMatrix*viewMatrix*vec4(iPos.xyz+r*position.x*5.2*s+vec3(0.,(position.y*10.-.4)*s,0.)-f*1.4*s,1.);}`;
const CARD_DF = 'uniform sampler2D tIA; varying vec2 vUv; void main(){if(texture2D(tIA,vUv).a<.72||fract(sin(dot(floor(vUv*vec2(64.,80.)),vec2(12.99,78.23)))*437.5)<.3)discard; /* 枝のすき間 */gl_FragColor=vec4(gl_FragCoord.z);}';
export const DEPTH_F = 'void main(){gl_FragColor=vec4(gl_FragCoord.z);}';
// 遠くの木: 起動時に近景モデルを撮影したビルボード(色 + 法線)
const BILL_V = /* glsl */`attribute vec4 iPos; uniform float uTy,uH; uniform vec2 uFadeR; varying vec3 vP,vR; varying vec2 vUv; varying float vFade,vTy;
void main(){float ty=step(.5,fract(iPos.x*7.31));vTy=ty;vec3 f=uCam-iPos.xyz;f.y=0.;f=normalize(f);vec3 r=vec3(f.z,0.,-f.x);vR=r;float s=iPos.w;vP=iPos.xyz+r*position.x*5.2*s+vec3(0.,(position.y*10.-.4)*s,0.);vUv=vec2(position.x+.5,position.y);
 float d=distance(uCam.xz,iPos.xz);vFade=smoothstep(uFadeR.x,uFadeR.x+6.,d);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);if(vFade<=0.)gl_Position=vec4(2.,2.,2.,1.);}`;
const BILL_F = /* glsl */`uniform sampler2D tIA,tIN; varying vec3 vP,vR; varying vec2 vUv; varying float vFade,vTy;${TREE_LIT}
void main(){if(vP.y<uClipY)discard;vec2 u=vec2((vUv.x+vTy)*.5,vUv.y);vec4 t=texture2D(tIA,u);float al=sat((t.a-.35)/max(fwidth(t.a),.001)+.5);if(al<.06||vFade<1.-ign(gl_FragCoord.xy)+.002)discard;
 vec4 q=texture2D(tIN,u);vec3 n=(q.rgb/max(t.a,.05))*2.-1.;vec3 f=vec3(-vR.z,0.,vR.x);vec3 N=normalize(vR*n.x+vec3(0.,n.y,0.)+f*max(n.z,.05));vec3 c=t.rgb/max(t.a,.05);float ao=clamp(q.a/max(t.a,.05),.0,1.);
 float sn=smoothstep(.45,.75,min(c.r,min(c.g,c.b)));gl_FragColor=vec4(finish(treeCol(vP,N,normalize(uCam-vP),c,sn,ao,gl_FragCoord.xy,0.),vP),al);}`;

export class Trees {
  constructor(renderer, scene, shadow, geo) {
    this.R = [26, 92]; const T = W.trees; this.n = T.length / 4; const mk = (g, max) => { const q = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); q.setAttribute('iPos', a); q.instanceCount = 0; return q; };
    const lit = (r) => { const m = mat(TREE_V, TREE_F, { uniforms: { uFadeR: { value: r } }, side: THREE.DoubleSide, defines: { SH_TAPS: 6 } }); m.alphaToCoverage = true; return m; };
    const dm = depthMat(TREE_DV, TREE_DF, { side: THREE.DoubleSide }); this.sets = [];
    const f0 = new THREE.Vector2(-9, this.R[0]), f1 = new THREE.Vector2(this.R[0], this.R[1]); this.f0 = f0; this.f1 = f1; const m0 = lit(f0), m1 = lit(f1);
    for (const [g, l, max] of [['a0', 0, 160], ['b0', 0, 160], ['a1', 1, 1400], ['b1', 1, 1400]]) {
      const q = mk(geo[g], max), me = new THREE.Mesh(q, l ? m1 : m0); me.frustumCulled = false; scene.add(me); this.sets.push({ q, l, max, ty: g[0] === 'b' ? 1 : 0 });
    }
    // 遠くの影は 30cm ほどの細かさなので、太陽を向いた 1 枚の板に木の形を抜いて落とす
    const card = new THREE.BufferGeometry(); card.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); card.setIndex([0, 1, 2, 0, 2, 3]); this.tI = { value: null };
    const cm = depthMat(CARD_DV, CARD_DF, { uniforms: { tIA: this.tI }, side: THREE.DoubleSide });
    for (const ty of [0, 1]) for (const l of [2, 3]) { if (l === 2 && ty) continue; const mx = l === 2 ? 5200 : 260, q = mk(l === 2 ? card : geo[ty ? 'b1' : 'a1'], mx), me = new THREE.Mesh(q, l === 2 ? cm : dm); me.frustumCulled = false; me.layers.set(l === 2 ? 2 : 1); shadow.add(me); this.sets.push({ q, l, max: mx, ty: l === 2 ? -1 : ty }); }
    this.impostor(renderer, geo); this.tI.value = this.ia.texture;
    const b = new THREE.InstancedBufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); b.setIndex([0, 1, 2, 0, 2, 3]); b.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(T), 4)); b.instanceCount = this.n;
    this.fb = new THREE.Vector2(this.R[1], 0); const bm = mat(BILL_V, BILL_F, { uniforms: { uFadeR: { value: this.fb }, tIA: { value: this.ia.texture }, tIN: { value: this.in.texture } }, side: THREE.DoubleSide, defines: { SH_TAPS: 4 } }); bm.alphaToCoverage = true;
    const me = new THREE.Mesh(b, bm); me.frustumCulled = false; scene.add(me); this.last = new THREE.Vector2(1e9, 0);
    this.grid = new Map(); for (let i = 0; i < this.n; i++) { const k = (T[i * 4] >> 4) + ',' + (T[i * 4 + 2] >> 4); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(i); }
  }
  setRange(a, b) { this.R = [a, b]; this.f0.set(-9, a); this.f1.set(a, b); this.fb.set(b, 0); this.last.set(1e9, 0); }
  impostor(r, geo) {
    const SZ = 1024, o = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }; this.ia = new THREE.WebGLRenderTarget(SZ, SZ, o); this.in = new THREE.WebGLRenderTarget(SZ, SZ, o);
    const c = new THREE.OrthographicCamera(-2.6, 2.6, 9.6, -.4, .1, 40); c.position.set(0, 0, 20); c.updateMatrixWorld();
    const vs = `attribute vec4 aCol;varying vec4 vC;varying vec2 vUv;varying vec3 vN,vP;void main(){vC=aCol;vUv=uv;vN=normal;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
    const h = `uniform sampler2D tBranch;uniform float uM;varying vec4 vC;varying vec2 vUv;varying vec3 vN,vP;void main(){vec3 a=vec3(.17,.13,.11);float n=texture2D(tNoise,vP.xy*.31).g;if(vC.r>.2&&vC.r<.6){vec4 t=texture2D(tBranch,vUv);if(t.a<.4)discard;a=mix(t.rgb*mix(.75,1.2,vC.a),vec3(.9),smoothstep(.42,.66,n*.8+.22*vN.y)*.6);}else if(vC.r>.6)a=vec3(.9,.92,.95);
      vec3 N=normalize(vN);if(N.z<0.)N.z=-N.z*.4;gl_FragColor=uM<.5?vec4(a,1.):vec4(N*.5+.5,vC.g);}`;
    const m = depthMat(vs, h, { uniforms: { uM: { value: 0 } }, side: THREE.DoubleSide }), s = new THREE.Scene(), me = new THREE.Mesh(geo.a0, m); me.frustumCulled = false; s.add(me); const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setClearColor(0, 0);
    for (const [rt, k] of [[this.ia, 0], [this.in, 1]]) { m.uniforms.uM.value = k; r.setRenderTarget(rt); rt.scissorTest = true; for (const ty of [0, 1]) { me.geometry = ty ? geo.b0 : geo.a0; rt.viewport.set(ty * SZ / 2, 0, SZ / 2, SZ); rt.scissor.copy(rt.viewport); r.setRenderTarget(rt); r.clear(); r.render(s, c); } }
    r.setRenderTarget(null); r.setClearColor(cc, ca);
  }
  update(p) {
    if (Math.hypot(p.x - this.last.x, p.z - this.last.y) < 2.5) return; this.last.set(p.x, p.z); const T = W.trees, R2 = this.R[1] + 10, cn = this.sets.map(() => 0), rs = 165, gx = p.x >> 4, gz = p.z >> 4, k = Math.ceil(rs / 16);
    for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) { const L = this.grid.get((gx + a) + ',' + (gz + b)); if (L) for (const i of L) {
      const x = T[i * 4], z = T[i * 4 + 2], d = Math.hypot(x - p.x, z - p.z), f = Math.abs(x * 7.31) , ty = (x * 7.31 - Math.floor(x * 7.31)) >= .5 ? 1 : 0;
      for (let s = 0; s < this.sets.length; s++) { const S = this.sets[s]; if (S.ty >= 0 && S.ty !== ty || cn[s] >= S.max) continue; if (S.l === 0 ? d < this.R[0] + 9 : S.l === 1 ? d > this.R[0] - 3 && d < R2 : S.l === 3 ? d < 48 : d < rs) { S.q.attributes.iPos.array.set(T.subarray(i * 4, i * 4 + 4), cn[s] * 4); cn[s]++; } }
    } }
    this.sets.forEach((S, i) => { S.q.instanceCount = cn[i]; const A = S.q.attributes.iPos; A.clearUpdateRanges(); A.addUpdateRange(0, cn[i] * 4); A.needsUpdate = true; });
  }
}

const ROCK_V = /* glsl */`${ROT} attribute vec4 iPos; varying vec3 vP,vN,vO; void main(){float a=iPos.x*2.1+iPos.z;vec3 p=position*iPos.w*vec3(1.,(.72+.5*fract(iPos.x))*(1.+.95*smoothstep(2.45,2.6,iPos.w)*step(2264.,-iPos.z)*step(-iPos.z,2372.)),1.);p.y-=.28*iPos.w;p.xz=rot(a)*p.xz;vN=normal;vN.xz=rot(a)*vN.xz;vO=p;vP=p+iPos.xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
export const TRI = /* glsl */`uniform sampler2D tRockD,tRockN;
vec3 tri(vec3 P,inout vec3 N,float k,out float ro){vec3 w=pow(abs(N),vec3(5.));w/=w.x+w.y+w.z;vec3 c=texture2D(tRockD,P.zy*k).rgb*w.x+texture2D(tRockD,P.xz*k).rgb*w.y+texture2D(tRockD,P.xy*k).rgb*w.z;
 vec3 a=texture2D(tRockN,P.zy*k).rgb,b=texture2D(tRockN,P.xz*k).rgb,d=texture2D(tRockN,P.xy*k).rgb;N=normalize(N+vec3(0.,a.g*2.-1.,a.r*2.-1.)*w.x+vec3(b.r*2.-1.,0.,b.g*2.-1.)*w.y+vec3(d.r*2.-1.,d.g*2.-1.,0.)*w.z);ro=dot(vec3(a.b,b.b,d.b),w);return c;}`;
const ROCK_F = /* glsl */`${TRI} varying vec3 vP,vN,vO; void main(){if(vP.y<uClipY)discard;vec3 N=normalize(vN),V=normalize(uCam-vP);vec3 N0=N;float ro;vec3 a=tri(vP,N,.33,ro);vec4 n=texture2D(tNoise,vP.xz*.23);
 vec3 aux=auxAt(vP.xz);float sn=smoothstep(.36,.56,mix(N0.y,N.y,.35)+(n.g-.5)*.5);Surf s;s.P=vP;s.N=normalize(mix(N,N0,sn*.8));s.V=V;s.alb=mix(a*vec3(.9,.94,1.),vec3(.9,.925,.955),sn);s.rough=mix(mix(.55,.95,ro),.6,sn);s.metal=0.;s.ao=mix(.45,1.,sat(vO.y*1.6+.4));s.sss=sn*.35;s.sssCol=vec3(.3,.45,.7);s.coat=0.;s.sheen=0.;
 gl_FragColor=vec4(finish(shadeObj(s,sunVis(vP,N0,aux,gl_FragCoord.xy),aux),vP),1.);}`;
export function rocks(scene, shadow, geo) {
  const R = W.rocks, n = R.length / 4, by = [[], [], [], []];
  for (let i = 0; i < n; i++) { const s = R[i * 4 + 3], k = i % 2, d = Math.abs(R[i * 4] - cx(-R[i * 4 + 2])) / width(-R[i * 4 + 2]); by[k + (d > 1.8 ? 2 : 0)].push(R[i * 4], R[i * 4 + 1], R[i * 4 + 2], s); }
  const m = mat(ROCK_V, ROCK_F), dm = depthMat(ROCK_V.replace('varying vec3 vP,vN,vO;', 'vec3 vP,vN,vO;'), DEPTH_F, { side: THREE.DoubleSide });
  const sets = [], up = p => { if (Math.hypot(p.x - up.x, p.z - up.z) < 12) return; up.x = p.x; up.z = p.z; for (const S of sets) { let c = 0; const a = S.at.array, B = S.b; for (let k = 0; k < B.length; k += 4) { const dx = B[k] - p.x, dz = B[k + 2] - p.z; if (dx * dx + dz * dz < S.r * S.r * Math.min(1, .25 + B[k + 3] * .5)) { a[c * 4] = B[k]; a[c * 4 + 1] = B[k + 1]; a[c * 4 + 2] = B[k + 2]; a[c * 4 + 3] = B[k + 3]; c++; } } S.q.instanceCount = c; S.at.needsUpdate = true; } }; up.x = 1e9; up.z = 0;
  ['rock_07_0', 'boulder_0', 'rock_07_1', 'boulder_1'].forEach((k, i) => { for (const [sc, mt, r, l] of [[scene, m, i < 2 ? 420 : 950, 0], [shadow, dm, 70, 1], [shadow, dm, 175, 2]]) { const q = new THREE.InstancedBufferGeometry(), g = geo[l === 2 ? k.replace(/_0$/, '_1') : k]; for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setIndex(g.index); const at = new THREE.InstancedBufferAttribute(new Float32Array(by[i].length), 4); at.setUsage(THREE.DynamicDrawUsage); q.setAttribute('iPos', at); const me = new THREE.Mesh(q, mt); me.frustumCulled = false; me.layers.set(l); sc.add(me); sets.push({ q, at, b: by[i], r }); } }); return up;
}

// ---------- 氷河の洞窟: 透過する青い氷 + 水面の揺らぎ(コースティクス) ----------
const CAUS = /* glsl */`float caus(vec2 p){float t=uTime*.9;vec2 a=p*.11+vec2(t*.021,t*.013),b=p*.13-vec2(t*.017,-t*.019)+.4;vec2 w=vec2(texture2D(tNoise,p*.05+t*.01).r,texture2D(tNoise,p*.05+.5-t*.012).r)*.10;float m=min(texture2D(tNoise,a+w).b,texture2D(tNoise,b-w).b);return pow(m*1.32,4.5)*2.2;}`;
const PLAIN_V = `varying vec3 vP,vN; varying vec2 vUv; void main(){vP=position;vN=normal;vUv=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
const HOLE = `float holeK(vec3 P){float k=9.;for(int i=0;i<3;i++){vec4 h=uHoles[i];vec2 q=vec2((-P.z-h.x)/(h.w*.72),(P.x-h.y)/5.2);float a=atan(q.y,q.x);k=min(k,max(h.z-3.-P.y,0.)*.22+length(q)*(1.+.13*sin(a*3.+h.x)+.08*sin(a*7.+h.x*2.)+.05*sin(a*17.))+(texture2D(tNoise,P.xz*.09).g-.5)*.35);}return k;}
`;
const ICE_F = /* glsl */`${CAUS} uniform sampler2D tSnow; uniform float uIn; varying vec3 vP,vN; varying vec2 vUv;
float scal(vec2 p){return texture2D(tNoise,p).b;}
float holeK(vec3 P){float k=9.;for(int i=0;i<3;i++){vec4 h=uHoles[i];vec2 q=vec2((-P.z-h.x)/(h.w*.72),(P.x-h.y)/5.2);float a=atan(q.y,q.x);k=min(k,max(h.z-3.-P.y,0.)*.22+length(q)*(1.+.13*sin(a*3.+h.x)+.08*sin(a*7.+h.x*2.)+.05*sin(a*17.))+(texture2D(tNoise,P.xz*.09).g-.5)*.35);}return k;}
void main(){if(vP.y<uClipY)discard;float hk=holeK(vP);if(hk<(uIn>.5?1.:3.8))discard;vec3 P=vP,V=uCam-P;float L=length(V);V/=L;vec3 N=normalize(vN);if(dot(N,V)<0.)N=-N;vec3 aux=auxAt(P.xz);float cave=caveIn(P);
 // 溶けてできるスプーン状のくぼみ
 vec3 w=pow(abs(N),vec3(4.));w/=w.x+w.y+w.z;vec3 q=P*.045;float e=.004;vec2 gx=vec2(scal(q.zy+vec2(e,0.)*vec2(1.,1.))-scal(q.zy),scal(q.zy+vec2(0.,e))-scal(q.zy)),gy=vec2(scal(q.xz+vec2(e,0.))-scal(q.xz),scal(q.xz+vec2(0.,e))-scal(q.xz)),gz=vec2(scal(q.xy+vec2(e,0.))-scal(q.xy),scal(q.xy+vec2(0.,e))-scal(q.xy));
 vec3 N0=N;vec3 dN=vec3(0.,gx.y,gx.x)*w.x+vec3(gy.x,0.,gy.y)*w.y+vec3(gz.x,gz.y,0.)*w.z;
 // 細かいくぼみ
 vec3 q4=P*.19;vec2 hx=vec2(scal(q4.zy+vec2(e*2.,0.))-scal(q4.zy),scal(q4.zy+vec2(0.,e*2.))-scal(q4.zy)),hy=vec2(scal(q4.xz+vec2(e*2.,0.))-scal(q4.xz),scal(q4.xz+vec2(0.,e*2.))-scal(q4.xz)),hz=vec2(scal(q4.xy+vec2(e*2.,0.))-scal(q4.xy),scal(q4.xy+vec2(0.,e*2.))-scal(q4.xy));
 dN+=(vec3(0.,hx.y,hx.x)*w.x+vec3(hy.x,0.,hy.y)*w.y+vec3(hz.x,hz.y,0.)*w.z)*.5*smoothstep(45.,8.,L);float cup=scal(q4.zy)*w.x+scal(q4.xz)*w.y+scal(q4.xy)*w.z;N=normalize(N-dN*mix(3.,8.5,uIn));
 vec4 n=texture2D(tNoise,vec2(P.z*.02,P.y*.05));float band=texture2D(tNoise,vec2(P.z*.006,P.y*.09+n.r*.12)).g;
 float th=mix(.45,1.,band);vec3 ice=mix(vec3(.16,.42,.53),vec3(.018,.10,.19),th);ice*=1.-.55*smoothstep(.56,.70,texture2D(tNoise,vec2(P.z*.011+n.r*.2,P.y*.19+P.z*.02)).g);ice*=mix(1.,.55+.9*cup,uIn*smoothstep(50.,10.,L));ice*=1.-.85*smoothstep(.05,.0,abs(texture2D(tNoise,vec2(P.z*.027,P.y*.045)+n.rg*.12).r-.5))*smoothstep(.4,.6,n.g);float bub=smoothstep(.55,.8,texture2D(tNoise,P.zy*.12+n.rg*.1).g);ice=mix(ice,vec3(.45,.68,.76),bub*.35);
 float nv=sat(dot(N,V));float sun=uIn>.5?0.:sunVis(P,N0,aux,gl_FragCoord.xy);
 if(uIn>.5)sun=cascade(P,N0,gl_FragCoord.xy)*smoothstep(0.,.05,uSunTan-aux.r);
 // 出口と天窓から回り込む光。氷の中を散乱して青く残る (SSS)
 float d=-P.z;float eL=exp(-max(1636.-d,0.)/34.)+.65*exp(-max(d-1480.,0.)/22.);for(int i=0;i<3;i++){vec3 h=vec3(uHoles[i].y,uHoles[i].z,-uHoles[i].x);float r=length((P-h)*vec3(1.,.8,1.));eL+=.95*exp(-r/8.5);}
 vec3 sky=uZen*1.3+uHor*.7+uSunCol*.10;vec3 c;
 vec3 ab=exp(-(vec3(2.7,.74,.42))*th*mix(1.6,.55,sat(eL)));
 vec3 inside=sky*ab*(eL*1.05+.10)*(.55+.45*N.y*-.3+.35)+uSunCol*ab*vec3(.5,.9,1.)*eL*.16;
 vec3 R=reflect(-V,N);float F=.04+.96*pow(1.-nv,5.);
 if(uIn>.5){c=ice*sky*eL*.35+inside;c+=uSunCol*sun*(sat(dot(N,uSunDir)+.35)/1.35)*vec3(.55,.80,.92)*.9;
  float hw=P.y-uWater;float wa=smoothstep(1594.,1626.,d);c+=caus(vec2(P.z,P.x+hw*.8)*1.25)*wa*exp(-hw*.38)*(uSunCol*.13+sky*.16)*vec3(.55,.95,1.)*step(-.2,hw);
  vec3 H=normalize(V+uSunDir);vec3 rf=mix(vec3(.02,.09,.14),sky*.9,smoothstep(.1,.9,eL*.55*(sat(R.z*-.8)+.35)));c+=rf*F*2.6+uSunCol*sun*ggx(sat(dot(N,H)),.05)*.12;}
 else{// 外壁: 横の年層と縦の割れ目。割れ目の奥は深い青、棚には雪が残る
  float cr=texture2D(tNoise,vec2(P.x*.011+n.r*.05,P.y*.0022+.2)).g,c2=texture2D(tNoise,vec2(P.x*.034+n.g*.06,P.y*.008+.6)).g,ly=texture2D(tNoise,vec2(P.x*.003+.4,P.y*.045+cr*.12)).g,fa=texture2D(tNoise,vec2(P.x*.035,P.y*.022)).b;
  float gap=smoothstep(.07,.0,abs(cr-.5))+.5*smoothstep(.05,.0,abs(c2-.5)),st=1.-smoothstep(.35,.7,N0.y);float ht=(-gap*1.1+ly*1.4+fa*.9)*st;
  N=bumpN(N0,P,ht);float ed=abs(vUv.x-1650.)<.1||abs(vUv.x-1806.)<.1?smoothstep(.05,.45,vUv.y):1.;float sn=smoothstep(.30,.55,N0.y+(n.g-.5)*.4)*ed;sn=max(sn,smoothstep(.55,.80,N.y+(fa-.5)*.3)*st);th=mix(th,1.,sat(gap)*.7);Surf s;s.P=P;s.N=normalize(mix(N,N0,sn));s.V=V;s.alb=mix(mix(mix(vec3(.34,.64,.76),vec3(.74,.86,.91),sat(bub*.6+ly*.9-.15)),vec3(.05,.24,.40),sat(gap)*.8*st),vec3(.9,.925,.955),sn);s.rough=mix(.28,.6,sn);s.metal=0.;s.ao=.8;s.sss=.8;s.sssCol=vec3(.2,.55,.85);s.coat=(1.-sn)*.5;s.sheen=0.;c=shadeObj(s,sun,aux);c+=(1.-sn)*sky*(vec3(.02,.16,.26)*th+vec3(.10,.34,.40)*(1.-.7*sat(gap))*exp(-max(length(vec2(P.x-uCaveCx[0],(P.y-uHoles[0].z+6.)*1.1))-11.,0.)*.11)*smoothstep(1500.,1484.,-P.z));}
 if(uIn>.5){float rm=smoothstep(1.35,1.,hk);c=mix(c,(vec3(.62,.86,.98)*(sky*1.1+uSunCol*.16)),rm*(.55+.35*n.r));}gl_FragColor=vec4(finish(c,P),1.);}`;
const WATER_F = /* glsl */`uniform sampler2D tRefl,tTrail; uniform mat4 uRM; uniform vec4 uTrailC; uniform vec3 uWk; varying vec3 vP;
void main(){vec3 P=vP,V=uCam-P;float L=length(V);V/=L;vec2 t=vec2(uTime*.02,uTime*.013);float e=.006;
 vec2 g=vec2(0.);for(int i=0;i<2;i++){float k=i==0?.09:.31;vec2 q=P.xz*k+t*(i==0?1.:-2.3);float a=texture2D(tNoise,q).g;g+=vec2(texture2D(tNoise,q+vec2(e,0.)).g-a,texture2D(tNoise,q+vec2(0.,e)).g-a)*(i==0?.55:.30);}
 float tw=smoothstep(23.,17.,max(abs(P.x-uTrailC.x),abs(P.z-uTrailC.y)));vec2 q=P.xz/uTrailC.z;float k=2./2048.;vec4 tr=texture2D(tTrail,q);vec2 wq=P.xz-uRider.xz;float wa_=-dot(wq,uWk.xy),wl=abs(wq.x*uWk.y-wq.y*uWk.x);float kv=uWk.z*smoothstep(-.3,1.,wa_)*exp(-wa_*.035);float ed=wl-wa_*.34;g+=kv*(vec2(-uWk.y,uWk.x)*sign(wq.x*-uWk.y+wq.y*uWk.x))*(.55*sin(ed*5.)*exp(-ed*ed*1.4)+.12*sin(wa_*2.6)*smoothstep(.2,-.6,ed))*.55;
 g+=tw*vec2(texture2D(tTrail,q+vec2(k,0.)).g-tr.g,texture2D(tTrail,q+vec2(0.,k)).g-tr.g)*.9*texture2D(tNoise,P.xz*.7).g*smoothstep(4.,.5,wa_);
 vec3 N=normalize(vec3(-g.x,1.,-g.y));vec3 aux=auxAt(P.xz);float sun=sunVis(P,vec3(0.,1.,0.),aux,gl_FragCoord.xy);
 vec4 r=uRM*vec4(P,1.);vec2 u=r.xy/r.w+N.xz*vec2(.55,.9)*min(1.,14./L)*vec2(1.,-1.);vec3 rf=texture2D(tRefl,clamp(u,.002,.998)).rgb;float nv=sat(dot(N,V));float F=.02+.98*pow(1.-nv,5.);
 vec3 H=normalize(V+uSunDir);rf+=uSunCol*sun*ggx(sat(dot(N,H)),.012)*.02*.25/max(nv,.08);
 float fb=texture2D(tNoise,P.xz*1.7).g*.6+texture2D(tNoise,P.xz*5.3).g*.5;float age=exp(-max(wa_,0.)*.085);float sw=.035+.035*max(wa_,0.);sw=min(sw,.40)*(.55+.9*texture2D(tNoise,P.xz*.55).g);float ln=smoothstep(sw,sw*.25,abs(wl-.16-.02*wa_));float brk=clamp(.25+wa_*.16,0.,1.);fb=mix(fb,texture2D(tNoise,P.xz*vec2(3.1,2.3)).g*.55+texture2D(tNoise,P.xz*9.).g*.55,.6);float foam=uWk.z*step(0.,wa_)*(ln*smoothstep(.30+.30*brk,.52+.34*brk,fb)*.85*(1.-smoothstep(5.,13.,wa_))+.7*exp(-ed*ed*5.)*smoothstep(.50,.74,fb)*exp(-wa_*.07));
 vec3 aux2=aux;vec3 fc=vec3(.86,.92,.94)*(uSunCol*sun*sat(uSunDir.y+.12)+skyAmb(vec3(0.,1.,0.))*mix(1.,.2,caveIn(P)));float a=max(F,foam);
 vec3 c=mix(rf*F/max(a,1e-3),fc,foam/max(a,1e-3)*step(F,foam)+0.);if(foam>F)c=mix(rf,fc,foam);gl_FragColor=vec4(c,sat(a));}`;
export function cave(scene, shadow, geo, meta) {
  U.uHoles.value = meta.holes.map(h => new THREE.Vector4(h[0], h[1], h[2], h[3])); for (let i = 0; i < 17; i++) U.uCaveCx.value[i] = cx(1480 + i * 10);
  const inn = mat(PLAIN_V, ICE_F, { uniforms: { uIn: { value: 1 } }, side: THREE.DoubleSide }), out = mat(PLAIN_V, ICE_F, { uniforms: { uIn: { value: 0 } }, side: THREE.DoubleSide }), dm = depthMat(`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, 'varying vec3 vP;' + HOLE + DEPTH_F.replace('{', '{if(holeK(vP)<1.05)discard;'), { side: THREE.DoubleSide });
  // つらら(1 本 35 頂点)は、口の外へはみ出した分を縁まで戻す。宙に浮いて見えるため
  { const P = geo.icicle.attributes.position, A = meta.d0 - 170, B = meta.d1 - 170; for (let i = 0; i < P.count; i += 35) { let z = 0; for (let j = 0; j < 7; j++) z += P.getZ(i + j) / 7; const d = -z, t = d < A + .4 ? A + .4 + (i * .37) % .9 : d > B - .4 ? B - .4 - (i * .37) % .9 : d; if (t === d) continue; const dx = cx(t) - cx(d); for (let j = 0; j < 35; j++) { P.setX(i + j, P.getX(i + j) + dx); P.setZ(i + j, P.getZ(i + j) + d - t); } } }
  // 外壁の端面とトンネルの縁のすき間を閉じる(端面の頂点は 17 個ずつ、先頭が縁)
  { const P = geo.outer.attributes.position, n0 = 57 * 45, A = meta.d0 - 170, B = meta.d1 - 170; for (let i = n0; i < P.count; i += 17) { const d = -P.getZ(i), t = i < n0 + 57 * 17 ? A + .7 : B - .7; P.setX(i, P.getX(i) + cx(t) - cx(d)); P.setZ(i, -t); } }
  const g = []; for (const k of ['inner', 'outer', 'icicle']) { geo[k].computeBoundingSphere(); const m = new THREE.Mesh(geo[k], k === 'outer' ? out : k === 'inner' ? inn : inn); scene.add(m); g.push(m); if (k !== 'icicle') shadow.add(new THREE.Mesh(geo[k], dm)); }
  return g;
}
export function water(scene, refl, rm) {
  const y = W.m.waterY, g = new THREE.PlaneGeometry(330, 127, 1, 1); g.rotateX(-Math.PI / 2); g.translate(cx(1660), y, -1630.5);
  const m = new THREE.Mesh(g, mat(`varying vec3 vP; void main(){vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, WATER_F, { uniforms: { tRefl: { value: refl }, uRM: { value: rm } }, transparent: true, depthWrite: true })); m.renderOrder = 5; scene.add(m); return m;
}

// ---------- 山小屋・ゲート・旗 ----------
const BLD_V = `attribute float aMat; varying vec3 vP,vN,vO; varying float vM; void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vO=position;vN=normalize(mat3(modelMatrix)*normal);vM=aMat;gl_Position=projectionMatrix*viewMatrix*w;}`;
const BLD_F = /* glsl */`${TRI} uniform sampler2D tSign; varying vec3 vP,vN,vO; varying float vM; void main(){if(vP.y<uClipY)discard;vec3 N=normalize(vN),V=normalize(uCam-vP),N0=N;int m=int(vM+.5);vec3 aux=auxAt(vP.xz);aux.r=min(aux.r,uSunTan-.02);Surf s;s.P=vP;s.V=V;s.metal=0.;s.ao=mix(.5,1.,sat(vO.y*.7+.2));s.sss=0.;s.sssCol=vec3(0.);s.coat=0.;s.sheen=0.;vec3 em=vec3(0.);
 vec4 n=texture2D(tNoise,vec2(vO.x*.11+vO.z*.07,vO.y*.9)),n2=texture2D(tNoise,vO.xz*.21+vO.y*.13);
 if(m==0){vec4 t=tx(vec2(vO.y*.62,(vO.x+vO.z)*.3),1.);s.alb=t.rgb*vec3(.95,.66,.44)*(.7+.5*n.g);s.rough=.72;N=bumpN(N,vP,t.a*.022);}
 else if(m==1){float r;s.alb=tri(vO,N,.5,r)*1.15;s.rough=.9;}
 else if(m==2){s.alb=vec3(.9,.925,.955);s.rough=.6;s.sss=.45;s.sssCol=vec3(.3,.45,.7);s.ao=1.;N=normalize(N+vec3(n2.r-.5,0.,n2.g-.5)*.35);}
 else if(m==3){s.alb=vec3(.02);s.rough=.06;s.coat=.6;em=vec3(1.,.50,.17)*(1.1+.9*n2.r);}
 else if(m==4){s.alb=vec3(.03);s.rough=.4;}
 else if(m==6){vec2 u=vec2(vO.x/23.+.5,(vO.y-6.775)/1.35);vec4 t=texture2D(tSign,vec2(N.z>0.?u.x:1.-u.x,u.y));s.alb=t.rgb;s.rough=.7;s.sss=.5;s.sssCol=vec3(.7);}
 else{vec4 t=tx(vec2(vO.x+vO.z,vO.y)*.6,1.);s.alb=t.rgb*vec3(1.,.8,.6)*(.75+.4*n.g);s.rough=.7;N=bumpN(N,vP,t.a*.015);}
 if(m!=2&&m!=3&&m!=6){float sn=smoothstep(.72,.9,N0.y+(n2.g-.5)*.3);s.alb=mix(s.alb,vec3(.9,.925,.955),sn*.9);}
 s.N=N;gl_FragColor=vec4(finish(shadeObj(s,sunVis(vP,N0,aux,gl_FragCoord.xy),aux)+em,vP),1.);}`;
export function village(scene, shadow, geo, person) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 64; const c = cv.getContext('2d'); c.fillStyle = '#14233a'; c.fillRect(0, 0, 1024, 64); c.fillStyle = '#ff6a2b'; c.fillRect(0, 0, 1024, 6); c.fillRect(0, 58, 1024, 6); c.fillStyle = '#fff'; c.font = '700 40px "Helvetica Neue",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '22px'; c.fillText('FIRST LIGHT', 512, 34);
  c.fillStyle = '#ff6a2b'; for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) if ((i + j) & 1) { c.fillRect(20 + i * 22, 10 + j * 22, 22, 22); c.fillRect(828 + i * 22, 10 + j * 22, 22, 22); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = mat(BLD_V, BLD_F, { uniforms: { tSign: { value: t } }, side: THREE.DoubleSide }), dm = depthMat(`void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`, DEPTH_F, { side: THREE.DoubleSide });
  const put = (g, x, z, r, s = 1, dy = 0) => { for (const [sc, ma] of [[scene, m], [shadow, dm]]) { const e = new THREE.Mesh(sc === shadow && g.lo || g, ma); if (g.lo && sc === scene) LODS.push({ m: e, hi: g, lo: g.lo, a: z - 110, b: z + 110 }); e.position.set(x, height(x, z) + dy, z); e.rotation.y = r; e.scale.setScalar(s); e.updateMatrixWorld(); sc.add(e); if (-z > W.m.finish - 320) CULL.push(e); } };
  const F = W.m.finish; put(geo.gate, cx(F), -F, 0, 1.35); crowd(scene, shadow, F, person);
  for (const [dd, u, r, s] of [[34, -31, .75, 1.35], [40, 31, -.7, 1.3], [66, -27, .35, 1.2], [74, 26, -.4, 1.35], [98, 1, .02, 1.7], [-8, 47, -1.1, 1.2], [-2, -49, 1.0, 1.25], [96, -40, .3, 1.3], [104, 42, -.2, 1.3], [-884, 58, -.9, .8]]) put(geo.lodge, cx(F + dd) + u, -(F + dd), r, s, -.25);
  return (x, d, r) => put(geo.lodge, x, -d, r, 1.25, -.5);
}
// ゴール前の観客・防護ネット・のぼり、コース脇の竹ポール
export function inst(scene, shadow, g, A, n, vsBody, col, uni = {}) {
  if (n === 1 && vsBody === 'vC=p;' && !g.part) { // コースに沿って長くつながった形は、150m ごとに分けて見える所だけ描く
    const P = g.attributes.position, I = g.index.array, B = new Map(); let r; for (let i = 0; i < I.length; i += 3) { const k = Math.floor(P.getZ(I[i]) / 150); let b = B.get(k); if (!b) B.set(k, b = []); b.push(I[i], I[i + 1], I[i + 2]); }
    for (const b of B.values()) { const q = light(g, new THREE.BufferAttribute(P.count > 65535 ? new Uint32Array(b) : new Uint16Array(b), 1)), s = new THREE.Box3(), v = new THREE.Vector3(); q.part = 1; for (const i of b) s.expandByPoint(v.fromBufferAttribute(P, i)); const m = inst(scene, shadow, q, A, 1, vsBody, col, uni); for (const e of [m, m.userData.sh]) if (e) { e.geometry.boundingSphere = s.getBoundingSphere(new THREE.Sphere()); e.frustumCulled = true; } r ||= m; }
    return r;
  }
  const q = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); for (const k in A) q.setAttribute(k, new THREE.InstancedBufferAttribute(A[k], A[k].length / n)); q.instanceCount = n;
  const at = Object.keys(A).map(k => `attribute ${['float', 'vec2', 'vec3', 'vec4'][A[k].length / n - 1]} ${k};`).join('') + 'attribute float aPart;';
  const v = s => `${ROT}${at}${s ? '' : 'varying vec3 vP,vN,vC;varying vec2 vUv;varying float vM;'}void main(){${s ? 'vec3 vP,vN,vC;vec2 vUv;float vM;' : ''}vec3 p=position,n=normal;vUv=uv;vM=aPart;${vsBody}vP=p+iPos.xyz;vN=n;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
  const f = `${uni.tSign ? 'uniform sampler2D tSign;' : ''}varying vec3 vP,vN,vC;varying vec2 vUv;varying float vM;void main(){if(vP.y<uClipY)discard;vec3 V=normalize(uCam-vP),N=normalize(vN);if(dot(N,V)<0.)N=-N;vec3 aux=auxAt(vP.xz);Surf s;s.P=vP;s.V=V;s.metal=0.;s.rough=.7;s.ao=1.;s.coat=0.;s.sheen=.4;s.sss=0.;s.sssCol=vec3(0.);${col}s.N=N;gl_FragColor=vec4(finish(shadeObj(s,sunVis(vP,N,aux,gl_FragCoord.xy),aux),vP),1.);}`;
  const m = new THREE.Mesh(q, mat(v(0), f, { side: THREE.DoubleSide, uniforms: uni })); m.frustumCulled = false; scene.add(m); CULL.push(m); if (shadow) { const e = new THREE.Mesh(g.lo ? light(q, g.lo.index) : q, depthMat(v(1), DEPTH_F, { side: THREE.DoubleSide })); e.frustumCulled = false; shadow.add(e); CULL.push(e); m.userData.sh = e; }
  if (g.lo) { const z = []; for (let i = 2; i < n * 4; i += 4) z.push(A.iPos[i]); LODS.push({ m, hi: q, lo: light(q, g.lo.index), a: Math.min(...z) - 35, b: Math.max(...z) + 35 }); }
  return m;
}
/** 動かない集まりを、画面や影の外にあるときは描かないようにする。r: 1 個の大きさ */
export function bound(m, r) { const a = m.geometry.attributes.iPos, b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) b.expandByPoint(v.fromBufferAttribute(a, i)); const s = b.getBoundingSphere(new THREE.Sphere()); s.radius += r; for (const e of [m, m.userData.sh]) if (e) { e.geometry.boundingSphere = s; e.frustumCulled = true; } }
export const CULL = [];
/** 遠いときに軽い形へ替えるもの。コースは z に沿うので z の範囲 a〜b だけで見る */
export const LODS = [], lods = z => { for (const o of LODS) { const g = z > o.a && z < o.b ? o.hi : o.lo; if (o.m.geometry !== g) o.m.geometry = g; } };
export const merge = L => { const P = [], N = [], T = [], M = [], I = []; let o = 0; for (const [g, m] of L) { P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); T.push(...g.attributes.uv.array); for (let i = 0; i < g.attributes.position.count; i++) M.push(m); for (const i of g.index.array) I.push(i + o); o += g.attributes.position.count; } const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); r.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); r.setAttribute('aPart', new THREE.Float32BufferAttribute(M, 1)); r.setIndex(I); return r; };
function crowd(scene, shadow, F, person) {
  let q = 7; const rn = () => (q = q * 16807 % 2147483647) / 2147483647; const HW = 13.5;
  // 観客: 胴・頭・帽子・脚・振り上げる腕
  const C = (a, b, h, s = 9) => new THREE.CylinderGeometry(a, b, h, s, 2), g = new THREE.BufferGeometry(), pg_ = person.geo.person, L = person.meta.armL, RR = person.meta.armR; for (const [a, b] of [['position', 'position'], ['normal', 'normal'], ['uv', 'uv'], ['aPart', 'aMat']]) g.setAttribute(a, pg_.attributes[b]); g.setIndex(pg_.index); g.lo = pg_.lo;
  const P = [], K = [], pal = [[.75, .10, .05], [.05, .16, .42], [.85, .45, .05], [.06, .30, .24], [.55, .55, .58], [.10, .10, .13], [.45, .06, .22], [.05, .38, .55], [.80, .68, .30]];
  for (let i = 0; i < 230; i++) { const s = i & 1 ? 1 : -1, d = F - 30 * Math.pow(rn(), 1.1) + (rn() < .25 ? rn() * 12 : 0), x = cx(d) + s * (HW + .7 + Math.pow(rn(), 1.6) * 5); P.push(x, height(x, -d) - .04, -d, .93 + rn() * .16); K.push(...pal[rn() * pal.length | 0].map(v => v * (.8 + rn() * .4)), rn()); }
  CULL.far = CULL.length; /* 観客は近づいてから描く */ inst(scene, shadow, g, { iPos: new Float32Array(P), iCol: new Float32Array(K) }, P.length / 4, `float near=smoothstep(120.,30.,distance(uRider.xz,iPos.xz));float hp=abs(sin(uTime*(5.+iCol.w*3.)+iCol.w*30.))*near;float up=smoothstep(.15,.75,near)*step(.25,iCol.w)*uv.x;float sg=sign(p.x);float an=-sg*(2.45*up*(.7+.3*fract(iCol.w*7.))+sin(uTime*9.+iCol.w*20.+sg)*.22*up);vec2 c=vec2(sg*${Math.abs(L[0]).toFixed(3)},${L[1].toFixed(3)});p.xy=c+rot(an)*(p.xy-c);n.xy=rot(an)*n.xy;p.y+=hp*.16;p*=iPos.w;float ry=(iPos.x>uCaveCx[16]*0.+uRider.x?-1.:1.)*(1.2+.5*(iCol.w-.5));p.xz=rot(-ry)*p.xz;n.xz=rot(-ry)*n.xz;vC=iCol.xyz;`,
    `int m=int(vM+.5);vec4 nn=texture2D(tNoise,vP.xy*1.3+vP.z);if(m==0){s.alb=vC*(.8+.4*nn.g);N=normalize(N+vec3(0.,cos(vP.y*70.)*.28,0.));s.rough=.5;}else if(m==1)s.alb=vec3(.55,.36,.27);else if(m==2){s.alb=vC.zxy*.9+.05;}else if(m==3)s.alb=mix(vec3(.03,.035,.05),vC.zxy*.35,step(.5,fract(vC.x*37.)));else if(m==5)s.alb=vec3(.16);else s.alb=vec3(.02);`);
  // ネット
  const fg = merge([[new THREE.PlaneGeometry(4, 1.25, 8, 3).translate(0, .62, 0), 0], [C(.035, .035, 1.6).translate(-2, .8, 0), 1]]), a = []; for (let d = F - 30; d < F + 18; d += 4) for (const s of [-1, 1]) { const x = cx(d) + s * HW, x2 = cx(d + 4) + s * HW; a.push((x + x2) / 2, (height(x, -d) + height(x2, -d - 4)) / 2, -d - 2, Math.atan2(4, x2 - x)); }
  inst(scene, shadow, fg, { iPos: new Float32Array(a) }, a.length / 4, `p.z+=sin(uTime*2.+iPos.z+p.x)*.03*(1.25-p.y);p.xz=rot(-iPos.w)*p.xz;n.xz=rot(-iPos.w)*n.xz;vC=vec3(0.);`, `if(vM<.5){vec2 u=vUv*vec2(4.,1.25)/.055;vec2 f=abs(fract(u)-.5);float w=max(fwidth(u.x),fwidth(u.y));float cov=mix(step(.36,max(f.x,f.y)),.48,smoothstep(.25,.9,w));if(vUv.y<.93&&cov<ign(gl_FragCoord.xy)*.98+.01)discard;s.alb=vec3(.93,.19,.02);s.sss=.6;s.sssCol=vec3(1.,.5,.2);}else s.alb=vec3(.85,.85,.82);`);
  // のぼり旗
  const bg = merge([[new THREE.PlaneGeometry(.95, 3.5, 6, 12).translate(.52, 2.7, 0), 0], [C(.03, .04, 4.7).translate(0, 2.35, 0), 1]]), b = []; for (let d = F - 27; d < F + 6; d += 9) for (const s of [-1, 1]) { const x = cx(d) + s * (HW + .35); b.push(x, height(x, -d), -d, s); }
  inst(scene, shadow, bg, { iPos: new Float32Array(b) }, b.length / 4, `float k=p.x;p.z+=sin(k*3.-uTime*5.+iPos.z)*.16*k+sin(p.y*2.+uTime*3.)*.05*k;p.xz=rot(.5*iPos.w)*p.xz;n.xz=rot(.5*iPos.w)*n.xz;vC=vec3(mod(-iPos.z/9.,2.)>1.);`, `if(vM<.5){float st=step(.5,fract((vUv.x+vUv.y*3.2)*1.2));s.alb=vC.x>.5?mix(vec3(.93,.20,.03),vec3(.95,.55,.12),st*step(vUv.y,.35)):mix(vec3(.025,.06,.13),vec3(.90),st*step(vUv.y,.35));s.sss=.8;s.sssCol=vec3(1.,.6,.35);}else s.alb=vec3(.75);`);
  // コース脇の竹ポール: 近くを流れてスピードを伝える
  const pg = merge([[C(.024, .034, 1.75, 7).translate(0, .72, 0), 0]]), c = []; CULL.poles = CULL.length; for (let d = 60; d < 2400; d += 17) { if (d > 1100 && d < 1980) continue; const w = Math.min(width(d) * .62, 13.5), m = 0, dg = Math.atan2(cx(d + 5) - cx(d - 5), 10); for (const s of [-1, 1]) { const x = cx(d) + m * .6 + s * (w + rn() * 1.6); c.push(x, height(x, -d), -d, (rn() - .5) * .22 + dg * 0); } }
  inst(scene, shadow, pg, { iPos: new Float32Array(c) }, c.length / 4, `p.x+=p.y*iPos.w;p.z+=p.y*iPos.w*.6;vC=vec3(p.y);`, `s.alb=mix(vec3(.48,.36,.17)*(.8+.2*step(.12,fract(vC.y*4.))),vec3(.95,.20,.03),step(1.22,vC.y));s.sss=.3;s.sssCol=vec3(1.,.5,.2);`);
}
// フリーライドの旗(2 本 1 組)。通過するとフローがたまる
export function park(scene, shadow, R) {
  const P = [], N = [], T = [], M = [], I = []; const vert = (p, n, u, m) => { P.push(...p); N.push(...n); T.push(...u); M.push(m); return P.length / 3 - 1; }, V = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
  const quad = (a, b, c, d, n, m, u = [0, 0, 1, 1]) => { const i = [vert(a, n, [u[0], u[1]], m), vert(b, n, [u[2], u[1]], m), vert(c, n, [u[2], u[3]], m), vert(d, n, [u[0], u[3]], m)]; I.push(i[0], i[1], i[2], i[0], i[2], i[3]); };
  // 点列に沿った筒
  const tube = (L, rad, sd, m, S = 8) => { let pr = 0, len = 0; L.forEach((p, k) => { const a = L[Math.max(0, k - 1)], b = L[Math.min(L.length - 1, k + 1)], d = b.map((v, i) => v - a[i]), l = Math.hypot(...d); d.forEach((v, i) => d[i] = v / l); const up = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0], x = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]], xl = Math.hypot(...x); x.forEach((v, i) => x[i] = v / xl); const y = [x[1] * d[2] - x[2] * d[1], x[2] * d[0] - x[0] * d[2], x[0] * d[1] - x[1] * d[0]]; if (k) len += Math.hypot(...p.map((v, i) => v - L[k - 1][i])); const s = P.length / 3; for (let j = 0; j <= S; j++) { const t = j / S * 6.2832, n = x.map((v, i) => v * Math.cos(t) + y[i] * Math.sin(t)); vert(V(p, n, rad), n, [len, j / S], m); } if (k) for (let j = 0; j < S; j++) I.push(pr + j, pr + j + 1, s + j, s + j, pr + j + 1, s + j + 1); pr = s; }); };
  const wild = []; for (const r of R) if (r.t !== 'zip') {
    const rx = -r.tz, rz = r.tx, at = (s, l, dy) => [r.x0 + r.tx * s + rx * l, r.y(s) + dy, r.z0 + r.tz * s + rz * l], n = Math.ceil(r.L / .7), ln = (l, dy) => Array.from({ length: n + 1 }, (_, i) => at(i / n * r.L, l, dy)), c = (r.c || 0) * 10, R_ = [rx, 0, rz], U_ = [0, 1, 0], F_ = [r.tx, 0, r.tz], neg = a => a.map(v => -v);
    if (r.t === 'log') { tube(ln(0, -r.w), r.w, 0, 4, 12); for (const s of [0, r.L]) { const o = P.length / 3, p = at(s, 0, -r.w), f = s ? F_ : neg(F_); vert(p, f, [0, 0], 5); for (let j = 0; j <= 12; j++) { const t = j / 12 * 6.2832; vert([p[0] + rx * Math.cos(t) * r.w, p[1] + Math.sin(t) * r.w, p[2] + rz * Math.cos(t) * r.w], f, [1, j / 12], 5); if (j) I.push(o, o + j, o + j + 1); } } }
    else if (r.w > .3) { const H = .34; for (let i = 0; i < n; i++) { const a = i / n * r.L, b = (i + 1) / n * r.L, u = [a, 0, b, 1]; quad(at(a, -r.w, 0), at(b, -r.w, 0), at(b, r.w, 0), at(a, r.w, 0), U_, 2 + c, u); for (const g of [-1, 1]) quad(at(a, g * r.w, -H), at(b, g * r.w, -H), at(b, g * r.w, 0), at(a, g * r.w, 0), R_.map(v => v * g), 1 + c, u); } for (const g of [-1, 1]) tube(ln(g * r.w, -.005), .032, 0, 0, 6); for (const [s, f] of [[0, neg(F_)], [r.L, F_]]) quad(at(s, -r.w, -H), at(s, r.w, -H), at(s, r.w, 0), at(s, -r.w, 0), f, 1 + c, [0, 0, .8, 1]); }
    else if (r.t === 'pipe') { tube(ln(0, -.2), .2, 0, 0, 14); for (let s = 0; s <= r.L; s += r.L / 5) tube([at(s - .09, 0, -.2), at(s + .09, 0, -.2)], .27, 0, 0, 14); }
    else if (r.t === 'fence') { tube(ln(0, -.09), .09, 0, 4, 8); tube(ln(0, -.42), .06, 0, 4, 7); for (let s = .2; s < r.L; s += 2.6) { const p = at(s, 0, .0), y = r.g(s) - .4; tube([[p[0] + rx * .12, p[1] - .02, p[2] + rz * .12], [p[0] + rx * .12, y, p[2] + rz * .12]], .075, 0, 4, 7); } }
    else { tube(ln(0, -.07), .07, 0, 1 + c, 10); tube(ln(0, -.30), .03, 0, 0, 6); }
    // 脚: 雪面まで
    if (r.t !== 'fence') for (let s = .8; s < r.L; s += r.t === 'log' ? 5.4 : 3.6) for (const g of r.w > .3 ? [-.7, .7] : [0]) { const p = at(s, g * r.w, r.w > .3 ? -.3 : -.1), y = r.g(s) - .4; if (p[1] - y > .15) tube([p, [p[0], y, p[2]]], r.t === 'log' ? .11 : .04, 0, r.t === 'log' ? 4 : 0, 7); }
    // 入り口の雪のスロープ
    { const K = 8, hw = Math.max(.75, r.w + .4), A = []; for (let i = 0; i <= K; i++) { const s = -4 + 4.0 * i / K; for (const [l, dy] of [[-hw - .8, 'g'], [-hw, 0], [0, .015], [hw, 0], [hw + .8, 'g']]) { const p = at(s, l, 0), g = height(p[0], p[2]) - .06; p[1] = dy === 'g' ? g : Math.max(g, r.y(s) - .035 + dy); const nn = l < -hw ? [-.6 * rx, .8, -.6 * rz] : l > hw ? [.6 * rx, .8, .6 * rz] : U_; A.push(vert(p, nn, [l, s], 3)); } } for (let i = 0; i < K; i++) for (let j = 0; j < 4; j++) { const a = A[i * 5 + j]; I.push(a, a + 1, a + 5, a + 5, a + 1, a + 6); } for (let j = 0; j < 4; j++) { const q = k => P.slice((A[K * 5 + j + k]) * 3, (A[K * 5 + j + k]) * 3 + 3), a = q(0), b = q(1), dn = p => [p[0], height(p[0], p[2]) - .3, p[2]]; quad(dn(a), dn(b), b, a, F_, 3); } }
    if (r.d > PARK_D[0]) for (const g of [-1, 1]) { const p = at(-RAMP - .5, g * 2.6, 0); wild.push(p[0], height(p[0], p[2]), p[2], (r.c || 0) + .1); }
  }
  // キッカーの縁に青い線と旗、入り口のアーチ
  for (const [d, u, , w] of W.m.kick) if (d > PARK_D[0]) { for (const o of [0, -2.2]) { const q = 14, hw = w * .62; for (let i = 0; i < q; i++) { const X = k => cx(d) + u + (k / q * 2 - 1) * hw, a = (k, z) => [X(k), height(X(k), z) + .035, z], z = -(d - .8 + o); quad(a(i, z), a(i + 1, z), a(i + 1, z - .22), a(i, z - .22), [0, 1, 0], 6); } } for (const g of [-1, 1]) { const x = cx(d) + u + g * w * .8; wild.push(x, height(x, -d + 1), -d + 1, 1.1); } }
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 64; const c = cv.getContext('2d'); c.fillStyle = '#10294d'; c.fillRect(0, 0, 1024, 64); c.fillStyle = '#ff6a2b'; c.fillRect(0, 0, 1024, 5); c.fillRect(0, 59, 1024, 5); c.fillStyle = '#fff'; c.font = '800 42px "Helvetica Neue",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '16px'; c.fillText('SUNRISE PARK', 512, 35); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  { const d = 2393, z = -d, x = cx(d), h = height(x, z), a = 14, y0 = h + 5.6, y1 = y0 + 1.6; for (const g of [-1, 1]) { const X = x + g * a, b = height(X, z) - .4; for (const e of [-.35, .35]) for (const f of [-.35, .35]) tube([[X + e, b, z + f], [X + e, y1, z + f]], .045, 0, 0, 6); for (let k = 0; k < 9; k++) { const ya = b + .4 + k * (y1 - b) / 9, yb = ya + (y1 - b) / 9; for (const f of [-.35, .35]) tube([[X - .35 * (k & 1 ? 1 : -1), ya, z + f], [X + .35 * (k & 1 ? 1 : -1), yb, z + f]], .025, 0, 0, 5); } }
    quad([x - a, y0, z + .2], [x + a, y0, z + .2], [x + a, y1, z + .2], [x - a, y1, z + .2], [0, 0, 1], 7, [0, 0, 1, 1]); quad([x + a, y0, z - .2], [x - a, y0, z - .2], [x - a, y1, z - .2], [x + a, y1, z - .2], [0, 0, -1], 7, [0, 0, 1, 1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(M, 1)); g.setIndex(I); const k0 = CULL.length;
  inst(scene, shadow, g, { iPos: new Float32Array(4) }, 1, 'vC=p;', `int m=int(mod(vM+.5,10.));float red=step(9.5,vM);vec4 nn=texture2D(tNoise,vUv*vec2(.35,1.)+vP.xz*.05);vec3 main_=mix(vec3(.015,.10,.42),vec3(.80,.045,.02),red);
   if(m==0){s.alb=vec3(.42,.44,.47);s.metal=.85;s.rough=.34+.2*nn.g;}
   else if(m==1){float st=step(.5,fract((vUv.x+vUv.y*.6)*.25));s.alb=mix(main_,vec3(.93,.50,.02),st*step(.18,vUv.y)*step(vUv.y,.82)*.95);s.rough=.42;s.coat=.4;}
   else if(m==2){float sc=smoothstep(.45,.75,texture2D(tNoise,vec2(vUv.x*.02,vUv.y*2.3)).g);s.alb=mix(vec3(.62,.66,.70),main_,step(abs(vUv.y-.5),.10));s.alb*=1.-.22*sc;s.rough=.3+.25*sc;s.coat=.5;}
   else if(m==3){s.alb=vec3(.90,.925,.955);s.rough=.62;s.sss=.45;s.sssCol=vec3(.35,.5,.75);vec4 a=texture2D(tNoise,vP.xz*.55),b=texture2D(tNoise,vP.xz*3.1);N=normalize(N+vec3(a.r-.5+.5*(b.g-.5),0.,a.g-.5+.5*(b.r-.5))*.55);}
   else if(m==4){float gr=texture2D(tNoise,vec2(vUv.x*.08,vUv.y*2.)).g;vec4 t=tx(vec2(vUv.y*2.,vUv.x*.7),0.);s.alb=t.rgb*(.7+.7*gr);vec3 G=N;N=bumpN(N,vP,t.a*.03);float sn=smoothstep(.50,.72,texture2D(tNoise,vP.xz*.45).g)*smoothstep(.55,.2,G.y)*step(0.,G.y);s.alb=mix(s.alb,vec3(.88),sn);s.rough=.8;}
   else if(m==5){s.alb=mix(vec3(.42,.28,.15),vec3(.60,.43,.25),step(.5,fract(vUv.x*7.)));s.rough=.8;}
   else if(m==6){s.alb=vec3(.05,.22,.72);s.rough=.6;if(nn.g<.34)discard;}
   else s.alb=texture2D(tSign,vUv).rgb;`, { tSign: { value: t } }); CULL.length = k0; // 丸太は上の斜面にもあるので常に描く
  const C = (a, b, h, s = 9) => new THREE.CylinderGeometry(a, b, h, s, 2), bg = merge([[new THREE.PlaneGeometry(.72, 2.5, 6, 10).translate(.4, 1.95, 0), 0], [C(.022, .03, 3.4).translate(0, 1.6, 0), 1]]);
  inst(scene, shadow, bg, { iPos: new Float32Array(wild) }, wild.length / 4, `float k=p.x;p.z+=sin(k*4.-uTime*6.+iPos.x)*.14*k+sin(p.y*2.+uTime*3.)*.05*k;p.xz=rot(.35)*p.xz;n.xz=rot(.35)*n.xz;vC=vec3(iPos.w);`, `if(vM<.5){float e=vUv.x*.9+pow(abs(vUv.y-.55),4.)*4.;if(e>.95)discard;s.alb=mix(vec3(.02,.13,.55),vec3(.88,.06,.03),step(1.,vC.x));s.alb=mix(s.alb,vec3(.92),step(.42,vUv.y)*step(vUv.y,.58));s.sss=.8;s.sssCol=vec3(.6,.6,.8);}else s.alb=vec3(.75);`);
}
export function gates(scene, shadow) {
  // 一本道の旗と、分かれ道の旗。分かれ道では左・中央・右のどれを通っても得点になる(l: 分かれ道の番号、-1 は中央)
  const G = [], add = (d, u, h, l) => G.push({ d, x: cx(d) + u, h, z: -d, hit: 0, t: 0, ...(l === undefined ? {} : { l }) });
  for (const [d, u] of [[62, 0], [120, 0], [195, 0], [716, 0], [1100, 0], [1180, 0], [1262, 0], [1345, 2], [1410, -2], [1462, 0], [1704, 0], [1936, 0], [1985, -4], [2376, 0], [2882, 0]]) add(d, way(d) + u, inSec(d, 15) ? 2.9 : d > 1300 && d < 1500 ? 3.2 : 4.2);
  for (const [a, b, D] of [[0, 1, [395, 470, 560]], [2, 3, [815, 925, 1020]], [4, 5, [2105, 2175, 2245]], [6, 7, [2450, 2548, 2640]], [8, 9, [2692, 2776, 2846]], [10, 11, [1758, 1822, 1886]]]) D.forEach((d, i) => { add(d, (i - 1) * (d > 2380 ? 2 : a === 10 ? -5 : 6), 4.2, -1); for (const l of [a, b]) add(d, laneU(l, d), LANE[l].t === 'wood' || LANE[l].t === 'rock' ? 2.9 : 3.6, l); });
  G.sort((a, b) => a.d - b.d);
  const pole = new THREE.CylinderGeometry(.022, .03, 2.5, 8); pole.translate(0, 1.0, 0); const cloth = new THREE.PlaneGeometry(.62, .92, 10, 8); cloth.translate(.335, 1.72, 0);
  const A = new Float32Array(G.length * 8), S = new Float32Array(G.length * 2); G.forEach((g, i) => { for (const s of [0, 1]) { const x = g.x + (s ? 1 : -1) * g.h; A.set([x, height(x, g.z), g.z, s ? 1 : -1], (i * 2 + s) * 4); } });
  const vs = c => `attribute vec4 iPos; attribute float iHit; varying vec3 vP,vN; varying vec2 vUv; varying float vH; void main(){vec3 p=position;vec3 n=normal;p*=1.+.55*smoothstep(50.,130.,distance(uCam.xz,iPos.xz));vH=iHit;vUv=uv;
   ${c ? `float k=p.x-.03;float t=uTime*7.+iPos.x*2.;float w=sin(k*9.-t)*.09*k/.3+sin(k*17.-t*1.7+p.y*3.)*.025*k/.3;p.z+=w;n=normalize(vec3(-cos(k*9.-t)*.9*k,.12*sin(p.y*5.+t),1.));` : ''}
   float b=iHit*sin(uTime*22.)*.16*(p.y);p.x*=iPos.w;p.x+=b;vP=p+iPos.xyz;vN=n;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
  const fs = c => `varying vec3 vP,vN; varying vec2 vUv; varying float vH; void main(){if(vP.y<uClipY)discard;vec3 V=normalize(uCam-vP),N=normalize(vN);if(dot(N,V)<0.)N=-N;vec3 aux=auxAt(vP.xz);Surf s;s.P=vP;s.N=N;s.V=V;s.metal=0.;s.rough=.55;s.ao=1.;s.coat=0.;s.sheen=.5;s.sss=${c ? '1.' : '0.'};s.sssCol=vec3(1.,.55,.3);
   ${c ? `float st=step(.5,fract((vUv.x+vUv.y*.7)*2.2));s.alb=mix(vec3(.95,.16,.02),vec3(.96,.30,.03),st);s.alb=mix(s.alb,vec3(.92),step(.93,vUv.x)+step(vUv.y,.05));` : `s.alb=mix(vec3(.95,.2,.03),vec3(.9),step(.5,fract(vUv.y*4.)));`}
   vec3 c=shadeObj(s,sunVis(vP,N,aux,gl_FragCoord.xy),aux);c+=s.alb*vH*1.8;gl_FragColor=vec4(finish(c,vP),1.);}`;
  const hit = new THREE.InstancedBufferAttribute(S, 1); for (const [g, c] of [[pole, 0], [cloth, 1]]) {
    const q = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); q.setAttribute('iPos', new THREE.InstancedBufferAttribute(A, 4)); q.setAttribute('iHit', hit); q.instanceCount = G.length * 2;
    const m = new THREE.Mesh(q, mat(vs(c), fs(c), { side: THREE.DoubleSide })); m.frustumCulled = false; scene.add(m); const s = new THREE.Mesh(q, depthMat(vs(c).replace(/varying [^;]*;/g, '').replace('void main(){', 'void main(){vec3 vP,vN;vec2 vUv;float vH;'), DEPTH_F, { side: THREE.DoubleSide })); s.frustumCulled = false; shadow.add(s);
  }
  G.update = dt => { let ch = 0; G.forEach((g, i) => { if (g.t > 0) { g.t = Math.max(0, g.t - dt); S[i * 2] = S[i * 2 + 1] = g.t; ch = 1; } }); if (ch) hit.needsUpdate = true; };
  G.reset = () => G.forEach((g, i) => { g.hit = 0; g.t = 0; S[i * 2] = S[i * 2 + 1] = 0; hit.needsUpdate = true; }); return G;
}
/** 分かれ道のある斜面で、物を置いてよいか。中央は開けた雪面のまま、道どうしのあいだと外側だけに置く */
export const roomy = (x, d, m = 0) => { const u = Math.abs(x - cx(d)); if (u < 16 + m) return false; for (let i = 0; i < LANE.length; i++) { const l = LANE[i]; if (d > l.d[0] && d < l.d[3] && Math.abs(x - cx(d) - laneU(i, d)) < (TIGHT_[l.t] || 11) + m) return false; } return true; };
const TIGHT_ = { wood: 4.5, rock: 5, pipe: 14, step: 14, bank: 14, roof: 12 };
// 旗の通り道とスタート地点の木を取り除く
export function clearTrees(G) {
  const T = W.trees, F = W.m.finish, e = []; let q = 31; const rn = () => (q = q * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < T.length; i += 4) { const x = T[i], z = T[i + 2], d = -z, u = Math.abs(x - cx(d)), w = width(d); if (d < 60 && Math.abs(x) < 40 || nearRail(x, z, 5) || d > PARK_D[0] - 20 && u < 46 || d > F - 40 && d < F + 90 && u < 72) continue; if (u < w && d > 40 && d < F && (d > 1060 && d < 1704 ? u < w * .8 : !roomy(x, d))) continue;
    // 氷壁の下の斜面は、縁がなみなみになるように間引く
    if (d > 1910 && d < PARK_D[0]) { const s = Math.sign(x - cx(d)) * 1.7; if (u > 52 && u < w + 13 * Math.max(0, Math.sin(d / 21 + s) * .6 + Math.sin(d / 47 - s * 2) * .7)) continue; } e.push(T[i], T[i + 1], T[i + 2], T[i + 3]); }
  // 若木の群れ: 斜面のふちと、道どうしのあいだ
  for (let i = 0; i < 420; i++) { const d = i < 250 ? 230 + rn() * 830 : 1960 + rn() * 420, s = rn() < .5 ? -1 : 1, x = cx(d) + s * (17 + rn() * (width(d) - 15)), z = -d; if (!roomy(x, d, 1) || nearRail(x, z, 7) || G.some(g => Math.abs(z - g.z) < 24 && Math.abs(x - g.x) < g.h + 3)) continue; for (let c = 0, m = 1 + (rn() * 3 | 0); c < m; c++) { const a = x + s * rn() * 3, b = z + (rn() - .5) * 5, h = .16 + rn() * rn() * .5; e.push(a, height(a, b) - .08, b, h); } } W.trees = new Float32Array(e);
  const R = W.rocks, o = []; for (let i = 0; i < R.length; i += 4) { const x = R[i], d = -R[i + 2], u = Math.abs(x - cx(d)) / width(d); if (d > PARK_D[0] - 20 && u < 1.05 || nearRail(x, -d, 7) || d > 1690 && d < 2000 && u < 1.1 || d > 20 && u < .9 && (d < 1060 || d > 1900) && !roomy(x, d, 1)) continue; if (u < .75 && G.some(g => Math.abs(d - g.d) < 22 && Math.abs(x - g.x) < g.h + 4)) continue; o.push(R[i], R[i + 1], R[i + 2], R[i + 3]); }
  // 道どうしのあいだの岩の群れ。開けた中央のふちを示す
  for (let d = 300, k = 0; d < 1060; d += 44 + rn() * 26, k++) { const s = k % 2 ? 1 : -1, x0 = cx(d) + s * (18.5 + rn() * 3); for (let c = 0, m = 2 + (rn() * 2 | 0); c < m; c++) { const x = x0 + s * c * (1 + rn()), z = -d - (rn() - .5) * 4, h = (c ? .7 : 1.6) + rn() * .9; if (!roomy(x, d, .5) || nearRail(x0, -d, 9) || Math.abs(d - 722) < 30) continue; o.push(x, Math.min(height(x, z), ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => height(x + a * h * .85, z + b * h * .85) + h * .1)) + h * .2, z, h); } }
  W.rocks = new Float32Array(o); }
