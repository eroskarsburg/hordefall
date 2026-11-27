import { ENEMY_CAP } from '../game/stores';
import type { World } from '../game/world';
import type { GameRenderer } from './renderer';

const CAP = 220;
const LIFE = 0.8;

export function formatNum(v: number): string {
  if (v >= 1e6) return (v / 1e6).toFixed(1).replace('.0', '') + 'M';
  if (v >= 1e4) return Math.round(v / 1e3) + 'k';
  if (v >= 1e3) return (v / 1e3).toFixed(1).replace('.0', '') + 'k';
  return Math.round(v).toString();
}

/**
 * Canvas 2D sobre o jogo: números de dano agregados por inimigo e setas para alvos fora da tela.
 */
export class Overlay {
  private readonly ctx: CanvasRenderingContext2D;
  enabled = true;
  private n = 0;
  private readonly x = new Float32Array(CAP);
  private readonly y = new Float32Array(CAP);
  private readonly z = new Float32Array(CAP);
  private readonly val = new Float32Array(CAP);
  private readonly age = new Float32Array(CAP);
  private readonly crit = new Uint8Array(CAP);
  private readonly enemy = new Int32Array(CAP);
  private readonly byEnemy = new Int16Array(ENEMY_CAP).fill(-1);
  private readonly pt = { x: 0, y: 0, behind: false };
  private dpr = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
  }

  resize(): void {
    this.dpr = Math.min(window.devicePixelRatio, 2);
    this.canvas.width = window.innerWidth * this.dpr;
    this.canvas.height = window.innerHeight * this.dpr;
  }

  clear(): void {
    this.n = 0;
    this.byEnemy.fill(-1);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  addDamage(x: number, y: number, z: number, amount: number, crit: boolean, enemy: number): void {
    if (!this.enabled) return;
    const k = enemy >= 0 ? this.byEnemy[enemy] : -1;
    if (k >= 0 && k < this.n && this.enemy[k] === enemy && this.age[k] < 0.35) {
      this.val[k] += amount;
      if (crit) this.crit[k] = 1;
      this.x[k] = x;
      this.y[k] = y;
      this.z[k] = z;
      this.age[k] = Math.min(this.age[k], 0.12);
      return;
    }
    let i: number;
    if (this.n < CAP) i = this.n++;
    else {
      // substitui o mais velho
      i = 0;
      for (let j = 1; j < CAP; j++) if (this.age[j] > this.age[i]) i = j;
      if (this.enemy[i] >= 0 && this.byEnemy[this.enemy[i]] === i) this.byEnemy[this.enemy[i]] = -1;
    }
    this.x[i] = x;
    this.y[i] = y;
    this.z[i] = z;
    this.val[i] = amount;
    this.age[i] = 0;
    this.crit[i] = crit ? 1 : 0;
    this.enemy[i] = enemy;
    if (enemy >= 0) this.byEnemy[enemy] = i;
  }

  draw(r: GameRenderer, w: World | null, dt: number): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (!w) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= LIFE) {
        this.removeAt(i);
        i--;
        continue;
      }
      const t = this.age[i] / LIFE;
      r.project(this.x[i], this.y[i] + t * 1.4, this.z[i], this.pt);
      if (this.pt.behind) continue;
      const v = this.val[i];
      const big = this.crit[i] === 1;
      const size = (13 + Math.min(14, Math.log10(Math.max(1, v)) * 4)) * (big ? 1.35 : 1) * (t < 0.12 ? 1 + (0.12 - t) * 4 : 1);
      ctx.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
      ctx.font = `900 ${size.toFixed(0)}px "Trebuchet MS", system-ui, sans-serif`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(20,10,30,0.85)';
      const s = formatNum(v) + (big ? '!' : '');
      ctx.strokeText(s, this.pt.x, this.pt.y);
      ctx.fillStyle = big ? '#ffd740' : '#ffffff';
      ctx.fillText(s, this.pt.x, this.pt.y);
    }
    ctx.globalAlpha = 1;
    this.drawArrows(r, w);
  }

  private removeAt(i: number): void {
    const last = --this.n;
    if (this.enemy[i] >= 0 && this.byEnemy[this.enemy[i]] === i) this.byEnemy[this.enemy[i]] = -1;
    if (i !== last) {
      this.x[i] = this.x[last];
      this.y[i] = this.y[last];
      this.z[i] = this.z[last];
      this.val[i] = this.val[last];
      this.age[i] = this.age[last];
      this.crit[i] = this.crit[last];
      this.enemy[i] = this.enemy[last];
      if (this.enemy[i] >= 0 && this.byEnemy[this.enemy[i]] === last) this.byEnemy[this.enemy[i]] = i;
    }
  }

  private drawArrows(r: GameRenderer, w: World): void {
    const p = w.player;
    const targets: { x: number; y: number; z: number; color: string; label: string; size: number }[] = [];
    for (const b of w.bosses) {
      const e = w.enemies;
      if (e.s.alive[b.idx]) targets.push({ x: e.x[b.idx], y: e.y[b.idx] + 3, z: e.z[b.idx], color: '#ff1744', label: '☠', size: 18 });
    }
    const chests = w.terrain.chests
      .filter((c) => !c.opened)
      .map((c) => ({ c, d: Math.hypot(c.x - p.x, c.z - p.z) }))
      .filter((o) => o.c.free || o.d < 120)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    for (const { c, d } of chests)
      targets.push({ x: c.x, y: w.terrain.height(c.x, c.z) + 1, z: c.z, color: c.free ? '#ffd740' : '#fff3c4', label: `${Math.round(d)}m`, size: 12 });

    const W = window.innerWidth;
    const H = window.innerHeight;
    const m = 40;
    const ctx = this.ctx;
    for (const t of targets) {
      r.project(t.x, t.y, t.z, this.pt);
      let { x, y } = this.pt;
      const on = !this.pt.behind && x > m && x < W - m && y > m && y < H - m;
      if (on) continue;
      let dx = x - W / 2;
      let dy = y - H / 2;
      if (this.pt.behind) {
        dx = -dx;
        dy = -dy;
      }
      const a = Math.atan2(dy, dx);
      const sx = (W / 2 - m) / Math.max(1e-3, Math.abs(Math.cos(a)));
      const sy = (H / 2 - m) / Math.max(1e-3, Math.abs(Math.sin(a)));
      const s = Math.min(sx, sy);
      x = W / 2 + Math.cos(a) * s;
      y = H / 2 + Math.sin(a) * s;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.fillStyle = t.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(t.size, 0);
      ctx.lineTo(-t.size * 0.6, t.size * 0.7);
      ctx.lineTo(-t.size * 0.6, -t.size * 0.7);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      ctx.restore();
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillStyle = t.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 3;
      const lx = x - Math.cos(a) * 26;
      const ly = y - Math.sin(a) * 26;
      ctx.strokeText(t.label, lx, ly);
      ctx.fillText(t.label, lx, ly);
    }
  }
}
