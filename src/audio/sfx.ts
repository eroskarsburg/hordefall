import type { SfxName } from '../game/fx';

type Wave = OscillatorType;

const THROTTLE: Partial<Record<SfxName, number>> = {
  hit: 0.035, crit: 0.06, kill: 0.04, gem: 0.025, gold: 0.05, shoot: 0.07, explode: 0.07, zap: 0.08, warn: 0.15, hurt: 0.1,
  growl: 0.25, blink: 0.12, bell: 1.5, heartbeat: 0.3, caw: 2, uiHover: 0.05, thunder: 1,
};

/** Efeitos sonoros sintetizados com Web Audio (sem arquivos). */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private readonly last: Partial<Record<SfxName, number>> = {};
  private masterVol = 0.7;
  private sfxVol = 0.8;
  private musicVol = 0.5;
  private uiVol = 0.7;
  private sfxBus!: GainNode;
  private uiBus!: GainNode;
  private musicBus!: GainNode;
  private out!: GainNode;
  private music: Music | null = null;
  private musicMode: 'menu' | 'run' = 'menu';

  /** Precisa ser chamado num gesto do usuário. */
  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
      // canais: efeitos, interface e música (volumes independentes)
      this.sfxBus = this.ctx.createGain();
      this.uiBus = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.uiBus.connect(this.master);
      this.musicBus.connect(this.master);
      this.out = this.sfxBus;
      this.music = new Music(this.ctx, this.musicBus);
      this.music.start(this.musicMode);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolume();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setVolume(master: number, sfx: number, music = this.musicVol, ui = this.uiVol): void {
    this.masterVol = master;
    this.sfxVol = sfx;
    this.musicVol = music;
    this.uiVol = ui;
    this.applyVolume();
  }

  /** Trilha ambiente: 'menu' (mais presente) ou 'run' (mais baixa, tensa). */
  setMusic(mode: 'menu' | 'run'): void {
    this.musicMode = mode;
    this.music?.start(mode);
  }

  private applyVolume(): void {
    if (!this.ctx) return;
    this.master.gain.value = this.masterVol;
    this.sfxBus.gain.value = this.sfxVol;
    this.uiBus.gain.value = this.uiVol;
    this.musicBus.gain.value = this.musicVol;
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
    o.connect(g).connect(this.out);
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
    s.connect(f).connect(g).connect(this.out);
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
    this.out = name === 'uiHover' || name === 'uiConfirm' || name === 'uiOpen' || name === 'click' ? this.uiBus : this.sfxBus;
    switch (name) {
      // interface temática: metal raspando (navegar), sino (confirmar), sussurro (abrir)
      case 'uiHover': this.burst(0.06, 0.05, 'bandpass', 3800 * j, 2400); this.tone(1900 * j, 1700, 0.05, 0.015, 'triangle'); break;
      case 'uiConfirm': [392, 588, 784].forEach((f, k) => this.tone(f * j, f * 0.995, 1.4 - k * 0.3, 0.07 / (k + 1), 'sine', k * 0.004)); this.tone(98, 96, 1.2, 0.05, 'sine'); break;
      case 'uiOpen': this.burst(0.7, 0.06, 'bandpass', 900, 2600); this.burst(0.5, 0.03, 'highpass', 5000, 3000, 0.15); break;
      case 'thunder': this.burst(2.4, 0.5, 'lowpass', 900, 60); this.burst(1.6, 0.35, 'lowpass', 300, 40, 0.25); break;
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
      // corvo: dois grasnados ásperos (dente de serra com queda de tom)
      case 'caw': this.tone(820, 520, 0.12, 0.07, 'sawtooth'); this.tone(760, 480, 0.14, 0.06, 'sawtooth', 0.16); break;
      case 'villainDown': [392, 311, 261, 196].forEach((f, k) => this.tone(f, f * 0.98, 0.5, 0.11, 'triangle', k * 0.14)); break;
    }
  }
}

/**
 * Trilha ambiente sintetizada (sem arquivos): drone grave, coro em acordes menores que mudam
 * devagar, sinos distantes. 'menu' é mais presente; 'run' fica baixa e mais tensa.
 */
class Music {
  private readonly bus: GainNode;
  private chordIdx = 0;
  private mode: 'menu' | 'run' = 'menu';
  private started = false;
  // ré menor: i – VI – iv – v  (D, Bb, G, A)
  private static readonly CHORDS = [[146.8, 174.6, 220], [116.5, 146.8, 174.6], [98, 116.5, 146.8], [110, 130.8, 164.8]];

  constructor(private readonly ctx: AudioContext, out: GainNode) {
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    this.bus.connect(lp).connect(out);
    // drone: ré grave com duas serras desafinadas filtradas + LFO no filtro
    const dr = ctx.createBiquadFilter();
    dr.type = 'lowpass';
    dr.frequency.value = 220;
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.value = 0.05;
    lfoG.gain.value = 120;
    lfo.connect(lfoG).connect(dr.frequency);
    lfo.start();
    for (const det of [-7, 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 36.7;
      o.detune.value = det;
      const g = ctx.createGain();
      g.gain.value = 0.09;
      o.connect(g).connect(dr);
      o.start();
    }
    const sub = ctx.createOscillator();
    sub.frequency.value = 73.4;
    const sg = ctx.createGain();
    sg.gain.value = 0.06;
    sub.connect(sg).connect(this.bus);
    sub.start();
    dr.connect(this.bus);
  }

  start(mode: 'menu' | 'run'): void {
    this.mode = mode;
    const t = this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setTargetAtTime(mode === 'menu' ? 0.9 : 0.45, t, 1.5);
    if (!this.started) {
      this.started = true;
      this.tick();
    }
  }

  /** Agenda o próximo acorde do coro (a cada ~7 s) e, às vezes, um sino. */
  private tick(): void {
    const c = this.ctx;
    const t = c.currentTime + 0.05;
    const chord = Music.CHORDS[this.chordIdx++ % Music.CHORDS.length];
    const dur = this.mode === 'menu' ? 7.5 : 9;
    for (const f of chord) {
      for (const det of [-5, 5]) {
        const o = c.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        o.detune.value = det;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.025, t + 2.5);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(this.bus);
        o.start(t);
        o.stop(t + dur + 0.1);
      }
    }
    if (Math.random() < 0.55) {
      const f = chord[Math.floor(Math.random() * 3)] * 4;
      const o = c.createOscillator();
      o.frequency.value = f;
      const g = c.createGain();
      const bt = t + 1 + Math.random() * 4;
      g.gain.setValueAtTime(0.0001, bt);
      g.gain.exponentialRampToValueAtTime(0.03, bt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, bt + 4);
      o.connect(g).connect(this.bus);
      o.start(bt);
      o.stop(bt + 4.1);
    }
    window.setTimeout(() => this.tick(), (dur - 1.5) * 1000);
  }
}