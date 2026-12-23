import * as THREE from 'three';
import { VFX, type SpellFx } from '../content/vfx';
import { AREA_CAP, AR_BLAST, AR_MINE, AR_POOL, AR_STRIKE, AR_TELEGRAPH } from '../game/stores';
import { Bolts, P_ADD, P_FLAT, P_GROUND, P_STRETCH, P_UP, SpriteBatch, SpriteFx, type FxBatches } from './sprites';
import { CELL, vfxAtlas } from './vfxAtlas';
import { AMBIENT, PALETTE } from '../content/palette';

const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Mistura a cor com branco (k = 0..1). */
function lighten(hex: number, k: number): number {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  return (Math.round(r + (255 - r) * k) << 16) | (Math.round(g + (255 - g) * k) << 8) | Math.round(b + (255 - b) * k);
}
function darken(hex: number, k: number): number {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  return (Math.round(r * k) << 16) | (Math.round(g * k) << 8) | Math.round(b * k);
}

/** Dados mínimos de uma área para desenhar (evita depender do World inteiro). */
export interface AreaView {
  kind: number; art: number; x: number; y: number; z: number; r: number;
  life: number; maxLife: number; delay: number; maxDelay: number; color: number; idx: number;
}

/**
 * Arte de todas as habilidades: projéteis, áreas, telegrafias, armas contínuas, magias dos heróis
 * e coletáveis. Tudo sai de um atlas procedural em 4 lotes de sprites (4 draw calls).
 */
export class VfxArt implements FxBatches {
  readonly add: SpriteBatch;
  readonly alpha: SpriteBatch;
  readonly gAdd: SpriteBatch;
  readonly gAlpha: SpriteBatch;
  readonly fx = new SpriteFx();
  readonly bolts = new Bolts();
  private t = 0;
  private readonly lastLife = new Float32Array(AREA_CAP);

  constructor(scene: THREE.Scene) {
    const { tex } = vfxAtlas();
    this.add = new SpriteBatch(tex, 9000, true, false);
    this.alpha = new SpriteBatch(tex, 3000, false, false);
    this.gAdd = new SpriteBatch(tex, 1500, true, true);
    this.gAlpha = new SpriteBatch(tex, 1200, false, true);
    this.gAlpha.mesh.renderOrder = -11;
    scene.add(this.gAlpha.mesh, this.gAdd.mesh, this.alpha.mesh, this.add.mesh);
  }

  begin(time: number, fog: THREE.Fog | null): void {
    this.t = time;
    for (const b of [this.add, this.alpha, this.gAdd, this.gAlpha]) {
      if (fog) b.setFog(fog.near, fog.far);
      b.begin();
    }
  }

  end(dt: number): void {
    this.fx.update(dt, this);
    this.bolts.update(dt, this.add);
    this.add.end();
    this.alpha.end();
    this.gAdd.end();
    this.gAlpha.end();
  }

  // ------------------------------------------------------------ projéteis

