/* =========================================================
   themes.js — 🎨 着せ替えテーマ（背景・配色・デザイン）カタログ
   ・1テーマ = CSS変数（--bg / --violet / --cyan …）の一式 + 背景デザイン
   ・標準（サイバーナイト）は無料、ほかはコインで購入して着せ替え
   ・適用は html[data-theme] とインラインCSS変数で行い、リロード不要で即反映
   ========================================================= */
(function (global) {
  'use strict';

  /* 標準テーマ＝既存デザインの値（ここを変えると全テーマの基準も変わる） */
  var BASE = {
    /* 画面の地色 */
    '--bg': '#0b0a1a',
    '--bg-2': '#12102a',
    '--bg-page': '#07060f',
    /* 文字 */
    '--ink': '#f3f1ff',
    '--ink-dim': '#a9a4cd',
    '--ink-mute': '#7a76a3',
    /* アクセントカラー */
    '--violet': '#7c5cff',
    '--violet-rgb': '124,92,255',
    '--violet-2': '#a78bfa',
    '--violet2-rgb': '167,139,250',
    '--violet-deep': '#4b28c9',
    '--violet-deep-rgb': '76,45,190',
    '--violet-hi': '#8d6dff',
    '--violet-hi-2': '#5b33e0',
    '--cyan': '#22d3ee',
    '--cyan-rgb': '34,211,238',
    '--cyan-deep': '#0e7490',
    '--pink': '#ff5c8a',
    '--pink-rgb': '255,92,138',
    '--yellow': '#ffd166',
    '--yellow-rgb': '255,209,102',
    '--green': '#3ddc97',
    '--green-rgb': '61,220,151',
    '--red': '#ff4d6d',
    '--red-rgb': '255,77,109',
    '--on-accent': '#ffffff',
    /* 面・線 */
    '--card': 'rgba(255,255,255,.045)',
    '--card-2': 'rgba(255,255,255,.075)',
    '--line': 'rgba(255,255,255,.10)',
    '--line-2': 'rgba(255,255,255,.18)',
    '--surface-a': 'rgba(255,255,255,.055)',
    '--surface-b': 'rgba(255,255,255,.018)',
    /* 背景（グラデーション・光彩） */
    '--bg-glow-1': 'radial-gradient(1200px 700px at 15% -10%,#221a55 0%,rgba(34,26,85,0) 62%)',
    '--bg-glow-2': 'radial-gradient(900px 600px at 100% 0%,#0b2a3a 0%,rgba(11,42,58,0) 58%)',
    '--bg-extra': 'none',
    '--orb-1': 'linear-gradient(135deg,#7c5cff,#3b1d9e)',
    '--orb-2': 'linear-gradient(135deg,#0ea5e9,#155e75)',
    '--orb-3': 'linear-gradient(135deg,#ff5c8a,#7c2d4f)',
    '--orb-1-op': '.50',
    '--orb-2-op': '.35',
    '--orb-3-op': '.22',
    /* 背景の模様（グリッド／ドット／ライン） */
    '--grid-img': 'linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px)',
    '--grid-size': '64px 64px',
    '--grid-mask': 'radial-gradient(circle at 50% 20%,#000 10%,transparent 75%)',
    /* ブラウザのテーマカラー */
    '--meta-color': '#12102a'
  };

  function make(id, emoji, name, price, desc, over) {
    var vars = {};
    Object.keys(BASE).forEach(function (k) { vars[k] = BASE[k]; });
    Object.keys(over || {}).forEach(function (k) { vars[k] = over[k]; });
    return { id: id, emoji: emoji, name: name, price: price, desc: desc, vars: vars };
  }

  var THEMES = [
    make('cyber', '🌌', 'サイバーナイト', 0,
      '標準テーマ。紫×シアンのネオンとグリッド', {}),

    make('forest', '🌿', 'エメラルドフォレスト', 1500,
      '深い森の緑と木漏れ日のドット', {
      '--bg': '#05100b', '--bg-2': '#0a2418', '--bg-page': '#030c07',
      '--ink': '#eafff2', '--ink-dim': '#a8cdb7', '--ink-mute': '#79a489',
      '--violet': '#2fbf71', '--violet-rgb': '47,191,113',
      '--violet-2': '#86f0b0', '--violet2-rgb': '134,240,176',
      '--violet-deep': '#137a45', '--violet-deep-rgb': '19,122,69',
      '--violet-hi': '#4ade80', '--violet-hi-2': '#1a8f52',
      '--cyan': '#6ee7c8', '--cyan-rgb': '110,231,200', '--cyan-deep': '#0f766e',
      '--pink': '#ff8fb1', '--pink-rgb': '255,143,177',
      '--yellow': '#e6d36a', '--yellow-rgb': '230,211,106',
      '--green': '#4ade80', '--green-rgb': '74,222,128',
      '--red': '#ff6b6b', '--red-rgb': '255,107,107',
      '--on-accent': '#04170d',
      '--card': 'rgba(190,255,215,.05)', '--card-2': 'rgba(190,255,215,.085)',
      '--line': 'rgba(190,255,215,.12)', '--line-2': 'rgba(190,255,215,.24)',
      '--surface-a': 'rgba(190,255,215,.06)', '--surface-b': 'rgba(190,255,215,.014)',
      '--bg-glow-1': 'radial-gradient(1200px 700px at 15% -10%,#14563a 0%,rgba(20,86,58,0) 62%)',
      '--bg-glow-2': 'radial-gradient(900px 600px at 100% 0%,#0b3b2e 0%,rgba(11,59,46,0) 58%)',
      '--orb-1': 'linear-gradient(135deg,#2fbf71,#0b3d24)',
      '--orb-2': 'linear-gradient(135deg,#1fd1b0,#0d4a44)',
      '--orb-3': 'linear-gradient(135deg,#e6d36a,#5a6b1f)',
      '--orb-2-op': '.32', '--orb-3-op': '.24',
      '--grid-img': 'radial-gradient(circle,rgba(134,240,176,.14) 1px,transparent 1.7px)',
      '--grid-size': '26px 26px',
      '--grid-mask': 'radial-gradient(circle at 50% 15%,#000 5%,transparent 80%)',
      '--meta-color': '#05100b'
    }),

    make('sakura', '🌸', 'さくらパステル', 2000,
      '夜桜のピンク×ラベンダー。花びらの舞う背景', {
      '--bg': '#140a14', '--bg-2': '#2a1430', '--bg-page': '#0f070f',
      '--ink': '#fff0f7', '--ink-dim': '#e0b8cf', '--ink-mute': '#b48ba8',
      '--violet': '#f472b6', '--violet-rgb': '244,114,182',
      '--violet-2': '#ffc2e0', '--violet2-rgb': '255,194,224',
      '--violet-deep': '#a12763', '--violet-deep-rgb': '161,39,99',
      '--violet-hi': '#ff9ad0', '--violet-hi-2': '#b8367a',
      '--cyan': '#7dd3fc', '--cyan-rgb': '125,211,252', '--cyan-deep': '#3b6ea5',
      '--pink': '#ff8fb1', '--pink-rgb': '255,143,177',
      '--yellow': '#ffe0a3', '--yellow-rgb': '255,224,163',
      '--green': '#9ae6b4', '--green-rgb': '154,230,180',
      '--red': '#ff6f91', '--red-rgb': '255,111,145',
      '--on-accent': '#3a0a24',
      '--card': 'rgba(255,205,230,.06)', '--card-2': 'rgba(255,205,230,.10)',
      '--line': 'rgba(255,205,230,.14)', '--line-2': 'rgba(255,205,230,.26)',
      '--surface-a': 'rgba(255,215,235,.07)', '--surface-b': 'rgba(255,215,235,.016)',
      '--bg-glow-1': 'radial-gradient(1200px 700px at 15% -10%,#5a1f4a 0%,rgba(90,31,74,0) 62%)',
      '--bg-glow-2': 'radial-gradient(900px 600px at 100% 0%,#3a2356 0%,rgba(58,35,86,0) 58%)',
      '--bg-extra': 'radial-gradient(700px 420px at 50% 115%,rgba(255,170,210,.20),rgba(255,170,210,0) 70%)',
      '--orb-1': 'linear-gradient(135deg,#f472b6,#6d1f47)',
      '--orb-2': 'linear-gradient(135deg,#c4b5fd,#4c3a7a)',
      '--orb-3': 'linear-gradient(135deg,#ffe0a3,#a1566f)',
      '--orb-1-op': '.42', '--orb-2-op': '.34', '--orb-3-op': '.26',
      '--grid-img': 'radial-gradient(circle at 35% 35%,rgba(255,182,214,.20) 1.6px,transparent 2.4px)',
      '--grid-size': '38px 38px',
      '--grid-mask': 'radial-gradient(circle at 50% 25%,#000 8%,transparent 82%)',
      '--meta-color': '#2a1430'
    }),

    make('vapor', '🕹️', 'ネオンアーケード', 2500,
      'ゲーセンのマゼンタ×シアン。太いネオングリッド', {
      '--bg': '#0a0716', '--bg-2': '#1a0b2e', '--bg-page': '#060310',
      '--ink': '#f6efff', '--ink-dim': '#c0a8e8', '--ink-mute': '#8f7ab8',
      '--violet': '#ff2ea6', '--violet-rgb': '255,46,166',
      '--violet-2': '#ff7ad9', '--violet2-rgb': '255,122,217',
      '--violet-deep': '#a30a67', '--violet-deep-rgb': '163,10,103',
      '--violet-hi': '#ff5cb8', '--violet-hi-2': '#b31274',
      '--cyan': '#22e8ff', '--cyan-rgb': '34,232,255', '--cyan-deep': '#0a6f8a',
      '--pink': '#ff4fa3', '--pink-rgb': '255,79,163',
      '--yellow': '#ffe066', '--yellow-rgb': '255,224,102',
      '--green': '#5cffb1', '--green-rgb': '92,255,177',
      '--red': '#ff5470', '--red-rgb': '255,84,112',
      '--on-accent': '#1a0016',
      '--card': 'rgba(255,120,220,.055)', '--card-2': 'rgba(255,120,220,.09)',
      '--line': 'rgba(255,140,230,.16)', '--line-2': 'rgba(255,140,230,.30)',
      '--surface-a': 'rgba(255,120,220,.06)', '--surface-b': 'rgba(34,232,255,.02)',
      '--bg-glow-1': 'radial-gradient(1200px 700px at 15% -10%,#4a0a45 0%,rgba(74,10,69,0) 62%)',
      '--bg-glow-2': 'radial-gradient(900px 600px at 100% 0%,#07384a 0%,rgba(7,56,74,0) 58%)',
      '--bg-extra': 'radial-gradient(620px 320px at 50% 108%,rgba(34,232,255,.16),rgba(34,232,255,0) 72%)',
      '--orb-1': 'linear-gradient(135deg,#ff2ea6,#5c0a4a)',
      '--orb-2': 'linear-gradient(135deg,#22e8ff,#0a4f63)',
      '--orb-3': 'linear-gradient(135deg,#ffe066,#7a4a0a)',
      '--orb-1-op': '.45', '--orb-2-op': '.34', '--orb-3-op': '.20',
      '--grid-img': 'linear-gradient(rgba(34,232,255,.13) 1px,transparent 1px),linear-gradient(90deg,rgba(255,46,166,.13) 1px,transparent 1px)',
      '--grid-size': '44px 44px',
      '--grid-mask': 'radial-gradient(circle at 50% 25%,#000 12%,transparent 78%)',
      '--meta-color': '#1a0b2e'
    }),

    make('crimson', '🔥', 'クリムゾンブレイズ', 3000,
      '燃える赤とオレンジ。斜めの火の粉ライン', {
      '--bg': '#140606', '--bg-2': '#2a0b0b', '--bg-page': '#0d0404',
      '--ink': '#fff1ef', '--ink-dim': '#e6b3ad', '--ink-mute': '#b5857f',
      '--violet': '#ff4d4d', '--violet-rgb': '255,77,77',
      '--violet-2': '#ff9f68', '--violet2-rgb': '255,159,104',
      '--violet-deep': '#b81f1f', '--violet-deep-rgb': '184,31,31',
      '--violet-hi': '#ff7070', '--violet-hi-2': '#cc2626',
      '--cyan': '#ffb347', '--cyan-rgb': '255,179,71', '--cyan-deep': '#a34d00',
      '--pink': '#ff5c8a', '--pink-rgb': '255,92,138',
      '--yellow': '#ffcf5c', '--yellow-rgb': '255,207,92',
      '--green': '#7ee787', '--green-rgb': '126,231,135',
      '--red': '#ff4d6d', '--red-rgb': '255,77,109',
      '--on-accent': '#2a0404',
      '--card': 'rgba(255,150,120,.05)', '--card-2': 'rgba(255,150,120,.09)',
      '--line': 'rgba(255,150,120,.13)', '--line-2': 'rgba(255,150,120,.26)',
      '--surface-a': 'rgba(255,150,120,.06)', '--surface-b': 'rgba(255,150,120,.016)',
      '--bg-glow-1': 'radial-gradient(1200px 700px at 15% -10%,#5c1208 0%,rgba(92,18,8,0) 62%)',
      '--bg-glow-2': 'radial-gradient(900px 600px at 100% 0%,#3a1a06 0%,rgba(58,26,6,0) 58%)',
      '--bg-extra': 'radial-gradient(760px 380px at 50% 112%,rgba(255,120,40,.22),rgba(255,120,40,0) 70%)',
      '--orb-1': 'linear-gradient(135deg,#ff4d4d,#6a0b0b)',
      '--orb-2': 'linear-gradient(135deg,#ffb347,#7a3a00)',
      '--orb-3': 'linear-gradient(135deg,#ff5c8a,#5c1030)',
      '--orb-1-op': '.45', '--orb-2-op': '.30', '--orb-3-op': '.20',
      '--grid-img': 'repeating-linear-gradient(45deg,rgba(255,120,60,.14) 0 2px,transparent 2px 24px)',
      '--grid-size': '34px 34px',
      '--grid-mask': 'radial-gradient(circle at 50% 20%,#000 8%,transparent 80%)',
      '--meta-color': '#2a0b0b'
    }),

    make('ocean', '🌊', 'ディープオーシャン', 3500,
      '深海の群青と波紋。ゆったりした波ライン', {
      '--bg': '#04121c', '--bg-2': '#062a40', '--bg-page': '#020b12',
      '--ink': '#e8f9ff', '--ink-dim': '#9fc7dc', '--ink-mute': '#6f9ab0',
      '--violet': '#2b8cff', '--violet-rgb': '43,140,255',
      '--violet-2': '#7fd4ff', '--violet2-rgb': '127,212,255',
      '--violet-deep': '#0d5aa8', '--violet-deep-rgb': '13,90,168',
      '--violet-hi': '#58b6ff', '--violet-hi-2': '#1268c0',
      '--cyan': '#38e1d0', '--cyan-rgb': '56,225,208', '--cyan-deep': '#0a6b66',
      '--pink': '#ff8fa8', '--pink-rgb': '255,143,168',
      '--yellow': '#ffd166', '--yellow-rgb': '255,209,102',
      '--green': '#4ade80', '--green-rgb': '74,222,128',
      '--red': '#ff5c7a', '--red-rgb': '255,92,122',
      '--on-accent': '#02141f',
      '--card': 'rgba(150,220,255,.05)', '--card-2': 'rgba(150,220,255,.085)',
      '--line': 'rgba(150,220,255,.13)', '--line-2': 'rgba(150,220,255,.26)',
      '--surface-a': 'rgba(150,220,255,.06)', '--surface-b': 'rgba(150,220,255,.014)',
      '--bg-glow-1': 'radial-gradient(1200px 700px at 15% -10%,#0b3f6b 0%,rgba(11,63,107,0) 62%)',
      '--bg-glow-2': 'radial-gradient(900px 600px at 100% 0%,#0a3b4a 0%,rgba(10,59,74,0) 58%)',
      '--bg-extra': 'radial-gradient(900px 460px at 50% 118%,rgba(56,225,208,.16),rgba(56,225,208,0) 72%)',
      '--orb-1': 'linear-gradient(135deg,#2b8cff,#0a2f5c)',
      '--orb-2': 'linear-gradient(135deg,#38e1d0,#0a4a55)',
      '--orb-3': 'linear-gradient(135deg,#7fd4ff,#1c3c6b)',
      '--orb-1-op': '.42', '--orb-2-op': '.32', '--orb-3-op': '.22',
      '--grid-img': 'repeating-linear-gradient(180deg,rgba(127,212,255,.11) 0 1px,transparent 1px 20px)',
      '--grid-size': '100% 100%',
      '--grid-mask': 'radial-gradient(circle at 50% 30%,#000 10%,transparent 82%)',
      '--meta-color': '#062a40'
    }),

    make('sunset', '☀️', 'レトロサンセット', 4500,
      '80年代の夕焼け。沈む太陽と走査線', {
      '--bg': '#1a0d16', '--bg-2': '#3a1730', '--bg-page': '#120812',
      '--ink': '#fff4ea', '--ink-dim': '#e8c0a8', '--ink-mute': '#c09585',
      '--violet': '#ff7b54', '--violet-rgb': '255,123,84',
      '--violet-2': '#ffb26b', '--violet2-rgb': '255,178,107',
      '--violet-deep': '#c2451f', '--violet-deep-rgb': '194,69,31',
      '--violet-hi': '#ff9b70', '--violet-hi-2': '#d1562a',
      '--cyan': '#48c9b0', '--cyan-rgb': '72,201,176', '--cyan-deep': '#136b5c',
      '--pink': '#ff5c8a', '--pink-rgb': '255,92,138',
      '--yellow': '#ffd166', '--yellow-rgb': '255,209,102',
      '--green': '#6ee7b7', '--green-rgb': '110,231,183',
      '--red': '#ff5e5e', '--red-rgb': '255,94,94',
      '--on-accent': '#2c0f05',
      '--card': 'rgba(255,190,150,.055)', '--card-2': 'rgba(255,190,150,.10)',
      '--line': 'rgba(255,190,150,.13)', '--line-2': 'rgba(255,190,150,.26)',
      '--surface-a': 'rgba(255,190,150,.065)', '--surface-b': 'rgba(255,190,150,.014)',
      '--bg-glow-1': 'radial-gradient(1200px 700px at 15% -10%,#6b2340 0%,rgba(107,35,64,0) 62%)',
      '--bg-glow-2': 'radial-gradient(900px 600px at 100% 0%,#7a3a12 0%,rgba(122,58,18,0) 58%)',
      '--bg-extra': 'radial-gradient(circle 260px at 50% 78%,rgba(255,209,102,.30),rgba(255,123,84,.16) 55%,rgba(255,123,84,0) 72%)',
      '--orb-1': 'linear-gradient(135deg,#ff7b54,#6b1f3a)',
      '--orb-2': 'linear-gradient(135deg,#ffd166,#a04a10)',
      '--orb-3': 'linear-gradient(135deg,#48c9b0,#123f4a)',
      '--orb-1-op': '.40', '--orb-2-op': '.30', '--orb-3-op': '.22',
      '--grid-img': 'repeating-linear-gradient(180deg,rgba(255,190,150,.10) 0 2px,transparent 2px 6px)',
      '--grid-size': '100% 100%',
      '--grid-mask': 'linear-gradient(180deg,transparent 45%,#000 78%,transparent 100%)',
      '--meta-color': '#2a1020'
    }),

    make('aurora', '🌈', 'オーロラプリズム', 5500,
      '緑・紫・桃がにじむオーロラと星屑', {
      '--bg': '#05101a', '--bg-2': '#0c1f33', '--bg-page': '#03080f',
      '--ink': '#eef7ff', '--ink-dim': '#b6c9e0', '--ink-mute': '#8397ad',
      '--violet': '#8b5cf6', '--violet-rgb': '139,92,246',
      '--violet-2': '#c4b5fd', '--violet2-rgb': '196,181,253',
      '--violet-deep': '#5b21b6', '--violet-deep-rgb': '91,33,182',
      '--violet-hi': '#a78bfa', '--violet-hi-2': '#6d28d9',
      '--cyan': '#22d3ee', '--cyan-rgb': '34,211,238', '--cyan-deep': '#0e7490',
      '--pink': '#f472b6', '--pink-rgb': '244,114,182',
      '--yellow': '#fde68a', '--yellow-rgb': '253,230,138',
      '--green': '#34d399', '--green-rgb': '52,211,153',
      '--red': '#fb7185', '--red-rgb': '251,113,133',
      '--on-accent': '#06131f',
      '--card': 'rgba(190,230,255,.055)', '--card-2': 'rgba(190,230,255,.095)',
      '--line': 'rgba(190,230,255,.13)', '--line-2': 'rgba(190,230,255,.26)',
      '--surface-a': 'rgba(200,235,255,.06)', '--surface-b': 'rgba(200,235,255,.014)',
      '--bg-glow-1': 'radial-gradient(1100px 700px at 12% -12%,#0f5a55 0%,rgba(15,90,85,0) 60%)',
      '--bg-glow-2': 'radial-gradient(1000px 620px at 92% -6%,#3b1d7a 0%,rgba(59,29,122,0) 60%)',
      '--bg-extra': 'radial-gradient(800px 420px at 68% 108%,rgba(244,114,182,.18),rgba(244,114,182,0) 70%)',
      '--orb-1': 'linear-gradient(135deg,#34d399,#0b5f5a)',
      '--orb-2': 'linear-gradient(135deg,#8b5cf6,#3b1d7a)',
      '--orb-3': 'linear-gradient(135deg,#f472b6,#5c2340)',
      '--orb-1-op': '.40', '--orb-2-op': '.38', '--orb-3-op': '.26',
      '--grid-img': 'radial-gradient(circle,rgba(255,255,255,.10) 1px,transparent 1.4px)',
      '--grid-size': '30px 30px',
      '--grid-mask': 'radial-gradient(circle at 50% 18%,#000 12%,transparent 84%)',
      '--meta-color': '#0c1f33'
    }),

    make('royal', '👑', 'ロイヤルゴールド', 7000,
      '黒金の格調。斜めの金線と王冠の光', {
      '--bg': '#100c04', '--bg-2': '#241a06', '--bg-page': '#0a0703',
      '--ink': '#fff8e6', '--ink-dim': '#e2cf9e', '--ink-mute': '#b09a6a',
      '--violet': '#d4a017', '--violet-rgb': '212,160,23',
      '--violet-2': '#f5d76e', '--violet2-rgb': '245,215,110',
      '--violet-deep': '#8a6209', '--violet-deep-rgb': '138,98,9',
      '--violet-hi': '#f0c14b', '--violet-hi-2': '#9c730c',
      '--cyan': '#9fd3c7', '--cyan-rgb': '159,211,199', '--cyan-deep': '#2f6b60',
      '--pink': '#e0a3b8', '--pink-rgb': '224,163,184',
      '--yellow': '#ffd166', '--yellow-rgb': '255,209,102',
      '--green': '#b5d99c', '--green-rgb': '181,217,156',
      '--red': '#e06c75', '--red-rgb': '224,108,117',
      '--on-accent': '#2a1c00',
      '--card': 'rgba(255,225,150,.055)', '--card-2': 'rgba(255,225,150,.095)',
      '--line': 'rgba(255,225,150,.16)', '--line-2': 'rgba(255,225,150,.32)',
      '--surface-a': 'rgba(255,225,150,.06)', '--surface-b': 'rgba(255,225,150,.012)',
      '--bg-glow-1': 'radial-gradient(1100px 700px at 20% -12%,#4a3608 0%,rgba(74,54,8,0) 62%)',
      '--bg-glow-2': 'radial-gradient(900px 600px at 100% 0%,#33240a 0%,rgba(51,36,10,0) 58%)',
      '--bg-extra': 'radial-gradient(520px 300px at 50% -6%,rgba(245,215,110,.22),rgba(245,215,110,0) 70%)',
      '--orb-1': 'linear-gradient(135deg,#d4a017,#4a3408)',
      '--orb-2': 'linear-gradient(135deg,#f5d76e,#7a5c10)',
      '--orb-3': 'linear-gradient(135deg,#9fd3c7,#2f5a52)',
      '--orb-1-op': '.42', '--orb-2-op': '.28', '--orb-3-op': '.18',
      '--grid-img': 'repeating-linear-gradient(135deg,rgba(245,215,110,.10) 0 1px,transparent 1px 26px)',
      '--grid-size': '100% 100%',
      '--grid-mask': 'radial-gradient(circle at 50% 10%,#000 6%,transparent 78%)',
      '--meta-color': '#241a06'
    })
  ];

  var byId = {};
  THEMES.forEach(function (t) { byId[t.id] = t; });

  var DEFAULT_ID = 'cyber';
  var CACHE_KEY = 'typebattle.theme.v1';
  var current = DEFAULT_ID;

  function list() { return THEMES.slice(); }
  function find(id) { return byId[id] || null; }
  function isKnown(id) { return !!byId[id]; }

  /** 実際に効いているテーマID */
  function active() { return current; }

  /** 画面全体へ適用（リロード不要・即時反映） */
  function apply(id) {
    var t = find(id) || find(DEFAULT_ID);
    if (!t) return null;
    if (global.document && global.document.documentElement) {
      var root = global.document.documentElement;
      Object.keys(t.vars).forEach(function (k) {
        if (k === '--meta-color') return;
        root.style.setProperty(k, t.vars[k]);
      });
      root.setAttribute('data-theme', t.id);
      var meta = global.document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', t.vars['--meta-color'] || '#12102a');
    }
    current = t.id;
    try { global.localStorage.setItem(CACHE_KEY, t.id); } catch (e) {}
    return t;
  }

  /** 前回のテーマを起動時に即適用（ログイン画面のちらつき防止） */
  function applyCached() {
    var id = null;
    try { id = global.localStorage.getItem(CACHE_KEY); } catch (e) {}
    return apply(isKnown(id) ? id : DEFAULT_ID);
  }

  /* ミニプレビュー用のスタイル（テーマ定義の色から組み立てる） */
  function previewStyle(id) {
    var t = find(id) || find(DEFAULT_ID);
    var v = t.vars;
    return 'background:' + v['--bg-2'] + ';border-color:' + v['--line-2'] + ';';
  }

  /** 色見本スウォッチ一式（ショップのミニプレビュー） */
  function swatchHTML(id) {
    var t = find(id) || find(DEFAULT_ID);
    var v = t.vars;
    return '<span class="th-prev" style="' + previewStyle(t.id) + '">' +
      '<span class="th-orb o1" style="background:' + v['--orb-1'] + ';opacity:' + v['--orb-1-op'] + '"></span>' +
      '<span class="th-orb o2" style="background:' + v['--orb-2'] + ';opacity:' + v['--orb-2-op'] + '"></span>' +
      '<span class="th-sample" style="background:' + v['--bg'] + ';border-color:' + v['--line'] + '">' +
        '<span class="th-aa" style="color:' + v['--ink'] + '">Aa</span>' +
        '<span class="th-bar" style="background:linear-gradient(90deg,' + v['--violet'] + ',' + v['--cyan'] + ')"></span>' +
      '</span>' +
      '<span class="th-dots">' +
        '<i style="background:' + v['--violet'] + '"></i>' +
        '<i style="background:' + v['--cyan'] + '"></i>' +
        '<i style="background:' + v['--pink'] + '"></i>' +
        '<i style="background:' + v['--yellow'] + '"></i>' +
        '<i style="background:' + v['--green'] + '"></i>' +
      '</span>' +
    '</span>';
  }

  global.Theme = {
    DEFAULT: DEFAULT_ID,
    list: list,
    find: find,
    isKnown: isKnown,
    active: active,
    apply: apply,
    applyCached: applyCached,
    swatchHTML: swatchHTML
  };

  /* 読み込み直後に前回のテーマを反映 */
  applyCached();
})(typeof window !== 'undefined' ? window : globalThis);
