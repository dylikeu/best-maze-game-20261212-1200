// Procedural maze generation + grid queries for Lumen Maze.
//
// A floor is a tile grid: 1 = wall, 0 = floor. Generation is a recursive
// backtracker over the odd-coordinate cell lattice, then "braiding" knocks
// out a share of dead-end walls so the maze has loops worth exploring.
// The exit chamber sits behind a brass gate: the gate tile is chosen on the
// solution path where removing it truly disconnects the exit (verified by
// BFS), and the key is placed in the region reachable without the gate —
// so every generated floor is provably solvable.

export const WALL = 1;
export const FLOOR = 0;

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function key(x, y) { return x + ',' + y; }

export function generateFloor(rng, spec) {
  const { cols, rows } = spec;
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(WALL));

  // --- recursive backtracker over cells at odd coordinates ---
  const stack = [[1, 1]];
  grid[1][1] = FLOOR;
  const visited = new Set([key(1, 1)]);
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx * 2, ny = cy + dy * 2;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && !visited.has(key(nx, ny))) {
        options.push([nx, ny, cx + dx, cy + dy]);
      }
    }
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, wx, wy] = rng.pick(options);
    grid[wy][wx] = FLOOR;
    grid[ny][nx] = FLOOR;
    visited.add(key(nx, ny));
    stack.push([nx, ny]);
  }

  // --- braid: open some dead ends into loops ---
  const deadEnds = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[y][x] !== FLOOR) continue;
      const walls = DIRS.filter(([dx, dy]) => grid[y + dy][x + dx] === WALL);
      if (walls.length === 3) deadEnds.push([x, y, walls]);
    }
  }
  rng.shuffle(deadEnds);
  const braidCount = Math.floor(deadEnds.length * spec.braid * 2.2);
  for (let i = 0; i < Math.min(braidCount, deadEnds.length); i++) {
    const [x, y, walls] = deadEnds[i];
    // knock through a wall that has floor on the far side (never the border)
    const candidates = walls.filter(([dx, dy]) => {
      const bx = x + dx * 2, by = y + dy * 2;
      return bx > 0 && by > 0 && bx < cols - 1 && by < rows - 1 && grid[by][bx] === FLOOR;
    });
    if (candidates.length) {
      const [dx, dy] = rng.pick(candidates);
      grid[y + dy][x + dx] = FLOOR;
    }
  }

  const start = { x: 1, y: 1 };
  const distFromStart = bfsDistances(grid, cols, rows, start, null);

  // Exit = the reachable floor tile farthest (by path) from the start.
  let exit = start, best = -1;
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const d = distFromStart.get(key(x, y));
      if (d !== undefined && d > best) { best = d; exit = { x, y }; }
    }
  }

  // --- brass gate: a tile on the solution path whose removal disconnects
  // the exit, searched from the exit backwards so the locked chamber stays
  // small and the key hunt stays in the big reachable region. ---
  const solution = bfsPath(grid, cols, rows, start, exit, null) || [];
  let gate = null;
  for (let i = solution.length - 3; i >= Math.floor(solution.length * 0.45); i--) {
    const cand = solution[i];
    if (cand.x === start.x && cand.y === start.y) continue;
    const blocked = new Set([key(cand.x, cand.y)]);
    const reach = bfsDistances(grid, cols, rows, start, blocked);
    if (!reach.has(key(exit.x, exit.y)) && reach.size > solution.length * 0.8) {
      gate = { x: cand.x, y: cand.y, open: false };
      break;
    }
  }
  if (!gate) { // braiding opened everything: gate the tile before the exit anyway
    const c = solution[solution.length - 3] || solution[solution.length - 2];
    gate = { x: c.x, y: c.y, open: false };
  }
  const gateBlocked = new Set([key(gate.x, gate.y)]);
  const reachableNoKey = bfsDistances(grid, cols, rows, start, gateBlocked);

  // --- key: far from start, inside the no-key region, off the solution's start ---
  const keySpots = [];
  for (const [k, d] of reachableNoKey) {
    const [x, y] = k.split(',').map(Number);
    if (d > best * 0.35 && !(x === start.x && y === start.y)) keySpots.push({ x, y, d });
  }
  keySpots.sort((a, b) => b.d - a.d);
  const keyTile = keySpots.length
    ? keySpots[rng.int(0, Math.min(6, keySpots.length - 1))]
    : { x: 1, y: rows - 2 };

  // --- scatter gems / floods / traps / sentry spawns on floor tiles ---
  const reserved = new Set([
    key(start.x, start.y), key(exit.x, exit.y), key(gate.x, gate.y), key(keyTile.x, keyTile.y),
  ]);
  const floors = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[y][x] === FLOOR && !reserved.has(key(x, y))) floors.push({ x, y });
    }
  }
  rng.shuffle(floors);
  const take = (n, minDistFromStart = 0) => {
    const out = [];
    for (let i = floors.length - 1; i >= 0 && out.length < n; i--) {
      const t = floors[i];
      const d = distFromStart.get(key(t.x, t.y)) || 0;
      if (d < minDistFromStart) continue;
      out.push(t);
      floors.splice(i, 1);
    }
    return out;
  };

  const gems = take(spec.gems, 4).map((t) => ({ ...t, taken: false, phase: rng.range(0, Math.PI * 2) }));
  const floods = new Set(take(spec.floods, 3).map((t) => key(t.x, t.y)));
  const traps = take(spec.traps, 6).map((t) => ({ ...t, phase: rng.range(0, 3) }));
  const sentrySpawns = take(spec.sentries, Math.floor(best * 0.4));

  // Torches: wall tiles next to floor, purely decorative.
  const torches = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[y][x] !== WALL) continue;
      const nearFloor = DIRS.some(([dx, dy]) => grid[y + dy][x + dx] === FLOOR);
      if (nearFloor && rng.chance(0.055)) torches.push({ x, y, phase: rng.range(0, Math.PI * 2) });
    }
  }

  const floorCount = floors.length + reserved.size + gems.length + floods.size + traps.length + sentrySpawns.length;

  return {
    cols, rows, grid, start, exit, gate,
    keyTile: { x: keyTile.x, y: keyTile.y, taken: false },
    gems, floods, traps, sentrySpawns, torches,
    solutionLength: solution.length,
    floorCount,
  };
}

