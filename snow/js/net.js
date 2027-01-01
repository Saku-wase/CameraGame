// オンライン対戦: 接続、時計合わせ、位置の送受信。自分は自分の端末で、AI は代表の端末で計算し、ほかの人は届いた位置から今の位置を見積もって描く
import * as THREE from 'three';
import { height, normal, cx } from './world.js';
import { floorH, floorN } from './deck.js';
import { rails } from './park.js';
import { GRAB } from './sim.js';
import { RIVALS, LEVEL } from './race.js';
import { A, B } from './names.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), r2 = x => Math.round(x * 100) / 100, r3 = x => Math.round(x * 1000) / 1000, GK = [null, ...Object.keys(GRAB.name)], V3 = THREE.Vector3, N = new V3();
// 枠の番号ごとの色とウェア。人が埋めなかった枠には、同じ番号のライバルが AI として入る
const COL = ['#ffa04d', ...RIVALS.map(r => r.c)], SUIT = [null, ...RIVALS.map(r => r.st)], GRID = [-1.1, 1.1, -3.3, 3.3, -5.5, 5.5];
const name = i => i.split('-').map(Number), ok = s => /^\d+-\d+$/.test(s || ''); export const newName = () => (Math.random() * A.length | 0) + '-' + (Math.random() * B.length | 0), sayName = s => ok(s) ? A[name(s)[0]] + B[name(s)[1]] : '';
const enc = (S, t) => { const { p, v } = S; return [r3(t), r2(p.x), r2(p.y), r2(p.z), r2(v.x), r2(v.y), r2(v.z), r3(S.yaw), r3(S.lean), (S.on ? 1 : 0) | (S.crash > 0 ? 2 : 0) | (S.water ? 4 : 0) | (S.fin ? 8 : 0) | (S.boost > 0 ? 16 : 0) | (S.dashT > 0 ? S.dash > 0 ? 32 : 64 : 0), r3(S.spin), r3(S.flip), r2(S.sv), r2(S.fv), r2(S.brake), r2(S.tuck), r2(S.charge), r2(+S.sw || 0), r2(S.rv), S.tw, r2(+S.grab || 0), Math.max(0, GK.indexOf(S.gk)), S.rail ? rails.indexOf(S.rail) + 1 : 0, r2(S.slip)]; };

