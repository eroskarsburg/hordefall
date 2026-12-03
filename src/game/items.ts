import { VFX } from '../content/vfx';
import { isBossLike, type ENEMIES } from '../content/enemies';
import { ITEMS, ITEM_BY_ID, ITEM_INDEX } from '../content/items';
import { ITEM_MAX_BY_RARITY, MOMENTUM } from '../content/balance';
import { scaleModifier } from '../core/stats';
import { spawnArea, spawnProj } from './combat';
import { AR_POOL, PK_HOMING, PK_STRAIGHT } from './stores';
import type { World } from './world';

/** Slot de cooldown/atribuição de dano dos itens (armas usam 0..5, habilidades 7). */
export const ITEM_SLOT = 6;

const n = (id: string, key: string) => ITEM_BY_ID[id].n![key];
export const itemCount = (w: World, id: string) => w.itemCounts[ITEM_INDEX[id]];
/** Máximo de cópias: o do item ou o padrão da raridade. */
export const itemMax = (d: (typeof ITEMS)[number]) => d.max ?? ITEM_MAX_BY_RARITY[d.rarity];

/** Adiciona uma cópia do item (aplica os modificadores passivos). */
export function addItem(w: World, id: string): void {
  const def = ITEM_BY_ID[id];
  const k = ITEM_INDEX[id];
  if (w.itemCounts[k] >= itemMax(def)) return;
  w.itemCounts[k]++;
  if (def.mods) w.addStats(def.mods.map((m) => scaleModifier(m, 1)));
  w.itemVersion++;
}

/** Itens que ainda podem ser obtidos (respeitando `max`). */
export function availableItems(w: World): typeof ITEMS {
  return ITEMS.filter((d) => w.itemCounts[ITEM_INDEX[d.id]] < itemMax(d));
}

/** Multiplicador de dano de itens + embalo contra o inimigo `i`. */
export function itemDamageMult(w: World, i: number, def: (typeof ENEMIES)[number]): number {
  const e = w.enemies;
  let m = 1 + w.momentumBonus;
  const crown = itemCount(w, 'bone_crown');
  if (crown && (e.elite[i] || isBossLike(def))) m *= 1 + crown * n('bone_crown', 'pct');
  const sh = itemCount(w, 'reaper_shackles');
  if (sh && (e.slowT[i] > 0 || e.burnT[i] > 0)) m *= 1 + sh * n('reaper_shackles', 'pct');
  return m;
}

/** Chamado em cada acerto com dano (não em DoT). */
export function onItemHit(w: World, i: number, dmg: number, crit: boolean): void {
  const e = w.enemies;
  const nail = itemCount(w, 'rusty_nail');
  if (nail && w.rng.next() < nail * n('rusty_nail', 'chance')) {
    e.burnT[i] = 3;
    const d = n('rusty_nail', 'dps') * w.player.stats.get('damage');
    if (d > e.burnDps[i]) e.burnDps[i] = d;
    e.burnSlot[i] = ITEM_SLOT;
  }
  if (!crit) return;
  if (itemCount(w, 'blood_pact')) {
    const p = w.player;
    const max = p.stats.get('maxHp');
    p.hp = Math.min(max, p.hp + max * n('blood_pact', 'heal'));
  }
  const eye = itemCount(w, 'glass_eye');
  if (eye && w.glassEyeBudget > 0) {
    w.glassEyeBudget--;
    // adiado: buscar vizinhos aqui corromperia o buffer de consulta de quem chamou
    w.deferChain(e.x[i], e.y[i] + 1, e.z[i], i, dmg * eye * n('glass_eye', 'frac'), n('glass_eye', 'range'));
  }
}

