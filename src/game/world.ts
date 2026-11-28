import { Rng } from '../core/rng';
import { SpatialHash } from '../core/spatial';
import { StatSheet, BASE_STATS, scaleModifier, type Modifier } from '../core/stats';
import type { RunSummary } from '../content/achievements';
import { PASSIVE_BY_ID } from '../content/passives';
import { ENEMIES, ENEMY_INDEX } from '../content/enemies';
import type { CharacterDef, RelicId } from '../content/types';
import { xpForLevel } from '../content/waves';
import { WEAPON_BY_ID } from '../content/weapons';
import { updateBosses, type BossKind, type BossState } from './bosses';
import { spawnEnemy } from './combat';
import { updateEnemies } from './enemies';
import { updateAreas, updatePickups, updateProjectiles } from './entities';
import { NOOP_FX, type FxSink } from './fx';
import { Player, updatePlayer, type InputFrame } from './player';
import { Spawner } from './spawner';
import { AreaStore, ENEMY_CAP, EnemyStore, PickupStore, ProjStore } from './stores';
import { MAP_HALF, Terrain, type ChestKind } from './terrain';
import {
  MAX_PASSIVES, MAX_WEAPONS, RARITY_MULT, RARITY_NAMES, describeOption, rollOptions, rollShrineBuffs,
  type Loadout, type UpgradeOption,
} from './upgrades';
import { addScaled } from './weaponStats';
import { makeWeapon, markWeaponDirty, updateWeapons, type WeaponInst } from './weapons';

export type WorldState = 'playing' | 'levelup' | 'shrine' | 'dead' | 'victory';

export interface RunConfig {
  seed: number;
  character: CharacterDef;
  metaMods?: Modifier[];
  rerolls?: number;
  banishes?: number;
  skips?: number;
  revives?: number;
  fx?: FxSink;
}

export const TICK = 1 / 60;
const SHRINE_TIME = { power: 4, greed: 3, curse: 2 } as const;

export class World {
  readonly rng: Rng;
  fx: FxSink;
  readonly terrain: Terrain;
  readonly enemies = new EnemyStore();
  readonly proj = new ProjStore();
  readonly pickups = new PickupStore();
  readonly areas = new AreaStore();
  readonly hash = new SpatialHash(4, -MAP_HALF, -MAP_HALF, MAP_HALF * 2, MAP_HALF * 2, ENEMY_CAP);
  readonly qbuf = new Int32Array(2048);
  readonly player: Player;
  readonly spawner = new Spawner();
  readonly bosses: BossState[] = [];

  time = 0;
  state: WorldState = 'playing';
  pendingLevels = 0;
  options: UpgradeOption[] = [];
  readonly banished = new Set<string>();
  endless = false;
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
  readonly relic: RelicId;
  /** Explosões do Coração de Brasa restantes neste tick (evita reação em cadeia infinita). */
  emberBudget = 25;
  martyrT = 0;
  abilityCd = 0;
  abilityFlash = 0;
  /** Muralha de Ferro ativa (visual). */
  wallT = 0;
  /** Lua de sangue: segundos restantes. */
  bloodMoon = 0;
  /** Névoa densa: segundos restantes. */
  fogT = 0;
  villainsKilled = 0;
  reaperKilled = false;
  readonly killsByEnemy: Record<string, number> = {};
  mergeT = 1.5;
  gemCombo = 0;
  gemComboT = 0;
  godMode = false;
  manualAim = false;
  aimX = 0;
  aimZ = 1;
  readonly killsBy: Record<string, number> = {};
  readonly damageFrom: Record<string, number> = {};
  lastHitBy = '';
  readonly damageBy: Record<string, number> = {};
  readonly timings: Record<string, number> = {};

  constructor(cfg: RunConfig) {
    this.rng = new Rng(cfg.seed);
    this.fx = cfg.fx ?? NOOP_FX;
    this.terrain = new Terrain(new Rng(cfg.seed ^ 0x5bd1e995));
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
  }

  // ---------------- Loop ----------------

  step(input: InputFrame, dt = TICK): void {
    if (this.state !== 'playing') return;
    this.time += dt;
    this.aimX = input.aimX;
    this.aimZ = input.aimZ;
    this.gemComboT -= dt;
    if (this.gemComboT <= 0) this.gemCombo = 0;
    this.emberBudget = 25;
    this.abilityCd -= dt;
    this.abilityFlash -= dt;
    this.wallT -= dt;
    if (this.bloodMoon > 0) {
      this.bloodMoon -= dt;
      if (this.bloodMoon <= 0) this.fx.toast('A lua volta a ser branca… por enquanto.', 'info');
    }
    if (this.fogT > 0) this.fogT -= dt;

    this.timed('player', () => updatePlayer(this, input, dt));
    this.timed('hash', () => {
      const e = this.enemies;
      this.hash.build(e.s.count, e.x, e.z, e.s.alive);
    });
    this.timed('spawn', () => this.spawner.update(this, dt));
    this.timed('enemies', () => updateEnemies(this, dt));
    this.timed('bosses', () => updateBosses(this, dt));
    this.timed('weapons', () => updateWeapons(this, dt));
    this.timed('projectiles', () => updateProjectiles(this, dt));
    this.timed('areas', () => updateAreas(this, dt));
    this.timed('pickups', () => updatePickups(this, dt));
    this.updateInteractables(input, dt);

    if (this.state === 'playing' && this.pendingLevels > 0) this.openLevelUp();
  }

