// レートと段位。サーバーと画面の両方で使う
export const START = 1000, AI_TOP = 1199, RANK = [[0, 'ブロンズ', '#e0a070'], [1100, 'シルバー', '#d5dee8'], [1200, 'ゴールド', '#ffc46b'], [1350, 'プラチナ', '#8fe3e0'], [1500, 'ダイヤ', '#9cc4ff'], [1700, 'レジェンド', '#ff9a7a']];
export const rank = r => RANK.findLast(q => r >= q[0]) || RANK[0], rankUp = r => RANK.find(q => q[0] > r);
/** rows: 着順に並べた [{r: レート, ai, n: 対戦数, bad}]。人それぞれの増減を返す。1対1 の勝ち負けの合計で、AI が相手の分は半分。AI に勝って上がれるのは AI_TOP まで */
export function settle(rows) {
  return rows.map((a, i) => {
    if (a.ai || a.bad) return 0; let hu = 0, ai = 0; const K = (a.n < 5 ? 60 : 40) / Math.max(1, rows.length - 1);
    rows.forEach((b, j) => { if (i === j) return; const d = K * ((i < j || b.bad ? 1 : 0) - 1 / (1 + 10 ** ((b.r - a.r) / 400))); if (b.ai) ai += d / 2; else if (!b.bad) hu += d; });
    const r = a.r + hu; if (ai > 0) ai = Math.min(ai, Math.max(0, AI_TOP - r)); return Math.max(100, Math.round(r + ai)) - a.r;
  });
}
