/* =========================================================
   icons.js — アイコン（アバター）カタログ
   ・すべてオリジナルのインラインSVG（外部画像・実写は不使用）
   ・色とモチーフだけで「誰っぽいか」を表すデザインアバター
   ========================================================= */
(function (global) {
  'use strict';

  var seq = 0;
  function uid() { seq += 1; return 'ic' + seq.toString(36) + 'x'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ---------- 共通パーツ：バスト（肩・頭・髪・目） ---------- */
  function bust(o) {
    o = o || {};
    var skin = o.skin || '#f7d3b5';
    var neck = o.neck || '#e8bd9e';
    var hair = o.hair || '#241611';
    var cloth = o.cloth || '#0b1f18';
    var s = '';
    s += '<path d="M15 64c0-10 7.6-18 17-18s17 8 17 18z" fill="' + cloth + '"/>';
    s += '<rect x="28.5" y="41" width="7" height="9" rx="2" fill="' + neck + '"/>';
    s += '<circle cx="32" cy="30" r="12" fill="' + skin + '"/>';
    s += '<circle cx="20.6" cy="31" r="2.3" fill="' + neck + '"/><circle cx="43.4" cy="31" r="2.3" fill="' + neck + '"/>';
    if (o.long) {
      s += '<path d="M19.5 31c0-9 5.6-15 12.5-15s12.5 6 12.5 15c0 5-1.4 8.4-1.4 8.4l-2.6-1.6.8-9.4c-2.8 2.2-6.4 3.4-9.3 3.4s-6.5-1.2-9.3-3.4l.8 9.4-2.6 1.6S19.5 36 19.5 31z" fill="' + hair + '"/>';
      s += '<path d="M19.5 30v13c0 2.4 2.4 3.4 3.4 2.2V32z" fill="' + hair + '"/>';
      s += '<path d="M44.5 30v13c0 2.4-2.4 3.4-3.4 2.2V32z" fill="' + hair + '"/>';
    } else {
      s += '<path d="M20 30.5c0-9 5.3-15 12-15s12 6 12 15c-1-4.2-3-6.6-5.2-7.6-3 3.2-10 4.2-13.8 2-2 1.4-4 3.2-5 5.6z" fill="' + hair + '"/>';
    }
    s += '<circle cx="27.2" cy="31" r="1.7" fill="#20202a"/><circle cx="36.8" cy="31" r="1.7" fill="#20202a"/>';
    s += '<path d="M29.6 36.4q2.4 2 4.8 0" stroke="#c98d70" stroke-width="1.3" fill="none" stroke-linecap="round"/>';
    return s;
  }

  function headphones(color) {
    return '<path d="M19.4 29.4a12.6 12.6 0 0 1 25.2 0" fill="none" stroke="' + color + '" stroke-width="3.2" stroke-linecap="round"/>' +
      '<rect x="16.4" y="26.8" width="6.2" height="11.4" rx="3.1" fill="' + color + '"/>' +
      '<rect x="41.4" y="26.8" width="6.2" height="11.4" rx="3.1" fill="' + color + '"/>';
  }

  function backdrop(u, c1, c2) {
    return '<defs><linearGradient id="' + u + 'bg" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs>' +
      '<rect width="64" height="64" rx="16" fill="url(#' + u + 'bg)"/>' +
      '<circle cx="32" cy="33" r="27" fill="#ffffff" opacity=".07"/>';
  }

  /* 大森元貴アイコン（背景色だけ差し替え） */
  function omoriSVG(u, c1, c2) {
    return backdrop(u, c1, c2) +
      '<defs><linearGradient id="' + u + 'gd" x1="0" y1="0" x2="1" y2="0">' +
        '<stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#ff9f43"/></linearGradient></defs>' +
      bust({ hair: '#2b1a12', cloth: '#0b241c' }) +
      '<g transform="translate(3 2) rotate(18 46 52)">' +
        '<rect x="43.4" y="14" width="5.2" height="32" rx="2" fill="#241a12"/>' +
        '<rect x="44.4" y="18" width="3.2" height="26" fill="url(#' + u + 'gd)" opacity=".7"/>' +
        '<rect x="44.4" y="24" width="3.2" height=".9" fill="#2a1a12"/>' +
        '<rect x="44.4" y="30" width="3.2" height=".9" fill="#2a1a12"/>' +
        '<rect x="44.4" y="36" width="3.2" height=".9" fill="#2a1a12"/>' +
        '<path d="M41.4 14h10.2l1.8 5.2H39.6z" fill="#1b1b24"/>' +
        '<circle cx="43.4" cy="16.2" r="1" fill="#dfe6ee"/><circle cx="47.6" cy="16.2" r="1" fill="#dfe6ee"/>' +
        '<ellipse cx="46" cy="52" rx="9.6" ry="8" fill="#d19a5b"/>' +
        '<circle cx="46" cy="51" r="2.9" fill="#3a2410"/>' +
        '<rect x="35.8" y="53.4" width="6" height="2" rx="1" fill="#3a2410"/>' +
      '</g>' +
      headphones('#0d1a15') +
      '<g transform="rotate(20 46 34)">' +
        '<rect x="43" y="27.5" width="6" height="10" rx="3" fill="#e9eff6"/>' +
        '<rect x="44.2" y="36.5" width="3.6" height="9" rx="1.8" fill="#94a2b4"/>' +
        '<rect x="41.4" y="37.6" width="9.2" height="2.2" rx="1.1" fill="#94a2b4"/>' +
      '</g>' +
      '<path d="M12 22c3.4 1.2 5.2 3.4 4.6 6.6" stroke="#ffffff" stroke-width="1.6" fill="none" opacity=".5" stroke-linecap="round"/>' +
      '<circle cx="11.6" cy="29.4" r="2.4" fill="#ffffff" opacity=".5"/>';
  }

  /* 野田洋次郎アイコン（金背景／黒ハット・長い黒髪・マイク・ギター） */
  function nodaSVG(u) {
    return backdrop(u, '#3a2604', '#ffd166') +
      '<defs>' +
        '<linearGradient id="' + u + 'ht" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#4a4e57"/><stop offset="1" stop-color="#0f1115"/></linearGradient>' +
        '<linearGradient id="' + u + 'mc" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0" stop-color="#f9fbfd"/><stop offset=".55" stop-color="#c8d2de"/><stop offset="1" stop-color="#8b97a8"/></linearGradient>' +
        '<linearGradient id="' + u + 'gt" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#d3a468"/><stop offset=".55" stop-color="#a4722f"/><stop offset="1" stop-color="#6b4318"/></linearGradient>' +
      '</defs>' +
      /* 首（ジャケットの後ろ） */
      '<rect x="28.4" y="39.6" width="7.2" height="9" rx="2.4" fill="#e8bd9e"/>' +
      /* 肩・黒のジャケット */
      '<path d="M12.4 64c0-11.6 8.8-19.8 19.6-19.8S51.6 52.4 51.6 64z" fill="#14161c"/>' +
      '<path d="M26.2 45.4 32 51l5.8-5.6" fill="none" stroke="#ffd166" stroke-width="1.1" opacity=".6" stroke-linejoin="round"/>' +
      /* 立てかけたアコースティックギター（左下） */
      '<g>' +
        '<ellipse cx="2.6" cy="60.2" rx="14" ry="12.6" fill="url(#' + u + 'gt)"/>' +
        '<ellipse cx="2.6" cy="60.2" rx="14" ry="12.6" fill="none" stroke="#f3d69c" stroke-width=".8" opacity=".55"/>' +
        '<ellipse cx="2.6" cy="60.2" rx="10.4" ry="9.2" fill="none" stroke="#f7e2b8" stroke-width=".7" opacity=".45"/>' +
        '<circle cx="6.4" cy="55.4" r="3.2" fill="#241708"/>' +
        '<circle cx="6.4" cy="55.4" r="3.2" fill="none" stroke="#e2b45a" stroke-width=".8" opacity=".8"/>' +
        '<rect x="-.4" y="60.8" width="10.4" height="1.7" rx=".85" fill="#33200f"/>' +
        '<rect x="4" y="29.4" width="4.1" height="21.6" rx="1.4" fill="#3a2817"/>' +
        '<path d="M4 34h4.1M4 37.4h4.1M4 40.8h4.1M4 44.2h4.1" stroke="#e8cf9b" stroke-width=".5" opacity=".7"/>' +
        '<path d="M5.2 29.4v21.2M6.9 29.4v21.2" stroke="#fff4d8" stroke-width=".35" opacity=".6"/>' +
        '<path d="M3.4 29.4h5.3l1.6-7H1.8z" fill="#241a10"/>' +
        '<circle cx="1.9" cy="24.4" r=".9" fill="#c9ad72"/><circle cx="10.2" cy="24.4" r=".9" fill="#c9ad72"/>' +
      '</g>' +
      /* 頭・耳 */
      '<circle cx="32" cy="29.4" r="11.7" fill="#f7d3b5"/>' +
      '<circle cx="20.4" cy="31.2" r="2.2" fill="#e8bd9e"/><circle cx="43.6" cy="31.2" r="2.2" fill="#e8bd9e"/>' +
      /* 長い黒髪（肩まで） */
      '<path d="M19.2 29.2c0-8.9 5.6-14.8 12.8-14.8s12.8 5.9 12.8 14.8c0 2.6-.3 4.9-.9 6.9l-3.5-.8.5-6.7c-2.6 1.9-5.7 2.7-8.9 2.7s-6.3-.8-8.9-2.7l.5 6.7-3.5.8c-.6-2-.9-4.3-.9-6.9z" fill="#15161c"/>' +
      '<path d="M19.4 26.4v14.4c0 2.7 2.9 3.9 4 2.4V30.2z" fill="#15161c"/>' +
      '<path d="M44.6 26.4v14.4c0 2.7-2.9 3.9-4 2.4V30.2z" fill="#15161c"/>' +
      /* 前髪（ジグザグの流し前髪） */
      '<path d="M21 25.8c.6-4.8 4.8-8 11-8s10.4 3.2 11 8l-3.3 3.3-1.7-2.5-2.7 2.9-2.2-2.7-2.5 2.7-2.3-2.7-2.5 2.5-1.8-2.3z" fill="#15161c"/>' +
      /* 顔 */
      '<circle cx="27.1" cy="31.5" r="1.7" fill="#20202a"/><circle cx="36.9" cy="31.5" r="1.7" fill="#20202a"/>' +
      '<path d="M24.8 29.2q2-1 4 0M39.2 29.2q-2-1-4 0" stroke="#15161c" stroke-width=".9" fill="none" stroke-linecap="round" opacity=".8"/>' +
      '<path d="M31.8 32.6v2.2" stroke="#dcae90" stroke-width="1" stroke-linecap="round"/>' +
      '<ellipse cx="32" cy="37.8" rx="2.1" ry="1.4" fill="#8f4a44"/>' +
      '<path d="M29.4 40.6q2.6 1.4 5.2 0" stroke="#e4b79a" stroke-width="1" fill="none" stroke-linecap="round" opacity=".9"/>' +
      /* 黒ハット（つば＋クラウン＋金の帯） */
      '<ellipse cx="32" cy="17.6" rx="17" ry="4.4" fill="#0d0f13"/>' +
      '<ellipse cx="32" cy="16.4" rx="17" ry="4.2" fill="#1b1e25"/>' +
      '<path d="M21.4 16.4c0-6.6 4.7-10.9 10.6-10.9s10.6 4.3 10.6 10.9z" fill="url(#' + u + 'ht)"/>' +
      '<rect x="21.4" y="12.6" width="21.2" height="2.7" fill="#e2b45a" opacity=".9"/>' +
      '<rect x="21.4" y="12.6" width="21.2" height=".9" fill="#fff0b8" opacity=".8"/>' +
      '<path d="M26.4 11.8c.6-2.6 2.6-4.2 5.6-4.2" stroke="#8d939e" stroke-width="1" fill="none" opacity=".55" stroke-linecap="round"/>' +
      /* マイク（口元の右）＋握る手 */
      '<g transform="rotate(-18 47 44)">' +
        '<rect x="44.6" y="40" width="4.9" height="15.2" rx="2.45" fill="#23262e"/>' +
        '<rect x="44.6" y="41.6" width="4.9" height="1.5" fill="#ffd166" opacity=".9"/>' +
        '<ellipse cx="47" cy="36.6" rx="3.4" ry="4" fill="url(#' + u + 'mc)"/>' +
        '<path d="M44.4 34.6h5.2M44.1 36.2h5.8M44.4 37.8h5.2" stroke="#6f7d8f" stroke-width=".6" opacity=".85"/>' +
        '<ellipse cx="47.4" cy="48.6" rx="4.3" ry="3.2" fill="#f7d3b5"/>' +
        '<path d="M44.2 47.8h6.2M44.5 49.6h5.6" stroke="#dcae90" stroke-width=".65" stroke-linecap="round"/>' +
      '</g>' +
      /* きらめき */
      '<path d="M11.8 9.6l1.2 3.4 3.4 1.2-3.4 1.2-1.2 3.4-1.2-3.4L7.2 14.2l3.4-1.2z" fill="#fff8e1" opacity=".9"/>' +
      '<path d="M55.6 21.6l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="#fff8e1" opacity=".75"/>' +
      '<circle cx="54.4" cy="46.6" r="1.8" fill="#fff8e1" opacity=".55"/>';
  }

  var ICONS = [
    /* ---------- 標準 ---------- */
    {
      id: 'ic_initial', name: 'イニシャル', sub: '名前の頭文字（標準）', price: 0,
      svg: function (name, u) {
        var ch = String(name || '').trim().charAt(0) || 'ゲ';
        return '<defs><linearGradient id="' + u + 'bg" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>' +
          '<rect width="64" height="64" rx="16" fill="url(#' + u + 'bg)"/>' +
          '<circle cx="32" cy="32" r="25" fill="#ffffff" opacity=".12"/>' +
          '<circle cx="32" cy="32" r="25" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="1.4"/>' +
          '<text x="32" y="42.5" text-anchor="middle" font-family="system-ui,-apple-system,\'Hiragino Sans\',sans-serif" ' +
          'font-size="26" font-weight="800" fill="#ffffff">' + esc(ch) + '</text>';
      }
    },

    /* ---------- ボーカル＆ギター（背景色ちがい／マイク・ギター） ---------- */
    {
      id: 'ic_omori', name: '大森元貴', sub: 'ボーカル＆ギター・ミセスカラー', price: 10000, playOnly: true,
      /* 無印の大森元貴は廃止（ショップ・ガチャ・プレゼントの選択肢から外す）。
         すでに所持・装備していた人は緑背景版へ安全に引き継ぐ（store.js の iconId） */
      retired: true,
      svg: function (name, u) { return omoriSVG(u, '#07352a', '#2fbf87'); }
    },
    {
      id: 'ic_omori_green', name: '大森元貴（緑）', sub: 'ボーカル＆ギター・緑背景', price: 4000, playOnly: true,
      svg: function (name, u) { return omoriSVG(u, '#053a2b', '#3ddc97'); }
    },
    {
      id: 'ic_omori_red', name: '大森元貴（赤）', sub: 'ボーカル＆ギター・赤背景', price: 6000, playOnly: true,
      svg: function (name, u) { return omoriSVG(u, '#3d0713', '#ff4d6d'); }
    },
    {
      id: 'ic_omori_gold', name: '大森元貴（金）', sub: 'ボーカル＆ギター・金背景', price: 12000, playOnly: true,
      svg: function (name, u) { return omoriSVG(u, '#3a2604', '#ffd166'); }
    },
    {
      id: 'ic_noda_gold', name: '野田洋次郎（金）', sub: 'RADWIMPSボーカル・金背景', price: 12000, playOnly: true,
      svg: function (name, u) { return nodaSVG(u); }
    },

    /* ---------- キーボード＆フルート（ブルー） ---------- */
    {
      id: 'ic_fujisawa', name: '藤澤涼架', sub: 'キーボード＆フルート', price: 7500, playOnly: true,
      svg: function (name, u) {
        return backdrop(u, '#0a2440', '#3aa9f0') +
          bust({ hair: '#4b3524', cloth: '#0b2135' }) +
          headphones('#0b1622') +
          /* フルート（口元から斜め下へ） */
          '<g transform="rotate(14 34 39)">' +
            '<rect x="30" y="36.6" width="30" height="4.8" rx="2.4" fill="#e7eef7"/>' +
            '<rect x="30" y="36.6" width="30" height="1.6" rx=".8" fill="#ffffff" opacity=".8"/>' +
            '<circle cx="39" cy="39" r="1.3" fill="#7f8ea3"/><circle cx="44" cy="39" r="1.3" fill="#7f8ea3"/>' +
            '<circle cx="49" cy="39" r="1.3" fill="#7f8ea3"/><circle cx="54" cy="39" r="1.3" fill="#7f8ea3"/>' +
          '</g>' +
          /* 鍵盤 */
          '<g>' +
            '<rect x="5" y="49" width="54" height="13" rx="2.6" fill="#f8fafc"/>' +
            '<rect x="5" y="49" width="54" height="4" rx="2" fill="#dbe4ee"/>' +
            '<rect x="11" y="49" width="4" height="7.4" fill="#1f2937"/>' +
            '<rect x="18" y="49" width="4" height="7.4" fill="#1f2937"/>' +
            '<rect x="25" y="49" width="4" height="7.4" fill="#1f2937"/>' +
            '<rect x="36" y="49" width="4" height="7.4" fill="#1f2937"/>' +
            '<rect x="43" y="49" width="4" height="7.4" fill="#1f2937"/>' +
            '<rect x="50" y="49" width="4" height="7.4" fill="#1f2937"/>' +
          '</g>' +
          '<path d="M9 18h9M9 24h7" stroke="#bfe6ff" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>';
      }
    },

    /* ---------- エレキギター（マゼンタ） ---------- */
    {
      id: 'ic_wakai', name: '若井滉斗', sub: 'エレキギター', price: 7500, playOnly: true,
      svg: function (name, u) {
        return backdrop(u, '#2a0a24', '#e0397f') +
          bust({ hair: '#1c1116', cloth: '#1a1030' }) +
          headphones('#120a1c') +
          /* エレキギター（左下から右上へ構える） */
          '<g transform="rotate(-22 19 52)">' +
            '<rect x="26" y="49.2" width="32" height="4.2" rx="1.6" fill="#2a1a12"/>' +
            '<rect x="27" y="50" width="30" height="2.6" fill="#ffd166" opacity=".55"/>' +
            '<rect x="33" y="49.2" width=".9" height="4.2" fill="#1a1108"/>' +
            '<rect x="39" y="49.2" width=".9" height="4.2" fill="#1a1108"/>' +
            '<rect x="45" y="49.2" width=".9" height="4.2" fill="#1a1108"/>' +
            '<rect x="51" y="49.2" width=".9" height="4.2" fill="#1a1108"/>' +
            '<path d="M57 46.2h7.4l1.6 5.4h-9.2z" fill="#f4f6f8"/>' +
            '<circle cx="59" cy="48" r="1" fill="#8b98a8"/><circle cx="62" cy="48" r="1" fill="#8b98a8"/>' +
            '<ellipse cx="18" cy="52" rx="10.4" ry="8.6" fill="#ff3d7f"/>' +
            '<path d="M12.6 47.8c4-2.6 9.4-2.6 11.6.4-2 3.6-7.4 3.6-11.6.4z" fill="#ffe066" opacity=".9"/>' +
            '<rect x="14.4" y="49.2" width="6.6" height="1.7" rx=".85" fill="#231018" opacity=".75"/>' +
            '<rect x="14.4" y="52.6" width="6.6" height="1.7" rx=".85" fill="#231018" opacity=".75"/>' +
            '<circle cx="24" cy="47.4" r="1.1" fill="#ffe066"/>' +
          '</g>' +
          '<path d="M50 16l3.6 3.6M53 12l2.6 2.6" stroke="#ffd1e6" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>';
      }
    },

    /* ---------- 炎 ---------- */
    {
      id: 'ic_flame', name: '炎', sub: 'メラメラ', price: 150,
      svg: function (name, u) {
        return '<defs>' +
            '<linearGradient id="' + u + 'bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b0b12"/><stop offset="1" stop-color="#3b1020"/></linearGradient>' +
            '<linearGradient id="' + u + 'fl" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff2d55"/><stop offset=".55" stop-color="#ff8c1a"/><stop offset="1" stop-color="#ffe066"/></linearGradient>' +
          '</defs>' +
          '<rect width="64" height="64" rx="16" fill="url(#' + u + 'bg)"/>' +
          '<circle cx="32" cy="34" r="24" fill="#ff6b35" opacity=".12"/>' +
          '<path d="M32 7c7 9.4 13 13.6 13 24.4 0 9.6-5.8 16.4-13 16.4s-13-6.8-13-16.4C19 24.6 22.2 21 26.2 17c.2 3.8 1.8 6.2 4.8 5.6C30.2 17.6 30.6 12.4 32 7z" fill="url(#' + u + 'fl)"/>' +
          '<path d="M32 33.5c2.9 3.3 4.7 5.6 4.7 8.9 0 3.7-2.1 6.1-4.7 6.1s-4.7-2.4-4.7-6.1c0-3.3 1.8-5.6 4.7-8.9z" fill="#fff6c2" opacity=".95"/>';
      }
    },

    /* ---------- サイバー猫 ---------- */
    {
      id: 'ic_neko', name: 'サイバー猫', sub: 'ネオンにゃん', price: 350,
      svg: function (name, u) {
        return '<defs>' +
            '<linearGradient id="' + u + 'bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1026"/><stop offset="1" stop-color="#241a5c"/></linearGradient>' +
            '<linearGradient id="' + u + 'vs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#a855f7"/></linearGradient>' +
          '</defs>' +
          '<rect width="64" height="64" rx="16" fill="url(#' + u + 'bg)"/>' +
          '<path d="M15 27 12.4 10l15.4 7.2zM49 27l2.6-17-15.4 7.2z" fill="#111a3d" stroke="#22d3ee" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<path d="M13.6 34.4c0-10.2 8.2-17.4 18.4-17.4s18.4 7.2 18.4 17.4S42.2 52 32 52 13.6 44.6 13.6 34.4z" fill="#0d1430" stroke="#22d3ee" stroke-width="1.8"/>' +
          '<rect x="18.6" y="28.4" width="26.8" height="9.2" rx="4.6" fill="url(#' + u + 'vs)"/>' +
          '<rect x="24" y="31" width="5" height="4" rx="2" fill="#04121a"/><rect x="35" y="31" width="5" height="4" rx="2" fill="#04121a"/>' +
          '<path d="M28.4 41.6h7.2M32 41.6v3.2" stroke="#7dd3fc" stroke-width="1.6" stroke-linecap="round"/>' +
          '<path d="M3.6 32h9M3.6 38h8M60.4 32h-9M60.4 38h-8" stroke="#a855f7" stroke-width="1.5" stroke-linecap="round" opacity=".85"/>';
      }
    },

    /* ---------- クラウン ---------- */
    {
      id: 'ic_crown', name: 'クラウン', sub: '王冠', price: 500,
      svg: function (name, u) {
        return '<defs>' +
            '<linearGradient id="' + u + 'bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#241a52"/><stop offset="1" stop-color="#6d28d9"/></linearGradient>' +
            '<linearGradient id="' + u + 'gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset=".55" stop-color="#ffd166"/><stop offset="1" stop-color="#f59e0b"/></linearGradient>' +
          '</defs>' +
          '<rect width="64" height="64" rx="16" fill="url(#' + u + 'bg)"/>' +
          '<circle cx="32" cy="34" r="24" fill="#ffd166" opacity=".12"/>' +
          '<path d="M13.6 45 9.2 21.6l11.8 8L32 12.4l11 17.2 11.8-8L50.4 45z" fill="url(#' + u + 'gd)"/>' +
          '<rect x="13" y="45" width="38" height="7.4" rx="3.2" fill="#ffd166"/>' +
          '<rect x="13" y="45" width="38" height="3" rx="1.5" fill="#fff0b8" opacity=".7"/>' +
          '<circle cx="22" cy="48.6" r="1.9" fill="#ff4d6d"/><circle cx="32" cy="48.6" r="1.9" fill="#38bdf8"/>' +
          '<circle cx="42" cy="48.6" r="1.9" fill="#3ddc97"/>' +
          '<circle cx="32" cy="22.6" r="2.6" fill="#ff4d6d"/>' +
          '<circle cx="15.4" cy="26.4" r="1.8" fill="#38bdf8"/><circle cx="48.6" cy="26.4" r="1.8" fill="#3ddc97"/>';
      }
    },

    /* ---------- 音符 ---------- */
    {
      id: 'ic_note', name: '音符', sub: 'ミュージック', price: 200,
      svg: function (name, u) {
        return '<defs>' +
            '<linearGradient id="' + u + 'bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b1033"/><stop offset="1" stop-color="#4c1d95"/></linearGradient>' +
            '<linearGradient id="' + u + 'nt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7cf7d0"/><stop offset="1" stop-color="#22d3ee"/></linearGradient>' +
          '</defs>' +
          '<rect width="64" height="64" rx="16" fill="url(#' + u + 'bg)"/>' +
          '<g stroke="#ffffff" stroke-opacity=".14" stroke-width="1.2">' +
            '<path d="M6 24h52M6 32h52M6 40h52M6 48h52"/></g>' +
          '<rect x="31.4" y="16" width="3.4" height="30" rx="1.4" fill="url(#' + u + 'nt)"/>' +
          '<ellipse cx="27.2" cy="45.4" rx="7.6" ry="5.8" transform="rotate(-22 27.2 45.4)" fill="url(#' + u + 'nt)"/>' +
          '<path d="M34.8 16c7.2 3 9.6 8.6 8.2 15.4-1.8-4.6-5-7.2-8.2-7.8z" fill="#a7f3d0"/>' +
          '<circle cx="46" cy="44" r="3.2" fill="#a7f3d0" opacity=".85"/>';
      }
    },

    /* ---------- スター ---------- */
    {
      id: 'ic_star', name: 'スター', sub: 'きらめき', price: 300,
      svg: function (name, u) {
        return '<defs>' +
            '<linearGradient id="' + u + 'bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#072a3d"/><stop offset="1" stop-color="#0e7490"/></linearGradient>' +
            '<linearGradient id="' + u + 'st" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c2"/><stop offset=".6" stop-color="#ffd166"/><stop offset="1" stop-color="#ff9f43"/></linearGradient>' +
          '</defs>' +
          '<rect width="64" height="64" rx="16" fill="url(#' + u + 'bg)"/>' +
          '<circle cx="32" cy="34" r="23" fill="#ffd166" opacity=".14"/>' +
          '<path d="M32.0 14.0 L37.1 27.0 L51.0 27.8 L40.2 36.7 L43.8 50.2 L32.0 42.6 L20.2 50.2 L23.8 36.7 L13.0 27.8 L26.9 27.0Z" fill="url(#' + u + 'st)" stroke="#fff6c2" stroke-width="1.2" stroke-linejoin="round"/>' +
          '<path d="M52 12l1.2 3.2 3.2 1.2-3.2 1.2L52 20.8l-1.2-3.2L47.6 16.4l3.2-1.2z" fill="#ffffff" opacity=".85"/>';
      }
    }
  ];

  var byId = {};
  ICONS.forEach(function (it) { byId[it.id] = it; });

  var DEFAULT_ICON = 'ic_initial';

  /* 販売・抽選に出すアイコン（retired は除外。find では従来どおり解決できる） */
  function list() { return ICONS.filter(function (it) { return !it.retired; }); }
  function find(id) { return byId[id] || null; }
  function nameOf(id) { var it = find(id); return it ? it.name : ''; }

  function html(id, name) {
    var def = find(id) || byId[DEFAULT_ICON];
    var u = uid();
    return '<svg class="ic-svg" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      def.svg(name, u) + '</svg>';
  }

  global.Icon = {
    DEFAULT: DEFAULT_ICON,
    list: list,
    find: find,
    nameOf: nameOf,
    html: html,
    ids: function () { return list().map(function (it) { return it.id; }); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
