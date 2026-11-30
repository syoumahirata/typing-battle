/* =========================================================
   presents.js — 🎁 プレゼントボックスの中身（報酬）の共通処理
   ・Firebase: /presents/global/{giftId} と /presents/users/{username}/{giftId}
   ・報酬は coins / earned（プレイ獲得コイン）/ iconId / titleId / gearId
   ・受け取り処理は store.js の claimPresents() がまとめて行う
   ========================================================= */
(function (global) {
  'use strict';

  var MAX_COINS = 100000;
  var MAX_TITLE = 30;
  var MAX_MESSAGE = 200;
  var ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function toInt(n, max) {
    var v = Math.round(Number(n) || 0);
    if (v < 0) v = 0;
    return Math.min(v, max);
  }

  /** 保存・表示できる形に整える（送信側・受信側の両方で使う） */
  function clean(gift, fromName) {
    var g = gift || {};
    var out = {
      title: String(g.title || 'プレゼント').slice(0, MAX_TITLE),
      message: String(g.message || '').slice(0, MAX_MESSAGE),
      coins: toInt(g.coins, MAX_COINS),
      coinType: g.coinType === 'earned' ? 'earned' : 'coins',
      iconId: Icon.find(g.iconId) && Icon.find(g.iconId).price > 0 ? g.iconId : '',
      titleId: Title.find(g.titleId) && Title.find(g.titleId).price > 0 ? g.titleId : '',
      gearId: '',
      gearUses: 0,
      from: String(g.from || fromName || '').slice(0, 16),
      at: Number(g.at) || Date.now()
    };
    var gear = g.gearId ? Gear.findAny(g.gearId) : null;
    if (gear && gear.item.price > 0) {
      out.gearId = gear.item.id;
      out.gearUses = Math.max(1, Math.min(50, toInt(g.gearUses, 50) || Gear.USES_PER_BUY));
    }
    return out;
  }

  /** 報酬が1つもないプレゼントか */
  function isEmpty(g) {
    return !g.coins && !g.iconId && !g.titleId && !g.gearId;
  }

  /** 表示用の報酬リスト（[{icon, text}]） */
  function rewards(g) {
    var out = [];
    if (g.coins) {
      out.push({
        icon: '🪙',
        text: (g.coinType === 'earned' ? 'プレイ獲得コイン ' : '') + Number(g.coins).toLocaleString() + 'コイン'
      });
    }
    if (g.iconId && Icon.find(g.iconId)) {
      out.push({ icon: '🎨', text: 'アイコン「' + Icon.find(g.iconId).name + '」' });
    }
    if (g.titleId) {
      var t = Title.find(g.titleId);
      if (t) {
        var color = { green: '緑', red: '赤', gold: '金' }[t.variant] || '';
        var name = t.song ? '好きな曲は（' + color + '）' : (t.name + (t.variant && t.variant !== 'normal' ? '（' + color + '）' : ''));
        out.push({ icon: '🏷️', text: '称号「' + name + '」' });
      }
    }
    if (g.gearId) {
      var f = Gear.findAny(g.gearId);
      if (f) out.push({ icon: f.item.icon || '⚔️', text: f.item.name + '（残り使用回数 +' + (g.gearUses || Gear.USES_PER_BUY) + '回）' });
    }
    return out;
  }

  function randomId() {
    var s = '';
    var buf = new Uint8Array(10);
    if (global.crypto && global.crypto.getRandomValues) global.crypto.getRandomValues(buf);
    else for (var i = 0; i < 10; i++) buf[i] = Math.floor(Math.random() * 256);
    for (var j = 0; j < 10; j++) s += ALPHA.charAt(buf[j] % ALPHA.length);
    return 'g' + Date.now().toString(36) + s.slice(0, 4);
  }

  global.Present = {
    MAX_COINS: MAX_COINS,
    MAX_TITLE: MAX_TITLE,
    MAX_MESSAGE: MAX_MESSAGE,
    clean: clean,
    isEmpty: isEmpty,
    rewards: rewards,
    randomId: randomId,
    esc: esc
  };
})(typeof window !== 'undefined' ? window : globalThis);
