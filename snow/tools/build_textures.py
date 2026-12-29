"""Poly Haven (CC0) の素材をゲーム用に詰め直す。 python3 tools/build_textures.py <素材フォルダ>"""
import sys,os,numpy as np
from PIL import Image,ImageFilter
S=sys.argv[1];O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets')
L=lambda f:Image.open(f'{S}/ph/{f}').convert('RGB').resize((1024,1024))
a=lambda f:np.asarray(L(f),np.float32)/255
def sv(x,n,q=88):Image.fromarray((np.clip(x,0,1)*255+.5).astype(np.uint8)).save(f'{O}/{n}.webp',quality=q,method=6)
# 岩: アルプスの灰色花崗岩に寄せる
d=a('tex/rock_face_03_Diffuse.jpg');g=d.mean(2,keepdims=True);d=g*.8+d*.2;d=d/d.mean()*.30;d=np.clip((d-.30)*1.35+.30,0.02,1)
arm=a('tex/rock_face_03_arm.jpg');sv(d*arm[...,:1]**.7,'rock_d',85)
n=a('tex/rock_face_03_nor_gl.jpg');sv(np.stack([n[...,0],n[...,1],arm[...,1]],2),'rock_n',86)
n=a('tex/snow_02_nor_gl.jpg');h=np.asarray(L('tex/snow_02_Displacement.jpg').convert('L'),np.float32)/255;h=(h-h.min())/np.ptp(h)
sv(np.stack([n[...,0],n[...,1],h],2),'snow_n',86)
# 枝: もみの小枝を集めて 1 本の枝にする(左右 2 種)
T=Image.open(f'{S}/ph/fir/textures/fir_sapling_medium_twigs_diff_1k.jpg').convert('RGB');ta=np.asarray(T,np.float32)
al=np.clip((ta.max(2)-14)/26,0,1);RG=Image.fromarray(np.dstack([ta,al*255]).astype(np.uint8),'RGBA')
tw=[RG.crop(b) for b in((307,410,655,800),(653,460,978,850),(666,38,963,379),(197,38,430,320))]
r=np.random.default_rng(3);W,H=1024,1024;im=Image.new('RGBA',(W,H),(0,0,0,0))
def put(img,x,y,ang,sc):
    w,h=int(img.width*sc),int(img.height*sc);c=Image.new('RGBA',(2*h+w,2*h+w),(0,0,0,0));t=img.resize((w,h),Image.LANCZOS);c.paste(t,(c.width//2-w//2,c.height//2-h));c=c.rotate(ang,Image.BICUBIC);im.alpha_composite(c,(0,0)) if 0 else im.paste(Image.alpha_composite(im.crop((int(x-c.width/2),int(y-c.height/2),int(x+c.width/2),int(y+c.height/2))).resize(c.size),c),(int(x-c.width/2),int(y-c.height/2)))
from PIL import ImageDraw
big=Image.new('RGBA',(W+800,H+800),(0,0,0,0));im=big
for v in range(2):
    cx=400+256+v*512;ImageDraw.Draw(im).line([(cx,400+H),(cx,400+90)],fill=(70,52,38,255),width=9)
    for k in range(13):
        t=k/12;y=400+H-30-t*(H-330);le=(1-t)**.75
        for s in(-1,1):
            an=-s*(58-22*t+r.normal(0,6));sc=.34+.42*le*(.8+.35*r.random());put(tw[r.integers(0,3)],cx+s*4,y+r.normal(0,8),an,sc)
            if le>.45:put(tw[r.integers(0,4)],cx+s*(60+70*le),y-30+r.normal(0,14),-s*(30+r.normal(0,14)),sc*.8)
    put(tw[0],cx,400+300,0,.62)
im=im.crop((400,400,400+W,400+H));px=np.asarray(im,np.float32).copy()
edge=np.minimum(np.arange(W)%512,511-np.arange(W)%512);px[...,3]*=np.clip(edge/6,0,1)[None]
rgb=im.convert('RGB');bl=np.asarray(im.filter(ImageFilter.GaussianBlur(14)),np.float32);fill=bl[...,:3]/np.maximum(bl[...,3:]/255,.02)
m=px[...,3:]/255;c=np.clip(px[...,:3]*m+np.clip(fill,0,255)*(1-m),0,255);c=c*np.array([.78,.86,.86])
Image.fromarray(np.dstack([c,px[...,3]]).astype(np.uint8),'RGBA').resize((1024,1024)).save(f'{O}/branch.webp',quality=88,method=6)
