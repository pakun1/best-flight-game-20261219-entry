// plane.js — the courier plane's flight model. Arcade-true, not a sim:
// bank turns the nose, pitch trades speed for altitude, throttle sets the
// engine's push, and a stall makes the nose drop if you climb too slowly.
// Also owns the parcel: dropped with the plane's velocity, slowed by its
// little parachute, drifting with the mission wind.
(function () {
  "use strict";
  var LL = (window.LL = window.LL || {});

  var MAX_SPEED = 92;      // m/s at full throttle, level
  var MIN_SPEED = 26;      // below this the wing stalls
  var MAX_ALT = 620;

  function newPlane() {
    return {
      x: 0, y: -350, alt: 185,
      heading: 0,          // radians, 0 = north, clockwise positive
      pitch: 0,            // radians, positive = climbing
      bank: 0,             // radians, positive = right wing down
      speed: 58,           // m/s
      throttle: 0.62,      // 0..1
      propAngle: 0,
      stalled: false,
    };
  }

  function stepPlane(p, axes, dt, wind) {
    // Throttle lever.
    p.throttle = LL.clamp(p.throttle + axes.throttle * dt * 0.55, 0, 1);

    // Bank eases toward the stick, springs back to level when released.
    var targetBank = axes.bank * 0.95;
    p.bank += (targetBank - p.bank) * Math.min(1, dt * 3.2);
    // Turn rate grows with bank, eases off at very high speed.
    p.heading += Math.sin(p.bank) * dt * (0.62 - p.speed / 420);

    // Pitch eases toward the stick; a stall forces the nose down.
    var targetPitch = axes.pitch * 0.42;
    if (p.stalled) targetPitch = -0.34;
    p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.6);

    // Energy: engine pushes toward throttle speed, climbing bleeds speed,
    // diving gains it, drag pulls everything toward the middle.
    var engineSpeed = 24 + p.throttle * (MAX_SPEED - 24);
    p.speed += (engineSpeed - p.speed) * dt * 0.35;
    p.speed -= Math.sin(p.pitch) * dt * 26;
    p.speed = LL.clamp(p.speed, 12, 118);
    // Hysteresis: once stalled, stay stalled until speed truly recovers,
    // so the warning doesn't flicker as the nose drops.
    p.stalled = p.stalled ? p.speed < MIN_SPEED + 6
      : (p.speed < MIN_SPEED && p.pitch > -0.05);

    // Move through the world; wind shoves the airframe sideways (east +x).
    var ground = p.speed * Math.cos(p.pitch);
    p.x += Math.sin(p.heading) * ground * dt + wind * dt;
    p.y += Math.cos(p.heading) * ground * dt;
    p.alt += Math.sin(p.pitch) * p.speed * dt;
    if (p.alt > MAX_ALT) { p.alt = MAX_ALT; if (p.pitch > 0) p.pitch *= 0.4; }

    p.propAngle += dt * (14 + p.throttle * 46);
    return p;
  }

  // The parcel under its parachute.
  function newParcel(plane) {
    return {
      x: plane.x, y: plane.y, alt: plane.alt - 3,
      vx: Math.sin(plane.heading) * plane.speed * 0.92,
      vy: Math.cos(plane.heading) * plane.speed * 0.92,
      vz: -2, sway: 0, landed: false, splash: 0,
    };
  }

  function stepParcel(parcel, dt, wind, groundAlt) {
    if (parcel.landed) { parcel.splash += dt; return parcel; }
    parcel.sway += dt * 2.2;
    // Parachute drag kills forward speed; descent settles near 7 m/s.
    parcel.vx += (wind * 0.8 - parcel.vx) * dt * 0.55;
    parcel.vy += (0 - parcel.vy) * dt * 0.55;
    parcel.vz += (-7 - parcel.vz) * dt * 1.6;
    parcel.x += parcel.vx * dt + Math.sin(parcel.sway) * dt * 2.4;
    parcel.y += parcel.vy * dt;
    parcel.alt += parcel.vz * dt;
    if (parcel.alt <= Math.max(0, groundAlt) + 1) {
      parcel.alt = Math.max(0, groundAlt) + 1;
      parcel.landed = true;
      parcel.splash = 0;
    }
    return parcel;
  }

  LL.newPlane = newPlane;
  LL.stepPlane = stepPlane;
  LL.newParcel = newParcel;
  LL.stepParcel = stepParcel;
  LL.PLANE_LIMITS = { maxSpeed: MAX_SPEED, minSpeed: MIN_SPEED, maxAlt: MAX_ALT };
})();
