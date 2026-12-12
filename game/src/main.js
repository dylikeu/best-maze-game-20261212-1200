// Lumen Maze — The Sunken Observatory.
// You are the lantern-keeper. Three flooded floors, one brass key and one
// locked gate per floor, sun-gems to gather, sentry wisps on patrol, and a
// clock that never stops. Reach the exit portal on every floor to escape.
//
// This module owns game state and simulation; render.js draws it, maze.js
// generates floors, input.js reads devices, audio.js synthesises sound and
// shots.js stages deterministic screenshot scenes.

import { W, H, TILE, LAYOUT, BUTTONS, LEVELS, TUNING } from './config.js';
import { makeRng } from './random.js';
import { generateFloor, bfsPath, lineOfSight, isSolid, key } from './maze.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { draw } from './render.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261212) >>> 0;
const shotName = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = new Input(canvas, W, H);
const sound = new SoundBank();

function fitCanvas() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = Math.floor(W * scale) + 'px';
  canvas.style.height = Math.floor(H * scale) + 'px';
  canvas.style.left = Math.floor((innerWidth - W * scale) / 2) + 'px';
  canvas.style.top = Math.floor((innerHeight - H * scale) / 2) + 'px';
  canvas.style.inset = 'auto';
  canvas.style.position = 'fixed';
}
addEventListener('resize', fitCanvas);
fitCanvas();

// ---------------------------------------------------------------- state ----
const state = {
  mode: 'title',           // title | playing | paused | levelclear | victory | gameover
  seed,
  rng: makeRng(seed),
  levelIndex: 0,
  floor: null,
  player: { x: 0, y: 0, faceX: 1, faceY: 0, moving: false, walkPhase: 0, invuln: 0 },
  camera: { x: 0, y: 0 },
  sentries: [],
  explored: new Set(),
  crumbs: [],
  crumbsOn: true,
  hintPath: null,
  hintUntil: 0,
  autoPath: null,
  time: 0,                 // total run clock (seconds, penalties included)
  levelTime: 0,
  steps: 0,
  moves: 0,
  lastMoveDir: '',
  gemsGot: 0,
  gemsTotalRun: LEVELS.reduce((s, l) => s + l.gems, 0),
  keysHeld: 0,
  keysUsed: 0,
  score: 0,
  health: TUNING.healthMax,
  stamina: TUNING.staminaMax,
  hintsUsed: 0,
  touches: 0,
  levelStats: [],
  toast: null,             // { text, until }
  particles: [],
  floaters: [],            // { x, y, text, color, born }
  animT: 0,
  frozen: false,           // screenshot staging: clock + sentries hold still
  showStats: false,
  lockedToastAt: -9,
  stepSoundAt: 0,
  splashAt: 0,
  medal: '',
};

const tileCenter = (t) => ({ x: (t.x + 0.5) * TILE, y: (t.y + 0.5) * TILE });
const playerTile = () => ({
  x: Math.floor(state.player.x / TILE),
  y: Math.floor(state.player.y / TILE),
});

function loadLevel(index) {
  state.levelIndex = index;
  const spec = LEVELS[index];
  // Each floor gets its own stream from the run seed: reproducible layouts.
  const rng = makeRng(seed + index * 7919);
  state.floor = generateFloor(rng, spec);
  const c = tileCenter(state.floor.start);
  state.player.x = c.x;
  state.player.y = c.y;
  state.player.faceX = 1;
  state.player.faceY = 0;
  state.player.invuln = 0;
  state.keysHeld = 0;
  state.levelTime = 0;
  state.explored = new Set();
  state.crumbs = [key(state.floor.start.x, state.floor.start.y)];
  state.hintPath = null;
  state.autoPath = null;
  state.particles = [];
  state.floaters = [];
  state.sentries = state.floor.sentrySpawns.map((s, i) => {
    const p = tileCenter(s);
    return {
      x: p.x, y: p.y, home: { ...s }, path: null, pathI: 0,
      repathAt: i * 0.17, mode: 'patrol', phase: rng.range(0, Math.PI * 2),
      wanderTarget: null,
    };
  });
  snapCamera();
  exploreAround();
}

