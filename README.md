# Curling Clash — Championship Ice

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/QianQian38/curling-clash/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/QianQian38/curling-clash/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A complete, original, offline curling game for the desktop browser.
Four ends (plus an extra end if tied), six stones per team per end,
hammer to the team that did not score. You throw red against a rival
skip you choose — Club, Pro or World champion — who calls its shots:
draws, guards, freezes, taps, peels, raises, doubles and take-outs,
planned on the same physics you throw with: sliding friction, handle
curl with a late break, sweeping that carries a stone farther and
straighter, and granite-on-granite collisions. The ice itself changes
between ends — keen ice runs long and curls late, heavy ice dies early
— and a coach whispers one hint per stone while the house camera keeps
buried stones readable. Ice spray, stone trails, collision flashes, a
crowd that cheers big ends, and a report card grading your match.
Synthesized ice rumble, broom swishes and stone clicks; no audio files,
no network, no libraries.

## Play

Serve the folder and open the game:

```sh
node serve.ts
# then open http://localhost:8080
```

- **Mouse / touch** — aim the delivery (the dotted line previews the curl,
  and the predicted finish is called under the sheet)
- **A / D** (or Q / E, or the on-screen buttons) — in-turn / out-turn spin
- **Hold Space / press** — charge the weight meter, release to deliver
- **Hold while sliding** — sweep: less friction, less curl
- **1 / 2 / 3** on the title screen — Club / Pro / World rival
- **P** pause · **H** how to play · **R** restart · **M** mute

Weight calls are marked on the meter (guard, draw, tap, take-out).
Closest stone to the button scores the end, one point per counting
stone, exactly as curling counts it.

## Layout

- `game/` — static files; `game/index.html` is the whole game offline
  - `game/src/config.js` — sheet geometry and tuning
  - `game/src/physics.js` — friction, curl, sweeping, collisions
  - `game/src/scoring.js` — end scoring and positional evaluation
  - `game/src/ai.js` — the rival skip's shot planning
  - `game/src/render.js` — broadcast-style top-down sheet and HUD
  - `game/src/input.js` — mouse and keyboard intentions
  - `game/src/audio.js` — synthesized sound
  - `game/src/main.js` — match flow and turn state machine
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json`
- `screenshots/` — real rendered frames of the game

Built for the make.fun bounty "Make the best curling game".
