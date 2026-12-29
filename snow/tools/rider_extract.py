"""Skiing Lady (CC BY 4.0, lancehuang526) の GLB を、骨を整理した軽量バイナリに変換する。
python3 -I tools/build_rider.py <m.glb> <assets>"""
import sys,json,struct,numpy as np,io,gzip
from PIL import Image
src,out=sys.argv[1:3]
b=open(src,'rb').read();l=struct.unpack('<I',b[12:16])[0];g=json.loads(b[20:20+l]);B=b[20+l+8:]
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def acc(i):
    a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];t=CT[a['componentType']];n=NC[a['type']];o=v.get('byteOffset',0)+a.get('byteOffset',0);st=v.get('byteStride')
    if st and st!=n*t().itemsize: return np.stack([np.frombuffer(B,t,n,o+k*st) for k in range(a['count'])])
    return np.frombuffer(B,t,a['count']*n,o).reshape(-1,n)
sk=g['skins'][0];jn=[g['nodes'][j]['name'] for j in sk['joints']];ibm=acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1).astype(np.float64)
rest={jn[i]:np.linalg.inv(ibm[i]) for i in range(len(jn))}
BONES=['spine','spine1','spine2','spine3','neck','head','thighL','shinL','footL','toeL','thighR','shinR','footR','toeR','shoulderL','uarmL','farmL','handL','shoulderR','uarmR','farmR','handR']
def mp(n):
    s='L' if '.L' in n else 'R'
    if 'thigh' in n: return 'thigh'+s
    if 'shin' in n: return 'shin'+s
    if 'foot' in n or 'heel' in n: return 'foot'+s
    if 'toe' in n: return 'toe'+s
    if 'shoulder' in n: return 'shoulder'+s
    if 'upper_arm' in n: return 'uarm'+s
    if 'forearm' in n: return 'farm'+s
    if any(k in n for k in('hand','palm','f_','thumb')): return 'hand'+s
    if 'breast' in n: return 'spine3'
    if 'pelvis' in n: return 'spine'
    if 'spine.006' in n: return 'head'
    if 'spine.004' in n or 'spine.005' in n: return 'neck'
    for k in (3,2,1):
        if f'spine.00{k}' in n: return f'spine{k}'
    return 'spine'
jm=np.array([BONES.index(mp(n)) for n in jn])
def find(k): 
    for n in jn:
        if n.startswith(k+'_') and '_end' not in n: return rest[n][:3,3]
J={}
for bn,src_ in dict(spine='DEF-spine',spine1='DEF-spine.001',spine2='DEF-spine.002',spine3='DEF-spine.003',neck='DEF-spine.004',head='DEF-spine.006').items(): J[bn]=find(src_)
for s in 'LR':
    for bn,k in dict(thigh='thigh',shin='shin',foot='foot',toe='toe',shoulder='shoulder',uarm='upper_arm',farm='forearm',hand='hand').items(): J[bn+s]=find(f'DEF-{k}.{s}')
print({k:[round(float(x),3) for x in v] for k,v in J.items()})
print('rest rot spine',rest['DEF-spine_02'][:3,:3].round(2).tolist())
def lin(c):return c
groups={'jacket':[], 'pants':[], 'misc':[]}
world={}
def nm(i,M):
    n=g['nodes'][i]
    if 'matrix' in n: L=np.array(n['matrix']).reshape(4,4).T
    else:
        L=np.eye(4)
        if 'rotation' in n:
            x,y,z,w=n['rotation'];L[:3,:3]=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]
        if 'scale' in n:L[:3,:3]=L[:3,:3]*np.array(n['scale'])
        if 'translation' in n:L[:3,3]=n['translation']
    world[i]=M@L
    for c in n.get('children',[]):nm(c,world[i])
for r in g['scenes'][0]['nodes']:nm(r,np.eye(4))
gear={}
for i,n in enumerate(g['nodes']):
    if 'mesh' not in n: continue
    m=g['meshes'][n['mesh']];name=m['name']
    if name.startswith('ground'):continue
    p=m['primitives'][0];at=p['attributes'];mat=g['materials'][p['material']];pm=mat['pbrMetallicRoughness']
    pos=acc(at['POSITION']).astype(np.float32);nor=acc(at['NORMAL']).astype(np.float32);uv=acc(at['TEXCOORD_0']).astype(np.float32) if 'TEXCOORD_0' in at else np.zeros((len(pos),2),np.float32)
    idx=acc(p['indices']).ravel().astype(np.uint32)
    print(name,mat['name'],len(pos),pos.min(0).round(3),pos.max(0).round(3))
    if 'JOINTS_0' in at:
        j=jm[acc(at['JOINTS_0'])];w=acc(at['WEIGHTS_0']).astype(np.float32)
        W=np.zeros((len(pos),len(BONES)),np.float32)
        for k in range(4):np.add.at(W,(np.arange(len(pos)),j[:,k]),w[:,k])
        o=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,o,1);w/=w.sum(1,keepdims=True)
        grp='jacket' if name.startswith('jacket') else 'pants' if name.startswith('pants') else 'misc'
        groups[grp].append((pos,nor,uv,o.astype(np.uint8),w,idx,mat['name'],name))
    else: gear.setdefault(name.split('_')[0],[]).append((pos,nor,uv,idx,mat['name'],world[i]))
blob=b'';meta={'bones':BONES,'joints':{k:[float(x) for x in v] for k,v in J.items()},'parts':[]}
def put(a):
    global blob
    while len(blob)%4: blob+=b'\0'
    o=len(blob);blob+=a.tobytes();return [o,a.size]
IDS=[]
for gn,ps in groups.items():
    P=[];N=[];U=[];Jn=[];Wt=[];I=[];M=[];o=0
    for pos,nor,uv,j,w,idx,mn,name in ps:
        key=mn+('|glove' if name.startswith('glove') else '|boot' if name.startswith('boot') else '|helmet' if name.startswith('helmet') else '')
        if key not in IDS:IDS.append(key)
        P.append(pos);N.append(nor);U.append(uv);Jn.append(j);Wt.append((w*255+.5).astype(np.uint8));I.append(idx+o);M.append(np.full(len(pos),IDS.index(key),np.uint8));o+=len(pos)
    c=np.concatenate
    meta['parts'].append(dict(name=gn,pos=put(c(P)),nor=put((c(N)*32767).astype(np.int16)),uv=put(c(U)),joint=put(c(Jn)),weight=put(c(Wt)),mat=put(c(M)),idx=put(c(I))))
meta['mats']=IDS
json.dump(meta,open(out+'/rider.json','w'),separators=(',',':'));open(out+'/rider.bin','wb').write(gzip.compress(blob,9))
def img(i):
    im=g['images'][i];v=g['bufferViews'][im['bufferView']];return Image.open(io.BytesIO(B[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]))
for m in g['materials']:
    if m['name'] in('jacket','pants','coated_tex.ski','fabric_woolen_black','fabric_tex.goggles'):
        t=lambda k:g['textures'][k]['source']
        print(m['name'],{k:(t(v['index']),img(t(v['index'])).size) for k,v in {**m,**m['pbrMetallicRoughness']}.items() if isinstance(v,dict) and 'index' in v})
        if m['name'] in('jacket','pants'):
            im=img(t(m['normalTexture']['index'])).convert('RGB');im.save(f"{out}/{m['name']}_n.webp",quality=88);print(im.size)
print(IDS,len(blob),{k:len(v) for k,v in gear.items()})