  projectile(art: number, i: number, x: number, y: number, z: number, vx: number, vz: number, s: number, color: number, owner: number): void {
    const T = this.t;
    const sp = Math.hypot(vx, vz) || 1;
    const dx = vx / sp, dz = vz / sp;
    const { add, alpha, fx } = this;
    switch (art) {
      case VFX.ARCANE:
      case VFX.STORM: {
        const k = art === VFX.STORM ? 1.45 : 1;
        add.bill(CELL.GLOW, x, y, z, s * 6.5 * k, 0, color, 0.8, 1.2);
        add.axis(CELL.SPARK, x - dx * s * 2.6 * k, y, z - dz * s * 2.6 * k, s * 2 * k, s * 8 * k, dx, 0, dz, color, 0.75, 1.3);
        add.bill(CELL.ORB, x, y, z, s * 2.6 * k, -T * 4, color, 1, 1.4);
        add.bill(CELL.STAR, x, y, z, s * 4.4 * k, T * 5 + i, 0xffffff, 0.9);
        if (art === VFX.STORM) add.bill(CELL.RUNE, x, y, z, s * 5.5, T * 4 + i, color, 0.65, 1.4);
        if (Math.random() < 0.4) fx.emit(CELL.GLOW, P_ADD, x, y, z, rnd(-1, 1), rnd(0, 1.5), rnd(-1, 1), 0.4, s * 1.4, 0, 0xffffff, color, 0.9, 0, 1);
        break;
      }
      case VFX.DISC:
        add.bill(CELL.GLOW, x, y, z, s * 4.5, 0, color, 0.45, 1.2);
        add.bill(CELL.SLASH, x, y, z, s * 3.6, T * 22 + i, color, 1, 1.4);
        add.bill(CELL.SLASH, x, y, z, s * 3.0, T * 22 + i + 3.14, 0xffffff, 0.6);
        break;
      case VFX.MOON:
        add.bill(CELL.GLOW, x, y, z, s * 4.5, 0, color, 0.3, 1.1);
        for (let k = 3; k >= 0; k--) {
          add.bill(CELL.MOON, x - vx * 0.022 * k, y, z - vz * 0.022 * k, s * 3, -(T * 16 + i) + k * 0.5, k ? color : 0xffffff, k ? 0.28 / k : 0.95, 1.1);
        }
        break;
      case VFX.SOUL:
        add.bill(CELL.GLOW, x, y, z, s * 5, 0, color, 0.55, 1.2);
        add.axis(CELL.WISP, x, y, z, s * 3.4, s * 4.4, dx, 0, dz, color, 0.95, 1.3);
        break;
      case VFX.LANTERN:
        add.bill(CELL.GLOW, x, y, z, s * 5, 0, color, 0.6, 1.2);
        add.axis(CELL.WISP, x, y, z, s * 3, s * 4, dx, 0, dz, lighten(color, 0.3), 1, 1.3);
        if (Math.random() < 0.3) fx.emit(CELL.GLOW, P_ADD, x, y, z, 0, 0.6, 0, 0.5, s * 1.2, 0, color, color, 0.7);
        break;
      case VFX.FEATHER:
        alpha.axis(CELL.FEATHER, x, y, z, s * 2.6, s * 6, dx, 0, dz, 0x263238, 1);
        add.axis(CELL.SPARK, x - dx * s * 3, y, z - dz * s * 3, s * 1.2, s * 6, dx, 0, dz, color, 0.5);
        break;
      case VFX.THORN:
        add.bill(CELL.GLOW, x, y, z, s * 4, 0, color, 0.45, 1.3);
        alpha.bill(CELL.PETAL, x, y, z, s * 3.2, T * 12 + i, lighten(color, 0.1), 1, 1.1);
        break;
      case VFX.BREAD: {
        // o pão em si é 3D (game_renderer): aqui só migalhas
        if (Math.random() < 0.35) fx.emit(CELL.DOTS, 0, x, y, z, rnd(-1, 1), rnd(0, 1), rnd(-1, 1), 0.4, 0.4, 0.15, 0xe0a050, 0x9a6430, 0.9, 6);
        break;
      }
      case VFX.BALL: {
        add.axis(CELL.SPARK, x - dx * s * 2.2, y, z - dz * s * 2.2, s * 1.6, s * 6.5, dx, 0, dz, 0xffffff, 0.45);
        if (color !== 0xe3f2fd && Math.random() < 0.6) fx.emit(CELL.FLAME, P_ADD, x, y, z, rnd(-1, 1), rnd(0, 2), rnd(-1, 1), 0.35, s * 2, 0.1, 0xffe0a0, 0xff6d00, 0.9, -2, 1, 0, 0);
        break;
      }
      case VFX.SHEEP: {
        if (Math.random() < 0.3) fx.emit(CELL.SMOKE, 0, x, y, z, rnd(-1, 1), 0.6, rnd(-1, 1), 0.5, 0.4, 0.8, 0xffffff, 0xd8d8e8, 0.7, 0, 1);
        break;
      }
      case VFX.BUBBLE: {
        const wob = 1.0 + Math.sin(T * 7 + i) * 0.08;
        alpha.bill(CELL.ORB, x, y, z, s * 2.5 * wob, 0, color, 0.35);
        add.bill(CELL.RING, x, y, z, s * 2.7 * wob, 0, lighten(color, 0.45), 0.95, 1.2);
        add.bill(CELL.GLOW, x - s * 0.5, y + s * 0.6, z, s * 0.9, 0, 0xffffff, 0.95);
        alpha.bill(CELL.SWIRL, x, y, z, s * 1.7, -T * 3 + i, 0xb388ff, 0.8);
        if (Math.random() < 0.12) fx.emit(CELL.RING, P_ADD, x, y, z, rnd(-0.5, 0.5), 1, rnd(-0.5, 0.5), 0.6, 0.15, 0.4, 0xffffff, color, 0.9, -1);
        break;
      }
      case VFX.HOSTILE:
      case VFX.BOSS_SHOT: {
        // ameaça: caveira em chamas com rastro de fogo — SEMPRE na cor de alerta (legibilidade)
        const k = art === VFX.BOSS_SHOT ? 1.55 : 1.05;
        color = PALETTE.alert;
        add.bill(CELL.GLOW, x, y, z, s * 6 * k, 0, color, 0.9, 1.3);
        add.axis(CELL.FLAME, x - dx * s * 1.6 * k, y, z - dz * s * 1.6 * k, s * 3.2 * k, s * 6.5 * k, -dx, 0, -dz, PALETTE.alertHot, 0.9, 1.5);
        alpha.bill(CELL.SKULL, x, y + s * 0.1, z, s * 2.6 * k, Math.sin(T * 9 + i) * 0.25, lighten(PALETTE.alertHot, 0.55), 1);
        if (Math.random() < 0.3) fx.emit(CELL.GLOW, P_ADD, x, y, z, rnd(-1, 1), rnd(0.5, 2), rnd(-1, 1), 0.35, s * 1.3, 0, lighten(color, 0.4), color, 0.8);
        break;
      }
      default:
        add.bill(CELL.GLOW, x, y, z, s * 5, 0, color, 0.7, 1.2);
        add.bill(CELL.ORB, x, y, z, s * 2.4, T * 3, color, 1, 1.3);
        if (owner === 0) add.axis(CELL.SPARK, x - dx * s * 2, y, z - dz * s * 2, s * 1.5, s * 6, dx, 0, dz, color, 0.6);
    }
  }

  // ------------------------------------------------------------ áreas

