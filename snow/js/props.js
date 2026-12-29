// 木・岩・氷の洞窟・湖・山小屋・旗
import * as THREE from 'three';
import { U, mat, depthMat } from './shaders.js';
import { W, cx, width, height, normal } from './world.js';

const ROT = `mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}`;
const TREE_V = /* glsl */`${ROT}
attribute vec4 aCol; attribute vec4 iPos; varying vec3 vP,vN; varying vec4 vC; varying vec2 vUv; varying float vFade; uniform vec2 uFadeR;
void main(){float a=iPos.x*3.7+iPos.z*1.3;vec3 p=position*iPos.w;p.xz=rot(a)*p.xz;vec3 n=normal;n.xz=rot(a)*n.xz;
 float w=aCol.b*iPos.w;p.x+=(sin(uTime*1.3+iPos.x*.3+p.y*.4)*.045+sin(uTime*3.1+iPos.z+aCol.a*20.)*.018)*w;p.z+=cos(uTime*1.1+iPos.z*.3)*.03*w;
 vP=p+iPos.xyz;vN=n;vC=aCol;vUv=uv;float d=distance(uCam.xz,iPos.xz);vFade=smoothstep(uFadeR.x,uFadeR.x+4.,d)*(1.-smoothstep(uFadeR.y,uFadeR.y+6.,d));gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const TREE_LIT = /* glsl */`
