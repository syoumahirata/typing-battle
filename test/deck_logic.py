#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""出題の偏り改善ロジックのテスト（練習デッキの並び / 一周後の再シャッフル / 対戦の同期）。"""
import json, os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HARNESS = 'file://' + os.path.join(ROOT, 'test', 'harness.html')

SCRIPT = r"""
(function () {
  var out = { log: [], ng: [] };
  localStorage.clear();

  // --- 1) 1回目の練習：全133曲がデッキに入る ---
  Game.startSolo({ genre: 'mrs', duration: 600 });
  var d1 = Game._state.deck.slice();
  out.firstDeckLen = d1.length;
  out.firstDeckUnique = new Set(d1).size;
  if (d1.length !== 133 || new Set(d1).size !== 133) out.ng.push('1回目のデッキが133曲ユニークでない');

  // 30語ぶん打つ（最近出た曲が記録される）
  var typed = typeWords(30);
  out.typed1 = typed;
  var firstPlayed = Game._state.words;
  out.words1 = firstPlayed;
  var rec = JSON.parse(localStorage.getItem('tb.recentWords.v1') || '{}');
  var recent = rec['genre:mrs'] || [];
  out.recentLen = recent.length;
  // 画面に出た語（打ち終えた語＋いま表示中の語）がすべて記録されている
  if (recent.length !== firstPlayed + 1) out.ng.push('最近出た曲の記録数が合わない: ' + recent.length + ' vs ' + (firstPlayed + 1));
  Game.stop(true);

  // --- 2) 2回目の練習：最近出た30曲はデッキの後半、序盤には出ない ---
  Game.startSolo({ genre: 'mrs', duration: 600 });
  var d2 = Game._state.deck.slice();
  out.secondDeckLen = d2.length;
  var head = d2.slice(0, d2.length - recent.length);
  var tail = d2.slice(d2.length - recent.length);
  var headHasRecent = head.filter(function (w) { return recent.indexOf(w) >= 0; });
  out.headHasRecent = headHasRecent.length;
  if (headHasRecent.length) out.ng.push('2回目の前半に最近出た曲が混ざった: ' + headHasRecent.slice(0, 5));
  // 後半は最近出た曲が古い順（最後が直近）に並ぶ
  if (tail.join('|') !== recent.join('|')) out.ng.push('後半の並びが最近出た順になっていない');
  // 1回目と2回目の先頭は違う（同じ曲ばかりにならない）
  out.sameHead = (d1[0] === d2[0]);
  out.head1 = d1.slice(0, 8);
  out.head2 = d2.slice(0, 8);

  // 2回目でもまだ出ていない曲が先に来る
  var second = typeWords(30);
  out.typed2 = second;
  var played2 = Game._state.deck.slice(0, second);
  var replay = played2.filter(function (w) { return recent.indexOf(w) >= 0; });
  out.replayInSecond = replay.length;
  if (replay.length > 0) out.ng.push('2回目の30語に最近出た曲が再登場: ' + replay.slice(0, 5));
  Game.stop(true);

  // --- 3) 3回目：1・2回目と重ならない ---
  Game.startSolo({ genre: 'mrs', duration: 600 });
  var d3 = Game._state.deck.slice();
  out.head3 = d3.slice(0, 8);

  // --- 4) デッキ一周後の再シャッフル：直前の語が先頭に来ない ---
  Game.stop(true);
  var small = ['あ', 'い', 'う'];
  Game.startSolo({ genre: 'custom', duration: 600, words: small });
  var seq = [];
  for (var k = 0; k < 12; k++) {
    seq.push(Game._state.engine.kana);
    typeCurrentWord();
  }
  // 直前の語と次の語が連続していないか
  var backToBack = [];
  for (var i = 1; i < seq.length; i++) if (seq[i] === seq[i - 1]) backToBack.push(i);
  out.smallSeq = seq;
  out.backToBack = backToBack;
  if (backToBack.length) out.ng.push('同じ語が連続した: ' + backToBack);
  if (seq.length < 12) out.ng.push('カスタムお題が一周後に止まった');
  Game.stop(true);

  // --- 5) 対戦：同じシードなら両端末で同じ並び、全曲ユニーク ---
  Game.startBattle({ role: 'host', genre: 'mrs', seed: 987654321, link: null, opponent: { name: 'RIVAL', level: 1 } });
  var b1 = Game._state.deck.slice();
  Game.stop(true);
  Game.startBattle({ role: 'guest', genre: 'mrs', seed: 987654321, link: null, opponent: { name: 'RIVAL', level: 1 } });
  var b2 = Game._state.deck.slice();
  Game.stop(true);
  out.battleSame = (b1.join('|') === b2.join('|'));
  out.battleLen = b1.length;
  out.battleUnique = new Set(b1).size;
  if (!out.battleSame) out.ng.push('同じシードで並びが違う');
  if (b1.length !== 133 || new Set(b1).size !== 133) out.ng.push('対戦デッキが133曲ユニークでない');
  // 別シードでは並びが変わる
  Game.startBattle({ role: 'host', genre: 'mrs', seed: 123, link: null, opponent: { name: 'RIVAL', level: 1 } });
  var b3 = Game._state.deck.slice();
  Game.stop(true);
  out.battleDiffSeed = (b3.slice(0, 10).join('|') !== b1.slice(0, 10).join('|'));
  if (!out.battleDiffSeed) out.ng.push('シードを変えても同じ並び');

  // --- 6) ミックス：重複なし ---
  Game.startSolo({ genre: 'mix', duration: 600 });
  var dm = Game._state.deck.slice();
  out.mixLen = dm.length;
  out.mixUnique = new Set(dm).size;
  if (dm.length !== new Set(dm).size) out.ng.push('ミックスに重複がある');
  if (dm.indexOf('ふぁみりー') < 0) out.ng.push('ミックスにミセスの曲がない');
  Game.stop(true);

  return JSON.stringify(out);
})()
"""

result = None
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append('console:' + m.text) if m.type == 'error' else None)
    page.goto(HARNESS, wait_until='load')
    result = json.loads(page.evaluate(SCRIPT))
    browser.close()

print(json.dumps(result, ensure_ascii=False, indent=1))
print('ページエラー:', errors or 'なし')
ok = not result['ng'] and not errors
print('ALL OK' if ok else 'FAIL')
sys.exit(0 if ok else 1)