export class Net {
  constructor(cb) { this.cb = cb; this.on = false; this.ws = null; this.off = 0; this.rtt = 1e9; }
  get url() { return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/'; }
  /** 'q'=自動マッチング 'new'=部屋を作る それ以外=部屋番号 */
  open(where, n, k) { this.close(); this.tok = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join(''); this.me_ = { n, k }; this.where = where; this.tries = 0; this.room = null; this.dead = this.over = false; this.dial(where); }
  dial(where) {
    const ws = this.ws = new WebSocket(`${this.url}${where}?t=${this.tok}&n=${this.me_.n}&k=${this.me_.k}`); let up = 0; const to = setTimeout(() => ws.close(), 6000);
    ws.onopen = () => { up = 1; clearTimeout(to); this.rtt = 1e9; if (this.key) this.send({ t: 'me', key: this.key }); for (let i = 0; i < 4; i++) setTimeout(() => this.ping(), i * 350); };
    ws.onmessage = e => { if (ws === this.ws) this.get(JSON.parse(e.data)); };
    ws.onclose = e => { clearTimeout(to); if (ws !== this.ws) return; this.ws = null; if (this.over) return; if (this.on) return this.again(); if (e.code === 4000) { if (this.why === 'late' && this.where === 'q' && this.tries++ < 4) return this.dial('q'); return this.cb.fail(this.why); } this.cb.fail(up ? 'cut' : 'down'); };
  }
  /** レース中に切れたら、10 秒のあいだつなぎ直す */
  again() { const t = performance.now(); this.cutAt ||= t; if (t - this.cutAt > 10e3) { this.lose(); return; } this.cb.cut?.(); setTimeout(() => { if (this.on && !this.ws && !this.dead) this.dial(this.room.code); }, 900); }
  lose() { if (this.dead) return; this.dead = true; const R = this.race; for (const r of R.R) { if (r.S.hum) this.gone(r); else this.adopt(r); } this.cb.lost(); }
  ping() { this.send({ t: 'p', c: performance.now() }); }
  now() { return performance.now() + this.off; } /** スタートからの秒数 */ clock() { return (this.now() - this.T0) / 1000; }
  send(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); }
  close() { const w = this.ws; this.ws = null; if (w) { try { if (w.readyState === 1) w.send('{"t":"bye"}'); w.close(); } catch { } } this.on = false; this.room = null; this.cutAt = 0; if (this.race) { this.race.net = null; } }
  get(m) {
    const R = this.race; if (m.t === 'p') { const n = performance.now(), q = n - m.c; if (q < this.rtt) { this.rtt = q; this.off = m.s + q / 2 - n; } return; }
    if (m.t === 'no') { this.why = m.why; return; } if (m.t === 'room') { this.room = m; if (!this.on || this.over) this.cb.room(m); return; }
    if (m.t === 'go') { this.room = m; if (this.rtt > 1e8) this.off = m.now - performance.now(); this.T0 = m.T0; if (this.on && !this.over) { this.cutAt = 0; this.host = m.host; this.roles(); m.P.forEach((p, s) => p.out && this.gone(this.slot[s])); return this.cb.back?.(); } this.over = false; this.cutAt = 0; this.host = m.host; return this.cb.go(m); }
    if (!this.on) return; if (m.t === 's') { this.take(this.slot[m.s], m.a); for (const a of m.A || []) this.take(this.slot[a[0]], a.slice(1)); } else if (m.t === 'host') { this.host = m.s; this.roles(); } else if (m.t === 'gone') this.gone(this.slot[m.s], 1); else if (m.t === 'tab') { this.tab = m.T; for (const q of m.T) { const S = q.s === this.room.me ? R.me : this.slot[q.s]?.S; if (S && q.fin && !S.own) { S.time = q.fin; S.fin = true; } } if (m.end) this.over = true; this.cb.tab(m); }
    else if (m.t === 'rate') this.cb.rate(m); else if (m.t === 'who') { if (this.room.P[m.s]) Object.assign(this.room.P[m.s], { n: m.n, r: m.r }); const r = this.slot[m.s]; if (r && r.S.hum) { r.d.n = m.n; this.cb.who(r); } }
    else if (m.t === 'blast') { const r = this.slot[m.s]; if (r) this.cb.blast(r, R.blast(r.S)); } else if (m.t === 'hit') { const r = this.slot[m.s], b = this.slot[m.by]; if (r && b && r.S.own) R.shove(b.S, r.S, m.x, m.k * 4, m.b); }
  }
  /** レースの 6 人を、部屋の枠に割り当てる */
  seat(race, me, rider) {
    const m = this.room, P = m.P; this.race = race; race.net = this; this.on = true; this.tab = null; this.slot = []; this.acc = 0; this.fins = new Set(); race.L = LEVEL.pro; race.seed = m.seed; let k = 0;
    for (let s = 0; s < 6; s++) { if (s === m.me) { me.slot = s; me.hum = 1; race.put(me, GRID[s], 0); if (SUIT[s]) rider.setMode(me.kind, SUIT[s]); continue; } const r = race.R[k++], h = s < P.length, d = h ? { n: P[s].n, kind: P[s].k, c: COL[s], st: SUIT[s] || undefined, hum: 1 } : { ...RIVALS[s - 1], n: RIVALS[s - 1].n + ' AI' }; this.slot[s] = r; r.d = d; r.i = (s || 1) - 1; r.s = null; r.gone = 0; r.off = GRID[s]; r.S.reset(d.kind); r.S.hum = h ? 1 : 0; r.r.setMode(d.kind, d.st); race.put(r.S, GRID[s], 0); race.name.set(r.S, d); }
    this.roles();
  }
  roles() { const h = this.host === this.room.me; for (const r of this.race.R) { const own = !r.S.hum && (h || this.dead); if (own && !r.S.own && r.s) this.adopt(r); r.S.own = own; if (!own) r.inp = null; } this.race.me.own = true; }
  /** 代表を引き継ぐ: 届いていた位置から、この端末で滑らせる */
  adopt(r) { const S = r.S; if (S.own) return; const p = S.p.clone(), v = S.v.clone(), { yaw, dist, time, fin, go, kind } = S; S.reset(kind); S.p.copy(p); S.v.copy(v); Object.assign(S, { yaw, dist, time, fin, go, own: true }); S.gates.forEach(g => { g.hit = g.d < dist ? 2 : 0; }); const y = height(p.x, p.z); if (p.y < y + .4) S.p.y = Math.max(y, p.y); else S.on = false; r.s = null; r.inp = null; }
  gone(r, say) { if (!r || r.gone) return; r.gone = 1; r.S.out = 1; r.S.p.y = -900; r.S.dist = -50; r.S.go = false; if (say) this.cb.gone(r); }
  take(r, a) { if (!r || r.S.own || r.gone || r.s && a[0] < r.s[0]) return; const S = r.S; r.was = r.s ? S.p.clone() : null; r.s = a; r.new = 1; S.go = true; }
  /** 毎コマ: 届いた最後の位置と速さから、いまの位置を見積もる */
  pull(dt) {
    const t = this.clock(); for (const r of this.race.R) {
      const S = r.S, a = r.s; if (S.own) { if (S.fin && !this.fins.has(r)) { this.fins.add(r); this.send({ t: 'fin', s: this.slot.indexOf(r), v: r3(S.time) }); } continue; } if (r.gone || !a) continue;
      const f = a[9], on = !!(f & 1), age = clamp(t - a[0], 0, .6), rail = a[22] ? rails[a[22] - 1] : null, crash = !!(f & 2), q = crash ? 0 : age; let x = a[1] + a[4] * q, z = a[3] + a[6] * q, y = a[2] + a[5] * q; const wat = f & 4;
      if (on && !rail && !wat) y = Math.max(a[2] + floorH(x, z, y + .8) - floorH(a[1], a[3], a[2] + .8), floorH(x, z, y + .8)); else if (!on) y = Math.max(y - 4.9 * q * q, height(x, z));
      if (r.new) { r.new = 0; r.er = r.was ? r.was.sub(N.set(x, y, z)) : new V3(); if (r.er.length() > 9) r.er.set(0, 0, 0); } r.er.multiplyScalar(Math.exp(-6 * dt)); S.p.set(x, y, z).add(r.er); S.v.set(a[4], a[5] - (on ? 0 : 9.8 * q), a[6]); S.speed = S.v.length(); S.dist = -S.p.z; S.time = S.fin ? S.time : Math.max(0, t);
      const k = 1 - Math.exp(-13 * dt), go = (n, v) => { S[n] = Math.abs(v - S[n]) > 1.3 ? v : S[n] + (v - S[n]) * k; }; S.yaw = wrap(S.yaw + wrap(a[7] - S.yaw) * k); go('lean', a[8]); go('spin', a[10] + a[12] * q); go('flip', a[11] + a[13] * q); go('brake', a[14]); go('tuck', a[15]); go('charge', a[16]); go('slip', a[23]);
      if (on && !S.on) S.ev.push({ t: 'land', air: S.air, hit: Math.min(12, S.air * 7), sk: 0 }); if (!on && S.on && a[5] > 1) S.ev.push({ t: 'jump' }); if (crash && !(S.crash > 0)) S.ev.push({ t: 'crash', vx: a[4], vy: a[5], vz: a[6] }); if (!crash && S.crash > 0) S.ev.push({ t: 'respawn' }); if (f & 16 && !(S.boost > 0)) S.ev.push({ t: 'boost' }); const da = f & 32 ? 1 : f & 64 ? -1 : 0; if (da && !(S.dashT > 0)) S.ev.push({ t: 'dash', dir: da });
      S.air = on ? 0 : S.air + dt; S.on = on; S.crash = crash ? 1 : 0; S.water = wat ? 1 : 0; S.boost = f & 16 ? 1 : 0; S.dash = da; S.dashT = da ? 1 : 0; S.sv = a[12]; S.fv = a[13]; S.sw = a[17]; S.rv = a[18]; S.tw = a[19]; S.grab = a[20]; S.gk = GK[a[21]] || null; S.rail = rail; if (rail || wat || !on) S.n.set(0, 1, 0); else floorN(S.p.x, S.p.z, S.n, S.p.y + .5);
    }
  }
  finish(S) { this.acc = 9; this.push(0); this.send({ t: 'fin', v: r3(S.time) }); }
  /** 近くに人がいるときだけ細かく送る(無料枠の節約) */
  push(dt) {
    const R = this.race, t = this.clock(); if (!this.ws || t < 0 || this.over) return; this.acc += dt; const H = R.R.filter(r => r.S.hum && !r.gone), host = this.host === this.room.me, mine = host ? R.R.filter(r => r.S.own) : []; let g = 1e9; for (const h of H) { g = Math.min(g, Math.abs(h.S.dist - R.me.dist)); for (const a of mine) g = Math.min(g, Math.abs(h.S.dist - a.S.dist)); }
    if (this.acc < (!H.length ? 2 : g < 45 ? .1 : g < 130 ? .2 : .5) - .004) return; this.acc = 0; const o = { t: 's', a: enc(R.me, t) }; if (host) o.A = mine.map(r => { const s = this.slot.indexOf(r); return H.length ? [s, ...enc(r.S, t)] : [s, r3(t), 0, 0, r2(r.S.p.z)]; }); this.send(o);
  }
}
