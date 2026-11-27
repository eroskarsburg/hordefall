import { Rng } from '../core/rng';

export const MAP_HALF = 200;
export const PLAY_HALF = 190;

export interface Obstacle {
  x: number;
  z: number;
  r: number;
  h: number;
  /** 0 rocha, 1 árvore, 2 pilar */
  kind: number;
  rot: number;
}

export interface Chest {
  x: number;
  z: number;
  cost: number;
  opened: boolean;
  free: boolean;
}

export type ShrineKind = 'power' | 'greed' | 'curse';

export interface Shrine {
  x: number;
  z: number;
  r: number;
  kind: ShrineKind;
  charge: number;
  used: boolean;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return smooth(t);
};

/** Ruído de valor 2D com reticulado aleatório. */
class ValueNoise {
  private readonly v: Float32Array;
  private static readonly N = 256;

  constructor(rng: Rng) {
    this.v = new Float32Array(ValueNoise.N * ValueNoise.N);
    for (let i = 0; i < this.v.length; i++) this.v[i] = rng.next() * 2 - 1;
  }

  private at(ix: number, iz: number): number {
    const n = ValueNoise.N;
    return this.v[(((iz % n) + n) % n) * n + (((ix % n) + n) % n)];
  }

  sample(x: number, z: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = smooth(x - ix);
    const fz = smooth(z - iz);
    const a = this.at(ix, iz);
    const b = this.at(ix + 1, iz);
    const c = this.at(ix, iz + 1);
    const d = this.at(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }
}

/** Terreno procedural: heightmap amostrado, obstáculos, baús e santuários. */
export class Terrain {
  /** Amostras por eixo (1 por unidade). */
  readonly n = MAP_HALF * 2 + 1;
  readonly heights: Float32Array;
  readonly obstacles: Obstacle[] = [];
  readonly chests: Chest[] = [];
  readonly shrines: Shrine[] = [];
  private readonly grid: number[][];
  private readonly gridCell = 10;
  private readonly gridCols: number;

  constructor(rng: Rng) {
    const noise = new ValueNoise(rng);
    const mesas: { x: number; z: number; r: number; h: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(45, 160);
      mesas.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: rng.range(10, 20), h: rng.range(3, 6) });
    }

    this.heights = new Float32Array(this.n * this.n);
    for (let iz = 0; iz < this.n; iz++) {
      for (let ix = 0; ix < this.n; ix++) {
        const x = ix - MAP_HALF;
        const z = iz - MAP_HALF;
        let h =
          noise.sample(x / 90, z / 90) * 9 +
          noise.sample(x / 34 + 50, z / 34 + 50) * 3.5 +
          noise.sample(x / 12 + 100, z / 12 + 100) * 0.6;
        for (const m of mesas) {
          const d = Math.hypot(x - m.x, z - m.z);
          h += m.h * (1 - smoothstep(m.r * 0.6, m.r, d));
        }
        const dc = Math.hypot(x, z);
        h *= smoothstep(10, 40, dc);
        // borda sobe um pouco: sensação de vale
        h += smoothstep(PLAY_HALF - 25, MAP_HALF, Math.max(Math.abs(x), Math.abs(z))) * 12;
        this.heights[iz * this.n + ix] = h;
      }
    }

    this.gridCols = Math.ceil((MAP_HALF * 2) / this.gridCell);
    this.grid = Array.from({ length: this.gridCols * this.gridCols }, () => []);

    const taken: { x: number; z: number; r: number }[] = [];
    const free = (x: number, z: number, r: number) => {
      if (Math.hypot(x, z) < 14 + r) return false;
      for (const t of taken) if (Math.hypot(t.x - x, t.z - z) < t.r + r + 1.5) return false;
      return true;
    };
    const place = (r: number, tries = 30): { x: number; z: number } | null => {
      for (let k = 0; k < tries; k++) {
        const x = rng.range(-PLAY_HALF + 8, PLAY_HALF - 8);
        const z = rng.range(-PLAY_HALF + 8, PLAY_HALF - 8);
        if (free(x, z, r)) {
          taken.push({ x, z, r });
          return { x, z };
        }
      }
      return null;
    };

