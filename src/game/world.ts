import { adaptiveFor, updatePowerIndex } from './scaling';
import { CHAMPION, FOG, POWER_INDEX, RUN } from '../content/balance';
import { Rng } from '../core/rng';
import { SpatialHash } from '../core/spatial';
import { StatSheet, BASE_STATS, computeStat, scaleModifier, type Modifier, type StatId } from '../core/stats';
import type { RunSummary } from '../content/achievements';
import { ALTARS, CHEST, LEVELUP_HOLD_SEC, LAVA, MERCHANT, PRESTIGE, SITES, STILLNESS, UPGRADE_POOL, prestigeDmg, prestigeHp } from '../content/balance';
import { ICE_ITEMS, ITEMS } from '../content/items';
import { ENEMIES, ENEMY_INDEX } from '../content/enemies';
import { ITEM_BY_ID } from '../content/items';
import { PASSIVE_BY_ID } from '../content/passives';
import { LAST_STAGE, stageDef, type StageDef } from '../content/stages';
import type { CharacterDef, RelicId, WeaponStats } from '../content/types';
import { xpForLevel, type ScalingCtx } from '../content/waves';
import { WEAPON_BY_ID } from '../content/weapons';
import { updateBosses, type BossKind, type BossState } from './bosses';
import { blastAround, damagePlayer, hitEnemy, spawnEnemy } from './combat';
import { updateEnemies } from './enemies';
import { updateAreas, updatePickups, updateProjectiles } from './entities';
import { NOOP_FX, type FxSink } from './fx';
import { ITEM_SLOT, addItem, availableItems, enragedBossHpMult, onItemShatter, updateItems } from './items';
import { freezeArea, updateAutoFreeze } from './freeze';
import { nightEssenceMult } from './items';
import { Player, updatePlayer, type InputFrame } from './player';
import { Spawner } from './spawner';
import { AreaStore, ENEMY_CAP, EnemyStore, PU_XP, PickupStore, ProjStore } from './stores';
import { MAP_HALF, Terrain, type ChestKind, type ShrineKind } from './terrain';
import {
  MAX_PASSIVES, MAX_WEAPONS, RARITY_MULT, RARITY_NAMES, STAT_LABELS, describeOption, rollItem, itemWeightsAt, rollOptions, rollShrineBuffs,
  type Loadout, type UpgradeOption,
} from './upgrades';
import { addScaled, computeWeaponStats, emptyWeaponStats } from './weaponStats';
import { makeWeapon, markWeaponDirty, updateWeapons, type WeaponInst } from './weapons';

export type WorldState = 'playing' | 'levelup' | 'shrine' | 'merchant' | 'dead' | 'victory';

export interface RunConfig {
  seed: number;
  character: CharacterDef;
  metaMods?: Modifier[];
  rerolls?: number;
  banishes?: number;
  skips?: number;
  revives?: number;
  /** Nível de pesadelo (0 = normal). */
  /** Nível de prestígio (0 = sem prestígio). */
  prestige?: number;
  /** Fase da rodada (1–6). */
  phase?: number;
  fx?: FxSink;
  /** Pista de movimento: mapa plano com rampas, sem inimigos nem progressão. */
  movetest?: boolean;
}

export const TICK = 1 / 60;

/** Efeito adiado para o fim do tick (evita consultas espaciais aninhadas). */
interface Deferred { kind: 0 | 1; x: number; y: number; z: number; r: number; dmg: number; kb: number; slot: number; color: number; from: number }

export class World {
  readonly rng: Rng;
  fx: FxSink;
  terrain: Terrain;
  readonly enemies = new EnemyStore();
  readonly proj = new ProjStore();
  readonly pickups = new PickupStore();
  readonly areas = new AreaStore();
  readonly hash = new SpatialHash(4, -MAP_HALF, -MAP_HALF, MAP_HALF * 2, MAP_HALF * 2, ENEMY_CAP);
  readonly qbuf = new Int32Array(2048);
  readonly player: Player;
  spawner = new Spawner();
  readonly bosses: BossState[] = [];
  private readonly seed: number;

  /** Segundos desde o início da fase atual (o cronômetro mostra `duration − time`). */
  time = 0;
  /** Segundos de atos anteriores (para o resumo). */
  totalTime = 0;
  stage = 1;
  stageDef: StageDef = stageDef(1);
  /** Muda quando o ato muda (o render reconstrói o mapa). */
  stageVersion = 0;
  actsCleared = 0;
  readonly prestige: number;

  state: WorldState = 'playing';
  pendingLevels = 0;
  private levelHold = -1;
  options: UpgradeOption[] = [];
  readonly banished = new Set<string>();
  /** Enxame Final (o cronômetro da fase zerou): a horda cresce sem fim. */
  endless = false;
  private endlessStart = 0;
  /** Portal do chefe: esperando, chefe invocado ou passagem aberta para a próxima fase. */
  portalState: 'idle' | 'boss' | 'open' = 'idle';
  nearPortal = false;
  /** Na arena do chefe final. */
  arena = false;
  /** Altares da arena: o chefe final fica protegido até todos caírem. */
  altars: { x: number; z: number; charge: number; done: boolean }[] = [];
  bossWarded = false;
  /** Destino marcado no mapa (o piloto automático vai até lá). */
  waypoint: { x: number; z: number } | null = null;
  /** Sliders do piloto nesta rodada (as tarefas leem) e se foram mexidos depois do início. */
  pilot = { approach: 8, safety: 4.5, target: 40 };
  pilotTouched = false;
  /** Congelamento automático ligado (opção do jogador). */
  autoFreeze = false;
  // ---- congelamento (ver game/freeze.ts) ----
  /** Redução de dano do Brann após congelar (s). */
  guardT = 0;
  freezesUsed = 0;
  frozenEvents = 0;
  shatters = 0;
  /** Inimigos congelados / resfriados neste tick (HUD e tarefas) e o pico da rodada. */
  frozenCount = 0;
  chilledCount = 0;
  peakChilled = 0;
  /** Recarga do congelamento: −s fixos (passivas/tarefas), +s de penalidade (Altar da Geada). */
  freezeCdFlat = 0;
  freezeCdPenalty = 0;
  /** Coração Glacial: congelamento dispara sozinho com vida baixa. */
  glacialHeart = false;
  // ---- itens (ver game/items.ts) ----
  /** Itens ainda bloqueados (liberados por tarefas). */
  lockedItems: Set<string> = new Set();
  bellKills = 0;
  frostShieldT = 0;
  frostField: { x: number; z: number; r: number; t: number; tick: number } | null = null;
  movingT = 0;
  fleeing = false;
  clockReadyAt = 0;
  clockHoldT = 0;
  private pendingFreeze: { x: number; z: number; r: number }[] = [];

  /** Pesos [C, I, R, L] do pool de itens agora (minuto da rodada, Noite, premium). */
  itemWeights(luck: number, premium = false): number[] {
    return itemWeightsAt(this.time / 60, this.endless, premium, luck);
  }

