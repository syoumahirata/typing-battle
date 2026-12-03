#!/usr/bin/env python3
"""Mrs. GREEN APPLE 全曲の読み・入力テスト（quickjs で js/romaji.js と js/words.js を実行）"""
import json, sys, os
import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ctx = quickjs.Context()

for f in ('romaji.js', 'words.js'):
    with open(os.path.join(ROOT, 'js', f), encoding='utf-8') as fp:
        ctx.eval(fp.read())

TEST = r"""
(function () {
  var mrs = WORDS.get('mrs').words;
  var out = { count: mrs.length, errors: [], dup: [], keys: {} };
  var seen = {};
  var ALLOWED = /^[ぁ-ゖー]+$/;
  function typeThrough(word) {
    var e = new Romaji.Engine(word);
    var n = 0;
    while (!e.complete) {
      var next = e.nextKeys();
      if (!next.length) return { ok: false, why: 'nextKeys empty' };
      var r = e.type(next[0]);
      if (!r.ok) return { ok: false, why: 'miss ' + next[0] };
      n++;
      if (n > 200) return { ok: false, why: 'too many' };
    }
    return { ok: true, keys: n };
  }
  mrs.forEach(function (w, i) {
    if (!ALLOWED.test(w)) out.errors.push('文字種:' + w);
    if (seen[w] !== undefined) out.dup.push(w + '(' + seen[w] + ',' + i + ')');
    seen[w] = i;
    var lit = Romaji.build(w).filter(function (t) { return t.literal; });
    if (lit.length) out.errors.push('未対応文字:' + w + '->' + lit.map(function (t) { return t.kana; }).join(','));
    var r = typeThrough(w);
    if (!r.ok) out.errors.push('入力不可:' + w + '(' + r.why + ')');
    else out.keys[w] = r.keys;
  });
  var must = ['ふぁみりー','がほうじん','しょきのうた','よろこびのたね','こいとうた','だまし',
    'てんびょうのうた','しゅんしゅう','くじらのうた','あおとなつ','ぼくのこと',
    'わたしはさいきょう','あぽすてりおり','あぷりおり'];
  must.forEach(function (w) { if (mrs.indexOf(w) < 0) out.errors.push('必須の読みなし:' + w); });
  if (mrs.indexOf('ふぁみりえ') >= 0) out.errors.push('誤読 ふぁみりえ が残存');

  out.genres = {};
  ['daily','proverb','mrs','jpop','english'].forEach(function (id) {
    var list = WORDS.get(id).words, s = {}, dups = 0;
    list.forEach(function (w) {
      if (s[w]) dups++;
      s[w] = 1;
      var r = typeThrough(w);
      if (!r.ok) out.errors.push(id + ' 入力不可:' + w);
    });
    out.genres[id] = { n: list.length, dup: dups };
  });
  var mixSet = {};
  WORDS.get('mrs').words.concat(WORDS.get('jpop').words).forEach(function (w) { mixSet[w] = 1; });
  out.mixOverlap = WORDS.get('mrs').words.length + WORDS.get('jpop').words.length - Object.keys(mixSet).length;
  return JSON.stringify(out);
})()
"""

res = json.loads(ctx.eval(TEST))
print('ミセス曲数:', res['count'])
print('重複:', res['dup'] or 'なし')
print('エラー:', len(res['errors']))
for e in res['errors'][:30]:
    print('  -', e)
print('ジャンル:', res['genres'])
print('ミセス＋J-POP の重複曲数:', res['mixOverlap'])
ok = not res['errors'] and not res['dup']
print('ALL OK' if ok else 'FAIL')
sys.exit(0 if ok else 1)