  area(a: AreaView): void {
    const T = this.t;
    const { add, alpha, gAdd, gAlpha, fx } = this;
    const i = a.idx;
    const fresh = a.life > this.lastLife[i] + 1e-4;
    this.lastLife[i] = a.life;
    const { x, y, z, r: R, color } = a;
    const gy = y + 0.12;

    if (a.kind === AR_BLAST) {
      if (fresh) this.explosion(x, gy, z, R, color);
      return;
    }

    if (a.kind === AR_POOL) {
      const fade = Math.min(1, a.life / 0.4, (a.maxLife - a.life) / 0.15);
      const s = R * (0.3 + 0.7 * fade) * 2;
      switch (a.art) {
        case VFX.HOLY:
          gAdd.flat(CELL.GLOW, x, gy, z, s * 1.1, 0, color, 0.35 * fade);
          gAdd.flat(CELL.RUNE, x, gy, z, s, T * 0.35, color, 0.9 * fade, 1.3);
          gAdd.flat(CELL.RUNE, x, gy, z, s * 0.55, -T * 0.6, 0xffffff, 0.5 * fade);
          if (Math.random() < 0.5) fx.emit(CELL.GLOW, P_ADD, x + rnd(-1, 1) * R * 0.7, gy, z + rnd(-1, 1) * R * 0.7, 0, rnd(1.5, 3), 0, rnd(0.8, 1.4), 0.35, 0.1, 0xffffff, color, 0.9);
          break;
        case VFX.DREAM:
        case VFX.NIGHTMARE: {
          const dark = a.art === VFX.NIGHTMARE;
          gAlpha.flat(CELL.SMOKE, x, gy, z, s * 1.15, T * 0.3 + i, darken(color, dark ? 0.45 : 0.9), (dark ? 0.5 : 0.35) * fade);
          gAdd.flat(CELL.SWIRL, x, gy + 0.02, z, s * 0.95, -T * 1.6 + i, color, 0.4 * fade, 1.2);
          gAdd.flat(CELL.RING, x, gy + 0.03, z, s, 0, lighten(color, 0.3), 0.6 * fade);
          if (dark && Math.random() < 0.25) fx.emit(CELL.EYE, 0, x + rnd(-1, 1) * R * 0.65, gy + 0.6, z + rnd(-1, 1) * R * 0.65, 0, 0.8, 0, 0.9, 0.7, 1.0, 0xffffff, color, 1, 0, 0, 0, 0);
          if (Math.random() < 0.06 * R) fx.emit(dark ? CELL.WISP : CELL.RING, P_ADD, x + rnd(-1, 1) * R * 0.6, gy + 0.3, z + rnd(-1, 1) * R * 0.6, 0, rnd(1, 2), 0, 0.9, 0.5, 0.9, 0xffffff, color, 0.8, 0, 0.5, 0, 0);
          break;
        }
        case VFX.FIRE_TRAIL:
          gAlpha.flat(CELL.SCORCH, x, gy, z, s * 1.2, i, 0x1a0904, 0.55 * fade);
          if (Math.random() < 0.45) fx.emit(CELL.FLAME, P_ADD, x + rnd(-0.5, 0.5), gy + 0.2, z + rnd(-0.5, 0.5), 0, rnd(2, 4), 0, 0.45, 0.9, 0.2, 0xffe0a0, color, 0.9, -2, 1, rnd(-2, 2), 0);
          break;
        default: {
          // poça ácida (e Pântano de Almas)
          const swamp = a.art === VFX.SWAMP;
          gAlpha.flat(CELL.BUBBLES, x, gy, z, s * 1.05, T * 0.12 + i, darken(color, 0.75), 0.8 * fade);
          gAdd.flat(CELL.RING, x, gy + 0.02, z, s * 1.08, 0, color, 0.55 * fade, 1.2);
          gAdd.flat(CELL.GLOW, x, gy, z, s, 0, color, 0.22 * fade);
          if (Math.random() < 0.06 * R) fx.emit(CELL.RING, P_ADD, x + rnd(-1, 1) * R * 0.6, gy + 0.1, z + rnd(-1, 1) * R * 0.6, 0, rnd(0.6, 1.4), 0, 0.5, 0.15, 0.5, lighten(color, 0.4), color, 0.9);
          if (swamp && Math.random() < 0.03 * R) fx.emit(CELL.WISP, P_ADD, x + rnd(-1, 1) * R * 0.5, gy + 0.4, z + rnd(-1, 1) * R * 0.5, 0, rnd(1.5, 2.5), 0, 1.4, 1.2, 1.6, lighten(color, 0.3), color, 0.85, 0, 0.5, 0, 0);
        }
      }
      return;
    }

    if (a.kind === AR_MINE) {
      const armed = a.delay <= 0;
      const blink = armed && Math.sin(T * 10 + i) > 0 ? 1.5 : 0.8;
      gAdd.flat(CELL.GLOW, x, gy, z, 2.4, 0, color, armed ? 0.35 * blink : 0.15);
      if (a.art === VFX.GARDEN) {
        alpha.bill(CELL.SEED, x, gy + 0.6, z, 1.5, T * 0.8 + i, 0x3e2723, 1);
        add.bill(CELL.GLOW, x, gy + 0.6, z, 2.2, 0, color, 0.5 * blink);
        add.bill(CELL.EYE, x, gy + 0.62, z, 1.15, 0, color, 1, 1.2 * blink);
      } else {
        add.bill(CELL.GLOW, x, gy + 0.5, z, 1.9, 0, color, 0.55 * blink);
        alpha.bill(CELL.SEED, x, gy + 0.5, z, 1.2, T * 1.5 + i, lighten(color, 0.25), 1);
      }
      return;
    }

    if (a.kind === AR_STRIKE) {
      if (a.delay <= 0) return;
      const prog = 1 - a.delay / a.maxDelay;
      gAdd.flat(CELL.RUNE, x, gy, z, R * 2 * (0.6 + 0.4 * prog), T * 2 + i, color, 0.3 + 0.55 * prog, 1.2);
      const h = (1 - prog) * 18;
      const cell = a.art === VFX.BLADESKY ? CELL.BLADE : CELL.SHARD;
      add.axis(CELL.SPARK, x, gy + 1 + h + R * 1.6, z, R * 0.45, R * 4, 0, -1, 0, color, 0.55);
      add.axis(cell, x, gy + 0.8 + h, z, R * 0.55, R * 1.9, 0, -1, 0, color, 1, 1.4);
      add.bill(CELL.GLOW, x, gy + 0.8 + h, z, R * 1.4, 0, color, 0.5);
      return;
    }

    if (a.kind === AR_TELEGRAPH) {
      if (a.delay <= 0) return;
      const prog = 1 - a.delay / a.maxDelay;
      const blink = 0.7 + Math.sin(T * 25) * 0.3;
      switch (a.art) {
        case VFX.HANDS: {
          gAlpha.flat(CELL.CRACK, x, gy, z, R * 2.4 * Math.min(1, prog * 1.6), i, 0x120a06, 0.85);
          gAdd.flat(CELL.DANGER, x, gy + 0.02, z, R * 2, T * 0.5, 0xff3d00, (0.35 + 0.35 * blink) * Math.min(1, prog * 3));
          const rise = Math.max(0, Math.min(1, (prog - 0.3) / 0.7));
          for (let k = 0; k < 3; k++) {
            const ang = k * 2.1 + i;
            alpha.bill(CELL.HAND, x + Math.cos(ang) * R * 0.45, gy - 1.4 + rise * 2.3, z + Math.sin(ang) * R * 0.45, 2.4, Math.sin(T * 7 + k) * 0.15, 0xd7ccc8, Math.min(1, rise * 2));
          }
          if (Math.random() < 0.4) fx.emit(CELL.SMOKE, 0, x + rnd(-1, 1) * R * 0.5, gy, z + rnd(-1, 1) * R * 0.5, 0, rnd(0.5, 1.2), 0, 0.8, 0.6, 1.6, 0x3e2f25, 0x1a120c, 0.5, 0, 1, rnd(-1, 1));
          break;
        }
        case VFX.METEOR: {
          gAdd.flat(CELL.DANGER, x, gy, z, R * 2 * (0.5 + 0.5 * prog), T * 1.5, PALETTE.alert, 0.35 + 0.45 * blink, 1.2);
          const h = (1 - prog) * 30;
          const mx = x + h * 0.35, mz = z + h * 0.2, my = gy + h + 0.6;
          add.bill(CELL.GLOW, mx, my, mz, 6, 0, 0xff6d00, 0.9, 1.3);
          add.axis(CELL.FLAME, mx + 1.2, my + 2.6, mz + 0.7, 3.4, 7.5, 0.35, 1, 0.2, 0xff9e40, 0.95, 1.4);
          alpha.bill(CELL.SEED, mx, my, mz, 2.4, T * 4 + i, 0x3a2418, 1);
          if (Math.random() < 0.7) fx.emit(CELL.SMOKE, 0, mx, my + 0.5, mz, rnd(-0.5, 0.5), rnd(0, 1), rnd(-0.5, 0.5), 0.9, 1.2, 3, 0x4e3a30, 0x1a1210, 0.45, 0, 1, rnd(-1, 1));
          if (Math.random() < 0.6) fx.emit(CELL.GLOW, P_ADD, mx, my, mz, rnd(-2, 2), rnd(-1, 2), rnd(-2, 2), 0.4, 0.6, 0.05, 0xffd180, 0xff3d00, 1, 6);
          break;
        }
        default: {
          // pancadas (inimigos) e golpes de chefe
          const boss = a.art === VFX.BOSS_SLAM;
          gAdd.flat(CELL.DANGER, x, gy, z, R * 2, boss ? T * 0.8 : 0, PALETTE.alert, (0.3 + 0.35 * blink) * Math.min(1, prog * 4), 1.3);
          gAdd.flat(CELL.RING, x, gy + 0.02, z, R * 2 * prog, 0, PALETTE.alertHot, 0.85, 1.2);
          if (boss) gAdd.flat(CELL.RUNE, x, gy + 0.03, z, R * 1.5, -T * 1.4 + i, color, 0.55 * prog, 1.2);
        }
      }
    }
  }

