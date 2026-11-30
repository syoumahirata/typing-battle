/* =========================================================
   net.js — 通信層
   ・同じブラウザの別タブ : BroadcastChannel（ネット不要）
   ・別端末同士         : PeerJS(WebRTC) 公開シグナリング
   どちらも同じ Link インターフェース（send / onmessage / onclose）
   ========================================================= */
(function (global) {
  'use strict';

  var tabId = 't' + Math.random().toString(36).slice(2, 9);
  var BUS_NAME = 'typebattle-bus-v1';
  var bus = null;
  try { if (global.BroadcastChannel) bus = new global.BroadcastChannel(BUS_NAME); } catch (e) { bus = null; }

  var subs = [];

  if (bus) {
    bus.onmessage = function (ev) {
      var m = ev.data;
      if (!m || m.from === tabId) return;
      for (var i = 0; i < subs.length; i++) {
        try { subs[i](m); } catch (e) {}
      }
    };
  }

  function subscribe(fn) {
    subs.push(fn);
    return function () {
      var i = subs.indexOf(fn);
      if (i >= 0) subs.splice(i, 1);
    };
  }

  function peerReady() { return typeof global.Peer === 'function'; }

  function peerId(code) { return 'tbg-' + String(code).toLowerCase(); }
  function friendPeerId(code) { return 'tbf-' + String(code).toLowerCase(); }

  /* ---------------- Link ---------------- */
  function Link(kind) {
    this.kind = kind;
    this.alive = true;
    this.onmessage = null;
    this.onclose = null;
  }
  Link.prototype.send = function () {};
  Link.prototype.close = function () {};

  function makeBCLink(code, otherTab) {
    var link = new Link('local');
    var unsub = subscribe(function (m) {
      if (m.code !== code || m.from !== otherTab) return;
      if (m.t === 'msg' && link.onmessage) link.onmessage(m.payload);
      if (m.t === 'bye') {
        link.alive = false;
        unsub();
        if (link.onclose) link.onclose();
      }
    });
    link.send = function (obj) {
      if (!link.alive || !bus) return;
      bus.postMessage({ t: 'msg', code: code, from: tabId, payload: obj });
    };
    link.close = function () {
      if (!link.alive) return;
      link.alive = false;
      if (bus) bus.postMessage({ t: 'bye', code: code, from: tabId });
      unsub();
    };
    return link;
  }

  function makePeerLink(conn, peer) {
    var link = new Link('p2p');
    conn.on('data', function (d) {
      var obj = d;
      if (typeof d === 'string') {
        try { obj = JSON.parse(d); } catch (e) { return; }
      }
      if (link.onmessage && obj) link.onmessage(obj);
    });
    conn.on('close', function () {
      if (!link.alive) return;
      link.alive = false;
      if (link.onclose) link.onclose();
    });
    conn.on('error', function () {});
    link.send = function (obj) {
      if (!link.alive) return;
      try { conn.send(obj); } catch (e) {}
    };
    link.close = function () {
      if (!link.alive) return;
      link.alive = false;
      try { conn.close(); } catch (e) {}
      if (peer) { try { peer.destroy(); } catch (e) {} }
    };
    return link;
  }

  /* ---------------- host ---------------- */
  function hostRoom(code, cbs) {
    cbs = cbs || {};
    var state = { link: null, closed: false, peer: null, unsub: null };

    function adopt(link, kind) {
      if (state.link || state.closed) { link.close(); return; }
      state.link = link;
      link.onclose = function () {
        state.link = null;
        if (cbs.onclose) cbs.onclose();
      };
      if (cbs.onlink) cbs.onlink(link, kind);
    }

    if (bus) {
      state.unsub = subscribe(function (m) {
        if (m.t !== 'join' || m.code !== code) return;
        if (state.link || state.closed) {
          bus.postMessage({ t: 'full', code: code, from: tabId, to: m.from });
          return;
        }
        bus.postMessage({ t: 'accepted', code: code, from: tabId, to: m.from });
        adopt(makeBCLink(code, m.from), 'local');
      });
    }

    if (peerReady()) {
      try {
        var peer = new global.Peer(peerId(code), { debug: 0 });
        state.peer = peer;
        peer.on('connection', function (conn) {
          conn.on('open', function () {
            if (state.link) { try { conn.close(); } catch (e) {} return; }
            adopt(makePeerLink(conn, null), 'p2p');
          });
        });
        peer.on('error', function (err) {
          if (cbs.onerror) cbs.onerror(err);
        });
      } catch (e) {
        if (cbs.onerror) cbs.onerror(e);
      }
    }

    return {
      code: code,
      kind: 'host',
      get link() { return state.link; },
      send: function (obj) { if (state.link) state.link.send(obj); },
      close: function () {
        state.closed = true;
        if (state.unsub) state.unsub();
        if (state.link) state.link.close();
        if (state.peer) { try { state.peer.destroy(); } catch (e) {} }
      },
      reopen: function () { state.closed = false; }
    };
  }

  /* ---------------- guest ---------------- */
  function joinRoom(code, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      var cleanups = [];
      var peerRef = null;

      function cleanup() {
        cleanups.forEach(function (f) { try { f(); } catch (e) {} });
        cleanups = [];
      }
      function done(link, kind) {
        if (settled) return;
        settled = true;
        cleanup();
        resolve({ link: link, kind: kind });
      }
      function fail(err) {
        if (settled) return;
        settled = true;
        cleanup();
        if (peerRef) { try { peerRef.destroy(); } catch (e) {} }
        reject(err);
      }

      var limit = timeoutMs || 10000;
      var timer = setTimeout(function () {
        fail(new Error('ルームが見つかりませんでした。コードと接続を確認してください。'));
      }, limit);
      cleanups.push(function () { clearTimeout(timer); });

      if (bus) {
        var unsub = subscribe(function (m) {
          if (m.code !== code || m.to !== tabId) return;
          if (m.t === 'accepted') {
            var link = makeBCLink(code, m.from);
            if (peerRef) { try { peerRef.destroy(); } catch (e) {} peerRef = null; }
            done(link, 'local');
          } else if (m.t === 'full') {
            fail(new Error('このルームは満員です。別のコードでルームを作ってください。'));
          }
        });
        cleanups.push(unsub);
        bus.postMessage({ t: 'join', code: code, from: tabId });
        var iv = setInterval(function () {
          if (settled || !bus) return;
          bus.postMessage({ t: 'join', code: code, from: tabId });
        }, 1200);
        cleanups.push(function () { clearInterval(iv); });
      }

      if (peerReady()) {
        try {
          peerRef = new global.Peer(undefined, { debug: 0 });
          peerRef.on('open', function () {
            if (settled) return;
            var conn = peerRef.connect(peerId(code), { reliable: true });
            conn.on('open', function () {
              done(makePeerLink(conn, peerRef), 'p2p');
            });
            conn.on('error', function () {});
          });
          peerRef.on('error', function () { /* peer-unavailable はBC待ちへ */ });
        } catch (e) {}
      }
    });
  }

  /* ---------------- friend presence ---------------- */
  function servePresence(code, getCard) {
    if (!peerReady()) return null;
    var peer;
    try { peer = new global.Peer(friendPeerId(code), { debug: 0 }); } catch (e) { return null; }
    peer.on('connection', function (conn) {
      conn.on('open', function () {
        conn.on('data', function (d) {
          if (d && d.t === 'card') {
            try { conn.send({ t: 'card-res', card: getCard() }); } catch (e) {}
            setTimeout(function () { try { conn.close(); } catch (e) {} }, 300);
          }
        });
      });
    });
    peer.on('error', function () {});
    return peer;
  }

  function fetchCard(code, timeoutMs) {
    return new Promise(function (resolve, reject) {
      if (!peerReady()) return reject(new Error('この環境ではオンライン取得が使えません'));
      var peer;
      try { peer = new global.Peer(undefined, { debug: 0 }); }
      catch (e) { return reject(e); }

      var timer = setTimeout(function () {
        try { peer.destroy(); } catch (e) {}
        reject(new Error('相手が見つかりません（アプリを開いている必要があります）'));
      }, timeoutMs || 7000);

      peer.on('open', function () {
        var conn = peer.connect(friendPeerId(code), { reliable: true });
        conn.on('open', function () { try { conn.send({ t: 'card' }); } catch (e) {} });
        conn.on('data', function (d) {
          if (d && d.t === 'card-res' && d.card) {
            clearTimeout(timer);
            try { peer.destroy(); } catch (e) {}
            resolve(d.card);
          }
        });
        conn.on('error', function () {});
      });
      peer.on('error', function () {
        clearTimeout(timer);
        try { peer.destroy(); } catch (e) {}
        reject(new Error('相手が見つかりません（アプリを開いている必要があります）'));
      });
    });
  }

  global.Net = {
    tabId: tabId,
    peerReady: peerReady,
    hasBus: !!bus,
    hostRoom: hostRoom,
    joinRoom: joinRoom,
    servePresence: servePresence,
    fetchCard: fetchCard
  };
})(typeof window !== 'undefined' ? window : globalThis);
