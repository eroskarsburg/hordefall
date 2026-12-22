import type { Modifier } from '../core/stats';

/**
 * ITENS (vêm de baús e do mercador). Empilham: cada cópia soma o efeito.
 * Raridade 0..4 = Comum, Incomum, Raro, Épico, Lendário.
 * Gatilhos implementados em `game/items.ts`; os números ficam aqui.
 */
export type ItemTrigger = 'passive' | 'onHit' | 'onKill' | 'onJump' | 'onCrit' | 'onHurt' | 'periodic' | 'rule';

export interface ItemDef {
  id: string;
  name: string;
  rarity: 0 | 1 | 2 | 3 | 4;
  trigger: ItemTrigger;
  desc: string;
  /** Ícone (chave de iconPaths/glifos). */
  icon: string;
  color: number;
  /** Modificadores passivos por cópia. */
  mods?: Modifier[];
  /** Números do efeito (por cópia, quando fizer sentido). */
  n?: Record<string, number>;
  /** Máximo de cópias. */
  max?: number;
  /** Só no modo Megabonk da versão Godot (a versão web e o modo clássico não oferecem). */
  bonk?: boolean;
}

export const ITEMS: ItemDef[] = [
  // ---------------- Comum ----------------
  { id: 'sharp_bone', name: 'Osso Afiado', rarity: 0, trigger: 'passive', icon: 'damage', color: 0xd9cfb4, desc: '+8% de dano.', mods: [{ stat: 'damage', pct: 0.08 }] },
  { id: 'tallow_candle', name: 'Vela de Sebo', rarity: 0, trigger: 'passive', icon: 'regen', color: 0xffcc80, desc: '+0,5 de vida/s.', mods: [{ stat: 'regen', flat: 0.5 }] },
  { id: 'holed_coin', name: 'Moeda Furada', rarity: 0, trigger: 'passive', icon: 'goldGain', color: 0xffc107, desc: '+15% de ouro.', mods: [{ stat: 'goldGain', pct: 0.15 }] },
  { id: 'digger_boots', name: 'Botas de Coveiro', rarity: 0, trigger: 'passive', icon: 'moveSpeed', color: 0x8d6e63, desc: '+6% de velocidade.', mods: [{ stat: 'moveSpeed', pct: 0.06 }] },
  { id: 'scapular', name: 'Escapulário', rarity: 0, trigger: 'passive', icon: 'maxHp', color: 0xff5252, desc: '+12 de vida máxima.', mods: [{ stat: 'maxHp', flat: 12 }] },
  // ---------------- Incomum ----------------
  { id: 'rusty_nail', name: 'Prego Enferrujado', rarity: 1, trigger: 'onHit', icon: 'critDamage', color: 0xa1887f, desc: '10% de chance ao acertar de causar sangramento (queima 6×dano/s).', n: { chance: 0.1, dps: 6 } },
  { id: 'death_bell', name: 'Sino de Defunto', rarity: 1, trigger: 'onKill', icon: 'consecrate', color: 0xb0bec5, desc: '8% de chance de um inimigo explodir ao morrer.', n: { chance: 0.08, dmg: 14, r: 3.2 } },
  { id: 'crow_feather', name: 'Pena de Corvo', rarity: 1, trigger: 'onJump', icon: 'arcane_storm', color: 0x546e7a, desc: 'Ao pular, dispara 3 penas cortantes.', n: { count: 3, dmg: 10 } },
  { id: 'blood_vial', name: 'Frasco de Sangue', rarity: 1, trigger: 'onKill', icon: 'lifesteal', color: 0xc62828, desc: 'Matar um elite cura 15% da vida.', n: { heal: 0.15 } },
  { id: 'wolf_fang', name: 'Presa de Lobo', rarity: 1, trigger: 'passive', icon: 'critChance', color: 0xeceff1, desc: '+5% de chance de crítico.', mods: [{ stat: 'critChance', flat: 0.05 }] },
  // ---------------- Raro ----------------
  { id: 'glass_eye', name: 'Olho de Vidro', rarity: 2, trigger: 'onCrit', icon: 'chain_spark', color: 0x80deea, desc: 'Críticos soltam um raio num inimigo próximo (40% do dano).', n: { frac: 0.4, range: 9 }, max: 2 },
  { id: 'ghost_lantern', name: 'Lanterna Fantasma', rarity: 2, trigger: 'periodic', icon: 'eternal_prism', color: 0x80d8ff, desc: 'A cada 3s, dispara uma alma teleguiada.', n: { every: 3, dmg: 24 } },
  { id: 'black_rose', name: 'Rosa Negra', rarity: 2, trigger: 'onHurt', icon: 'whispering_skull', color: 0x880e4f, desc: 'Ao sofrer dano, solta 8 espinhos ao redor.', n: { count: 8, dmg: 16 } },
  { id: 'cracked_hourglass', name: 'Ampulheta Rachada', rarity: 2, trigger: 'passive', icon: 'duration', color: 0xffe082, desc: '+10% de vel. de ataque e habilidade recarrega 12% mais rápido.', mods: [{ stat: 'attackSpeed', pct: 0.1 }], n: { abilityCdr: 0.12 } },
  { id: 'grave_dirt', name: 'Terra de Cova', rarity: 2, trigger: 'passive', icon: 'armor', color: 0x6d4c41, desc: '+8 de armadura e +10 de vida máxima.', mods: [{ stat: 'armor', flat: 8 }, { stat: 'maxHp', flat: 10 }] },
  // ---------------- Épico ----------------
  { id: 'beating_heart', name: 'Coração Pulsante', rarity: 3, trigger: 'onKill', icon: 'ember_heart', color: 0xff1744, desc: 'A cada 25 abates, +1 de vida máxima (até +120).', n: { per: 25, cap: 120 } },
  { id: 'bone_crown', name: 'Coroa de Ossos', rarity: 3, trigger: 'passive', icon: 'solar_crown', color: 0xffd54f, desc: 'Elites, vilões e chefes causam 25% menos dano e recebem 25% mais.', n: { pct: 0.25 }, max: 2 },
  { id: 'reaper_shackles', name: 'Grilhões do Ceifador', rarity: 3, trigger: 'onHit', icon: 'soul_harvest', color: 0x9575cd, desc: 'Inimigos lentos ou queimando recebem +30% de dano.', n: { pct: 0.3 }, max: 2 },
  { id: 'hell_momentum', name: 'Embalo Infernal', rarity: 3, trigger: 'passive', icon: 'ember_breath', color: 0xff6d00, desc: 'Correndo rápido: +35% de dano e um rastro de fogo.', n: { dmg: 0.35, trail: 8 }, max: 2 },
  // ---------------- Lendário ----------------
  { id: 'blood_pact', name: 'Pacto de Sangue', rarity: 4, trigger: 'rule', icon: 'silver_dagger', color: 0xd50000, desc: 'Críticos curam 1% da vida. −30% de vida máxima.', mods: [{ stat: 'maxHp', pct: -0.3 }, { stat: 'critChance', flat: 0.08 }], n: { heal: 0.01 }, max: 1 },
  { id: 'stopped_clock', name: 'Relógio Parado', rarity: 4, trigger: 'periodic', icon: 'attackSpeed', color: 0xb0bec5, desc: 'A cada 18s, congela todos os inimigos próximos por 2,5s.', n: { every: 18, dur: 2.5, r: 30 }, max: 1 },
  { id: 'abyss_eye', name: 'Olho do Abismo', rarity: 4, trigger: 'rule', icon: 'void_rune', color: 0x7c4dff, desc: 'Críticos podem critar de novo (30%): supercrítico de dano dobrado.', n: { chance: 0.3 }, max: 1 },
  { id: 'eclipse_crown', name: 'Coroa do Eclipse', rarity: 4, trigger: 'rule', icon: 'essence', color: 0xffab00, desc: 'XP em dobro, mas os inimigos ficam 20% mais rápidos.', mods: [{ stat: 'xpGain', pct: 1 }], n: { enemySpeed: 0.2 }, max: 1 },
  { id: 'necro_tome', name: 'Livro dos Mortos', rarity: 4, trigger: 'onKill', icon: 'cracked_grimoire', color: 0x4caf50, desc: '12% dos inimigos mortos voltam como almas aliadas que caçam a horda.', n: { chance: 0.12, dmg: 30, life: 6 }, max: 1 },
];

