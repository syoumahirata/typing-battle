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

  var SCREENS = ['home', 'battle', 'play', 'result', 'ranking', 'shop'];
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
      if (name === 'shop') this.renderShop();
      if (name === 'home') this.renderHeader();

      if (name === 'ranking') {
        Store.refreshRanking().then(function () { UI.renderRanking(); });
        if (this._poll) clearInterval(this._poll);
        this._poll = setInterval(function () {
          if (UI.screen !== 'ranking') { clearInterval(UI._poll); UI._poll = null; return; }
          Store.refreshRanking().then(function () { UI.renderRanking(); });
        }, 20000);
      } else if (this._poll) {
        clearInterval(this._poll);
        this._poll = null;
      }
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
      if ($('me-coins')) {
        var b = $('me-coins').querySelector('b');
        if (b) b.textContent = (p.coins || 0).toLocaleString();
        $('me-coins').title = 'コイン（うちプレイ獲得 ' + Store.earnedCoins().toLocaleString() + ' 🪙）';
      }
      if ($('me-avatar')) $('me-avatar').innerHTML = Icon.html(Store.equippedIcon(), p.name);
      var titleHTML = Title.html(Store.equippedTitle(), Store.favoriteSong());
      if ($('me-title')) $('me-title').innerHTML = titleHTML;
      if ($('hero-title')) $('hero-title').innerHTML = titleHTML;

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
      var customTheme = Store.settings.customTheme || '';
      var customWords = Store.settings.customWords || [];
      host.innerHTML = '';
      WORDS.GENRES.forEach(function (g) {
        var b = document.createElement('button');
        b.className = 'chip' + (g.id === cur ? ' is-on' : '');
        var label = g.label;
        if (g.id === 'custom' && customTheme) label = customTheme;
        b.innerHTML = g.icon + ' ' + esc(label);
        if (g.id === 'custom') {
          b.title = 'テーマや単語からお題を作る' + (customWords.length ? '（' + customWords.length + '問セット済み）' : '');
        } else {
          b.title = g.desc + '（' + g.words.length + '問）';
        }
        b.setAttribute('data-genre', g.id);
        b.addEventListener('click', function () {
          if (g.id === 'custom') { UI.askCustomTheme(); return; }
          Store.settings.genre = g.id;
          Store.save();
          UI.renderGenres();
          UI.toast(g.label + ' に切り替えました（' + g.words.length + '問）');
          Sfx.play('join');
        });
        host.appendChild(b);
      });

      if ($('genre-note')) {
        $('genre-note').textContent = (cur === 'custom' && customTheme)
          ? '✏️「' + customTheme + '」のお題 ' + customWords.length + '語（対戦・練習の両方に反映）'
          : '対戦・練習の両方に反映されます';
      }
    },

    askCustomTheme: function (prefill, errMsg) {
      UI.modal({
        title: '✏️ じぶんで指定',
        html: '<p class="muted small">テーマを1つ入れると、そのテーマの言葉を内蔵辞書とWikipediaから集めます。<br>' +
          '単語をスペース・読点・改行で区切って入れると、その単語がそのままお題になります。</p>' +
          '<label class="field" style="margin-top:10px"><span>お題やテーマ</span>' +
          '<textarea id="custom-theme" maxlength="200" rows="3" placeholder="例：宇宙、スポーツ、食べ物／または すいか かきごおり まつり">' +
          esc(prefill || Store.settings.customTheme || '') + '</textarea></label>' +
          '<p class="muted tiny">※漢字はそのままではローマ字入力できないため、かな・英字の単語を推奨（除外されます）</p>' +
          '<p class="muted tiny" id="custom-msg">' + esc(errMsg || '') + '</p>',
        actions: [
          {
            label: 'このテーマでスタート', cls: 'btn-primary', onClick: function () {
              var el = $('custom-theme');
              var text = el ? el.value : '';
              if (!String(text).trim()) { UI.askCustomTheme(text, 'テーマか単語を入力してください'); return; }
              UI.toast('キーワードを集めています…');
              Custom.build(text).then(function (res) {
                if (!res.words || res.words.length < Custom.MIN_WORDS) {
                  UI.askCustomTheme(text, res.error || '十分なキーワードを作れませんでした');
                  return;
                }
                Store.setCustomGenre(res.theme, res.words);
                Sfx.play('join');
                UI.renderGenres();
                UI.renderHeader();
                UI.toast('「' + res.theme + '」のお題 ' + res.words.length + '語をセットしました');
                if (res.dropped && res.dropped.length) {
                  UI.toast('漢字など ' + res.dropped.length + '語は除外しました');
                }
              }).catch(function () {
                UI.askCustomTheme(text, 'キーワードを集められませんでした。通信状態を確認してください');
              });
            }
          },
          { label: 'キャンセル' }
        ]
      });
    },

    /* ---------- shop ---------- */
    /** 配布コインでは買えないアイテムの注記（理由つき） */
    _playOnlyNote: function (price, owned) {
      var short = Math.max(0, Math.round(price) - Store.earnedCoins());
      return '<span class="po-badge">🎮 プレイ獲得コイン専用（配布コイン不可）</span>' +
        (!owned && short > 0
          ? '<span class="po-short">プレイで稼ぐと買えます（あと ' + short.toLocaleString() + ' 🪙）</span>'
          : '');
    },

    renderShop: function () {
      var host = $('shop-grid');
      if (!host) return;
      var p = Store.profile;
      if ($('shop-coins')) $('shop-coins').textContent = (p.coins || 0).toLocaleString();
      if ($('shop-earned')) $('shop-earned').textContent = Store.earnedCoins().toLocaleString();
      var eq = p.equipped || {};
      var owned = p.owned || [];
      host.innerHTML = '';

      host.appendChild(this.buildIconPanel());
      host.appendChild(this.buildTitlePanel());

      Gear.SLOTS.forEach(function (slot) {
        var panel = document.createElement('div');
        panel.className = 'panel shop-panel';
        var html = '<div class="panel-head"><h2>' + slot.icon + ' ' + esc(slot.label) + '</h2>' +
          '<span class="muted tiny">' + esc(slot.effect) + '</span></div><div class="gear-list">';

        Gear.list(slot.id).forEach(function (it) {
          var has = owned.indexOf(it.id) >= 0;
          var on = eq[slot.id] === it.id;
          var btn;
          if (on) {
            btn = '<button class="btn btn-sm gear-btn is-on" disabled>装備中</button>';
          } else if (has) {
            btn = '<button class="btn btn-sm btn-ghost gear-btn" data-buy="' + slot.id + '|' + it.id + '">装備する</button>';
          } else {
            var afford = (p.coins || 0) >= it.price;
            btn = '<button class="btn btn-sm btn-primary gear-btn" data-buy="' + slot.id + '|' + it.id + '"' +
              (afford ? '' : ' disabled') + '>🪙 ' + it.price.toLocaleString() + '</button>';
          }
          html += '<div class="gear-item' + (on ? ' is-on' : '') + '">' +
            '<span class="gi-icon">' + it.icon + '</span>' +
            '<span class="gi-main"><b>' + esc(it.name) + '</b><small>' + esc(it.desc) + '</small>' +
            (has && it.price ? '<small class="gi-uses">残り ' + Store.gearUses(it.id) + '回</small>' : '') + '</span>' +
            btn + '</div>';
        });

        html += '</div>';
        panel.innerHTML = html;
        host.appendChild(panel);
      });

      Array.prototype.forEach.call(host.querySelectorAll('[data-title]'), function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-title');
          var t = Title.find(id);
          if (!t) return;
          var has = Store.ownsTitle(id);

          function done(r, usedSong) {
            if (!r.ok) { UI.toast(r.error); return; }
            if (!has) Store.equipTitle(id, usedSong);
            Sfx.play('join');
            UI.toast((has ? '装備しました：' : '購入しました：') + Title.text(id, Store.favoriteSong()));
            UI.renderShop();
            UI.renderHeader();
            UI.renderRanking();
          }

          if (t.song) {
            UI.askSong({
              title: has ? '好きな曲をえらぶ' : '好きな曲は？',
              okLabel: has ? '装備する' : '購入して装備',
              onOk: function (song) {
                if (!Title.cleanSong(song)) { UI.toast('曲名を入力してください'); return; }
                done(has ? Store.equipTitle(id, song) : Store.buyTitle(id, song), song);
              }
            });
            return;
          }
          done(has ? Store.equipTitle(id) : Store.buyTitle(id));
        });
      });

      Array.prototype.forEach.call(host.querySelectorAll('[data-song-edit]'), function (b) {
        b.addEventListener('click', function () {
          UI.askSong({
            title: '好きな曲を変更',
            okLabel: '保存',
            onOk: function (song) {
              if (!Title.cleanSong(song)) { UI.toast('曲名を入力してください'); return; }
              Store.setFavoriteSong(song);
              Sfx.play('join');
              UI.toast('曲名を変更しました');
              UI.renderShop();
              UI.renderHeader();
              UI.renderRanking();
            }
          });
        });
      });

      Array.prototype.forEach.call(host.querySelectorAll('[data-icon]'), function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-icon');
          var has = Store.ownsIcon(id);
          var r = has ? Store.equipIcon(id) : Store.buyIcon(id);
          if (!r.ok) { UI.toast(r.error); return; }
          if (!has) Store.equipIcon(id);
          Sfx.play('join');
          UI.toast(has ? '装備しました：' + r.item.name : '購入して装備しました：' + r.item.name);
          UI.renderShop();
          UI.renderHeader();
          UI.renderRanking();
        });
      });

      Array.prototype.forEach.call(host.querySelectorAll('[data-buy]'), function (b) {
        b.addEventListener('click', function () {
          var parts = b.getAttribute('data-buy').split('|');
          var slot = parts[0], id = parts[1];
          var has = Store.ownsGear(slot, id);
          var r = has ? Store.equipGear(slot, id) : Store.buyGear(slot, id);
          if (!r.ok) { UI.toast(r.error); return; }
          Sfx.play('join');
          UI.toast(has ? '装備しました：' + r.item.name
            : '購入しました：' + r.item.name + (r.item.price ? '（残り' + Gear.USES_PER_BUY + '回）' : ''));
          UI.renderShop();
          UI.renderHeader();
        });
      });
    },

    /* ---------- 称号（ショップ内） ---------- */
    buildTitlePanel: function () {
      var p = Store.profile;
      var owned = Store.ownedTitles();
      var cur = Store.equippedTitle();
      var song = Store.favoriteSong();
      var panel = document.createElement('div');
      panel.className = 'panel shop-panel title-panel';

      var html = '<div class="panel-head"><h2>🏷️ 称号</h2>' +
        '<span class="muted tiny">1回買うとずっと使えます。装備するとヘッダー・ランキング・対戦画面に並びます</span></div>' +
        '<div class="title-grid">';

      Title.list().forEach(function (t) {
        var has = owned.indexOf(t.id) >= 0;
        var on = cur === t.id;
        var po = !!t.playOnly;
        var btn;
        if (on) {
          btn = '<button class="btn btn-sm gear-btn is-on" disabled>装備中</button>';
        } else if (has) {
          btn = '<button class="btn btn-sm btn-ghost gear-btn" data-title="' + t.id + '">装備する</button>';
        } else {
          var afford = po ? Store.earnedCoins() >= t.price : (p.coins || 0) >= t.price;
          btn = po && !afford
            ? '<button class="btn btn-sm btn-locked gear-btn" data-title="' + t.id + '" disabled title="プレイで稼いだコインが足りません（配布コインでは購入できません）">🔒 ' + t.price.toLocaleString() + '</button>'
            : '<button class="btn btn-sm btn-primary gear-btn" data-title="' + t.id + '"' +
              (afford ? '' : ' disabled') + '>🪙 ' + t.price.toLocaleString() + '</button>';
        }

        var editBtn = (t.song && has) ? '<button class="btn btn-ghost btn-sm title-edit" data-song-edit="1">曲名</button>' : '';
        var poNote = po ? UI._playOnlyNote(t.price, has) : '';

        html += '<div class="title-item' + (on ? ' is-on' : '') + (t.song ? ' is-song' : '') + (po ? ' is-po' : '') + '">' +
          '<span class="ti-main"><span class="ti-chip">' + Title.html(t.id, song) + '</span>' + poNote + '</span>' +
          '<span class="ti-btns">' + btn + editBtn + '</span></div>';
      });

      html += '</div>';
      panel.innerHTML = html;
      return panel;
    },

    askSong: function (opts) {
      var cur = Store.favoriteSong();
      UI.modal({
        title: opts.title || '好きな曲は？',
        html: '<p class="muted small">「好きな曲は\u300c〇〇\u300d」と表示されます。あとから「曲名」ボタンで変更できます。</p>' +
          '<label class="field" style="margin-top:10px"><span>曲名（24文字まで）</span>' +
          '<input id="song-input" maxlength="24" value="' + Title.esc(cur) + '" placeholder="曲名を入力"></label>',
        actions: [
          {
            label: opts.okLabel || '決定', cls: 'btn-primary',
            onClick: function () {
              var el = $('song-input');
              opts.onOk(el ? el.value : '');
            }
          },
          { label: 'キャンセル' }
        ]
      });
    },

    /* ---------- アイコン（ショップ内） ---------- */
    buildIconPanel: function () {
      var p = Store.profile;
      var owned = Store.ownedIcons();
      var cur = Store.equippedIcon();
      var panel = document.createElement('div');
      panel.className = 'panel shop-panel icon-panel';

      var html = '<div class="panel-head"><h2>🎨 アイコン</h2>' +
        '<span class="muted tiny">コインで購入・装備すると、ヘッダー・ランキング・対戦画面に表示されます</span></div>' +
        '<div class="icon-grid">';

      Icon.list().forEach(function (it) {
        var has = owned.indexOf(it.id) >= 0;
        var on = cur === it.id;
        var po = !!it.playOnly;
        var btn;
        if (on) {
          btn = '<button class="btn btn-sm gear-btn is-on" disabled>装備中</button>';
        } else if (has) {
          btn = '<button class="btn btn-sm btn-ghost gear-btn" data-icon="' + it.id + '">装備する</button>';
        } else {
          var afford = po ? Store.earnedCoins() >= it.price : (p.coins || 0) >= it.price;
          btn = po && !afford
            ? '<button class="btn btn-sm btn-locked gear-btn" data-icon="' + it.id + '" disabled title="プレイで稼いだコインが足りません（配布コインでは購入できません）">🔒 ' + it.price.toLocaleString() + '</button>'
            : '<button class="btn btn-sm btn-primary gear-btn" data-icon="' + it.id + '"' +
              (afford ? '' : ' disabled') + '>' +
              (it.price ? '🪙 ' + it.price.toLocaleString() : '無料') + '</button>';
        }
        html += '<div class="icon-item' + (on ? ' is-on' : '') + (po ? ' is-po' : '') + '">' +
          '<span class="ic-thumb">' + Icon.html(it.id, p.name) + '</span>' +
          '<span class="gi-main"><b>' + esc(it.name) + '</b><small>' + esc(it.sub) + '</small>' +
          (po ? UI._playOnlyNote(it.price, has) : '') + '</span>' +
          btn + '</div>';
      });

      html += '</div>';
      panel.innerHTML = html;
      return panel;
    },

    /* ---------- ranking ---------- */
    renderRanking: function () {
      var p = Store.profile;
      var lv = Store.levelInfo(p.xp);
      this.updateCloudStatus();

      if ($('my-name-input')) $('my-name-input').value = p.name;
      if ($('rank-user')) $('rank-user').textContent = '@' + (Store.accountName() || Store.currentUser || '');
      if ($('rank-avatar')) $('rank-avatar').innerHTML = Icon.html(Store.equippedIcon(), p.name);
      if ($('rank-lv')) $('rank-lv').textContent = 'Lv.' + lv.level;
      if ($('rank-xp')) $('rank-xp').textContent = p.xp.toLocaleString() + ' XP';
      if ($('rank-best')) $('rank-best').textContent = 'BEST ' + (p.bestWpm || 0) + ' WPM';
      if ($('rank-founder')) $('rank-founder').hidden = !Store.isFounder(Store.currentUser);
      if ($('rank-lvbar')) $('rank-lvbar').style.width = Math.round(lv.ratio * 100) + '%';
      if ($('my-friend-code')) $('my-friend-code').textContent = p.id;
      if ($('rank-school-name')) {
        $('rank-school-name').textContent = Store.schoolName() ? '🏫 ' + Store.schoolName() : '🏫 未所属';
      }
      if ($('rank-title')) $('rank-title').innerHTML = Title.html(Store.equippedTitle(), Store.favoriteSong());

      var rows = [{ me: true, id: p.id, name: p.name, xp: p.xp, level: lv.level, wpm: p.bestWpm, isDev: Store.isFounder(Store.currentUser), icon: Store.equippedIcon(), title: Store.equippedTitle(), titleSong: Store.favoriteSong() }];
      Store.friends.forEach(function (f) {
        rows.push({ me: false, id: f.id, user: f.user, name: f.name, xp: f.xp, level: f.level || Store.levelInfo(f.xp).level, wpm: f.wpm || 0, isDev: !!f.isDev, updated: f.updated, icon: f.icon || Icon.DEFAULT, title: f.title || '', titleSong: f.titleSong || '' });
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
          '<span class="rk-avatar">' + Icon.html(r.icon || Icon.DEFAULT, r.name) + '</span>' +
          '<span class="rk-main"><span class="rk-name">' + esc(r.name) +
          (r.me ? ' <small style="color:var(--violet-2)">YOU</small>' : '') +
          (r.isDev ? ' <span class="dev-badge"><span>👑</span><span class="dev-text">デベロッパ</span></span>' : '') +
          (r.title ? ' ' + Title.html(r.title, r.titleSong) : '') +
          '</span>' +
          '<span class="rk-meta">Lv.' + r.level + ' · ' + (r.me ? '@' + esc(Store.accountName() || r.id) : (r.user ? '@' + esc(r.user) : esc(r.id))) + (r.wpm ? ' · BEST ' + r.wpm + ' WPM' : '') + '</span></span>' +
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

      if (this._rtab === 'school') this.loadSchoolTab();
    },

    /* ---------- 学校ランキング ---------- */
    setRankTab: function (tab) {
      if (['friends', 'school'].indexOf(tab) < 0) tab = 'friends';
      this._rtab = tab;
      ['friends', 'school'].forEach(function (t) {
        var pane = $('rank-pane-' + t);
        if (pane) pane.hidden = (t !== tab);
        var b = document.querySelector('[data-rtab="' + t + '"]');
        if (b) b.classList.toggle('is-on', t === tab);
      });
      if (tab === 'school') this.loadSchoolTab();
    },

    loadSchoolTab: function () {
      var joined = !!Store.schoolCode();
      if ($('school-name-label')) {
        $('school-name-label').textContent = joined ? '🏫 ' + Store.schoolName() : 'まだ学校に参加していません';
      }
      if ($('btn-school-change')) $('btn-school-change').hidden = !joined;
      if ($('btn-school-leave')) $('btn-school-leave').hidden = !joined;
      if ($('school-join-box')) $('school-join-box').hidden = joined && !this._schoolChanging;
      if (!joined) { if ($('school-rank-list')) $('school-rank-list').innerHTML = ''; return; }

      var host = $('school-rank-list');
      if (host) host.innerHTML = '<p class="muted small">読み込み中…</p>';
      Store.fetchSchoolMembers(Store.schoolCode()).then(function (rows) {
        UI.renderSchoolRows(rows);
      });
    },

    renderSchoolRows: function (rows) {
      var host = $('school-rank-list');
      if (!host) return;
      if (!rows.length) {
        host.innerHTML = '<p class="muted small">まだメンバーの記録がありません。対戦・練習でXPを稼ぐと反映されます。</p>';
        return;
      }
      var meKey = String(Store.currentUser || '').toLowerCase();
      host.innerHTML = '';
      rows.forEach(function (r, i) {
        var me = String(r.user || '').toLowerCase() === meKey;
        var row = document.createElement('div');
        row.className = 'rank-row' + (me ? ' is-me' : '');
        var medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1) + '';
        row.innerHTML =
          '<span class="rk-pos">' + medal + '</span>' +
          '<span class="rk-avatar">' + Icon.html(r.icon || Icon.DEFAULT, r.name) + '</span>' +
          '<span class="rk-main"><span class="rk-name">' + esc(r.name) +
          (me ? ' <small style="color:var(--violet-2)">YOU</small>' : '') + '</span>' +
          '<span class="rk-meta">Lv.' + r.level + ' · @' + esc(r.user) + '</span></span>' +
          '<span class="rk-xp">' + Number(r.xp).toLocaleString() + ' XP</span>';
        host.appendChild(row);
      });
    },

    doJoinSchool: function () {
      var code = $('school-code-input') ? $('school-code-input').value : '';
      var msg = $('school-join-msg');
      if (msg) msg.textContent = '確認しています…';
      Store.joinSchool(code).then(function (r) {
        if (!r || !r.ok) {
          if (msg) msg.textContent = (r && r.error) || '参加できませんでした';
          return;
        }
        Sfx.play('join');
        if (msg) msg.textContent = '🏫 ' + r.school.name + ' に参加しました';
        UI._schoolChanging = false;
        if ($('school-code-input')) $('school-code-input').value = '';
        UI.renderHeader();
        UI.renderRanking();
        UI.setRankTab('school');
      }).catch(function () {
        if (msg) msg.textContent = '参加できませんでした（通信エラー）';
      });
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
      if ($('result-coins')) $('result-coins').textContent = '+' + (payload.coins || 0).toLocaleString();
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
  scanQR: function (onResult) {
    var html = '<p class="muted small">友達の「QRで追加」のコードをカメラで読み取ります。</p>' +
      '<div class="scan-wrap"><video id="qr-video" playsinline muted></video><span class="scan-frame"></span></div>' +
      '<p class="muted tiny" id="scan-status">カメラを起動しています…</p>';

    var stream = null, raf = null, stopped = false;
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d', { willReadFrequently: true });

    function stop() {
      stopped = true;
      if (raf) { cancelAnimationFrame(raf); raf = null; }
      if (stream) {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        stream = null;
      }
      var v = $('qr-video');
      if (v) { try { v.pause(); v.srcObject = null; } catch (e) {} }
    }

    this.modal({
      title: '📷 QRコードをスキャン',
      html: html,
      actions: [{ label: 'とじる', cls: 'btn-primary', onClick: stop }]
    });

    var status = $('scan-status');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (status) status.textContent = 'このブラウザはカメラに対応していません（httpsで開いてください）';
      return;
    }
    if (typeof global.jsQR !== 'function') {
      if (status) status.textContent = 'QRデコーダを読み込めませんでした';
      return;
    }

    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (s) {
      if (stopped) { try { s.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} return; }
      stream = s;
      var v = $('qr-video');
      if (!v) return;
      v.srcObject = s;
      v.muted = true;
      v.play().catch(function () {});
      if (status) status.textContent = 'QRコードを枠内に合わせてください';
      tick();
    }).catch(function (err) {
      if (status) {
        status.textContent = 'カメラを開けませんでした（' + ((err && err.name) || 'エラー') +
          '）。端末の設定でSafariのカメラを許可してください。';
      }
    });

    function tick() {
      if (stopped) return;
      var v = $('qr-video');
      if (v && v.readyState >= 2 && v.videoWidth) {
        var w = v.videoWidth, h = v.videoHeight;
        var scale = Math.min(1, 520 / Math.max(w, h));
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        try {
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          var code = global.jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
          if (code && code.data) {
            stop();
            UI.closeModal();
            Sfx.play('join');
            onResult(code.data);
            return;
          }
        } catch (e) {}
      }
      raf = requestAnimationFrame(tick);
    }
  },

  updateCloudStatus: function () {
    var el = $('cloud-status');
    if (!el) return;
    var s = Store.cloudStatus;
    var map = {
      online: ['☁ クラウド同期中', 'on'],
      locked: ['☁ クラウド未設定（この端末に保存）', 'off'],
      offline: ['☁ オフライン（この端末に保存）', 'off'],
      unknown: ['☁ 確認中…', '']
    };
    var v = map[s] || map.unknown;
    el.textContent = v[0];
    el.className = 'cloud-status ' + v[1];
  },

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

    /* ---------- アカウント削除 ---------- */
    askDeleteAccount: function (errMsg) {
      var user = Store.accountName() || Store.currentUser || '';
      UI.modal({
        title: '⚠️ アカウントを削除',
        html: '<p class="small">アカウント <b>@' + esc(user) + '</b> のデータを、クラウド（Firebase）とこの端末の両方から削除します。</p>' +
          '<ul class="small muted" style="margin:8px 0 0 18px;line-height:1.8">' +
            '<li>コイン・レベル・装備・アイコン・称号・フレンド</li>' +
            '<li>フレンドコードと所属学校の登録</li>' +
          '</ul>' +
          '<p class="small" style="color:#ffb3c1;margin-top:8px">削除すると元に戻せません。</p>' +
          '<label class="field" style="margin-top:10px"><span>確認のためパスワードを入力</span>' +
          '<input id="del-pass" type="password" maxlength="64" autocomplete="current-password" placeholder="パスワード"></label>' +
          '<p class="del-err" id="del-err">' + esc(errMsg || '') + '</p>',
        actions: [
          { label: 'キャンセル' },
          {
            label: '完全に削除する', cls: 'btn-danger',
            onClick: function () {
              var el = $('del-pass');
              var pass = el ? el.value : '';
              if (!pass) { UI.askDeleteAccount('パスワードを入力してください'); return; }
              UI.toast('アカウントを削除しています…');
              Store.deleteAccount(pass).then(function (r) {
                if (!r.ok) { UI.askDeleteAccount(r.error || '削除できませんでした'); return; }
                UI.modal({
                  title: '✅ アカウントを削除しました',
                  html: '<p>クラウドとこの端末のデータを削除してログアウトしました。ログイン画面に戻ります。</p>' +
                    (r.partial ? '<p class="muted small">フレンドコードまたは学校の登録を削除できませんでした。通信状態の良い場所でもう一度お試しください。</p>' : '') +
                    '<p class="muted tiny">同じユーザー名で作り直すと、新しいアカウント（初期コイン10,000）になります。</p>',
                  actions: [{ label: 'ログイン画面へ', cls: 'btn-primary', onClick: function () { location.reload(); } }]
                });
                setTimeout(function () { location.reload(); }, 3200);
              });
            }
          }
        ]
      });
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
                  '<p class="muted small">🏫 ' + esc(Store.schoolName() || '未所属') + '</p>' +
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

      var delAcc = $('btn-delete-account');
      if (delAcc) delAcc.addEventListener('click', function () { UI.askDeleteAccount(); });

      var nameInput = $('my-name-input');
      if (nameInput) {
        nameInput.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); saveName.click(); }
        });
      }

      Array.prototype.forEach.call(document.querySelectorAll('[data-rtab]'), function (b) {
        b.addEventListener('click', function () { UI.setRankTab(b.getAttribute('data-rtab')); });
      });

      var schoolJoin = $('btn-school-join');
      if (schoolJoin) schoolJoin.addEventListener('click', function () { UI.doJoinSchool(); });

      var schoolChange = $('btn-school-change');
      if (schoolChange) {
        schoolChange.addEventListener('click', function () {
          UI._schoolChanging = true;
          if ($('school-join-box')) $('school-join-box').hidden = false;
          if ($('school-join-msg')) $('school-join-msg').textContent = '';
        });
      }

      var schoolLeave = $('btn-school-leave');
      if (schoolLeave) {
        schoolLeave.addEventListener('click', function () {
          UI.modal({
            title: '学校を退出しますか？',
            html: '<p>校内ランキングから外れて「未所属」に戻ります。' +
              'また参加するときは、もう一度学校コードを入力してください。</p>',
            actions: [
              {
                label: '退出する', cls: 'btn-primary', onClick: function () {
                  Store.leaveSchool().then(function () {
                    UI._schoolChanging = false;
                    Sfx.play('miss');
                    UI.toast('学校を退出しました');
                    UI.renderHeader();
                    UI.renderRanking();
                    UI.setRankTab('school');
                    if ($('school-join-msg')) $('school-join-msg').textContent = '';
                  });
                }
              },
              { label: 'キャンセル' }
            ]
          });
        });
      }

      var schoolCodeInput = $('school-code-input');
      if (schoolCodeInput) {
        schoolCodeInput.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); UI.doJoinSchool(); }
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
