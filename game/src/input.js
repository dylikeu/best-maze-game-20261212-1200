// Keyboard + mouse input. Movement keys are polled each frame; action keys
// queue one-shot presses that main.js drains. Mouse clicks are reported in
// stage coordinates (1280x800) regardless of the window size.

export class Input {
  constructor(canvas, stageW, stageH) {
    this.canvas = canvas;
    this.stageW = stageW;
    this.stageH = stageH;
    this.held = new Set();
    this.pressed = [];
    this.clicks = [];
    this.mouse = { x: -1, y: -1 };

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.push(code);
      this.held.add(code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('pointermove', (e) => {
      this.mouse = this.toStage(e);
    });
    canvas.addEventListener('pointerdown', (e) => {
      const p = this.toStage(e);
      this.mouse = p;
      this.clicks.push(p);
    });
  }

  toStage(e) {
    const rect = this.canvas.getBoundingClientRect();
    // The canvas is letterboxed to the stage aspect; map through the same fit.
    const scale = Math.min(rect.width / this.stageW, rect.height / this.stageH);
    const ox = rect.left + (rect.width - this.stageW * scale) / 2;
    const oy = rect.top + (rect.height - this.stageH * scale) / 2;
    return { x: (e.clientX - ox) / scale, y: (e.clientY - oy) / scale };
  }

  // -1..1 movement vector from WASD / arrows.
  moveVector() {
    let x = 0, y = 0;
    if (this.held.has('KeyA') || this.held.has('ArrowLeft')) x -= 1;
    if (this.held.has('KeyD') || this.held.has('ArrowRight')) x += 1;
    if (this.held.has('KeyW') || this.held.has('ArrowUp')) y -= 1;
    if (this.held.has('KeyS') || this.held.has('ArrowDown')) y += 1;
    if (x && y) { const inv = Math.SQRT1_2; x *= inv; y *= inv; }
    return { x, y };
  }

  get sprint() {
    return this.held.has('ShiftLeft') || this.held.has('ShiftRight');
  }

  drainPressed() {
    const out = this.pressed;
    this.pressed = [];
    return out;
  }

  drainClicks() {
    const out = this.clicks;
    this.clicks = [];
    return out;
  }
}
