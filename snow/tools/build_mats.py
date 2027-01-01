"""Poly Haven (CC0) の質感を 1 枚の配列テクスチャ用に詰める。 python3 tools/build_mats.py <*_Diffuse.jpg と *_Displacement.jpg のフォルダ>
層: 0 松の樹皮 1 古い板 2 落ち葉と針葉の地面 3 舗装 4 地衣類のついた岩。色は mat_d.webp、高さは mat_h.webp に縦に並べる"""
import sys, os, numpy as np
from PIL import Image
S = sys.argv[1]; O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'); N = 512
# 名前, 90 度回すか, 彩度, 平均の明るさ
L = [('pine_bark', 0, .55, .30), ('brown_planks_09', 1, .75, .44), ('forrest_ground_03', 0, .8, .36), ('asphalt_snow', 0, .5, .30), ('mossy_rock', 0, .75, .42)]
D, H = [], []
for n, rot, sat, mean in L:
    d = Image.open(f'{S}/{n}_Diffuse.jpg').convert('RGB').resize((N, N), Image.LANCZOS); h = Image.open(f'{S}/{n}_Displacement.jpg').convert('L').resize((N, N), Image.LANCZOS)
    if rot: d, h = d.rotate(90), h.rotate(90)
    d = np.asarray(d, np.float32) / 255; g = d.mean(2, keepdims=True); d = g + (d - g) * sat; d = np.clip((d - d.mean()) * 1.12 + mean, 0.01, 1)
    h = np.asarray(h, np.float32); a, b = np.percentile(h, [1, 99]); D.append(d); H.append(np.clip((h - a) / (b - a), 0, 1))
to = lambda a: Image.fromarray((np.concatenate(a) * 255 + .5).astype(np.uint8))
to(D).save(f'{O}/mat_d.webp', quality=74, method=6); to(H).save(f'{O}/mat_h.webp', quality=62, method=6)
