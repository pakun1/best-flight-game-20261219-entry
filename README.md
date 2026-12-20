# Lentera Langit — Lantern Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/pakun1/best-flight-game-20261219-entry/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/pakun1/best-flight-game-20261219-entry/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

An original dusk flight game. You are the lantern courier: a little seaplane
with a paper lantern slung under its belly, carrying parcels between the
villages of a volcanic archipelago as the sky goes ember, violet, then dark.

## How to play

- **Thread every glowing ring in order** — gold is next, violet is later,
  teal is done. A ring is +250, a centre hit +400.
- **Drop the parcel** (`SPACE`) onto the lit raft inside the gold circle
  (+600). It falls under a parachute and drifts with the wind, so lead the
  raft. Miss and a fresh parcel is loaded — but the clock keeps ticking.
- **Beat the lanterns**: finish before the timer fades. Sea and volcano
  slopes end the run instantly; slow climbs stall and drop the nose.
- Three missions: **Senja Pertama** (calm dusk, 4 rings), **Angin Gunung**
  (crosswind past the volcano, 6 rings), **Malam Seribu Lentera** (full
  dark, strong wind, 8 rings). Stars reward speed, centre hits and a clean
  delivery.

Controls: `←`/`→` or `A`/`D` bank · `↑`/`↓` climb/dive · `W`/`S` or
`Shift`/`Ctrl` throttle · hold mouse to steer · `SPACE` drop parcel ·
`P`/`Esc` pause · `M` mute · `R` restart · `H` help · `1`/`2`/`3` pick a
mission on the cover screen.

The HUD keeps **altitude, speed and heading** big and amber-lit, with a
compass tape, throttle lever, objective arrow and a lantern minimap.

## Tech

Static files under `game/`, no build step, no network requests, works
offline in desktop Chrome. The whole scene — gradient dusk sky, stars,
moon, cone-mesh volcanic islands with lantern villages, fishing boats,
cloud banks, sea sparkle, the seaplane itself — is drawn in code with a
hand-rolled perspective projector on a 2D canvas; all sound (engine putter,
wind, ring chimes, fanfare) is synthesized with WebAudio. A seeded RNG
makes the archipelago reproducible (`?seed=` reshuffles it);
`?shot=cover|flight|delivery|complete` renders deterministic screenshot
states from the game's own code.

Source is split one job per file under `game/src/`: `rng.js` (seeded RNG),
`world.js` (archipelago + missions), `audio.js` (WebAudio synth),
`input.js` (keyboard/mouse), `plane.js` (flight model + parcel),
`render.js` (projector + scene), `hud.js` (instruments + screens),
`main.js` (state machine + loop), plus `css/sky.css`.

Run `node main.ts` to copy `game/` + `screenshots/` to the output directory
(`MAKEFUN_OUTPUT_DIR`, default `/output`) and write `dossier.json` via the
kit's `buildDossier` in `vendor/makefun-game.ts` (unchanged).

## License

MIT — see `LICENSE`.
