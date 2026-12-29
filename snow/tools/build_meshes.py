"""Blender (pip install bpy) でゲーム用メッシュを作る。 python3 tools/build_meshes.py <素材フォルダ> <part>
part: rider gear rocks tree cave lodge crowd"""
import bpy,bmesh,sys,json,gzip,os,math,numpy as np
from mathutils import Vector,noise
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets');SRC,PART=sys.argv[1:3]
rng=np.random.default_rng(11)
def reset():bpy.ops.wm.read_factory_settings(use_empty=True)
def smooth_normals(P,I):
    fn=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]);k=np.round(P*2000).astype(np.int64);_,inv=np.unique(k,axis=0,return_inverse=True);inv=inv.ravel()
    A=np.zeros((inv.max()+1,3))
    for c in range(3):np.add.at(A,inv[I[:,c]],fn)
    n=A[inv];l=np.linalg.norm(n,axis=1,keepdims=True);return np.where(l<1e-12,[[0.,1.,0.]],n/np.maximum(l,1e-12))
def write(name,parts,extra={}):
    blob=b'';meta={'parts':[],**extra}
    for pn,a in parts:
        d={'name':pn}
        for k,v in a.items():
            while len(blob)%4:blob+=b'\0'
            v={'pos':np.float32,'nor':None,'uv':np.float32,'col':np.uint8,'joint':np.uint8,'weight':np.uint8,'idx':np.uint32,'mat':np.uint8}[k] and v.astype({'pos':np.float32,'uv':np.float32,'col':np.uint8,'joint':np.uint8,'weight':np.uint8,'idx':np.uint32,'mat':np.uint8}[k]) if k!='nor' else np.clip(v*32767,-32767,32767).astype(np.int16)
            d[k]=[len(blob),int(v.size)];blob+=v.tobytes()
        meta['parts'].append(d);print(name,pn,'verts',len(a['pos']),'tris',a['idx'].size//3)
    json.dump(meta,open(f'{OUT}/{name}.json','w'),separators=(',',':'));open(f'{OUT}/{name}.bin','wb').write(gzip.compress(blob,9))
def from_obj(ob,col=None,weights=0):
    """評価済みメッシュ → 頂点を統合した配列"""
    dg=bpy.context.evaluated_depsgraph_get();ev=ob.evaluated_get(dg);m=ev.to_mesh();m.calc_loop_triangles()
    nl=len(m.loops);vi=np.empty(nl,np.int32);m.loops.foreach_get('vertex_index',vi)
    co=np.empty(len(m.vertices)*3,np.float32);m.vertices.foreach_get('co',co);co=co.reshape(-1,3)
    nr=np.empty(nl*3,np.float32);m.corner_normals.foreach_get('vector',nr);nr=nr.reshape(-1,3)
    uv=np.zeros((nl,2),np.float32)
    if m.uv_layers.active:
        t=np.empty(nl*2,np.float32);m.uv_layers.active.data.foreach_get('uv',t);uv=t.reshape(-1,2)
    mi=np.empty(len(m.polygons),np.int32);m.polygons.foreach_get('material_index',mi)
    lp=np.zeros(nl,np.int32)
    for p in m.polygons:lp[p.loop_start:p.loop_start+p.loop_total]=mi[p.index]
    tri=np.empty(len(m.loop_triangles)*3,np.int32);m.loop_triangles.foreach_get('loops',tri)
    key=np.concatenate([vi[:,None],np.round(nr*200),np.round(uv*4096),lp[:,None]],1).astype(np.int64)
    _,f,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
    r=dict(pos=co[vi[f]],nor=nr[f],uv=uv[f],mat=lp[f],idx=inv[tri])
    if weights:
        W=np.zeros((len(m.vertices),weights),np.float32)
        for v in m.vertices:
            for g in v.groups:W[v.index,g.group]=g.weight
        W=W[vi[f]];o=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,o,1);w/=np.maximum(w.sum(1,keepdims=True),1e-6)
        r.update(joint=o,weight=w*255+.5)
    ev.to_mesh_clear();return r
def newobj(name,v,f):
    me=bpy.data.meshes.new(name);me.from_pydata([tuple(map(float,p)) for p in v],[],[tuple(map(int,q)) for q in f]);me.update();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
    me.shade_smooth();return o
