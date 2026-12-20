// hud.js — instruments and screens. Altitude, speed and heading are big,
// amber-lit and readable at thumbnail size, as the brief demands; around
// them sit the compass tape, throttle lever, objective banner, a lantern
// minimap, and the cover / help / pause / crash / complete screens.
(function () {
  "use strict";
  var LL = (window.LL = window.LL || {});
  var W = 1280, H = 800;

  function panel(ctx, x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke(); }
  }

  function text(ctx, str, x, y, size, color, align, weight, spacing) {
    ctx.save();
    ctx.font = (weight || 700) + " " + size + "px 'Trebuchet MS', 'Segoe UI', Verdana, sans-serif";
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    if (spacing) { try { ctx.letterSpacing = spacing + "px"; } catch (e) { /* older canvas */ } }
    ctx.shadowColor = "rgba(0,0,10,0.75)";
    ctx.shadowBlur = 6;
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  function headingDeg(plane) {
    var d = Math.round((plane.heading * 180 / Math.PI) % 360);
    return (d + 360) % 360;
  }
  function pad3(n) { return ("00" + n).slice(-3); }
  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return Math.floor(sec / 60) + ":" + ("0" + (sec % 60)).slice(-2);
  }

  // One big instrument: label, glowing value, unit, and a tape of ticks.
  function instrument(ctx, x, y, label, value, unit, frac, warn) {
    panel(ctx, x, y, 196, 118, 16, "rgba(10,14,40,0.62)", warn ? "rgba(255,90,80,0.9)" : "rgba(255,190,90,0.55)");
    text(ctx, label, x + 98, y + 24, 19, "#ffd9a0", "center", 800, 4);
    ctx.save();
    ctx.shadowColor = warn ? "rgba(255,80,60,0.9)" : "rgba(255,170,60,0.85)";
    ctx.shadowBlur = 16;
    text(ctx, value, x + 88, y + 68, 54, warn ? "#ff9a8a" : "#ffe9b0", "center", 800);
    ctx.restore();
    text(ctx, unit, x + 158, y + 80, 19, "#ffcf8a", "center", 700);
    // Fill bar under the value.
    panel(ctx, x + 18, y + 98, 160, 8, 4, "rgba(255,255,255,0.14)", null);
    panel(ctx, x + 18, y + 98, Math.max(8, 160 * LL.clamp(frac, 0, 1)), 8, 4,
      warn ? "#ff6a55" : "#ffb340", null);
  }

  function compass(ctx, plane) {
    var cx = W / 2, y = 30, w = 560;
    panel(ctx, cx - w / 2, y - 6, w, 58, 14, "rgba(10,14,40,0.62)", "rgba(255,190,90,0.55)");
    var deg = headingDeg(plane);
    var names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - w / 2 + 8, y - 2, w - 16, 50); ctx.clip();
    for (var hd = 0; hd < 360; hd += 5) {
      var d = ((hd - deg + 540) % 360) - 180;
      if (Math.abs(d) > 70) continue;
      var x = cx + d * 3.9;
      if (hd % 45 === 0) {
        text(ctx, names[hd], x, y + 22, hd % 90 === 0 ? 26 : 20, hd === 0 ? "#ffb340" : "#ffe9b0", "center", 800);
      } else if (hd % 15 === 0) {
        ctx.fillStyle = "rgba(255,217,160,0.8)";
        ctx.fillRect(x - 1, y + 12, 2, 14);
      } else {
        ctx.fillStyle = "rgba(255,217,160,0.35)";
        ctx.fillRect(x - 1, y + 16, 2, 8);
      }
    }
    ctx.restore();
    // Centre caret + digital heading.
    ctx.fillStyle = "#ffb340";
    ctx.beginPath();
    ctx.moveTo(cx - 9, y - 8); ctx.lineTo(cx + 9, y - 8); ctx.lineTo(cx, y + 4);
    ctx.closePath(); ctx.fill();
    panel(ctx, cx - 52, y + 54, 104, 40, 10, "rgba(10,14,40,0.72)", "rgba(255,190,90,0.7)");
    text(ctx, "HDG " + pad3(deg) + "°", cx, y + 75, 23, "#ffe9b0", "center", 800);
  }

  function minimap(ctx, state) {
    var x = W - 216, y = H - 216, size = 192;
    panel(ctx, x, y, size, size, 16, "rgba(8,12,36,0.66)", "rgba(140,220,220,0.45)");
    ctx.save();
    ctx.beginPath(); ctx.rect(x + 3, y + 3, size - 6, size - 6); ctx.clip();
    var scale = (size - 36) / 9800;
    function mx(wx) { return x + size / 2 + wx * scale; }
    function my(wy) { return y + size - 16 - (wy + 900) * scale; }
    // Islands as lantern-lit blobs.
    state.world.islands.forEach(function (isl) {
      ctx.fillStyle = isl.kind === "volcano" ? "rgba(255,120,60,0.75)" : "rgba(70,150,140,0.75)";
      ctx.beginPath();
      ctx.arc(mx(isl.x), my(isl.y), Math.max(3, isl.r * scale), 0, Math.PI * 2);
      ctx.fill();
    });
    // Route: rings then target.
    ctx.strokeStyle = "rgba(255,217,160,0.4)"; ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    state.rings.forEach(function (r, i) {
      if (i === 0) ctx.moveTo(mx(r.x), my(r.y)); else ctx.lineTo(mx(r.x), my(r.y));
    });
    ctx.lineTo(mx(state.target.x), my(state.target.y));
    ctx.stroke();
    ctx.setLineDash([]);
    state.rings.forEach(function (r) {
      ctx.fillStyle = r.done ? "#50e6c8" : (r === state.nextRing ? "#ffc440" : "#ba8cff");
      ctx.beginPath(); ctx.arc(mx(r.x), my(r.y), r === state.nextRing ? 5 : 3.6, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = "#ffb340";
    ctx.beginPath(); ctx.arc(mx(state.target.x), my(state.target.y), 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffe9b0"; ctx.lineWidth = 1.6; ctx.stroke();
    // Plane wedge.
    var px = mx(state.plane.x), py = my(state.plane.y);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(state.plane.heading);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
    text(ctx, "PETA LENTERA", x + size / 2, y + 16, 13, "#bfe8e2", "center", 800, 2);
  }

  function objectiveArrow(ctx, state) {
    if (!state.nextPoint) return;
    var p = state.plane, np = state.nextPoint;
    var bearing = Math.atan2(np.x - p.x, np.y - p.y);
    var rel = LL.wrapAngle(bearing - p.heading);
    var dist = Math.round(Math.sqrt((np.x - p.x) * (np.x - p.x) + (np.y - p.y) * (np.y - p.y)));
    var cx = W / 2, cy = 148;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rel);
    ctx.fillStyle = "rgba(255,196,64,0.95)";
    ctx.shadowColor = "rgba(255,170,60,0.9)"; ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(11, 9); ctx.lineTo(0, 3); ctx.lineTo(-11, 9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, np.label + " · " + dist + " m", cx, cy + 34, 20, "#ffe9b0", "center", 800);
  }

  LL.drawHUD = function (ctx, state, t) {
    var plane = state.plane;
    compass(ctx, plane);
    instrument(ctx, 24, 24, "ALTITUDE", String(Math.max(0, Math.round(plane.alt))), "m",
      plane.alt / 620, plane.alt < 45);
    var kmh = Math.round(plane.speed * 3.6);
    instrument(ctx, W - 220, 24, "SPEED", String(kmh), "km/h",
      plane.speed / 118, plane.stalled);
    if (plane.stalled) text(ctx, "STALL!", W - 122, 162, 26, "#ff8a76", "center", 800, 3);

    // Mission strip: name, rings, parcel, timer, score.
    panel(ctx, 24, H - 92, 640, 68, 16, "rgba(10,14,40,0.62)", "rgba(255,190,90,0.5)");
    text(ctx, state.mission.name.toUpperCase(), 48, H - 70, 21, "#ffd9a0", "left", 800, 2);
    var ringStr = "";
    for (var i = 0; i < state.rings.length; i++) ringStr += state.rings[i].done ? "● " : "○ ";
    text(ctx, "Rings " + ringStr.trim(), 48, H - 40, 21, "#ffe9b0", "left", 700);
    text(ctx, state.delivered ? "Parcel delivered ✓" : state.parcelOut ? "Parcel away…" : "Parcel aboard · SPACE to drop",
      268, H - 40, 19, state.delivered ? "#7fe8c8" : "#ffcf8a", "left", 700);
    text(ctx, "⏱ " + fmtTime(state.timeLeft), 562, H - 70, 26,
      state.timeLeft < 25 ? "#ff8a76" : "#ffe9b0", "left", 800);
    text(ctx, "Score " + state.score, 562, H - 40, 19, "#bfe8e2", "left", 700);

    // Throttle lever, right edge.
    var tx = W - 58, ty = 190, th = 240;
    panel(ctx, tx - 16, ty - 34, 52, th + 74, 14, "rgba(10,14,40,0.62)", "rgba(255,190,90,0.5)");
    text(ctx, "THR", tx + 10, ty - 16, 16, "#ffd9a0", "center", 800, 2);
    panel(ctx, tx, ty, 20, th, 9, "rgba(255,255,255,0.13)", null);
    var fillH = th * plane.throttle;
    panel(ctx, tx, ty + th - fillH, 20, fillH, 9, "#ffb340", null);
    text(ctx, Math.round(plane.throttle * 100) + "%", tx + 10, ty + th + 22, 18, "#ffe9b0", "center", 800);

    if (state.wind) {
      text(ctx, "Wind → " + state.wind + " m/s", W - 122, 168, 18, "#bfe8e2", "center", 700);
    }
    if (state.muted) text(ctx, "MUTED (M)", 122, 162, 18, "#b8b0d8", "center", 800, 2);

    objectiveArrow(ctx, state);
    minimap(ctx, state);

    // Centre banner for ring / delivery feedback.
    if (state.banner && t < state.banner.until) {
      var remain = state.banner.until - t;
      var alpha = Math.min(1, remain / 0.45, (state.banner.until - state.banner.from) - remain > 0.25 ? 1 : (state.banner.until - state.banner.from - remain) / 0.25);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      panel(ctx, W / 2 - 330, 196, 660, state.banner.sub ? 96 : 68, 20,
        "rgba(16,18,52,0.78)", "rgba(255,196,64,0.85)");
      text(ctx, state.banner.text, W / 2, state.banner.sub ? 230 : 230, 36, "#ffe9b0", "center", 800, 1);
      if (state.banner.sub) text(ctx, state.banner.sub, W / 2, 266, 21, "#bfe8e2", "center", 700);
      ctx.restore();
    }
  };

  // ---- screens ----
  LL.COVER_CARDS = [
    { x: 150, y: 512, w: 300, h: 128 },
    { x: 490, y: 512, w: 300, h: 128 },
    { x: 830, y: 512, w: 300, h: 128 },
  ];

  LL.drawCover = function (ctx, state, t) {
    // Title with lantern glow.
    ctx.save();
    ctx.shadowColor = "rgba(255,170,60,0.95)";
    ctx.shadowBlur = 34;
    text(ctx, "LENTERA LANGIT", W / 2, 108, 92, "#ffe9b0", "center", 800, 6);
    ctx.restore();
    text(ctx, "— LANTERN COURIER —", W / 2, 168, 30, "#ffcf8a", "center", 800, 8);
    text(ctx, "Thread the glowing rings over a volcanic archipelago at dusk,",
      W / 2, 212, 23, "#e8e2f8", "center", 600);
    text(ctx, "then drop the parcel onto the lit raft before the lanterns fade.",
      W / 2, 242, 23, "#e8e2f8", "center", 600);

    // Mission cards.
    state.world.missions.forEach(function (m, i) {
      var c = LL.COVER_CARDS[i];
      var sel = state.selectedMission === i;
      panel(ctx, c.x, c.y, c.w, c.h, 18,
        sel ? "rgba(58,38,20,0.88)" : "rgba(10,14,40,0.72)",
        sel ? "#ffc440" : "rgba(255,190,90,0.45)");
      if (sel) {
        ctx.save();
        ctx.strokeStyle = "rgba(255,196,64," + (0.55 + 0.35 * Math.sin(t * 4)) + ")";
        ctx.lineWidth = 3;
        panel(ctx, c.x - 4, c.y - 4, c.w + 8, c.h + 8, 20, null, ctx.strokeStyle);
        ctx.restore();
      }
      text(ctx, "MISSION " + m.id, c.x + c.w / 2, c.y + 26, 17, "#ffcf8a", "center", 800, 3);
      text(ctx, m.name, c.x + c.w / 2, c.y + 56, 25, "#ffe9b0", "center", 800);
      text(ctx, m.sub, c.x + c.w / 2, c.y + 82, 17, "#bfe8e2", "center", 700);
      text(ctx, m.brief, c.x + c.w / 2, c.y + 108, 15.5, "#d8d2f0", "center", 600);
    });

    panel(ctx, W / 2 - 330, 662, 660, 54, 16, "rgba(16,18,52,0.8)", "rgba(255,196,64,0.8)");
    text(ctx, "Press ENTER or click a mission to fly  ·  1 / 2 / 3 to choose",
      W / 2, 689, 22, "#ffe9b0", "center", 800);
    text(ctx, "←→ bank · ↑↓ climb/dive · W/S throttle · SPACE drop parcel · P pause · M mute · H help",
      W / 2, 748, 19, "#cfc8ee", "center", 600);
  };

  LL.drawHelp = function (ctx) {
    ctx.fillStyle = "rgba(5,6,24,0.72)";
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 430, 110, 860, 580, 24, "rgba(14,16,48,0.95)", "rgba(255,196,64,0.8)");
    text(ctx, "HOW TO FLY", W / 2, 162, 40, "#ffe9b0", "center", 800, 4);
    var rows = [
      ["← →  or  A / D", "Bank and turn"],
      ["↑ / ↓", "Climb / dive — slow climbs stall!"],
      ["W / S  or  Shift / Ctrl", "Throttle up / down"],
      ["Mouse held + move", "Steer gently toward the pointer"],
      ["SPACE  or  B", "Drop parcel — lead the drifting raft!"],
      ["P / Esc · M · R · H", "Pause · mute · restart · help"],
      ["", ""],
      ["The run", "Thread each glowing ring in order (+250,"],
      ["", "centre hits +400), then land the parcel in"],
      ["", "the gold circle (+600) before time runs out."],
      ["", "Mind the wind — sea & volcanoes bite."],
    ];
    rows.forEach(function (r, i) {
      var y = 222 + i * 40;
      if (r[0]) text(ctx, r[0], W / 2 - 390, y, 22, "#ffcf8a", "left", 800);
      text(ctx, r[1], W / 2 - 70, y, 22, "#e8e2f8", "left", 600);
    });
    text(ctx, "Press H or Esc to return", W / 2, 652, 20, "#bfe8e2", "center", 700);
  };

  LL.drawPause = function (ctx) {
    ctx.fillStyle = "rgba(5,6,24,0.55)";
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 280, 300, 560, 200, 24, "rgba(14,16,48,0.94)", "rgba(255,196,64,0.8)");
    text(ctx, "PAUSED", W / 2, 362, 48, "#ffe9b0", "center", 800, 6);
    text(ctx, "P / Esc resume · R restart · M mute", W / 2, 424, 22, "#e8e2f8", "center", 600);
  };

  LL.drawCrash = function (ctx, state) {
    ctx.fillStyle = "rgba(20,6,16,0.45)";
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 360, 258, 720, 270, 24, "rgba(30,12,34,0.94)", "rgba(255,120,90,0.85)");
    text(ctx, state.crashTitle || "DOWN IN THE SEA", W / 2, 322, 46, "#ffb09a", "center", 800, 3);
    text(ctx, state.crashReason || "", W / 2, 374, 23, "#e8e2f8", "center", 600);
    text(ctx, "Score " + state.score + "  ·  Rings " + state.rings.filter(function (r) { return r.done; }).length +
      "/" + state.rings.length, W / 2, 420, 24, "#ffcf8a", "center", 700);
    text(ctx, "Press R or ENTER to fly again · Esc for missions", W / 2, 478, 22, "#bfe8e2", "center", 700);
  };

  function star(ctx, cx, cy, r, filled, t, idx) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(t * 2 + idx) * 0.06);
    if (filled) { ctx.shadowColor = "rgba(255,190,70,0.95)"; ctx.shadowBlur = 22; }
    ctx.fillStyle = filled ? "#ffc440" : "rgba(140,140,180,0.4)";
    ctx.strokeStyle = filled ? "#ffe9b0" : "rgba(180,180,215,0.5)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var rr = i % 2 === 0 ? r : r * 0.46;
      var x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  LL.drawComplete = function (ctx, state, t) {
    ctx.fillStyle = "rgba(8,8,32,0.42)";
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 380, 128, 760, 520, 26, "rgba(14,16,52,0.94)", "rgba(255,196,64,0.9)");
    text(ctx, "DELIVERY COMPLETE!", W / 2, 188, 46, "#ffe9b0", "center", 800, 2);
    text(ctx, state.mission.name + " · " + state.mission.sub, W / 2, 232, 23, "#bfe8e2", "center", 700);
    star(ctx, W / 2 - 120, 322, 52, state.stars >= 1, t, 0);
    star(ctx, W / 2, 300, 64, state.stars >= 2, t, 1);
    star(ctx, W / 2 + 120, 322, 52, state.stars >= 3, t, 2);
    var rows = [
      ["Rings threaded", state.ringsDone + " / " + state.rings.length],
      ["Parcel", state.delivered ? "On the raft ✓" : "Missed the raft"],
      ["Time remaining", fmtTime(state.timeLeft)],
      ["Final score", String(state.score)],
    ];
    rows.forEach(function (r, i) {
      var y = 420 + i * 42;
      text(ctx, r[0], W / 2 - 250, y, 23, "#ffcf8a", "left", 700);
      text(ctx, r[1], W / 2 + 250, y, 23, "#ffe9b0", "right", 800);
    });
    text(ctx, state.nextMission ? "ENTER — next mission · R replay · Esc missions"
      : "ENTER / R — fly again · Esc missions", W / 2, 606, 22, "#bfe8e2", "center", 700);
  };

  LL.hudText = text;
  LL.hudPanel = panel;
})();
