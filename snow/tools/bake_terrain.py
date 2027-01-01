"""コース地形を事前計算して assets/ に書き出す。 python3 tools/bake_terrain.py
座標: x=横, d=下り方向の距離(ワールド z=-d), 高さは m。"""
import numpy as np, gzip, json, os
from numba import njit, prange
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
OUT=os.path.join(os.path.dirname(__file__),'..','assets')
rng=np.random.default_rng(7)
# ---------- ローカル地形 (2m) ----------
NX,ND,CELL=512,2048,2.0
X0,D0=-512.0,-196.0
# ---------- 遠景 (24m) ----------
FN,FC=1024,24.0
FX0,FD0=-FN*FC/2,-FN*FC/2+3000

def gnoise(x,y,seed):
    """格子の偏りが見えないよう、回転させた勾配ノイズを使う"""
    r=np.random.default_rng(seed);t=r.random()*6.283;c,s_=np.cos(t),np.sin(t);x,y=x*c-y*s_+r.random()*99,x*s_+y*c+r.random()*99
    g=r.random((256,256))*6.2831853
    xi=np.floor(x).astype(int);yi=np.floor(y).astype(int);fx=x-xi;fy=y-yi
    u=fx*fx*fx*(fx*(fx*6-15)+10);v=fy*fy*fy*(fy*(fy*6-15)+10)
    def q(i,j):
        an=g[(yi+j)%256,(xi+i)%256];return np.cos(an)*(fx-i)+np.sin(an)*(fy-j)
    a=q(0,0);b=q(1,0);c_=q(0,1);d=q(1,1)
    return (a+(b-a)*u+(c_-a)*v+(a-b-c_+d)*u*v)*1.55
def fbm(x,y,s,o=5,g=.5):
    r=0;a=1;f=1;t=0
    for i in range(o): r=r+a*gnoise(x*f,y*f,s+i);t+=a;a*=g;f*=2.03
    return r/t*1.3
def ridged(x,y,s,o=7,g=.5):
    r=0;a=1;f=1;t=0;w=1
    for i in range(o):
        n=1-np.sqrt(gnoise(x*f,y*f,s+i)**2+.0009);n=np.clip(n,0,1)**2.4
        r=r+a*n*w;w=np.clip(n*1.6,0,1);t+=a;a*=g;f*=2.07
    return r/t
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))

# ---------- コース定義 ----------
WATER_D0,WATER_D1=1800.,2006.
def cx(d):
    d=np.asarray(d,float);env=ss(60,420,d)
    m=60*np.sin(d/215.)+46*np.sin(d/131.+1.1)
    straight=1-ss(1600,1690,d)*(1-ss(2160,2330,d))
    a=env*m*straight
    base=ss(1500,1700,d)*(1-ss(2160,2400,d))*(-35)
    return (a+base)*(1-ss(3200,3440,d))
# (d, 傾斜角)
SL=[(-200,2),(-10,3),(22,14),(60,25),(330,27),(470,20),(560,24),(800,19),(1000,15),(1390,17),(1440,21),(1620,17),(1690,9),(1775,7),(1812,0),(2010,0),
    (2011,0),(2080,33),(2200,33),(2320,25),(2640,24),(2740,17),(3050,17),(3180,13),(3330,7),(3440,2.5),(3620,1),(3900,2)]
dd=np.arange(-200,3902,1.0)
sl=np.tan(np.radians(np.interp(dd,*zip(*SL))))
prof=2860-np.cumsum(sl)
# 湖のあと: 吐き出し口 → 崖
prof=prof+2.6*ss(2004,2022,dd)*(1-ss(2023.5,2026.5,dd)) - 17*ss(2023,2031,dd)
WATER_Y=float(np.interp(1900,dd,prof))
prof=prof-1.6*ss(1800,1840,dd)*(1-ss(1985,2006,dd))   # 湖底
H=lambda d:np.interp(d,dd,prof)
# コース半幅
WK=[(-200,40),(0,26),(60,60),(400,75),(700,55),(850,42),(1380,38),(1440,13),(1620,12),(1680,10),(1780,11),(1822,34),(1870,52),(2000,46),(2022,34),(2060,60),(2300,95),(2640,80),(2760,40),(3150,40),(3300,60),(3500,95),(3900,130)]
W=lambda d:np.interp(d,*zip(*WK))
# キッカー (d, u, 高さ, 半幅)
KICK=[(300,-10,2.0,10),(520,14,2.6,11),(760,-8,2.4,10),(1090,3,2.0,8),(1330,-6,2.3,9),(1556,0,2.2,9),(2390,-16,3.2,13),(2560,18,3.4,13),(2905,-5,2.8,10),(3130,5,3.4,11)]

