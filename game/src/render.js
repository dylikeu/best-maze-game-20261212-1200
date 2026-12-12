// Canvas rendering for Lumen Maze. Bright parchment floors, teal stone walls
// with gold trim, a fog-of-war minimap that fills in as you explore, and big
// HUD numbers that stay readable at thumbnail size. Everything is drawn with
// paths and gradients — no image assets.

import { W, H, TILE, LAYOUT, BUTTONS, PAL, LEVELS, TUNING } from './config.js';
import { key, bfsPath } from './maze.js';
import { tileHash } from './random.js';

const FONT = "'Trebuchet MS', Verdana, sans-serif";
const NUM = "'Courier New', monospace";

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, { bold = true, align = 'left', font = FONT, alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function pill(ctx, cx, cy, str, size, bg, fg, padX = 14) {
  ctx.save();
  ctx.font = `bold ${size}px ${FONT}`;
  const w = ctx.measureText(str).width + padX * 2;
  const h = size + 14;
  rr(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(18,51,50,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
  text(ctx, str, cx, cy + 1, size, fg, { align: 'center' });
  return w;
}

function pillRight(ctx, rightX, cy, str, size, bg, fg, padX = 10) {
  ctx.save();
  ctx.font = `bold ${size}px ${FONT}`;
  const w = ctx.measureText(str).width + padX * 2;
  ctx.restore();
  return pill(ctx, rightX - w / 2, cy, str, size, bg, fg, padX);
}

function heart(ctx, cx, cy, r, filled) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.85);
  ctx.bezierCurveTo(cx - r * 1.5, cy - r * 0.1, cx - r * 0.7, cy - r * 1.15, cx, cy - r * 0.35);
  ctx.bezierCurveTo(cx + r * 0.7, cy - r * 1.15, cx + r * 1.5, cy - r * 0.1, cx, cy + r * 0.85);
  ctx.closePath();
  ctx.fillStyle = filled ? PAL.coral : 'rgba(255,250,240,0.25)';
  ctx.fill();
  ctx.strokeStyle = filled ? '#c62f3b' : 'rgba(255,250,240,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function gemIcon(ctx, cx, cy, r, color = PAL.gold) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.72, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.72, cy);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#9a6b00';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.72, cy);
  ctx.lineTo(cx + r * 0.72, cy);
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function keyIcon(ctx, cx, cy, s, color = PAL.gold) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.16);
  ctx.beginPath();
  ctx.arc(cx - s * 0.42, cy, s * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.1, cy);
  ctx.lineTo(cx + s * 0.62, cy);
  ctx.stroke();
  ctx.fillRect(cx + s * 0.34, cy, s * 0.14, s * 0.34);
  ctx.fillRect(cx + s * 0.56, cy, s * 0.14, s * 0.44);
  ctx.restore();
}

// ------------------------------------------------------------------- HUD ----
function drawTopBar(ctx, state, helpers) {
  ctx.fillStyle = PAL.tealDeep;
  ctx.fillRect(0, 0, W, LAYOUT.topBar.h);
  ctx.fillStyle = PAL.gold;
  ctx.fillRect(0, LAYOUT.topBar.h - 4, W, 4);

  text(ctx, 'LUMEN MAZE', 20, 30, 31, PAL.cream);
  text(ctx, 'The Sunken Observatory', 21, 58, 14, PAL.goldSoft, { bold: false });

  const stat = (x, label, value, color = PAL.cream) => {
    text(ctx, label, x, 20, 12, '#9fd8d2');
    text(ctx, value, x, 50, 30, color, { font: NUM });
  };
  stat(348, 'TIME', helpers.formatTime(state.time), PAL.goldSoft);
  stat(512, 'STEPS', String(state.steps));
  stat(622, 'MOVES', String(state.moves));
  text(ctx, 'GEMS', 724, 20, 12, '#9fd8d2');
  gemIcon(ctx, 736, 50, 12);
  text(ctx, `${state.gemsGot}/${state.gemsTotalRun}`, 754, 50, 28, PAL.cream, { font: NUM });
  text(ctx, 'KEYS', 866, 20, 12, '#9fd8d2');
  keyIcon(ctx, 884, 50, 20, state.keysHeld ? PAL.gold : 'rgba(255,250,240,0.35)');
  text(ctx, String(state.keysHeld), 910, 50, 28, PAL.cream, { font: NUM });
  stat(956, 'SCORE', String(state.score), PAL.goldSoft);

  text(ctx, 'HEALTH', 1044, 20, 12, '#9fd8d2');
  for (let i = 0; i < TUNING.healthMax; i++) {
    heart(ctx, 1056 + i * 24, 50, 11, i < state.health);
  }
  text(ctx, helpers.muted ? 'SOUND OFF' : 'SOUND ON', 1262, 20, 11, '#9fd8d2', { align: 'right' });
  text(ctx, `FLOOR ${state.levelIndex + 1}/3`, 1262, 50, 18, PAL.cream, { align: 'right' });
}

function drawBottomBar(ctx, state) {
  const bar = LAYOUT.bottomBar;
  ctx.fillStyle = PAL.tealDeep;
  ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
  ctx.fillStyle = PAL.gold;
  ctx.fillRect(bar.x, bar.y, bar.w, 3);
  const line = state.mode === 'title'
    ? 'ENTER / click — start      WASD or arrows — move      Shift — sprint      Space / E — open gate      H — hint'
    : 'WASD / arrows move · Shift sprint · Space/E open gate · H hint · B trail · Tab stats · P pause · R restart · M mute · Click a tile to walk there';
  text(ctx, line, W / 2, bar.y + 23, 15, '#d7f0ec', { align: 'center', bold: false });
}

