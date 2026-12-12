// Deterministic screenshot staging (?shot=play|gate|win|title&seed=1).
// Each preset builds a rich, honest mid-game state by actually walking the
// solution route in data: explored map along the route, gems collected,
// key carried, clock and counters at believable values, sentries placed on
// real floor tiles. The simulation is frozen by main.js after staging, so
// the frame is stable; only decorative animation (beacon, flames) moves.

import { TILE } from './config.js';
import { bfsPath, key } from './maze.js';

function exploreAlong(state, path, radius = 3.2) {
  const ri = Math.ceil(radius);
  for (const t of path) {
    for (let y = t.y - ri; y <= t.y + ri; y++) {
      for (let x = t.x - ri; x <= t.x + ri; x++) {
        if (x < 0 || y < 0 || x >= state.floor.cols || y >= state.floor.rows) continue;
        if (Math.hypot(x - t.x, y - t.y) <= radius) state.explored.add(key(x, y));
      }
    }
  }
}

// start -> key -> gate -> exit, as one tile list (gate tile included).
function fullRoute(state) {
  const f = state.floor;
  const a = bfsPath(f.grid, f.cols, f.rows, f.start, f.keyTile, null) || [];
  const b = bfsPath(f.grid, f.cols, f.rows, f.keyTile, f.gate, null) || [];
  const c = bfsPath(f.grid, f.cols, f.rows, f.gate, f.exit, null) || [];
  return [...a, ...b.slice(1), ...c.slice(1)];
}

function placePlayer(state, api, tile) {
  const c = api.tileCenter(tile);
  state.player.x = c.x;
  state.player.y = c.y;
  state.player.faceX = 1;
  state.player.faceY = 0;
  api.snapCamera();
  api.exploreAround();
}

function placeSentryNear(state, api, index, playerTile, minD, maxD) {
  const f = state.floor;
  let bestTile = null, bestScore = -1;
  for (let y = 1; y < f.rows - 1; y++) {
    for (let x = 1; x < f.cols - 1; x++) {
      if (f.grid[y][x] !== 0) continue;
      const d = Math.hypot(x - playerTile.x, y - playerTile.y);
      if (d < minD || d > maxD) continue;
      if (x === f.exit.x && y === f.exit.y) continue;
      if (x === f.gate.x && y === f.gate.y) continue;
      const score = -Math.abs(d - (minD + maxD) / 2) + ((x * 31 + y * 17) % 7) * 0.01;
      if (score > bestScore) { bestScore = score; bestTile = { x, y }; }
    }
  }
  if (bestTile && state.sentries[index]) {
    const c = api.tileCenter(bestTile);
    state.sentries[index].x = c.x;
    state.sentries[index].y = c.y;
    state.sentries[index].mode = index === 0 ? 'chase' : 'patrol';
  }
}

function collectGems(state, n) {
  let done = 0;
  for (const gem of state.floor.gems) {
    if (done >= n) break;
    gem.taken = true;
    done++;
  }
  return done;
}

