/* =========================================================
   ui.js — 画面切り替え・ランキング・モーダル・演出
   ========================================================= */
(function (global) {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  var SCREENS = ['home', 'battle', 'play', 'result', 'ranking'];
  var current = 'home';

  var UI = {
    onResultAgain: null,

    init: function () {
      this.renderHeader();
      this.renderGenres();
      this.renderRanking();
      this.bindStatic();
    },

    /* ---------- navigation ---------- */
    go: function (name) {
      if (SCREENS.indexOf(name) < 0) name = 'home';
      current = name;
      var els = document.querySelectorAll('.screen');
      for (var i = 0; i < els.length; i++) {
        els[i].classList.toggle('is-active', els[i].id === 'screen-' + name);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (name === 'ranking') this.renderRanking();
      if (name === 'home') this.renderHeader();
    },
    get screen() { return current; },

    /* ---------- header ---------- */
    renderHeader: function () {
      var p = Store.profile;
      var lv = Store.levelInfo(p.xp);
      var acc = Store.accountName() || Store.currentUser || '';
      if ($('me-name')) $('me-name').textContent = p.name;
      if ($('me-user')) $('me-user').textContent = '@' + acc;
      if ($('me-lv')) $('me-lv').textContent = 'Lv.' + lv.level;
      if ($('me-xp')) $('me-xp').textContent = p.xp.toLocaleString() + ' XP';
      if ($('home-code')) $('home-code').textContent = p.id;
      if ($('me-avatar')) $('me-avatar').textContent = (p.name || 'ゲ').charAt(0);

      var meChip = $('btn-me');
      if (meChip) meChip.title = 'ログイン中: @' + acc;

      if ($('battle-me')) $('battle-me').textContent = 'あなた: ' + p.name + '（@' + acc + '）';

      if ($('hero-lv')) {
        $('hero-lv').textContent = 'Lv.' + lv.level;
        $('hero-lv').classList.toggle('is-max', !!lv.max);
      }

      var isDev = Store.isFounder(Store.currentUser);
      ['hdr-dev', 'hero-dev'].forEach(function (id) {
        var el = $(id);
        if (el) el.hidden = !isDev;
      });

      var soundBtn = $('btn-sound');
      if (soundBtn) {
        var muted = Store.settings.muted;
        soundBtn.textContent = muted ? '🔇' : '🔊';
        soundBtn.classList.toggle('is-off', muted);
      }
    },

    /* ---------- genres ---------- */
    renderGenres: function () {
      var host = $('genre-chips');
      if (!host) return;
      var cur = Store.settings.genre;
      host.innerHTML = '';
      WORDS.GENRES.forEach(function (g) {
        var b = document.createElement('button');
        b.className = 'chip' + (g.id === cur ? ' is-on' : '');
        b.innerHTML = g.icon + ' ' + esc(g.label);
        b.title = g.desc + '（' + g.words.length + '問）';
        b.setAttribute('data-genre', g.id);
        b.addEventListener('click', function () {
          Store.settings.genre = g.id;
          Store.save();
          UI.renderGenres();
          UI.toast(g.label + ' に切り替えました（' + g.words.length + '問）');
          Sfx.play('join');
        });
        host.appendChild(b);
      });
    },

    /* ---------- ranking ---------- */
    renderRanking: function () {
      var p = Store.profile;
      var lv = Store.levelInfo(p.xp);

      if ($('my-name-input')) $('my-name-input').value = p.name;
      if ($('rank-user')) $('rank-user').textContent = '@' + (Store.accountName() || Store.currentUser || '');
      if ($('rank-avatar')) $('rank-avatar').textContent = (p.name || 'ゲ').charAt(0);
      if ($('rank-lv')) $('rank-lv').textContent = 'Lv.' + lv.level;
      if ($('rank-xp')) $('rank-xp').textContent = p.xp.toLocaleString() + ' XP';
      if ($('rank-best')) $('rank-best').textContent = 'BEST ' + (p.bestWpm || 0) + ' WPM';
      if ($('rank-founder')) $('rank-founder').hidden = !Store.isFounder(Store.currentUser);
      if ($('rank-lvbar')) $('rank-lvbar').style.width = Math.round(lv.ratio * 100) + '%';
      if ($('my-friend-code')) $('my-friend-code').textContent = p.id;

      var rows = [{ me: true, id: p.id, name: p.name, xp: p.xp, level: lv.level, wpm: p.bestWpm }];
      Store.friends.forEach(function (f) {
        rows.push({ me: false, id: f.id, name: f.name, xp: f.xp, level: f.level || Store.levelInfo(f.xp).level, wpm: f.wpm || 0, updated: f.updated });
      });
      rows.sort(function (a, b) { return b.xp - a.xp; });

      var host = $('rank-list');
      if (!host) return;
      host.innerHTML = '';
      rows.forEach(function (r, i) {
        var row = document.createElement('div');
        row.className = 'rank-row' + (r.me ? ' is-me' : '');
        var medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1) + '';
        row.innerHTML =
          '<span class="rk-pos">' + medal + '</span>' +
          '<span class="rk-avatar">' + esc((r.name || '？').charAt(0)) + '</span>' +
          '<span class="rk-main"><span class="rk-name">' + esc(r.name) +
          (r.me ? ' <small style="color:var(--violet-2)">YOU</small>' : '') +
          (r.me && Store.isFounder(Store.currentUser) ? ' <span class="dev-badge"><span>👑</span><span class="dev-text">デベロッパ</span></span>' : '') +
          '</span>' +
          '<span class="rk-meta">Lv.' + r.level + ' · ' + (r.me ? '@' + esc(Store.accountName() || r.id) : esc(r.id)) + (r.wpm ? ' · BEST ' + r.wpm + ' WPM' : '') + '</span></span>' +
          '<span class="rk-xp">' + Number(r.xp).toLocaleString() + ' XP</span>';
        if (!r.me) {
          var del = document.createElement('button');
          del.className = 'rk-del';
          del.textContent = '削除';
          del.addEventListener('click', function () {
            Store.removeFriend(r.id);
            UI.renderRanking();
            UI.toast('フレンドを削除しました');
          });
          row.appendChild(del);
        }
        host.appendChild(row);
      });

      if ($('rank-count')) $('rank-count').textContent = rows.length + '人';
    },

    /* ---------- result ---------- */
    showResult: function (payload, afterLevel) {
      var battle = payload.mode === 'battle';
      var title = battle
        ? (payload.result === 'win' ? 'WIN！' : payload.result === 'lose' ? 'LOSE…' : 'DRAW')
        : 'TIME UP！';
      if ($('result-kicker')) $('result-kicker').textContent = battle ? 'BATTLE RESULT' : 'TRAINING RESULT';
      if ($('result-title')) $('result-title').textContent = title;
      if ($('result-sub')) {
        $('result-sub').textContent = battle
          ? (payload.opponent && payload.opponent.name ? payload.opponent.name + ' との対戦' : '') + (payload.sudden ? '（サドンデス）' : '')
          : (payload.duration || 60) + '秒トレーニング';
      }
      if ($('result-xp')) $('result-xp').textContent = '+' + payload.xp.toLocaleString();
      if ($('r-score')) $('r-score').textContent = payload.score.toLocaleString();
      if ($('r-wpm')) $('r-wpm').textContent = Math.round(payload.wpm);
      if ($('r-acc')) $('r-acc').textContent = payload.acc.toFixed(1) + '%';
      if ($('r-combo')) $('r-combo').textContent = payload.maxCombo;
      if ($('r-keys')) $('r-keys').textContent = payload.keys;
      if ($('r-miss')) $('r-miss').textContent = payload.miss;

      var lv = Store.levelInfo(Store.profile.xp);
      if ($('level-line')) {
        $('level-line').textContent = lv.max
          ? 'Lv.' + lv.level + '（MAX LEVEL）'
          : 'Lv.' + lv.level + '　あと ' + lv.remaining.toLocaleString() + ' XP で Lv.' + (lv.level + 1);
      }
      if ($('result-levelup')) $('result-levelup').hidden = !(afterLevel && afterLevel.leveled);

      this.go('result');
    },

    /* ---------- countdown ---------- */
    countdown: function (done) {
      var box = $('countdown');
      var num = $('cd-num');
      var text = $('cd-text');
      if (!box) { done(); return; }
      if (this._cdActive) return;
      this._cdActive = true;
      var self = this;
      box.hidden = false;
      var n = 3;
      function step() {
        if (n > 0) {
          num.textContent = String(n);
          num.style.animation = 'none';
          void num.offsetWidth;
          num.style.animation = '';
          if (text) text.textContent = 'READY?';
          Sfx.play('count');
          n -= 1;
          setTimeout(step, 700);
        } else {
          num.textContent = 'GO!';
          num.style.animation = 'none';
          void num.offsetWidth;
          num.style.animation = '';
          if (text) text.textContent = 'START';
          Sfx.play('go');
          setTimeout(function () { box.hidden = true; self._cdActive = false; done(); }, 520);
        }
      }
      step();
    },

    /* ---------- QR ---------- */
  qrModal: function (url, code) {
    var ok = typeof global.qrcode === 'function';
    var html = '<p class="muted small">友達にこのQRコードを読み取ってもらうと、フレンド追加画面が開きます。</p>' +
      '<div class="qr-wrap" id="qr-wrap">' + (ok ? '<canvas id="qr-canvas" class="qr-canvas"></canvas>' : '<p>QRコードを生成できませんでした</p>') + '</div>' +
      '<p class="qr-code-text">' + esc(code) + '</p>';

    this.modal({
      title: '友達追加QRコード',
      html: html,
      actions: [
        { label: 'URLをコピー', onClick: function () { UI.copy(url, '追加用URLをコピーしました'); } },
        { label: 'とじる', cls: 'btn-primary' }
      ]
    });

    if (!ok) return;
    var canvas = $('qr-canvas');
    if (!canvas) return;
    try {
      var qr = global.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      var n = qr.getModuleCount();
      var cell = Math.max(3, Math.floor(620 / n));
      var size = n * cell;
      canvas.width = size;
      canvas.height = size;
      canvas.style.width = '100%';
      canvas.style.maxWidth = '260px';
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#0b0a1a';
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          if (qr.isDark(r, c)) ctx.fillRect(c * cell, r * cell, cell, cell);
        }
      }
    } catch (e) {
      canvas.parentNode.innerHTML = '<p class="muted small">QRコードを生成できませんでした</p>';
    }
  },

  /* ---------- modal / toast ---------- */
    modal: function (opts) {
      var box = $('modal');
      var title = $('modal-title');
      var body = $('modal-body');
      var actions = $('modal-actions');
      if (!box) return;
      title.textContent = opts.title || '';
      body.innerHTML = opts.html || '';
      actions.innerHTML = '';
      (opts.actions || [{ label: 'とじる' }]).forEach(function (a) {
        var b = document.createElement('button');
        b.className = 'btn ' + (a.cls || 'btn-ghost');
        b.textContent = a.label;
        b.addEventListener('click', function () {
          box.hidden = true;
          if (a.onClick) a.onClick();
        });
        actions.appendChild(b);
      });
      box.hidden = false;
    },

    closeModal: function () { var b = $('modal'); if (b) b.hidden = true; },

    toast: function (msg) {
      var t = $('toast');
      if (!t) return;
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(this._toastT);
      this._toastT = setTimeout(function () { t.classList.remove('show'); }, 2400);
    },

    copy: function (text, okMsg) {
      var done = function () { UI.toast(okMsg || 'コピーしました'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { UI._fallbackCopy(text, done); });
      } else {
        UI._fallbackCopy(text, done);
      }
    },

    _fallbackCopy: function (text, done) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        done();
      } catch (e) {
        UI.modal({ title: 'コピーできませんでした', html: '<p>下の文字を選んでコピーしてください。</p><p style="word-break:break-all;font-family:var(--mono)">' + esc(text) + '</p>' });
      }
    },

    /* ---------- small bindings ---------- */
    bindStatic: function () {
      var self = this;
      var sound = $('btn-sound');
      if (sound) {
        sound.addEventListener('click', function () {
          var muted = !Store.settings.muted;
          Store.settings.muted = muted;
          Store.save();
          Sfx.setMuted(muted);
          self.renderHeader();
          if (!muted) Sfx.play('join');
        });
      }

      var meBtn = $('btn-me');
      if (meBtn) {
        meBtn.addEventListener('click', function () {
          var p = Store.profile;
          var lv = Store.levelInfo(p.xp);
          self.modal({
            title: 'プロフィール',
            html: '<p style="font-size:11px;color:var(--ink-mute);font-family:var(--mono)">@' + esc(Store.currentUser || '') + '</p>' +
                  '<label class="field" style="margin-top:10px"><span>ニックネーム（表示名）</span>' +
                  '<input id="profile-nick" maxlength="12" value="' + esc(p.name) + '"></label>' +
                  '<p class="muted small" style="margin-top:6px">Lv.' + lv.level + ' · ' + p.xp.toLocaleString() + ' XP · BEST ' + p.bestWpm + ' WPM</p>' +
                  '<p class="muted tiny">プレイ ' + p.plays + '回 · 勝ち ' + p.wins + ' / 負け ' + p.losses + '</p>' +
                  '<p class="muted tiny" style="margin-top:10px;font-family:var(--mono)">フレンドコード: ' + esc(p.id) + '</p>',
            actions: [
              {
                label: '保存', cls: 'btn-primary', onClick: function () {
                  var v = $('profile-nick') ? $('profile-nick').value : '';
                  Store.setName(v);
                  self.renderHeader();
                  self.renderRanking();
                  self.toast('ニックネームを保存しました');
                }
              },
              { label: 'ランキングへ', onClick: function () { self.go('ranking'); } },
              { label: 'とじる' }
            ]
          });
        });
      }

      var saveName = $('btn-save-name');
      if (saveName) {
        saveName.addEventListener('click', function () {
          var v = $('my-name-input').value;
          Store.setName(v);
          self.renderHeader();
          self.renderRanking();
          self.toast('なまえを保存しました');
        });
      }

      var nameInput = $('my-name-input');
      if (nameInput) {
        nameInput.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); saveName.click(); }
        });
      }

      var copyFc = $('btn-copy-fc');
      if (copyFc) {
        copyFc.addEventListener('click', function () {
          self.copy(Store.profile.id, 'フレンドコードをコピーしました');
        });
      }

      var shareBtn = $('btn-share-card');
      if (shareBtn) {
        shareBtn.addEventListener('click', function () {
          var code = Store.encodeCard(Store.selfCard());
          self.copy(code, 'スコアカードをコピーしました。友達に送ってね');
        });
      }
    }
  };

  global.UI = UI;
})(typeof window !== 'undefined' ? window : globalThis);
