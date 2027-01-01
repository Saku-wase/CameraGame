// 遊びの付け足し: 巻き戻し、つながる技の得点、人の吹き出し、転んだ理由
import * as THREE from 'three';
const $ = i => document.getElementById(i), V3 = THREE.Vector3, PI = Math.PI;
const SKIP = new Set(['gates', 'grid', 'K', 'ev', 'li']), CP = new Set(['rep', 'bestTrick']);
const shot = S => { const o = {}; for (const k in S) { if (SKIP.has(k)) continue; const v = S[k]; o[k] = v instanceof V3 ? v.clone() : Array.isArray(v) ? v.map(q => Array.isArray(q) ? [...q] : q) : v && CP.has(k) ? { ...v } : v; } o.$g = S.gates.map(g => [g.hit, g.t]); return o; };
const put = (S, o) => { for (const k in o) { if (k === '$g') continue; const v = o[k]; if (v instanceof V3 && S[k] instanceof V3) S[k].copy(v); else S[k] = v instanceof V3 ? v.clone() : Array.isArray(v) ? v.map(q => Array.isArray(q) ? [...q] : q) : v && CP.has(k) ? { ...v } : v; } S.gates.forEach((g, i) => { [g.hit, g.t] = o.$g[i]; }); S.ev.length = 0; };
/** 直前の数秒を覚えておき、全員まとめて巻き戻す */
export class Rewind {
  constructor() { this.reset(1e9); }
  reset(max) { this.H = []; this.t = 0; this.left = max; this.on = 0; this.to = 0; }
  rec(dt, all, T, rt) { if (!all[0].go || all[0].fin) return; if ((this.t -= dt) > 0) return; this.t = .1; this.H.push({ s: all.map(shot), T, rt }); if (this.H.length > 75) this.H.shift(); }
  can() { return !this.on && this.left > 0 && this.H.length > 8; }
  /** 約 3.5 秒前。転んでいるときは、ぶつかる 1.6 秒以上前まで */
  start() { const H = this.H; let i = H.length - 1; while (i > 0 && H[i].s[0].crash > 0) i--; i = Math.max(0, i - (i < H.length - 1 ? 18 : 34)); while (i > 0 && (H[i].s[0].crash > 0 || H[i].s[0].inv > .5 && i > 6)) i--; this.to = i; this.i = H.length - 1; this.sp = Math.max(18, (this.i - i) / .85); this.on = 1; this.left--; }
  /** 1 コマ巻き戻す。終わったら戻った時点の記録を返す */
  play(dt, all) { const H = this.H; this.i = Math.max(this.to, this.i - this.sp * dt); const a = Math.floor(this.i), f = this.i - a; put(all[0], H[a].s[0]); all.forEach((S, k) => { if (k) put(S, H[a].s[k]); const n = H[Math.min(H.length - 1, a + 1)].s[k]; if (S.p.distanceTo(n.p) < 12) S.p.lerp(n.p, f); }); if (this.i > this.to) return null; all.forEach((S, k) => put(S, H[a].s[k])); H.length = a + 1; this.on = 0; return H[a]; }
}
/** 空中とレールの上で増えていく得点。1.5 秒以内に次の技へつなぐと、ひと続きになる */
export class Live {
  constructor(GRAB) { this.G = GRAB; this.reset(); }
  reset() { this.L = []; this.sum = 0; this.t = 0; this.txt = ''; this.hold = 0; $('live').className = ''; }
  add(label, pts) { if (this.hold > 0 && !this.t) this.L = [], this.sum = 0; this.hold = 0; this.t = 1.5; const q = this.L.find(q => q[0] === label); q ? q[1]++ : this.L.push([label, 1]); this.sum += pts; }
  now(S) { if (S.rail) { const m = Math.max(0, S.rs); return m > .5 ? [`${Math.floor(m)}m ${S.rail.n || S.rname(S.rail.t)}`, m * (Math.abs(S.spin) > .9 ? 28 : 16)] : null; } if (S.on || S.air < .3 || S.crash > 0) return null; const t = Math.floor((Math.abs(S.spin) + .5) / PI) * 180, f = Math.floor((Math.abs(S.flip) + .7) / (2 * PI)), a = []; if (f) a.push((f > 1 ? f + '回 ' : '') + (S.flip > 0 ? 'バックフリップ' : 'フロントフリップ')); if (t) a.push(t + '°'); if (S.gk && S.grabT > .18) a.push(this.G.name[S.gk]); return [a.join(' ') || 'エア', S.air * 140 + t * 1.9 + f * 620 + Math.min(S.grabT, 2.2) * 260]; }
  /** つなぎ終わったら技の数を返す */
  update(dt, S) { let end = 0; const c = this.now(S); if (c) { if (this.hold > 0) { this.L = []; this.sum = 0; this.hold = 0; } if (this.L.length) this.t = 1.5; } else if (this.t > 0 && (this.t -= dt) <= 0) { this.t = 0; end = this.L.length; this.hold = 1; } if (!c && this.hold > 0 && (this.hold -= dt) <= 0) { this.hold = 0; this.L = []; this.sum = 0; }
    if (S.crash > 0 && this.L.length) { this.L = []; this.sum = 0; this.t = this.hold = 0; } const e = $('live'), on = !!(c || this.L.length), s = on ? [Math.round(this.sum + (c ? c[1] * S.combo : 0)), S.combo > 1 ? '×' + S.combo : '', ...this.L.slice(-3).map(q => '+' + q[0] + (q[1] > 1 ? ' ×' + q[1] : '')), c ? c[0] : ''] : []; const k = s.join('|'); if (k !== this.txt) { this.txt = k; e.className = on ? this.hold > 0 ? 'on end' : 'on' : ''; if (on) { e.children[0].textContent = s[1]; e.children[1].textContent = s[0].toLocaleString(); e.children[2].textContent = s.slice(2).filter(Boolean).join('\n'); } } else if (on) e.className = this.hold > 0 ? 'on end' : 'on'; return end; }
}
const LINES = { ski: ['いい朝だね', '後ろ、通るよ！', 'どっちに曲がるんだっけ', '足がもうパンパン', '最高の雪だ', 'ゆっくり行こう', 'あと一本だけ！', '今日は空いてるね'], guest: ['ココアおかわり！', '手袋どこに置いた？', 'いけー！', 'いい眺めだね', '次は上まで行こう', 'スープがあつい！', '写真とって！', '板、借りもの？'], top: ['がんばれー！', '下にいるよ！', '速い！', '見て見て！'], hit: ['いたた…', '前見て！', 'おっと！'], wow: ['すごい！', '飛んだ！', 'うわあ！', '今の見た？'], fall: ['大丈夫！？', 'あちゃー', '痛そう…'] };
/** 近くの人が話す */
export class Talk {
  constructor() { this.B = [0, 1].map(() => { const e = document.createElement('div'); e.hidden = true; $('say').append(e); return { e, t: 0, who: null }; }); this.cd = 2; this.last = new Map(); this.p = new V3(); this.n = 0; }
  pos(w, o) { return Array.isArray(w) ? o.set(w[0], w[1] + 1.95, w[2]) : o.set(w.x, w.y + 1.95, w.z); }
  list(R) { return this.A ||= [...R.N.map(w => [w, 'ski']), ...R.guests.map(w => [w, 'guest']), ...R.walkers.map(w => [w, 'top'])]; }
  say(w, kind) { const b = this.B.find(b => b.t <= 0) || this.B[0], L = LINES[kind]; b.who = w; b.t = 2.3; b.e.textContent = L[this.n++ * 5 % L.length]; this.last.set(w, this.T); }
  react(R, S, kind) { let b = null, m = 32; for (const [w] of this.list(R)) { const d = this.pos(w, this.p).distanceTo(S.p); if (d < m) { m = d; b = w; } } if (b) this.say(b, kind); }
  clear() { for (const b of this.B) { b.t = 0; b.e.hidden = true; } this.cd = 2; }
  update(dt, T, R, S, cam) { this.T = T; if ((this.cd -= dt) < 0) { this.cd = .5; if (this.B.some(b => b.t <= 0)) { const c = this.list(R).filter(([w, k]) => { const z = this.pos(w, this.p).z - S.p.z; if (z > -7 || z < -34 || Math.abs(this.p.x - S.p.x) > 24 || w.f > 0 || T - (this.last.get(w) ?? -99) < 14) return false; this.p.project(cam); return this.p.z < 1 && Math.abs(this.p.x) < .8 && Math.abs(this.p.y) < .8; }); if (c.length) { const q = c[(this.n * 7) % c.length]; this.say(q[0], q[1]); this.cd = 1.6; } } }
    for (const b of this.B) { let v = (b.t -= dt) > 0; if (v) { const p = this.pos(b.who, this.p), D = p.distanceTo(cam.position); p.project(cam); v = p.z < 1 && Math.abs(p.x) < .96 && Math.abs(p.y) < .94 && D > 2.5 && D < 60; if (v) { b.e.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - p.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; b.e.style.opacity = Math.min(1, b.t * 4); } } if (b.e.hidden === v) b.e.hidden = !v; } }
}
const FALL = [[/着地/, 'からまった', '着地の前に、板を進む向きへ戻す'], [/木に/, '木に抱きついた', '木は小山の上に立っている。掘れた道をたどる'], [/岩/, '岩は動かない', '早めにブレーキで向きを変える'], [/車|バス/, '道路は左右を見て', '手前の台か屋根から飛び越えられる'], [/圧雪/, '圧雪車は止まれない', '高く飛べば越えられる'], [/体当たり/, '押し負けた', 'ブースト中なら転ばされない'], [/山小屋|煙突/, '屋根のふちに注意', '雪の坂の正面から上る']];
export function crashText(why, rw) { const q = FALL.find(f => f[0].test(why || '')) || [0, 'バランスを崩した', 'スピードを落として立て直す'], e = $('crashT'); e.children[0].textContent = why || '転倒'; e.children[1].textContent = q[1]; e.children[2].textContent = q[2]; e.children[3].textContent = rw; e.className = 'on'; }
export const crashOff = () => { $('crashT').className = ''; };
/** カメラの距離: 名前, 後ろへの倍率, 高さ, 見る点を下げる量 */
export const VIEW = [['近い', .82, -.35, 0], ['標準', 1, 0, 0], ['遠い', 1.75, 1.5, -.4], ['見下ろし', 2.25, 6.2, -2.2]];
