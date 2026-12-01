/* =========================================================
   team.js — 🤝 チーム対戦（2vs2 / 3vs3）
   ・Firebase Realtime Database の /rooms/{code} を 0.9秒ごとに読んで同期
   ・チーム共有HP = 相手チーム全員の累計ダメージで減る（書き込み競合なし）
   ・ホストが開始 → 全員が同じ startAt/endsAt でスタート
   ========================================================= */
(function (global) {
  'use strict';

  var DB = 'https://typing-battle-35215-default-rtdb.firebaseio.com';
  var ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var POLL_MS = 900;
  var DURATION = 90;                              // 1試合の秒数
  var TEAM_MAX = { '2v2': 2, '3v3': 3 };
  var TEAM_HP = { '2v2': 1000, '3v3': 1500 };

  var code = null;
  var myKey = null;
  var room = null;
  var pollTimer = null;
  var startTimer = null;
  var lastPush = 0;
  var started = false;
  var modeSel = '2v2';
  var onScreen = 'battle';

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function keyOf() { return String(Store.currentUser || '').toLowerCase(); }
  function other(t) { return t === 'a' ? 'b' : 'a'; }
  function teamMax(m) { return TEAM_MAX[m] || 2; }

  /* ---------------- Firebase REST ---------------- */
  function http(path, method, body) {
    var opt = { method: method || 'GET', cache: 'no-store' };
    if (body !== undefined) {
      opt.headers = { 'Content-Type': 'application/json' };
      opt.body = JSON.stringify(body);
    }
    return fetch(DB + path + '.json', opt).then(function (r) {
      return r.text().then(function (t) {
        if (!t) return null;
        try { return JSON.parse(t); } catch (e) { return null; }
      });
    });
  }

  function genCode() {
    var s = '';
    for (var i = 0; i < 5; i++) s += ALPHA.charAt(Math.floor(Math.random() * ALPHA.length));
    return s;
  }

  /* ---------------- 自分の参加情報 ---------------- */
  function mePayload(team) {
    var p = Store.profile;
    return {
      user: Store.accountName() || Store.currentUser || '',
      name: p.name,
      icon: Store.equippedIcon(),
      title: Store.equippedTitle(),
      titleSong: Store.favoriteSong(),
      verifiedBadge: p.verifiedBadge || '',
      isDev: Store.isFounder(Store.currentUser),
      team: team === 'b' ? 'b' : 'a',
      dmg: 0,
      joinedAt: Date.now(),
      at: Date.now()
    };
  }

  function teamCounts(r) {
    var out = { a: 0, b: 0 };
    var ps = (r && r.players) || {};
    Object.keys(ps).forEach(function (k) {
      var p = ps[k];
      if (!p || p.left) return;
      out[p.team === 'b' ? 'b' : 'a'] += 1;
    });
    return out;
  }

  function isHost() { return !!(room && myKey && room.host === myKey); }

  /* ---------------- ルーム作成 / 入室 / 退出 ---------------- */
  function create(m) {
    if (!Store.currentUser) return Promise.reject(new Error('ログインしてください'));
    modeSel = TEAM_MAX[m] ? m : '2v2';
    var c = genCode();
    // コードが既存ルームとぶつからないか確認してから作成
    return http('/rooms/' + c).then(function (existing) {
      if (existing && existing.code) return create(m);   // 5文字なので実質起きないが念のため
      return createRoomWith(modeSel, c);
    });
  }

  function createRoomWith(mode, c) {
    var node = {
      code: c,
      host: keyOf(),
      mode: mode,
      status: 'lobby',
      teamHpMax: TEAM_HP[mode],
      createdAt: Date.now(),
      players: {}
    };
    node.players[keyOf()] = mePayload('a');
    return http('/rooms/' + c, 'PUT', node).then(function () {
      code = c; myKey = keyOf(); room = node; started = false;
      startPoll();
      render();
      return c;
    });
  }

  function join(input) {
    var c = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    if (c.length < 4) return Promise.reject(new Error('ルームコードを確認してください'));
    return http('/rooms/' + c).then(function (r) {
      if (!r || !r.code) throw new Error('そのコードのルームはありません');
      if (r.status === 'playing') throw new Error('このルームはすでに始まっています');
      if (r.status === 'finished') throw new Error('このルームは終了しました');
      var counts = teamCounts(r);
      var max = teamMax(r.mode);
      if (counts.a + counts.b >= max * 2) throw new Error('ルームが満員です');
      var team = counts.a <= counts.b ? 'a' : 'b';
      if (counts[team] >= max) team = other(team);
      code = c; myKey = keyOf(); started = false;
      return http('/rooms/' + c + '/players/' + myKey, 'PUT', mePayload(team)).then(function () {
        startPoll();
        return refresh();
      });
    });
  }

  function setTeam(team) {
    if (!code || !room) return Promise.resolve(false);
    var t = team === 'b' ? 'b' : 'a';
    var counts = teamCounts(room);
    var mine = (room.players && room.players[myKey] && room.players[myKey].team) || 'a';
    if (mine !== t && counts[t] >= teamMax(room.mode)) {
      toast(room.mode === '3v3' ? 'そのチームは満員です（3人まで）' : 'そのチームは満員です（2人まで）');
      return Promise.resolve(false);
    }
    return http('/rooms/' + code + '/players/' + myKey, 'PATCH', { team: t }).then(function () {
      return refresh();
    });
  }

  function leave(silent) {
    var c = code, k = myKey, wasHost = isHost();
    stopPoll();
    clearInterval(startTimer); startTimer = null;
    code = null; room = null; started = false;
    document.body.classList.remove('mode-team');
    if (!c || !k) { resetUI(); return Promise.resolve(); }
    return http('/rooms/' + c + '/players/' + k, 'DELETE').catch(function () {}).then(function () {
      return http('/rooms/' + c).catch(function () { return null; });
    }).then(function (r) {
      if (!r || !r.players) return null;
      var rest = Object.keys(r.players).filter(function (x) { return x !== k && r.players[x] && !r.players[x].left; });
      if (!rest.length) return http('/rooms/' + c, 'DELETE').catch(function () {});
      if (wasHost) return http('/rooms/' + c, 'PATCH', { host: rest[0] }).catch(function () {});
      return null;
    }).then(function () {
      resetUI();
      if (!silent) toast('チームルームを退出しました');
    });
  }

  /* ---------------- ポーリング ---------------- */
  function startPoll() {
    stopPoll();
    pollTimer = setInterval(function () { refresh(); }, POLL_MS);
  }
  function stopPoll() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  }

  function refresh() {
    if (!code) return Promise.resolve(null);
    return http('/rooms/' + code).then(function (r) {
      if (!r || !r.code) {
        toast('ルームが終了しました');
        code = null; room = null; stopPoll(); resetUI();
        return null;
      }
      room = r;
      if (r.status === 'lobby') { started = false; }
      render();
      if (r.status === 'playing') maybeBegin();
      if (r.status === 'finished' && started && Game.running) {
        // ホストが終了を書いた場合も、各自の結果は Game 側で確定済み
      }
      return r;
    }).catch(function () { return null; });
  }

  /* ---------------- チームHP ---------------- */
  function teamHp() {
    var m = (room && room.mode) || modeSel;
    var max = Number(room && room.teamHpMax) || TEAM_HP[m] || 1000;
    var dmg = { a: 0, b: 0 };
    var ps = (room && room.players) || {};
    Object.keys(ps).forEach(function (k) {
      var p = ps[k];
      if (!p) return;
      dmg[p.team === 'b' ? 'b' : 'a'] += Math.max(0, Number(p.dmg) || 0);
    });
    return { max: max, a: Math.max(0, max - dmg.b), b: Math.max(0, max - dmg.a), dmg: dmg };
  }

  function myTeam() {
    var p = room && room.players && room.players[myKey];
    return (p && p.team === 'b') ? 'b' : 'a';
  }

  /* ---------------- 開始 ---------------- */
  function start() {
    if (!code || !isHost()) return Promise.resolve(false);
    var counts = teamCounts(room);
    if (counts.a < 1 || counts.b < 1 || (counts.a + counts.b) < 2) {
      toast('両チームに1人以上そろうと開始できます');
      return Promise.resolve(false);
    }
    var startAt = Date.now() + 4200;
    return http('/rooms/' + code, 'PATCH', {
      status: 'playing',
      startAt: startAt,
      endsAt: startAt + DURATION * 1000,
      winner: '',
      teamHpMax: TEAM_HP[room.mode] || 1000
    }).then(function () { return refresh(); });
  }

  function maybeBegin() {
    if (started || !room || room.status !== 'playing') return;
    var wait = (Number(room.startAt) || 0) - Date.now();
    if (wait > 250) {
      if (!startTimer) {
        if (global.UI && UI.countdown) UI.countdown();
        startTimer = setInterval(function () {
          var w = (Number(room.startAt) || 0) - Date.now();
          if (w <= 0) {
            clearInterval(startTimer); startTimer = null;
            beginBattle();
          }
        }, 200);
      }
      return;
    }
    beginBattle();
  }

  function beginBattle() {
    if (started || !room) return;
    started = true;
    var endsAt = Number(room.endsAt) || (Date.now() + DURATION * 1000);
    if (global.UI) UI.go('play');
    var cap = $('capture');
    if (cap) { try { cap.focus(); } catch (e) {} }
    Game.startTeam({
      genre: Store.settings.genre,
      duration: DURATION,
      endsAt: endsAt,
      mode: room.mode
    });
  }

  /* ---------------- バトル中の同期 ---------------- */
  function publish(snap) {
    if (!code || !myKey || !started) return;
    var now = Date.now();
    if (now - lastPush < 800) return;
    lastPush = now;
    http('/rooms/' + code + '/players/' + myKey, 'PATCH', {
      dmg: Math.round(snap.dmg || 0),
      words: Math.round(snap.words || 0),
      combo: Math.round(snap.combo || 0),
      keys: Math.round(snap.keys || 0),
      miss: Math.round(snap.miss || 0),
      acc: Math.round(snap.acc || 0),
      at: now
    }).catch(function () {});
  }

  /** 試合終了の条件（時間切れ or どちらかのチームHPが0） */
  function isOver() {
    if (!room) return false;
    var t = teamHp();
    var endsAt = Number(room.endsAt) || 0;
    return (endsAt > 0 && Date.now() >= endsAt) || t.a <= 0 || t.b <= 0;
  }

  /** 終了時の自分の勝敗 */
  function resultForMe() {
    var t = teamHp();
    if (t.a === t.b) return 'draw';
    var winner = t.a > t.b ? 'a' : 'b';
    return winner === myTeam() ? 'win' : 'lose';
  }

  function reportResult(result) {
    if (!code || !myKey) return;
    var team = myTeam();
    var c = code;
    stopPoll();
    http('/rooms/' + code + '/players/' + myKey, 'PATCH', {
      result: result, finishedAt: Date.now()
    }).catch(function () {});
    if (isHost()) {
      http('/rooms/' + code, 'PATCH', {
        status: 'finished',
        winner: result === 'draw' ? 'draw' : (result === 'win' ? team : other(team)),
        finishedAt: Date.now()
      }).catch(function () {});
      // 終了したルームは少し残してから片付ける（テストデータを溜めない）
      setTimeout(function () {
        http('/rooms/' + c, 'DELETE').catch(function () {});
      }, 60000);
    }
  }

  /** 結果画面用のまとめ */
  function summary() {
    var t = teamHp();
    var ps = (room && room.players) || {};
    var teams = { a: [], b: [] };
    Object.keys(ps).forEach(function (k) {
      var p = ps[k];
      if (!p) return;
      teams[p.team === 'b' ? 'b' : 'a'].push({
        key: k, name: p.name || k, user: p.user || k,
        dmg: Math.round(Number(p.dmg) || 0), icon: p.icon || Icon.DEFAULT,
        isDev: !!p.isDev, verified: p.verifiedBadge || '', title: p.title || '',
        titleSong: p.titleSong || '', me: k === myKey
      });
    });
    function sum(list) { return list.reduce(function (a, x) { return a + x.dmg; }, 0); }
    return {
      mode: (room && room.mode) || modeSel,
      myTeam: myTeam(),
      max: t.max,
      a: Math.round(t.a), b: Math.round(t.b),
      dmgA: sum(teams.a), dmgB: sum(teams.b),
      teams: teams
    };
  }

  /* ---------------- 画面 ---------------- */
  function setMode(m) {
    modeSel = TEAM_MAX[m] ? m : '2v2';
    renderModeChips();
    var d = $('tl-desc');
    if (d) {
      d.textContent = modeSel === '3v3'
        ? '3vs3 は 赤/青 各3人まで（最大6人）。ホストが開始すると全員同時にスタートします。'
        : '2vs2 は 赤/青 各2人まで（最大4人）。ホストが開始すると全員同時にスタートします。';
    }
    var lab = $('tl-mode-label');
    if (lab) lab.textContent = modeSel === '3v3' ? '3vs3（最大6人）' : '2vs2（最大4人）';
  }

  function renderModeChips() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-team-mode]'), function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-team-mode') === modeSel);
    });
  }

  function resetUI() {
    if ($('tl-setup')) $('tl-setup').hidden = false;
    if ($('tl-room')) $('tl-room').hidden = true;
    if ($('tl-msg')) $('tl-msg').textContent = '';
  }

  function render() {
    resetUI();
    if (!room) return;
    if ($('tl-setup')) $('tl-setup').hidden = true;
    if ($('tl-room')) $('tl-room').hidden = false;
    if ($('tl-room-code')) $('tl-room-code').textContent = room.code || code;
    if ($('tl-now-mode')) $('tl-now-mode').textContent = (room.mode || modeSel) + (room.status === 'playing' ? '・対戦中' : room.status === 'finished' ? '・終了' : '・待機中');

    var max = teamMax(room.mode);
    var counts = teamCounts(room);
    if ($('tl-a-count')) $('tl-a-count').textContent = counts.a + '/' + max;
    if ($('tl-b-count')) $('tl-b-count').textContent = counts.b + '/' + max;

    ['a', 'b'].forEach(function (t) {
      var host = $('tl-' + t + '-members');
      if (!host) return;
      var ps = (room.players) || {};
      var list = Object.keys(ps).map(function (k) { return { k: k, p: ps[k] }; })
        .filter(function (x) { return x.p && (x.p.team === 'b' ? 'b' : 'a') === t && !x.p.left; })
        .sort(function (x, y) { return (x.p.joinedAt || 0) - (y.p.joinedAt || 0); });
      if (!list.length) {
        host.innerHTML = '<p class="muted tiny">まだ誰もいません</p>';
        return;
      }
      host.innerHTML = list.map(function (x) {
        return '<div class="tl-member' + (x.k === myKey ? ' is-me' : '') + '">' +
          '<span class="tlm-avatar">' + Icon.html(x.p.icon, x.p.name) + '</span>' +
          '<span class="tlm-main"><b>' + esc(x.p.name || x.k) + '<span class="tlm-badges">' + UI.nameBadges(!!x.p.isDev, x.p.verifiedBadge, Store.isSchoolAdmin(x.p.user || x.k)) + '</span></b>' +
            '<small>@' + esc(x.p.user || x.k) + (room.host === x.k ? ' · ホスト' : '') + '</small>' +
            (x.p.title ? '<span class="tlm-title">' + Title.html(x.p.title, x.p.titleSong) + '</span>' : '') +
          '</span></div>';
      }).join('');
    });

    // 自分のチームのボタン状態
    var mine = myTeam();
    if ($('tl-join-a')) $('tl-join-a').disabled = (mine === 'a');
    if ($('tl-join-b')) $('tl-join-b').disabled = (mine === 'b');

    var startBtn = $('tl-start');
    if (startBtn) {
      startBtn.hidden = !isHost();
      var ok = counts.a >= 1 && counts.b >= 1 && (counts.a + counts.b) >= 2;
      startBtn.disabled = !ok || room.status !== 'lobby';
      startBtn.textContent = room.status === 'lobby' ? '⚔️ バトル開始（ホスト）' : '対戦中…';
    }
    if ($('tl-msg')) {
      $('tl-msg').textContent = isHost()
        ? (room.status === 'lobby' ? '両チームに1人以上そろうと開始できます（' + (counts.a + counts.b) + '人参加中）' : '')
        : 'ホスト（' + esc((room.players && room.players[room.host] && room.players[room.host].name) || 'ホスト') + '）の開始を待っています…';
    }
  }

  /** バトル中のチームボード */
  function renderBoard() {
    if (!room) return;
    var t = teamHp();
    var mine = myTeam();
    function paint(side) {
      var hp = side === 'a' ? t.a : t.b;
      var fill = $('tb-' + side + '-fill');
      var num = $('tb-' + side + '-num');
      if (fill) {
        fill.style.width = Math.max(0, Math.min(100, (hp / t.max) * 100)) + '%';
        fill.classList.toggle('low', hp / t.max <= 0.25);
      }
      if (num) num.textContent = Math.round(hp);
      var host = $('tb-' + side + '-members');
      if (!host) return;
      var ps = (room.players) || {};
      var list = Object.keys(ps).map(function (k) { return { k: k, p: ps[k] }; })
        .filter(function (x) { return x.p && (x.p.team === 'b' ? 'b' : 'a') === side; })
        .sort(function (x, y) { return (Number(y.p.dmg) || 0) - (Number(x.p.dmg) || 0); });
      host.innerHTML = list.map(function (x) {
        return '<span class="tbm' + (x.k === myKey ? ' is-me' : '') + '" title="' + esc(x.p.name || x.k) + '">' +
          '<span class="tbm-av">' + Icon.html(x.p.icon, x.p.name) + '</span>' +
          '<span class="tbm-name">' + esc((x.p.name || x.k).slice(0, 8)) + '</span>' +
          '<b class="tbm-dmg">' + Math.round(Number(x.p.dmg) || 0) + '</b></span>';
      }).join('');
      var sideBox = $('tb-' + side);
      if (sideBox) sideBox.classList.toggle('is-mine', mine === side);
    }
    paint('a');
    paint('b');
    var m = $('tb-mode');
    if (m) m.textContent = (room.mode || modeSel).replace('v', ' vs ') + ' · チーム戦';
  }

  /* ---------------- 初期化 ---------------- */
  function toast(msg) { if (global.UI && UI.toast) UI.toast(msg); }

  function init() {
    renderModeChips();
    setMode(modeSel);

    Array.prototype.forEach.call(document.querySelectorAll('[data-team-mode]'), function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-team-mode')); });
    });
    if ($('tl-create')) {
      $('tl-create').addEventListener('click', function () {
        create(modeSel).then(function (c) {
          toast('チームルームを作成しました：' + c);
        }).catch(function (e) { toast((e && e.message) || 'ルームを作成できませんでした'); });
      });
    }
    if ($('tl-join')) {
      $('tl-join').addEventListener('click', function () {
        join($('tl-code') ? $('tl-code').value : '').then(function () {
          toast('チームルームに入りました');
        }).catch(function (e) { toast((e && e.message) || '入室できませんでした'); });
      });
    }
    if ($('tl-code')) {
      $('tl-code').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); if ($('tl-join')) $('tl-join').click(); }
      });
    }
    if ($('tl-copy')) {
      $('tl-copy').addEventListener('click', function () {
        var t = room ? room.code : code;
        if (!t) return;
        try { navigator.clipboard.writeText(t); toast('コードをコピーしました'); }
        catch (e) { toast('コード: ' + t); }
      });
    }
    if ($('tl-join-a')) $('tl-join-a').addEventListener('click', function () { setTeam('a'); });
    if ($('tl-join-b')) $('tl-join-b').addEventListener('click', function () { setTeam('b'); });
    if ($('tl-leave')) $('tl-leave').addEventListener('click', function () { leave(); });
    if ($('tl-start')) {
      $('tl-start').addEventListener('click', function () {
        start().catch(function () { toast('開始できませんでした'); });
      });
    }
  }

  /** 対戦画面を出たとき（やめる / ホーム）に呼ばれる後片付け */
  function abort() {
    stopPoll();
    clearInterval(startTimer); startTimer = null;
    if (started && code && myKey) {
      http('/rooms/' + code + '/players/' + myKey, 'PATCH', { left: true, at: Date.now() }).catch(function () {});
    }
    document.body.classList.remove('mode-team');
  }

  global.Team = {
    init: init,
    create: create,
    join: join,
    leave: leave,
    setTeam: setTeam,
    setMode: setMode,
    start: start,
    refresh: refresh,
    publish: publish,
    isOver: isOver,
    resultForMe: resultForMe,
    reportResult: reportResult,
    renderBoard: renderBoard,
    summary: summary,
    abort: abort,
    teamHp: teamHp,
    myTeam: myTeam,
    get room() { return room; },
    get code() { return code; },
    get started() { return started; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