function newRun() {
  state.rng = makeRng(seed ^ 0x9e3779b9);
  state.time = 0;
  state.steps = 0;
  state.moves = 0;
  state.gemsGot = 0;
  state.keysUsed = 0;
  state.score = 0;
  state.health = TUNING.healthMax;
  state.stamina = TUNING.staminaMax;
  state.hintsUsed = 0;
  state.touches = 0;
  state.levelStats = [];
  state.medal = '';
  loadLevel(0);
  state.mode = 'playing';
  toast('Find the brass key, open the gate, reach the EXIT portal!');
  announce('Floor 1. Find the brass key, open the gate, reach the exit portal.');
}

function toast(text, seconds = 3.4) {
  state.toast = { text, until: state.animT + seconds };
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function floater(x, y, text, color) {
  state.floaters.push({ x, y, text, color, born: state.animT });
}

function burst(x, y, color, n = 14, speed = 90) {
  for (let i = 0; i < n; i++) {
    const a = state.rng.range(0, Math.PI * 2);
    const v = state.rng.range(speed * 0.3, speed);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: state.rng.range(0.35, 0.8), born: state.animT, color,
      r: state.rng.range(2, 4.5),
    });
  }
}

// ------------------------------------------------------------- exploring ----
function exploreAround() {
  const t = playerTile();
  const r = TUNING.exploreRadius;
  const ri = Math.ceil(r);
  for (let y = t.y - ri; y <= t.y + ri; y++) {
    for (let x = t.x - ri; x <= t.x + ri; x++) {
      if (x < 0 || y < 0 || x >= state.floor.cols || y >= state.floor.rows) continue;
      if (Math.hypot(x - t.x, y - t.y) <= r) state.explored.add(key(x, y));
    }
  }
}

export function exploredPct() {
  if (!state.floor) return 0;
  let seen = 0;
  for (const k of state.explored) {
    const [x, y] = k.split(',').map(Number);
    if (state.floor.grid[y] && state.floor.grid[y][x] === 0) seen++;
  }
  return Math.min(100, Math.round((seen / Math.max(1, state.floor.floorCount)) * 100));
}

function snapCamera() {
  const view = LAYOUT.view;
  const maxX = Math.max(0, state.floor.cols * TILE - view.w);
  const maxY = Math.max(0, state.floor.rows * TILE - view.h);
  state.camera.x = Math.min(maxX, Math.max(0, state.player.x - view.w / 2));
  state.camera.y = Math.min(maxY, Math.max(0, state.player.y - view.h / 2));
  if (state.floor.cols * TILE < view.w) state.camera.x = (state.floor.cols * TILE - view.w) / 2;
  if (state.floor.rows * TILE < view.h) state.camera.y = (state.floor.rows * TILE - view.h) / 2;
}

function updateCamera(dt) {
  const view = LAYOUT.view;
  const tx = state.player.x - view.w / 2;
  const ty = state.player.y - view.h / 2;
  const k = Math.min(1, dt * 6);
  state.camera.x += (tx - state.camera.x) * k;
  state.camera.y += (ty - state.camera.y) * k;
  const maxX = state.floor.cols * TILE - view.w;
  const maxY = state.floor.rows * TILE - view.h;
  state.camera.x = maxX <= 0 ? maxX / 2 : Math.min(maxX, Math.max(0, state.camera.x));
  state.camera.y = maxY <= 0 ? maxY / 2 : Math.min(maxY, Math.max(0, state.camera.y));
}

// -------------------------------------------------------------- movement ----
function collides(x, y) {
  const r = 13;
  const x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE);
  const y0 = Math.floor((y - r) / TILE), y1 = Math.floor((y + r) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (isSolid(state.floor, tx, ty)) return true;
    }
  }
  return false;
}

function movePlayer(dx, dy) {
  const p = state.player;
  if (!collides(p.x + dx, p.y)) p.x += dx;
  if (!collides(p.x, p.y + dy)) p.y += dy;
}

