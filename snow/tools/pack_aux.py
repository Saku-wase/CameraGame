"""地平線の角度などの補助データ(faraux / localaux .bin)を、縦に並べた灰色の webp にして容量を半分にする。 python3 tools/pack_aux.py"""
import json, zlib, os, numpy as np
from PIL import Image
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'); m = json.load(open(f'{A}/world.json'))
for f, w, h, c in (('faraux', m['fn'], m['fn'], 2), ('localaux', m['nx'], m['nd'], 3)):
    a = np.frombuffer(zlib.decompress(open(f'{A}/{f}.bin', 'rb').read(), 31), np.uint8).reshape(c * h, w)
    Image.fromarray(a).save(f'{A}/{f}.webp', quality=88, method=6); print(f, os.path.getsize(f'{A}/{f}.bin'), os.path.getsize(f'{A}/{f}.webp'))