def course(x,d):
    u=x-cx(d);w=W(d);a=np.abs(u);h=H(d)
    e=np.maximum(a-w,0)
    # 断面: 盛り上がりの強さ
    k=np.interp(d,[-200,0,60,250,700,850,1380,1440,1700,1800,1850,2000,2030,2100,2300,2700,2850,3300,3600],
                  [-.35,-.45,-.25,.22,.30,.22,.25,.95,1.35,1.5,.75,.6,.35,.12,.16,.22,.25,.18,.05])
    hm=np.interp(d,[-200,60,400,900,1380,1450,1640,1780,1850,2000,2060,2300,2700,3300,3700],[160,140,110,70,48,34,40,70,85,75,40,45,50,40,30])
    kk=k*e*(e/(e+14));h=h+hm*np.tanh(kk/hm)+.06*np.maximum(e-120,0)
    # コース内のゆるいバンク
    b=np.interp(d,[-200,60,300,1380,1440,1640,1700,1840,2060,2300,3300,3500],[0,0,.0011,.0014,.022,.026,.010,0,.0,.0009,.0010,0])
    h=h+b*np.minimum(a,w)**2+2*b*w*0
    in_=1-ss(.75,1.35,a/w)
    flat=1-ss(1760,1810,d)*(1-ss(2030,2060,d))
    start=ss(10,80,d)*(1-ss(3260,3380,d))
    # 起伏 (コース内は滑らか、外は荒い)
    roll=fbm(x/46,d/46,100,3)*1.5+fbm(x/19,d/19,140,2)*.45
    h=h+roll*flat*start*(.45+.55*(1-in_))
    out=np.clip(e/90,0,1)
    steep=np.interp(d,[-200,200,900,1350,1450,1800,2000,2100,2700,3300,3700],[.5,1,.55,.6,1.2,1.25,1.1,.7,.6,.25,.1])
    R=ridged(x/210,d/210,200,6)
    h=h+out*steep*(R-.38)*95+out*fbm(x/60,d/60,300,4)*9*steep
    for (kd,ku,kh,kw) in KICK:
        r=d-kd;v=np.abs(u-ku)
        # 14m かけて反り上がり、リップで落ちる
        ramp=np.where(r<0,np.clip((r+16)/16,0,1)**1.9,1-ss(0,4.5,r))
        h=h+kh*ramp*(1-ss(kw*.6,kw,v))
    return h

@njit(cache=True)
def erode(h,n,seed,cell,strength,mask):
    np.random.seed(seed);H,Wd=h.shape
    for i in range(n):
        x=np.random.random()*(Wd-3)+1;y=np.random.random()*(H-3)+1;dx=0.;dy=0.;v=1.;w=1.;s=0.
        for t in range(48):
            xi=int(x);yi=int(y);fx=x-xi;fy=y-yi
            a=h[yi,xi];b=h[yi,xi+1];c=h[yi+1,xi];d=h[yi+1,xi+1]
            gx=(b-a)*(1-fy)+(d-c)*fy;gy=(c-a)*(1-fx)+(d-b)*fx
            hh=a*(1-fx)*(1-fy)+b*fx*(1-fy)+c*(1-fx)*fy+d*fx*fy
            dx=dx*.15-gx*.85;dy=dy*.15-gy*.85;l=(dx*dx+dy*dy)**.5
            if l<1e-6: break
            dx/=l;dy/=l;x+=dx;y+=dy
            if x<1 or y<1 or x>=Wd-2 or y>=H-2: break
            xi2=int(x);yi2=int(y);f2=x-xi2;g2=y-yi2
            h2=h[yi2,xi2]*(1-f2)*(1-g2)+h[yi2,xi2+1]*f2*(1-g2)+h[yi2+1,xi2]*(1-f2)*g2+h[yi2+1,xi2+1]*f2*g2
            dh=h2-hh;cap=max(-dh/cell,.02)*v*w*4*cell*.25
            m=mask[yi,xi]
            if s>cap or dh>0:
                q=min(dh,s) if dh>0 else (s-cap)*.3
                s-=q;q*=m
                h[yi,xi]+=q*(1-fx)*(1-fy);h[yi,xi+1]+=q*fx*(1-fy);h[yi+1,xi]+=q*(1-fx)*fy;h[yi+1,xi+1]+=q*fx*fy
            else:
                q=min((cap-s)*.3*strength,-dh);s+=q;q*=m
                h[yi,xi]-=q*(1-fx)*(1-fy);h[yi,xi+1]-=q*fx*(1-fy);h[yi+1,xi]-=q*(1-fx)*fy;h[yi+1,xi+1]-=q*fx*fy
            v=min((v*v+max(-dh,0)/cell*4)**.5,4);w*=.98
