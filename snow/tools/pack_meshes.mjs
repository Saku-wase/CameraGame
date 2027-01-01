// 形のデータ(assets/*.bin)に、遠くと影のための軽い形を足し、詰め直す。build_meshes.py の後に 1 回だけ実行する。
//   npm i meshoptimizer; node tools/pack_meshes.mjs
// 頂点は共通で、軽い形は「使う三角形の一覧」だけが増える。読み方は js/world.js の loadMesh
import fs from 'node:fs'; import { gzipSync, gunzipSync } from 'node:zlib'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const { MeshoptSimplifier: S, MeshoptEncoder: E } = await import(pathToFileURL(createRequire(process.cwd() + '/x.js').resolve('meshoptimizer')).href); await S.ready; await E.ready;
const A = new URL('../assets/', import.meta.url), TY = { pos: Float32Array, uv: Float32Array, nor: Int16Array, col: Uint8Array, joint: Uint8Array, weight: Uint8Array, mat: Uint8Array }, SZ = { pos: 3, uv: 2, nor: 3, col: 4, joint: 4, weight: 4, mat: 1 };
const LO = { jacket: .2, pants: .2, misc: .3, ski: .2, board: .2, person: .22, lodge: .35 };
const zz = v => v < 0 ? -v * 2 - 1 : v * 2, out = [];
const planes = a => { const n = a.length, o = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { o[i] = a[i] >> 8; o[n + i] = a[i] & 255; } return o; };
for (const f of ['body', 'gear', 'trees', 'rocks', 'cave', 'lodge', 'crowd']) {
  const m = JSON.parse(fs.readFileSync(new URL(f + '.json', A))); if (m.q) { console.log(f, '済み'); continue; }
  const raw = fs.readFileSync(new URL(f + '.bin', A)), b = new Uint8Array(gunzipSync(raw)).buffer, C = []; let at = 0; const put = u => { const r = at; C.push(u); at += u.length; return r; };
  for (const p of m.parts) {
    const ix = new Uint32Array(b, p.idx[0], p.idx[1]).slice(), pos = new Float32Array(b, p.pos[0], p.pos[1]), n0 = pos.length / 3, [re, n] = f === 'cave' ? [Uint32Array.from({ length: n0 }, (_, i) => i), n0] : E.reorderMesh(ix, true, false); /* 洞窟は頂点の並びを使って曲げるので並べ替えない */ let lo = null, er = 0;
    const V = {}; for (const k in SZ) if (p[k]) { const a = new TY[k](b, p[k][0], p[k][1]), o = V[k] = new TY[k](n * SZ[k]); for (let i = 0; i < n0; i++) if (re[i] !== 0xffffffff) for (let c = 0; c < SZ[k]; c++) o[re[i] * SZ[k] + c] = a[i * SZ[k] + c]; }
    if (LO[p.name]) [lo, er] = S.simplify(ix, V.pos, 3, Math.round(ix.length * LO[p.name] / 3) * 3, 1, ['ErrorAbsolute']);
    const q = { name: p.name, n };
    for (const k in V) { // 1 つ前の頂点との差を、上位と下位の桁に分けて並べる
      const a = V[k], s = SZ[k], w = new Uint16Array(a.length); let mn = null, st = null; if (k === 'pos' || k === 'uv') { mn = Array(s).fill(1e9); const mx = Array(s).fill(-1e9); a.forEach((v, i) => { mn[i % s] = Math.min(mn[i % s], v); mx[i % s] = Math.max(mx[i % s], v); }); st = mn.map((v, c) => Math.max((mx[c] - v) / 65535, k === 'uv' ? 1 / 8192 : 2e-5)); }
      for (let c = 0; c < s; c++) { let l = 0; for (let i = 0; i < n; i++) { const v = st ? Math.round((a[i * s + c] - mn[c]) / st[c]) : k === 'nor' ? Math.round(a[i * s + c] / 64) : a[i * s + c]; let d = (v - l) & 65535; if (d > 32767) d -= 65536; w[c * n + i] = zz(d); l = v; } }
      q[k] = [put(planes(w)), ...(st ? [mn, st] : [])];
    }
    const idx = a => { let h = 0; const w = new Uint16Array(a.length); a.forEach((v, i) => { w[i] = zz(h - v); if (v >= h) h = v + 1; }); return [put(planes(w)), a.length]; };
    if (n > 32767) throw new Error('頂点が多すぎる'); q.idx = idx(ix); if (lo) { q.lo = idx(lo); } m.parts[m.parts.indexOf(p)] = q; out.push(`${f}/${p.name} 頂点${n0}→${n} 面${ix.length / 3}${lo ? '→' + lo.length / 3 + ' ずれ' + (er * 1000).toFixed(1) + 'mm' : ''}`);
  }
  m.q = 1; const z = gzipSync(Buffer.concat(C), { level: 9 }); fs.writeFileSync(new URL(f + '.bin', A), z); fs.writeFileSync(new URL(f + '.json', A), JSON.stringify(m)); out.push(`${f} ${raw.length} → ${z.length}`);
}
console.log(out.join('\n'));
