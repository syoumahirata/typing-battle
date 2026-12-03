/* =========================================================
   titles.js — 称号カタログ
   ・オリジナル称号20種（各1,000コイン）
   ・「好きな曲は〇〇」（3,000コイン／曲名は購入後も変更可）
   ・「生粋のミセスファン」3色（緑3,000 / 赤5,000 / 金10,000）
   ・⏰ 期間限定（2026-12-06 23:59:59 JST まで）
       Wimper（金10,000）／CUTIE STREET メンバー別「〇〇のファン」8種（金10,000）
   ========================================================= */
(function (global) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 期間限定（2026-12-06 23:59:59 JST まで）— アイコン側（js/icons.js）と同じ期限・ラベル */
  var LIMIT_UNTIL = '2026-12-06T23:59:59+09:00';
  var LIMIT_LABEL = '〜12/6 期間限定';

  var TITLES = [
    /* ---- オリジナル称号（20個 / 各1,000コイン） ---- */
    { id: 't_denko', name: '電光石火', price: 1000, variant: 'normal' },
    { id: 't_nomiss', name: 'ノーミス職人', price: 1000, variant: 'normal' },
    { id: 't_kokou', name: '孤高のタイピスト', price: 1000, variant: 'normal' },
    { id: 't_bakusoku', name: '爆速の指先', price: 1000, variant: 'normal' },
    { id: 't_combo', name: 'コンボの鬼', price: 1000, variant: 'normal' },
    { id: 't_shizuka', name: '静かなる刺客', price: 1000, variant: 'normal' },
    { id: 't_houkago', name: '放課後の覇者', price: 1000, variant: 'normal' },
    { id: 't_shinya', name: '深夜のキーボード', price: 1000, variant: 'normal' },
    { id: 't_ichigeki', name: '一撃必殺', price: 1000, variant: 'normal' },
    { id: 't_kaze', name: 'タイピング界の風', price: 1000, variant: 'normal' },
    { id: 't_fukutsu', name: '不屈のチャレンジャー', price: 1000, variant: 'normal' },
    { id: 't_misutacchi', name: 'ミスタッチ知らず', price: 1000, variant: 'normal' },
    { id: 't_mugen', name: '無限のスタミナ', price: 1000, variant: 'normal' },
    { id: 't_renda', name: '高速連打マスター', price: 1000, variant: 'normal' },
    { id: 't_kokken', name: '黒鍵の魔術師', price: 1000, variant: 'normal' },
    { id: 't_kousoku', name: '光速の思考', price: 1000, variant: 'normal' },
    { id: 't_shoubushi', name: '勝負師', price: 1000, variant: 'normal' },
    { id: 't_zekkouchou', name: '今日も絶好調', price: 1000, variant: 'normal' },
    { id: 't_kiroku', name: '記録更新中', price: 1000, variant: 'normal' },
    { id: 't_densetsu', name: '伝説のはじまり', price: 1000, variant: 'normal' },

    /* ---- 好きな曲は〇〇（3色・曲名はあとから変更可／配布コイン不可） ---- */
    { id: 't_song_green', name: '好きな曲は', price: 2000, variant: 'green', song: true, playOnly: true },
    { id: 't_song_red', name: '好きな曲は', price: 4000, variant: 'red', song: true, playOnly: true },
    { id: 't_song_gold', name: '好きな曲は', price: 10000, variant: 'gold', song: true, playOnly: true },

    /* ---- 生粋のミセスファン（3色別売り／配布コイン不可） ---- */
    { id: 't_mrs_green', name: '生粋のミセスファン', price: 3000, variant: 'green', playOnly: true },
    { id: 't_mrs_red', name: '生粋のミセスファン', price: 5000, variant: 'red', playOnly: true },
    { id: 't_mrs_gold', name: '生粋のミセスファン', price: 10000, variant: 'gold', playOnly: true },

    /* ---- ⏰ 期間限定（2026-12-06 23:59:59 JST まで） ---- */
    {
      id: 't_wimper_gold', name: 'Wimper', price: 10000, variant: 'gold', playOnly: true,
      limitedUntil: LIMIT_UNTIL, limitedLabel: LIMIT_LABEL
    },

    /* ---- ⏰ 期間限定：CUTIE STREET メンバー別「〇〇のファン」（金10,000／配布コイン不可） ---- */
    { id: 't_cs_sano',     name: '佐野愛花のファン', price: 10000, variant: 'gold', playOnly: true, limitedUntil: LIMIT_UNTIL, limitedLabel: LIMIT_LABEL },
    { id: 't_cs_furusawa', name: '古澤里紗のファン', price: 10000, variant: 'gold', playOnly: true, limitedUntil: LIMIT_UNTIL, limitedLabel: LIMIT_LABEL },
    { id: 't_cs_itakura',  name: '板倉可奈のファン', price: 10000, variant: 'gold', playOnly: true, limitedUntil: LIMIT_UNTIL, limitedLabel: LIMIT_LABEL },
    { id: 't_cs_kawamoto', name: '川本笑瑠のファン', price: 10000, variant: 'gold', playOnly: true, limitedUntil: LIMIT_UNTIL, limitedLabel: LIMIT_LABEL },
    { id: 't_cs_masuda',   name: '増田彩乃のファン', price: 10000, variant: 'gold', playOnly: true, limitedUntil: LIMIT_UNTIL, limitedLabel: LIMIT_LABEL },
    { id: 't_cs_manabe',   name: '真鍋凪咲のファン', price: 10000, variant: 'gold', playOnly: true, limitedUntil: LIMIT_UNTIL, limitedLabel: LIMIT_LABEL },
    { id: 't_cs_umeda',    name: '梅田みゆのファン', price: 10000, variant: 'gold', playOnly: true, limitedUntil: LIMIT_UNTIL, limitedLabel: LIMIT_LABEL },
    { id: 't_cs_sakuraba', name: '桜庭遥花のファン', price: 10000, variant: 'gold', playOnly: true, limitedUntil: LIMIT_UNTIL, limitedLabel: LIMIT_LABEL }
  ];

  var byId = {};
  TITLES.forEach(function (t) { byId[t.id] = t; });

  function list() { return TITLES.slice(); }
  /* ⏰ いまショップで買える称号（期間限定の販売終了分は外す。所持品は list/find を使う） */
  function forSale() {
    return TITLES.filter(function (t) {
      return !global.Limited || global.Limited.isActive(t);
    });
  }
  function find(id) { return byId[id] || null; }

  /** 表示テキスト（エスケープなし。textContent 用） */
  function text(id, song) {
    var t = find(id);
    if (!t) return '';
    if (t.song) {
      var s = String(song || '').trim();
      return s ? '好きな曲は「' + s + '」' : '好きな曲は…';
    }
    return t.name;
  }

  /** HTML用のバッジ（曲名などユーザー入力は必ずエスケープ） */
  function html(id, song, extraClass) {
    var t = find(id);
    if (!t) return '';
    return '<span class="title-chip t-' + esc(t.variant || 'normal') + (extraClass ? ' ' + extraClass : '') + '">' +
      esc(text(id, song)) + '</span>';
  }

  /** 曲名を安全に保存できる形に整える */
  function cleanSong(song) {
    return String(song || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 24);
  }

  global.Title = {
    list: list,
    forSale: forSale,
    find: find,
    text: text,
    html: html,
    cleanSong: cleanSong,
    esc: esc
  };
})(typeof window !== 'undefined' ? window : globalThis);
