// Synthesized Tactical Web Audio Engine (iOS Safari & Android Chrome safe)
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.unlocked = false;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) this.unlock();
    return this.enabled;
  }

  _tone(f1, f2, dur, type = 'sine', vol = 0.08, delay = 0) {
    if (!this.enabled) return;
    this.unlock();
    const c = this.ctx;
    if (!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(24, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  _noise(dur, vol = 0.12, lp = 500, delay = 0) {
    if (!this.enabled) return;
    this.unlock();
    const c = this.ctx;
    if (!c) return;
    const t0 = c.currentTime + delay;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.42));
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(lp, t0);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(c.destination);
    src.start(t0);
  }

  tap() { this._tone(580, 410, 0.05, 'triangle', 0.045); }
  rocket() {
    this._noise(0.95, 0.16, 460);
    this._tone(135, 48, 0.85, 'sawtooth', 0.07);
    this._tone(240, 88, 0.55, 'triangle', 0.05, 0.08);
  }
  jet() {
    this._noise(0.45, 0.1, 2100);
    this._tone(620, 190, 0.38, 'sawtooth', 0.045);
  }
  soldiers() {
    this._tone(180, 115, 0.12, 'square', 0.04);
    this._tone(220, 140, 0.12, 'square', 0.04, 0.09);
  }
  cyber() {
    this._tone(1180, 260, 0.25, 'sawtooth', 0.05);
    this._tone(820, 1520, 0.2, 'square', 0.04, 0.1);
  }
  explode(big = false) {
    this._noise(big ? 0.85 : 0.55, big ? 0.2 : 0.14, big ? 280 : 380);
    this._tone(big ? 88 : 110, 24, big ? 0.72 : 0.46, 'sine', big ? 0.16 : 0.11);
  }
  intercept() {
    this._tone(980, 1650, 0.13, 'triangle', 0.06);
    this._noise(0.22, 0.08, 1200, 0.05);
  }
  alarm() {
    this._tone(780, 540, 0.15, 'square', 0.05);
    this._tone(780, 540, 0.15, 'square', 0.05, 0.2);
  }
  capture() {
    this._tone(330, 440, 0.15, 'triangle', 0.07);
    this._tone(440, 554, 0.15, 'triangle', 0.07, 0.12);
    this._tone(554, 659, 0.28, 'triangle', 0.08, 0.24);
  }
}

export const SFX = new SoundEngine();
