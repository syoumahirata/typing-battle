/* =========================================================
   gear.js — 装備カタログ（武器 / 防具 / お守り）
   ========================================================= */
(function (global) {
  'use strict';

  var SLOTS = [
    { id: 'weapon', label: '武器（キーボード）', icon: '⚔️', effect: '攻撃力アップ' },
    { id: 'armor', label: '防具', icon: '🛡️', effect: '最大HP＆ダメージ軽減' },
    { id: 'charm', label: 'お守り', icon: '🔮', effect: 'コンボ・コインアップ' }
  ];

  var ITEMS = {
    weapon: [
      { id: 'kb_std', name: 'ノーマルキーボード', icon: '⌨️', price: 0, atk: 1.0, desc: '標準装備' },
      { id: 'kb_mech', name: 'メカニカルキーボード', icon: '🔊', price: 150, atk: 1.2, desc: '攻撃 +20%' },
      { id: 'kb_game', name: 'ゲーミングキーボード', icon: '🎮', price: 500, atk: 1.4, desc: '攻撃 +40%' },
      { id: 'kb_rain', name: 'レインボーキーボード', icon: '🌈', price: 1200, atk: 1.6, desc: '攻撃 +60%' },
      { id: 'kb_legend', name: '伝説の鍵盤', icon: '👑', price: 3000, atk: 1.85, desc: '攻撃 +85%' }
    ],
    armor: [
      { id: 'ar_tee', name: 'Tシャツ', icon: '👕', price: 0, hp: 0, reduce: 0, desc: '標準装備' },
      { id: 'ar_hood', name: 'パーカー', icon: '🧥', price: 200, hp: 80, reduce: 0.05, desc: 'HP +80 / 軽減 5%' },
      { id: 'ar_mail', name: 'チェインメイル', icon: '🛡️', price: 600, hp: 160, reduce: 0.10, desc: 'HP +160 / 軽減 10%' },
      { id: 'ar_dragon', name: 'ドラゴンアーマー', icon: '🐉', price: 1500, hp: 260, reduce: 0.18, desc: 'HP +260 / 軽減 18%' }
    ],
    charm: [
      { id: 'ch_none', name: 'なし', icon: '·', price: 0, coin: 1, dmg: 1, desc: 'なし' },
      { id: 'ch_bell', name: '鈴', icon: '🔔', price: 150, coin: 1.2, dmg: 1, desc: 'コイン +20%' },
      { id: 'ch_cat', name: '招き猫', icon: '🐱', price: 700, coin: 1.5, dmg: 1.05, desc: 'コイン +50% / 攻撃 +5%' },
      { id: 'ch_star', name: '星のお守り', icon: '⭐', price: 1200, coin: 1.3, dmg: 1.15, desc: '攻撃 +15% / コイン +30%' }
    ]
  };

  var DEFAULTS = { weapon: 'kb_std', armor: 'ar_tee', charm: 'ch_none' };

  /** 有料装備の使用回数（1回購入ごと） */
  var USES_PER_BUY = 2;

  /* ---------------------------------------------------------
     🪙 コイン倍率UP（武器・防具・お守りとは別枠のアイテムブースト）
     ・5回分 3,000コインで購入。買うたびに残り回数が +5 され、いくつでも買いだめできる
     ・ONにしておくと、コインを獲得するプレイ（練習・対戦・チーム戦）のたびに1回ぶん使う
     ・2倍が最も出やすく、10倍に向かって確率が下がる（合計 100%）
     --------------------------------------------------------- */
  var COIN_BOOST = {
    id: 'cb_boost',
    name: 'コイン倍率UP',
    icon: '🪙',
    price: 3000,       // 1パック（5回分）の価格。通常コインで買える
    uses: 5,           // 1パックで使える回数（購入ごとに加算）
    rates: [
      { mult: 2, weight: 40 },
      { mult: 3, weight: 25 },
      { mult: 4, weight: 15 },
      { mult: 5, weight: 10 },
      { mult: 6, weight: 5 },
      { mult: 7, weight: 2.5 },
      { mult: 8, weight: 1.5 },
      { mult: 9, weight: 0.7 },
      { mult: 10, weight: 0.3 }
    ]
  };

  /** 倍率抽選（2倍が最も高く、10倍に向かって低くなる重み付き） */
  function rollCoinBoost(rnd) {
    var draw = typeof rnd === 'function' ? rnd() : Math.random();
    var total = 0;
    var i;
    for (i = 0; i < COIN_BOOST.rates.length; i++) total += COIN_BOOST.rates[i].weight;
    var t = draw * total;
    for (i = 0; i < COIN_BOOST.rates.length; i++) {
      t -= COIN_BOOST.rates[i].weight;
      if (t < 0) return COIN_BOOST.rates[i].mult;
    }
    return COIN_BOOST.rates[COIN_BOOST.rates.length - 1].mult;
  }

  /** 画面表示用の確率表（%・合計100） */
  function coinBoostRates() {
    var total = 0;
    COIN_BOOST.rates.forEach(function (x) { total += x.weight; });
    return COIN_BOOST.rates.map(function (x) {
      return { mult: x.mult, weight: x.weight, percent: total > 0 ? (x.weight / total) * 100 : 0 };
    });
  }

  function list(slot) { return (ITEMS[slot] || []).slice(); }

  function find(slot, id) {
    var arr = ITEMS[slot] || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }

  function defaultFor(slot) { return find(slot, DEFAULTS[slot]) || (ITEMS[slot] || [])[0]; }

  /** どのスロットの装備か（id検索） */
  function findAny(id) {
    var slots = ['weapon', 'armor', 'charm'];
    for (var i = 0; i < slots.length; i++) {
      var it = find(slots[i], id);
      if (it) return { slot: slots[i], item: it };
    }
    return null;
  }

  /** 装備中の効果をまとめて返す */
  function stats(equipped) {
    var eq = equipped || {};
    var w = find('weapon', eq.weapon) || defaultFor('weapon');
    var a = find('armor', eq.armor) || defaultFor('armor');
    var c = find('charm', eq.charm) || defaultFor('charm');
    return {
      atkMul: (w.atk || 1) * (c.dmg || 1),
      hpBonus: a.hp || 0,
      reduce: a.reduce || 0,
      coinMul: c.coin || 1,
      weapon: w, armor: a, charm: c
    };
  }

  global.Gear = {
    SLOTS: SLOTS,
    ITEMS: ITEMS,
    DEFAULTS: DEFAULTS,
    USES_PER_BUY: USES_PER_BUY,
    COIN_BOOST: COIN_BOOST,
    rollCoinBoost: rollCoinBoost,
    coinBoostRates: coinBoostRates,
    list: list,
    find: find,
    findAny: findAny,
    defaultFor: defaultFor,
    stats: stats,
    allIds: function () {
      var ids = [];
      ['weapon', 'armor', 'charm'].forEach(function (s) {
        (ITEMS[s] || []).forEach(function (it) { ids.push(it.id); });
      });
      return ids;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