  /** Congela uma área no fim do tick (evita consultas espaciais aninhadas). */
  deferFreeze(x: number, z: number, r: number): void {
    if (this.pendingFreeze.length < 32) this.pendingFreeze.push({ x, z, r });
  }
  /** Segundos no piloto automático e no controle manual. */
  autoSec = 0;
  manualSec = 0;
  /** Névoa do mapa: 1 = célula já vista (FOG.cells × FOG.cells sobre o mapa). Zera a cada fase. */
  readonly explored = new Uint8Array(FOG.cells * FOG.cells);
  private exploreT = 0;
  /** Enxame em curso: segundos restantes de taxa extra. */
  hordeT = 0;
  private swarmWarned = false;
  won = false;
  minibossKilled = false;
  evolutions = 0;
  curse = 0;
  chestsOpened = 0;
  maxGold = 0;
  damageTaken = 0;
  nearChest = -1;
  nearSite = -1;
  activeShrine = -1;
  /** Mercador aberto (índice do site). */
  merchantSite = -1;
  readonly relic: RelicId;
  /** Explosões em cadeia restantes neste tick (evita reação infinita). */
  emberBudget = 25;
  glassEyeBudget = 12;
  martyrT = 0;
  abilityCd = 0;
  abilityCdMax = 1;
  abilityFlash = 0;
  /** Muralha de Ferro ativa (visual). */
  wallT = 0;
  bloodMoon = 0;
  fogT = 0;
  /** Contagem regressiva do aviso de vilão/chefe (HUD). */
  bossWarning = 0;
  villainsKilled = 0;
  reaperKilled = false;
  readonly killsByEnemy: Record<string, number> = {};

  // itens
  readonly itemCounts = new Uint8Array(64);
  itemVersion = 0;
  momentumBonus = 0;
  trailT = 0;
  lanternT = 2;
  /** Recarga da Boneca Amaldiçoada (relíquia da Duda). */
  dollT = 2;
  clockT = 10;
  heartKills = 0;
  heartBonus = 0;
  roseT = 0;

  // diretor: DPS recente
  recentDmg = 0;
  dpsEma = 0;
  /** Multiplicador de vida do diretor (jogador muito acima da linha de poder). */
  directorHp = 1;
  /** Índice de Poder do Jogador e componentes (razão sobre a linha esperada). */
  powerIndex = 1;
  readonly pi = { dps: 1, ehp: 1, level: 1, items: 1 };
  piT = 1;
  /** Multiplicador adaptativo atual da horda (e o alvo para onde interpola). */
  adaptive = 1;
  adaptiveTarget = 1;
  /** Desliga a camada adaptativa (simulação da linha de base). */
  adaptiveOff = false;
  /** Próximo campeão (s do ato). */
  championT: number = CHAMPION.firstAtSec;
  /** TTK acumulado por categoria [comum, elite, minichefe/vilão, chefe] (soma e contagem). */
  readonly ttkSum = new Float64Array(4);
  readonly ttkN = new Float64Array(4);
  /** TTK recente por categoria (média móvel por abate, para o painel de debug). */
  readonly ttkEma = new Float32Array(4);
  private dpsT = 0;

  // Mãos da Cova
  stillT = 0;
  handsWarned = false;
  private readonly trail = new Float32Array(16);
  private trailN = 0;
  private trailTick = 0;
  private lavaT = 0;

  /** Duas filas que se alternam (sem alocação por tick). */
  private deferred: Deferred[] = [];
  private deferredSpare: Deferred[] = [];
  private deferredN = 0;

  mergeT = 1.5;
  gemCombo = 0;
  gemComboT = 0;
  godMode = false;
  /** Pista de movimento (`?movetest`): só o jogador é simulado. */
  movetest = false;
  manualAim = false;
  aimX = 0;
  aimZ = 1;
  readonly killsBy: Record<string, number> = {};
  readonly damageFrom: Record<string, number> = {};
  lastHitBy = '';
  readonly damageBy: Record<string, number> = {};
  readonly timings: Record<string, number> = {};

  constructor(cfg: RunConfig) {
    this.seed = cfg.seed;
    this.rng = new Rng(cfg.seed);
    this.fx = cfg.fx ?? NOOP_FX;
    this.prestige = Math.max(0, Math.min(PRESTIGE.max, cfg.prestige ?? 0));
    this.movetest = !!cfg.movetest;
    this.stage = Math.max(1, Math.min(LAST_STAGE, cfg.phase ?? 1));
    this.stageDef = stageDef(this.stage);
    this.terrain = new Terrain(new Rng(cfg.seed ^ 0x5bd1e995), this.stage, this.movetest ? 'movetest' : 'run');
    const stats = new StatSheet({ ...BASE_STATS });
    stats.add(cfg.character.mods);
    if (cfg.metaMods) stats.add(cfg.metaMods);
    this.player = new Player(cfg.character, stats, xpForLevel(1));
    this.player.rerolls = cfg.rerolls ?? 2;
    this.player.banishes = cfg.banishes ?? 1;
    this.player.skips = cfg.skips ?? 1;
    this.player.revives = cfg.revives ?? 0;
    this.player.y = this.terrain.height(0, 0);
    this.player.py = this.player.y;
    this.player.weapons.push(makeWeapon(WEAPON_BY_ID[cfg.character.weapon], 0));
    this.relic = cfg.character.relic.id;
    if (this.relic === 'cracked_grimoire') this.player.rerolls++;
    if (this.relic === 'whispering_skull') stats.add({ stat: 'xpGain', pct: 0.15 });
    this.abilityCd = 5;
    this.abilityCdMax = 5;
  }

  // ---------------- Loop ----------------

  step(input: InputFrame, dt = TICK): void {
    if (this.state !== 'playing') return;
    this.time += dt;
    if (!this.movetest) {
      if (!this.endless && this.time >= this.duration) this.startFinalSwarm();
      else if (!this.endless && !this.swarmWarned && this.remaining <= 30) {
        this.swarmWarned = true;
        this.fx.toast('30 segundos para a Noite Sem Fim.', 'warn');
      }
      // aos 6:00 o chefe vem sozinho, se o jogador não foi ao portal
      if (this.portalState === 'idle' && !this.arena && this.time >= RUN.timeline.boss) this.usePortal(true);
      // chefe derrotado: a rodada fecha sozinha depois de alguns segundos
      if (this.victoryT > 0) {
        this.victoryT -= dt;
        if (this.victoryT <= 0) this.finishRound();
      }
    }
    this.hordeT -= dt;
    this.aimX = input.aimX;
    this.aimZ = input.aimZ;
    this.gemComboT -= dt;
    if (this.gemComboT <= 0) this.gemCombo = 0;
    this.emberBudget = 25;
    this.glassEyeBudget = 12;
    this.abilityCd -= dt;
    this.abilityFlash -= dt;
    this.wallT -= dt;
    this.bossWarning -= dt;
    if (this.bloodMoon > 0) {
      this.bloodMoon -= dt;
      if (this.bloodMoon <= 0) this.fx.toast('O céu volta ao normal… por enquanto.', 'info');
    }
    if (this.fogT > 0) this.fogT -= dt;

    this.timed('player', () => updatePlayer(this, input, dt));
    if (this.movetest) return;
    this.guardT -= dt;
    this.greedT -= dt;
    updateAutoFreeze(this);
    this.timed('hash', () => {
      const e = this.enemies;
      this.hash.build(e.s.count, e.x, e.z, e.s.alive);
    });
    this.timed('spawn', () => this.spawner.update(this, dt));
    this.timed('enemies', () => updateEnemies(this, dt));
    this.timed('bosses', () => updateBosses(this, dt));
    this.timed('weapons', () => updateWeapons(this, dt));
    this.timed('items', () => updateItems(this, dt));
    this.timed('projectiles', () => updateProjectiles(this, dt));
    this.timed('areas', () => updateAreas(this, dt));
    this.flushDeferred();
    if (this.pendingFreeze.length) {
      for (const f of this.pendingFreeze) freezeArea(this, f.x, f.z, f.r);
      this.pendingFreeze.length = 0;
    }
    this.timed('pickups', () => updatePickups(this, dt));
    this.updateTracking(dt);
    this.updateInteractables(input, dt);

    // Level up: um instante de 'câmera lenta' (a apresentação desacelera o tempo) antes das cartas.
    if (this.state === 'playing' && this.pendingLevels > 0) {
      if (this.levelHold < 0) {
        this.levelHold = LEVELUP_HOLD_SEC;
        this.fx.levelUp();
      } else {
        this.levelHold -= dt;
        if (this.levelHold <= 0) {
          this.levelHold = -1;
          this.openLevelUp();
        }
      }
    }
  }

