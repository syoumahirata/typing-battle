/* =========================================================
   gacha.js — ショップのガチャ（🎨 アイコン / 🏷️ 称号 / ⚔️ 装備）
   ・所持済み（重複）はレア度別の固定額を還元（N:100 / R:300 / SR:500 / SSR:1,000）
   ・価格が高いアイテムほど「重み」を小さくした重み付き抽選
     （重みの合計 1000 = 100%。表示は w/10 = %）
   ・SSR は 1つあたり重み 3（= 0.3%）に固定。残り（1000 - 3 × SSR数）を
     SR / R / N に元の比率で配分するので、期間限定でプールが増減しても
     どの SSR もちょうど 0.3% になる
   ・どのプールも 1,000コイン以上＝低確率で、150〜500コイン級は高確率
   ・実際の当選処理（所持・還元・装備の残り回数）は store.js の
     rollGacha() がまとめて行う（LocalStorage / Firebase に同期）
   ========================================================= */

(function (global) {
  'use strict';

  /* ---------- レアリティ ---------- */
  var TIERS = {
    SSR: { id: 'SSR', label: 'SSR', cls: 'tier-ssr', order: 0, note: '超激レア' },
    SR:  { id: 'SR',  label: 'SR',  cls: 'tier-sr',  order: 1, note: '激レア' },
    R:   { id: 'R',   label: 'R',   cls: 'tier-r',   order: 2, note: 'レア' },
    N:   { id: 'N',   label: 'N',   cls: 'tier-n',   order: 3, note: 'ノーマル' }
  };
  var TIER_ORDER = ['SSR', 'SR', 'R', 'N'];

  /* ---------- 所持済み（重複）の還元コイン（レア度別の固定額） ---------- */
  var REFUND = { N: 100, R: 300, SR: 500, SSR: 1000 };
  var REFUND_ORDER = ['N', 'R', 'SR', 'SSR'];   // 説明文の表示順

  function refundOf(rarity) { return REFUND[rarity] || 0; }

  /** 「N:100 / R:300 / SR:500 / SSR:1,000」— そのガチャのプールにあるランクだけ並べる */
  function refundText(def) {
    var parts = [];
    REFUND_ORDER.forEach(function (id) {
      if (!def || !def.entries) return;
      var has = def.entries.some(function (e) { return e.rarity === id; });
      if (has) parts.push(id + ':' + REFUND[id].toLocaleString());
    });
    return parts.join(' / ');
  }

  var COLOR_NAME = { green: '緑', red: '赤', gold: '金' };

  /** SSR 1つあたりの重み（3 / 1000 = 0.3%）。全プール共通 */
  var SSR_WEIGHT = 3;

  /* ---------- プール定義（重みは合計1000） ---------- */
  var DEFS = [
    {
      id: 'icon',
      kind: 'icon',
      name: 'アイコンガチャ',
      icon: '🎨',
      desc: 'ショップの有料アイコンから1つ。大森元貴（金）・野田洋次郎（金）12,000コインも狙えます。',
      unit: 500,        // 1回
      multi: 4500,      // 10連（1回×10 = 5,000 より 500 お得）
      pool: [
        { id: 'ic_omori_gold',  w: 3,   rarity: 'SSR' },  // 12,000（0.3%）
        { id: 'ic_noda_gold',   w: 3,   rarity: 'SSR' },  // 12,000（0.3%）
        /* ⏰ 期間限定（〜12/6）：CUTIE STREET 金アイコン8種は期間中だけSSRに入る */
        { id: 'ic_cs_sano',     w: 3,   rarity: 'SSR' },  // 12,000
        { id: 'ic_cs_furusawa', w: 3,   rarity: 'SSR' },  // 12,000
        { id: 'ic_cs_itakura',  w: 3,   rarity: 'SSR' },  // 12,000
        { id: 'ic_cs_kawamoto', w: 3,   rarity: 'SSR' },  // 12,000
        { id: 'ic_cs_masuda',   w: 3,   rarity: 'SSR' },  // 12,000
        { id: 'ic_cs_manabe',   w: 3,   rarity: 'SSR' },  // 12,000
        { id: 'ic_cs_umeda',    w: 3,   rarity: 'SSR' },  // 12,000
        { id: 'ic_cs_sakuraba', w: 3,   rarity: 'SSR' },  // 12,000
        /* 無印の大森元貴（10,000）は廃止 → プールから外し、割合は全体で再正規化 */
        { id: 'ic_fujisawa',    w: 18,  rarity: 'SR'  },  //  7,500
        { id: 'ic_wakai',       w: 18,  rarity: 'SR'  },  //  7,500
        { id: 'ic_omori_red',   w: 23,  rarity: 'SR'  },  //  6,000
        { id: 'ic_omori_green', w: 36,  rarity: 'SR'  },  //  4,000
        { id: 'ic_crown',       w: 74,  rarity: 'R'   },  //    500
        { id: 'ic_neko',        w: 92,  rarity: 'R'   },  //    350
        { id: 'ic_star',        w: 129, rarity: 'R'   },  //    300
        { id: 'ic_note',        w: 184, rarity: 'N'   },  //    200
        { id: 'ic_flame',       w: 412, rarity: 'N'   }   //    150
      ]
    },
    {
      id: 'title',
      kind: 'title',
      name: '称号ガチャ',
      icon: '🏷️',
      desc: 'ショップの称号から1つ。「好きな曲は（金）」「生粋のミセスファン（金）」10,000コインも狙えます。',
      unit: 400,
      multi: 3600,      // 10連（1回×10 = 4,000 より 400 お得）
      pool: [
        { id: 't_mrs_gold',   w: 3, rarity: 'SSR' },  // 10,000（0.3%）
        { id: 't_song_gold',  w: 3, rarity: 'SSR' },  // 10,000（0.3%）
        /* ⏰ 期間限定（〜12/6）：Wimper（金）10,000は期間中だけSSRに入る */
        { id: 't_wimper_gold', w: 3, rarity: 'SSR' },  // 10,000（0.3%）
        /* ⏰ 期間限定（〜12/6）：CUTIE STREET メンバー別（金）10,000×8種も期間中だけSSRに入る */
        { id: 't_cs_sano',     w: 3, rarity: 'SSR' },  // 10,000（0.3%）
        { id: 't_cs_furusawa', w: 3, rarity: 'SSR' },  // 10,000（0.3%）
        { id: 't_cs_itakura',  w: 3, rarity: 'SSR' },  // 10,000（0.3%）
        { id: 't_cs_kawamoto', w: 3, rarity: 'SSR' },  // 10,000（0.3%）
        { id: 't_cs_masuda',   w: 3, rarity: 'SSR' },  // 10,000（0.3%）
        { id: 't_cs_manabe',   w: 3, rarity: 'SSR' },  // 10,000（0.3%）
        { id: 't_cs_umeda',    w: 3, rarity: 'SSR' },  // 10,000（0.3%）
        { id: 't_cs_sakuraba', w: 3, rarity: 'SSR' },  // 10,000（0.3%）
        { id: 't_mrs_red',    w: 25, rarity: 'SR'  },  //  5,000
        { id: 't_song_red',   w: 30, rarity: 'SR'  },  //  4,000
        { id: 't_mrs_green',  w: 30, rarity: 'R'   },  //  3,000
        { id: 't_song_green', w: 35, rarity: 'R'   },  //  2,000
        /* オリジナル称号20種（各1,000）は N で高確率 */
        { id: 't_denko',        w: 43, rarity: 'N' },
        { id: 't_nomiss',       w: 43, rarity: 'N' },
        { id: 't_kokou',        w: 43, rarity: 'N' },
        { id: 't_bakusoku',     w: 43, rarity: 'N' },
        { id: 't_combo',        w: 43, rarity: 'N' },
        { id: 't_shizuka',      w: 43, rarity: 'N' },
        { id: 't_houkago',      w: 43, rarity: 'N' },
        { id: 't_shinya',       w: 43, rarity: 'N' },
        { id: 't_ichigeki',     w: 43, rarity: 'N' },
        { id: 't_kaze',         w: 43, rarity: 'N' },
        { id: 't_fukutsu',      w: 43, rarity: 'N' },
        { id: 't_misutacchi',   w: 43, rarity: 'N' },
        { id: 't_mugen',        w: 43, rarity: 'N' },
        { id: 't_renda',        w: 43, rarity: 'N' },
        { id: 't_kokken',       w: 43, rarity: 'N' },
        { id: 't_kousoku',      w: 43, rarity: 'N' },
        { id: 't_shoubushi',    w: 43, rarity: 'N' },
        { id: 't_zekkouchou',   w: 43, rarity: 'N' },
        { id: 't_kiroku',       w: 43, rarity: 'N' },
        { id: 't_densetsu',     w: 43, rarity: 'N' }
      ]
    },
    {
      id: 'gear',
      kind: 'gear',
      name: '装備ガチャ',
      icon: '⚔️',
      desc: '有料の武器・防具・お守り10種から1つ。当たるたびに残り使用回数が +2回 されます。',
      unit: 300,
      multi: 2700,      // 10連（1回×10 = 3,000 より 300 お得）
      pool: [
        { id: 'kb_legend', w: 3,   rarity: 'SSR' },  // 3,000（0.3%）
        { id: 'ar_dragon', w: 40,  rarity: 'SR'  },  // 1,500
        { id: 'kb_rain',   w: 50,  rarity: 'SR'  },  // 1,200
        { id: 'ch_star',   w: 50,  rarity: 'SR'  },  // 1,200
        { id: 'ch_cat',    w: 90,  rarity: 'R'   },  //   700
        { id: 'ar_mail',   w: 100, rarity: 'R'   },  //   600
        { id: 'kb_game',   w: 100, rarity: 'R'   },  //   500
        { id: 'ar_hood',   w: 150, rarity: 'N'   },  //   200
        { id: 'kb_mech',   w: 190, rarity: 'N'   },  //   150
        { id: 'ch_bell',   w: 210, rarity: 'N'   }   //   150
      ]
    }
  ];

  /* ---------- カタログから名前・価格を引く ---------- */
  function resolve(kind, id) {
    if (kind === 'icon') return Icon.find(id);
    if (kind === 'title') return Title.find(id);
    if (kind === 'gear') { var f = Gear.findAny(id); return f ? f.item : null; }
    return null;
  }

  function labelOf(kind, item) {
    if (kind === 'title') {
      if (item.song) return '好きな曲は（' + (COLOR_NAME[item.variant] || '') + '）';
      if (item.variant && item.variant !== 'normal') return item.name + '（' + (COLOR_NAME[item.variant] || '') + '）';
      return item.name;
    }
    return item.name;
  }

  /**
   * 重みの合計を 1000（=100%）にそろえる。
   * SSR は重み 3（= 0.3%）で固定し、残り（1000 - 3 × SSR数）を SR / R / N に
   * 元の比率で配分する（整数・最大剰余法）。期間限定アイテムがプールに
   * 入ったり抜けたりしても、SSR はどれも正確に 0.3% のままになる。
   */
  function distribute(entries, target) {
    if (!entries.length) return;
    var total = 0;
    entries.forEach(function (e) { total += e.w; });
    if (!total) return;

    var scale = target / total;
    var parts = entries.map(function (e) {
      var v = e.w * scale;
      var base = Math.floor(v);
      return { e: e, w: Math.max(1, base), frac: v - base };
    });
    var sum = 0;
    parts.forEach(function (p) { sum += p.w; });

    /* 端数は小数部の大きい順に1ずつ足す（合計が target を超えたら重い所から削る） */
    var diff = target - sum;
    var order = parts.slice().sort(function (a, b) { return b.frac - a.frac; });
    for (var i = 0; diff > 0 && order.length; i++) { order[i % order.length].w += 1; diff -= 1; }
    while (diff < 0) {
      var big = parts.filter(function (p) { return p.w > 1; })
        .sort(function (a, b) { return b.w - a.w; })[0];
      if (!big) break;
      big.w -= 1; diff += 1;
    }
    parts.forEach(function (p) { p.e.w = p.w; });
  }

  function normalize(entries) {
    if (!entries.length) return;
    var ssr = [], rest = [];
    entries.forEach(function (e) { (e.rarity === 'SSR' ? ssr : rest).push(e); });
    var target = 1000 - SSR_WEIGHT * ssr.length;
    if (target < rest.length) target = rest.length;   // 念のため（SSRが多すぎる場合）
    ssr.forEach(function (e) { e.w = SSR_WEIGHT; });
    distribute(rest, target);
  }

  function build(def) {
    var entries = [];
    def.pool.forEach(function (row) {
      var item = resolve(def.kind, row.id);
      if (!item) {
        if (global.console) global.console.warn('[gacha] カタログにないアイテム: ' + row.id);
        return;
      }
      /* 期間限定の販売が終わったアイテムはプールから外す（所持・装備には影響しない） */
      if (global.Limited && !global.Limited.isActive(item)) return;
      entries.push({
        kind: def.kind,
        id: row.id,
        name: labelOf(def.kind, item),
        price: item.price || 0,
        rarity: TIERS[row.rarity] ? row.rarity : 'N',
        w: row.w,
        refund: REFUND[row.rarity] || 0,
        limited: !!(global.Limited && global.Limited.isLimited(item))
      });
    });
    normalize(entries);
    var total = 0;
    entries.forEach(function (e) { total += e.w; });
    entries.forEach(function (e) { e.p = e.w / (total || 1); });
    def.entries = entries;
    def.totalWeight = total;
    def.refundBy = REFUND;   // 重複時の還元額（N:100 / R:300 / SR:500 / SSR:1,000）

    /* 提供内容の説明（ショップの品ぞろえに合わせて自動で書き換え） */
    var paid = entries.filter(function (e) { return e.price > 0; });
    var lim = entries.filter(function (e) { return e.limited; });
    if (def.kind === 'icon') {
      def.desc = 'ショップの有料アイコン' + paid.length + '種から1つ。大森元貴（金）・野田洋次郎（金）12,000コインも狙えます。' +
        (lim.length ? '（⏰ 期間限定 ' + lim.length + '種を含む）' : '');
    } else if (def.kind === 'title') {
      def.desc = 'ショップの称号' + paid.length + '種から1つ。「好きな曲は（金）」「生粋のミセスファン（金）」「〇〇のファン（金）」10,000コインも狙えます。' +
        (lim.length ? '（⏰ 期間限定 ' + lim.length + '種を含む）' : '');
    }
    return def;
  }

  DEFS.forEach(build);

  /** 期間が切り替わったときにプールを組み直す（ショップを開いたときなどに呼ぶ） */
  function refresh() {
    DEFS.forEach(build);
    return audit();
  }

  function list() { return DEFS.slice(); }
  function find(id) {
    for (var i = 0; i < DEFS.length; i++) if (DEFS[i].id === id) return DEFS[i];
    return null;
  }

  /* ---------- 抽選 ---------- */
  function drawOnce(def) {
    var r = Math.random() * def.totalWeight;
    var acc = 0;
    for (var i = 0; i < def.entries.length; i++) {
      acc += def.entries[i].w;
      if (r < acc) return def.entries[i];
    }
    return def.entries[def.entries.length - 1];
  }

  function draw(def, count) {
    var n = count === 10 ? 10 : 1;
    var out = [];
    for (var i = 0; i < n; i++) out.push(drawOnce(def));
    return out;
  }

  /* ---------- 提供割合（確率一覧） ---------- */
  /** 表示用の割合（%）。エントリを渡すと正規化後の値、重みを渡すと 1/10 */
  function pct(e) {
    if (e && typeof e === 'object') return (Number(e.p) || 0) * 100;
    return (Number(e) || 0) / 10;
  }

  function tierRows(def) {
    var map = {};
    def.entries.forEach(function (e) {
      if (!map[e.rarity]) map[e.rarity] = { rarity: e.rarity, count: 0, percent: 0, prices: [] };
      map[e.rarity].count += 1;
      map[e.rarity].percent += pct(e);
      map[e.rarity].prices.push(e.price);
    });
    var rows = [];
    TIER_ORDER.forEach(function (t) { if (map[t]) rows.push(map[t]); });
    rows.forEach(function (r) {
      var sorted = r.prices.slice().sort(function (a, b) { return b - a; });
      r.min = sorted[sorted.length - 1];
      r.max = sorted[0];
    });
    return rows;
  }

  function sortedEntries(def) {
    return def.entries.slice().sort(function (a, b) {
      var d = TIERS[a.rarity].order - TIERS[b.rarity].order;
      return d !== 0 ? d : b.price - a.price;
    });
  }

  function bestTier(results) {
    var best = 'N';
    results.forEach(function (r) {
      if (TIERS[r.rarity].order < TIERS[best].order) best = r.rarity;
    });
    return best;
  }

  /* ---------- プールの点検（価格が高いほど低確率か／取りこぼしがないか） ---------- */
  function audit() {
    var issues = [];
    DEFS.forEach(function (def) {
      var total = 0;
      def.entries.forEach(function (e) { total += e.w; });
      if (total !== 1000) issues.push(def.id + ': 重みの合計が ' + total + '（1000 にしてください）');

      // 価格順に並べて、高いアイテムの重みが安いアイテム以上になっていないか
      var byPrice = def.entries.slice().sort(function (a, b) { return b.price - a.price; });
      for (var i = 1; i < byPrice.length; i++) {
        var hi = byPrice[i - 1], lo = byPrice[i];
        if (hi.price > lo.price && hi.w > lo.w) {
          issues.push(def.id + ': ' + hi.name + '（' + hi.price + '）の方が ' + lo.name + '（' + lo.price + '）より当たりやすい');
        }
      }

      // 有料カタログの取りこぼし（期間限定は「いま売っているもの」だけで見る）
      var ids = def.entries.map(function (e) { return e.id; });
      var all = [];
      if (def.kind === 'icon') all = Icon.forSale ? Icon.forSale() : Icon.list();
      if (def.kind === 'title') all = Title.forSale ? Title.forSale() : Title.list();
      if (def.kind === 'gear') all = Gear.allIds().map(function (id) { return Gear.findAny(id).item; });
      all.forEach(function (it) {
        if (it.price > 0 && ids.indexOf(it.id) < 0) issues.push(def.id + ': ' + it.name + ' がガチャに入っていません');
      });
    });
    return issues;
  }

  global.Gacha = {
    TIERS: TIERS,
    TIER_ORDER: TIER_ORDER,
    REFUND: REFUND,
    refundOf: refundOf,
    refundText: refundText,
    list: list,
    find: find,
    refresh: refresh,
    draw: draw,
    drawOnce: drawOnce,
    tierRows: tierRows,
    sortedEntries: sortedEntries,
    bestTier: bestTier,
    pct: pct,
    audit: audit
  };

  var issues = audit();
  if (issues.length && global.console) issues.forEach(function (m) { global.console.warn('[gacha] ' + m); });
})(typeof window !== 'undefined' ? window : globalThis);