function updatePlayer(dt) {
  const p = state.player;
  const beforeTile = playerTile();
  let vec = input.moveVector();
  let usingKeys = vec.x !== 0 || vec.y !== 0;
  if (usingKeys) state.autoPath = null;

  if (!usingKeys && state.autoPath && state.autoPath.length) {
    const target = tileCenter(state.autoPath[0]);
    const dx = target.x - p.x, dy = target.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 5) state.autoPath.shift();
    else vec = { x: dx / d, y: dy / d };
    if (!state.autoPath.length) state.autoPath = null;
  }

  const dirName = vec.x || vec.y
    ? Math.round(Math.atan2(vec.y, vec.x) / (Math.PI / 4)) + ''
    : '';
  if (dirName && dirName !== state.lastMoveDir) state.moves++;
  state.lastMoveDir = dirName;

  const t = playerTile();
  const inFlood = state.floor.floods.has(key(t.x, t.y));
  const wantSprint = input.sprint && state.stamina > 1 && (vec.x || vec.y);
  if (wantSprint) state.stamina = Math.max(0, state.stamina - TUNING.staminaDrain * dt);
  else state.stamina = Math.min(TUNING.staminaMax, state.stamina + TUNING.staminaRegen * dt);

  let speed = wantSprint ? TUNING.sprintSpeed : TUNING.playerSpeed;
  if (inFlood) speed *= TUNING.floodFactor;
  p.moving = !!(vec.x || vec.y);
  if (p.moving) {
    p.faceX = vec.x; p.faceY = vec.y;
    const len = Math.hypot(vec.x, vec.y) || 1;
    movePlayer((vec.x / len) * speed * dt, (vec.y / len) * speed * dt);
    p.walkPhase += dt * (wantSprint ? 13 : 9);
    if (state.animT - state.stepSoundAt > (wantSprint ? 0.24 : 0.34)) {
      state.stepSoundAt = state.animT;
      if (inFlood) sound.splash(); else sound.step(wantSprint);
    }
    if (inFlood && state.animT - state.splashAt > 0.3) {
      state.splashAt = state.animT;
      burst(p.x, p.y + 12, '#57b8c9', 5, 45);
    }
  }

  const afterTile = playerTile();
  if (afterTile.x !== beforeTile.x || afterTile.y !== beforeTile.y) {
    state.steps++;
    const k = key(afterTile.x, afterTile.y);
    if (!state.crumbs.includes(k)) state.crumbs.push(k);
    exploreAround();
  }
  if (p.invuln > 0) p.invuln -= dt;
}

// -------------------------------------------------------------- sentries ----
function updateSentries(dt) {
  const floor = state.floor;
  const pt = playerTile();
  for (const s of state.sentries) {
    const st = { x: Math.floor(s.x / TILE), y: Math.floor(s.y / TILE) };
    const distTiles = Math.hypot(pt.x - st.x, pt.y - st.y);
    const sees = distTiles <= TUNING.sentrySight &&
      lineOfSight(floor, st.x, st.y, pt.x, pt.y);
    s.mode = sees ? 'chase' : 'patrol';

    if (state.animT >= s.repathAt) {
      s.repathAt = state.animT + (sees ? 0.45 : 1.4);
      const blocked = floor.gate.open ? null : new Set([key(floor.gate.x, floor.gate.y)]);
      let goal = null;
      if (sees) goal = pt;
      else if (!s.wanderTarget || (st.x === s.wanderTarget.x && st.y === s.wanderTarget.y)) {
        // patrol a random floor tile near home
        for (let tries = 0; tries < 24 && !goal; tries++) {
          const x = s.home.x + state.rng.int(-6, 6);
          const y = s.home.y + state.rng.int(-6, 6);
          if (x > 0 && y > 0 && x < floor.cols - 1 && y < floor.rows - 1 &&
              floor.grid[y][x] === 0 && !(x === floor.gate.x && y === floor.gate.y)) {
            goal = { x, y };
          }
        }
        s.wanderTarget = goal;
      } else goal = s.wanderTarget;
      if (goal) {
        const path = bfsPath(floor.grid, floor.cols, floor.rows, st, goal, blocked);
        s.path = path ? path.slice(1) : null;
        s.pathI = 0;
      }
    }

    if (s.path && s.pathI < s.path.length) {
      const target = tileCenter(s.path[s.pathI]);
      const dx = target.x - s.x, dy = target.y - s.y;
      const d = Math.hypot(dx, dy);
      const speed = s.mode === 'chase' ? TUNING.sentryChaseSpeed : TUNING.sentrySpeed;
      if (d < 4) s.pathI++;
      else { s.x += (dx / d) * speed * dt; s.y += (dy / d) * speed * dt; }
    }

    // touch: lose a heart, +5s on the clock, knockback, brief invulnerability
    const pd = Math.hypot(state.player.x - s.x, state.player.y - s.y);
    if (pd < 30 && state.player.invuln <= 0 && state.mode === 'playing') {
      state.health--;
      state.touches++;
      state.time += TUNING.touchPenalty;
      state.player.invuln = TUNING.invulnTime;
      const kx = (state.player.x - s.x) / (pd || 1);
      const ky = (state.player.y - s.y) / (pd || 1);
      for (let i = 0; i < 3; i++) movePlayer(kx * 12, ky * 12);
      burst(state.player.x, state.player.y, '#ef6461', 16, 110);
      floater(state.player.x, state.player.y - 34, `-${1} ♥  +${TUNING.touchPenalty}s`, '#c62f3b');
      sound.hurt();
      toast(state.health > 0
        ? `A sentry wisp caught you! -1 heart, +${TUNING.touchPenalty}s on the clock.`
        : 'The wisps snuffed your lantern…');
      if (state.health <= 0) gameOver();
    }
  }
}

