// レース: ライバル5人を、プレイヤーと同じ物理(Sim)で実際に滑らせる。順位・スリップストリーム・体当たり・スタートダッシュ
import * as THREE from 'three';
import { W, cx, width, height, normal, inForest, inSec } from './world.js';
import { Sim, bot } from './sim.js';
import { Rider } from './rider.js';
const V3 = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// aggr=体当たりの頻度 trick=技を出す wob=ラインの乱れ pace=地力の差(m/s²)
export const RIVALS = [
  { n: 'ハヤテ', kind: 'ski', c: '#ffd23c', st: ['#f0b400', '#20242c', '#ffffff', '#20242c', '#e8e8e8', '#20242c'], pace: .30, aggr: .15, trick: 0, wob: .2 },
  { n: 'ガルド', kind: 'board', c: '#ff6a5e', st: ['#a3161c', '#1c1c20', '#ff8a5a', '#1c1c20', '#3a3a3e', '#8d1218'], pace: .12, aggr: 1, trick: 0, wob: .5 },
  { n: 'ミオ', kind: 'board', c: '#ff9ddb', st: ['#d44a9c', '#f2e9f0', '#7de0e6', '#4a4f7a', '#f4f4f4', '#d44a9c'], pace: 0, aggr: .2, trick: 1, wob: .5 },
  { n: 'ソラ', kind: 'ski', c: '#7fd0ff', st: ['#1f6fd0', '#eef3f8', '#ffe14a', '#1a2f5c', '#eef3f8', '#1f6fd0'], pace: -.12, aggr: .3, trick: 0, wob: .7 },
  { n: 'トウマ', kind: 'ski', c: '#9be37a', st: ['#2f8a3c', '#1f2a22', '#c8f04a', '#2b3a2e', '#d8dcd4', '#2f8a3c'], pace: -.28, aggr: .4, trick: 1, wob: 1 },
];
/** ライバルごとに得意な道(LANE の番号)。0 番手は真ん中を速く滑る */
const PATHS = [[1, 5, 11], [0, 2, 4, 7, 8, 10], [1, 3, 5, 7, 9], [0, 3, 5, 6, 9, 11], [2, 4, 6, 8, 10]];
export const LEVEL = {
  rookie: { n: 'ルーキー', base: -3.0, rub: .9, boost: .12, aggr: .4, wob: 1, nerve: 0, dash: .2, sw: 0 },
  pro: { n: 'プロ', base: -.95, rub: .7, boost: .45, aggr: .8, wob: .5, nerve: .5, dash: .55, sw: .5 },
  legend: { n: 'レジェンド', base: .0, rub: .4, boost: .75, aggr: 1.2, wob: .2, nerve: 1, dash: .9, sw: 1 },
};
const SLOT = [-3, 3, -5.6, 5.6, 0], ROW = [0, 0, 0, 0, 5];
export class Race {
  constructor(o) { // {sim, G, scene, shadow, body, gear, tex}
    this.me = o.sim; this.on = false; this.level = 'pro'; this.R = RIVALS.map((d, i) => {
      const g = o.G.map(q => ({ d: q.d, x: q.x, h: q.h, hit: 0, t: 0 })); g.reset = () => g.forEach(q => q.hit = 0); const S = new Sim(g, o.sim.grid); S.ai = 1; S.own = true; const r = new Rider(o.scene, o.shadow, o.body, o.gear, o.tex); r.setMode(d.kind, d.st); r.show(false);
      return { d, i, S, r, c: { tilt: 0, pop: 0, em: 0 }, off: 0, offT: 0, atk: 0, cd: 0, inp: null, sk: 0 };
    }); this.all = [o.sim, ...this.R.map(r => r.S)]; this.name = new Map(this.R.map(r => [r.S, r.d]));
  }
  start(level) {
    this.net = null; this.R.forEach((r, i) => { const d = RIVALS[i]; if (r.d !== d || r.gone || r.S.hum) { r.d = d; r.r.setMode(d.kind, d.st); this.name.set(r.S, d); } r.i = i; r.gone = 0; Object.assign(r.S, { own: true, hum: 0, out: 0 }); }); Object.assign(this.me, { own: true, hum: 1, out: 0 });
    this.on = true; this.level = level; this.L = LEVEL[level]; this.seed = (Math.random() * 1e6 | 0) + 1; this.t = 0; this.place = 6; this.order = this.all; this.lead = null; this.shoveT = 0; this.ev = [];
    this.R.forEach((r, i) => { r.S.reset(r.d.kind); r.S.falls = 0; this.put(r.S, SLOT[i], ROW[i]); Object.assign(r, { off: SLOT[i], offT: 2 + this.rn() * 2, atk: 0, cd: 5 + this.rn() * 5, inp: null }); Object.assign(r.c, { tilt: 0, pop: 0, em: 0, fake: null, hit: null, prev: null }); });
    this.put(this.me, 0, 0); for (const S of this.all) { S.push = 0; S.draft = 0; S.dT = 0; S.hitT = 0; } this.last = this.rank();
  }
  stop() { this.on = false; this.R.forEach(r => { r.r.show(false); r.vis = false; }); for (const S of this.all) S.push = S.draft = 0; }
  /** 途中から始める(確認用) */
  warp(d) { this.R.forEach((r, i) => { const S = r.S, e = d + [9, 16, 5, -7, 24][i], x = cx(e) + SLOT[i] * .6; S.p.set(x, height(x, -e), -e); S.v.copy(this.me.v); S.yaw = this.me.yaw; S.dist = e; S.go = true; S.gates.forEach(g => { if (g.d < e) g.hit = 2; }); }); }
  rn() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; }
  put(S, u, row) { const d = 11 - row, x = cx(d) + u; S.p.set(x, height(x, -d), -d); S.dist = d; normal(x, -d, S.n); }
  go(dash) { const f = (S, k) => { S.go = true; S.v.set(0, -1, -5.5 - 5 * k); if (k) { S.boost = 1.1 * k; S.emit('boost'); } }; f(this.me, dash); for (const r of this.R) if (r.S.own) f(r.S, this.rn() < this.L.dash ? .6 + .4 * this.rn() : 0); }
  /** 進んだ順。ゴール済みはタイム順 */
  rank() { return [...this.all].sort((a, b) => (a.out || 0) - (b.out || 0) || (a.fin && b.fin ? a.time - b.time : a.fin ? -1 : b.fin ? 1 : b.dist - a.dist)); }
  /** 1 コマぶんの判断。物理は step で 120Hz */
  think(dt) {
    if (!this.on) return; this.t += dt; const { L } = this; let me = this.me; const hum = this.net && this.all.filter(S => S.hum && !S.out);
    for (const r of this.R) {
      const S = r.S, d = r.d, sp = S.speed; if (!S.go || !S.own) continue; if (hum?.length) me = hum.reduce((a, b) => Math.abs(b.dist - S.dist) < Math.abs(a.dist - S.dist) ? b : a); r.offT -= dt; r.cd -= dt; const D = S.dist, narrow = D > 1250 && D < 1650 ? .32 : inSec(D, 25, S.p.x) ? .30 : 1;
      if (r.offT <= 0) { r.offT = 2.5 + this.rn() * 3.5; r.off = (this.rn() * 2 - 1) * 5 * (.5 + .5 * d.wob); }
      let off = r.off * narrow, ahead = null, ag = 1e9; for (const o of this.all) if (o !== S && !o.fin) { const gz = S.p.z - o.p.z; if (gz > 1 && gz < 13 && gz < ag && Math.abs(o.p.x - S.p.x) < 2.2) { ag = gz; ahead = o; } }
      // 前が詰まったら、少し後ろについてから横へ出て抜く
      if (ahead && (ag < 5 || S.draft > .9) && sp > ahead.speed - .5) { const s = S.p.x >= ahead.p.x ? 1 : -1; r.sk = s * 2.6; r.skT = .7; } if ((r.skT = (r.skT || 0) - dt) > 0) off += r.sk * Math.max(.5, narrow);
      const i = bot(S, { rail: false, trick: !!d.trick && L.base > -2, nerve: L.nerve, off, wide: false, br: PATHS[r.i % PATHS.length] }); i.steer = clamp(i.steer + Math.sin(this.t * 1.3 + r.i * 2) * .10 * L.wob * d.wob, -1, 1);
      // 横に並んだプレイヤーへ寄せる
      const gx = me.p.x - S.p.x, gz = S.p.z - me.p.z; if (r.cd <= 0 && S.on && me.on && Math.abs(gz) < 2.4 && Math.abs(gx) < 5 && Math.abs(gx) > .9 && D > 60) { r.cd = 6 + 10 * this.rn(); if (this.rn() < d.aggr * L.aggr) r.atk = .7; } if (r.atk > 0) { r.atk -= dt; if (S.on && (!inForest(D, 0, S.p.x) || Math.abs(gx) < 2)) i.steer = clamp(gx * .5, -1, 1); }
      // 横っ飛び: 並んだプレイヤーへの体当たりと、木や岩の直前の回避
      r.sd = (r.sd || 0) - dt; if (L.sw && S.on && r.sd <= 0 && sp > 9) { const k = Math.abs(gz) < 1.5 && Math.abs(gx) > 1 && Math.abs(gx) < 3.4, a = Math.atan2(S.v.x, -S.v.z); if (r.atk > 0 && k && !inForest(D, 0, S.p.x)) { r.sd = 5; if (this.rn() < L.sw) i.swipe = gx > 0 ? 'r' : 'l'; } else if (S.ahead(a, 6)) { r.sd = 1.5; if (this.rn() < L.sw * .8) i.swipe = i.steer > 0 ? 'r' : 'l'; } }
      if (S.on && !inForest(D + 25, 25, S.p.x) && S.flow > .4 && Math.abs(i.steer) < .35 && this.rn() < dt * L.boost) i.boostHit = true; else if (!(D > 1480 && D < 1700)) i.boostHit = false; if (S.sw && S.on && S.onT > .4) i.grab = !S.gp;
      // 速さの調整: 地力+差に応じた小さな補正。急に追いつく・待つことはない
      const gap = me.dist - S.dist; S.push = S.fin ? 0 : L.base + d.pace + clamp(gap / 90, -.6, 1) * L.rub; if (S.push < 0) S.push *= clamp((sp - 11) / 7, 0, 1); r.inp = i;
    }
  }
  step(H) {
    if (!this.on) return; for (const r of this.R) if (r.inp && r.S.own) { r.S.step(H, r.inp); if (r.S.bump) r.S._b = Math.max(r.S._b || 0, r.S.bump); r.inp.jumpUp = r.inp.boostHit = false; r.inp.swipe = ''; }
    const A = this.all, ok = S => S.go && S.crash <= 0 && !S.rail; for (const S of A) { S.hitT -= H; S.dN = 0; }
    for (let a = 0; a < A.length; a++) for (let b = a + 1; b < A.length; b++) {
      const P = A[a], Q = A[b], dz = P.p.z - Q.p.z; if (Math.abs(dz) > 18 || !ok(P) || !ok(Q)) continue; const dx = P.p.x - Q.p.x, dy = P.p.y - Q.p.y, r = Math.hypot(dx, dz);
      // 後ろにつくと風よけ
      if (Math.abs(dz) > 1.6 && Math.abs(dx) < 1.7 && Math.abs(dy) < 2.5) { const B = dz > 0 ? P : Q; if (B.speed > 9 && !B.fin) B.dN = 1; }
      if (r > .95 || Math.abs(dy) > 1.5 || r < 1e-4) continue; const nx = dx / r, nz = dz / r, k = (.95 - r) * .5, va = P.v.x * nx + P.v.z * nz, vb = Q.v.x * nx + Q.v.z * nz, cl = vb - va; if (P.own) { P.p.x += nx * k; P.p.z += nz * k; } if (Q.own) { Q.p.x -= nx * k; Q.p.z -= nz * k; } if (cl <= 0 || !P.own && !Q.own) continue;
      const j = cl * .62; if (P.own) { P.v.x += nx * j; P.v.z += nz * j; } if (Q.own) { Q.v.x -= nx * j; Q.v.z -= nz * j; } if (P.hum && Q.hum) { if (cl > 1.8 && P.hitT <= 0) { P.hitT = Q.hitT = .6; this.ev.push({ t: 'rub', by: P, of: Q, k: .5 }); } continue; } if (Math.abs(nx) < .5 || cl < 1.8) continue; const d0 = -P.p.z, cv = (cx(d0 + 6) - cx(d0 - 6)) / 12 * Math.abs(P.v.z) * nx; vb - cv > cv - va ? this.shove(Q, P, nx, cl) : this.shove(P, Q, -nx, cl);
    }
    for (const S of A) { S.draft = clamp((S.draft || 0) + (S.dN ? H / .5 : -H / .9), 0, 1); if (S.dN) { S.dT += H; if (S.on) S.addFlow(H * .13 * S.draft); } else if (S.draft <= 0) S.dT = 0; }
  }
  /** 雪しぶき: すぐ後ろの相手の視界をふさぎ、速さを奪う */
  blast(by) { const o = []; for (const r of [...this.R, { S: this.me, d: null }]) { const S = r.S; if (S === by || S.out || by !== this.me && !S.own) continue; const z = S.p.z - by.p.z; if (z > .5 && z < 15 && Math.abs(S.p.x - by.p.x) < 3.4 && S.on && !S.inv && S.crash <= 0) { if (S.own) { S.v.x *= .78; S.v.z *= .78; S.boost = 0; } r.off = (this.rn() < .5 ? -1 : 1) * 4; r.offT = 2; o.push(r); } } return o; }
  /** by が of を横から押した */
  shove(by, of, nx, cl, b2) {
    if (of.hitT > 0 || of.inv || of.fin || !of.own && (of.hum || by !== this.me)) return; of.hitT = 1.1; by.hitT = Math.max(by.hitT, .35); const bst = b2 ?? (by.boost > 0 || by.dashT > 0), k = clamp(cl / 4, .5, 1.4) * (bst ? 1.5 : 1); if (!of.own) { const r = this.R.find(r => r.S === of); this.net.send({ t: 'hit', s: this.net.slot.indexOf(r), x: Math.sign(nx), k: cl / 4, b: bst ? 1 : 0 }); by.addFlow(.16); this.ev.push({ t: 'shove', by, of, k, down: bst && of.on }); return; } of.v.x += Math.sign(nx) * 1.9 * k; of.lv += Math.sign(nx) * 3 * k;
    const s = of === this.me ? .955 : 1 - .11 * k; of.v.x *= s; of.v.z *= s; by.addFlow(.16); const down = bst && of !== this.me && of.on; if (down) of.wipe('体当たり', Math.sign(nx), 0); this.ev.push({ t: 'shove', by, of, k, down });
  }
  /** 追い抜き・抜かれの検出。{place, passed:[名前], lost:[名前]} */
  update() {
    const o = this.order = this.rank(), me = this.me, out = { passed: [], lost: [] }; this.place = o.indexOf(me) + 1; for (const r of this.R) { const g = me.fin || r.S.fin || r.gone ? 0 : me.dist - r.S.dist, a = r.ah ?? -1, n = g > 2 ? 1 : g < -2 ? -1 : a; if (n !== a && this.t > 2) out[n > 0 ? 'passed' : 'lost'].push(r.d); r.ah = n; } return out;
  }
  /** 結果の一覧。まだ滑っている人は、いまの位置と平均の速さから見込みを出す */
  table() { if (this.net) return this.netTable(); const est = S => S.fin ? S.time : S.time + (W.m.finish - S.dist) / Math.max(18, S.dist / Math.max(1, S.time)); return this.all.map(S => ({ S, me: S === this.me, n: this.name.get(S)?.n || 'あなた', c: this.name.get(S)?.c, t: est(S), fin: S.fin })).sort((a, b) => a.t - b.t); }
  /** オンラインの結果。順番はサーバーの表に従い、まだ滑っている人は「滑走中」 */
  netTable() {
    const N = this.net, T = N.tab && !N.dead ? N.tab : [], at = new Map(T.map((q, i) => [q.s, [q, i]])), A = this.all.map(S => { const s = S === this.me ? S.slot : N.slot.findIndex(r => r?.S === S), [q, i] = at.get(s) || [{}, 9]; return { S, me: S === this.me, n: S === this.me ? 'あなた' : this.name.get(S).n, c: this.name.get(S)?.c, t: q.fin || (S.fin ? S.time : 0), out: q.out || S.out, bad: q.bad, i }; });
    return A.sort((a, b) => (a.out || 0) - (b.out || 0) || (a.bad || 0) - (b.bad || 0) || (a.t && b.t ? a.t - b.t : a.t ? -1 : b.t ? 1 : N.over ? a.i - b.i : b.S.dist - a.S.dist));
  }
}