// ---------------- Modo Megabonk (Godot): itens ligados a baús, santuários e pulo ----------------
ITEMS.push(
  { id: 'grave_key', name: 'Chave do Coveiro', rarity: 1, trigger: 'rule', icon: 'grave_key', color: 0xc9a227, desc: '10% de chance de abrir um baú de graça.', n: { pct: 0.1 }, bonk: true },
  { id: 'rusty_pliers', name: 'Torquês Enferrujada', rarity: 0, trigger: 'rule', icon: 'rusty_pliers', color: 0x90a4ae, desc: 'Santuários de carga carregam 10% mais rápido e dão bênçãos com +7,5% de sorte.', n: { speed: 0.1, luck: 0.075 }, bonk: true },
  { id: 'grave_beacon', name: 'Lanterna-Farol', rarity: 2, trigger: 'rule', icon: 'grave_beacon', color: 0x69f0ae, desc: 'Santuário de carga completado vira zona de cura (3% da vida/s). +2 santuários de carga nas próximas fases.', n: { heal: 0.03, shrines: 2 }, bonk: true },
  { id: 'owl_quills', name: 'Penas de Coruja', rarity: 0, trigger: 'rule', icon: 'owl_quills', color: 0x8d6e63, desc: '+12% de altura do pulo.', n: { pct: 0.12 }, bonk: true },
  { id: 'hanged_scarf', name: 'Cachecol do Enforcado', rarity: 1, trigger: 'rule', icon: 'hanged_scarf', color: 0xb71c1c, desc: '+25% de dano enquanto estiver no ar.', n: { pct: 0.25 }, bonk: true },
  { id: 'bat_wings', name: 'Asas de Morcego', rarity: 3, trigger: 'rule', icon: 'bat_wings', color: 0x7e57c2, desc: '+1 pulo extra no ar.', n: { jumps: 1 }, max: 2, bonk: true },
);

// cada item tem o próprio desenho em iconPaths (mesmo id)
for (const it of ITEMS) it.icon = it.id;

export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const ITEM_INDEX: Record<string, number> = Object.fromEntries(ITEMS.map((i, k) => [i.id, k]));