@njit(cache=True)
def thermal(h,cell,tan_,it,mask):
    H,W=h.shape
    for k in range(it):
        for y in range(1,H-1):
            for x in range(1,W-1):
                for (a,b) in ((0,1),(1,0),(0,-1),(-1,0)):
                    df=h[y,x]-h[y+a,x+b]-tan_*cell
                    if df>0:
                        m=df*.18*mask[y,x];h[y,x]-=m;h[y+a,x+b]+=m

print('far…')
fx,fd=np.meshgrid(FX0+np.arange(FN)*FC,FD0+np.arange(FN)*FC)
wx=fx+fbm(fx/2600,fd/2600,500,3)*700;wd=fd+fbm(fx/2600,fd/2600,540,3)*700
mtn=ridged(wx/4300,wd/4300,600,8,.52)
far=950+mtn*2350+fbm(wx/6000,wd/6000,640,3)*380
# 太陽側(前方)に広い谷、その奥に峰
r=np.hypot(fx,(fd-3000))
valley=np.exp(-(((fd-5600)/1900)**2))*(1-ss(6000,9000,np.abs(fx)))
far=far*(1-.62*valley)+valley*.62*1050
far=far+ss(7800,10500,fd)*ridged(wx/3000,wd/3000,700,7)*700
dcl=np.clip(fd,-196,3890)
cf=course(fx,dcl)
cf=np.where(fd<-196,cf-(-196-fd)*.32,cf);cf=np.where(fd>3890,cf-(fd-3890)*.30,cf)
u=np.abs(fx-cx(dcl));dist=np.hypot(np.maximum(u-330,0),np.maximum(np.maximum(-196-fd,fd-3890),0))
blend=ss(0,1500,dist)
m_=np.clip(blend*1.3,0,1)
far=cf*(1-blend)+np.maximum(far,cf*.0)*blend
erode(far,900000,3,FC,1.1,m_);thermal(far,FC,1.15,6,m_)
far=np.maximum(far,900)
# 地図の端は雲海の下へ沈める(端で切れた台地に見せない)
_i=np.minimum(np.arange(FN),FN-1-np.arange(FN))*FC;_e=np.minimum.outer(_i,_i);far=900+(far-900)*ss(150,3000,_e+fbm(fx/1500,fd/1500,77,4)*900)

print('local…')
lx,ld=np.meshgrid(X0+np.arange(NX)*CELL,D0+np.arange(ND)*CELL)
loc=course(lx,ld)
ua=np.abs(lx-cx(ld));wm=W(ld)
em=ss(1.05,1.9,ua/wm)*(1-ss(1640,1700,ld)*(1-ss(1800,1830,ld))*(1-ss(40,70,ua)))
erode(loc,700000,5,CELL,1.0,em);thermal(loc,CELL,1.35,5,em)
bump=fbm(lx/9,ld/9,900,3)*1.1*ss(1.2,2.2,ua/wm);loc+=bump
farL=map_coordinates(far,[(ld-FD0)/FC,(lx-FX0)/FC],order=3,mode='nearest')
edge=np.minimum(np.minimum(lx-X0,X0+(NX-1)*CELL-lx),np.minimum(ld-D0,D0+(ND-1)*CELL-ld))
loc=farL+(loc-farL)*ss(8,120,edge)

