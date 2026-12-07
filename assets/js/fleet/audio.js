// Tactile Hardware Relay & Logic-Analyzer Foley Synth (starts muted, zero assets).

export class SwitchboardAudio {
  constructor() {
    this.muted = true;
    this.ac = null;
    this.master = null;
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

    this.noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.25), ac.sampleRate);
    const ch = this.noise.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  }

  setMuted(muted) {
    this.muted = muted;
    if (!muted) {
      this.init();
      if (!this.ac) return;
      this.ac.resume();
      this.master.gain.setTargetAtTime(0.55, this.ac.currentTime, 0.05);
      this.relayClick(1200);
    } else if (this.ac) {
      this.master.gain.setTargetAtTime(0, this.ac.currentTime, 0.05);
    }
  }

  relayClick(freq = 1350, gain = 0.055) {
    if (!this.ac || this.muted) return;
    const ac = this.ac, t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = this.noise;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 7.5;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 0.035);
  }

  pulseTone(freq = 740, dur = 0.07, gain = 0.03) {
    if (!this.ac || this.muted) return;
    const ac = this.ac, t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.01);
  }

  sinkholeZap() {
    if (!this.ac || this.muted) return;
    const ac = this.ac, t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(360, t);
    o.frequency.exponentialRampToValueAtTime(88, t + 0.09);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.11);
  }

  ackChord() {
    if (!this.ac || this.muted) return;
    this.pulseTone(587.33, 0.11, 0.026);
    setTimeout(() => this.pulseTone(880.0, 0.14, 0.024), 55);
  }

  dispose() {
    this.muted = true;
    if (!this.ac) return;
    try {
      const ac = this.ac;
      this.ac = null;
      ac.close().catch(() => {});
    } catch (_) {}
  }
}
