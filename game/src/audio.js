// WebAudio synth: soft observatory hum + chimes. No audio files, no network.
// Everything is created lazily on the first user gesture (browser policy).

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.ambientNodes = [];
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startAmbient();
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  // Low twin-oscillator hum with a slow breathing filter — flooded stone halls.
  startAmbient() {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain).connect(filter.frequency);
    for (const freq of [73.4, 110.0, 146.8]) { // D2, A2, D3
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
      this.ambientNodes.push(osc);
    }
    filter.connect(gain).connect(this.master);
    lfo.start();
    this.ambientNodes.push(lfo);
  }

  tone(freq, dur, { type = 'sine', vol = 0.18, slide = 0, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  step(sprint) { this.tone(sprint ? 210 : 170, 0.07, { type: 'triangle', vol: 0.045, slide: -60 }); }
  splash() { this.tone(420, 0.16, { type: 'sine', vol: 0.07, slide: -260 }); }
  gem() { this.tone(1318, 0.22, { vol: 0.16 }); this.tone(1975, 0.3, { vol: 0.12, delay: 0.06 }); }
  key() { [880, 1174, 1568].forEach((f, i) => this.tone(f, 0.24, { type: 'triangle', vol: 0.15, delay: i * 0.07 })); }
  gate() {
    this.tone(98, 0.7, { type: 'sawtooth', vol: 0.08, slide: 40 });
    this.tone(523, 0.4, { type: 'triangle', vol: 0.14, delay: 0.25 });
    this.tone(784, 0.5, { type: 'triangle', vol: 0.14, delay: 0.4 });
  }
  locked() { this.tone(196, 0.14, { type: 'square', vol: 0.07 }); this.tone(185, 0.18, { type: 'square', vol: 0.07, delay: 0.12 }); }
  hurt() { this.tone(320, 0.3, { type: 'sawtooth', vol: 0.13, slide: -200 }); }
  trap() { this.tone(1400, 0.1, { type: 'square', vol: 0.05, slide: -700 }); }
  hint() { this.tone(1046, 0.35, { vol: 0.1, slide: 300 }); }
  ui() { this.tone(660, 0.09, { type: 'triangle', vol: 0.09 }); }
  levelClear() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.4, { type: 'triangle', vol: 0.15, delay: i * 0.11 })); }
  victory() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.55, { type: 'triangle', vol: 0.16, delay: i * 0.13 })); }
  gameOver() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', vol: 0.14, delay: i * 0.16 })); }
}
