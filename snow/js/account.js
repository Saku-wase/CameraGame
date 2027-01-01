// ユーザーネーム、引き継ぎコード、レート、ランキングの画面。コードはこの端末で作り、これだけで本人を確かめる
import { rank, START } from './rank.js';
const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', make = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => L[b & 31]).join(''), dash = k => k.match(/.{4}/g).join('-'), clean = s => s.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
const WHY = { len: '名前は2〜12文字で入れてください。', form: '使えるのは、ひらがな・カタカナ・漢字・英数字・記号（ー・_-）です。', bad: 'この名前は使えません。別の名前にしてください。', taken: 'この名前は使われています。自分の名前なら、引き継ぎコードで続きから遊べます。', has: 'この端末はすでに登録されています。', no: '名前かコードが違います。', slow: '操作が続いたため、少し待ってからやり直してください。', play: '通報は、一度オンライン対戦で遊ぶと使えます。', net: 'つながりませんでした。通信環境を確かめて、もう一度お試しください。' }, why = d => WHY[d.why] || WHY.net;
async function call(w, o) { try { const r = await fetch('/api/' + w, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); return await r.json(); } catch { return { why: 'net' }; } }

export function accountInit({ $, show, store, name, get, set, key }) {
  let k = store.get('key'), mode = 'new', busy = false, sure = 0; if (!k) store.set('key', k = make()); key(k);
  const put = d => { if (d && !d.why) { set(d); ui(); } }, ui = () => { const a = get(), r = rank(a.rate); $('nm').textContent = a.name || name(); $('rkB').textContent = a.games ? `${r[1]} ${a.rate}` : ''; $('rkB').style.color = r[2]; $('nmB').hidden = !!a.name; $('acB').textContent = a.name ? 'アカウント' : a.hid ? '名前を付け直す' : '名前を登録'; };
  const say = (t, bad) => { $('acT').textContent = t; $('acT').classList.toggle('bad', !!bad); };
  const open = m => {
    mode = m; sure = 0; const mine = m === 'me'; $('acH').textContent = m === 'new' ? '名前を登録' : mine ? get().name : '引き継ぎ'; $('acF').hidden = mine; $('acV').hidden = $('acD').hidden = !mine; $('acC').hidden = m !== 'in'; $('acG').textContent = m === 'new' ? 'この名前で登録' : '続きから遊ぶ'; $('acL').hidden = mine; $('acL').textContent = m === 'new' ? 'コードで引き継ぐ' : '新しく登録する'; $('acD').textContent = '登録を消す'; $('acS').textContent = mine ? dash(k) : ''; $('acN').setAttribute('aria-invalid', 'false');
    say(m === 'new' ? '名前だけで登録できます。今のレートはそのまま引き継がれます。' : mine ? '引き継ぎコードを保存してください。別の端末で遊ぶときや、ブラウザのデータを消したときに必要です。なくすと元に戻せません。' : '登録した名前とコードを入れてください。この端末の今のレートは、引き継いだものに置き換わります。'); show('acct', 1); (mine ? $('acP') : $('acN')).focus();
  };
  for (const i of ['acN', 'acK']) for (const e of ['keydown', 'keyup']) $(i).addEventListener(e, ev => { if (ev.code !== 'Escape') ev.stopPropagation(); }); // 入力中の文字を、ゲームの操作にしない
  addEventListener('keydown', e => { if (e.code === 'Escape') { show('acct', 0); show('top', 0); } });
  $('acF').onsubmit = async e => {
    e.preventDefault(); if (busy) return; busy = true; say('確かめています'); const n = $('acN').value, c = clean($('acK').value), d = mode === 'new' ? await call('register', { key: k, name: n }) : c.length < 16 ? { why: 'no' } : await call('login', { key: c, name: n }); busy = false; if (d.why === 'has') { put(await call('me', { key: k })); return open('me'); }
    if (d.why) { $('acN').setAttribute('aria-invalid', 'true'); return say(why(d), 1); } if (mode === 'in') { k = c; store.set('key', k); key(k); } $('acK').value = ''; put(d); open('me');
  };
  const text = () => `FIRST LIGHT 引き継ぎ\n名前: ${get().name}\nコード: ${dash(k)}\n${location.origin}\nこのコードは、ほかの人に教えないでください。\n`;
  $('acP').onclick = () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text()], { type: 'text/plain' })); a.href = u; a.download = 'first-light-code.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 9000); say('保存しました。コードは、ほかの人に教えないでください。'); };
  $('acY').onclick = async () => { try { await navigator.clipboard.writeText(dash(k)); say('コピーしました。コードは、ほかの人に教えないでください。'); } catch { say('コピーできませんでした。コードを書き留めてください。', 1); } };
  $('acL').onclick = () => open(mode === 'new' ? 'in' : 'new'); $('acX').onclick = () => show('acct', 0); $('acB').onclick = $('acO').onclick = () => open(get().name ? 'me' : 'new'); $('acO').hidden = false;
  $('acD').onclick = async () => { if (!sure) { sure = 1; $('acD').textContent = '本当に消す'; return say('名前とレートがすべて消えます。元に戻せません。', 1); } const d = await call('remove', { key: k }); if (d.why) return say(why(d), 1); store.set('key', k = make()); key(k); set({ rate: START, games: 0 }); ui(); open('new'); say('登録を消しました。'); };
  $('tpB').onclick = async () => {
    $('tpL').replaceChildren(); $('tpT').textContent = '読み込んでいます'; show('top', 1); $('tpX').focus(); const [d, a] = await Promise.all([call('top', {}), call('me', { key: k })]); put(a); if (d.why) { $('tpT').textContent = why(d); return; } const me = get(); $('tpT').textContent = me.pos ? `あなたは ${me.pos}位（${rank(me.rate)[1]} ${me.rate}）` : !d.L.length ? 'まだ誰もいません。最初の一人になりましょう。' : me.name ? '一度対戦すると、ここに載ります。' : '名前を登録して対戦すると、ここに載ります。';
    let p = 0, last = null; $('tpL').replaceChildren(...d.L.map((u, i) => { if (u.rate !== last) { p = i + 1; last = u.rate; } const l = document.createElement('li'), r = rank(u.rate), el = (t, s) => { const e = document.createElement(t); e.textContent = s; l.append(e); return e; }; el('i', p); el('b', u.name); el('span', r[1]).style.color = r[2]; el('em', u.rate); if (u.id === me.id) l.className = 'me'; else { const b = el('button', '通報'); b.setAttribute('aria-label', u.name + 'の名前を通報'); let s = 0; b.onclick = async () => { if (!s) { s = 1; b.textContent = '送る？'; setTimeout(() => { if (s === 1) { s = 0; b.textContent = '通報'; } }, 4000); return; } s = 2; b.disabled = true; const q = await call('report', { key: k, id: u.id }); b.textContent = q.why ? '通報' : '送信済み'; $('tpT').textContent = q.why ? why(q) : '不適切な名前として通報しました。'; if (q.why) { b.disabled = false; s = 0; } }; } return l; }));
  };
  $('tpX').onclick = () => show('top', 0); ui(); call('me', { key: k }).then(put); return { show: ui };
}