  private timed(name: string, fn: () => void): void {
    const t0 = performance.now();
    fn();
    const dtm = performance.now() - t0;
    this.timings[name] = (this.timings[name] ?? dtm) * 0.95 + dtm * 0.05;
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

  nearestExcludingOne(x: number, z: number, range: number, excl: number): number {
    single[0] = excl;
    return this.nearestExcluding(x, z, range, single, 1);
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

  openLevelUp(): void {
    this.options = rollOptions(this.rng, this.loadout(), this.banished, this.player.stats.get('luck'));
    this.state = 'levelup';
    this.fx.sfx('levelup');
  }

  levelOf(o: UpgradeOption): number {
    if (o.type === 'weaponUp') return this.player.weapons.find((w) => w.def.id === o.id)?.level ?? 0;
    if (o.type === 'passiveUp') return this.player.passives.find((p) => p.id === o.id)?.level ?? 0;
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
      case 'statBuff':
        if (o.mod) this.addStats(o.mod);
        break;
      case 'gold':
        p.gold += 25;
        this.maxGold = Math.max(this.maxGold, p.gold);
        break;
      case 'heal':
        p.hp = Math.min(p.stats.get('maxHp'), p.hp + p.stats.get('maxHp') * 0.4);
        break;
    }
  }

  choose(index: number): void {
    const o = this.options[index];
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
    if (this.state !== 'levelup' || this.player.rerolls <= 0) return;
    this.player.rerolls--;
    this.options = rollOptions(this.rng, this.loadout(), this.banished, this.player.stats.get('luck'));
  }

  banish(index: number): void {
    const o = this.options[index];
    if (this.state !== 'levelup' || !o || this.player.banishes <= 0 || o.type === 'gold' || o.type === 'heal') return;
    this.player.banishes--;
    this.banished.add(o.id);
    const keep = new Set(this.options.map((x) => x.id));
    const repl = rollOptions(this.rng, this.loadout(), this.banished, this.player.stats.get('luck'), 1, keep);
    this.options.splice(index, 1, ...repl.slice(0, 1));
  }

  skip(): void {
    if (this.state !== 'levelup' || this.player.skips <= 0) return;
    this.player.skips--;
    this.player.gold += 10;
    this.finishChoice();
  }

  // ---------------- Baús e santuários ----------------

  addChest(x: number, z: number, free: boolean, kind: ChestKind = free ? 'elite' : 'iron'): void {
    this.terrain.chests.push({ x, z, cost: 0, opened: false, free, kind });
  }

  /** Custo em ouro (0 para baús grátis e de sangue). */
  chestCost(kind: ChestKind = 'iron'): number {
    if (kind === 'blood' || kind === 'elite') return 0;
    const base = (12 + this.chestsOpened * 9) * (1 + this.time / 900);
    const k = kind === 'wood' ? 0.55 : kind === 'gold' ? 2.4 : 1;
    return Math.round(base * k);
  }

  /** Custo em vida do baú de sangue. */
  bloodCost(): number {
    return Math.round(this.player.stats.get('maxHp') * 0.2);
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
    if (!c.free) this.chestsOpened++;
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
    const luck = p.stats.get('luck') + ({ wood: 0.3, iron: 0.8, elite: 0.8, gold: 2.5, blood: 1.6, mimic: 0 } as const)[c.kind];
    const rolls = c.kind === 'gold' && !evo ? 2 : 1;
    for (let r = 0; r < rolls; r++) {
      const opt = rollOptions(this.rng, this.loadout(), this.banished, luck, 1)[0];
      if (!opt) return;
      const lvl = this.levelOf(opt);
      this.applyOption(opt);
      const t = describeOption(opt, lvl);
      const rarity = opt.type === 'weaponUp' || opt.type === 'passiveUp' ? ` (${RARITY_NAMES[opt.rarity]})` : '';
      this.fx.toast(`${CHEST_NAMES[c.kind]}: ${t.title} — ${t.tag}${rarity}`, 'good');
    }
  }

  /** Altar de sangue: troca 25% da vida máxima por uma bênção forte. */
  useAltar(idx: number): void {
    const s = this.terrain.sites[idx];
    const p = this.player;
    if (!s || s.used || s.kind !== 'altar') return;
    const cost = Math.round(p.stats.get('maxHp') * 0.25);
    if (p.hp <= cost + 1) {
      this.fx.toast(`O altar exige ${cost} de vida.`, 'warn');
      return;
    }
    s.used = true;
    p.hp -= cost;
    p.hurtFlash = 0.3;
    this.fx.sfx('altar');
    this.fx.burst(s.x, this.terrain.height(s.x, s.z) + 1.5, s.z, 0xb71c1c, 50, 9);
    this.options = rollShrineBuffs(this.rng, p.stats.get('luck') + 1.2);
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
            const heal = Math.min(max * 0.12 * dt, max - p.hp, s.charge * max);
            p.hp += heal;
            s.charge -= heal / max;
            if (s.charge <= 0.001) {
              s.used = true;
              this.fx.toast('A fogueira se apaga.', 'info');
            }
          }
        }
      } else if (d < 3.2 && this.nearChest < 0) this.nearSite = i;
    }

    if (input.interact) {
      if (this.nearChest >= 0) this.openChest(this.nearChest);
      else if (this.nearSite >= 0 && sites[this.nearSite].kind === 'altar') this.useAltar(this.nearSite);
    }

    // Covis: o vilão acorda quando você chega perto.
    for (const l of this.terrain.lairs) {
      if (l.state !== 0) continue;
      if (Math.hypot(l.x - p.x, l.z - p.z) < 24) {
        l.state = 1;
        const idx = ENEMY_INDEX[l.villain];
        this.spawner.spawnVillain(this, idx, l.x, l.z);
        this.fx.toast(`Você invadiu o covil de ${ENEMIES[idx].name}!`, 'boss');
      }
    }

    this.activeShrine = -1;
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
      s.charge += dt;
      if (s.charge >= SHRINE_TIME[s.kind]) {
        s.used = true;
        this.activateShrine(s.kind, s.x, s.z);
      }
    }
  }

  shrineProgress(i: number): number {
    const s = this.terrain.shrines[i];
    return s ? Math.min(1, s.charge / SHRINE_TIME[s.kind]) : 0;
  }

  private activateShrine(kind: 'power' | 'greed' | 'curse', x: number, z: number): void {
    this.fx.sfx('shrine');
    this.fx.burst(x, this.terrain.height(x, z) + 1, z, kind === 'curse' ? 0xb71c1c : 0x80d8ff, 40, 9);
    if (kind === 'power') {
      this.options = rollShrineBuffs(this.rng, this.player.stats.get('luck'));
      this.state = 'shrine';
    } else if (kind === 'greed') {
      const g = Math.round((30 + this.time / 8) * this.player.stats.get('goldGain'));
      this.player.gold += g;
      this.maxGold = Math.max(this.maxGold, this.player.gold);
      this.fx.toast(`Santuário da Ganância: +${g} de ouro… e eles ouviram.`, 'warn');
      this.spawner.runEvent(this, { at: this.time, type: 'ring', enemy: 'skeleton', count: 20, message: '' });
    } else {
      this.curse++;
      this.addStats({ stat: 'xpGain', pct: 0.2 });
      this.fx.toast('Maldição aceita: mais inimigos, +20% de XP.', 'warn');
    }
  }

  // ---------------- Chefes ----------------

  addBoss(idx: number, kind: BossKind): void {
    this.bosses.push({ idx, kind, atkT: 2.5, pattern: 0, windup: 0, phase: 0 });
  }

  removeBoss(idx: number): void {
    const k = this.bosses.findIndex((b) => b.idx === idx);
    if (k >= 0) this.bosses.splice(k, 1);
  }

  onBossDefeated(): void {
    if (this.won) return;
    this.won = true;
    this.endless = true;
    this.state = 'victory';
    this.fx.toast('O DEVORADOR CAIU! A LUA RETORNA!', 'boss');
  }

  continueEndless(): void {
    if (this.state === 'victory') {
      this.state = 'playing';
      this.fx.toast('Modo infinito: a horda não para de crescer.', 'warn');
    }
  }

  // ---------------- Resultado ----------------

  summary(): RunSummary {
    return {
      character: this.player.char.id,
      seconds: this.time,
      kills: this.player.kills,
      level: this.player.level,
      gold: this.player.gold,
      maxGold: this.maxGold,
      won: this.won,
      minibossKilled: this.minibossKilled,
      evolutions: this.evolutions,
      villains: this.villainsKilled,
      reaperKilled: this.reaperKilled,
      killsByEnemy: { ...this.killsByEnemy },
      killsByWeapon: { ...this.killsBy },
      damageByWeapon: { ...this.damageBy },
    };
  }
}

export const CHEST_NAMES: Record<ChestKind, string> = {
  wood: 'Caixote Podre', iron: 'Baú de Ferro', gold: 'Relicário Dourado', blood: 'Baú de Sangue', mimic: 'Baú de Ferro', elite: 'Baú do Elite',
};

const nearestDist = new Float32Array(64);
const single = new Int32Array(1);
