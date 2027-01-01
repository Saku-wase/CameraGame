"""木と岩の位置(props.bin: x,y,z,大きさ の float32)を 16 ビット(大きさは 8 ビット)に詰める。 python3 tools/pack_props.py
並びは変えない(配置の計算が順番を使うため)。y は「地面の高さとの差」ではなく、そのまま 2cm 刻みで持つ。読み方は js/world.js の loadWorld"""
import gzip, os, numpy as np
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'props.bin'); b = gzip.decompress(open(A, 'rb').read()); a = np.frombuffer(b, np.float32).reshape(-1, 4)
mn = a.min(0); st = (a.max(0) - mn) / np.array([65535, 65535, 65535, 255]); q = np.round((a - mn) / st).astype(np.uint16)
o = np.concatenate([mn, st]).astype(np.float32).tobytes() + b''.join((q[:, c] >> 8).astype(np.uint8).tobytes() + (q[:, c] & 255).astype(np.uint8).tobytes() for c in range(3)) + q[:, 3].astype(np.uint8).tobytes()
z = gzip.compress(o, 9, mtime=0); open(A, 'wb').write(z); print(len(a), '個', len(z), 'B  ずれ', np.abs(q * st + mn - a).max(0))
