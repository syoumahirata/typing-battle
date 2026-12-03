/* =========================================================
   limited.js — 期間限定アイテムの判定
   ・カタログ側は limitedUntil（ISO文字列・日本時間 +09:00）を持つだけ
   ・販売期間を過ぎたら「ショップの一覧」「ガチャのプール」から自動で外れる
     ただし所持している人は、その後もずっと装備・表示できる（store/ui 側は
     所持判定に期間をかけない）
   ・検証用に ?debugNow=2026-12-07T00:00:05+09:00 で「今」を差し替えられる
   ========================================================= */
(function (global) {
  'use strict';

  /** 今回の期間限定の終了時刻（日本時間 2026-12-06 23:59:59） */
  var UNTIL = '2026-12-06T23:59:59+09:00';
  var UNTIL_MS = Date.parse(UNTIL);

  /** テスト用の固定時刻（?debugNow= / ?now=） */
  function debugNow() {
    try {
      var q = global.location && global.location.search;
      if (!q) return null;
      var m = /[?&](?:debugNow|now)=([^&]+)/.exec(q);
      if (!m) return null;
      var s = decodeURIComponent(m[1]).replace(/ /g, '+');
      var t = Date.parse(s);
      return isNaN(t) ? null : t;
    } catch (e) { return null; }
  }

  var fixed = debugNow();

  /** いまの時刻（ミリ秒）。debugNow があればそれを返す */
  function now() { return fixed == null ? Date.now() : fixed; }
  /** 判定用の時刻を固定する（テスト用） */
  function setNow(v) {
    if (v == null) { fixed = null; return; }
    var t = (typeof v === 'number') ? v : Date.parse(String(v));
    if (!isNaN(t)) fixed = t;
  }

  function untilMs(item) {
    if (!item || !item.limitedUntil) return null;
    var t = Date.parse(item.limitedUntil);
    return isNaN(t) ? null : t;
  }

  /** 期間限定アイテムか（limitedUntil を持つ） */
  function isLimited(item) { return !!untilMs(item); }

  /** いま購入できるか（期間限定でないものは常に true） */
  function isActive(item) {
    var t = untilMs(item);
    return t == null ? true : now() <= t;
  }

  /** 販売期間が終わったか（所持品の表示・装備には影響しない） */
  function isExpired(item) {
    var t = untilMs(item);
    return t != null && now() > t;
  }

  /** 一覧に出す「⏰ 〜12/6 期間限定」ラベル */
  function label(item) {
    if (!item) return '';
    return item.limitedLabel || (isLimited(item) ? '期間限定' : '');
  }

  /** 終了までの残り時間（「あと2日」「あと3時間」「あと12分」） */
  function remaining(item) {
    var t = untilMs(item);
    if (t == null) return '';
    var ms = t - now();
    if (ms <= 0) return '販売終了';
    if (ms < 3600000) return 'あと' + Math.max(1, Math.ceil(ms / 60000)) + '分';
    if (ms < 86400000) return 'あと' + Math.ceil(ms / 3600000) + '時間';
    return 'あと' + Math.ceil(ms / 86400000) + '日';
  }

  /** ショップ用のバッジHTML（所持品にも「期間限定」と出せる） */
  function badge(item) {
    if (!isLimited(item)) return '';
    var dead = isExpired(item);
    return '<span class="limited-badge' + (dead ? ' is-over' : '') + '">⏰ ' +
      String(label(item)) + '</span>';
  }

  global.Limited = {
    UNTIL: UNTIL,
    UNTIL_MS: UNTIL_MS,
    now: now,
    setNow: setNow,
    isLimited: isLimited,
    isActive: isActive,
    isExpired: isExpired,
    label: label,
    remaining: remaining,
    badge: badge
  };
})(typeof window !== 'undefined' ? window : globalThis);
