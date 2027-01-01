// FIRST LIGHT 対戦サーバー。滑りの計算は各自の端末で行い、ここは部屋分け・合図・中継・順位の確定だけを受け持つ
import { DurableObject } from 'cloudflare:workers';
import { guest } from '../../snow/js/names.js';
import { HTML, FILES } from '../dist/site.js';
import { Book, hash, KEY } from './book.js';
import { ADMIN } from './admin.js';
import { PRIVACY } from './privacy.js';
export { Book };
const MAX = 6, WAIT = 10e3, BACK = 10e3, IDLE = 10 * 60e3, COUNT = 4200, FINISH = 2850, MINT = 95, AFTER = 60e3, LIMIT = 8 * 60e3;
const fail = (s, m) => new Response(m, { status: s }), CODE = /^[A-HJ-NP-Z2-9]{6}$/, num = x => typeof x === 'number' && Number.isFinite(x);
const code = () => { const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return [...crypto.getRandomValues(new Uint8Array(6))].map(b => L[b & 31]).join(''); };

const HEAD = { 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' }; // 宣伝を始めるときに X-Robots-Tag を外す
async function site(u, req, env) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'method'); if (u.pathname === '/') return new Response(HTML, { headers: { ...HEAD, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } });
  if (u.pathname === '/privacy') return new Response(PRIVACY, { headers: { ...HEAD, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
  if (u.pathname === '/admin') return new Response(ADMIN, { headers: { ...HEAD, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (u.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: HEAD }); const f = Object.hasOwn(FILES, u.pathname) && FILES[u.pathname]; if (!f) return fail(404, 'not found');
  const b = await env.FILES.get(f.key, { type: 'stream', cacheTtl: 86400 }); if (!b) return fail(503, 'missing'); const h = { ...HEAD, 'Content-Type': f.type, 'Cache-Control': u.pathname.startsWith('/a/') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400' };
  return new Response(b, f.gz ? { headers: { ...h, 'Content-Encoding': 'gzip' }, encodeBody: 'manual' } : { headers: h });
}

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...HEAD, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }), book = env => env.BOOK.get(env.BOOK.idFromName('main'));
const same = async (a, b) => { const [x, y] = await Promise.all([hash(a), hash(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i); return !d; };
/** 名簿への窓口。引き継ぎコードは本文で受け取り、URL には載せない */
async function api(w, req, env) {
  if (req.method !== 'POST') return json({ why: 'method' }, 405); const o = req.headers.get('Origin'), ip = req.headers.get('CF-Connecting-IP') || 'x'; if (o && new URL(o).host !== new URL(req.url).host) return json({ why: 'origin' }, 403);
  const hard = ['register', 'login', 'admin', 'remove'].includes(w); if (env.RL && !(await (hard ? env.RH : env.RL).limit({ key: 'api:' + ip })).success) return json({ why: 'slow' }, 429);
  const s = await req.text(); if (s.length > 600) return json({ why: 'big' }, 413); let m; try { m = JSON.parse(s); } catch { } if (!m || typeof m !== 'object') return json({ why: 'json' }, 400); const B = book(env);
  if (w === 'top') return json(await B.top()); if (w === 'admin') return env.ADMIN_KEY && typeof m.key === 'string' && await same(m.key, env.ADMIN_KEY) ? json(await B.admin({ do: m.do, id: m.id, q: m.q })) : json({ why: 'key' }, 403);
  if (typeof m.key !== 'string' || !KEY.test(m.key)) return json({ why: 'no' }); const h = await hash(m.key);
  if (w === 'me') return json(await B.me(h)); if (w === 'register') return json(await B.register(h, m.name)); if (w === 'login') return json(await B.login(h, m.name)); if (w === 'remove') return json(await B.remove(h)); if (w === 'report') return json(await B.report(h, m.id)); return json({ why: 'none' }, 404);
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url); if (u.pathname.startsWith('/api/')) return api(u.pathname.slice(5), req, env); const m = u.pathname.match(/^\/ws\/(q|new|[A-Z0-9]{6})$/); if (!m) return site(u, req, env);
    if (req.headers.get('Upgrade') !== 'websocket') return fail(426, 'websocket only');
    const o = req.headers.get('Origin'); if (o && new URL(o).host !== u.host) return fail(403, 'origin');
    if (env.RL && !(await env.RL.limit({ key: req.headers.get('CF-Connecting-IP') || 'x' })).success) return fail(429, 'slow down');
    let c = m[1], q = ''; if (c === 'q') { c = await env.LOBBY.get(env.LOBBY.idFromName('main')).seat(); q = 'q'; } else if (c === 'new') { c = code(); q = 'new'; } else if (!CODE.test(c)) return fail(404, 'no room');
    u.pathname = '/' + c; u.searchParams.set('as', q || 'join'); return env.ROOM.get(env.ROOM.idFromName(c)).fetch(new Request(u, req));
  },
};

/** 自動マッチング: 同じころに来た人を、同じ部屋番号へ案内する */
export class Lobby extends DurableObject {
  cur = null;
  seat() { const t = Date.now(); if (!this.cur || this.cur.n >= MAX || t > this.cur.until) this.cur = { code: code(), n: 0, until: t + WAIT - 1500 }; this.cur.n++; return this.cur.code; }
}

export class Room extends DurableObject {
  st = 'none'; P = []; code = ''; priv = false; tm = {}; R = null;
  async fetch(req) {
    const u = new URL(req.url), q = u.searchParams, as = q.get('as'), tok = (q.get('t') || '').slice(0, 40), [cl, ws] = Object.values(new WebSocketPair()); ws.accept();
    const no = why => { ws.send(JSON.stringify({ t: 'no', why })); ws.close(4000, why); return new Response(null, { status: 101, webSocket: cl }); };
    let p = tok.length >= 16 && this.P.find(p => p.tok === tok);
    if (p) { const o = p.ws; p.ws = null; try { o?.close(4001, 'again'); } catch { } clearTimeout(p.tm); }
    else {
      if (as === 'join' && this.st === 'none') return no('none'); if (this.st === 'race') return no('late'); if (this.P.length >= MAX) return no('full'); if (tok.length < 16) return no('token');
      if (this.st === 'none') { this.st = 'wait'; this.code = u.pathname.slice(1); this.priv = as !== 'q'; if (!this.priv) { this.at = Date.now() + WAIT; this.timer('go', WAIT, () => this.go()); } } this.idle();
      this.P.push(p = { tok, n: guest(q.get('n')), k: q.get('k') === 'board' ? 'board' : 'ski', d: 0, fin: 0, out: 0, ok: 1, hid: 0 });
    }
    p.ws = ws; p.w = 0; p.c = 0; ws.addEventListener('message', e => { if (p.ws === ws) this.msg(p, e.data); }); const bye = () => { if (p.ws === ws) this.drop(p); }; ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    if (this.st === 'race') { this.send(p, { ...this.head(p), t: 'go' }); this.send(p, this.table()); this.pickHost(); } else { this.roster(); if (!this.priv && this.P.length === MAX) this.timer('go', 1200, () => this.go()); }
    return new Response(null, { status: 101, webSocket: cl });
  }
  /** 名前とレートを名簿から受け取る。レース中に届いたら、名前だけを知らせ直す */
  async know(p, k) { try { const h = await hash(k), w = await book(this.env).who(h); p.h = h; p.r = w.rate; if (w.name) p.n = w.name; if (this.st === 'wait') this.roster(); else this.all({ t: 'who', s: this.P.indexOf(p), n: p.n, r: p.r }); } catch { p.h = 0; } }
  /** レートの精算。途中で抜けた人は最下位。同じ人が 2 つの画面で入っていたら、2 つ目は数えない */
  async rate() {
    if (this.priv || this.paid) return; this.paid = 1; const P = this.P, T = this.table().T, seen = new Set(), rows = T.map((q, i) => { if (q.ai) return { ai: q.s }; const p = P[q.s], h = typeof p.h === 'string' ? p.h : ''; const bad = !h || seen.has(h) || !p.ok && !p.out; seen.add(h); return { h, bad: bad ? 1 : 0, win: i === 0 && p.fin ? 1 : 0 }; });
    if (!rows.some(r => r.h && !r.bad)) return; try { const R = await book(this.env).result(rows); T.forEach((q, i) => { if (!q.ai && R[i]) this.send(P[q.s], { t: 'rate', ...R[i] }); }); } catch (e) { console.error('rate', e); }
  }
  timer(k, ms, f) { clearTimeout(this.tm[k]); this.tm[k] = f && setTimeout(f, ms); }
  idle() { this.timer('idle', IDLE, () => this.shut('idle')); }
  send(p, o) { try { p.ws?.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch { } }
  all(o, but) { const s = JSON.stringify(o); for (const p of this.P) if (p !== but) this.send(p, s); }
  roster() { this.P.forEach((p, i) => this.send(p, { t: 'room', code: this.code, priv: this.priv, me: i, P: this.P.map(p => ({ n: p.n, k: p.k, r: p.r })), left: this.priv ? null : Math.max(0, this.at - Date.now()) })); }
  head(p) { return { me: this.P.indexOf(p), P: this.P.map(p => ({ n: p.n, k: p.k, r: p.r, out: p.out })), T0: this.T0, now: Date.now(), host: this.host, priv: this.priv, code: this.code, seed: this.seed }; }
  go() {
    if (this.st !== 'wait' || !this.P.length) return; this.timer('go'); this.timer('idle'); this.P = this.P.filter(p => p.ws); if (!this.P.length) return this.shut('empty');
    this.st = 'race'; this.paid = 0; this.T0 = Date.now() + COUNT; this.seed = crypto.getRandomValues(new Uint16Array(1))[0] + 1; this.ai = {}; this.host = 0; this.first = 0; for (const p of this.P) Object.assign(p, { d: 0, dt: 0, fin: 0, out: 0, ok: 1, hid: 0 });
    for (const p of this.P) this.send(p, { ...this.head(p), t: 'go' }); this.timer('end', LIMIT, () => this.end());
  }
  /** AI を動かす代表。抜けたり画面を閉じたりしたら、次の人に替わる */
  pickHost() { if (this.st !== 'race') return; const live = p => p?.ws && !p.out, h = this.P[this.host]; if (live(h) && !h.hid) return; let i = this.P.findIndex(p => live(p) && !p.hid); if (i < 0) i = this.P.findIndex(live); if (i >= 0 && i !== this.host) { this.host = i; this.all({ t: 'host', s: i }); } }
  msg(p, raw) {
    if (typeof raw !== 'string' || raw.length > 2400) return; const t = Date.now(); if (t - p.w > 1000) { p.w = t; p.c = 0; } if (++p.c > 30) return p.ws.close(4008, 'too fast'); let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return; const i = this.P.indexOf(p);
    if (m.t === 'p') return this.send(p, { t: 'p', c: +m.c || 0, s: t });
    if (m.t === 'me') { if (!p.h && typeof m.key === 'string' && KEY.test(m.key)) { p.h = 1; this.know(p, m.key); } return; }
    if (m.t === 'bye') { p.left = 1; return this.drop(p); }
    if (this.st === 'wait') { if (m.t === 'start' && this.priv && i === 0) this.go(); else if (m.t === 'k') { p.k = m.k === 'board' ? 'board' : 'ski'; this.roster(); } return; } if (this.st !== 'race' || p.out) return;
    if (m.t === 's' && Array.isArray(m.a) && m.a.length < 30 && m.a.every(num)) {
      if (!p.fin) { const d = -m.a[3]; if (t > this.T0 && d - p.d > 45 * (t - (p.dt || this.T0)) / 1000 + 25) p.ok = 0; p.d = Math.max(p.d, d); p.dt = t; } const o = { t: 's', s: i, a: m.a };
      if (i === this.host && Array.isArray(m.A)) { o.A = m.A.slice(0, MAX).filter(a => Array.isArray(a) && a.length < 30 && a.every(num)); for (const a of o.A) if (a[0] >= this.P.length && a[0] < MAX) (this.ai[a[0]] ||= {}).d = -a[4]; } return this.all(o, p);
    }
    if (m.t === 'fin') {
      if (i === this.host && num(m.s) && m.s >= this.P.length && m.s < MAX) { const a = this.ai[m.s] ||= {}; if (!a.fin && num(m.v)) { a.fin = Math.min(Math.max(m.v, MINT), (t - this.T0) / 1000 + .3); this.all(this.table()); } return; }
      if (p.fin || !num(m.v)) return; const e = (t - this.T0) / 1000; p.fin = m.v > e - 1.5 && m.v < e + .3 ? m.v : e; if (e < MINT || p.d < FINISH - 120) p.ok = 0; if (!this.first) { this.first = 1; this.timer('end', AFTER, () => this.end()); } this.all(this.table()); this.check(); return;
    }
    if (m.t === 'hid') { p.hid = m.v ? 1 : 0; return this.pickHost(); }
    if (m.t === 'blast') return this.all({ t: 'blast', s: i }, p);
    if (m.t === 'hit' && num(m.s) && num(m.x) && num(m.k)) { const h = this.P[this.host]; if (h && h !== p) this.send(h, { t: 'hit', by: i, s: m.s, x: m.x, k: Math.min(1.5, m.k), b: m.b ? 1 : 0 }); }
  }
  table() { const T = this.P.map((p, i) => ({ s: i, fin: p.fin || 0, out: p.out, bad: p.fin && !p.ok ? 1 : 0, d: Math.round(p.d) })); for (let i = this.P.length; i < MAX; i++) { const a = this.ai[i] || {}; T.push({ s: i, ai: 1, fin: a.fin || 0, out: 0, d: Math.round(a.d || 0) }); } /* ありえない速さの記録は、ゴールした人たちより後ろに置く */ T.sort((a, b) => a.out - b.out || (a.bad || 0) - (b.bad || 0) || (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.d - a.d)); return { t: 'tab', T, end: this.st === 'done' ? 1 : 0 }; }
  check() { if (this.st === 'race' && this.P.every(p => p.fin || p.out)) this.end(); }
  end() { if (this.st !== 'race') return; this.timer('end'); this.st = 'done'; this.all(this.table()); this.rate(); this.P = this.P.filter(p => p.ws); this.P.forEach(p => clearTimeout(p.tm)); if (!this.priv) return this.timer('shut', 3000, () => this.shut('done')); this.st = 'wait'; this.idle(); if (this.P.length) this.roster(); else this.shut('empty'); }
  drop(p) {
    const ws = p.ws; p.ws = null; try { ws?.close(1000, 'bye'); } catch { }
    if (this.st !== 'race') { this.P = this.P.filter(q => q !== p); if (this.st === 'wait') { if (this.P.length) this.roster(); else if (this.priv) this.shut('empty'); else this.timer('shut', WAIT, () => { if (!this.P.length) this.shut('empty'); }); } return; }
    this.pickHost(); const out = () => { if (p.ws || this.st !== 'race') return; if (!p.fin) p.out = 1; this.all({ t: 'gone', s: this.P.indexOf(p) }); this.all(this.table()); if (!this.P.some(q => q.ws)) { this.rate(); return this.shut('empty'); } this.check(); };
    clearTimeout(p.tm); if (p.left) out(); else p.tm = setTimeout(out, BACK);
  }
  shut(why) { for (const k in this.tm) clearTimeout(this.tm[k]); for (const p of this.P) { clearTimeout(p.tm); const w = p.ws; p.ws = null; try { w?.close(4002, why); } catch { } } this.P = []; this.st = 'none'; }
}
