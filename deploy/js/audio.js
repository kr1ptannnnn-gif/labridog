// Звуки на WebAudio: короткие синтезированные бипы, без файлов.

const SOUNDS = {
  click: [[720, 0.05, 'sine', 0]],
  pick: [[700, 0.06, 'sine', 0], [1050, 0.09, 'sine', 0.06]],
  hurt: [[240, 0.10, 'sawtooth', 0], [150, 0.16, 'sawtooth', 0.08]],
  win: [[523, 0.10, 'sine', 0], [659, 0.10, 'sine', 0.1], [784, 0.10, 'sine', 0.2], [1046, 0.22, 'sine', 0.3]],
  buy: [[880, 0.07, 'sine', 0], [1174, 0.07, 'sine', 0.07], [1568, 0.16, 'sine', 0.14]],
  lose: [[392, 0.14, 'sine', 0], [330, 0.14, 'sine', 0.14], [262, 0.14, 'sine', 0.28], [196, 0.30, 'sine', 0.42]],
  shot: [[340, 0.045, 'square', 0], [190, 0.05, 'square', 0.04]],
};

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
  }

  init() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
    } catch (e) {
      this.ctx = null;
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setEnabled(value) {
    this.enabled = value;
  }

  play(name) {
    if (!this.enabled || !this.ctx) return;
    const notes = SOUNDS[name];
    if (!notes) return;
    const now = this.ctx.currentTime;
    for (const [freq, dur, type, delay] of notes) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const t0 = now + delay;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.5, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }
  }
}