def yup(a):  # blender z-up → y-up
    p=a.copy();p[:,1],p[:,2]=a[:,2],-a[:,1];return p

if PART=='rider':
    reset();J=json.load(open(OUT+'/rider.json'));B=gzip.decompress(open(OUT+'/rider.bin','rb').read());parts=[]
    G=lambda p,k,t,n:np.frombuffer(B,t,p[k][1],p[k][0]).reshape(-1,n)
    for p in J['parts']:
        P,N,U,Jn,W,I,M=G(p,'pos',np.float32,3),G(p,'nor',np.int16,3)/32767,G(p,'uv',np.float32,2),G(p,'joint',np.uint8,4),G(p,'weight',np.uint8,4)/255,G(p,'idx',np.uint32,3),G(p,'mat',np.uint8,1)
        if p['name']=='misc':parts.append(('misc',dict(pos=P,nor=N,uv=U,joint=Jn,weight=(W*255+.5),mat=M.ravel(),idx=I.ravel())));continue
        _,f,inv=np.unique(np.round(P*5000).astype(int),axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
        F=inv[I];keep=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2]);F=F[keep];I2=I[keep]
        o=newobj(p['name'],P[f],F);me=o.data;ul=me.uv_layers.new(name='uv')
        # from_pydata の面順はそのまま
        for q in me.polygons:
            vs=[me.loops[l].vertex_index for l in q.loop_indices]
            for l,v in zip(q.loop_indices,vs):ul.data[l].uv=tuple(map(float,U[I2[q.index][list(F[q.index]).index(v)]]))
        for b in J['bones']:o.vertex_groups.new(name=b)
        for k,vi in enumerate(f):
            for c in range(4):
                if W[vi,c]>0:o.vertex_groups[int(Jn[vi,c])].add([k],float(W[vi,c]),'REPLACE')
        bm=bmesh.new();bm.from_mesh(me);bmesh.ops.join_triangles(bm,faces=bm.faces,angle_face_threshold=.6,angle_shape_threshold=.8,cmp_uvs=True);bm.to_mesh(me);bm.free();me.shade_smooth()
        m=o.modifiers.new('s','SUBSURF');m.levels=2;m.subdivision_type='CATMULL_CLARK'
        a=from_obj(o,weights=len(J['bones']));a['mat'][:]=J['mats'].index(p['name']);parts.append((p['name'],a))
    write('body',parts,dict(bones=J['bones'],joints=J['joints'],mats=J['mats']))