  private timed(name: string, fn: () => void): void {
    const t0 = performance.now();
    fn();
    const dtm = performance.now() - t0;
    this.timings[name] = (this.timings[name] ?? dtm) * 0.95 + dtm * 0.05;
  }

  /** DPS recente (diretor), detecção de jogador parado (Mãos da Cova) e lava. */
  private updateTracking(dt: number): void {
    const p = this.player;
    this.exploreT -= dt;
    if (this.exploreT <= 0) {
      this.exploreT = FOG.everySec;
      this.reveal(p.x, p.z);
    }
    this.dpsT += dt;
    if (this.dpsT >= 1) {
      // média móvel exponencial com janela de ~8 s
      this.dpsEma += (this.recentDmg / this.dpsT - this.dpsEma) / POWER_INDEX.dpsWindowSec;
      this.recentDmg = 0;
      this.dpsT = 0;
    }
    updatePowerIndex(this, dt);
    this.trailTick -= dt;
    if (this.trailTick <= 0) {
      this.trailTick = STILLNESS.window / 8;
      const k = (this.trailN++ % 8) * 2;
      this.trail[k] = p.x;
      this.trail[k + 1] = p.z;
    }
    let still = this.trailN >= 8 && this.bosses.length === 0 && this.time >= STILLNESS.fromMin * 60;
    if (still) {
      for (let k = 0; k < 16; k += 2) {
        if (Math.hypot(this.trail[k] - p.x, this.trail[k + 1] - p.z) > STILLNESS.radius) {
          still = false;
          break;
        }
      }
    }
    this.stillT = still ? this.stillT + dt : Math.max(0, this.stillT - dt * 2);

    if (p.onGround && this.terrain.isLava(p.x, p.z)) {
      this.lavaT -= dt;
      if (this.lavaT <= 0) {
        this.lavaT = 0.25;
        damagePlayer(this, p.stats.get('maxHp') * LAVA.dmgPctPerSec * 0.25 * (1 + p.stats.get('armor') / 50), 'lava');
        this.fx.burst(p.x, p.y + 0.3, p.z, 0xff6d00, 6, 4);
      }
    }
  }

  // ---------------- Efeitos adiados ----------------

  private pushDeferred(): Deferred {
    if (this.deferredN >= this.deferred.length) this.deferred.push({ kind: 0, x: 0, y: 0, z: 0, r: 0, dmg: 0, kb: 0, slot: -1, color: 0, from: -1 });
    return this.deferred[this.deferredN++];
  }

  /** Explosão no fim do tick (não dentro de laços que usam o buffer de consulta). */
  deferBlast(x: number, z: number, r: number, dmg: number, kb: number, slot: number, color: number): void {
    if (this.deferredN > 256) return;
    const d = this.pushDeferred();
    d.kind = 0; d.x = x; d.z = z; d.r = r; d.dmg = dmg; d.kb = kb; d.slot = slot; d.color = color;
  }

  /** Raio para o inimigo mais próximo de (x,z), excluindo `from`. */
  deferChain(x: number, y: number, z: number, from: number, dmg: number, range: number): void {
    if (this.deferredN > 256) return;
    const d = this.pushDeferred();
    d.kind = 1; d.x = x; d.y = y; d.z = z; d.from = from; d.dmg = dmg; d.r = range;
  }

  private flushDeferred(): void {
    // efeitos podem gerar novos efeitos: processa em ondas (máx. 4), alternando as filas
    for (let pass = 0; pass < 4 && this.deferredN > 0; pass++) {
      const n = this.deferredN;
      const batch = this.deferred;
      this.deferred = this.deferredSpare;
      this.deferredSpare = batch;
      this.deferredN = 0;
      for (let q = 0; q < n; q++) {
        const d = batch[q];
        if (d.kind === 0) blastAround(this, d.x, d.z, d.r, d.dmg, d.kb, d.slot, 0, d.color);
        else {
          const j = this.nearestExcludingOne(d.x, d.z, d.r, d.from);
          if (j >= 0) {
            const e = this.enemies;
            this.fx.lightning(d.x, d.y, d.z, e.x[j], e.y[j] + 1, e.z[j], 0x80deea);
            hitEnemy(this, j, d.dmg, ITEM_SLOT, 0, d.x, d.z, -1);
          }
        }
      }
    }
    this.deferredN = 0;
  }

  // ---------------- Consultas ----------------

  queryEnemies(x: number, z: number, r: number): number {
    return this.hash.query(x, z, r, this.qbuf);
  }

  /** Os `n` inimigos vivos mais próximos dentro de `range`, ordenados. */
  nearestN(x: number, z: number, range: number, n: number, out: Int32Array): number {
    const e = this.enemies;
    const q = this.hash.query(x, z, range, this.qbuf);
    const r2 = range * range;
    const best = nearestDist;
    let cnt = 0;
    const lim = Math.min(n, out.length);
    for (let k = 0; k < q; k++) {
      const i = this.qbuf[k];
      if (!e.s.alive[i]) continue;
      const dx = e.x[i] - x;
      const dz = e.z[i] - z;
      const d = dx * dx + dz * dz;
      if (d > r2) continue;
      if (cnt < lim) {
        let j = cnt++;
        while (j > 0 && best[j - 1] > d) {
          best[j] = best[j - 1];
          out[j] = out[j - 1];
          j--;
        }
        best[j] = d;
        out[j] = i;
      } else if (d < best[lim - 1]) {
        let j = lim - 1;
        while (j > 0 && best[j - 1] > d) {
          best[j] = best[j - 1];
          out[j] = out[j - 1];
          j--;
        }
        best[j] = d;
        out[j] = i;
      }
    }
    return cnt;
  }

  nearestExcluding(x: number, z: number, range: number, excl: Int32Array, nExcl: number): number {
    const e = this.enemies;
    const q = this.hash.query(x, z, range, this.qbuf);
    let best = -1;
    let bd = range * range;
    outer: for (let k = 0; k < q; k++) {
      const i = this.qbuf[k];
      if (!e.s.alive[i]) continue;
      const dx = e.x[i] - x;
      const dz = e.z[i] - z;
      const d = dx * dx + dz * dz;
      if (d >= bd) continue;
      for (let m = 0; m < nExcl; m++) if (excl[m] === i) continue outer;
      bd = d;
      best = i;
    }
    return best;
  }

  /** Invoca 
 inimigos em volta de (x, z) (afixo Invocador). */
  deferSummon(defIdx: number, x: number, z: number, n: number): void {
    for (let k = 0; k < n; k++) {
      const a = this.rng.range(0, Math.PI * 2);
      spawnEnemy(this, defIdx, x + Math.sin(a) * 2, z + Math.cos(a) * 2);
    }
    this.fx.burst(x, this.terrain.height(x, z) + 1.2, z, 0x76ff03, 10, 5);
  }

  nearestExcludingOne(x: number, z: number, range: number, excl: number): number {
    single[0] = excl;
    return this.nearestExcluding(x, z, range, single, 1);
  }

  /** Contexto do escalonamento dos inimigos (ato, pesadelo, infinito). */
  scalingCtx(): ScalingCtx {
    return {
      t: this.time,
      playerLevel: this.player.level,
      endlessSec: this.endlessSec(),
      waves: this.stageDef.waves,
      hpMult: this.stageDef.hpMult * prestigeHp(this.prestige) * adaptiveFor(this, 'hp'),
      powerOffsetSec: this.powerOffsetSec,
      dmgMult: this.stageDef.dmgMult * prestigeDmg(this.prestige) * adaptiveFor(this, 'dmg'),
    };
  }

