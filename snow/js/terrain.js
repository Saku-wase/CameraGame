// CDLOD 地形: 近くは 12cm 格子、遠くは 12km 先まで 1 ドローコール
import * as THREE from 'three';
import { U, mat } from './shaders.js';
import { W, height } from './world.js';
import { ROADS } from './land.js';
const G = 32, S0 = 4, LV = 13, MAX = 640, RK = 2.2;
const VS = /* glsl */`
attribute vec4 aNode; uniform float uG; uniform sampler2D tTrail; uniform vec4 uTrailC; uniform vec3 uLodC; uniform float uRut; varying vec3 vP;
void main(){vec2 g=position.xz;float s=aNode.z,rg=s*${RK.toFixed(1)};vec2 w=aNode.xy+g*s;float d=max(abs(w.x-uLodC.x),abs(w.y-uLodC.z));
 float m=sat((d/rg-1.52)/.42);vec2 f=fract(g*uG*.5)*2./uG;w-=f*s*m;float h=terrainH(w);
 float dr=length(w-uCam.xz);if(dr<22.){vec2 q=w/uTrailC.z;vec4 t=texture2D(tTrail,q);h+=uRut*(-.085*t.r+.03*t.g)*smoothstep(9.,4.,dr);}
 vP=vec3(w.x,h,w.y);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const FS = /* glsl */`
uniform vec4 uRoad[2]; uniform sampler2D tSnow,tRockD,tRockN,tTrail,tCx,tGr; uniform vec4 uTrailC; varying vec3 vP;
float caus(vec2 p){float t=uTime*.9;vec2 a=p*.11+vec2(t*.021,t*.013),b=p*.13-vec2(t*.017,-t*.019)+.4;vec2 w=vec2(texture2D(tNoise,p*.05+t*.01).r,texture2D(tNoise,p*.05+.5-t*.012).r)*.10;
 float x=texture2D(tNoise,a+w).b,y=texture2D(tNoise,b-w).b;float m=min(x,y);return pow(m*1.32,4.5)*2.2;}
