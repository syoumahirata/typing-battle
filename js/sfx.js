/* =========================================================
   sfx.js — Web Audio でつくる効果音（外部ファイルなし）
   ========================================================= */
(function (global) {
  'use strict';

  var ctx = null;
  var master = null;
  var noiseBuf = null;
  var muted = false;

  function ensure() {
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.45;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  function now() { return ctx.currentTime; }

  function tone(opts) {
    if (muted || !ensure()) return;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    var t = now() + (opts.delay || 0);
    var dur = opts.dur || 0.1;
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(opts.freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain || 0.08, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, gainVal, freq, delay) {
    if (muted || !ensure()) return;
    if (!noiseBuf) {
      var len = Math.floor(ctx.sampleRate * 0.4);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    var f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq || 1200;
    f.Q.value = 0.8;
    var g = ctx.createGain();
    var t = now() + (delay || 0);
    g.gain.setValueAtTime(gainVal || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + dur + 0.02);
  }

  var SFX = {
    init: function () { ensure(); },

    setMuted: function (v) {
      muted = !!v;
      if (master) master.gain.value = muted ? 0 : 0.45;
      return muted;
    },
    isMuted: function () { return muted; },

    play: function (name) {
      if (muted) return;
      if (!ensure()) return;
      switch (name) {
        case 'key':
          tone({ type: 'square', freq: 1180, to: 820, dur: 0.035, gain: 0.035 });
          break;
        case 'miss':
          tone({ type: 'sawtooth', freq: 190, to: 90, dur: 0.13, gain: 0.07 });
          noise(0.08, 0.05, 400);
          break;
        case 'combo':
          tone({ type: 'triangle', freq: 880, dur: 0.06, gain: 0.05 });
          tone({ type: 'triangle', freq: 1174, dur: 0.06, gain: 0.05, delay: 0.05 });
          tone({ type: 'triangle', freq: 1568, dur: 0.09, gain: 0.05, delay: 0.1 });
          break;
        case 'hit':
          tone({ type: 'sine', freq: 120, to: 45, dur: 0.18, gain: 0.14 });
          noise(0.12, 0.1, 900);
          break;
        case 'attack':
          tone({ type: 'square', freq: 660, to: 1320, dur: 0.08, gain: 0.04 });
          break;
        case 'count':
          tone({ type: 'sine', freq: 660, dur: 0.09, gain: 0.09 });
          break;
        case 'go':
          tone({ type: 'sine', freq: 990, dur: 0.16, gain: 0.11 });
          tone({ type: 'sine', freq: 1320, dur: 0.22, gain: 0.08, delay: 0.06 });
          break;
        case 'win':
          [523, 659, 784, 1047].forEach(function (f, i) {
            tone({ type: 'triangle', freq: f, dur: 0.22, gain: 0.09, delay: i * 0.11 });
          });
          break;
        case 'lose':
          [440, 370, 294, 220].forEach(function (f, i) {
            tone({ type: 'sine', freq: f, dur: 0.24, gain: 0.08, delay: i * 0.12 });
          });
          break;
        case 'levelup':
          [659, 784, 988, 1319].forEach(function (f, i) {
            tone({ type: 'square', freq: f, dur: 0.14, gain: 0.06, delay: i * 0.09 });
          });
          break;
        case 'join':
          tone({ type: 'sine', freq: 520, dur: 0.1, gain: 0.08 });
          tone({ type: 'sine', freq: 780, dur: 0.16, gain: 0.07, delay: 0.1 });
          break;
      }
    }
  };

  global.Sfx = SFX;
})(typeof window !== 'undefined' ? window : globalThis);