vec3 treeCol(vec3 P,vec3 N,vec3 V,vec3 alb,float snow,float ao,vec2 fc,float wood){vec3 aux=auxAt(P.xz);float sun=sunVis(P,vec3(0.,.2,0.),aux,fc);
 Surf s;s.P=P;s.N=N;s.V=V;s.alb=mix(alb,vec3(.90,.925,.955),snow);s.rough=mix(.72,.6,snow);s.metal=0.;s.ao=ao;s.sss=mix(.9,.55,snow)*(1.-wood);s.sssCol=mix(vec3(.55,.75,.22),vec3(.35,.5,.75),snow);s.coat=0.;s.sheen=0.;return shadeObj(s,sun*mix(ao,1.,.45),aux);}`;
const TREE_F = /* glsl */`
uniform sampler2D tBranch; varying vec3 vP,vN; varying vec4 vC; varying vec2 vUv; varying float vFade;${TREE_LIT}
void main(){if(vP.y<uClipY)discard;float dc=distance(vP,uCam);if(vFade*smoothstep(1.2,3.4,dc)<ign(gl_FragCoord.xy)+.002)discard;
 vec3 V=normalize(uCam-vP),N=normalize(vN);vec3 alb;float snow=0.,al=1.,wood=0.;vec4 n=texture2D(tNoise,vP.xz*.31+vP.y*.17);
 if(vC.r<.2){alb=mix(vec3(.13,.095,.075),vec3(.24,.19,.155),texture2D(tNoise,vec2(vUv.x*2.,vUv.y*.4)).g*1.3-.2);snow=smoothstep(.55,.75,n.r*.5+.35*dot(N.xz,vec2(.6,-.5))+.1);wood=1.;}
 else if(vC.r<.6){vec4 t=texture2D(tBranch,vUv);al=t.a;vec2 w=fwidth(vUv)*1024.;al=sat((al-.38)/max(fwidth(al),.0001)+.5);if(al<.08)discard;alb=t.rgb*mix(.75,1.2,vC.a);if(!gl_FrontFacing)N=normalize(N*vec3(-1.,1.,-1.)+vec3(0.,.3,0.));snow=smoothstep(.42,.66,n.g*.8+.22*N.y)*.72;}
 else {alb=vec3(1.);snow=1.;vec3 b=vec3(texture2D(tNoise,vP.xz*.9).g-.5,0.,texture2D(tNoise,vP.zy*.9).g-.5);N=normalize(N+b*1.1);}
 gl_FragColor=vec4(finish(treeCol(vP,N,V,alb,snow,vC.g,gl_FragCoord.xy,wood),vP),al);}`;
const TREE_DV = `${ROT} attribute vec4 aCol; attribute vec4 iPos; varying vec2 vUv; varying float vK; void main(){float a=iPos.x*3.7+iPos.z*1.3;vec3 p=position*iPos.w;p.xz=rot(a)*p.xz;vUv=uv;vK=aCol.r;gl_Position=projectionMatrix*viewMatrix*vec4(p+iPos.xyz,1.);}`;
const TREE_DF = `uniform sampler2D tBranch; varying vec2 vUv; varying float vK; void main(){if(vK>.2&&vK<.6&&texture2D(tBranch,vUv).a<.45)discard;gl_FragColor=vec4(gl_FragCoord.z);}`;
export const DEPTH_F = 'void main(){gl_FragColor=vec4(gl_FragCoord.z);}';
// 遠くの木: 起動時に近景モデルを撮影したビルボード(色 + 法線)
const BILL_V = /* glsl */`attribute vec4 iPos; uniform float uTy,uH; uniform vec2 uFadeR; varying vec3 vP,vR; varying vec2 vUv; varying float vFade,vTy;
void main(){float ty=step(.5,fract(iPos.x*7.31));vTy=ty;vec3 f=uCam-iPos.xyz;f.y=0.;f=normalize(f);vec3 r=vec3(f.z,0.,-f.x);vR=r;float s=iPos.w;vP=iPos.xyz+r*position.x*5.2*s+vec3(0.,(position.y*10.-.4)*s,0.);vUv=vec2(position.x+.5,position.y);
 float d=distance(uCam.xz,iPos.xz);vFade=smoothstep(uFadeR.x-2.,uFadeR.x+6.,d);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);if(vFade<=0.)gl_Position=vec4(2.,2.,2.,1.);}`;
const BILL_F = /* glsl */`uniform sampler2D tIA,tIN; varying vec3 vP,vR; varying vec2 vUv; varying float vFade,vTy;${TREE_LIT}
void main(){if(vP.y<uClipY)discard;vec2 u=vec2((vUv.x+vTy)*.5,vUv.y);vec4 t=texture2D(tIA,u);float al=sat((t.a-.35)/max(fwidth(t.a),.001)+.5);if(al<.06||vFade<ign(gl_FragCoord.xy)+.002)discard;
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
    for (const ty of [0, 1]) { const q = mk(geo[ty ? 'b1' : 'a1'], 2600), me = new THREE.Mesh(q, dm); me.frustumCulled = false; shadow.add(me); this.sets.push({ q, l: 2, max: 2600, ty }); }
    this.impostor(renderer, geo);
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
      for (let s = 0; s < this.sets.length; s++) { const S = this.sets[s]; if (S.ty !== ty || cn[s] >= S.max) continue; if (S.l === 0 ? d < this.R[0] + 9 : S.l === 1 ? d > this.R[0] - 3 && d < R2 : d < rs) { S.q.attributes.iPos.array.set(T.subarray(i * 4, i * 4 + 4), cn[s] * 4); cn[s]++; } }
    } }
    this.sets.forEach((S, i) => { S.q.instanceCount = cn[i]; const A = S.q.attributes.iPos; A.clearUpdateRanges(); A.addUpdateRange(0, cn[i] * 4); A.needsUpdate = true; });
  }
}

