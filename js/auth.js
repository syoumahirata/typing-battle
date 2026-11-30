/* =========================================================
   auth.js — ログイン / 新規アカウント作成ゲート
   ・ユーザー名 + パスワードのみ
   ・パスワードは PBKDF2-SHA256（ソルト付き）でハッシュ化して保存
   ========================================================= */
(function (global) {
  'use strict';

  function $(id) { return document.getElementById(id); }

  var mode = 'login';
  var onAuthed = null;

  function setMode(next) {
    mode = next;
    var tabs = document.querySelectorAll('.atab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('is-on', tabs[i].getAttribute('data-tab') === mode);
    }
    if ($('auth-title')) $('auth-title').textContent = mode === 'login' ? 'ログイン' : 'アカウント作成';
    if ($('auth-sub')) {
      $('auth-sub').textContent = mode === 'login'
        ? 'ユーザー名とパスワードを入れてスタート'
        : '好きなユーザー名とパスワードだけでOK（メール不要）';
    }
    if ($('auth-pass2-wrap')) $('auth-pass2-wrap').hidden = mode !== 'signup';
    if ($('auth-nick-wrap')) $('auth-nick-wrap').hidden = mode !== 'signup';
    if ($('auth-submit')) $('auth-submit').textContent = mode === 'login' ? 'ログイン' : 'アカウントを作成してはじめる';
    if ($('auth-switch-text')) {
      $('auth-switch-text').textContent = mode === 'login' ? 'はじめての人はアカウント作成' : 'アカウントをお持ちの方はログイン';
    }
    showError('');
    if ($('auth-pass')) $('auth-pass').value = '';
    if ($('auth-pass2')) $('auth-pass2').value = '';
  }

  function showError(msg) {
    var el = $('auth-err');
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('on', !!msg);
  }

  function busy(on) {
    var btn = $('auth-submit');
    if (!btn) return;
    btn.disabled = !!on;
    if (on) {
      btn.dataset.label = btn.textContent;
      btn.textContent = '確認中…';
    } else if (btn.dataset.label) {
      btn.textContent = btn.dataset.label;
    }
  }

  function submit() {
    var u = $('auth-user').value;
    var p = $('auth-pass').value;
    var p2 = $('auth-pass2') ? $('auth-pass2').value : '';
    var nick = $('auth-nick') ? $('auth-nick').value : '';

    showError('');
    busy(true);

    var p1 = mode === 'login' ? Store.login(u, p) : Store.signup(u, p, p2, nick);
    p1.then(function (res) {
      busy(false);
      if (!res || !res.ok) {
        showError((res && res.error) || 'エラーが発生しました');
        return;
      }
      if (onAuthed) onAuthed(res.user);
    }).catch(function (e) {
      busy(false);
      showError('保存に失敗しました。ブラウザの設定（ストレージ）を確認してください');
    });
  }

  var Auth = {
    init: function (opts) {
      onAuthed = (opts && opts.onAuthed) || null;

      var switchBtn = $('auth-switch');
      if (switchBtn) {
        switchBtn.addEventListener('click', function () {
          setMode(mode === 'login' ? 'signup' : 'login');
        });
      }

      var tabs = document.querySelectorAll('.atab');
      for (var i = 0; i < tabs.length; i++) {
        (function (t) {
          t.addEventListener('click', function () { setMode(t.getAttribute('data-tab')); });
        })(tabs[i]);
      }

      var form = $('auth-form');
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          submit();
        });
      }

      var logout = $('btn-logout');
      if (logout) {
        logout.addEventListener('click', function () {
          var doLogout = function () {
            Store.logout();
            location.reload();
          };
          if (global.UI && UI.modal) {
            UI.modal({
              title: 'ログアウトしますか？',
              html: '<p>スコアとフレンドはクラウド（Firebase）に保存されています。次回は同じユーザー名とパスワードで、どの端末からでもログインできます。</p>',
              actions: [
                { label: 'ログアウト', cls: 'btn-primary', onClick: doLogout },
                { label: 'キャンセル' }
              ]
            });
          } else if (global.confirm('ログアウトしますか？')) {
            doLogout();
          }
        });
      }
    },

    show: function (tab) {
      setMode(tab || 'login');
      document.body.classList.add('locked');
      var box = $('auth');
      if (box) box.hidden = false;
      setTimeout(function () {
        var u = $('auth-user');
        if (u) { try { u.focus(); } catch (e) {} }
      }, 120);
    },

    hide: function () {
      document.body.classList.remove('locked');
      var box = $('auth');
      if (box) box.hidden = true;
    },

    setMode: setMode,
    get mode() { return mode; }
  };

  global.Auth = Auth;
})(typeof window !== 'undefined' ? window : globalThis);
