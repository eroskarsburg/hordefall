import { Rng } from '../core/rng';
import { LAIR_VILLAINS } from '../content/enemies';

/** Mapa com ~3x a área do original (lado 400 → 690). */
export const MAP_HALF = 345;
export const PLAY_HALF = 335;

export const OB_ROCK = 0;
export const OB_TREE = 1;
export const OB_PILLAR = 2;
export const OB_GRAVE = 3;
export const OB_CRYPT = 4;
export const OB_STATUE = 5;
export const OB_CAIRN = 6;
export const OBSTACLE_KINDS = 7;

export interface Obstacle {
  x: number;
  z: number;
  r: number;
  h: number;
  /** OB_* */
  kind: number;
  rot: number;
}

/**
 * wood: barato · iron: padrão · gold: relicário caro com recompensa dupla e sorte alta
 * blood: pago com vida · mimic: parece de ferro, mas morde · elite: grátis (drop)
 */
export type ChestKind = 'wood' | 'iron' | 'gold' | 'blood' | 'mimic' | 'elite';

export interface Chest {
  x: number;
  z: number;
  cost: number;
  opened: boolean;
  free: boolean;
  kind: ChestKind;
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

/** Fogueira: cura ao ficar perto (uma carga). Altar de sangue: troca vida por poder. */
export interface Site {
  x: number;
  z: number;
  kind: 'campfire' | 'altar';
  used: boolean;
  /** Fogueira: cura restante (fração da vida). */
  charge: number;
}

export interface Lair {
  x: number;
  z: number;
  villain: string;
  /** 0 adormecido, 1 desperto, 2 limpo */
  state: number;
}

export type Biome = 'cemetery' | 'forest' | 'swamp' | 'ruins';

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

/** Terreno procedural: heightmap amostrado, biomas, obstáculos, baús, santuários, locais e covis. */
export class Terrain {
  /** Amostras por eixo (1 por unidade). */
  readonly n = MAP_HALF * 2 + 1;
  readonly heights: Float32Array;
  readonly obstacles: Obstacle[] = [];
  readonly chests: Chest[] = [];
  readonly shrines: Shrine[] = [];
  readonly sites: Site[] = [];
  readonly lairs: Lair[] = [];
  private readonly grid: number[][];
  private readonly gridCell = 10;
  private readonly gridCols: number;
  private readonly biomeNoise: ValueNoise;

