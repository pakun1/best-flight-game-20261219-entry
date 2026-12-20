// rng.js — seeded deterministic randomness (mulberry32). The archipelago,
// lantern villages, stars and clouds are identical on every load, so the
// screenshot states and the self-test reproduce exactly. ?seed= reshuffles.
(function () {
  "use strict";
  var LL = (window.LL = window.LL || {});

  function hashSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A small helper object: range, int, pick, chance, gaussian-ish bell.
  function makeRng(seed) {
    var next = mulberry32(typeof seed === "string" ? hashSeed(seed) : seed);
    return {
      next: next,
      range: function (lo, hi) { return lo + next() * (hi - lo); },
      int: function (lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      chance: function (p) { return next() < p; },
      bell: function () { return (next() + next() + next()) / 3; }, // 0..1, centred
    };
  }

  LL.makeRng = makeRng;
  LL.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
  LL.lerp = function (a, b, t) { return a + (b - a) * t; };
  LL.wrapAngle = function (a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };
})();
