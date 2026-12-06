/* =========================================================
   store.js — アカウント / プロフィール / XP / フレンド / QR
   ・Firebase Realtime Database (REST) に同期
   ・クラウドが使えない時は LocalStorage だけで動く（フォールバック）
   ・パスワードは PBKDF2-SHA256（ソルト付き）のハッシュのみ保存
   ========================================================= */
(function (global) {
  'use strict';

  var DB_URL = 'https://typing-battle-35215-default-rtdb.firebaseio.com';
  var ACC_KEY = 'typebattle.accounts.v3';
  var SESSION_KEY = 'typebattle.session.v3';
  var ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var PBKDF2_ITER = 120000;
  var MAX_LEVEL = 100;
  var FOUNDERS = ['syoumahirata'];
  var SCHOOL_ADMINS = ['school'];   // 🏫 学校管理者アカウント（レベル・XPを出さない特別アカウント）
  var FOUNDER_LEVEL = 72;      // 公式アカウント（syoumahirata）のレベル
  var SIGNUP_COINS = 10000;   // 新規登録プレゼント（配布コイン）
  var FOUNDER_COINS = 99999;  // デベロッパーアカウントのコイン
  /* 公式認証バッジの種類（none は解除） */
  var BADGE_KINDS = { none: 1, blue: 1, gold: 1, red: 1, green: 1 };
  function isBadgeKind(v) { return !!BADGE_KINDS[String(v || '')]; }

  /* 学校コード（プリセット） */
  var SCHOOL_PRESETS = { 'shuto': '岩国市立周東中学校' };

  var accounts = null;
  var data = null;
  var sessionName = null;
  var cloudState = 'unknown';   // 'online' | 'offline' | 'locked' | 'unknown'
  var pushTimer = null;
  var lastPushAt = 0;

  /* ---------------- helpers ---------------- */
  function readJSON(key) {
    try { var raw = global.localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  }
  function writeJSON(key, obj) {
    try { global.localStorage.setItem(key, JSON.stringify(obj)); return true; }
    catch (e) { return false; }
  }
  function userKey(u) { return 'typebattle.user.' + encodeURIComponent(u) + '.v3'; }

  function randomId(len) {
    var s = '';
    var buf = new Uint8Array(len);
    if (global.crypto && global.crypto.getRandomValues) global.crypto.getRandomValues(buf);
    else for (var i = 0; i < len; i++) buf[i] = Math.floor(Math.random() * 256);
    for (var j = 0; j < len; j++) s += ALPHA.charAt(buf[j] % ALPHA.length);
    return s;
  }

  function bufToB64(buf) {
    var bytes = new Uint8Array(buf), b = '';
    for (var i = 0; i < bytes.length; i++) b += String.fromCharCode(bytes[i]);
    return btoa(b);
  }
  function b64ToBuf(s) {
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function randomSaltB64() {
    var a = new Uint8Array(16);
    if (global.crypto && global.crypto.getRandomValues) global.crypto.getRandomValues(a);
    else for (var i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
    return bufToB64(a);
  }

  /* 純JS SHA-256（crypto.subtle が使えない環境のフォールバック） */
  function sha256Hex(str) {
    function rightRotate(v, a) { return (v >>> a) | (v << (32 - a)); }
    var K = [], i, j;
    var primes = [], n = 2;
    while (primes.length < 64) {
      var isP = true;
      for (var d = 2; d * d <= n; d++) if (n % d === 0) { isP = false; break; }
      if (isP) primes.push(n);
      n++;
    }
    for (i = 0; i < 64; i++) K[i] = (Math.pow(primes[i], 1 / 3) % 1 * 0x100000000) | 0;
    var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a,
        h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

    var bytes = [];
    for (i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 128) bytes.push(c);
      else if (c < 2048) { bytes.push(192 | c >> 6, 128 | c & 63); }
      else { bytes.push(224 | c >> 12, 128 | c >> 6 & 63, 128 | c & 63); }
    }
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (i = 7; i >= 0; i--) bytes.push((bitLen / Math.pow(2, i * 8)) & 255);

    for (j = 0; j < bytes.length; j += 64) {
      var w = [];
      for (i = 0; i < 16; i++) {
        w[i] = (bytes[j + i * 4] << 24) | (bytes[j + i * 4 + 1] << 16) | (bytes[j + i * 4 + 2] << 8) | bytes[j + i * 4 + 3];
      }
      for (i = 16; i < 64; i++) {
        var s0 = rightRotate(w[i - 15], 7) ^ rightRotate(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rightRotate(w[i - 2], 17) ^ rightRotate(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = h0, b = h1, c2 = h2, d2 = h3, e = h4, f = h5, g = h6, h = h7;
      for (i = 0; i < 64; i++) {
        var S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        var S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
        var maj = (a & b) ^ (a & c2) ^ (b & c2);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d2 + t1) | 0;
        d2 = c2; c2 = b; b = a; a = (t1 + t2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c2) | 0; h3 = (h3 + d2) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }
    var out = '';
    [h0, h1, h2, h3, h4, h5, h6, h7].forEach(function (v) {
      for (var k = 7; k >= 0; k--) out += ((v >>> (k * 4)) & 15).toString(16);
    });
    return out;
  }

  function subtleOK() {
    return !!(global.crypto && global.crypto.subtle && global.crypto.subtle.importKey);
  }

  function hashPassword(password, salt, algo, iter) {
    if (algo === 'pbkdf2' && subtleOK()) {
      var enc = new TextEncoder();
      return global.crypto.subtle.importKey('raw', enc.encode(password), { name: 'PBKDF2' }, false, ['deriveBits'])
        .then(function (key) {
          return global.crypto.subtle.deriveBits(
            { name: 'PBKDF2', salt: b64ToBuf(salt), iterations: iter, hash: 'SHA-256' }, key, 256
          );
        })
        .then(function (bits) { return bufToB64(bits); });
    }
    return new Promise(function (resolve) {
      var h = sha256Hex(salt + '|' + password);
      for (var i = 1; i < Math.min(iter, 20000); i++) h = sha256Hex(h + salt);
      resolve(h);
    });
  }

  /* ---------------- cloud (Firebase RTDB REST) ---------------- */
  function dbUrl(path) { return DB_URL + '/' + path + '.json'; }

  function withTimeout(p, ms) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error('timeout')); }, ms || 7000);
      p.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }

  function cloudGet(path, ms) {
    return withTimeout(fetch(dbUrl(path), { cache: 'no-store' }), ms).then(function (r) {
      if (r.status === 401 || r.status === 403) { cloudState = 'locked'; throw new Error('locked'); }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      cloudState = 'online';
      return r.json();
    }).catch(function (e) {
      if (cloudState !== 'locked') cloudState = 'offline';
      throw e;
    });
  }

  function cloudWrite(path, body, method, ms) {
    return withTimeout(fetch(dbUrl(path), {
      method: method || 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }), ms).then(function (r) {
      if (r.status === 401 || r.status === 403) { cloudState = 'locked'; throw new Error('locked'); }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      cloudState = 'online';
      return r.json();
    }).catch(function (e) {
      if (cloudState !== 'locked') cloudState = 'offline';
      throw e;
    });
  }

  /* ---------------- accounts ---------------- */
  function loadAccounts() {
    if (accounts) return accounts;
    accounts = readJSON(ACC_KEY);
    if (!accounts || !accounts.users) accounts = { version: 3, users: {} };
    return accounts;
  }
  function saveAccounts() { writeJSON(ACC_KEY, accounts); }

  function normUser(u) { return String(u || '').trim(); }
  function keyUser(u) { return normUser(u).toLowerCase(); }

  function validate(username, password, password2, isSignup) {
    var u = normUser(username);
    if (u.length < 2) return 'ユーザー名は2文字以上で入力してください';
    if (u.length > 16) return 'ユーザー名は16文字までです';
    if (!/^[A-Za-z0-9_\-ぁ-んァ-ヶ一-龠]+$/.test(u)) return 'ユーザー名に使えない文字が含まれています';
    if (!password || password.length < 4) return 'パスワードは4文字以上にしてください';
    if (isSignup && password !== password2) return 'パスワードが一致しません';
    return null;
  }

  function isFounder(name) {
    return FOUNDERS.indexOf(String(name || '').trim().toLowerCase()) >= 0;
  }

  /** 学校管理者アカウント（@school）かどうか */
  function isSchoolAdmin(name) {
    return SCHOOL_ADMINS.indexOf(String(name || '').trim().toLowerCase()) >= 0;
  }

  /** 学校管理者の称号（🏫 学校管理者・ショップやガチャには出さない専用表示） */
  var SCHOOL_TITLE = '🏫 学校管理者';
  function schoolTitle() { return SCHOOL_TITLE; }

  function defaultOwned() {
    return [Gear.defaultFor('weapon').id, Gear.defaultFor('armor').id, Gear.defaultFor('charm').id];
  }

  function defaultIcons() { return [Icon.DEFAULT]; }

  /* 廃止したアイコン（無印の大森元貴）は緑背景版へ引き継ぐ */
  var RETIRED_ICONS = { 'ic_omori': 'ic_omori_green' };
  function iconId(id) { return RETIRED_ICONS[id] || id; }

  /* 着せ替えテーマ：標準は無料で最初から所持 */
  function defaultThemes() { return [global.Theme ? Theme.DEFAULT : 'cyber']; }
  function themeOk(id) { return !!(global.Theme && Theme.find(id)); }

  /* =========================================================
     未知IDの保持（v=58）
     ・カタログにないアイコン／称号／テーマ／装備のIDは「消さずに残す」
     ・古いHTML・キャッシュ（カタログが古い版）で開いたときに、新しい版で
       追加されたアイテムが所持リストから消え、クラウドへ上書きされるのを防ぐ
     ・ここで行うのは重複排除と、廃止アイコンの引き継ぎ（ic_omori→緑）だけ
     ========================================================= */
  function keepIcons(arr) {
    var out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (id) {
      if (typeof id !== 'string' || !id) return;
      var iid = iconId(id);
      if (out.indexOf(iid) < 0) out.push(iid);
    });
    if (out.indexOf(Icon.DEFAULT) < 0) out.unshift(Icon.DEFAULT);
    return out;
  }
  function keepTitles(arr) {
    var out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (id) {
      if (typeof id !== 'string' || !id) return;
      var tid = (id === 't_song') ? 't_song_green' : id;   // 旧「好きな曲は〇〇」の引き継ぎ
      if (out.indexOf(tid) < 0) out.push(tid);
    });
    return out;
  }
  function keepThemes(arr) {
    var out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (id) {
      if (typeof id !== 'string' || !id) return;
      if (out.indexOf(id) < 0) out.push(id);
    });
    var def = defaultThemes()[0];
    if (out.indexOf(def) < 0) out.unshift(def);
    return out;
  }
  function keepGear(arr) {
    var out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (id) {
      if (typeof id !== 'string' || !id) return;
      if (out.indexOf(id) < 0) out.push(id);
    });
    defaultOwned().forEach(function (id) { if (out.indexOf(id) < 0) out.unshift(id); });
    return out;
  }

  /* 保存用：装着中のIDも未知ならそのまま残す（表示用の equippedIcon()/equippedTitle() は安全に戻す） */
  function storedIcon() {
    var p = data && data.profile;
    var id = iconId((p && (p.equippedIcon || (p.equipped && p.equipped.icon))) || '');
    return id || Icon.DEFAULT;
  }
  function storedTitle() {
    var p = data && data.profile;
    return (p && typeof p.equippedTitle === 'string') ? p.equippedTitle : '';
  }
  function storedTheme() {
    var p = data && data.profile;
    var id = p && p.equippedTheme;
    return (typeof id === 'string' && id) ? id : (global.Theme ? Theme.DEFAULT : 'cyber');
  }

  function defaults(name) {
    return {
      v: 3,
      profile: {
        id: randomId(8), name: name || '', xp: 0, bestWpm: 0, bestScore: 0, bestCombo: 0,
        plays: 0, wins: 0, losses: 0, keys: 0, founder: false,
        coins: SIGNUP_COINS,   // 配布コイン（新規登録プレゼント 10,000）
        earnedCoins: 0,        // プレイで稼いだコイン（限定アイテムはこちらでしか買えない）
        owned: defaultOwned(),
        equipped: { weapon: Gear.DEFAULTS.weapon, armor: Gear.DEFAULTS.armor, charm: Gear.DEFAULTS.charm },
        gearUses: {},
        gearUsesAt: 0,
        coinBoostUses: 0,        // 🪙 コイン倍率UP の残り使用回数（5回分3,000コインで買い足し）
        coinBoostOn: false,      // ONにしておくとコイン獲得プレイのたびに1回使う
        coinBoostAt: 0,
        schoolCode: '',
        schoolName: '',
        ownedIcons: defaultIcons(),
        equippedIcon: Icon.DEFAULT,
        iconUpdatedAt: 0,
        ownedTitles: [],
        equippedTitle: '',
        ownedThemes: defaultThemes(),
        equippedTheme: global.Theme ? Theme.DEFAULT : 'cyber',
        themeUpdatedAt: 0,
        favoriteSong: '',
        titleUpdatedAt: 0,
        claimedPresents: [],
        hiddenPresents: [],
        createdAt: 0,          // 登録日時（プレゼントの新規ユーザー判定に使う。旧データは 0）
        strippedAt: 0,
        verifiedBadge: '',
        badgeUpdatedAt: 0,
        schoolGrade: '',
        schoolClass: '',
        schoolAt: 0,
        missions: freshMissionData()
      },
      friends: [],
      settings: { muted: false, genre: 'daily', customTheme: '', customWords: [] }
    };
  }

  function signMap(ok, extra) { return Object.assign({ ok: ok }, extra || {}); }

  /* ---------------- ミッション / プレゼントの初期値 ---------------- */
  function freshPeriod(kind) {
    return { key: Mission.periodKey(kind), play: 0, win: 0, acc95: 0, xp: 0, claimed: [] };
  }
  function freshMissionData() {
    return { daily: freshPeriod('daily'), monthly: freshPeriod('monthly') };
  }

  function hashString(rec) {
    return rec.algo + '$' + rec.iter + '$' + rec.salt + '$' + rec.hash;
  }
  function parseHash(s) {
    var p = String(s || '').split('$');
    if (p.length < 4) return null;
    return { algo: p[0], iter: parseInt(p[1], 10) || 1, salt: p[2], hash: p[3] };
  }

  /* ---------- level ---------- */
  function xpToNext(level) { return 400 + 220 * (level - 1); }
  function totalToReach(level) {
    var sum = 0;
    for (var l = 1; l < level; l++) sum += xpToNext(l);
    return sum;
  }
  function levelInfo(xp) {
    var level = 1;
    while (level < MAX_LEVEL && xp >= totalToReach(level + 1)) level++;
    var base = totalToReach(level);
    var isMax = level >= MAX_LEVEL;
    var next = isMax ? base : totalToReach(level + 1);
    var span = Math.max(1, next - base);
    return {
      level: level,
      inLevel: xp - base,
      need: span,
      ratio: isMax ? 1 : Math.min(1, (xp - base) / span),
      remaining: isMax ? 0 : Math.max(0, next - xp),
      max: isMax
    };
  }

  /** 公式アカウント（syoumahirata）のXP＝Lv.72 ちょうど（575,100） */
  function founderXp() { return totalToReach(FOUNDER_LEVEL); }

  /** 表示用：公式アカウントに残った旧 Lv.100 データを Lv.72 相当に見せる */
  function viewXp(xp, level, isDev) {
    var x = Math.max(0, Math.round(Number(xp) || 0));
    var lv = Number(level) || levelInfo(x).level;
    if (isDev && x >= totalToReach(MAX_LEVEL)) return { xp: founderXp(), level: FOUNDER_LEVEL };
    return { xp: x, level: lv };
  }

  /* ---------- friends <-> cloud map ---------- */
  function friendsToMap() {
    var m = {};
    (data ? data.friends : []).forEach(function (f) {
      m[f.id] = {
        id: f.id,
        user: f.user || '',
        name: f.name || '',
        xp: f.xp || 0,
        level: f.level || levelInfo(f.xp || 0).level,
        wpm: f.wpm || 0,
        isDev: !!f.isDev,
        verifiedBadge: f.verifiedBadge || '',
        icon: f.icon || Icon.DEFAULT,
        title: f.title || '',
        titleSong: f.titleSong || '',
        updated: f.updated || Date.now()
      };
    });
    return m;
  }

  function mergeFriendsMap(map) {
    if (!map || typeof map !== 'object') return 0;
    var changed = 0;
    Object.keys(map).forEach(function (k) {
      var c = map[k];
      if (!c || !c.id) return;
      var existing = null;
      for (var i = 0; i < data.friends.length; i++) if (data.friends[i].id === c.id) existing = data.friends[i];
      // バッジは「blue / gold / none」のときだけ上書き。空値（旧データ）で金バッジを消さない
      var cb = String(c.verifiedBadge || '');
      var eb = (existing && existing.verifiedBadge) || '';
      var vBadge = isBadgeKind(cb) ? cb : eb;   // 空値（旧データ）で金バッジを消さない
      var entry = {
        id: c.id,
        user: c.user || (existing && existing.user) || '',
        name: c.name || (existing && existing.name) || 'フレンド',
        xp: Math.max(0, Math.round(c.xp || 0)),
        level: c.level || levelInfo(c.xp || 0).level,
        wpm: Math.round(c.wpm || 0),
        isDev: !!c.isDev,
        verifiedBadge: vBadge,
        icon: Icon.find(c.icon) ? c.icon : ((existing && existing.icon) || Icon.DEFAULT),
        title: Title.find(c.title) ? c.title : ((existing && existing.title) || ''),
        titleSong: String(c.titleSong || (existing && existing.titleSong) || '').slice(0, 24),
        updated: c.updated || Date.now(),
        source: (existing && existing.source) || 'cloud'
      };
      if (existing) { Object.assign(existing, entry); changed++; }
      else { data.friends.push(entry); changed++; }
    });
    return changed;
  }

  /* ---------- cloud payload ---------- */
  function cloudPayload(key) {
    var p = data.profile;
    var rec = loadAccounts().users[key] || {};
    var acc = accountName() || key;
    return {
      username: acc,
      key: key,
      id: p.id,
      nickname: p.name,
      passwordHash: rec.hash ? hashString(rec) : '',
      xp: p.xp,
      level: levelInfo(p.xp).level,
      isDev: isFounder(key),
      isSchool: isSchoolAdmin(key),
      founderLv72: !!p.founderLv72,
      wins: p.wins,
      plays: p.plays,
      bestWpm: p.bestWpm,
      coins: Math.max(0, Math.round(Number(p.coins) || 0)),
      earnedCoins: Math.min(Math.max(0, Math.round(Number(p.earnedCoins) || 0)), Math.max(0, Math.round(Number(p.coins) || 0))),
      ownedGear: keepGear(p.owned),
      equipped: Object.assign({}, p.equipped || Gear.DEFAULTS, { icon: storedIcon() }),
      ownedIcons: keepIcons(p.ownedIcons),
      equippedIcon: storedIcon(),
      iconUpdatedAt: p.iconUpdatedAt || 0,
      ownedTitles: keepTitles(p.ownedTitles),
      equippedTitle: storedTitle(),
      ownedThemes: keepThemes(p.ownedThemes),
      equippedTheme: storedTheme(),
      themeUpdatedAt: p.themeUpdatedAt || 0,
      favoriteSong: p.favoriteSong || '',
      titleUpdatedAt: p.titleUpdatedAt || 0,
      gearUses: p.gearUses || {},
      gearUsesAt: p.gearUsesAt || 0,
      coinBoostUses: Math.max(0, Math.round(Number(p.coinBoostUses) || 0)),
      coinBoostOn: !!p.coinBoostOn && Math.max(0, Math.round(Number(p.coinBoostUses) || 0)) > 0,
      coinBoostAt: p.coinBoostAt || 0,
      missions: p.missions || freshMissionData(),
      claimedPresents: p.claimedPresents || [],
      hiddenPresents: p.hiddenPresents || [],
      createdAt: Math.round(Number(p.createdAt) || 0),
      strippedAt: p.strippedAt || 0,
      verifiedBadge: p.verifiedBadge || '',
      badgeUpdatedAt: p.badgeUpdatedAt || 0,
      schoolGrade: p.schoolGrade || '',
      schoolClass: p.schoolClass || '',
      schoolAt: p.schoolAt || 0,
      schoolCode: p.schoolCode || '',
      schoolName: p.schoolName || '',
      friends: friendsToMap(),
      updatedAt: Date.now()
    };
  }

  function pushCloudNow() {
    var key = sessionName || sessionUser();
    if (!key || !data) return Promise.resolve(false);
    lastPushAt = Date.now();
    return cloudWrite('users/' + key, cloudPayload(key), 'PUT')
      .then(function () {
        if (data.profile.schoolCode) pushSchoolMember();   // 校内ランキング側も更新
        return true;
      })
      .catch(function () { return false; });
  }

  function pushCloud(delay) {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { pushCloudNow(); }, delay || 1200);
  }

  /* ---------- session ---------- */
  function setSession(key) {
    sessionName = key;
    try { global.localStorage.setItem(SESSION_KEY, key); } catch (e) {}
  }
  function sessionUser() {
    try { return global.localStorage.getItem(SESSION_KEY) || null; } catch (e) { return null; }
  }

  function open(key) {
    var acc = loadAccounts();
    if (!acc.users[key]) return false;
    sessionName = key;
    data = readJSON(userKey(key));
    if (!data || !data.profile) {
      data = defaults(acc.users[key].u);
      if (acc.users[key].id) data.profile.id = acc.users[key].id;
      save();
    }
    if (!data.profile.id) data.profile.id = acc.users[key].id || randomId(8);
    if (!data.profile.name) data.profile.name = acc.users[key].nick || acc.users[key].u;
    if (!Array.isArray(data.friends)) data.friends = [];
    if (!data.settings) data.settings = { muted: false, genre: 'daily', customTheme: '', customWords: [] };
    if (typeof data.settings.customTheme !== 'string') data.settings.customTheme = '';
    if (!Array.isArray(data.settings.customWords)) data.settings.customWords = [];

    // 旧データ移行（コイン・装備）
    if (typeof data.profile.coins !== 'number') data.profile.coins = 0;
    // 旧データには「プレイ獲得」の区別がないため、所持コインをそのままプレイ獲得分として引き継ぐ
    if (typeof data.profile.earnedCoins !== 'number') data.profile.earnedCoins = Math.max(0, Math.round(data.profile.coins || 0));
    if (!Array.isArray(data.profile.owned) || !data.profile.owned.length) data.profile.owned = defaultOwned();
    data.profile.owned = keepGear(data.profile.owned);   // 未知の装備IDも消さない（v=58）
    if (!data.profile.equipped) data.profile.equipped = defaults('').profile.equipped;

    // 旧データ移行（アイコン）
    if (!Array.isArray(data.profile.ownedIcons) || !data.profile.ownedIcons.length) data.profile.ownedIcons = defaultIcons();
    // 廃止した無印の大森元貴(ic_omori)を持っていたら緑背景版へ引き継ぐ。
    // 未知のID（別の版で追加されたアイコン）は消さずにそのまま保持する（v=58）
    data.profile.ownedIcons = keepIcons(data.profile.ownedIcons);
    data.profile.equippedIcon = iconId(data.profile.equippedIcon || '');
    if (!data.profile.equippedIcon) {
      var legacyIcon = iconId((data.profile.equipped && data.profile.equipped.icon) || '');
      data.profile.equippedIcon = legacyIcon || Icon.DEFAULT;
    }
    if (data.profile.equipped) data.profile.equipped.icon = data.profile.equippedIcon;
    if (typeof data.profile.iconUpdatedAt !== 'number') data.profile.iconUpdatedAt = 0;

    // 旧データ移行（有料装備の使用回数：未設定なら2回）
    if (!data.profile.gearUses || typeof data.profile.gearUses !== 'object') data.profile.gearUses = {};
    data.profile.owned.forEach(function (id) {
      var found = Gear.findAny(id);
      if (found && found.item.price && typeof data.profile.gearUses[id] !== 'number') {
        data.profile.gearUses[id] = Gear.USES_PER_BUY;
      }
    });
    if (typeof data.profile.gearUsesAt !== 'number') data.profile.gearUsesAt = 0;

    // 旧データ移行（🪙 コイン倍率UP：未設定なら0回・OFF）
    data.profile.coinBoostUses = Math.max(0, Math.round(Number(data.profile.coinBoostUses) || 0));
    data.profile.coinBoostOn = !!data.profile.coinBoostOn && data.profile.coinBoostUses > 0;
    if (typeof data.profile.coinBoostAt !== 'number') data.profile.coinBoostAt = 0;
    if (typeof data.profile.schoolCode !== 'string') data.profile.schoolCode = '';
    if (typeof data.profile.schoolName !== 'string') data.profile.schoolName = '';
    // 旧データ移行（学年・組：未設定）
    data.profile.schoolGrade = normGrade(data.profile.schoolGrade);
    data.profile.schoolClass = normClass(data.profile.schoolClass, data.profile.schoolGrade);
    if (typeof data.profile.schoolAt !== 'number') data.profile.schoolAt = 0;

    // 旧データ移行（称号）
    if (!Array.isArray(data.profile.ownedTitles)) data.profile.ownedTitles = [];
    // 旧「好きな曲は〇〇」(t_song) は緑バージョンへ引き継ぐ（買った人の損をしない）。
    // 未知のID（別の版で追加された称号）は消さずにそのまま保持する（v=58）
    data.profile.ownedTitles = keepTitles(data.profile.ownedTitles);
    if (data.profile.equippedTitle === 't_song') data.profile.equippedTitle = 't_song_green';
    if (typeof data.profile.equippedTitle !== 'string') data.profile.equippedTitle = '';
    if (typeof data.profile.favoriteSong !== 'string') data.profile.favoriteSong = '';
    if (typeof data.profile.titleUpdatedAt !== 'number') data.profile.titleUpdatedAt = 0;
    // 旧データ移行（登録日時：無い場合は 0＝十分古いユーザーとして扱う）
    if (typeof data.profile.createdAt !== 'number') data.profile.createdAt = 0;
    if (!Array.isArray(data.profile.claimedPresents)) data.profile.claimedPresents = [];
    if (!Array.isArray(data.profile.hiddenPresents)) data.profile.hiddenPresents = [];
    // 旧データ移行（着せ替えテーマ）
    if (!Array.isArray(data.profile.ownedThemes)) data.profile.ownedThemes = defaultThemes();
    data.profile.ownedThemes = keepThemes(data.profile.ownedThemes);   // 未知のテーマIDも消さない（v=58）
    if (typeof data.profile.equippedTheme !== 'string' || !data.profile.equippedTheme) {
      data.profile.equippedTheme = defaultThemes()[0];
    }
    if (typeof data.profile.themeUpdatedAt !== 'number') data.profile.themeUpdatedAt = 0;
    if (!data.profile.missions || typeof data.profile.missions !== 'object') data.profile.missions = freshMissionData();
    ensureMissions();

    if (isFounder(acc.users[key].u)) {
      data.profile.founder = true;
      // 公式アカウントは常に Lv.72 相当（575,100 XP）に固定する。
      // 旧クライアント／別タブが Lv.100 相当を書き戻しても、読み込み時に必ず揃える。
      data.profile.xp = founderXp();
      data.profile.founderLv72 = true;
      if (data.profile.coins < FOUNDER_COINS) data.profile.coins = FOUNDER_COINS;
      if (data.profile.earnedCoins < FOUNDER_COINS) data.profile.earnedCoins = FOUNDER_COINS;
    }
    clampEarned(data.profile);   // 読み込み時も earnedCoins <= coins に揃える
    save();

    refreshSelf(key).then(function () {   // クラウドから最新を取得（失敗しても無視）
      // 取得でバッジ・所持品・コインが変わった可能性があるので画面へ通知
      try {
        if (global.document && global.document.dispatchEvent && global.CustomEvent) {
          global.document.dispatchEvent(new global.CustomEvent('tb:profile'));
        }
      } catch (e) {}
      return null;
    });
    return true;
  }

  function logout() {
    try { global.localStorage.removeItem(SESSION_KEY); } catch (e) {}
    sessionName = null;
    data = null;
  }

  /**
   * アカウント削除（パスワード確認つき）
   *   クラウド: /users/{key}、/codes/{friendCode}、/schools/{code}/members/{key}
   *   端末: そのアカウントの LocalStorage データとセッションを削除
   * クラウドの /users を消せないとき（オフライン等）は端末側も残し、失敗として返す。
   */
  function deleteAccount(password) {
    var key = sessionName || sessionUser();
    if (!key || !data) return Promise.resolve({ ok: false, error: 'ログインしていません' });
    var acc = loadAccounts();
    var rec = acc.users[key] || {};
    var p = data.profile;

    function check(pass) {
      if (!rec.hash || !rec.salt) {
        // 端末にハッシュがない場合はクラウドのハッシュで照合
        return cloudGet('users/' + key).then(function (c) {
          if (!c || !c.passwordHash) return false;
          return verifyCred(c, pass);
        }).catch(function () { return false; });
      }
      return hashPassword(pass, rec.salt, rec.algo, rec.iter).then(function (h) { return h === rec.hash; });
    }

    return check(String(password || '')).then(function (ok) {
      if (!ok) return { ok: false, error: 'パスワードが違います' };

      var friendCode = p.id || '';
      var school = p.schoolCode || '';
      var schoolKey = keyUser(accountName()) || key;

      var jobs = [cloudWrite('users/' + key, null, 'DELETE')];
      if (friendCode) jobs.push(cloudWrite('codes/' + friendCode, null, 'DELETE'));
      if (school) jobs.push(cloudWrite('schools/' + school + '/members/' + schoolKey, null, 'DELETE'));

      return Promise.all(jobs.map(function (j) {
        return j.then(function () { return true; }).catch(function () { return false; });
      })).then(function (results) {
        if (!results[0]) {
          return { ok: false, error: 'クラウドのアカウントを削除できませんでした（通信状態を確認してもう一度お試しください）' };
        }

        delete acc.users[key];
        saveAccounts();
        try {
          global.localStorage.removeItem(userKey(key));
          global.localStorage.removeItem(SESSION_KEY);
        } catch (e) {}
        clearTimeout(pushTimer);
        sessionName = null;
        data = null;

        return {
          ok: true,
          friendCode: friendCode,
          school: school,
          partial: results.slice(1).some(function (r) { return !r; })
        };
      });
    }).catch(function () {
      return { ok: false, error: '削除に失敗しました。通信状態を確認してください' };
    });
  }

  function load() {
    if (data) return data;
    var key = sessionUser();
    if (key && open(key)) return data;
    data = defaults('');
    return data;
  }

  function save() {
    if (!data) return;
    var key = sessionName || sessionUser();
    if (!key) return;
    writeJSON(userKey(key), data);
  }

  /* ---------- profile ---------- */
  function addXp(amount) {
    var p = data.profile;
    var before = levelInfo(p.xp).level;
    p.xp = Math.max(0, Math.round(p.xp + amount));
    // 公式アカウントは Lv.72 固定（プレイしてもレベルは変わらない）
    if (p.founder) p.xp = founderXp();
    var after = levelInfo(p.xp).level;
    save();
    pushCloud(1500);
    return { gained: amount, levelBefore: before, levelAfter: after, leveled: after > before };
  }

  function setName(name) {
    var n = String(name || '').trim().slice(0, 12);
    if (!n) n = data.profile.id.slice(0, 3);
    data.profile.name = n;
    save();
    var key = sessionName || sessionUser();
    if (key) {
      var acc = loadAccounts();
      if (acc.users[key]) { acc.users[key].nick = n; saveAccounts(); }
    }
    pushCloud(800);
    return n;
  }

  function recordRun(stats) {
    var p = data.profile;
    p.plays += 1;
    if (stats.wpm > p.bestWpm) p.bestWpm = Math.round(stats.wpm);
    if (stats.score > p.bestScore) p.bestScore = Math.round(stats.score);
    if (stats.maxCombo > p.bestCombo) p.bestCombo = stats.maxCombo;
    p.keys += stats.keys || 0;
    if (stats.result === 'win') p.wins += 1;
    if (stats.result === 'lose') p.losses += 1;
    save();
    pushCloud(1500);
  }

  function accountName() {
    var key = sessionName || sessionUser();
    if (!key) return '';
    var acc = loadAccounts();
    return (acc.users[key] && acc.users[key].u) || key;
  }

  /* ---------- cards ---------- */
  function selfCard() {
    var p = data.profile;
    return {
      id: p.id, user: accountName(), name: p.name,
      xp: p.xp, level: levelInfo(p.xp).level, wpm: p.bestWpm,
      isDev: isFounder(sessionName || sessionUser()), updated: Date.now(),
      icon: equippedIcon(),
      title: equippedTitle(),
      titleSong: (data.profile.favoriteSong || ''),
      verifiedBadge: myBadge()
    };
  }

  function addFriend(card) {
    if (!card || !card.id) return { ok: false, reason: 'コードが読み取れませんでした' };
    if (card.id === data.profile.id) return { ok: false, reason: '自分自身のコードです' };
    var existing = null;
    for (var i = 0; i < data.friends.length; i++) {
      if (data.friends[i].id === card.id) existing = data.friends[i];
      else if (card.user && data.friends[i].user && data.friends[i].user.toLowerCase() === String(card.user).toLowerCase()) existing = data.friends[i];
    }
    var entry = {
      id: card.id,
      user: card.user || '',
      name: String(card.name || 'フレンド').slice(0, 12),
      xp: Math.max(0, Math.round(card.xp || 0)),
      level: card.level || levelInfo(card.xp || 0).level,
      wpm: Math.round(card.wpm || 0),
      isDev: !!card.isDev,
      icon: Icon.find(card.icon) ? card.icon : Icon.DEFAULT,
      title: Title.find(card.title) ? card.title : '',
      titleSong: String(card.titleSong || '').slice(0, 24),
      updated: card.updated || Date.now(),
      source: card.source || 'card'
    };
    if (existing) {
      Object.assign(existing, entry);
      save(); pushCloud(1200);
      return { ok: true, updated: true, friend: existing };
    }
    data.friends.push(entry);
    save(); pushCloud(1200);
    return { ok: true, updated: false, friend: entry };
  }

  function removeFriend(id) {
    data.friends = data.friends.filter(function (f) { return f.id !== id; });
    save(); pushCloud(1200);
  }

  function getFriend(id) {
    for (var i = 0; i < data.friends.length; i++) if (data.friends[i].id === id) return data.friends[i];
    return null;
  }

  /* ---------- share code ---------- */
  function b64enc(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64dec(s) {
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function encodeCard(card) {
    try {
      return 'TB1:' + b64enc(JSON.stringify({
        i: card.id, n: card.name, x: card.xp, w: card.wpm, u: card.user || '', g: card.icon || Icon.DEFAULT
      }));
    } catch (e) { return ''; }
  }

  function decodeCard(text) {
    var s = String(text || '').trim();
    if (!s) return null;
    var m = s.match(/TB1:([A-Za-z0-9+/=]+)/);
    if (m) {
      try {
        var o = JSON.parse(b64dec(m[1]));
        if (o && o.i) return { id: o.i, name: o.n || 'フレンド', xp: o.x || 0, wpm: o.w || 0, user: o.u || '', icon: o.g || Icon.DEFAULT };
      } catch (e) { return null; }
    }
    var c = s.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (/^[A-Z23456789]{8}$/.test(c)) return { id: c, name: '', xp: null };
    return null;
  }

  /* ---------------- cloud: refresh / add ---------------- */
  /** 装備の slot にカタログにないIDが入っていたら初期装備に戻す */
  function safeEquipped(eq) {
    var out = {};
    ['weapon', 'armor', 'charm'].forEach(function (slot) {
      var id = eq && eq[slot];
      out[slot] = (id && Gear.find(slot, id)) ? id : Gear.defaultFor(slot).id;
    });
    if (eq && eq.icon) out.icon = eq.icon;
    return out;
  }

  function mergeCloudSelf(c) {
    if (!c) return false;
    var changed = false;
    var p = data.profile;

    // 登録日時（新規登録時に入る。無ければ今まで通りの既存ユーザー扱い）
    var cloudCreatedAt = Math.round(Number(c.createdAt) || 0);
    if (cloudCreatedAt > 0 && (!(Number(p.createdAt) > 0) || cloudCreatedAt < p.createdAt)) {
      p.createdAt = cloudCreatedAt;
      changed = true;
    }

    // 公式認証バッジ（運営が付与・変更したら取り込む）
    if (typeof c.badgeUpdatedAt === 'number' && c.badgeUpdatedAt > (p.badgeUpdatedAt || 0)) {
      var v = String(c.verifiedBadge || '');
      p.verifiedBadge = isBadgeKind(v) ? v : '';
      p.badgeUpdatedAt = c.badgeUpdatedAt;
      changed = true;
    }

    // 学年・組（新しければクラウドの値を取り込む）
    if (typeof c.schoolAt === 'number' && c.schoolAt > (p.schoolAt || 0)) {
      p.schoolGrade = normGrade(c.schoolGrade);
      p.schoolClass = normClass(c.schoolClass, p.schoolGrade);
      p.schoolAt = c.schoolAt;
      changed = true;
    }

    // 運営の没収（strippedAt が新しければ、クラウドの値をそのまま採用：下がる場合も反映）
    if (typeof c.strippedAt === 'number' && c.strippedAt > (p.strippedAt || 0)) {
      p.strippedAt = c.strippedAt;
      p.coins = Math.max(0, Math.round(Number(c.coins) || 0));
      p.earnedCoins = Math.max(0, Math.round(Number(c.earnedCoins) || 0));
      if (Array.isArray(c.ownedGear)) p.owned = keepGear(c.ownedGear);
      if (Array.isArray(c.ownedIcons)) p.ownedIcons = keepIcons(c.ownedIcons);
      if (Array.isArray(c.ownedTitles)) p.ownedTitles = keepTitles(c.ownedTitles);
      if (c.gearUses && typeof c.gearUses === 'object') {
        p.gearUses = Object.assign({}, c.gearUses);
        p.gearUsesAt = Number(c.gearUsesAt) || Date.now();
      }
      // 🪙 コイン倍率UP もアイテム扱い：没収時はクラウドの値（通常0）に合わせる
      p.coinBoostUses = Math.max(0, Math.round(Number(c.coinBoostUses) || 0));
      p.coinBoostOn = !!c.coinBoostOn && p.coinBoostUses > 0;
      p.coinBoostAt = Number(c.coinBoostAt) || Date.now();
      if (c.equipped && typeof c.equipped === 'object') {
        p.equipped = Object.assign({}, Gear.DEFAULTS, safeEquipped(c.equipped));
      }
      if (c.equippedIcon !== undefined) p.equippedIcon = iconId(c.equippedIcon || '') || Icon.DEFAULT;
      if (c.equippedTitle !== undefined) p.equippedTitle = (typeof c.equippedTitle === 'string') ? c.equippedTitle : '';
      changed = true;
    }
    if (typeof c.xp === 'number' && c.xp > p.xp) {
      // 公式アカウント：クラウドに旧 Lv.100 相当（またはそれ以上）が残っていても Lv.72 相当に揃える
      if (p.founder) {
        p.xp = founderXp();
      } else {
        p.xp = Math.round(c.xp);
      }
      changed = true;
    }
    if (typeof c.wins === 'number' && c.wins > p.wins) { p.wins = c.wins; changed = true; }
    if (typeof c.plays === 'number' && c.plays > p.plays) { p.plays = c.plays; changed = true; }
    if (typeof c.bestWpm === 'number' && c.bestWpm > p.bestWpm) { p.bestWpm = c.bestWpm; changed = true; }
    if (c.nickname && (!p.name || p.name === accountName())) { p.name = String(c.nickname).slice(0, 12); changed = true; }
    if (c.id && !p.id) { p.id = c.id; changed = true; }
    if (typeof c.coins === 'number' && c.coins > (p.coins || 0)) { p.coins = c.coins; changed = true; }
    if (typeof c.earnedCoins === 'number') {
      if (c.earnedCoins > (p.earnedCoins || 0)) { p.earnedCoins = Math.round(c.earnedCoins); changed = true; }
    } else if (typeof c.coins === 'number') {
      // プレイ獲得の区別がない旧データ：所持コインをそのままプレイ獲得分として扱う
      if ((p.earnedCoins || 0) < Math.round(c.coins)) { p.earnedCoins = Math.round(c.coins); changed = true; }
    }
    if (Array.isArray(c.ownedGear)) {
      if (!Array.isArray(p.owned)) p.owned = defaultOwned();
      c.ownedGear.forEach(function (id) { if (p.owned.indexOf(id) < 0) { p.owned.push(id); changed = true; } });
    }
    if (c.equipped && typeof c.equipped === 'object') {
      p.equipped = Object.assign({}, Gear.DEFAULTS, p.equipped, c.equipped);
      changed = true;
    }
    if (Array.isArray(c.ownedIcons)) {
      if (!Array.isArray(p.ownedIcons) || !p.ownedIcons.length) p.ownedIcons = defaultIcons();
      c.ownedIcons.forEach(function (id) {
        var iid = iconId(id);
        if (iid && p.ownedIcons.indexOf(iid) < 0) { p.ownedIcons.push(iid); changed = true; }   // 未知IDも取り込む（v=58）
      });
    }
    if (Array.isArray(c.ownedTitles)) {
      if (!Array.isArray(p.ownedTitles)) p.ownedTitles = [];
      c.ownedTitles.forEach(function (id) {
        var tid = (id === 't_song') ? 't_song_green' : id;
        if (typeof tid === 'string' && tid && p.ownedTitles.indexOf(tid) < 0) { p.ownedTitles.push(tid); changed = true; }   // 未知IDも取り込む（v=58）
      });
    }
    /* ---- 着せ替えテーマ（所持は合流、装着は新しい方を採用） ---- */
    if (!Array.isArray(p.ownedThemes)) p.ownedThemes = defaultThemes();
    if (Array.isArray(c.ownedThemes)) {
      c.ownedThemes.forEach(function (id) {
        if (typeof id === 'string' && id && p.ownedThemes.indexOf(id) < 0) { p.ownedThemes.push(id); changed = true; }   // 未知IDも取り込む（v=58）
      });
    }
    var cloudTheme = (typeof c.equippedTheme === 'string') ? c.equippedTheme : '';
    if (cloudTheme && p.ownedThemes.indexOf(cloudTheme) >= 0 && cloudTheme !== p.equippedTheme) {
      var themeAt = Number(c.themeUpdatedAt) || 0;
      var myThemeAt = Number(p.themeUpdatedAt) || 0;
      if (themeAt > myThemeAt || (myThemeAt === 0 && p.equippedTheme === defaultThemes()[0])) {
        p.equippedTheme = cloudTheme;
        p.themeUpdatedAt = themeAt;
        changed = true;
      }
    }
    var cloudTitle = (typeof c.equippedTitle === 'string') ? c.equippedTitle : '';
    if ((Number(c.titleUpdatedAt) || 0) > (Number(p.titleUpdatedAt) || 0)) {
      p.equippedTitle = cloudTitle;
      p.favoriteSong = String(c.favoriteSong || '').slice(0, 24);
      p.titleUpdatedAt = Number(c.titleUpdatedAt) || 0;
      changed = true;
    } else if (cloudTitle && !p.equippedTitle) {
      p.equippedTitle = cloudTitle;
      p.favoriteSong = String(c.favoriteSong || '').slice(0, 24);
      changed = true;
    }
    if (c.schoolCode && !p.schoolCode) {
      p.schoolCode = String(c.schoolCode);
      p.schoolName = String(c.schoolName || c.schoolCode);
      changed = true;
    }
    if (c.gearUses && typeof c.gearUses === 'object') {
      if (!p.gearUses || typeof p.gearUses !== 'object') p.gearUses = {};
      var usesCloudAt = Number(c.gearUsesAt) || 0;
      var usesLocalAt = Number(p.gearUsesAt) || 0;
      if (usesCloudAt > usesLocalAt) {
        p.gearUses = Object.assign({}, c.gearUses);
        p.gearUsesAt = usesCloudAt;
        changed = true;
      } else {
        Object.keys(c.gearUses).forEach(function (k) {
          if (typeof p.gearUses[k] !== 'number' && typeof c.gearUses[k] === 'number') {
            p.gearUses[k] = c.gearUses[k];
            changed = true;
          }
        });
      }
    }

    /* ---- 🪙 コイン倍率UP（残り回数・ON/OFF は新しい方を採用） ---- */
    var boostCloudAt = Number(c.coinBoostAt) || 0;
    var boostLocalAt = Number(p.coinBoostAt) || 0;
    if (boostCloudAt > boostLocalAt) {
      p.coinBoostUses = Math.max(0, Math.round(Number(c.coinBoostUses) || 0));
      p.coinBoostOn = !!c.coinBoostOn && p.coinBoostUses > 0;
      p.coinBoostAt = boostCloudAt;
      changed = true;
    }
    var cloudIcon = iconId(c.equippedIcon || (c.equipped && c.equipped.icon) || '');
    if (cloudIcon && cloudIcon !== p.equippedIcon) {
      var cloudAt = Number(c.iconUpdatedAt) || 0;
      var localAt = Number(p.iconUpdatedAt) || 0;
      if (cloudAt > localAt || (localAt === 0 && (!p.equippedIcon || p.equippedIcon === Icon.DEFAULT))) {
        p.equippedIcon = cloudIcon;
        p.iconUpdatedAt = cloudAt;
        changed = true;
      }
    }
    if (c.friends) { if (mergeFriendsMap(c.friends)) changed = true; }

    // ミッションの進捗（同じ期間ならカウントは大きい方、受取済みは合流）
    if (c.missions && typeof c.missions === 'object') {
      ensureMissions();
      ['daily', 'monthly'].forEach(function (kind) {
        var local = p.missions[kind];
        var remote = c.missions[kind];
        if (!remote || typeof remote !== 'object' || remote.key !== local.key) return;
        ['play', 'win', 'acc95', 'xp'].forEach(function (f) {
          var rv = Math.max(0, Math.round(Number(remote[f]) || 0));
          if (rv > local[f]) { local[f] = rv; changed = true; }
        });
        if (Array.isArray(remote.claimed)) {
          remote.claimed.forEach(function (id) {
            if (typeof id === 'string' && local.claimed.indexOf(id) < 0) { local.claimed.push(id); changed = true; }
          });
        }
      });
    }

    // 受取済みプレゼント（合流）
    if (Array.isArray(c.claimedPresents)) {
      if (!Array.isArray(p.claimedPresents)) p.claimedPresents = [];
      c.claimedPresents.forEach(function (id) {
        if (typeof id === 'string' && p.claimedPresents.indexOf(id) < 0) { p.claimedPresents.push(id); changed = true; }
      });
    }

    // 受取履歴の非表示設定（合流。二重受取の防止は claimedPresents 側で維持）
    if (Array.isArray(c.hiddenPresents)) {
      if (!Array.isArray(p.hiddenPresents)) p.hiddenPresents = [];
      c.hiddenPresents.forEach(function (id) {
        if (typeof id === 'string' && p.hiddenPresents.indexOf(id) < 0) { p.hiddenPresents.push(id); changed = true; }
      });
    }

    // クラウド側が古い（earnedCoins > coins）データでも、手元では必ず整合させる
    var earnedBefore = p.earnedCoins;
    clampEarned(p);
    if (earnedBefore !== p.earnedCoins) changed = true;

    if (changed) save();
    return changed;
  }

  function refreshSelf(key) {
    return cloudGet('users/' + key).then(function (c) {
      if (!c) { pushCloudNow(); return null; }
      mergeCloudSelf(c);
      if (data.profile.schoolCode) pushSchoolMember();
      // ローカルの方が進んでいたら押し上げる
      if ((c.xp || 0) < data.profile.xp) pushCloudNow();
      // 公式アカウント：クラウドのXPが Lv.72 相当でなければ書き戻す（旧 Lv.100 データの修復）
      if (data.profile.founder && Math.round(Number(c.xp) || 0) !== founderXp()) pushCloudNow();
      if ((Number(c.iconUpdatedAt) || 0) < (Number(data.profile.iconUpdatedAt) || 0)) pushCloudNow();
      return c;
    }).catch(function () { return null; });
  }

  function refreshFriend(f) {
    if (f.user) {
      return cloudGet('users/' + keyUser(f.user)).then(function (c) {
        if (!c) return null;
        f.name = String(c.nickname || f.name || 'フレンド').slice(0, 12);
        var fv = viewXp(c.xp, c.level, !!c.isDev);
        f.xp = fv.xp;
        f.level = fv.level;
        f.wpm = Math.round(c.bestWpm || 0);
        f.isDev = !!c.isDev;
        // 公式認証バッジをフレンドにも反映（空値＝旧データで金バッジを消さない）
        if (typeof c.verifiedBadge === 'string' && isBadgeKind(c.verifiedBadge)) f.verifiedBadge = c.verifiedBadge;
        f.icon = Icon.find(iconId(c.equippedIcon)) ? iconId(c.equippedIcon)
          : (Icon.find(iconId(c.equipped && c.equipped.icon)) ? iconId(c.equipped.icon) : Icon.DEFAULT);
        if (c.equippedTitle !== undefined) {
          f.title = Title.find(c.equippedTitle) ? c.equippedTitle : '';
          f.titleSong = String(c.favoriteSong || '').slice(0, 24);
        }
        f.updated = c.updatedAt || Date.now();
        return c;
      }).catch(function () { return null; });
    }
    return cloudGet('codes/' + f.id).then(function (user) {
      if (!user) return null;
      f.user = user;
      return refreshFriend(f);
    }).catch(function () { return null; });
  }

  function refreshRanking() {
    var key = sessionName || sessionUser();
    if (!key) return Promise.resolve(false);
    var tasks = [refreshSelf(key)];
    (data ? data.friends : []).forEach(function (f) {
      tasks.push(refreshFriend(f));
    });
    return Promise.all(tasks).then(function () {
      save();
      return cloudState === 'online';
    }).catch(function () { return false; });
  }

  function addFriendByName(username) {
    var key = keyUser(username);
    if (!key) return Promise.reject(new Error('ユーザー名を入れてください'));
    return cloudGet('users/' + key).then(function (c) {
      if (!c) throw new Error('「' + normUser(username) + '」というユーザーは見つかりませんでした');
      return addFriend({
        id: c.id || key,
        user: c.username || normUser(username),
        name: c.nickname || normUser(username),
        xp: viewXp(c.xp, c.level, !!c.isDev).xp,
        level: viewXp(c.xp, c.level, !!c.isDev).level,
        wpm: c.bestWpm || 0,
        isDev: !!c.isDev,
        verifiedBadge: String(c.verifiedBadge || ''),
        icon: iconId(c.equippedIcon || (c.equipped && c.equipped.icon) || Icon.DEFAULT),
        title: c.equippedTitle || '',
        titleSong: c.favoriteSong || '',
        source: 'cloud'
      });
    });
  }

  function addFriendByCode(code) {
    var id = String(code || '').toUpperCase();
    return cloudGet('codes/' + id).then(function (user) {
      if (!user) throw new Error('このフレンドコードは見つかりませんでした');
      return addFriendByName(user);
    });
  }

  /* ---------------- signup / login ---------------- */
  function signup(username, password, password2, nickname) {
    var err = validate(username, password, password2, true);
    if (err) return Promise.resolve(signMap(false, { error: err }));

    var key = keyUser(username);
    var nick = String(nickname || '').trim().slice(0, 12);
    var acc = loadAccounts();

    if (acc.users[key]) return Promise.resolve(signMap(false, { error: 'このユーザー名はすでに使われています' }));

    var salt = randomSaltB64();
    var algo = subtleOK() ? 'pbkdf2' : 'sha256';
    var iter = algo === 'pbkdf2' ? PBKDF2_ITER : 20000;

    return hashPassword(password, salt, algo, iter).then(function (hash) {
      var id = randomId(8);
      var created = Date.now();
      var rec = { u: normUser(username), nick: nick, salt: salt, hash: hash, algo: algo, iter: iter, created: created, id: id };
      var fresh = defaults(nick || normUser(username));
      fresh.profile.id = id;
      fresh.profile.createdAt = created;
      if (isFounder(normUser(username))) {
        fresh.profile.founder = true;
        fresh.profile.xp = founderXp();
        fresh.profile.founderLv72 = true;
      }

      function finish(cloudUsed) {
        acc.users[key] = rec;
        saveAccounts();
        writeJSON(userKey(key), fresh);
        setSession(key);
        data = fresh;
        // 初回ログイン時に「10,000コインプレゼント」の案内を出すためのフラグ
        try { global.localStorage.setItem('typebattle.welcome.v3', '1'); } catch (e) {}
        return signMap(true, { user: normUser(username), cloud: !!cloudUsed });
      }

      return cloudGet('users/' + key).then(function (existing) {
        if (existing) throw { code: 'duplicate' };
        // クラウドへ保存
        return cloudWrite('users/' + key, {
          username: normUser(username),
          key: key,
          id: id,
          nickname: fresh.profile.name,
          passwordHash: hashString(rec),
          createdAt: created,
          xp: fresh.profile.xp,
          level: levelInfo(fresh.profile.xp).level,
          isDev: isFounder(normUser(username)),
          wins: 0,
          plays: 0,
          bestWpm: 0,
          coins: fresh.profile.coins || 0,
          earnedCoins: fresh.profile.earnedCoins || 0,
          ownedGear: fresh.profile.owned,
          gearUses: fresh.profile.gearUses || {},
          gearUsesAt: 0,
          equipped: Object.assign({}, fresh.profile.equipped, { icon: fresh.profile.equippedIcon }),
          ownedIcons: fresh.profile.ownedIcons,
          equippedIcon: fresh.profile.equippedIcon,
          iconUpdatedAt: 0,
          ownedTitles: [],
          equippedTitle: '',
          ownedThemes: fresh.profile.ownedThemes,
          equippedTheme: fresh.profile.equippedTheme,
          themeUpdatedAt: 0,
          favoriteSong: '',
          titleUpdatedAt: 0,
          friends: {},
          updatedAt: Date.now()
        }, 'PUT').then(function () {
          return cloudWrite('codes/' + id, key, 'PUT').catch(function () {});
        }).then(function () { return finish(true); });
      }).catch(function (e) {
        if (e && e.code === 'duplicate') return signMap(false, { error: 'このユーザー名はすでに使われています' });
        return finish(false);   // クラウド不可 → ローカル登録
      });
    }).catch(function () {
      return signMap(false, { error: '登録に失敗しました' });
    });
  }

  function verifyCred(crec, password) {
    var h = parseHash(crec.passwordHash);
    if (!h) return Promise.resolve(false);
    return hashPassword(password, h.salt, h.algo, h.iter).then(function (x) { return x === h.hash; });
  }

  function adoptCloud(key, crec) {
    var acc = loadAccounts();
    var h = parseHash(crec.passwordHash) || {};
    var rec = acc.users[key] || {};
    rec.u = crec.username || rec.u || key;
    rec.nick = crec.nickname || rec.nick || '';
    rec.salt = h.salt || rec.salt;
    rec.hash = h.hash || rec.hash;
    rec.algo = h.algo || rec.algo;
    rec.iter = h.iter || rec.iter;
    rec.id = crec.id || rec.id || randomId(8);
    acc.users[key] = rec;
    saveAccounts();

    var local = readJSON(userKey(key)) || defaults(crec.nickname || rec.u);
    local.profile.id = rec.id;
    // 登録日時（プレゼントの新規ユーザー判定用）。小さい方（本当の登録時刻）を残す
    var cloudCreatedAt = Math.round(Number(crec.createdAt) || 0);
    if (cloudCreatedAt > 0 && (!(Number(local.profile.createdAt) > 0) || cloudCreatedAt < local.profile.createdAt)) {
      local.profile.createdAt = cloudCreatedAt;
    }
    local.profile.name = String(crec.nickname || local.profile.name || rec.u).slice(0, 12);
    local.profile.xp = Math.max(local.profile.xp || 0, Math.round(crec.xp || 0));
    local.profile.wins = Math.max(local.profile.wins || 0, crec.wins || 0);
    local.profile.plays = Math.max(local.profile.plays || 0, crec.plays || 0);
    local.profile.bestWpm = Math.max(local.profile.bestWpm || 0, crec.bestWpm || 0);
    local.profile.coins = Math.max(local.profile.coins || 0, Math.round(crec.coins || 0));
    if (typeof crec.earnedCoins === 'number') {
      local.profile.earnedCoins = Math.max(local.profile.earnedCoins || 0, Math.round(crec.earnedCoins));
    } else {
      // 旧データ（earnedCoins 未保存）：所持コインをプレイ獲得分として引き継ぐ
      local.profile.earnedCoins = Math.max(local.profile.earnedCoins || 0, local.profile.coins || 0);
    }
    if (Array.isArray(crec.ownedGear)) {
      if (!Array.isArray(local.profile.owned)) local.profile.owned = defaultOwned();
      crec.ownedGear.forEach(function (id) {
        if (local.profile.owned.indexOf(id) < 0) local.profile.owned.push(id);
      });
    }
    if (crec.equipped) local.profile.equipped = Object.assign({}, Gear.DEFAULTS, local.profile.equipped, crec.equipped);
    if (Array.isArray(crec.ownedTitles)) {
      if (!Array.isArray(local.profile.ownedTitles)) local.profile.ownedTitles = [];
      crec.ownedTitles.forEach(function (id) {
        var tid = (id === 't_song') ? 't_song_green' : id;
        if (typeof tid === 'string' && tid && local.profile.ownedTitles.indexOf(tid) < 0) local.profile.ownedTitles.push(tid);   // 未知IDも引き継ぐ（v=58）
      });
    }
    if (typeof crec.equippedTitle === 'string' && crec.equippedTitle && (Number(crec.titleUpdatedAt) || 0) >= (Number(local.profile.titleUpdatedAt) || 0)) {
      local.profile.equippedTitle = crec.equippedTitle;
      local.profile.favoriteSong = String(crec.favoriteSong || '').slice(0, 24);
      local.profile.titleUpdatedAt = Number(crec.titleUpdatedAt) || 0;
    }
    if (crec.schoolCode) {
      local.profile.schoolCode = String(crec.schoolCode);
      local.profile.schoolName = String(crec.schoolName || crec.schoolCode);
    }
    if (crec.gearUses && typeof crec.gearUses === 'object') {
      if (!local.profile.gearUses || typeof local.profile.gearUses !== 'object') local.profile.gearUses = {};
      if ((Number(crec.gearUsesAt) || 0) >= (Number(local.profile.gearUsesAt) || 0)) {
        local.profile.gearUses = Object.assign({}, crec.gearUses);
        local.profile.gearUsesAt = Number(crec.gearUsesAt) || 0;
      }
    }
    if (Array.isArray(crec.ownedIcons)) {
      if (!Array.isArray(local.profile.ownedIcons) || !local.profile.ownedIcons.length) local.profile.ownedIcons = defaultIcons();
      crec.ownedIcons.forEach(function (id) {
        var iid = iconId(id);
        if (iid && local.profile.ownedIcons.indexOf(iid) < 0) local.profile.ownedIcons.push(iid);   // 未知IDも引き継ぐ（v=58）
      });
    }
    var cIcon = iconId(crec.equippedIcon || (crec.equipped && crec.equipped.icon) || '');
    if (cIcon && !local.profile.equippedIcon) local.profile.equippedIcon = cIcon;
    if (cIcon && (Number(crec.iconUpdatedAt) || 0) > (Number(local.profile.iconUpdatedAt) || 0)) {
      local.profile.equippedIcon = cIcon;
      local.profile.iconUpdatedAt = Number(crec.iconUpdatedAt) || 0;
    }
    /* 着せ替えテーマも別端末から引き継ぐ */
    if (!Array.isArray(local.profile.ownedThemes)) local.profile.ownedThemes = defaultThemes();
    if (Array.isArray(crec.ownedThemes)) {
      crec.ownedThemes.forEach(function (id) {
        if (typeof id === 'string' && id && local.profile.ownedThemes.indexOf(id) < 0) local.profile.ownedThemes.push(id);   // 未知IDも引き継ぐ（v=58）
      });
    }
    var cTheme = (typeof crec.equippedTheme === 'string') ? crec.equippedTheme : '';
    if (cTheme && local.profile.ownedThemes.indexOf(cTheme) >= 0 &&
        (Number(crec.themeUpdatedAt) || 0) >= (Number(local.profile.themeUpdatedAt) || 0)) {
      local.profile.equippedTheme = cTheme;
      local.profile.themeUpdatedAt = Number(crec.themeUpdatedAt) || 0;
    }
    if (!Array.isArray(local.friends)) local.friends = [];
    if (!local.settings) local.settings = { muted: false, genre: 'daily' };
    data = local;
    if (crec.friends) mergeFriendsMap(crec.friends);
    if (isFounder(rec.u)) {
      data.profile.founder = true;
      // 公式アカウントは常に Lv.72 相当（575,100 XP）
      data.profile.xp = founderXp();
      data.profile.founderLv72 = true;
    }
    setSession(key);   // ← リロード後もログイン状態を保つ
    clampEarned(data.profile);   // 別の端末の古いデータを取り込んでも earnedCoins <= coins を守る
    save();
  }

  function localLogin(key, password) {
    var acc = loadAccounts();
    var rec = acc.users[key];
    if (!rec) return Promise.resolve(signMap(false, { error: 'このユーザー名のアカウントがありません。新規作成してください' }));
    return hashPassword(password, rec.salt, rec.algo, rec.iter).then(function (hash) {
      if (hash !== rec.hash) return signMap(false, { error: 'パスワードが違います' });
      setSession(key);
      open(key);
      pushCloudNow();
      return signMap(true, { user: rec.u, cloud: false });
    });
  }

  function login(username, password) {
    var err = validate(username, password, password, false);
    if (err) return Promise.resolve(signMap(false, { error: err }));

    var key = keyUser(username);

    return cloudGet('users/' + key).then(function (crec) {
      if (!crec) return localLogin(key, password);
      return verifyCred(crec, password).then(function (ok) {
        if (!ok) return signMap(false, { error: 'パスワードが違います' });
        adoptCloud(key, crec);
        if ((crec.xp || 0) < data.profile.xp) pushCloudNow();
        return signMap(true, { user: crec.username || normUser(username), cloud: true });
      });
    }).catch(function () {
      return localLogin(key, password);   // クラウド不可 → ローカル照合
    });
  }

  /* ---------------- coins & gear ---------------- */
  /**
   * earnedCoins を「0以上・coins以下」に揃える（earnedCoins <= coins を必ず守る）。
   * 通常の消費は配布コイン（coins - earnedCoins）から先に減るので、
   * 配布コインが残っているうちは earnedCoins は減らず、配布コインを超えた分だけ減る。
   */
  function clampEarned(p) {
    if (!p) return 0;
    var coins = Math.round(Number(p.coins) || 0);
    if (!isFinite(coins) || coins < 0) coins = 0;
    p.coins = coins;
    var earned = Math.round(Number(p.earnedCoins) || 0);
    if (!isFinite(earned) || earned < 0) earned = 0;
    if (earned > coins) earned = coins;
    p.earnedCoins = earned;
    return earned;
  }

  /** 所持コインから支払う（配布コインから先に消費し、earnedCoins <= coins を保つ） */
  function spendCoins(n) {
    var p = data.profile;
    var cost = Math.max(0, Math.round(Number(n) || 0));
    p.coins = Math.max(0, Math.round((Number(p.coins) || 0) - cost));
    clampEarned(p);
    return p.coins;
  }

  /** プレイで稼いだコイン（限定アイテムの購入に使える分） */
  function earnedCoins() {
    var p = data && data.profile;
    if (!p) return 0;
    var earned = Math.round(Number(p.earnedCoins) || 0);
    var coins = Math.round(Number(p.coins) || 0);
    if (!isFinite(earned) || earned < 0) earned = 0;
    if (!isFinite(coins) || coins < 0) coins = 0;
    return Math.min(earned, coins);
  }

  function addCoins(n) {
    var p = data.profile;
    var amount = Math.round(n || 0);
    p.coins = Math.max(0, Math.round((p.coins || 0) + amount));
    // 練習・対戦の報酬は「プレイ獲得コイン」にも加算される
    if (amount > 0) {
      if (typeof p.earnedCoins !== 'number') p.earnedCoins = 0;
      p.earnedCoins = Math.max(0, Math.round(p.earnedCoins + amount));
    }
    clampEarned(p);
    save(); pushCloud(1500);
    return p.coins;
  }

  function ownsGear(slot, id) {
    return (data.profile.owned || []).indexOf(id) >= 0;
  }

  function buyGear(slot, id) {
    var it = Gear.find(slot, id);
    if (!it) return { ok: false, error: '装備が見つかりません' };
    if (ownsGear(slot, id)) return { ok: false, error: 'すでに持っています' };
    if (!data.profile.gearUses || typeof data.profile.gearUses !== 'object') data.profile.gearUses = {};
    if (!it.price) { data.profile.owned.push(id); save(); return { ok: true, item: it, free: true }; }
    if ((data.profile.coins || 0) < it.price) return { ok: false, error: 'コインが足りません' };
    spendCoins(it.price);
    data.profile.owned.push(id);
    data.profile.gearUses[id] = Gear.USES_PER_BUY;   // 1回購入ごとに2回ぶん
    data.profile.gearUsesAt = Date.now();
    save(); pushCloud(1000);
    return { ok: true, item: it, uses: Gear.USES_PER_BUY };
  }

  /** 装備の残り使用回数（無料装備は Infinity） */
  function gearUses(id) {
    var found = Gear.findAny(id);
    if (!found || !found.item.price) return Infinity;
    var u = data && data.profile && data.profile.gearUses ? data.profile.gearUses[id] : undefined;
    return typeof u === 'number' ? u : Gear.USES_PER_BUY;
  }

  /** リアルタイム対戦を1戦終えるごとに、装備中の有料装備を1回消耗させる */
  function useBattleGear() {
    var broken = [];
    if (!data || !data.profile) return broken;
    var p = data.profile;
    if (!Array.isArray(p.owned)) p.owned = defaultOwned();
    if (!p.equipped) p.equipped = Object.assign({}, Gear.DEFAULTS);
    if (!p.gearUses || typeof p.gearUses !== 'object') p.gearUses = {};

    ['weapon', 'armor', 'charm'].forEach(function (slot) {
      var id = p.equipped[slot] || Gear.DEFAULTS[slot];
      var it = Gear.find(slot, id);
      if (!it || !it.price) return;            // 無料（初期装備）は無制限
      var left = typeof p.gearUses[id] === 'number' ? p.gearUses[id] : Gear.USES_PER_BUY;
      left -= 1;
      if (left > 0) {
        p.gearUses[id] = left;
        return;
      }
      // 使い切った → 所有から外し、そのスロットは初期装備へ
      delete p.gearUses[id];
      p.owned = p.owned.filter(function (x) { return x !== id; });
      p.equipped[slot] = Gear.defaultFor(slot).id;
      broken.push({ slot: slot, item: it });
    });

    p.gearUsesAt = Date.now();
    save(); pushCloud(800);
    return broken;
  }

  function equipGear(slot, id) {
    var it = Gear.find(slot, id);
    if (!it) return { ok: false, error: '装備が見つかりません' };
    if (!ownsGear(slot, id)) return { ok: false, error: 'まだ持っていません' };
    if (!data.profile.equipped) data.profile.equipped = Object.assign({}, Gear.DEFAULTS);
    data.profile.equipped[slot] = id;
    save(); pushCloud(800);
    return { ok: true, item: it };
  }

  function gearStats() { return Gear.stats(data.profile.equipped); }

  /* ---------------- 🪙 コイン倍率UP（アイテムブースト） ---------------- */
  /** 今の状態（残り回数・ON/OFF・価格・確率） */
  function coinBoostState() {
    var def = Gear.COIN_BOOST;
    var p = data && data.profile;
    var uses = p ? Math.max(0, Math.floor(Number(p.coinBoostUses) || 0)) : 0;
    return {
      uses: uses,
      on: !!(p && p.coinBoostOn) && uses > 0,
      price: def.price,
      usesPerBuy: def.uses,
      rates: Gear.coinBoostRates()
    };
  }

  /** 5回分 3,000コインを購入（何度でも買いだめ可：残り回数に +5） */
  function buyCoinBoost() {
    if (!data || !data.profile) return { ok: false, error: 'ログインしてください' };
    var def = Gear.COIN_BOOST;
    var p = data.profile;
    var coins = Math.max(0, Math.round(Number(p.coins) || 0));
    if (coins < def.price) {
      return { ok: false, error: 'コインが足りません（あと ' + (def.price - coins).toLocaleString() + ' 🪙）' };
    }
    spendCoins(def.price);                       // 通常コイン（配布コイン優先）から支払う
    p.coinBoostUses = Math.max(0, Math.round(Number(p.coinBoostUses) || 0)) + def.uses;
    p.coinBoostOn = true;                        // 買ったらON（プレイ前ならOFFにできる）
    p.coinBoostAt = Date.now();
    save(); pushCloud(800);
    return { ok: true, uses: p.coinBoostUses, on: p.coinBoostOn, coins: p.coins };
  }

  /** ON/OFF の切り替え（残り0回ならONにはできない） */
  function setCoinBoostOn(on) {
    if (!data || !data.profile) return { ok: false, error: 'ログインしてください' };
    var p = data.profile;
    var uses = Math.max(0, Math.floor(Number(p.coinBoostUses) || 0));
    if (on && uses <= 0) return { ok: false, error: 'コイン倍率UPをまだ持っていません（ショップで購入できます）' };
    p.coinBoostOn = !!on;
    p.coinBoostAt = Date.now();
    save(); pushCloud(800);
    return { ok: true, on: p.coinBoostOn, uses: uses };
  }

  /**
   * コイン獲得プレイの終了時に1回ぶん消費して倍率を引く。
   * ONでない／残り0回のときは何も消費せず activated:false を返す。
   */
  function consumeCoinBoost() {
    if (!data || !data.profile) return { activated: false, reason: 'login', usesLeft: 0 };
    var p = data.profile;
    var uses = Math.max(0, Math.floor(Number(p.coinBoostUses) || 0));
    if (!p.coinBoostOn) return { activated: false, reason: 'off', usesLeft: uses };
    if (uses <= 0) {
      p.coinBoostOn = false;
      p.coinBoostAt = Date.now();
      save(); pushCloud(800);
      return { activated: false, reason: 'empty', usesLeft: 0 };
    }
    var mult = Gear.rollCoinBoost();
    uses -= 1;
    p.coinBoostUses = uses;
    p.coinBoostOn = uses > 0;                    // 使い切ったら自動でOFF
    p.coinBoostAt = Date.now();
    save(); pushCloud(600);
    return { activated: true, mult: mult, usesLeft: uses, on: p.coinBoostOn };
  }

  /* ---------------- ガチャ ---------------- */
  /**
   * ガチャを回す。料金は coins（配布コインを含む所持コイン）から引く。
   * ・未所持のアイコン／称号 → その場で解放（ownedIcons / ownedTitles）
   * ・所持済み（重複） → レア度別の固定額を coins に還元（N:100 / R:300 / SR:500 / SSR:1,000・earnedCoins には足さない）
   * ・装備 → owned に入れ、残り使用回数（gearUses）に +2回
   * 抽選は js/gacha.js、保存はここでまとめて1回だけ行う。
   */
  function rollGacha(typeId, count) {
    if (!data || !data.profile) return { ok: false, error: 'ログインしてください' };
    var def = global.Gacha ? global.Gacha.find(typeId) : null;
    if (!def) return { ok: false, error: 'ガチャが見つかりません' };

    var p = data.profile;
    var n = count === 10 ? 10 : 1;
    var cost = n === 10 ? def.multi : def.unit;
    if ((p.coins || 0) < cost) {
      return { ok: false, error: 'コインが足りません（あと ' + (cost - Math.round(p.coins || 0)).toLocaleString() + ' 🪙）' };
    }

    var draws = global.Gacha.draw(def, n);

    // 引く前に状態をそろえる（古いデータでも落ちないように）
    if (!Array.isArray(p.ownedIcons) || !p.ownedIcons.length) p.ownedIcons = defaultIcons();
    if (!Array.isArray(p.ownedTitles)) p.ownedTitles = [];
    if (!Array.isArray(p.owned)) p.owned = defaultOwned();
    if (!p.gearUses || typeof p.gearUses !== 'object') p.gearUses = {};

    // 消費はここで確定（配布コインから先に減らし、earnedCoins <= coins にクランプ）
    // 重複還元はクランプ後に coins へ足す（還元で earnedCoins が不当に残らないように）
    spendCoins(cost);

    var refundFallback = (global.Gacha && global.Gacha.REFUND) || { N: 100, R: 300, SR: 500, SSR: 1000 };
    var refundPer = function (e) {
      if (typeof e.refund === 'number') return e.refund;
      return refundFallback[e.rarity] || 0;
    };
    var results = [];
    var gotGear = false;

    draws.forEach(function (e) {
      var row = {
        kind: e.kind, id: e.id, rarity: e.rarity, name: e.name,
        price: e.price, isNew: false, refund: 0, uses: 0, left: 0
      };

      if (e.kind === 'icon') {
        if (p.ownedIcons.indexOf(e.id) < 0) { p.ownedIcons.push(e.id); row.isNew = true; }
        else row.refund = refundPer(e);

      } else if (e.kind === 'title') {
        if (p.ownedTitles.indexOf(e.id) < 0) { p.ownedTitles.push(e.id); row.isNew = true; }
        else row.refund = refundPer(e);

      } else {
        // 装備は重複しても「残り使用回数 +2回」で価値が続く
        if (p.owned.indexOf(e.id) < 0) { p.owned.push(e.id); row.isNew = true; }
        var left = typeof p.gearUses[e.id] === 'number' ? p.gearUses[e.id] : 0;
        p.gearUses[e.id] = left + Gear.USES_PER_BUY;
        row.uses = Gear.USES_PER_BUY;
        row.left = p.gearUses[e.id];
        gotGear = true;
      }

      results.push(row);
    });

    var refundTotal = 0;
    results.forEach(function (r) { refundTotal += r.refund || 0; });
    if (refundTotal) p.coins = Math.round((p.coins || 0) + refundTotal);  // 還元は coins だけ（プレイ獲得コインには数えない）
    if (gotGear) p.gearUsesAt = Date.now();

    save(); pushCloud(900);

    return {
      ok: true,
      type: def.id,
      count: n,
      cost: cost,
      refund: refundTotal,
      results: results,
      coins: p.coins
    };
  }

  /* ---------------- ミッション（デイリー / マンスリー） ---------------- */
  /** 期間が変わっていたらリセット（日付・月が変わると自動で戻る） */
  function ensureMissions() {
    if (!data || !data.profile) return freshMissionData();
    var p = data.profile;
    if (!p.missions || typeof p.missions !== 'object') p.missions = freshMissionData();
    ['daily', 'monthly'].forEach(function (kind) {
      var cur = p.missions[kind];
      var key = Mission.periodKey(kind);
      if (!cur || typeof cur !== 'object' || cur.key !== key) {
        p.missions[kind] = freshPeriod(kind);
        return;
      }
      ['play', 'win', 'acc95', 'xp'].forEach(function (f) {
        if (typeof cur[f] !== 'number' || cur[f] < 0) cur[f] = 0;
      });
      if (!Array.isArray(cur.claimed)) cur.claimed = [];
    });
    return p.missions;
  }

  /** 画面用の状態（種類・進捗・達成・受取済み） */
  function missionsState() {
    var m = ensureMissions();
    var out = {};
    ['daily', 'monthly'].forEach(function (kind) {
      var period = m[kind];
      out[kind] = {
        kind: kind,
        key: period.key,
        label: Mission.periodLabel(kind, period.key),
        items: Mission.list(kind).map(function (def) {
          var progress = Math.min(def.target, Math.round(period[def.field] || 0));
          var claimed = period.claimed.indexOf(def.id) >= 0;
          return {
            id: def.id, name: def.name, icon: def.icon, field: def.field, fieldLabel: Mission.fieldLabel(def.field),
            target: def.target, reward: def.reward, progress: progress,
            done: progress >= def.target, claimed: claimed,
            claimable: progress >= def.target && !claimed
          };
        })
      };
    });
    return out;
  }

  /** 受け取れるミッションの数（バッジ用） */
  function missionClaimableCount() {
    var s = missionsState();
    var n = 0;
    ['daily', 'monthly'].forEach(function (kind) {
      s[kind].items.forEach(function (it) { if (it.claimable) n += 1; });
    });
    return n;
  }

  /** 練習・対戦の終了ごとに進捗を加算 */
  function trackMissions(ev) {
    if (!data || !data.profile || !ev) return;
    var m = ensureMissions();
    ['daily', 'monthly'].forEach(function (kind) {
      var per = m[kind];
      if (ev.play) per.play += Math.max(0, Math.round(ev.play));
      if (ev.win) per.win += Math.max(0, Math.round(ev.win));
      if (ev.acc95) per.acc95 += 1;
      if (ev.xp) per.xp += Math.max(0, Math.round(ev.xp));
    });
    save(); pushCloud(1200);
  }

  /** ミッション報酬の受け取り（coins と earnedCoins の両方に加算） */
  function claimMission(kind, id) {
    if (!data || !data.profile) return { ok: false, error: 'ログインしてください' };
    var def = Mission.find(kind, id);
    if (!def) return { ok: false, error: 'ミッションが見つかりません' };
    var m = ensureMissions();
    var per = m[kind];
    if (per.claimed.indexOf(id) >= 0) return { ok: false, error: '受け取り済みです' };
    if ((per[def.field] || 0) < def.target) return { ok: false, error: 'まだ達成していません' };
    per.claimed.push(id);
    addCoins(def.reward);   // プレイ達成なので coins / earnedCoins の両方へ
    return { ok: true, reward: def.reward, coins: data.profile.coins, mission: def };
  }

  /* ---------------- プレゼントボックス ---------------- */
  function presentsUserKey() {
    var key = sessionName || sessionUser();
    if (!key) return '';
    return keyUser(accountName()) || key;
  }

  /** 全員向け（/presents/global）と個人向け（/presents/users/{username}）を取得 */
  function loadPresents() {
    var uk = presentsUserKey();
    if (!uk || !data) return Promise.resolve([]);
    return Promise.all([
      cloudGet('presents/global').catch(function () { return null; }),
      cloudGet('presents/users/' + uk).catch(function () { return null; })
    ]).then(function (res) {
      var claimed = Array.isArray(data.profile.claimedPresents) ? data.profile.claimedPresents : [];
      var hidden = Array.isArray(data.profile.hiddenPresents) ? data.profile.hiddenPresents : [];
      var meCreatedAt = Math.round(Number(data.profile.createdAt) || 0);
      var now = Present.now();
      var out = [];
      function add(map, scope) {
        if (!map || typeof map !== 'object') return;
        Object.keys(map).forEach(function (id) {
          var g = Present.clean(map[id], '');
          if (Present.isEmpty(g) && !g.message) return;   // 中身のないものは無視
          if (Present.blockedForNewUser(g, meCreatedAt)) return;   // 新規ユーザーには配らない
          g.id = id;
          g.cid = scope + ':' + id;
          g.scope = scope;
          g.claimed = claimed.indexOf(g.cid) >= 0;
          if (!g.claimed && Present.isExpired(g, now)) return;      // 期限切れは自動廃棄
          g.hidden = g.claimed && hidden.indexOf(g.cid) >= 0;
          out.push(g);
        });
      }
      add(res[0], 'global');
      add(res[1], 'user');
      out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
      data._presents = out;
      return out;
    }).catch(function () { return []; });
  }

  /** 選んだプレゼントを受け取る（まとめて可） */
  function claimPresents(cids) {
    if (!data || !data.profile) return { ok: false, error: 'ログインしてください' };
    var all = data._presents || [];
    var now = Present.now();
    var meCreatedAt = Math.round(Number(data.profile.createdAt) || 0);
    var picked = all.filter(function (g) { return cids.indexOf(g.cid) >= 0 && !g.claimed; });
    // 期限切れ・新規ユーザー除外は、万一押されても受け取れない
    var expired = picked.filter(function (g) { return Present.isExpired(g, now); });
    var targets = picked.filter(function (g) {
      return !Present.isExpired(g, now) && !Present.blockedForNewUser(g, meCreatedAt);
    });
    if (!targets.length) {
      return {
        ok: false,
        error: expired.length ? '期限が切れたプレゼントは受け取れません（自動廃棄されました）' : '受け取れるプレゼントがありません'
      };
    }

    var p = data.profile;
    if (!Array.isArray(p.claimedPresents)) p.claimedPresents = [];
    if (!Array.isArray(p.ownedIcons) || !p.ownedIcons.length) p.ownedIcons = defaultIcons();
    if (!Array.isArray(p.ownedTitles)) p.ownedTitles = [];
    if (!Array.isArray(p.owned)) p.owned = defaultOwned();
    if (!p.gearUses || typeof p.gearUses !== 'object') p.gearUses = {};

    var gotGear = false;
    var coinsGained = 0;
    var items = [];

    targets.forEach(function (g) {
      if (g.coins) {
        p.coins = Math.round((p.coins || 0) + g.coins);
        if (g.coinType === 'earned') p.earnedCoins = Math.round((p.earnedCoins || 0) + g.coins);
        coinsGained += g.coins;
      }
      if (g.iconId) {
        var gotIcon = iconId(g.iconId);
        if (gotIcon && p.ownedIcons.indexOf(gotIcon) < 0) {
          p.ownedIcons.push(gotIcon);   // 未知のアイコンIDも消さずに受け取る（v=58）
          var foundIcon = Icon.find(gotIcon);
          items.push('🎨 ' + (foundIcon ? foundIcon.name : gotIcon));
        }
      }
      if (g.titleId && p.ownedTitles.indexOf(g.titleId) < 0) {
        p.ownedTitles.push(g.titleId);   // 未知の称号IDも消さずに受け取る（v=58）
        items.push('🏷️ ' + (Title.find(g.titleId) ? Title.text(g.titleId, '') : g.titleId));
      }
      if (g.gearId) {
        var f = Gear.findAny(g.gearId);
        if (f) {
          if (p.owned.indexOf(g.gearId) < 0) p.owned.push(g.gearId);
          var left = typeof p.gearUses[g.gearId] === 'number' ? p.gearUses[g.gearId] : 0;
          p.gearUses[g.gearId] = left + (g.gearUses || Gear.USES_PER_BUY);
          gotGear = true;
          items.push(f.item.icon + ' ' + f.item.name);
        }
      }
      p.claimedPresents.push(g.cid);
      g.claimed = true;
    });

    if (gotGear) p.gearUsesAt = Date.now();
    save(); pushCloud(800);
    return { ok: true, count: targets.length, coins: coinsGained, items: items, balance: p.coins, expired: expired.length };
  }

  /* ---------- 受取履歴の非表示（削除しても二重受取はできない） ---------- */
  /**
   * 受取済みの履歴を非表示にする。
   * ・claimedPresents（二重受取防止）はそのまま残すので、消しても同じプレゼントは再受取できない
   * ・未受取のプレゼントは対象外（取りこぼしを防ぐ）
   */
  function hidePresents(cids) {
    if (!data || !data.profile) return { ok: false, error: 'ログインしてください' };
    var p = data.profile;
    if (!Array.isArray(p.claimedPresents)) p.claimedPresents = [];
    if (!Array.isArray(p.hiddenPresents)) p.hiddenPresents = [];
    var list = (cids || []).filter(function (cid) {
      return typeof cid === 'string' && cid && p.claimedPresents.indexOf(cid) >= 0;
    });
    if (!list.length) return { ok: false, error: '受取済みのプレゼントがありません' };
    var added = 0;
    list.forEach(function (cid) {
      if (p.hiddenPresents.indexOf(cid) < 0) { p.hiddenPresents.push(cid); added += 1; }
    });
    if (!added) return { ok: true, count: 0, balance: p.coins };
    save(); pushCloud(800);
    return { ok: true, count: added, balance: p.coins };
  }

  /** 受取済みの履歴をすべて非表示に */
  function hideAllPresents() {
    if (!data || !data.profile) return { ok: false, error: 'ログインしてください' };
    var p = data.profile;
    if (!Array.isArray(p.claimedPresents)) p.claimedPresents = [];
    var all = p.claimedPresents.slice();
    if (!all.length) return { ok: false, error: '受取済みの履歴がありません' };
    return hidePresents(all);
  }

  /** 非表示にしている履歴の件数 */
  function hiddenPresentCount() {
    var p = data && data.profile;
    if (!p || !Array.isArray(p.hiddenPresents)) return 0;
    return p.hiddenPresents.length;
  }

  /** 運営（公式アカウント）からのプレゼント送信 */
  function sendPresent(target, draft) {
    if (!data || !data.profile) return Promise.reject(new Error('ログインしてください'));
    if (!isFounder(accountName())) return Promise.reject(new Error('プレゼントを送れるのは運営アカウントだけです'));
    var all = String(target || '').toUpperCase() === 'ALL';
    var g = Present.clean(draft, accountName());
    if (Present.isEmpty(g)) return Promise.reject(new Error('コインかアイテムを1つ以上選んでください'));

    var now = Present.now();
    g.createdAt = g.createdAt || now;   // 新規ユーザー判定の基準時刻
    if (g.expiresAt && g.expiresAt <= now) return Promise.reject(new Error('受取期限が過去の日時になっています'));
    if (!all) g.allowNewUsers = true;   // 個人宛はその人に必ず届く

    var id = Present.randomId();
    var path;
    if (all) {
      path = 'presents/global/' + id;
    } else {
      var u = normUser(target);
      if (!u || u.length < 2) return Promise.reject(new Error('宛先のユーザー名を入れてください'));
      path = 'presents/users/' + keyUser(u) + '/' + id;
    }
    return cloudWrite(path, g, 'PUT').then(function () {
      return { ok: true, id: id, path: path, gift: g };
    });
  }

  /** 配信中の全員プレゼント（運営の確認・削除用） */
  function loadGlobalPresents() {
    return cloudGet('presents/global').then(function (map) {
      var out = [];
      if (!map || typeof map !== 'object') return out;
      Object.keys(map).forEach(function (id) {
        var g = Present.clean(map[id], '');
        if (Present.isEmpty(g) && !g.message) return;
        g.id = id;
        g.cid = 'global:' + id;
        g.scope = 'global';
        out.push(g);
      });
      out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
      return out;
    }).catch(function () { return []; });
  }

  /** 全員プレゼントを削除（運営のみ） */
  function deleteGlobalPresent(id) {
    if (!data || !data.profile) return Promise.reject(new Error('ログインしてください'));
    if (!isFounder(accountName())) return Promise.reject(new Error('プレゼントを消せるのは運営アカウントだけです'));
    var gid = String(id || '').trim();
    if (!gid) return Promise.reject(new Error('プレゼントIDがありません'));
    return cloudWrite('presents/global/' + encodeURIComponent(gid), null, 'DELETE').then(function () {
      return { ok: true, id: gid };
    });
  }

  /** 表示用：公式認証バッジの種類（'blue' | 'gold' | 'red' | 'green' | ''） */
  function badgeOf(verified, isDev) {
    var v = String(verified || '');
    if (v === 'blue' || v === 'gold' || v === 'red' || v === 'green') return v;
    if (v === 'none') return '';
    return isDev ? 'blue' : '';   // 未設定の公式アカウントは青
  }

  /** 自分に表示するバッジ */
  function myBadge() {
    return badgeOf(data && data.profile ? data.profile.verifiedBadge : '',
      isFounder(sessionName || sessionUser()));
  }

  /* ---------------- 運営：ユーザー管理（コイン・アイテムの没収） ---------------- */
  function adminGuard() {
    if (!data || !data.profile) throw new Error('ログインしてください');
    if (!isFounder(accountName())) throw new Error('運営アカウント（@syoumahirata）だけが使えます');
  }

  /** 対象ユーザーのクラウドデータを読み込む */
  function adminLoadUser(username) {
    return new Promise(function (resolve, reject) {
      try { adminGuard(); } catch (e) { reject(e); return; }
      var key = keyUser(username);
      if (!key) { reject(new Error('ユーザー名を入れてください')); return; }
      cloudGet('users/' + key).then(function (c) {
        if (!c) { reject(new Error('「' + normUser(username) + '」というユーザーは見つかりませんでした')); return; }
        resolve({
          key: key,
          user: c.username || key,
          nickname: c.nickname || '',
          record: c,
          xp: Number(c.xp) || 0,
          level: Number(c.level) || levelInfo(Number(c.xp) || 0).level,
          coins: Math.max(0, Math.round(Number(c.coins) || 0)),
          earnedCoins: Math.min(Math.max(0, Math.round(Number(c.earnedCoins) || 0)), Math.max(0, Math.round(Number(c.coins) || 0))),
          ownedIcons: Array.isArray(c.ownedIcons) ? c.ownedIcons.filter(function (id) { return !!Icon.find(id); }) : [],
          ownedTitles: Array.isArray(c.ownedTitles) ? c.ownedTitles.filter(function (id) { return !!Title.find(id); }) : [],
          ownedGear: Array.isArray(c.ownedGear) ? c.ownedGear.filter(function (id) { return !!Gear.findAny(id); }) : [],
          gearUses: c.gearUses || {},
          verifiedBadge: String(c.verifiedBadge || '')
        });
      }).catch(function (e) {
        reject(new Error(e && e.message === 'locked' ? 'クラウドに接続できません' : 'ユーザーを読み込めませんでした（通信状態を確認）'));
      });
    });
  }

  /**
   * コイン・アイテムの没収。クラウドの /users/{key} に PATCH して即時反映。
   * opts = { coins: 枚数, coinsAll: true, earnedToo: true, icons: [id], titles: [id], gear: [id] }
   */
  function adminStrip(username, opts) {
    return new Promise(function (resolve, reject) {
      try { adminGuard(); } catch (e) { reject(e); return; }
      var key = keyUser(username);
      if (!key) { reject(new Error('ユーザー名を入れてください')); return; }
      if (key === keyUser(accountName())) { reject(new Error('自分自身は対象にできません')); return; }
      var o = opts || {};

      cloudGet('users/' + key).then(function (c) {
        if (!c) { reject(new Error('ユーザーが見つかりません')); return; }
        var now = Date.now();
        var patch = {};
        var eq = Object.assign({}, Gear.DEFAULTS, safeEquipped(c.equipped));
        var eqChanged = false;

        // --- コイン ---
        var coins = Math.max(0, Math.round(Number(c.coins) || 0));
        var earned = Math.max(0, Math.round(Number(c.earnedCoins) || 0));
        var take = 0;
        if (o.coinsAll) take = coins;
        else if (o.coins) take = Math.max(0, Math.min(coins, Math.round(Number(o.coins) || 0)));
        if (take > 0) {
          coins -= take;
          patch.coins = coins;
          if (o.earnedToo) { earned = Math.max(0, earned - take); patch.earnedCoins = earned; }
        }
        // 没収後も earnedCoins <= coins を守る（古い不整合データの補正も兼ねる）
        if (earned > coins) { earned = coins; patch.earnedCoins = earned; if (patch.coins === undefined) patch.coins = coins; }

        // --- アイコン ---
        if (Array.isArray(o.icons) && o.icons.length) {
          var icons = (Array.isArray(c.ownedIcons) ? c.ownedIcons : []).filter(function (id) { return o.icons.indexOf(id) < 0; });
          if (icons.indexOf(Icon.DEFAULT) < 0) icons.unshift(Icon.DEFAULT);
          patch.ownedIcons = icons;
          var eqIcon = c.equippedIcon || (c.equipped && c.equipped.icon) || '';
          if (o.icons.indexOf(eqIcon) >= 0) {
            patch.equippedIcon = Icon.DEFAULT;
            patch.iconUpdatedAt = now;
            eq.icon = Icon.DEFAULT;
            eqChanged = true;
          }
        }

        // --- 称号 ---
        if (Array.isArray(o.titles) && o.titles.length) {
          patch.ownedTitles = (Array.isArray(c.ownedTitles) ? c.ownedTitles : []).filter(function (id) { return o.titles.indexOf(id) < 0; });
          if (c.equippedTitle && o.titles.indexOf(c.equippedTitle) >= 0) {
            patch.equippedTitle = '';
            patch.titleUpdatedAt = now;
          }
        }

        // --- 装備 ---
        if (Array.isArray(o.gear) && o.gear.length) {
          patch.ownedGear = (Array.isArray(c.ownedGear) ? c.ownedGear : []).filter(function (id) { return o.gear.indexOf(id) < 0; });
          var uses = Object.assign({}, c.gearUses || {});
          o.gear.forEach(function (id) {
            delete uses[id];
            var f = Gear.findAny(id);
            if (f && eq[f.slot] === id) { eq[f.slot] = Gear.defaultFor(f.slot).id; eqChanged = true; }
          });
          patch.gearUses = uses;
          patch.gearUsesAt = now;
        }

        if (eqChanged) patch.equipped = eq;

        var meaningful = Object.keys(patch).length > 0;
        if (!meaningful) { reject(new Error('没収するコインやアイテムを選んでください')); return; }

        patch.strippedAt = now;
        cloudWrite('users/' + key, patch, 'PATCH').then(function () {
          resolve({ ok: true, key: key, coinsTaken: take, coins: coins, earnedCoins: earned,
            icons: o.icons || [], titles: o.titles || [], gear: o.gear || [] });
        }).catch(function () {
          reject(new Error('クラウドに書き込めませんでした（通信状態を確認）'));
        });
      }).catch(function () {
        reject(new Error('ユーザーを読み込めませんでした（通信状態を確認）'));
      });
    });
  }

  /** 公式認証バッジの付与・変更・解除（'blue' | 'gold' | 'red' | 'green' | 'none'） */
  function adminSetBadge(username, kind) {
    return new Promise(function (resolve, reject) {
      try { adminGuard(); } catch (e) { reject(e); return; }
      var key = keyUser(username);
      if (!key) { reject(new Error('ユーザー名を入れてください')); return; }
      var v = (kind === 'blue' || kind === 'gold' || kind === 'red' || kind === 'green') ? kind : 'none';
      var now = Date.now();
      cloudWrite('users/' + key, { verifiedBadge: v, badgeUpdatedAt: now }, 'PATCH').then(function () {
        // 自分自身が対象ならローカルにも即時反映
        if (key === keyUser(accountName()) && data && data.profile) {
          data.profile.verifiedBadge = v;
          data.profile.badgeUpdatedAt = now;
          save();
        }
        resolve({ ok: true, key: key, verifiedBadge: v });
      }).catch(function () {
        reject(new Error('クラウドに書き込めませんでした（通信状態を確認）'));
      });
    });
  }

  /* ---------------- カスタムお題 ---------------- */
  function setCustomGenre(theme, words) {
    if (!data) return { ok: false };
    if (!data.settings) data.settings = { muted: false, genre: 'daily', customTheme: '', customWords: [] };
    data.settings.genre = 'custom';
    data.settings.customTheme = String(theme || '').slice(0, 30);
    data.settings.customWords = (words || []).filter(function (w) { return typeof w === 'string' && w; }).slice(0, 60);
    save();
    return { ok: true, words: data.settings.customWords.length };
  }

  /* ---------------- titles（称号） ---------------- */
  function ownedTitles() {
    var arr = (data && data.profile && data.profile.ownedTitles) || [];
    return arr.filter(function (id) { return !!Title.find(id); });
  }

  function ownsTitle(id) { return ownedTitles().indexOf(id) >= 0; }

  function equippedTitle() {
    var p = data && data.profile;
    var id = p && p.equippedTitle;
    return Title.find(id) ? id : '';
  }

  function favoriteSong() {
    return (data && data.profile && data.profile.favoriteSong) || '';
  }

  function buyTitle(id, song) {
    var t = Title.find(id);
    if (!t) return { ok: false, error: '称号が見つかりません' };
    if (global.Limited && global.Limited.isExpired(t)) {
      return { ok: false, error: '⏰ 「' + t.name + '」の期間限定販売は終了しました（すでに持っている人は、そのまま装備できます）' };
    }
    if (ownsTitle(id)) return { ok: false, error: 'すでに持っています' };
    if (t.playOnly && earnedCoins() < t.price) {
      return { ok: false, error: '「' + t.name + '」はプレイで稼いだコイン専用です（プレイ獲得コインがあと ' + (t.price - earnedCoins()).toLocaleString() + ' 🪙 必要）' };
    }
    if ((data.profile.coins || 0) < t.price) return { ok: false, error: 'コインが足りません' };
    spendCoins(t.price);
    if (t.playOnly) data.profile.earnedCoins = Math.max(0, earnedCoins() - t.price);
    clampEarned(data.profile);
    if (!Array.isArray(data.profile.ownedTitles)) data.profile.ownedTitles = [];
    data.profile.ownedTitles.push(id);
    if (t.song) data.profile.favoriteSong = Title.cleanSong(song);
    save(); pushCloud(1000);
    return { ok: true, item: t };
  }

  function equipTitle(id, song) {
    var t = Title.find(id);
    if (!t) return { ok: false, error: '称号が見つかりません' };
    if (!ownsTitle(id)) return { ok: false, error: 'まだ持っていません' };
    data.profile.equippedTitle = id;
    if (t.song) data.profile.favoriteSong = Title.cleanSong(song || data.profile.favoriteSong);
    data.profile.titleUpdatedAt = Date.now();
    save(); pushCloud(600);
    return { ok: true, item: t };
  }

  function unequipTitle() {
    if (!data || !data.profile) return { ok: false };
    data.profile.equippedTitle = '';
    data.profile.titleUpdatedAt = Date.now();
    save(); pushCloud(600);
    return { ok: true };
  }

  function setFavoriteSong(song) {
    if (!data || !data.profile) return { ok: false };
    data.profile.favoriteSong = Title.cleanSong(song);
    data.profile.titleUpdatedAt = Date.now();
    save(); pushCloud(600);
    return { ok: true, song: data.profile.favoriteSong };
  }

  /* ---------------- schools ---------------- */
  function normSchoolCode(c) {
    return String(c || '').trim().toLowerCase().replace(/[^a-z0-9_\-]/g, '').slice(0, 20);
  }

  function schoolCode() { return data && data.profile ? (data.profile.schoolCode || '') : ''; }
  function schoolName() { return data && data.profile ? (data.profile.schoolName || '') : ''; }

  /* 学年（'' | '1' | '2' | '3'）・組（'' | '1' | '2' | '3'） */
  function normGrade(v) {
    v = String(v == null ? '' : v);
    return (v === '1' || v === '2' || v === '3') ? v : '';
  }
  /** 3組は3年だけ。1年・2年で3組は未設定に戻す（不正な組み合わせを作らない） */
  function normClass(v, grade) {
    v = String(v == null ? '' : v);
    if (v !== '1' && v !== '2' && v !== '3') return '';
    if (v === '3' && normGrade(grade) !== '3') return '';
    return v;
  }
  function schoolGrade() { return normGrade(data && data.profile ? data.profile.schoolGrade : ''); }
  function schoolClass() {
    return normClass(data && data.profile ? data.profile.schoolClass : '', schoolGrade());
  }
  /** 「1年2組」「3年」「2組」「」 */
  function schoolGradeLabel(grade, cls) {
    var g = normGrade(grade), c = normClass(cls, g);
    return (g ? g + '年' : '') + (c ? c + '組' : '');
  }
  function mySchoolLabel() { return schoolGradeLabel(schoolGrade(), schoolClass()); }

  /** 学年・組を保存（localStorage / users / schools メンバー に同期） */
  function setSchoolGradeClass(grade, cls) {
    if (!data || !data.profile) return { ok: false, error: 'ログインしてください' };
    var g = normGrade(grade);
    var c = normClass(cls, g);
    data.profile.schoolGrade = g;
    data.profile.schoolClass = c;
    data.profile.schoolAt = Date.now();
    save();
    if (schoolCode()) pushSchoolMember();
    pushCloud(600);
    return { ok: true, grade: g, cls: c, label: schoolGradeLabel(g, c) };
  }

  function schoolMemberPayload(key) {
    var p = data.profile;
    return {
      user: accountName() || key,
      key: key,
      name: p.name,
      xp: p.xp,
      level: levelInfo(p.xp).level,
      icon: equippedIcon(),
      verifiedBadge: p.verifiedBadge || '',
      schoolGrade: normGrade(p.schoolGrade),
      schoolClass: normClass(p.schoolClass, p.schoolGrade),
      schoolAt: p.schoolAt || 0,
      updatedAt: Date.now()
    };
  }

  function pushSchoolMember() {
    if (!data || !data.profile) return Promise.resolve(false);
    var code = schoolCode();
    if (!code) return Promise.resolve(false);
    var key = keyUser(accountName()) || sessionName || sessionUser();
    if (!key) return Promise.resolve(false);
    return cloudWrite('schools/' + code + '/members/' + key, schoolMemberPayload(key), 'PUT')
      .then(function () { return true; })
      .catch(function () { return false; });
  }

  function finishJoinSchool(code, name, prev) {
    data.profile.schoolCode = code;
    data.profile.schoolName = name;
    save();
    var key = keyUser(accountName()) || sessionName || sessionUser();
    if (prev && prev !== code && key) {
      cloudWrite('schools/' + prev + '/members/' + key, null, 'DELETE').catch(function () {});
    }
    if (key) pushSchoolMember();
    pushCloud(600);
    return { ok: true, school: { code: code, name: name } };
  }

  var SCHOOL_NOT_FOUND = 'この学校コードは登録されていません。詳しくは管理者へお問い合わせください';

  /** 登録済みの学校コード（プリセット or /schools/{code} に存在）だけに参加する。新規作成はしない。 */
  function joinSchool(rawCode) {
    var code = normSchoolCode(rawCode);
    if (!code) return Promise.resolve({ ok: false, error: '学校コードを入力してください' });
    var preset = SCHOOL_PRESETS[code] || '';
    var prev = schoolCode();

    return cloudGet('schools/' + code).then(function (rec) {
      var name = (rec && rec.name) ? String(rec.name) : preset;
      if (!name) return { ok: false, error: SCHOOL_NOT_FOUND };
      if (rec && rec.name) return finishJoinSchool(code, name, prev);
      // プリセット校は初回参加時に台帳へ登録する（メンバーは消さない）
      return cloudWrite('schools/' + code, {
        code: code, name: name, created: Date.now(), members: (rec && rec.members) || {}
      }, 'PUT').then(function () {
        return finishJoinSchool(code, name, prev);
      });
    }).catch(function () {
      if (preset) return finishJoinSchool(code, preset, prev);   // オフライン時も既知のプリセットは参加できる
      return { ok: false, error: SCHOOL_NOT_FOUND };
    });
  }

  /** 学校から退出（未所属に戻し、メンバー登録も削除） */
  function leaveSchool() {
    if (!data || !data.profile) return Promise.resolve({ ok: false });
    var code = schoolCode();
    var key = keyUser(accountName()) || sessionName || sessionUser();
    data.profile.schoolCode = '';
    data.profile.schoolName = '';
    data.profile.schoolGrade = '';
    data.profile.schoolClass = '';
    data.profile.schoolAt = Date.now();
    save();
    if (code && key) {
      cloudWrite('schools/' + code + '/members/' + key, null, 'DELETE').catch(function () {});
    }
    pushCloud(600);
    return Promise.resolve({ ok: true, code: code });
  }

  function fetchSchoolMembers(code) {
    if (!code) return Promise.resolve([]);
    return cloudGet('schools/' + code + '/members').then(function (map) {
      if (!map || typeof map !== 'object') return [];
      return Object.keys(map).map(function (k) {
        var m = map[k] || {};
        return {
          id: k, user: m.user || k, name: m.name || m.user || k,
          xp: Math.max(0, Math.round(m.xp || 0)),
          level: m.level || levelInfo(m.xp || 0).level,
          icon: Icon.find(m.icon) ? m.icon : Icon.DEFAULT,
          verifiedBadge: m.verifiedBadge || '',
          grade: normGrade(m.schoolGrade),
          cls: normClass(m.schoolClass, m.schoolGrade),
          updated: m.updatedAt || 0
        };
      }).sort(function (a, b) { return b.xp - a.xp; });
    }).catch(function () { return []; });
  }

  /* ---------------- icons ---------------- */
  function ownedIcons() {
    var arr = (data && data.profile && data.profile.ownedIcons) || [];
    var out = [];
    arr.map(iconId).forEach(function (id) {
      if (out.indexOf(id) < 0) out.push(id);   // 廃止アイコンの引き継ぎで重複しないように
    });
    if (out.indexOf(Icon.DEFAULT) < 0) out = [Icon.DEFAULT].concat(out);
    return out.filter(function (id) { return !!Icon.find(id); });
  }

  function ownsIcon(id) { return ownedIcons().indexOf(iconId(id)) >= 0; }

  function equippedIcon() {
    var p = data && data.profile;
    var id = iconId(p && (p.equippedIcon || (p.equipped && p.equipped.icon)));
    return Icon.find(id) ? id : Icon.DEFAULT;
  }

  function buyIcon(id) {
    var it = Icon.find(id);
    if (!it) return { ok: false, error: 'アイコンが見つかりません' };
    if (it.retired) return { ok: false, error: 'このアイコンは販売を終了しました' };
    if (global.Limited && global.Limited.isExpired(it)) {
      return { ok: false, error: '⏰ 「' + it.name + '」の期間限定販売は終了しました（すでに持っている人は、そのまま装備できます）' };
    }
    if (ownsIcon(id)) return { ok: false, error: 'すでに持っています' };
    if (!Array.isArray(data.profile.ownedIcons)) data.profile.ownedIcons = defaultIcons();
    if (!it.price) {
      data.profile.ownedIcons.push(id);
      save(); pushCloud(800);
      return { ok: true, item: it, free: true };
    }
    if (it.playOnly && earnedCoins() < it.price) {
      return { ok: false, error: '「' + it.name + '」はプレイで稼いだコイン専用です（プレイ獲得コインがあと ' + (it.price - earnedCoins()).toLocaleString() + ' 🪙 必要）' };
    }
    if ((data.profile.coins || 0) < it.price) return { ok: false, error: 'コインが足りません' };
    spendCoins(it.price);
    if (it.playOnly) data.profile.earnedCoins = Math.max(0, earnedCoins() - it.price);
    clampEarned(data.profile);
    data.profile.ownedIcons.push(id);
    save(); pushCloud(1000);
    return { ok: true, item: it };
  }

  function equipIcon(id) {
    id = iconId(id);
    var it = Icon.find(id);
    if (!it) return { ok: false, error: 'アイコンが見つかりません' };
    if (!ownsIcon(id)) return { ok: false, error: 'まだ持っていません' };
    data.profile.equippedIcon = id;
    data.profile.iconUpdatedAt = Date.now();
    if (!data.profile.equipped) data.profile.equipped = Object.assign({}, Gear.DEFAULTS);
    data.profile.equipped.icon = id;
    save(); pushCloud(600);
    return { ok: true, item: it };
  }

  /* ---------------- 🎨 着せ替えテーマ ---------------- */
  function ownedThemes() {
    var p = data && data.profile;
    var arr = (p && Array.isArray(p.ownedThemes)) ? p.ownedThemes.slice() : [];
    if (!global.Theme) return arr;
    var order = Theme.list().map(function (t) { return t.id; });
    arr = arr.filter(function (id) { return order.indexOf(id) >= 0; });
    if (arr.indexOf(Theme.DEFAULT) < 0) arr.unshift(Theme.DEFAULT);
    arr.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    return arr;
  }

  function ownsTheme(id) { return ownedThemes().indexOf(id) >= 0; }

  function equippedTheme() {
    var p = data && data.profile;
    var id = p && p.equippedTheme;
    if (id && themeOk(id) && ownsTheme(id)) return id;
    return global.Theme ? Theme.DEFAULT : 'cyber';
  }

  function buyTheme(id) {
    var t = global.Theme ? Theme.find(id) : null;
    if (!t) return { ok: false, error: 'テーマが見つかりません' };
    if (ownsTheme(id)) return { ok: false, error: 'すでに持っています' };
    if (!Array.isArray(data.profile.ownedThemes)) data.profile.ownedThemes = defaultThemes();
    if (!t.price) {
      data.profile.ownedThemes.push(id);
      save(); pushCloud(800);
      return { ok: true, item: t, free: true };
    }
    if ((data.profile.coins || 0) < t.price) return { ok: false, error: 'コインが足りません' };
    spendCoins(t.price);
    data.profile.ownedThemes.push(id);
    save(); pushCloud(1000);
    return { ok: true, item: t };
  }

  function equipTheme(id) {
    var t = global.Theme ? Theme.find(id) : null;
    if (!t) return { ok: false, error: 'テーマが見つかりません' };
    if (!ownsTheme(id)) return { ok: false, error: 'まだ持っていません' };
    data.profile.equippedTheme = id;
    data.profile.themeUpdatedAt = Date.now();
    save(); pushCloud(600);
    return { ok: true, item: t };
  }

  /* ---------------- exports ---------------- */
  global.Store = {
    signup: signup,
    login: login,
    logout: logout,
    deleteAccount: deleteAccount,
    open: open,
    sessionUser: sessionUser,
    get currentUser() { return sessionName || sessionUser(); },
    accountName: accountName,
    get accountsCount() { return Object.keys(loadAccounts().users).length; },

    load: load,
    save: save,
    get data() { return data; },
    get profile() { return data ? data.profile : defaults('').profile; },
    get friends() { return data ? data.friends : []; },
    get settings() { return data ? data.settings : { muted: false, genre: 'daily' }; },

    levelInfo: levelInfo,
    xpToNext: xpToNext,
    totalToReach: totalToReach,
    MAX_LEVEL: MAX_LEVEL,
    isFounder: isFounder,
    isSchoolAdmin: isSchoolAdmin,
    schoolTitle: schoolTitle,

    addXp: addXp,
    addCoins: addCoins,
    earnedCoins: earnedCoins,
    signupCoins: SIGNUP_COINS,
    ownsGear: ownsGear,
    buyGear: buyGear,
    equipGear: equipGear,
    gearStats: gearStats,
    gearUses: gearUses,
    useBattleGear: useBattleGear,
    coinBoostState: coinBoostState,
    buyCoinBoost: buyCoinBoost,
    setCoinBoostOn: setCoinBoostOn,
    consumeCoinBoost: consumeCoinBoost,
    rollGacha: rollGacha,

    /* ミッション */
    missionsState: missionsState,
    missionClaimableCount: missionClaimableCount,
    trackMissions: trackMissions,
    claimMission: claimMission,

    /* プレゼントボックス */
    loadPresents: loadPresents,
    claimPresents: claimPresents,
    hidePresents: hidePresents,
    hideAllPresents: hideAllPresents,
    hiddenPresentCount: hiddenPresentCount,
    sendPresent: sendPresent,
    loadGlobalPresents: loadGlobalPresents,
    deleteGlobalPresent: deleteGlobalPresent,

    /* 公式認証バッジ */
    badgeOf: badgeOf,
    myBadge: myBadge,

    /* 運営：ユーザー管理 */
    adminLoadUser: adminLoadUser,
    adminStrip: adminStrip,
    adminSetBadge: adminSetBadge,
    joinSchool: joinSchool,
    leaveSchool: leaveSchool,
    setCustomGenre: setCustomGenre,
    ownedTitles: ownedTitles,
    ownsTitle: ownsTitle,
    equippedTitle: equippedTitle,
    favoriteSong: favoriteSong,
    buyTitle: buyTitle,
    equipTitle: equipTitle,
    unequipTitle: unequipTitle,
    setFavoriteSong: setFavoriteSong,
    schoolCode: schoolCode,
    schoolName: schoolName,
    schoolGrade: schoolGrade,
    schoolClass: schoolClass,
    schoolGradeLabel: schoolGradeLabel,
    mySchoolLabel: mySchoolLabel,
    setSchoolGradeClass: setSchoolGradeClass,
    fetchSchoolMembers: fetchSchoolMembers,
    ownedIcons: ownedIcons,
    ownsIcon: ownsIcon,
    equippedIcon: equippedIcon,
    buyIcon: buyIcon,
    equipIcon: equipIcon,
    /* 🎨 着せ替えテーマ */
    ownedThemes: ownedThemes,
    ownsTheme: ownsTheme,
    equippedTheme: equippedTheme,
    buyTheme: buyTheme,
    equipTheme: equipTheme,
    setName: setName,
    recordRun: recordRun,
    selfCard: selfCard,
    addFriend: addFriend,
    removeFriend: removeFriend,
    getFriend: getFriend,
    userCardFor: userCardFor,

    encodeCard: encodeCard,
    decodeCard: decodeCard,
    randomId: randomId,

    /* cloud */
    get cloudStatus() { return cloudState; },
    get cloudOnline() { return cloudState === 'online'; },
    refreshRanking: refreshRanking,
    addFriendByName: addFriendByName,
    addFriendByCode: addFriendByCode,
    pushCloud: pushCloudNow
  };

  function userCardFor(username) {
    var key = keyUser(username);
    if (!key) return null;
    var acc = loadAccounts();
    if (!acc.users[key]) return null;
    var d = readJSON(userKey(key));
    if (!d || !d.profile) return null;
    return {
      id: d.profile.id, user: acc.users[key].u, name: d.profile.name,
      xp: d.profile.xp, level: levelInfo(d.profile.xp).level,
      wpm: d.profile.bestWpm || 0, isDev: isFounder(acc.users[key].u),
      icon: Icon.find(d.profile.equippedIcon) ? d.profile.equippedIcon : Icon.DEFAULT
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