void main(){
 vec3 P=vP;if(P.y<uClipY)discard;{vec2 fq=farP(P.xz);if(min(fq.x,fq.y)<1.||max(fq.x,fq.y)>1022.)discard;}vec3 V=uCam-P;float dist=length(V);V/=dist;vec3 aux=auxAt(P.xz);vec2 lp=locP(P.xz);
 vec3 g=inLoc(lp)?bicD(tLoc,lp)/vec3(1.,uL.z,uL.z):bicD(tFar,farP(P.xz))/vec3(1.,uF.z,uF.z);
 vec3 Ng=normalize(vec3(-g.y,1.,g.z));float far=sat((dist-500.)/2500.);
 // ---- 手続きノイズで起伏を足す
 vec4 n0=texture2D(tNoise,P.xz*.0021),n1=texture2D(tNoise,P.xz*.017),n2=texture2D(tNoise,P.xz*.11);
 vec2 bump=vec2(0.);float steep=1.-Ng.y;float wl=smoothstep(.20,.42,steep)*smoothstep(260.,140.,dist),bed=0.;
 // 急な壁では、模様が縦に伸びないように高さ方向から貼る
 if(wl>0.){vec2 sd=vec2(abs(Ng.x)>abs(Ng.z)?P.z:P.x,P.y);n1=mix(n1,texture2D(tNoise,sd*vec2(.017,.030)),wl);n2=mix(n2,texture2D(tNoise,sd*.13),wl);
  // 地層: 少し傾いた水平の段
  bed=(texture2D(tNoise,vec2(sd.x*.012,(sd.y+sd.x*.10+n1.r*2.4)*.085)).g-.5)*wl;}
 if(dist>120.){float e=clamp(dist*.004,1.,24.);float sc=.0032;float a=texture2D(tNoise,P.xz*sc).g,b=texture2D(tNoise,(P.xz+vec2(e,0.))*sc).g,c=texture2D(tNoise,(P.xz+vec2(0.,e))*sc).g;
  float k=sat((dist-120.)/500.)*(10.+steep*26.);bump+=vec2(a-b,a-c)/e*k*(1.-aux.b);}
 vec3 N=normalize(Ng+vec3(bump.x,0.,bump.y));
 // ---- 岩と雪の分布
 float slope=1.-N.y;float nr=1.-smoothstep(250.,1400.,dist);float gul=0.;
 if(dist>160.&&steep>.10){vec2 ds=normalize(vec2(g.y,-g.z)+1e-5);int ng=uLow>0?3:6;for(int i=0;i<ng;i++){vec2 q=P.xz+ds*(float(i)-float(ng-1)*.5)*(6./float(ng))*mix(16.,46.,far);gul+=texture2D(tNoise,q*mix(.0085,.0032,far)).g;}gul=(gul/float(ng)-.5)*2.4*sat((dist-160.)/300.);}
 float strat=(texture2D(tNoise,vec2(P.y*.011+n0.r*.25,.3)).g-.5)*.10*(1.-nr);
 float rk=smoothstep(.30,.42,slope+(n1.g-.5)*.30*nr+(n0.g-.5)*.16+(n2.g-.5)*.10*nr-gul*.42+strat+bed*.5);{float cm=1.-aux.b;rk*=mix(cm,smoothstep(.34,.52,cm+(n1.g-.5)*1.1+(n2.g-.5)*.7+bed*.8),wl);}
 vec2 dx=dFdx(P.xz),dy=dFdy(P.xz);float px=max(length(dx),length(dy)),pg=sqrt(length(dx)*length(dy));
 // ---- 滑り跡
 float tr=0.,berm=0.;vec2 tg=vec2(0.);float tw=smoothstep(23.,18.,max(abs(P.x-uTrailC.x),abs(P.z-uTrailC.y)));
 if(tw>0.&&!(P.y<uWater&&-P.z>1530.&&-P.z<1694.)){vec2 q=P.xz/uTrailC.z;float e=2.2/2048.;vec4 t=texture2D(tTrail,q);tr=t.r*tw;berm=t.g*tw;
  float a=dot(texture2D(tTrail,q+vec2(e,0.)).rg,vec2(-.15,.075))-dot(texture2D(tTrail,q-vec2(e,0.)).rg,vec2(-.15,.075));float b=dot(texture2D(tTrail,q+vec2(0.,e)).rg,vec2(-.15,.075))-dot(texture2D(tTrail,q-vec2(0.,e)).rg,vec2(-.15,.075));
  tg=vec2(a,b)/(2.*e*uTrailC.z)*tw;}
 // ---- 圧雪: コースに沿った帯。圧雪車 1 台ぶん(5.2m)ごとの継ぎ目と、往復で向きの変わる明暗
 float gm=0.,gq=0.,gq0=0.,sm=0.,eb=0.,gs=0.;vec2 gp=vec2(1.,0.);{float D=-P.z;if(D>4.&&D<3060.&&dist<1500.){float ci=D*.1;int c0=int(ci);float f=fract(ci);vec4 m0=texelFetch(tGr,ivec2(c0,0),0),m1=texelFetch(tGr,ivec2(c0+1,0),0),s0=texelFetch(tGr,ivec2(c0,1),0),s1=texelFetch(tGr,ivec2(c0+1,1),0);
  vec2 B[3];vec2 E[3];B[0]=m0.rg;E[0]=m1.rg;B[1]=s0.rg;E[1]=s1.rg;B[2]=s0.ba;E[2]=s1.ba;float wb=(n1.g-.5)*1.3+(n2.g-.5)*.5;
  for(int i=0;i<3;i++){vec2 b=B[i],e=E[i];if(b.y<.5||e.y<.5)continue;float sl=(e.x-b.x)*.1,cs=inversesqrt(1.+sl*sl),q=(P.x-mix(b.x,e.x,f))*cs,w=mix(b.y,e.y,f),ed=w-abs(q)+wb*.5,k=smoothstep(-.12-px,.25+px,ed);if(k>gm){gm=k;gq=q;gq0=q;gp=vec2(cs,sl*cs);eb=exp(-ed*ed*7.)*smoothstep(.2,.05,px);}}
  float h=smoothstep(.34,.20,slope)*(1.-rk)*(1.-caveIn(P))*smoothstep(1500.,700.,dist);gm*=h;eb*=h;float pq=gq/5.2+.5,pf=fract(pq)-.5,z=(.5-abs(pf))*5.2;sm=exp(-z*z*90.)*sign(pf);gs=(mod(floor(pq),2.)*2.-1.)*smoothstep(0.,.12+px,z);}}
 // ---- 雪の細かい凹凸 (Normal Mapping)
 float old=0.;vec3 Ns=N;float nf=1.-smoothstep(60.,320.,dist);
 if(nf>0.){vec2 a=texture2D(tSnow,P.xz*.42).rg*2.-1.,b=texture2D(tSnow,P.zx*.093+.3).rg*2.-1.;vec2 wd=vec2(P.x*.35+P.z*.10,P.z*.05-P.x*.02);
  vec2 rp=vec2(texture2D(tNoise,wd+vec2(.004,0.)).g-texture2D(tNoise,wd).g,texture2D(tNoise,wd+vec2(0.,.004)).g-texture2D(tNoise,wd).g)*mix(6.,3.6,aux.b);
  vec2 lump=vec2(texture2D(tNoise,P.xz*.055+vec2(.004,0.)).g-texture2D(tNoise,P.xz*.055).g,texture2D(tNoise,P.xz*.055+vec2(0.,.004)).g-texture2D(tNoise,P.xz*.055).g)*3.9;
  float gz=gm;vec2 groom=gp*sin(gq*(6.2832/.14))*.30*gz*smoothstep(.06,.022,px)*(1.-tr*.85);groom+=gp*sm*.36*gz*smoothstep(.16,.05,px);groom-=gp*sign(gq0)*eb*.5;rp*=1.-.85*gz;lump*=1.-.8*gz;
  // 風が作った吹きだまり
  vec2 dq=vec2(P.x*.030+P.z*.012,P.z*.017-P.x*.006);float d0=texture2D(tNoise,dq).g;lump+=vec2(texture2D(tNoise,dq+vec2(.006,0.)).g-d0,texture2D(tNoise,dq+vec2(0.,.006)).g-d0)*3.2*(1.-gz);
  // 先に滑った人たちの跡
  float rl=mix(1.,2.3,smoothstep(.06,.24,uSunTan));rp*=rl;lump*=rl;float D=-P.z;if(aux.b>.05&&dist<130.&&(D<1090.||D>1700.&&D<2860.)){float ci=clamp(D*.1,0.,341.);int c0=int(ci);float cu=P.x-mix(texelFetch(tCx,ivec2(c0,0),0).r,texelFetch(tCx,ivec2(c0+1,0),0).r,fract(ci));for(int k=0;k<(uLow>0&&dist>50.?0:6);k++){float fk=float(k);float am=1.6+fk*.55,w0=.055+.013*fk;float xo=(fk-2.5)*5.2+am*sin(D*w0+fk*2.1)+3.*sin(D*.011+fk);float sl=am*w0*cos(D*w0+fk*2.1);float q=(cu-xo)/sqrt(1.+sl*sl);float tq=abs(q)-.15;float s=mod(fk,3.)<.5?q/.19:tq/.075;float fd=smoothstep(.09,.02,px)*(1.-tr);float on=exp(-s*s);groom.x+=s*on*.34*fd*(mod(fk,3.)<.5?1.:sign(q));old+=on*fd+exp(-s*s*.3)*(1.-fd)*.9*smoothstep(130.,60.,dist);}}
  Ns=normalize(N+vec3(a.x*.14+b.x*.20,0.,-a.y*.14-b.y*.20)*nf*(1.-.55*gm)*(1.-tr*.7)*(1.-.7*wl)+vec3(groom.x,0.,groom.y)+vec3(rp.x+lump.x,0.,rp.y+lump.y)*nf*(1.-.75*wl)-vec3(tg.x,0.,tg.y)*1.15);}
 float sun=sunVis(P,Ng,aux,gl_FragCoord.xy);float cave=caveIn(P);float open=mix(1.,.14,cave)*aux.g;
 float nl=dot(Ns,uSunDir),nv=sat(dot(Ns,V));vec3 H=normalize(V+uSunDir);float nh=sat(dot(Ns,H));
 // ---- 雪: 表面下散乱 + 前方散乱 + 粒のきらめき
 vec3 alb=vec3(.90,.925,.955)*(.965+.07*n2.g);alb*=1.-.05*tr-.20*min(old,1.);alb*=1.-gm*(vec3(.17,.125,.06)-gs*vec3(.050,.044,.034)+abs(sm)*.14);alb*=1.+eb*.07;float li=inLoc(lp)?texture2D(tAuxL,(lp+.5)/vec2(textureSize(tAuxL,0))).a:0.;if(li>.02&&dist<160.){vec4 t=tx(P.xz*.55,2.);float k=smoothstep(.34,.80,li*.85+(t.a-.5)*.5+(n2.g-.5)*1.1+(n1.g-.5)*.6)*(1.-tr*.6);alb=mix(alb,t.rgb*1.3,k*.9);alb=mix(alb,alb*vec3(.86,.84,.78),li*.35);}
 vec3 wr=vec3(.03,.07,.15);vec3 df=sat((nl+wr)/(1.+wr));vec3 c=alb*uSunCol*sun*df;
 float fs=pow(sat(dot(-V,uSunDir)),5.)*(1.-nv)*(1.-nv);c+=uSunCol*sun*vec3(1.,.93,.84)*fs*.24*sat(nl*3.+.3);
 float rs=.52;c+=uSunCol*sun*sat(nl)*ggx(nh,rs*rs)*smithV(max(nv,.05),sat(nl),rs*rs)*(.028+.97*pow(1.-sat(dot(V,H)),5.))*.55;
 float tot=1.-aux.g;vec3 amb=skyAmb(Ns)*open;amb+=alb*(uSunCol*.17*sun+(uZen+uHor)*.10)*tot*2.;amb+=cave*vec3(.05,.17,.27)*.6;if(cave>.01)for(int i=0;i<3;i++){vec4 h=uHoles[i];vec2 q=vec2((-P.z-h.x)/(h.w*1.1),(P.x-h.y+1.4)/6.);amb+=cave*exp(-dot(q,q)*1.6)*(uZen*1.5+uHor*1.3+uSunCol*.05)*.75;}
 c+=alb*amb*(1.-.42*tr*(1.-sun*.4)-.10*berm*0.);c+=vec3(.02,.10,.17)*tr*(sun*.55+.18)*uSunCol.r*.35;
 if(dist<(uLow>0?35.:70.)&&sun>.02){float lv=log2(max(pg,1e-4)*230.);float l0=floor(lv),fr=lv-l0;float gl=0.;
  for(int i=0;i<2;i++){float cs=exp2(l0+float(i))/92.;vec2 q=P.xz/cs;vec2 id=floor(q);vec3 r=hash32(id+float(i)*7.);vec2 o=fract(q)-.5-(r.xy-.5)*.6;vec3 mn=normalize(vec3((r.x-.5)*1.7,1.,(r.y-.5)*1.7)+Ns*.8-vec3(0.,.8,0.));
   float k=pow(sat(dot(mn,H)),1100.)*step(.55,r.z)*smoothstep(.30,.06,length(o));gl+=k*(i==0?1.-fr:fr);}
  c+=uSunCol*sun*gl*30.*smoothstep(70.,30.,dist)*sat(nl*4.+.2)*(1.+2.*pow(sat(dot(-V,uSunDir)),4.));}
 // ---- 岩 (トライプラナー)
 if(rk>.004){vec3 w=pow(abs(N),vec3(5.));w/=w.x+w.y+w.z;float rd=dist*(.8+.4*n1.g),rs1=rd<170.?.13:rd<430.?.06:.02; // 倍率は段階式。距離で連続に変えると模様がねじれて筋になる
 
  vec3 ra=texture2D(tRockD,P.zy*rs1).rgb*w.x+texture2D(tRockD,P.xz*rs1).rgb*w.y+texture2D(tRockD,P.xy*rs1).rgb*w.z;ra*=mix(vec3(1.),texture2D(tRockD,P.zy*rs1*.17).rgb*w.x*3.2+texture2D(tRockD,P.xy*rs1*.17).rgb*(1.-w.x)*3.2,.6);
  if(dist<90.){float k=rs1*4.3;vec3 f=texture2D(tRockD,P.zy*k).rgb*w.x+texture2D(tRockD,P.xz*k).rgb*w.y+texture2D(tRockD,P.xy*k).rgb*w.z;ra*=mix(vec3(1.),f*3.4,.55*smoothstep(90.,30.,dist));}
  vec3 r1=texture2D(tRockN,P.zy*rs1).rgb,r2=texture2D(tRockN,P.xz*rs1).rgb,r3=texture2D(tRockN,P.xy*rs1).rgb;
  vec3 Nr=normalize(N+vec3(0.,r1.g*2.-1.,r1.r*2.-1.)*w.x*.9+vec3(r2.r*2.-1.,0.,r2.g*2.-1.)*w.y*.9+vec3(r3.r*2.-1.,r3.g*2.-1.,0.)*w.z*.9);float rr=dot(vec3(r1.b,r2.b,r3.b),w);
  // 岩棚に残る雪
  float led=smoothstep(.50,.72,mix(Nr.y,N.y-gul*.25,.85*sat((dist-500.)/1400.))+(n2.g-.5)*.35*nr+bed*1.5);ra*=1.-bed*1.3*wl;
  Surf s;s.P=P;s.N=Nr;s.V=V;s.alb=ra*vec3(.88,.92,1.);s.rough=mix(.62,.95,rr);s.metal=0.;s.ao=aux.g;s.sss=0.;s.coat=0.;s.sheen=0.;s.sssCol=vec3(0.);
  vec3 rc=shadeObj(s,sun,aux);c=mix(c,rc,rk*(1.-led*.92));}
 // 遠くの森
 if(dist>380.){float f=smoothstep(1950.,1650.,P.y+(n0.g-.5)*500.)*smoothstep(.40,.52,n1.g+.12*n0.r)*(1.-smoothstep(.34,.5,slope));float lw=inLoc(lp)?smoothstep(3040.,3190.,-P.z+(n1.r-.5)*160.):1.;f*=sat((dist-380.)/300.)*lw;
  c=mix(c,vec3(.030,.045,.043)*(skyAmb(N)*2.+uSunCol*sun*sat(nl)*.9)+c*.12,f*.85);}
 // ---- 氷の床(洞窟)と水中のコースティクス
 float ice=max(cave*(1.-smoothstep(.43,.55,n1.g*.75+n2.g*.32)),0.);
 if(ice>.01){vec3 R=reflect(-V,normalize(mix(N,Ns,.25)));c=mix(c,vec3(.10,.30,.40)*(amb*2.2+uSunCol*sun*sat(nl))+mix(skyBase(R),vec3(.05,.19,.30),.85)*(.08+.9*pow(1.-nv,4.)),ice*.85);}
 // ---- 車道: 濡れた舗装、中央線、横断歩道、わだちの雪
 for(int i=0;i<2;i++){vec4 r=uRoad[i];float xx=P.x-r.y,z0=-P.z-r.x;if(abs(xx)<r.z&&abs(z0)<12.){float e=z0-5.*sin(xx/34.);float k=smoothstep(.3,-.3,abs(e)-4.0-(n1.g-.5)*1.5-(n2.g-.5)*.9);if(k>0.){float ln=step(abs(e),.075)*step(.45,fract(xx/5.));float cw=step(abs(xx),3.)*step(fract(e+.25),.5)*step(abs(e),3.3);vec4 ta=tx(P.xz*.33,3.);vec3 a=mix(ta.rgb*vec3(.40,.43,.50)*(.65+.7*n2.g),vec3(.62),max(ln,cw)*(.55+.45*smoothstep(.35,.5,n2.r)));float ru=smoothstep(.55,.2,abs(abs(abs(e)-2.)-.8));float sl=smoothstep(.50,.66,n1.g*.55+n2.g*.5-ru*.10);a=mix(a,vec3(.66,.70,.76),max(sl*.75,tr*.55));vec3 R=reflect(-V,normalize(mix(Ng,Ns,.12)));vec3 q=a*(uSunCol*sun*sat(dot(Ng,uSunDir)+.03)+amb)+skyBase(R)*(1.-sl)*(.03+.5*pow(1.-nv,5.))*open;c=mix(c,q,k);}}}
 if(P.y<uWater&&-P.z>1530.&&-P.z<1694.){float dp=uWater-P.y;float k=caus(P.xz+P.y*.4);vec3 ab=exp(-dp*vec3(1.5,.46,.30)*(1.+1./max(V.y,.12)*.5));vec3 bed=vec3(.22,.26,.26)*(.65+.5*n2.g);c=bed*(uSunCol*max(sun,.12)*(.20+k*.38)+skyAmb(vec3(0.,1.,0.))*open)*ab+vec3(.008,.060,.082)*(1.-ab)*(open+.25);}
 gl_FragColor=vec4(finish(c,P),1.);}`;
export class Terrain {
  constructor() {
    this.buf = new Float32Array(MAX * 4); this.att = new THREE.InstancedBufferAttribute(this.buf, 4); this.att.setUsage(THREE.DynamicDrawUsage); this.grid = [G, G / 2].map(n => this.mk(n));
    this.uG = { value: G }; this.lodC = { value: new THREE.Vector3() };
    this.mesh = new THREE.Mesh(this.grid[0], mat(VS, FS, { uniforms: { uG: this.uG, uLodC: this.lodC, uRoad: { value: ROADS.map(r => new THREE.Vector4(r.d, r.x, r.h + 8, 0)) } } })); this.mesh.frustumCulled = false; this.geo = this.grid[0]; this.mesh.renderOrder = 1; // 木や人の後に描くと、隠れる雪面を塗らずに済む
    this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.box = new THREE.Box3(); this.mm = new Map();
  }
  /** 軽い画質では格子を半分の細かさにする */
  setLow(l) { this.geo = this.mesh.geometry = this.grid[l ? 1 : 0]; this.uG.value = l ? G / 2 : G; U.uLow.value = l ? 1 : 0; }
  mk(G) {
    const g = new THREE.InstancedBufferGeometry(), v = [], ix = [];
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) v.push(i / G, 0, j / G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i, b = a + G + 1; (i + j) & 1 ? ix.push(a, b, a + 1, a + 1, b, b + 1) : ix.push(a, b, b + 1, a, b + 1, a + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.setAttribute('aNode', this.att); return g;
  }
  range(x, z, s) { // ノードの高さ範囲(キャッシュ)
    const k = x + ',' + z + ',' + s; let r = this.mm.get(k); if (r) return r; let a = 1e9, b = -1e9; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const h = height(x + s * i / 4, z + s * j / 4); if (h < a) a = h; if (h > b) b = h; }
    const p = (b - a) * .35 + 1; if (this.mm.size > 20000) this.mm.clear(); this.mm.set(k, r = [a - p, b + p]); return r;
  }
  update(cam, lodPos) {
    this.lodC.value.copy(lodPos || cam.position); const c = this.lodC.value; this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.n = 0;
    const top = S0 * 2 ** (LV - 1); const ox = Math.floor(c.x / top), oz = Math.floor(c.z / top);
    for (const i of [0, -1, 1]) for (const j of [0, -1, 1]) this.rec((ox + i) * top, (oz + j) * top, top);
    this.geo.instanceCount = this.n; this.att.clearUpdateRanges(); this.att.addUpdateRange(0, this.n * 4); this.att.needsUpdate = true;
  }
  rec(x, z, s) {
    const r = this.range(x, z, s); this.box.min.set(x, r[0], z); this.box.max.set(x + s, r[1], z + s); if (!this.fr.intersectsBox(this.box)) return;
    const c = this.lodC.value, dx = Math.max(x - c.x, c.x - x - s, 0), dz = Math.max(z - c.z, c.z - z - s, 0), d = Math.max(dx, dz);
    if (s > S0 && d < s * .5 * RK * 1.94 ) { const h = s / 2, a = c.x > x + h ? h : 0, b = c.z > z + h ? h : 0; this.rec(x + a, z + b, h); this.rec(x + h - a, z + b, h); this.rec(x + a, z + h - b, h); this.rec(x + h - a, z + h - b, h); return; /* 手前から描く */ }
    if (this.n < MAX) { this.buf.set([x, z, s, 0], this.n * 4); this.n++; }
  }
}
