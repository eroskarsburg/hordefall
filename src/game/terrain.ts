import { Rng } from '../core/rng';
import { MERCHANT, RUN, SITES } from '../content/balance';
import type { UpgradeOption } from './upgrades';

/**
 * Área do mapa em relação à versão anterior (lado 690 m): 0,5 = metade da área (lado ~488 m).
 * As quantidades de obstáculos, baús, santuários e decoração seguem o mesmo fator, então a
 * densidade do mapa não muda.
 */
export const MAP_AREA_SCALE = 0.5;
export const MAP_HALF = Math.round(345 * Math.sqrt(MAP_AREA_SCALE));
export const PLAY_HALF = MAP_HALF - 10;
/** Quantidade proporcional à área (mínimo 1). */
export const byArea = (n: number) => Math.max(1, Math.round(n * MAP_AREA_SCALE));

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
  kind: 'campfire' | 'altar' | 'merchant';
  /** Ofertas do mercador (geradas ao abrir pela primeira vez). */
  offers?: UpgradeOption[];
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

/** Vilões que guardam covis, por ato. */
export const LAIR_VILLAINS: Record<number, string[]> = { 1: ['butcher', 'bride', 'witch'], 2: ['flayed_lord', 'cinder_witch', 'reaper'], 3: ['butcher', 'witch', 'reaper'] };
/** Altura da superfície da água/lava. */
export const LIQUID_Y = -3.4;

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
  /** Platôs de acesso difícil (topo plano, penhasco, uma rampa). */
  readonly plateaus: { x: number; z: number; r: number; h: number; ramp: number }[] = [];
  private readonly grid: number[][];
  private readonly gridCell = 10;
  private readonly gridCols: number;
  private readonly biomeNoise: ValueNoise;

  /** Fase: 1 = cemitério; 2 = abismo de cinzas (lava no lugar do pântano, mais montanhas); 3 = catedral. */
  readonly stage: number;
  /** Abismo de cinzas: lava nas baixadas. */
  readonly abyss: boolean;
  /** Portal do chefe (null na pista de movimento e na arena). */
  portal: { x: number; z: number } | null = null;

  constructor(rng: Rng, stage = 1, readonly layout: 'run' | 'movetest' | 'arena' = 'run') {
    this.stage = stage;
    this.abyss = stage === 2 && layout === 'run';
    const abyss = this.abyss;
    const noise = new ValueNoise(rng);
    this.biomeNoise = new ValueNoise(rng);
    const ridgeNoise = new ValueNoise(rng);
    this.gridCols = Math.ceil((MAP_HALF * 2) / this.gridCell);
    this.grid = Array.from({ length: this.gridCols * this.gridCols }, () => []);

    if (layout !== 'run') {
      const fn = layout === 'arena' ? arenaHeight : moveTestHeight;
      this.heights = new Float32Array(this.n * this.n);
      for (let iz = 0; iz < this.n; iz++)
        for (let ix = 0; ix < this.n; ix++) this.heights[iz * this.n + ix] = fn(ix - MAP_HALF, iz - MAP_HALF);
      return;
    }

    // Platôs: topo plano, penhasco em volta e UMA rampa de acesso (o resto só no pulo).
    for (let i = 0; i < byArea(abyss ? 22 : 16); i++) {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(70, PLAY_HALF - 45);
      this.plateaus.push({
        x: Math.cos(a) * d, z: Math.sin(a) * d, r: rng.range(13, 26), h: rng.range(6.5, 12),
        ramp: rng.range(0, Math.PI * 2),
      });
    }

    this.heights = new Float32Array(this.n * this.n);
    for (let iz = 0; iz < this.n; iz++) {
      for (let ix = 0; ix < this.n; ix++) {
        const x = ix - MAP_HALF;
        const z = iz - MAP_HALF;
        // relevo base (colinas largas + ondulação + detalhe)
        let h =
          noise.sample(x / 95, z / 95) * 13 +
          noise.sample(x / 34 + 50, z / 34 + 50) * 4.5 +
          noise.sample(x / 11 + 100, z / 11 + 100) * 0.8;
        // cordilheiras: ruído "ridged" (1-|n|)^3 só onde a máscara de montanha permite
        const mountMask = smoothstep(0.05, 0.4, ridgeNoise.sample(x / 170 + 9, z / 170 - 4));
        if (mountMask > 0) {
          const rn = 1 - Math.abs(ridgeNoise.sample(x / 62, z / 62));
          h += rn * rn * rn * (abyss ? 40 : 30) * mountMask;
        }
        // ravinas: vales estreitos e fundos
        const rv = 1 - Math.abs(noise.sample(x / 58 + 200, z / 58 - 70));
        const ravMask = smoothstep(-0.1, 0.3, ridgeNoise.sample(x / 140 - 30, z / 140 + 60));
        h -= smoothstep(0.9, 0.985, rv) * 9 * ravMask;
        // platôs com penhascos
        for (const m of this.plateaus) {
          const dx = x - m.x;
          const dz = z - m.z;
          if (Math.abs(dx) > m.r * 2 || Math.abs(dz) > m.r * 2) continue;
          const d = Math.hypot(dx, dz);
          let da = Math.abs(Math.atan2(dz, dx) - m.ramp) % (Math.PI * 2);
          if (da > Math.PI) da = Math.PI * 2 - da;
          // na rampa o declive se estende até 2x o raio; fora dela cai em poucos metros
          const rampW = smoothstep(0.42, 0.18, da);
          const outer = m.r * (1 + rampW * 1.1);
          const inner = m.r * 0.86;
          const top = m.h + noise.sample(x / 9 + 300, z / 9) * 0.35;
          const k = 1 - smoothstep(inner, outer, d);
          if (k > 0) h = Math.max(h, h * (1 - k) + (h * 0.3 + top) * k);
        }
        // pântano afunda o terreno
        const sw = this.swampness(x, z);
        if (sw > 0) h = h * (1 - sw * 0.75) - sw * 3.2;
        // clareira do início, plana
        const dc = Math.hypot(x, z);
        h *= smoothstep(12, 55, dc);
        // borda: cordilheira alta que fecha o vale
        h += smoothstep(PLAY_HALF - 45, MAP_HALF, Math.max(Math.abs(x), Math.abs(z))) * 38;
        this.heights[iz * this.n + ix] = h;
      }
    }

    // Ato II: a lava preenche as bacias (anda-se na superfície, com os pés no magma)
    if (abyss) for (let i = 0; i < this.heights.length; i++) if (this.heights[i] < LIQUID_Y - 0.12) this.heights[i] = LIQUID_Y - 0.12;

    const taken: { x: number; z: number; r: number }[] = [];
    const free = (x: number, z: number, r: number) => {
      if (Math.hypot(x, z) < 14 + r) return false;
      // nada em encosta íngreme (nem no meio do penhasco), nem dentro da lava (Ato II)
      if (this.slopeAt(x, z) > 0.75) return false;
      if (this.abyss && this.swampness(x, z) > 0.25) return false;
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

    // Recompensas no topo dos platôs: quem sobe (pela rampa ou no pulo) é recompensado.
    this.plateaus.forEach((m, k) => {
      if (k % 2 === 0) {
        this.chests.push({ x: m.x, z: m.z, cost: 0, opened: false, free: false, kind: k % 4 === 0 ? 'gold' : 'blood' });
        taken.push({ x: m.x, z: m.z, r: 3 });
      } else if (k % 4 === 1) {
        this.shrines.push({ x: m.x, z: m.z, r: 3.5, kind: 'power', charge: 0, used: false });
        taken.push({ x: m.x, z: m.z, r: 5 });
      }
    });

    // Covis de vilões: longe do centro e entre si.
    const lairAngle = rng.range(0, Math.PI * 2);
    const lairs = LAIR_VILLAINS[Math.min(3, stage)];
    lairs.forEach((v, k) => {
      const a = lairAngle + (k / lairs.length) * Math.PI * 2 + rng.range(-0.3, 0.3);
      const d = rng.range(PLAY_HALF * 0.55, PLAY_HALF - 40);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      taken.push({ x, z, r: 12 });
      this.lairs.push({ x, z, villain: v, state: 0 });
    });

    // Portal do chefe: num ponto plano, longe do início, em direção aleatória.
    for (let k = 0; k < 60 && !this.portal; k++) {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(RUN.portalDist[0], RUN.portalDist[1]);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (free(x, z, 7) && this.slopeAt(x, z) < 0.3) {
        taken.push({ x, z, r: 9 });
        this.portal = { x, z };
      }
    }
    if (!this.portal) this.portal = { x: RUN.portalDist[0], z: 0 };

    const shrineKinds: ShrineKind[] = [
      ...Array<ShrineKind>(byArea(9)).fill('power'), ...Array<ShrineKind>(byArea(5)).fill('greed'), ...Array<ShrineKind>(byArea(6)).fill('curse'),
    ];
    for (const kind of shrineKinds) {
      const p = place(5);
      if (p) this.shrines.push({ ...p, r: 3.5, kind, charge: 0, used: false });
    }
    for (let i = 0; i < byArea(10); i++) {
      const p = place(3, 30, 30);
      if (p) this.sites.push({ ...p, kind: 'campfire', used: false, charge: SITES.campfireCharge });
    }
    for (let i = 0; i < byArea(8); i++) {
      const p = place(3, 30, 40);
      if (p) this.sites.push({ ...p, kind: 'altar', used: false, charge: 0 });
    }
    for (let i = 0; i < byArea(MERCHANT.count); i++) {
      const p = place(3, 30, 35);
      if (p) this.sites.push({ ...p, kind: 'merchant', used: false, charge: 0 });
    }

    const chestRoll = (): ChestKind => {
      const r = rng.next();
      return r < 0.34 ? 'wood' : r < 0.68 ? 'iron' : r < 0.8 ? 'gold' : r < 0.9 ? 'blood' : 'mimic';
    };
    for (let i = 0; i < byArea(48); i++) {
      const p = place(2);
      if (p) this.chests.push({ ...p, cost: 0, opened: false, free: false, kind: i < 4 ? 'wood' : chestRoll() });
    }

    for (let i = 0; i < byArea(1300); i++) {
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

  /** Lava (Ato II): baixadas do 'pântano' viram rios de magma. */
  isLava(x: number, z: number): boolean {
    return this.abyss && this.height(x, z) < LIQUID_Y - 0.05;
  }

  /** 0..1: quanto o ponto é pântano. */
  swampness(x: number, z: number): number {
    const a = this.biomeNoise.sample(x / 110 + 7, z / 110 + 3);
    return smoothstep(-0.18, -0.4, a);
  }

  biomeAt(x: number, z: number): Biome {
    if (this.layout !== 'run') return this.layout === 'arena' ? 'ruins' : 'cemetery';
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

  /** Inclinação (subida por unidade horizontal). >1,2 é penhasco. */
  slopeAt(x: number, z: number): number {
    return Math.hypot(this.gradX(x, z), this.gradZ(x, z));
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

  /** Altura do topo de um obstáculo (árvores não têm topo: a copa não segura ninguém). */
  obTop(o: Obstacle): number {
    return o.kind === OB_TREE ? Infinity : this.height(o.x, o.z) + o.h;
  }

  /** Chão sob um ponto contando o topo dos obstáculos até a altura `y`. */
  floor(x: number, z: number, y: number): number {
    let h = this.height(x, z);
    const cx = Math.floor((x + MAP_HALF) / this.gridCell);
    const cz = Math.floor((z + MAP_HALF) / this.gridCell);
    if (cx < 0 || cz < 0 || cx >= this.gridCols || cz >= this.gridCols) return h;
    for (const k of this.grid[cz * this.gridCols + cx]) {
      const o = this.obstacles[k];
      const dx = x - o.x;
      const dz = z - o.z;
      if (dx * dx + dz * dz > o.r * o.r) continue;
      const top = this.obTop(o);
      if (top <= y && top > h) h = top;
    }
    return h;
  }

  /**
   * Empurra um círculo para fora dos obstáculos. Escreve o resultado em `out`.
   * Retorna true se houve colisão.
   */
  /** `y` (pés): obstáculos com o topo abaixo disso não empurram (o herói passa ou fica por cima). */
  pushOut(x: number, z: number, r: number, out: { x: number; z: number }, y = -Infinity): boolean {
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
      if (y > -1e9 && this.obTop(o) <= y) continue;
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

/**
 * Pista do `?movetest`: plano em volta do início, rampas de inclinação conhecida ao norte (−z,
 * para onde a câmera olha no início), cada uma com um platô que termina em borda (coyote time),
 * e duas ladeiras longas ao sul (+z) para medir o deslize em descida.
 */
export const MOVETEST = {
  /** Rampas: centro em x, inclinação (subida por unidade). Todas sobem 8 m a partir de z = −40. */
  ramps: [
    { x: -64, grade: 0.15 }, { x: -32, grade: 0.3 }, { x: 0, grade: 0.45 }, { x: 32, grade: 0.7 }, { x: 64, grade: 1.0 },
  ],
  rampStartZ: -40,
  rampHeight: 8,
  rampHalfWidth: 9,
  plateauLen: 24,
  /** Ladeiras ao sul: sobem de z = slopeStartZ até o topo, com inclinação `grade`. */
  slopes: [{ x: -40, grade: 0.2 }, { x: 40, grade: 0.35 }],
  slopeStartZ: 30,
  slopeHeight: 30,
  slopeHalfWidth: 14,
} as const;

export function moveTestHeight(x: number, z: number): number {
  const M = MOVETEST;
  let h = 0;
  for (const r of M.ramps) {
    if (Math.abs(x - r.x) > M.rampHalfWidth) continue;
    const d = M.rampStartZ - z; // distância percorrida rampa acima
    const len = M.rampHeight / r.grade;
    if (d > 0 && d <= len) h = d * r.grade;
    else if (d > len && d <= len + M.plateauLen) h = M.rampHeight;
  }
  for (const sl of M.slopes) {
    if (Math.abs(x - sl.x) > M.slopeHalfWidth) continue;
    const d = z - M.slopeStartZ;
    if (d > 0) h = Math.max(h, Math.min(M.slopeHeight, d * sl.grade));
  }
  // borda alta que fecha a área
  h += smoothstep(PLAY_HALF - 45, MAP_HALF, Math.max(Math.abs(x), Math.abs(z))) * 38;
  return h;
}

/** Arena do chefe final: disco plano cercado por um paredão (não dá para fugir da luta). */
export function arenaHeight(x: number, z: number): number {
  const d = Math.hypot(x, z);
  return smoothstep(RUN.arenaRadius, RUN.arenaRadius + 6, d) * 14 + smoothstep(RUN.arenaRadius + 6, RUN.arenaRadius + 40, d) * 24;
}