// --------------------------------------------------------------- minimap ----
function drawSidePanel(ctx, state, helpers) {
  const side = LAYOUT.side;
  rr(ctx, side.x, side.y, side.w, side.h, 14);
  ctx.fillStyle = PAL.panel;
  ctx.fill();
  ctx.strokeStyle = PAL.panelEdge;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  text(ctx, 'MAP — fills as you explore', side.x + 16, side.y + 24, 16, PAL.ink);
  pill(ctx, side.x + side.w - 44, side.y + 24, `${helpers.exploredPct()}%`, 15, PAL.tealDeep, PAL.goldSoft, 10);

  drawMinimap(ctx, state, helpers);

  // legend
  const ly = LAYOUT.mapBox.y + LAYOUT.mapBox.h + 22;
  ctx.fillStyle = PAL.coral;
  ctx.beginPath(); ctx.arc(side.x + 24, ly, 6, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'YOU', side.x + 36, ly, 12, PAL.ink);
  gemIcon(ctx, side.x + 92, ly, 7);
  text(ctx, 'GEM', side.x + 104, ly, 12, PAL.ink);
  keyIcon(ctx, side.x + 158, ly, 13, '#b8860b');
  text(ctx, 'KEY', side.x + 172, ly, 12, PAL.ink);
  ctx.fillStyle = PAL.waterDeep;
  ctx.beginPath(); ctx.arc(side.x + 222, ly, 7, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'EXIT', side.x + 234, ly, 12, PAL.ink);

  // objective
  const oy = ly + 20;
  rr(ctx, side.x + 16, oy, side.w - 32, 78, 10);
  ctx.fillStyle = '#e9f4e4';
  ctx.fill();
  ctx.strokeStyle = '#9db98a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const floor = state.floor;
  const pt = helpers.playerTile();
  const blocked = floor.gate.open ? null : new Set([key(floor.gate.x, floor.gate.y)]);
  const toExit = bfsPath(floor.grid, floor.cols, floor.rows, pt, floor.exit, blocked);
  const exitDist = toExit ? toExit.length - 1 : null;
  let objective, sub;
  if (state.mode === 'victory') {
    objective = 'ESCAPED — all 3 floors clear!';
    sub = 'Press R for a new run.';
  } else if (!floor.gate.open && state.keysHeld === 0 && !floor.keyTile.taken) {
    objective = '1 · Find the BRASS KEY';
    sub = '2 · Open the locked gate   3 · Reach EXIT';
  } else if (!floor.gate.open) {
    objective = '2 · Open the LOCKED GATE (Space)';
    sub = '3 · Reach the EXIT portal';
  } else {
    objective = '3 · Reach the EXIT portal!';
    sub = 'The gate is open — run!';
  }
  text(ctx, 'OBJECTIVE', side.x + 28, oy + 16, 11, '#5c7a4a');
  text(ctx, objective, side.x + 28, oy + 38, 16, PAL.ink);
  text(ctx, sub, side.x + 28, oy + 60, 13, PAL.inkSoft, { bold: false });
  if (state.mode !== 'victory') {
    if (exitDist !== null) {
      pillRight(ctx, side.x + side.w - 24, oy + 16, `EXIT ${exitDist} tiles`, 12, PAL.waterDeep, '#ffffff', 8);
    } else {
      pillRight(ctx, side.x + side.w - 24, oy + 16, 'EXIT behind gate', 12, PAL.violet, '#ffffff', 8);
    }
  }

  // bars: health + sprint stamina, with numbers
  const by = oy + 96;
  const bar = (y, label, frac, color, value) => {
    text(ctx, label, side.x + 16, y + 8, 12, PAL.ink);
    rr(ctx, side.x + 92, y, 158, 16, 8);
    ctx.fillStyle = '#e3d3a8';
    ctx.fill();
    if (frac > 0) {
      rr(ctx, side.x + 92, y, Math.max(16, 158 * frac), 16, 8);
      ctx.fillStyle = color;
      ctx.fill();
    }
    text(ctx, value, side.x + side.w - 16, y + 8, 14, PAL.ink, { align: 'right', font: NUM });
  };
  bar(by, 'HEALTH', state.health / TUNING.healthMax, PAL.coral, `${state.health}/${TUNING.healthMax}`);
  bar(by + 26, 'SPRINT', state.stamina / TUNING.staminaMax, PAL.waterDeep, `${Math.round(state.stamina)}`);

  // counted run, in numbers, under the bars
  const gy = by + 62;
  text(ctx, 'RUN — TIMED + COUNTED', side.x + 16, gy, 11, '#5c7a4a');
  const cells = [
    ['TIME', helpers.formatTime(state.time)], ['STEPS', String(state.steps)], ['MOVES', String(state.moves)],
    ['GEMS', `${state.gemsGot}/${state.gemsTotalRun}`], ['SCORE', String(state.score)], ['HINTS', String(state.hintsUsed)],
  ];
  cells.forEach(([label, value], i) => {
    const cxp = side.x + 16 + (i % 3) * 102;
    const cyp = gy + 26 + Math.floor(i / 3) * 42;
    text(ctx, label, cxp, cyp, 11, PAL.inkSoft);
    text(ctx, value, cxp, cyp + 20, 21, PAL.ink, { font: NUM });
  });

  // buttons
  for (const b of BUTTONS) {
    const hover = helpers.mouse.x >= b.x && helpers.mouse.x <= b.x + b.w &&
      helpers.mouse.y >= b.y && helpers.mouse.y <= b.y + b.h;
    const active = (b.id === 'crumbs' && state.crumbsOn) ||
      (b.id === 'mute' && !helpers.muted);
    rr(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fillStyle = hover ? PAL.goldSoft : active ? '#ffe9a8' : PAL.parchment2;
    ctx.fill();
    ctx.strokeStyle = PAL.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 15, PAL.ink, { align: 'center' });
  }
}

