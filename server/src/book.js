// 名簿: 名前、レート、通報。引き継ぎコードは元に戻せない形(SHA-256)でだけ保存する
import { DurableObject } from 'cloudflare:workers';
import { START, settle } from '../../snow/js/rank.js';
import { check } from './words.js';
import { AI_RATE } from './rivals.js';
export const KEY = /^[A-HJ-NP-Z2-9]{16}$/; const HIDE = 5, TOP = 50;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const hash = async k => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('first-light:' + k)));

export class Book extends DurableObject {
  constructor(c, env) {
    super(c, env); this.q = c.storage.sql; this.top_ = null;
    c.blockConcurrencyWhile(async () => this.q.exec(`CREATE TABLE IF NOT EXISTS u(id INTEGER PRIMARY KEY AUTOINCREMENT,h TEXT UNIQUE NOT NULL,name TEXT,k TEXT UNIQUE,r INTEGER NOT NULL,n INTEGER NOT NULL DEFAULT 0,w INTEGER NOT NULL DEFAULT 0,hid INTEGER NOT NULL DEFAULT 0,t INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS ur ON u(r DESC);CREATE TABLE IF NOT EXISTS rep(id INTEGER,by INTEGER,t INTEGER,PRIMARY KEY(id,by));CREATE TABLE IF NOT EXISTS ban(k TEXT PRIMARY KEY)`));
  }
  one(s, ...a) { return this.q.exec(s, ...a).toArray()[0] || null; }
  by(h) { return this.one('SELECT * FROM u WHERE h=?', h); }
  out(u) { if (!u) return { rate: START, games: 0, wins: 0 }; const on = u.name && !u.hid && u.n > 0; return { id: u.id, name: u.name, rate: u.r, games: u.n, wins: u.w, hid: u.hid, pos: on ? this.one('SELECT COUNT(*) c FROM u WHERE name IS NOT NULL AND hid=0 AND n>0 AND r>?', u.r).c + 1 : 0 }; }
  /** 対戦の部屋に入った人。まだ記録のない人は、レースが終わったときに作る */
  who(h) { const u = this.by(h); return { name: u && !u.hid ? u.name : null, rate: u ? u.r : START }; }
  me(h) { return this.out(this.by(h)); }
  need(h) { return this.by(h) || (this.q.exec('INSERT INTO u(h,r,t) VALUES(?,?,?)', h, START, Date.now()), this.by(h)); }
  register(h, raw) {
    const c = {}, why = check(raw, c); if (why) return { why }; if (this.one('SELECT 1 x FROM ban WHERE k=?', c.k)) return { why: 'bad' }; const o = this.one('SELECT h FROM u WHERE k=?', c.k); if (o && o.h !== h) return { why: 'taken' };
    const u = this.need(h); if (u.name && !u.hid) return { why: 'has' }; this.q.exec('UPDATE u SET name=?,k=?,hid=0 WHERE id=?', c.v, c.k, u.id); this.q.exec('DELETE FROM rep WHERE id=?', u.id); this.top_ = null; return this.out(this.by(h));
  }
  login(h, raw) { const c = {}; check(raw, c); const u = this.by(h); return u && u.name && c.k && u.k === c.k ? this.out(u) : { why: 'no' }; }
  remove(h) { const u = this.by(h); if (u) { this.q.exec('DELETE FROM u WHERE id=?', u.id); this.q.exec('DELETE FROM rep WHERE id=? OR by=?', u.id, u.id); this.top_ = null; } return {}; }
  top() { const t = Date.now(); if (!this.top_ || t - this.top_.t > 20e3) this.top_ = { t, L: this.q.exec('SELECT id,name,r rate,n games,w wins FROM u WHERE name IS NOT NULL AND hid=0 AND n>0 ORDER BY r DESC,n DESC,id LIMIT ?', TOP).toArray() }; return { L: this.top_.L }; }
  /** 一度でも対戦した人だけが通報できる。別々の人から HIDE 件たまると、確認されるまで名前を出さない */
  report(h, id) { const u = this.by(h), o = Number.isInteger(id) && this.one('SELECT * FROM u WHERE id=?', id); if (!u || !u.n) return { why: 'play' }; if (!o || !o.name || o.id === u.id) return { why: 'no' }; this.q.exec('INSERT OR IGNORE INTO rep VALUES(?,?,?)', id, u.id, Date.now()); if (this.one('SELECT COUNT(*) c FROM rep WHERE id=? AND t>0', id).c >= HIDE) { this.q.exec('UPDATE u SET hid=1 WHERE id=?', id); this.top_ = null; } return {}; }
  /** rows: 着順の [{h, ai, bad, win}]。増減を書きこんで返す */
  result(rows) {
    const U = rows.map(p => p.ai || p.bad || !p.h ? null : this.need(p.h)), D = settle(rows.map((p, i) => p.ai ? { ai: 1, r: AI_RATE[p.ai - 1] ?? START } : U[i] ? { r: U[i].r, n: U[i].n } : { bad: 1, r: START }));
    this.ctx.storage.transactionSync(() => U.forEach((u, i) => { if (u) this.q.exec('UPDATE u SET r=r+?,n=n+1,w=w+?,t=? WHERE id=?', D[i], rows[i].win ? 1 : 0, Date.now(), u.id); })); this.top_ = null;
    return U.map((u, i) => u && { from: u.r, to: u.r + D[i], n: u.n + 1 });
  }
  admin(a) {
    if (a.do === 'del' || a.do === 'ok') { const u = this.one('SELECT * FROM u WHERE id=?', a.id | 0); if (u && a.do === 'del') { if (u.k) this.q.exec('INSERT OR IGNORE INTO ban VALUES(?)', u.k); this.q.exec('UPDATE u SET name=NULL,k=NULL,hid=0 WHERE id=?', u.id); this.q.exec('DELETE FROM rep WHERE id=?', u.id); } else if (u) { this.q.exec('UPDATE u SET hid=0 WHERE id=?', u.id); this.q.exec('UPDATE rep SET t=0 WHERE id=?', u.id); } this.top_ = null; } // ok: 同じ人からの通報は、もう数えない
    const s = typeof a.q === 'string' ? a.q.slice(0, 20).replace(/[%_\\]/g, '') : ''; return { users: this.one('SELECT COUNT(*) c FROM u').c, named: this.one('SELECT COUNT(*) c FROM u WHERE name IS NOT NULL').c, L: this.q.exec(`SELECT u.id,name,r rate,n games,hid,(SELECT COUNT(*) FROM rep WHERE rep.id=u.id AND rep.t>0) rep FROM u WHERE name IS NOT NULL AND name LIKE ? ORDER BY hid DESC,rep DESC,u.id DESC LIMIT 100`, '%' + s + '%').toArray() };
  }
}