  /** Segundos de linha de poder antes do cronômetro atual (a arena continua a rodada da fase 6). */
  get powerOffsetSec(): number {
    return this.arena ? this.totalTime : this.stageDef.powerOffsetSec;
  }

  /** Minutos na linha de poder (fases seguintes continuam a curva). */
  powerMinutes(): number {
    return (this.time + this.powerOffsetSec) / 60;
  }

  endlessSec(): number {
    return this.endless ? Math.max(0, this.time - this.endlessStart) : 0;
  }

  /** Duração do cronômetro da fase atual (ou da arena final). */
  get duration(): number {
    return this.arena ? RUN.arenaSec : this.stageDef.duration;
  }

  /** Segundos restantes no cronômetro (negativo durante o Enxame Final). */
  get remaining(): number {
    return this.duration - this.time;
  }

  /** O cronômetro zerou: começa a Noite Sem Fim; o chefe ainda vivo fica enfurecido. */
  private startFinalSwarm(): void {
    this.endless = true;
    this.endlessStart = this.duration;
    for (const b of this.bosses) if (b.kind === 'boss') this.enrage(b.idx);
    this.fx.toast('A NOITE SEM FIM COMEÇOU. Ela não para.', 'boss');
    this.fx.sfx('boss');
    this.fx.shake(1.2);
  }

  /** Chefe enfurecido (Noite Sem Fim): mais dano e mais velocidade. */
  enrage(i: number): void {
    const e = this.enemies;
    if (!e.s.alive[i]) return;
    e.dmg[i] *= RUN.bossEnrage.dmg;
    e.speed[i] *= RUN.bossEnrage.speed;
    const hm = enragedBossHpMult(this);
    e.hp[i] *= hm;
    e.maxHp[i] *= hm;
    this.fx.toast('O chefe está ENFURECIDO!', 'boss');
  }

  /** Fecha a rodada como vitória (portal atravessado ou tempo após o chefe). */
  finishRound(): void {
    if (this.state !== 'playing') return;
    this.victoryT = 0;
    this.state = 'victory';
  }

  /** Índice do chefe da fase vivo (-1 se nenhum). */
  phaseBossIdx = -1;
  /** Segundos até a rodada fechar depois do chefe (0 = inativo). */
  victoryT = 0;
  /** Chefe derrotado depois de a Noite começar (sem o bônus de vitória). */
  nightWin = false;

  /** Marca como vistas as células da névoa num raio em volta de (x, z). */
  reveal(x: number, z: number): void {
    const n = FOG.cells;
    const cell = (MAP_HALF * 2) / n;
    const r = FOG.revealRadius;
    const c0 = Math.max(0, Math.floor((x - r + MAP_HALF) / cell));
    const c1 = Math.min(n - 1, Math.floor((x + r + MAP_HALF) / cell));
    const r0 = Math.max(0, Math.floor((z - r + MAP_HALF) / cell));
    const r1 = Math.min(n - 1, Math.floor((z + r + MAP_HALF) / cell));
    for (let rz = r0; rz <= r1; rz++) {
      for (let cx = c0; cx <= c1; cx++) {
        const px = -MAP_HALF + (cx + 0.5) * cell;
        const pz = -MAP_HALF + (rz + 0.5) * cell;
        if ((px - x) * (px - x) + (pz - z) * (pz - z) <= r * r) this.explored[rz * n + cx] = 1;
      }
    }
  }

  /** A célula da névoa que contém (x, z) já foi vista? */
  isExplored(x: number, z: number): boolean {
    const n = FOG.cells;
    const cell = (MAP_HALF * 2) / n;
    const cx = Math.floor((x + MAP_HALF) / cell);
    const cz = Math.floor((z + MAP_HALF) / cell);
    return cx >= 0 && cz >= 0 && cx < n && cz < n && this.explored[cz * n + cx] === 1;
  }

  /** Multiplicador da duração do congelamento (itens). */
  freezeDurMult(): number {
    return 1 + this.freezeDurBonus;
  }

  /** Multiplicador da recarga do congelamento (itens). */
  freezeCdMult(): number {
    return Math.max(0.4, 1 - this.freezeCdBonus);
  }

  freezeDurBonus = 0;
  freezeCdBonus = 0;

  /** Gancho dos itens ao estilhaçar (game/items.ts sobrescreve). */
  onShatterItems(x: number, z: number): void {
    onItemShatter(this, x, z);
  }

  /** Toda a XP do chão vem até o jogador (chefe derrotado). */
  magnetAll(): void {
    const g = this.pickups;
    for (let k = 0; k < g.s.count; k++) if (g.s.alive[k] && g.type[k] === PU_XP) g.attract[k] = 1;
  }

  // ---------------- Progressão ----------------

  addXp(v: number): void {
    const p = this.player;
    p.xp += v;
    while (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      p.level++;
      p.xpNext = xpForLevel(p.level);
      this.pendingLevels++;
      if (p.char.perLevel.length) this.addStats(p.char.perLevel);
    }
  }

  loadout(): Loadout {
    return {
      weapons: this.player.weapons.map((w) => ({ id: w.def.id, level: w.level, maxLevel: w.def.maxLevel })),
      passives: this.player.passives.map((p) => ({ ...p })),
    };
  }

  /** Adiciona modificadores preservando a vida perdida quando a vida máxima muda. */
  addStats(mods: Modifier | Modifier[]): void {
    const p = this.player;
    const before = p.stats.get('maxHp');
    p.stats.add(mods);
    const after = p.stats.get('maxHp');
    if (after > before) p.hp += after - before;
    p.hp = Math.min(p.hp, after);
  }

  private roll(luck: number, count = 3, exclude?: ReadonlySet<string>): UpgradeOption[] {
    return rollOptions(this.rng, this.loadout(), this.banished, luck, count, exclude, availableItems(this), this.itemWeights(luck));
  }

  openLevelUp(): void {
    this.options = this.roll(this.player.stats.get('luck'));
    this.state = 'levelup';
  }

  levelOf(o: UpgradeOption): number {
    if (o.type === 'weaponUp') return this.player.weapons.find((w) => w.def.id === o.id)?.level ?? 0;
    if (o.type === 'passiveUp') return this.player.passives.find((p) => p.id === o.id)?.level ?? 0;
    if (o.type === 'item') return this.itemCounts[itemIdx(o.id)] ?? 0;
    return 0;
  }

  applyOption(o: UpgradeOption): void {
    const p = this.player;
    const k = RARITY_MULT[o.rarity];
    switch (o.type) {
      case 'newWeapon':
        if (p.weapons.length < MAX_WEAPONS) p.weapons.push(makeWeapon(WEAPON_BY_ID[o.id], p.weapons.length));
        break;
      case 'weaponUp': {
        const inst = p.weapons.find((w) => w.def.id === o.id);
        if (!inst) break;
        inst.level++;
        addScaled(inst.bonus, inst.def.perLevel, k);
        markWeaponDirty(inst);
        break;
      }
      case 'newPassive': {
        const def = PASSIVE_BY_ID[o.id];
        if (p.passives.length >= MAX_PASSIVES) break;
        p.passives.push({ id: def.id, level: 1, maxLevel: def.maxLevel });
        this.addStats(def.perLevel);
        break;
      }
      case 'passiveUp': {
        const own = p.passives.find((x) => x.id === o.id);
        if (!own) break;
        own.level++;
        this.addStats(PASSIVE_BY_ID[o.id].perLevel.map((m) => scaleModifier(m, k)));
        break;
      }
      case 'item':
        addItem(this, o.id);
        break;
      case 'statBuff':
        if (o.mod) this.addStats(o.mod);
        break;
      case 'gold':
        p.gold += UPGRADE_POOL.fillerGold;
        this.maxGold = Math.max(this.maxGold, p.gold);
        break;
      case 'heal':
        p.hp = Math.min(p.stats.get('maxHp'), p.hp + p.stats.get('maxHp') * UPGRADE_POOL.fillerHealPct);
        break;
    }
  }

