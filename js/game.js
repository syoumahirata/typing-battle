/* =========================================================
   game.js — タイピング本体（ひとり練習 / リアルタイム対戦）
   ========================================================= */
(function (global) {
  'use strict';

  var MAX_HP = 400;
  var SUDDEN_AT = 60;     // 秒
  var HARD_LIMIT = 180;   // 秒（引き分け判定）
  // 練習・対戦で獲得するコインの倍率。2026-12-01 に従来の5倍へ、2026-12-03 の v=50 で
  // 「コインが貯まりすぎる」ため 2/3（5 × 2/3 = 3.33…）に調整した。
  // 支払い（ショップ価格・ガチャ料金）と登録ボーナス10,000は変えない。
  var COIN_REWARD_MUL = 10 / 3;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rnd) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  var G = {
    mode: null,
    running: false,
    engine: null,
    hooks: {},
    link: null,
    role: null,
    opponent: null,
    sudden: false,
    maxHp: MAX_HP,
    hp: MAX_HP,
    foeHp: MAX_HP,
    foeMax: MAX_HP,
    atkMul: 1,
    reduce: 0,
    coinMul: 1,
    sent: 0,
    pending: 0,
    received: 0,
    combo: 0,
    maxCombo: 0,
    keys: 0,
    miss: 0,
    chars: 0,
    words: 0,
    elapsed: 0,
    startedAt: 0,
    timer: null,
    flushAt: 0,
    duration: 60,
    endsAt: 0,
    genre: 'daily',
    deck: [],
    deckIndex: 0,
    customWords: null,
    recentKey: null,
    deckWordsTotal: 0,
    rnd: Math.random,
    lastResult: null
  };

  /* お題の語彙（カスタムお題ならその単語リスト） */
  function deckWords(opts) {
    if (opts && opts.words && opts.words.length) return opts.words.slice();
    var g = WORDS.get((opts && opts.genre) || 'daily');
    if (g && g.words && g.words.length) return g.words;
    return WORDS.get('daily').words;
  }

  /* 重複を除いた語彙（ミックスはミセスとJ-POPで同じ曲名が重なるため） */
  function uniqueWords(list) {
    var seen = {}, out = [];
    (list || []).forEach(function (w) {
      var s = String(w == null ? '' : w);
      if (!s || seen[s]) return;
      seen[s] = 1;
      out.push(s);
    });
    return out;
  }

  /* ---------------------------------------------------------
     出題の偏り対策：ジャンルごとに「最近出たワード」を覚えておき、
     次のプレイではまだ出ていないワードを前半に、直近に出たワードを後半に回す。
     （1vs1 対戦は両端末で同じ順番にする必要があるので、この並べ替えは使わない）
     --------------------------------------------------------- */
  var RECENT_KEY = 'tb.recentWords.v1';
  var RECENT_LIMIT = 60;

  function lsGet(k) { try { return global.localStorage ? global.localStorage.getItem(k) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { if (global.localStorage) global.localStorage.setItem(k, v); } catch (e) {} }

  function recentKeyFor(opts) {
    if (opts && opts.words && opts.words.length) {
      return 'custom:' + opts.words.length + ':' + opts.words.slice(0, 6).join(',');
    }
    return 'genre:' + ((opts && opts.genre) || 'daily');
  }

  function loadRecent(key) {
    if (!key) return [];
    var all = {};
    try { all = JSON.parse(lsGet(RECENT_KEY) || '{}') || {}; } catch (e) { all = {}; }
    var list = all[key];
    if (!Array.isArray(list)) return [];
    return list.filter(function (w) { return typeof w === 'string' && w; });
  }

  function rememberRecent(key, word) {
    if (!key || !word) return;
    var all = {};
    try { all = JSON.parse(lsGet(RECENT_KEY) || '{}') || {}; } catch (e) { all = {}; }
    var list = Array.isArray(all[key]) ? all[key] : [];
    list = list.filter(function (w) { return typeof w === 'string' && w !== word; });
    list.push(word);
    var cap = Math.min(RECENT_LIMIT, Math.max(6, Math.ceil(G.deckWordsTotal * 0.6)));
    if (list.length > cap) list = list.slice(list.length - cap);
    all[key] = list;
    lsSet(RECENT_KEY, JSON.stringify(all));
  }

  /** 練習用デッキ：未出題を前半、最近出たものを後半（古い→新しい順）に置く */
  function practiceDeck(words, key) {
    var list = uniqueWords(words);
    G.deckWordsTotal = list.length;
    var recent = loadRecent(key).filter(function (w) { return list.indexOf(w) >= 0; });
    if (!recent.length) return shuffle(list, Math.random);
    var recentSet = {};
    recent.forEach(function (w) { recentSet[w] = 1; });
    var fresh = list.filter(function (w) { return !recentSet[w]; });
    return shuffle(fresh, Math.random).concat(recent);
  }

  /* ---------------- word stream ---------------- */
  /** デッキを一周したら今のデッキ（カスタムお題も含む）を丸ごと再シャッフルする */
  function refillDeck() {
    var prev = G.deck.length ? G.deck[G.deck.length - 1] : null;
    var base = G.deck.length ? G.deck.slice() : deckWords({ genre: G.genre, words: G.customWords });
    base = uniqueWords(base);
    G.deck = shuffle(base, G.rnd);
    G.deckIndex = 0;
    // 直前のお題がまた先頭に来ないように、別の位置と入れ替える
    if (prev && G.deck.length > 1 && G.deck[0] === prev) {
      var j = 1 + Math.floor(G.rnd() * (G.deck.length - 1));
      G.deck[0] = G.deck[j];
      G.deck[j] = prev;
    }
  }

  function nextWord() {
    if (!G.deck.length) G.deck = uniqueWords(deckWords({ genre: G.genre, words: G.customWords }));
    if (G.deckIndex >= G.deck.length) refillDeck();
    var w = G.deck[G.deckIndex++];
    if (G.recentKey) rememberRecent(G.recentKey, w);
    return w;
  }

  function currentWord() {
    if (!G.engine) return '';
    return G.engine.kana;
  }

  /* ---------------- rendering ---------------- */
  function renderWord() {
    var host = $('word-display');
    if (!host || !G.engine) return;
    var items = G.engine.render();
    var html = '';
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var cls = 'k' + (it.done ? ' done' : '') + (it.cur ? ' cur' : '');
      var kana = esc(it.kana);
      var ruby = '';
      if (it.romaji && it.romaji.toLowerCase() !== it.kana.toLowerCase()) {
        var typed = esc(it.typed);
        var rest = esc(it.romaji.slice(it.typed.length));
        ruby = '<span class="ruby"><span class="t">' + typed + '</span><span class="r">' + rest + '</span></span>';
      }
      html += '<span class="' + cls + '"><span class="kanji">' + kana + '</span>' + ruby + '</span>';
    }
    host.innerHTML = html;

    var bar = $('word-bar-fill');
    if (bar) bar.style.width = Math.round(G.engine.progress * 100) + '%';

    var hint = $('type-hint');
    if (hint) {
      var keys = G.engine.nextKeys();
      if (G.mode === 'battle') hint.textContent = '次のキー: ' + (keys.length ? keys.join(' / ') : '—');
      else hint.textContent = '次のキー: ' + (keys.length ? keys.join(' / ') : '—');
    }
  }

  /** 名前の横のバッジ（公式認証＋学校管理者＋開発者） */
  function badgeHtml(isDev, verified, isSchool) {
    return UI.nameBadges(isDev, verified, isSchool);
  }

  function setStats() {
    var wpm = G.elapsed > 0.2 ? (G.keys / 5) / (G.elapsed / 60) : 0;
    var acc = (G.keys + G.miss) > 0 ? (G.keys / (G.keys + G.miss)) * 100 : 100;
    var shown = G.mode === 'solo' ? Math.max(0, G.duration - G.elapsed) : G.elapsed;
    if ($('stat-time')) $('stat-time').textContent = shown.toFixed(1);
    if ($('stat-combo')) $('stat-combo').textContent = G.combo;
    if ($('stat-wpm')) $('stat-wpm').textContent = Math.round(wpm);
    if ($('stat-acc')) $('stat-acc').textContent = Math.round(acc);
    if (G.mode === 'solo' && $('stat-xp')) $('stat-xp').textContent = Math.round(liveXp());
    return { wpm: wpm, acc: acc };
  }

  /** プレイ画面の 🪙 コイン倍率UP 表示 */
  function renderBoostChip() {
    var el = $('play-boost');
    if (!el) return;
    var st = (global.Store && Store.coinBoostState) ? Store.coinBoostState() : null;
    if (st && st.on) {
      el.hidden = false;
      el.innerHTML = '🪙 コイン倍率UP <b>ON</b> <small>残り ' + st.uses + '回・このプレイで1回使用</small>';
    } else {
      el.hidden = true;
      el.textContent = '';
    }
  }

  function liveXp() {
    var wpm = G.elapsed > 0.2 ? (G.keys / 5) / (G.elapsed / 60) : 0;
    var acc = (G.keys + G.miss) > 0 ? G.keys / (G.keys + G.miss) : 1;
    return G.keys * 1.6 * (1 + wpm / 100) * (0.55 + 0.45 * acc);
  }

  function updateHp() {
    var myPct = Math.max(0, Math.min(1, G.hp / G.maxHp));
    var foeHp = Math.max(0, Math.min(G.foeMax, G.foeHp));
    var foePct = G.foeMax > 0 ? Math.max(0, Math.min(1, foeHp / G.foeMax)) : 0;
    if ($('hp-me-fill')) {
      $('hp-me-fill').style.width = (myPct * 100) + '%';
      $('hp-me-fill').classList.toggle('low', myPct <= 0.25);
    }
    if ($('hp-foe-fill')) {
      $('hp-foe-fill').style.width = (foePct * 100) + '%';
      $('hp-foe-fill').classList.toggle('low', foePct <= 0.25);
    }
    if ($('hp-me-num')) $('hp-me-num').textContent = Math.max(0, Math.round(G.hp));
    if ($('hp-foe-num')) $('hp-foe-num').textContent = Math.max(0, Math.round(foeHp));
  }

  function shake() {
    var el = $('screen-play');
    if (!el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    setTimeout(function () { el.classList.remove('shake'); }, 320);
  }

  var garbageTimer = null;
  function garbage(strong) {
    var el = $('garbage');
    if (!el) return;
    el.classList.add('on');
    var stage = $('typing-stage');
    if (stage) stage.style.filter = 'blur(' + (strong ? 2.2 : 1.2) + 'px)';
    clearTimeout(garbageTimer);
    garbageTimer = setTimeout(function () {
      el.classList.remove('on');
      if (stage) stage.style.filter = '';
    }, strong ? 620 : 380);
  }

  var comboPopTimer = null;
  function comboPop(text) {
    var el = $('combo-pop');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(comboPopTimer);
    comboPopTimer = setTimeout(function () { el.classList.remove('show'); }, 750);
  }

  /* ---------------- typing ---------------- */
  function handleKey(ch) {
    if (!G.running || !G.engine) return false;

    var res = G.engine.type(ch);
    if (res.ok) {
      G.keys += 1;
      G.combo += 1;
      if (G.combo > G.maxCombo) G.maxCombo = G.combo;
      G.pending += (1 + Math.floor(G.combo / 12)) * (G.atkMul || 1);
      Sfx.play('key');
      if (G.combo > 0 && G.combo % 25 === 0) {
        Sfx.play('combo');
        comboPop(G.combo + ' COMBO');
      }
      renderWord();
      if (G.engine.complete) completeWord();
    } else {
      G.miss += 1;
      if (G.combo >= 10) comboPop('MISS');
      G.combo = 0;
      Sfx.play('miss');
      var cur = document.querySelector('.k.cur');
      if (cur) {
        cur.classList.remove('miss');
        void cur.offsetWidth;
        cur.classList.add('miss');
      }
      renderWord();
    }
    setStats();
    return res.ok;
  }

  function completeWord() {
    G.words += 1;
    G.chars += G.engine.kana.length;
    G.pending += 6 + Math.floor(G.combo / 5);
    if (G.mode === 'battle' || G.mode === 'team') Sfx.play('attack');
    G.engine = new Romaji.Engine(nextWord());
    renderWord();
  }

  /* ---------------- battle protocol ---------------- */
  function sendMsg(obj) {
    if (G.link) G.link.send(obj);
  }

  function receive(m) {
    if (!m) return;
    if (m.t === 'atk') {
      var d = Number(m.d) || 0;
      var delta = d - G.received;
      if (delta > 0) {
        G.received = d;
        var taken = delta * (1 - (G.reduce || 0));
        G.hp = Math.max(0, G.hp - taken);
        updateHp();
        Sfx.play('hit');
        shake();
        if (delta >= 8) garbage(delta >= 14);
      }
      if (typeof m.hp === 'number') { G.foeHp = m.hp; G.foeMax = Number(m.max) || G.foeMax; updateHp(); }
      if (typeof m.p === 'number' && $('foe-progress')) {
        $('foe-progress').style.width = Math.max(0, Math.min(100, m.p)) + '%';
      }
      if (G.hp <= 0 && G.running) { finish('lose'); return; }
      if (G.foeHp <= 0 && G.running) finish('win');
      return;
    }
    if (m.t === 'fin') {
      if (!G.running) return;
      if (m.result === 'lose') finish('win');
      else if (m.result === 'win') finish('lose');
      else finish('draw');
      return;
    }
    if (m.t === 'bye') {
      if (G.running) {
        if (G.hooks.onOpponentLeft) G.hooks.onOpponentLeft();
        finish('win');
      }
      return;
    }
    if (m.t === 'rematch' && G.hooks.onRematchRequest) G.hooks.onRematchRequest(m);
  }

  function flush(force) {
    if (G.mode === 'team') {
      var tnow = Date.now();
      if (!force && tnow - G.flushAt < 130) return;
      G.flushAt = tnow;
      if (G.pending > 0) { G.sent += G.pending; G.pending = 0; }
      if (global.Team) {
        Team.publish({
          dmg: G.sent, words: G.words, combo: G.combo,
          keys: G.keys, miss: G.miss,
          acc: (G.keys + G.miss) > 0 ? (G.keys / (G.keys + G.miss)) * 100 : 100
        });
      }
      return;
    }
    if (G.mode !== 'battle') return;
    var now = Date.now();
    if (!force && now - G.flushAt < 130) return;
    G.flushAt = now;
    if (G.pending > 0) {
      G.sent += G.pending;
      G.pending = 0;
      updateHp();
    }
    var p = G.engine ? Math.round(G.engine.progress * 100) : 0;
    sendMsg({ t: 'atk', d: G.sent, hp: G.hp, max: G.maxHp, p: p });
  }

  /* ---------------- loop ---------------- */
  function tick() {
    if (!G.running) return;
    G.elapsed = (Date.now() - G.startedAt) / 1000;

    if (G.mode === 'team') {
      setStats();
      var tleft = Math.max(0, ((G.endsAt || 0) - Date.now()) / 1000);
      if ($('stat-time')) $('stat-time').textContent = tleft.toFixed(1);
      if ($('tb-time')) $('tb-time').textContent = Math.ceil(tleft);
      flush(false);
      if (global.Team) {
        Team.renderBoard();
        if (Team.isOver()) { finish(Team.resultForMe()); return; }
      }
      return;
    }
    if (G.mode === 'solo') {
      setStats();
      var left = G.duration - G.elapsed;
      if (left <= 0) { finish('end'); return; }
    } else {
      setStats();
      flush(false);
      if (!G.sudden && G.elapsed >= SUDDEN_AT) {
        G.sudden = true;
        var s = $('sudden');
        if (s) { s.classList.remove('show'); void s.offsetWidth; s.classList.add('show'); }
      }
      if (G.elapsed >= HARD_LIMIT) {
        var foeHp = G.maxHp - G.sent;
        finish(G.hp > foeHp ? 'win' : (G.hp < foeHp ? 'lose' : 'draw'));
        return;
      }
    }
  }

  /* ---------------- start / finish ---------------- */
  function reset() {
    G.engine = null;
    G.combo = 0; G.maxCombo = 0; G.keys = 0; G.miss = 0; G.chars = 0; G.words = 0;
    G.hp = MAX_HP; G.maxHp = MAX_HP; G.foeHp = MAX_HP; G.foeMax = MAX_HP;
    G.sent = 0; G.pending = 0; G.received = 0;
    G.elapsed = 0; G.sudden = false; G.lastResult = null;
    if ($('foe-progress')) $('foe-progress').style.width = '0%';
    var board = $('team-board'); if (board) board.hidden = true;
    var bhead = $('battle-head'); if (bhead) bhead.hidden = false;
    updateHp();
  }

  function startSolo(opts) {
    reset();
    G.mode = 'solo';
    var gs0 = Store.gearStats();
    G.coinMul = gs0.coinMul;
    G.atkMul = 1;
    G.reduce = 0;
    G.genre = opts.genre || 'daily';
    G.duration = opts.duration || 60;
    G.rnd = Math.random;
    G.customWords = (opts.words && opts.words.length) ? opts.words.slice() : null;
    G.recentKey = recentKeyFor(opts);
    G.deck = practiceDeck(deckWords(opts), G.recentKey);
    G.deckIndex = 0;
    G.link = null;

    document.body.classList.add('mode-solo');
    document.body.classList.remove('mode-battle', 'mode-team');

    G.engine = new Romaji.Engine(nextWord());
    renderWord();
    setStats();
    renderBoostChip();

    G.startedAt = Date.now();
    G.running = true;
    clearInterval(G.timer);
    G.timer = setInterval(tick, 60);
  }

  function startBattle(opts) {
    reset();
    G.mode = 'battle';
    G.role = opts.role;
    G.link = opts.link;
    G.opponent = opts.opponent || { name: 'RIVAL', level: 1 };
    G.genre = opts.genre || 'daily';
    G.rnd = mulberry32(opts.seed || 12345);
    // 1vs1 は両端末で「同じお題・同じ順番」にするため、シード値だけで決まるシャッフルのまま。
    // 全曲を1回ずつ通すので、長い試合でも 130曲以上から均等に出る。
    G.customWords = (opts.words && opts.words.length) ? opts.words.slice() : null;
    G.deck = shuffle(uniqueWords(deckWords(opts)), G.rnd);
    G.deckIndex = 0;
    G.deckWordsTotal = G.deck.length;
    G.recentKey = null;

    document.body.classList.add('mode-battle');
    document.body.classList.remove('mode-solo', 'mode-team');

    var gs = Store.gearStats();
    G.atkMul = gs.atkMul;
    G.reduce = gs.reduce;
    G.coinMul = gs.coinMul;
    G.maxHp = MAX_HP + gs.hpBonus;
    G.hp = G.maxHp;
    G.foeMax = (G.opponent && G.opponent.maxHp) || MAX_HP;
    G.foeHp = G.foeMax;

    if ($('hp-me-gear')) {
      $('hp-me-gear').textContent = gs.weapon.icon + ' 攻撃 ' + gs.atkMul.toFixed(2) + '× ・ ' +
        gs.armor.icon + ' HP ' + G.maxHp + (gs.reduce ? ' / 軽減 ' + Math.round(gs.reduce * 100) + '%' : '');
    }
    if ($('hp-foe-gear')) {
      $('hp-foe-gear').textContent = (G.opponent && G.opponent.gearText) || '';
    }

    if ($('hp-me-name')) {
      $('hp-me-name').innerHTML = esc(Store.profile.name) +
        badgeHtml(Store.isFounder(Store.currentUser), Store.myBadge(), Store.isSchoolAdmin(Store.currentUser));
    }
    if ($('hp-me-avatar')) $('hp-me-avatar').innerHTML = Icon.html(Store.equippedIcon(), Store.profile.name);
    if ($('hp-foe-avatar')) {
      $('hp-foe-avatar').innerHTML = Icon.html((G.opponent && G.opponent.icon) || Icon.DEFAULT, G.opponent && G.opponent.name);
    }
    if ($('hp-me-title')) $('hp-me-title').innerHTML = Title.html(Store.equippedTitle(), Store.favoriteSong());
    if ($('hp-foe-title')) {
      $('hp-foe-title').innerHTML = Title.html(G.opponent && G.opponent.title, G.opponent && G.opponent.titleSong);
    }
    if ($('hp-me-lv')) {
      $('hp-me-lv').textContent = 'Lv.' + Store.levelInfo(Store.profile.xp).level;
      $('hp-me-lv').style.display = Store.isSchoolAdmin(Store.currentUser) ? 'none' : '';
    }
    if ($('hp-foe-name')) {
      $('hp-foe-name').innerHTML = esc(G.opponent.name || 'RIVAL') +
        badgeHtml(!!G.opponent.dev, G.opponent.verified, !!G.opponent.school);
    }
    if ($('hp-foe-lv')) {
      $('hp-foe-lv').textContent = 'Lv.' + (G.opponent.level || 1);
      $('hp-foe-lv').style.display = G.opponent.school ? 'none' : '';
    }
    updateHp();

    G.engine = new Romaji.Engine(nextWord());
    renderWord();
    setStats();
    renderBoostChip();

    G.startedAt = Date.now();
    G.running = true;
    clearInterval(G.timer);
    G.timer = setInterval(tick, 60);
  }

  /* ---------------- 🤝 チーム対戦（2vs2 / 3vs3） ---------------- */
  function startTeam(opts) {
    reset();
    G.mode = 'team';
    G.role = null;
    G.link = null;
    G.opponent = null;
    G.genre = (opts && opts.genre) || 'daily';
    G.rnd = Math.random;
    G.customWords = (opts && opts.words && opts.words.length) ? opts.words.slice() : null;
    G.recentKey = recentKeyFor(opts);
    G.deck = practiceDeck(deckWords(opts), G.recentKey);
    G.deckIndex = 0;
    G.duration = (opts && opts.duration) || 90;
    G.endsAt = (opts && opts.endsAt) || (Date.now() + G.duration * 1000);

    var gs = Store.gearStats();
    G.atkMul = gs.atkMul;
    G.reduce = gs.reduce;
    G.coinMul = gs.coinMul;
    G.maxHp = MAX_HP + gs.hpBonus;
    G.hp = G.maxHp;

    document.body.classList.remove('mode-solo', 'mode-battle');
    document.body.classList.add('mode-team');
    var board = $('team-board'); if (board) board.hidden = false;
    var bhead = $('battle-head'); if (bhead) bhead.hidden = true;

    G.engine = new Romaji.Engine(nextWord());
    renderWord();
    setStats();
    renderBoostChip();
    if (global.Team) Team.renderBoard();

    G.startedAt = Date.now();
    G.running = true;
    clearInterval(G.timer);
    G.timer = setInterval(tick, 60);
  }

  function finish(result) {
    if (!G.running) return;
    G.running = false;
    clearInterval(G.timer);
    flush(true);

    if (G.mode === 'battle') sendMsg({ t: 'fin', result: result });
    if (G.mode === 'team' && global.Team) { flush(true); Team.reportResult(result); }

    var elapsed = Math.max(G.elapsed, 0.5);
    var wpm = (G.keys / 5) / (elapsed / 60);
    var acc = (G.keys + G.miss) > 0 ? G.keys / (G.keys + G.miss) : 1;
    var score = Math.round(G.keys * 10 + G.maxCombo * 15 + (result === 'win' ? 300 : 0));

    var xp = 0;
    if (G.mode === 'solo') {
      xp = Math.round(G.keys * 1.6 * (1 + wpm / 100) * (0.55 + 0.45 * acc) + G.maxCombo * 2);
    } else {
      xp = Math.round(60 + (result === 'win' ? 160 : 20) + G.keys * 0.7);
    }

    // コインは練習・対戦の報酬。2026-12-03 の v=50 で全体を 2/3 に（30秒練習で約85〜115枚 /
    // 60秒練習で約185〜235枚 / 対戦勝利で約200〜265枚 ほど）。
    var coins;
    if (G.mode === 'solo') {
      coins = Math.round((xp * 0.1 + G.words * 1.0) * COIN_REWARD_MUL * (G.coinMul || 1));
    } else if (result === 'win') {
      coins = Math.round((60 + G.keys * 0.15) * COIN_REWARD_MUL * (G.coinMul || 1));
    } else {
      coins = Math.round((18 + G.keys * 0.08) * COIN_REWARD_MUL * (G.coinMul || 1));
    }
    coins = Math.max(1, coins);

    // 🪙 コイン倍率UP：ONなら残り回数を1消費して 2〜10倍を抽選し、獲得コインに乗算
    var baseCoins = coins;
    var boost = null;
    if (global.Store && typeof Store.consumeCoinBoost === 'function') {
      boost = Store.consumeCoinBoost();
      if (boost && boost.activated) coins = Math.round(baseCoins * (boost.mult || 1));
    }

    var payload = {
      mode: G.mode,
      result: result,
      coins: coins,
      coinsBase: baseCoins,
      coinBoost: boost,
      score: score,
      wpm: wpm,
      acc: acc * 100,
      maxCombo: G.maxCombo,
      keys: G.keys,
      miss: G.miss,
      words: G.words,
      elapsed: elapsed,
      duration: G.duration,
      xp: xp,
      opponent: G.opponent,
      sudden: G.sudden,
      teamSummary: (G.mode === 'team' && global.Team) ? Team.summary() : null
    };
    G.lastResult = payload;
    if (G.hooks.onEnd) G.hooks.onEnd(payload);
  }

  function stop(silent) {
    if (!G.running) return;
    G.running = false;
    clearInterval(G.timer);
    if (!silent && G.mode === 'battle') sendMsg({ t: 'bye' });
  }

  global.Game = {
    startSolo: startSolo,
    startBattle: startBattle,
    startTeam: startTeam,
    stop: stop,
    handleKey: handleKey,
    receive: receive,
    finish: finish,
    get running() { return G.running; },
    get mode() { return G.mode; },
    get lastResult() { return G.lastResult; },
    _state: G
  };

  // フック（結果通知など）を内部状態に確実に届ける
  Object.defineProperty(global.Game, 'hooks', {
    configurable: true,
    get: function () { return G.hooks; },
    set: function (v) { G.hooks = v || {}; }
  });
})(typeof window !== 'undefined' ? window : globalThis);
