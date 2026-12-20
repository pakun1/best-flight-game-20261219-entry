// input.js — keyboard + mouse steering. Held keys are polled each frame for
// smooth flight; discrete actions (drop, pause, mute...) fire once per press
// through the onAction callback the main module registers.
(function () {
  "use strict";
  var LL = (window.LL = window.LL || {});

  var held = {};
  var mouse = { x: 0.5, y: 0.5, active: false, down: false };
  var onAction = function () {};

  var ACTION_KEYS = {
    " ": "drop", "Enter": "confirm", "p": "pause", "P": "pause",
    "Escape": "pause", "m": "mute", "M": "mute", "r": "restart", "R": "restart",
    "h": "help", "H": "help", "b": "drop", "B": "drop",
    "1": "mission1", "2": "mission2", "3": "mission3",
  };

  function isFormKey(e) { return e.metaKey || e.ctrlKey && e.key.toLowerCase() === "r"; }

  window.addEventListener("keydown", function (e) {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].indexOf(e.key) >= 0) e.preventDefault();
    if (e.repeat) return;
    held[e.key] = true;
    LL.audio.unlock();
    var action = ACTION_KEYS[e.key];
    if (action && !isFormKey(e)) onAction(action);
  });
  window.addEventListener("keyup", function (e) { held[e.key] = false; });
  window.addEventListener("blur", function () { held = {}; mouse.down = false; });

  function bindMouse(canvas) {
    canvas.addEventListener("pointermove", function (e) {
      var r = canvas.getBoundingClientRect();
      mouse.x = (e.clientX - r.left) / r.width;
      mouse.y = (e.clientY - r.top) / r.height;
      mouse.active = true;
    });
    canvas.addEventListener("pointerdown", function (e) {
      LL.audio.unlock();
      mouse.down = true;
      var r = canvas.getBoundingClientRect();
      onAction("click", (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    });
    window.addEventListener("pointerup", function () { mouse.down = false; });
  }

  LL.input = {
    bindMouse: bindMouse,
    setActionHandler: function (fn) { onAction = fn; },
    mouse: mouse,
    // -1..1 axes. Arrows/A,D bank; arrows pitch (Up = climb, casual style);
    // W/S or Shift/Ctrl work the throttle. Mouse position steers gently
    // while the pointer is held down, so it never fights the keyboard.
    axes: function () {
      var bank = 0, pitch = 0, throttle = 0;
      if (held["ArrowLeft"] || held["a"] || held["A"]) bank -= 1;
      if (held["ArrowRight"] || held["d"] || held["D"]) bank += 1;
      if (held["ArrowUp"]) pitch += 1;
      if (held["ArrowDown"]) pitch -= 1;
      if (held["w"] || held["W"] || held["Shift"]) throttle += 1;
      if (held["s"] || held["S"] || held["Control"]) throttle -= 1;
      if (mouse.down && mouse.active) {
        bank += LL.clamp((mouse.x - 0.5) * 2.4, -1, 1);
        pitch += LL.clamp((0.5 - mouse.y) * 2.2, -1, 1);
      }
      return {
        bank: LL.clamp(bank, -1, 1),
        pitch: LL.clamp(pitch, -1, 1),
        throttle: throttle,
      };
    },
    // Test hook: pretend a key is held (used by the CDP self-test).
    _setHeld: function (key, down) { held[key] = !!down; },
    _press: function (action) { onAction(action); },
  };
})();