// ----------------------------------------------------------------- traps ----
function trapPhase(trap) {
  return ((state.animT + trap.phase) % 3); // 0–1.6 safe, 1.6–2.1 warning, 2.1–2.7 spikes
}

function updateTraps() {
  const t = playerTile();
  for (const trap of state.floor.traps) {
    if (trap.x !== t.x || trap.y !== t.y) continue;
    const phase = trapPhase(trap);
    if (phase >= 2.1 && phase < 2.7 && state.player.invuln <= 0) {
      state.health--;
      state.player.invuln = TUNING.invulnTime;
      burst(state.player.x, state.player.y, '#ef6461', 12, 90);
      floater(state.player.x, state.player.y - 34, '-1 ♥ SPIKES!', '#c62f3b');
      sound.trap();
      toast('Spike trap! Watch the floor plates — they rattle before they bite.');
      if (state.health <= 0) gameOver();
    }
  }
}

// --------------------------------------------------------------- pickups ----
function updatePickups() {
  const floor = state.floor;
  const t = playerTile();
  for (const gem of floor.gems) {
    if (!gem.taken && gem.x === t.x && gem.y === t.y) {
      gem.taken = true;
      state.gemsGot++;
      state.score += TUNING.gemScore;
      const c = tileCenter(gem);
      burst(c.x, c.y, '#ffd94d', 16, 100);
      floater(c.x, c.y - 26, `+${TUNING.gemScore} ◆`, '#b8860b');
      sound.gem();
    }
  }
  const kt = floor.keyTile;
  if (!kt.taken && kt.x === t.x && kt.y === t.y) {
    kt.taken = true;
    state.keysHeld++;
    state.score += TUNING.keyScore;
    const c = tileCenter(kt);
    burst(c.x, c.y, '#f2b705', 20, 110);
    floater(c.x, c.y - 28, `BRASS KEY +${TUNING.keyScore}`, '#b8860b');
    sound.key();
    toast('Brass key! Take it to the locked gate (Space / E to open).');
    announce('Brass key collected. Go to the locked gate and press Space.');
  }
  if (t.x === floor.exit.x && t.y === floor.exit.y) levelComplete();
}

function nearGate() {
  const t = playerTile();
  return Math.abs(t.x - state.floor.gate.x) + Math.abs(t.y - state.floor.gate.y) <= 1;
}

function tryInteract() {
  const floor = state.floor;
  if (floor.gate.open || !nearGate()) return;
  if (state.keysHeld > 0) {
    state.keysHeld--;
    state.keysUsed++;
    floor.gate.open = true;
    state.score += TUNING.gateScore;
    const c = tileCenter(floor.gate);
    burst(c.x, c.y, '#f2c14e', 26, 130);
    floater(c.x, c.y - 30, `GATE OPEN +${TUNING.gateScore}`, '#b8860b');
    sound.gate();
    toast('The brass gate swings open — the EXIT portal is yours!');
    announce('Gate open. Reach the exit portal.');
  } else if (state.animT - state.lockedToastAt > 1.2) {
    state.lockedToastAt = state.animT;
    sound.locked();
    toast('Locked. The brass key is somewhere on this floor — follow the map.');
  }
}