function drawMinimap(ctx, state, helpers) {
  const box = LAYOUT.mapBox;
  const floor = state.floor;
  rr(ctx, box.x, box.y, box.w, box.h, 10);
  ctx.fillStyle = '#e7dbc0';
  ctx.fill();
  ctx.strokeStyle = PAL.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  const scale = Math.min((box.w - 16) / floor.cols, (box.h - 16) / floor.rows);
  const ox = box.x + (box.w - floor.cols * scale) / 2;
  const oy = box.y + (box.h - floor.rows * scale) / 2;

  ctx.save();
  rr(ctx, box.x + 2, box.y + 2, box.w - 4, box.h - 4, 9);
  ctx.clip();
  // unexplored: dotted parchment fog
  ctx.fillStyle = 'rgba(160,140,100,0.35)';
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      if (state.explored.has(key(x, y))) continue;
      ctx.beginPath();
      ctx.arc(ox + (x + 0.5) * scale, oy + (y + 0.5) * scale, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // explored tiles
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      if (!state.explored.has(key(x, y))) continue;
      ctx.fillStyle = floor.grid[y][x] === 1 ? PAL.wallFace : '#fff3d6';
      ctx.fillRect(ox + x * scale, oy + y * scale, scale + 0.5, scale + 0.5);
    }
  }
  const dot = (tx, ty, r, color, ring) => {
    ctx.beginPath();
    ctx.arc(ox + (tx + 0.5) * scale, oy + (ty + 0.5) * scale, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = 1.6; ctx.stroke(); }
  };
  for (const gem of floor.gems) {
    if (!gem.taken && state.explored.has(key(gem.x, gem.y))) {
      dot(gem.x, gem.y, 2.6, PAL.gold, '#9a6b00');
    }
  }
  if (!floor.keyTile.taken && state.explored.has(key(floor.keyTile.x, floor.keyTile.y))) {
    dot(floor.keyTile.x, floor.keyTile.y, 4.2, PAL.gold, '#7a5200');
  }
  // gate: always faintly marked once its tile is explored
  if (state.explored.has(key(floor.gate.x, floor.gate.y))) {
    ctx.fillStyle = floor.gate.open ? '#7fb069' : PAL.violet;
    ctx.fillRect(ox + floor.gate.x * scale - 1, oy + floor.gate.y * scale - 1, scale + 2, scale + 2);
  }
  // exit: faint beacon dot always (worth finding), solid once explored
  const exitSeen = state.explored.has(key(floor.exit.x, floor.exit.y));
  const pulse = 3.6 + Math.sin(state.animT * 4) * 1.1;
  dot(floor.exit.x, floor.exit.y, exitSeen ? 5 : pulse, PAL.waterDeep, '#ffffff');
  // player
  const pt = helpers.playerTile();
  dot(pt.x, pt.y, 5, PAL.coral, '#ffffff');
  ctx.restore();
}