  /** Disparo de uma área com atraso (golpe do céu ou telegrafia). */
  fired(kind: number, art: number, x: number, gy: number, z: number, R: number, color: number): void {
    if (kind === AR_STRIKE) this.impact(x, gy, z, R, color, art === VFX.BLADESKY ? CELL.BLADE : CELL.SHARD);
    else if (kind === AR_TELEGRAPH) this.telegraphHit(art, x, gy, z, R, color);
  }

  /** Explosão (AR_BLAST): clarão, onda de choque, chão rachado, faíscas e fumaça. */
  explosion(x: number, gy: number, z: number, R: number, color: number): void {
    const fx = this.fx;
    fx.emit(CELL.GLOW, P_ADD, x, gy + 1, z, 0, 0, 0, 0.22, R * 0.8, R * 1.6, lighten(color, 0.6), color, 0.55);
    fx.emit(CELL.STAR, P_ADD, x, gy + 1, z, 0, 0, 0, 0.18, R * 0.7, R * 1.3, 0xffffff, color, 0.7, 0, 0, 3);
    fx.emit(CELL.RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.4, R * 0.5, R * 2.2, lighten(color, 0.4), color, 0.75);
    fx.emit(CELL.CRACK, P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 1.6, R * 1.4, R * 1.6, 0x140a06, 0x140a06, 0.75, 0, 0, 0);
    fx.emit(CELL.SCORCH, P_GROUND | P_FLAT, x, gy - 0.01, z, 0, 0, 0, 2, R * 1.2, R * 1.4, 0x0e0806, 0x0e0806, 0.55, 0, 0, 0);
    const n = Math.min(26, 8 + R * 2) * this.fx.density;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * TAU;
      const s = rnd(6, 14) * Math.sqrt(R / 3);
      fx.emit(CELL.SPARK, P_ADD | P_STRETCH, x, gy + 0.6, z, Math.cos(a) * s, rnd(3, 10), Math.sin(a) * s, rnd(0.3, 0.6), 0.25, 0.06, 0xffffff, color, 1, 20, 1.5);
    }
    for (let k = 0; k < 4; k++) {
      fx.emit(CELL.SMOKE, 0, x + rnd(-1, 1) * R * 0.4, gy + 0.6, z + rnd(-1, 1) * R * 0.4, rnd(-1, 1), rnd(1, 2.5), rnd(-1, 1), rnd(0.8, 1.3), R * 0.5, R * 1.1, 0x3a2e2a, 0x110c0c, 0.5, -0.5, 1, rnd(-1, 1));
    }
  }

  /** Cristais/lâminas que caem do céu cravam no chão. */
  private impact(x: number, gy: number, z: number, R: number, color: number, cell: number): void {
    const fx = this.fx;
    fx.emit(CELL.GLOW, P_ADD, x, gy + 0.6, z, 0, 0, 0, 0.22, R * 0.7, R * 1.5, lighten(color, 0.5), color, 0.6);
    fx.emit(CELL.RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.35, R * 0.5, R * 2.1, lighten(color, 0.5), color, 0.8);
    fx.emit(CELL.CRACK, P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 1.2, R * 1.2, R * 1.3, 0x120a10, 0x120a10, 0.6, 0, 0, 0);
    for (let k = 0; k < 7; k++) {
      const a = Math.random() * TAU;
      const s = rnd(4, 9);
      fx.emit(cell, P_ADD | P_STRETCH, x, gy + 0.4, z, Math.cos(a) * s, rnd(4, 9), Math.sin(a) * s, rnd(0.35, 0.55), 0.35, 0.15, lighten(color, 0.4), color, 1, 22, 1);
    }
  }

  private telegraphHit(art: number, x: number, gy: number, z: number, R: number, color: number): void {
    const fx = this.fx;
    if (art === VFX.HANDS) {
      // as mãos agarram: sobem num tranco e afundam
      for (let k = 0; k < 4; k++) {
        const a = k * 1.57 + Math.random();
        fx.emit(CELL.HAND, 0, x + Math.cos(a) * R * 0.4, gy + 0.6, z + Math.sin(a) * R * 0.4, 0, 3, 0, 0.5, 2.6, 2.9, 0xe0d4cc, 0x8d7f78, 1, 9, 0, 0, rnd(-0.3, 0.3));
      }
      for (let k = 0; k < 8; k++) fx.emit(CELL.SMOKE, 0, x + rnd(-1, 1) * R * 0.6, gy + 0.3, z + rnd(-1, 1) * R * 0.6, rnd(-1, 1), rnd(1, 2), rnd(-1, 1), rnd(0.8, 1.2), 1, 2.6, 0x4a3a2e, 0x1a120c, 0.6, 0, 1.5, rnd(-1, 1));
      fx.emit(CELL.CRACK, P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 1.4, R * 2.2, R * 2.3, 0x120a06, 0x120a06, 0.85, 0, 0, 0);
      return;
    }
    this.explosion(x, gy, z, R * (art === VFX.METEOR ? 1.1 : 0.9), art === VFX.METEOR ? 0xff6d00 : color);
    if (art === VFX.METEOR) for (let k = 0; k < 10; k++) fx.emit(CELL.FLAME, P_ADD, x + rnd(-1, 1) * R * 0.5, gy + 0.3, z + rnd(-1, 1) * R * 0.5, 0, rnd(2, 5), 0, rnd(0.5, 0.9), 1.4, 0.3, 0xffe0a0, 0xff3d00, 0.95, -2, 1, rnd(-2, 2), 0);
  }

  // ------------------------------------------------------------ armas contínuas

  orbitBlade(bx: number, by: number, bz: number, ang: number, s: number, color: number, evolved: boolean): void {
    const tx = Math.cos(ang), tz = -Math.sin(ang);
    const steel = evolved ? 0xffffff : lighten(color, 0.2);
    this.add.bill(CELL.GLOW, bx, by, bz, 1.8 * s, 0, color, 0.35);
    for (let k = 4; k >= 1; k--) {
      this.add.axis(CELL.BLADE, bx - tx * k * 0.32 * s, by, bz - tz * k * 0.32 * s, 0.75 * s, 2.1 * s, tx, 0, tz, color, 0.28 / k, 1.2);
    }
    this.alpha.axis(CELL.BLADE, bx, by, bz, 0.8 * s, 2.2 * s, tx, 0, tz, steel, 1);
    if (evolved) this.add.bill(CELL.SLASH, bx, by, bz, 2.6 * s, -ang - 1.2, color, 0.45, 1.3);
  }

  aura(x: number, gy: number, z: number, R: number, color: number, evolved: boolean): void {
    const T = this.t;
    const pulse = 1 + Math.sin(T * 4) * 0.03;
    this.gAdd.flat(CELL.GLOW, x, gy, z, R * 2.2, 0, color, 0.22);
    this.gAdd.flat(CELL.SUNBURST, x, gy + 0.01, z, R * 2 * pulse, T * 0.25, color, 0.5, 1.1);
    this.gAdd.flat(CELL.RING, x, gy + 0.02, z, R * 2.1, 0, color, 0.65, 1.2);
    if (evolved) this.gAdd.flat(CELL.RUNE, x, gy + 0.03, z, R * 1.5, -T * 0.4, lighten(color, 0.3), 0.55, 1.2);
    if (Math.random() < 0.7 * this.fx.density) {
      const a = Math.random() * TAU;
      const d = R * Math.sqrt(Math.random());
      this.fx.emit(CELL.FLAME, P_ADD, x + Math.cos(a) * d, gy + 0.2, z + Math.sin(a) * d, 0, rnd(1.5, 3), 0, rnd(0.4, 0.7), 0.5, 0.1, 0xffe9b0, color, 0.8, -1, 1, 0, 0);
    }
  }

  laser(px: number, py: number, pz: number, ang: number, len: number, wid: number, color: number): void {
    const dx = Math.sin(ang), dz = Math.cos(ang);
    const cx = px + dx * len * 0.5, cz = pz + dz * len * 0.5;
    this.add.axis(CELL.BEAM, cx, py, cz, wid * 3.4, len, dx, 0, dz, color, 0.75, 1.3);
    this.add.axis(CELL.BEAM, cx, py, cz, wid * 1.1, len, dx, 0, dz, 0xffffff, 0.95);
    this.add.bill(CELL.STAR, px + dx * len, py, pz + dz * len, wid * 6, this.t * 9, color, 1, 1.4);
    this.add.bill(CELL.GLOW, px + dx * 0.6, py, pz + dz * 0.6, wid * 5, 0, color, 0.8, 1.3);
    if (Math.random() < 0.6) {
      const d = Math.random() * len;
      this.fx.emit(CELL.GLOW, P_ADD, px + dx * d, py, pz + dz * d, rnd(-1, 1), rnd(0.5, 2), rnd(-1, 1), 0.35, wid * 1.5, 0, 0xffffff, color, 0.9);
    }
  }

  wall(x: number, y: number, z: number, gy: number, t: number): void {
    const c = 0xffcc80;
    this.add.bill(CELL.HEX, x, y + 1, z, 4.4 + Math.sin(this.t * 10) * 0.12, this.t * 0.6, c, 0.55 * Math.min(1, t * 3), 1.2);
    this.add.bill(CELL.GLOW, x, y + 1, z, 4.6, 0, c, 0.25);
    this.gAdd.flat(CELL.RING, x, gy, z, 4.6, 0, c, 0.6);
  }

  /** Sopro ígneo: língua de chamas em leque. */
  cone(x: number, y: number, z: number, a: number, r: number, color: number, half: number): void {
    const n = Math.round(9 * this.fx.density) + 2;
    for (let k = 0; k < n; k++) {
      const ang = a + (Math.random() - 0.5) * 2 * half * 0.85;
      const sp = (r / 0.4) * rnd(0.7, 1.1);
      this.fx.emit(CELL.FLAME, P_ADD, x + Math.sin(ang) * 0.6, y, z + Math.cos(ang) * 0.6, Math.sin(ang) * sp, rnd(0, 1.5), Math.cos(ang) * sp, rnd(0.3, 0.42), 0.6, r * 0.32, 0xfff3c4, color, 0.9, -3, 1.5, rnd(-3, 3));
    }
    this.fx.emit(CELL.SMOKE, 0, x + Math.sin(a) * r * 0.7, y + 0.5, z + Math.cos(a) * r * 0.7, Math.sin(a) * 2, 1.5, Math.cos(a) * 2, 0.7, 1, 2.6, 0x2e2420, 0x0c0808, 0.35, -1, 1, rnd(-1, 1));
  }

  /** Preleção (Renato): aura dourada no chão enquanto o bônus dura. */
  pep(x: number, y: number, z: number, gy: number, left: number): void {
    const k = Math.min(1.0, left * 2.0);
    this.gAdd.flat(CELL.SUNBURST, x, gy, z, 5.2 + Math.sin(this.t * 8) * 0.2, this.t * 0.8, 0xffc94a, 0.7 * k, 1.1);
    this.gAdd.flat(CELL.RING, x, gy + 0.02, z, 5.4, 0, 0xfff0b0, 0.8 * k);
    if (Math.random() < 0.5) this.fx.emit(CELL.STAR, P_ADD, x + rnd(-1.4, 1.4), y + rnd(0, 1), z + rnd(-1.4, 1.4), 0, rnd(2, 4), 0, 0.6, 0.45, 0.1, 0xffffff, 0xffc94a, 0.95);
  }

  /** Boneca Amaldiçoada da Duda: flutua no ombro (corpo de vestido preto + cabeça de porcelana). */
  doll(px: number, py: number, pz: number): void {
    const T = this.t;
    const x = px + Math.cos(T * 1.3) * 1.1;
    const z = pz + Math.sin(T * 1.3) * 1.1;
    const y = py + 2.1 + Math.sin(T * 2.4) * 0.15;
    this.add.bill(CELL.GLOW, x, y, z, 1.8, 0, 0xff4fa3, 0.45, 1.2);
    this.alpha.axis(CELL.WISP, x, y - 0.35, z, 0.75, 1.0, Math.sin(T * 3) * 0.2, 1, 0, 0x1a0a14, 0.95);
    this.alpha.bill(CELL.SKULL, x, y + 0.05, z, 0.55, Math.sin(T * 2) * 0.2, 0xffe0ee, 1);
    this.add.bill(CELL.STAR, x + 0.2, y + 0.3, z, 0.45, T * 3, 0xff4fa3, 0.8, 1.3);
    if (Math.random() < 0.15) this.fx.emit(CELL.HEART, P_ADD, x, y - 0.4, z, rnd(-0.3, 0.3), -0.6, rnd(-0.3, 0.3), 0.7, 0.25, 0.1, 0xff4fa3, 0xff4fa3, 0.8);
  }

  private ambAcc = [0, 0, 0];

  /** Atmosfera: cinzas caindo, vagalumes espectrais e névoa rasteira em volta do jogador. */
  ambient(stage: number, px: number, py: number, pz: number, dt: number, groundAt: (x: number, z: number) => number): void {
    const A = AMBIENT[stage] ?? AMBIENT[1];
    const d = this.fx.density;
    const acc = this.ambAcc;
    acc[0] += A.ashRate * d * dt;
    acc[1] += A.fireflyRate * d * dt;
    acc[2] += 1.2 * d * dt;
    while (acc[0] >= 1) {
      acc[0]--;
      this.fx.emit(CELL.GLOW, stage >= 2 ? P_ADD : 0, px + rnd(-28, 28), py + rnd(8, 16), pz + rnd(-28, 28), rnd(-0.6, 0.6), rnd(-1.6, -0.8), rnd(-0.6, 0.6), rnd(5, 8), 0.18, 0.12, A.ash, A.ash, stage >= 2 ? 0.9 : 0.55, 0, 0, 0);
    }
    while (acc[1] >= 1) {
      acc[1]--;
      const x = px + rnd(-22, 22), z = pz + rnd(-22, 22);
      this.fx.emit(CELL.GLOW, P_ADD, x, groundAt(x, z) + rnd(0.6, 2.4), z, rnd(-0.6, 0.6), rnd(-0.2, 0.4), rnd(-0.6, 0.6), rnd(3, 5), 0.32, 0.18, A.firefly, A.firefly, 0.9, 0, 0, 0);
    }
    while (acc[2] >= 1) {
      acc[2]--;
      const x = px + rnd(-26, 26), z = pz + rnd(-26, 26);
      this.fx.emit(CELL.SMOKE, 0, x, groundAt(x, z) + 0.7, z, rnd(-0.4, 0.4), 0.05, rnd(-0.4, 0.4), rnd(7, 10), 6, 10, A.mist, A.mist, A.mistAlpha, 0, 0, rnd(-0.1, 0.1));
    }
  }

  // ------------------------------------------------------------ coletáveis

  xpGem(x: number, y: number, z: number, s: number, color: number, big: boolean, i: number): void {
    this.add.bill(CELL.GLOW, x, y, z, 1.5 * s, 0, color, 0.6, 1.2);
    if (big) this.add.axis(CELL.WISP, x, y + 0.55 * s, z, 0.6 * s, 0.85 * s, Math.sin(this.t * 3 + i) * 0.25, 1, 0, color, 0.5, 1.1);
    if ((this.t * 0.9 + i * 0.37) % 1 < 0.07) this.add.bill(CELL.STAR, x, y + 0.2 * s, z, 1.1 * s, this.t, 0xffffff, 1);
  }

  heart(x: number, y: number, z: number, gy: number, i: number): void {
    const bt = (this.t * 1.4 + i * 0.13) % 1;
    const pulse = 1 + 0.22 * Math.exp(-bt * 14) + (bt > 0.2 ? 0.13 * Math.exp(-(bt - 0.2) * 14) : 0);
    this.add.axis(CELL.BEAM, x, gy + 3, z, 0.9, 6, 0, 1, 0, 0xff1744, 0.22);
    this.gAdd.flat(CELL.GLOW, x, gy + 0.05, z, 2.6, 0, 0xff1744, 0.35);
    this.add.bill(CELL.GLOW, x, y + 0.2, z, 2.6 * pulse, 0, 0xff1744, 0.55, 1.2);
    this.alpha.bill(CELL.HEART, x, y + 0.2, z, 1.25 * pulse, 0, 0xe8203a, 1, 1.15);
  }

  magnet(x: number, y: number, z: number, gy: number): void {
    const T = this.t;
    this.add.axis(CELL.BEAM, x, gy + 3, z, 0.9, 6, 0, 1, 0, 0x7c4dff, 0.25);
    this.gAdd.flat(CELL.RUNE, x, gy + 0.05, z, 2.8, T, 0x9575ff, 0.6, 1.2);
    this.add.bill(CELL.GLOW, x, y + 0.3, z, 2.6, 0, 0x7c4dff, 0.55, 1.2);
    this.alpha.bill(CELL.MAGNET, x, y + 0.3, z, 1.5, Math.sin(T * 2) * 0.3, 0xc5b3ff, 1, 1.1);
  }

  goldGlint(x: number, y: number, z: number, i: number): void {
    this.add.bill(CELL.GLOW, x, y, z, 1.0, 0, 0xffc94a, 0.32);
    if ((this.t * 0.8 + i * 0.29) % 1 < 0.06) this.add.bill(CELL.STAR, x, y + 0.15, z, 1.1, this.t, 0xfff3c4, 1);
  }

  // ------------------------------------------------------------ magias dos heróis

  spell(id: SpellFx, x: number, y: number, z: number, r: number, color: number): void {
    const fx = this.fx;
    const gy = y + 0.15;
    switch (id) {
      case 'void_rune':
        fx.emit(CELL.RUNE, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 1.4, r * 0.6, r * 2.3, 0xe1d0ff, color, 1, 0, 0, 1.4);
        fx.emit(CELL.RUNE, P_ADD | P_GROUND | P_FLAT, x, gy + 0.02, z, 0, 0, 0, 1.1, r * 0.3, r * 1.2, 0xffffff, color, 0.8, 0, 0, -2);
        fx.emit(CELL.SWIRL, P_ADD, x, y + 1.3, z, 0, 0, 0, 0.8, 1, 7, 0xffffff, color, 1, 0, 0, 7);
        fx.emit(CELL.RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.6, 1, r * 2.6, 0xffffff, color, 1);
        fx.emit(CELL.STAR, P_ADD, x, y + 1.2, z, 0, 0, 0, 0.3, 4, 10, 0xffffff, color, 1, 0, 0, 2);
        for (let k = 0; k < 36; k++) {
          const a = Math.random() * TAU;
          const d = Math.random() * r;
          fx.emit(CELL.SPARK, P_ADD | P_STRETCH, x + Math.cos(a) * d, gy, z + Math.sin(a) * d, 0, rnd(8, 16), 0, rnd(0.4, 0.8), 0.3, 0.08, 0xffffff, color, 1, 6, 1);
        }
        break;
      case 'funeral_pyre':
        fx.emit(CELL.SCORCH, P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 3, r * 1.6, r * 2, 0x120604, 0x120604, 0.7, 0, 0, 0);
        fx.emit(CELL.RING, P_ADD | P_GROUND | P_FLAT, x, gy + 0.02, z, 0, 0, 0, 0.6, 1, r * 2.4, 0xffe0a0, color, 1);
        for (let k = 0; k < 44; k++) {
          const a = (k / 44) * TAU;
          const sp = r / 0.5;
          fx.emit(CELL.FLAME, P_ADD, x + Math.cos(a) * 1.5, gy + 0.6, z + Math.sin(a) * 1.5, Math.cos(a) * sp, rnd(1, 3), Math.sin(a) * sp, rnd(0.5, 0.65), 1.4, 3.2, 0xfff0c0, color, 0.95, -2, 2.5, rnd(-2, 2), 0);
        }
        for (let k = 0; k < 18; k++) fx.emit(CELL.FLAME, P_ADD, x + rnd(-0.8, 0.8), gy + 0.5, z + rnd(-0.8, 0.8), 0, rnd(8, 15), 0, rnd(0.5, 0.8), 1.6, 0.4, 0xffffff, 0xff3d00, 1, 4, 1, rnd(-2, 2), 0);
        for (let k = 0; k < 6; k++) fx.emit(CELL.SMOKE, 0, x + rnd(-2, 2), gy + 2, z + rnd(-2, 2), rnd(-1, 1), rnd(2, 4), rnd(-1, 1), rnd(1.2, 1.8), 2, 5, 0x3a2620, 0x0c0808, 0.5, -0.5, 1, rnd(-1, 1));
        break;
      case 'iron_wall':
        fx.emit(CELL.HEX, P_ADD, x, y + 1, z, 0, 0, 0, 0.5, 2, 9, 0xffffff, color, 1, 0, 0, 1);
        fx.emit(CELL.RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.5, 1, r * 2.2, 0xffffff, color, 1);
        for (let k = 0; k < 22; k++) {
          const a = Math.random() * TAU;
          fx.emit(CELL.SPARK, P_ADD | P_STRETCH, x, y + 1, z, Math.cos(a) * 12, rnd(1, 5), Math.sin(a) * 12, 0.4, 0.3, 0.06, 0xffffff, color, 1, 10, 2);
        }
        break;
      case 'shadow_step':
      case 'shadow_step_end': {
        const end = id === 'shadow_step_end';
        fx.emit(CELL.SWIRL, P_ADD, x, y + 1.1, z, 0, 0, 0, 0.5, end ? 0.5 : 4, end ? 4 : 0.4, 0xffffff, color, 1, 0, 0, end ? 8 : -8);
        if (end) fx.emit(CELL.RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.45, 1, r * 2, 0xffffff, color, 1);
        for (let k = 0; k < 12; k++) fx.emit(CELL.SMOKE, 0, x + rnd(-1, 1), y + rnd(0.3, 1.8), z + rnd(-1, 1), rnd(-2, 2), rnd(0.5, 2), rnd(-2, 2), rnd(0.7, 1.1), 1.2, 3, 0x1c2230, 0x07080c, 0.75, -0.5, 2, rnd(-1, 1));
        for (let k = 0; k < 10; k++) fx.emit(CELL.WISP, P_ADD, x + rnd(-1, 1), y + 1, z + rnd(-1, 1), rnd(-3, 3), rnd(1, 4), rnd(-3, 3), 0.6, 0.8, 0.3, 0xffffff, color, 0.8, 0, 2, 0, 0);
        break;
      }
      case 'consecrate':
        fx.emit(CELL.BEAM, P_ADD | P_UP, x, y + 7, z, 0, 0, 0, 1.0, 5, 3.5, 0xffffff, color, 0.9);
        fx.emit(CELL.CROSS, P_ADD, x, y + 2.2, z, 0, 1.2, 0, 1.4, 2.4, 3.4, 0xffffff, color, 1, 0, 0, 0, 0);
        fx.emit(CELL.RUNE, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.7, r * 0.5, r * 2.4, 0xffffff, color, 1, 0, 0, 1);
        for (let k = 0; k < 30; k++) {
          const a = Math.random() * TAU;
          const d = Math.random() * r;
          fx.emit(CELL.GLOW, P_ADD, x + Math.cos(a) * d, gy, z + Math.sin(a) * d, 0, rnd(2, 5), 0, rnd(0.8, 1.4), 0.5, 0.1, 0xffffff, color, 1);
        }
        break;
      case 'soul_harvest':
        fx.emit(CELL.SWIRL, P_ADD, x, y + 1.2, z, 0, 0, 0, 0.9, 6, 1, 0xffffff, color, 1, 0, 0, -6);
        for (let k = 0; k < 26; k++) {
          const a = Math.random() * TAU;
          const d = rnd(0.5, 1) * r;
          const t = rnd(0.45, 0.7);
          fx.emit(CELL.WISP, P_ADD | P_STRETCH, x + Math.cos(a) * d, y + rnd(0.6, 2), z + Math.sin(a) * d, -Math.cos(a) * d / t, 0.5, -Math.sin(a) * d / t, t, 1.1, 0.6, 0xe8dcff, color, 0.95);
        }
        break;
      case 'thorn_waltz':
        fx.emit(CELL.SWIRL, P_ADD, x, y + 1.1, z, 0, 0, 0, 0.7, 2, 9, 0xffffff, color, 1, 0, 0, 9);
        fx.emit(CELL.RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.6, 1, r * 2.6, 0xffd1e8, color, 1);
        fx.emit(CELL.RUNE, P_ADD | P_GROUND | P_FLAT, x, gy + 0.02, z, 0, 0, 0, 0.9, r * 0.4, r * 1.6, 0xffffff, color, 0.8, 0, 0, 3);
        for (let k = 0; k < 8; k++) {
          fx.emit(CELL.HEART, 0, x + rnd(-1.5, 1.5), y + rnd(1, 2), z + rnd(-1.5, 1.5), rnd(-1, 1), rnd(2, 4), rnd(-1, 1), rnd(0.8, 1.2), 0.6, 0.9, 0xff4fa3, 0x1a0a14, 1, -1, 1, rnd(-1, 1), 0);
        }
        for (let k = 0; k < 30; k++) {
          const a = Math.random() * TAU;
          const s = rnd(6, 14);
          fx.emit(CELL.PETAL, k % 3 ? 0 : P_ADD, x, y + 1.1, z, Math.cos(a) * s, rnd(1, 5), Math.sin(a) * s, rnd(0.5, 0.9), 0.5, 0.3, k % 2 ? 0xff4fa3 : 0x1a0a14, color, 1, 6, 2, rnd(-8, 8));
        }
        break;
      case 'swing':
        // risco da placa: arco no chão + poeira (x, z já vêm no meio do golpe)
        fx.emit(CELL.RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.3, r * 0.5, r * 1.5, 0xffffff, color, 0.7);
        fx.emit(CELL.STAR, P_ADD, x, y + 1.2, z, 0, 0, 0, 0.18, 0.8, 2.2, 0xffffff, color, 0.9);
        for (let k = 0; k < 5; k++) fx.emit(CELL.SMOKE, 0, x + rnd(-1.5, 1.5), gy + 0.3, z + rnd(-1.5, 1.5), rnd(-2, 2), rnd(0.5, 1.5), rnd(-2, 2), 0.5, 0.6, 1.6, 0xc8b493, 0x8a7a60, 0.55, 0, 2, rnd(-1, 1));
        break;
      case 'sign_quake':
        this.explosion(x, gy, z, r * 0.55, color);
        for (let k = 0; k < 3; k++) fx.emit(CELL.RING, P_ADD | P_GROUND | P_FLAT, x, gy + 0.02 * k, z, 0, 0, 0, 0.45 + k * 0.18, 1, r * (2.4 - k * 0.3), 0xffffff, color, 1);
        fx.emit(CELL.CRACK, P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 2.2, r * 1.5, r * 1.6, 0x140a06, 0x140a06, 0.85, 0, 0, 0);
        for (let k = 0; k < 28; k++) {
          const a = k / 28.0 * TAU;
          fx.emit(CELL.SMOKE, 0, x + Math.cos(a) * 1.5, gy + 0.3, z + Math.sin(a) * 1.5, Math.cos(a) * r * 1.9, rnd(1, 3), Math.sin(a) * r * 1.9, rnd(0.5, 0.8), 0.9, 2.4, 0xc8b493, 0x7a6a50, 0.8, 2, 3, rnd(-1, 1));
        }
        break;
      case 'bread_batch':
        fx.emit(CELL.STAR, P_ADD, x, y + 1.4, z, 0, 0, 0, 0.25, 2, 6, 0xffffff, color, 0.9, 0, 0, 3);
        for (let k = 0; k < 16; k++) fx.emit(CELL.DOTS, 0, x, y + 1.4, z, rnd(-6, 6), rnd(2, 6), rnd(-6, 6), rnd(0.4, 0.8), 0.7, 0.2, 0xe0a050, 0x9a6430, 1, 12, 1);
        for (let k = 0; k < 10; k++) fx.emit(CELL.FEATHER, 0, x + rnd(-0.5, 0.5), y + 1.4, z + rnd(-0.5, 0.5), rnd(-3, 3), rnd(1, 4), rnd(-3, 3), rnd(0.8, 1.3), 0.6, 0.6, 0xc8ccd8, 0x8a90a0, 1, 3, 2, rnd(-4, 4));
        break;
      case 'nightmare':
        fx.emit(CELL.SWIRL, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.9, 1, r * 1.8, 0xffffff, color, 0.9, 0, 0, -5);
        fx.emit(CELL.RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.6, 1, r * 2.3, 0xffffff, color, 1);
        for (let k = 0; k < 12; k++) fx.emit(CELL.SMOKE, 0, x + rnd(-1, 1) * r * 0.6, gy + 0.5, z + rnd(-1, 1) * r * 0.6, rnd(-1, 1), rnd(1, 3), rnd(-1, 1), rnd(0.6, 1.0), 0.8, 1.8, 0x9a7ad0, 0x5a4090, 0.6, -0.5, 1, rnd(-1, 1));
        break;
      case 'pep_talk':
        fx.emit(CELL.RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.6, 1, r * 2.4, 0xffffff, color, 1);
        fx.emit(CELL.SUNBURST, P_ADD, x, y + 1.4, z, 0, 0, 0, 0.5, 2, 7, 0xffffff, color, 0.85, 0, 0, 2);
        for (let k = 0; k < 16; k++) fx.emit(CELL.STAR, P_ADD, x, y + 1.2, z, rnd(-6, 6), rnd(2, 8), rnd(-6, 6), rnd(0.5, 0.9), 0.7, 0.1, 0xffffff, color, 1, 8, 1);
        break;
      case 'block':
        fx.emit(CELL.HEX, P_ADD, x, y + 1.2, z, 0, 0, 0, 0.35, 2.5, 4.5, 0xffffff, color, 1, 0, 0, 0, 0);
        fx.emit(CELL.STAR, P_ADD, x, y + 1.4, z, 0, 0, 0, 0.2, 2, 5, 0xffffff, color, 1);
        break;
      case 'yawn':
        for (let k = 0; k < 3; k++) fx.emit(CELL.RING, P_ADD, x, y + 1.6, z, 0, 0.6, 0, 0.6 + k * 0.2, 0.4, r * (0.8 + k * 0.3), 0xffffff, color, 0.8);
        break;
      case 'dream':
        fx.emit(CELL.RING, P_ADD, x, y, z, 0, 0, 0, 0.25, r * 0.4, r * 1.3, 0xffffff, color, 1);
        for (let k = 0; k < 8; k++) fx.emit(CELL.RING, P_ADD, x, y, z, rnd(-3, 3), rnd(0, 4), rnd(-3, 3), rnd(0.3, 0.6), 0.35, 0.1, 0xffffff, color, 1, 5, 1);
        break;
      case 'silver_dagger':
        fx.emit(CELL.CLAW, P_ADD, x, y + 1, z, 0, 0, 0, 0.25, 1.6, 2.4, 0xffffff, color, 1, 0, 0, 0);
        break;
      case 'blast':
        this.explosion(x, gy, z, r, color);
        break;
    }
  }
}
