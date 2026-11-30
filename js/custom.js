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
  var STOP = ('です ます ません でした だっ である であり だっ こと もの ため よう そう ここ そこ あそこ ' +
    'この その あの これ それ あれ どの どこ いつ だれ なぜ には では とは へは から まで より ほど など ' +
    'および あるいは または そして しかし また そこで つまり として としての について における による によって ' +
    'という といい という され される られる れる れた られた している して した する しま いられ できる ' +
    'およびその そのもの 関する 関して 含む 含ま 呼ば 呼ばれる 場合 ばあい とき ところ ほか ほかに それぞれ ' +
    'ほとんど すべて とても さらに すでに まだ もう だけ しか ほど くらい ぐらい ' +
    'いられる おける よる として および あるいは または そして しかし そこで つまり もので ことで ことから ばあい').split(/\s+/);

  var STOP_EN = ('the and of in a an for to is on by with as at from that this these those or be are was were ' +
    'it its not no into over under about above after before between during through').split(/\s+/);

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
  /* 文の切れ端の末尾「の」を落とす（ろしあの→ろしあ） */
  function stripTrailingNo(w) {
    if (/^[ぁ-ゖー]+$/.test(w) && w.length > 3 && w.charAt(w.length - 1) === 'の') {
      return w.slice(0, -1);
    }
    return w;
  }

  /* 文の切れ端っぽい語を落とす */
  function looksJunk(n) {
    if (/^[a-z]+$/.test(n)) return n.length < 3;
    if (/[0-9]/.test(n)) return true;
    if (/(ている|でいる|しまう|しまっ|られる|させる|されて|されて|している)$/.test(n)) return true;
    if (/(ください|という|ような|ための|による|について|として|および|など|ばかり|みたい|そうな)$/.test(n)) return true;
    return false;
  }

  function pushRuns(out, text) {
    var runs = String(text || '').match(/[ぁ-ゖァ-ヺーA-Za-z0-9]{2,}/g) || [];
    runs.forEach(function (w) {
      if (String(w).length > 12) return;          // 途中で切れた長い語は捨てる
      var n = norm(w).toLowerCase();
      if (isStop(n)) return;
      n = stripTrailingNo(n);
      if (!valid(n) || isStop(n)) return;
      if (STOP_EN.indexOf(n) >= 0) return;
      if (/^[0-9]+$/.test(n)) return;
      if (looksJunk(n)) return;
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
      add(cleanWords(wiki), 15);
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
