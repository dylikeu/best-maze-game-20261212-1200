// Lumen Maze — shared layout, palette and tuning constants.
// The canvas is a fixed 1280x800 stage, letterboxed by CSS scaling, so every
// screenshot and every HUD number lands in exactly the same place.

export const W = 1280;
export const H = 800;
export const TILE = 44;

// Screen layout (pixels on the 1280x800 stage).
export const LAYOUT = {
  topBar: { x: 0, y: 0, w: W, h: 76 },
  view: { x: 16, y: 92, w: 908, h: 656 },          // the maze viewport
  side: { x: 940, y: 92, w: 324, h: 656 },         // minimap + stats panel
  bottomBar: { x: 0, y: 756, w: W, h: 44 },
  mapBox: { x: 956, y: 148, w: 292, h: 208 },      // minimap drawing area
};

// Clickable buttons in the side panel (drawn by render.js, hit-tested by main.js).
export const BUTTONS = [
  { id: 'hint',   label: 'HINT  (H)',    x: 956,  y: 668, w: 140, h: 34 },
  { id: 'crumbs', label: 'TRAIL  (B)',   x: 1108, y: 668, w: 140, h: 34 },
  { id: 'pause',  label: 'PAUSE  (P)',   x: 956,  y: 710, w: 140, h: 34 },
  { id: 'mute',   label: 'SOUND  (M)',   x: 1108, y: 710, w: 140, h: 34 },
];

// Bright parchment + teal stone + gold. Readable at thumbnail size first.
export const PAL = {
  ink: '#123332',
  inkSoft: '#2c5552',
  parchment: '#f7ecd2',
  parchment2: '#efe0bd',
  floorA: '#f3e5c3',
  floorB: '#ecd9ae',
  grout: '#d9c48f',
  wallTop: '#2e8b84',
  wallFace: '#1d6b66',
  wallDark: '#144e4c',
  wallTrim: '#f2c14e',
  water: '#57b8c9',
  waterDeep: '#2f8fa8',
  gold: '#f2b705',
  goldSoft: '#ffd94d',
  coral: '#ef6461',
  violet: '#7b5ea7',
  cream: '#fffaf0',
  panel: '#fff6df',
  panelEdge: '#c9a24b',
  tealDeep: '#0d3b3e',
};

// Three floors of the observatory, growing in size and menace.
export const LEVELS = [
  { name: 'Floor 1 · The Flooded Vestibule', cols: 25, rows: 17, gems: 8,  sentries: 2, floods: 10, traps: 3, braid: 0.10 },
  { name: 'Floor 2 · The Brass Gallery',     cols: 31, rows: 21, gems: 12, sentries: 3, floods: 16, traps: 5, braid: 0.13 },
  { name: 'Floor 3 · The Drowned Dome',      cols: 37, rows: 25, gems: 16, sentries: 5, floods: 24, traps: 8, braid: 0.16 },
];

export const TUNING = {
  playerSpeed: 196,        // px/s walking
  sprintSpeed: 308,        // px/s with Shift
  floodFactor: 0.52,       // speed multiplier in flood water
  staminaMax: 100,
  staminaDrain: 34,        // per second sprinting
  staminaRegen: 22,        // per second not sprinting
  healthMax: 5,
  invulnTime: 1.6,         // seconds after a sentry touch
  touchPenalty: 5,         // seconds added to the clock per sentry touch
  gemScore: 150,
  keyScore: 250,
  gateScore: 300,
  levelScore: 1000,
  hintCost: 50,
  hintTime: 3.2,           // seconds the hint path stays lit
  exploreRadius: 4.6,      // tiles of map revealed around the keeper
  sentrySpeed: 118,
  sentryChaseSpeed: 152,
  sentrySight: 8.5,        // tiles; chase needs line of sight inside this
};