  constructor(rng: Rng) {
    const noise = new ValueNoise(rng);
    this.biomeNoise = new ValueNoise(rng);
    const mesas: { x: number; z: number; r: number; h: number }[] = [];
    for (let i = 0; i < 18; i++) {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(50, PLAY_HALF - 30);
      mesas.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: rng.range(10, 22), h: rng.range(3, 6.5) });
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
          const dx = x - m.x;
          const dz = z - m.z;
          if (Math.abs(dx) > m.r || Math.abs(dz) > m.r) continue;
          h += m.h * (1 - smoothstep(m.r * 0.6, m.r, Math.hypot(dx, dz)));
        }
        // pântano afunda o terreno
        const sw = this.swampness(x, z);
        if (sw > 0) h = h * (1 - sw * 0.7) - sw * 3;
        const dc = Math.hypot(x, z);
        h *= smoothstep(10, 40, dc);
        // borda sobe: sensação de vale cercado
        h += smoothstep(PLAY_HALF - 25, MAP_HALF, Math.max(Math.abs(x), Math.abs(z))) * 14;
        this.heights[iz * this.n + ix] = h;
      }
    }

    this.gridCols = Math.ceil((MAP_HALF * 2) / this.gridCell);
    this.grid = Array.from({ length: this.gridCols * this.gridCols }, () => []);

    const taken: { x: number; z: number; r: number }[] = [];
    const free = (x: number, z: number, r: number) => {
      if (Math.hypot(x, z) < 14 + r) return false;
      for (const t of taken) if (Math.abs(t.x - x) < t.r + r + 1.5 && Math.hypot(t.x - x, t.z - z) < t.r + r + 1.5) return false;
      return true;
    };
    const place = (r: number, tries = 30, minD = 0): { x: number; z: number } | null => {
      for (let k = 0; k < tries; k++) {
        const x = rng.range(-PLAY_HALF + 8, PLAY_HALF - 8);
        const z = rng.range(-PLAY_HALF + 8, PLAY_HALF - 8);
        if (minD && Math.hypot(x, z) < minD) continue;
        if (free(x, z, r)) {
          taken.push({ x, z, r });
          return { x, z };
        }
      }
      return null;
    };

    // Covis de vilões: longe do centro e entre si.
    const lairAngle = rng.range(0, Math.PI * 2);
    LAIR_VILLAINS.forEach((v, k) => {
      const a = lairAngle + (k / LAIR_VILLAINS.length) * Math.PI * 2 + rng.range(-0.3, 0.3);
      const d = rng.range(170, PLAY_HALF - 40);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      taken.push({ x, z, r: 12 });
      this.lairs.push({ x, z, villain: v, state: 0 });
    });

    const shrineKinds: ShrineKind[] = [
      ...Array<ShrineKind>(9).fill('power'), ...Array<ShrineKind>(5).fill('greed'), ...Array<ShrineKind>(6).fill('curse'),
    ];
    for (const kind of shrineKinds) {
      const p = place(5);
      if (p) this.shrines.push({ ...p, r: 3.5, kind, charge: 0, used: false });
    }
    for (let i = 0; i < 10; i++) {
      const p = place(3, 30, 30);
      if (p) this.sites.push({ ...p, kind: 'campfire', used: false, charge: 0.6 });
    }
    for (let i = 0; i < 8; i++) {
      const p = place(3, 30, 40);
      if (p) this.sites.push({ ...p, kind: 'altar', used: false, charge: 0 });
    }

    const chestRoll = (): ChestKind => {
      const r = rng.next();
      return r < 0.34 ? 'wood' : r < 0.68 ? 'iron' : r < 0.8 ? 'gold' : r < 0.9 ? 'blood' : 'mimic';
    };
    for (let i = 0; i < 48; i++) {
      const p = place(2);
      if (p) this.chests.push({ ...p, cost: 0, opened: false, free: false, kind: i < 4 ? 'wood' : chestRoll() });
    }

    for (let i = 0; i < 1300; i++) {
      const x = rng.range(-PLAY_HALF + 8, PLAY_HALF - 8);
      const z = rng.range(-PLAY_HALF + 8, PLAY_HALF - 8);
      const biome = this.biomeAt(x, z);
      const u = rng.next();
      let kind: number;
      if (biome === 'cemetery') kind = u < 0.55 ? OB_GRAVE : u < 0.63 ? OB_CRYPT : u < 0.72 ? OB_STATUE : u < 0.87 ? OB_TREE : OB_ROCK;
      else if (biome === 'forest') kind = u < 0.72 ? OB_TREE : u < 0.9 ? OB_ROCK : OB_CAIRN;
      else if (biome === 'swamp') {
        if (rng.next() < 0.5) continue;
        kind = u < 0.55 ? OB_TREE : u < 0.75 ? OB_ROCK : OB_CAIRN;
      } else kind = u < 0.4 ? OB_PILLAR : u < 0.58 ? OB_STATUE : u < 0.88 ? OB_ROCK : OB_CRYPT;

      const r = OB_SIZE[kind](rng);
      if (!free(x, z, r)) continue;
      taken.push({ x, z, r });
      const h = OB_HEIGHT[kind](rng, r);
      const o: Obstacle = { x, z, r, h, kind, rot: rng.range(0, Math.PI * 2) };
      const idx = this.obstacles.push(o) - 1;
      this.insertGrid(idx, o);
    }
  }

  /** 0..1: quanto o ponto é pântano. */
  swampness(x: number, z: number): number {
    const a = this.biomeNoise.sample(x / 110 + 7, z / 110 + 3);
    return smoothstep(-0.18, -0.4, a);
  }

  biomeAt(x: number, z: number): Biome {
    if (Math.hypot(x, z) < 45) return 'cemetery';
    const a = this.biomeNoise.sample(x / 110 + 7, z / 110 + 3);
    if (a < -0.25) return 'swamp';
    if (a > 0.18) return 'forest';
    return this.biomeNoise.sample(x / 80 + 40, z / 80 + 11) > -0.05 ? 'cemetery' : 'ruins';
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

  /** Lápides num raio (para o evento "os túmulos se abrem"). */
  gravesNear(x: number, z: number, r: number, max: number): Obstacle[] {
    const out: Obstacle[] = [];
    for (const o of this.obstacles) {
      if (o.kind !== OB_GRAVE && o.kind !== OB_CRYPT) continue;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d < r && d > 8) out.push(o);
      if (out.length >= max) break;
    }
    return out;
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

const OB_SIZE: ((rng: Rng) => number)[] = [
  (r) => r.range(1.2, 3.2), // rocha
  (r) => r.range(0.5, 0.9), // árvore morta
  (r) => r.range(1.0, 1.6), // pilar
  (r) => r.range(0.45, 0.6), // lápide
  (r) => r.range(2.6, 3.4), // cripta
  (r) => r.range(0.9, 1.2), // estátua
  (r) => r.range(0.8, 1.1), // pilha de crânios
];

const OB_HEIGHT: ((rng: Rng, r: number) => number)[] = [
  (rng, r) => r * rng.range(0.7, 1.3),
  (rng) => rng.range(5, 9),
  (rng) => rng.range(3, 10),
  (rng) => rng.range(1.1, 1.6),
  (rng) => rng.range(4.5, 6),
  (rng) => rng.range(3.6, 4.6),
  (rng) => rng.range(1, 1.5),
];
