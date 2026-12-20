// render.js — the dusk archipelago, drawn with a small hand-rolled
// perspective projector on a 2D canvas. Islands are radial cone meshes
// shaded by height and sunset facing, the sea carries lantern reflections,
// and every glow is layered radial gradients. No images, no libraries:
// the whole scene is code, identical for a given seed and clock.
(function () {
  "use strict";
  var LL = (window.LL = window.LL || {});
  var W = 1280, H = 800, FOCAL = 780;
  LL.VIEW = { w: W, h: H };

  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgba(c, a) { return "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + a + ")"; }

  // ---- particles (ring bursts, splash, exhaust, crash smoke) ----
  var particles = [];
  LL.spawnParticles = function (kind, x, y, alt, n, seed) {
    var rng = LL.makeRng(seed || (x * 31 + y * 17 + alt));
    for (var i = 0; i < n; i++) {
      particles.push({
        kind: kind, x: x, y: y, alt: alt,
        vx: rng.range(-16, 16), vy: rng.range(-16, 16),
        vz: kind === "splash" ? rng.range(6, 20) : rng.range(-4, 12),
        life: 0, maxLife: rng.range(0.7, 1.8), size: rng.range(2, 5),
      });
    }
    if (particles.length > 420) particles.splice(0, particles.length - 420);
  };
  LL.clearParticles = function () { particles = []; };
  function stepParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life += dt;
      if (p.life > p.maxLife) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.alt += p.vz * dt;
      p.vz -= (p.kind === "smoke" ? -3 : 14) * dt;
      if (p.alt < 0) p.alt = 0;
    }
  }

  // ---- camera ----
  function makeCamera(plane) {
    var sinH = Math.sin(plane.heading), cosH = Math.cos(plane.heading);
    var horizonY = H * 0.455 + plane.pitch * 420;
    var roll = -plane.bank * 0.52;
    var cosR = Math.cos(roll), sinR = Math.sin(roll);
    var camAlt = plane.alt + 17;
    function project(x, y, alt) {
      var dx = x - plane.x, dy = y - plane.y;
      var fwd = dx * sinH + dy * cosH;
      var right = dx * cosH - dy * sinH;
      if (fwd < 6) return null;
      var sx = W / 2 + (right / fwd) * FOCAL;
      var sy = horizonY - ((alt - camAlt) / fwd) * FOCAL;
      var rx = sx - W / 2, ry = sy - H * 0.47;
      return {
        x: W / 2 + rx * cosR - ry * sinR,
        y: H * 0.47 + rx * sinR + ry * cosR,
        scale: FOCAL / fwd, fwd: fwd,
      };
    }
    // Camera-space coords for near-plane polygon clipping.
    function camSpace(x, y, alt) {
      var dx = x - plane.x, dy = y - plane.y;
      return { r: dx * cosH - dy * sinH, u: alt - camAlt, f: dx * sinH + dy * cosH };
    }
    function projectCam(c) {
      var sx = W / 2 + (c.r / c.f) * FOCAL;
      var sy = horizonY - (c.u / c.f) * FOCAL;
      var rx = sx - W / 2, ry = sy - H * 0.47;
      return { x: W / 2 + rx * cosR - ry * sinR, y: H * 0.47 + rx * sinR + ry * cosR, scale: FOCAL / c.f, fwd: c.f };
    }
    return { project: project, camSpace: camSpace, projectCam: projectCam, horizonY: horizonY, roll: roll, sinH: sinH, cosH: cosH };
  }

  // Clip a camera-space polygon against f >= near, return screen points.
  function clipPoly(cam, pts, near) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var aIn = a.f >= near, bIn = b.f >= near;
      if (aIn) out.push(a);
      if (aIn !== bIn) {
        var t = (near - a.f) / (b.f - a.f);
        out.push({ r: a.r + (b.r - a.r) * t, u: a.u + (b.u - a.u) * t, f: near });
      }
    }
    if (out.length < 3) return null;
    return out.map(function (c) { return cam.projectCam(c); });
  }

  function pathPoly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }

  function glowDot(ctx, x, y, r, color, alpha) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(0.35, color);
    g.addColorStop(1, "rgba(255,160,60,0)");
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---- sky, sea ----
  function drawSky(ctx, cam, plane, world, t, dark) {
    var g = ctx.createLinearGradient(0, 0, 0, cam.horizonY + 60);
    g.addColorStop(0, dark > 0.5 ? "#050818" : "#131a4a");
    g.addColorStop(0.42, dark > 0.5 ? "#141038" : "#33255e");
    g.addColorStop(0.72, "#6e2f5e");
    g.addColorStop(0.92, "#c65a3a");
    g.addColorStop(1, "#f59a4e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Stars fade in with darkness and altitude above the glow.
    var starAlpha = 0.35 + dark * 0.65;
    for (var i = 0; i < world.stars.length; i++) {
      var s = world.stars[i];
      var relAz = LL.wrapAngle(s.az * Math.PI * 2 - plane.heading);
      if (Math.abs(relAz) > 1.25) continue;
      var sx = W / 2 + Math.tan(relAz) * FOCAL;
      var sy = cam.horizonY - 30 - s.h * (cam.horizonY - 40);
      var tw = 0.55 + 0.45 * Math.sin(t * 2.1 + s.tw);
      ctx.globalAlpha = starAlpha * tw * (0.25 + s.h * 0.75);
      ctx.fillStyle = "#ffeecf";
      ctx.beginPath(); ctx.arc(sx, sy, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Sunset glow in the west (azimuth -90 degrees from north).
    var sunRel = LL.wrapAngle(-Math.PI / 2 - plane.heading);
    if (Math.abs(sunRel) < 1.5) {
      var sunX = W / 2 + Math.tan(sunRel) * FOCAL;
      glowDot(ctx, sunX, cam.horizonY - 6, 340, "rgba(255,140,60,0.85)", 0.75 - dark * 0.35);
      glowDot(ctx, sunX, cam.horizonY - 10, 90, "rgba(255,205,130,0.95)", 0.9 - dark * 0.4);
    }

    // The moon, north-east and high, with a soft halo.
    var moonRel = LL.wrapAngle(0.62 - plane.heading);
    if (Math.abs(moonRel) < 1.3) {
      var mx = W / 2 + Math.tan(moonRel) * FOCAL;
      var my = cam.horizonY - 300;
      glowDot(ctx, mx, my, 120, "rgba(210,225,255,0.55)", 0.5);
      ctx.fillStyle = "#f4ecd8";
      ctx.beginPath(); ctx.arc(mx, my, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(190,180,155,0.5)";
      [[-11, -6, 7], [9, 10, 5], [13, -13, 4], [-4, 14, 4]].forEach(function (c) {
        ctx.beginPath(); ctx.arc(mx + c[0], my + c[1], c[2], 0, Math.PI * 2); ctx.fill();
      });
    }
  }

  function drawSea(ctx, cam, plane, t, dark) {
    ctx.save();
    ctx.translate(W / 2, H * 0.47);
    ctx.rotate(cam.roll);
    ctx.translate(-W / 2, -H * 0.47);
    var g = ctx.createLinearGradient(0, cam.horizonY, 0, H + 260);
    g.addColorStop(0, "#7a4460");
    g.addColorStop(0.12, "#3d3a6e");
    g.addColorStop(0.45, dark > 0.5 ? "#101736" : "#1b2450");
    g.addColorStop(1, "#0a1030");
    ctx.fillStyle = g;
    ctx.fillRect(-420, cam.horizonY, W + 840, H - cam.horizonY + 420);

    // Sunset path on the water.
    var sunRel = LL.wrapAngle(-Math.PI / 2 - plane.heading);
    if (Math.abs(sunRel) < 1.4) {
      var sunX = W / 2 + Math.tan(sunRel) * FOCAL;
      var sg = ctx.createLinearGradient(sunX - 130, 0, sunX + 130, 0);
      sg.addColorStop(0, "rgba(255,150,70,0)");
      sg.addColorStop(0.5, "rgba(255,150,70," + (0.30 - dark * 0.14) + ")");
      sg.addColorStop(1, "rgba(255,150,70,0)");
      ctx.fillStyle = sg;
      ctx.fillRect(sunX - 130, cam.horizonY, 260, H - cam.horizonY + 200);
    }
    ctx.restore();

    // Wave sparkle: a deterministic world grid of short glints near the plane.
    ctx.save();
    ctx.strokeStyle = "rgba(255,205,150,0.5)";
    ctx.lineWidth = 1.6;
    var cell = 130;
    var gx0 = Math.floor((plane.x - 2600) / cell), gx1 = Math.floor((plane.x + 2600) / cell);
    var gy0 = Math.floor((plane.y - 400) / cell), gy1 = Math.floor((plane.y + 4200) / cell);
    for (var gx = gx0; gx <= gx1; gx++) {
      for (var gy = gy0; gy <= gy1; gy++) {
        var hsh = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453;
        var frac = hsh - Math.floor(hsh);
        if (frac < 0.38) continue;
        var wx = gx * cell + frac * cell, wy = gy * cell + ((frac * 7) % 1) * cell;
        if (LL.terrainHeight(currentWorld.islands, wx, wy) > 2) continue;
        var p = cam.project(wx, wy, 0);
        if (!p || p.x < -40 || p.x > W + 40 || p.y < cam.horizonY - 4 || p.y > H + 20) continue;
        var len = Math.min(34, 7 * p.scale) * (0.6 + 0.4 * Math.sin(t * 1.7 + frac * 40));
        ctx.globalAlpha = Math.min(0.75, p.scale * 0.9);
        ctx.beginPath(); ctx.moveTo(p.x - len / 2, p.y); ctx.lineTo(p.x + len / 2, p.y); ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  var currentWorld = null;

  // ---- islands ----
  var LOW = [23, 58, 62], MID = [38, 74, 66], HIGH = [86, 62, 78], PEAK = [122, 78, 84];
  function islandShade(isl, frac, facing, dark) {
    var c;
    if (frac < 0.45) c = mix(LOW, MID, frac / 0.45);
    else if (frac < 0.8) c = mix(MID, HIGH, (frac - 0.45) / 0.35);
    else c = mix(HIGH, PEAK, (frac - 0.8) / 0.2);
    // Sunset rim: west-facing slopes catch ember light, east falls to violet.
    var warm = Math.max(0, facing);
    c = mix(c, [214, 116, 66], warm * 0.42);
    c = mix(c, [24, 22, 58], Math.max(0, -facing) * 0.35 + dark * 0.22);
    return rgba(c, 1);
  }

  function drawIsland(ctx, cam, isl, t, dark) {
    var SEG = 26;
    var bands = [1.0, 0.8, 0.6, 0.42, 0.26, 0.13, 0.0];
    // Ring vertices in camera space, radius wobbled for a natural coast.
    var rings = bands.map(function (fr) {
      var pts = [];
      for (var i = 0; i < SEG; i++) {
        var a = (i / SEG) * Math.PI * 2;
        var wob = 1 + 0.09 * Math.sin(a * 3 + isl.seedPhase) + 0.05 * Math.sin(a * 5 + isl.seedPhase * 2);
        var rr = isl.r * fr * (fr === 0 ? 0 : wob);
        var x = isl.x + Math.cos(a) * rr, y = isl.y + Math.sin(a) * rr;
        var alt = fr === 0 ? LL.heightAtIsland(isl, isl.x, isl.y) : LL.heightAtIsland(isl, x, y);
        pts.push({ cam: cam.camSpace(x, y, alt), ang: a, x: x, y: y, alt: alt });
      }
      return pts;
    });

    // Quads far-to-near so nearer slopes paint over farther ones.
    var quads = [];
    for (var b = 0; b < bands.length - 1; b++) {
      for (var i = 0; i < SEG; i++) {
        var j = (i + 1) % SEG;
        var quad = [rings[b][i], rings[b][j], rings[b + 1][j], rings[b + 1][i]];
        var fwd = (quad[0].cam.f + quad[2].cam.f) / 2;
        if (fwd < 10) continue;
        quads.push({ quad: quad, fwd: fwd, frac: 1 - (bands[b] + bands[b + 1]) / 2, ang: rings[b][i].ang });
      }
    }
    quads.sort(function (a, b2) { return b2.fwd - a.fwd; });
    for (var q = 0; q < quads.length; q++) {
      var item = quads[q];
      var screen = clipPoly(cam, item.quad.map(function (v) { return v.cam; }), 14);
      if (!screen) continue;
      // Facing: segment normal vs sunset direction (west = -x).
      var facing = -Math.cos(item.ang);
      ctx.fillStyle = islandShade(isl, item.frac, facing, dark);
      pathPoly(ctx, screen);
      ctx.fill();
    }

    // Foam collar where coast meets sea.
    ctx.save();
    ctx.strokeStyle = "rgba(190,240,235,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    var started = false;
    for (var s = 0; s <= SEG; s++) {
      var v = rings[0][s % SEG];
      var sp = v.cam.f > 14 ? cam.projectCam(v.cam) : null;
      if (!sp) { started = false; continue; }
      if (!started) { ctx.moveTo(sp.x, sp.y); started = true; } else ctx.lineTo(sp.x, sp.y);
    }
    ctx.stroke();
    ctx.restore();

    // Volcano crater: ember glow, lava flecks, drifting smoke.
    if (isl.kind === "volcano") {
      var peakAlt = LL.heightAtIsland(isl, isl.x, isl.y);
      var cp = cam.project(isl.x, isl.y, peakAlt + 6);
      if (cp) {
        var pulse = 0.8 + 0.2 * Math.sin(t * 2.3 + isl.seedPhase);
        glowDot(ctx, cp.x, cp.y, Math.max(18, 90 * cp.scale) * pulse, "rgba(255,110,40,0.9)", 0.85);
        glowDot(ctx, cp.x, cp.y, Math.max(8, 34 * cp.scale), "rgba(255,210,120,0.95)", 0.95);
        // Smoke puffs rising and leaning with the wind.
        for (var k = 0; k < 7; k++) {
          var age = (t * 0.14 + k / 7 + isl.seedPhase) % 1;
          var sp2 = cam.project(isl.x + age * 260, isl.y + age * 60, peakAlt + 24 + age * 190);
          if (!sp2) continue;
          ctx.globalAlpha = 0.30 * (1 - age);
          ctx.fillStyle = "#8d7fa8";
          ctx.beginPath();
          ctx.arc(sp2.x, sp2.y, Math.max(4, (26 + age * 90) * sp2.scale), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }

    // Lantern village lights.
    for (var l = 0; l < isl.lanterns.length; l++) {
      var lan = isl.lanterns[l];
      var lp = cam.project(lan.x, lan.y, lan.alt);
      if (!lp || lp.x < -30 || lp.x > W + 30 || lp.y < -30 || lp.y > H + 30) continue;
      var tw = 0.75 + 0.25 * Math.sin(t * 3 + lan.tw);
      var r = LL.clamp(20 * lp.scale, 2.2, 10);
      glowDot(ctx, lp.x, lp.y, r, lan.hue, 0.8 * tw);
      ctx.fillStyle = "#fff3d0";
      ctx.beginPath(); ctx.arc(lp.x, lp.y, Math.max(1.1, r * 0.16), 0, Math.PI * 2); ctx.fill();
    }

    // Palm silhouettes when close enough to read.
    for (var pI = 0; pI < isl.palms.length; pI++) {
      var palm = isl.palms[pI];
      var pp = cam.project(palm.x, palm.y, palm.alt);
      if (!pp || pp.scale < 0.16) continue;
      var ph = 15 * palm.s * pp.scale * 2.2;
      ctx.strokeStyle = "rgba(10,34,34,0.9)";
      ctx.lineWidth = Math.max(1.4, 2.4 * pp.scale);
      ctx.beginPath();
      ctx.moveTo(pp.x, pp.y);
      ctx.quadraticCurveTo(pp.x + palm.lean * ph, pp.y - ph * 0.6, pp.x + palm.lean * ph * 1.7, pp.y - ph);
      ctx.stroke();
      var tx = pp.x + palm.lean * ph * 1.7, ty = pp.y - ph;
      for (var f = 0; f < 5; f++) {
        var fa = -Math.PI * 0.9 + f * 0.45;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx + Math.cos(fa) * ph * 0.4, ty + Math.sin(fa) * ph * 0.35 - ph * 0.12,
          tx + Math.cos(fa) * ph * 0.62, ty + Math.sin(fa) * ph * 0.5 + ph * 0.14);
        ctx.stroke();
      }
    }
  }

  function drawBoat(ctx, cam, boat, t) {
    var bob = Math.sin(t * 1.3 + boat.phase) * 1.2;
    var p = cam.project(boat.x, boat.y, 2 + bob);
    if (!p || p.scale < 0.05) return;
    var s = p.scale;
    var w = 34 * s, h = 9 * s;
    ctx.fillStyle = "#2a1f3d";
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2, p.y);
    ctx.lineTo(p.x + w / 2, p.y);
    ctx.lineTo(p.x + w * 0.32, p.y + h);
    ctx.lineTo(p.x - w * 0.32, p.y + h);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(20,16,40,0.9)";
    ctx.lineWidth = Math.max(1, 2 * s);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 26 * s); ctx.stroke();
    var lampY = p.y - 24 * s;
    glowDot(ctx, p.x, lampY, Math.max(6, 30 * s), "rgba(255,180,80,0.9)", 0.85);
    ctx.fillStyle = "#ffe9b0";
    ctx.beginPath(); ctx.arc(p.x, lampY, Math.max(1.4, 3.4 * s), 0, Math.PI * 2); ctx.fill();
    // Reflection streak under the lamp.
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#ffb35c";
    ctx.fillRect(p.x - 2.2 * s, p.y + h, 4.4 * s, 30 * s);
    ctx.restore();
  }

  function drawCloud(ctx, cam, cloud, t, dark) {
    var drift = (t * 6) % 4000;
    var p = cam.project(cloud.x + drift * 0.4, cloud.y, cloud.alt);
    if (!p || p.x < -500 || p.x > W + 500) return;
    var baseR = cloud.r * p.scale;
    if (baseR < 6) return;
    var rng = LL.makeRng(cloud.seed);
    ctx.save();
    for (var i = 0; i < cloud.puffs; i++) {
      var ox = (rng.next() - 0.5) * baseR * 1.7;
      var oy = (rng.next() - 0.5) * baseR * 0.34;
      var r = baseR * rng.range(0.34, 0.62);
      var g = ctx.createRadialGradient(p.x + ox, p.y + oy - r * 0.3, r * 0.1, p.x + ox, p.y + oy, r);
      g.addColorStop(0, dark > 0.5 ? "rgba(96,84,140,0.42)" : "rgba(150,116,168,0.42)");
      g.addColorStop(0.75, "rgba(214,130,120,0.24)");
      g.addColorStop(1, "rgba(240,150,110,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- rings, target, parcel ----
  function ringPoints(ring) {
    // Circle standing across the route direction.
    var pts = [];
    var rightX = Math.cos(ring.dir), rightY = -Math.sin(ring.dir);
    for (var i = 0; i < 36; i++) {
      var a = (i / 36) * Math.PI * 2;
      pts.push({
        x: ring.x + rightX * Math.cos(a) * ring.r,
        y: ring.y + rightY * Math.cos(a) * ring.r,
        alt: ring.alt + Math.sin(a) * ring.r,
        ang: a,
      });
    }
    return pts;
  }

  function drawRing(ctx, cam, ring, isNext, t) {
    var pts = ringPoints(ring);
    var screen = pts.map(function (pt) { return cam.project(pt.x, pt.y, pt.alt); });
    if (screen.some(function (s) { return !s; })) return;
    var centre = cam.project(ring.x, ring.y, ring.alt);
    var col = ring.done ? "80,230,200" : isNext ? "255,196,64" : "186,140,255";
    var pulse = isNext ? 0.75 + 0.25 * Math.sin(t * 4) : 0.55;
    ctx.save();
    ctx.lineJoin = "round";
    // Halo, body, hot core.
    [[16, 0.16], [8, 0.4], [3.6, 0.95]].forEach(function (pass) {
      ctx.strokeStyle = "rgba(" + col + "," + pass[1] * pulse + ")";
      ctx.lineWidth = Math.max(1.2, pass[0] * centre.scale * 1.6);
      ctx.beginPath();
      screen.forEach(function (s, i) { if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y); });
      ctx.closePath(); ctx.stroke();
    });
    // Lantern bulbs strung around the ring.
    for (var i = 0; i < screen.length; i += 3) {
      var s = screen[i];
      glowDot(ctx, s.x, s.y, Math.max(3.5, 11 * centre.scale), "rgba(" + col + ",0.9)", 0.8);
      ctx.fillStyle = "#fff6da";
      ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(1.3, 3 * centre.scale), 0, Math.PI * 2); ctx.fill();
    }
    // Chevrons pointing through the next ring.
    if (isNext && centre.scale > 0.08) {
      ctx.fillStyle = "rgba(255,220,130," + pulse + ")";
      var bob = Math.sin(t * 4) * 4;
      for (var c = -1; c <= 1; c++) {
        var cxp = centre.x + c * 30 * centre.scale;
        var cyp = centre.y - ring.r * centre.scale - 26 + bob;
        var sz = Math.max(6, 10 * centre.scale);
        ctx.beginPath();
        ctx.moveTo(cxp - sz, cyp - sz * 0.6);
        ctx.lineTo(cxp, cyp + sz * 0.6);
        ctx.lineTo(cxp + sz, cyp - sz * 0.6);
        ctx.lineTo(cxp + sz, cyp - sz * 1.15);
        ctx.lineTo(cxp, cyp);
        ctx.lineTo(cxp - sz, cyp - sz * 1.15);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTarget(ctx, cam, target, active, t) {
    var centre = cam.project(target.x, target.y, 2);
    if (!centre) return;
    // Glowing landing circle on the water.
    var pts = [];
    for (var i = 0; i < 40; i++) {
      var a = (i / 40) * Math.PI * 2;
      var p = cam.project(target.x + Math.cos(a) * target.r, target.y + Math.sin(a) * target.r, 1.5);
      if (!p) return;
      pts.push(p);
    }
    var col = active ? "255,196,64" : "120,200,220";
    ctx.save();
    ctx.fillStyle = "rgba(" + col + ",0.13)";
    pathPoly(ctx, pts); ctx.fill();
    [[10, 0.18], [4.5, 0.85]].forEach(function (pass) {
      ctx.strokeStyle = "rgba(" + col + "," + pass[1] + ")";
      ctx.lineWidth = Math.max(1.4, pass[0] * centre.scale * 1.5);
      pathPoly(ctx, pts); ctx.stroke();
    });
    // Concentric inner ring + cross, like a painted raft target.
    var inner = pts.map(function (p) {
      return { x: centre.x + (p.x - centre.x) * 0.55, y: centre.y + (p.y - centre.y) * 0.55 };
    });
    ctx.strokeStyle = "rgba(" + col + ",0.6)";
    ctx.lineWidth = Math.max(1.2, 3 * centre.scale);
    pathPoly(ctx, inner); ctx.stroke();

    // Light beam so the raft reads from kilometres away.
    var top = cam.project(target.x, target.y, 240);
    if (top) {
      var bg = ctx.createLinearGradient(0, top.y, 0, centre.y);
      bg.addColorStop(0, "rgba(" + col + ",0)");
      bg.addColorStop(1, "rgba(" + col + "," + (active ? 0.34 : 0.16) + ")");
      ctx.fillStyle = bg;
      var bw = Math.max(10, target.r * centre.scale * 0.7);
      ctx.beginPath();
      ctx.moveTo(centre.x - bw, centre.y);
      ctx.lineTo(top.x - bw * 0.25, top.y);
      ctx.lineTo(top.x + bw * 0.25, top.y);
      ctx.lineTo(centre.x + bw, centre.y);
      ctx.closePath(); ctx.fill();
    }

    // Raft with corner lanterns and a parcel flag.
    var s = centre.scale;
    if (s > 0.06) {
      ctx.fillStyle = "#4a3220";
      ctx.beginPath();
      ctx.ellipse(centre.x, centre.y, 30 * s, 9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#6b4a2c";
      ctx.beginPath();
      ctx.ellipse(centre.x, centre.y - 2.5 * s, 30 * s, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      for (var k = 0; k < 6; k++) {
        var la = (k / 6) * Math.PI * 2 + t * 0.15;
        var lx = centre.x + Math.cos(la) * 27 * s, ly = centre.y + Math.sin(la) * 7.5 * s - 6 * s;
        glowDot(ctx, lx, ly, Math.max(5, 22 * s), "rgba(255,190,90,0.95)", 0.9);
      }
      // Flag pole.
      ctx.strokeStyle = "#2a1c10"; ctx.lineWidth = Math.max(1.2, 2.4 * s);
      ctx.beginPath(); ctx.moveTo(centre.x, centre.y - 3 * s); ctx.lineTo(centre.x, centre.y - 44 * s); ctx.stroke();
      ctx.fillStyle = active ? "#ffb340" : "#7ac7d9";
      var wave = Math.sin(t * 5) * 3 * s;
      ctx.beginPath();
      ctx.moveTo(centre.x, centre.y - 44 * s);
      ctx.lineTo(centre.x + 26 * s, centre.y - 38 * s + wave);
      ctx.lineTo(centre.x, centre.y - 30 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawParcel(ctx, cam, parcel, t) {
    var p = cam.project(parcel.x, parcel.y, parcel.alt);
    if (!p) return;
    var s = Math.max(0.35, p.scale * 2.2);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.sin(parcel.sway) * 0.16);
    if (!parcel.landed) {
      // Parachute canopy, striped cream and ember.
      for (var i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? "#f2e3c2" : "#e86a3c";
        ctx.beginPath();
        ctx.moveTo(0, -6 * s);
        ctx.arc(0, -6 * s, 17 * s, Math.PI + (i / 5) * Math.PI, Math.PI + ((i + 1) / 5) * Math.PI);
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = "rgba(240,230,210,0.85)";
      ctx.lineWidth = 1.2;
      [-16, -8, 8, 16].forEach(function (ox) {
        ctx.beginPath(); ctx.moveTo(ox * s, -8 * s); ctx.lineTo(0, 6 * s); ctx.stroke();
      });
    }
    // The parcel itself, with a lantern tag so it glows against the sea.
    ctx.fillStyle = "#8a5a30";
    ctx.fillRect(-7 * s, 6 * s, 14 * s, 11 * s);
    ctx.strokeStyle = "#5e3c1e"; ctx.lineWidth = 1.4;
    ctx.strokeRect(-7 * s, 6 * s, 14 * s, 11 * s);
    ctx.beginPath(); ctx.moveTo(0, 6 * s); ctx.lineTo(0, 17 * s); ctx.stroke();
    glowDot(ctx, 0, 20 * s, 16 * s, "rgba(255,190,90,0.95)", 0.9);
    ctx.restore();
    if (parcel.landed && parcel.splash < 1.4) {
      ctx.save();
      ctx.strokeStyle = "rgba(200,240,240," + (0.7 - parcel.splash * 0.45) + ")";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 14 * s, (16 + parcel.splash * 60) * s, (5 + parcel.splash * 18) * s, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles(ctx, cam) {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var sp = cam.project(p.x, p.y, p.alt);
      if (!sp) continue;
      var fade = 1 - p.life / p.maxLife;
      if (p.kind === "spark") glowDot(ctx, sp.x, sp.y, p.size * 4 * fade + 2, "rgba(255,205,100,0.95)", fade);
      else if (p.kind === "splash") {
        ctx.globalAlpha = fade * 0.85; ctx.fillStyle = "#cfeef2";
        ctx.beginPath(); ctx.arc(sp.x, sp.y, p.size * fade + 1, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      } else if (p.kind === "smoke") {
        ctx.globalAlpha = fade * 0.4; ctx.fillStyle = "#3a3450";
        ctx.beginPath(); ctx.arc(sp.x, sp.y, p.size * (2.2 - fade) + 3, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      } else if (p.kind === "ember") glowDot(ctx, sp.x, sp.y, p.size * 3.4 * fade + 2, "rgba(255,120,50,0.95)", fade);
    }
  }

  // ---- the plane: rear three-quarter chase view, seaplane floats, lantern ----
  function drawPlane(ctx, plane, t, opts) {
    opts = opts || {};
    var cx = opts.x !== undefined ? opts.x : W / 2;
    var cy = opts.y !== undefined ? opts.y : H * 0.665 + plane.pitch * 90;
    var s = opts.scale || 1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.bank * 0.82);
    ctx.scale(s, s);

    // Lantern light cone washing down toward the sea.
    var cone = ctx.createLinearGradient(0, 26, 0, 210);
    cone.addColorStop(0, "rgba(255,190,90,0.20)");
    cone.addColorStop(1, "rgba(255,190,90,0)");
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(-9, 30); ctx.lineTo(9, 30); ctx.lineTo(96, 215); ctx.lineTo(-96, 215);
    ctx.closePath(); ctx.fill();

    // Exhaust puffs trailing from the cowl.
    for (var e = 0; e < 5; e++) {
      var age = (t * 1.6 + e / 5) % 1;
      ctx.globalAlpha = 0.16 * (1 - age);
      ctx.fillStyle = "#cfc4e8";
      ctx.beginPath();
      ctx.arc((e % 2 ? 13 : -13) + Math.sin(age * 9 + e) * 5, 34 + age * 66, 5 + age * 13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floats (pontoons) with struts.
    [-52, 52].forEach(function (fx) {
      ctx.strokeStyle = "#274b52"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(fx * 0.45, 18); ctx.lineTo(fx, 52); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(fx * 0.2, 34); ctx.lineTo(fx, 52); ctx.stroke();
      var fg = ctx.createLinearGradient(fx - 13, 0, fx + 13, 0);
      fg.addColorStop(0, "#175e63"); fg.addColorStop(0.5, "#2b8a8f"); fg.addColorStop(1, "#12484e");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(fx - 12, 50);
      ctx.quadraticCurveTo(fx - 14, 76, fx, 82);
      ctx.quadraticCurveTo(fx + 14, 76, fx + 12, 50);
      ctx.quadraticCurveTo(fx, 42, fx - 12, 50);
      ctx.fill();
      ctx.fillStyle = "#ffb340";
      ctx.fillRect(fx - 12, 58, 24, 5);
    });

    // Main wing: broad, tapered, cream over teal with ember tips.
    var wingGrad = ctx.createLinearGradient(-190, 0, 190, 0);
    wingGrad.addColorStop(0, "#e86a3c");
    wingGrad.addColorStop(0.14, "#f2e3c2");
    wingGrad.addColorStop(0.5, "#f7ecd2");
    wingGrad.addColorStop(0.86, "#f2e3c2");
    wingGrad.addColorStop(1, "#e86a3c");
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(-192, -6);
    ctx.quadraticCurveTo(-120, -26, -34, -30);
    ctx.lineTo(34, -30);
    ctx.quadraticCurveTo(120, -26, 192, -6);
    ctx.quadraticCurveTo(196, 6, 182, 10);
    ctx.quadraticCurveTo(90, 2, 30, 4);
    ctx.lineTo(-30, 4);
    ctx.quadraticCurveTo(-90, 2, -182, 10);
    ctx.quadraticCurveTo(-196, 6, -192, -6);
    ctx.fill();
    ctx.strokeStyle = "rgba(90,60,40,0.35)"; ctx.lineWidth = 1.6; ctx.stroke();
    // Wing ribs + roundel lanterns painted near the tips.
    ctx.strokeStyle = "rgba(120,90,60,0.28)"; ctx.lineWidth = 1.2;
    for (var rib = -5; rib <= 5; rib++) {
      if (rib === 0) continue;
      ctx.beginPath();
      ctx.moveTo(rib * 32, -24 + Math.abs(rib) * 2.4);
      ctx.lineTo(rib * 32, 4 - Math.abs(rib) * 0.4);
      ctx.stroke();
    }
    [-138, 138].forEach(function (rx) {
      ctx.fillStyle = "#175e63";
      ctx.beginPath(); ctx.ellipse(rx, -9, 21, 8.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffb340";
      ctx.beginPath(); ctx.ellipse(rx, -9, 10, 4.4, 0, 0, Math.PI * 2); ctx.fill();
    });
    // Navigation lights: port red, starboard green, blinking strobe.
    glowDot(ctx, -190, 2, 22, "rgba(255,70,70,0.95)", 0.9);
    glowDot(ctx, 190, 2, 22, "rgba(80,255,170,0.95)", 0.9);
    if ((t * 1.4) % 1 < 0.09) glowDot(ctx, 0, -96, 30, "rgba(255,255,255,0.95)", 0.95);

    // Tailplane.
    ctx.fillStyle = "#e8d9b8";
    ctx.beginPath();
    ctx.moveTo(-74, 66); ctx.quadraticCurveTo(0, 54, 74, 66);
    ctx.quadraticCurveTo(76, 76, 64, 78); ctx.quadraticCurveTo(0, 68, -64, 78);
    ctx.quadraticCurveTo(-76, 76, -74, 66);
    ctx.fill();

    // Fuselage: nose up-screen, tail toward the viewer.
    var bodyGrad = ctx.createLinearGradient(-30, 0, 30, 0);
    bodyGrad.addColorStop(0, "#175e63");
    bodyGrad.addColorStop(0.32, "#f2e3c2");
    bodyGrad.addColorStop(0.55, "#fbf3dc");
    bodyGrad.addColorStop(1, "#12484e");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -118);
    ctx.quadraticCurveTo(27, -104, 30, -58);
    ctx.quadraticCurveTo(31, -6, 24, 44);
    ctx.quadraticCurveTo(18, 84, 0, 92);
    ctx.quadraticCurveTo(-18, 84, -24, 44);
    ctx.quadraticCurveTo(-31, -6, -30, -58);
    ctx.quadraticCurveTo(-27, -104, 0, -118);
    ctx.fill();
    ctx.strokeStyle = "rgba(70,50,35,0.4)"; ctx.lineWidth = 1.6; ctx.stroke();
    // Teal cheatline.
    ctx.strokeStyle = "#1d7a80"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-27, -44); ctx.quadraticCurveTo(-28, 20, -16, 66); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(27, -44); ctx.quadraticCurveTo(28, 20, 16, 66); ctx.stroke();

    // Lit cabin windows down both sides.
    for (var wi = 0; wi < 4; wi++) {
      var wy = -52 + wi * 24;
      [-19, 19].forEach(function (wx) {
        glowDot(ctx, wx, wy, 13, "rgba(255,200,110,0.9)", 0.75);
        ctx.fillStyle = "#ffe2a0";
        ctx.beginPath(); ctx.ellipse(wx, wy, 5.4, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#175e63"; ctx.lineWidth = 1.6; ctx.stroke();
      });
    }
    // Cockpit glass catching the dusk.
    var glass = ctx.createLinearGradient(0, -104, 0, -70);
    glass.addColorStop(0, "#ffd9a0"); glass.addColorStop(0.5, "#7a5a8e"); glass.addColorStop(1, "#2c2a5e");
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(0, -106);
    ctx.quadraticCurveTo(19, -100, 20, -78);
    ctx.quadraticCurveTo(10, -68, 0, -68);
    ctx.quadraticCurveTo(-10, -68, -20, -78);
    ctx.quadraticCurveTo(-19, -100, 0, -106);
    ctx.fill();

    // Vertical fin with a painted lantern.
    ctx.fillStyle = "#e86a3c";
    ctx.beginPath();
    ctx.moveTo(0, 40);
    ctx.quadraticCurveTo(4, 6, 3, -18);
    ctx.quadraticCurveTo(16, 8, 15, 52);
    ctx.quadraticCurveTo(8, 66, 0, 66);
    ctx.quadraticCurveTo(-8, 66, -15, 52);
    ctx.quadraticCurveTo(-16, 8, -3, -18);
    ctx.quadraticCurveTo(-4, 6, 0, 40);
    ctx.fill();
    glowDot(ctx, 0, 30, 17, "rgba(255,205,110,0.95)", 0.9);
    ctx.fillStyle = "#ffe9b0";
    ctx.beginPath(); ctx.ellipse(0, 30, 6, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#8a4a20"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-5, 23); ctx.lineTo(5, 23); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-5, 37); ctx.lineTo(5, 37); ctx.stroke();

    // Propeller blur disc at the nose + spinner.
    ctx.save();
    ctx.translate(0, -120);
    ctx.globalAlpha = 0.30;
    ctx.fillStyle = "#e8e2f2";
    ctx.beginPath(); ctx.ellipse(0, 0, 56, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.rotate(Math.sin(plane.propAngle) * 0.12);
    ctx.fillStyle = "#4a3a30";
    ctx.beginPath(); ctx.ellipse(-30, 0, 27, 4.6, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(30, 0, 27, 4.6, 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#c65a3a";
    ctx.beginPath(); ctx.ellipse(0, -120, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffb340";
    ctx.beginPath(); ctx.ellipse(0, -126, 3.6, 4.6, 0, 0, Math.PI * 2); ctx.fill();

    // The namesake: a paper lantern slung under the belly, swinging gently.
    var swing = Math.sin(t * 1.8) * 7;
    ctx.strokeStyle = "rgba(40,30,30,0.85)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 52); ctx.quadraticCurveTo(swing * 0.4, 72, swing, 88); ctx.stroke();
    glowDot(ctx, swing, 102, 52, "rgba(255,180,80,0.95)", 0.95);
    var lampGrad = ctx.createRadialGradient(swing - 4, 96, 2, swing, 102, 17);
    lampGrad.addColorStop(0, "#fff3cf"); lampGrad.addColorStop(0.6, "#ffc46b"); lampGrad.addColorStop(1, "#e8863c");
    ctx.fillStyle = lampGrad;
    ctx.beginPath(); ctx.ellipse(swing, 102, 14, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(150,80,30,0.65)"; ctx.lineWidth = 1.3;
    [-8, 0, 8].forEach(function (ox) {
      ctx.beginPath(); ctx.ellipse(swing + ox * 0.55, 102, Math.max(2, 14 - Math.abs(ox) * 1.1), 16, 0, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.fillStyle = "#8a4a20";
    ctx.fillRect(swing - 6, 84, 12, 4);
    ctx.fillRect(swing - 6, 116, 12, 4);
    // Tassel.
    ctx.strokeStyle = "#e86a3c"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(swing, 120); ctx.quadraticCurveTo(swing + Math.sin(t * 2.4) * 4, 132, swing + Math.sin(t * 2.4) * 7, 142); ctx.stroke();

    ctx.restore();
  }

  // ---- scene assembly ----
  LL.renderScene = function (ctx, state, t, dt) {
    currentWorld = state.world;
    var plane = state.plane;
    var cam = makeCamera(plane);
    var dark = state.dark || 0;
    if (dt) stepParticles(dt);

    drawSky(ctx, cam, plane, state.world, t, dark);
    drawSea(ctx, cam, plane, t, dark);

    // Islands and boats far-to-near.
    var drawables = [];
    state.world.islands.forEach(function (isl) {
      var dx = isl.x - plane.x, dy = isl.y - plane.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 10500) drawables.push({ kind: "island", obj: isl, dist: dist });
    });
    state.world.boats.forEach(function (boat) {
      var dx = boat.x - plane.x, dy = boat.y - plane.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 5200) drawables.push({ kind: "boat", obj: boat, dist: dist });
    });
    drawables.sort(function (a, b) { return b.dist - a.dist; });
    drawables.forEach(function (d) {
      if (d.kind === "island") drawIsland(ctx, cam, d.obj, t, dark);
      else drawBoat(ctx, cam, d.obj, t);
    });

    // Target under the rings so the beam does not wash them out.
    if (state.target) drawTarget(ctx, cam, state.target, state.targetActive, t);
    if (state.rings) {
      // Far rings first.
      var sorted = state.rings.slice().sort(function (a, b) {
        var da = (a.x - plane.x) * (a.x - plane.x) + (a.y - plane.y) * (a.y - plane.y);
        var db = (b.x - plane.x) * (b.x - plane.x) + (b.y - plane.y) * (b.y - plane.y);
        return db - da;
      });
      sorted.forEach(function (ring) {
        drawRing(ctx, cam, ring, ring === state.nextRing, t);
      });
    }

    // Clouds above terrain, below the plane.
    var clouds = state.world.clouds.filter(function (c) {
      var dx = c.x - plane.x, dy = c.y - plane.y;
      return dx * dx + dy * dy < 7000 * 7000;
    }).sort(function (a, b) {
      var da = (a.x - plane.x) * (a.x - plane.x) + (a.y - plane.y) * (a.y - plane.y);
      var db = (b.x - plane.x) * (b.x - plane.x) + (b.y - plane.y) * (b.y - plane.y);
      return db - da;
    });
    clouds.forEach(function (c) { drawCloud(ctx, cam, c, t, dark); });

    if (state.parcel) drawParcel(ctx, cam, state.parcel, t);
    drawParticles(ctx, cam);

    if (!state.hidePlane) drawPlane(ctx, plane, t, state.planeOpts);

    // Vignette to seat the scene.
    var vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, "rgba(6,6,26,0)");
    vg.addColorStop(1, "rgba(6,6,26,0.42)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    return cam;
  };

  LL.drawPlaneOnly = drawPlane;
  LL.glowDot = glowDot;
})();
