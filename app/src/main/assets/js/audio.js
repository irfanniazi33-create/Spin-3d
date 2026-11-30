/**
 * Procedural Web Audio API sound & music engine (100% offline, zero audio files).
 */
(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.sfxGain = null;
      this.musicGain = null;
      this.noiseBuffer = null;
      this.muted = false;
      this.sfxVol = 0.8;
      this.musicVol = 0.45;
      this._musicTimer = null;
      this._step = 0;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
      this._applyVolumes();
      this._buildNoiseBuffer();
      this.startMusic();
    }

    unlock() {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    setVolumes({ muted, sfxVol, musicVol }) {
      if (typeof muted === 'boolean') this.muted = muted;
      if (typeof sfxVol === 'number') this.sfxVol = sfxVol;
      if (typeof musicVol === 'number') this.musicVol = musicVol;
      this._applyVolumes();
    }

    _applyVolumes() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.sfxVol, now, 0.02);
      this.musicGain.gain.setTargetAtTime(this.muted ? 0 : this.musicVol * 0.35, now, 0.03);
    }

    _buildNoiseBuffer() {
      const rate = this.ctx.sampleRate;
      const len = Math.floor(rate * 0.5);
      const buf = this.ctx.createBuffer(1, len, rate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    _tone(freq, endFreq, duration, type = 'triangle', gainPeak = 0.25, dest = null, delay = 0) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainPeak, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(g);
      g.connect(dest || this.sfxGain);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    }

    _noise(duration, filterFreq, filterType = 'bandpass', gainPeak = 0.3, delay = 0) {
      if (!this.ctx || this.muted || !this.noiseBuffer) return;
      const t = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gainPeak, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      src.start(t);
      src.stop(t + duration + 0.02);
    }

    playSpinTick(speedNorm = 0.6) {
      const pitch = 380 + speedNorm * 420;
      this._tone(pitch, pitch * 0.6, 0.045, 'triangle', 0.22);
    }

    playTargetLock() {
      this._tone(220, 440, 0.14, 'sawtooth', 0.2);
      this._tone(587, 880, 0.26, 'square', 0.18, null, 0.1);
    }

    playCountdownBeep(final = false) {
      this._tone(final ? 880 : 520, final ? 920 : 500, final ? 0.22 : 0.09, 'sine', 0.24);
    }

    playShot(weaponId, distanceScale = 1.0) {
      if (!this.ctx || this.muted) return;
      const vol = Math.max(0.15, Math.min(1, distanceScale));
      switch (weaponId) {
        case 'pistol':
          this._noise(0.09, 1400, 'bandpass', 0.32 * vol);
          this._tone(340, 90, 0.08, 'triangle', 0.28 * vol);
          break;
        case 'ar1':
          this._noise(0.11, 1100, 'bandpass', 0.36 * vol);
          this._tone(240, 75, 0.09, 'sawtooth', 0.22 * vol);
          break;
        case 'ar2':
          this._noise(0.075, 1800, 'highpass', 0.28 * vol);
          this._tone(420, 140, 0.06, 'square', 0.16 * vol);
          break;
        case 'ar3':
          this._noise(0.16, 850, 'lowpass', 0.48 * vol);
          this._tone(190, 48, 0.15, 'sawtooth', 0.34 * vol);
          break;
        case 'sg1':
          this._noise(0.24, 900, 'lowpass', 0.62 * vol);
          this._tone(140, 40, 0.2, 'triangle', 0.42 * vol);
          this._tone(620, 420, 0.045, 'square', 0.12 * vol, null, 0.28);
          this._tone(740, 520, 0.045, 'square', 0.12 * vol, null, 0.36);
          break;
        case 'sg2':
          this._noise(0.28, 760, 'lowpass', 0.72 * vol);
          this._tone(115, 34, 0.24, 'sawtooth', 0.48 * vol);
          break;
        default:
          this._noise(0.1, 1200, 'bandpass', 0.3 * vol);
      }
      if (distanceScale > 0.75) {
        // Subtle brass shell clink
        this._tone(2100, 1600, 0.03, 'sine', 0.05 * vol, null, 0.14);
      }
    }

    playReload() {
      this._tone(480, 320, 0.06, 'square', 0.15);
      this._tone(660, 880, 0.08, 'triangle', 0.18, null, 0.25);
    }

    playSwitch() {
      this._tone(320, 520, 0.05, 'triangle', 0.12);
    }

    playScope(inScope) {
      this._tone(inScope ? 420 : 620, inScope ? 680 : 380, 0.06, 'sine', 0.11);
    }

    playPunch(hit = false) {
      this._noise(0.08, 600, 'bandpass', 0.22);
      if (hit) {
        this._tone(190, 65, 0.12, 'triangle', 0.4);
      }
    }

    playHit(isKill = false, isHeadshot = false) {
      if (isHeadshot) {
        this._tone(1480, 1980, 0.09, 'triangle', 0.3);
        this._tone(2200, 2600, 0.12, 'sine', 0.25, null, 0.04);
      }
      if (isKill) {
        this._tone(520, 180, 0.25, 'sawtooth', 0.24);
        this._tone(784, 1046, 0.16, 'triangle', 0.24, null, 0.06);
      } else if (!isHeadshot) {
        this._tone(950, 1250, 0.055, 'sine', 0.2);
      }
    }

    playJump() {
      this._tone(210, 440, 0.12, 'sine', 0.16);
    }

    playEmote() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this._tone(n, n, 0.12, 'triangle', 0.2, null, idx * 0.12);
      });
    }

    playRoundWin() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this._tone(n, n * 1.01, 0.18, 'triangle', 0.22, null, idx * 0.09);
      });
    }

    playUnlock() {
      const notes = [659.25, 880, 1174.66, 1567.98];
      notes.forEach((n, idx) => {
        this._tone(n, n, 0.15, 'triangle', 0.2, null, idx * 0.07);
      });
    }

    playLevelUp() {
      const notes = [587.33, 739.99, 880, 1174.66];
      notes.forEach((n, idx) => {
        this._tone(n, n, 0.22, 'square', 0.18, null, idx * 0.1);
      });
    }

    startMusic() {
      if (this._musicTimer) return;
      const bass = [130.81, 130.81, 164.81, 196.0, 146.83, 146.83, 196.0, 164.81];
      const lead = [523.25, 0, 659.25, 587.33, 523.25, 0, 783.99, 659.25];
      this._musicTimer = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.musicVol <= 0.01) return;
        const i = this._step % bass.length;
        this._step++;
        this._tone(bass[i], bass[i] * 0.98, 0.2, 'triangle', 0.22, this.musicGain);
        if (lead[i] > 0 && Math.random() > 0.2) {
          this._tone(lead[i], lead[i], 0.14, 'sine', 0.12, this.musicGain, 0.02);
        }
      }, 260);
    }

    pause() {
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend();
      }
    }

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }
  }

  window.SoundEngine = new SoundEngine();
})();