  /**
   * Linhas "antes → depois" para a carta de upgrade (ex.: "Dano: 13 → 17").
   * Vazio quando não há prévia numérica (arma nova, item, ouro…).
   */
  previewLines(o: UpgradeOption): string[] {
    const p = this.player;
    const fmt = (v: number, d = 0) => (Math.round(v * 10 ** d) / 10 ** d).toString().replace('.', ',');
    if (o.type === 'weaponUp') {
      const inst = p.weapons.find((w) => w.def.id === o.id);
      if (!inst) return [];
      const next = emptyWeaponStats();
      Object.assign(next, inst.bonus);
      addScaled(next, inst.def.perLevel, RARITY_MULT[o.rarity]);
      const a = computeWeaponStats(inst.def, inst.bonus, p.stats.all(), emptyWeaponStats());
      const b = computeWeaponStats(inst.def, next, p.stats.all(), emptyWeaponStats());
      const out: string[] = [];
      const row = (label: string, k: keyof WeaponStats, d = 0, suf = '', mul = 1) => {
        if (Math.abs(a[k] - b[k]) > 1e-4) out.push(`${label}: ${fmt(a[k] * mul, d)}${suf} → ${fmt(b[k] * mul, d)}${suf}`);
      };
      row('Dano', 'damage', 0);
      row('Recarga', 'cooldown', 2, 's');
      row('Quantidade', 'amount');
      row('Área', 'area', 0, '%', 100);
      row('Duração', 'duration', 0, '%', 100);
      row('Perfuração', 'pierce');
      row('Queimadura', 'burn', 0, '/s');
      row('Velocidade', 'speed', 1);
      return out;
    }
    if (o.type === 'passiveUp' || o.type === 'newPassive' || o.type === 'statBuff') {
      const mods = o.type === 'statBuff' ? [o.mod!] : PASSIVE_BY_ID[o.id].perLevel.map((m) => scaleModifier(m, o.type === 'newPassive' ? 1 : RARITY_MULT[o.rarity]));
      return mods.map((m) => {
        const st = m.stat as StatId;
        const before = p.stats.get(st);
        const after = computeStat(p.stats.base[st], [...p.stats.mods, m], st);
        const pctStat = st === 'damage' || st === 'attackSpeed' || st === 'area' || st === 'duration' || st === 'projSpeed' || st === 'xpGain' || st === 'goldGain' || st === 'knockback' || st === 'critChance' || st === 'critDamage' || st === 'lifesteal' || st === 'luck';
        const label = STAT_LABELS[st].charAt(0).toUpperCase() + STAT_LABELS[st].slice(1);
        return pctStat ? `${label}: ${fmt(before * 100)}% → ${fmt(after * 100)}%` : `${label}: ${fmt(before, 1)} → ${fmt(after, 1)}`;
      });
    }
    return [];
  }

  choose(index: number): void {
    const o = this.options[index];
    if (this.state === 'merchant') {
      this.buy(index);
      return;
    }
    if (!o || (this.state !== 'levelup' && this.state !== 'shrine')) return;
    this.applyOption(o);
    this.fx.sfx('click');
    this.finishChoice();
  }

  private finishChoice(): void {
    if (this.state === 'levelup') {
      this.pendingLevels = Math.max(0, this.pendingLevels - 1);
      if (this.pendingLevels > 0) {
        this.openLevelUp();
        return;
      }
    }
    this.options = [];
    this.state = 'playing';
  }

  reroll(): void {
    this.rerollsUsed++;
    if (this.state === 'merchant') {
      this.rerollMerchant();
      return;
    }
    if (this.state !== 'levelup' || this.player.rerolls <= 0) return;
    this.player.rerolls--;
    this.options = this.roll(this.player.stats.get('luck'));
  }

  banish(index: number): void {
    const o = this.options[index];
    if (this.state !== 'levelup' || !o || this.player.banishes <= 0 || o.type === 'gold' || o.type === 'heal') return;
    this.player.banishes--;
    this.banished.add(o.id);
    const keep = new Set(this.options.map((x) => x.id));
    const repl = this.roll(this.player.stats.get('luck'), 1, keep);
    this.options.splice(index, 1, ...repl.slice(0, 1));
  }

  skip(): void {
    if (this.state === 'merchant') {
      this.closeMerchant();
      return;
    }
    if (this.state !== 'levelup' || this.player.skips <= 0) return;
    this.player.skips--;
    this.player.gold += UPGRADE_POOL.skipGold;
    this.finishChoice();
  }

  // ---------------- Mercador ----------------

  itemPrice(rarity: number): number {
    return Math.round(MERCHANT.price[rarity] * (1 + (this.totalTime + this.time) / MERCHANT.doubleEverySec));
  }

  private rollMerchantOffers(): UpgradeOption[] {
    const avail = availableItems(this);
    const out: UpgradeOption[] = [];
    for (let t = 0; t < 20 && out.length < MERCHANT.offers; t++) {
      const it = rollItem(this.rng, this.player.stats.get('luck') + 0.5, avail, 1, this.itemWeights(this.player.stats.get('luck') + 0.5));
      if (!it || out.some((o) => o.id === it.id)) continue;
      out.push({ type: 'item', id: it.id, rarity: it.rarity, price: this.itemPrice(it.rarity) });
    }
    return out;
  }

  openMerchant(idx: number): void {
    const s = this.terrain.sites[idx];
    if (!s || s.kind !== 'merchant') return;
    if (!s.offers) s.offers = this.rollMerchantOffers();
    this.merchantSite = idx;
    this.options = s.offers;
    this.state = 'merchant';
    this.fx.sfx('chest');
  }

  private buy(index: number): void {
    const o = this.options[index];
    if (!o || o.sold || o.price === undefined) return;
    if (this.player.gold < o.price) {
      this.fx.toast(`Ouro insuficiente (precisa de ${o.price}).`, 'warn');
      return;
    }
    this.player.gold -= o.price;
    o.sold = true;
    addItem(this, o.id);
    this.fx.sfx('gold');
    this.fx.toast(`Comprado: ${ITEM_BY_ID[o.id].name}`, 'good');
  }

  private rerollMerchant(): void {
    const s = this.terrain.sites[this.merchantSite];
    if (!s || this.player.gold < MERCHANT.rerollCost) return;
    this.player.gold -= MERCHANT.rerollCost;
    s.offers = this.rollMerchantOffers();
    this.options = s.offers;
  }

  closeMerchant(): void {
    if (this.state !== 'merchant') return;
    this.merchantSite = -1;
    this.options = [];
    this.state = 'playing';
  }

  // ---------------- Baús e santuários ----------------

  addChest(x: number, z: number, free: boolean, kind: ChestKind = free ? 'elite' : 'iron'): void {
    this.terrain.chests.push({ x, z, cost: 0, opened: false, free, kind });
  }

  /** Custo em ouro (0 para baús grátis e de sangue). Fórmula em balance.ts → CHEST. */
  chestCost(kind: ChestKind = 'iron'): number {
    const k = CHEST.kindMult[kind];
    if (!k || this.nextChestFree) return 0;
    const n = this.chestsOpened;
    const base = CHEST.base + n * CHEST.perOpen + n * n * CHEST.perOpenSq;
    return Math.round(base * k);
  }

  /** Custo em vida do baú de sangue. */
  bloodCost(): number {
    return Math.round(this.player.stats.get('maxHp') * CHEST.bloodHpPct);
  }

  costOf(c: { free: boolean; kind: ChestKind }): number {
    return c.free ? 0 : this.chestCost(c.kind);
  }

