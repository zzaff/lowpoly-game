/* Paper.io 2 中文版 · WebAudio 合成音效与背景音乐 */
(function () {
  'use strict';

  class AudioManager {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.musicVol = 0.55;
      this.sfxVol = 0.75;
      this.musicTimer = null;
      this.musicStep = 0;
      this.nextNoteTime = 0;
      this.musicRunning = false;
      this.muted = false;
    }

    init() {
      if (this.ctx) { this.resume(); return; }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.master.connect(this.ctx.destination);
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicVol * 0.34;
        this.musicGain.connect(this.master);
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVol * 0.8;
        this.sfxGain.connect(this.master);
      } catch (e) { this.ctx = null; }
    }

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
    }

    setVolumes(music, sfx) {
      this.musicVol = Math.max(0, Math.min(1, music));
      this.sfxVol = Math.max(0, Math.min(1, sfx));
      if (this.musicGain) this.musicGain.gain.value = this.musicVol * 0.34;
      if (this.sfxGain) this.sfxGain.gain.value = this.sfxVol * 0.8;
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
      return this.muted;
    }

    _tone(opt) {
      if (!this.ctx || !this.sfxGain) return;
      const o = Object.assign({ freq: 440, endFreq: null, type: 'sine', dur: 0.15, vol: 0.25, delay: 0, dest: this.sfxGain, attack: 0.006 }, opt);
      const t = this.ctx.currentTime + o.delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = o.type;
      osc.frequency.setValueAtTime(o.freq, t);
      if (o.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.endFreq), t + o.dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.vol, t + o.attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      osc.connect(g); g.connect(o.dest);
      osc.start(t); osc.stop(t + o.dur + 0.03);
    }

    _noise(dur, vol, freq, delay, q) {
      if (!this.ctx || !this.sfxGain) return;
      const t = this.ctx.currentTime + (delay || 0);
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const filt = this.ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = freq || 1200; filt.Q.value = q || 0.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filt); filt.connect(g); g.connect(this.sfxGain);
      src.start(t);
    }

    play(name) {
      if (!this.ctx) this.init();
      if (!this.ctx || this.muted) return;
      this.resume();
      switch (name) {
        case 'click':
          this._tone({ freq: 620, endFreq: 860, type: 'sine', dur: 0.07, vol: 0.16 });
          break;
        case 'back':
          this._tone({ freq: 560, endFreq: 360, type: 'sine', dur: 0.09, vol: 0.14 });
          break;
        case 'capture':
          [523, 659, 784, 1047].forEach((f, i) => this._tone({ freq: f, type: 'triangle', dur: 0.2, vol: 0.16, delay: i * 0.055 }));
          this._tone({ freq: 1319, type: 'sine', dur: 0.24, vol: 0.08, delay: 0.18 });
          break;
        case 'bigCapture':
          [523, 659, 784, 1047, 1319].forEach((f, i) => this._tone({ freq: f, type: 'triangle', dur: 0.26, vol: 0.17, delay: i * 0.055 }));
          this._tone({ freq: 1568, type: 'sine', dur: 0.35, vol: 0.09, delay: 0.3 });
          break;
        case 'kill':
          this._tone({ freq: 300, endFreq: 70, type: 'sawtooth', dur: 0.2, vol: 0.2 });
          this._tone({ freq: 920, endFreq: 660, type: 'square', dur: 0.13, vol: 0.1, delay: 0.04 });
          this._noise(0.16, 0.22, 800, 0.02, 0.7);
          break;
        case 'death':
          [440, 349, 277, 196].forEach((f, i) => this._tone({ freq: f, endFreq: f * 0.82, type: 'sawtooth', dur: 0.22, vol: 0.13, delay: i * 0.11 }));
          this._noise(0.35, 0.18, 300, 0.02, 0.5);
          break;
        case 'coin':
          this._tone({ freq: 988, type: 'triangle', dur: 0.08, vol: 0.16 });
          this._tone({ freq: 1319, type: 'triangle', dur: 0.16, vol: 0.16, delay: 0.055 });
          break;
        case 'gem':
          [1175, 1568, 2093].forEach((f, i) => this._tone({ freq: f, type: 'sine', dur: 0.16, vol: 0.12, delay: i * 0.05 }));
          break;
        case 'countdown':
          this._tone({ freq: 440, type: 'square', dur: 0.12, vol: 0.12 });
          break;
        case 'go':
          this._tone({ freq: 880, type: 'square', dur: 0.3, vol: 0.14 });
          this._tone({ freq: 1320, type: 'triangle', dur: 0.36, vol: 0.12, delay: 0.05 });
          break;
        case 'shield':
          this._tone({ freq: 480, endFreq: 1100, type: 'sine', dur: 0.32, vol: 0.15 });
          break;
        case 'purchase':
          [659, 784, 988, 1319].forEach((f, i) => this._tone({ freq: f, type: 'triangle', dur: 0.18, vol: 0.15, delay: i * 0.06 }));
          break;
        case 'deny':
          this._tone({ freq: 190, endFreq: 130, type: 'sawtooth', dur: 0.2, vol: 0.12 });
          break;
        case 'revive':
          this._tone({ freq: 300, endFreq: 980, type: 'triangle', dur: 0.45, vol: 0.15 });
          [784, 1047, 1319].forEach((f, i) => this._tone({ freq: f, type: 'sine', dur: 0.2, vol: 0.1, delay: 0.25 + i * 0.06 }));
          break;
        case 'win':
          [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this._tone({ freq: f, type: 'triangle', dur: 0.32, vol: 0.16, delay: i * 0.09 }));
          this._noise(0.4, 0.12, 2400, 0.5, 0.6);
          break;
        case 'tick':
          this._tone({ freq: 740, type: 'sine', dur: 0.05, vol: 0.1 });
          break;
        default: break;
      }
    }

    /* --- 循环背景音乐：轻快的合成流行琶音 --- */
    startMusic() {
      if (!this.ctx) this.init();
      if (!this.ctx || this.musicRunning) return;
      this.musicRunning = true;
      this.nextNoteTime = this.ctx.currentTime + 0.12;
      this.musicStep = 0;
      this.musicTimer = setInterval(() => this._scheduleMusic(), 90);
    }

    stopMusic() {
      this.musicRunning = false;
      if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
    }

    _scheduleMusic() {
      if (!this.ctx || !this.musicRunning) return;
      const stepDur = 0.205; // ~146 BPM 的八分音符
      while (this.nextNoteTime < this.ctx.currentTime + 0.35) {
        this._musicStep(this.musicStep, this.nextNoteTime, stepDur);
        this.musicStep++;
        this.nextNoteTime += stepDur;
      }
    }

    _musicStep(step, time, dur) {
      const chords = [
        { bass: 130.81, notes: [261.63, 329.63, 392.0, 523.25, 659.25] }, // C
        { bass: 110.0, notes: [220.0, 261.63, 329.63, 440.0, 523.25] },   // Am
        { bass: 87.31, notes: [174.61, 220.0, 261.63, 349.23, 440.0] },    // F
        { bass: 98.0, notes: [196.0, 246.94, 293.66, 392.0, 493.88] }      // G
      ];
      const bar = Math.floor(step / 8) % 4;
      const s = step % 8;
      const ch = chords[bar];
      const out = this.musicGain;
      const delay = Math.max(0, time - this.ctx.currentTime);
      const tone = (freq, d, v, type, opt) => this._tone(Object.assign({ freq, type: type || 'triangle', dur: d, vol: v, delay, dest: out }, opt || {}));
      // 低音
      if (s === 0 || s === 4) tone(ch.bass, 0.34, 0.12, 'triangle', { endFreq: ch.bass * 0.92 });
      if (s === 2 || s === 6) tone(ch.bass * 1.5, 0.18, 0.06, 'sine');
      // 琶音
      const arpPattern = [0, 2, 1, 3, 2, 4, 3, 2];
      if (s !== 7 || bar % 2 === 1) {
        const note = ch.notes[arpPattern[s] % ch.notes.length];
        tone(note * 2, 0.13, s === 0 || s === 4 ? 0.075 : 0.055, 'triangle');
        if (s % 2 === 0) tone(note * 4, 0.08, 0.018, 'sine');
      }
      // 主旋律（第 2、4 小节更明显）
      const melody = {
        0: [4, null, 3, 4, 2, null, 3, null], 1: [4, 3, 2, 3, null, 1, 2, null],
        2: [3, null, 4, 3, 2, 3, 1, null], 3: [2, 3, 4, null, 3, 2, 1, 2]
      }[bar];
      const m = melody[s];
      if (m != null) tone(ch.notes[m] * 2, 0.24, 0.04, 'sine', { attack: 0.02 });
      // 轻打击
      if (s === 0 || s === 4) this._musicPerc(time, 140, 0.11, 'sine');
      if (s === 2 || s === 6) this._musicNoise(time, 0.03, 0.025, 5200);
    }

    _musicPerc(time, freq, vol, type) {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, time);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.45), time + 0.12);
      g.gain.setValueAtTime(vol, time); g.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
      osc.connect(g); g.connect(this.musicGain); osc.start(time); osc.stop(time + 0.16);
    }
    _musicNoise(time, dur, vol, freq) {
      if (!this.ctx) return;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq;
      const g = this.ctx.createGain(); g.gain.value = vol;
      src.connect(f); f.connect(g); g.connect(this.musicGain); src.start(time);
    }
  }

  window.PaperAudio = new AudioManager();
})();
