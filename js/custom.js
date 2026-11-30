/* =========================================================
   custom.js — 「✏️ じぶんで指定」お題のキーワード生成
   ・2語以上（スペース/読点/改行区切り）→ その単語をそのままお題に
   ・テーマ1つ → 内蔵テーマ辞書 ＋ Wikipedia日本語版検索API から
     かな・カタカナ（→ひらがな化）・英数字だけの語を集める
   ========================================================= */
(function (global) {
  'use strict';

  var MAX_WORDS = 40;
  var MIN_WORDS = 5;
  var STOP = ('です ます こと もの ため として による など および また この その して した する から まで ' +
    'より について という られ れる られた している した しま でし だっ ます ません よう そう ここ そこ ' +
    'これ それ あれ どの どこ いつ だれ による における として について に関 関す 呼ば 含む 含ま').split(/\s+/);

  /* カタカナ → ひらがな（ローマ字エンジンで打てるように） */
  function kataToHira(s) {
    return String(s).replace(/[\u30a1-\u30f6]/g, function (c) {
      return String.fromCharCode(c.charCodeAt(0) - 0x60);
    });
  }

  function norm(w) {
    return kataToHira(String(w || '').trim()).replace(/\s+/g, '');
  }

  /* ひらがな・英数字・長音だけで、2〜14文字 */
  function valid(w) {
    return /^[ぁ-ゖーa-zA-Z0-9]{2,14}$/.test(w);
  }

  function isStop(w) { return STOP.indexOf(w) >= 0; }

  function splitInput(text) {
    return String(text || '').split(/[\s\u3000,、，;；\/|・\n\r\t]+/).filter(function (w) { return !!w; });
  }

  function cleanWords(arr, dropped) {
    var seen = {}, out = [];
    (arr || []).forEach(function (raw) {
      var w = norm(raw);
      if (!w) return;
      if (!valid(w)) { if (dropped) dropped.push(String(raw)); return; }
      if (seen[w]) return;
      seen[w] = 1;
      out.push(w);
    });
    return out;
  }

  /* ---- Wikipedia日本語版 検索（CORS: origin=*） ---- */
  function pushRuns(out, text) {
    var runs = String(text || '').match(/[ぁ-ゖァ-ヺーA-Za-z0-9]{2,14}/g) || [];
    runs.forEach(function (w) {
      var n = norm(w).toLowerCase();
      if (!valid(n) || isStop(n)) return;
      if (/^[0-9]+$/.test(n)) return;
      out.push(n);
    });
  }

  function wikiWords(theme) {
    if (!global.fetch) return Promise.resolve([]);
    var url = 'https://ja.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*' +
      '&srlimit=20&srsearch=' + encodeURIComponent(theme);
    return global.fetch(url, { mode: 'cors' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var out = [];
        var items = (j && j.query && j.query.search) || [];
        items.forEach(function (it) {
          pushRuns(out, it.title);
          pushRuns(out, String(it.snippet || '').replace(/<[^>]*>/g, ' '));
        });
        return out;
      })
      .catch(function () { return []; });
  }

  /**
   * @param {string} text 入力されたテーマ / 単語リスト
   * @returns {Promise<{words:string[], theme:string, dropped:string[], source:string, error?:string}>}
   */
  function build(text) {
    var raw = String(text || '').trim().slice(0, 200);
    var tokens = splitInput(raw);

    if (!tokens.length) {
      return Promise.resolve({ words: [], theme: '', dropped: [], source: 'none', error: 'テーマか単語を入力してください' });
    }

    /* --- 2語以上：入力された単語をそのままお題にする --- */
    if (tokens.length >= 2) {
      var dropped = [];
      var words = cleanWords(tokens, dropped);
      return Promise.resolve({
        words: words.slice(0, MAX_WORDS),
        theme: raw.slice(0, 30),
        dropped: dropped,
        source: 'words',
        error: words.length >= 2 ? undefined : 'ひらがな・カタカナ・英字の単語を2つ以上入れてください（漢字は使えません）'
      });
    }

    /* --- テーマ1つ：内蔵辞書 + Wikipedia --- */
    var theme = raw;
    var dict = (global.WORDS && global.WORDS.themeWords) ? global.WORDS.themeWords(theme) : [];
    var own = valid(norm(theme)) ? [norm(theme)] : [];

    return wikiWords(theme).then(function (wiki) {
      var merged = [];
      var seen = {};
      function add(list, limit) {
        var count = 0;
        for (var i = 0; i < list.length && count < limit; i++) {
          var w = norm(list[i]);
          if (!valid(w) || seen[w]) continue;
          seen[w] = 1;
          merged.push(w);
          count++;
        }
      }
      add(dict, MAX_WORDS);
      add(own, MAX_WORDS);
      add(cleanWords(wiki), MAX_WORDS);
      merged = merged.slice(0, MAX_WORDS);

      return {
        words: merged,
        theme: theme.slice(0, 30),
        dropped: [],
        source: dict.length ? 'theme+wiki' : 'wiki',
        error: merged.length >= MIN_WORDS ? undefined
          : 'このテーマからキーワードを作れませんでした。単語をスペースで区切って入力してみてください'
      };
    });
  }

  global.Custom = {
    build: build,
    kataToHira: kataToHira,
    valid: valid,
    MIN_WORDS: MIN_WORDS
  };
})(typeof window !== 'undefined' ? window : globalThis);