  /** Arma pronta para evoluir (nível máximo + tomo exigido). */
  evolutionCandidate(): WeaponInst | undefined {
    return this.player.weapons.find((w) => {
      const ev = w.def.evolution;
      return ev && w.level >= w.def.maxLevel && this.player.passives.some((p) => p.id === ev.requires);
    });
  }

  openChest(idx: number): void {
    const c = this.terrain.chests[idx];
    if (!c || c.opened) return;
    const cost = this.costOf(c);
    const p = this.player;
    if (p.gold < cost) {
      this.fx.toast(`Ouro insuficiente (precisa de ${cost}).`, 'warn');
      return;
    }
    if (c.kind === 'blood') {
      const hpCost = this.bloodCost();
      if (p.hp <= hpCost + 1) {
        this.fx.toast(`O baú pede ${hpCost} de vida. Você não aguentaria.`, 'warn');
        return;
      }
      p.hp -= hpCost;
      p.hurtFlash = 0.3;
      this.fx.sfx('hurt');
      this.fx.burst(c.x, this.terrain.height(c.x, c.z) + 1, c.z, 0x8b0000, 30, 6);
    }
    c.opened = true;
    const y = this.terrain.height(c.x, c.z);

    if (c.kind === 'mimic') {
      // Não cobra: o "baú" acorda.
      const i = spawnEnemy(this, ENEMY_INDEX.mimic, c.x, c.z);
      if (i >= 0) this.enemies.atkT[i] = 0.8;
      this.fx.toast('É UM MÍMICO!', 'boss');
      this.fx.sfx('growl');
      this.fx.shake(0.8);
      this.fx.burst(c.x, y + 1, c.z, 0x8b0000, 30, 8);
      return;
    }

    p.gold -= cost;
    // só baús pagos com ouro encarecem os próximos; o baú grátis da Cobiça consome o bônus
    if (cost > 0) this.chestsOpened++;
    else if (this.nextChestFree && !c.free && CHEST.kindMult[c.kind]) this.nextChestFree = false;
    this.fx.sfx('chest');
    this.fx.burst(c.x, y + 1, c.z, c.kind === 'gold' ? 0xffd54f : c.kind === 'blood' ? 0xff1744 : 0xd7ccc8, 30, 8);

    const evo = this.evolutionCandidate();
    if (evo && evo.def.evolution) {
      const from = evo.def.name;
      evo.def = WEAPON_BY_ID[evo.def.evolution.into];
      markWeaponDirty(evo);
      this.evolutions++;
      this.fx.toast(`EVOLUÇÃO! ${from} → ${evo.def.name}`, 'boss');
      this.fx.sfx('evolve');
      this.fx.shake(0.6);
      if (c.kind !== 'gold') return;
    }
    const luck = p.stats.get('luck') + CHEST.luck[c.kind];
    const rolls = c.kind === 'gold' && !evo ? 2 : 1;
    for (let r = 0; r < rolls; r++) {
      // Baús dão principalmente ITENS (estilo survivors); o resto é upgrade.
      if (this.rng.next() < CHEST.itemChance[c.kind]) {
        // baú dourado (relicário de chefe, campeão e vilão) usa o pool premium
        const it = rollItem(this.rng, luck, availableItems(this), c.kind === 'gold' ? 2 : 0, this.itemWeights(luck, c.kind === 'gold'));
        if (it) {
          addItem(this, it.id);
          this.fx.itemGet(it.id);
          this.fx.toast(`${CHEST_NAMES[c.kind]}: ${it.name} (${RARITY_NAMES[it.rarity]})`, it.rarity >= 3 ? 'boss' : 'good');
          continue;
        }
      }
      const opt = rollOptions(this.rng, this.loadout(), this.banished, luck, 1)[0];
      if (!opt) return;
      const lvl = this.levelOf(opt);
      this.applyOption(opt);
      const t = describeOption(opt, lvl);
      const rarity = opt.type === 'weaponUp' || opt.type === 'passiveUp' ? ` (${RARITY_NAMES[opt.rarity]})` : '';
      this.fx.toast(`${CHEST_NAMES[c.kind]}: ${t.title} — ${t.tag}${rarity}`, 'good');
    }
  }

  /** Altar de sangue: troca vida máxima por uma bênção forte. */
  useAltar(idx: number): void {
    const s = this.terrain.sites[idx];
    const p = this.player;
    if (!s || s.used || s.kind !== 'altar') return;
    const cost = Math.round(p.stats.get('maxHp') * SITES.altarHpPct);
    if (p.hp <= cost + 1) {
      this.fx.toast(`O altar exige ${cost} de vida.`, 'warn');
      return;
    }
    s.used = true;
    p.hp -= cost;
    p.hurtFlash = 0.3;
    this.fx.sfx('altar');
    this.fx.burst(s.x, this.terrain.height(s.x, s.z) + 1.5, s.z, 0xb71c1c, 50, 9);
    this.options = rollShrineBuffs(this.rng, p.stats.get('luck') + SITES.altarLuck);
    this.state = 'shrine';
  }

  private updateInteractables(input: InputFrame, dt: number): void {
    const p = this.player;
    this.nearChest = -1;
    const chests = this.terrain.chests;
    for (let i = 0; i < chests.length; i++) {
      const c = chests[i];
      if (c.opened) continue;
      const dx = c.x - p.x;
      const dz = c.z - p.z;
      if (dx * dx + dz * dz < 2.8 * 2.8) {
        this.nearChest = i;
        break;
      }
    }
    this.nearSite = -1;
    const sites = this.terrain.sites;
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      if (s.used) continue;
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (s.kind === 'campfire') {
        if (d < 4.5) {
          this.nearSite = i;
          const max = p.stats.get('maxHp');
          if (p.hp < max) {
            const heal = Math.min(max * SITES.campfireHealPerSec * dt, max - p.hp, s.charge * max);
            p.hp += heal;
            s.charge -= heal / max;
            if (s.charge <= 0.001) {
              s.used = true;
              this.fx.toast('A fogueira se apaga.', 'info');
            }
          }
        }
      } else if (d < 3.4 && this.nearChest < 0) this.nearSite = i;
    }

    const portal = this.terrain.portal;
    this.nearPortal = !!portal && this.portalState !== 'boss' && Math.hypot(portal.x - p.x, portal.z - p.z) < RUN.portalRadius;

    if (input.interact) {
      if (this.nearChest >= 0) this.openChest(this.nearChest);
      else if (this.nearSite >= 0) {
        const kind = sites[this.nearSite].kind;
        if (kind === 'altar') this.useAltar(this.nearSite);
        else if (kind === 'merchant') this.openMerchant(this.nearSite);
      } else if (this.nearPortal) this.usePortal();
    }

    // Arena: altares que quebram a proteção do chefe final (ficar dentro carrega).
    if (this.bossWarded) {
      let left = 0;
      for (const a of this.altars) {
        if (a.done) continue;
        if (Math.hypot(a.x - p.x, a.z - p.z) < RUN.altarRadius) {
          a.charge += dt;
          if (a.charge >= RUN.altarSec) {
            a.done = true;
            this.fx.sfx('shrine');
            this.fx.burst(a.x, this.terrain.height(a.x, a.z) + 1, a.z, 0xb388ff, 40, 9);
          }
        } else a.charge = Math.max(0, a.charge - dt * 0.5);
        if (!a.done) left++;
      }
      if (left === 0) this.unwardBoss();
    }

    // Covis: o vilão acorda quando você chega perto.
    for (const l of this.terrain.lairs) {
      if (l.state !== 0) continue;
      if (Math.hypot(l.x - p.x, l.z - p.z) < SITES.lairWakeDist) {
        l.state = 1;
        const idx = ENEMY_INDEX[l.villain];
        this.spawner.spawnVillain(this, idx, l.x, l.z);
        this.fx.toast(`Você invadiu o covil de ${ENEMIES[idx].name}!`, 'boss');
      }
    }

