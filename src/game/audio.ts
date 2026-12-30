// Procedural Web Audio API synthesizer for authentic 16-bit retro soccer audio

class RetroAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private crowdGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdSource: AudioBufferSourceNode | null = null;
  private muted = false;
  private crowdTarget = 0.04;
  private initialized = false;

  unlock() {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.initialized && this.ctx) {
      this.initialized = true;
      this.createNoiseBuffer();
      this.startCrowdLoop();
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(muted ? 0 : this.crowdTarget, this.ctx.currentTime, 0.08);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private createNoiseBuffer() {
    if (!this.ctx) return;
    const length = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Warm pink-ish noise
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }
    this.noiseBuffer = buffer;
  }

  private startCrowdLoop() {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.035;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();

    this.crowdSource = src;
    this.crowdFilter = filter;
    this.crowdGain = gain;
  }

  setCrowdIntensity(level: number) {
    // 0 = idle hum, 1 = booming goal roar
    const clamped = Math.max(0, Math.min(1, level));
    this.crowdTarget = 0.03 + clamped * 0.24;
    if (!this.ctx || !this.crowdGain || !this.crowdFilter) return;
    const now = this.ctx.currentTime;
    this.crowdGain.gain.setTargetAtTime(this.muted ? 0 : this.crowdTarget, now, 0.22);
    this.crowdFilter.frequency.setTargetAtTime(520 + clamped * 760, now, 0.25);
  }

  playKick(power01 = 0.5) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 125 + power01 * 55;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.095);

    const vol = 0.14 + power01 * 0.22;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);

    // Crisp leather slap transient
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1100 + power01 * 800;
      f.Q.value = 1.4;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.18 + power01 * 0.25, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      n.connect(f);
      f.connect(ng);
      ng.connect(this.ctx.destination);
      n.start(now, Math.random() * 1.2, 0.06);
    }
  }

  playBounce(intensity = 0.4) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.055);
    gain.gain.setValueAtTime(Math.min(0.16, 0.04 + intensity * 0.12), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playPostClang() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Metallic hollow goal-frame clang
    const freqs = [310, 588, 922];
    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.36);
      g.gain.setValueAtTime(idx === 0 ? 0.18 : 0.05, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38 - idx * 0.06);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    });
  }

  playNetSwish() {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(1600, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    n.connect(f);
    f.connect(g);
    g.connect(this.ctx.destination);
    n.start(now, Math.random() * 1.4, 0.32);
  }

  playSlideTackle() {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(900, now);
    f.frequency.linearRampToValueAtTime(420, now + 0.22);
    f.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    n.connect(f);
    f.connect(g);
    g.connect(this.ctx.destination);
    n.start(now, Math.random(), 0.26);
  }

  playWhistle(style: 'SHORT' | 'LONG' | 'TRIPLE' | 'DOUBLE' = 'SHORT') {
    if (this.muted || !this.ctx) return;
    const blast = (offset: number, dur: number) => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime + offset;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(2840, now);
      osc.frequency.linearRampToValueAtTime(2980, now + dur * 0.2);

      // Authentic pea-whistle flutter
      lfo.type = 'sine';
      lfo.frequency.value = 42;
      lfoGain.gain.value = 165;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.13, now + 0.018);
      gain.gain.setValueAtTime(0.12, now + Math.max(0.02, dur - 0.03));
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + dur + 0.02);
      lfo.stop(now + dur + 0.02);
    };

    if (style === 'SHORT') blast(0, 0.22);
    else if (style === 'LONG') blast(0, 0.56);
    else if (style === 'DOUBLE') {
      blast(0, 0.16);
      blast(0.24, 0.34);
    } else if (style === 'TRIPLE') {
      blast(0, 0.15);
      blast(0.22, 0.15);
      blast(0.45, 0.52);
    }
  }

  playGoalFanfare() {
    if (this.muted || !this.ctx) return;
    // Retro stadium brass/organ triumphant riff
    const notes = [
      { f: 523.25, t: 0, d: 0.13 },
      { f: 659.25, t: 0.12, d: 0.13 },
      { f: 783.99, t: 0.24, d: 0.18 },
      { f: 1046.5, t: 0.44, d: 0.48 },
    ];
    notes.forEach(({ f, t, d }) => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime + t;
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'square';
      osc.frequency.setValueAtTime(f, now);
      osc2.frequency.setValueAtTime(f * 0.5, now);
      filter.type = 'lowpass';
      filter.frequency.value = 2100;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + d);
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + d + 0.04);
      osc2.stop(now + d + 0.04);
    });
  }

  playCrowdGasp() {
    if (this.muted || !this.ctx || !this.crowdGain || !this.crowdFilter) return;
    const now = this.ctx.currentTime;
    this.crowdGain.gain.cancelScheduledValues(now);
    this.crowdGain.gain.setValueAtTime(0.08, now);
    this.crowdGain.gain.linearRampToValueAtTime(0.22, now + 0.12);
    this.crowdGain.gain.exponentialRampToValueAtTime(this.crowdTarget, now + 1.1);
    this.crowdFilter.frequency.setValueAtTime(1150, now);
    this.crowdFilter.frequency.exponentialRampToValueAtTime(620, now + 1.1);
  }

  playUiBlip(type: 'MOVE' | 'CONFIRM' | 'BACK' = 'MOVE') {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    if (type === 'MOVE') {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.045);
      g.gain.setValueAtTime(0.05, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    } else if (type === 'CONFIRM') {
      osc.frequency.setValueAtTime(587.3, now);
      osc.frequency.setValueAtTime(880, now + 0.05);
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    } else {
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.08);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    }
  }

  destroy() {
    try {
      this.crowdSource?.stop();
    } catch {}
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}

export const audio = new RetroAudio();
