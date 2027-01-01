// HDR 後処理: SSAO → ボリューム霧(光の筋) → 雪煙 → ブルーム → 速度ブラー → トーンマップ
import * as THREE from 'three';
import { U, COMMON, SHADOW } from './shaders.js';
const VS = `varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
const HF = THREE.HalfFloatType;
export class Post {
  constructor(r, spray) {
    this.r = r; this.spray = spray; this.sc = new THREE.Scene(); this.cam = new THREE.Camera(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.q = new THREE.Mesh(g); this.q.frustumCulled = false; this.sc.add(this.q);
    this.o = { ssao: 1, vol: 28, msaa: 4, bloom: 1 }; const c = this.u = { tC: { value: null }, tD: { value: null }, tAO: { value: null }, tV: { value: null }, tS: { value: null }, tB: { value: null }, uIPV: { value: new THREE.Matrix4() }, uPV: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uP: { value: new THREE.Vector4() }, uRes: { value: new THREE.Vector4() }, uBlur: { value: 0 }, uSpd: { value: 0 }, uExp: { value: 1 }, uFade: { value: 0 }, uRid: { value: 5 }, uFlow: { value: 0 }, uFlash: { value: 0 }, uFrost: { value: 0 }, uDof: { value: 0 }, uDir: { value: new THREE.Vector2() } };
    const mk = (f, d = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...c }, vertexShader: VS, fragmentShader: '#ifndef SH_TAPS\n#define SH_TAPS 4\n#endif\n' + COMMON + f, depthTest: false, depthWrite: false, defines: d });
    const H = `varying vec2 vUv;uniform sampler2D tC,tD,tAO,tV,tS,tB;uniform mat4 uIPV,uPV,uPrev;uniform vec4 uRes,uP;uniform float uBlur,uSpd,uExp,uFade,uRid,uFlow,uFlash,uFrost,uDof;uniform vec2 uDir;
     vec3 wp(vec2 u,float z){vec4 p=uIPV*vec4(vec3(u,z)*2.-1.,1.);return p.xyz/p.w;}`;
    this.ao = mk(H + `void main(){float z=texture2D(tD,vUv).r;if(z>=1.){gl_FragColor=vec4(1.);return;}vec3 P=wp(vUv,z);vec2 px=uRes.zw;vec3 a=wp(vUv+vec2(px.x,0.),texture2D(tD,vUv+vec2(px.x,0.)).r)-P,a2=P-wp(vUv-vec2(px.x,0.),texture2D(tD,vUv-vec2(px.x,0.)).r),b=wp(vUv+vec2(0.,px.y),texture2D(tD,vUv+vec2(0.,px.y)).r)-P,b2=P-wp(vUv-vec2(0.,px.y),texture2D(tD,vUv-vec2(0.,px.y)).r);
      if(dot(a2,a2)<dot(a,a))a=a2;if(dot(b2,b2)<dot(b,b))b=b2;vec3 N=normalize(cross(a,b));float L=distance(P,uCam);float R=clamp(.05*L,.28,2.4);float rs=R/L*uP.y;float an=ign(gl_FragCoord.xy)*6.283;float o=0.;
      for(int i=0;i<AO_N;i++){float f=(float(i)+.5)/float(AO_N);float t=an+float(i)*2.4;vec2 u=vUv+vec2(cos(t)*uP.x,sin(t))*rs*sqrt(f)*.5;vec3 v=wp(u,texture2D(tD,u).r)-P;float d=length(v);o+=max(dot(v/max(d,1e-4),N)-.13,0.)*smoothstep(R*1.6,R*.35,d);}
      o=1.-1.75*o/float(AO_N);gl_FragColor=vec4(sat(o),0.,0.,1.);}`, { AO_N: 12 });
    this.bl = mk(H + `void main(){float z0=texture2D(tD,vUv).r;float L=distance(wp(vUv,z0),uCam);vec4 s=vec4(0.);float w=0.;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec2 u=vUv+vec2(i,j)*uDir;float l=distance(wp(u,texture2D(tD,u).r),uCam);float k=exp(-abs(l-L)/(.05*L+.05));s+=texture2D(tAO,u)*k;w+=k;}gl_FragColor=s/w;}`);
    // 洞窟の中の空気は天井より下だけ
    this.vol = mk(SHADOW + H + `float cvH(vec3 p){float y=uHoles[1].z+2.+(-p.z-1554.)*-.144;return p.y>y+2.?0.:caveIn(p)*smoothstep(y+2.,y-1.,p.y);}
     float dens(vec3 p){float d=-p.z;float gh=p.y-uRider.y+ (uRider.z-p.z)*.0;vec3 q=p*.02+vec3(uTime*.05,0.,uTime*.03);float n=texture2D(tNoise,q.xz+q.y*.35).g*.65+texture2D(tNoise,q.zx*2.3-q.y*.8+uTime*.01).r*.5;float hz=smoothstep(.45,.95,n);
      float th=terrainLo(p.xz);float h=max(p.y-th,0.);float drift=exp(-h*.55)*smoothstep(.55,.85,texture2D(tNoise,p.xz*vec2(.045,.018)-uTime*vec2(.10,.02)).g)*.012;float cv=cvH(p);
      return ((.0008+.0024*hz)*exp(-h*.035)*uMist+drift*min(uMist,1.))*(1.-cv)+cv*(.007+.010*hz);}
     void main(){float z=texture2D(tD,vUv).r;vec3 P=wp(vUv,z);vec3 v=P-uCam;float L=length(v);v/=L;float M=min(L,320.);float j=ign(gl_FragCoord.xy);vec3 S=vec3(0.);float T=1.;float mu=dot(v,uSunDir);float ph=hg(mu,.72)*.52+hg(mu,.25)*.35+.02;vec3 am=(uZen+uHor)*.27+uGlow*.10;float pt=0.;
      int vn=uLow>0?16:VOL_N;for(int i=0;i<vn;i++){float f=(float(i)+j)/float(vn);float t=M*f*f*.92+M*f*.08;float dt=t-pt;pt=t;vec3 p=uCam+v*t;float s=dens(p);vec3 a=auxAt(p.xz);float sun=smoothstep(-.04,.09,uSunTan-a.r+max(p.y-terrainLo(p.xz),0.)*.004);
       vec4 q=uSM1*vec4(p,1.);vec2 e=abs(q.xy-.5);if(max(e.x,e.y)<.49&&q.z<1.)sun*=texture(tSh1,vec3(q.xy,q.z-.001));float cv=cvH(p);float bm=0.;if(cv>.01)for(int k=0;k<3;k++){vec4 h=uHoles[k];vec2 q=vec2((-p.z-h.x)/(h.w*.8),(p.x-h.y+(h.z-p.y)*.12)/4.6);bm+=smoothstep(1.25,.35,length(q));}vec3 li=cv*bm*(uZen*1.6+uHor*1.5+uSunCol*.10)*.62+uSunCol*sun*ph+am*mix(1.,.16,cv)+cv*vec3(.02,.09,.14)*.5;float tr=exp(-s*dt);S+=T*(1.-tr)*li;T*=tr;}
      gl_FragColor=vec4(S,T);}`.replace('float dens', `float terrainLo(vec2 xz){vec2 p=locP(xz);ivec2 i=ivec2(clamp(p,vec2(1.),vec2(textureSize(tLoc,0))-2.));vec2 f=fract(p);return mix(mix(texelFetch(tLoc,i,0).r,texelFetch(tLoc,i+ivec2(1,0),0).r,f.x),mix(texelFetch(tLoc,i+ivec2(0,1),0).r,texelFetch(tLoc,i+ivec2(1,1),0).r,f.x),f.y);}\nfloat dens`), { VOL_N: 28 });
    this.comp = mk(H + `
     vec4 up(sampler2D t,vec2 u,float L){vec2 s=vec2(textureSize(t,0));vec2 p=u*s-.5;vec2 f=fract(p);vec2 b=(floor(p)+.5)/s;vec4 r=vec4(0.);float w=0.;for(int i=0;i<4;i++){vec2 o=vec2(i&1,i>>1);vec2 q=b+o/s;float l=distance(wp(q,texture2D(tD,q).r),uCam);float k=(o.x>.5?f.x:1.-f.x)*(o.y>.5?f.y:1.-f.y);k=(k+.01)*(1./(.02+abs(l-L)/L));r+=texture2D(t,q)*k;w+=k;}return r/w;}
     void main(){float z=texture2D(tD,vUv).r;vec3 P=wp(vUv,z);vec3 v=P-uCam;float L=length(v);vec3 c;
      if(z>=1.){vec3 d=v/L;c=skyFull(d);float s=dot(d,uSunDir);c+=uSunCol*(smoothstep(.99990,.99999,s)*26.+pow(sat(s),2600.)*1.6);c=aerial(c,uCam+d*(d.y>0.?min(9000.,300./max(d.y,.02)):14000.));}
      else{c=texture2D(tC,vUv).rgb;float ao=up(tAO,vUv,L).r;float lu=dot(c,vec3(.3,.6,.1));c*=mix(vec3(ao),vec3(1.),.35*sat(lu*.5))*1.;c=aerial(c,P);}
      vec4 vo=up(tV,vUv,L);c=c*vo.a+vo.rgb;vec4 s=texture2D(tS,vUv);c=c*(1.-s.a)+s.rgb;if(!(c.r+c.g+c.b<1e6))c=vec3(0.);gl_FragColor=vec4(min(c,vec3(60.)),1.);}`);
    this.down = mk(H + `uniform float uTh;void main(){vec2 p=uDir;vec3 c=vec3(0.);float w=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){vec3 s=texture2D(tC,vUv+vec2(i,j)*p).rgb;float k=(i==0?2.:1.)*(j==0?2.:1.);if(uTh>0.){float l=max(s.r,max(s.g,s.b));s*=smoothstep(uTh,uTh*3.,l);k/=1.+l*.25;}c+=s*k;w+=k;}gl_FragColor=vec4(c/w,1.);}`); this.down.uniforms.uTh = { value: 0 };
    this.upm = mk(H + `void main(){vec2 p=uDir;vec3 c=vec3(0.);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)c+=texture2D(tB,vUv+vec2(i,j)*p).rgb*(i==0?2.:1.)*(j==0?2.:1.)/16.;gl_FragColor=vec4(c,1.);}`); this.upm.blending = THREE.CustomBlending; this.upm.blendSrc = this.upm.blendDst = THREE.OneFactor; this.upm.transparent = true;
    this.fin = mk(H + `
     vec3 agx(vec3 v){const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);v=A*v;v=clamp(log2(max(v,1e-10)),-12.47393,4.026069);v=(v+12.47393)/16.5;vec3 x2=v*v,x4=x2*x2;v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
      float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.24,1.20,1.17));v=l+(v-l)*1.0;v=mix(vec3(dot(v,vec3(.2126,.7152,.0722))),v,1.34);const mat3 I=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return I*v;}
     void main(){vec2 u=vUv;vec2 cc=u-.5;vec3 c;float z=texture2D(tD,u).r;
      vec4 P=uIPV*vec4(vec3(u,z)*2.-1.,1.);P/=P.w;vec4 q=uPrev*vec4(P.xyz,1.);vec2 vel=(u-(q.xy/q.w*.5+.5))*uBlur;float m=length(vel);if(m>.034)vel*=.034/m;float D=distance(P.xyz,uCam);float keep=smoothstep(uRid+2.,uRid+7.,D);vel*=keep;
      float ca=.0011*dot(cc,cc)*4.*(1.+uSpd*1.6);
      if(m*keep>.0008){vec3 s=vec3(0.);float w=0.;float j=ign(gl_FragCoord.xy)-.5;int bn=uLow>0?6:9;for(int i=0;i<bn;i++){float t=(float(i)+j)/float(bn-1)-.5;vec2 k=u+vel*t;float dd=distance(wp(k,texture2D(tD,k).r),uCam);float g=dd<uRid+2.?.02:1.;s+=vec3(texture2D(tC,k+cc*ca).r,texture2D(tC,k).g,texture2D(tC,k-cc*ca).b)*g;w+=g;}c=s/w;}
      else c=vec3(texture2D(tC,u+cc*ca).r,texture2D(tC,u).g,texture2D(tC,u-cc*ca).b);
      if(m*keep<.0015){vec2 e=1./vec2(textureSize(tC,0));vec3 b=(texture2D(tC,u+vec2(e.x,0.)).rgb+texture2D(tC,u-vec2(e.x,0.)).rgb+texture2D(tC,u+vec2(0.,e.y)).rgb+texture2D(tC,u-vec2(0.,e.y)).rgb)*.25;c=max(c+(c-min(b,c*3.+.1))*.22,vec3(0.));}
      vec3 B=texture2D(tB,u).rgb;c+=B*.055;
      float fr=length(cc*vec2(1.05,1.))*1.45;float fn=texture2D(tNoise,u*vec2(uP.w,1.)*1.7).g*.6+texture2D(tNoise,u*vec2(uP.w,1.)*5.1).g*.45;float fst=smoothstep(.62,1.25,fr+(fn-.5)*.7)*uFrost;c=mix(c,B*.12+c*.6+vec3(.10,.14,.20),fst*.55);
      c*=uExp*(1.-.30*smoothstep(.35,1.05,length(cc*vec2(1.,.9))*1.35));c=agx(c*.86);
      float l=dot(c,vec3(.3,.59,.11));c=mix(c,c*vec3(.955,.99,1.06),(1.-smoothstep(.0,.5,l))*.8);c=mix(c,c*vec3(1.025,1.,.965),smoothstep(.45,1.,l));c+=vec3(1.,.72,.38)*uFlow*.05*smoothstep(.35,.8,length(cc));
      c=pow(max(c,0.),vec3(1.));c+=(hash12(gl_FragCoord.xy+fract(uTime)*317.)-.5)*.016;c=mix(c,vec3(.93,.96,1.),uFlash);c*=1.-uFade;gl_FragColor=vec4(c,1.);}`);
    this.prev = new THREE.Matrix4(); this.has = 0;
  }
  setSize(w, h) {
    this.w = w; this.h = h; const f = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: HF, depthBuffer: false, ...o }); for (const k of ['main', 'aoA', 'aoB', 'vA', 'vB', 'sp', 'cm']) this[k]?.dispose(); this.bm?.forEach(x => x.dispose());
    const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.main = f(w, h, { depthBuffer: true, depthTexture: d, samples: this.o.msaa }); const s = 2; this.aoA = f(w / s, h / s, { type: THREE.UnsignedByteType }); this.aoB = f(w / s, h / s, { type: THREE.UnsignedByteType }); const vs = 3; this.vA = f(w / vs, h / vs); this.vB = f(w / vs, h / vs); this.sp = f(w / 2, h / 2); this.cm = f(w, h); this.bm = []; let a = w / 2, b = h / 2; for (let i = 0; i < 6; i++) { this.bm.push(f(a, b)); a /= 2; b /= 2; } this.has = 0;
  }
  run(m, t, clear = true) { this.q.material = m; this.r.setRenderTarget(t); const a = this.r.autoClear; this.r.autoClear = false; this.r.render(this.sc, this.cam); this.r.autoClear = a; }
  render(scene, cam, out = null) {
    const r = this.r, u = this.u; r.setRenderTarget(this.main); r.clear(); r.render(scene, cam); const pv = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.uPV.value.copy(pv); u.uIPV.value.copy(pv).invert(); if (!this.has) { this.prev.copy(pv); this.has = 1; } u.uPrev.value.copy(this.prev);
    u.tD.value = this.main.depthTexture; u.tC.value = this.main.texture; u.uP.value.set(cam.projectionMatrix.elements[0] / cam.projectionMatrix.elements[5], cam.projectionMatrix.elements[5], 0, this.w / this.h);
    if (this.o.ssao) { u.uRes.value.set(this.w, this.h, 1 / this.w, 1 / this.h); this.run(this.ao, this.aoA); u.tAO.value = this.aoA.texture; u.uDir.value.set(1 / this.aoA.width, 1 / this.aoA.height); this.run(this.bl, this.aoB); u.tAO.value = this.aoB.texture; } else { r.setRenderTarget(this.aoB); const c = r.getClearColor(new THREE.Color()); r.setClearColor(0xffffff, 1); r.clear(); r.setClearColor(c, 0); u.tAO.value = this.aoB.texture; }
    this.run(this.vol, this.vA); u.tAO.value = this.vA.texture; u.uDir.value.set(1 / this.vA.width, 1 / this.vA.height); this.run(this.bl, this.vB); u.tAO.value = this.aoB.texture; u.tV.value = this.vB.texture;
    const S = this.spray; S.uD.value = this.main.depthTexture; S.uR.value.set(this.sp.width, this.sp.height, 1 / this.sp.width, 1 / this.sp.height); S.uInv.value.copy(u.uIPV.value); r.setRenderTarget(this.sp); r.setClearColor(0, 0); r.clear(); const ac = r.autoClear; r.autoClear = false; r.render(S.scene, cam); r.autoClear = ac; u.tS.value = this.sp.texture;
    this.run(this.comp, this.cm); u.tC.value = this.cm.texture; this.down.uniforms.uTh.value = 1.1; for (let i = 0; i < 6; i++) { const sr = i ? this.bm[i - 1] : this.cm; u.tC.value = sr.texture; u.uDir.value.set(1 / sr.width, 1 / sr.height); this.run(this.down, this.bm[i]); this.down.uniforms.uTh.value = 0; }
    for (let i = 5; i > 0; i--) { u.tB.value = this.bm[i].texture; u.uDir.value.set(1 / this.bm[i].width, 1 / this.bm[i].height); this.run(this.upm, this.bm[i - 1]); } u.tC.value = this.cm.texture; u.tB.value = this.bm[0].texture; this.run(this.fin, out); this.prev.copy(pv);
  }
}
