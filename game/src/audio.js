// Ember Clash — procedural sound effects (spec section 8).
// WebAudio, synthesised on the fly; no audio files.
// unlockAudio() lives here (not in input code). Every call is guarded:
// in a headless / audio-less environment all calls fail silently.

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
  }

  unlockAudio() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      this.unlocked = true;
    } catch {
      // No audio environment (headless screenshots): stay silent.
    }
  }

  _noiseBuffer(seconds) {
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _tone({ type = 'sine', from = 440, to = null, dur = 0.1, vol = 0.2, when = 0 }) {
    if (!this.ctx || !this.unlocked) return;
    try {
      const t0 = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t0);
      if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch { /* silent */ }
  }

  _noise({ dur = 0.1, vol = 0.2, freq = 1200, type = 'bandpass', when = 0 }) {
    if (!this.ctx || !this.unlocked) return;
    try {
      const t0 = this.ctx.currentTime + when;
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer(dur + 0.05);
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter).connect(gain).connect(this.ctx.destination);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    } catch { /* silent */ }
  }

  punch() { // light punch: short noise + low triangle sliding down
    this._noise({ dur: 0.07, vol: 0.25, freq: 900 });
    this._tone({ type: 'triangle', from: 220, to: 90, dur: 0.09, vol: 0.25 });
  }

  kick() { // heavy kick: longer and lower
    this._noise({ dur: 0.14, vol: 0.3, freq: 500 });
    this._tone({ type: 'triangle', from: 160, to: 55, dur: 0.16, vol: 0.3 });
  }

  block() { // guard: high square blip + high noise
    this._tone({ type: 'square', from: 1400, to: 1100, dur: 0.06, vol: 0.12 });
    this._noise({ dur: 0.05, vol: 0.15, freq: 3200, type: 'highpass' });
  }

  jump() { this._noise({ dur: 0.12, vol: 0.12, freq: 700 }); }

  land() { this._noise({ dur: 0.08, vol: 0.18, freq: 300, type: 'lowpass' }); }

  fireball() { // sawtooth sliding up + noise
    this._tone({ type: 'sawtooth', from: 300, to: 900, dur: 0.25, vol: 0.15 });
    this._noise({ dur: 0.2, vol: 0.12, freq: 1800 });
  }

  rush() { // noise + sawtooth sliding down
    this._noise({ dur: 0.22, vol: 0.22, freq: 900 });
    this._tone({ type: 'sawtooth', from: 500, to: 140, dur: 0.22, vol: 0.14 });
  }

  ko() { // long low sine + noise
    this._tone({ type: 'sine', from: 110, to: 40, dur: 0.9, vol: 0.35 });
    this._noise({ dur: 0.5, vol: 0.2, freq: 400, type: 'lowpass' });
  }

  bell() { // round bell: 880 then 1320 sine
    this._tone({ type: 'sine', from: 880, dur: 0.35, vol: 0.2 });
    this._tone({ type: 'sine', from: 1320, dur: 0.5, vol: 0.18, when: 0.28 });
  }

  ui() { // interface: short sine sliding up
    this._tone({ type: 'sine', from: 600, to: 900, dur: 0.08, vol: 0.15 });
  }

  deny() { // not enough meter: a soft low blip
    this._tone({ type: 'sine', from: 180, to: 140, dur: 0.1, vol: 0.15 });
  }

  // Combat calls sounds by name; unknown names are ignored.
  play(name) {
    const fn = this[name];
    if (typeof fn === 'function') fn.call(this);
  }
}
