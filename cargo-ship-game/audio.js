/* ==========================================================================
   audio.js — Procedural Web Audio API Sound & Music Engine
   ========================================================================== */
(function (global) {
  'use strict';

  class SoundManager {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;

      this.enabled = true;
      this.musicVolume = 0.55;
      this.sfxVolume = 0.75;

      this.unlocked = false;
      this.oceanSource = null;
      this.oceanFilter = null;
      this.oceanGain = null;
      this.oceanIntensity = 0.25;

      this.musicInterval = null;
      this.musicPlaying = false;
      this.musicStep = 0;
      this.lastWarningTime = 0;
      this.lastCollisionTime = 0;
    }

    init() {
      if (this.ctx) return;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyVolumes();
      this.startOceanLoop();
    }

    unlock() {
      if (!this.ctx) this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
    }

    applyVolumes() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const master = this.enabled ? 1.0 : 0.0;
      this.masterGain.gain.setTargetAtTime(master, now, 0.04);
      this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.04);
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.04);
    }

    setSettings({ soundEnabled, musicVolume, sfxVolume }) {
      if (typeof soundEnabled === 'boolean') this.enabled = soundEnabled;
      if (typeof musicVolume === 'number') this.musicVolume = Math.max(0, Math.min(1, musicVolume));
      if (typeof sfxVolume === 'number') this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
      this.applyVolumes();
    }

    setOceanIntensity(intensity) {
      this.oceanIntensity = Math.max(0.1, Math.min(1.0, intensity));
      if (this.ctx && this.oceanFilter && this.oceanGain) {
        const now = this.ctx.currentTime;
        this.oceanFilter.frequency.setTargetAtTime(260 + this.oceanIntensity * 520, now, 0.3);
        this.oceanGain.gain.setTargetAtTime(0.06 + this.oceanIntensity * 0.14, now, 0.3);
      }
    }

    startOceanLoop() {
      if (!this.ctx || this.oceanSource) return;
      // Generate 3 seconds of smooth brown-ish ocean noise buffer
      const bufferSize = this.ctx.sampleRate * 3;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.025 * white) / 1.025;
        data[i] = lastOut * 3.2;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      // Slow LFO to simulate wave swells
      const lfo = this.ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.16;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      const gain = this.ctx.createGain();
      gain.gain.value = 0.08;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      src.start();
      lfo.start();

      this.oceanSource = src;
      this.oceanFilter = filter;
      this.oceanGain = gain;
    }

    startMenuMusic() {
      this.unlock();
      if (!this.ctx || this.musicPlaying) return;
      this.musicPlaying = true;
      // Gentle nautical chord arpeggio (C major 9 / F major 7 / G6 / Am7)
      const scale = [
        261.63, 329.63, 392.00, 493.88,
        220.00, 261.63, 329.63, 392.00,
        174.61, 220.00, 261.63, 349.23,
        196.00, 246.94, 293.66, 392.00
      ];

      this.musicInterval = setInterval(() => {
        if (!this.ctx || !this.enabled || !this.musicPlaying || this.ctx.state !== 'running') return;
        const freq = scale[this.musicStep % scale.length];
        this.musicStep++;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(0.08, now + 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.9);
      }, 520);
    }

    stopMenuMusic() {
      this.musicPlaying = false;
      if (this.musicInterval) {
        clearInterval(this.musicInterval);
        this.musicInterval = null;
      }
    }

    playTone(freq, duration, type = 'sine', volume = 0.25, slideTo = null) {
      if (!this.ctx || !this.enabled) return;
      if (this.ctx.state === 'suspended') return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playNoiseBurst(duration, filterFreq = 800, volume = 0.25) {
      if (!this.ctx || !this.enabled || this.ctx.state === 'suspended') return;
      const now = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(volume, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
    }

    playClick() {
      this.unlock();
      this.playTone(540, 0.06, 'sine', 0.14, 680);
    }

    playSelect() {
      this.unlock();
      this.playTone(420, 0.09, 'triangle', 0.22, 620);
    }

    playLoad() {
      this.unlock();
      // Metallic latch + deep cargo thud
      this.playTone(130, 0.18, 'triangle', 0.35, 65);
      this.playTone(520, 0.11, 'sine', 0.15, 760);
    }

    playCollision(intensity = 0.5) {
      if (!this.ctx || !this.enabled) return;
      const nowMs = performance.now();
      if (nowMs - this.lastCollisionTime < 110) return;
      this.lastCollisionTime = nowMs;
      const vol = Math.min(0.35, Math.max(0.05, intensity * 0.28));
      this.playTone(145, 0.14, 'square', vol * 0.45, 72);
      this.playNoiseBurst(0.11, 420, vol);
    }

    playWarning() {
      if (!this.ctx || !this.enabled) return;
      const nowMs = performance.now();
      if (nowMs - this.lastWarningTime < 1400) return;
      this.lastWarningTime = nowMs;
      this.playTone(680, 0.16, 'sawtooth', 0.15);
      setTimeout(() => this.playTone(520, 0.18, 'sawtooth', 0.13), 180);
    }

    playSplash() {
      this.unlock();
      this.playNoiseBurst(0.55, 650, 0.38);
      this.playTone(220, 0.28, 'sine', 0.18, 70);
    }

    playSinking() {
      this.unlock();
      this.playTone(140, 1.3, 'sawtooth', 0.25, 42);
      this.playNoiseBurst(1.2, 320, 0.35);
    }

    playVictory() {
      this.unlock();
      const notes = [392.0, 493.88, 587.33, 783.99];
      notes.forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.28, 'triangle', 0.25), idx * 115);
      });
    }

    playGameOver() {
      this.unlock();
      const notes = [311.13, 277.18, 246.94, 185.0];
      notes.forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.32, 'sawtooth', 0.2), idx * 140);
      });
    }
  }

  global.CargoGame = global.CargoGame || {};
  global.CargoGame.SoundManager = SoundManager;
})(window);