if PART=='gear':
    # スキー(滑走方向 +z, 上 +y) とスノーボード、ストック
    def plank(L,wt,wm,wl,th,rise_t,rise_l,rt,rl,n=44,m=9):
        V=[];F=[]
        for i in range(n+1):
            t=i/n;z=(t-.5)*L;a=abs(t-.5)*2
            w=(wm+((wt if t>.5 else wl)-wm)*min(a/.82,1)**2)/2
            e=(1-a)*L/2;r=.11 if wm<.2 else .15
            if e<r:w*=math.sqrt(max(1-(1-e/r)**2,.0))*.98+.02
            y=0
            if t>.5 and (1-t)*L<rt:y=rise_t*(1-(1-t)*L/rt)**2
            if t<.5 and t*L<rl:y=rise_l*(1-t*L/rl)**2
            y+=.004*(1-a*a)
            k=th*(1-.55*a*a)
            for j in range(m):
                s=(j/(m-1)-.5)*2;V.append((s*w,-z,y+k*(1-.10*abs(s)**6)))
            for j in range(m):
                s=((m-1-j)/(m-1)-.5)*2;V.append((s*w,-z,y))
        c=2*m
        for i in range(n):
            for j in range(c):F.append((i*c+j,i*c+(j+1)%c,(i+1)*c+(j+1)%c,(i+1)*c+j))
        F.append(list(range(c)));F.append(list(range(n*c+c-1,n*c-1,-1)))
        me=bpy.data.meshes.new('p');me.from_pydata(V,[],F);o=bpy.data.objects.new('p',me);bpy.context.collection.objects.link(o)
        bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free();me.shade_smooth()
        me.set_sharp_from_angle(angle=.7);return o
    def box(c,s,b=.008,rot=0):
        bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.scale=s;o.rotation_euler=(rot,0,0);o.location=c;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        m=o.modifiers.new('b','BEVEL');m.width=min(b,min(s)*.45);m.segments=3;bpy.ops.object.shade_smooth();return o
    def cyl(a,b_,r1,r2,seg=12):
        a,b_=Vector(a),Vector(b_);d=b_-a;bpy.ops.mesh.primitive_cone_add(vertices=seg,radius1=r1,radius2=r2,depth=d.length);o=bpy.context.object;o.rotation_euler=d.to_track_quat('Z','Y').to_euler();o.location=(a+b_)/2;bpy.ops.object.shade_smooth();o.data.set_sharp_from_angle(angle=.9);return o
    def collect(items):
        A=[]
        for o,mat in items:
            a=from_obj(o);M=np.array(o.matrix_world);a['pos']=(a['pos']@M[:3,:3].T+M[:3,3]);R=M[:3,:3]/np.linalg.norm(M[:3,:3],axis=0);a['nor']=a['nor']@R.T;a['mat'][:]=mat
            a['pos']=yup(a['pos']);a['nor']=yup(a['nor']);A.append(a)
        off=0;r={k:[] for k in('pos','nor','uv','mat','idx')}
        for a in A:
            for k in('pos','nor','uv','mat'):r[k].append(a[k])
            r['idx'].append(a['idx']+off);off+=len(a['pos'])
        return {k:np.concatenate(v) for k,v in r.items()}
    # mat: 0 トップシート 1 黒プラ 2 金属 3 差し色 4 ゴム
    reset();sk=[(plank(1.80,.132,.104,.122,.020,.085,.03,.36,.18),0)]
    sk+=[(box((0,.02,.030),(.07,.40,.018)),1),(box((0,-.165,.052),(.075,.10,.05)),1),(box((0,-.205,.075),(.05,.06,.045),rot=-.4),3),(box((0,.17,.058),(.078,.11,.055)),1),(box((0,.225,.105),(.045,.05,.10),rot=-.45),1),(box((0,.255,.16),(.035,.022,.07),rot=-.8),3)]
    for s in(-1,1):sk.append((box((s*.034,.0,.043),(.006,.30,.012),.002),2))
    ski=collect(sk)
    reset();bd=[(plank(1.58,.305,.252,.305,.017,.10,.10,.24,.24,n=56,m=13),0)]
    for z in(-.26,.26):
        bd+=[(box((0,z,.028),(.24,.13,.018)),1),(box((.118,z,.115),(.020,.12,.19),rot=0),3),(box((0,z-.068,.05),(.22,.012,.045),.004),1),(box((0,z+.068,.05),(.22,.012,.045),.004),1)]
        for x,h in((-.075,.105),(.03,.165)):
            bpy.ops.mesh.primitive_torus_add(major_radius=.070,minor_radius=.013,major_segments=20,minor_segments=6);o=bpy.context.object;o.scale=(1,1,1.8);o.rotation_euler=(0,math.pi/2,0);o.rotation_euler[0]=0;o.location=(x,z,h-.03);bpy.ops.object.shade_smooth();bd.append((o,1))
    board=collect(bd)
    reset();pl=[(cyl((0,0,.02),(0,0,-.42),.008,.0075),1),(cyl((0,0,-.42),(0,0,-1.10),.0075,.005),2),(cyl((0,0,.10),(0,0,-.05),.016,.013),4),(cyl((0,0,.125),(0,0,.10),.012,.019),4),(cyl((0,0,-1.035),(0,0,-1.05),.045,.040,18),1),(cyl((0,0,-1.10),(0,0,-1.14),.005,.001),2)]
    pole=collect(pl)
    write('gear',[('ski',ski),('board',board),('pole',pole)])

