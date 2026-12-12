[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/dylikeu/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/dylikeu/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# LUMEN MAZE — The Sunken Observatory

A complete original maze game in pure canvas 2D + WebAudio. No libraries,
no network, no build step — static files under `game/`, playable offline in
a desktop browser.

You are the lantern-keeper of a flooded observatory. Three procedural
floors stand between you and the dawn: on each one, find the **brass key**,
open the **locked gate**, gather **sun-gems**, dodge the **sentry wisps**,
and reach the glowing **EXIT portal** — against a clock that never stops.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Move (smooth, tile-to-tile) |
| Shift | Sprint (drains the SPRINT bar) |
| Space / E | Open the locked gate when beside it |
| H | Hint — light the path to key / gate / EXIT (-50 score) |
| B | Toggle the breadcrumb trail |
| Tab | Run-stats overlay |
| Esc / P | Pause |
| M | Mute |
| R | Restart the run |
| Enter | Start / next floor / new run |

Mouse: click a floor tile to pathfind and walk there (keyboard cancels),
click the HINT / TRAIL / PAUSE / SOUND buttons, click to start or continue.

## Systems

- **Procedural mazes, provably solvable** — recursive-backtracker generation
  with braiding (loops, not just dead ends), seeded RNG. The exit is the
  farthest tile from the start; the brass gate is placed on the solution
  path where removing it truly disconnects the exit (verified by BFS), and
  the key is placed in the region reachable without the gate. 3 floors grow
  from 25×17 to 37×25 tiles.
- **A map that fills as you explore** — fog-of-war minimap: explored walls
  and floors ink in around you, unexplored space stays dotted parchment.
  Player, seen gems, the key, the gate and a faint EXIT beacon are marked,
  with an explored-% counter and a legend.
- **A way out worth finding** — the EXIT portal throws a beacon column of
  light, wears an EXIT tag, and an edge compass arrow points to it with the
  distance in tiles whenever it is off-screen. The objective panel always
  says which of key → gate → EXIT you are on.
- **Timed + counted run** — big mm:ss.t clock, steps, moves, gems x/36,
  keys, score, health hearts, sprint stamina, hints used, wisp touches and
  map % — in the top bar, the side panel, the Tab overlay and the victory
  report, with per-floor splits and a GOLD / SILVER / BRONZE medal.
- **Sentry wisps** — patrol their home ground, chase on line of sight
  (pathfinding through the maze), and a touch costs 1 heart, +5 seconds on
  the clock, knockback and brief invulnerability. 2 / 3 / 5 per floor.
- **Hazards** — flood-water tiles slow you to half speed with splashes;
  spike plates rattle as a warning before they bite.
- **Help that costs** — the hint lights the true BFS path for 3.2 s at
  -50 score; breadcrumbs mark where you have already walked.
- **Screens** — title/how-to over the live maze, floor-clear report,
  victory with medal and full counted stats, game over, pause.
- **Sound** — WebAudio-synthesised chimes, gate rumble, splashes and a low
  flooded-hall ambient hum. No audio files. M mutes.

## Files

| File | What |
| --- | --- |
| `game/index.html` | Page shell, 1280×800 canvas |
| `game/src/config.js` | Layout, palette, level specs, tuning |
| `game/src/random.js` | Seeded RNG + per-tile decoration hash |
| `game/src/maze.js` | Maze generation, BFS pathfinding, line of sight |
| `game/src/main.js` | Game state, simulation, sentries, pickups, flow |
| `game/src/render.js` | All canvas drawing: world, HUD, minimap, panels |
| `game/src/input.js` | Keyboard + mouse (stage coordinates) |
| `game/src/audio.js` | WebAudio synth SFX + ambient hum |
| `game/src/shots.js` | Deterministic `?shot=play\|gate\|win\|title&seed=1` scenes |
| `shots.json` | Screenshot list (first is the cover) |
| `screenshots/` | 4 JPEGs, 1280×800: play, gate, win, title |
| `main.ts` / `serve.ts` / `vendor/` | make.fun kit: dossier builder + local server |