function useHint() {
  const floor = state.floor;
  const t = playerTile();
  const blocked = floor.gate.open ? null : new Set([key(floor.gate.x, floor.gate.y)]);
  let goal = floor.exit;
  let label = 'EXIT';
  if (!floor.gate.open && state.keysHeld === 0 && !floor.keyTile.taken) {
    goal = floor.keyTile; label = 'KEY';
  } else if (!floor.gate.open) {
    goal = floor.gate; label = 'GATE';
  }
  const path = bfsPath(floor.grid, floor.cols, floor.rows, t, goal, blocked);
  if (!path) { toast('No path to show from here.'); return; }
  state.hintPath = path;
  state.hintUntil = state.animT + TUNING.hintTime;
  state.hintsUsed++;
  state.score = Math.max(0, state.score - TUNING.hintCost);
  sound.hint();
  toast(`Hint: the lit trail leads to the ${label} (${path.length - 1} tiles, -${TUNING.hintCost} score).`);
}

// ------------------------------------------------------------ level flow ----
function levelComplete() {
  if (state.mode !== 'playing') return;
  const gemsHere = state.floor.gems.filter((g) => g.taken).length;
  const timeBonus = Math.max(0, 600 - Math.floor(state.levelTime) * 2);
  const gained = TUNING.levelScore + timeBonus;
  state.score += gained;
  state.levelStats.push({
    level: state.levelIndex + 1,
    time: state.levelTime,
    steps: state.steps,
    gems: gemsHere,
    gemsTotal: state.floor.gems.length,
    explored: exploredPct(),
  });
  burst(state.player.x, state.player.y, '#ffd94d', 40, 170);
  if (state.levelIndex >= LEVELS.length - 1) {
    state.mode = 'victory';
    state.medal = medalFor();
    sound.victory();
    announce(`Victory! Escaped in ${formatTime(state.time)} with score ${state.score}.`);
  } else {
    state.mode = 'levelclear';
    sound.levelClear();
    announce(`Floor ${state.levelIndex + 1} clear. Press Enter for the next floor.`);
  }
}

function medalFor() {
  if (state.time <= 360 && state.gemsGot >= 26 && state.touches <= 2) return 'GOLD';
  if (state.time <= 540 && state.gemsGot >= 18) return 'SILVER';
  if (state.time <= 780) return 'BRONZE';
  return 'ESCAPED';
}

function gameOver() {
  state.mode = 'gameover';
  sound.gameOver();
  announce('Game over. Press R to try again.');
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

// ----------------------------------------------------------------- clicks ---
function handleClick(p) {
  sound.ensure();
  if (state.mode === 'title') { newRun(); return; }
  if (state.mode === 'levelclear') { loadLevel(state.levelIndex + 1); state.mode = 'playing'; return; }
  if (state.mode === 'victory' || state.mode === 'gameover') { newRun(); return; }
  if (state.mode === 'paused') { state.mode = 'playing'; return; }
  if (state.mode !== 'playing') return;

  for (const b of BUTTONS) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      sound.ui();
      if (b.id === 'hint') useHint();
      if (b.id === 'crumbs') { state.crumbsOn = !state.crumbsOn; toast(state.crumbsOn ? 'Breadcrumb trail ON.' : 'Breadcrumb trail OFF.'); }
      if (b.id === 'pause') state.mode = 'paused';
      if (b.id === 'mute') toast(sound.toggleMute() ? 'Sound OFF.' : 'Sound ON.');
      return;
    }
  }

  // Click a floor tile: pathfind and walk there (keyboard cancels).
  const view = LAYOUT.view;
  if (p.x >= view.x && p.x <= view.x + view.w && p.y >= view.y && p.y <= view.y + view.h) {
    const tx = Math.floor((p.x - view.x + state.camera.x) / TILE);
    const ty = Math.floor((p.y - view.y + state.camera.y) / TILE);
    const floor = state.floor;
    if (tx === floor.gate.x && ty === floor.gate.y) { tryInteract(); return; }
    if (tx >= 0 && ty >= 0 && tx < floor.cols && ty < floor.rows && floor.grid[ty][tx] === 0) {
      const blocked = floor.gate.open ? null : new Set([key(floor.gate.x, floor.gate.y)]);
      const path = bfsPath(floor.grid, floor.cols, floor.rows, playerTile(), { x: tx, y: ty }, blocked);
      if (path && path.length > 1) {
        state.autoPath = path.slice(1);
        burst((tx + 0.5) * TILE, (ty + 0.5) * TILE, '#2e8b84', 6, 50);
      }
    }
  }
}

