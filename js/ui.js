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

  /* 公式認証バッジ（オリジナルSVG：ギザギザの円＋チェック。青 / 金 / 赤 / 緑） */
  var SEAL_PATH = 'M12 2A6.4 6.4 0 0 1 17 3.34A6.4 6.4 0 0 1 20.66 7A6.4 6.4 0 0 1 22 12A6.4 6.4 0 0 1 20.66 17A6.4 6.4 0 0 1 17 20.66A6.4 6.4 0 0 1 12 22A6.4 6.4 0 0 1 7 20.66A6.4 6.4 0 0 1 3.34 17A6.4 6.4 0 0 1 2 12A6.4 6.4 0 0 1 3.34 7A6.4 6.4 0 0 1 7 3.34A6.4 6.4 0 0 1 12 2Z';
  var CHECK_PATH = 'M7.3 12.2l3.2 3.2 6.2-6.3';
  var SEAL_COLORS = {
    blue:  { fill: '#1d9bf0', check: '#fff' },
    gold:  { fill: '#f5b21c', check: '#4a2f00' },
    red:   { fill: '#f4212e', check: '#fff' },
    green: { fill: '#00ba7c', check: '#fff' }
  };

  function sealSVG(kind) {
    var c = SEAL_COLORS[kind] || SEAL_COLORS.blue;
    var gold = kind === 'gold';
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="' + SEAL_PATH + '" fill="' + c.fill + '"/>' +
      (gold ? '<path d="' + SEAL_PATH + '" fill="none" stroke="#fff6da" stroke-opacity=".6" stroke-width=".9"/>' : '') +
      '<path d="' + CHECK_PATH + '" fill="none" stroke="' + c.check + '" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';
  }

  /** バッジの色クラス（青は元の .vf-badge のみ、ほかは is-<色>） */
  function badgeCls(kind) {
    return 'vf-badge' + (kind && kind !== 'blue' ? ' is-' + kind : '');
  }

  var UI = {
    onResultAgain: null,

    /** 公式認証バッジのSVG（'blue' | 'gold' | 'red' | 'green'） */
    verifiedSVG: function (kind) { return sealSVG(kind || 'blue'); },
    /** バッジのクラス名（'vf-badge' / 'vf-badge is-gold' など） */
    badgeClass: badgeCls,
    /** 名前の横に並べる公式認証バッジ */
    verifiedBadge: function (kind) {
      if (!kind) return '';
      return '<span class="' + badgeCls(kind) +
        '" role="img" aria-label="公式認証" title="公式認証アカウント">' + sealSVG(kind) + '</span>';
    },
    /** 開発者バッジ（🛠️ 開発者・公式アカウントのみ） */
    devTag: function () {
      return '<span class="dev2-badge" title="開発者アカウント"><span class="d2-icon">🛠️</span><span class="d2-text">開発者</span></span>';
    },
    /** 学校管理者バッジ（🏫 学校管理者・@school 専用） */
    schoolTag: function () {
      return '<span class="school2-badge" title="学校管理者アカウント"><span class="d2-icon">🏫</span><span class="d2-text">学校管理者</span></span>';
    },
    /** 名前の横のバッジ一式（認証＋学校管理者＋開発者） */
    nameBadges: function (isDev, verified, isSchool) {
      var kind = Store.badgeOf(verified, isDev);
      var out = '';
      if (kind) out += ' ' + UI.verifiedBadge(kind);
      if (isSchool) out += ' ' + UI.schoolTag();
      if (isDev) out += ' ' + UI.devTag();
      return out;
    },

    init: function () {
      if (global.Theme) Theme.apply(Store.equippedTheme());
      this.renderHeader();
      this.renderGenres();
      this.renderRanking();
      this.bindStatic();
      this.refreshBadges(true);

      // クラウド同期でバッジ・所持品・コインが変わったら描き直す
      document.addEventListener('tb:profile', function () {
        if (global.Theme) Theme.apply(Store.equippedTheme());
        UI.renderHeader();
        UI.refreshBadges();
        if (UI.screen === 'ranking') UI.renderRanking();
        if (UI.screen === 'shop') UI.renderShop();
      });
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
      // チーム対戦ロビーから離れるときは参加状態を片付ける（試合中は除く）
      if (name !== 'battle' && name !== 'play' && global.Team && Team.room && !Team.started) {
        Team.leave(true);
      }
      if (name === 'ranking') this.renderRanking();
      if (name === 'shop') this.renderShop();
      if (name === 'home') { this.renderHeader(); this.refreshBadges(); }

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
      var isSchool = Store.isSchoolAdmin(Store.currentUser);
      var myKind = Store.myBadge();
      ['me-verified', 'hero-verified'].forEach(function (id) {
        var el = $(id);
        if (!el) return;
        el.className = badgeCls(myKind);
        el.innerHTML = myKind ? UI.verifiedSVG(myKind) : '';
        el.hidden = !myKind;
      });
      ['me-devtag', 'hero-devtag'].forEach(function (id) {
        var el = $(id);
        if (el) el.hidden = !isDev;
      });
      // 🏫 学校管理者（@school）はレベル・XP・レベルバーを出さず、称号だけ表示
      ['me-schooltag', 'hero-schooltag'].forEach(function (id) {
        var el = $(id);
        if (el) el.hidden = !isSchool;
      });
      if ($('me-lvbox')) $('me-lvbox').style.display = isSchool ? 'none' : '';
      if ($('hero-lv')) $('hero-lv').style.display = isSchool ? 'none' : '';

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
          ? '<span class="po-short">プレイであと ' + short.toLocaleString() + ' 🪙</span>'
          : '');
    },

    /** 期間限定アイテムか（Limited 未読込でも落ちないように） */
    _isLimited: function (item) {
      return !!(global.Limited && Limited.isLimited(item));
    },

    /** 「⏰ 〜12/6 期間限定」バッジ（販売終了後は is-over） */
    _limitedBadge: function (item) {
      if (!UI._isLimited(item)) return '';
      var dead = Limited.isExpired(item);
      return '<span class="limited-badge' + (dead ? ' is-over' : '') + '">⏰ ' +
        esc(dead ? '期間限定（販売終了）' : Limited.label(item)) + '</span>';
    },

    /** アイコンの1行カード（ショップ・所持アイテム共通） */
    _iconCard: function (it, opts) {
      var p = Store.profile;
      var has = !!opts.has, on = !!opts.on;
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
      return '<div class="icon-item' + (on ? ' is-on' : '') + (po ? ' is-po' : '') +
          (UI._isLimited(it) ? ' is-limited' : '') + '">' +
        '<span class="ic-thumb">' + Icon.html(it.id, p.name) + '</span>' +
        '<span class="gi-main"><b>' + esc(it.name) + '</b><small>' + esc(it.sub) + '</small>' +
        (UI._isLimited(it) ? UI._limitedBadge(it) : '') +
        (po && !has ? UI._playOnlyNote(it.price, has) : '') + '</span>' +
        btn + '</div>';
    },

    /** 称号の1行カード（ショップ・所持アイテム共通） */
    _titleCard: function (t, opts) {
      var p = Store.profile;
      var song = Store.favoriteSong();
      var has = !!opts.has, on = !!opts.on;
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
      return '<div class="title-item' + (on ? ' is-on' : '') + (t.song ? ' is-song' : '') + (po ? ' is-po' : '') +
          (UI._isLimited(t) ? ' is-limited' : '') + '">' +
        '<span class="ti-main"><span class="ti-chip">' + Title.html(t.id, song) + '</span>' +
        (UI._isLimited(t) ? UI._limitedBadge(t) : '') +
        (po && !has ? UI._playOnlyNote(t.price, has) : '') + '</span>' +
        '<span class="ti-btns">' + btn + editBtn + '</span></div>';
    },

    /** 着せ替えテーマの1枚カード（ショップ・所持アイテム共通） */
    _themeCard: function (t, opts) {
      var p = Store.profile;
      var has = !!opts.has, on = !!opts.on;
      var btn;
      if (on) {
        btn = '<button class="btn btn-sm gear-btn is-on" disabled>着せ替え中</button>';
      } else if (has) {
        btn = '<button class="btn btn-sm btn-ghost gear-btn" data-theme-pick="' + t.id + '">着せ替える</button>';
      } else {
        var afford = (p.coins || 0) >= t.price;
        btn = '<button class="btn btn-sm btn-primary gear-btn" data-theme-pick="' + t.id + '"' +
          (afford ? '' : ' disabled') + '>🪙 ' + t.price.toLocaleString() + '</button>';
      }
      return '<div class="theme-item' + (on ? ' is-on' : '') + '">' +
        Theme.swatchHTML(t.id) +
        '<span class="th-main">' +
          '<span class="th-name">' + t.emoji + ' ' + esc(t.name) + '</span>' +
          '<span class="th-desc">' + esc(t.desc) + '</span>' +
          (has && t.price ? '<span class="th-price">所持済み</span>' : '') +
        '</span>' +
        '<span class="th-btns">' + btn + '</span></div>';
    },

    /** ⏰ 期間限定（12/6まで）コーナー。期間外・全部所持なら出さない */
    buildLimitedPanel: function () {
      if (!global.Limited) return null;
      var ownedI = Store.ownedIcons();
      var ownedT = Store.ownedTitles();
      var cards = [];
      var any = null;

      Icon.forSale().forEach(function (it) {
        if (!Limited.isLimited(it)) return;
        any = any || it;
        if (ownedI.indexOf(it.id) >= 0) return;
        cards.push(UI._iconCard(it, { has: false, on: false }));
      });
      Title.forSale().forEach(function (t) {
        if (!Limited.isLimited(t)) return;
        any = any || t;
        if (ownedT.indexOf(t.id) >= 0) return;
        cards.push(UI._titleCard(t, { has: false, on: false }));
      });
      if (!any) return null;

      var note = cards.length
        ? '終了まで <b>' + esc(Limited.remaining(any)) + '</b>（12/6 23:59 JST）・ 12/7以降はショップから自動で消えます。買ったアイテムは「🎒 所持アイテム」に残り、ずっと装備できます。'
        : '今回の期間限定アイテムは全部そろっています🎉 「🎒 所持アイテム」から装備できます（12/7以降もそのまま使えます）。';

      var panel = document.createElement('div');
      panel.className = 'panel shop-panel limited-panel';
      panel.innerHTML =
        '<div class="limited-head">' +
          '<span class="limited-flame">⏰</span>' +
          '<span class="limited-title"><b>期間限定（12/6 23:59まで）</b><small>' + note + '</small></span>' +
          '<span class="limited-chip">' + esc(Limited.remaining(any)) + '</span>' +
        '</div>' +
        (cards.length ? '<div class="limited-grid">' + cards.join('') + '</div>' : '');
      return panel;
    },

    renderShop: function () {
      var host = $('shop-grid');
      if (!host) return;
      var p = Store.profile;
      if ($('shop-coins')) $('shop-coins').textContent = (p.coins || 0).toLocaleString();
      if ($('shop-earned')) $('shop-earned').textContent = Store.earnedCoins().toLocaleString();
      if (global.Gacha) Gacha.refresh();   // 期間限定の開始・終了をガチャのプールに反映

      var tab = UI._shopTab === 'bag' ? 'bag' : 'shop';
      Array.prototype.forEach.call(document.querySelectorAll('[data-shop-tab]'), function (b) {
        b.classList.toggle('is-on', b.getAttribute('data-shop-tab') === tab);
      });
      var bagN = Store.ownedIcons().length + Store.ownedTitles().length +
        Store.ownedThemes().length + (p.owned || []).length;
      if ($('bag-count')) $('bag-count').textContent = bagN.toLocaleString();
      if ($('shop-sub')) $('shop-sub').hidden = tab !== 'shop';
      if ($('bag-sub')) $('bag-sub').hidden = tab !== 'bag';

      host.innerHTML = '';

      if (tab === 'bag') {
        host.appendChild(this.buildIconPanel('bag'));
        host.appendChild(this.buildTitlePanel('bag'));
        host.appendChild(this.buildThemePanel('bag'));
        this.buildGearPanels('bag').forEach(function (el) { host.appendChild(el); });
        var boostBag = this.buildBoostPanel('bag');
        if (boostBag) host.appendChild(boostBag);
      } else {
        var boostShop = this.buildBoostPanel('shop');
        if (boostShop) host.appendChild(boostShop);
        var lim = this.buildLimitedPanel();
        if (lim) host.appendChild(lim);
        host.appendChild(this.buildGachaPanel());
        host.appendChild(this.buildIconPanel('shop'));
        host.appendChild(this.buildTitlePanel('shop'));
        host.appendChild(this.buildThemePanel('shop'));
        this.buildGearPanels('shop').forEach(function (el) { host.appendChild(el); });
      }

      /* ---- 操作（描き直すたびに付け直す） ---- */
      Array.prototype.forEach.call(host.querySelectorAll('[data-boost-buy]'), function (b) {
        b.addEventListener('click', function () {
          var st = Store.coinBoostState();
          var def = Gear.COIN_BOOST;
          UI.modal({
            title: '🪙 コイン倍率UP を買いますか？',
            html: '<p>' + def.price.toLocaleString() + ' コインで <b>5回分</b> 買い足します。</p>' +
              '<p class="muted small">残り ' + st.uses + '回 → <b>' + (st.uses + def.uses) + '回</b>（買ったあとはONになります）</p>' +
              '<p class="muted small">ONのあいだは、コインを獲得するプレイのたびに1回ぶん使って、獲得コインが2〜10倍になります。</p>',
            actions: [
              { label: '買う', cls: 'btn-primary', onClick: function () {
                var r = Store.buyCoinBoost();
                if (!r.ok) { UI.toast(r.error); return; }
                Sfx.play('join');
                UI.toast('🪙 コイン倍率UP 5回分を買いました（残り ' + r.uses + '回・ON）');
                UI.renderShop();
                UI.renderHeader();
              } },
              { label: 'キャンセル' }
            ]
          });
        });
      });
      Array.prototype.forEach.call(host.querySelectorAll('[data-boost-toggle]'), function (b) {
        b.addEventListener('click', function () {
          var on = b.getAttribute('data-boost-toggle') === 'on';
          var r = Store.setCoinBoostOn(on);
          if (!r.ok) { UI.toast(r.error); return; }
          UI.toast(on ? '🪙 コイン倍率UP を ON にしました' : 'コイン倍率UP を OFF にしました');
          UI.renderShop();
        });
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

      Array.prototype.forEach.call(host.querySelectorAll('[data-theme-pick]'), function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-theme-pick');
          var t = global.Theme ? Theme.find(id) : null;
          if (!t) return;
          var has = Store.ownsTheme(id);
          var r = has ? Store.equipTheme(id) : Store.buyTheme(id);
          if (r.ok && !has) r = Store.equipTheme(id);
          if (!r.ok) { UI.toast(r.error); return; }
          Theme.apply(Store.equippedTheme());
          Sfx.play('join');
          UI.toast(has ? '着せ替えました：' + t.emoji + ' ' + t.name : '購入して着せ替えました：' + t.emoji + ' ' + t.name);
          UI.renderShop();
          UI.renderHeader();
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

      Array.prototype.forEach.call(host.querySelectorAll('[data-gacha]'), function (b) {
        b.addEventListener('click', function () {
          var parts = b.getAttribute('data-gacha').split('|');
          UI.runGacha(parts[0], parts[1] === '10' ? 10 : 1);
        });
      });

      Array.prototype.forEach.call(host.querySelectorAll('[data-gacha-rates]'), function (b) {
        b.addEventListener('click', function () {
          UI.showGachaRates(b.getAttribute('data-gacha-rates'));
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

    /** 🪙 コイン倍率UP（5回分3,000コイン・買いだめOK・ONでプレイごとに1回消費） */
    buildBoostPanel: function (mode) {
      var bag = mode === 'bag';
      var st = Store.coinBoostState();
      var def = Gear.COIN_BOOST;
      var p = Store.profile;
      if (bag && st.uses <= 0 && !st.on) return null;   // 🎒 は持っているときだけ出す

      var coins = Math.round(p.coins || 0);
      var afford = coins >= def.price;
      var rates = st.rates.map(function (r) {
        var pct = (r.percent % 1 === 0) ? String(r.percent) : r.percent.toFixed(1);
        return '<span class="br-chip' + (r.mult >= 8 ? ' is-rare' : '') + '">' + r.mult + '倍 <b>' + pct + '%</b></span>';
      }).join('');

      var toggleBtn = st.uses > 0
        ? '<button class="btn btn-sm ' + (st.on ? 'btn-ghost' : 'btn-primary') + ' boost-toggle" data-boost-toggle="' + (st.on ? 'off' : 'on') + '">' +
            (st.on ? 'OFFにする' : 'ONにしてプレイで使う') + '</button>'
        : '<button class="btn btn-sm boost-toggle" data-boost-toggle="on" disabled>ONにしてプレイで使う</button>';

      var buyBox = bag ? '' :
        '<div class="boost-buy">' +
          '<button class="btn btn-primary boost-buy-btn" data-boost-buy="1"' + (afford ? '' : ' disabled') + '>🪙 ' + def.price.toLocaleString() + ' で5回分買う</button>' +
          (afford ? '' : '<small class="muted tiny">コインが足りません（あと ' + (def.price - coins).toLocaleString() + ' 🪙）</small>') +
          '<small class="muted tiny">何回でも買いだめOK（買うたびに残り回数 ' + def.uses + '回ぶん増える）</small>' +
        '</div>';

      var panel = document.createElement('div');
      panel.className = 'panel shop-panel boost-panel' + (st.on ? ' is-on' : '');
      panel.innerHTML =
        '<div class="panel-head"><h2>' + (bag ? '🎒 ' : '🛒 ') + '🪙 ' + esc(def.name) + '</h2>' +
          '<span class="muted tiny">武器・防具・お守りとは別枠。ONにしておくと、コインを獲得するプレイ（練習・対戦・チーム戦）のたびに1回ぶん使って、獲得コインが2〜10倍！</span></div>' +
        '<div class="boost-body">' +
          '<div class="boost-status' + (st.on ? ' is-on' : '') + '">' +
            '<span class="bs-label">' + (st.on ? 'ON（次のプレイで1回使用）' : (st.uses > 0 ? 'OFF（まだ使っていません）' : '未所持（0回）')) + '</span>' +
            '<strong class="bs-uses">残り <b>' + st.uses + '</b> 回</strong>' +
            '<span class="bs-pack">1パック ' + def.uses + '回分</span>' +
          '</div>' +
          buyBox +
          '<div class="boost-rates"><span class="br-title">倍率と確率（合計100%）</span><div class="br-chips">' + rates + '</div></div>' +
          '<div class="boost-actions">' + toggleBtn + '</div>' +
        '</div>';
      return panel;
    },

    /** 武器・防具・お守りのパネル（ショップ=未購入のみ / 所持アイテム=所持分を残り回数つきで） */
    buildGearPanels: function (mode) {
      var bag = mode === 'bag';
      var p = Store.profile;
      var eq = p.equipped || {};
      var owned = p.owned || [];
      var out = [];

      Gear.SLOTS.forEach(function (slot) {
        var items = Gear.list(slot.id).filter(function (it) {
          var has = owned.indexOf(it.id) >= 0;
          if (bag) return has;
          return !has && it.price > 0;
        });
        if (!items.length) return;

        var panel = document.createElement('div');
        panel.className = 'panel shop-panel';
        var html = '<div class="panel-head"><h2>' + (bag ? '🎒 ' : '🛒 ') + slot.icon + ' ' + esc(slot.label) + '</h2>' +
          '<span class="muted tiny">' + esc(slot.effect) +
          (bag ? '' : ' ・ 1回買うと' + Gear.USES_PER_BUY + '回ぶん使えます') + '</span></div><div class="gear-list">';

        items.forEach(function (it) {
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
          var uses = has ? Store.gearUses(it.id) : 0;
          html += '<div class="gear-item' + (on ? ' is-on' : '') + '">' +
            '<span class="gi-icon">' + it.icon + '</span>' +
            '<span class="gi-main"><b>' + esc(it.name) + '</b><small>' + esc(it.desc) + '</small>' +
            (has && it.price
              ? '<small class="gi-uses">残り ' + (uses === Infinity ? '∞' : uses) + '回' +
                (uses === 0 ? '（使い切りました。ショップでもう一度買えます）' : '') + '</small>'
              : '') + '</span>' +
            btn + '</div>';
        });

        html += '</div>';
        panel.innerHTML = html;
        out.push(panel);
      });

      return out;
    },

    /* ---------- 🎨 着せ替えテーマ（ショップ / 所持アイテム） ---------- */
    buildThemePanel: function (mode) {
      if (!global.Theme) return document.createElement('div');
      var bag = mode === 'bag';
      var owned = Store.ownedThemes();
      var cur = Store.equippedTheme();
      var panel = document.createElement('div');
      panel.className = 'panel shop-panel theme-panel';

      var html = '<div class="panel-head"><h2>' + (bag ? '🎒 所持している着せ替えテーマ' : '🎨 着せ替えテーマ') + '</h2>' +
        '<span class="muted tiny">' + (bag
          ? '着せ替え中／着せ替えるを押すと、その場で背景と配色が変わります（何度でも無料）'
          : '背景・カード・ボタン・タイピング画面まで一気に変わります。買ったテーマは何度でも無料で着せ替えOK（別の端末でも引き継がれます）') + '</span></div>' +
        '<div class="theme-grid">';

      var shown = 0;
      Theme.list().forEach(function (t) {
        var has = owned.indexOf(t.id) >= 0;
        if (bag !== has) return;      // ショップ＝未購入のみ／所持アイテム＝所持分のみ
        shown += 1;
        html += UI._themeCard(t, { has: has, on: cur === t.id });
      });
      if (!shown) {
        html += '<p class="muted small empty-note">' +
          (bag ? 'まだ着せ替えテーマは持っていません。「🛒 ショップ」から買えます。' : '新しい着せ替えテーマはありません。全部そろっています🎉') +
          '</p>';
      }

      html += '</div>';
      panel.innerHTML = html;
      return panel;
    },

    /* ---------- ガチャ（ショップ内） ---------- */
    buildGachaPanel: function () {
      var p = Store.profile;
      var coins = Math.round(p.coins || 0);
      var panel = document.createElement('div');
      panel.className = 'panel shop-panel gacha-panel';

      var hasLimited = Gacha.list().some(function (g) {
        return g.entries.some(function (e) { return e.limited; });
      });
      var html = '<div class="panel-head"><h2>🎰 ガチャ</h2>' +
        '<span class="muted tiny">所持コイン（新規登録プレゼントの配布コインもOK）で回せます。' +
        (hasLimited ? '⏰ 期間限定アイテムもガチャなら当たる！' : '🎮 プレイ獲得コイン専用のアイテムもガチャなら当たる！') +
        '</span></div>' +
        '<div class="gacha-grid">';

      Gacha.list().forEach(function (g) {
        var can1 = coins >= g.unit;
        var can10 = coins >= g.multi;
        var ssr = g.entries.filter(function (e) { return e.rarity === 'SSR'; });
        var save = g.unit * 10 - g.multi;

        html += '<div class="gacha-card gacha-' + g.id + '">' +
          '<div class="gacha-head"><span class="gacha-emoji">' + g.icon + '</span>' +
            '<span class="gacha-title"><b>' + esc(g.name) + '</b><small>' + esc(g.desc) + '</small></span></div>' +
          '<div class="gacha-ssr"><span class="gr-badge tier-ssr">SSR</span>' +
            ssr.map(function (e) {
              return '<span class="gacha-ssr-item">' + esc(e.name) + '<em>' + e.price.toLocaleString() + '🪙</em></span>';
            }).join('') + '</div>' +
          '<div class="gacha-note">' +
            (g.kind === 'gear'
              ? '当たるたびに残り使用回数 +' + Gear.USES_PER_BUY + '回'
              : '所持済みは <b>' + Gacha.refundText(g) + '🪙</b> 還元') +
            ' ・ <button class="gacha-rate-link" data-gacha-rates="' + g.id + '">提供割合を見る</button>' +
          '</div>' +
          '<div class="gacha-btns">' +
            '<button class="btn btn-sm btn-primary" data-gacha="' + g.id + '|1"' + (can1 ? '' : ' disabled') + '>1回 ' + g.unit.toLocaleString() + ' 🪙</button>' +
            '<button class="btn btn-sm btn-primary" data-gacha="' + g.id + '|10"' + (can10 ? '' : ' disabled') + '>10連 ' + g.multi.toLocaleString() + ' 🪙<em class="gacha-save">' + save.toLocaleString() + 'お得</em></button>' +
          '</div></div>';
      });

      html += '</div>';
      panel.innerHTML = html;
      return panel;
    },

    /** ガチャの確認ポップアップ（ここではコインを減らさない） */
    runGacha: function (typeId, count) {
      if (global.Gacha) Gacha.refresh();
      var def = Gacha.find(typeId);
      if (!def) return;
      var n = count === 10 ? 10 : 1;
      var cost = n === 10 ? def.multi : def.unit;
      var coins = Math.round(Store.profile.coins || 0);
      if (coins < cost) {
        UI.toast('コインが足りません（あと ' + (cost - coins).toLocaleString() + ' 🪙）');
        return;
      }

      UI.modal({
        title: '🎰 ' + def.name,
        html: '<p class="gacha-confirm">' + esc(def.name) + 'を' + (n === 10 ? '10連' : '1回') +
            '（<b>' + cost.toLocaleString() + ' 🪙</b>）引きますか？</p>' +
          '<p class="muted tiny gacha-confirm-sub">所持コイン ' + coins.toLocaleString() + ' 🪙 → ' +
            (coins - cost).toLocaleString() + ' 🪙' +
            (def.kind === 'gear'
              ? '（装備は当たるたびに残り使用回数 +' + Gear.USES_PER_BUY + '回）'
              : '（所持済みは ' + Gacha.refundText(def) + ' 🪙 還元）') + '</p>',
        actions: [
          { label: '引く！', cls: 'btn-primary', onClick: function () { UI._rollGacha(def, n); } },
          { label: 'キャンセル' }
        ]
      });
    },

    /** 抽選中の演出 → 結果モーダル */
    _rollGacha: function (def, n) {
      var cost = n === 10 ? def.multi : def.unit;
      var coins = Math.round(Store.profile.coins || 0);
      if (coins < cost) {
        UI.toast('コインが足りません（あと ' + (cost - coins).toLocaleString() + ' 🪙）');
        return;
      }

      var box = $('modal');

      // 抽選中の演出（ドキドキ）
      var strip = [];
      var pool = Gacha.sortedEntries(def);
      for (var i = 0; i < 14; i++) {
        strip.push(pool[Math.floor(Math.random() * pool.length)].name);
      }
      UI.modal({
        title: '🎰 ' + def.name + '（' + (n === 10 ? '10連' : '1回') + '）',
        html: '<div class="gacha-roll">' +
          '<div class="gacha-reel"><div class="gacha-reel-track">' +
            strip.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') +
          '</div></div>' +
          '<p class="gacha-roll-text">抽選中<span class="dots">…</span></p></div>',
        actions: []
      });
      if (box) box.classList.add('gacha-rolling');

      var r = Store.rollGacha(def.id, n);
      if (!r.ok) {
        if (box) box.classList.remove('gacha-rolling');
        UI.closeModal();
        UI.toast(r.error);
        return;
      }

      var best = Gacha.bestTier(r.results);
      var delay = best === 'SSR' ? 1600 : (best === 'SR' ? 1200 : 850);
      setTimeout(function () {
        if (box) box.classList.remove('gacha-rolling');
        UI.showGachaResult(def, r);
        UI.renderShop();
        UI.renderHeader();
        UI.renderRanking();
      }, delay);
    },

    _gachaThumb: function (x) {
      if (x.kind === 'icon') {
        return '<span class="ic-thumb gr-ic">' + Icon.html(x.id, Store.profile.name) + '</span>';
      }
      if (x.kind === 'title') {
        var t = Title.find(x.id);
        var tone = t && t.variant && t.variant !== 'normal' ? ' is-' + t.variant : '';
        return '<span class="gr-emoji tag-tone' + tone + '">🏷</span>';
      }
      var f = Gear.findAny(x.id);
      return '<span class="gr-emoji">' + (f ? esc(f.item.icon) : '⚔️') + '</span>';
    },

    showGachaResult: function (def, r) {
      var best = Gacha.bestTier(r.results);
      var songNew = r.results.some(function (x) {
        var t = x.kind === 'title' ? Title.find(x.id) : null;
        return x.isNew && t && t.song;
      });

      var html = '<div class="gacha-summary">' +
        '<span>' + (r.count === 10 ? '10連' : '1回') + ' <b>' + r.cost.toLocaleString() + '🪙</b></span>' +
        (r.refund ? '<span class="gs-refund">残念賞の還元 +' + r.refund.toLocaleString() + '🪙</span>' : '') +
        '<span class="gs-coins">のこり ' + r.coins.toLocaleString() + '🪙</span></div>';

      html += '<div class="gacha-results">';
      r.results.forEach(function (x, i) {
        var tag, tagCls;
        if (x.kind === 'gear') {
          tag = '+' + Gear.USES_PER_BUY + '回（残り' + x.left + '回）'; tagCls = 'is-uses';
          if (x.isNew) { tag = 'NEW! / +' + Gear.USES_PER_BUY + '回'; tagCls = 'is-new'; }
        } else if (x.isNew) {
          tag = 'NEW!'; tagCls = 'is-new';
        } else {
          tag = '還元 +' + (x.refund || 0).toLocaleString() + '🪙'; tagCls = 'is-dupe';
        }

        html += '<div class="gacha-result ' + Gacha.TIERS[x.rarity].cls + '" style="animation-delay:' + (i * (r.count > 5 ? 70 : 110)) + 'ms">' +
          '<span class="gr-badge ' + Gacha.TIERS[x.rarity].cls + '">' + x.rarity + '</span>' +
          '<span class="gr-thumb">' + UI._gachaThumb(x) + '</span>' +
          '<span class="gr-main"><b>' + esc(x.name) + '</b>' +
            '<small>' + (x.price ? x.price.toLocaleString() + '🪙相当' : '') + '</small></span>' +
          '<span class="gr-tag ' + tagCls + '">' + esc(tag) + '</span></div>';
      });
      html += '</div>';

      if (songNew) {
        html += '<label class="field gacha-song-field"><span>好きな曲名（24文字まで・あとから変更できます）</span>' +
          '<input id="gacha-song" maxlength="24" value="' + Title.esc(Store.favoriteSong()) + '" placeholder="曲名を入力"></label>';
      }

      /* 「もう1回」は引いた回数と同じ回数で引く（1回→1回、10連→10連） */
      var again = r.count === 10 ? 10 : 1;
      var againCost = again === 10 ? def.multi : def.unit;
      var canAgain = (r.coins || 0) >= againCost;

      var actions = [{
        label: songNew ? '受け取る' : 'とじる', cls: 'btn-primary',
        onClick: function () {
          if (!songNew) return;
          var el = $('gacha-song');
          var song = Title.cleanSong(el ? el.value : '');
          if (!song) { UI.toast('曲名はあとからショップで設定できます'); return; }
          Store.setFavoriteSong(song);
          UI.renderShop(); UI.renderHeader(); UI.renderRanking();
        }
      }, {
        label: again === 10 ? 'もう1回（10連 ' + againCost.toLocaleString() + '🪙）' : 'もう1回',
        cls: 'btn-ghost', disabled: !canAgain,
        onClick: function () { UI.runGacha(def.id, again); }
      }];

      UI.modal({ title: '🎉 ガチャ結果', html: html, actions: actions });
      var box = $('modal');
      if (box) {
        box.classList.add('gacha-done');
        if (best === 'SSR') box.classList.add('gacha-hit-ssr');
        else if (best === 'SR') box.classList.add('gacha-hit-sr');
      }
      Sfx.play(best === 'SSR' || best === 'SR' ? 'win' : 'join');
    },

    /** 提供割合（確率一覧） */
    showGachaRates: function (typeId) {
      var def = Gacha.find(typeId);
      if (!def) return;

      var html = '<div class="gacha-rates-head">' +
        '<span>' + def.icon + ' ' + esc(def.name) + '</span>' +
        '<span class="grh-price">1回 ' + def.unit.toLocaleString() + '🪙 ／ 10連 ' + def.multi.toLocaleString() + '🪙</span></div>' +
        '<p class="muted tiny">合計 100%。価格が高いアイテムほど当たりにくくなっています。' +
        (def.kind === 'gear' ? '装備は当たるたびに残り使用回数 +' + Gear.USES_PER_BUY + '回。' : '所持済み（重複）はレア度別に ' + Gacha.refundText(def) + '🪙 還元。') + '</p>' +
        '<div class="gacha-rates">';

      Gacha.tierRows(def).forEach(function (t) {
        var tier = Gacha.TIERS[t.rarity];
        html += '<div class="gr-tier">' +
          '<div class="gr-tier-head"><span class="gr-badge ' + tier.cls + '">' + tier.id + '</span>' +
            '<span class="gr-tier-name">' + tier.note + '（' + t.count + '種）</span>' +
            '<span class="gr-tier-refund">重複 ' + Gacha.refundOf(t.rarity).toLocaleString() + '🪙</span>' +
            '<span class="gr-tier-pct">' + t.percent.toFixed(1) + '%</span></div>';
        Gacha.sortedEntries(def).filter(function (e) { return e.rarity === t.rarity; }).forEach(function (e) {
          html += '<div class="gr-item"><span class="gr-item-name">' + esc(e.name) + '</span>' +
            '<span class="gr-item-price">' + e.price.toLocaleString() + '🪙</span>' +
            '<span class="gr-item-pct">' + Gacha.pct(e).toFixed(1) + '%</span></div>';
        });
        html += '</div>';
      });

      html += '</div>';
      UI.modal({ title: '🎲 提供割合', html: html, actions: [{ label: 'とじる', cls: 'btn-primary' }] });
    },

    /* ---------- バッジ（🎁 未受取 / 📋 達成未受取） ---------- */
    refreshBadges: function (force) {
      var mc = Store.missionClaimableCount();
      var mb = $('mission-badge');
      if (mb) { mb.textContent = mc; mb.hidden = mc <= 0; }

      // プレゼントは通信が入るので 15 秒に1回まで（force で即時）
      var now = Date.now();
      if (!force && this._giftAt && now - this._giftAt < 15000) return;
      this._giftAt = now;
      Store.loadPresents().then(function (list) {
        var n = list.filter(function (g) { return !g.claimed; }).length;
        UI._presentUnclaimed = n;
        ['present-badge', 'present-badge-home'].forEach(function (id) {
          var el = $(id);
          if (el) { el.textContent = n > 9 ? '9+' : n; el.hidden = n <= 0; }
        });
      });
    },

    /* ---------- 🎁 プレゼントボックス ---------- */
    openPresents: function () {
      UI.modal({
        title: '🎁 プレゼントボックス',
        html: '<p class="muted small">読み込み中…</p>',
        actions: [{ label: 'とじる' }]
      });
      Store.loadPresents().then(function (list) {
        UI._renderPresents(list);
      });
    },

    _renderPresents: function (list) {
      var isDev = Store.isFounder(Store.currentUser);
      var unclaimed = list.filter(function (g) { return !g.claimed; });
      var claimed = list.filter(function (g) { return g.claimed && !g.hidden; });

      var html = '';
      if (!list.length) {
        html += '<p class="muted small">いまは新しいプレゼントはありません。ミッションやガチャもチェックしてみよう！</p>';
      }

      if (unclaimed.length) {
        html += '<div class="gift-toolbar"><span>未受取 <b>' + unclaimed.length + '</b>件</span>' +
          '<button class="btn btn-sm btn-primary" id="gift-claim-all">まとめて受け取る</button></div>';
        html += '<div class="gift-list">';
        unclaimed.forEach(function (g) { html += UI._giftCard(g, true); });
        html += '</div>';
      }

      if (claimed.length) {
        html += '<details class="gift-claimed"><summary>受取済み（' + claimed.length + '件）</summary>' +
          '<div class="gift-claimed-head">' +
            '<span class="muted tiny">履歴から消しても、同じプレゼントを二重に受け取ることはできません（受取情報は保存されたままです）。</span>' +
            '<button class="btn btn-sm btn-ghost btn-danger-ghost" id="gift-hide-all">受取履歴をすべて消す</button>' +
          '</div>' +
          '<div class="gift-list">';
        claimed.forEach(function (g) { html += UI._giftCard(g, false, true); });
        html += '</div></details>';
      }

      var hiddenCount = Store.hiddenPresentCount();
      if (hiddenCount) {
        html += '<p class="muted tiny gift-hidden-note">非表示にした受取履歴：' + hiddenCount + '件</p>';
      }

      if (isDev) {
        html += '<div class="gift-admin">' +
          '<div class="gift-admin-btns">' +
            '<button class="btn btn-sm btn-primary" id="gift-send-open">🎁 運営プレゼントを送る</button>' +
            '<button class="btn btn-sm btn-ghost" id="gift-admin-open">⚖️ ユーザー管理</button>' +
          '</div>' +
          '<p class="muted tiny">公式アカウント（@' + esc(Store.accountName()) + '）だけに表示されます。プレゼント送信と、コイン・アイテムの没収／公式バッジの付与ができます。</p></div>';
      }

      var actions = [{ label: 'とじる', cls: 'btn-ghost' }];
      if (unclaimed.length > 1) {
        actions.unshift({ label: 'まとめて受け取る', cls: 'btn-primary', onClick: function () { UI.claimPresents(unclaimed.map(function (g) { return g.cid; })); } });
      }
      UI.modal({ title: '🎁 プレゼントボックス', html: html, actions: actions });

      Array.prototype.forEach.call(document.querySelectorAll('[data-claim-gift]'), function (b) {
        b.addEventListener('click', function () {
          UI.claimPresents([b.getAttribute('data-claim-gift')]);
        });
      });
      if ($('gift-claim-all')) {
        $('gift-claim-all').addEventListener('click', function () {
          UI.claimPresents(unclaimed.map(function (g) { return g.cid; }));
        });
      }
      if ($('gift-send-open')) {
        $('gift-send-open').addEventListener('click', function () { UI.openPresentForm(); });
      }
      if ($('gift-admin-open')) {
        $('gift-admin-open').addEventListener('click', function () { UI.openUserAdmin(); });
      }

      // 受取履歴を1件ずつ消す
      Array.prototype.forEach.call(document.querySelectorAll('[data-hide-gift]'), function (b) {
        b.addEventListener('click', function () {
          var r = Store.hidePresents([b.getAttribute('data-hide-gift')]);
          if (!r.ok) { UI.toast(r.error); return; }
          UI.toast('受取履歴から消しました');
          Store.loadPresents().then(function (list) { UI._renderPresents(list); });
        });
      });

      // 受取履歴をまとめて消す（確認あり）
      if ($('gift-hide-all')) {
        $('gift-hide-all').addEventListener('click', function () {
          UI.modal({
            title: '受取履歴をすべて消しますか？',
            html: '<p class="muted small">受取済みの履歴をすべて非表示にします。コインやアイテムはそのまま残り、同じプレゼントを二重に受け取ることもできません。</p>',
            actions: [
              { label: '消す', cls: 'btn-danger', onClick: function () {
                var r = Store.hideAllPresents();
                if (!r.ok) { UI.toast(r.error); UI.openPresents(); return; }
                UI.toast('受取履歴を' + r.count + '件消しました');
                Store.loadPresents().then(function (list) { UI._renderPresents(list); });
              } },
              { label: 'やめる', cls: 'btn-ghost', onClick: function () { UI.openPresents(); } }
            ]
          });
        });
      }
    },

    _giftCard: function (g, active, removable) {
      var rewards = Present.rewards(g);
      var rewardHtml = rewards.map(function (r) {
        return '<span class="gift-reward">' + r.icon + ' ' + esc(r.text) + '</span>';
      }).join('');
      var expHtml = (active && g.expiresAt)
        ? '<p class="gift-expiry">' + esc(Present.expiryText(g)) + ' — 過ぎると自動で廃棄されます</p>'
        : '';
      return '<div class="gift-card' + (active ? '' : ' is-claimed') + '">' +
        '<div class="gift-head"><span class="gift-icon">🎁</span>' +
          '<span class="gift-title"><b>' + esc(g.title) + '</b>' +
          '<small>' + (g.scope === 'global' ? '全員向け' : 'あなた宛') + (g.from ? ' · from @' + esc(g.from) : '') + '</small></span>' +
          (active
            ? '<button class="btn btn-sm btn-primary" data-claim-gift="' + g.cid + '">受け取る</button>'
            : '<span class="gift-done">受取済み</span>' +
              (removable
                ? '<button class="gift-del" data-hide-gift="' + esc(g.cid) + '" title="履歴から消す" aria-label="この履歴を消す">✕</button>'
                : '')) +
        '</div>' +
        (g.message ? '<p class="gift-msg">' + esc(g.message) + '</p>' : '') +
        (rewardHtml ? '<div class="gift-rewards">' + rewardHtml + '</div>' : '') +
        expHtml +
        '</div>';
    },

    claimPresents: function (cids) {
      var r = Store.claimPresents(cids);
      if (!r.ok) { UI.toast(r.error); return; }
      Sfx.play('join');
      var parts = [];
      if (r.coins) parts.push('+' + r.coins.toLocaleString() + '🪙');
      if (r.items.length) parts.push(r.items.join('、'));
      UI.toast('プレゼントを受け取りました' + (parts.length ? '：' + parts.join(' / ') : '') +
        (r.expired ? '（期限切れ ' + r.expired + '件は廃棄）' : ''));
      UI.renderHeader();
      UI.refreshBadges(true);   // 受取った直後に未受取バッジを即時更新
      Store.loadPresents().then(function (list) { UI._renderPresents(list); });
    },

    /** 運営プレゼント送信フォーム（公式アカウントのみ） */
    openPresentForm: function () {
      if (!Store.isFounder(Store.currentUser)) return;

      var iconOpts = Icon.forSale().filter(function (i) { return i.price > 0; })
        .map(function (i) { return '<option value="icon:' + i.id + '">🎨 ' + esc(i.name) + '（' + i.price.toLocaleString() + '）</option>'; }).join('');
      var titleOpts = Title.forSale().filter(function (t) { return t.price > 0; })
        .map(function (t) {
          var nm = t.song ? '好きな曲は' : t.name;
          return '<option value="title:' + t.id + '">🏷️ ' + esc(nm) + '（' + t.price.toLocaleString() + '）</option>';
        }).join('');
      var gearOpts = Gear.allIds().map(function (id) {
        var f = Gear.findAny(id);
        return f && f.item.price ? '<option value="gear:' + f.item.id + '">' + esc(f.item.icon + ' ' + f.item.name) + '（' + f.item.price.toLocaleString() + '）</option>' : '';
      }).join('');

      var html =
        '<div class="gift-form">' +
        '<label class="field"><span>宛先（ALL＝全員 / ユーザー名）</span>' +
          '<input id="gift-to" maxlength="16" value="ALL" placeholder="ALL または ユーザー名"></label>' +
        '<label class="field"><span>タイトル（30文字まで）</span>' +
          '<input id="gift-title" maxlength="30" placeholder="🎉 公開記念プレゼント"></label>' +
        '<label class="field"><span>メッセージ（200文字まで）</span>' +
          '<textarea id="gift-msg" maxlength="200" rows="3" placeholder="あそんでくれてありがとう！"></textarea></label>' +
        '<div class="gift-form-row">' +
          '<label class="field"><span>コイン（0〜100,000）</span><input id="gift-coins" type="number" min="0" max="100000" value="500"></label>' +
          '<label class="field"><span>コインの種類</span><select id="gift-coin-type"><option value="coins">配布コイン</option><option value="earned">プレイ獲得コイン（＋）</option></select></label>' +
        '</div>' +
        '<label class="field"><span>アイテム（任意・1つ）</span><select id="gift-item"><option value="">なし</option>' +
          '<optgroup label="🎨 アイコン">' + iconOpts + '</optgroup>' +
          '<optgroup label="🏷️ 称号">' + titleOpts + '</optgroup>' +
          '<optgroup label="⚔️ 装備">' + gearOpts + '</optgroup></select></label>' +
        '<div class="gift-form-row">' +
          '<label class="field"><span>受取期限（過ぎたら自動で廃棄）</span>' +
            '<select id="gift-expiry">' +
              '<option value="0">期限なし</option>' +
              '<option value="1">1日後</option>' +
              '<option value="3">3日後</option>' +
              '<option value="7">7日後</option>' +
              '<option value="14">14日後</option>' +
              '<option value="30">30日後</option>' +
              '<option value="custom">日数を指定</option>' +
            '</select></label>' +
          '<label class="field" id="gift-expiry-days-wrap" hidden><span>日数（1〜365）</span>' +
            '<input id="gift-expiry-days" type="number" min="1" max="365" value="3"></label>' +
        '</div>' +
        '<p class="gift-expiry-preview" id="gift-expiry-preview"></p>' +
        '<label class="gift-check" id="gift-newusers-wrap">' +
          '<input type="checkbox" id="gift-newusers" checked>' +
          '<span><b>送信後に新しく登録したユーザーにも配布する</b>' +
          '<small>OFFにすると、いま登録している人にだけ届きます（全員宛のときだけ使えます）</small></span></label>' +
        '<p class="muted tiny" id="gift-form-msg"></p>' +
        '<details class="gift-global"><summary>📮 配信中の全員プレゼントを見る／消す</summary>' +
          '<div id="gift-global-body"><p class="muted tiny">読み込み中…</p></div></details>' +
        '</div>';

      UI.modal({
        title: '🎁 運営プレゼントを送る',
        html: html,
        actions: [
          { label: '送信する', cls: 'btn-primary', onClick: function () { UI._sendPresent(); } },
          { label: 'キャンセル', cls: 'btn-ghost', onClick: function () { UI.openPresents(); } }
        ]
      });

      // 受取期限の選択・プレビューと、新規ユーザー配布のON/OFF
      var expSel = $('gift-expiry');
      var expDays = $('gift-expiry-days');
      function chosenDays() {
        if (!expSel) return 0;
        if (expSel.value === 'custom') return Math.round(Number(expDays && expDays.value) || 0);
        return Math.round(Number(expSel.value) || 0);
      }
      function refreshExpiry() {
        var wrap = $('gift-expiry-days-wrap');
        if (wrap) wrap.hidden = !(expSel && expSel.value === 'custom');
        var pv = $('gift-expiry-preview');
        if (!pv) return;
        var d = chosenDays();
        if (!d) {
          pv.classList.remove('is-warn');
          pv.textContent = '期限なし：いつでも受け取れます';
          return;
        }
        if (d < 1 || d > 365) {
          pv.classList.add('is-warn');
          pv.textContent = '日数は1〜365の範囲で入れてください';
          return;
        }
        pv.classList.remove('is-warn');
        pv.textContent = Present.expiryText({ expiresAt: Present.endOfDayAfter(d) }) +
          ' — 過ぎると自動で廃棄されます';
      }
      function refreshNewUsers() {
        var isAll = String($('gift-to') ? $('gift-to').value.trim() : '').toUpperCase() === 'ALL';
        var wrap = $('gift-newusers-wrap');
        var cb = $('gift-newusers');
        if (wrap) wrap.classList.toggle('is-off', !isAll);
        if (cb) cb.disabled = !isAll;
      }
      if (expSel) expSel.addEventListener('change', refreshExpiry);
      if (expDays) expDays.addEventListener('input', refreshExpiry);
      if ($('gift-to')) $('gift-to').addEventListener('input', refreshNewUsers);
      refreshExpiry();
      refreshNewUsers();
      UI._renderGlobalPresents();
    },

    /** 配信中の全員プレゼント一覧（期限・新規配布の状態・削除） */
    _renderGlobalPresents: function () {
      var box = $('gift-global-body');
      if (!box) return;
      Store.loadGlobalPresents().then(function (list) {
        var el = $('gift-global-body');
        if (!el) return;
        if (!list.length) {
          el.innerHTML = '<p class="muted tiny">配信中の全員プレゼントはありません。</p>';
          return;
        }
        var now = Present.now();
        var html = '';
        list.forEach(function (g) {
          var rewards = Present.rewards(g).map(function (r) { return r.text; }).join(' / ') || 'メッセージのみ';
          var exp = g.expiresAt
            ? ('⏰ ' + Present.jstText(g.expiresAt) + 'まで' + (Present.isExpired(g, now) ? '（期限切れ）' : ''))
            : '期限なし';
          var newu = g.allowNewUsers === false ? '新規配布OFF' : '新規配布ON';
          html += '<div class="gift-global-row">' +
            '<div class="gift-global-main"><b>' + esc(g.title) + '</b>' +
              '<small>' + esc(rewards) + '</small>' +
              '<small class="gift-global-state">' + esc(exp + ' · ' + newu) + '</small></div>' +
            '<button class="btn btn-sm btn-ghost btn-danger-ghost" data-del-global="' + esc(g.id) + '">削除</button>' +
          '</div>';
        });
        el.innerHTML = html;
        Array.prototype.forEach.call(el.querySelectorAll('[data-del-global]'), function (b) {
          b.addEventListener('click', function () {
            UI._confirmDeleteGlobal(b.getAttribute('data-del-global'));
          });
        });
      });
    },

    _confirmDeleteGlobal: function (id) {
      UI.modal({
        title: 'この全員プレゼントを消しますか？',
        html: '<p class="muted small">まだ受け取っていない人のプレゼントボックスからも消えます（受け取り済みの人のコインやアイテムは消えません）。元に戻せません。</p>',
        actions: [
          { label: '消す', cls: 'btn-danger', onClick: function () {
            Store.deleteGlobalPresent(id).then(function () {
              UI.toast('プレゼントを削除しました');
              UI.openPresentForm();
            }).catch(function (e) {
              UI.toast(e && e.message ? e.message : '削除できませんでした');
              UI.openPresentForm();
            });
          } },
          { label: 'やめる', cls: 'btn-ghost', onClick: function () { UI.openPresentForm(); } }
        ]
      });
    },

    _sendPresent: function () {
      var to = $('gift-to') ? $('gift-to').value.trim() : 'ALL';
      var title = $('gift-title') ? $('gift-title').value.trim() : '';
      var msg = $('gift-msg') ? $('gift-msg').value.trim() : '';
      var coins = $('gift-coins') ? $('gift-coins').value : 0;
      var coinType = $('gift-coin-type') ? $('gift-coin-type').value : 'coins';
      var item = $('gift-item') ? $('gift-item').value : '';
      var msgEl = $('gift-form-msg');
      var isAll = String(to || 'ALL').toUpperCase() === 'ALL';

      if (!title) { if (msgEl) msgEl.textContent = 'タイトルを入れてください'; return; }

      // 受取期限（N日後の 23:59:59 JST。0＝期限なし）
      var expSel = $('gift-expiry') ? $('gift-expiry').value : '0';
      var days = expSel === 'custom'
        ? Math.round(Number($('gift-expiry-days') ? $('gift-expiry-days').value : 0) || 0)
        : Math.round(Number(expSel) || 0);
      if (expSel === 'custom' && (days < 1 || days > 365)) {
        if (msgEl) msgEl.textContent = '日数は1〜365の範囲で入れてください';
        return;
      }
      var expiresAt = days > 0 ? Present.endOfDayAfter(days) : null;
      var allowNewUsers = isAll ? !!($('gift-newusers') && $('gift-newusers').checked) : true;

      var draft = {
        title: title, message: msg, coins: Number(coins) || 0, coinType: coinType,
        iconId: '', titleId: '', gearId: '', gearUses: Gear.USES_PER_BUY,
        expiresAt: expiresAt, allowNewUsers: allowNewUsers, createdAt: Present.now()
      };
      if (item.indexOf('icon:') === 0) draft.iconId = item.slice(5);
      else if (item.indexOf('title:') === 0) draft.titleId = item.slice(6);
      else if (item.indexOf('gear:') === 0) draft.gearId = item.slice(5);

      if (msgEl) msgEl.textContent = '送信中…';
      Store.sendPresent(to, draft).then(function (r) {
        Sfx.play('win');
        var parts = [isAll ? '全員' : '@' + to];
        if (expiresAt) parts.push(Present.jstText(expiresAt) + 'まで');
        if (isAll && !allowNewUsers) parts.push('新規ユーザーは対象外');
        UI.toast('プレゼントを送りました（' + parts.join('・') + '）');
        UI.openPresents();
      }).catch(function (e) {
        if (msgEl) msgEl.textContent = e && e.message ? e.message : '送信できませんでした';
      });
    },

    /* ---------- ⚖️ ユーザー管理（公式アカウント専用：没収・バッジ付与） ---------- */
    openUserAdmin: function (username) {
      if (!Store.isFounder(Store.currentUser)) return;
      var html =
        '<div class="admin-form">' +
          '<label class="field"><span>対象のユーザー名</span>' +
            '<input id="admin-user" maxlength="16" value="' + esc(username || '') + '" placeholder="例: syouma"></label>' +
          '<button class="btn btn-sm btn-primary" id="admin-load">読み込む</button>' +
        '</div>' +
        '<div id="admin-body"></div>';
      UI.modal({ title: '⚖️ ユーザー管理', html: html, actions: [{ label: 'とじる', cls: 'btn-ghost', onClick: function () { UI.openPresents(); } }] });
      if ($('admin-load')) {
        $('admin-load').addEventListener('click', function () {
          var v = $('admin-user') ? $('admin-user').value.trim() : '';
          UI._adminLoad(v);
        });
      }
      if (username) UI._adminLoad(username);
    },

    _adminLoad: function (username) {
      var host = $('admin-body');
      if (host) host.innerHTML = '<p class="muted small">読み込み中…</p>';
      Store.adminLoadUser(username).then(function (info) {
        UI._adminInfo = info;
        UI._adminUsername = info.user;
        UI._renderUserAdmin(info);
      }).catch(function (e) {
        if (host) host.innerHTML = '<p class="del-err">' + esc(e.message || '読み込めませんでした') + '</p>';
      });
    },

    _renderUserAdmin: function (info) {
      var host = $('admin-body');
      if (!host) return;
      var kind = Store.badgeOf(info.verifiedBadge, Store.isFounder(info.user));
      var badgeName = { gold: '🟨 金バッジ', blue: '🔵 青バッジ', red: '🔴 赤バッジ', green: '🟢 緑バッジ' }[kind] || 'なし';

      var icons = info.ownedIcons.filter(function (id) { var it = Icon.find(id); return it && it.price > 0; });
      var titles = info.ownedTitles.filter(function (id) { var t = Title.find(id); return t && t.price > 0; });
      var gear = info.ownedGear.filter(function (id) { var f = Gear.findAny(id); return f && f.item.price > 0; });

      var html =
        '<div class="admin-target">' +
          '<b>@' + esc(info.user) + '</b> ' + esc(info.nickname || '') +
          '<small>Lv.' + info.level + ' · ' + Number(info.xp).toLocaleString() + ' XP</small>' +
          '<small>所持コイン <b>' + info.coins.toLocaleString() + '🪙</b>（うちプレイ獲得 ' + info.earnedCoins.toLocaleString() + '🪙）</small>' +
          '<small>現在のバッジ：' + badgeName + '</small>' +
        '</div>' +

        '<div class="admin-sec"><div class="admin-sec-head">✅ 公式認証バッジ</div>' +
          '<div class="admin-actions">' +
            '<button class="btn btn-sm btn-ghost" data-badge="none">なし（解除）</button>' +
            '<button class="btn btn-sm btn-primary" data-badge="blue">🔵 青バッジ</button>' +
            '<button class="btn btn-sm" data-badge="gold" style="background:linear-gradient(135deg,#ffe08a,#f5a524);color:#3a2400">🟨 金バッジ</button>' +
            '<button class="btn btn-sm" data-badge="red" style="background:linear-gradient(135deg,#ff8f97,#f4212e);color:#fff">🔴 赤バッジ</button>' +
            '<button class="btn btn-sm" data-badge="green" style="background:linear-gradient(135deg,#7ef0b8,#00ba7c);color:#04281b">🟢 緑バッジ</button>' +
          '</div></div>' +

        '<div class="admin-sec"><div class="admin-sec-head">🪙 コイン没収</div>' +
          '<div class="admin-row">' +
            '<input id="admin-coins" type="number" min="0" max="999999" value="1000" class="admin-num">' +
            '<button class="btn btn-sm btn-ghost" id="admin-coins-all">全額</button>' +
          '</div>' +
          '<label class="admin-check"><input type="checkbox" id="admin-earned-too"> プレイ獲得コイン（earnedCoins）も同額減らす</label>' +
          '<button class="btn btn-sm btn-danger" id="admin-coins-go">コインを没収する</button>' +
        '</div>' +

        '<div class="admin-sec"><div class="admin-sec-head">🎒 アイテム没収</div>';

      if (!icons.length && !titles.length && !gear.length) {
        html += '<p class="muted small">没収できる有料アイテムを持っていません。</p>';
      } else {
        if (icons.length) {
          html += '<div class="admin-group"><span class="admin-group-name">🎨 アイコン</span>';
          icons.forEach(function (id) {
            var it = Icon.find(id);
            html += '<label class="admin-check"><input type="checkbox" data-strip-icon="' + id + '"> ' + esc(it.name) + '</label>';
          });
          html += '</div>';
        }
        if (titles.length) {
          html += '<div class="admin-group"><span class="admin-group-name">🏷️ 称号</span>';
          titles.forEach(function (id) {
            var t = Title.find(id);
            var nm = t.song ? '好きな曲は' : t.name;
            html += '<label class="admin-check"><input type="checkbox" data-strip-title="' + id + '"> ' + esc(nm) + (info.record.equippedTitle === id ? '（装備中）' : '') + '</label>';
          });
          html += '</div>';
        }
        if (gear.length) {
          html += '<div class="admin-group"><span class="admin-group-name">⚔️ 装備</span>';
          gear.forEach(function (id) {
            var f = Gear.findAny(id);
            var uses = info.gearUses && typeof info.gearUses[id] === 'number' ? info.gearUses[id] : 0;
            html += '<label class="admin-check"><input type="checkbox" data-strip-gear="' + id + '"> ' + esc(f.item.icon + ' ' + f.item.name) +
              ' <small class="muted">（残り' + uses + '回）</small></label>';
          });
          html += '</div>';
        }
        html += '<button class="btn btn-sm btn-danger" id="admin-items-go">選択したアイテムを没収する</button>';
      }

      html += '</div><p class="muted tiny">没収は即座にクラウド（/users/' + esc(info.key) + '）に反映され、対象のユーザーは再読み込み・ログイン後にその状態になります。</p>';

      host.innerHTML = html;

      Array.prototype.forEach.call(host.querySelectorAll('[data-badge]'), function (b) {
        b.addEventListener('click', function () {
          UI._adminSetBadge(b.getAttribute('data-badge'));
        });
      });
      if ($('admin-coins-all')) {
        $('admin-coins-all').addEventListener('click', function () {
          if ($('admin-coins') && UI._adminInfo) $('admin-coins').value = UI._adminInfo.coins;
          var cb = $('admin-earned-too');
          if (cb) cb.checked = true;
        });
      }
      if ($('admin-coins-go')) {
        $('admin-coins-go').addEventListener('click', function () {
          var n = $('admin-coins') ? Number($('admin-coins').value) : 0;
          if (!n || n <= 0) { UI.toast('没収する枚数を入れてください'); return; }
          UI._adminStrip({ coins: n, earnedToo: !!( $('admin-earned-too') && $('admin-earned-too').checked ) });
        });
      }
      if ($('admin-items-go')) {
        $('admin-items-go').addEventListener('click', function () {
          var icons2 = [], titles2 = [], gear2 = [];
          Array.prototype.forEach.call(host.querySelectorAll('[data-strip-icon]'), function (c) { if (c.checked) icons2.push(c.getAttribute('data-strip-icon')); });
          Array.prototype.forEach.call(host.querySelectorAll('[data-strip-title]'), function (c) { if (c.checked) titles2.push(c.getAttribute('data-strip-title')); });
          Array.prototype.forEach.call(host.querySelectorAll('[data-strip-gear]'), function (c) { if (c.checked) gear2.push(c.getAttribute('data-strip-gear')); });
          if (!icons2.length && !titles2.length && !gear2.length) { UI.toast('没収するアイテムを選んでください'); return; }
          UI._adminStrip({ icons: icons2, titles: titles2, gear: gear2 });
        });
      }
    },

    _adminStrip: function (opts) {
      var user = UI._adminUsername;
      if (!user) return;
      Store.adminStrip(user, opts).then(function (r) {
        Sfx.play('attack');
        var msg = [];
        if (r.coinsTaken) msg.push(r.coinsTaken.toLocaleString() + '🪙');
        if (opts.icons && opts.icons.length) msg.push('アイコン' + opts.icons.length + '個');
        if (opts.titles && opts.titles.length) msg.push('称号' + opts.titles.length + '個');
        if (opts.gear && opts.gear.length) msg.push('装備' + opts.gear.length + '個');
        UI.toast('没収しました：' + msg.join(' / '));
        UI._adminLoad(user);
      }).catch(function (e) { UI.toast(e.message || '没収できませんでした'); });
    },

    _adminSetBadge: function (kind) {
      var user = UI._adminUsername;
      if (!user) return;
      Store.adminSetBadge(user, kind).then(function () {
        Sfx.play('join');
        var nm = { blue: '青', gold: '金', red: '赤', green: '緑' }[kind];
        UI.toast(kind === 'none' || !nm ? 'バッジを解除しました' : (nm + 'バッジを付けました'));
        UI._adminLoad(user);
        UI.renderHeader();
      }).catch(function (e) { UI.toast(e.message || '変更できませんでした'); });
    },

    /* ---------- 📋 ミッション ---------- */
    openMissions: function (tab) {
      UI._missionTab = tab === 'monthly' ? 'monthly' : (tab || UI._missionTab || 'daily');
      var t = UI._missionTab;
      var state = Store.missionsState();
      var canDaily = state.daily.items.filter(function (i) { return i.claimable; }).length;
      var canMonthly = state.monthly.items.filter(function (i) { return i.claimable; }).length;

      var html = '<div class="mission-tabs">' +
        '<button class="mtab' + (t === 'daily' ? ' is-on' : '') + '" data-mtab="daily">📅 デイリー' +
          (canDaily ? ' <span class="mtab-badge">' + canDaily + '</span>' : '') + '</button>' +
        '<button class="mtab' + (t === 'monthly' ? ' is-on' : '') + '" data-mtab="monthly">🗓️ マンスリー' +
          (canMonthly ? ' <span class="mtab-badge">' + canMonthly + '</span>' : '') + '</button>' +
        '</div>';

      var s = state[t];
      html += '<p class="muted tiny mission-period">' +
        (t === 'daily' ? '今日（' : '今月（') + s.label + '）のミッション。' +
        (t === 'daily' ? '日付が変わるとリセットされます。' : '月が変わるとリセットされます。') + '</p>';
      html += '<div class="mission-list">';
      s.items.forEach(function (it) {
        var pct = Math.round(it.progress / it.target * 100);
        var btn;
        if (it.claimed) btn = '<span class="mission-done">受取済み</span>';
        else if (it.claimable) btn = '<button class="btn btn-sm btn-primary" data-claim-mission="' + t + '|' + it.id + '">受け取る</button>';
        else btn = '<span class="mission-lock">' + it.progress.toLocaleString() + ' / ' + it.target.toLocaleString() + '</span>';
        html += '<div class="mission-card' + (it.claimable ? ' is-ready' : '') + (it.claimed ? ' is-claimed' : '') + '">' +
          '<div class="mission-head"><span class="mission-icon">' + it.icon + '</span>' +
            '<span class="mission-name"><b>' + esc(it.name) + '</b>' +
            '<small>' + esc(it.fieldLabel) + ' ・ 報酬 +' + it.reward.toLocaleString() + '🪙</small></span>' + btn + '</div>' +
          '<div class="mission-bar"><span style="width:' + pct + '%"></span></div></div>';
      });
      html += '</div>';
      html += '<p class="muted tiny">報酬は受け取ると所持コイン（プレイ獲得コインにも）に加算されます。</p>';

      UI.modal({ title: '📋 ミッション', html: html, actions: [{ label: 'とじる', cls: 'btn-ghost' }] });

      Array.prototype.forEach.call(document.querySelectorAll('[data-mtab]'), function (b) {
        b.addEventListener('click', function () { UI.openMissions(b.getAttribute('data-mtab')); });
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-claim-mission]'), function (b) {
        b.addEventListener('click', function () {
          var p = b.getAttribute('data-claim-mission').split('|');
          var r = Store.claimMission(p[0], p[1]);
          if (!r.ok) { UI.toast(r.error); return; }
          Sfx.play('levelup');
          UI.toast('ミッション達成！ +' + r.reward.toLocaleString() + '🪙 を受け取りました');
          UI.renderHeader();
          UI.refreshBadges();
          UI.openMissions(p[0]);
        });
      });
    },

    /* ---------- 称号（ショップ / 所持アイテム） ---------- */
    buildTitlePanel: function (mode) {
      var bag = mode === 'bag';
      var owned = Store.ownedTitles();
      var cur = Store.equippedTitle();
      var panel = document.createElement('div');
      panel.className = 'panel shop-panel title-panel';

      var html = '<div class="panel-head"><h2>' + (bag ? '🎒 所持している称号' : '🏷️ 称号') + '</h2>' +
        '<span class="muted tiny">' + (bag
          ? 'ワンタップで装備。装備するとヘッダー・ランキング・対戦画面に並びます'
          : '1回買うとずっと使えます。購入すると「🎒 所持アイテム」に移ります') + '</span></div>' +
        '<div class="title-grid">';

      var shown = 0;
      Title.list().forEach(function (t) {
        var has = owned.indexOf(t.id) >= 0;
        if (bag !== has) return;                  // ショップ＝未購入のみ／所持アイテム＝所持分のみ
        if (!bag && UI._isLimited(t)) return;     // 期間限定は「⏰ 期間限定」コーナーにまとめる
        if (!bag && global.Limited && !Limited.isActive(t)) return;
        shown += 1;
        html += UI._titleCard(t, { has: has, on: cur === t.id });
      });
      if (!shown) {
        html += '<p class="muted small empty-note">' +
          (bag ? 'まだ称号は持っていません。「🛒 ショップ」から買えます。' : '買える称号はありません。全部そろっています🎉') +
          '</p>';
      }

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

    /* ---------- アイコン（ショップ / 所持アイテム） ---------- */
    buildIconPanel: function (mode) {
      var bag = mode === 'bag';
      var p = Store.profile;
      var owned = Store.ownedIcons();
      var cur = Store.equippedIcon();
      var panel = document.createElement('div');
      panel.className = 'panel shop-panel icon-panel';

      var html = '<div class="panel-head"><h2>' + (bag ? '🎒 所持しているアイコン' : '🎨 アイコン') + '</h2>' +
        '<span class="muted tiny">' + (bag
          ? 'ワンタップで装備。装備すると、ヘッダー・ランキング・対戦画面に表示されます'
          : 'コインで購入・装備すると、ヘッダー・ランキング・対戦画面に表示されます。買ったアイコンは「🎒 所持アイテム」に移ります') + '</span></div>' +
        '<div class="icon-grid">';

      var shown = 0;
      Icon.list().forEach(function (it) {
        var has = owned.indexOf(it.id) >= 0;
        if (bag !== has) return;                  // ショップ＝未購入のみ／所持アイテム＝所持分のみ
        if (!bag && UI._isLimited(it)) return;    // 期間限定は「⏰ 期間限定」コーナーにまとめる
        if (!bag && global.Limited && !Limited.isActive(it)) return;
        shown += 1;
        html += UI._iconCard(it, { has: has, on: cur === it.id });
      });
      if (!shown) {
        html += '<p class="muted small empty-note">' +
          (bag ? 'まだアイコンは持っていません。' : '買えるアイコンはありません。全部そろっています🎉') +
          '</p>';
      }

      html += '</div>';
      panel.innerHTML = html;
      return panel;
    },

    /* ---------- ranking ---------- */
    renderRanking: function () {
      var p = Store.profile;
      var lv = Store.levelInfo(p.xp);
      var isSchool = Store.isSchoolAdmin(Store.currentUser);
      this.updateCloudStatus();

      if ($('my-name-input')) $('my-name-input').value = p.name;
      if ($('rank-user')) $('rank-user').textContent = '@' + (Store.accountName() || Store.currentUser || '');
      if ($('rank-avatar')) $('rank-avatar').innerHTML = Icon.html(Store.equippedIcon(), p.name);
      if ($('rank-lv')) {
        $('rank-lv').textContent = 'Lv.' + lv.level;
        $('rank-lv').style.display = isSchool ? 'none' : '';
      }
      if ($('rank-xp')) {
        $('rank-xp').textContent = p.xp.toLocaleString() + ' XP';
        $('rank-xp').style.display = isSchool ? 'none' : '';
      }
      if ($('rank-schooltag')) $('rank-schooltag').hidden = !isSchool;
      if ($('rank-best')) $('rank-best').textContent = 'BEST ' + (p.bestWpm || 0) + ' WPM';
      if ($('rank-verified')) {
        var rk = Store.myBadge();
        $('rank-verified').className = badgeCls(rk);
        $('rank-verified').innerHTML = rk ? UI.verifiedSVG(rk) : '';
        $('rank-verified').hidden = !rk;
      }
      if ($('rank-devtag')) $('rank-devtag').hidden = !Store.isFounder(Store.currentUser);
      if ($('rank-lvbar')) $('rank-lvbar').style.width = Math.round(lv.ratio * 100) + '%';
      if ($('rank-lvbar-box')) $('rank-lvbar-box').style.display = isSchool ? 'none' : '';
      if ($('my-friend-code')) $('my-friend-code').textContent = p.id;
      if ($('rank-school-name')) {
        $('rank-school-name').textContent = Store.schoolName() ? '🏫 ' + Store.schoolName() : '🏫 未所属';
      }
      if ($('rank-title')) $('rank-title').innerHTML = Title.html(Store.equippedTitle(), Store.favoriteSong());

      var rows = [{ me: true, id: p.id, user: Store.accountName() || Store.currentUser || '', name: p.name, xp: p.xp, level: lv.level, wpm: p.bestWpm, isDev: Store.isFounder(Store.currentUser), school: isSchool, verified: Store.profile.verifiedBadge || Store.myBadge(), icon: Store.equippedIcon(), title: Store.equippedTitle(), titleSong: Store.favoriteSong() }];
      Store.friends.forEach(function (f) {
        rows.push({ me: false, id: f.id, user: f.user, name: f.name, xp: f.xp, level: f.level || Store.levelInfo(f.xp).level, wpm: f.wpm || 0, isDev: !!f.isDev, school: Store.isSchoolAdmin(f.user), verified: f.verifiedBadge || '', updated: f.updated, icon: f.icon || Icon.DEFAULT, title: f.title || '', titleSong: f.titleSong || '' });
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
          (UI.nameBadges(r.isDev, r.verified, !!r.school)) +
          (r.title ? ' ' + Title.html(r.title, r.titleSong) : '') +
          '</span>' +
          '<span class="rk-meta">' + (r.school ? '' : 'Lv.' + r.level + ' · ') +
            (r.me ? '@' + esc(Store.accountName() || r.id) : (r.user ? '@' + esc(r.user) : esc(r.id))) +
            (r.wpm ? ' · BEST ' + r.wpm + ' WPM' : '') + '</span></span>' +
          (r.school ? '' : '<span class="rk-xp">' + Number(r.xp).toLocaleString() + ' XP</span>');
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
      if ($('school-me-box')) $('school-me-box').hidden = !joined;
      if ($('school-filter-box')) $('school-filter-box').hidden = !joined;
      UI.syncSchoolSelects();
      if (!joined) { if ($('school-rank-list')) $('school-rank-list').innerHTML = ''; return; }

      var host = $('school-rank-list');
      if (host) host.innerHTML = '<p class="muted small">読み込み中…</p>';
      Store.fetchSchoolMembers(Store.schoolCode()).then(function (rows) {
        UI.renderSchoolRows(rows);
      });
    },

    /** 組の選択肢を学年に合わせる（3組は3年だけ／それ以外は未設定に戻す） */
    syncClassOptions: function (sel, grade) {
      if (!sel) return;
      var g = String(grade || '');
      var opt3 = sel.querySelector('option[value="3"]');
      if (opt3) opt3.disabled = (g !== '3');
      if (g !== '3' && sel.value === '3') sel.value = '';
    },

    syncSchoolSelects: function () {
      var g = Store.schoolGrade(), c = Store.schoolClass();
      var gs = $('school-grade'), cs = $('school-class');
      if (gs) gs.value = g;
      UI.syncClassOptions(cs, g);
      if (cs) cs.value = c;
      var jg = $('school-join-grade'), jc = $('school-join-class');
      if (jg) jg.value = g;
      UI.syncClassOptions(jc, g);
      if (jc) jc.value = c;
    },

    /** 学年・組を保存して校内ランキングを更新 */
    applySchoolGradeClass: function (grade, cls) {
      var r = Store.setSchoolGradeClass(grade, cls);
      UI.syncSchoolSelects();
      var msg = $('school-gc-msg');
      if (msg) msg.textContent = r && r.ok
        ? (r.label ? '保存しました（' + r.label + '）' : '学年・組を未設定にしました')
        : '';
      if (r && r.ok) UI.toast(r.label ? '学年・組を「' + r.label + '」にしました' : '学年・組を未設定にしました');
      // 手元の行をすぐ更新（クラウド反映後に取り直す）
      var meKey = String(Store.currentUser || '').toLowerCase();
      (UI._schoolRows || []).forEach(function (x) {
        if (String(x.user || '').toLowerCase() === meKey) { x.grade = r.grade; x.cls = r.cls; }
      });
      UI.renderSchoolRows(UI._schoolRows || []);
      setTimeout(function () { if (Store.schoolCode()) UI.loadSchoolTab(); }, 1200);
    },

    renderSchoolRows: function (rows) {
      var host = $('school-rank-list');
      if (!host) return;
      UI._schoolRows = (rows || []).slice();
      if (!UI._schoolRows.length) {
        host.innerHTML = '<p class="muted small">まだメンバーの記録がありません。対戦・練習でXPを稼ぐと反映されます。</p>';
        return;
      }
      var meKey = String(Store.currentUser || '').toLowerCase();
      var filter = String(UI._schoolFilter || '');
      /* 学年フィルター（全員 / 1年 / 2年 / 3年 / 学年なし）。管理者は全員のときだけ先頭に出す */
      var shown = UI._schoolRows.filter(function (r) {
        if (!filter) return true;
        if (Store.isSchoolAdmin(r.user)) return false;
        var g = String(r.grade || '');
        if (filter === 'none') return !g;
        return g === filter;
      });
      if (!shown.length) {
        host.innerHTML = '<p class="muted small">' +
          (filter === 'none' ? '学年が未設定の生徒はいません。' : 'この学年の生徒はまだいません。') + '</p>';
        return;
      }
      /* 🏫 学校管理者（@school）は常にリスト最上部に固定し、順位メダルは生徒だけに付ける */
      shown = shown.slice().sort(function (a, b) {
        var as = Store.isSchoolAdmin(a.user) ? 0 : 1;
        var bs = Store.isSchoolAdmin(b.user) ? 0 : 1;
        if (as !== bs) return as - bs;
        return 0;
      });
      host.innerHTML = '';
      var stuPos = 0;
      shown.forEach(function (r) {
        var me = String(r.user || '').toLowerCase() === meKey;
        var isAdmin = Store.isSchoolAdmin(r.user);
        var row = document.createElement('div');
        row.className = 'rank-row' + (me ? ' is-me' : '') + (isAdmin ? ' is-school' : '');
        var medal;
        if (isAdmin) {
          medal = '🏫';
        } else {
          stuPos += 1;
          medal = stuPos === 1 ? '🥇' : stuPos === 2 ? '🥈' : stuPos === 3 ? '🥉' : stuPos + '';
        }
        var label = isAdmin ? '' : (me ? Store.mySchoolLabel() : Store.schoolGradeLabel(r.grade, r.cls));
        row.innerHTML =
          '<span class="rk-pos">' + medal + '</span>' +
          '<span class="rk-avatar">' + Icon.html(r.icon || Icon.DEFAULT, r.name) + '</span>' +
          '<span class="rk-main"><span class="rk-name">' + esc(r.name) +
          (me ? ' <small style="color:var(--violet-2)">YOU</small>' : '') +
          UI.nameBadges(Store.isFounder(r.user), r.verifiedBadge, Store.isSchoolAdmin(r.user)) +
          '</span>' +
          '<span class="rk-meta">' + (isAdmin ? '' : 'Lv.' + r.level + ' · ') + '@' + esc(r.user) +
          (label ? ' · <span class="rk-grade">' + esc(label) + '</span>' : '') + '</span></span>' +
          (isAdmin ? '' : '<span class="rk-xp">' + Number(r.xp).toLocaleString() + ' XP</span>');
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
        // 参加画面で選んだ学年・組も保存する
        var jg = $('school-join-grade') ? $('school-join-grade').value : '';
        var jc = $('school-join-class') ? $('school-join-class').value : '';
        if (jg || jc) Store.setSchoolGradeClass(jg, jc);
        UI.renderHeader();
        UI.renderRanking();
        UI.setRankTab('school');
        // 自分がメンバーに登録されるまで少し待って、ランキングを取り直す
        setTimeout(function () { if (Store.schoolCode()) UI.loadSchoolTab(); }, 1500);
      }).catch(function () {
        if (msg) msg.textContent = '参加できませんでした（通信エラー）';
      });
    },

    /* ---------- result ---------- */
    showResult: function (payload, afterLevel) {
      var team = payload.mode === 'team';
      var battle = payload.mode === 'battle' || team;
      var title = team
        ? (payload.result === 'win' ? 'TEAM WIN！' : payload.result === 'lose' ? 'TEAM LOSE…' : 'TEAM DRAW')
        : battle
          ? (payload.result === 'win' ? 'WIN！' : payload.result === 'lose' ? 'LOSE…' : 'DRAW')
          : 'TIME UP！';
      if ($('result-kicker')) $('result-kicker').textContent = team ? 'TEAM BATTLE RESULT' : battle ? 'BATTLE RESULT' : 'TRAINING RESULT';
      if ($('result-title')) $('result-title').textContent = title;
      if ($('result-sub')) {
        $('result-sub').textContent = team
          ? ((payload.teamSummary && payload.teamSummary.mode ? String(payload.teamSummary.mode).replace('v', ' vs ') : 'チーム') + ' チーム戦・' + (payload.duration || 90) + '秒')
          : battle
            ? (payload.opponent && payload.opponent.name ? payload.opponent.name + ' との対戦' : '') + (payload.sudden ? '（サドンデス）' : '')
            : (payload.duration || 60) + '秒トレーニング';
      }
      if ($('result-xp')) $('result-xp').textContent = '+' + payload.xp.toLocaleString();
      if ($('result-coins')) $('result-coins').textContent = '+' + (payload.coins || 0).toLocaleString();

      // 🪙 コイン倍率UP の発動表示（何倍か・元コイン→倍率後・残り回数）
      var boostBox = $('result-boost');
      if (boostBox) {
        var cb = payload.coinBoost;
        if (cb && cb.activated) {
          var leftTxt = cb.usesLeft > 0
            ? '残り ' + cb.usesLeft + '回'
            : 'この回で使い切りました（ショップで買い足せます）';
          boostBox.hidden = false;
          boostBox.innerHTML = '<span class="rb-head">🪙 コイン倍率 <b>×' + cb.mult + '</b> 発動！</span>' +
            '<span class="rb-flow">' + Number(payload.coinsBase || 0).toLocaleString() +
              ' → <b>' + Number(payload.coins || 0).toLocaleString() + '</b> 🪙</span>' +
            '<span class="rb-left">' + leftTxt + '</span>';
        } else {
          boostBox.hidden = true;
          boostBox.innerHTML = '';
        }
      }
      if ($('r-score')) $('r-score').textContent = payload.score.toLocaleString();
      if ($('r-wpm')) $('r-wpm').textContent = Math.round(payload.wpm);
      if ($('r-acc')) $('r-acc').textContent = payload.acc.toFixed(1) + '%';
      if ($('r-combo')) $('r-combo').textContent = payload.maxCombo;
      if ($('r-keys')) $('r-keys').textContent = payload.keys;
      if ($('r-miss')) $('r-miss').textContent = payload.miss;

      var lv = Store.levelInfo(Store.profile.xp);
      var isSchool = Store.isSchoolAdmin(Store.currentUser);
      if ($('result-xp-label')) $('result-xp-label').style.display = isSchool ? 'none' : '';
      if ($('result-xp')) $('result-xp').style.display = isSchool ? 'none' : '';
      if ($('level-line')) {
        $('level-line').style.display = isSchool ? 'none' : '';
        $('level-line').textContent = lv.max
          ? 'Lv.' + lv.level + '（MAX LEVEL）'
          : 'Lv.' + lv.level + '　あと ' + lv.remaining.toLocaleString() + ' XP で Lv.' + (lv.level + 1);
      }
      if ($('result-levelup')) $('result-levelup').hidden = isSchool || !(afterLevel && afterLevel.leveled);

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
      box.classList.remove('gacha-rolling', 'gacha-done', 'gacha-hit-ssr', 'gacha-hit-sr');
      title.textContent = opts.title || '';
      body.innerHTML = opts.html || '';
      actions.innerHTML = '';
      (opts.actions || [{ label: 'とじる' }]).forEach(function (a) {
        var b = document.createElement('button');
        b.className = 'btn ' + (a.cls || 'btn-ghost');
        b.textContent = a.label;
        if (a.disabled) b.disabled = true;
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

      // 🎁 プレゼントボックス / 📋 ミッション
      ['btn-presents-hdr', 'btn-presents'].forEach(function (id) {
        var b = $(id);
        if (b) b.addEventListener('click', function () { self.openPresents(); });
      });
      var mBtn = $('btn-missions');
      if (mBtn) mBtn.addEventListener('click', function () { self.openMissions(); });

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
          var metaLine = Store.isSchoolAdmin(Store.currentUser)
            ? '🏫 学校管理者 · BEST ' + p.bestWpm + ' WPM'
            : 'Lv.' + lv.level + ' · ' + p.xp.toLocaleString() + ' XP · BEST ' + p.bestWpm + ' WPM';
          self.modal({
            title: 'プロフィール',
            html: '<p style="font-size:11px;color:var(--ink-mute);font-family:var(--mono)">@' + esc(Store.currentUser || '') + '</p>' +
                  '<label class="field" style="margin-top:10px"><span>ニックネーム（表示名）</span>' +
                  '<input id="profile-nick" maxlength="12" value="' + esc(p.name) + '"></label>' +
                  '<p class="muted small" style="margin-top:6px">' + metaLine + '</p>' +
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

      /* 🛒 ショップ / 🎒 所持アイテム のタブ切り替え */
      Array.prototype.forEach.call(document.querySelectorAll('[data-shop-tab]'), function (b) {
        b.addEventListener('click', function () {
          UI._shopTab = b.getAttribute('data-shop-tab') === 'bag' ? 'bag' : 'shop';
          UI.renderShop();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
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

      /* 🎓 学年・組（3組は3年だけ選べる） */
      var gradeSel = $('school-grade');
      if (gradeSel) {
        gradeSel.addEventListener('change', function () {
          UI.applySchoolGradeClass(gradeSel.value, $('school-class') ? $('school-class').value : '');
        });
      }
      var classSel = $('school-class');
      if (classSel) {
        classSel.addEventListener('change', function () {
          UI.applySchoolGradeClass($('school-grade') ? $('school-grade').value : '', classSel.value);
        });
      }
      var joinGrade = $('school-join-grade');
      if (joinGrade) {
        joinGrade.addEventListener('change', function () {
          UI.syncClassOptions($('school-join-class'), joinGrade.value);
        });
      }
      Array.prototype.forEach.call(document.querySelectorAll('[data-sfilter]'), function (b) {
        b.addEventListener('click', function () {
          UI._schoolFilter = b.getAttribute('data-sfilter') || '';
          Array.prototype.forEach.call(document.querySelectorAll('[data-sfilter]'), function (x) {
            x.classList.toggle('is-on', x === b);
          });
          UI.renderSchoolRows(UI._schoolRows || []);
        });
      });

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