    const shrineKinds: ShrineKind[] = ['power', 'power', 'power', 'power', 'greed', 'greed', 'curse', 'curse'];
    for (const kind of shrineKinds) {
      const p = place(5);
      if (p) this.shrines.push({ ...p, r: 3.5, kind, charge: 0, used: false });
    }
    for (let i = 0; i < 16; i++) {
      const p = place(2);
      if (p) this.chests.push({ ...p, cost: 0, opened: false, free: false });
    }
    for (let i = 0; i < 260; i++) {
      const kind = rng.next() < 0.55 ? 1 : rng.next() < 0.85 ? 0 : 2;
      const r = kind === 1 ? rng.range(0.6, 1.0) : kind === 0 ? rng.range(1.2, 3.2) : rng.range(1.0, 1.6);
      const p = place(r, 8);
      if (!p) continue;
      const h = kind === 1 ? rng.range(5, 9) : kind === 0 ? r * rng.range(0.7, 1.3) : rng.range(6, 11);
      const o: Obstacle = { x: p.x, z: p.z, r, h, kind, rot: rng.range(0, Math.PI * 2) };
      const idx = this.obstacles.push(o) - 1;
      this.insertGrid(idx, o);
    }
  }

  private insertGrid(idx: number, o: Obstacle): void {
    const c = this.gridCell;
    const x0 = Math.floor((o.x - o.r + MAP_HALF) / c);
    const x1 = Math.floor((o.x + o.r + MAP_HALF) / c);
    const z0 = Math.floor((o.z - o.r + MAP_HALF) / c);
    const z1 = Math.floor((o.z + o.r + MAP_HALF) / c);
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++)
        if (x >= 0 && z >= 0 && x < this.gridCols && z < this.gridCols) this.grid[z * this.gridCols + x].push(idx);
  }

  height(x: number, z: number): number {
    let fx = x + MAP_HALF;
    let fz = z + MAP_HALF;
    if (fx < 0) fx = 0;
    else if (fx > this.n - 1.001) fx = this.n - 1.001;
    if (fz < 0) fz = 0;
    else if (fz > this.n - 1.001) fz = this.n - 1.001;
    const ix = fx | 0;
    const iz = fz | 0;
    const tx = fx - ix;
    const tz = fz - iz;
    const i = iz * this.n + ix;
    const h = this.heights;
    const a = h[i];
    const b = h[i + 1];
    const c = h[i + this.n];
    const d = h[i + this.n + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  }

  gradX(x: number, z: number): number {
    return (this.height(x + 0.5, z) - this.height(x - 0.5, z));
  }

  gradZ(x: number, z: number): number {
    return (this.height(x, z + 0.5) - this.height(x, z - 0.5));
  }

  /**
   * Empurra um círculo para fora dos obstáculos. Escreve o resultado em `out`.
   * Retorna true se houve colisão.
   */
  pushOut(x: number, z: number, r: number, out: { x: number; z: number }): boolean {
    out.x = x;
    out.z = z;
    const cx = Math.floor((x + MAP_HALF) / this.gridCell);
    const cz = Math.floor((z + MAP_HALF) / this.gridCell);
    if (cx < 0 || cz < 0 || cx >= this.gridCols || cz >= this.gridCols) return false;
    const list = this.grid[cz * this.gridCols + cx];
    let hit = false;
    for (let k = 0; k < list.length; k++) {
      const o = this.obstacles[list[k]];
      const dx = out.x - o.x;
      const dz = out.z - o.z;
      const min = o.r + r;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 0.0001;
      out.x = o.x + (dx / d) * min;
      out.z = o.z + (dz / d) * min;
      hit = true;
    }
    return hit;
  }
}