/** Chamado ao matar. */
export function onItemKill(w: World, x: number, z: number, elite: boolean): void {
  const p = w.player;
  const D = p.stats.get('damage');
  const bell = itemCount(w, 'death_bell');
  if (bell && w.emberBudget > 0 && w.rng.next() < bell * n('death_bell', 'chance')) {
    w.emberBudget--;
    w.deferBlast(x, z, n('death_bell', 'r'), n('death_bell', 'dmg') * D, 4, ITEM_SLOT, 0xb0bec5);
  }
  if (elite && itemCount(w, 'blood_vial')) {
    const max = p.stats.get('maxHp');
    p.hp = Math.min(max, p.hp + max * n('blood_vial', 'heal') * itemCount(w, 'blood_vial'));
    w.fx.sfx('heal');
  }
  const heart = itemCount(w, 'beating_heart');
  if (heart) {
    w.heartKills += heart;
    const per = n('beating_heart', 'per');
    if (w.heartKills >= per && w.heartBonus < n('beating_heart', 'cap')) {
      w.heartKills -= per;
      w.heartBonus++;
      w.addStats({ stat: 'maxHp', flat: 1 });
    }
  }
  if (itemCount(w, 'necro_tome') && w.rng.next() < n('necro_tome', 'chance')) {
    // alma aliada: projétil teleguiado de vida longa que atravessa a horda
    const a = w.rng.range(0, Math.PI * 2);
    const pi = spawnProj(w, 0, PK_HOMING, x, w.terrain.height(x, z) + 1.2, z, Math.sin(a), Math.cos(a), 14, n('necro_tome', 'dmg') * D,
      n('necro_tome', 'life'), 0.5, 12, ITEM_SLOT, 0x76ff03, 0, 0, 1, -1);
      if (pi >= 0) w.proj.art[pi] = VFX.SOUL;
  }
}

/** Ao pular. */
export function onItemJump(w: World): void {
  const c = itemCount(w, 'crow_feather');
  if (!c) return;
  const p = w.player;
  const cnt = n('crow_feather', 'count') * c;
  for (let k = 0; k < cnt; k++) {
    const a = p.facing + (k - (cnt - 1) / 2) * 0.28;
    const pi = spawnProj(w, 0, PK_STRAIGHT, p.x, p.y + 1.2, p.z, Math.sin(a), Math.cos(a), 24, n('crow_feather', 'dmg') * p.stats.get('damage'), 1.2, 0.35, 2, ITEM_SLOT, 0x90a4ae, 0, 0, 2);
    if (pi >= 0) w.proj.art[pi] = VFX.FEATHER;
  }
}

/** Ao sofrer dano. Retorna o multiplicador de dano recebido. */
export function onItemHurt(w: World, strong: boolean): number {
  const p = w.player;
  const rose = itemCount(w, 'black_rose');
  if (rose && w.time >= w.roseT) {
    w.roseT = w.time + 0.5;
    const cnt = n('black_rose', 'count') * rose;
    for (let k = 0; k < cnt; k++) {
      const a = (k / cnt) * Math.PI * 2;
      const pi = spawnProj(w, 0, PK_STRAIGHT, p.x, p.y + 1, p.z, Math.sin(a), Math.cos(a), 20, n('black_rose', 'dmg') * p.stats.get('damage'), 0.8, 0.35, 3, ITEM_SLOT, 0xad1457, 0, 0, 3);
      if (pi >= 0) w.proj.art[pi] = VFX.THORN;
    }
  }
  const crown = itemCount(w, 'bone_crown');
  return strong && crown ? Math.max(0.3, 1 - crown * n('bone_crown', 'pct')) : 1;
}

