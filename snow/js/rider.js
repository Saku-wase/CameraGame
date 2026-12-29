// 滑る人: 22 本の骨を IK で毎フレーム動かす。人体は Skiing Lady (CC BY 4.0 / lancehuang526) を改変
import * as THREE from 'three';
import { mat, depthMat } from './shaders.js';
import { DEPTH_F } from './props.js';
const V3 = THREE.Vector3, v = (x = 0, y = 0, z = 0) => new V3(x, y, z), Q = THREE.Quaternion, M4 = THREE.Matrix4;
const X = v(1), Y = v(0, 1), Z = v(0, 0, 1), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const BV = /* glsl */`attribute vec4 aJoint,aWeight; attribute float aMat; uniform mat4 uB[22]; uniform float uTm; varying vec3 vP,vN,vR; varying vec2 vUv; varying float vM;
void main(){mat4 m=uB[int(aJoint.x)]*aWeight.x+uB[int(aJoint.y)]*aWeight.y+uB[int(aJoint.z)]*aWeight.z+uB[int(aJoint.w)]*aWeight.w;m/=dot(aWeight,vec4(1.));vec3 p=position;vR=position;vM=aMat;vUv=uv;p+=normal*FLAP;vP=(m*vec4(p,1.)).xyz;vN=mat3(m)*normal;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const RF = /* glsl */`uniform sampler2D tJac,tPan; uniform vec3 uC[6]; uniform float uBoard,uSnowy; varying vec3 vP,vN,vR; varying vec2 vUv; varying float vM;
vec3 nmap(vec3 N,vec3 P,vec2 u,vec3 t){vec3 a=dFdx(P),b=dFdy(P);vec2 c=dFdx(u),d=dFdy(u);vec3 p=cross(b,N),q=cross(N,a);vec3 T=p*c.x+q*d.x,B=p*c.y+q*d.y;float k=inversesqrt(max(dot(T,T),dot(B,B))+1e-20);return normalize(T*k*t.x+B*k*t.y+N*t.z);}
float seam(float x,float w){return smoothstep(w,w*.4,abs(x));}
void main(){if(vP.y<uClipY)discard;vec3 V=normalize(uCam-vP),N=normalize(vN);if(dot(N,V)<-.15)N=-N;vec3 aux=auxAt(vP.xz);Surf s;s.P=vP;s.V=V;s.metal=0.;s.ao=1.;s.sss=0.;s.sssCol=vec3(.3);s.coat=0.;s.sheen=0.;s.rough=.7;int m=int(vM+.5);vec3 r=vR;vec3 n0=N;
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
const GV = `attribute float aMat; varying vec3 vP,vN,vR; varying vec2 vUv; varying float vM; void main(){vR=position;vM=aMat;vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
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
const C = h => new THREE.Color(h);
export const STYLE = { ski: ['#e8541a', '#1b2c45', '#ffb01f', '#182538', '#d9dee4', '#f1f3f5'], board: ['#0f7c86', '#e9e2d2', '#ff6a2b', '#4a3524', '#2a2f36', '#17191c'] };

export class Rider {
  constructor(scene, shadow, body, gear, tex) {
    this.meta = body.meta; this.bones = body.meta.bones; this.J = {}; for (const k in body.meta.joints) this.J[k] = v(...body.meta.joints[k]); this.P = {}; this.R = {}; for (const b of this.bones) { this.P[b] = v(); this.R[b] = new Q(); }
    this.B = this.bones.map(() => new M4()); const uB = { value: this.B }; this.col = Array.from({ length: 6 }, () => C(0)); this.uBoard = { value: 0 }; this.uSnowy = { value: 0 };
    const un = { uB, tJac: { value: tex.jac }, tPan: { value: tex.pan }, uC: { value: this.col }, uBoard: this.uBoard, uSnowy: this.uSnowy };
    const m = mat(BV, RF, { uniforms: un, side: THREE.DoubleSide, defines: { SH_TAPS: 16, FLAP: '.0' } }), dm = depthMat(BV, DEPTH_F, { uniforms: { uB }, side: THREE.DoubleSide, defines: { FLAP: '.0' } });
    this.meshes = []; for (const k in body.geo) { const a = new THREE.Mesh(body.geo[k], m), b = new THREE.Mesh(body.geo[k], dm); a.frustumCulled = b.frustumCulled = false; scene.add(a); shadow.add(b); this.meshes.push(a, b); }
    const gd = depthMat(`void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`, DEPTH_F, { side: THREE.DoubleSide }), gm = b => mat(GV, GF, { uniforms: { uC: { value: this.col }, uBoard: { value: b } }, side: THREE.DoubleSide });
    const mk = (g, u) => { const p = [new THREE.Mesh(g, gm(u)), new THREE.Mesh(g, gd)]; scene.add(p[0]); shadow.add(p[1]); p.forEach(o => { o.matrixAutoUpdate = false; o.frustumCulled = false; }); return p; };
    this.gear = { skiL: mk(gear.geo.ski, 0), skiR: mk(gear.geo.ski, 0), poleL: mk(gear.geo.pole, -1), poleR: mk(gear.geo.pole, -1), board: mk(gear.geo.board, 1) };
    this.root = new M4(); this.setMode('ski'); this.s = { sw: 0, side: 1, sh: 1, crouch: .2, cv: 0, lean: 0, twist: 0, air: 0, tuck: 0, grab: 0, arm: 0, brake: 0, bump: 0 }; this.hand = { L: v(), R: v() };
  }
  setMode(m) { this.mode = m; STYLE[m].forEach((h, i) => this.col[i].set(h)); this.uBoard.value = m === 'board' ? 1 : 0; const b = m === 'board'; for (const k in this.gear) this.gear[k].forEach(o => o.visible = (k === 'board') === b); }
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
    const s = this.s, J = this.J, k = r => 1 - Math.exp(-r * dt), brd = this.mode === 'board'; s.lean += (st.lean - s.lean) * k(14); s.air += ((st.air ? 1 : 0) - s.air) * k(st.air ? 7 : 16); s.tuck += (st.tuck - s.tuck) * k(6); s.grab += (st.grab - s.grab) * k(9); s.brake += (st.brake - s.brake) * k(8); s.twist += (st.steer - s.twist) * k(6);
    // 後ろ向き滑走: w=度合い、sh=のぞき込む肩(+1 左 / -1 右)。曲がる側の肩から行き先を見る
    s.sw += ((st.sw || 0) - s.sw) * k(11); if (Math.abs(st.side || 0) > .35) s.side = Math.sign(st.side); s.sh += (s.side - s.sh) * k(5); const w = s.sw, sh = s.sh;
    // レール: 体が横を向いても、頭と肩は進む先へ残す
    s.rl = (s.rl || 0) + ((st.rail || 0) - (s.rl || 0)) * k(9); { const c = brd ? (w > .5 ? 1.3 : -1.2) : 0, tg = st.rail ? st.slide || 0 : 0; let l = tg; if (brd) { const base = -2.85 * w; l = clamp(base + tg, c - 1.7, c + 1.7) - base; } s.sl = (s.sl || 0) + (l - (s.sl || 0)) * k(12); }
    // 膝のばね(着地とギャップを吸収)
    const toe = brd ? clamp(-s.lean, 0, 1) : 0, heel = brd ? clamp(s.lean, 0, 1) : 0;
    const tgt = (brd ? .37 + .06 * heel - .05 * toe : .29) + .30 * st.charge + .16 * Math.abs(s.lean) + .34 * s.tuck + .10 * s.brake + .17 * w * (1 - s.tuck) + s.air * (.12 + .26 * s.grab) + .06 * s.rl; s.cv += ((tgt - s.crouch) * 130 - s.cv * 15) * dt + st.bump * 1.0; s.crouch = clamp(s.crouch + s.cv * dt, .02, .62);
    const t = st.time, ch = Math.min(1, st.speed / 30) * (1 - s.air), jit = ((Math.sin(t * 37) * .6 + Math.sin(t * 61.3) * .4) * .006 + (Math.sin(t * 8.3) * .6 + Math.sin(t * 13.1 + 1) * .4) * .022) * ch, lean = s.lean * (1 - s.air * .75), H = .90 - s.crouch * .72 + jit; const S = Math.sin(lean), Co = Math.cos(lean);
    const yaw = brd ? -Math.PI / 2 + .10 : 0; // 体の向き(ボードは横乗り、左足前)
    const root = new Q().setFromAxisAngle(Y, yaw + (brd ? .14 * s.twist - .20 * w : -s.twist * .10 + .20 * w * sh)); const fw = v(0, 0, 1).applyQuaternion(root);
    // lean>0 = 左へ倒れる(+x)。骨盤は内側へ
    const pel = v(S * H * .95, Co * H + .055, 0); if (brd) { pel.x += .01 + .10 * s.crouch + .07 * heel - .09 * toe; pel.z += (.0 + .04 * s.tuck - .08 * s.brake) * (1 - 2 * w); } else pel.z += -.10 - s.crouch * .30 + .06 * s.tuck - .02 * w;
    const roll = -lean * (brd ? .62 + .30 * toe : .42), pitch = brd ? .20 + s.crouch * .50 + s.tuck * .34 + .10 * heel - .36 * toe + .40 * s.grab * s.air : .50 + s.crouch * .55 + s.tuck * (.72 - .30 * w) + s.brake * -.12 + .10 * s.air - .16 * w;
    const pq = new Q().setFromAxisAngle(Z, roll * 1.1).multiply(root).multiply(new Q().setFromAxisAngle(X, pitch * .45)); // 骨盤
    const up = new Q().setFromAxisAngle(Z, roll * (brd ? .60 + .38 * toe : .55)).multiply(root).multiply(new Q().setFromAxisAngle(Y, brd ? .26 - .52 * w + s.twist * .22 : .62 * w * sh - s.twist * .16 * (1 - w) + s.sl * .55 + Math.sin(t * 1.7) * .015)).multiply(new Q().setFromAxisAngle(X, pitch));
    const ch_ = ['spine', 'spine1', 'spine2', 'spine3', 'neck']; this.set('spine', pel, pq); for (let i = 1; i < 5; i++) { const a = ch_[i - 1], b = ch_[i], q = pq.clone().slerp(up, i / 3.2 > 1 ? 1 : i / 3.2); this.set(b, J[b].clone().sub(J[a]).applyQuaternion(this.R[a]).add(this.P[a]), q); }
    const look = new Q().setFromAxisAngle(Z, roll * .25).multiply(new Q().setFromAxisAngle(Y, (brd ? -2.85 * w : 1.95 * w * sh) + s.twist * .22 * (1 - w) + (st.look || 0) + s.sl * (1 - .0))).multiply(new Q()).multiply(new Q().setFromAxisAngle(X, .10 - s.tuck * .10));
    this.R.neck.slerp(look, .45 + .10 * w); this.set('head', J.head.clone().sub(J.neck).applyQuaternion(this.R.neck).add(this.P.neck), look);
    // 足: 板の位置
    const sep = .155 + .05 * s.brake + .085 * w, edge = lean * .95, ft = {}, fq = {}; this.gm = {}; const lift = s.air * (.05 + (brd ? .30 : .22) * s.grab);
    for (const L of ['L', 'R']) {
      const sg = L === 'L' ? 1 : -1; let p, q;
      if (brd) { q = new Q().setFromAxisAngle(Z, -lean * .9).multiply(new Q().setFromAxisAngle(X, -s.brake * .02)); p = v(0, 0, sg * .26).applyQuaternion(q); p.y += lift; const bq = q.clone().multiply(new Q().setFromAxisAngle(Y, -Math.PI / 2 + sg * .27 + .03)); this.bp = q; fq[L] = bq; ft[L] = J['foot' + L].clone().sub(v(J['foot' + L].x, -.028, J['foot' + L].z + .05)).applyQuaternion(bq).add(p); }
      else { const lead = -sg * lean * .20 - sg * sh * .16 * w * (1 - s.air) + sg * .05 * Math.sin(t * .9) * (1 - s.air) + (s.air * sg * .10 * (1 - s.grab)), wd = -s.brake * sg * .22; q = new Q().setFromAxisAngle(Z, -edge).multiply(new Q().setFromAxisAngle(Y, wd - s.air * sg * .04)).multiply(new Q().setFromAxisAngle(X, s.air * (-.10 - .30 * s.grab * (sg > 0 ? 1 : .8)))); p = v(sg * sep, Math.abs(Math.sin(edge)) * .055 + lift, lead); this.gm['ski' + L] = [p, q]; fq[L] = q; const f0 = J['foot' + L]; ft[L] = v(0, f0.y + .042, f0.z - .02).applyQuaternion(q).add(p); }
    }
    for (const L of ['L', 'R']) { const sg = L === 'L' ? 1 : -1, hp = J['thigh' + L].clone().sub(J.spine).applyQuaternion(pq).add(pel); const hint = brd ? fw.clone().add(v(0, .1, sg * .62)) : v(S * .5 + sg * .04, .15, 1); this.ik('thigh' + L, 'shin' + L, 'foot' + L, hp, ft[L], hint, Z, fq[L]); this.set('toe' + L, J['toe' + L].clone().sub(J['foot' + L]).applyQuaternion(fq[L]).add(this.P['foot' + L]), fq[L]); }
    // 腕
    const cp = this.P.spine3, cq = this.R.spine3, sw = Math.sin(t * 2.1) * .015;
    for (const L of ['L', 'R']) {
      const sg = L === 'L' ? 1 : -1; const sh = 'shoulder' + L, sp = J[sh].clone().sub(J.spine3).applyQuaternion(cq).add(cp); this.set(sh, sp, cq); const up_ = J['uarm' + L].clone().sub(J[sh]).applyQuaternion(cq).add(sp); let h, hint;
      if (brd) { const F = v(-.20 - .06 * heel - .08 * s.air, -.25 + s.air * .14 + .06 * heel + .02 * s.tuck, .50 - .06 * s.tuck), K = v(-.15 - .10 * heel, -.32 + s.air * .22 + .12 * heel - .04 * toe, .43 + .06 * s.air + .04 * toe); h = L === 'L' ? F.lerp(K, w) : K.lerp(F, w); h.z *= sg; h.y += sw * 1.5; h.applyAxisAngle(Z, roll * .4); h.add(cp); if (s.grab > .01) { const g = (L === 'R' ? v(-.14, .03 + lift, .02) : v(.30, .55, .50).add(v(0, cp.y - .3, 0))); h.lerp(g, L === 'R' ? s.grab : s.grab * .8); } hint = v(.55, -.45, sg * .40); }
      else { const pl = Math.max(0, sg * s.twist) * .10; h = v(sg * (.36 + .05 * Math.sin(t * 1.3 + sg) + .05 * Math.abs(s.lean) + s.air * .22 - s.tuck * .27), -.33 + sw + sg * .05 * Math.sin(t * 1.9) + pl + s.air * .16 + s.tuck * .13, .40 - .05 * s.air + .10 * s.tuck).applyQuaternion(new Q().setFromAxisAngle(Z, roll * .4)).add(cp); { const o = Math.max(0, sg * s.sh); h.lerp(v(sg * (.50 + .08 * o), -.30 + .06 * o + sw * 2, .26 - .26 * o).applyQuaternion(new Q().setFromAxisAngle(Z, roll * .4)).add(cp), w * (1 - .6 * s.tuck)); } h.y -= .02; if (s.grab > .01) { h.lerp(L === 'R' ? v(-.10, .14 + lift, -.30) : v(.62, cp.y + .28, .1), s.grab); } hint = v(sg * .9, -.35, -.5); }
      const hq = new Q(); this.ik('uarm' + L, 'farm' + L, 'hand' + L, up_, h, hint, v(sg * .25, 0, -1), null); this.hand[L].copy(this.P['hand' + L]);
      if (!brd) { const dir = v(sg * (.20 + .25 * s.air) + s.lean * .1, -.62 + s.tuck * .50 + s.air * .1, (-.62 - .4 * s.tuck) * (1 - w) + .30 * w).normalize(); const q = new Q().setFromUnitVectors(v(0, -1, 0), dir); this.gm['pole' + L] = [this.P['hand' + L].clone().addScaledVector(this.P['hand' + L].clone().sub(this.P['farm' + L]).normalize(), .055), q]; }
    }
    if (brd) this.gm.board = [v(0, lift, 0), this.bp];
  }
  apply(root) { // root: ローカル → ワールド
    this.root.copy(root); const m = new M4(), t = new M4(), one = v(1, 1, 1); this.bones.forEach((b, i) => { const j = this.J[b]; m.compose(this.P[b], this.R[b], one).multiply(t.makeTranslation(-j.x, -j.y, -j.z)); this.B[i].multiplyMatrices(root, m); });
    for (const k in this.gm) { m.compose(this.gm[k][0], this.gm[k][1], one).premultiply(root); this.gear[k].forEach(o => { o.matrix.copy(m); o.matrixWorld.copy(m); }); }
  }
}
