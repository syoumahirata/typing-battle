/* =========================================================
   romaji.js — かな→ローマ字 入力エンジン
   し = si / shi 、 つ = tu / tsu 、 っ = 子音重ね 、 ん = n / nn など
   複数の綴りを同時に受け付けるステートマシン方式。
   ========================================================= */
(function (global) {
  'use strict';

  var SINGLE = {
    'あ': ['a'], 'い': ['i'], 'う': ['u'], 'え': ['e'], 'お': ['o'],
    'か': ['ka'], 'き': ['ki'], 'く': ['ku'], 'け': ['ke'], 'こ': ['ko'],
    'が': ['ga'], 'ぎ': ['gi'], 'ぐ': ['gu'], 'げ': ['ge'], 'ご': ['go'],
    'さ': ['sa'], 'し': ['si', 'shi', 'ci'], 'す': ['su'], 'せ': ['se'], 'そ': ['so'],
    'ざ': ['za'], 'じ': ['zi', 'ji'], 'ず': ['zu'], 'ぜ': ['ze'], 'ぞ': ['zo'],
    'た': ['ta'], 'ち': ['ti', 'chi'], 'つ': ['tu', 'tsu'], 'て': ['te'], 'と': ['to'],
    'だ': ['da'], 'ぢ': ['di'], 'づ': ['du'], 'で': ['de'], 'ど': ['do'],
    'な': ['na'], 'に': ['ni'], 'ぬ': ['nu'], 'ね': ['ne'], 'の': ['no'],
    'は': ['ha'], 'ひ': ['hi'], 'ふ': ['hu', 'fu'], 'へ': ['he'], 'ほ': ['ho'],
    'ば': ['ba'], 'び': ['bi'], 'ぶ': ['bu'], 'べ': ['be'], 'ぼ': ['bo'],
    'ぱ': ['pa'], 'ぴ': ['pi'], 'ぷ': ['pu'], 'ぺ': ['pe'], 'ぽ': ['po'],
    'ま': ['ma'], 'み': ['mi'], 'む': ['mu'], 'め': ['me'], 'も': ['mo'],
    'や': ['ya'], 'ゆ': ['yu'], 'よ': ['yo'],
    'ら': ['ra'], 'り': ['ri'], 'る': ['ru'], 'れ': ['re'], 'ろ': ['ro'],
    'わ': ['wa'], 'ゐ': ['wi'], 'ゑ': ['we'], 'を': ['wo', 'o'],
    'ん': ['n'],
    'っ': [''],
    'ー': ['-'], '〜': ['-'],
    'ゃ': ['lya', 'xya'], 'ゅ': ['lyu', 'xyu'], 'ょ': ['lyo', 'xyo'],
    'ぁ': ['la', 'xa'], 'ぃ': ['li', 'xi'], 'ぅ': ['lu', 'xu'], 'ぇ': ['le', 'xe'], 'ぉ': ['lo', 'xo'],
    'ゎ': ['lwa', 'xwa'], 'ゔ': ['vu'], 'ゕ': ['lka', 'xka'], 'ゖ': ['lke', 'xke']
  };

  var COMBO = {
    'きゃ': ['kya'], 'きゅ': ['kyu'], 'きょ': ['kyo'],
    'しゃ': ['sya', 'sha'], 'しゅ': ['syu', 'shu'], 'しょ': ['syo', 'sho'], 'しぇ': ['sye', 'she'],
    'ちゃ': ['tya', 'cha'], 'ちゅ': ['tyu', 'chu'], 'ちょ': ['tyo', 'cho'], 'ちぇ': ['tye', 'che'],
    'にゃ': ['nya'], 'にゅ': ['nyu'], 'にょ': ['nyo'],
    'ひゃ': ['hya'], 'ひゅ': ['hyu'], 'ひょ': ['hyo'],
    'みゃ': ['mya'], 'みゅ': ['myu'], 'みょ': ['myo'],
    'りゃ': ['rya'], 'りゅ': ['ryu'], 'りょ': ['ryo'],
    'ぎゃ': ['gya'], 'ぎゅ': ['gyu'], 'ぎょ': ['gyo'],
    'じゃ': ['zya', 'ja', 'jya'], 'じゅ': ['zyu', 'ju', 'jyu'], 'じょ': ['zyo', 'jo', 'jyo'], 'じぇ': ['zye', 'je'],
    'びゃ': ['bya'], 'びゅ': ['byu'], 'びょ': ['byo'],
    'ぴゃ': ['pya'], 'ぴゅ': ['pyu'], 'ぴょ': ['pyo'],
    'ふぁ': ['fa'], 'ふぃ': ['fi'], 'ふぇ': ['fe'], 'ふぉ': ['fo'],
    'てぃ': ['thi', 'texi'], 'でぃ': ['dhi', 'dexi'],
    'とぅ': ['twu', 'toxu'], 'どぅ': ['dwu', 'doxu'],
    'うぃ': ['wi'], 'うぇ': ['we'], 'うぉ': ['wo'],
    'いぇ': ['ye'],
    'ゔぁ': ['va'], 'ゔぃ': ['vi'], 'ゔぇ': ['ve'], 'ゔぉ': ['vo'],
    'くぁ': ['kwa', 'qa'], 'ぐぁ': ['gwa']
  };

  var VOWELS = 'aiueo';
  var VOWEL_OR_Y = 'aiueoy';

  function tokenize(str) {
    var tokens = [];
    var i = 0;
    while (i < str.length) {
      var two = str.substr(i, 2);
      if (COMBO[two]) {
        tokens.push({ kana: two, alts: COMBO[two].slice() });
        i += 2;
        continue;
      }
      var ch = str.charAt(i);
      if (SINGLE[ch]) {
        tokens.push({ kana: ch, alts: SINGLE[ch].slice() });
        i += 1;
        continue;
      }
      if (ch === ' ' || ch === '　') {
        tokens.push({ kana: ' ', alts: [' ', '\u3000'] });
        i += 1;
        continue;
      }
      tokens.push({ kana: ch, alts: [ch.toLowerCase()], literal: true });
      i += 1;
    }
    return tokens;
  }

  function lastVowel(tok) {
    if (!tok) return '';
    var a = tok.alts[0] || '';
    for (var i = a.length - 1; i >= 0; i--) {
      if (VOWELS.indexOf(a.charAt(i)) >= 0) return a.charAt(i);
    }
    return '';
  }

  function build(kana) {
    var raw = tokenize(kana);
    var out = [];

    for (var i = 0; i < raw.length; i++) {
      var t = raw[i];

      /* --- っ : 次の子音を重ねる --- */
      if (t.kana === 'っ') {
        var nx = raw[i + 1];
        if (nx && !nx.literal) {
          var dalts = [];
          for (var k = 0; k < nx.alts.length; k++) {
            var a = nx.alts[k];
            if (!a) continue;
            var c = a.charAt(0);
            if (VOWELS.indexOf(c) >= 0) continue;
            var doubled = c + a;
            if (dalts.indexOf(doubled) < 0) dalts.push(doubled);
            if (a.slice(0, 2) === 'ch') {
              var tc = 't' + a;
              if (dalts.indexOf(tc) < 0) dalts.push(tc);
            }
          }
          if (dalts.length) {
            out.push({ kana: 'っ' + nx.kana, alts: dalts, sokuon: true });
            i += 1;
            continue;
          }
        }
        out.push({ kana: 'っ', alts: ['ltu', 'xtu'], sokuon: true });
        continue;
      }

      /* --- ん : 母音・や行の前は nn / n' --- */
      if (t.kana === 'ん') {
        var next = raw[i + 1];
        var needDouble = false;
        if (next && !next.literal) {
          for (var n = 0; n < next.alts.length; n++) {
            var fc = next.alts[n].charAt(0);
            if (VOWEL_OR_Y.indexOf(fc) >= 0) { needDouble = true; break; }
          }
        } else if (next && next.literal) {
          if (VOWEL_OR_Y.indexOf(next.alts[0].charAt(0)) >= 0) needDouble = true;
        }
        t = { kana: 'ん', alts: needDouble ? ['nn', "n'"] : ['n', 'nn', "n'"] };
        out.push(t);
        continue;
      }

      /* --- ー : ハイフン、または直前の母音 --- */
      if (t.kana === 'ー' || t.kana === '〜') {
        var alts = ['-'];
        var v = lastVowel(out[out.length - 1]);
        if (v) alts.push(v);
        out.push({ kana: 'ー', alts: alts });
        continue;
      }

      out.push(t);
    }
    return out;
  }

  /* ---------------------------------------------------------
     Engine
     --------------------------------------------------------- */
  function Engine(kana) {
    this.kana = kana || '';
    this.tokens = build(this.kana);
    this.states = [{ i: 0, buf: '' }];
    this.ok = 0;
    this.miss = 0;
    this.best = this.states[0];
  }

  Engine.prototype._sync = function () {
    var best = this.states[0];
    for (var i = 1; i < this.states.length; i++) {
      var s = this.states[i];
      if (!best || s.i > best.i || (s.i === best.i && s.buf.length > best.buf.length)) best = s;
    }
    this.best = best;
  };

  Engine.prototype.type = function (ch) {
    if (typeof ch !== 'string' || !ch) return { ok: false, miss: false };
    var key = ch.toLowerCase().charAt(0);

    var next = [];
    var seen = {};
    var progressed = false;

    function push(i, buf) {
      var k = i + '|' + buf;
      if (!seen[k]) { seen[k] = 1; next.push({ i: i, buf: buf }); }
    }

    for (var s = 0; s < this.states.length; s++) {
      var st = this.states[s];
      if (st.i >= this.tokens.length) continue;
      var tok = this.tokens[st.i];
      var cand = st.buf + key;
      for (var j = 0; j < tok.alts.length; j++) {
        var alt = tok.alts[j];
        if (alt === cand) { push(st.i + 1, ''); progressed = true; }
        else if (alt.length > cand.length && alt.indexOf(cand) === 0) { push(st.i, cand); progressed = true; }
      }
    }

    if (!progressed) {
      this.miss++;
      return { ok: false, miss: true };
    }
    this.ok++;
    this.states = next;
    this._sync();
    return { ok: true, complete: this.complete };
  };

  Object.defineProperty(Engine.prototype, 'complete', {
    get: function () {
      for (var i = 0; i < this.states.length; i++) {
        if (this.states[i].i >= this.tokens.length) return true;
      }
      return this.tokens.length === 0;
    }
  });

  /** 0..1 の進捗（トークン単位） */
  Object.defineProperty(Engine.prototype, 'progress', {
    get: function () {
      if (!this.tokens.length) return 1;
      return Math.min(1, this.best.i / this.tokens.length);
    }
  });

  /** 表示用のトークン列 */
  Engine.prototype.render = function () {
    var best = this.best || { i: 0, buf: '' };
    var out = [];
    for (var i = 0; i < this.tokens.length; i++) {
      var t = this.tokens[i];
      var item = { kana: t.kana, romaji: t.alts[0], typed: '', done: false, cur: false };
      if (i < best.i) {
        item.done = true;
        item.typed = t.alts[0];
      } else if (i === best.i) {
        item.cur = true;
        var alt = t.alts[0];
        for (var j = 0; j < t.alts.length; j++) {
          if (t.alts[j].indexOf(best.buf) === 0) { alt = t.alts[j]; break; }
        }
        item.romaji = alt;
        item.typed = alt.slice(0, best.buf.length);
      }
      out.push(item);
    }
    return out;
  };

  /** 次に押すべきキー候補 */
  Engine.prototype.nextKeys = function () {
    var best = this.best || { i: 0, buf: '' };
    if (best.i >= this.tokens.length) return [];
    var tok = this.tokens[best.i];
    var keys = [];
    for (var j = 0; j < tok.alts.length; j++) {
      var alt = tok.alts[j];
      if (alt.indexOf(best.buf) === 0 && alt.length > best.buf.length) {
        var c = alt.charAt(best.buf.length);
        if (keys.indexOf(c) < 0) keys.push(c);
      }
    }
    return keys;
  };

  global.Romaji = { Engine: Engine, build: build, tokenize: tokenize };

  if (typeof module !== 'undefined' && module.exports) module.exports = global.Romaji;
})(typeof window !== 'undefined' ? window : globalThis);
