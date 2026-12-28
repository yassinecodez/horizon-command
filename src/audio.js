// Synthesized Cinematic Tactical Web Audio Engine
// Mobile-safe (iOS Safari & Android Chrome), zero-allocation runtime noise, zero node leaks.

const MIN_GAIN = 0.0001;
const MIN_FREQ = 20;
const MASTER_LEVEL = 0.9;

function clampFreq(f) {
  return Math.max(MIN_FREQ, f);
}

function clampGain(g) {
  return Math.max(MIN_GAIN, g);
}

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.compressor = null;
    this.masterGain = null;
    this.enabled = true;
    this.unlocked = false;

    this._buffers = null;
    this._softClipCurve = null;
    this._activeVoices = 0;
    this._maxVoices = 64;
    this._lastTrigger = Object.create(null);
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;

    try {
      const c = new AC();
      const comp = c.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-14, c.currentTime);
      comp.knee.setValueAtTime(18, c.currentTime);
      comp.ratio.setValueAtTime(10, c.currentTime);
      comp.attack.setValueAtTime(0.003, c.currentTime);
      comp.release.setValueAtTime(0.16, c.currentTime);

      const master = c.createGain();
      master.gain.setValueAtTime(this.enabled ? MASTER_LEVEL : MIN_GAIN, c.currentTime);

      comp.connect(master);
      master.connect(c.destination);

      this.ctx = c;
      this.compressor = comp;
      this.masterGain = master;
      this._initBuffers(c);
      return c;
    } catch (_) {
      return null;
    }
  }

  _initBuffers(c) {
    const sr = c.sampleRate || 44100;

    // 1. Pre-generated 2.0s white noise buffer
    const whiteLen = Math.floor(sr * 2.0);
    const white = c.createBuffer(1, whiteLen, sr);
    const wData = white.getChannelData(0);
    for (let i = 0; i < whiteLen; i++) {
      wData[i] = Math.random() * 2 - 1;
    }

    // 2. Pre-generated 2.0s pink noise buffer (Paul Kellet 7-pole approximation)
    const pinkLen = Math.floor(sr * 2.0);
    const pink = c.createBuffer(1, pinkLen, sr);
    const pData = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    let peak = 0.001;
    for (let i = 0; i < pinkLen; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      const val = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
      pData[i] = val;
      const a = Math.abs(val);
      if (a > peak) peak = a;
    }
    const norm = 0.92 / peak;
    for (let i = 0; i < pinkLen; i++) pData[i] *= norm;

    // 3. Pre-generated 1.5s debris/plasma crackle buffer
    const crackLen = Math.floor(sr * 1.5);
    const crackle = c.createBuffer(1, crackLen, sr);
    const cData = crackle.getChannelData(0);
    let env = 0;
    for (let i = 0; i < crackLen; i++) {
      if (Math.random() < 0.0045) {
        env = 0.55 + Math.random() * 0.45;
      } else {
        env *= 0.965;
      }
      const grit = (Math.random() * 2 - 1) * 0.18;
      cData[i] = Math.max(-1, Math.min(1, (Math.random() * 2 - 1) * env + grit));
    }

    // 4. 1-sample silent buffer for reliable iOS Safari gesture unlock
    const silent = c.createBuffer(1, 1, sr);

    // 5. Soft-clipping waveshaper curve for cinematic punch without digital harshness
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i * 2) / 1023 - 1;
      curve[i] = Math.tanh(x * 2.4);
    }

    this._buffers = { white, pink, crackle, silent };
    this._softClipCurve = curve;
  }

  unlock() {
    if (!this.enabled) return;
    const c = this._ensureContext();
    if (!c) return;

    if (c.state === 'suspended' || c.state === 'interrupted') {
      c.resume().catch(() => {});
    }

    if (!this.unlocked && this._buffers && this._buffers.silent) {
      try {
        const s = c.createBufferSource();
        s.buffer = this._buffers.silent;
        s.connect(c.destination);
        s.onended = () => {
          try { s.disconnect(); } catch (_) {}
        };
        s.start(0);
      } catch (_) {}
      this.unlocked = true;
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.ctx && this.masterGain) {
      const t = this.ctx.currentTime;
      const g = this.masterGain.gain;
      try {
        g.cancelScheduledValues(t);
        g.setValueAtTime(clampGain(g.value), t);
        g.linearRampToValueAtTime(this.enabled ? MASTER_LEVEL : MIN_GAIN, t + 0.025);
      } catch (_) {}
    }
    if (this.enabled) this.unlock();
    return this.enabled;
  }

  haptic(ms = 18) {
    if (!this.enabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms);
      } catch (_) {}
    }
  }

  _ready(tag = '', minGapMs = 0) {
    if (!this.enabled) return null;
    this.unlock();
    const c = this.ctx;
    if (!c || !this.compressor || !this._buffers) return null;
    if (this._activeVoices >= this._maxVoices) return null;

    if (minGapMs > 0 && tag) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const prev = this._lastTrigger[tag] || 0;
      if (now - prev < minGapMs) return null;
      this._lastTrigger[tag] = now;
    }
    return c;
  }

  _trackAndClean(sources, sharedNodes) {
    let remaining = sources.length;
    this._activeVoices += remaining;
    for (let i = 0; i < sources.length; i++) {
      const src = sources[i];
      src.onended = () => {
        this._activeVoices = Math.max(0, this._activeVoices - 1);
        try { src.disconnect(); } catch (_) {}
        remaining--;
        if (remaining <= 0) {
          for (let j = 0; j < sharedNodes.length; j++) {
            try { sharedNodes[j].disconnect(); } catch (_) {}
          }
        }
      };
    }
  }

  _scheduleEnvelope(gainParam, t0, dur, vol, attack = 0.008, hold = 0) {
    const safeDur = Math.max(0.015, dur);
    const atk = Math.min(attack, safeDur * 0.45);
    const hld = Math.min(hold, Math.max(0, safeDur - atk - 0.006));
    const peak = clampGain(vol);

    gainParam.setValueAtTime(MIN_GAIN, t0);
    gainParam.linearRampToValueAtTime(peak, t0 + atk);
    if (hld > 0.001) {
      gainParam.setValueAtTime(peak, t0 + atk + hld);
    }
    gainParam.exponentialRampToValueAtTime(MIN_GAIN, t0 + safeDur);
  }

  _scheduleFreq(param, t0, dur, f1, f2, fMid = null, midAt = 0.38, linear = false) {
    const start = clampFreq(f1);
    const end = clampFreq(f2 == null ? f1 : f2);
    param.setValueAtTime(start, t0);

    if (fMid != null) {
      const midT = t0 + dur * Math.max(0.08, Math.min(0.85, midAt));
      const midF = clampFreq(fMid);
      if (linear) {
        param.linearRampToValueAtTime(midF, midT);
        param.linearRampToValueAtTime(end, t0 + dur);
      } else {
        param.exponentialRampToValueAtTime(midF, midT);
        param.exponentialRampToValueAtTime(end, t0 + dur);
      }
    } else if (end !== start) {
      if (linear) param.linearRampToValueAtTime(end, t0 + dur);
      else param.exponentialRampToValueAtTime(end, t0 + dur);
    }
  }

  _osc({
    f1,
    f2 = f1,
    fMid = null,
    midAt = 0.35,
    dur = 0.2,
    type = 'sine',
    vol = 0.08,
    delay = 0,
    attack = 0.008,
    hold = 0,
    detune = 0,
    filterType = null,
    freq1 = 1200,
    freq2 = null,
    freqMid = null,
    q = 1,
    drive = false,
    linFreq = false,
  }) {
    const c = this.ctx;
    if (!c || !this.compressor || this._activeVoices >= this._maxVoices) return;

    const t0 = c.currentTime + delay;
    const safeDur = Math.max(0.015, dur);

    const o = c.createOscillator();
    o.type = type;
    if (detune) o.detune.setValueAtTime(detune, t0);
    this._scheduleFreq(o.frequency, t0, safeDur, f1, f2, fMid, midAt, linFreq);

    const nodes = [];
    let head = o;

    if (drive && this._softClipCurve) {
      const shaper = c.createWaveShaper();
      shaper.curve = this._softClipCurve;
      shaper.oversample = 'none';
      head.connect(shaper);
      head = shaper;
      nodes.push(shaper);
    }

    if (filterType) {
      const flt = c.createBiquadFilter();
      flt.type = filterType;
      flt.Q.setValueAtTime(q, t0);
      this._scheduleFreq(flt.frequency, t0, safeDur, freq1, freq2 == null ? freq1 : freq2, freqMid, midAt);
      head.connect(flt);
      head = flt;
      nodes.push(flt);
    }

    const g = c.createGain();
    this._scheduleEnvelope(g.gain, t0, safeDur, vol, attack, hold);
    head.connect(g);
    g.connect(this.compressor);
    nodes.push(g);

    this._trackAndClean([o], nodes);
    o.start(t0);
    o.stop(t0 + safeDur + 0.025);
  }

  _noise({
    buf = 'white',
    dur = 0.3,
    vol = 0.12,
    delay = 0,
    attack = 0.006,
    hold = 0,
    filterType = 'lowpass',
    freq1 = 800,
    freq2 = null,
    freqMid = null,
    midAt = 0.35,
    q = 1,
    rate = 1,
    drive = false,
  }) {
    const c = this.ctx;
    if (!c || !this.compressor || !this._buffers || this._activeVoices >= this._maxVoices) return;

    const buffer = this._buffers[buf] || this._buffers.white;
    const t0 = c.currentTime + delay;
    const safeDur = Math.max(0.015, dur);

    const src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    if (rate !== 1) src.playbackRate.setValueAtTime(rate, t0);

    const nodes = [];
    let head = src;

    if (filterType) {
      const flt = c.createBiquadFilter();
      flt.type = filterType;
      flt.Q.setValueAtTime(q, t0);
      this._scheduleFreq(flt.frequency, t0, safeDur, freq1, freq2 == null ? freq1 : freq2, freqMid, midAt);
      head.connect(flt);
      head = flt;
      nodes.push(flt);
    }

    if (drive && this._softClipCurve) {
      const shaper = c.createWaveShaper();
      shaper.curve = this._softClipCurve;
      shaper.oversample = 'none';
      head.connect(shaper);
      head = shaper;
      nodes.push(shaper);
    }

    const g = c.createGain();
    this._scheduleEnvelope(g.gain, t0, safeDur, vol, attack, hold);
    head.connect(g);
    g.connect(this.compressor);
    nodes.push(g);

    this._trackAndClean([src], nodes);
    const offset = Math.random() * Math.max(0.01, buffer.duration * 0.55);
    src.start(t0, offset);
    src.stop(t0 + safeDur + 0.025);
  }

  _brassVoice({
    freq,
    dur = 0.25,
    vol = 0.11,
    delay = 0,
    detune = 7,
    bright = 4.6,
    drive = false,
    subOctave = false,
  }) {
    const c = this.ctx;
    if (!c || !this.compressor || this._activeVoices + 3 >= this._maxVoices) return;

    const t0 = c.currentTime + delay;
    const safeDur = Math.max(0.05, dur);
    const f = clampFreq(freq);

    const o1 = c.createOscillator();
    const o2 = c.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(f, t0);
    o2.frequency.setValueAtTime(f, t0);
    o1.detune.setValueAtTime(-detune, t0);
    o2.detune.setValueAtTime(detune, t0);

    const sources = [o1, o2];
    const nodes = [];

    const flt = c.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.setValueAtTime(1.8, t0);
    flt.frequency.setValueAtTime(clampFreq(f * 1.3), t0);
    flt.frequency.exponentialRampToValueAtTime(clampFreq(Math.min(5800, f * bright)), t0 + Math.min(0.045, safeDur * 0.3));
    flt.frequency.exponentialRampToValueAtTime(clampFreq(Math.min(2600, f * 2.1)), t0 + safeDur);
    nodes.push(flt);

    o1.connect(flt);
    o2.connect(flt);

    if (subOctave) {
      const oSub = c.createOscillator();
      oSub.type = 'triangle';
      oSub.frequency.setValueAtTime(clampFreq(f * 0.5), t0);
      oSub.connect(flt);
      sources.push(oSub);
    }

    let head = flt;
    if (drive && this._softClipCurve) {
      const shaper = c.createWaveShaper();
      shaper.curve = this._softClipCurve;
      shaper.oversample = 'none';
      head.connect(shaper);
      head = shaper;
      nodes.push(shaper);
    }

    const g = c.createGain();
    this._scheduleEnvelope(g.gain, t0, safeDur, vol, 0.018, safeDur * 0.35);
    head.connect(g);
    g.connect(this.compressor);
    nodes.push(g);

    this._trackAndClean(sources, nodes);
    for (let i = 0; i < sources.length; i++) {
      sources[i].start(t0);
      sources[i].stop(t0 + safeDur + 0.025);
    }
  }

  // Backward-compatible internal helper
  _tone(f1, f2, dur, type = 'sine', vol = 0.08, delay = 0) {
    if (!this._ready()) return;
    this._osc({ f1, f2, dur, type, vol, delay });
  }

  // ---- CORE TACTICAL CUES ----

  tap() {
    if (!this._ready('tap', 22)) return;
    this._osc({ f1: 880, f2: 520, dur: 0.036, type: 'triangle', vol: 0.06, attack: 0.002 });
    this._osc({ f1: 210, f2: 105, dur: 0.024, type: 'sine', vol: 0.04, attack: 0.002 });
    this._noise({ buf: 'white', dur: 0.016, vol: 0.035, filterType: 'bandpass', freq1: 2900, q: 2.2, attack: 0.001 });
  }

  rocket() {
    if (!this._ready('rocket', 45)) return;
    // 1. Silo hatch heavy mechanical thump + latch clank
    this._osc({ f1: 128, f2: 36, dur: 0.11, type: 'sine', vol: 0.2, attack: 0.003 });
    this._noise({ buf: 'white', dur: 0.065, vol: 0.11, filterType: 'bandpass', freq1: 980, freq2: 410, q: 2.8, attack: 0.002 });

    // 2. Deep sub-bass booster ignition
    this._osc({ f1: 94, f2: 28, dur: 0.68, type: 'sine', vol: 0.24, delay: 0.05, attack: 0.014, hold: 0.08, drive: true });
    this._osc({
      f1: 152, f2: 48, dur: 0.85, type: 'sawtooth', vol: 0.095, delay: 0.055, attack: 0.025,
      filterType: 'lowpass', freq1: 680, freq2: 170, q: 1.5,
    });

    // 3. Roaring lowpass noise tail + combustion crackle
    this._noise({
      buf: 'pink', dur: 1.08, vol: 0.25, delay: 0.045, attack: 0.055, hold: 0.2,
      filterType: 'lowpass', freq1: 1450, freq2: 240, q: 1.4,
    });
    this._noise({
      buf: 'crackle', dur: 0.72, vol: 0.12, delay: 0.075, attack: 0.03,
      filterType: 'bandpass', freq1: 1200, freq2: 360, q: 1.2,
    });
  }

  jet() {
    if (!this._ready('jet', 45)) return;
    // Bandpass supersonic Doppler flyby whoosh
    this._noise({
      buf: 'pink', dur: 0.66, vol: 0.26, attack: 0.16, hold: 0.04,
      filterType: 'bandpass', freq1: 360, freqMid: 2700, freq2: 230, midAt: 0.36, q: 2.2,
    });
    this._noise({
      buf: 'white', dur: 0.44, vol: 0.095, delay: 0.08, attack: 0.09,
      filterType: 'highpass', freq1: 2200, freq2: 850, q: 0.9,
    });

    // Twin turbine whine with Doppler pitch bend
    this._osc({
      f1: 820, fMid: 1260, f2: 280, midAt: 0.36, dur: 0.58, type: 'sawtooth', vol: 0.068,
      attack: 0.12, filterType: 'bandpass', freq1: 1450, freq2: 420, q: 2.3,
    });
    this._osc({
      f1: 1140, fMid: 1680, f2: 390, midAt: 0.36, dur: 0.56, type: 'triangle', vol: 0.048,
      delay: 0.015, attack: 0.12, detune: 9,
    });
  }

  soldiers() {
    if (!this._ready('soldiers', 45)) return;
    // Armored diesel engine rumble + heavy tread grit
    this._osc({
      f1: 66, f2: 52, dur: 0.44, type: 'sawtooth', vol: 0.13, attack: 0.025, hold: 0.15,
      filterType: 'lowpass', freq1: 210, freq2: 140, q: 1.6,
    });
    this._osc({ f1: 44, f2: 36, dur: 0.42, type: 'triangle', vol: 0.12, attack: 0.02, hold: 0.12 });
    this._noise({
      buf: 'pink', dur: 0.38, vol: 0.09, filterType: 'lowpass', freq1: 360, freq2: 180, attack: 0.02,
    });

    // Crisp staccato autocannon cracks (3-round tactical burst)
    const burst = [0.04, 0.145, 0.25];
    for (let i = 0; i < burst.length; i++) {
      const d = burst[i];
      this._noise({
        buf: 'crackle', dur: 0.07, vol: 0.18, delay: d, attack: 0.002,
        filterType: 'bandpass', freq1: 1950, freq2: 480, q: 1.4, drive: true,
      });
      this._osc({
        f1: 220 + i * 16, f2: 56, dur: 0.075, type: 'square', vol: 0.1, delay: d, attack: 0.002,
        filterType: 'lowpass', freq1: 720, freq2: 190,
      });
    }
  }

  cyber() {
    if (!this._ready('cyber', 40)) return;
    // Rapid digital intrusion glitch steps
    const seq = [1680, 1140, 2240, 760, 1920];
    for (let i = 0; i < seq.length; i++) {
      this._osc({
        f1: seq[i], f2: seq[i] * 0.72, dur: 0.042, type: i % 2 === 0 ? 'square' : 'sawtooth',
        vol: 0.055, delay: i * 0.042, attack: 0.003,
        filterType: 'bandpass', freq1: 1800, q: 2.2,
      });
    }
    // Resonant EMP sweep + encrypted burst static
    this._osc({
      f1: 980, f2: 210, dur: 0.32, type: 'sawtooth', vol: 0.085, delay: 0.04, attack: 0.01,
      filterType: 'bandpass', freq1: 2100, freq2: 320, q: 4.5,
    });
    this._noise({
      buf: 'crackle', dur: 0.22, vol: 0.075, delay: 0.03,
      filterType: 'highpass', freq1: 2500, freq2: 1400,
    });
  }

  explode(big = false) {
    if (!this._ready(big ? 'explode_big' : 'explode', big ? 35 : 28)) return;
    // 1. Sharp shockwave snap transient
    this._noise({
      buf: 'white', dur: big ? 0.095 : 0.065, vol: big ? 0.27 : 0.19, attack: 0.002,
      filterType: 'bandpass', freq1: 1750, freq2: 280, q: 1.1, drive: true,
    });

    // 2. Punchy sub-bass shockwave drop
    this._osc({
      f1: big ? 108 : 132, f2: 22, dur: big ? 0.92 : 0.52, type: 'sine',
      vol: big ? 0.34 : 0.23, attack: 0.003, hold: big ? 0.04 : 0.015, drive: true,
    });
    this._osc({
      f1: big ? 168 : 200, f2: 32, dur: big ? 0.64 : 0.36, type: 'triangle',
      vol: big ? 0.18 : 0.12, delay: 0.014, attack: 0.005,
      filterType: 'lowpass', freq1: 340, freq2: 72,
    });

    // 3. Deep blast roar + filtered cracking debris tail
    this._noise({
      buf: 'pink', dur: big ? 1.18 : 0.66, vol: big ? 0.28 : 0.19, delay: 0.008,
      attack: 0.01, hold: big ? 0.11 : 0.035,
      filterType: 'lowpass', freq1: big ? 1250 : 960, freq2: 135, q: 1.2,
    });
    this._noise({
      buf: 'crackle', dur: big ? 0.96 : 0.48, vol: big ? 0.19 : 0.13, delay: 0.038,
      attack: 0.012, filterType: 'bandpass', freq1: 2300, freq2: 410, q: 1.1,
    });
  }

  intercept() {
    if (!this._ready('intercept', 30)) return;
    // Quick radar lock double-chirp
    this._osc({ f1: 1420, f2: 1980, dur: 0.052, type: 'sine', vol: 0.085, attack: 0.003 });
    this._osc({ f1: 1780, f2: 2520, dur: 0.058, type: 'sine', vol: 0.095, delay: 0.06, attack: 0.003 });

    // High-altitude airburst pop + crisp shrapnel sparkle
    this._noise({
      buf: 'white', dur: 0.19, vol: 0.2, delay: 0.12, attack: 0.002,
      filterType: 'bandpass', freq1: 2650, freq2: 580, q: 1.3, drive: true,
    });
    this._osc({ f1: 290, f2: 68, dur: 0.14, type: 'sine', vol: 0.14, delay: 0.12, attack: 0.002 });
    this._noise({
      buf: 'crackle', dur: 0.18, vol: 0.095, delay: 0.135,
      filterType: 'highpass', freq1: 2300,
    });
  }

  alarm() {
    if (!this._ready('alarm', 80)) return;
    // Urgent dual-harmonic tactical warning klaxon
    const hits = [0, 0.22];
    for (let i = 0; i < hits.length; i++) {
      const d = hits[i];
      this._osc({
        f1: 880, f2: 610, dur: 0.165, type: 'sawtooth', vol: 0.095, delay: d, attack: 0.006, hold: 0.05,
        filterType: 'bandpass', freq1: 1150, q: 1.6,
      });
      this._osc({
        f1: 932, f2: 650, dur: 0.165, type: 'triangle', vol: 0.055, delay: d, attack: 0.006, hold: 0.05,
      });
    }
  }

  capture() {
    if (!this._ready('capture', 90)) return;
    // Heroic 4-note military brass victory fanfare (C4 -> E4 -> G4 -> C5)
    this._brassVoice({ freq: 261.63, dur: 0.15, vol: 0.11, delay: 0.00, bright: 4.4 });
    this._brassVoice({ freq: 329.63, dur: 0.15, vol: 0.115, delay: 0.13, bright: 4.6 });
    this._brassVoice({ freq: 392.00, dur: 0.16, vol: 0.125, delay: 0.26, bright: 4.8 });

    // Final triumphant sustained chord (C5 lead + G4 fifth + C3 warm bass + crisp snare accent)
    this._brassVoice({ freq: 523.25, dur: 0.62, vol: 0.14, delay: 0.39, bright: 5.2, subOctave: true });
    this._brassVoice({ freq: 392.00, dur: 0.56, vol: 0.09, delay: 0.40, bright: 3.6 });
    this._osc({ f1: 130.81, f2: 130.81, dur: 0.62, type: 'triangle', vol: 0.12, delay: 0.39, attack: 0.02, hold: 0.25 });
    this._noise({
      buf: 'white', dur: 0.09, vol: 0.11, delay: 0.39, attack: 0.002,
      filterType: 'bandpass', freq1: 2400, freq2: 1100, q: 1.4,
    });
  }

  // ---- NEW CINEMATIC TACTICAL CUES ----

  drone() {
    const c = this._ready('drone', 50);
    if (!c || this._activeVoices + 5 >= this._maxVoices) return;

    // Eerie harmonic buzzing quadcopter swarm sweep with 19 Hz rotor-chop LFO
    const t0 = c.currentTime;
    const dur = 0.8;

    const r1 = c.createOscillator();
    const r2 = c.createOscillator();
    const r3 = c.createOscillator();
    r1.type = 'sawtooth';
    r2.type = 'sawtooth';
    r3.type = 'triangle';

    this._scheduleFreq(r1.frequency, t0, dur, 168, 142, 236, 0.42);
    this._scheduleFreq(r2.frequency, t0, dur, 179, 151, 249, 0.44);
    this._scheduleFreq(r3.frequency, t0, dur, 344, 290, 482, 0.43);

    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(2.8, t0);
    this._scheduleFreq(bp.frequency, t0, dur, 420, 320, 1750, 0.42);

    const modGain = c.createGain();
    modGain.gain.setValueAtTime(0.72, t0);

    const lfo = c.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(17, t0);
    lfo.frequency.linearRampToValueAtTime(24, t0 + dur * 0.42);
    lfo.frequency.linearRampToValueAtTime(15, t0 + dur);

    const lfoDepth = c.createGain();
    lfoDepth.gain.setValueAtTime(0.28, t0);

    const outGain = c.createGain();
    this._scheduleEnvelope(outGain.gain, t0, dur, 0.135, 0.14, 0.16);

    r1.connect(bp);
    r2.connect(bp);
    r3.connect(bp);
    bp.connect(modGain);
    lfo.connect(lfoDepth);
    lfoDepth.connect(modGain.gain);
    modGain.connect(outGain);
    outGain.connect(this.compressor);

    const sources = [r1, r2, r3, lfo];
    this._trackAndClean(sources, [bp, modGain, lfoDepth, outGain]);
    for (let i = 0; i < sources.length; i++) {
      sources[i].start(t0);
      sources[i].stop(t0 + dur + 0.025);
    }

    // Swarm rotor air-whir layer
    this._noise({
      buf: 'pink', dur: 0.74, vol: 0.095, attack: 0.12,
      filterType: 'bandpass', freq1: 850, freqMid: 2500, freq2: 600, midAt: 0.42, q: 2.1,
    });
  }

  hypersonic() {
    if (!this._ready('hypersonic', 55)) return;
    // 1. Piercing Mach-18 plasma crack
    this._osc({
      f1: 5400, f2: 260, dur: 0.115, type: 'sawtooth', vol: 0.16, attack: 0.001, drive: true,
    });
    this._osc({
      f1: 3500, f2: 780, dur: 0.15, type: 'triangle', vol: 0.11, attack: 0.002,
      filterType: 'highpass', freq1: 1200,
    });
    this._noise({
      buf: 'crackle', dur: 0.15, vol: 0.24, attack: 0.001,
      filterType: 'highpass', freq1: 2400, freq2: 520, drive: true,
    });

    // 2. Deep double N-wave sonic boom
    this._osc({
      f1: 122, f2: 24, dur: 0.42, type: 'sine', vol: 0.31, delay: 0.06, attack: 0.002, drive: true,
    });
    this._osc({
      f1: 98, f2: 21, dur: 0.68, type: 'sine', vol: 0.29, delay: 0.135, attack: 0.003, drive: true,
    });
    this._noise({
      buf: 'pink', dur: 0.88, vol: 0.27, delay: 0.06, attack: 0.008, hold: 0.07,
      filterType: 'lowpass', freq1: 1050, freq2: 115, q: 1.3,
    });
  }

  covert() {
    if (!this._ready('covert', 50)) return;
    // Tense stealth sonar ping + soft echo
    this._osc({ f1: 1318.5, f2: 1308, dur: 0.56, type: 'sine', vol: 0.115, attack: 0.004 });
    this._osc({ f1: 2637, f2: 2616, dur: 0.32, type: 'sine', vol: 0.036, attack: 0.006 });
    this._osc({ f1: 1318.5, f2: 1304, dur: 0.34, type: 'sine', vol: 0.042, delay: 0.25, attack: 0.005 });

    // Encrypted telemetry data burst
    const bits = [1840, 2460, 1590, 2820, 2120, 3060];
    for (let i = 0; i < bits.length; i++) {
      this._osc({
        f1: bits[i], f2: bits[i], dur: 0.024, type: 'square', vol: 0.042,
        delay: 0.095 + i * 0.034, attack: 0.002,
        filterType: 'bandpass', freq1: 2250, q: 3.4,
      });
    }
    this._noise({
      buf: 'white', dur: 0.21, vol: 0.036, delay: 0.095,
      filterType: 'highpass', freq1: 3400,
    });
  }

  breach() {
    if (!this._ready('breach', 100)) return;
    // Dramatic double cinematic brass/synth alert for Capital BREACHED
    // Hit 1: ominous D power stab + sub-slam + high warning ping
    this._brassVoice({ freq: 146.83, dur: 0.31, vol: 0.16, delay: 0.00, detune: 10, bright: 5.5, drive: true, subOctave: true });
    this._brassVoice({ freq: 220.00, dur: 0.29, vol: 0.11, delay: 0.00, detune: 9, bright: 4.5, drive: true });
    this._osc({ f1: 84, f2: 30, dur: 0.28, type: 'sine', vol: 0.25, delay: 0.00, attack: 0.004, drive: true });
    this._osc({ f1: 1046.5, f2: 987.8, dur: 0.2, type: 'triangle', vol: 0.075, delay: 0.01, attack: 0.004 });

    // Hit 2: heavier half-step Phrygian tension drop (C# + G tritone)
    this._brassVoice({ freq: 138.59, dur: 0.62, vol: 0.18, delay: 0.32, detune: 12, bright: 6.0, drive: true, subOctave: true });
    this._brassVoice({ freq: 196.00, dur: 0.58, vol: 0.12, delay: 0.32, detune: 11, bright: 4.8, drive: true });
    this._osc({ f1: 76, f2: 23, dur: 0.56, type: 'sine', vol: 0.28, delay: 0.32, attack: 0.004, drive: true });
    this._osc({ f1: 1174.7, f2: 880.0, dur: 0.32, type: 'sawtooth', vol: 0.07, delay: 0.33, attack: 0.004, filterType: 'bandpass', freq1: 1400, q: 2.0 });
    this._noise({
      buf: 'pink', dur: 0.45, vol: 0.16, delay: 0.32, attack: 0.006,
      filterType: 'lowpass', freq1: 900, freq2: 140,
    });
  }

  crit() {
    if (!this._ready('crit', 30)) return;
    // Sharp high-impact armor-piercing crunch for jammed-SAM critical hits
    this._noise({
      buf: 'crackle', dur: 0.15, vol: 0.25, attack: 0.001,
      filterType: 'bandpass', freq1: 2900, freq2: 620, q: 1.4, drive: true,
    });
    this._osc({
      f1: 245, f2: 40, dur: 0.22, type: 'sawtooth', vol: 0.23, delay: 0.004, attack: 0.002,
      filterType: 'lowpass', freq1: 950, freq2: 140, drive: true,
    });
    this._osc({
      f1: 2680, f2: 760, dur: 0.13, type: 'triangle', vol: 0.11, delay: 0.008, attack: 0.002,
    });
    this._osc({
      f1: 1568, f2: 2093, dur: 0.12, type: 'sine', vol: 0.08, delay: 0.042, attack: 0.003,
    });
  }

  repair() {
    if (!this._ready('repair', 50)) return;
    // 1. Mechanical ratchet wrench clicks
    const clicks = [0, 0.055, 0.11];
    for (let i = 0; i < clicks.length; i++) {
      const d = clicks[i];
      this._noise({
        buf: 'white', dur: 0.026, vol: 0.11, delay: d, attack: 0.001,
        filterType: 'bandpass', freq1: 1950 + i * 240, q: 3.5,
      });
      this._osc({
        f1: 520 + i * 70, f2: 290, dur: 0.028, type: 'square', vol: 0.055, delay: d, attack: 0.002,
        filterType: 'bandpass', freq1: 1100, q: 2.0,
      });
    }

    // 2. Hydraulic pneumatic hiss
    this._noise({
      buf: 'pink', dur: 0.21, vol: 0.1, delay: 0.135, attack: 0.02,
      filterType: 'bandpass', freq1: 750, freqMid: 2350, freq2: 1100, midAt: 0.45, q: 2.2,
    });

    // 3. Clean rising power-up chime (A4 -> E5 -> A5)
    const chime = [440, 659.25, 880];
    for (let i = 0; i < chime.length; i++) {
      const d = 0.21 + i * 0.068;
      this._osc({ f1: chime[i], f2: chime[i], dur: 0.24 + i * 0.06, type: 'triangle', vol: 0.085, delay: d, attack: 0.008 });
      this._osc({ f1: chime[i] * 2, f2: chime[i] * 2, dur: 0.16, type: 'sine', vol: 0.03, delay: d, attack: 0.008 });
    }
  }

  ally() {
    if (!this._ready('ally', 80)) return;
    // Warm stately diplomatic chord (Fmaj9: F3, C4, E4, A4, G4)
    const notes = [
      { f: 174.61, v: 0.10, d: 0.00 },
      { f: 261.63, v: 0.085, d: 0.03 },
      { f: 329.63, v: 0.075, d: 0.06 },
      { f: 440.00, v: 0.075, d: 0.09 },
      { f: 392.00, v: 0.055, d: 0.12 },
    ];
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      this._osc({
        f1: n.f, f2: n.f, dur: 0.78, type: 'triangle', vol: n.v, delay: n.d,
        attack: 0.05, hold: 0.18,
        filterType: 'lowpass', freq1: 480, freqMid: 1850, freq2: 880, midAt: 0.35, q: 0.9,
      });
      this._osc({
        f1: n.f, f2: n.f, dur: 0.74, type: 'sine', vol: n.v * 0.65, delay: n.d,
        attack: 0.06, hold: 0.15, detune: 4,
      });
    }
  }
}

export const SFX = new SoundEngine();

