/* =========================================================
   presents.js — 🎁 プレゼントボックスの中身（報酬）の共通処理
   ・Firebase: /presents/global/{giftId} と /presents/users/{username}/{giftId}
   ・報酬は coins / earned（プレイ獲得コイン）/ iconId / titleId / gearId
   ・受け取り処理は store.js の claimPresents() がまとめて行う
   ・受取期限（expiresAt）と「新規ユーザーにも配るか」（allowNewUsers）の判定もここ
   ========================================================= */
(function (global) {
  'use strict';

  var MAX_COINS = 100000;
  var MAX_TITLE = 30;
  var MAX_MESSAGE = 200;
  var ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var DAY = 86400000;
  var JST = 9 * 3600000;   // 日本時間（UTC+9）

  /** いまの時刻（検証用 ?debugNow= があればその時刻） */
  function now() {
    if (global.Limited && typeof Limited.now === 'function') return Limited.now();
    return Date.now();
  }

  /** 日本時間の「M/D HH:MM」 */
  function jstText(ms) {
    var d = new Date(Math.round(Number(ms)) + JST);
    var mm = d.getUTCMonth() + 1, dd = d.getUTCDate();
    var hh = d.getUTCHours(), mi = d.getUTCMinutes();
    return mm + '/' + dd + ' ' + (hh < 10 ? '0' : '') + hh + ':' + (mi < 10 ? '0' : '') + mi;
  }

  /** 「N日後」の日本時間 23:59:59.999（テストの ?debugNow も基準に使う） */
  function endOfDayAfter(days, base) {
    var n = Math.max(1, Math.min(365, Math.round(Number(days) || 0)));
    var d = new Date((base == null ? now() : base) + JST);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n, 23, 59, 59, 999) - JST;
  }

  /** 残りの日数（日本時間の日付の差。今日中なら 0） */
  function daysLeft(expiresAt, t) {
    var a = new Date((t == null ? now() : t) + JST);
    var b = new Date(Math.round(Number(expiresAt)) + JST);
    var da = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate());
    var db = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate());
    return Math.round((db - da) / DAY);
  }

  /** 「⏰ 12/6 23:59まで（あと3日）」 */
  function expiryText(g, t) {
    if (!g || !g.expiresAt) return '';
    var cur = (t == null ? now() : t);
    var left = '⏰ ' + jstText(g.expiresAt) + 'まで（';
    if (cur > g.expiresAt) return left + '期限切れ）';
    var d = daysLeft(g.expiresAt, cur);
    if (d <= 0) return left + '今日中）';
    return left + 'あと' + d + '日）';
  }

  /** 受取期限を過ぎたか（expiresAt が無ければ期限なし） */
  function isExpired(g, t) {
    if (!g || !g.expiresAt) return false;
    return (t == null ? now() : t) > g.expiresAt;
  }

  /**
   * 新規ユーザーに配らないプレゼントか。
   * ・allowNewUsers === false のときだけ対象
   * ・登録日が分からない既存ユーザー（createdAt なし＝0）には今まで通り届ける
   * ・送信日が分からない旧データ（createdAt なし）も今まで通り全員に届ける
   */
  function blockedForNewUser(g, userCreatedAt) {
    if (!g || g.allowNewUsers !== false) return false;
    var uc = Math.round(Number(userCreatedAt) || 0);
    if (!(uc > 0)) return false;
    var gc = Math.round(Number(g.createdAt) || 0);
    if (!(gc > 0)) return false;
    return uc > gc;
  }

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

  /**
   * プレゼントに入れるアイコン／称号IDを整える。
   * ・既知で無料のもの（配れないもの）は外す
   * ・未知のID（別の版で追加されたアイテム）は消さずに残す（v=58）
   *   └ 古いHTMLで受け取っても、新しい称号・アイコンが失われないように
   */
  function keepIconId(id) {
    var s = String(id || '');
    if (!s) return '';
    var it = Icon.find(s);
    if (!it) return s;
    return it.price > 0 ? s : '';
  }
  function keepTitleId(id) {
    var s = String(id || '');
    if (!s) return '';
    var t = Title.find(s);
    if (!t) return s;
    return t.price > 0 ? s : '';
  }

  /** 保存・表示できる形に整える（送信側・受信側の両方で使う） */
  function clean(gift, fromName) {
    var g = gift || {};
    var at = Number(g.at) || 0;
    var exp = Math.round(Number(g.expiresAt) || 0);
    var out = {
      title: String(g.title || 'プレゼント').slice(0, MAX_TITLE),
      message: String(g.message || '').slice(0, MAX_MESSAGE),
      coins: toInt(g.coins, MAX_COINS),
      coinType: g.coinType === 'earned' ? 'earned' : 'coins',
      iconId: keepIconId(g.iconId),
      titleId: keepTitleId(g.titleId),
      gearId: '',
      gearUses: 0,
      from: String(g.from || fromName || '').slice(0, 16),
      at: at || now(),
      /* 送信時刻（新規ユーザー判定に使う。旧データは at で代用） */
      createdAt: Math.round(Number(g.createdAt) || at || 0),
      /* 受取期限（ミリ秒）。期限なしは null */
      expiresAt: exp > 0 ? exp : null,
      /* 送信後に登録した人にも配るか（旧データは配る） */
      allowNewUsers: g.allowNewUsers !== false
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
    now: now,
    jstText: jstText,
    endOfDayAfter: endOfDayAfter,
    daysLeft: daysLeft,
    expiryText: expiryText,
    isExpired: isExpired,
    blockedForNewUser: blockedForNewUser,
    clean: clean,
    isEmpty: isEmpty,
    rewards: rewards,
    randomId: randomId,
    esc: esc
  };
})(typeof window !== 'undefined' ? window : globalThis);
