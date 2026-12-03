// Tactile Mechanical Foley & Playful Percussive Synth Engine for the Diorama.
// Synthesises laptop hinge clicks, EV traction-motor whine, wooden bookcase
// domino clacks, window breeze, AI bubble bloops, and cast-iron barbell clinks.
// Starts muted by default; zero external audio files.

export class DioramaAudio {
  constructor() {
    this.muted = true;
    this.ac = null;
    this.master = null;
    this.noise = null;
    this.evOsc = null;
    this.evGain = null;
    this.lastAct = -1;
  }

  init() {
    if (this.ac) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = (this.ac = new AC());

    this.master = ac.createGain();
    this.master.gain.value = 0;
    this.master.connect(ac.destination);

    // Short noise buffer for crisp mechanical clicks, air whooshes, and wood transients
    this.noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.5), ac.sampleRate);
    const ch = this.noise.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;

    // Continuous subtle EV traction inverter whine (only audible during Act 2!)
    const ev = ac.createOscillator();
    const ev2 = ac.createOscillator();
    const evFilter = ac.createBiquadFilter();
    const evG = ac.createGain();
    ev.type = 'sawtooth';
    ev2.type = 'triangle';
    ev.frequency.value = 340;
    ev2.frequency.value = 682;
    evFilter.type = 'bandpass';
    evFilter.frequency.value = 950;
    evFilter.Q.value = 3.2;
    evG.gain.value = 0.0001;
    ev.connect(evFilter);
    ev2.connect(evFilter);
    evFilter.connect(evG).connect(this.master);
    ev.start();
    ev2.start();
    this.evOsc = ev;
    this.evOsc2 = ev2;
    this.evGain = evG;
  }

  setMuted(muted) {
    this.muted = muted;
    if (!muted) {
      this.init();
      if (!this.ac) return;
      this.ac.resume();
      this.master.gain.setTargetAtTime(0.65, this.ac.currentTime, 0.08);
      this.playWoodClick(900, 0.06);
    } else if (this.ac) {
      this.master.gain.setTargetAtTime(0, this.ac.currentTime, 0.06);
    }
  }

  update(rawProgress, velocity = 0) {
    if (!this.ac || this.muted) return;
    const p = ((rawProgress % 8) + 8) % 8;
    const act = Math.floor(p);

    // Continuous E135 electric motor whine during Act 2 (1.0 -> 2.05)
    const onTrack = p > 0.98 && p < 2.08;
    const targetEv = onTrack ? 0.032 : 0.0001;
    this.evGain.gain.setTargetAtTime(targetEv, this.ac.currentTime, 0.08);
    if (onTrack) {
      const pitch = 310 + ((p - 1.0) * 210) + Math.abs(velocity) * 40;
      this.evOsc.frequency.setTargetAtTime(pitch, this.ac.currentTime, 0.06);
      this.evOsc2.frequency.setTargetAtTime(pitch * 2.005, this.ac.currentTime, 0.06);
    }

    if (act !== this.lastAct) {
      this.lastAct = act;
      this.triggerActFoley(act);
    }
  }

  triggerActFoley(act) {
    if (!this.ac || this.muted) return;
    switch (act) {
      case 0: // Act 1: Laptop hinge snap + warm marimba fifth
        this.playWoodClick(680, 0.09);
        this.playMarimba(392.0, 0);
        this.playMarimba(587.33, 0.07);
        break;
      case 1: // Act 2: Portal whoosh onto Silverstone
        this.playWhoosh(0.38, 1200);
        break;
      case 2: // Act 3: Pit-garage socket ratchet clicks
        [0, 0.055, 0.11].forEach(d => this.playWoodClick(1450, 0.06, d));
        break;
      case 3: // Act 4: 5 staggered walnut bookcase domino clacks!
        [0, 0.055, 0.11, 0.165, 0.22].forEach((d, i) => {
          this.playWoodClick(420 + i * 55, 0.11, d);
        });
        break;
      case 4: // Act 5: Window casement breeze + airy sky bell
        this.playWhoosh(0.55, 780);
        this.playMarimba(659.25, 0.08);
        this.playMarimba(987.77, 0.16);
        break;
      case 5: // Act 6: Playful AI speech-bubble bloops!
        this.playBloop(340, 680, 0);
        this.playBloop(440, 880, 0.11);
        break;
      case 6: // Act 7: Heavy cast-iron Olympic weight plate metallic clink!
        this.playIronClink();
        break;
      case 7: // Act 8: Crisp tactile switch snap back onto VivoBook desk
        this.playWoodClick(1120, 0.08, 0);
        this.playMarimba(523.25, 0.06);
        break;
    }
  }

  playWoodClick(freq = 600, gain = 0.09, delay = 0) {
    if (!this.ac || this.muted) return;
    const ac = this.ac, t = ac.currentTime + delay;
    const src = ac.createBufferSource();
    src.buffer = this.noise;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 6.5;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 0.065);
  }

  playMarimba(freq, delay = 0) {
    if (!this.ac || this.muted) return;
    const ac = this.ac, t = ac.currentTime + delay;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.075, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.38);
  }

  playBloop(f0, f1, delay = 0) {
    if (!this.ac || this.muted) return;
    const ac = this.ac, t = ac.currentTime + delay;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + 0.09);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.085, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.15);
  }

  playWhoosh(dur = 0.4, peakFreq = 900) {
    if (!this.ac || this.muted) return;
    const ac = this.ac, t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = this.noise;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(240, t);
    bp.frequency.exponentialRampToValueAtTime(peakFreq, t + dur * 0.45);
    bp.frequency.exponentialRampToValueAtTime(280, t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  playIronClink() {
    if (!this.ac || this.muted) return;
    const ac = this.ac, t = ac.currentTime;
    // Inharmonic metallic partials for realistic Olympic iron plate clink + low thud
    [118, 842, 1318, 2190].forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.value = f;
      const amp = i === 0 ? 0.12 : 0.038 / i;
      const decay = i === 0 ? 0.18 : 0.32;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(amp, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + decay + 0.03);
    });
  }

  playTick() {
    this.playWoodClick(1300, 0.035, 0);
  }

  dispose() {
    this.muted = true;
    if (!this.ac) return;
    try {
      this.master.gain.setTargetAtTime(0, this.ac.currentTime, 0.05);
      const ac = this.ac;
      this.ac = null;
      setTimeout(() => ac.close().catch(() => {}), 250);
    } catch (_) {}
  }
}
