import { VFX } from '../content/vfx';
import { isBossLike, type ENEMIES } from '../content/enemies';
import { ITEMS, ITEM_BY_ID, ITEM_INDEX } from '../content/items';
import { ITEM_MAX_BY_RARITY, MOMENTUM } from '../content/balance';
import { scaleModifier } from '../core/stats';
import { spawnArea, spawnProj } from './combat';
import { chillEnemy } from './freeze';
import { AR_POOL, PK_HOMING } from './stores';
import type { World } from './world';

/**
 * Itens (docs/DESIGN-SISTEMAS.md, seção 3): atributos, gelo, gatilhos e risco.
 * Os números ficam em content/items.ts (`n`); aqui ficam os ganchos chamados pelo jogo.
 */

/** Slot de cooldown/atribuição de dano dos itens (armas usam 0..5, habilidades 7). */
export const ITEM_SLOT = 6;

const n = (id: string, key: string) => ITEM_BY_ID[id].n![key];
export const itemCount = (w: World, id: string) => w.itemCounts[ITEM_INDEX[id]] ?? 0;
/** Máximo de cópias: o do item ou o padrão da raridade. */
export const itemMax = (d: (typeof ITEMS)[number]) => d.max ?? ITEM_MAX_BY_RARITY[d.rarity];

/** Adiciona uma cópia do item (aplica os modificadores passivos e as regras fixas). */
export function addItem(w: World, id: string): void {
  const def = ITEM_BY_ID[id];
  const k = ITEM_INDEX[id];
  if (!def || w.itemCounts[k] >= itemMax(def)) return;
  w.itemCounts[k]++;
  if (def.mods) w.addStats(def.mods.map((m) => scaleModifier(m, 1)));
  if (id === 'swamp_lantern') w.freezeDurBonus += n(id, 'dur');
  if (id === 'cracked_hourglass') w.freezeCdBonus += n(id, 'freezeCdr');
  if (id === 'glacial_heart') w.glacialHeart = true;
  w.itemVersion++;
}

/** Itens que ainda podem ser obtidos (liberados nas tarefas e respeitando `max`). */
export function availableItems(w: World): typeof ITEMS {
  return ITEMS.filter((d) => !w.lockedItems.has(d.id) && w.itemCounts[ITEM_INDEX[d.id]] < itemMax(d));
}

/** Multiplicador de dano de itens + embalo contra o inimigo `i`. */
export function itemDamageMult(w: World, i: number, def: (typeof ENEMIES)[number]): number {
  const e = w.enemies;
  const p = w.player;
  let m = 1 + w.momentumBonus;
  const ember = itemCount(w, 'cold_ember');
  if (ember && e.frozenT[i] > 0) m *= 1 + ember * n('cold_ember', 'pct');
  const fang = itemCount(w, 'wolf_fang');
  if (fang && Math.hypot(e.x[i] - p.x, e.z[i] - p.z) < n('wolf_fang', 'r') + e.radius[i]) m *= 1 + fang * n('wolf_fang', 'pct');
  const eye = itemCount(w, 'glass_eye');
  if (eye && (e.elite[i] || isBossLike(def))) m *= 1 + eye * n('glass_eye', 'pct');
  const comp = itemCount(w, 'broken_compass');
  if (comp && w.fleeing) m *= 1 + comp * n('broken_compass', 'pct');
  const lant = itemCount(w, 'ghost_lantern');
  if (lant && w.movingT >= n('ghost_lantern', 'sec')) m *= 1 + lant * n('ghost_lantern', 'pct');
  return m;
}

/** Chamado em cada acerto com dano (não em DoT). */
export function onItemHit(w: World, i: number, _dmg: number, _crit: boolean): void {
  const c = itemCount(w, 'cracked_crystal');
  if (c && w.rng.next() < c * n('cracked_crystal', 'chance')) chillEnemy(w, i);
}

/** Chamado ao matar. */
export function onItemKill(w: World, x: number, z: number, elite: boolean): void {
  const p = w.player;
  const bell = itemCount(w, 'death_bell');
  if (bell) {
    w.bellKills += bell;
    if (w.bellKills >= n('death_bell', 'per')) {
      w.bellKills = 0;
      w.deferBlast(p.x, p.z, n('death_bell', 'r'), n('death_bell', 'dmg') * p.stats.get('damage'), 8, ITEM_SLOT, 0xb0bec5);
      w.fx.sfx('bell');
    }
  }
  if (elite && itemCount(w, 'grave_shovel')) w.abilityCd = Math.max(0, w.abilityCd - n('grave_shovel', 'sec'));
  void x;
  void z;
}

/** Ao pular (sem itens de pulo nesta versão). */
export function onItemJump(_w: World): void {}

/** Ao sofrer dano. Retorna o multiplicador de dano recebido. */
export function onItemHurt(w: World, _strong: boolean): number {
  const sh = itemCount(w, 'frost_shield');
  if (sh && w.frostShieldT <= 0) {
    w.frostShieldT = n('frost_shield', 'cd') / sh;
    const p = w.player;
    w.deferFreeze(p.x, p.z, n('frost_shield', 'r'));
  }
  return 1;
}

