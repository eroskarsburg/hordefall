import type { SfxName } from '../game/fx';

type Wave = OscillatorType;

const THROTTLE: Partial<Record<SfxName, number>> = {
  hit: 0.035, crit: 0.06, kill: 0.04, gem: 0.025, gold: 0.05, shoot: 0.07, explode: 0.07, zap: 0.08, warn: 0.15, hurt: 0.1,
  growl: 0.25, blink: 0.12, bell: 1.5, heartbeat: 0.3,
};

/** Efeitos sonoros sintetizados com Web Audio (sem arquivos). */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private readonly last: Partial<Record<SfxName, number>> = {};
  private masterVol = 0.7;
  private sfxVol = 0.8;

  /** Precisa ser chamado num gesto do usuário. */
  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolume();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setVolume(master: number, sfx: number): void {
    this.masterVol = master;
    this.sfxVol = sfx;
    this.applyVolume();
  }

  private applyVolume(): void {
    if (this.ctx) this.master.gain.value = this.masterVol * this.sfxVol;
  }

  private tone(freq: number, to: number, dur: number, vol: number, type: Wave = 'sine', delay = 0): void {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(dur: number, vol: number, filter: BiquadFilterType, freq: number, to = freq, delay = 0): void {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.playbackRate.value = 0.5 + Math.random();
    const f = c.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  play(name: SfxName, combo = 0): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const th = THROTTLE[name];
    if (th) {
      const now = c.currentTime;
      if ((this.last[name] ?? -1) + th > now) return;
      this.last[name] = now;
    }
    const j = 1 + (Math.random() - 0.5) * 0.08;
    switch (name) {
      case 'hit': this.burst(0.05, 0.08, 'highpass', 2500 * j); break;
      case 'crit': this.tone(950 * j, 500, 0.07, 0.07, 'square'); break;
      case 'kill': this.tone(320 * j, 110, 0.06, 0.06, 'triangle'); break;
      case 'gem': this.tone(620 + combo * 45, 900 + combo * 45, 0.05, 0.08); break;
      // moeda: duas notas com tom levemente variado (não fica repetitivo)
      case 'gold': { const v = 1 + (Math.random() - 0.5) * 0.12; this.tone(1250 * v, 1250 * v, 0.05, 0.06); this.tone(1650 * v, 1650 * v, 0.08, 0.05, 'sine', 0.05); break; }
      case 'levelup': [523, 659, 784, 1046].forEach((f, k) => this.tone(f, f, 0.18, 0.12, 'triangle', k * 0.07)); break;
      case 'hurt': this.tone(220, 70, 0.18, 0.18, 'sawtooth'); this.burst(0.12, 0.15, 'lowpass', 900); break;
      case 'explode': this.burst(0.35, 0.3, 'lowpass', 1200 * j, 80); this.tone(110, 40, 0.3, 0.2, 'sine'); break;
      case 'shoot': this.tone(520 * j, 300, 0.05, 0.035, 'square'); break;
      case 'zap': this.tone(1500 * j, 180, 0.09, 0.05, 'sawtooth'); this.burst(0.08, 0.06, 'bandpass', 3000); break;
      case 'chest': [392, 523, 659, 784, 1046].forEach((f, k) => this.tone(f, f * 1.01, 0.25, 0.1, 'triangle', k * 0.06)); break;
      case 'shrine': [261, 329, 392, 523].forEach((f) => this.tone(f, f, 0.9, 0.06, 'sine')); break;
      case 'boss': this.tone(70, 45, 1.2, 0.3, 'sawtooth'); this.burst(1, 0.2, 'lowpass', 300, 60); break;
      case 'dash': this.burst(0.18, 0.12, 'bandpass', 600, 2400); break;
      case 'jump': this.tone(300, 520, 0.09, 0.06, 'sine'); break;
      case 'heal': this.tone(500, 950, 0.25, 0.1, 'sine'); break;
      case 'evolve': [261, 392, 523, 659, 784, 1046, 1318].forEach((f, k) => this.tone(f, f, 0.3, 0.1, 'triangle', k * 0.08)); break;
      case 'warn': this.tone(880, 880, 0.07, 0.06, 'square'); this.tone(880, 880, 0.07, 0.06, 'square', 0.12); break;
      case 'click': this.tone(1200, 900, 0.04, 0.06, 'square'); break;
      case 'growl': this.tone(95 * j, 55, 0.45, 0.16, 'sawtooth'); this.burst(0.4, 0.08, 'lowpass', 400, 120); break;
      case 'blink': this.tone(1800 * j, 200, 0.18, 0.05, 'sine'); this.burst(0.15, 0.06, 'highpass', 4000, 1500); break;
      // sino fúnebre: fundamental + parciais inarmônicos com decaimento longo
      case 'bell': [[196, 0.14], [392, 0.07], [530, 0.05], [740, 0.03]].forEach(([f, v]) => this.tone(f, f * 0.995, 2.2, v, 'sine')); break;
      case 'ability': this.tone(140, 420, 0.3, 0.14, 'triangle'); this.burst(0.35, 0.12, 'bandpass', 300, 2500); break;
      case 'altar': this.tone(110, 70, 1.2, 0.15, 'sawtooth'); [220, 233].forEach((f) => this.tone(f, f, 1.2, 0.05, 'sine')); break;
      // batimento cardíaco: dois baques graves (tum-tum)
      case 'heartbeat': this.tone(62, 40, 0.16, 0.32, 'sine'); this.tone(58, 36, 0.14, 0.22, 'sine', 0.16); break;
      // item: arpejo que sobe mais quanto maior a raridade (combo = raridade 0..4)
      case 'itemGet': [523, 659, 784, 1046, 1318, 1568].slice(0, 2 + combo).forEach((f, k) => this.tone(f, f * 1.01, 0.28, 0.09, 'triangle', k * 0.07)); break;
      case 'villainDown': [392, 311, 261, 196].forEach((f, k) => this.tone(f, f * 0.98, 0.5, 0.11, 'triangle', k * 0.14)); break;
    }
  }
}
