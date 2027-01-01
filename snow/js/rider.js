// 滑る人: 22 本の骨を IK で毎フレーム動かす。人体は Skiing Lady (CC BY 4.0 / lancehuang526) を改変
import * as THREE from 'three';
import { mat, depthMat } from './shaders.js';
import { DEPTH_F } from './props.js';
const V3 = THREE.Vector3, v = (x = 0, y = 0, z = 0) => new V3(x, y, z), Q = THREE.Quaternion, M4 = THREE.Matrix4;
const X = v(1), Y = v(0, 1), Z = v(0, 0, 1), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const BV = /* glsl */`attribute vec4 aJoint,aWeight; attribute float aMat; uniform mat4 uB[22]; uniform float uTm; varying vec3 vP,vN,vR; varying vec2 vUv; varying float vM;
void main(){mat4 m=uB[int(aJoint.x)]*aWeight.x+uB[int(aJoint.y)]*aWeight.y+uB[int(aJoint.z)]*aWeight.z+uB[int(aJoint.w)]*aWeight.w;m/=dot(aWeight,vec4(1.));vec3 p=position;vR=position;vM=aMat;vUv=uv;p+=normal*FLAP;vP=(m*vec4(p,1.)).xyz;vN=mat3(m)*normal;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const RF = /* glsl */`uniform float uFP,uNk;uniform sampler2D tJac,tPan; uniform vec3 uC[6]; uniform float uBoard,uSnowy; varying vec3 vP,vN,vR; varying vec2 vUv; varying float vM;
vec3 nmap(vec3 N,vec3 P,vec2 u,vec3 t){vec3 a=dFdx(P),b=dFdy(P);vec2 c=dFdx(u),d=dFdy(u);vec3 p=cross(b,N),q=cross(N,a);vec3 T=p*c.x+q*d.x,B=p*c.y+q*d.y;float k=inversesqrt(max(dot(T,T),dot(B,B))+1e-20);return normalize(T*k*t.x+B*k*t.y+N*t.z);}
float seam(float x,float w){return smoothstep(w,w*.4,abs(x));}
void main(){if(uFP>1.5||uFP>.5&&(vR.y>uNk&&abs(vR.x)<.19||distance(vP,uCam)<.20))discard;if(vP.y<uClipY)discard;vec3 V=normalize(uCam-vP),N=normalize(vN);if(dot(N,V)<-.15)N=-N;vec3 aux=auxAt(vP.xz);Surf s;s.P=vP;s.V=V;s.metal=0.;s.ao=1.;s.sss=0.;s.sssCol=vec3(.3);s.coat=0.;s.sheen=0.;s.rough=.7;int m=int(vM+.5);vec3 r=vR;vec3 n0=N;
 float weave=texture2D(tNoise,vR.xy*19.+vR.zz*13.).a;
 if(m==0){vec3 t=texture2D(tJac,vUv).rgb*2.-1.;t.xy*=1.35;N=nmap(N,vP,vUv,t);float ax=abs(r.x);
  // 切り替え: 肩と袖 / 胴 / 差し色のライン
  float yk=smoothstep(1.262,1.258,r.y+ax*.10-.02);vec3 c=mix(uC[0],uC[1],yk*step(ax,.215));c=mix(c,uC[2],seam(r.y+ax*.10-.02-1.262,.0065)*step(ax,.215));
  float slv=step(.27,ax)*smoothstep(1.13,1.125,r.y);c=mix(c,uC[1],slv);float zip=seam(r.x,.006)*step(.0,r.z);c=mix(c,vec3(.02),zip);
  float ht=smoothstep(.985,.978,r.y)*step(ax,.24);c=mix(c,uC[1]*.55,ht);s.alb=c*(.90+.2*weave);s.rough=.62-.1*zip;s.sheen=.7;s.ao=mix(.62,1.,sat(t.z*1.3-.25));
  float st=max(seam(fract(r.y*13.)-.5,.03)*yk*step(ax,.215)*.35,0.);s.alb*=1.-st;}
 else if(m==1){vec3 t=texture2D(tPan,vUv).rgb*2.-1.;t.xy*=1.5;N=nmap(N,vP,vUv,t);vec3 c=uC[3];float sd=step(.02,abs(r.x))*seam(r.z+.012,.010)*step(.17,abs(r.x));c=mix(c,uC[2],sd*.9);float kn=smoothstep(.10,.06,abs(r.y-.56))*step(0.,r.z);c*=1.-.28*kn;s.alb=c*(.88+.24*weave);s.rough=.74;s.sheen=.6;s.ao=mix(.6,1.,sat(t.z*1.3-.25));}
 else if(m==2||m==3){s.alb=m==2?vec3(.018):uC[4];s.rough=.55;}
 else if(m==4||m==5){s.alb=vec3(.62,.36,.27);s.rough=.5;s.sss=.6;s.sssCol=vec3(1.,.35,.2);}
 else if(m==6){s.alb=vec3(.42,.12,.11);s.rough=.4;}
 else if(m==8){s.alb=uC[5];s.rough=.32;s.coat=.85;float b=seam(r.x,.012)*step(1.69,r.y);s.alb=mix(s.alb,uC[2],b);}
 else if(m==10||m==7){s.alb=vec3(.015);s.rough=.42;}
 else if(m==11){s.alb=uC[2];}
 else if(m==12){s.alb=vec3(.03);s.rough=.3;}
 else if(m==13){vec3 R=reflect(-V,normalize(mix(N,normalize(vec3(N.x,N.y*.4,N.z)),.4)));float nv=sat(dot(N,V));vec3 ir=mix(vec3(1.,.42,.10),vec3(.35,.10,.75),pow(1.-nv,1.4));vec3 e=R.y>0.?skyFull(R):bounce(R,1.,1.)*1.2+uHor*.2;float sun=sunVis(vP,n0,aux,gl_FragCoord.xy);vec3 H=normalize(V+uSunDir);
   gl_FragColor=vec4(e*(ir*.75+.25*pow(1.-nv,4.))+uSunCol*sun*ggx(sat(dot(N,H)),.02)*.05*ir,1.);return;}
 else if(m==9||m==14){vec2 k=vec2(atan(r.x,r.z)*26.,r.y*210.);float kn=sin(k.x*6.283)*sin(k.y+k.x*3.);s.alb=vec3(.028)*(1.+.5*kn);N=normalize(N+vec3(kn*.12,cos(k.y)*.12,0.));s.rough=.95;s.sheen=1.;}
 else if(m==15||m==16){s.alb=m==16?vec3(.7):vec3(.05);s.rough=.8;}
 else if(m==17){s.alb=mix(vec3(.62),vec3(.055),uBoard);s.rough=mix(.3,.8,uBoard);s.coat=mix(.5,0.,uBoard);}
 else if(m==18){s.alb=vec3(.02);s.rough=.4;}
 else {s.alb=uC[2];s.rough=.5;}
 // 飛んできた雪がつく
 float sn=smoothstep(.62,.80,texture2D(tNoise,r.xy*3.1+r.z*2.).g+n0.y*.18+(.75-r.y)*.32-.30+uSnowy*.35)*.9;if(m!=13&&m!=4){s.alb=mix(s.alb,vec3(.88,.91,.95),sn);s.rough=mix(s.rough,.8,sn);s.coat*=1.-sn;}
 s.N=N;gl_FragColor=vec4(finish(shadeObj(s,sunVis(vP,n0,aux,gl_FragCoord.xy),aux),vP),1.);}`;
const BEND = 'uniform vec2 uFlex;vec3 bend(vec3 p){float e=max(abs(p.z)-.24,0.);p.y+=(p.z>0.?uFlex.x:uFlex.y)*e*e;return p;}'; // 板のしなり(前, 後ろ)
const GV = BEND + `attribute float aMat; varying vec3 vP,vN,vR; varying vec2 vUv; varying float vM; void main(){vR=position;vM=aMat;vUv=uv;vec4 w=modelMatrix*vec4(bend(position),1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
const GF = /* glsl */`uniform vec3 uC[6]; uniform float uBoard; varying vec3 vP,vN,vR; varying vec2 vUv; varying float vM;
void main(){if(vP.y<uClipY)discard;vec3 V=normalize(uCam-vP),N=normalize(vN);vec3 aux=auxAt(vP.xz);Surf s;s.P=vP;s.N=N;s.V=V;s.metal=0.;s.ao=1.;s.sss=0.;s.sssCol=vec3(0.);s.coat=0.;s.sheen=0.;s.rough=.4;int m=int(vM+.5);vec3 r=vR;
 if(m==0){vec2 u=uBoard>.5?r.xz*vec2(3.4,1.25):r.xz*vec2(8.,1.1);bool base=N.y<0.&&false;float a=u.y*1.6;
  // 夜明けの山並みをモチーフにした自作グラフィック
  float rg=.0;vec3 c=mix(uC[2],vec3(.98,.62,.18),smoothstep(-.6,.8,a));for(int i=0;i<4;i++){float f=float(i);float h=(texture2D(tNoise,vec2(u.x*.16+f*.23,.1+f*.21)).g-.5)*1.5+(.55-f*.42);c=mix(c,mix(vec3(.60,.24,.30),vec3(.025,.05,.10),f/3.),step(a,h));}
  float sun=smoothstep(.17,.165,length(vec2(u.x*(uBoard>.5?.9:.42),a-.78)));c=mix(c,vec3(1.,.93,.78),sun);
  float ed=smoothstep(.008,.004,abs(abs(r.x)-(uBoard>.5?.125:.05)));s.alb=c;s.rough=.25;s.coat=.8;}
 else if(m==1){s.alb=vec3(.02);s.rough=.45;}else if(m==2){s.alb=uBoard<-.5?uC[2]:vec3(.6);s.metal=uBoard<-.5?.2:1.;s.rough=.3;}else if(m==3){s.alb=uC[2];s.rough=.4;}else{s.alb=vec3(.02);s.rough=.9;}
 float sn=smoothstep(.55,.75,texture2D(tNoise,r.xz*vec2(1.7,.9)).g+N.y*.10-.02);if(m!=2)s.alb=mix(s.alb,vec3(.88,.91,.95),sn*step(.1,N.y)*.85);
 gl_FragColor=vec4(finish(shadeObj(s,sunVis(vP,N,aux,gl_FragCoord.xy),aux),vP),1.);}`;
const C = h => new THREE.Color(h), ss01 = t => t * t * (3 - 2 * t);
export const STYLE = { ski: ['#e8541a', '#1b2c45', '#ffb01f', '#182538', '#d9dee4', '#f1f3f5'], board: ['#0f7c86', '#e9e2d2', '#ff6a2b', '#4a3524', '#2a2f36', '#17191c'] };

// グラブの型。at=つかむ位置(板の座標) r=板の傾き[前後,ひねり,横] o=板のずれ lf=引き上げ cr=しゃがみ pi=前屈 sl=進行方向への傾き ro=横への傾き fr=空いた手(胸から) tw=長く持つほど強まる形
// ボード: x-=つま先側 x+=かかと側 z+=前足側。F=前の手 B=後ろの手
const GB = {
  indy: { h: 'B', at: [-.16, .05, -.04], r: [0, 0, -.24], o: [-.03, 0, 0], lf: .30, cr: .20, pi: .62, sl: -.10, ro: 0, fr: [-.02, .30, .50], tw: { r: [.30, .34, -.10], o: [0, .02, -.06], sl: -.10 } },
  melon: { rs: -1, h: 'F', at: [.16, .05, .06], r: [0, 0, .34], o: [.06, 0, 0], lf: .30, cr: .20, pi: .30, sl: .12, ro: .12, fr: [.06, .36, .46], tw: { r: [-.10, -.30, .62], o: [.26, .16, .02], sl: .06, pi: -.42 } },
  mute: { h: 'F', at: [-.16, .05, .05], r: [0, 0, -.24], o: [-.03, 0, 0], lf: .30, cr: .20, pi: .62, sl: .12, ro: 0, fr: [.04, .34, .48], tw: { r: [-.34, -.42, -.10], o: [.04, .03, .04], sl: .10 } },
  stale: { rs: -1, rm: .22, h: 'B', at: [.16, .05, -.10], r: [0, 0, .32], o: [.05, 0, 0], lf: .32, cr: .22, pi: .36, sl: -.16, ro: .10, fr: [-.10, .32, .50], tw: { r: [.24, -.34, .16], o: [.05, .03, -.04], sl: -.10 } },
  nose: { h: 'F', at: [0, .07, .77], r: [-.60, 0, 0], o: [0, .06, -.22], lf: .30, cr: .22, pi: .50, sl: .20, ro: 0, fr: [-.02, .34, .52], tw: { r: [-.16, .10, 0], o: [0, .03, -.05], sl: .08 } },
  tail: { h: 'B', at: [0, .07, -.77], r: [.52, 0, 0], o: [0, .06, .20], lf: .30, cr: .22, pi: .50, sl: -.20, ro: 0, fr: [-.02, .34, .52], tw: { r: [.14, -.14, 0], o: [0, .03, .05], sl: -.08 } },
};
// スキー: L/R = それぞれの板 [前後,ひねり,横, x,y,z]。h=つかむ手 k=つかまれる板
const GS = {
  safety: { rs: 1, rm: .36, h: 'R', k: 'R', at: [-.07, .03, -.10], L: [-.10, -.34, 0, .02, 0, .16], R: [-.22, .30, -.20, .05, .06, -.06], lf: .30, cr: .24, pi: .52, ro: .22, fr: [.46, .42, .06], tw: { L: [.05, -.16, 0, 0, -.06, .06], R: [-.10, .18, -.10, .02, .04, 0], ro: .08 } },
  mute: { h: 'R', k: 'L', at: [.02, .05, .34], L: [-.30, -.42, .10, -.06, .06, .02], R: [-.16, .42, 0, .04, -.02, -.10], lf: .30, cr: .24, pi: .92, ro: -.10, yw: .30, fr: [.50, .40, -.10], tw: { L: [-.10, -.18, .10, -.02, .03, 0], R: [.10, .20, 0, 0, -.05, -.05] } },
  japan: { rs: 1, rm: .33, h: 'R', k: 'R', at: [.05, .04, -.30], L: [-.22, -.10, 0, .04, -.10, .16], R: [.26, .46, -.35, .02, .10, -.20], lf: .30, cr: .22, pi: .34, ro: .20, yw: -.32, fr: [.50, .40, .12], tw: { R: [.12, .20, -.12, 0, .06, -.05], L: [-.05, 0, 0, .02, -.04, .04] } },
  tail: { h: 'R', k: 'R', at: [-.02, .06, -.80], L: [.10, -.14, 0, .04, -.06, .14], R: [.78, .10, 0, -.02, .10, .10], lf: .30, cr: .16, pi: .22, ro: .18, yw: -.34, fr: [.46, .38, .22], tw: { R: [.14, .06, 0, 0, .06, .02], pi: -.10 } },
  nose: { h: 'LR', k: 'LR', at: [0, .06, .66], L: [-.92, -.02, 0, -.03, .12, .06], R: [-.92, .02, 0, .03, .12, .06], lf: .24, cr: .20, pi: .62, ro: 0, tw: { L: [-.22, 0, 0, 0, .06, 0], R: [-.22, 0, 0, 0, .06, 0], pi: .06 } },
  cross: { h: '', k: '', at: [0, 0, 0], L: [-.10, -.62, .10, -.10, .02, .10], R: [-.10, .62, -.10, .10, .02, -.12], lf: .12, cr: .02, pi: .10, ro: 0, fr: [.50, .46, .06], tw: { L: [0, -.16, 0, 0, 0, 0], R: [0, .16, 0, 0, 0, 0] } },
};
const E3 = new THREE.Euler(), eq = (x, y, z) => new Q().setFromEuler(E3.set(x, y, z, 'YXZ'));
export class Rider {
  constructor(scene, shadow, body, gear, tex) {
    this.meta = body.meta; this.bones = body.meta.bones; this.J = {}; for (const k in body.meta.joints) this.J[k] = v(...body.meta.joints[k]); this.P = {}; this.R = {}; for (const b of this.bones) { this.P[b] = v(); this.R[b] = new Q(); }
    this.B = this.bones.map(() => new M4()); const uB = { value: this.B }; this.col = Array.from({ length: 6 }, () => C(0)); this.uBoard = { value: 0 }; this.uSnowy = { value: 0 };
    const un = { uB, tJac: { value: tex.jac }, tPan: { value: tex.pan }, uC: { value: this.col }, uBoard: this.uBoard, uSnowy: this.uSnowy, uFP: this.uFP = { value: 0 }, uNk: { value: this.J.neck.y + .02 } };
    const m = mat(BV, RF, { uniforms: un, side: THREE.DoubleSide, defines: { SH_TAPS: 16, FLAP: '.0' } }), dm = depthMat(BV, DEPTH_F, { uniforms: { uB }, side: THREE.DoubleSide, defines: { FLAP: '.0' } });
    this.meshes = []; for (const k in body.geo) { const a = new THREE.Mesh(body.geo[k], m), b = new THREE.Mesh(body.geo[k].lo, dm); a.frustumCulled = b.frustumCulled = false; scene.add(a); shadow.add(b); this.meshes.push(a, b); }
    this.uFlex = { value: new THREE.Vector2() }; const f0 = { value: new THREE.Vector2() }, gd = b => depthMat(BEND + `void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(bend(position),1.);}`, DEPTH_F, { uniforms: { uFlex: b < 0 ? f0 : this.uFlex }, side: THREE.DoubleSide }), gm = b => mat(GV, GF, { uniforms: { uC: { value: this.col }, uBoard: { value: b }, uFlex: b < 0 ? f0 : this.uFlex }, side: THREE.DoubleSide });
    const mk = (g, u) => { const p = [new THREE.Mesh(g, gm(u)), new THREE.Mesh(g.lo || g, gd(u))]; scene.add(p[0]); shadow.add(p[1]); p.forEach(o => { o.matrixAutoUpdate = false; o.frustumCulled = false; }); return p; };
    this.gear = { skiL: mk(gear.geo.ski, 0), skiR: mk(gear.geo.ski, 0), poleL: mk(gear.geo.pole, -1), poleR: mk(gear.geo.pole, -1), board: mk(gear.geo.board, 1) };
    this.root = new M4(); this.setMode('ski'); this.s = { sw: 0, side: 1, sh: 1, crouch: .2, cv: 0, lean: 0, twist: 0, air: 0, tuck: 0, grab: 0, arm: 0, brake: 0, bump: 0, spn: 0, flp: 0, opn: 0, wnd: 0, pop: 0, imp: 0, wob: 0, tk: 0, twk: 0, gk: null, gf: 0 }; this.hand = { L: v(), R: v() };
  }
  setMode(m, st) { this.mode = m; (st || STYLE[m]).forEach((h, i) => this.col[i].set(h)); this.uBoard.value = m === 'board' ? 1 : 0; const b = m === 'board'; for (const k in this.gear) this.gear[k].forEach(o => o.visible = (k === 'board') === b); }
  /** 遠い人は軽い形で描く。near: 自分のそばにいて、細かい影にも写るか */
  lod(far, near) {
    if (far !== this.far) { this.far = far; for (const a of [this.meshes, ...Object.values(this.gear)]) for (let i = 0; i < a.length; i += 2) { const g = a[i].userData.g ||= a[i].geometry; a[i].geometry = far && g.lo || g; } }
    if (near !== this.nr) { this.nr = near; for (const a of [this.meshes, ...Object.values(this.gear)]) for (let i = 1; i < a.length; i += 2) a[i].layers.set(near ? 0 : 2); }
  }
  show(on) { this.meshes.forEach(m => m.visible = on); for (const k in this.gear) this.gear[k].forEach(o => o.visible = on && (k === 'board') === (this.mode === 'board')); }
  set(b, p, q) { this.P[b].copy(p); this.R[b].copy(q); }
  // 2 関節 IK。rest 姿勢の骨の向き → 目標の向き
  ik(a, b, c, A, T, hint, restHint, endQ) {
    const J = this.J, l1 = J[a].distanceTo(J[b]), l2 = J[b].distanceTo(J[c]); const d = T.clone().sub(A); let L = d.length(); const mx = (l1 + l2) * .995; if (L > mx) { d.multiplyScalar(mx / L); L = mx; T = A.clone().add(d); } d.normalize();
    const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), h = hint.clone().addScaledVector(d, -hint.dot(d)).normalize(), K = A.clone().addScaledVector(d, l1 * ca).addScaledVector(h, l1 * Math.sqrt(1 - ca * ca));
    this.set(a, A, this.align(J[b].clone().sub(J[a]), restHint, K.clone().sub(A), h)); this.set(b, K, this.align(J[c].clone().sub(J[b]), restHint, T.clone().sub(K), h)); this.set(c, T, endQ || this.R[b]); return K;
  }
  align(r1, r2, t1, t2) { const f = (a, b) => { const y = a.clone().normalize(), x = b.clone().addScaledVector(y, -b.dot(y)).normalize(); return new M4().makeBasis(x, y, new V3().crossVectors(x, y)); }; return new Q().setFromRotationMatrix(f(t1, t2).multiply(f(r1, r2).transpose())); }
  /** st: {lean, charge, air, tuck, grab, brake, speed, steer, bump, time, look} */
  pose(st, dt) {
    for (const k in this.s) if (typeof this.s[k] === 'number' && !Number.isFinite(this.s[k])) this.s[k] = 0; // 壊れた値を次のコマへ持ち越さない
    const s = this.s, J = this.J, k = r => 1 - Math.exp(-r * dt), brd = this.mode === 'board'; s.lean += (st.lean - s.lean) * k(14); s.air += ((st.air ? 1 : 0) - s.air) * k(st.air ? 7 : 16); s.tuck += (st.tuck - s.tuck) * k(6); { const ch = st.gk && s.gk && st.gk !== s.gk && !(st.gk === 'method' && s.gk === 'melon'); s.grab += ((ch ? 0 : st.grab) - s.grab) * k(ch ? 22 : 11); } s.brake += (st.brake - s.brake) * k(8); s.twist += (st.steer - s.twist) * k(6);
    // 後ろ向き滑走: w=度合い、sh=のぞき込む肩(+1 左 / -1 右)。曲がる側の肩から行き先を見る
    s.sw += ((st.sw || 0) - s.sw) * k(11); if (Math.abs(st.side || 0) > .35) s.side = Math.sign(st.side); s.sh += (s.side - s.sh) * k(5); const w = s.sw, sh = s.sh;
    // レール: 体が横を向いても、頭と肩は進む先へ残す
    s.zp = (s.zp || 0) + ((st.zip || 0) - (s.zp || 0)) * k(12); s.rl = (s.rl || 0) + ((st.rail || 0) - (s.rl || 0)) * k(9); { const c = brd ? (w > .5 ? 1.3 : -1.2) : 0, tg = st.rail ? st.slide || 0 : 0; let l = tg; if (brd) { const base = -2.85 * w; l = clamp(base + tg, c - 1.7, c + 1.7) - base; } s.sl = (s.sl || 0) + (l - (s.sl || 0)) * k(12); }
    // 空中の段階: 踏み切りの伸び → 回転(頭と肩が先行) → 抱え込み → 着地前に開く → 衝撃を吸う
    s.spn += (clamp((st.sv || 0) / 7, -1, 1) * (st.air ? 1 : 0) - s.spn) * k(10); s.flp += (clamp((st.fv || 0) / 5.2, -1, 1) - s.flp) * k(9); s.opn += ((st.air && st.toG < .44 && st.airT > .25 ? 1 : 0) - s.opn) * k(st.air ? 10 : 7); s.wnd += ((st.wind || 0) - s.wnd) * k(st.air ? 16 : 7); s.pop += ((st.air ? Math.max(0, 1.15 - st.airT * 3) * (st.pop || 0) : 0) - s.pop) * k(st.air ? 20 : 12);
    if (st.hit) { const hq = clamp((Math.max(0, st.hit) / 11) ** .6, .25, 1.2); s.im0 = Math.max(s.im0 || 0, hq * 1.12); s.wob = Math.max(s.wob, st.sketch || 0); s.cv += hq * 7.5; } s.im0 = (s.im0 || 0) * Math.exp(-3.4 * dt); s.imp += (s.im0 - s.imp) * k(24); s.wob *= Math.exp(-2.1 * dt);
    // 一瞬の動き(st.act = {k: 種類, d: 左右, t: 経過}): 横っ飛び、ブースト。pk は踏み切り、ld は受け止め
    const ac = st.act, bp = (a, b, c) => ac.t <= a || ac.t >= c ? 0 : ac.t < b ? ss01((ac.t - a) / (b - a)) : 1 - ss01((ac.t - b) / (c - b)), ds = ac && ac.k === 'dash', dx = ds ? ac.d : 0, pk = ds ? bp(0, .11, .36) : 0, ld = ds ? bp(.24, .36, .68) : 0, bo_ = ac && ac.k === 'boost' ? bp(0, .16, .75) : 0;
    // 切り返しで伸び上がり、次の内側のストックを突く
    const dl = (s.lean - (s.ll ?? s.lean)) / Math.max(dt, .004); if (!st.air && (s.ll ?? 0) * s.lean <= 0 && Math.abs(dl) > 1.6 && !(s.pt > 0)) { s.pt = .46; s.ps = Math.sign(dl); } s.ll = s.lean; s.pt = Math.max(0, (s.pt || 0) - dt); s.uw = (s.uw || 0) + ((st.air ? 0 : clamp(Math.abs(dl) / 5, 0, 1) * clamp(1 - Math.abs(s.lean) * 1.5, 0, 1)) - (s.uw || 0)) * k(13); const pp = s.pt > 0 ? Math.sin((.46 - s.pt) / .46 * Math.PI) : 0;
    // 低い速さでは漕ぐ(スキーは両ストック、ボードは体を上下させて進む)。ゴールの後は喜ぶか、膝に手をつく
    s.pu = (s.pu || 0) + ((st.push || 0) - (s.pu || 0)) * k(6); s.ph = ((s.ph || 0) + dt * 1.15) % 1; const pc = s.pu * (.5 + .5 * Math.cos(s.ph * 6.2832)), pb = s.pu - pc; s.ch = (s.ch || 0) + ((st.cheer > 0 ? 1 : 0) - (s.ch || 0)) * k(4); s.sd_ = (s.sd_ || 0) + ((st.cheer < 0 ? 1 : 0) - (s.sd_ || 0)) * k(2.5); const chb = s.ch * Math.abs(Math.sin(st.time * 5.2));
    s.by = (s.by || 0) + ((st.by || 0) - (s.by || 0)) * k(14); const by = s.by;
    const A = s.air * (1 - s.opn), as = Math.abs(s.spn) * A; s.tk += (Math.abs(s.flp) * A - s.tk) * k(9); const tk = s.tk;
    // ただのジャンプ: 脚をたたみ、長く飛ぶときは腰から下だけをひねって戻す(シフティ)
    const fr = st.air ? (1 - as) * (1 - tk) * (1 - Math.max(s.grab, st.grab || 0)) * (1 - s.zp) : 0; s.rt = (s.rt || 0) + ((st.air && st.airT > .05 && st.toG > .20 ? fr : 0) - (s.rt || 0)) * k(st.air ? 11 : 9); if (!st.air) s.sf0 = (s.sf0 || 1) * (s.sf1 ? -1 : 1), s.sf1 = 0; else s.sf1 = 1; const sq_ = st.airT + st.toG > .85 && st.air ? Math.sin(clamp((st.airT - .18) / Math.max(.4, st.airT + st.toG - .34), 0, 1) * Math.PI) : 0; s.sf = (s.sf || 0) + (sq_ * fr * s.sf0 * .62 - (s.sf || 0)) * k(9); const rt = s.rt, sf = s.sf;
    const GT = brd ? GB : GS; if (st.gk && GT[st.gk] && st.gk !== s.gk && (s.grab < .12 || !s.gk)) { s.gk = st.gk; s.gf = brd && w > .5 ? 1 : 0; s.twk = 0; } if (!GT[s.gk]) s.gk = null; s.twk += (clamp(((st.held || 0) - .22) / .5, 0, 1) * (st.grab > .5 ? 1 : 0) - s.twk) * k(5); const g = s.gk ? GT[s.gk] : null, gw = g ? s.grab : 0, tw = s.twk, n = s.gf ? -1 : 1, tv = (a, b, i) => a + (b ? b[i] * tw : 0);
    // 膝のばね(着地とギャップを吸収)
    const toe = brd ? clamp(-s.lean, 0, 1) : 0, heel = brd ? clamp(s.lean, 0, 1) : 0;
    const tgt = (brd ? .37 + .06 * heel - .05 * toe : .29) + .30 * st.charge + .16 * Math.abs(s.lean) + .34 * s.tuck + .10 * s.brake + .17 * w * (1 - s.tuck) + A * (.08 + .12 * as) * (1 - .7 * gw) + tk * .24 * (1 - gw * .6) + (g ? g.cr * gw : 0) - s.air * s.opn * .20 - .30 * s.pop + .34 * s.imp + .06 * s.rl + .15 * rt - .17 * s.uw - .20 * pk + .26 * ld + .16 * bo_ + .22 * pb - .10 * pc + .10 * s.brake - .16 * s.ch - .10 * chb + .10 * s.sd_ + (brd ? .07 * Math.abs(s.lean) : 0); s.cv += ((tgt - s.crouch) * 130 - s.cv * 15) * dt + st.bump * 1.0; s.crouch = clamp(s.crouch + s.cv * dt, .02, .62);
    const t = st.time, ch = Math.min(1, st.speed / 30) * (1 - s.air), jit = ((Math.sin(t * 37) * .6 + Math.sin(t * 61.3) * .4) * .006 + (Math.sin(t * 8.3) * .6 + Math.sin(t * 13.1 + 1) * .4) * .022) * ch, lean = s.lean * (1 - s.air * .75), H = .90 - s.crouch * .72 + jit; const S = Math.sin(lean * (1 - .13 * toe)), Co = Math.cos(lean * (1 - .13 * toe));
    const yaw = brd ? -Math.PI / 2 + .10 : 0; // 体の向き(ボードは横乗り、左足前)
    const lead = -s.spn * .42 * A * (1 - .4 * gw) + s.wnd * .55, arch = -s.flp * .40 * A * (st.flipP < .5 ? 1 : .35), root = new Q().setFromAxisAngle(Y, yaw + lead * .25 + sf * .55 + (brd ? .14 * s.twist - .20 * w : -s.twist * .10 + .20 * w * sh)); const fw = v(0, 0, 1).applyQuaternion(root);
    // lean>0 = 左へ倒れる(+x)。骨盤は内側へ
    const pel = v(S * H * .95, Co * H + .055, 0); if (brd) { pel.x += .01 + .10 * s.crouch + .07 * heel - .09 * toe; pel.z += (.0 + .04 * s.tuck - .08 * s.brake) * (1 - 2 * w); } else pel.z += -.10 - s.crouch * .30 + .06 * s.tuck - .02 * w;
    pel.x += dx * (.13 * pk - .06 * ld); pel.y += .05 * pk; pel.z += (brd ? 0 : .10 * pb) ; if (by) { const e = .22 * s.brake; pel.x += Math.sin(by) * e; pel.z -= Math.cos(by) * e; }
    { const m = g && g.h && this.gap && this.gap.length ? Math.max(...this.gap) - .07 : 0; s.rch = clamp((s.rch || 0) + (gw > .3 && st.grab > .5 ? clamp(m * 9, -1, 3) : -(s.rch || 0) * 9) * dt, 0, .9); } // 手が届くまで上体を倒す
    const roll = -lean * (brd ? .62 + .30 * toe : .42), pitch = brd ? .20 + s.crouch * .50 + s.tuck * .34 + .10 * heel - .36 * toe + tk * .30 + s.imp * .26 - s.pop * .22 + .12 * ld + .22 * bo_ + .20 * pb - .18 * s.ch + .34 * s.sd_ + (g ? (g.pi + (g.tw.pi || 0) * tw) * gw + s.rch * (g.rs || 1) : 0) : .50 + s.crouch * .55 + s.tuck * (.72 - .30 * w) + s.brake * -.12 - .10 * s.air * (1 - tk) - .16 * w + tk * .34 + s.imp * .28 - s.pop * .30 - .14 * s.uw - .16 * pk + .22 * ld + .26 * bo_ + .55 * pb - .22 * pc - .42 * s.ch + .42 * s.sd_ + (g ? (g.pi + (g.tw.pi || 0) * tw - .2) * gw + (g.rs ? 0 : s.rch) : 0);
    const sl = brd && g ? (g.sl + (g.tw.sl || 0) * tw) * n * gw : 0, gr = g ? ((g.ro + (g.tw.ro || 0) * tw) * gw + (!brd && g.rs ? s.rch * .8 : 0)) * (brd ? -1 : 1) : 0, wb = Math.sin(st.time * 13) * s.wob, ex = new Q().setFromAxisAngle(X, arch + sl).multiply(new Q().setFromAxisAngle(Z, gr + wb * .16));
    const pq = new Q().setFromAxisAngle(Z, roll * 1.1).multiply(root).multiply(new Q().setFromAxisAngle(X, pitch * .45)); // 骨盤
    const up = ex.clone().multiply(new Q().setFromAxisAngle(Z, roll * (brd ? .60 + .38 * toe : .55))).multiply(root).multiply(new Q().setFromAxisAngle(Y, brd ? .95 * s.ch * (1 - 2 * w) - by * .45 - sf * .85 + .26 - .52 * w + s.twist * .22 + lead * .75 : -by * .78 - sf * .85 + lead * .75 + (g && g.yw ? g.yw * gw : 0) + .62 * w * sh - s.twist * .16 * (1 - w) + s.sl * .55 + Math.sin(t * 1.7) * .015)).multiply(new Q().setFromAxisAngle(X, pitch));
    const ch_ = ['spine', 'spine1', 'spine2', 'spine3', 'neck']; this.set('spine', pel, pq); for (let i = 1; i < 5; i++) { const a = ch_[i - 1], b = ch_[i], q = pq.clone().slerp(up, i / 3.2 > 1 ? 1 : i / 3.2); this.set(b, J[b].clone().sub(J[a]).applyQuaternion(this.R[a]).add(this.P[a]), q); }
    const look = new Q().setFromAxisAngle(X, arch * 1.5 + sl * .4 + (brd ? 0 : tk * .1)).multiply(new Q().setFromAxisAngle(Z, roll * .25)).multiply(new Q().setFromAxisAngle(Y, (brd ? -2.85 * w : 1.95 * w * sh) + s.twist * .22 * (1 - w) + (st.look || 0) - by + s.sl + (brd ? clamp(-s.spn * 1.0 * A, -1.4, .45) : -s.spn * .95 * A) - s.wnd * .15)).multiply(new Q().setFromAxisAngle(X, .10 - s.tuck * .10 + s.opn * s.air * .30 + (g && s.gk !== 'cross' ? .18 * gw * (1 - tw * .6) : 0)));
    this.R.neck.slerp(look, .45 + .10 * w); this.set('head', J.head.clone().sub(J.neck).applyQuaternion(this.R.neck).add(this.P.neck), look);
    // 足: 板の位置
    // つかむ手が届くところまで板を引き上げる
    const arm = J.uarmL.distanceTo(J.farmL) + J.farmL.distanceTo(J.handL), shp = L => { const cq = this.R.spine3, sp = J['shoulder' + L].clone().sub(J.spine3).applyQuaternion(cq).add(this.P.spine3); return J['uarm' + L].clone().sub(J['shoulder' + L]).applyQuaternion(cq).add(sp); };
    const room = Math.max(.05, pel.y - (brd ? (g && g.rm || .30) + (g ? Math.abs(g.r[0]) * .20 : 0) : g && g.rm || .42)); // 足が腰に近づきすぎない上限
    const hands = !g || !g.h ? [] : brd ? [(g.h === 'F') !== !!s.gf ? 'L' : 'R'] : g.h.split(''), hold = {}; let gl = g ? Math.min(g.lf, room) * gw : 0, bq0, bo; const skiT = {};
    if (g && brd) { bq0 = eq(tv(g.r[0], g.tw.r, 0) * n * gw, tv(g.r[1], g.tw.r, 1) * n * gw, tv(g.r[2], g.tw.r, 2) * gw); bo = v(tv(g.o[0], g.tw.o, 0), tv(g.o[1], g.tw.o, 1), tv(g.o[2], g.tw.o, 2) * n).multiplyScalar(gw); }
    if (g && !brd) for (const L of ['L', 'R']) { const a = g[L], b = g.tw[L]; skiT[L] = [eq(tv(a[0], b, 0) * gw, tv(a[1], b, 1) * gw, tv(a[2], b, 2) * gw), v(tv(a[3], b, 3), tv(a[4], b, 4), tv(a[5], b, 5)).multiplyScalar(gw)]; }
    const holdAt = L => brd ? v(g.at[0], g.at[1], g.at[2] * n).applyQuaternion(bq0).add(bo).add(v(0, gl, 0)) : (() => { const K = g.k === 'LR' ? L : g.k, T = skiT[K], sx = K === 'L' ? 1 : -1; return v(g.at[0], g.at[1], g.at[2]).applyQuaternion(T[0]).add(T[1]).add(v(sx * .155, gl, 0)); })();
    if (hands.length) for (let i = 0; i < 5; i++) { let m = 0; for (const L of hands) { const T = holdAt(L); m = Math.max(m, T.distanceTo(shp(L)) - arm * .99 - .05); } if (m <= 0) break; gl = Math.min(gl + Math.min(m * 1.1, .10) * gw, Math.max(gl, room)); } for (const L of hands) hold[L] = holdAt(L);
    const sep = .155 + .05 * s.brake + .085 * w, edge = lean * .95, ft = {}, fq = {}; this.gm = {}; const lift = .20 * rt + s.air * .05 * (1 - gw) + tk * .16 * (1 - gw) + as * .06 * (1 - gw) + gl;
    for (const L of ['L', 'R']) {
      const sg = L === 'L' ? 1 : -1; let p, q;
      if (brd) { q = new Q().setFromAxisAngle(Z, -lean * .9).multiply(new Q().setFromAxisAngle(X, -s.brake * .02)); if (bq0) q.premultiply(bq0); q.premultiply(new Q().setFromAxisAngle(X, -s.pop * .34 * (w > .5 ? -1 : 1) + s.air * s.opn * .05 + rt * .10 * (w > .5 ? -1 : 1))); q.premultiply(new Q().setFromAxisAngle(Y, sf)); if (s.brake > .02) q.premultiply(new Q().setFromAxisAngle(Z, (w > .5 ? 1 : -1) * Math.sign(by || 0) * .42 * s.brake)); p = v(0, 0, sg * .26).applyQuaternion(q); if (bo) p.add(bo); if (ds) { q.premultiply(new Q().setFromAxisAngle(Z, -dx * .30 * pk)); p = v(0, 0, sg * .26).applyQuaternion(q); p.x -= dx * .16 * pk; p.y += .15 * pk; } p.y += lift + s.pop * .05; const bq = q.clone().multiply(new Q().setFromAxisAngle(Y, -Math.PI / 2 + sg * .27 + .03)); this.bp = q; fq[L] = bq; ft[L] = J['foot' + L].clone().sub(v(J['foot' + L].x, -.028, J['foot' + L].z + .05)).applyQuaternion(bq).add(p); }
      else { const lead = -sg * as * .12 * Math.sign(s.spn || 1) - sg * lean * .20 - sg * sh * .16 * w * (1 - s.air) + sg * .05 * Math.sin(t * .9) * (1 - s.air) + (s.air * sg * .10 * (1 - s.grab)), wd = -s.brake * sg * .22; q = new Q().setFromAxisAngle(Z, -edge).multiply(new Q().setFromAxisAngle(Y, wd * 1 - (s.air * .04 + as * .16) * sg)).multiply(new Q().setFromAxisAngle(X, s.air * (-.10 - .16 * tk) * (1 - gw) - s.pop * .16 + s.air * s.opn * .08)); p = v(sg * sep, Math.abs(Math.sin(edge)) * .055 + lift + as * .05 * (sg * s.spn > 0 ? 1 : 0) + rt * .04 * sg * s.sf0, lead + rt * .05 * sg); if (Math.abs(sf) > .01) { const f = new Q().setFromAxisAngle(Y, sf); q.premultiply(f); p.applyQuaternion(f); } if (by) { const e = Math.sign(by) * s.brake; q.multiply(new Q().setFromAxisAngle(Z, -e * .40)); p.y += .02 * s.brake; p.z -= sg * e * .13; } if (ds) { const o = sg * dx < 0; p.x += dx * (o ? -.20 * pk - .08 * ld : .17 * pk + .10 * ld); p.y += o ? .03 * pk : .17 * pk; q.premultiply(new Q().setFromAxisAngle(Z, -dx * (o ? .34 : .12) * pk)); } if (s.pu > .02) { const o = Math.sin(s.ph * 6.2832) * sg; p.z += .09 * s.pu * o; } if (skiT[L]) { q.multiply(skiT[L][0]); p.add(skiT[L][1]); } this.gm['ski' + L] = [p, q]; fq[L] = q; const f0 = J['foot' + L]; ft[L] = v(0, f0.y + .042, f0.z - .02).applyQuaternion(q).add(p); }
    }
    for (const L of ['L', 'R']) { const sg = L === 'L' ? 1 : -1, hp = J['thigh' + L].clone().sub(J.spine).applyQuaternion(pq).add(pel); const hint = brd ? fw.clone().add(v(0, .1, sg * .62)) : v(S * .5 + sg * .04, .15, 1).lerp(ft[L].clone().sub(hp).normalize().cross(X).add(v(sg * .10, 0, 0)), s.air); /* 足が腰より高く上がっても、膝は胸の側へ曲がる */ this.ik('thigh' + L, 'shin' + L, 'foot' + L, hp, ft[L], hint, Z, fq[L]); this.set('toe' + L, J['toe' + L].clone().sub(J['foot' + L]).applyQuaternion(fq[L]).add(this.P['foot' + L]), fq[L]); }
    // 腕: 回転では引きつけ、宙返りでは膝へ、着地前は低く広げる
    const lead_ = lead * .8, roll_ = Math.max(0, A - as - tk - gw) * clamp((st.airT - .9) * 1.4, 0, 1);
    const air = (h, sg, wz) => { const side = brd ? 'z' : 'x', fwd = brd ? 'x' : 'z', fs = brd ? -1 : 1, trail = sg * s.spn * (brd ? -n : 1) > 0 ? 1 : 0;
      { const a = as * .85 * (1 - tk), t = brd ? v(-.26, -.16 + .14 * trail, sg * (.16 + .16 * trail)) : v(sg * (.17 + .16 * trail), -.18 + .14 * trail, .26 - .16 * trail); h.lerp(t, a); }
      if (tk > .01) h.lerp(brd ? v(-.34, -.36, sg * .28) : v(sg * .24, -.38, .34), tk * .85 * (1 - gw));
      h[side] *= 1 + s.opn * s.air * .22 + .25 * s.brake; h.y += .12 * s.uw + .10 * s.brake; if (ds) { const o = (brd ? 0 : sg * dx); h.y += (.20 + .10 * o) * pk - .10 * ld; h.x += dx * .12 * ld - dx * .14 * pk; } h.y -= .06 * bo_; h.y += -s.opn * s.air * .06 + s.pop * .34 - s.imp * .13 + wb * sg * .22 + roll_ * .11 * Math.sin(st.time * 8.5 + (sg > 0 ? 0 : 2.6)); h[fwd] += fs * (s.imp * .12 + roll_ * .11 * Math.cos(st.time * 8.5 + (sg > 0 ? 0 : 2.6)) + s.opn * s.air * .05); };
    const grip = (h, L, sg) => { if (!g || gw < .01) return; if (hold[L]) { const T = hold[L], d = shp(L).sub(T).normalize(); h.lerp(T.clone().addScaledVector(d, .055), ss01(gw)); } else if (g.fr) { const f = v(g.fr[0] * (brd ? 1 : sg), g.fr[1] + .10 * tw + Math.sin(st.time * 5) * .02, g.fr[2] * (brd ? sg : 1)); h.lerp(f.applyAxisAngle(Y, lead_ * .5).add(this.P.spine3), gw * .92); } };
    // 板のしなり: 深いターンと着地で反り、踏み切りとプレスでは踏んだ側だけが曲がる。空中では小さく震える
    { const c = brd ? .62 : .34, gnd = 1 - s.air, a = c * (gnd * (.55 * Math.abs(s.lean) + .5 * st.charge + .30 * s.brake) + 1.1 * s.imp + .5 * ld) + Math.sin(t * 47) * .035 * (s.air * .5 + Math.min(1, st.speed / 20) * gnd), pr = st.press || 0, n_ = a + c * (.3 * s.pop + 1.1 * Math.max(0, pr)), t_ = a + c * (1.0 * s.pop + 1.1 * Math.max(0, -pr)), F = this.uFlex.value, kk = k(26); F.x += (n_ - F.x) * kk; F.y += (t_ - F.y) * kk; }
    const cp = this.P.spine3, cq = this.R.spine3, sw = Math.sin(t * 2.1) * .015;
    for (const L of ['L', 'R']) {
      const sg = L === 'L' ? 1 : -1; const sh = 'shoulder' + L, sp = J[sh].clone().sub(J.spine3).applyQuaternion(cq).add(cp); this.set(sh, sp, cq); const up_ = J['uarm' + L].clone().sub(J[sh]).applyQuaternion(cq).add(sp); let h, hint;
      if (brd) { const F = v(-.20 - .06 * heel - .08 * s.air, -.25 + s.air * .14 + .06 * heel + .02 * s.tuck, .50 - .06 * s.tuck), K = v(-.15 - .10 * heel, -.32 + s.air * .22 + .12 * heel - .04 * toe, .43 + .06 * s.air + .04 * toe); h = L === 'L' ? F.lerp(K, w) : K.lerp(F, w); h.z *= sg; h.y += sw * 1.5; air(h, sg, .30); h.applyAxisAngle(Y, lead_); h.applyAxisAngle(Z, roll * .4); h.add(cp); grip(h, L, sg); hint = v(.55, -.45, sg * .40); }
      else { const pl = Math.max(0, sg * s.twist) * .10; h = v(sg * (.36 + .05 * Math.sin(t * 1.3 + sg) + .05 * Math.abs(s.lean) + s.air * .22 - s.tuck * .27), -.33 + sw + sg * .05 * Math.sin(t * 1.9) + pl + s.air * .16 + s.tuck * .13, .40 - .05 * s.air + .10 * s.tuck).applyQuaternion(new Q().setFromAxisAngle(Z, roll * .4)).add(cp); { const o = Math.max(0, sg * s.sh); h.lerp(v(sg * (.50 + .08 * o), -.30 + .06 * o + sw * 2, .26 - .26 * o).applyQuaternion(new Q().setFromAxisAngle(Z, roll * .4)).add(cp), w * (1 - .6 * s.tuck)); } { const e = (st.eye || 0) * (1 - w) * (1 - s.tuck * .6); h.y += .16 * e - .02; h.z += .10 * e; const b = (st.eye || 0) * w; h.y -= .17 * b; h.x *= 1 - .12 * b; } h.sub(cp); air(h, sg, .22); h.applyAxisAngle(Y, lead_); h.add(cp); grip(h, L, sg); hint = v(sg * .9, -.35, -.5); if (pp && sg === s.ps) { h.z += .15 * pp; h.y += .05 * pp; h.x += sg * .05 * pp; } if (s.pu > .02) h.lerp(v(sg * .27, -.02 - .50 * pb, .46 - .74 * pb).add(cp), s.pu); if (bo_) h.lerp(v(sg * .34, -.42, -.22).add(cp), bo_ * .8); }
      if (s.ch > .01) h.lerp(v(brd ? -.12 : sg * .34, .52 + .10 * chb * (brd && sg < 0 ? -2 : 1), brd ? sg * .36 : .12).applyAxisAngle(Y, brd ? .95 * (1 - 2 * w) : 0).add(cp), s.ch); if (s.sd_ > .01) h.lerp(brd ? v(-.26, -.52, sg * .24).add(cp) : v(sg * .20, -.50, .22).add(cp), s.sd_ * .9);
      if (s.zp > .01) h.lerp(v(sg * .17, .64, .05).applyAxisAngle(Y, yaw).add(cp), s.zp); const hq = new Q(); this.ik('uarm' + L, 'farm' + L, 'hand' + L, up_, h, hint, v(sg * .25, 0, -1), null); this.hand[L].copy(this.P['hand' + L]);
      if (!brd) { const dir = v(sg * (.20 + .25 * s.air) + s.lean * .1, -.62 + s.tuck * .50 + s.air * .1, (-.62 - .4 * s.tuck) * (1 - w) + .30 * w + (sg === s.ps ? 1.05 * pp : 0) - .3 * pb - .5 * bo_); dir.y += 1.5 * s.ch; dir.z += .5 * s.ch; dir.normalize(); const q = new Q().setFromUnitVectors(v(0, -1, 0), dir); this.gm['pole' + L] = [this.P['hand' + L].clone().addScaledVector(this.P['hand' + L].clone().sub(this.P['farm' + L]).normalize(), .055), q]; }
    }
    if (brd) this.gm.board = [v(0, lift + s.pop * .05, 0).add(bo || v(0, 0, 0)), this.bp]; this.gap = hands.map(L => +this.P['hand' + L].distanceTo(hold[L]).toFixed(3));
  }
  /** 目の位置(ワールド) */
  eye(o) { return o.set(0, .10, 0).applyQuaternion(this.R.head).add(this.P.head).applyMatrix4(this.root); }
  apply(root) { // root: ローカル → ワールド
    this.root.copy(root); const m = new M4(), t = new M4(), one = v(1, 1, 1); this.bones.forEach((b, i) => { const j = this.J[b]; m.compose(this.P[b], this.R[b], one).multiply(t.makeTranslation(-j.x, -j.y, -j.z)); this.B[i].multiplyMatrices(root, m); });
    for (const k in this.gm) { m.compose(this.gm[k][0], this.gm[k][1], one).premultiply(root); this.gear[k].forEach(o => { o.matrix.copy(m); o.matrixWorld.copy(m); }); }
  }
}
