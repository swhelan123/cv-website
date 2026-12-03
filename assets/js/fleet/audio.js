// Cinematic Spatial Web Audio Engine for Fleet (starts muted, zero external assets).
// Algorithmic stereo space reverb + evolving Interstellar-style deep pad +
// hyperspace turbine & sub-bass drop + per-system crystalline arrival harmonics.

// Gentle Lydian / pentatonic arrival intervals per system index
const SYSTEM_CHORDS = [
  [220.0, 329.63, 493.88],   // Gateway: A3 - E4 - B4
  [196.0, 293.66, 440.0],    // UCDFS:   G3 - D4 - A4
  [246.94, 369.99, 554.37],  // Overleaf: B3 - F#4 - C#5
  [261.63, 392.0, 587.33],   // Nextcloud: C4 - G4 - D5
  [233.08, 349.23, 523.25],  // AI:       Bb3 - F4 - C5
  [174.61, 261.63, 392.0],   // Gym:      F3 - C4 - G4
  [293.66, 440.0, 659.25],   // Control:  D4 - A4 - E5
];

export class FleetAudio {
  constructor() {
    this.muted = true;
    this.ac = null;
    this.master = null;
    this.reverb = null;
    this.padFilter = null;
    this.noise = null;
  }

  init() {
    if (this.ac) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = (this.ac = new AC());

    this.master = ac.createGain();
    this.master.gain.value = 0;
    this.master.connect(ac.destination);

    // Algorithmic 2.8s stereo space reverb impulse response
    const len = Math.floor(ac.sampleRate * 2.8);
    const ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const decay = Math.pow(1 - i / len, 2.7);
        data[i] = (Math.random() * 2 - 1) * decay * 0.45;
      }
    }
    this.reverb = ac.createConvolver();
    this.reverb.buffer = ir;
    const wetGain = ac.createGain();
    wetGain.gain.value = 0.42;
    this.reverb.connect(wetGain).connect(this.master);

    // Evolving warm deep-space pad (sub-bass sine + detuned fifths through gentle low-pass)
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    lp.Q.value = 2.6;

    const padGain = ac.createGain();
    padGain.gain.value = 0.14;
    lp.connect(padGain);
    padGain.connect(this.master);
    padGain.connect(this.reverb);
    this.padFilter = lp;

    // Sub-bass root + warm detuned harmonic fifths
    [
      { f: 55.0, type: 'sine', g: 0.7 },
      { f: 55.25, type: 'triangle', g: 0.35 },
      { f: 110.0, type: 'sawtooth', g: 0.25 },
      { f: 164.81, type: 'sine', g: 0.22 },
      { f: 165.35, type: 'triangle', g: 0.16 },
    ].forEach(({ f, type, g }) => {
      const o = ac.createOscillator();
      const og = ac.createGain();
      o.type = type;
      o.frequency.value = f;
      og.gain.value = g;
      o.connect(og).connect(lp);
      o.start();
    });

    // Slow breathing LFO on pad cutoff
    const lfo = ac.createOscillator();
    const lfoG = ac.createGain();
    lfo.frequency.value = 0.11;
    lfoG.gain.value = 65;
    lfo.connect(lfoG).connect(lp.frequency);
    lfo.start();

    // Shared white-noise buffer for hyperspace plasma whoosh
    this.noise = ac.createBuffer(1, ac.sampleRate * 2.5, ac.sampleRate);
    const nch = this.noise.getChannelData(0);
    for (let i = 0; i < nch.length; i++) nch[i] = Math.random() * 2 - 1;
  }

  setMuted(muted) {
    this.muted = muted;
    if (!muted) {
      this.init();
      if (!this.ac) return;
      this.ac.resume();
      this.master.gain.setTargetAtTime(0.58, this.ac.currentTime, 0.35);
    } else if (this.ac) {
      this.master.gain.setTargetAtTime(0, this.ac.currentTime, 0.12);
    }
  }

  updateWarp(warp) {
    if (!this.ac || this.muted) return;
    this.padFilter.frequency.setTargetAtTime(180 + warp * 1200, this.ac.currentTime, 0.08);
  }

  playWarp(duration = 1.8) {
    if (!this.ac || this.muted) return;
    const ac = this.ac;
    const t = ac.currentTime;

    // 1. Harmonic drive spool-up & drop
    const o = ac.createOscillator();
    const og = ac.createGain();
    const filt = ac.createBiquadFilter();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(58, t);
    o.frequency.exponentialRampToValueAtTime(440, t + duration * 0.44);
    o.frequency.exponentialRampToValueAtTime(64, t + duration);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(320, t);
    filt.frequency.exponentialRampToValueAtTime(2200, t + duration * 0.42);
    filt.frequency.exponentialRampToValueAtTime(240, t + duration);

    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.085, t + duration * 0.38);
    og.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    o.connect(filt).connect(og);
    og.connect(this.master);
    og.connect(this.reverb);
    o.start(t);
    o.stop(t + duration + 0.08);

    // 2. Relativistic plasma whoosh (swept bandpass noise)
    const n = ac.createBufferSource();
    n.buffer = this.noise;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(220, t);
    bp.frequency.exponentialRampToValueAtTime(3600, t + duration * 0.46);
    bp.frequency.exponentialRampToValueAtTime(300, t + duration);

    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.18, t + duration * 0.42);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + duration * 1.05);

    n.connect(bp).connect(ng);
    ng.connect(this.master);
    ng.connect(this.reverb);
    n.start(t);
    n.stop(t + duration + 0.15);

    // 3. Cinema sub-bass arrival drop right as we exit hyperspace
    const dropT = t + duration * 0.72;
    const sub = ac.createOscillator();
    const subG = ac.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(92, dropT);
    sub.frequency.exponentialRampToValueAtTime(32, dropT + 0.65);
    subG.gain.setValueAtTime(0.0001, dropT);
    subG.gain.exponentialRampToValueAtTime(0.28, dropT + 0.03);
    subG.gain.exponentialRampToValueAtTime(0.0001, dropT + 0.85);
    sub.connect(subG).connect(this.master);
    sub.start(dropT);
    sub.stop(dropT + 0.9);
  }

  playArrival(systemIndex = 0) {
    if (!this.ac || this.muted) return;
    const ac = this.ac;
    const t = ac.currentTime;
    const chord = SYSTEM_CHORDS[systemIndex % SYSTEM_CHORDS.length];
    chord.forEach((freq, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      const start = t + i * 0.085;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.048 / (1 + i * 0.25), start + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 1.35);
      o.connect(g);
      g.connect(this.master);
      g.connect(this.reverb);
      o.start(start);
      o.stop(start + 1.45);
    });
  }

  playTick() {
    if (!this.ac || this.muted) return;
    const ac = this.ac;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1180, t);
    o.frequency.exponentialRampToValueAtTime(640, t + 0.035);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.025, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.05);
  }

  dispose() {
    this.muted = true;
    if (!this.ac) return;
    try {
      this.master.gain.setTargetAtTime(0, this.ac.currentTime, 0.06);
      const ac = this.ac;
      this.ac = null;
      setTimeout(() => ac.close().catch(() => {}), 320);
    } catch (_) {}
  }
}
