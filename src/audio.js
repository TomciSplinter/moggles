// Tiny WebAudio kit: one music loop + synthesized SFX.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.musicBuf = null; this.musicSrc = null; this.musicArr = null; }
  async preload(url, onDone) {
    try { const r = await fetch(url); this.musicArr = await r.arrayBuffer(); } catch (e) { this.musicArr = null; }
    onDone && onDone();
  }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.0;
      // scene mood: low-pass (muffled when asleep / in the dark), low shelf, level
      this.moodLP = this.ctx.createBiquadFilter(); this.moodLP.type = 'lowpass'; this.moodLP.frequency.value = 20000; this.moodLP.Q.value = 0.7;
      this.moodLS = this.ctx.createBiquadFilter(); this.moodLS.type = 'lowshelf'; this.moodLS.frequency.value = 160; this.moodLS.gain.value = 0;
      this.moodVol = this.ctx.createGain(); this.moodVol.gain.value = 1;
      this.musicGain.connect(this.moodLP); this.moodLP.connect(this.moodLS); this.moodLS.connect(this.moodVol); this.moodVol.connect(this.master);
      this.sfx = this.ctx.createGain(); this.sfx.gain.value = 0.55; this.sfx.connect(this.master);
      const len = this.ctx.sampleRate * 1.0; this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (this.musicArr) this.ctx.decodeAudioData(this.musicArr.slice(0), (b) => { this.musicBuf = b; if (this._wantMusic) this.startMusic(); }, () => {});
    } catch (e) { this.ctx = null; }
  }
  startMusic(vol = 0.42) {
    this._wantMusic = true;
    if (!this.ctx || !this.musicBuf || this.musicSrc) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.musicBuf; s.loop = true; s.connect(this.musicGain); s.start();
    this.musicSrc = s;
    const g = this.musicGain.gain; g.cancelScheduledValues(this.ctx.currentTime); g.setValueAtTime(0, this.ctx.currentTime); g.linearRampToValueAtTime(this.muted ? 0 : vol, this.ctx.currentTime + 2.5);
    this.musicVol = vol;
  }
  mood(m) {
    if (!this.ctx || !this.moodLP) return;
    const cut = m ? Math.max(200, Math.min(20000, m.cut ?? 20000)) : 20000, vol = m ? (m.vol ?? 1) : 1, bass = m ? (m.bass ?? 0) : 0;
    const key = `${Math.round(cut / 50)}|${vol.toFixed(2)}|${bass}`;
    if (key === this._moodKey) return; this._moodKey = key;
    const n = this.ctx.currentTime;
    this.moodLP.frequency.setTargetAtTime(cut, n, 0.18);
    this.moodVol.gain.setTargetAtTime(vol, n, 0.25);
    this.moodLS.gain.setTargetAtTime(bass, n, 0.3);
  }
  duck(to = 0.15, back = 1.2) {
    if (!this.ctx || !this.musicSrc || this.muted) return;
    const g = this.musicGain.gain, n = this.ctx.currentTime;
    g.cancelScheduledValues(n); g.setValueAtTime(g.value, n); g.linearRampToValueAtTime(to, n + 0.08); g.linearRampToValueAtTime(this.musicVol, n + back);
  }
  setMuted(m) {
    this.muted = m; if (!this.ctx) return;
    const n = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(n); this.master.gain.linearRampToValueAtTime(m ? 0 : 0.9, n + 0.2);
    if (!m && this.musicSrc) { this.musicGain.gain.cancelScheduledValues(n); this.musicGain.gain.linearRampToValueAtTime(this.musicVol || 0.42, n + 0.4); }
  }
  _env(node, a, d, peak = 1, t0 = 0) {
    const g = this.ctx.createGain(), n = this.ctx.currentTime + t0;
    g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(peak, n + a); g.gain.exponentialRampToValueAtTime(0.0001, n + a + d);
    node.connect(g); g.connect(this.sfx); return { g, n };
  }
  _noise(dur, type, f, q = 1, peak = 0.6, t0 = 0, a = 0.002) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const fl = this.ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; s.connect(fl);
    const { n } = this._env(fl, a, dur, peak, t0); s.start(n, Math.random() * 0.5); s.stop(n + a + dur + 0.05); return fl;
  }
  _tone(type, f0, f1, dur, peak = 0.3, t0 = 0, a = 0.004) {
    const o = this.ctx.createOscillator(); o.type = type;
    const { n } = this._env(o, a, dur, peak, t0);
    o.frequency.setValueAtTime(f0, n); if (f1) o.frequency.exponentialRampToValueAtTime(f1, n + a + dur);
    o.start(n); o.stop(n + a + dur + 0.05); return o;
  }
  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'key': this._noise(0.035, 'highpass', 2500, 0.7, 0.5); this._tone('square', 1900 + Math.random() * 400, 900, 0.03, 0.06); break;
      case 'click': this._noise(0.02, 'highpass', 3000, 1, 0.6); this._noise(0.02, 'highpass', 2200, 1, 0.5, 0.07); break;
      case 'glitch': for (let i = 0; i < 8; i++) this._tone('square', 120 + Math.random() * 1400, null, 0.04, 0.09, i * 0.035); this._noise(0.35, 'bandpass', 900, 0.8, 0.45); break;
      case 'pop': this._tone('sine', 260, 980, 0.16, 0.35); this._tone('triangle', 520, 1600, 0.12, 0.12, 0.05); break;
      case 'whoosh': { const f = this._noise(0.75, 'bandpass', 400, 1.2, 0.55, 0, 0.25); f.frequency.exponentialRampToValueAtTime(3200, this.ctx.currentTime + 0.9); break; }
      case 'land': this._tone('sine', 120, 38, 0.32, 0.7); this._noise(0.18, 'lowpass', 500, 0.7, 0.5); break;
      case 'cash': this._noise(0.08, 'bandpass', 1800, 2, 0.5); this._tone('sine', 2093, null, 0.7, 0.18, 0.09); this._tone('sine', 2637, null, 0.9, 0.16, 0.13); this._tone('triangle', 4186, null, 0.5, 0.05, 0.13); break;
      case 'flash': this._noise(0.03, 'highpass', 4000, 1, 0.7); this._tone('sine', 3200, 7200, 0.5, 0.06, 0.02); break;
      case 'hydraulic': this._tone('sawtooth', 70, 140, 0.25, 0.2); this._noise(0.25, 'lowpass', 600, 1, 0.35, 0.02); this._tone('sawtooth', 140, 60, 0.3, 0.15, 0.35); break;
      case 'nav': this._noise(0.35, 'bandpass', 700, 1.5, 0.25, 0, 0.12); this._tone('sine', 300, 600, 0.2, 0.04); break;
      case 'portal': this._tone('sawtooth', 60, 900, 0.8, 0.12); this._noise(0.5, 'bandpass', 1500, 2, 0.3); break;
      case 'star': this._tone('square', 880, null, 0.07, 0.08); this._tone('square', 1320, null, 0.09, 0.08, 0.08); break;
      case 'static': this._noise(0.32, 'bandpass', 1600, 0.6, 0.6); this._noise(0.12, 'highpass', 5000, 0.8, 0.3, 0.05); break;
      case 'honk': this._tone('square', 392, null, 0.18, 0.12); this._tone('square', 494, null, 0.18, 0.1); this._tone('square', 392, null, 0.28, 0.12, 0.24); this._tone('square', 494, null, 0.28, 0.1, 0.24); break;
      case 'snore': { const f = this._noise(0.9, 'lowpass', 300, 2, 0.5, 0, 0.35); f.frequency.linearRampToValueAtTime(700, this.ctx.currentTime + 0.8); this._tone('sawtooth', 70, 55, 0.8, 0.08, 0.1, 0.3); break; }
      case 'whistle': this._tone('sine', 1800, 2600, 0.25, 0.14); this._tone('sine', 2600, 1500, 0.45, 0.14, 0.28); break;
      case 'clank': this._tone('square', 180, 120, 0.12, 0.12); this._tone('triangle', 1300, 900, 0.18, 0.1, 0.01); this._noise(0.08, 'bandpass', 2500, 2, 0.3); break;
      case 'grunt': this._tone('sawtooth', 110, 80, 0.22, 0.1); this._noise(0.2, 'lowpass', 500, 1, 0.25); break;
      case 'drop': this._tone('sine', 70, 35, 0.6, 0.6); this._noise(0.5, 'lowpass', 400, 0.8, 0.7); this._tone('square', 220, 140, 0.3, 0.1, 0.02); break;
      case 'tink': this._tone('triangle', 2400 + Math.random() * 500, 1700, 0.09, 0.16); this._tone('sine', 5200, null, 0.05, 0.05); this._noise(0.03, 'highpass', 4000, 1, 0.25); break;
      case 'buzz': for (let i = 0; i < 3; i++) { this._tone('square', 118, 112, 0.09, 0.16, i * 0.12); this._noise(0.08, 'lowpass', 260, 2, 0.35, i * 0.12); } break;
      case 'alarm': for (let i = 0; i < 4; i++) { this._tone('square', 1760, null, 0.06, 0.09, i * 0.14); this._tone('square', 1760, null, 0.06, 0.09, i * 0.14 + 0.07); } break;
      case 'cheer': { const f = this._noise(1.1, 'bandpass', 900, 0.7, 0.42, 0, 0.12); f.frequency.linearRampToValueAtTime(1500, this.ctx.currentTime + 0.6); this._noise(0.9, 'bandpass', 2400, 1.2, 0.18, 0.1, 0.1); break; }
      case 'flicker': for (let i = 0; i < 5; i++) { this._noise(0.025, 'highpass', 3000, 0.8, 0.4, i * 0.06 + Math.random() * 0.03); this._tone('sawtooth', 120, null, 0.03, 0.05, i * 0.06); } break;
      case 'sting': this._tone('sawtooth', 55, 52, 1.4, 0.22, 0, 0.02); this._tone('sawtooth', 58.3, 55, 1.4, 0.18, 0, 0.02); this._noise(0.8, 'bandpass', 3200, 6, 0.2, 0.05, 0.3); break;
      case 'flare': { this._tone('sine', 600, 2600, 0.9, 0.12, 0, 0.05); this._noise(0.9, 'bandpass', 1400, 1.5, 0.25, 0, 0.2); this._noise(0.25, 'lowpass', 900, 0.8, 0.6, 0.95); this._tone('sine', 90, 40, 0.35, 0.5, 0.95); break; }
      case 'charge': this._noise(1.2, 'bandpass', 600, 0.6, 0.4, 0, 0.2); this._tone('square', 392, null, 0.14, 0.08, 0.1); this._tone('square', 523, null, 0.14, 0.08, 0.26); this._tone('square', 659, null, 0.3, 0.08, 0.42); break;
      case 'engine': { const o = this._tone('sawtooth', 48, 90, 0.9, 0.22, 0, 0.05); this._noise(0.9, 'lowpass', 220, 1, 0.4, 0, 0.05); this._tone('sawtooth', 96, 60, 0.6, 0.08, 0.5); break; }
      case 'pump': this._tone('triangle', 330, 660, 0.18, 0.12); this._tone('triangle', 495, 990, 0.2, 0.08, 0.06); break;
      default: break;
    }
  }
}