const ROCK_V = /* glsl */`${ROT} attribute vec4 iPos; varying vec3 vP,vN,vO; void main(){float a=iPos.x*2.1+iPos.z;vec3 p=position*iPos.w*vec3(1.,.72+.5*fract(iPos.x),1.);p.y-=.28*iPos.w;p.xz=rot(a)*p.xz;vN=normal;vN.xz=rot(a)*vN.xz;vO=p;vP=p+iPos.xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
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
  ['rock_07_0', 'boulder_0', 'rock_07_1', 'boulder_1'].forEach((k, i) => { const q = new THREE.InstancedBufferGeometry(), g = geo[k]; for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setIndex(g.index); q.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(by[i]), 4)); q.instanceCount = by[i].length / 4; const me = new THREE.Mesh(q, m); me.frustumCulled = false; scene.add(me); const s = new THREE.Mesh(q, dm); s.frustumCulled = false; shadow.add(s); });
}

// ---------- 氷河の洞窟: 透過する青い氷 + 水面の揺らぎ(コースティクス) ----------
const CAUS = /* glsl */`float caus(vec2 p){float t=uTime*.9;vec2 a=p*.11+vec2(t*.021,t*.013),b=p*.13-vec2(t*.017,-t*.019)+.4;vec2 w=vec2(texture2D(tNoise,p*.05+t*.01).r,texture2D(tNoise,p*.05+.5-t*.012).r)*.10;float m=min(texture2D(tNoise,a+w).b,texture2D(tNoise,b-w).b);return pow(m*1.32,4.5)*2.2;}`;
const PLAIN_V = `varying vec3 vP,vN; varying vec2 vUv; void main(){vP=position;vN=normal;vUv=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
const ICE_F = /* glsl */`${CAUS} uniform sampler2D tSnow; uniform float uIn; varying vec3 vP,vN; varying vec2 vUv;
float scal(vec2 p){return texture2D(tNoise,p).b;}
void main(){if(vP.y<uClipY)discard;vec3 P=vP,V=uCam-P;float L=length(V);V/=L;vec3 N=normalize(vN);if(dot(N,V)<0.)N=-N;vec3 aux=auxAt(P.xz);float cave=caveIn(P);
 // 溶けてできるスプーン状のくぼみ
 vec3 w=pow(abs(N),vec3(4.));w/=w.x+w.y+w.z;vec3 q=P*.045;float e=.004;vec2 gx=vec2(scal(q.zy+vec2(e,0.)*vec2(1.,1.))-scal(q.zy),scal(q.zy+vec2(0.,e))-scal(q.zy)),gy=vec2(scal(q.xz+vec2(e,0.))-scal(q.xz),scal(q.xz+vec2(0.,e))-scal(q.xz)),gz=vec2(scal(q.xy+vec2(e,0.))-scal(q.xy),scal(q.xy+vec2(0.,e))-scal(q.xy));
 vec3 N0=N;N=normalize(N-(vec3(0.,gx.y,gx.x)*w.x+vec3(gy.x,0.,gy.y)*w.y+vec3(gz.x,gz.y,0.)*w.z)*mix(3.,6.5,uIn));
 vec4 n=texture2D(tNoise,vec2(P.z*.02,P.y*.05));float band=texture2D(tNoise,vec2(P.z*.006,P.y*.09+n.r*.12)).g;
 float th=mix(.45,1.,band);vec3 ice=mix(vec3(.10,.44,.60),vec3(.015,.13,.27),th);float bub=smoothstep(.55,.8,texture2D(tNoise,P.zy*.12+n.rg*.1).g);ice=mix(ice,vec3(.45,.68,.76),bub*.35);
 float nv=sat(dot(N,V));float sun=uIn>.5?0.:sunVis(P,N0,aux,gl_FragCoord.xy);
 if(uIn>.5)sun=cascade(P,N0,gl_FragCoord.xy)*smoothstep(0.,.05,uSunTan-aux.r);
 // 出口と天窓から回り込む光。氷の中を散乱して青く残る (SSS)
 float d=-P.z;float eL=exp(-max(1806.-d,0.)/34.)+.65*exp(-max(d-1650.,0.)/22.);for(int i=0;i<3;i++){vec3 h=vec3(uHoles[i].y,uHoles[i].z,-uHoles[i].x);float r=length((P-h)*vec3(1.,.8,1.));eL+=.95*exp(-r/8.5);}
 vec3 sky=uZen*1.3+uHor*.7+uSunCol*.10;vec3 c;
 vec3 ab=exp(-(vec3(3.4,.62,.34))*th*mix(1.6,.55,sat(eL)));
 vec3 inside=sky*ab*(eL*1.05+.10)*(.55+.45*N.y*-.3+.35)+uSunCol*ab*vec3(.5,.9,1.)*eL*.16;
 vec3 R=reflect(-V,N);float F=.04+.96*pow(1.-nv,5.);
 if(uIn>.5){c=ice*sky*eL*.35+inside;c+=uSunCol*sun*(sat(dot(N,uSunDir)+.35)/1.35)*vec3(.55,.80,.92)*.9;
  float hw=P.y-uWater;float wa=smoothstep(1742.,1776.,d);c+=caus(vec2(P.z,P.x+hw*.8)*1.25)*wa*exp(-hw*.13)*(uSunCol*.34+sky*.4)*vec3(.55,.95,1.)*step(-.2,hw);
  vec3 H=normalize(V+uSunDir);vec3 rf=mix(vec3(.02,.09,.14),sky*.9,smoothstep(.1,.9,eL*.55*(sat(R.z*-.8)+.35)));c+=rf*F*1.6+uSunCol*sun*ggx(sat(dot(N,H)),.05)*.06;}
 else{float sn=smoothstep(.30,.55,N0.y+(n.g-.5)*.4);Surf s;s.P=P;s.N=normalize(mix(N,N0,sn));s.V=V;s.alb=mix(mix(vec3(.30,.62,.76),vec3(.70,.84,.90),bub),vec3(.9,.925,.955),sn);s.rough=mix(.28,.6,sn);s.metal=0.;s.ao=.8;s.sss=.8;s.sssCol=vec3(.2,.55,.85);s.coat=(1.-sn)*.5;s.sheen=0.;c=shadeObj(s,sun,aux);c+=(1.-sn)*sky*vec3(.02,.16,.26)*th;}
 gl_FragColor=vec4(finish(c,P),1.);}`;
const WATER_F = /* glsl */`uniform sampler2D tRefl,tTrail; uniform mat4 uRM; uniform vec4 uTrailC; varying vec3 vP;
void main(){vec3 P=vP,V=uCam-P;float L=length(V);V/=L;vec2 t=vec2(uTime*.02,uTime*.013);float e=.006;
 vec2 g=vec2(0.);for(int i=0;i<2;i++){float k=i==0?.09:.31;vec2 q=P.xz*k+t*(i==0?1.:-2.3);float a=texture2D(tNoise,q).g;g+=vec2(texture2D(tNoise,q+vec2(e,0.)).g-a,texture2D(tNoise,q+vec2(0.,e)).g-a)*(i==0?.55:.30);}
 float tw=smoothstep(23.,17.,max(abs(P.x-uTrailC.x),abs(P.z-uTrailC.y)));vec2 q=P.xz/uTrailC.z;float k=2./2048.;vec4 tr=texture2D(tTrail,q);g+=tw*vec2(texture2D(tTrail,q+vec2(k,0.)).g-tr.g,texture2D(tTrail,q+vec2(0.,k)).g-tr.g)*1.1;
 vec3 N=normalize(vec3(-g.x,1.,-g.y));vec3 aux=auxAt(P.xz);float sun=sunVis(P,vec3(0.,1.,0.),aux,gl_FragCoord.xy);
 vec4 r=uRM*vec4(P,1.);vec2 u=r.xy/r.w+N.xz*vec2(.55,.9)*min(1.,14./L)*vec2(1.,-1.);vec3 rf=texture2D(tRefl,clamp(u,.002,.998)).rgb;float nv=sat(dot(N,V));float F=.02+.98*pow(1.-nv,5.);
 vec3 H=normalize(V+uSunDir);rf+=uSunCol*sun*ggx(sat(dot(N,H)),.012)*.02*.25/max(nv,.08);
 float foam=tw*smoothstep(.30,.95,tr.r+.35*tr.b)*(.45+.55*smoothstep(.35,.62,texture2D(tNoise,P.xz*.9).g));
 vec3 aux2=aux;vec3 fc=vec3(.86,.92,.94)*(uSunCol*sun*sat(uSunDir.y+.12)+skyAmb(vec3(0.,1.,0.))*mix(1.,.2,caveIn(P)));float a=max(F,foam);
 vec3 c=mix(rf*F/max(a,1e-3),fc,foam/max(a,1e-3)*step(F,foam)+0.);if(foam>F)c=mix(rf,fc,foam);gl_FragColor=vec4(c,sat(a));}`;
export function cave(scene, shadow, geo, meta) {
  U.uHoles.value = meta.holes.map(h => new THREE.Vector4(h[0], h[1], h[2], h[3])); for (let i = 0; i < 17; i++) U.uCaveCx.value[i] = cx(1650 + i * 10);
  const inn = mat(PLAIN_V, ICE_F, { uniforms: { uIn: { value: 1 } }, side: THREE.DoubleSide }), out = mat(PLAIN_V, ICE_F, { uniforms: { uIn: { value: 0 } }, side: THREE.DoubleSide }), dm = depthMat(`void main(){gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, DEPTH_F, { side: THREE.DoubleSide });
  const g = []; for (const k of ['inner', 'outer', 'icicle']) { geo[k].computeBoundingSphere(); const m = new THREE.Mesh(geo[k], k === 'outer' ? out : k === 'inner' ? inn : inn); scene.add(m); g.push(m); if (k !== 'icicle') shadow.add(new THREE.Mesh(geo[k], dm)); }
  return g;
}
export function water(scene, refl, rm) {
  const y = W.m.waterY, g = new THREE.PlaneGeometry(200, 290, 1, 1); g.rotateX(-Math.PI / 2); g.translate(cx(1900), y, -1882);
  const m = new THREE.Mesh(g, mat(`varying vec3 vP; void main(){vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, WATER_F, { uniforms: { tRefl: { value: refl }, uRM: { value: rm } }, transparent: true, depthWrite: true })); m.renderOrder = 5; scene.add(m); return m;
}

// ---------- 山小屋・ゲート・旗 ----------
const BLD_V = `attribute float aMat; varying vec3 vP,vN,vO; varying float vM; void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vO=position;vN=normalize(mat3(modelMatrix)*normal);vM=aMat;gl_Position=projectionMatrix*viewMatrix*w;}`;
const BLD_F = /* glsl */`${TRI} uniform sampler2D tSign; varying vec3 vP,vN,vO; varying float vM; void main(){if(vP.y<uClipY)discard;vec3 N=normalize(vN),V=normalize(uCam-vP),N0=N;int m=int(vM+.5);vec3 aux=auxAt(vP.xz);aux.r=min(aux.r,uSunTan-.02);Surf s;s.P=vP;s.V=V;s.metal=0.;s.ao=mix(.5,1.,sat(vO.y*.7+.2));s.sss=0.;s.sssCol=vec3(0.);s.coat=0.;s.sheen=0.;vec3 em=vec3(0.);
 vec4 n=texture2D(tNoise,vec2(vO.x*.11+vO.z*.07,vO.y*.9)),n2=texture2D(tNoise,vO.xz*.21+vO.y*.13);
 if(m==0){s.alb=mix(vec3(.17,.085,.04),vec3(.36,.21,.11),n.g);s.rough=.72;N=normalize(N+vec3(0.,(n.g-.5)*.5,0.));}
 else if(m==1){float r;s.alb=tri(vO,N,.5,r)*1.15;s.rough=.9;}
 else if(m==2){s.alb=vec3(.9,.925,.955);s.rough=.6;s.sss=.45;s.sssCol=vec3(.3,.45,.7);s.ao=1.;N=normalize(N+vec3(n2.r-.5,0.,n2.g-.5)*.35);}
 else if(m==3){s.alb=vec3(.02);s.rough=.06;s.coat=.6;em=vec3(1.,.50,.17)*(1.1+.9*n2.r);}
 else if(m==4){s.alb=vec3(.03);s.rough=.4;}
 else if(m==6){vec2 u=vec2(vO.x/23.+.5,(vO.y-6.775)/1.35);vec4 t=texture2D(tSign,vec2(N.z>0.?u.x:1.-u.x,u.y));s.alb=t.rgb;s.rough=.7;s.sss=.5;s.sssCol=vec3(.7);}
 else{s.alb=mix(vec3(.22,.135,.075),vec3(.42,.29,.18),n.g);s.rough=.7;}
 if(m!=2&&m!=3&&m!=6){float sn=smoothstep(.72,.9,N0.y+(n2.g-.5)*.3);s.alb=mix(s.alb,vec3(.9,.925,.955),sn*.9);}
 s.N=N;gl_FragColor=vec4(finish(shadeObj(s,sunVis(vP,N0,aux,gl_FragCoord.xy),aux)+em,vP),1.);}`;
export function village(scene, shadow, geo) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 64; const c = cv.getContext('2d'); c.fillStyle = '#14233a'; c.fillRect(0, 0, 1024, 64); c.fillStyle = '#ff6a2b'; c.fillRect(0, 0, 1024, 6); c.fillRect(0, 58, 1024, 6); c.fillStyle = '#fff'; c.font = '700 40px "Helvetica Neue",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '22px'; c.fillText('FIRST LIGHT', 512, 34);
  c.fillStyle = '#ff6a2b'; for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) if ((i + j) & 1) { c.fillRect(20 + i * 22, 10 + j * 22, 22, 22); c.fillRect(828 + i * 22, 10 + j * 22, 22, 22); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = mat(BLD_V, BLD_F, { uniforms: { tSign: { value: t } }, side: THREE.DoubleSide }), dm = depthMat(`void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`, DEPTH_F, { side: THREE.DoubleSide });
  const put = (g, x, z, r, s = 1, dy = 0) => { for (const [sc, ma] of [[scene, m], [shadow, dm]]) { const e = new THREE.Mesh(g, ma); e.position.set(x, height(x, z) + dy, z); e.rotation.y = r; e.scale.setScalar(s); e.updateMatrixWorld(); sc.add(e); } };
  const F = W.m.finish; put(geo.gate, cx(F), -F, 0);
  for (const [dd, u, r, s] of [[62, -34, .5, 1.15], [70, 30, -.45, 1], [104, -22, .25, .95], [112, 24, -.3, 1.1], [134, 0, .02, 1.35], [40, 58, -.8, 1], [48, -62, .8, 1], [150, -48, .3, 1], [156, 46, -.2, 1], [-1010, 66, -.9, .8]]) put(geo.lodge, cx(F + dd) + u, -(F + dd), r, s, -.25);
}
// フリーライドの旗(2 本 1 組)。通過するとフローがたまる
export function gates(scene, shadow) {
  const G = [], lane = d => 13 * Math.sin(d / 38); const D = [115, 205, 380, 445, 610, 690, 850, 930, 1010, 1175, 1255, 1450, 1510, 1620, 2215, 2290, 2470, 2640, 2720, 2800, 2985, 3060, 3215, 3300];
  D.forEach((d, i) => { const w = width(d); let u = Math.sin(i * 1.9 + .6) * w * .30; if (d > 830 && d < 1300) u = lane(d); if (d > 1420 && d < 1640) u = Math.sin(i * 1.7) * 5; const x = cx(d) + u, h = d > 1420 && d < 1640 ? 3.2 : 4.2; G.push({ d, x, h, z: -d, hit: 0, t: 0 }); });
  const pole = new THREE.CylinderGeometry(.022, .03, 2.5, 8); pole.translate(0, 1.0, 0); const cloth = new THREE.PlaneGeometry(.62, .92, 10, 8); cloth.translate(.335, 1.72, 0);
  const A = new Float32Array(G.length * 8), S = new Float32Array(G.length * 2); G.forEach((g, i) => { for (const s of [0, 1]) { const x = g.x + (s ? 1 : -1) * g.h; A.set([x, height(x, g.z), g.z, s ? 1 : -1], (i * 2 + s) * 4); } });
  const vs = c => `attribute vec4 iPos; attribute float iHit; varying vec3 vP,vN; varying vec2 vUv; varying float vH; void main(){vec3 p=position;vec3 n=normal;vH=iHit;vUv=uv;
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
// 旗の通り道とスタート地点の木を取り除く
export function clearTrees(G) { const T = W.trees; let n = 0; const o = new Float32Array(T.length); for (let i = 0; i < T.length; i += 4) { const x = T[i], z = T[i + 2]; let k = 1; for (const g of G) if (Math.abs(z - g.z) < 16 && Math.abs(x - g.x) < g.h + 2.2 - Math.abs(z - g.z) * .12) { k = 0; break; } const F = W.m.finish; if (-z > F - 60 && Math.abs(x - cx(-z)) < 92) k = 0; if (-z < 60 && Math.abs(x) < 40) k = 0; if (k) { o.set(T.subarray(i, i + 4), n); n += 4; } } W.trees = o.slice(0, n); }
