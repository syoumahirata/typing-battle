/* =========================================================
   main.js — 起動・画面の配線・通信フロー
   ========================================================= */
(function (global) {
  'use strict';

  function $(id) { return document.getElementById(id); }

  var ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var COARSE = false;

  var battle = {
    role: null,
    code: null,
    room: null,
    link: null,
    opponent: null,
    helloSent: false,
    starting: false,
    kind: null
  };

  var busyJoin = false;

  function genCode() {
    var s = '';
    for (var i = 0; i < 5; i++) s += ALPHA.charAt(Math.floor(Math.random() * ALPHA.length));
    return s;
  }

  /* ================= boot ================= */
  var started = false;

  function boot() {
    Auth.init({
      onAuthed: function () {
        // セッションを保存済み。ユーザーごとのデータを読み直すためリロード
        location.reload();
      }
    });

    var sess = Store.sessionUser();
    if (sess && Store.open(sess)) {
      Auth.hide();
      startApp();
    } else {
      Auth.show('login');
    }
  }

  function startApp() {
    if (started) return;
    started = true;

    Store.load();
    Sfx.setMuted(!!Store.settings.muted);
    COARSE = !!(global.matchMedia && global.matchMedia('(pointer: coarse)').matches);

    UI.init();
    if (global.Team) Team.init();

    Game.hooks = {
      onEnd: onGameEnd,
      onOpponentLeft: function () { UI.toast('相手が退出しました'); },
      onRematchRequest: onRematchRequest
    };

    bindNavigation();
    bindBattleScreen();
    bindTeamLobby();
    bindRanking();
    bindKeys();
    bindQuitAndAgain();

    // ランキングの「自分」カードは開くたび更新
    UI.renderRanking();

    // ?addFriend=... で自動追加
    try { handleAddFriendParam(); } catch (e) {}

    var status = $('net-status');
    if (status) {
      status.textContent = Net.peerReady()
        ? 'P2P: オンライン（別端末OK）'
        : 'P2P: オフライン（同じブラウザの別タブのみ）';
    }

    // フレンドコードの「オンライン取得」窓口
    try { Net.servePresence(Store.profile.id, function () { return Store.selfCard(); }); } catch (e) {}

    UI.renderHeader();
    showWelcomeIfNew();
  }

  /* 新規登録直後だけ、「10,000コインプレゼント」と限定アイテムのルールを案内 */
  function showWelcomeIfNew() {
    var flag = null;
    try {
      flag = global.localStorage.getItem('typebattle.welcome.v3');
      if (flag) global.localStorage.removeItem('typebattle.welcome.v3');
    } catch (e) { return; }
    if (!flag) return;
    UI.modal({
      title: '🎉 ようこそ、TYPE BATTLE へ！',
      html: '<p class="small muted">新規登録ボーナスとして</p>' +
        '<div class="welcome-coins">🪙 +' + Store.signupCoins.toLocaleString() + '</div>' +
        '<p class="small muted" style="text-align:center">コインをプレゼントしました。</p>' +
        '<div class="welcome-note">🎮 <b>「好きな曲は〇〇」「生粋のミセスファン」と大森元貴・藤澤涼架・若井滉斗・野田洋次郎のアイコン</b>は、' +
        'ゲームをプレイして稼いだコイン専用です。プレゼントコインでは買えないので、練習や対戦でコツコツ稼ごう！</div>',
      actions: [
        { label: 'ショップを見る', cls: 'btn-primary', onClick: function () { UI.go('shop'); } },
        { label: 'あとで' }
      ]
    });
  }

  /* ================= navigation ================= */
  function bindNavigation() {
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-go]');
      if (!el) return;
      var to = el.getAttribute('data-go');
      if (to === 'battle') {
        UI.go('battle');
        return;
      }
      if (to === 'ranking') { UI.go('ranking'); return; }
      if (to === 'shop') { UI.go('shop'); return; }
      if (to === 'home') {
        if (Game.running) Game.stop(false);
        leaveBattle();
        UI.go('home');
        return;
      }
    });

    var soloCard = document.querySelector('.mode-card.c-solo');
    if (soloCard) {
      soloCard.addEventListener('click', function () {
        UI.modal({
          title: 'ひとりで練習',
          html: '<p>制限時間を選んでスタート。正解キー・コンボ・正確率でXPが決まります。</p>' +
                '<p style="margin-top:8px">ジャンル: <b>' + WORDS.get(Store.settings.genre).label + '</b>（ホームで変更できます）</p>',
          actions: [
            { label: '60秒でスタート', cls: 'btn-primary', onClick: function () { startSolo(60); } },
            { label: '30秒でスタート', onClick: function () { startSolo(30); } },
            { label: 'キャンセル' }
          ]
        });
      });
    }
  }

  function customWordsFor(genre) {
    return (genre === 'custom' && Store.settings.customWords && Store.settings.customWords.length)
      ? Store.settings.customWords.slice() : null;
  }

  function startSolo(duration) {
    Sfx.init();
    document.body.classList.add('mode-solo');
    document.body.classList.remove('mode-battle');
    UI.go('play');
    UI.countdown(function () {
      if (UI.screen !== 'play') return;
      Game.startSolo({ genre: Store.settings.genre, duration: duration, words: customWordsFor(Store.settings.genre) });
      focusCapture();
    });
  }

  /* ================= typing input ================= */
  function bindKeys() {
    var capture = $('capture');

    global.addEventListener('keydown', function (e) {
      if (!Game.running || UI.screen !== 'play') {
        if (e.key === 'Escape') UI.closeModal();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        Game.handleKey(' ');
        return;
      }
      if (e.key === 'Backspace') { e.preventDefault(); return; }
      if (e.key && e.key.length === 1) {
        e.preventDefault();
        Game.handleKey(e.key);
      }
    });

    if (capture) {
      capture.addEventListener('input', function () {
        var v = capture.value || '';
        capture.value = '';
        for (var i = 0; i < v.length; i++) Game.handleKey(v.charAt(i));
      });
      capture.addEventListener('keydown', function (e) {
        if (e.key === ' ') e.preventDefault();
      });
    }

    var stage = $('typing-stage');
    if (stage) {
      stage.addEventListener('click', function () {
        if (Game.running) focusCapture();
      });
    }
  }

  function focusCapture() {
    var capture = $('capture');
    if (!capture) return;
    if (COARSE) {
      try { capture.focus({ preventScroll: true }); } catch (e) { capture.focus(); }
    }
  }

  /* ================= battle screen ================= */
  function bindBattleScreen() {
    $('btn-create-room').addEventListener('click', createRoom);
    $('btn-cancel-host').addEventListener('click', function () {
      leaveBattle();
      resetHostUI();
    });

    $('join-form').addEventListener('submit', function (e) {
      e.preventDefault();
      joinRoom($('join-code').value);
    });

    var input = $('join-code');
    input.addEventListener('input', function () {
      input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    });

    var copy = $('btn-copy-code');
    if (copy) {
      copy.addEventListener('click', function () {
        if (battle.code) UI.copy(battle.code, 'ルームコードをコピーしました');
      });
    }
  }

  function resetHostUI() {
    if ($('room-code-box')) $('room-code-box').hidden = true;
    if ($('host-wait')) $('host-wait').hidden = true;
    if ($('btn-cancel-host')) $('btn-cancel-host').hidden = true;
    if ($('btn-create-room')) $('btn-create-room').disabled = false;
    if ($('room-code')) $('room-code').textContent = '-----';
  }

  function createRoom() {
    leaveBattle();
    Sfx.init();

    var code = genCode();
    battle.role = 'host';
    battle.code = code;

    if ($('room-code')) $('room-code').textContent = code;
    if ($('room-code-box')) $('room-code-box').hidden = false;
    if ($('host-wait')) $('host-wait').hidden = false;
    if ($('host-wait-text')) $('host-wait-text').textContent = '相手を待っています… コードを伝えてね';
    if ($('btn-cancel-host')) $('btn-cancel-host').hidden = false;
    if ($('btn-create-room')) $('btn-create-room').disabled = true;

    battle.room = Net.hostRoom(code, {
      onlink: function (link, kind) {
        adoptLink(link, kind, 'host');
      },
      onclose: function () {
        if (Game.running) {
          UI.toast('相手との接続が切れました');
          Game.finish('win');
        }
      },
      onerror: function (err) {
        if (err && err.type === 'unavailable-id') {
          UI.toast('コードが使われていました。もう一度お試しください');
        }
      }
    });
  }

  function joinRoom(raw) {
    var code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 5) {
      UI.toast('5文字のルームコードを入力してください');
      return;
    }
    if (busyJoin) return;
    busyJoin = true;
    leaveBattle();
    Sfx.init();

    battle.role = 'guest';
    battle.code = code;
    if ($('guest-wait')) $('guest-wait').hidden = false;
    if ($('guest-wait-text')) $('guest-wait-text').textContent = code + ' のルームを探しています…';
    if ($('btn-join')) $('btn-join').disabled = true;

    Net.joinRoom(code, 10000).then(function (res) {
      busyJoin = false;
      if ($('btn-join')) $('btn-join').disabled = false;
      if ($('guest-wait')) $('guest-wait').hidden = true;
      adoptLink(res.link, res.kind, 'guest');
    }).catch(function (err) {
      busyJoin = false;
      if ($('btn-join')) $('btn-join').disabled = false;
      if ($('guest-wait')) $('guest-wait').hidden = true;
      UI.toast(err && err.message ? err.message : 'ルームに入れませんでした');
    });
  }

  function adoptLink(link, kind, role) {
    battle.link = link;
    battle.kind = kind;
    battle.helloSent = false;
    battle.starting = false;

    link.onmessage = onBattleMessage;
    link.onclose = function () {
      battle.link = null;
      if (Game.running) {
        UI.toast('相手との接続が切れました');
        Game.finish('win');
      }
    };

    if ($('host-wait-text') && role === 'host') $('host-wait-text').textContent = '相手と接続しました。まもなく開始…';
    if ($('guest-wait')) $('guest-wait').hidden = true;

    Sfx.play('join');
    sendHello();
  }

  function sendHello() {
    if (!battle.link) return;
    battle.helloSent = true;
    var p = Store.profile;
    var gs = Store.gearStats();
    var maxHp = 400 + gs.hpBonus;
    battle.link.send({
      t: 'hello',
      name: p.name,
      user: Store.accountName(),
      level: Store.levelInfo(p.xp).level,
      xp: p.xp,
      dev: Store.isFounder(Store.currentUser),
      school: Store.isSchoolAdmin(Store.currentUser),
      verified: Store.myBadge(),
      icon: Store.equippedIcon(),
      title: Store.equippedTitle(),
      titleSong: Store.favoriteSong(),
      maxHp: maxHp,
      gearText: gs.weapon.icon + ' 攻撃 ' + gs.atkMul.toFixed(2) + '× ・ ' + gs.armor.icon + ' HP ' + maxHp +
                (gs.reduce ? ' / 軽減 ' + Math.round(gs.reduce * 100) + '%' : ''),
      card: Store.selfCard()
    });
  }

  function onBattleMessage(m) {
    if (!m || !m.t) return;

    if (m.t === 'hello') {
      battle.opponent = {
        name: m.name || 'RIVAL',
        user: String(m.user || ''),
        level: m.level || 1,
        xp: m.xp || 0,
        dev: !!m.dev,
        school: !!m.school,
        verified: String(m.verified || ''),
        icon: Icon.find(m.icon) ? m.icon : Icon.DEFAULT,
        title: Title.find(m.title) ? m.title : '',
        titleSong: String(m.titleSong || '').slice(0, 24),
        maxHp: Number(m.maxHp) || 400,
        gearText: m.gearText || '',
        card: m.card || null
      };
      if (!battle.helloSent) sendHello();
      if (battle.role === 'host' && !battle.starting) {
        battle.starting = true;
        var seed = Math.floor(Math.random() * 1e9);
        var genre = Store.settings.genre;
        var words = customWordsFor(genre);
        battle.link.send({ t: 'start', seed: seed, genre: genre, words: words });
        beginBattle({ role: 'host', seed: seed, genre: genre, words: words });
      }
      return;
    }

    if (m.t === 'start') {
      if (battle.starting) return;
      battle.starting = true;
      beginBattle({ role: 'guest', seed: m.seed, genre: m.genre || Store.settings.genre, words: m.words || null });
      return;
    }

    if (m.t === 'rematch') {
      if (Game.running) return;
      battle.starting = true;
      UI.toast('再戦が始まります！');
      beginBattle({ role: 'guest', seed: m.seed, genre: m.genre || Store.settings.genre, words: m.words || null });
      return;
    }

    Game.receive(m);
  }

  function beginBattle(opts) {
    if (!battle.link) { UI.toast('接続がありません'); return; }
    document.body.classList.add('mode-battle');
    document.body.classList.remove('mode-solo');
    UI.go('play');
    UI.countdown(function () {
      if (UI.screen !== 'play') return;
      Game.startBattle({
        role: opts.role,
        link: battle.link,
        opponent: battle.opponent,
        seed: opts.seed,
        genre: opts.genre,
        words: opts.words || null
      });
      focusCapture();
    });
  }

  function leaveBattle() {
    if (battle.link) {
      try { battle.link.close(); } catch (e) {}
      battle.link = null;
    }
    if (battle.room) {
      try { battle.room.close(); } catch (e) {}
      battle.room = null;
    }
    battle.role = null;
    battle.code = null;
    battle.opponent = null;
    battle.helloSent = false;
    battle.starting = false;
    busyJoin = false;
  }

  /* ================= result flow ================= */
  function renderTeamSummary(ts, result) {
    function esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
      });
    }
    function rows(team) {
      var list = (ts.teams && ts.teams[team]) || [];
      return list.slice().sort(function (a, b) { return b.dmg - a.dmg; }).map(function (m) {
        return '<span class="trm' + (m.me ? ' is-me' : '') + '">' +
          '<span class="trm-av">' + Icon.html(m.icon, m.name) + '</span>' +
          '<span class="trm-name">' + esc((m.name || m.user).slice(0, 8)) + (m.me ? '（あなた）' : '') + '</span>' +
          '<b class="trm-dmg">' + m.dmg + '</b></span>';
      }).join('');
    }
    var win = result === 'win';
    return '<div class="tr-head ' + (win ? 'is-win' : result === 'lose' ? 'is-lose' : 'is-draw') + '">' +
        (win ? '🏆 チームの勝利！' : result === 'lose' ? '💧 チームの敗北…' : '🤝 引き分け') +
        ' <small>' + esc((ts.mode || '2v2').replace('v', ' vs ')) + '・' + (ts.myTeam === 'a' ? '赤チーム' : '青チーム') + '</small></div>' +
      '<div class="tr-teams">' +
        '<div class="tr-team a"><div class="tr-th">🔴 TEAM A <span>' + ts.a + ' HP</span></div>' + rows('a') + '</div>' +
        '<div class="tr-team b"><div class="tr-th">🔵 TEAM B <span>' + ts.b + ' HP</span></div>' + rows('b') + '</div>' +
      '</div>';
  }

  function onGameEnd(payload) {
    // リアルタイム対戦1戦ごとに有料装備を1回消耗
    var broken = (payload.mode === 'battle' || payload.mode === 'team') ? Store.useBattleGear() : [];
    var brokenBox = $('result-broken');
    if (brokenBox) {
      if (broken.length) {
        brokenBox.hidden = false;
        brokenBox.innerHTML = '💥 装備が壊れました：' +
          broken.map(function (b) { return b.item.icon + ' ' + b.item.name; }).join('、') +
          '<br><small>そのスロットは初期装備に戻りました。ショップで買い直せます。</small>';
      } else {
        brokenBox.hidden = true;
        brokenBox.innerHTML = '';
      }
    }

    // チーム戦の結果まとめ
    var teamBox = $('result-team');
    if (teamBox) {
      var ts = payload.teamSummary;
      if (payload.mode === 'team' && ts) {
        teamBox.hidden = false;
        teamBox.innerHTML = renderTeamSummary(ts, payload.result);
      } else {
        teamBox.hidden = true;
        teamBox.innerHTML = '';
      }
    }

    var after = Store.addXp(payload.xp);
    Store.addCoins(payload.coins || 0);
    Store.recordRun({
      wpm: payload.wpm,
      score: payload.score,
      maxCombo: payload.maxCombo,
      keys: payload.keys,
      result: payload.result
    });

    // 📋 ミッションの進捗（練習・対戦の終了ごと）
    Store.trackMissions({
      play: 1,
      win: payload.result === 'win' ? 1 : 0,
      acc95: (payload.acc || 0) >= 95 ? 1 : 0,
      xp: payload.xp || 0
    });
    UI.refreshBadges();
    UI.renderHeader();

    // フレンド追加ボタン（対戦相手のカードがあれば）
    var actions = $('result-actions');
    var oldBtn = $('btn-add-rival');
    if (oldBtn) oldBtn.remove();
    if (payload.mode === 'battle' && battle.opponent && battle.opponent.card && actions) {
      var card = battle.opponent.card;
      if (!Store.getFriend(card.id)) {
        var b = document.createElement('button');
        b.id = 'btn-add-rival';
        b.className = 'btn btn-ghost';
        b.textContent = '相手をフレンドに追加';
        b.addEventListener('click', function () {
          var r = Store.addFriend({ id: card.id, name: card.name, xp: card.xp, wpm: card.wpm, icon: card.icon, title: card.title, titleSong: card.titleSong, source: 'battle' });
          UI.toast(r.ok ? 'フレンドに追加しました' : r.reason);
          UI.renderRanking();
          b.remove();
        });
        actions.appendChild(b);
      }
    }

    UI.showResult(payload, after);

    if (after.leveled) {
      Sfx.play('levelup');
    } else if (payload.mode === 'battle' && payload.result === 'lose') {
      Sfx.play('lose');
    } else {
      Sfx.play('win');
    }
  }

  function onRematchRequest(m) {
    if (Game.running) return;
    battle.starting = true;
    UI.toast('相手が再戦を希望しています');
    beginBattle({ role: 'guest', seed: m.seed, genre: m.genre || Store.settings.genre, words: m.words || null });
  }

  /* ---------- 対戦モード切替（1vs1 / 2vs2 / 3vs3） ---------- */
  function setBattleMode(m) {
    var mode = (m === '2v2' || m === '3v3') ? m : '1v1';
    Array.prototype.forEach.call(document.querySelectorAll('[data-battle-mode]'), function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-battle-mode') === mode);
    });
    var team = mode !== '1v1';
    var lobby = $('team-lobby');
    if (lobby) lobby.hidden = !team;
    Array.prototype.forEach.call(document.querySelectorAll('#screen-battle .connect-grid, #screen-battle .net-note'), function (el) {
      el.hidden = team;
    });
    if (team) {
      if (global.Team) Team.setMode(mode);
      var d = $('tl-desc');
      if (d) {
        d.textContent = mode === '3v3'
          ? '3vs3 は 赤/青 各3人まで（最大6人）。ホストが開始すると全員同時にスタートします。'
          : '2vs2 は 赤/青 各2人まで（最大4人）。ホストが開始すると全員同時にスタートします。';
      }
    }
    bindBattleScreen._mode = mode;
  }

  function bindTeamLobby() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-battle-mode]'), function (b) {
      b.addEventListener('click', function () { setBattleMode(b.getAttribute('data-battle-mode')); });
    });
  }

  function bindQuitAndAgain() {
    var quit = $('btn-quit');
    if (quit) {
      quit.addEventListener('click', function () {
        UI.modal({
          title: 'プレイをやめますか？',
          html: '<p>このプレイのスコアは保存されません。</p>',
          actions: [
            { label: 'やめる', cls: 'btn-primary', onClick: function () {
              if (Game.mode === 'team' && global.Team) Team.abort();
              Game.stop(false);
              UI.go('home');
            } },
            { label: 'つづける' }
          ]
        });
      });
    }

    var again = $('btn-again');
    if (again) {
      again.addEventListener('click', function () {
        if (Game.mode === 'team') {
          var wasMode = (global.Team && Team.room && Team.room.mode) || '2v2';
          if (global.Team) Team.leave(true);
          setBattleMode(wasMode);
          UI.go('battle');
          return;
        }
        if (Game.mode === 'battle') {
          if (!battle.link || !battle.link.alive) {
            UI.toast('相手との接続が切れています');
            UI.go('home');
            return;
          }
          var seed = Math.floor(Math.random() * 1e9);
          var genre = Store.settings.genre;
          var words = customWordsFor(genre);
          battle.link.send({ t: 'rematch', seed: seed, genre: genre, words: words });
          battle.starting = true;
          UI.go('play');
          UI.countdown(function () {
            if (UI.screen !== 'play') return;
            Game.startBattle({
              role: 'host',
              link: battle.link,
              opponent: battle.opponent,
              seed: seed,
              genre: genre,
              words: words
            });
            focusCapture();
          });
        } else {
          startSolo(60);
        }
      });
    }

    var rankBtn = $('btn-to-ranking');
    if (rankBtn) rankBtn.addEventListener('click', function () { UI.go('ranking'); });
  }

  /* ================= ranking / friends ================= */
  function bindRanking() {
    bindFriendForm('add-friend-form', 'friend-input', 'add-friend-msg');
    bindFriendForm('home-add-form', 'home-friend-input', 'home-add-msg');

    var copyHome = $('btn-home-copy-code');
    if (copyHome) {
      copyHome.addEventListener('click', function () {
        UI.copy(Store.profile.id, 'フレンドコードをコピーしました');
      });
    }

    ['btn-home-qr', 'btn-rank-qr'].forEach(function (id) {
      var b = $(id);
      if (b) b.addEventListener('click', showMyQR);
    });
    ['btn-home-scan', 'btn-rank-scan'].forEach(function (id) {
      var b = $(id);
      if (b) b.addEventListener('click', scanQR);
    });

    var refresh = $('btn-rank-refresh');
    if (refresh) {
      refresh.addEventListener('click', function () {
        UI.toast('クラウドから更新中…');
        Store.refreshRanking().then(function () {
          UI.renderRanking();
          UI.toast(Store.cloudOnline ? '最新のランキングに更新しました' : 'クラウドに接続できません（この端末のデータを表示）');
        });
      });
    }
  }

  function showMyQR() {
    var card = Store.encodeCard(Store.selfCard());
    var url = location.origin + location.pathname + '?addFriend=' + encodeURIComponent(card);
    UI.qrModal(url, Store.profile.id);
  }

  function scanQR() {
    UI.scanQR(function (text) {
      var m = String(text).match(/[?&]addFriend=([^&]+)/);
      var v = m ? decodeURIComponent(m[1]) : String(text).trim();
      handleAddFriend(v, $('home-add-msg'), 'home-friend-input', true);
    });
  }

  /* URLの ?addFriend=... で自動追加 */
  function handleAddFriendParam() {
    var v = '';
    try { v = new URLSearchParams(location.search).get('addFriend') || ''; } catch (e) { return; }
    if (!v) return;

    try {
      var u = new URL(location.href);
      u.searchParams.delete('addFriend');
      history.replaceState({}, '', u.pathname + (u.search || '') + u.hash);
    } catch (e) {}

    handleAddFriend(v, null, null, true);
  }

  function bindFriendForm(formId, inputId, msgId) {
    var form = $(formId);
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $(inputId);
      handleAddFriend(input ? input.value : '', $(msgId), inputId);
    });
  }

  function handleAddFriend(raw, msg, inputId, quiet) {
    var s = String(raw || '').trim();
    if (!s) return;

    function say(txt) {
      if (msg) msg.textContent = txt;
      if (quiet) UI.toast(txt);
    }
    function done(r) {
      if (!r) return;
      if (!r.ok) { say(r.reason || '追加できませんでした'); return; }
      var input = inputId ? $(inputId) : null;
      if (input) input.value = '';
      UI.renderRanking();
      Sfx.play('join');
      say(r.updated ? 'フレンド情報を更新しました ✓' : 'フレンドに追加しました ✓');
    }

    var card = Store.decodeCard(s);

    /* 8文字のフレンドコード */
    if (card && (card.xp === null || card.xp === undefined)) {
      say('フレンドコードを検索しています…');
      Store.addFriendByCode(card.id).then(function (r) {
        done(r);
      }).catch(function () {
        Net.fetchCard(card.id, 7000).then(function (c) {
          done(Store.addFriend(c));
        }).catch(function (err) {
          say((err && err.message ? err.message : 'コードが見つかりませんでした') +
            '。「スコアカードをコピー」の文字列かユーザー名でも追加できます。');
        });
      });
      return;
    }

    /* スコアカード(TB1:...) */
    if (card) {
      done(Store.addFriend(card));
      if (card.user) {
        Store.refreshRanking().then(function () { UI.renderRanking(); });
      }
      return;
    }

    /* ユーザー名（クラウド → この端末） */
    say('ユーザー名を検索しています…');
    Store.addFriendByName(s).then(function (r) {
      done(r);
    }).catch(function (err) {
      var local = Store.userCardFor(s);
      if (local) { done(Store.addFriend(local)); return; }
      say((err && err.message) ? err.message : 'そのユーザーは見つかりませんでした');
    });
  }
  /* ================= go ================= */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
