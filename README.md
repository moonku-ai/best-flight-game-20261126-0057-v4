# Aurora Mail: Polar Night Run

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/moonku-ai/best-flight-game-20261126-0057-v4/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/moonku-ai/best-flight-game-20261126-0057-v4/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A polar-night mail run across the frozen Arctic: fly a bush plane from the southern ice base, thread 8 glowing aurora gates between icebergs, drop 3 supply crates to lit research stations, slalom 10 buoys, land on a floe to rescue a stranded scientist, cross a blizzard whiteout, and land at the northern ice base. One sortie, 7 chained stages, combo scoring up to x3.0.

Built for the [make.fun bounty "Make the best flight game"](https://make.fun/bounty/best-flight-game-20261126-0057) ($500, top 50 share the prize).

## Play it

Serve the game folder and open it in a desktop browser (no network needed, all files vendored locally):

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` directly from any static file server.

Controls: Arrow keys pitch and bank, W/S throttle, Space airbrake, X drop cargo, C camera (chase / cockpit / wing), A autopilot, P pause, R restart, M mute. Mouse drag steers gently. The autopilot flies the sortie on its own until you grab the stick.

Screenshot poses: `?shot=start|play|drop|rescue|storm|end&seed=7` freezes a staged moment of the sortie for screenshots.

## The sortie

1. Take off from Base Selatan (ice runway, amber lights)
2. Aurora gate run: 8 green rings between icebergs (+100 each)
3. Supply drop: 3 crates to research stations, ballistic accuracy scoring (up to +150 each)
4. Iceberg slalom: 10 orange buoys (+50 each)
5. Rescue pickup: land on the lit floe, take the scientist aboard (+250)
6. Blizzard crossing: hold heading north through snow and turbulence (+100)
7. Land at Base Utara (+50 to +200 by touchdown quality)

Combo grows +0.1 per scored event (max x3.0). Fuel 130 units, damage ends the sortie on a hard impact, no respawn.

## Local verification

Deterministic sim (mulberry32 seed, fixed 1/60 s steps, no wall clock in the sim):

```sh
node --test tests/determinism.test.mjs   # 14/14 pass
```

Autopilot full sortie (Node): LANDED, 256 s, score **4725** (gates 8/8, drops 3/3, buoys 10/10, rescued, landing bonus 155, damage 0, fuel 77 left), bit-identical across seeds 7/42/123. The previous entry's bar was 2919.

## Tech

- Three.js 0.160.0 (vendored under `game/vendor/`), custom GLSL aurora sky dome and frozen-sea shaders, GPU particle snow / wingtip contrails / event bursts
- Real sound effects (earshot, CC0) under `game/sounds/` plus WebAudio engine hum and wind
- `main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` via `vendor/makefun-game.ts`
- Screenshots: 4 real renders of the game's own code (cover: gate run, chase view mid-action)

## License

MIT. See [LICENSE](LICENSE).