if PART=='rocks':
    parts=[]
    for nm,d in(('rock_07','rock07'),('boulder','boulder')):
        for lod,target in((0,1500),(1,260)):
            reset();bpy.ops.import_scene.gltf(filepath=f'{SRC}/ph/{d}/m.gltf');obs=[o for o in bpy.context.scene.objects if o.type=='MESH'];o=obs[0]
            bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
            n=sum(len(p.vertices)-2 for p in o.data.polygons);m=o.modifiers.new('d','DECIMATE');m.ratio=min(1,target/n)
            a=from_obj(o);p=yup(a['pos']);a['nor']=yup(a['nor']);c=(p.min(0)+p.max(0))/2;c[1]=p.min(0)[1];s=2/(max(np.ptp(p[:,0]),np.ptp(p[:,2])));a['pos']=(p-c)*s;a.pop('mat');parts.append((f'{nm}_{lod}',a))
    write('rocks',parts)

if PART=='tree':
    # 針葉樹: 枝カード + 雪の塊 + 幹。col = (種別/雪, AO, 風の揺れ, 乱数)
    def tree(seed,n,cards,snowseg,H=9.0):
        r=np.random.default_rng(seed);V=[];N=[];U=[];C=[];I=[]
        def add(v,nn,u,c,f):
            o=len(V);V.extend(v);N.extend(nn);U.extend(u);C.extend(c);I.extend([o+x for q in f for x in q])
        seg=8 if n>40 else 5;hs=[0,.06,.35,.7,1.0];v=[];nn=[];u=[];c=[];f=[]
        for i,h in enumerate(hs):
            rad=.17*(1-h)**.8+.012+(.07 if i==0 else 0)
            for k in range(seg+1):
                a=k/seg*2*math.pi;v.append((math.cos(a)*rad,h*H*.985-(.5 if i==0 else 0),math.sin(a)*rad));nn.append((math.cos(a),.05,math.sin(a)));u.append((k/seg*1.2,h*7));c.append((0,120,int(20*h),128))
        for i in range(len(hs)-1):
            for k in range(seg):a=i*(seg+1)+k;b=a+seg+1;f+=[(a,b,a+1),(a+1,b,b+1)]
        add(v,nn,u,c,f)
        ga=2.399963
        for i in range(n):
            t=(i+.5)/n;h=.07+.925*t**.88;y=h*H;L=(1.95*(1-h)**.86+.16)*(.80+.4*r.random());a=i*ga+r.normal(0,.25)
            up=.30*(h**1.4)-.12-.30*(1-h)+r.normal(0,.06);dr=np.array([math.cos(a),0,math.sin(a)]);sd=np.array([-math.sin(a),0,math.cos(a)]);rnd=int(r.random()*255)
            wd=L*(.50 if n>40 else .85)*(.9+.3*r.random());droop=.22+.25*(1-h)
            def pt(s,q,off=0,tw=0):
                p=dr*(s*L+.03)+np.array([0,y+up*s*L-droop*L*s*s*.55+off,0])+sd*q;return p
            K=3 if n>40 else 2
            for cd in range(cards):
                tw=(-.42,.42,1.2)[cd] if cards>1 else 0.0
                v=[];nn=[];u=[];c=[];f=[]
                for k in range(K+1):
                    s=k/K
                    for e in(-1,1):
                        p=pt(s,e*wd*math.cos(tw)*.5,e*wd*.5*math.sin(tw)-.12*wd*abs(math.cos(tw)));v.append(p)
                        q=np.array([dr[0]*.55+sd[0]*e*.35,.62,dr[2]*.55+sd[2]*e*.35]);nn.append(q/np.linalg.norm(q))
                        u.append(((i%2)*.5+(e*.5+.5)*.5,1-s));ao=.30+.70*min(1,(s*.75+.25)*(.55+.6*h));c.append((90,int(255*min(ao,1)),int(40+160*s*(.4+.6*h)),rnd))
                for k in range(K):a_=k*2;f+=[(a_,a_+1,a_+2),(a_+1,a_+3,a_+2)]
                add(v,nn,u,c,f)
            if snowseg:
                # 枝に積もった雪: 断面が半円の塊
                v=[];nn=[];u=[];c=[];f=[];m=5 if snowseg>2 else 3;s0,s1=.16+.1*r.random(),.80+.12*r.random();sw=.30*wd*(.75+.5*r.random())
                for k in range(snowseg+1):
                    s=s0+(s1-s0)*k/snowseg;env=math.sin(math.pi*(.08+.84*k/snowseg))**.6*(.8+.4*r.random())
                    for j in range(m):
                        q=(j/(m-1)-.5)*2;p=pt(s,q*sw*env,.10*env*L**.5*(1-q*q)*1.0-.035-.05*abs(q)**2);v.append(p);z=sd*q*.8+np.array([0,1-.45*abs(q),0])+dr*.25*(k/snowseg-.4);nn.append(z/np.linalg.norm(z));u.append((s*2,q));c.append((255,int(255*(.72+.28*h)),int(40+160*s*(.4+.6*h)),rnd))
                for k in range(snowseg):
                    for j in range(m-1):a_=k*m+j;b=a_+m;f+=[(a_,a_+1,b),(a_+1,b+1,b)]
                add(v,nn,u,c,f)
        # 雪帽子
        return dict(pos=np.array(V),nor=np.array(N),uv=np.array(U),col=np.array(C),idx=np.array(I))
    write('trees',[('a0',tree(1,84,2,4)),('a1',tree(1,34,1,2)),('b0',tree(5,72,2,4,7.6)),('b1',tree(5,30,1,2,7.6))])

