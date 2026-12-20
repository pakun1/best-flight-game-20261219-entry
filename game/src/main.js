// main.js — Lentera Langit game state and loop. Cover with mission select,
// three courier runs (rings in order, then the parcel drop), pause, help,
// crash and delivery-complete screens. ?shot=cover|flight|delivery|complete
// freezes composed deterministic scenes for the entry screenshots; ?seed=
// reshuffles the archipelago dressing.
(function () {
  "use strict";
  var LL = window.LL;
  var W = LL.VIEW.w, H = LL.VIEW.h;

  var params = new URLSearchParams(window.location.search);
  var seed = params.get("seed") || "lentera-langit-2026";
  var shot = params.get("shot");

  var canvas = document.getElementById("game");
  var statusEl = document.getElementById("status");
  var ctx = canvas.getContext("2d");

  function fitCanvas() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    var scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = W * scale + "px";
    canvas.style.height = H * scale + "px";
    canvas.style.position = "fixed";
    canvas.style.left = (window.innerWidth - W * scale) / 2 + "px";
    canvas.style.top = (window.innerHeight - H * scale) / 2 + "px";
    document.body.style.background = "#070a24";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", fitCanvas);
  fitCanvas();
  LL.input.bindMouse(canvas);

  var world = LL.buildWorld(seed);

  var state = {
    mode: "cover",           // cover | flying | paused | crashed | complete
    helpOpen: false,
    world: world,
    plane: LL.newPlane(),
    mission: world.missions[0],
    missionIndex: 0,
    selectedMission: 0,
    rings: [],
    nextRing: null,
    target: null,
    targetActive: false,
    parcel: null,
    parcelOut: false,
    delivered: false,
    score: 0,
    centreHits: 0,
    ringsDone: 0,
    timeLeft: 0,
    wind: 0,
    dark: 0,
    banner: null,
    crashTitle: "",
    crashReason: "",
    stars: 0,
    nextMission: false,
    nextPoint: null,
    muted: false,
    t: 0,
    parcelReloadAt: 0,
    warnAt: 0,
    prevRingDist: null,
  };

  function announce(msg) { if (statusEl) statusEl.textContent = msg; }

  function setupMission(index) {
    var m = world.missions[index];
    state.mission = m;
    state.missionIndex = index;
    state.selectedMission = index;
    state.plane = LL.newPlane();
    state.score = 0;
    state.centreHits = 0;
    state.ringsDone = 0;
    state.delivered = false;
    state.parcel = null;
    state.parcelOut = false;
    state.timeLeft = m.time;
    state.wind = m.wind;
    state.dark = m.dark;
    state.banner = null;
    state.prevRingDist = null;
    LL.clearParticles();

    var prev = { x: state.plane.x, y: state.plane.y };
    state.rings = m.rings.map(function (r) {
      var dir = Math.atan2(r[0] - prev.x, r[1] - prev.y);
      var ring = { x: r[0], y: r[1], alt: r[2], r: 47, dir: dir, done: false };
      prev = ring;
      return ring;
    });
    state.target = { x: m.target[0], y: m.target[1], r: 95 };
    updateObjective();
  }

  function updateObjective() {
    state.nextRing = null;
    for (var i = 0; i < state.rings.length; i++) {
      if (!state.rings[i].done) { state.nextRing = state.rings[i]; break; }
    }
    state.targetActive = !state.nextRing && !state.delivered;
    if (state.nextRing) {
      state.nextPoint = {
        x: state.nextRing.x, y: state.nextRing.y,
        label: "Ring " + (state.ringsDone + 1) + "/" + state.rings.length,
      };
    } else if (!state.delivered) {
      state.nextPoint = { x: state.target.x, y: state.target.y, label: "Parcel raft — SPACE to drop" };
    } else {
      state.nextPoint = null;
    }
  }

  function banner(text, sub, dur) {
    state.banner = { text: text, sub: sub || "", from: state.t, until: state.t + (dur || 2.4) };
  }

  function startMission(index) {
    setupMission(index);
    state.mode = "flying";
    state.helpOpen = false;
    banner(state.mission.name, state.mission.brief, 3.2);
    announce("Mission " + state.mission.name + " started. " + state.mission.brief);
    LL.audio.unlock();
    LL.audio.click();
  }

  function toCover() {
    state.mode = "cover";
    state.helpOpen = false;
    setupMission(state.selectedMission);
    // Cover autopilot pose: cruising toward the volcano at golden dusk.
    state.plane.x = -60; state.plane.y = 150; state.plane.alt = 215;
    state.plane.heading = 0.1; state.plane.bank = 0.16; state.plane.speed = 60;
    state.dark = 0;
    announce("Lentera Langit. Choose a mission and press Enter to fly.");
  }

  function crash(title, reason) {
    state.mode = "crashed";
    state.crashTitle = title;
    state.crashReason = reason;
    LL.audio.crash();
    LL.spawnParticles("smoke", state.plane.x, state.plane.y, Math.max(6, state.plane.alt), 26, 777);
    LL.spawnParticles("ember", state.plane.x, state.plane.y, Math.max(6, state.plane.alt), 18, 778);
    announce(title + ". " + reason + " Press R to fly again.");
  }

  function completeMission() {
    var timeBonus = Math.round(state.timeLeft) * 5;
    state.score += timeBonus;
    state.stars = 1;
    if (state.delivered && state.timeLeft > state.mission.time * 0.22) state.stars = 2;
    if (state.delivered && state.centreHits >= Math.ceil(state.rings.length / 2) &&
        state.timeLeft > state.mission.time * 0.3) state.stars = 3;
    state.nextMission = state.missionIndex < world.missions.length - 1;
    state.mode = "complete";
    LL.audio.fanfare();
    for (var i = 0; i < 3; i++) {
      LL.spawnParticles("spark", state.plane.x + (i - 1) * 60, state.plane.y + 160, state.plane.alt + 30, 22, 900 + i);
    }
    announce("Delivery complete. " + state.stars + " stars, score " + state.score + ".");
  }

  function dropParcel() {
    if (state.mode !== "flying" || state.parcelOut || state.delivered) return;
    state.parcel = LL.newParcel(state.plane);
    state.parcelOut = true;
    LL.audio.drop();
    banner("PARCEL AWAY!", "Guide it home with the wind…", 1.8);
  }

  function checkRingPass(prevPlane) {
    var ring = state.nextRing;
    if (!ring) return;
    // Signed distance along the ring's route direction, before and after.
    var fx = Math.sin(ring.dir), fy = Math.cos(ring.dir);
    var before = (prevPlane.x - ring.x) * fx + (prevPlane.y - ring.y) * fy;
    var after = (state.plane.x - ring.x) * fx + (state.plane.y - ring.y) * fy;
    if (before < 0 && after >= 0) {
      var dx = state.plane.x - ring.x, dy = state.plane.y - ring.y;
      var lateral = Math.abs(dx * fy - dy * fx);
      var vertical = Math.abs(state.plane.alt - ring.alt);
      var miss = Math.sqrt(lateral * lateral + vertical * vertical);
      if (miss <= ring.r) {
        ring.done = true;
        state.ringsDone++;
        var centre = miss <= ring.r * 0.45;
        if (centre) state.centreHits++;
        var pts = centre ? 400 : 250;
        state.score += pts;
        LL.audio.ring(state.ringsDone - 1);
        LL.spawnParticles("spark", ring.x, ring.y, ring.alt, 30, ring.x + ring.y);
        if (state.ringsDone >= state.rings.length && !state.delivered) {
          banner("ALL RINGS LIT! +" + pts, "Now drop the parcel on the gold raft — SPACE", 3);
        } else {
          banner((centre ? "CENTRE HIT! +" : "RING LIT! +") + pts,
            state.ringsDone + " of " + state.rings.length + " rings", 2.2);
        }
        updateObjective();
        if (!state.nextRing && state.delivered) completeMission();
      } else if (miss <= ring.r * 2.1) {
        banner("SO CLOSE!", "Circle back and thread the ring's centre", 2);
        LL.audio.warn();
      }
    }
  }

  function stepFlying(dt) {
    var prevPlane = { x: state.plane.x, y: state.plane.y, alt: state.plane.alt };
    var axes = LL.input.axes();
    LL.stepPlane(state.plane, axes, dt, state.wind);
    LL.audio.engine(state.plane.throttle, state.plane.speed, true);

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      crash("THE LANTERNS FADE", "Out of time — the village lights go dark without their parcel.");
      return;
    }

    checkRingPass(prevPlane);
    if (state.mode !== "flying") return;

    // Parcel physics and landing judgement.
    if (state.parcelOut && state.parcel) {
      var ground = LL.terrainHeight(world.islands, state.parcel.x, state.parcel.y);
      var wasLanded = state.parcel.landed;
      LL.stepParcel(state.parcel, dt, state.wind, ground);
      if (!wasLanded && state.parcel.landed) {
        var dx = state.parcel.x - state.target.x, dy = state.parcel.y - state.target.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        LL.audio.splash();
        LL.spawnParticles("splash", state.parcel.x, state.parcel.y, 2, 24, 555);
        if (dist <= state.target.r) {
          state.delivered = true;
          state.score += 600;
          LL.audio.delivered();
          LL.spawnParticles("spark", state.target.x, state.target.y, 26, 36, 556);
          banner("DELIVERED! +600", state.nextRing ? "Now finish the rings!" : "The village lanterns flare in thanks", 3);
          updateObjective();
          if (!state.nextRing) { completeMission(); return; }
        } else {
          banner("SPLASH — MISSED BY " + Math.round(dist) + " m",
            "A fresh parcel is being loaded…", 2.6);
          state.parcelReloadAt = state.t + 2.6;
        }
      }
      if (state.parcel.landed && !state.delivered && state.t >= state.parcelReloadAt && state.parcelReloadAt > 0) {
        state.parcel = null;
        state.parcelOut = false;
        state.parcelReloadAt = 0;
        banner("NEW PARCEL ABOARD", "Lead the raft, mind the wind, SPACE to drop", 2.2);
      }
    }

    // Terrain and sea are unforgiving.
    var groundHere = LL.terrainHeight(world.islands, state.plane.x, state.plane.y);
    if (state.plane.alt <= groundHere + 3) {
      if (groundHere > 12) crash("INTO THE MOUNTAIN", "The slope rose faster than the little courier could climb.");
      else crash("DOWN IN THE SEA", "The floats kiss the swell a touch too hard.");
      return;
    }
    if (state.plane.alt < 42 && state.t > state.warnAt) {
      state.warnAt = state.t + 1.6;
      LL.audio.warn();
    }
  }

  function stepCover(dt) {
    // Gentle autopilot so the cover scene lives behind the title.
    var p = state.plane;
    p.heading = 0.1 + Math.sin(state.t * 0.16) * 0.14;
    p.bank = Math.cos(state.t * 0.16) * 0.18;
    p.pitch = Math.sin(state.t * 0.3) * 0.03;
    p.x += Math.sin(p.heading) * 34 * dt;
    p.y += Math.cos(p.heading) * 34 * dt;
    if (p.y > 2100) { p.x = -60; p.y = 150; }
    LL.audio.engine(0, 0, false);
  }

  // ---- actions ----
  LL.input.setActionHandler(function (action, nx, ny) {
    if (action === "mute") {
      state.muted = !state.muted;
      LL.audio.setMuted(state.muted);
      return;
    }
    if (action === "help") { state.helpOpen = !state.helpOpen; return; }
    if (state.helpOpen) {
      if (action === "pause" || action === "confirm") state.helpOpen = false;
      return;
    }
    if (state.mode === "cover") {
      if (action === "mission1") state.selectedMission = 0;
      else if (action === "mission2") state.selectedMission = 1;
      else if (action === "mission3") state.selectedMission = 2;
      else if (action === "confirm") startMission(state.selectedMission);
      else if (action === "click") {
        for (var i = 0; i < LL.COVER_CARDS.length; i++) {
          var c = LL.COVER_CARDS[i];
          var px = nx * W, py = ny * H;
          if (px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h) {
            startMission(i);
            return;
          }
        }
      }
      return;
    }
    if (state.mode === "flying") {
      if (action === "drop") dropParcel();
      else if (action === "pause") { state.mode = "paused"; LL.audio.engine(0, 0, false); }
      else if (action === "restart") startMission(state.missionIndex);
      return;
    }
    if (state.mode === "paused") {
      if (action === "pause" || action === "confirm") state.mode = "flying";
      else if (action === "restart") startMission(state.missionIndex);
      return;
    }
    if (state.mode === "crashed") {
      if (action === "restart" || action === "confirm") startMission(state.missionIndex);
      else if (action === "pause") toCover();
      return;
    }
    if (state.mode === "complete") {
      if (action === "confirm") startMission(state.nextMission ? state.missionIndex + 1 : state.missionIndex);
      else if (action === "restart") startMission(state.missionIndex);
      else if (action === "pause") toCover();
    }
  });

  // ---- deterministic screenshot scenes (real renders, frozen clock) ----
  function applyShot(name) {
    state.t = 12.4;
    if (name === "cover") {
      toCover();
      state.selectedMission = 0;
      state.plane.x = -120; state.plane.y = 420; state.plane.alt = 205;
      state.plane.heading = 0.14; state.plane.bank = 0.2; state.plane.pitch = 0.02;
      setupMissionKeepPose(0);
    } else if (name === "flight") {
      setupMission(0);
      state.mode = "flying";
      state.rings[0].done = true;
      state.ringsDone = 1;
      state.score = 400;
      state.timeLeft = 116;
      state.plane.x = 120; state.plane.y = 1420; state.plane.alt = 198;
      state.plane.heading = Math.atan2(330 - 120, 1750 - 1420);
      state.plane.bank = -0.24; state.plane.pitch = 0.05;
      state.plane.speed = 64; state.plane.throttle = 0.72;
      updateObjective();
    } else if (name === "delivery") {
      setupMission(0);
      state.mode = "flying";
      state.rings.forEach(function (r) { r.done = true; });
      state.ringsDone = state.rings.length;
      state.centreHits = 3;
      state.score = 2050;
      state.timeLeft = 64;
      state.delivered = true;
      state.parcelOut = true;
      state.parcel = {
        x: state.target.x - 14, y: state.target.y + 10, alt: 2,
        vx: 0, vy: 0, vz: 0, sway: 1.2, landed: true, splash: 0.35,
      };
      state.plane.x = 560; state.plane.y = 3680; state.plane.alt = 142;
      state.plane.heading = Math.atan2(state.target.x - 560, state.target.y - 3680) - 0.35;
      state.plane.bank = 0.34; state.plane.pitch = -0.03;
      state.plane.speed = 57; state.plane.throttle = 0.55;
      updateObjective();
      state.banner = { text: "DELIVERED! +600", sub: "The village lanterns flare in thanks", from: 11.9, until: 15 };
      LL.spawnParticles("spark", state.target.x, state.target.y, 30, 34, 556);
      LL.spawnParticles("splash", state.target.x - 14, state.target.y + 10, 3, 20, 555);
    } else if (name === "complete") {
      setupMission(0);
      state.mode = "complete";
      state.rings.forEach(function (r) { r.done = true; });
      state.ringsDone = state.rings.length;
      state.centreHits = 3;
      state.delivered = true;
      state.timeLeft = 58;
      state.score = 2940;
      state.stars = 3;
      state.nextMission = true;
      state.plane.x = 900; state.plane.y = 4400; state.plane.alt = 210;
      state.plane.heading = 0.35; state.plane.bank = 0.22; state.plane.speed = 60;
      updateObjective();
      LL.spawnParticles("spark", 860, 4620, 250, 24, 901);
      LL.spawnParticles("spark", 980, 4680, 270, 24, 902);
    }
  }
  function setupMissionKeepPose(index) {
    var pose = {
      x: state.plane.x, y: state.plane.y, alt: state.plane.alt,
      heading: state.plane.heading, bank: state.plane.bank, pitch: state.plane.pitch,
    };
    setupMission(index);
    state.mode = "cover";
    state.dark = 0;
    Object.assign(state.plane, pose);
    state.plane.speed = 60;
    state.plane.throttle = 0.62;
  }

  if (shot) applyShot(shot);
  else toCover();

  // ---- render ----
  function draw() {
    var sceneState = {
      world: world,
      plane: state.plane,
      rings: state.mode === "cover" ? [] : state.rings,
      nextRing: state.nextRing,
      target: state.mode === "cover" ? null : state.target,
      targetActive: state.targetActive,
      parcel: state.parcel,
      dark: state.mode === "cover" ? 0 : state.dark,
      planeOpts: state.mode === "cover" ? { y: H * 0.52, scale: 0.92 } : null,
    };
    LL.renderScene(ctx, sceneState, state.t, shot ? 0 : lastDt);

    if (state.mode === "cover") {
      LL.drawCover(ctx, state, state.t);
    } else {
      LL.drawHUD(ctx, state, state.t);
      if (state.mode === "paused") LL.drawPause(ctx);
      else if (state.mode === "crashed") LL.drawCrash(ctx, state);
      else if (state.mode === "complete") LL.drawComplete(ctx, state, state.t);
    }
    if (state.helpOpen) LL.drawHelp(ctx);
  }

  var lastTs = null, lastDt = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (lastTs === null) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    lastDt = dt;
    if (!shot) {
      state.t += dt;
      if (!state.helpOpen) {
        if (state.mode === "flying") stepFlying(dt);
        else if (state.mode === "cover") stepCover(dt);
        else LL.audio.engine(0, 0, false);
      }
    }
    draw();
  }
  requestAnimationFrame(frame);

  // Test / automation surface (also handy for curious players in devtools).
  window.LenteraLangit = {
    version: "1.0.0",
    getState: function () {
      return {
        mode: state.mode, mission: state.mission.name, score: state.score,
        ringsDone: state.ringsDone, ringsTotal: state.rings.length,
        delivered: state.delivered, timeLeft: Math.round(state.timeLeft),
        plane: {
          x: Math.round(state.plane.x), y: Math.round(state.plane.y),
          alt: Math.round(state.plane.alt), speed: Math.round(state.plane.speed),
          heading: Math.round(((state.plane.heading * 180 / Math.PI) % 360 + 360) % 360),
          throttle: Math.round(state.plane.throttle * 100),
        },
        parcelOut: state.parcelOut, muted: state.muted, helpOpen: state.helpOpen,
      };
    },
    startMission: startMission,
    toCover: toCover,
    dropParcel: dropParcel,
    press: function (action) { LL.input._press(action); },
    setHeld: function (key, down) { LL.input._setHeld(key, down); },
    teleport: function (x, y, alt, headingDeg) {
      state.plane.x = x; state.plane.y = y; state.plane.alt = alt;
      if (headingDeg !== undefined) state.plane.heading = headingDeg * Math.PI / 180;
    },
  };
})();