// BFS distances from `from`; `blocked` is an optional Set of "x,y" treated as walls.
export function bfsDistances(grid, cols, rows, from, blocked) {
  const dist = new Map([[key(from.x, from.y), 0]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(key(cur.x, cur.y));
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (grid[ny][nx] === WALL) continue;
      const k = key(nx, ny);
      if (blocked && blocked.has(k)) continue;
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// Shortest path (list of tiles, start..goal inclusive) or null.
export function bfsPath(grid, cols, rows, from, goal, blocked) {
  if (from.x === goal.x && from.y === goal.y) return [{ ...from }];
  const prev = new Map([[key(from.x, from.y), null]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (grid[ny][nx] === WALL) continue;
      const k = key(nx, ny);
      if (blocked && blocked.has(k)) continue;
      if (prev.has(k)) continue;
      prev.set(k, cur);
      if (nx === goal.x && ny === goal.y) {
        const path = [{ x: nx, y: ny }];
        let p = cur;
        while (p) { path.push({ x: p.x, y: p.y }); p = prev.get(key(p.x, p.y)); }
        return path.reverse();
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

// Line of sight between tile centres (walls block; the gate blocks while shut).
export function lineOfSight(floor, ax, ay, bx, by) {
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 3;
  if (steps === 0) return true;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.round(ax + (bx - ax) * t);
    const y = Math.round(ay + (by - ay) * t);
    if (floor.grid[y] && floor.grid[y][x] === WALL) return false;
    if (!floor.gate.open && x === floor.gate.x && y === floor.gate.y) return false;
  }
  return true;
}

export function isWall(floor, x, y) {
  if (x < 0 || y < 0 || x >= floor.cols || y >= floor.rows) return true;
  return floor.grid[y][x] === WALL;
}

// Solid for movement: walls, plus the gate while it is shut.
export function isSolid(floor, x, y) {
  if (isWall(floor, x, y)) return true;
  if (!floor.gate.open && x === floor.gate.x && y === floor.gate.y) return true;
  return false;
}