# ---------- 太陽方向の地平角 (方位は固定) ----------
AZ=np.radians(-24)   # 進行方向(+d)から左へ24度
SX,SD=np.sin(AZ),np.cos(AZ)
@njit(parallel=True,cache=True)
def horizon(h,x0,d0,cell,far,fx0,fd0,fc,sx,sd,tmax,t0):
    H,W=h.shape;FH,FW=far.shape;out=np.zeros((H,W),np.float32)
    for y in prange(H):
        for x in range(W):
            p=h[y,x]+.3;best=-1.;t=t0;px=x0+x*cell;pd=d0+y*cell
            while t<tmax:
                qx=px+sx*t;qd=pd+sd*t;i=(qx-x0)/cell;j=(qd-d0)/cell
                if i>=0 and j>=0 and i<W-1 and j<H-1:
                    a=int(i);b=int(j);f=i-a;g=j-b
                    v=(h[b,a]*(1-f)+h[b,a+1]*f)*(1-g)+(h[b+1,a]*(1-f)+h[b+1,a+1]*f)*g
                else:
                    i=(qx-fx0)/fc;j=(qd-fd0)/fc
                    if i<0 or j<0 or i>=FW-1 or j>=FH-1: break
                    a=int(i);b=int(j);f=i-a;g=j-b
                    v=(far[b,a]*(1-f)+far[b,a+1]*f)*(1-g)+(far[b+1,a]*(1-f)+far[b+1,a+1]*f)*g
                k=(v-p)/t
                if k>best: best=k
                t*=1.035;t+=cell*.35
            out[y,x]=best
    return out
print('horizon…')
hzL=gaussian_filter(horizon(loc,X0,D0,CELL,far,FX0,FD0,FC,SX,SD,14000.,3.),.8)
hzF=horizon(far,FX0,FD0,FC,far,FX0,FD0,FC,SX,SD,16000.,20.)
def ao(h,cell,sc):
    r=np.zeros_like(h)
    for s in sc: r+=np.clip((gaussian_filter(h,s)-h)/(s*cell),0,1)
    return np.clip(1-r*1.1,.25,1)
aoL=ao(loc,CELL,(2,6,18));aoF=ao(far,FC,(1.5,4,10))
gy,gx=np.gradient(loc,CELL);slL=np.hypot(gx,gy)

# ---------- 木と岩 ----------
print('props…')
def samp(a,x,d): return map_coordinates(a,[[ (d-D0)/CELL],[(x-X0)/CELL]],order=1)[0]
def near_obst(x,d): 
    return any(abs((x-cx(d))-ku)<kw+7 and -34<d-kd<75 for kd,ku,kh,kw in KICK)
