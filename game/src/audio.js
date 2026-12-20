// audio.js — every sound synthesized with WebAudio: a puttering engine whose
// pitch follows the throttle, wind rush that grows with speed, ring chimes,
// the parcel splash, a crash thud and a small lantern-festival fanfare.
// Nothing starts until the first user gesture (browser autoplay rule).
(function () {
  "use strict";
  var LL = (window.LL = window.LL || {});

  var ctx = null, master = null, engineOsc = null, engineGain = null;
  var windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);

    // Engine: sawtooth + sub sine through a lowpass, putter via LFO on gain.
    var filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 520; filter.Q.value = 2;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator(); engineOsc.type = "sawtooth"; engineOsc.frequency.value = 62;
    var sub = ctx.createOscillator(); sub.type = "sine"; sub.frequency.value = 31;
    var subGain = ctx.createGain(); subGain.gain.value = 0.6;
    var lfo = ctx.createOscillator(); lfo.frequency.value = 11;
    var lfoGain = ctx.createGain(); lfoGain.gain.value = 0.35;
    lfo.connect(lfoGain); lfoGain.connect(engineGain.gain);
    engineOsc.connect(filter); sub.connect(subGain); subGain.connect(filter);
    filter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); sub.start(); lfo.start();

    // Wind: looped noise buffer through a bandpass.
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    var bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.5;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(bp); bp.connect(windGain); windGain.connect(master);
    noise.start();
    return true;
  }

  function tone(freq, dur, type, vol, delay, glideTo) {
    if (!ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(freq, t0);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  LL.audio = {
    unlock: function () { ensure(); },
    setMuted: function (m) {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.55;
    },
    isMuted: function () { return muted; },
    // Called every frame while flying; silent on menus.
    engine: function (throttle, speed, flying) {
      if (!ctx) return;
      var t = ctx.currentTime;
      var target = flying ? 0.05 + throttle * 0.075 : 0;
      engineGain.gain.setTargetAtTime(target, t, 0.12);
      engineOsc.frequency.setTargetAtTime(52 + throttle * 58, t, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speed / 1400) : 0, t, 0.2);
    },
    ring: function (n) { // rising pentatonic chime per ring
      var scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5];
      var f = scale[Math.min(n, scale.length - 1)];
      tone(f, 0.7, "sine", 0.22); tone(f * 2, 0.45, "sine", 0.07);
    },
    drop: function () { tone(880, 0.5, "sine", 0.1, 0, 220); },
    splash: function () { tone(300, 0.35, "triangle", 0.16, 0, 90); },
    delivered: function () {
      [659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, 0.6, "triangle", 0.2, i * 0.11); });
    },
    crash: function () { tone(110, 0.8, "sawtooth", 0.25, 0, 34); tone(55, 1.0, "sine", 0.3, 0, 28); },
    fanfare: function () {
      [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
        tone(f, 0.55, "triangle", 0.2, i * 0.13);
      });
    },
    click: function () { tone(740, 0.08, "triangle", 0.12); },
    warn: function () { tone(196, 0.18, "square", 0.06); },
  };
})();
