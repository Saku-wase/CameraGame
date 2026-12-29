// 滑りの計算。120Hz 固定ステップ。入力 → 傾き → 板のたわみ(旋回) → 速度
import * as THREE from 'three';
import { W, cx, width, height, normal } from './world.js';
const G = 9.81, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, V3 = THREE.Vector3, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const KIND = {
  ski: { turn: 1.18, lean: 14, grip: 6.2, drag: .0056, tuck: .0036, fric: .030, pop: 3.3, spin: 5.9, flip: 5.4, water: .010 },
  board: { turn: 1.02, lean: 10, grip: 5.0, drag: .0060, tuck: .0041, fric: .026, pop: 4.0, spin: 7.0, flip: 5.0, water: .006 },
};
export class Sim {
  constructor(gates) { this.gates = gates; this.p = new V3(); this.v = new V3(); this.n = new V3(0, 1, 0); this.ev = []; this.buildGrid(); this.reset('ski'); }
  buildGrid() { this.grid = new Map(); const add = (x, y, z, r, k) => { const q = (x >> 3) + ',' + (z >> 3); (this.grid.get(q) || this.grid.set(q, []).get(q)).push([x, y, z, r, k, 0]); }; const T = W.trees, R = W.rocks; for (let i = 0; i < T.length; i += 4) add(T[i], T[i + 1], T[i + 2], .20 * T[i + 3], 0); for (let i = 0; i < R.length; i += 4) add(R[i], R[i + 1], R[i + 2], R[i + 3] * .72, 1); }
  reset(kind) { Object.assign(this, { kind, K: KIND[kind], yaw: 0, lean: 0, lv: 0, on: true, air: 0, spin: 0, flip: 0, sv: 0, fv: 0, grab: 0, grabT: 0, charge: 0, speed: 0, slip: 0, score: 0, flow: 0, boost: 0, combo: 1, comboT: 0, time: 0, dist: 0, max: 0, fin: false, crash: 0, near: 0, gateN: 0, tricks: 0, bestTrick: null, bestAir: 0, carve: 0, carveS: 0, bump: 0, water: 0, brake: 0, tuck: 0, inv: 0, tw: 0, airTime: 0, offT: 0, go: false, launchY: 0, miss: 0 }); const d = 6; this.p.set(cx(d), 0, -d); this.p.y = height(this.p.x, this.p.z); this.v.set(0, 0, 0); normal(this.p.x, this.p.z, this.n); this.gates.reset(); this.ev.length = 0; }
  emit(t, o = {}) { this.ev.push({ t, ...o }); }
  addScore(n, label, big = 0) { const s = Math.round(n * this.combo); this.score += s; if (label) this.emit('score', { label, pts: s, big, combo: this.combo }); }
  addFlow(x) { this.flow = clamp(this.flow + x, 0, 1); }
  bumpCombo() { this.combo = Math.min(8, this.combo + 1); this.comboT = 6.5; }
  /** i: {steer,-1..1 (右が+) up, down, jump, grab, boost} */
  step(dt, i) {
    const { p, v, n, K } = this; if (this.crash > 0) { this.crash -= dt; if (this.crash <= 0) this.respawn(); return; } if (!this.go) return; if (!this.fin) this.time += dt; this.inv = Math.max(0, this.inv - dt); this.bump = 0;
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 1; const h0 = height(p.x, p.z); this.water = 0; const d = -p.z; let gy = h0; if (h0 < W.m.waterY && d > 1700 && d < 2040) { gy = W.m.waterY - .02; this.water = 1; }
    const hs = Math.hypot(v.x, v.z); let s = clamp(i.steer, -1, 1); if (this.fin) { s = 0; }
    // コースの外へ出すぎない見えない手助け
    const u = p.x - cx(d), w = width(d); const ex = Math.abs(u) - w * 1.05; if (ex > 0) { const f = clamp(ex / 16, 0, 1); if (this.on) s = clamp(s + Math.sign(u) * -f * 1.3, -1, 1); }
    if (this.on) {
      if (this.water) n.set(0, 1, 0); else normal(p.x, p.z, n); const rough = !this.water && ex > 4 ? 1 : 0;
      const tl = s * (0.55 + .42 * clamp(hs / 24, 0, 1)); this.lv += ((tl - this.lean) * K.lean * K.lean * .55 - this.lv * K.lean * 1.25) * dt; this.lean += this.lv * dt; // lean は右+
      this.charge = i.jump ? Math.min(1, this.charge + dt * 2.1) : this.charge; this.tuck += ((i.up && !i.down ? 1 : 0) - this.tuck) * dt * 6; const fin = this.fin ? 1 : 0; this.brake += ((i.down ? 1 : 0) - this.brake) * dt * 8;
      const rate = this.lean * K.turn * lerp(1.75, .92, clamp(hs / 32, 0, 1)) * (1 + this.brake * .5); this.yaw += rate * dt; // yaw: 0 = -z 方向, + = 右
      const va = Math.atan2(v.x, -v.z); if (hs > 1) { const a = wrap(va - this.yaw); this.yaw += a * dt * (Math.abs(s) < .1 ? 3.2 : .5); }
      if (Math.abs(s) < .05 && !fin) { const fx = n.x, fz = n.z; if (Math.hypot(fx, fz) > .05) { const fa = Math.atan2(fx, -fz); this.yaw += clamp(wrap(fa - this.yaw), -1, 1) * dt * .22; } } this.yaw = clamp(wrap(this.yaw), -1.9, 1.9);
      // 重力の斜面成分
      v.y -= G * dt; const vn = v.dot(n); if (vn < 0) v.addScaledVector(n, -vn); else if (vn < 2.2 && this.airTime < .02) v.addScaledVector(n, -vn * Math.min(1, dt * 30));
      const f = new V3(Math.sin(this.yaw), 0, -Math.cos(this.yaw)); f.addScaledVector(n, -f.dot(n)).normalize(); const r = new V3().crossVectors(f, n); const vf = v.dot(f), vs = v.dot(r); this.slip = vs; const gr = K.grip * (this.brake > .3 ? .55 : 1) * (this.water ? .45 : 1); const k = 1 - Math.exp(-gr * dt);
      v.addScaledVector(r, -vs * k); const keep = (1 - this.brake) * .94; const nf = Math.sqrt(Math.max(0, vf * vf + (vs * vs - (vs * (1 - k)) ** 2) * keep)); v.addScaledVector(f, (vf >= 0 ? nf : vf) - vf);
      const sp = v.length(); if (sp > .01) { let a = lerp(K.drag, K.tuck, this.tuck) * sp * sp + K.fric * G * n.y; if (rough) a += .035 * sp * sp * clamp(ex / 20, 0, 1) + 1.5; if (this.water) a += K.water * sp * sp * .35; a += this.brake * 8.5; if (fin) a += 3.5 + sp * .35; v.multiplyScalar(Math.max(0, 1 - a * dt / sp)); }
      if (this.boost > 0) { this.boost -= dt; v.addScaledVector(f, (this.water ? 11 : 8.5) * dt); } if (hs < 7 && !this.brake && !fin) v.addScaledVector(f, 5.2 * dt);
      // カービング: 深く傾けて回り続けるとフローと得点
      const c = clamp((Math.abs(this.lean) - .42) / .4, 0, 1) * clamp((hs - 9) / 10, 0, 1) * (1 - this.brake); this.carve = c; if (c > .25) { this.carveS += c * hs * dt; this.addFlow(c * dt * .085); } else if (this.carveS > 14) { const q = this.carveS; this.addScore(q * 6, q > 34 ? 'ディープカーブ' : 'カービング'); if (q > 34) this.bumpCombo(); this.carveS = 0; } else if (c < .05) this.carveS = 0;
      if (i.jumpUp) { const pw = K.pop * (.55 + .85 * this.charge); v.y += pw; v.addScaledVector(n, .4); this.charge = 0; this.take(); this.emit('jump', { pw }); }
      this.airTime = 0;
    } else {
      v.y -= G * dt * .92; this.air += dt; this.airTime += dt; v.multiplyScalar(1 - .012 * dt); this.lean *= 1 - dt * 3;
      const tt = this.toGround(), free = Math.abs(s) < .15, ff = !i.up && !i.down; const tsv = s * K.spin; this.sv += (tsv - this.sv) * dt * (free ? 1.6 : 7); const tf = (i.down ? 1 : i.up ? -1 : 0) * K.flip; this.fv += (tf - this.fv) * dt * (ff ? 2.2 : 6.5); // down=バック, up=フロント
      if (free && this.air > .2) { const g = Math.round(this.spin / Math.PI) * Math.PI; const need = (g - this.spin) / Math.max(tt, .16); if (tt < .75) this.sv = lerp(this.sv, clamp(need, -9, 9), Math.min(1, dt * 14)); } if (ff) { const g = Math.round(this.flip / (2 * Math.PI)) * 2 * Math.PI; const need = (g - this.flip) / Math.max(tt, .16); if (tt < .8) this.fv = lerp(this.fv, clamp(need, -8, 8), Math.min(1, dt * 14)); }
      this.spin += this.sv * dt; this.flip += this.fv * dt; const gb = i.grab && this.air > .12; this.grab += ((gb ? 1 : 0) - this.grab) * dt * 9; if (gb) this.grabT += dt; if (this.boost > 0) this.boost -= dt; n.lerp(new V3(0, 1, 0), dt * 1.2).normalize(); this.carve = 0; this.charge = 0;
    }
    p.addScaledVector(v, dt); this.speed = v.length(); this.max = Math.max(this.max, this.speed); this.tw = clamp(this.tw + (s - this.tw) * dt * 7, -1, 1);
    let h1 = height(p.x, p.z), wet = 0; if (h1 < W.m.waterY && -p.z > 1700 && -p.z < 2040) { h1 = W.m.waterY - .02; wet = 1; }
    if (this.on) { const gap = p.y - h1; if (gap > .05) { const nn = normal(p.x, p.z, new V3()), sep = v.dot(nn); if (gap > .30 || sep > 1.6) { this.take(); } else p.y = lerp(p.y, h1, Math.min(1, dt * 26)); } else p.y = Math.max(h1, lerp(p.y, h1, .5)); }
    else if (p.y <= h1 && this.air > .06) this.land(h1, wet);
    if (i.boostHit && this.flow >= .33 && !this.fin) { this.flow -= .33; this.boost = 1.5; this.emit('boost'); }
    this.hits(dt); this.passGates(); const dd = -p.z; this.dist = dd; if (!this.fin && dd > W.m.finish) { this.fin = true; this.carveS = 0; this.emit('finish'); }
    if (this.speed < 1.2 && !this.fin) { this.offT += dt; if (this.offT > 4) { this.crash = .01; } } else this.offT = 0;
  }
  toGround() { let t = 0; const { p, v } = this; for (let k = 0; k < 16; k++) { t += .1; const x = p.x + v.x * t, z = p.z + v.z * t, y = p.y + v.y * t - .5 * G * .92 * t * t; if (y < Math.max(height(x, z), (-z > 1700 && -z < 2040) ? W.m.waterY : -1e9)) return t; } return 1.7; }
  take() { this.on = false; this.air = 0; this.spin = 0; this.flip = 0; this.sv = this.lean * 1.0; this.fv = 0; this.grabT = 0; this.launchY = this.p.y; this.yaw0 = this.yaw; this.carveS = 0; const t = this.toGround(); this.emit('take', { eta: t }); }
  land(h, wet) {
    const { p, v } = this; const nn = wet ? new V3(0, 1, 0) : normal(p.x, p.z, new V3()); p.y = h; const hit = -v.dot(nn); const sp = wrap(this.spin), half = Math.abs(wrap(this.spin * 2)) / 2, fl = Math.abs(wrap(this.flip)); this.on = true; this.n.copy(nn); this.bump = clamp(hit * .07, 0, 1.4); const air = this.air; this.air = 0; this.airTime = 0; this.grab = 0;
    const big = Math.abs(this.spin) > 1.2 || Math.abs(this.flip) > 1.2; if (air > .3 && (half > 1.05 || fl > 1.15 || hit > 21)) return this.wipe('着地失敗');
    const turns = Math.round(Math.abs(this.spin) / Math.PI) * 180, flips = Math.round(Math.abs(this.flip) / (2 * Math.PI)); this.bestAir = Math.max(this.bestAir, air); const clean = half < .30 && fl < .38, fdir = this.flip; this.spin = 0; this.flip = 0;
    if (air > .55) { const N = []; if (flips) N.push((flips > 1 ? (flips > 2 ? 'トリプル' : 'ダブル') : '') + (fdir >= 0 ? 'バック' : 'フロント') + 'フリップ'); if (turns >= 180) N.push(String(turns)); if (this.grabT > .25) N.push(this.kind === 'board' ? 'インディグラブ' : 'セーフティグラブ'); if (!N.length) N.push(air > 1.7 ? 'ビッグエア' : 'エア'); const pts = air * 140 + turns * 1.9 + flips * 620 + Math.min(this.grabT, 2.2) * 260; const name = N.join(' '); this.addScore(pts * (clean ? 1.35 : 1), name, 1); if (clean) this.emit('perfect'); this.tricks++; if (!this.bestTrick || pts > this.bestTrick.p) this.bestTrick = { n: name, p: pts }; this.bumpCombo(); this.addFlow(clean ? .24 : .12); if (clean) this.v.multiplyScalar(1.05); }
    this.v.addScaledVector(nn, Math.max(0, -this.v.dot(nn))); this.emit('land', { hit, air, clean, wet }); this.grabT = 0;
  }
  hits(dt) { const { p, v } = this, X = p.x >> 3, Z = p.z >> 3, sp = Math.hypot(v.x, v.z); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = this.grid.get((X + a) + ',' + (Z + b)); if (L) for (const o of L) { const dx = p.x - o[0], dz = p.z - o[2], r = Math.hypot(dx, dz), top = o[4] ? o[1] + o[3] * .9 : o[1] + 9; if (p.y > top) continue; const R = o[3] + .26;
      if (r < R && !this.inv) { const nx = dx / r, nz = dz / r, vn = v.x * nx + v.z * nz; if (vn < 0) { if (-vn > 7.5 && -vn / (sp + .01) > .45) return this.wipe(o[4] ? '岩に衝突' : '木に衝突', nx, nz); v.x -= nx * vn * 1.35; v.z -= nz * vn * 1.35; p.x = o[0] + nx * R; p.z = o[2] + nz * R; v.multiplyScalar(.86); this.emit('scrape'); this.combo = 1; } }
      else if (r < o[3] + 1.75 && sp > 13 && this.time - o[5] > 4 && dz * v.z > 0) { o[5] = this.time + 1e-3; this.near++; this.addScore(120, 'ニアミス'); this.addFlow(.07); this.comboT = Math.max(this.comboT, 3.5); if (this.near % 3 === 0) this.bumpCombo(); this.emit('near', { side: Math.sign(o[0] - p.x), tree: !o[4], x: o[0], y: o[1], z: o[2] }); } } } }
  passGates() { const d = -this.p.z; for (const g of this.gates) if (!g.hit && d > g.d) { g.hit = Math.abs(this.p.x - g.x) < g.h + .5 ? 1 : 2; if (g.hit === 1) { g.t = 1; this.gateN++; this.addScore(150, this.gateN % 5 ? 'フラッグ' : 'フラッグ ' + this.gateN); this.addFlow(.10); this.comboT = Math.max(this.comboT, 5); if (this.gateN % 3 === 0) this.bumpCombo(); this.emit('gate', { n: this.gateN }); } else if (g.d - d > -30) this.miss++; } }
  wipe(why, nx = 0, nz = 0) { if (this.inv || this.fin) return; this.emit('crash', { why, vx: this.v.x, vy: this.v.y, vz: this.v.z, nx, nz }); this.crash = 2.3; this.combo = 1; this.comboT = 0; this.flow *= .5; this.boost = 0; this.falls = (this.falls || 0) + 1; }
  respawn() { const d = -this.p.z + 3; let x = cx(d) * .5 + this.p.x * .5; const g = this.gates.find(g => g.d > d); if (d > 800 && d < 1420) x = cx(d) + 13 * Math.sin(d / 38); if (d > 1420 && d < 2060) x = cx(d); this.p.set(x, height(x, -d) + .02, -d); if (d > 1790 && d < 2030) this.p.y = Math.max(this.p.y, W.m.waterY); const nx = g && g.d - d < 120 ? g.x : cx(d + 40); this.yaw = Math.atan2(nx - x, 40); this.v.set(Math.sin(this.yaw) * 13, -2, -Math.cos(this.yaw) * 13); this.on = true; this.spin = this.flip = this.lean = this.lv = 0; this.crash = 0; this.inv = 1.6; this.offT = 0; normal(x, -d, this.n); this.emit('respawn'); }
}
// 自動操縦(タイトル画面のデモと動作テスト用)
export function bot(S, o = {}) {
  const { p, v } = S, d = -p.z, sp = S.speed, la = 10 + sp * .95; const g = S.gates.find(g => g.d > d + 5 && g.d < d + 90); let tx; const lx = d + la; if (g) { const t = clamp((lx - d) / (g.d - d), 0, 1); tx = lerp(p.x, g.x, t); if (d > 820 && d < 1310) tx = cx(lx) + 13 * Math.sin(lx / 38); } else tx = cx(lx) + (d > 820 && d < 1310 ? 13 * Math.sin(lx / 38) : 0);
  if (o.wide && !(d > 780 && d < 2060)) tx = cx(lx) + Math.sin(d / 34) * Math.min(width(lx) * .5, 17);
  let av = 0; const a0 = Math.atan2(v.x, -v.z); for (let t = .15; t < 1.5; t += .12) { const x = p.x + v.x * t, z = p.z + v.z * t; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = S.grid.get(((x >> 3) + a) + ',' + ((z >> 3) + b)); if (L) for (const q of L) { const dx = x - q[0], dz = z - q[2], r = Math.hypot(dx, dz), R = q[3] + 1.5; if (r < R) { const side = (q[0] - p.x) * Math.cos(a0) + (q[2] - p.z) * Math.sin(a0); av += (side > 0 ? -1 : 1) * (R - r) / R * (1.7 - t); } } } }
  const want = Math.atan2(tx - p.x, la); let st = clamp(wrap(want - a0) * 2.6 + clamp(av, -2, 2) * 1.2, -1, 1); const i = { steer: st, up: sp < 30 && Math.abs(st) < .5, down: false, jump: false, jumpUp: false, grab: false, boostHit: false };
  if (S.on) { for (const [kd, ku, kh] of W.m.kick) { const r = kd - d; if (r > 0 && r < 16 && Math.abs(p.x - cx(kd) - ku) < 9) i.jump = true; if (r > 0 && r < sp * .05 && S.charge > .1) i.jumpUp = true; } if (d > 2005 && d < 2022) i.jump = true; if (d > 2020 && d < 2024 && S.charge > .1) i.jumpUp = true; if (d > 1700 && d < 1712 || d > 1850 && d < 1860) i.boostHit = true; i._t = 0; }
  else { i.up = false; i.steer = 0; const tt = S.toGround(); if (o.trick !== false && S.air + tt > 1.15) { if (S.air < .1) S._plan = (S.air + tt > 1.9) ? 2 : 1; if (S._plan === 2 && S.flip < 5.6 && S.air < tt + S.air - .55) i.down = true; if (S._plan === 1 && Math.abs(S.spin) < 5.4 && tt > .4) i.steer = 1; if (tt > .35) i.grab = true; } }
  return i;
}
