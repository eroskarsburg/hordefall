import type { World } from '../game/world';

/** Painel do `?movetest`: velocidade, estado (chão, ar, deslize), pulos encadeados e picos. */
export class MoveHud {
  private readonly el: HTMLDivElement;
  private peak = 0;
  private peakT = 0;
  private bestChain = 0;
  private t = 0;

  constructor() {
    this.el = document.createElement('div');
    this.el.id = 'movehud';
    Object.assign(this.el.style, {
      position: 'fixed', right: '16px', top: '220px', zIndex: '50', padding: '10px 14px',
      font: '600 15px/1.45 ui-monospace, Consolas, monospace', color: '#e8eef2',
      background: 'rgba(8, 10, 14, 0.72)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '8px',
      whiteSpace: 'pre', pointerEvents: 'none',
    });
    document.body.appendChild(this.el);
  }

  update(w: World, dt: number): void {
    const p = w.player;
    const run = p.stats.get('moveSpeed');
    const s = p.speed2d;
    this.t += dt;
    if (s > this.peak || this.t - this.peakT > 4) {
      this.peak = s;
      this.peakT = this.t;
    }
    this.bestChain = Math.max(this.bestChain, p.chain);
    const state = p.moveState.toUpperCase();
    this.el.textContent =
      `velocidade ${s.toFixed(1).padStart(5)} m/s  ${(s / run).toFixed(2)}×\n` +
      `pico (4 s) ${this.peak.toFixed(1).padStart(5)} m/s\n` +
      `estado     ${state}\n` +
      `encadeados ${p.chain}  (melhor ${this.bestChain})\n` +
      `altura     ${(p.y - w.terrain.height(p.x, p.z)).toFixed(2)} m  vy ${p.vy.toFixed(1)}`;
  }
}
