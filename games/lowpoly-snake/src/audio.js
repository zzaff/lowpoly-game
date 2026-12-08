import { clamp } from "./utils.js";

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = localStorage.getItem("lowpoly-snake-muted") === "1";
    this.lastBoost = 0;
  }

  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.18;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
  }

  setMuted(muted) {
    this.muted = muted;
    localStorage.setItem("lowpoly-snake-muted", muted ? "1" : "0");
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.18, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    if (!this.muted) this.click();
    return this.muted;
  }

  tone({ freq = 440, endFreq = null, type = "sine", duration = 0.12, gain = 0.08, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  click() {
    this.unlock();
    this.tone({ freq: 660, endFreq: 880, type: "square", duration: 0.05, gain: 0.035 });
  }

  eat(value = 1) {
    this.unlock();
    const base = 430 + Math.min(12, value) * 28;
    this.tone({ freq: base, endFreq: base * 1.45, type: "triangle", duration: 0.09, gain: 0.07 });
    this.tone({ freq: base * 1.5, endFreq: base * 1.9, type: "sine", duration: 0.08, gain: 0.04, delay: 0.055 });
  }

  boost() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBoost < 0.22) return;
    this.lastBoost = now;
    this.tone({ freq: 150, endFreq: 70, type: "sawtooth", duration: 0.16, gain: 0.025 });
  }

  death() {
    this.unlock();
    this.tone({ freq: 240, endFreq: 55, type: "sawtooth", duration: 0.55, gain: 0.09 });
    this.tone({ freq: 120, endFreq: 42, type: "triangle", duration: 0.7, gain: 0.06, delay: 0.06 });
  }

  coin() {
    this.unlock();
    this.tone({ freq: 880, endFreq: 1180, type: "sine", duration: 0.08, gain: 0.045 });
  }

  bonus() {
    this.unlock();
    this.tone({ freq: 620, endFreq: 980, type: "triangle", duration: 0.14, gain: 0.05 });
    this.tone({ freq: 980, endFreq: 1320, type: "sine", duration: 0.1, gain: 0.03, delay: 0.08 });
  }

  gem() {
    this.unlock();
    this.tone({ freq: 720, endFreq: 1440, type: "sine", duration: 0.18, gain: 0.05 });
  }

  challenge() {
    this.unlock();
    this.tone({ freq: 520, endFreq: 660, type: "triangle", duration: 0.1, gain: 0.05 });
    this.tone({ freq: 660, endFreq: 820, type: "triangle", duration: 0.1, gain: 0.05, delay: 0.09 });
    this.tone({ freq: 820, endFreq: 1040, type: "sine", duration: 0.14, gain: 0.04, delay: 0.18 });
  }

  levelUp() {
    this.unlock();
    this.tone({ freq: 440, endFreq: 880, type: "square", duration: 0.12, gain: 0.045 });
    this.tone({ freq: 660, endFreq: 1320, type: "sine", duration: 0.18, gain: 0.05, delay: 0.1 });
  }

  win() {
    this.unlock();
    this.tone({ freq: 520, endFreq: 780, type: "triangle", duration: 0.14, gain: 0.06 });
    this.tone({ freq: 780, endFreq: 1040, type: "triangle", duration: 0.14, gain: 0.06, delay: 0.12 });
    this.tone({ freq: 1040, endFreq: 1560, type: "sine", duration: 0.24, gain: 0.05, delay: 0.24 });
  }

  spawn() {
    this.unlock();
    this.tone({ freq: 420, endFreq: 760, type: "sine", duration: 0.16, gain: 0.045 });
  }

  setVolume(value) {
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(clamp(value, 0, 1) * 0.18, this.ctx.currentTime, 0.03);
  }
}