/** Efeitos periódicos (chamado a cada tick). */
export function updateItems(w: World, dt: number): void {
  const p = w.player;
  // Embalo: velocidade acima da base vira dano (e alimenta o Embalo Infernal).
  const base = p.stats.get('moveSpeed');
  const fast = Math.max(0, Math.min(1, (p.speed2d / base - 1) / MOMENTUM.span));
  const hell = itemCount(w, 'hell_momentum');
  w.momentumBonus = fast * MOMENTUM.maxBonus + (fast > 0.3 ? hell * n('hell_momentum', 'dmg') : 0);
  if (hell && fast > 0.3) {
    w.trailT -= dt;
    if (w.trailT <= 0) {
      w.trailT = 0.22;
      spawnArea(w, AR_POOL, p.x, p.z, 1.6, 1.6, 0, n('hell_momentum', 'trail') * p.stats.get('damage'), ITEM_SLOT, 0xff6d00, { burn: 4, art: VFX.FIRE_TRAIL });
    }
  }

  // Boneca Amaldiçoada (relíquia da Duda): espinhos rosa teleguiados a partir do ombro
  if (w.relic === 'cursed_doll') {
    w.dollT -= dt;
    if (w.dollT <= 0) {
      w.dollT = 3;
      const t = w.nearestExcludingOne(p.x, p.z, 26, -1);
      if (t >= 0) {
        const base = Math.atan2(w.enemies.x[t] - p.x, w.enemies.z[t] - p.z);
        for (let k = -1; k <= 1; k++) {
          const a = base + k * 0.45;
          // slot 7 = habilidade/relíquia (estatística de dano)
          const pi = spawnProj(w, 0, PK_HOMING, p.x + 0.9, p.y + 2.1, p.z, Math.sin(a), Math.cos(a), 17, 9 * p.stats.get('damage'), 2.2, 0.45, 1, 7, 0xff4fa3, 0, 0.1, 1, t);
          if (pi >= 0) w.proj.art[pi] = VFX.THORN;
        }
        w.fx.sfx('blink');
      }
    }
  }

  const lantern = itemCount(w, 'ghost_lantern');
  if (lantern) {
    w.lanternT -= dt * lantern;
    if (w.lanternT <= 0) {
      w.lanternT = n('ghost_lantern', 'every');
      const t = w.nearestExcludingOne(p.x, p.z, 30, -1);
      if (t >= 0) {
        const a = Math.atan2(w.enemies.x[t] - p.x, w.enemies.z[t] - p.z);
        const pi = spawnProj(w, 0, PK_HOMING, p.x, p.y + 1.8, p.z, Math.sin(a), Math.cos(a), 18, n('ghost_lantern', 'dmg') * p.stats.get('damage'), 2.5, 0.5, 2, ITEM_SLOT, 0x80d8ff, 0, 0.1, 2, t);
        if (pi >= 0) w.proj.art[pi] = VFX.LANTERN;
      }
    }
  }

  if (itemCount(w, 'stopped_clock')) {
    w.clockT -= dt;
    if (w.clockT <= 0) {
      w.clockT = n('stopped_clock', 'every');
      const e = w.enemies;
      const R = n('stopped_clock', 'r');
      const q = w.queryEnemies(p.x, p.z, R);
      for (let k = 0; k < q; k++) {
        const i = w.qbuf[k];
        if (!e.s.alive[i]) continue;
        e.slowT[i] = n('stopped_clock', 'dur');
        e.slowAmt[i] = 0.95;
      }
      w.fx.toast('O tempo para.', 'info');
      w.fx.sfx('bell');
      w.fx.burst(p.x, p.y + 1.5, p.z, 0xb0bec5, 40, 12);
    }
  }
}

/** Velocidade extra dos inimigos (Coroa do Eclipse). */
export const enemySpeedMult = (w: World) => 1 + itemCount(w, 'eclipse_crown') * n('eclipse_crown', 'enemySpeed');
/** Redução de recarga da habilidade (Ampulheta Rachada). */
export const abilityCdMult = (w: World) => Math.max(0.5, 1 - itemCount(w, 'cracked_hourglass') * n('cracked_hourglass', 'abilityCdr'));
/** Chance de supercrítico (Olho do Abismo). */
export const superCritChance = (w: World) => itemCount(w, 'abyss_eye') * n('abyss_eye', 'chance');

/** Ao estilhaçar um inimigo congelado (efeitos de itens de gelo). */
export function onItemShatter(w: World, x: number, z: number): void {
  void w;
  void x;
  void z;
}