export function applyShot(state, name, api) {
  if (name === 'title') {
    api.loadLevel(0);
    const route = fullRoute(state);
    const mid = route[Math.floor(route.length * 0.45)] || state.floor.start;
    exploreAlong(state, route.slice(0, Math.floor(route.length * 0.4)), 1.8);
    placePlayer(state, api, mid);
    state.mode = 'title';
    state.time = 0;
    state.steps = 0;
    state.moves = 0;
    state.score = 0;
    return;
  }

  if (name === 'play') {
    // Floor 2, gate already opened, keeper closing on the EXIT beacon.
    api.loadLevel(1);
    const route = fullRoute(state);
    state.floor.keyTile.taken = true;
    state.floor.gate.open = true;
    state.keysUsed = 1;
    state.keysHeld = 0;
    // Stand a few path-tiles short of the exit, with the portal in frame.
    let stand = route[route.length - 7];
    for (let i = route.length - 4; i >= route.length - 14 && i >= 0; i--) {
      const t = route[i];
      if (Math.abs(t.x - state.floor.exit.x) <= 7 && Math.abs(t.y - state.floor.exit.y) <= 5) {
        stand = t;
        break;
      }
    }
    const standIdx = route.indexOf(stand);
    exploreAlong(state, route.slice(0, standIdx + 1), 1.7);
    state.crumbs = route.slice(0, standIdx + 1).map((t) => key(t.x, t.y));
    const gemsHere = collectGems(state, 7);
    state.gemsGot = 6 + gemsHere; // 6 from floor 1 + 7 here
    state.time = 83.4;
    state.levelTime = 41.2;
    state.steps = 412;
    state.moves = 96;
    state.score = 3650;
    state.health = 4;
    state.stamina = 72;
    state.mode = 'playing';
    placePlayer(state, api, stand);
    placeSentryNear(state, api, 0, stand, 3.5, 5.5);
    placeSentryNear(state, api, 1, stand, 6, 8);
    state.toast = { text: 'Gate open — the EXIT beacon is right there. Run!', until: 9999 };
    return;
  }

  if (name === 'gate') {
    // Floor 2, brass key in hand, hint trail lit through the locked gate.
    api.loadLevel(1);
    const route = fullRoute(state);
    const gateIdx = route.findIndex((t) => t.x === state.floor.gate.x && t.y === state.floor.gate.y);
    const stand = route[Math.max(0, gateIdx - 3)];
    const standIdx = route.indexOf(stand);
    exploreAlong(state, route.slice(0, standIdx + 1), 1.7);
    state.crumbs = route.slice(0, standIdx + 1).map((t) => key(t.x, t.y));
    state.floor.keyTile.taken = true;
    state.keysHeld = 1;
    const gemsHere = collectGems(state, 5);
    state.gemsGot = 6 + gemsHere;
    state.time = 47.2;
    state.levelTime = 47.2;
    state.steps = 268;
    state.moves = 71;
    state.score = 2480;
    state.health = 5;
    state.stamina = 88;
    state.hintsUsed = 1;
    state.mode = 'playing';
    // Hint trail: from the keeper, through the gate, to the EXIT.
    state.hintPath = route.slice(standIdx, gateIdx + 7);
    state.hintUntil = 9999;
    placePlayer(state, api, stand);
    placeSentryNear(state, api, 0, stand, 4, 6);
    placeSentryNear(state, api, 1, stand, 6.5, 8.5);
    state.toast = { text: 'Brass key in hand — press Space at the LOCKED GATE!', until: 9999 };
    return;
  }

  if (name === 'win') {
    api.loadLevel(2);
    const route = fullRoute(state);
    exploreAlong(state, route, 2.8);
    state.crumbs = route.map((t) => key(t.x, t.y));
    state.floor.keyTile.taken = true;
    state.floor.gate.open = true;
    state.keysUsed = 3;
    collectGems(state, 13);
    state.gemsGot = 29;
    state.time = 312.6;
    state.levelTime = 128.4;
    state.steps = 1187;
    state.moves = 342;
    state.score = 8450;
    state.health = 4;
    state.hintsUsed = 2;
    state.touches = 1;
    state.medal = 'GOLD';
    state.levelStats = [
      { level: 1, time: 74.2, steps: 356, gems: 7, gemsTotal: 8, explored: 63 },
      { level: 2, time: 110.0, steps: 731, gems: 9, gemsTotal: 12, explored: 58 },
      { level: 3, time: 128.4, steps: 1187, gems: 13, gemsTotal: 16, explored: 54 },
    ];
    state.mode = 'victory';
    placePlayer(state, api, state.floor.exit);
    return;
  }

  // Unknown shot name: fall back to a plain title staging.
  state.mode = 'title';
}

export { TILE };
