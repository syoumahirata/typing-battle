/* =========================================================
   missions.js — デイリー / マンスリー ミッションの定義
   ・進捗カウントは store.js の trackMissions() が行う
   ・デイリーは日付（YYYY-MM-DD）、マンスリーは月（YYYY-MM）が
     変わると自動でリセットされる
   ========================================================= */
(function (global) {
  'use strict';

  /* 進捗の種類
     play  … 練習・対戦を終えた回数
     win   … リアルタイム対戦の勝利数
     acc95 … 正確率95%以上でクリアした回数
     xp    … 獲得XPの合計 */

  var DAILY = [
    /* 報酬は 2026-12-03 の v=50 で全体を 2/3 に（200→130 / 400→270 / 300→200 / 500→330） */
    { id: 'd_play1', name: '練習を1回プレイ',            field: 'play',  target: 1, reward: 130, icon: '🔥' },
    { id: 'd_play3', name: '練習か対戦を3回プレイ',       field: 'play',  target: 3, reward: 270, icon: '🎮' },
    { id: 'd_acc95', name: '正確率95%以上でクリア',       field: 'acc95', target: 1, reward: 200, icon: '🎯' },
    { id: 'd_win1',  name: 'リアルタイム対戦で1勝',       field: 'win',   target: 1, reward: 330, icon: '⚔️' }
  ];

  var MONTHLY = [
    { id: 'm_play10',  name: '今月10回プレイ',            field: 'play',  target: 10,    reward: 1000, icon: '🔥' },
    { id: 'm_play30',  name: '今月30回プレイ',            field: 'play',  target: 30,    reward: 2300, icon: '🎮' },
    { id: 'm_win5',    name: '対戦で5勝',                 field: 'win',   target: 5,     reward: 2000, icon: '⚔️' },
    { id: 'm_xp10000', name: '今月10,000 XP 獲得',        field: 'xp',    target: 10000, reward: 1700, icon: '⚡' }
  ];

  var FIELDS = {
    play:  'プレイ回数',
    win:   '勝利数',
    acc95: '正確率95%以上の回数',
    xp:    '獲得XP'
  };

  function list(kind) { return (kind === 'monthly' ? MONTHLY : DAILY).slice(); }
  function find(kind, id) {
    var arr = kind === 'monthly' ? MONTHLY : DAILY;
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }
  function fieldLabel(f) { return FIELDS[f] || f; }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /** 期間キー（デイリー=YYYY-MM-DD / マンスリー=YYYY-MM） */
  function periodKey(kind, d) {
    var dt = d || new Date();
    var y = dt.getFullYear(), m = pad(dt.getMonth() + 1), day = pad(dt.getDate());
    return kind === 'monthly' ? (y + '-' + m) : (y + '-' + m + '-' + day);
  }

  /** 期間キーの表示（デイリー：11/30 / マンスリー：2026年11月） */
  function periodLabel(kind, key) {
    var p = String(key || '').split('-');
    if (kind === 'monthly') return (p[0] || '') + '年' + (parseInt(p[1], 10) || '') + '月';
    return (parseInt(p[1], 10) || '') + '/' + (parseInt(p[2], 10) || '');
  }

  global.Mission = {
    list: list,
    find: find,
    fieldLabel: fieldLabel,
    periodKey: periodKey,
    periodLabel: periodLabel
  };
})(typeof window !== 'undefined' ? window : globalThis);