    this.activeShrine = -1;
    this.shrineBlocked = '';
    const shrines = this.terrain.shrines;
    for (let i = 0; i < shrines.length; i++) {
      const s = shrines[i];
      if (s.used) continue;
      const inside = Math.hypot(s.x - p.x, s.z - p.z) < s.r;
      if (!inside) {
        s.charge = Math.max(0, s.charge - dt * 0.5);
        continue;
      }
      this.activeShrine = i;
      // condições de carga próprias de cada altar
      if (s.kind === 'frost') {
        const e = this.enemies;
        let frozen = 0;
        for (let k = 0; k < e.s.count; k++) {
          if (e.s.alive[k] && e.frozenT[k] > 0 && Math.hypot(e.x[k] - s.x, e.z[k] - s.z) < ALTARS.frost.range) frozen++;
        }
        if (frozen < ALTARS.frost.minFrozen) {
          this.shrineBlocked = `precisa de ${ALTARS.frost.minFrozen} inimigos congelados por perto (${frozen})`;
          continue;
        }
      }
      if (s.kind === 'sacrifice' && this.abilityFlash > 0) {
        s.charge = 0; // o congelamento interrompe o sacrifício
        this.shrineBlocked = 'o congelamento interrompeu a carga';
        continue;
      }
      s.charge += dt;
      if (s.charge >= ALTARS[s.kind].sec) {
        s.used = true;
        this.activateShrine(s.kind, s.x, s.z);
      }
    }
  }

  shrineProgress(i: number): number {
    const s = this.terrain.shrines[i];
    return s ? Math.min(1, s.charge / ALTARS[s.kind].sec) : 0;
  }

  /** Por que o altar atual não está carregando ('' = carregando). */
  shrineBlocked = '';
  /** Altar da Cobiça: segundos restantes da horda mais forte. */
  greedT = 0;
  /** Próximo baú comprado sai de graça (Altar da Cobiça). */
  nextChestFree = false;
  /** Bônus de essência dos Altares do Sacrifício (×, até ALTARS.sacrifice.essenceCap). */
  sacrificeEssence = 1;
  // ---- tarefas ----
  elitesKilled = 0;
  thermalKills = 0;
  bossKilledAt = -1;
  lastHurtAt = 0;
  rerollsUsed = 0;
  minSafetySec = 0;
  bossFreezeHits = 0;
  wardStartAt = -1;
  wardFastest = -1;
  arenaWinSec = -1;
  /** Altares usados nesta rodada, por tipo (tarefas). */
  readonly shrinesUsed: Record<string, number> = { frost: 0, greed: 0, sacrifice: 0 };

  /** Multiplicador de custo/recompensa dos altares pelo prestígio (+10% a cada 2 níveis). */
  private altarMult(): number {
    return 1 + Math.floor(this.prestige / 2) * ALTARS.prestigeStep;
  }

  /**
   * Altares de risco (content/balance.ts → ALTARS):
   * - Geada: recarga do congelamento +4 s até o fim da rodada; escolha 1 de 3 itens de gelo.
   * - Cobiça: 60 s de horda mais forte; ouro em dobro e o próximo baú de graça.
   * - Sacrifício: −20% de vida máxima; item raro garantido e essência ×1,25 (até ×1,5).
   */
  private activateShrine(kind: ShrineKind, x: number, z: number): void {
    const p = this.player;
    const y = this.terrain.height(x, z) + 1;
    const k = this.altarMult();
    this.shrinesUsed[kind]++;
    this.fx.sfx('shrine');
    if (kind === 'frost') {
      this.freezeCdPenalty += ALTARS.frost.cdPenalty * k;
      this.fx.burst(x, y, z, 0xe1f5fe, 60, 10);
      this.fx.toast(`Altar da Geada: o congelamento recarrega ${(ALTARS.frost.cdPenalty * k).toFixed(1)} s mais devagar. Escolha um gelo.`, 'warn');
      const ice = ICE_ITEMS.filter((id) => availableItems(this).some((d) => d.id === id));
      this.options = [];
      while (this.options.length < 3 && ice.length) {
        const id = ice.splice(this.rng.int(0, ice.length - 1), 1)[0];
        const def = ITEM_BY_ID[id];
        this.options.push({ type: 'item', id, rarity: def.rarity });
      }
      if (this.options.length) this.state = 'shrine';
    } else if (kind === 'greed') {
      const g = Math.round((SITES.greedGold.base + this.time * SITES.greedGold.perSec) * ALTARS.greed.goldMult * (1 + (k - 1)) * p.stats.get('goldGain'));
      p.gold += g;
      this.maxGold = Math.max(this.maxGold, p.gold);
      this.nextChestFree = true;
      this.greedT = ALTARS.greed.debuffSec;
      this.fx.sfx('gold');
      this.fx.burst(x, y, z, 0xffd740, 70, 12);
      this.fx.toast(`Altar da Cobiça: +${g} de ouro e o próximo baú é de graça… mas por ${ALTARS.greed.debuffSec} s a horda vem mais forte.`, 'warn');
    } else {
      this.addStats({ stat: 'maxHp', pct: -ALTARS.sacrifice.maxHpLoss * k });
      p.hp = Math.min(p.hp, p.stats.get('maxHp'));
      this.sacrificeEssence = Math.min(ALTARS.sacrifice.essenceCap, this.sacrificeEssence + ALTARS.sacrifice.essence * k);
      const it = rollItem(this.rng, p.stats.get('luck'), availableItems(this), 2, this.itemWeights(p.stats.get('luck'), true));
      if (it) {
        addItem(this, it.id);
        this.fx.itemGet(it.id);
      }
      this.fx.sfx('boss');
      this.fx.shake(1);
      this.fx.burst(x, y, z, 0xff1744, 60, 10);
      this.fx.toast(`Altar do Sacrifício: −${Math.round(ALTARS.sacrifice.maxHpLoss * k * 100)}% de vida máxima. Essência ×${this.sacrificeEssence.toFixed(2)} nesta rodada.`, 'boss');
    }
  }

  // ---------------- Chefes e atos ----------------

  addBoss(idx: number, kind: BossKind): void {
    this.bosses.push({ idx, kind, atkT: 2.5, pattern: 0, windup: 0, phase: 0 });
  }

  removeBoss(idx: number): void {
    const k = this.bosses.findIndex((b) => b.idx === idx);
    if (k >= 0) this.bosses.splice(k, 1);
  }

  /**
   * Chefe derrotado. Na arena, é o fim da campanha (vitória). Numa fase, a passagem para a
   * próxima abre no portal, toda a XP vem até o jogador e o cronômetro cai para poucos segundos.
   */
  onBossDefeated(): void {
    this.magnetAll();
    this.phaseBossIdx = -1;
    this.bossKilledAt = this.time;
    if (this.arena) this.arenaWinSec = this.time;
    this.actsCleared = Math.max(this.actsCleared, this.stage);
    this.won = true;
    this.nightWin = this.endless;
    if (this.arena) {
      this.bossWarded = false;
      this.altars = [];
      this.fx.toast('O CEIFADOR COROADO CAIU! A NOITE ACABOU.', 'boss');
      this.finishRound();
      return;
    }
    this.portalState = 'open';
    this.victoryT = RUN.victoryDelay;
    this.fx.toast(`${ENEMIES[ENEMY_INDEX[this.stageDef.bossId]].name.toUpperCase()} CAIU!`, 'boss');
    this.fx.toast(`Fase vencida! Atravesse o portal (ou espere ${RUN.victoryDelay} s).`, 'good');
  }

  /** Há uma próxima fase? */
  get hasNextStage(): boolean {
    return this.stage < LAST_STAGE;
  }

  /**
   * Portal: invoca o chefe da fase (ou leva à arena, na fase 6); aberto, fecha a rodada.
   * `auto`: o chefe veio sozinho aos 6:00 — surge perto do jogador, onde quer que ele esteja.
   */
  usePortal(auto = false): void {
    const portal = this.terrain.portal;
    if (!portal || this.state !== 'playing') return;
    if (this.portalState === 'idle') {
      if (this.stageDef.finalArena) {
        this.enterArena();
        return;
      }
      this.portalState = 'boss';
      const idx = ENEMY_INDEX[this.stageDef.bossId];
      const a = this.rng.range(0, Math.PI * 2);
      const p = this.player;
      const [cx, cz] = auto ? this.spawner.ringPos(this, 22, 28) : [portal.x + Math.sin(a) * 9, portal.z + Math.cos(a) * 9];
      void p;
      const i = this.spawner.spawnVillain(this, idx, cx, cz, true);
      this.phaseBossIdx = i;
      if (this.endless && i >= 0) this.enrage(i);
      this.fx.toast(`${ENEMIES[idx].name.toUpperCase()} ${auto ? 'VEIO BUSCAR VOCÊ!' : 'ATRAVESSA O PORTAL!'}`, 'boss');
    } else if (this.portalState === 'open') this.finishRound();
  }

  /** Arena do chefe final: mapa pequeno e fechado, cronômetro próprio, sem eventos. */
  enterArena(): void {
    this.totalTime += this.time;
    this.time = 0;
    this.arena = true;
    this.endless = false;
    this.swarmWarned = false;
    this.portalState = 'boss';
    this.stageVersion++;
    this.terrain = new Terrain(new Rng(this.seed ^ 0xa5e1a), this.stage, 'arena');
    this.resetMap();
    const p = this.player;
    p.x = p.px = 0;
    p.z = p.pz = RUN.arenaRadius * 0.6;
    p.y = p.py = this.terrain.height(p.x, p.z);
    const idx = ENEMY_INDEX[this.stageDef.bossId];
    this.phaseBossIdx = this.spawner.spawnVillain(this, idx, 0, -RUN.arenaRadius * 0.4, true);
    // a luta tem fases protegidas por altares: a vida total fica abaixo de um chefe comum
    if (this.phaseBossIdx >= 0) {
      const e = this.enemies;
      e.hp[this.phaseBossIdx] = e.maxHp[this.phaseBossIdx] = e.maxHp[this.phaseBossIdx] * RUN.arenaBossHp;
    }
    this.fx.toast('A ARENA DO CEIFADOR COROADO', 'boss');
    this.fx.toast(`Derrote-o em ${Math.round(RUN.arenaSec / 60)} minutos.`, 'warn');
  }

  /** O chefe final muda de fase: fica protegido e surgem altares na arena. */
  wardBoss(i: number): void {
    if (!this.arena || this.bossWarded) return;
    this.bossWarded = true;
    this.wardStartAt = this.time;
    this.enemies.immuneT[i] = 1e9;
    const a0 = this.rng.range(0, Math.PI * 2);
    const r = RUN.arenaRadius * 0.65;
    this.altars = Array.from({ length: RUN.altars }, (_, k) => {
      const a = a0 + (k / RUN.altars) * Math.PI * 2;
      return { x: Math.sin(a) * r, z: Math.cos(a) * r, charge: 0, done: false };
    });
    this.fx.toast('Ele se protege com a coroa! Tome os altares.', 'boss');
    this.fx.sfx('bell');
  }

  private unwardBoss(): void {
    this.bossWarded = false;
    const took = this.time - this.wardStartAt;
    if (this.wardFastest < 0 || took < this.wardFastest) this.wardFastest = took;
    this.altars = [];
    for (const b of this.bosses) if (b.kind === 'boss') this.enemies.immuneT[b.idx] = 0;
    this.fx.toast('A proteção caiu! Ataque!', 'good');
    this.fx.shake(1);
  }

  continueEndless(): void {
    if (this.state === 'victory') {
      this.state = 'playing';
      this.endless = true;
      this.endlessStart = Math.min(this.time, this.duration);
      this.fx.toast('Noite eterna: a horda não para de crescer.', 'warn');
    }
  }

  /** Limpa o mapa para uma fase nova (inimigos, projéteis, coletáveis, eventos) e cura o jogador. */
  private resetMap(): void {
    this.explored.fill(0);
    this.enemies.s.clear();
    this.proj.s.clear();
    this.pickups.s.clear();
    this.areas.s.clear();
    this.bosses.length = 0;
    this.spawner = new Spawner();
    this.bloodMoon = 0;
    this.fogT = 0;
    this.stillT = 0;
    this.trailN = 0;
    this.chestsOpened = Math.floor(this.chestsOpened / 2);
    this.hordeT = 0;
    this.bossWarded = false;
    this.altars = [];
    const p = this.player;
    p.vx = p.vz = p.vy = 0;
    p.hp = p.stats.get('maxHp');
    p.iframes = 2;
    this.state = 'playing';
  }

  // ---------------- Resultado ----------------

  summary(): RunSummary {
    return {
      character: this.player.char.id,
      seconds: this.totalTime + this.time,
      overtimeSec: this.endlessSec(),
      phase: this.stage,
      nightWin: this.nightWin,
      nightEssenceMult: nightEssenceMult(this),
      sacrificeEssence: this.sacrificeEssence,
      shrinesUsed: { ...this.shrinesUsed },
      shatters: this.shatters,
      freezesUsed: this.freezesUsed,
      peakChilled: this.peakChilled,
      elitesKilled: this.elitesKilled,
      thermalKills: this.thermalKills,
      bossKilledAt: this.bossKilledAt,
      sinceHurt: this.time - this.lastHurtAt,
      lavaDamage: this.damageFrom['lava'] ?? 0,
      iceItems: ICE_ITEMS.reduce((a, id) => a + (this.itemCounts[ITEM_INDEX[id]] ? 1 : 0), 0),
      riskItems: ['blood_vial', 'blood_pact', 'reaper_shackles', 'living_ash', 'eclipse_crown'].reduce((a, id) => a + (this.itemCounts[ITEM_INDEX[id]] ? 1 : 0), 0),
      rareItems: ITEMS.reduce((a, d) => a + (d.rarity >= 2 && this.itemCounts[ITEM_INDEX[d.id]] ? 1 : 0), 0),
      rerollsUsed: this.rerollsUsed,
      pilot: { ...this.pilot },
      pilotTouched: this.pilotTouched,
      manualSec: this.manualSec,
      autoSec: this.autoSec,
      minSafetySec: this.minSafetySec,
      bossFreezeHits: this.bossFreezeHits,
      wardFastest: this.wardFastest,
      arenaWinSec: this.arenaWinSec,
      kills: this.player.kills,
      level: this.player.level,
      gold: this.player.gold,
      maxGold: this.maxGold,
      won: this.won,
      minibossKilled: this.minibossKilled,
      evolutions: this.evolutions,
      villains: this.villainsKilled,
      reaperKilled: this.reaperKilled,
      acts: this.actsCleared,
      stage: this.stage,
      prestige: this.prestige,
      items: this.itemCounts.reduce((a, b) => a + b, 0),
      killsByEnemy: { ...this.killsByEnemy },
      killsByWeapon: { ...this.killsBy },
      damageByWeapon: { ...this.damageBy },
    };
  }
}

export const CHEST_NAMES: Record<ChestKind, string> = {
  wood: 'Caixote Podre', iron: 'Baú de Ferro', gold: 'Relicário Dourado', blood: 'Baú de Sangue', mimic: 'Baú de Ferro', elite: 'Baú do Elite',
};

import { ITEM_INDEX } from '../content/items';
const itemIdx = (id: string) => ITEM_INDEX[id];

const nearestDist = new Float32Array(64);
const single = new Int32Array(1);
