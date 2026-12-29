// 滑りの計算。120Hz 固定ステップ。入力 → 傾き → 板のたわみ(旋回) → 速度
import * as THREE from 'three';
import { W, cx, width, height, normal } from './world.js';
import { rails, local, NAME, RAMP, PARK } from './park.js';
const G = 9.81, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, V3 = THREE.Vector3, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const KIND = {
  ski: { turn: 1.18, lean: 14, grip: 6.2, drag: .0046, tuck: .0023, fric: .026, pop: 3.3, spin: 5.9, flip: 5.4, water: .010 },
  board: { turn: 1.02, lean: 10, grip: 5.0, drag: .0050, tuck: .0027, fric: .024, pop: 4.0, spin: 7.0, flip: 5.0, water: .006 },
};
export class Sim {
  constructor(gates) { this.gates = gates; this.p = new V3(); this.v = new V3(); this.n = new V3(0, 1, 0); this.ev = []; this.buildGrid(); this.reset('ski'); }
  buildGrid() { this.grid = new Map(); const add = (x, y, z, r, k) => { const q = (x >> 3) + ',' + (z >> 3); (this.grid.get(q) || this.grid.set(q, []).get(q)).push([x, y, z, r, k, 0]); }; const T = W.trees, R = W.rocks; for (let i = 0; i < T.length; i += 4) add(T[i], T[i + 1], T[i + 2], .20 * T[i + 3], 0); for (let i = 0; i < R.length; i += 4) add(R[i], R[i + 1], R[i + 2], R[i + 3] * .72, 1); }
  reset(kind) { Object.assign(this, { kind, K: KIND[kind], yaw: 0, lean: 0, lv: 0, on: true, air: 0, spin: 0, flip: 0, sv: 0, fv: 0, grab: 0, grabT: 0, charge: 0, speed: 0, slip: 0, score: 0, flow: 0, boost: 0, combo: 1, comboT: 0, time: 0, dist: 0, max: 0, fin: false, crash: 0, near: 0, gateN: 0, tricks: 0, bestTrick: null, bestAir: 0, carve: 0, carveS: 0, bump: 0, water: 0, brake: 0, tuck: 0, inv: 0, tw: 0, airTime: 0, offT: 0, go: false, launchY: 0, miss: 0, idle: 0, latch: 0, streak: 0, jd: 0, sw: 0, sw0: 0, rv: 0, rail: null, rs: 0, rl: 0, ry: 0, rq: 0, rsp: 0, rD: [0, 0, 0], sd: 1, last: null, lastT: 0, press: 0, railM: 0, railN: 0, park0: -1, parkP: 0, medal: 0, gp: 0, onT: 0, rep: {}, rp: null, vp: 0 }); const d = 6; this.p.set(cx(d), 0, -d); this.p.y = height(this.p.x, this.p.z); this.v.set(0, 0, 0); normal(this.p.x, this.p.z, this.n); this.gates.reset(); this.ev.length = 0; }
  emit(t, o = {}) { this.ev.push({ t, ...o }); }
  addScore(n, label, big = 0) { const s = Math.round(n * this.combo); this.score += s; if (label) this.emit('score', { label, pts: s, big, combo: this.combo }); }
  addFlow(x) { this.flow = clamp(this.flow + x, 0, 1); }
  bumpCombo() { this.combo = Math.min(8, this.combo + 1); this.comboT = 8; }
  /** i: {steer,-1..1 (右が+) up, down, jump, grab, boost} */
  step(dt, i) {
    const { p, v, n, K } = this; this.li = i; this.dt_ = dt; if (this.crash > 0) { this.time += dt; this.crash -= dt; if (this.crash <= 0 || this.crash < 1 && (i.jumpUp || i.up || i.boostHit)) this.respawn(); return; } if (!this.go) return; if (!this.fin) this.time += dt; if (this.rail) return this.grind(dt, i); this.press *= 1 - dt * 8; const gd = i.grab && !this.gp; this.gp = i.grab; this.onT = this.on ? this.onT + dt : 0; if (this.on && Math.abs(this.rv) < .3 && this.onT > .3 && (gd && !i.jump && !this.fin || this.fin && this.sw)) this.pivot(this.tw || 1); { const q = Math.min(Math.abs(this.rv), Math.min(7.5, Math.abs(this.rv) * 8 + .4) * dt); this.rv -= Math.sign(this.rv) * q; } this.inv = Math.max(0, this.inv - dt); this.bump = 0;
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 1; const h0 = height(p.x, p.z); this.water = 0; const d = -p.z; let gy = h0; if (h0 < W.m.waterY && d > 1700 && d < 2040) { gy = W.m.waterY - .02; this.water = 1; }
    const hs = Math.hypot(v.x, v.z); let s = clamp(i.steer, -1, 1); if (this.fin) { s = 0; }
    // 手を離しているときは、ゆるくコースの真ん中へ
    this.idle = Math.abs(s) < .05 && !i.jump && !i.up && !i.down ? this.idle + dt : 0; if (this.idle > 1.5 && this.on && !this.fin) { const la = 12 + hs, tx = cx(d + la) + (d > 820 && d < 1310 ? 13 * Math.sin((d + la) / 38) : 0); s = clamp(wrap(Math.atan2(tx - p.x, la) - Math.atan2(v.x, -v.z)) * 1.6, -.3, .3); }
    // レールの正面にいるときは、入り口へ軽く寄せる
    if (this.on && !this.fin && Math.abs(i.steer) < .35 && hs > 5) for (const r of rails) { const [a, b] = local(r, p); if (a > -42 && a < -RAMP && Math.abs(b) < 3.4) { const la = Math.max(9, -a), ax = r.x0 - r.tx * RAMP * .5, az = r.z0 - r.tz * RAMP * .5; s = clamp(wrap(Math.atan2(ax - p.x + r.tx * Math.max(0, 9 + a), la) - Math.atan2(v.x, -v.z)) * 3, -.5, .5); } }
    // コースの外へ出すぎない見えない手助け
    const u = p.x - cx(d), w = width(d); const ex = Math.abs(u) - w * 1.05; if (ex > 0) { const f = clamp(ex / 16, 0, 1); if (this.on) s = clamp(s + Math.sign(u) * -f * 1.3, -1, 1); }
    if (this.on) {
      if (this.water) n.set(0, 1, 0); else normal(p.x, p.z, n); const rough = !this.water && ex > 4 ? 1 : 0;
      const tl = s * (0.55 + .42 * clamp(hs / 24, 0, 1)); this.lv += ((tl - this.lean) * K.lean * K.lean * .85 - this.lv * K.lean * 1.5) * dt; this.lean += this.lv * dt; // lean は右+
      this.charge = i.jump ? Math.min(1, this.charge + dt * 2.1) : this.charge; this.tuck += ((i.up && !i.down ? 1 : 0) - this.tuck) * dt * 6; const fin = this.fin ? 1 : 0; this.brake += ((i.down ? 1 : 0) - this.brake) * dt * 8;
      const rate = this.lean * K.turn * (this.sw ? .92 : 1) * lerp(1.75, .92, clamp(hs / 32, 0, 1)) * (1 + this.brake * .5); this.yaw += rate * dt; // yaw: 0 = -z 方向, + = 右
      const va = Math.atan2(v.x, -v.z); if (hs > 1) { const a = wrap(va - this.yaw); this.yaw += a * dt * (Math.abs(s) < .1 ? 3.2 : .5); }
      if (Math.abs(s) < .05 && !fin) { const fx = n.x, fz = n.z; if (Math.hypot(fx, fz) > .05) { const fa = Math.atan2(fx, -fz); this.yaw += clamp(wrap(fa - this.yaw), -1, 1) * dt * .22; } } this.yaw = clamp(wrap(this.yaw), -1.9, 1.9);
      // 重力の斜面成分
      v.y -= G * dt; const vn = v.dot(n); if (vn < 0) v.addScaledVector(n, -vn); else if (vn < 2.2 && this.airTime < .02) v.addScaledVector(n, -vn * Math.min(1, dt * 30));
      const f = new V3(Math.sin(this.yaw), 0, -Math.cos(this.yaw)); f.addScaledVector(n, -f.dot(n)).normalize(); const r = new V3().crossVectors(f, n); const vf = v.dot(f), vs = v.dot(r); this.slip = vs; const gr = K.grip * (this.brake > .3 ? .55 : 1) * (this.water ? .45 : 1); const k = 1 - Math.exp(-gr * dt);
      v.addScaledVector(r, -vs * k); const keep = (1 - this.brake) * .94; const nf = Math.sqrt(Math.max(0, vf * vf + (vs * vs - (vs * (1 - k)) ** 2) * keep)); v.addScaledVector(f, (vf >= 0 ? nf : vf) - vf);
      const sp = v.length(); if (sp > .01) { let a = lerp(K.drag, K.tuck, this.tuck) * sp * sp + K.fric * G * n.y; if (rough) a += .035 * sp * sp * clamp(ex / 20, 0, 1) + 1.5; if (this.water) a = Math.max(0, sp - 23) * (this.kind === 'board' ? .10 : .13) + this.brake * 4; a += this.brake * 8.5; if (fin) a += 3.5 + sp * .35; v.multiplyScalar(Math.max(0, 1 - a * dt / sp)); }
      if (this.boost > 0) { this.boost -= dt; v.addScaledVector(f, (this.water ? 11 : 8.5) * dt); } if (this.water && hs < 23 && !this.brake) v.addScaledVector(f, 5 * dt); if (d > 1640 && d < 1800 && hs < 25 && !this.brake) v.addScaledVector(f, 6 * dt); if (sp > 33) this.addFlow(dt * .022); if (hs < 7 && !this.brake && !fin) v.addScaledVector(f, 5.2 * dt);
      // カービング: 深く傾けて回り続けるとフローと得点
      const c = clamp((Math.abs(this.lean) - .42) / .4, 0, 1) * clamp((hs - 9) / 10, 0, 1) * (1 - this.brake); this.carve = c; if (c > .25) { this.carveS += c * hs * dt; this.addFlow(c * dt * .085); } else if (this.carveS > 14) { const q = this.carveS; this.addScore(q * 11, q > 34 ? 'ディープカーブ' : 'カービング'); if (q > 34) this.bumpCombo(); this.carveS = 0; } else if (c < .05) this.carveS = 0;
      if (i.jumpUp) { const pw = K.pop * (.55 + .85 * this.charge); v.y += pw; v.addScaledVector(n, .4); this.charge = 0; this.take(); this.jd = 1; this.emit('jump', { pw }); }
      this.airTime = 0;
    } else {
      v.y -= G * dt * .92; this.air += dt; this.airTime += dt; v.multiplyScalar(1 - .012 * dt); this.lean *= 1 - dt * 3;
      if (i.jumpUp && !this.jd && this.air < .13) { const pw = K.pop * (.55 + .85 * this.charge); v.y += pw; this.jd = 1; this.emit('jump', { pw }); } if (this.air > .13) this.charge = 0; if (!i.up && !i.down) this.latch = 0; const iu = i.up && !this.latch, id = i.down && !this.latch; const tt = this.toGround(), free = Math.abs(s) < .15, ff = !iu && !id || tt < .42 && Math.abs(wrap(this.flip)) < 1.6; const tsv = s * K.spin; this.sv += (tsv - this.sv) * dt * (free ? 4 : 7); const tf = (ff ? 0 : id ? 1 : iu ? -1 : 0) * K.flip; this.fv += (tf - this.fv) * dt * (ff ? 2.2 : 6.5); // down=バック, up=フロント
      if (free && this.air > .2) { const g = Math.round(this.spin / Math.PI) * Math.PI; const need = (g - this.spin) / Math.max(tt, .16); if (tt < .75) this.sv = lerp(this.sv, clamp(need, -9, 9), Math.min(1, dt * 14)); } if (ff) { const g = Math.round(this.flip / (2 * Math.PI)) * 2 * Math.PI; const need = (g - this.flip) / Math.max(tt, .16); if (tt < .8) this.fv = lerp(this.fv, clamp(need, -8, 8), Math.min(1, dt * 14)); }
      this.spin += this.sv * dt; this.flip += this.fv * dt; const gb = i.grab && this.air > .12; this.grab += ((gb ? 1 : 0) - this.grab) * dt * 9; if (gb) this.grabT += dt; if (this.boost > 0) this.boost -= dt; n.lerp(new V3(0, 1, 0), dt * 1.2).normalize(); this.carve = 0;
    }
    p.addScaledVector(v, dt); this.speed = v.length(); this.max = Math.max(this.max, this.speed); this.tw = clamp(this.tw + (s - this.tw) * dt * 7, -1, 1);
    let h1 = height(p.x, p.z), wet = 0; if (h1 < W.m.waterY && -p.z > 1700 && -p.z < 2040) { h1 = W.m.waterY - .02; wet = 1; }
    if (this.on) { const gap = p.y - h1; if (gap > .05) { const nn = normal(p.x, p.z, new V3()), sep = v.dot(nn); if (gap > .30 || sep > 1.6) { this.take(); } else p.y = lerp(p.y, h1, Math.min(1, dt * 26)); } else p.y = Math.max(h1, lerp(p.y, h1, .5)); }
    else if (p.y <= h1 && this.air > .06) this.land(h1, wet);
    if (this.crash <= 0) this.tryRail(h1); if (this.rail) return;
    if (i.boostHit && this.flow >= .33 && !this.fin && this.boost < .5) { this.flow -= .33; this.boost += 1.5; this.emit('boost'); }
    this.hits(dt); this.after(); if (!this.fin && this.dist > W.m.finish) { this.fin = true; this.carveS = 0; this.emit('finish'); }
    if (this.speed < 1.2 && !this.fin) { this.offT += dt; if (this.offT > 4) { this.crash = .01; } } else this.offT = 0;
  }
  after() { this.passGates(); const d = this.dist = -this.p.z; if (this.park0 < 0 && d > PARK.d0 && d < PARK.d1) this.park0 = this.score; else if (this.park0 >= 0 && !this.medal && d > PARK.d1 && this.on && !this.rail) { this.parkP = this.score - this.park0; this.medal = 1 + PARK.medal.filter(m => this.parkP >= m).length; this.emit('park', { pts: this.parkP, medal: this.medal - 1 }); } }
  // ---------- レール・ボックス ----------
  tryRail(h1) {
    const { p, v } = this; if (this.fin || this.inv > .8) return; const hs = Math.hypot(v.x, v.z); for (const r of rails) {
      if (Math.abs(p.z - r.z0) > 60) continue; const [s, l] = local(r, p); if (s < -RAMP || s > r.L - 1) continue; const al = (v.x * r.tx + v.z * r.tz) / (hs + .01), y = r.y(s), a = Math.abs(l); if (r === this.last && this.time - this.lastT < .5) continue;
      if (al > .8 && hs > 4 && (s < .6 && this.on && a < 1.35 || !this.on && this.air > .1 && a < r.w + .95 && p.y < y + .10 && p.y > y - (s < 2 ? .6 : .3) && v.y < 1.5)) { this.mount(r, s, l, y); return; }
      if (!this.on && a < r.w + 1.2 && p.y > y && p.y < y + 2.2 && v.y < 0) { const q = l * Math.min(1, 3.5 * this.dt_); p.x += r.tz * q; p.z -= r.tx * q; } // 真上から降りるときの吸い付き
      if (s > .3 && a < r.w + .30 && p.y < y - .2 && r.t !== 'rainbow') { const sg = l < 0 ? -1 : 1, q = r.w + .30 - a, vl = -v.x * r.tz + v.z * r.tx; p.x -= r.tz * sg * q; p.z += r.tx * sg * q; if (vl * sg < 0) { v.x += r.tz * vl; v.z -= r.tx * vl; } }
    }
  }
  mount(r, s, l, y) {
    const { p, v } = this, dy = p.y - y, was = this.on; this.rail = r; if (!was) { this.land(p.y, 0); if (this.crash > 0) { this.rail = null; return; } }
    if (Math.abs(this.lean) > .1) this.sd = Math.sign(this.lean); this.spin = wrap(this.rv); this.rv = 0; this.rs = s; this.rl = l; this.ry = dy; this.rsp = Math.max(6, v.x * r.tx + v.z * r.tz); this.rD = [0, 0, 0]; this.rq = 0; this.press = 0; this.carveS = 0; this.lean = this.lv = 0; this.emit('rail', { kind: r.t, s });
  }
  grind(dt, i) {
    const { p, v, n, K } = this, r = this.rail; const e = .25, ty = (r.y(this.rs + e) - r.y(this.rs - e)) / (2 * e), c = 1 / Math.hypot(1, ty); if (this.comboT > 0) this.comboT = Math.max(3, this.comboT - dt); this.bump = 0; this.water = 0; this.carve = 0; this.slip = 0; this.air = this.airTime = 0; this.inv = Math.max(0, this.inv - dt);
    this.brake += ((i.down && i.grab ? 1 : 0) - this.brake) * dt * 8; this.tuck *= 1 - dt * 6; this.charge = i.jump ? Math.min(1, this.charge + dt * 2.4) : this.charge; const boost = this.boost > 0 ? 6 : 0; if (boost) this.boost -= dt; if (i.boostHit && this.flow >= .33 && this.boost < .5) { this.flow -= .33; this.boost += 1.5; this.emit('boost'); }
    this.rsp = Math.max(6, this.rsp + (-G * ty * c - .45 - .0030 * this.rsp ** 2 + boost) * dt); this.rs += this.rsp * c * dt; this.rl *= Math.exp(-10 * dt); this.ry *= Math.exp(-13 * dt); const s = this.rs;
    p.set(r.x0 + r.tx * s - r.tz * this.rl, r.y(Math.min(s, r.L)) + this.ry, r.z0 + r.tz * s + r.tx * this.rl); v.set(r.tx * c, ty * c, r.tz * c).multiplyScalar(this.rsp); n.set(-r.tx * ty * c, c, -r.tz * ty * c); this.speed = this.rsp; this.max = Math.max(this.max, this.speed); this.yaw += wrap(r.yaw - this.yaw) * Math.min(1, dt * 12); this.lean *= 1 - dt * 8;
    // ← → で板を横に。スキーは細いレールでは最初から横向き
    const st = clamp(i.steer, -1, 1); if (Math.abs(st) > .3) this.sd = Math.sign(st); const auto = this.kind === 'ski' && r.w < .3, tg = s < -.6 ? 0 : Math.abs(st) > .3 ? st * 1.45 : auto ? this.sd * 1.40 : 0; this.spin += (tg - this.spin) * (1 - Math.exp(-9 * dt)); this.sv = 0; this.tw += (st - this.tw) * dt * 7; const pr = s > 0 ? (i.up ? 1 : 0) - (i.down ? 1 : 0) : 0; this.press += (pr - this.press) * (1 - Math.exp(-9 * dt));
    if (s > 0) { const q = Math.abs(this.press) > .5 ? 2 : Math.abs(this.spin) > .9 ? 1 : 0, m = this.rsp * dt; this.rD[q] += m; if (q === 2) this.rq = Math.sign(this.press); this.railM += m; this.addFlow(dt * .05); }
    if (i.jumpUp && s > -1) { const pw = K.pop * (.55 + .85 * this.charge); this.offRail(); v.y += pw; this.sv = st * K.spin * .6; this.jd = 1; this.charge = 0; this.emit('jump', { pw }); } else if (s >= r.L) this.offRail(); this.after();
  }
  offRail() {
    const r = this.rail, D = this.rD, m = D[0] + D[1] + D[2], sp = this.spin; this.rail = null; this.last = r; this.lastT = this.time; this.take(); this.spin = sp; this.sv = 0; if (m < 3) return; this.railN++;
    const q = D[2] > m * .3 ? 2 : D[1] > m * .35 ? 1 : 0, nm = q === 2 ? (this.rq > 0 ? 'ノーズプレス' : 'テールプレス') : q === 1 ? (this.kind === 'board' ? 'ボードスライド' : 'レールスライド') : this.kind === 'board' ? '50-50' : 'ストレート', full = m > r.L * .85, key = nm + r.t, k = this.rep[key] = (this.rep[key] || 0) + 1;
    this.addScore((D[0] * 16 + D[1] * 28 + D[2] * 40) * (full ? 1.4 : 1) * [1, .8, .6][Math.min(2, k - 1)], `${NAME[r.t]} ${nm} ${Math.round(m)}m`, 1); if (q || full) this.bumpCombo(); this.comboT = Math.max(this.comboT, 5); this.addFlow(full ? .12 : .05); if (full) this.emit('perfect');
  }
  // 体の向き(進行方向に対する右回りの角度)。sw=1 は後ろ向き滑走、rv は着地や雪上ターンの残り
  body() { return this.sw * Math.PI + this.spin + this.rv; }
  pivot(dir) { this.sw ^= 1; this.rv = wrap(this.rv + Math.PI); if (dir > 0 && this.rv > 0) this.rv -= 2 * Math.PI; else if (dir < 0 && this.rv < 0) this.rv += 2 * Math.PI; this.emit('pivot', { sw: this.sw }); }
  toGround() { let t = 0; const { p, v } = this; for (let k = 0; k < 16; k++) { t += .1; const x = p.x + v.x * t, z = p.z + v.z * t, y = p.y + v.y * t - .5 * G * .92 * t * t; if (y < Math.max(height(x, z), (-z > 1700 && -z < 2040) ? W.m.waterY : -1e9)) return t; } return 1.7; }
  take() { this.on = false; this.jd = 0; this.latch = this.li && (this.li.up || this.li.down) ? 1 : 0; this.air = 0; this.spin = 0; this.flip = 0; this.sw0 = this.sw; this.sv = this.lean * 1.0; this.fv = 0; this.grabT = 0; this.launchY = this.p.y; if (this.p.z < -1990 && this.p.z > -2034) { const q = Math.hypot(this.v.x, this.v.z), m = 33; if (q > m) { this.v.x *= m / q; this.v.z *= m / q; } } this.yaw0 = this.yaw; this.carveS = 0; const t = this.toGround(); this.emit('take', { eta: t }); }
  land(h, wet) {
    const { p, v } = this; const nn = wet ? new V3(0, 1, 0) : normal(p.x, p.z, new V3()); p.y = h; const hit = -v.dot(nn); const sp = wrap(this.spin), half = Math.abs(wrap(this.spin * 2)) / 2, fl = Math.abs(wrap(this.flip)); this.on = true; this.n.copy(nn); this.bump = clamp(hit * .07, 0, 1.4); const air = this.air; this.air = 0; this.airTime = 0; this.grab = 0;
    const big = Math.abs(this.spin) > 1.2 || Math.abs(this.flip) > 1.2; if (air > .3 && (half > 1.05 && !this.rail || fl > 1.15 || hit > 27 && !(p.z < -2020 && p.z > -2340))) return this.wipe('着地失敗'); const hv = hit > 17.5; if (hv) v.multiplyScalar(.88);
    const turns = Math.round(Math.abs(this.spin) / Math.PI) * 180, flips = Math.round(Math.abs(this.flip) / (2 * Math.PI)); this.bestAir = Math.max(this.bestAir, air); const clean = half < .30 && fl < .38, fdir = this.flip; { const q = Math.round(this.spin / Math.PI); this.rv = wrap(this.rv + this.spin - q * Math.PI); if (q & 1) this.sw ^= 1; } this.spin = 0; this.flip = 0;
    if (air > .55) { const N = []; if (this.sw0 && (flips || turns >= 180 || this.grabT > .25)) N.push('スイッチ'); if (flips) N.push((flips > 1 ? (flips > 2 ? 'トリプル' : 'ダブル') : '') + (fdir >= 0 ? 'バック' : 'フロント') + 'フリップ'); if (turns >= 180) N.push(String(turns)); if (this.grabT > .25) N.push(this.kind === 'board' ? 'インディグラブ' : 'セーフティグラブ'); if (!N.length) N.push(air > 1.7 ? 'ビッグエア' : 'エア'); const plain = !flips && turns < 180 && this.grabT <= .25, key = N.join(' '), rn = this.rep[key] = (this.rep[key] || 0) + 1, pts = [1, .6, .35, .2][Math.min(3, rn - 1)] * (air * 140 + turns * 1.9 + flips * 620 + Math.min(this.grabT, 2.2) * 260) * (plain ? 1 : 1 + .2 * this.sw0 + .15 * this.sw); const name = N.join(' '); this.addScore(pts * (clean ? 1.35 : 1), name, 1); if (clean) this.emit('perfect'); this.tricks++; if (!this.bestTrick || pts > this.bestTrick.p) this.bestTrick = { n: name, p: pts }; if (air > .9 && !plain) this.bumpCombo(); if (air > .9) { this.addFlow(clean ? .24 : .12); const s2 = v.length(); if (clean && !hv && s2 < 38) v.multiplyScalar(Math.min(38, s2 + 1.5) / s2); } }
    this.v.addScaledVector(nn, Math.max(0, -this.v.dot(nn))); this.emit('land', { hit, air, clean, wet, sw: this.sw }); this.grabT = 0;
  }
  hits(dt) { const { p, v } = this, X = p.x >> 3, Z = p.z >> 3, sp = Math.hypot(v.x, v.z); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = this.grid.get((X + a) + ',' + (Z + b)); if (L) for (const o of L) { const dx = p.x - o[0], dz = p.z - o[2], r = Math.hypot(dx, dz), top = o[4] ? o[1] + o[3] * .9 : o[1] + 9; if (p.y > top) continue; const R = o[3] + .26;
      if (r < R && !this.inv) { const nx = dx / r, nz = dz / r, vn = v.x * nx + v.z * nz; if (vn < 0) { if (-vn > 7.5 && -vn / (sp + .01) > .45) return this.wipe(o[4] ? '岩に衝突' : '木に衝突', nx, nz); v.x -= nx * vn * 1.35; v.z -= nz * vn * 1.35; p.x = o[0] + nx * R; p.z = o[2] + nz * R; v.multiplyScalar(.86); this.emit('scrape'); this.combo = 1; } }
      else if (r < o[3] + 1.75 && sp > 13 && this.time - o[5] > 4 && dz * v.z > 0) { o[5] = this.time + 1e-3; this.near++; this.addScore(120, 'ニアミス'); this.addFlow(.07); this.comboT = Math.max(this.comboT, 3.5); if (this.near % 3 === 0) this.bumpCombo(); this.emit('near', { side: Math.sign(o[0] - p.x), tree: !o[4], x: o[0], y: o[1], z: o[2] }); } } } }
  passGates() { const d = -this.p.z; for (const g of this.gates) if (!g.hit && d > g.d) { g.hit = Math.abs(this.p.x - g.x) < g.h + .5 ? 1 : 2; if (g.hit === 1) { g.t = 1; this.gateN++; this.streak++; this.addScore(300 + 100 * Math.min(this.streak, 8), this.streak > 1 ? 'フラッグ ' + this.streak + '連続' : 'フラッグ'); this.addFlow(.10); this.comboT = Math.max(this.comboT, 5); if (this.gateN % 3 === 0) this.bumpCombo(); this.emit('gate', { n: this.gateN }); } else if (g.d - d > -30) { this.miss++; this.streak = 0; } } }
  wipe(why, nx = 0, nz = 0) { if (this.inv || this.fin) return; this.rail = null; this.emit('crash', { why, vx: this.v.x, vy: this.v.y, vz: this.v.z, nx, nz }); this.crash = 1.75; this.streak = 0; this.vp = Math.hypot(this.v.x, this.v.z); this.rp = null; this.combo = 1; this.comboT = 0; this.flow *= .5; this.boost = 0; this.falls = (this.falls || 0) + 1; }
  respawn() { const q = this.rp || this.p, d = Math.min(W.m.finish - 12, Math.max(-this.p.z, -q.z) + 3), sv = Math.max(17, Math.min(30, this.vp * .7)); let x = cx(d) * .5 + q.x * .5; const g = this.gates.find(g => g.d > d); if (d > 800 && d < 1420) x = cx(d) + 13 * Math.sin(d / 38); if (d > 1420 && d < 2060) x = cx(d); this.p.set(x, height(x, -d) + .02, -d); if (d > 1790 && d < 2030) this.p.y = Math.max(this.p.y, W.m.waterY); const nx = g && g.d - d < 120 ? g.x : cx(d + 40); this.yaw = Math.atan2(nx - x, 40); this.v.set(Math.sin(this.yaw) * sv, -2, -Math.cos(this.yaw) * sv); this.on = true; this.rail = null; this.sw = this.rv = 0; this.spin = this.flip = this.lean = this.lv = 0; this.crash = 0; this.inv = 1.6; this.offT = 0; normal(x, -d, this.n); this.emit('respawn'); }
}
// 自動操縦(タイトル画面のデモと動作テスト用)
export function bot(S, o = {}) {
  const { p, v } = S, d = -p.z, sp = S.speed, la = 10 + sp * .95; const g = S.gates.find(g => g.d > d + 5 && g.d < d + 90); let tx; const lx = d + la; if (g) { const t = clamp((lx - d) / (g.d - d), 0, 1); tx = lerp(p.x, g.x, t); if (d > 820 && d < 1310) tx = cx(lx) + 13 * Math.sin(lx / 38); } else tx = cx(lx) + (d > 820 && d < 1310 ? 13 * Math.sin(lx / 38) : 0);
  if (o.wide && !(d > 780 && d < 2060)) tx = cx(lx) + Math.sin(d / 34) * Math.min(width(lx) * .5, 17);
  if (S.rail) { const q = S.rs / S.rail.L, end = S.rail.L - S.rs; return { steer: o.plain ? 0 : q < .55 ? S.sd : 0, up: !o.plain && q > .55, down: false, jump: end < sp * .45, jumpUp: end < sp * .05 && S.charge > .1, grab: false, boostHit: false }; }
  if (o.rail !== false && S.on) { let b = null; for (const r of rails) { const [a, l] = local(r, p); if (a < -RAMP && a > -75 && Math.abs(l) < -a * .32 && (!b || Math.abs(l) < Math.abs(b[1]))) b = [r, l, a]; } if (b && !(g && g.d - d < 14)) tx = p.x + (b[0].x0 - b[0].tx * RAMP - p.x) * clamp(la / Math.max(8, -b[2] - 16), 0, 2.2); }
  let av = 0; const a0 = Math.atan2(v.x, -v.z); for (let t = .15; t < 1.5; t += .12) { const x = p.x + v.x * t, z = p.z + v.z * t; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = S.grid.get(((x >> 3) + a) + ',' + ((z >> 3) + b)); if (L) for (const q of L) { const dx = x - q[0], dz = z - q[2], r = Math.hypot(dx, dz), R = q[3] + 1.5; if (r < R) { const side = (q[0] - p.x) * Math.cos(a0) + (q[2] - p.z) * Math.sin(a0); av += (side > 0 ? -1 : 1) * (R - r) / R * (1.7 - t); } } } }
  const want = Math.atan2(tx - p.x, la); let st = clamp(wrap(want - a0) * 2.6 + clamp(av, -2, 2) * 1.2, -1, 1); const i = { steer: st, up: sp < 30 && Math.abs(st) < .5, down: false, jump: false, jumpUp: false, grab: false, boostHit: false };
  if (S.on) { for (const [kd, ku, kh] of W.m.kick) { const r = kd - d; if (r > 0 && r < 16 && Math.abs(p.x - cx(kd) - ku) < 9) i.jump = true; if (r > 0 && r < sp * .05 && S.charge > .1) i.jumpUp = true; } if (d > 2005 && d < 2022) i.jump = true; if (d > 2020 && d < 2024 && S.charge > .1) i.jumpUp = true; if (d > 1700 && d < 1712 || d > 1850 && d < 1860) i.boostHit = true; i._t = 0; }
  else { i.up = false; i.steer = 0; const tt = S.toGround(); if (o.trick !== false && S.air + tt > 1.15) { if (S.air < .1) S._plan = (S.air + tt > 1.9) ? 2 : 1; if (S._plan === 2 && S.flip < 5.6 && S.air < tt + S.air - .55) i.down = true; if (S._plan === 1 && Math.abs(S.spin) < 5.4 && tt > .4) i.steer = 1; if (tt > .35) i.grab = true; } }
  return i;
}