if PART=='cave':
    W=json.load(open(OUT+'/world.json'));dd=np.arange(len(W['cx']))*10.;cx=lambda d:float(np.interp(d,dd,W['cx']));hh=lambda d:float(np.interp(d,dd,W['h']))
    D0,D1=1650,1806;nd=104;na=56;wy=W['waterY'];rows=[];sh=[]
    fl=lambda d:max(hh(d),wy-1.2)
    # 天井の割れ目(光が差す穴)
    holes=[(1684,.44,7,.20),(1724,.60,9,.17),(1764,.42,8,.22)]
    V=[];U=[];C=[];F=[]
    def fb(p,s):return noise.fractal(Vector((p[0]*s,p[1]*s,p[2]*s)),1.0,2.0,4)
    for i in range(nd+1):
        d=D0+(D1-D0)*i/nd;R=12.5+2.2*math.sin(d*.052)+1.5*math.sin(d*.11+2)+ (3.5*max(0,1-(d-D0)/14)**2)+(9*max(0,1-(D1-d)/26)**2);Hh=R*.98
        for k in range(na+1):
            a=math.pi*(k/na*1.16-.08);x=math.cos(a)*R;y=math.sin(a)*Hh*(1.05-.12*math.cos(2*a))
            n=fb((x,y,d),.13)*2.0+fb((x+50,y,d*.8),.33)*.65;nrm=1+n/ R
            V.append((cx(d)+x*nrm*1.04,fl(d)-1.0+y*nrm,-d));U.append((d,k/na));C.append((255,255,255,255))
    for i in range(nd):
        for k in range(na):
            d=D0+(D1-D0)*(i+.5)/nd;t=(k+.5)/na
            a=i*(na+1)+k;F.append((a,a+na+1,a+1));F.append((a+1,a+na+1,a+na+2))
    P=np.array(V);I=np.array(F);n=smooth_normals(P,I)
    inner=dict(pos=P,nor=n,uv=np.array(U),idx=I.ravel())
    # 法線は内側(軸)へ
    ax=np.stack([[cx(-p[2]),fl(-p[2])+4,p[2]] for p in P]);
    if ((ax-P)*n).sum()<0:inner['nor']=-n;inner['idx']=I[:,::-1].ravel()
    # 外殻: 上面の雪のスラブ + 両端の氷壁
    V=[];F=[];U=[];nx=44;X=46.
    def top(x,d):
        e=min((d-D0+3)/16,(D1+3-d)/16,1);e=max(e,0)**.5
        return fl(d)+20+ (max(0,D1-d)*0)+4*e+fb((x,0,d),.035)*7+fb((x,9,d),.16)*1.0-3+0.10*abs(x)
    nt=56
    for i in range(nt+1):
        d=D0-3+(D1-D0+6)*i/nt
        for k in range(nx+1):
            x=(k/nx*2-1)*X;V.append((cx(d)+x,top(x,d),-d));U.append((d,k/nx))
    for i in range(nt):
        for k in range(nx):
            d=D0-3+(D1-D0+6)*(i+.5)/nt;x=((k+.5)/nx*2-1)*X
            a=i*(nx+1)+k;F.append((a,a+1,a+nx+1));F.append((a+1,a+nx+2,a+nx+1))
    # 端面: アーチ → 上端まで
    for end,(d,ii) in enumerate(((D0,0),(D1,nd))):
        o=len(V);m=16
        for k in range(na+1):
            p=P[ii*(na+1)+k];x=p[0]-cx(d);t=k/na
            xe=(1-2*t)*X;
            y1=top(xe,d+(-3 if end==0 else 3))
            for j in range(m+1):
                s=j/m;sx=x+(xe-x)*s**1.3;y=p[1]+(y1-p[1])*s;out=(-1 if end==0 else 1)*(3*math.sin(math.pi*min(s*.9+.05,1))**.7+ (fb((sx,y,d),.11)*3.2+fb((sx,y,d+30),.4)*.9)*math.sin(math.pi*s)+3*s)
                V.append((cx(d)+sx,y,-(d+out)));U.append((d,s))
        for k in range(na):
            for j in range(m):
                a=o+k*(m+1)+j;q=[(a,a+1,a+m+1),(a+1,a+m+2,a+m+1)]
                F+= [t[::-1] for t in q] if end==1 else q
    P2=np.array(V);I2=np.array(F);n2=smooth_normals(P2,I2)
    tp=n2[:(nt+1)*(nx+1),1].mean();
    if tp<0:
        I2[:nt*nx*2]=I2[:nt*nx*2]
    outer=dict(pos=P2,nor=n2,uv=np.array(U),idx=I2.ravel())
    # つらら
    V=[];N=[];U=[];F=[]
    for q in range(230):
        d=rng.choice([D0-1.5+rng.normal(0,1.2),D1+1.5+rng.normal(0,1.2),rng.uniform(D0,D1)],p=[.33,.33,.34]);i=int(np.clip((d-D0)/(D1-D0),0,1)*nd);k=int(rng.uniform(.22,.78)*na);p=P[i*(na+1)+k].copy();p[2]=-d;p[1]+=.4;L=rng.uniform(.5,1)**2*3.6;r=.05+.05*L;o=len(V)
        for j,(h,w) in enumerate(((0,1.6),(.12,1),(.5,.62),(.8,.33),(1,.02))):
            for s in range(7):
                a=s/6*2*math.pi;w2=w*(1+.12*math.sin(h*40+q));V.append((p[0]+math.cos(a)*r*w2,p[1]-h*L,p[2]+math.sin(a)*r*w2));N.append((math.cos(a),-.15,math.sin(a)));U.append((d,h))
        for j in range(4):
            for s in range(6):a=o+j*7+s;F+=[(a,a+1,a+7),(a+1,a+8,a+7)]
    N=np.array(N);N/=np.linalg.norm(N,axis=1,keepdims=True)
    write('cave',[('inner',inner),('outer',outer),('icicle',dict(pos=np.array(V),nor=N,uv=np.array(U),idx=np.array(F).ravel()))],dict(holes=[[hd,cx(hd)+math.cos(math.pi*(ht*1.16-.08))*13,fl(hd)+13.5,hw,hr*36] for hd,ht,hw,hr in holes],d0=D0,d1=D1))