/** Ao usar o congelamento (custos e efeitos extras). */
export function onItemFreeze(w: World): void {
  const p = w.player;
  if (itemCount(w, 'blood_pact')) p.hp = Math.max(1, p.hp * (1 - n('blood_pact', 'cost')));
  const fr = itemCount(w, 'creeping_frost');
  if (fr) {
    w.frostField = { x: p.x, z: p.z, r: n('creeping_frost', 'r'), t: n('creeping_frost', 'sec') * fr, tick: 0 };
    spawnArea(w, AR_POOL, p.x, p.z, n('creeping_frost', 'r'), n('creeping_frost', 'sec') * fr, 0, 0, ITEM_SLOT, 0xb3e5fc, { slow: 0.25, art: VFX.HOLY });
  }
  if (itemCount(w, 'stopped_clock') && w.time >= w.clockReadyAt && !w.endless) {
    w.clockHoldT = n('stopped_clock', 'sec');
    w.clockReadyAt = w.time + n('stopped_clock', 'every');
    w.fx.toast('O tempo para.', 'info');
  }
}

/** Ao estilhaçar um inimigo congelado. */
export function onItemShatter(w: World, x: number, z: number): void {
  const p = w.player;
  const ros = itemCount(w, 'ice_rosary');
  if (ros) {
    const max = p.stats.get('maxHp');
    p.hp = Math.min(max, p.hp + max * n('ice_rosary', 'heal') * ros);
  }
  if (itemCount(w, 'eternal_winter') && w.rng.next() < n('eternal_winter', 'chance')) w.deferFreeze(x, z, n('eternal_winter', 'r'));
}

/** Vida extra dos inimigos comuns (Grilhões do Ceifador). */
export const itemEnemyHpMult = (w: World) => 1 + itemCount(w, 'reaper_shackles') * n('reaper_shackles', 'enemyHp');
/** Velocidade extra dos inimigos (Grilhões do Ceifador). */
export const enemySpeedMult = (w: World) => 1 + itemCount(w, 'reaper_shackles') * n('reaper_shackles', 'enemySpeed');
/** Raio de segurança mínimo do piloto (Coroa do Eclipse). */
export const itemSafetyMin = (w: World) => (itemCount(w, 'eclipse_crown') ? n('eclipse_crown', 'safety') : 0);
/** Multiplicador da essência por minuto de Noite (Cinza Viva). */
export const nightEssenceMult = (w: World) => (itemCount(w, 'living_ash') ? n('living_ash', 'night') : 1);
/** Vida extra do chefe enfurecido (Cinza Viva). */
export const enragedBossHpMult = (w: World) => 1 + itemCount(w, 'living_ash') * n('living_ash', 'bossHp');
/** Recarga da habilidade antiga (mantida para useLegacyAbility). */
export const abilityCdMult = (_w: World) => 1;
/** Supercrítico: não há item que o dê nesta versão. */
export const superCritChance = (_w: World) => 0;

/** Efeitos periódicos (chamado a cada tick). */
export function updateItems(w: World, dt: number): void {
  const p = w.player;
  // Embalo: velocidade acima da base vira dano.
  const base = p.stats.get('moveSpeed');
  const fast = Math.max(0, Math.min(1, (p.speed2d / base - 1) / MOMENTUM.span));
  w.momentumBonus = fast * MOMENTUM.maxBonus;
  // Movimento contínuo (Lanterna Fantasma) e fuga (Bússola Partida)
  w.movingT = p.speed2d > base * 0.5 ? w.movingT + dt : 0;
  w.fleeing = false;
  if (p.speed2d > base * 0.5) {
    const t = w.nearestExcludingOne(p.x, p.z, 7, -1);
    if (t >= 0) {
      const dx = p.x - w.enemies.x[t];
      const dz = p.z - w.enemies.z[t];
      const l = Math.hypot(dx, dz) || 1;
      w.fleeing = (p.vx * dx + p.vz * dz) / (l * p.speed2d) > 0.5;
    }
  }
  w.frostShieldT -= dt;
  // Relógio Parado: o cronômetro não anda enquanto segura
  if (w.clockHoldT > 0) {
    w.clockHoldT -= dt;
    w.time -= dt;
  }
  // Geada Rastejante: chão gelado resfria quem está dentro, 1 acúmulo por segundo
  const f = w.frostField;
  if (f) {
    f.t -= dt;
    f.tick -= dt;
    if (f.tick <= 0) {
      f.tick = 1;
      const e = w.enemies;
      const q = w.queryEnemies(f.x, f.z, f.r + 3.5);
      for (let k = 0; k < q; k++) {
        const i = w.qbuf[k];
        if (e.s.alive[i] && Math.hypot(e.x[i] - f.x, e.z[i] - f.z) < f.r + e.radius[i]) chillEnemy(w, i);
      }
    }
    if (f.t <= 0) w.frostField = null;
  }

  // Boneca Amaldiçoada (relíquia da Duda): espinhos rosa teleguiados a partir do ombro
  if (w.relic === 'cursed_doll') {
    w.dollT -= dt;
    if (w.dollT <= 0) {
      w.dollT = 3;
      const t = w.nearestExcludingOne(p.x, p.z, 26, -1);
      if (t >= 0) {
        const b = Math.atan2(w.enemies.x[t] - p.x, w.enemies.z[t] - p.z);
        for (let k = -1; k <= 1; k++) {
          const a = b + k * 0.45;
          // slot 7 = habilidade/relíquia (estatística de dano)
          const pi = spawnProj(w, 0, PK_HOMING, p.x + 0.9, p.y + 2.1, p.z, Math.sin(a), Math.cos(a), 17, 9 * p.stats.get('damage'), 2.2, 0.45, 1, 7, 0xff4fa3, 0, 0.1, 1, t);
          if (pi >= 0) w.proj.art[pi] = VFX.THORN;
        }
        w.fx.sfx('blink');
      }
    }
  }
}