// ------------------------------------------------------------------- keys ---
function handleKeys() {
  for (const code of input.drainPressed()) {
    sound.ensure();
    if (code === 'KeyM') { toast(sound.toggleMute() ? 'Sound OFF.' : 'Sound ON.'); continue; }
    if (state.mode === 'title') {
      if (code === 'Enter' || code === 'Space') newRun();
      continue;
    }
    if (state.mode === 'levelclear') {
      if (code === 'Enter' || code === 'Space') {
        loadLevel(state.levelIndex + 1);
        state.mode = 'playing';
        toast(`${LEVELS[state.levelIndex].name} — key, gate, EXIT. Go!`);
      }
      continue;
    }
    if (state.mode === 'victory' || state.mode === 'gameover') {
      if (code === 'KeyR' || code === 'Enter') newRun();
      continue;
    }
    if (code === 'Escape' || code === 'KeyP') {
      state.mode = state.mode === 'paused' ? 'playing' : 'paused';
      continue;
    }
    if (state.mode !== 'playing') continue;
    if (code === 'Space' || code === 'KeyE') tryInteract();
    if (code === 'KeyH') useHint();
    if (code === 'KeyB') { state.crumbsOn = !state.crumbsOn; toast(state.crumbsOn ? 'Breadcrumb trail ON.' : 'Breadcrumb trail OFF.'); }
    if (code === 'Tab') state.showStats = !state.showStats;
    if (code === 'KeyR') newRun();
  }
  for (const p of input.drainClicks()) handleClick(p);
}

// ------------------------------------------------------------------- loop ---
let lastMs = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastMs) / 1000);
  lastMs = nowMs;
  state.animT += dt;
  handleKeys();

  if (state.mode === 'playing' && !state.frozen) {
    state.time += dt;
    state.levelTime += dt;
    updatePlayer(dt);
    updateSentries(dt);
    updateTraps();
    updatePickups();
    updateCamera(dt);
  } else if (state.mode === 'title') {
    // Slow pan across floor 1 behind the title panel.
    const view = LAYOUT.view;
    const maxX = Math.max(0, state.floor.cols * TILE - view.w);
    const maxY = Math.max(0, state.floor.rows * TILE - view.h);
    state.camera.x = maxX * (0.5 + 0.5 * Math.sin(state.animT * 0.11));
    state.camera.y = maxY * (0.5 + 0.5 * Math.cos(state.animT * 0.09));
    if (state.frozen) snapCamera();
  }

  // particles + floaters always drift (even on panels, for life)
  state.particles = state.particles.filter((p) => state.animT - p.born < p.life);
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt;
  }
  state.floaters = state.floaters.filter((f) => state.animT - f.born < 1.5);

  draw(ctx, state, {
    formatTime, exploredPct, playerTile, trapPhase,
    mouse: input.mouse, muted: sound.muted,
  });
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------- boot ---
loadLevel(0);
if (shotName) {
  applyShot(state, shotName, { loadLevel, exploreAround, snapCamera, tileCenter, playerTile, toast });
  state.frozen = true;
}
requestAnimationFrame(frame);

// Test / screenshot hooks (read-only snapshot + the live state for drivers).
window.__lumen = {
  ready: true,
  state,
  snapshot() {
    const t = playerTile();
    return {
      mode: state.mode,
      level: state.levelIndex + 1,
      time: +state.time.toFixed(1),
      steps: state.steps,
      moves: state.moves,
      gems: state.gemsGot,
      keysHeld: state.keysHeld,
      gateOpen: state.floor.gate.open,
      score: state.score,
      health: state.health,
      exploredPct: exploredPct(),
      playerTile: t,
      exitTile: state.floor.exit,
      keyTile: state.floor.keyTile,
      gateTile: state.floor.gate,
    };
  },
};
