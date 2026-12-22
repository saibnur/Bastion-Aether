class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.08,
    delay = 0,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + duration);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  public playClick() {
    this.playTone(540, 380, 0.06, 'triangle', 0.05);
  }

  public playCollectGold() {
    this.playTone(880, 1175, 0.11, 'sine', 0.08, 0);
    this.playTone(1318, 1568, 0.16, 'sine', 0.07, 0.06);
  }

  public playCollectAether() {
    this.playTone(622, 932, 0.13, 'triangle', 0.08, 0);
    this.playTone(1244, 1660, 0.18, 'sine', 0.06, 0.07);
  }

  public playBuild() {
    this.playTone(165, 92, 0.14, 'square', 0.05, 0);
    this.playTone(320, 480, 0.12, 'triangle', 0.06, 0.07);
  }

  public playSummon() {
    this.playTone(523, 523, 0.16, 'triangle', 0.07, 0);
    this.playTone(659, 659, 0.16, 'triangle', 0.07, 0.08);
    this.playTone(784, 784, 0.2, 'triangle', 0.08, 0.16);
    this.playTone(1046, 1175, 0.34, 'sine', 0.09, 0.24);
  }

  public playArrow() {
    this.playTone(640, 260, 0.07, 'sawtooth', 0.025);
  }

  public playCannon() {
    this.playTone(120, 42, 0.2, 'sawtooth', 0.06);
  }

  public playVictory() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      this.playTone(f, f * 1.01, 0.22, 'triangle', 0.08, idx * 0.09);
    });
  }

  public playDefeat() {
    [330, 293, 246, 196].forEach((f, idx) => {
      this.playTone(f, f * 0.96, 0.24, 'sawtooth', 0.045, idx * 0.11);
    });
  }

  public playError() {
    this.playTone(220, 150, 0.16, 'sawtooth', 0.05);
  }
}

export const soundEngine = new SoundEngine();