if PART=='lodge':
    # mat: 0 丸太 1 石 2 雪 3 窓(灯り) 4 金属/黒 5 白木 6 布(旗)
    reset();it=[]
    def box(c,s,mat,b=.03,rot=(0,0,0)):
        bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.scale=s;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.rotation_euler=rot;o.location=c
        m=o.modifiers.new('b','BEVEL');m.width=min(b,min(s)*.4);m.segments=2;bpy.ops.object.shade_auto_smooth() if hasattr(bpy.ops.object,'shade_auto_smooth') and 0 else o.data.shade_smooth();o.data.set_sharp_from_angle(angle=.7);it.append((o,mat));return o
    def log(a,b,r,mat=0):
        a,b=Vector(a),Vector(b);d=b-a;bpy.ops.mesh.primitive_cylinder_add(vertices=10,radius=r,depth=d.length);o=bpy.context.object;o.rotation_euler=d.to_track_quat('Z','Y').to_euler();o.location=(a+b)/2;o.data.shade_smooth();o.data.set_sharp_from_angle(angle=.9);it.append((o,mat))
    LX,LY,WH=9.,6.5,3.1
    box((0,0,.1),(LX+.5,LY+.5,1.0),1,.08)
    for k in range(11):
        z=.72+k*.27
        for s in(-1,1):log((-LX/2-.35,s*LY/2,z),(LX/2+.35,s*LY/2,z),.145);log((s*LX/2,-LY/2-.35,z+.13),(s*LX/2,LY/2+.35,z+.13),.145)
    top=.72+11*.27;rh=2.9
    for s in(-1,1):
        for k in range(10):
            w=LY/2*(1-(k+.5)/10);log((s*LX/2,-w,top+k*.27),(s*LX/2,w,top+k*.27),.145)
    ang=math.atan2(rh,LY/2);sl=math.hypot(rh,LY/2)+1.1
    for s in(-1,1):
        cy=s*(LY/2+.0)/2*1.16;cz=top+rh/2-.28;box((0,cy,cz),(LX+2,sl,.14),5,.02,(-s*ang,0,0))
        # 屋根の雪
        bpy.ops.mesh.primitive_grid_add(x_subdivisions=36,y_subdivisions=16,size=1);o=bpy.context.object;o.scale=(LX+2.3,sl+.25,1);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        for v in o.data.vertices:
            ex=min((LX+2.3)/2-abs(v.co.x),.6)/.6;ey=min((sl+.25)/2-abs(v.co.y),.5)/.5;v.co.z=.10+.52*(max(ex,0)**.45)*(max(ey,0)**.45)+.07*noise.noise(Vector((v.co.x*.8,v.co.y*.9+s*9,0)))-(.35 if ex*ey<=.01 else 0)
        o.data.shade_smooth();o.rotation_euler=(-s*ang,0,0);o.location=(0,cy,cz+.05);it.append((o,2))
    for x in(-2.9,0,2.9):
        for s in(-1,1):
            if x==0 and s==-1:box((0,-LY/2-.12,1.65),(1.15,.14,2.1),5);continue
            box((x,s*(LY/2+.12),2.0),(1.3,.12,1.25),5);box((x,s*(LY/2+.17),2.0),(1.08,.06,1.03),3,.005);box((x,s*(LY/2+.21),2.0),(.06,.04,1.05),5,.005);box((x,s*(LY/2+.21),2.0),(1.1,.04,.06),5,.005);box((x,s*(LY/2+.22),1.32),(1.45,.22,.10),2,.05)
    for s in(-1,1):box((s*(LX/2+.12),0,4.35),(.12,1.25,1.0),5);box((s*(LX/2+.17),0,4.35),(.06,1.05,.8),3,.005)
    box((2.6,1.0,top+2.5),(.9,.9,2.6),1,.05);box((2.6,1.0,top+3.88),(1.05,1.05,.25),2,.1)
    box((0,-LY/2-1.4,.35),(LX+.6,2.6,.18),5)
    for x in(-4.4,-2.2,2.2,4.4):log((x,-LY/2-2.55,.4),(x,-LY/2-2.55,1.5),.07)
    for a,b in((-4.4,-1.1),(1.1,4.4)):log((a,-LY/2-2.55,1.45),(b,-LY/2-2.55,1.45),.06);log((a,-LY/2-2.55,.95),(b,-LY/2-2.55,.95),.05)
    def pack(items):
        r={k:[] for k in('pos','nor','uv','mat','idx')};off=0
        for o,mat in items:
            bpy.context.view_layer.update();a=from_obj(o);M=np.array(o.matrix_world);p=a['pos']@M[:3,:3].T+M[:3,3];n=a['nor']@M[:3,:3].T;n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6)
            r['pos'].append(yup(p));r['nor'].append(yup(n));r['uv'].append(a['uv']);r['mat'].append(np.full(len(p),mat));r['idx'].append(a['idx']+off);off+=len(p)
        return {k:np.concatenate(v) for k,v in r.items()}
    lodge=pack(it)
    reset();it.clear()
    # ゴールゲート(幅 24m)
    for s in(-1,1):
        for (x,y) in((12,.0),(13.2,0),(12.6,1.1)):log((s*x,y,-1.5),(s*(x-.0),y,7.0),.16)
        for k in range(5):log((s*12,0,.4+k*1.4),(s*13.2,0,1.8+k*1.4),.06);log((s*13.2,0,.4+k*1.4),(s*12.6,1.1,1.8+k*1.4),.06)
        box((s*12.6,.4,.1),(2.4,2.4,1.2),2,.5)
    log((-13.6,0,6.6),(13.6,0,6.6),.2);log((-13.6,0,8.3),(13.6,0,8.3),.2)
    for k in range(-6,7):log((k*2,0,6.6),(k*2,0,8.3),.08)
    box((0,-.12,7.45),(23,.08,1.35),6,.01);box((0,0,8.62),(27.4,.62,.34),2,.15)
    gate=pack(it)
    write('lodge',[('lodge',lodge),('gate',gate)])

