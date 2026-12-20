// world.js — the volcanic archipelago of Lentera Langit, laid out by hand
// and dressed with seeded detail: lantern villages on the slopes, fishing
// boats with paper lamps, drifting cloud banks and a star field. World
// units are metres; +x is east, +y is north, altitude is metres above sea.
(function () {
  "use strict";
  var LL = (window.LL = window.LL || {});

  // name, centre, radius, peak height, kind. The two volcanoes carry ember
  // craters; the rest are green-dark cones with lantern villages.
  var ISLAND_DEFS = [
    ["Gunung Api",   -780, 2700, 980, 430, "volcano"],
    ["Pulau Lentera",  620, 1500, 640, 210, "village"],
    ["Pulau Kecil",  -1150,  900, 420, 130, "village"],
    ["Tanjung Emas",  1450, 3100, 760, 260, "village"],
    ["Gunung Bara",   1750, 5300, 1050, 470, "volcano"],
    ["Pulau Sunyi",  -1650, 4300, 700, 240, "village"],
    ["Karang Lampu",   150, 4300, 480, 150, "village"],
    ["Pulau Jauh",    -500, 6400, 900, 320, "village"],
    ["Tanjung Rembulan", 1500, 7200, 820, 290, "village"],
    ["Pulau Bujur",  -2100, 1800, 560, 180, "village"],
    ["Pulau Timur",   2400,  900, 680, 220, "village"],
    ["Karang Selatan", 300, -1400, 620, 170, "village"],
    ["Pulau Barat",  -2600, 5600, 760, 250, "village"],
    ["Pulau Utara",    200, 8600, 980, 340, "village"],
  ];

  // Three courier runs. Rings thread a curving route north; the parcel raft
  // waits past the last ring. Wind pushes the plane sideways on later runs.
  var MISSIONS = [
    {
      id: 1, name: "Senja Pertama", sub: "First Dusk",
      brief: "4 rings · calm air · raft delivery",
      time: 150, wind: 0, dark: 0,
      rings: [[0, 950, 175], [330, 1750, 205], [120, 2600, 235], [520, 3400, 195]],
      target: [980, 4150],
    },
    {
      id: 2, name: "Angin Gunung", sub: "Mountain Wind",
      brief: "6 rings · crosswind · past the volcano",
      time: 165, wind: 7, dark: 0.35,
      rings: [[-260, 900, 190], [-620, 1750, 260], [-180, 2650, 320],
              [420, 3450, 240], [900, 4300, 300], [1250, 5150, 230]],
      target: [820, 6000],
    },
    {
      id: 3, name: "Malam Seribu Lentera", sub: "Night of a Thousand Lanterns",
      brief: "8 rings · strong wind · full dark",
      time: 180, wind: 13, dark: 0.75,
      rings: [[300, 850, 180], [760, 1600, 240], [250, 2400, 300],
              [-450, 3200, 360], [-150, 4100, 280], [550, 4900, 330],
              [1150, 5750, 260], [1400, 6550, 220]],
      target: [1050, 7350],
    },
  ];

  function buildWorld(seed) {
    var rng = LL.makeRng(seed);
    var islands = ISLAND_DEFS.map(function (d, idx) {
      var isl = {
        name: d[0], x: d[1], y: d[2], r: d[3], peak: d[4], kind: d[5],
        seedPhase: rng.range(0, Math.PI * 2),
        ridge: rng.range(0.75, 1.25),
        lanterns: [], palms: [],
      };
      // Lantern village: warm dots clustered on the lower slopes and shore.
      var n = isl.kind === "volcano" ? 26 : 44;
      for (var i = 0; i < n; i++) {
        var ang = rng.range(0, Math.PI * 2);
        var fr = 0.45 + rng.bell() * 0.52; // fraction of radius
        var lx = isl.x + Math.cos(ang) * isl.r * fr;
        var ly = isl.y + Math.sin(ang) * isl.r * fr;
        isl.lanterns.push({
          x: lx, y: ly, alt: heightAtIsland(isl, lx, ly) + 3,
          hue: rng.pick(["#ffb347", "#ffd97a", "#ff9a3c", "#ffe9b0"]),
          tw: rng.range(0, Math.PI * 2),
        });
      }
      // Palm silhouettes near the shore.
      for (var p = 0; p < 14; p++) {
        var pa = rng.range(0, Math.PI * 2);
        var pf = rng.range(0.86, 0.99);
        var px = isl.x + Math.cos(pa) * isl.r * pf;
        var py = isl.y + Math.sin(pa) * isl.r * pf;
        isl.palms.push({ x: px, y: py, alt: heightAtIsland(isl, px, py), s: rng.range(0.8, 1.4), lean: rng.range(-0.25, 0.25) });
      }
      isl.idx = idx;
      return isl;
    });

    // Fishing boats: hull + one paper lamp, bobbing on the swell.
    var boats = [];
    for (var b = 0; b < 26; b++) {
      var bx = rng.range(-2800, 3000), by = rng.range(-600, 8200);
      if (terrainHeight(islands, bx, by) > 4) { b--; continue; }
      boats.push({ x: bx, y: by, heading: rng.range(0, Math.PI * 2), phase: rng.range(0, 9) });
    }

    // Cloud banks at courier altitude and above.
    var clouds = [];
    for (var c = 0; c < 42; c++) {
      clouds.push({
        x: rng.range(-3400, 3600), y: rng.range(-800, 9200),
        alt: rng.range(400, 640), r: rng.range(160, 420),
        puffs: 5 + rng.int(0, 4), seed: rng.range(0, 99),
      });
    }

    // Stars in sky space: azimuth fraction + height fraction + twinkle.
    var stars = [];
    for (var s = 0; s < 340; s++) {
      stars.push({ az: rng.next(), h: Math.pow(rng.next(), 1.6), r: rng.range(0.6, 2.1), tw: rng.range(0, 9) });
    }

    return { islands: islands, boats: boats, clouds: clouds, stars: stars, missions: MISSIONS };
  }

  // Cone profile with a soft shoulder; volcanoes flatten into a crater rim.
  function heightAtIsland(isl, x, y) {
    var dx = x - isl.x, dy = y - isl.y;
    var d = Math.sqrt(dx * dx + dy * dy) / isl.r;
    if (d >= 1) return 0;
    var t = 1 - d;
    var h = isl.peak * Math.pow(t, 1.55);
    if (isl.kind === "volcano" && d < 0.16) h = isl.peak * (0.9 + d * 0.6); // crater dip
    return h;
  }

  function terrainHeight(islands, x, y) {
    var h = 0;
    for (var i = 0; i < islands.length; i++) {
      var isl = islands[i];
      var dx = x - isl.x, dy = y - isl.y;
      if (dx * dx + dy * dy < isl.r * isl.r) {
        var ih = heightAtIsland(isl, x, y);
        if (ih > h) h = ih;
      }
    }
    return h;
  }

  LL.buildWorld = buildWorld;
  LL.terrainHeight = terrainHeight;
  LL.heightAtIsland = heightAtIsland;
})();
