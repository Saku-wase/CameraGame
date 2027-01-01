// 名前の決まりごと。似た字や記号で言い換えた名前も同じものとして扱う
import { A, B } from '../../snow/js/names.js';
import { RIVALS } from './rivals.js';
const SMALL = { 'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お', 'っ': 'つ', 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'ゎ': 'わ' };
/** 比べるための形: 全角半角、大文字小文字、カタカナとひらがな、伸ばし棒や記号の違いをなくす */
export const key = s => s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[ぁぃぅぇぉっゃゅょゎ]/g, c => SMALL[c]).replace(/[ー\-_・]/g, '');
const leet = s => s.replace(/[0134578]/g, c => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' })[c]), squeeze = s => s.replace(/(.)\1+/gu, '$1');
const IN = ['fuck', 'bullshit', 'sex', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'rapist', 'penis', 'vagina', 'porn', 'hitler', 'whore', 'slut', 'dildo', 'hentai', 'pussy', 'asshole',
  'ちんこ', 'ちんぽ', 'ちんちん', 'まんこ', 'おまんこ', 'せつくす', 'おつぱい', 'うんこ', 'うんち', 'きちがい', 'れいぷ', 'ふえら', 'おなに', 'ざあめん', 'やりまん', 'ぱいずり', 'しようがいしや', 'ころす', 'ぶつころ', 'ひとらあ', 'なちす', 'くたばれ', 'えろ動画',
  '死ね', '氏ね', '殺す', '殺人', '自殺', '障害者', '強姦', '性交', '乳首', '巨乳', '売春', '援交', '黒人', '朝鮮人', '部落', '池沼', '麻薬', '覚醒剤', 'しねよ', 'しねしね'].map(key);
const IS = ['しね', 'shit', 'shits', 'fuk', 'kkk', 'rape', 'ass', 'cock', 'dick', 'nazi', 'fag', 'tits', 'cum', 'anal', 'えろ', 'ばか', 'あほ', 'ぶす', 'でぶ', 'くそ', 'かす', 'ごみ', 'きもい', '糞', '屑'].map(key);
const OFF = ['うんえい', '運営', '公式', 'こうしき', 'admin', 'administrator', 'official', 'moderator', 'system', 'firstlight', 'claude', 'anthropic', 'ai', 'あなた', '空き', 'げすと', 'guest', 'null', 'undefined', ...RIVALS, ...RIVALS.map(n => n + 'ai')].map(key), GUEST = new Set(A.flatMap(a => B.map(b => key(a + b))));
/** だめな理由を返す。よければ null。c は c.v に整えた名前、c.k に比較用の形 */
export function check(raw, c = {}) {
  if (typeof raw !== 'string' || raw.length > 60) return 'form'; const s = c.v = raw.normalize('NFKC').trim(), n = [...s].length; if (n < 2 || n > 12) return 'len';
  if (!/^[a-zA-Z0-9\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー・_\-]+$/u.test(s)) return 'form'; const k = c.k = key(s); if ([...k].length < 2) return 'form';
  const V = [k, squeeze(k), leet(k), squeeze(leet(k))]; if (V.some(q => IN.some(w => q.includes(w)) || IS.includes(q))) return 'bad'; if (/\d{7,}/.test(k)) return 'bad'; if (OFF.includes(k) || GUEST.has(k)) return 'taken'; return null;
}