if PART=='crowd':  # 観客: 滑る人の軽量版。mat 0上着 1肌 2帽子 3ズボン 4手袋 5靴、uv.x=腕の重み(振り上げ用)
    reset();J=json.load(open(OUT+'/body.json'));B=gzip.decompress(open(OUT+'/body.bin','rb').read())
    G=lambda p,k,t,n:np.frombuffer(B,t,p[k][1],p[k][0]).reshape(-1,n);PP=[];FF=[];MM=[];AA=[];o=0
    def cls(n):
        if n=='jacket':return 0
        if n=='pants':return 3
        if 'glove' in n:return 4
        if 'helmet' in n:return 2
        if 'boot' in n:return 5
        if 'skin' in n:return 1
        return 2 if 'goggles' in n or 'glass' in n else 0
    for p in J['parts']:
        P,Jn,W,I,M=G(p,'pos',np.float32,3),G(p,'joint',np.uint8,4),G(p,'weight',np.uint8,4)/255.,G(p,'idx',np.uint32,3),G(p,'mat',np.uint8,1).ravel()
        arm=((((Jn>=15)&(Jn<=17))|(Jn>=19))*W).sum(1)
        _,f,inv=np.unique(np.round(P*(1200 if p['name']=='misc' else 4000)).astype(int),axis=0,return_index=True,return_inverse=True);F=inv.ravel()[I];k=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])
        names=J['mats'];fm=np.array([cls(names[M[a]]) if p['name']=='misc' else (0 if p['name']=='jacket' else 3) for a in I[k][:,0]])
        ob=newobj(p['name'],P[f],F[k]);me=ob.data;bm=bmesh.new();bm.from_mesh(me)
        for i in range(6):me.materials.append(bpy.data.materials.new(str(i)))
        bm.free();a=me.attributes.new('arm','FLOAT','POINT');a.data.foreach_set('value',arm[f].astype(np.float32))
        if len(me.polygons)==len(fm):me.polygons.foreach_set('material_index',fm.astype(np.int32))
        d=ob.modifiers.new('d','DECIMATE');d.ratio={'jacket':620,'pants':330,'misc':760}[p['name']]/len(me.polygons)
        dg=bpy.context.evaluated_depsgraph_get();m=ob.evaluated_get(dg).to_mesh();m.calc_loop_triangles();V=np.array([v.co[:] for v in m.vertices]);A=np.zeros(len(V),np.float32)
        if 'arm' in m.attributes:m.attributes['arm'].data.foreach_get('value',A)
        T=np.array([t.vertices[:] for t in m.loop_triangles]);mi=np.array([m.polygons[t.polygon_index].material_index for t in m.loop_triangles]);N=smooth_normals(V,T)
        for c in np.unique(mi):  # 色ごとに頂点を分ける
            t=T[mi==c];u,iv=np.unique(t,return_inverse=True);PP.append(np.concatenate([V[u],N[u],A[u,None],np.full((len(u),1),c)],1));FF.append(iv.reshape(-1,3)+o);o+=len(u)
    X=np.concatenate(PP);F=np.concatenate(FF)
    write('crowd',[('person',dict(pos=X[:,:3],nor=X[:,3:6],uv=np.stack([X[:,6],X[:,6]],1),mat=X[:,7],idx=F.ravel()))],dict(armL=J['joints']['uarmL'],armR=J['joints']['uarmR']))
