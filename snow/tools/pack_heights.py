# 高さの地図を縮める: 左・上・左上の 3 点から予想し、外れた分だけを保存する(bake_terrain.py の w16 と同じ形式)
import gzip, numpy as np
def pack(v, sh=0):  # v: (h,w) の uint16。sh: 捨てる下の桁(遠景は 2 桁 = 16cm きざみ)
    q = np.minimum((v.astype(np.int64) + ((1 << sh) >> 1)) >> sh, 65535 >> sh); p = np.zeros_like(q)
    p[1:, 1:] = q[1:, :-1] + q[:-1, 1:] - q[:-1, :-1]; p[0, 1:] = q[0, :-1]; p[1:, 0] = q[:-1, 0]
    e = (q - p + 32768 & 65535) - 32768; z = (np.where(e < 0, -2 * e - 1, 2 * e) & 65535).astype(np.uint16)
    return gzip.compress(bytes([sh]) + (z >> 8).astype(np.uint8).tobytes() + (z & 255).astype(np.uint8).tobytes(), 9)
