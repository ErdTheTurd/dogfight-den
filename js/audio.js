/**
 * All sound is synthesized here. Nothing is sampled from another game.
 * Nodes for one-shots are created on the event (rare). The engine drone
 * is a single oscillator for the life of the context.
 */

export class AudioBus {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engine = null;
    this.engineGain = null;
    this.noise = null;
    this.muted = false;
    this.lastBoom = 0;
    this.lastGun = 0;
    this.lastTag = 0;
    this.started = false;
  }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0.42;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 10;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    master.connect(comp);
    comp.connect(ctx.destination);

    const seconds = 1;
    const noise = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let n = 0;
    for (let i = 0; i < data.length; i++) {
      n = (n + 0.17) % 1;
      // deterministic-ish noise from a congruential step, not Math.random in a loop of audio events
      const v = Math.sin(i * 12.9898) * 43758.5453;
      data[i] = (v - Math.floor(v)) * 2 - 1;
    }

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = 58;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 240;
    filter.Q.value = 0.7;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    osc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(master);
    osc.start();

    this.ctx = ctx;
    this.master = master;
    this.noise = noise;
    this.engine = osc;
    this.filter = filter;
    this.engineGain = engineGain;
    this.started = true;
    this.applyMute();
  }

  resume() {
    this.ensure();
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }

  setMuted(muted) {
    this.muted = muted;
    this.applyMute();
  }

  applyMute() {
    if (!this.master || !this.ctx) return;
    const g = this.muted ? 0 : 0.42;
    this.master.gain.setTargetAtTime(g, this.ctx.currentTime, 0.03);
  }

  engineAt(speed, burning, alive) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const norm = speed / 300;
    const f = alive ? 46 + norm * 26 + (burning ? 34 : 0) : 40;
    this.engine.frequency.setTargetAtTime(f, t, 0.08);
    this.filter.frequency.setTargetAtTime(alive ? 180 + norm * 140 + (burning ? 80 : 0) : 80, t, 0.08);
    const g = alive ? 0.045 + (burning ? 0.02 : 0) : 0;
    this.engineGain.gain.setTargetAtTime(g, t, 0.06);
  }

  gun(quiet) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    if (t - this.lastGun < 0.045) return;
    this.lastGun = t;
    this.noiseBurst(t, quiet ? 680 : 1100, 0.7, 0.055, quiet ? 0.05 : 0.14, "bandpass");
    this.tone(t, quiet ? 180 : 240, 90, 0.04, "square", quiet ? 0.02 : 0.04);
  }

  tag() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    if (t - this.lastTag < 0.05) return;
    this.lastTag = t;
    this.tone(t, 920, 540, 0.045, "square", 0.04);
  }

  hit() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 420, 0.8, 0.07, 0.12, "highpass");
  }

  boom(big) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    if (t - this.lastBoom < 0.06) return;
    this.lastBoom = t;
    this.noiseBurst(t, big ? 180 : 320, 0.6, big ? 0.42 : 0.22, big ? 0.28 : 0.14, "lowpass");
    this.tone(t, big ? 130 : 180, big ? 40 : 70, big ? 0.38 : 0.2, "sine", big ? 0.12 : 0.06);
  }

  pickup() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.tone(t, 523, 523, 0.07, "triangle", 0.05);
    this.tone(t + 0.07, 659, 659, 0.07, "triangle", 0.05);
    this.tone(t + 0.14, 784, 784, 0.1, "triangle", 0.05);
  }

  missile() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 500, 0.5, 0.18, 0.08, "bandpass");
    this.tone(t, 220, 440, 0.16, "sawtooth", 0.03);
  }

  death() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.boom(true);
    this.tone(t, 196, 70, 0.45, "triangle", 0.07);
  }

  takeoff() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.tone(t, 196, 392, 0.18, "triangle", 0.05);
  }

  click() {
    if (!this.ctx || this.muted) return;
    this.tone(this.ctx.currentTime, 660, 440, 0.04, "square", 0.03);
  }

  tone(t, f0, f1, dur, type, gain) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noiseBurst(t, freq, q, dur, gain, type) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (type === "lowpass") f.frequency.exponentialRampToValueAtTime(80, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    const offset = (t * 17) % 0.5;
    src.start(t, offset);
    src.stop(t + dur + 0.02);
  }
}
