// 全マテリアル共通の光: 太陽(地平角+2段の影) + 空の環境光 + 雪面からの照り返し + 大気
import * as THREE from 'three';
export const U = {
  uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3(0, .1, -1) }, uSunCol: { value: new THREE.Color() }, uSunTan: { value: .1 },
  uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uMist: { value: 1 },
  uLow: { value: 0 }, tLoc: { value: null }, tFar: { value: null }, tAuxL: { value: null }, tAuxF: { value: null }, tNoise: { value: null }, tSnow: { value: null }, tRockD: { value: null }, tRockN: { value: null }, tTrail: { value: null }, tBranch: { value: null }, tMat: { value: null },
  uL: { value: new THREE.Vector4() }, uF: { value: new THREE.Vector4() }, uWater: { value: 0 },
  tSh0: { value: null }, tSh1: { value: null }, tShR0: { value: null }, uSM0: { value: new THREE.Matrix4() }, uSM1: { value: new THREE.Matrix4() }, uShSize: { value: new THREE.Vector4(1, 1, 1, 1) },
  uCaveCx: { value: new Float32Array(17) }, uHoles: { value: [] }, uFogIn: { value: 0 }, uRider: { value: new THREE.Vector3() }, uClipY: { value: -1e5 }, uTrailC: { value: new THREE.Vector4(0, 0, 48, 0) }, tCx: { value: null }, tGr: { value: null }, uRut: { value: 0 }, uWk: { value: new THREE.Vector3(0, -1, 0) },
};
export const COMMON = /* glsl */`
precision highp float; precision highp sampler2D; precision highp sampler2DShadow; precision highp sampler2DArray;
uniform sampler2DArray tMat;
uniform float uTime,uSunTan,uWater,uFogIn,uMist,uClipY; uniform vec3 uCam,uSunDir,uSunCol,uZen,uHor,uGlow,uRider;
uniform int uLow; // 1 = 軽い画質。読み出しの回数だけを減らす
uniform sampler2D tLoc,tFar,tAuxL,tAuxF,tNoise; uniform vec4 uL,uF; // x0,d0,cell
uniform float uCaveCx[17]; uniform vec4 uHoles[3];
const float PI=3.14159265;
float sat(float x){return clamp(x,0.,1.);} vec3 sat(vec3 x){return clamp(x,0.,1.);}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 hash32(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec4 bw(float f){float a=1.-f;return vec4(a*a*a,3.*f*f*f-6.*f*f+4.,3.*a*a*a-6.*a*a+4.,f*f*f)/6.;}
vec4 dw(float f){float a=1.-f;return vec4(-a*a,3.*f*f-4.*f,-3.*a*a+4.*a,f*f)*.5;}
float bic(sampler2D t,vec2 p){vec2 s=vec2(textureSize(t,0));p=clamp(p,vec2(1.),s-3.001);ivec2 i=ivec2(p);vec2 f=p-vec2(i);vec4 x=bw(f.x),y=bw(f.y);float r=0.;
 for(int b=0;b<4;b++)r+=y[b]*dot(x,vec4(texelFetch(t,i+ivec2(-1,b-1),0).r,texelFetch(t,i+ivec2(0,b-1),0).r,texelFetch(t,i+ivec2(1,b-1),0).r,texelFetch(t,i+ivec2(2,b-1),0).r));return r;}
vec3 bicD(sampler2D t,vec2 p){vec2 s=vec2(textureSize(t,0));p=clamp(p,vec2(1.),s-3.001);ivec2 i=ivec2(p);vec2 f=p-vec2(i);vec4 x=bw(f.x),y=bw(f.y),dx=dw(f.x),dy=dw(f.y);vec3 r=vec3(0);
 for(int b=0;b<4;b++){vec4 v=vec4(texelFetch(t,i+ivec2(-1,b-1),0).r,texelFetch(t,i+ivec2(0,b-1),0).r,texelFetch(t,i+ivec2(1,b-1),0).r,texelFetch(t,i+ivec2(2,b-1),0).r);float a=dot(x,v);r+=vec3(y[b]*a,y[b]*dot(dx,v),dy[b]*a);}return r;}
vec2 locP(vec2 xz){return (vec2(xz.x,-xz.y)-uL.xy)/uL.z;} vec2 farP(vec2 xz){return (vec2(xz.x,-xz.y)-uF.xy)/uF.z;}
bool inLoc(vec2 p){vec2 s=vec2(textureSize(tLoc,0));return p.x>2.&&p.y>2.&&p.x<s.x-4.&&p.y<s.y-4.;}
float terrainH(vec2 xz){vec2 p=locP(xz);return inLoc(p)?bic(tLoc,p):bic(tFar,farP(xz));}
// r: 地平角(tan), g: 空の見え具合, b: コース
vec3 auxAt(vec2 xz){vec2 p=locP(xz);if(inLoc(p)){vec3 a=texture2D(tAuxL,(p+.5)/vec2(textureSize(tAuxL,0))).rgb;return vec3(a.r*.9-.1,a.g,a.b);}
 vec2 a=texture2D(tAuxF,(farP(xz)+.5)/vec2(textureSize(tAuxF,0))).rg;return vec3(a.r*.9-.1,a.g,0.);}
float caveIn(vec3 P){float d=-P.z;if(d<1474.||d>1642.)return 0.;float i=clamp((d-1480.)/10.,0.,15.99);int k=int(i);float c=mix(uCaveCx[k],uCaveCx[k+1],fract(i));
 return smoothstep(1474.,1498.,d)*smoothstep(1642.,1618.,d)*smoothstep(18.,13.,abs(P.x-c));}
float hg(float c,float g){float k=1.+g*g-2.*g*c;return (1.-g*g)/(4.*PI*k*sqrt(k));}
vec3 skyBase(vec3 d){float y=max(d.y,0.),s=sat(dot(d,uSunDir));float az=sat(dot(normalize(d.xz+1e-5),normalize(uSunDir.xz)));
 vec3 c=mix(uHor,uZen,1.-exp(-y*4.2));c=mix(c,uGlow,exp(-y*6.5)*(.16+.84*az*az)*.85);c+=uSunCol*(.055*pow(s,10.)+.10*pow(s,90.)+.3*pow(s,900.));
 return c;}
vec3 skyFull(vec3 d){vec3 c=skyBase(d);if(d.y>.012){float s=sat(dot(d,uSunDir));vec2 p=d.xz/(d.y+.10);
  float w=texture2D(tNoise,p*.035+uTime*.0004).g-.5;float a=texture2D(tNoise,p*vec2(.055,.021)+w*.16+uTime*.0006).g;float b=texture2D(tNoise,p*vec2(.21,.075)+w*.35).g;
  float cl=smoothstep(.47,.88,a*.72+b*.36)*smoothstep(.012,.14,d.y);
  float a2=texture2D(tNoise,p*.017+.37).r;cl*=smoothstep(.32,.62,a2);
  vec3 lit=mix(uHor*1.05+uGlow*.25,uSunCol*(.16+.55*pow(s,6.)+.9*pow(s,40.)),.62);c=mix(c,lit,cl*.78);}
 return c;}
// 空からの光: 上は青、太陽側の低い空は暖色
vec3 skyAmb(vec3 n){float u=n.y*.5+.5;vec3 c=mix(uHor*.42,uZen*1.05+uHor*.42,u*u);float a=sat(dot(normalize(n+vec3(0.,.25,0.)),normalize(vec3(uSunDir.x,.18,uSunDir.z)))*.5+.5);return c*1.12+uGlow*.30*a*a*a;}
// 雪面の照り返し(バウンスライト): 日向なら金色、日陰なら空の青
vec3 bounce(vec3 n,float sun,float open){float d=sat(.5-.5*n.y);float gl=sat(uSunDir.y+.28);return d*.86*(uSunCol*sun*gl*.62+(uZen+uHor)*.40*open);}
vec3 aerial(vec3 col,vec3 P){vec3 v=P-uCam;float L=length(v);vec3 d=v/max(L,1e-3);float dy=abs(d.y)<1e-4?1e-4:d.y;
 float h0=exp(-(uCam.y-1300.)/1500.);float od=h0*L*(1.-exp(-clamp(dy*L/1500.,-20.,20.)))/(dy*L/1500.);
 vec3 ext=exp(-od*vec3(.55,.80,1.25)*8.2e-5);
 float s=dot(d,uSunDir);vec3 sc=mix(uHor*.75+uZen*.2,uGlow*.95,.35+.65*pow(sat(s*.5+.5),4.))+uSunCol*.05*pow(sat(s),10.);
 col=col*ext+sc*(1.-ext);
 // 谷を埋める雲海
 float base=1330.+(texture2D(tNoise,P.xz*.00011+uTime*.0002).g-.5)*330.+(texture2D(tNoise,P.xz*.0006).g-.5)*90.;float k=1./62.;float a=clamp((uCam.y-base)*k,-3.,60.),b=clamp((P.y-base)*k,-6.,60.);
 float fo=abs(b-a)<1e-3?exp(-a)*L:L*(exp(-b)-exp(-a))/(a-b);float T=exp(-max(fo,0.)*.0019);
 vec3 cl=mix(uHor*.62+uZen*.35,uSunCol*.30+uGlow*.45,.38+.5*pow(sat(s*.5+.5),3.))*(.82+.55*(texture2D(tNoise,P.xz*.0004+.3).g-.2));
 return mix(cl,col,T);}
`;
export const SHADOW = /* glsl */`
uniform sampler2DShadow tSh0,tSh1; uniform sampler2D tShR0; uniform mat4 uSM0,uSM1; uniform vec4 uShSize; // x:1/res y:幅0 z:幅1 w:奥行
vec2 vogel(int i,int n,float a){float r=sqrt((float(i)+.5)/float(n)),t=float(i)*2.39996+a;return r*vec2(cos(t),sin(t));}
float cascade(vec3 P,vec3 N,vec2 fc){float a=ign(fc)*6.2832;
 vec4 q=uSM0*vec4(P+N*.025,1.);vec3 s=q.xyz;vec2 e=abs(s.xy-.5);float m=max(e.x,e.y);float r0=1.;
 if(m<.485&&s.z<1.){
  float b=0.,n=0.;int nb=uLow>0?6:12,ns=uLow>0?min(SH_TAPS,9):SH_TAPS;for(int i=0;i<nb;i++){float z=texture2D(tShR0,s.xy+vogel(i,nb,a)*.008).r;if(z<s.z-.0006){b+=z;n+=1.;}}
  if(n>0.){float pen=clamp((s.z-b/n)*uShSize.w*.045/uShSize.y,1.5*uShSize.x,.012);r0=0.;for(int i=0;i<ns;i++)r0+=texture(tSh0,vec3(s.xy+vogel(i,ns,a)*pen,s.z-.0005));r0/=float(ns);r0=mix(1.,r0,sat(n*12./float(nb)/3.));}
  if(m<.42)return r0;}
 q=uSM1*vec4(P+N*.22,1.);vec3 t=q.xyz;vec2 g=abs(t.xy-.5);float m1=max(g.x,g.y);float r1=1.;
 if(m1<.49&&t.z<1.){r1=0.;int nf=uLow>0?4:8;for(int i=0;i<nf;i++)r1+=texture(tSh1,vec3(t.xy+vogel(i,nf,a)*uShSize.x*2.1,t.z-.0011));r1/=float(nf);r1=mix(r1,1.,smoothstep(.40,.49,m1));}
 return m<.485?mix(r0,r1,smoothstep(.42,.485,m)):r1;}
float sunVis(vec3 P,vec3 N,vec3 aux,vec2 fc){float h=smoothstep(-.012,.022,uSunTan-aux.r);return h<.01?0.:h*cascade(P,N,fc);}
`;
export const LIGHT = /* glsl */`
// 写真から作った質感の配列 (rgb 色, a 高さ)。0 樹皮 1 板 2 落ち葉の地面 3 舗装 4 地衣類の岩
vec4 tx(vec2 u,float l){return texture(tMat,vec3(u,l));}
// 高さ h(m) から凹凸をつける。余分な読み出しは要らない
vec3 bumpN(vec3 N,vec3 P,float h){vec3 a=dFdx(P),b=dFdy(P),r=cross(b,N),q=cross(N,a);float d=dot(a,r);vec3 g=sign(d)*(dFdx(h)*r+dFdy(h)*q);return normalize(abs(d)*N-g+1e-9*N);}
float ggx(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
float smithV(float nv,float nl,float a){float k=a*.5;return .25/((nv*(1.-k)+k)*(nl*(1.-k)+k));}
struct Surf{vec3 P,N,V,alb;float rough,metal,ao,sss,coat,sheen;vec3 sssCol;};
// 物体用 PBR。照り返しと簡易の表面下散乱つき
vec3 shadeObj(Surf s,float sun,vec3 aux){
 float cave=caveIn(s.P);float nl=dot(s.N,uSunDir),nv=max(dot(s.N,s.V),1e-3);vec3 H=normalize(s.V+uSunDir);float nh=sat(dot(s.N,H)),vh=sat(dot(s.V,H));
 vec3 F0=mix(vec3(.04),s.alb,s.metal);vec3 F=F0+(1.-F0)*pow(1.-vh,5.);float a=s.rough*s.rough;
 vec3 dif=s.alb*(1.-s.metal)/PI;vec3 c=vec3(0.);
 vec3 wrap=sat((nl+s.sssCol*s.sss)/(1.+s.sssCol*s.sss));c+=uSunCol*sun*PI*dif*mix(vec3(sat(nl)),wrap,step(.001,s.sss));
 c+=uSunCol*sun*sat(nl)*ggx(nh,max(a,.02))*smithV(nv,sat(nl),a)*F;
 c+=uSunCol*sun*s.sss*s.alb*s.sssCol*.35*pow(sat(dot(s.V,-normalize(uSunDir+s.N*.35))),3.);
 c+=s.sheen*s.alb*pow(1.-nv,3.)*(skyAmb(s.N)*.6+uSunCol*sun*.25);
 float open=mix(1.,.16,cave)*aux.g;vec3 amb=skyAmb(s.N)*open+bounce(s.N,sun,open)+cave*vec3(.05,.17,.27)*.55;
 c+=s.alb*(1.-s.metal)*amb*s.ao;
 vec3 R=reflect(-s.V,s.N);vec3 env=R.y>0.?skyBase(R):bounce(R,max(sun,.0),open)*1.4+skyAmb(R)*.3;env=mix(mix(skyAmb(R)+bounce(R,sun,open),env,1.-s.rough),vec3(.05,.17,.27)*.7,cave*.85);
 vec3 Fr=F0+(max(vec3(1.-s.rough),F0)-F0)*pow(1.-nv,5.);c+=env*Fr*s.ao*(1.-s.rough*.6);
 if(s.coat>0.){float fc=.04+.96*pow(1.-nv,5.);c+=s.coat*(uSunCol*sun*sat(nl)*ggx(nh,.02)*.25*.08+(R.y>0.?skyFull(R):bounce(R,sun,open))*fc);}
 return c;}
vec3 finish(vec3 c,vec3 P){return uFogIn>.5?aerial(c,P):c;}
`;
// Material factory: 共通 uniform は全部同じ参照を共有する
export function mat(vs, fs, o = {}) {
  const { uniforms = {}, ...r } = o;
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...uniforms }, vertexShader: COMMON + vs, fragmentShader: '#ifndef SH_TAPS\n#define SH_TAPS 12\n#endif\n' + COMMON + SHADOW + LIGHT + fs, ...r });
}
export const depthMat = (vs, fs = 'void main(){}', o = {}) => { const { uniforms = {}, ...r } = o; return new THREE.ShaderMaterial({ uniforms: { ...U, ...uniforms }, vertexShader: COMMON + vs, fragmentShader: COMMON + fs, ...r }); };