trees=[];grid={}
def ok(x,d,r):
    a,b=int(x//10),int(d//10)
    return all((x-p[0])**2+(d-p[1])**2>r*r for i in(-1,0,1) for j in(-1,0,1) for p in grid.get((a+i,b+j),()))
DENS_D=[-200,560,760,900,1380,1430,1650,1800,1850,2060,2350,2550,2750,3200,3420,3900]
DENS_IN=[0,0,.05,.42,.42,.0,0,0,0,0,0,.05,.05,.05,0,0]
DENS_OUT=[0,.05,.6,1,1,.7,.4,.25,.4,.25,.3,.7,1,1,.8,.8]
clump=lambda x,d:float(fbm(np.array([x/55]),np.array([d/55]),1200,3)[0])
cl=gaussian_filter(fbm(lx/55,ld/55,1200,3),1)
N=150000
px=rng.random(N)*1000-500;pd=rng.random(N)*4070-180;pr=rng.random(N);ps=rng.random(N)
cxp=cx(pd);wp=W(pd);sp=samp(slL,px,pd);cp=samp(cl,px,pd);hp=samp(loc,px,pd)
for i in range(N):
    x,d=px[i],pd[i];u=x-cxp[i];a=abs(u);t=a/wp[i]
    inside=t<1.0
    if inside:
        dens=np.interp(d,DENS_D,DENS_IN)
        # 林間の通り道(蛇行)は開けておく
        lane=min(abs(u-13*np.sin(d/38.)),abs(u+17*np.sin(d/47.+2)-4))
        dens*=.0 if lane<5.2 else .22+.5*ss(.4,1,t)
    else:
        dens=np.interp(d,DENS_D,DENS_OUT)*ss(1.0,1.25,t)*np.clip(.55+cp[i]*1.6,0,1)
        if a<wp[i]+3: dens=0
    if sp[i]>.95 or pr[i]>dens*.95: continue
    if hp[i]<WATER_Y+1 and 1780<d<2030: continue
    if inside and near_obst(x,d): continue
    if 1640<d<1840 and a<62: continue
    s=(.62+.75*ps[i]**1.4)*(1 if not inside else .9)
    if not ok(x,d,2.6+2.2*s): continue
    grid.setdefault((int(x//10),int(d//10)),[]).append((x,d));trees.append((x,hp[i],-d,s))
rocks=[]
for i in range(5200):
    x=rng.random()*900-450;d=rng.random()*3300+40;u=x-float(cx(d));t=abs(u)/float(W(d))
    if 1640<d<1830 and abs(u)<40: continue
    if t<.62: 
        if rng.random()>.035 or d>1380 and d<2100 or d>2700: continue
        if near_obst(x,d) or not ok(x,d,9): continue
        s=.9+rng.random()*1.3
    else:
        if float(samp(slL,np.array([x]),np.array([d]))[0])<.45 and rng.random()>.16: continue
        if rng.random()>.5: continue
        s=.8+rng.random()**2*5
        if t<1.15:s=min(s,2.2)
    if any((x-p[0])**2+(d+p[2])**2<(s*1.6+p[3])**2 for p in rocks[-400:]): continue
    grid.setdefault((int(x//10),int(d//10)),[]).append((x,d))
    rocks.append((x,float(samp(loc,np.array([x]),np.array([d]))[0]),-d,s))
print(len(trees),'trees',len(rocks),'rocks')

# ---------- 書き出し ----------
def w16(a,name,lo,hi):
    q=np.clip((a-lo)/(hi-lo)*65535+.5,0,65535).astype(np.uint16)
    dl=np.diff(q.astype(np.int32),axis=1,prepend=0).astype(np.uint16)
    b=(dl>>8).astype(np.uint8).tobytes()+(dl&255).astype(np.uint8).tobytes()
    open(f'{OUT}/{name}','wb').write(gzip.compress(b,9))
def w8(chs,name): open(f'{OUT}/{name}','wb').write(gzip.compress(np.stack([np.clip(c*255+.5,0,255).astype(np.uint8) for c in chs],0).tobytes(),9))
lo,hi=float(loc.min())-1,float(loc.max())+1;flo,fhi=float(far.min())-1,float(far.max())+1
w16(loc,'local.bin',lo,hi);w16(far,'far.bin',flo,fhi)
hz=lambda a:np.clip((a+.1)/.9,0,1)     # tan 0.. を 0..1 へ
corridor=1-ss(.55,1.15,ua/wm)
w8([hz(hzL),aoL,corridor],'localaux.bin');w8([hz(hzF),aoF],'faraux.bin')  # このあと pack_aux.py で webp にする
P=np.array(trees+rocks,np.float32);open(f'{OUT}/props.bin','wb').write(gzip.compress(P.tobytes(),9))
ds=np.arange(0,3700,10.)
meta=dict(nx=NX,nd=ND,cell=CELL,x0=X0,d0=D0,lo=lo,hi=hi,fn=FN,fc=FC,fx0=FX0,fd0=FD0,flo=flo,fhi=fhi,az=float(AZ),waterY=WATER_Y,
  trees=len(trees),rocks=len(rocks),cx=[round(float(v),2) for v in cx(ds)],w=[round(float(v),1) for v in W(ds)],kick=KICK,finish=3420,
  h=[round(float(v),1) for v in H(ds)])
json.dump(meta,open(f'{OUT}/world.json','w'),separators=(',',':'))
if os.environ.get('PREVIEW'):
    from PIL import Image
    def sh(h,c,z):
        gy,gx=np.gradient(h,c);n=1/np.sqrt(1+gx**2+gy**2);l=np.clip((-gx*-SX*-.7-gy*-SD*-.7+.35)*n,0,1);return l
    Image.fromarray((sh(loc,CELL,1)*255).astype(np.uint8)).save(os.environ['PREVIEW']+'/loc.png')
    Image.fromarray((sh(far,FC,1)*255).astype(np.uint8)).save(os.environ['PREVIEW']+'/far.png')
    c=lambda a:[round(float(np.interp(v,D0+np.arange(ND)*CELL,a[np.arange(ND),np.clip(((cx(D0+np.arange(ND)*CELL)-X0)/CELL).astype(int),0,NX-1)])),3) for v in(5,100,200,400,700,1000,1400,1700,1900,2100,2500,3000,3400)]
    print('horizon tan on course',c(hzL));print('height',c(loc),'water',WATER_Y)
