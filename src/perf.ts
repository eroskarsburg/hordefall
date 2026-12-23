/**
 * Medição de desempenho (?perf ou ?perf=N). Aquece a cena, mede SECS segundos e mostra FPS, tempo de
 * CPU por parte do quadro, 1% pior e custo de desenho. Mesmo formato de godot/game/perf.gd.
 */
const WARM = 4;
const SECS = 12;

export const PERF_WEAPONS = 'arcane_bolt,orbit_blades,sun_halo,chain_spark,ricochet_disc,ember_breath';

export class Perf {
  private t = 0;
  private readonly frames: number[] = [];
  private readonly cpu: number[] = [];
  private readonly parts: Record<string, number> = {};
  private calls = 0;
  private tris = 0;
  done = false;

  constructor() {
    // tools/perf.mjs conta os shaders compilados a partir daqui
    (globalThis as { __runAt?: number }).__runAt = performance.now();
  }

  text = '';

  add(part: string, ms: number): void {
    if (this.t >= WARM && !this.done) this.parts[part] = (this.parts[part] ?? 0) + ms;
  }

  /** Fim do quadro; true quando a medição termina. */
  frame(interval: number, cpuMs: number, st: { calls: number; tris: number }): boolean {
    if (this.done) return false;
    this.t += interval;
    if (this.t < WARM) return false;
    this.frames.push(interval * 1000);
    this.cpu.push(cpuMs);
    this.calls += st.calls;
    this.tris += st.tris;
    if (this.t < WARM + SECS) return false;
    this.done = true;
    return true;
  }

  report(enemies: number, title: string): string {
    const n = Math.max(1, this.frames.length);
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    const pct = (a: number[], q: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0;
    const parts = Object.entries(this.parts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `  ${k} ${(v / n).toFixed(2)}`).join('');
    this.text =
      `[perf] ${title} · ${enemies} inimigos\n` +
      `FPS médio ${(1000 / avg(this.frames)).toFixed(0)} · 1% pior ${(1000 / pct(this.frames, 0.99)).toFixed(0)} FPS · quadros acima de 33 ms: ${this.frames.filter((f) => f > 33.4).length} de ${n}\n` +
      `CPU do jogo por quadro: ${avg(this.cpu).toFixed(2)} ms (99%: ${pct(this.cpu, 0.99).toFixed(2)})\n ${parts}\n` +
      `chamadas de desenho ${(this.calls / n).toFixed(0)} · triângulos ${(this.tris / n / 1000).toFixed(0)}k`;
    return this.text;
  }
}