// ----------------------------------------------------------------- world ----
function drawWorld(ctx, state, helpers) {
  const view = LAYOUT.view;
  const floor = state.floor;
  const cam = state.camera;

  rr(ctx, view.x - 3, view.y - 3, view.w + 6, view.h + 6, 14);
  ctx.fillStyle = PAL.tealDeep;
  ctx.fill();

  ctx.save();
  rr(ctx, view.x, view.y, view.w, view.h, 12);
  ctx.clip();
  ctx.fillStyle = PAL.parchment2;
  ctx.fillRect(view.x, view.y, view.w, view.h);
  ctx.translate(view.x - cam.x, view.y - cam.y);

  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
  const x1 = Math.min(floor.cols - 1, Math.ceil((cam.x + view.w) / TILE) + 1);
  const y1 = Math.min(floor.rows - 1, Math.ceil((cam.y + view.h) / TILE) + 1);

  // floors first
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (floor.grid[y][x] === 1) continue;
      drawFloorTile(ctx, state, x, y);
    }
  }
  // breadcrumb trail
  if (state.crumbsOn) {
    ctx.fillStyle = 'rgba(46,139,132,0.55)';
    for (const k of state.crumbs) {
      const [x, y] = k.split(',').map(Number);
      if (x < x0 || y < y0 || x > x1 || y > y1) continue;
      ctx.beginPath();
      ctx.arc((x + 0.5) * TILE, (y + 0.5) * TILE, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // hint path
  if (state.hintPath && state.animT < state.hintUntil) {
    const fade = Math.min(1, (state.hintUntil - state.animT) / 0.8);
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.55 * fade * (0.7 + 0.3 * Math.sin(state.animT * 8));
    ctx.strokeStyle = PAL.gold;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    state.hintPath.forEach((t, i) => {
      const cx = (t.x + 0.5) * TILE, cy = (t.y + 0.5) * TILE;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.fillStyle = '#fff3b0';
    for (const t of state.hintPath) {
      ctx.beginPath();
      ctx.arc((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // items under actors
  for (const gem of floor.gems) if (!gem.taken) drawGem(ctx, state, gem);
  if (!floor.keyTile.taken) drawKeyPickup(ctx, state, floor.keyTile);
  drawGate(ctx, state);
  drawExit(ctx, state);
  // walls (after floors so their south face overlaps the tile below)
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (floor.grid[y][x] === 1) drawWallTile(ctx, state, x, y);
    }
  }
  for (const torch of floor.torches) {
    if (torch.x >= x0 && torch.x <= x1 && torch.y >= y0 && torch.y <= y1) drawTorch(ctx, state, torch);
  }
  drawExitBeam(ctx, state);
  drawWorldLabels(ctx, state);
  for (const s of state.sentries) drawSentry(ctx, state, s);
  drawPlayer(ctx, state);

  // particles + floaters
  for (const p of state.particles) {
    const a = 1 - (state.animT - p.born) / p.life;
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const f of state.floaters) {
    const age = state.animT - f.born;
    text(ctx, f.text, f.x, f.y - age * 34, 17, f.color,
      { align: 'center', alpha: Math.max(0, 1 - age / 1.5) });
  }

  ctx.restore();

  drawCompass(ctx, state, helpers);
  if (state.toast && state.animT < state.toast.until && state.mode === 'playing') {
    pill(ctx, view.x + view.w / 2, view.y + view.h - 34, state.toast.text, 16, 'rgba(13,59,62,0.92)', PAL.cream, 18);
  }
  // level name tag, top-left of the viewport
  pill(ctx, view.x + 150, view.y + 26, LEVELS[state.levelIndex].name, 14, 'rgba(255,246,223,0.94)', PAL.ink, 14);
}

function drawFloorTile(ctx, state, x, y) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = (x + y) % 2 === 0 ? PAL.floorA : PAL.floorB;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = PAL.grout;
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  const h = tileHash(x, y, 7);
  if (h < 0.07) { // carved star rune
    ctx.save();
    ctx.strokeStyle = 'rgba(160,120,50,0.4)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(px + TILE / 2, py + TILE / 2, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2, py + 9);
    ctx.lineTo(px + TILE / 2, py + TILE - 9);
    ctx.moveTo(px + 9, py + TILE / 2);
    ctx.lineTo(px + TILE - 9, py + TILE / 2);
    ctx.stroke();
    ctx.restore();
  }
  if (state.floor.floods.has(key(x, y))) {
    const wave = Math.sin(state.animT * 2.4 + x * 1.3 + y) * 2;
    rr(ctx, px + 3, py + 5 + wave * 0.4, TILE - 6, TILE - 10, 9);
    ctx.fillStyle = 'rgba(87,184,201,0.75)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(47,143,168,0.8)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 18 + wave);
    ctx.quadraticCurveTo(px + 22, py + 13 + wave, px + 34, py + 18 + wave);
    ctx.stroke();
  }
  const trap = state.floor.traps.find((t) => t.x === x && t.y === y);
  if (trap) {
    const phase = ((state.animT + trap.phase) % 3);
    const shake = phase >= 1.6 && phase < 2.1 ? Math.sin(state.animT * 60) * 1.2 : 0;
    rr(ctx, px + 5 + shake, py + 5, TILE - 10, TILE - 10, 6);
    ctx.fillStyle = phase >= 1.6 && phase < 2.1 ? '#e8b4a0' : '#d8c9a3';
    ctx.fill();
    ctx.strokeStyle = '#a08b5a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#6b5a35';
    for (const [hx, hy] of [[14, 14], [30, 14], [22, 22], [14, 30], [30, 30]]) {
      ctx.beginPath();
      ctx.arc(px + hx + shake, py + hy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (phase >= 2.1 && phase < 2.7) {
      ctx.fillStyle = '#8d99ae';
      ctx.strokeStyle = '#5c677d';
      for (const [hx, hy] of [[14, 14], [30, 14], [22, 22], [14, 30], [30, 30]]) {
        ctx.beginPath();
        ctx.moveTo(px + hx - 4, py + hy + 5);
        ctx.lineTo(px + hx, py + hy - 9);
        ctx.lineTo(px + hx + 4, py + hy + 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }
}

function drawWallTile(ctx, state, x, y) {
  const px = x * TILE, py = y * TILE;
  const belowFloor = y + 1 < state.floor.rows && state.floor.grid[y + 1][x] === 0;
  ctx.fillStyle = PAL.wallDark;
  ctx.fillRect(px, py, TILE, TILE);
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, '#37a198');
  grad.addColorStop(0.55, PAL.wallTop);
  grad.addColorStop(1, PAL.wallFace);
  rr(ctx, px + 1.5, py + 1.5, TILE - 3, TILE - 3, 6);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,50,48,0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // stone courses
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(px + 5, py + 15);
  ctx.lineTo(px + TILE - 5, py + 15);
  ctx.moveTo(px + 5, py + 29);
  ctx.lineTo(px + TILE - 5, py + 29);
  ctx.stroke();
  if (tileHash(x, y, 3) < 0.3) { // gold rivet
    ctx.fillStyle = PAL.wallTrim;
    ctx.beginPath();
    ctx.arc(px + TILE / 2, py + TILE / 2, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (belowFloor) { // gold trim where wall meets floor
    ctx.fillStyle = PAL.wallTrim;
    ctx.fillRect(px + 2, py + TILE - 5, TILE - 4, 3);
  }
}

function drawTorch(ctx, state, torch) {
  const cx = (torch.x + 0.5) * TILE;
  const cy = (torch.y + 0.5) * TILE;
  const flick = Math.sin(state.animT * 9 + torch.phase) * 1.6;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 46);
  glow.addColorStop(0, 'rgba(255,190,60,0.4)');
  glow.addColorStop(1, 'rgba(255,190,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(cx - 2.5, cy + 2, 5, 12);
  ctx.fillStyle = '#ff9f1c';
  ctx.beginPath();
  ctx.ellipse(cx + flick * 0.4, cy - 4, 6, 10 + flick, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe66d';
  ctx.beginPath();
  ctx.ellipse(cx + flick * 0.4, cy - 2, 3.2, 6 + flick * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawGem(ctx, state, gem) {
  const cx = (gem.x + 0.5) * TILE;
  const cy = (gem.y + 0.5) * TILE + Math.sin(state.animT * 3 + gem.phase) * 3;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26);
  glow.addColorStop(0, 'rgba(255,210,60,0.55)');
  glow.addColorStop(1, 'rgba(255,210,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.fill();
  gemIcon(ctx, cx, cy, 12);
}

function drawKeyPickup(ctx, state, kt) {
  const cx = (kt.x + 0.5) * TILE;
  const cy = (kt.y + 0.5) * TILE + Math.sin(state.animT * 3.2) * 3;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34);
  glow.addColorStop(0, 'rgba(255,190,40,0.65)');
  glow.addColorStop(1, 'rgba(255,190,40,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.5);
  keyIcon(ctx, 0, 0, 30, PAL.gold);
  ctx.restore();
}

function drawGate(ctx, state) {
  const gate = state.floor.gate;
  const px = gate.x * TILE, py = gate.y * TILE;
  const cx = px + TILE / 2, cy = py + TILE / 2;
  ctx.fillStyle = '#e9dcc0';
  ctx.fillRect(px, py, TILE, TILE);
  if (gate.open) {
    ctx.fillStyle = 'rgba(127,176,105,0.35)';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#8a6d3b';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 5 + i * 10, py + 2, 4, 12);
    return;
  }
  // brass bars
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, '#c98f2d');
  grad.addColorStop(1, '#8a5a14');
  ctx.fillStyle = grad;
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + i * 10, py + 2, 5.5, TILE - 4);
  ctx.fillRect(px + 2, py + 8, TILE - 4, 5);
  ctx.fillRect(px + 2, py + TILE - 13, TILE - 4, 5);
  // lock
  ctx.fillStyle = PAL.violet;
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4a3566';
  ctx.lineWidth = 2;
  ctx.stroke();
  keyIcon(ctx, cx, cy, 13, '#ffffff');
}

function drawExit(ctx, state) {
  const exit = state.floor.exit;
  const cx = (exit.x + 0.5) * TILE;
  const cy = (exit.y + 0.5) * TILE;
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 58);
  glow.addColorStop(0, 'rgba(140,230,255,0.8)');
  glow.addColorStop(1, 'rgba(140,230,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PAL.gold;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 17, 21, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#bdf0ff';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 13.5, 17.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PAL.waterDeep;
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) {
    const a = state.animT * 2.6 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 5 + i * 3.4, a, a + 1.9);
    ctx.stroke();
  }
}

// Beacon column + name tags, drawn after the walls so nothing covers them.
function drawExitBeam(ctx, state) {
  const exit = state.floor.exit;
  const cx = (exit.x + 0.5) * TILE;
  const cy = (exit.y + 0.5) * TILE;
  const pulse = 0.5 + 0.5 * Math.sin(state.animT * 3.4);
  const beam = ctx.createLinearGradient(cx, cy - 200, cx, cy);
  beam.addColorStop(0, 'rgba(120,225,255,0)');
  beam.addColorStop(1, `rgba(120,225,255,${0.30 + pulse * 0.18})`);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - 9, cy);
  ctx.lineTo(cx - 24, cy - 200);
  ctx.lineTo(cx + 24, cy - 200);
  ctx.lineTo(cx + 9, cy);
  ctx.closePath();
  ctx.fill();
}

function drawWorldLabels(ctx, state) {
  const floor = state.floor;
  const exit = floor.exit;
  pill(ctx, (exit.x + 0.5) * TILE, (exit.y + 0.5) * TILE - 42, 'EXIT', 15, PAL.waterDeep, '#ffffff', 12);
  const gate = floor.gate;
  if (gate.open) {
    pill(ctx, (gate.x + 0.5) * TILE, gate.y * TILE - 14, 'GATE OPEN', 11, '#3d6b35', '#ffffff', 8);
  } else {
    pill(ctx, (gate.x + 0.5) * TILE, gate.y * TILE - 14, 'LOCKED GATE', 11, PAL.violet, '#ffffff', 8);
  }
  if (!floor.keyTile.taken) {
    pill(ctx, (floor.keyTile.x + 0.5) * TILE, (floor.keyTile.y + 0.5) * TILE - 34,
      'BRASS KEY', 12, PAL.tealDeep, PAL.goldSoft, 9);
  }
}

function drawSentry(ctx, state, s) {
  const bob = Math.sin(state.animT * 4 + s.phase) * 3;
  const cx = s.x, cy = s.y + bob;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 40);
  glow.addColorStop(0, s.mode === 'chase' ? 'rgba(239,100,97,0.55)' : 'rgba(150,110,220,0.45)');
  glow.addColorStop(1, 'rgba(150,110,220,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 40, 0, Math.PI * 2);
  ctx.fill();
  // wispy body
  ctx.fillStyle = s.mode === 'chase' ? '#b83a5e' : PAL.violet;
  ctx.beginPath();
  ctx.arc(cx, cy - 4, 14, Math.PI, 0);
  for (let i = 0; i <= 4; i++) {
    const wx = cx + 14 - i * 7;
    const wy = cy + 12 + Math.sin(state.animT * 7 + s.phase + i * 1.4) * 3.5;
    ctx.lineTo(wx, wy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(50,30,80,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // eyes track the keeper
  const dx = state.player.x - cx, dy = state.player.y - cy;
  const d = Math.hypot(dx, dy) || 1;
  const ex = (dx / d) * 3, ey = (dy / d) * 2;
  for (const off of [-5.5, 5.5]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + off + ex, cy - 5 + ey, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241536';
    ctx.beginPath();
    ctx.arc(cx + off + ex * 1.7, cy - 5 + ey * 1.7, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (s.mode === 'chase') {
    pill(ctx, cx, cy - 30, '!', 15, PAL.coral, '#ffffff', 8);
  }
}

function drawPlayer(ctx, state) {
  const p = state.player;
  if (p.invuln > 0 && Math.floor(state.animT * 12) % 2 === 0 && state.mode === 'playing') {
    ctx.save();
    ctx.globalAlpha = 0.45;
    drawKeeper(ctx, state);
    ctx.restore();
    return;
  }
  drawKeeper(ctx, state);
}

function drawKeeper(ctx, state) {
  const p = state.player;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3 : Math.sin(state.animT * 2.2) * 1.2;
  const cx = p.x, cy = p.y - bob;
  // lantern glow
  const lx = cx + p.faceX * 17, ly = cy + 4 + p.faceY * 10;
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 74);
  glow.addColorStop(0, 'rgba(255,205,70,0.55)');
  glow.addColorStop(1, 'rgba(255,205,70,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lx, ly, 74, 0, Math.PI * 2);
  ctx.fill();
  // shadow
  ctx.fillStyle = 'rgba(60,45,20,0.3)';
  ctx.beginPath();
  ctx.ellipse(cx, p.y + 15, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // cloak
  ctx.fillStyle = '#c62f3b';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 16);
  ctx.quadraticCurveTo(cx + 15, cy - 2, cx + 13, cy + 15);
  ctx.quadraticCurveTo(cx, cy + 19, cx - 13, cy + 15);
  ctx.quadraticCurveTo(cx - 15, cy - 2, cx, cy - 16);
  ctx.fill();
  ctx.strokeStyle = '#8e1f2a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = PAL.gold;
  ctx.fillRect(cx - 13, cy + 11, 26, 4);
  // face + hood
  ctx.fillStyle = '#ffd9b3';
  ctx.beginPath();
  ctx.arc(cx, cy - 9, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8e1f2a';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(cx, cy - 10, 9.5, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  const ex = p.faceX * 2.4, ey = p.faceY * 1.6;
  ctx.fillStyle = '#33241a';
  for (const off of [-3.4, 3.4]) {
    ctx.beginPath();
    ctx.arc(cx + off + ex, cy - 9 + ey, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // lantern
  ctx.strokeStyle = '#6b4a2b';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx + p.faceX * 8, cy + 2);
  ctx.lineTo(lx, ly - 7);
  ctx.stroke();
  rr(ctx, lx - 6, ly - 7, 12, 15, 3);
  ctx.fillStyle = '#8a5a14';
  ctx.fill();
  ctx.fillStyle = '#ffe66d';
  ctx.beginPath();
  ctx.arc(lx, ly + 0.5, 4.2, 0, Math.PI * 2);
  ctx.fill();
  pill(ctx, cx, cy - 34, 'YOU', 11, PAL.coral, '#ffffff', 8);
}

// Compass arrow pinned to the viewport edge, pointing at the exit.
function drawCompass(ctx, state, helpers) {
  if (state.mode === 'title') return;
  const view = LAYOUT.view;
  const exit = state.floor.exit;
  const ex = view.x + (exit.x + 0.5) * TILE - state.camera.x;
  const ey = view.y + (exit.y + 0.5) * TILE - state.camera.y;
  if (ex > view.x + 30 && ex < view.x + view.w - 30 && ey > view.y + 40 && ey < view.y + view.h - 30) return;
  const cx = view.x + view.w / 2, cy = view.y + view.h / 2;
  const ang = Math.atan2(ey - cy, ex - cx);
  const px = Math.min(view.x + view.w - 52, Math.max(view.x + 52, cx + Math.cos(ang) * view.w));
  const py = Math.min(view.y + view.h - 52, Math.max(view.y + 58, cy + Math.sin(ang) * view.h));
  const pt = helpers.playerTile();
  const dist = Math.abs(exit.x - pt.x) + Math.abs(exit.y - pt.y);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(ang);
  ctx.fillStyle = PAL.waterDeep;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-8, -11);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-8, 11);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  pill(ctx, px, py + 26, `EXIT ${dist}`, 12, PAL.waterDeep, '#ffffff', 8);
}

// ---------------------------------------------------------------- panels ----
function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.shadowColor = 'rgba(10,40,40,0.45)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  rr(ctx, x, y, w, h, 18);
  ctx.fillStyle = PAL.panel;
  ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, 18);
  ctx.strokeStyle = PAL.panelEdge;
  ctx.lineWidth = 3;
  ctx.stroke();
  rr(ctx, x + 9, y + 9, w - 18, h - 18, 13);
  ctx.strokeStyle = 'rgba(201,162,75,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function statRow(ctx, x, y, w, label, value, color = PAL.ink) {
  text(ctx, label, x, y, 16, PAL.inkSoft, { bold: false });
  text(ctx, value, x + w, y, 19, color, { align: 'right', font: NUM });
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(13,59,62,0.42)';
  ctx.fillRect(0, LAYOUT.topBar.h, W, H - LAYOUT.topBar.h - LAYOUT.bottomBar.h);
  const x = 150, y = 128, w = 590, h = 596;
  panel(ctx, x, y, w, h);
  const cx = x + w / 2;
  gemIcon(ctx, cx, y + 52, 17);
  text(ctx, 'LUMEN MAZE', cx, y + 102, 54, PAL.ink, { align: 'center' });
  text(ctx, '— The Sunken Observatory —', cx, y + 140, 20, '#b8860b', { align: 'center' });
  text(ctx, 'Three flooded floors. One brass key, one locked gate,', cx, y + 178, 17, PAL.inkSoft, { align: 'center', bold: false });
  text(ctx, 'and a glowing EXIT portal on every floor.', cx, y + 202, 17, PAL.inkSoft, { align: 'center', bold: false });

  const rows = [
    ['◆', 'Collect SUN-GEMS', '+150 score each — 36 in the run'],
    ['⚿', 'Find the BRASS KEY', 'opens the violet LOCKED GATE'],
    ['◎', 'Reach the EXIT portal', 'follow the beacon + compass arrow'],
    ['!', 'Dodge SENTRY WISPS', 'a touch costs 1 heart and +5 seconds'],
    ['≈', 'Flood water slows you', 'spike plates rattle before they bite'],
    ['▦', 'Your MAP fills as you explore', 'watch it grow on the right →'],
  ];
  rows.forEach(([icon, title, sub], i) => {
    const ry = y + 244 + i * 44;
    ctx.fillStyle = PAL.tealDeep;
    ctx.beginPath();
    ctx.arc(x + 62, ry, 15, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, icon, x + 62, ry + 1, 16, PAL.goldSoft, { align: 'center' });
    text(ctx, title, x + 92, ry - 8, 17, PAL.ink);
    text(ctx, sub, x + 92, ry + 13, 14, PAL.inkSoft, { bold: false });
  });

  const pulse = 0.5 + 0.5 * Math.sin(state.animT * 3.6);
  pill(ctx, cx, y + h - 52, '▶  PRESS ENTER OR CLICK TO START', 19,
    pulse > 0.5 ? PAL.coral : '#d94f4c', '#ffffff', 22);
  text(ctx, 'Timed + counted: clock, steps, moves, gems, score — every run is measured.',
    cx, y + h - 92, 14, PAL.inkSoft, { align: 'center', bold: false });
}

function drawLevelClear(ctx, state, helpers) {
  ctx.fillStyle = 'rgba(13,59,62,0.45)';
  ctx.fillRect(0, LAYOUT.topBar.h, W, H - LAYOUT.topBar.h - LAYOUT.bottomBar.h);
  const last = state.levelStats[state.levelStats.length - 1];
  const x = 360, y = 196, w = 560, h = 408;
  panel(ctx, x, y, w, h);
  const cx = x + w / 2;
  text(ctx, `FLOOR ${last.level} CLEAR!`, cx, y + 58, 40, PAL.ink, { align: 'center' });
  text(ctx, LEVELS[last.level - 1].name, cx, y + 96, 16, '#b8860b', { align: 'center' });
  const rx = x + 70, rw = w - 140;
  statRow(ctx, rx, y + 148, rw, 'Floor time', helpers.formatTime(last.time));
  statRow(ctx, rx, y + 186, rw, 'Total time', helpers.formatTime(state.time), '#b8860b');
  statRow(ctx, rx, y + 224, rw, 'Steps so far', String(state.steps));
  statRow(ctx, rx, y + 262, rw, 'Sun-gems', `${state.gemsGot}/${state.gemsTotalRun}`);
  statRow(ctx, rx, y + 300, rw, 'Map explored', `${last.explored}%`);
  statRow(ctx, rx, y + 338, rw, 'Score', String(state.score), '#b8860b');
  pill(ctx, cx, y + h - 36, `ENTER — ${LEVELS[last.level].name.split('·')[1].trim()} →`, 17, PAL.coral, '#ffffff', 18);
}

function drawVictory(ctx, state, helpers) {
  ctx.fillStyle = 'rgba(13,59,62,0.45)';
  ctx.fillRect(0, LAYOUT.topBar.h, W, H - LAYOUT.topBar.h - LAYOUT.bottomBar.h);
  const x = 330, y = 104, w = 620, h = 596;
  panel(ctx, x, y, w, h);
  const cx = x + w / 2;
  text(ctx, 'YOU ESCAPED!', cx, y + 54, 46, PAL.ink, { align: 'center' });
  text(ctx, 'The lantern-keeper climbs out of the Sunken Observatory.', cx, y + 92, 16, PAL.inkSoft, { align: 'center', bold: false });
  // medal
  const medalColor = { GOLD: '#f2b705', SILVER: '#9fb3c8', BRONZE: '#cd7f32', ESCAPED: '#7fb069' }[state.medal] || '#f2b705';
  ctx.fillStyle = PAL.coral;
  ctx.beginPath();
  ctx.moveTo(cx - 26, y + 108);
  ctx.lineTo(cx - 8, y + 108);
  ctx.lineTo(cx - 14, y + 150);
  ctx.lineTo(cx - 34, y + 150);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 26, y + 108);
  ctx.lineTo(cx + 8, y + 108);
  ctx.lineTo(cx + 14, y + 150);
  ctx.lineTo(cx + 34, y + 150);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = medalColor;
  ctx.beginPath();
  ctx.arc(cx, y + 168, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9a6b00';
  ctx.lineWidth = 3;
  ctx.stroke();
  gemIcon(ctx, cx, y + 168, 15, '#fff3b0');
  text(ctx, `${state.medal} MEDAL`, cx, y + 224, 22, '#b8860b', { align: 'center' });

  const rx = x + 76, rw = w - 152;
  let ry = y + 254;
  statRow(ctx, rx, ry, rw, 'Total time', helpers.formatTime(state.time), '#b8860b'); ry += 32;
  statRow(ctx, rx, ry, rw, 'Steps / moves', `${state.steps} / ${state.moves}`); ry += 32;
  statRow(ctx, rx, ry, rw, 'Sun-gems collected', `${state.gemsGot}/${state.gemsTotalRun}`); ry += 32;
  statRow(ctx, rx, ry, rw, 'Gates opened', `${state.keysUsed}/3`); ry += 32;
  statRow(ctx, rx, ry, rw, 'Hints used · wisp touches', `${state.hintsUsed} · ${state.touches}`); ry += 32;
  statRow(ctx, rx, ry, rw, 'FINAL SCORE', String(state.score), '#b8860b'); ry += 40;
  for (const s of state.levelStats) {
    text(ctx, `Floor ${s.level}:  ${helpers.formatTime(s.time)}   ·   gems ${s.gems}/${s.gemsTotal}   ·   map ${s.explored}%`,
      cx, ry, 15, PAL.inkSoft, { align: 'center', bold: false });
    ry += 25;
  }
  pill(ctx, cx, y + h - 36, 'R / ENTER — NEW RUN', 17, PAL.coral, '#ffffff', 18);
}

function drawGameOver(ctx, state, helpers) {
  ctx.fillStyle = 'rgba(60,20,30,0.5)';
  ctx.fillRect(0, LAYOUT.topBar.h, W, H - LAYOUT.topBar.h - LAYOUT.bottomBar.h);
  const x = 360, y = 216, w = 560, h = 368;
  panel(ctx, x, y, w, h);
  const cx = x + w / 2;
  text(ctx, 'LANTERN SNUFFED', cx, y + 62, 40, '#8e1f2a', { align: 'center' });
  text(ctx, 'The sentry wisps got the keeper this time.', cx, y + 102, 16, PAL.inkSoft, { align: 'center', bold: false });
  const rx = x + 70, rw = w - 140;
  statRow(ctx, rx, y + 156, rw, 'Survived to', `Floor ${state.levelIndex + 1}/3`);
  statRow(ctx, rx, y + 194, rw, 'Time', helpers.formatTime(state.time));
  statRow(ctx, rx, y + 232, rw, 'Steps', String(state.steps));
  statRow(ctx, rx, y + 270, rw, 'Sun-gems', `${state.gemsGot}/${state.gemsTotalRun}`);
  statRow(ctx, rx, y + 308, rw, 'Score', String(state.score), '#b8860b');
  pill(ctx, cx, y + h - 36, 'R / ENTER — TRY AGAIN', 17, PAL.coral, '#ffffff', 18);
}

function drawPaused(ctx, state) {
  ctx.fillStyle = 'rgba(13,59,62,0.5)';
  ctx.fillRect(0, LAYOUT.topBar.h, W, H - LAYOUT.topBar.h - LAYOUT.bottomBar.h);
  const x = 440, y = 268, w = 400, h = 264;
  panel(ctx, x, y, w, h);
  const cx = x + w / 2;
  text(ctx, 'PAUSED', cx, y + 56, 38, PAL.ink, { align: 'center' });
  text(ctx, 'The clock is stopped. The water waits.', cx, y + 96, 15, PAL.inkSoft, { align: 'center', bold: false });
  pill(ctx, cx, y + 152, 'P / ESC / CLICK — RESUME', 16, PAL.tealDeep, PAL.cream, 16);
  text(ctx, 'R — restart the run      M — mute', cx, y + 206, 15, PAL.inkSoft, { align: 'center', bold: false });
}

function drawStatsOverlay(ctx, state, helpers) {
  const view = LAYOUT.view;
  const x = view.x + 18, y = view.y + 52, w = 300, h = 316;
  panel(ctx, x, y, w, h);
  text(ctx, 'RUN STATS  (Tab)', x + 22, y + 32, 17, PAL.ink);
  const rx = x + 22, rw = w - 44;
  let ry = y + 70;
  const rows = [
    ['Time', helpers.formatTime(state.time)],
    ['Floor time', helpers.formatTime(state.levelTime)],
    ['Steps', String(state.steps)],
    ['Moves', String(state.moves)],
    ['Sun-gems', `${state.gemsGot}/${state.gemsTotalRun}`],
    ['Keys held / used', `${state.keysHeld} / ${state.keysUsed}`],
    ['Hints used', String(state.hintsUsed)],
    ['Wisp touches', String(state.touches)],
    ['Map explored', `${helpers.exploredPct()}%`],
    ['Score', String(state.score)],
  ];
  for (const [label, value] of rows) {
    statRow(ctx, rx, ry, rw, label, value);
    ry += 26;
  }
}

// -------------------------------------------------------------------- main --
export function draw(ctx, state, helpers) {
  ctx.fillStyle = '#0d3b3e';
  ctx.fillRect(0, 0, W, H);
  drawWorld(ctx, state, helpers);
  drawSidePanel(ctx, state, helpers);
  drawTopBar(ctx, state, helpers);
  drawBottomBar(ctx, state);
  if (state.showStats && state.mode === 'playing') drawStatsOverlay(ctx, state, helpers);
  if (state.mode === 'title') drawTitle(ctx, state);
  if (state.mode === 'levelclear') drawLevelClear(ctx, state, helpers);
  if (state.mode === 'victory') drawVictory(ctx, state, helpers);
  if (state.mode === 'gameover') drawGameOver(ctx, state, helpers);
  if (state.mode === 'paused') drawPaused(ctx, state);
}
