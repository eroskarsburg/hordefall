import type { Modifier } from '../core/stats';

/**
 * ITENS (vêm de baús e do mercador). Empilham: cada cópia soma o efeito.
 * Raridade dos itens: 0 Comum, 1 Incomum, 2 Raro, 4 Lendário (3 = Épico não é usado por itens).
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
}

export const ITEMS: ItemDef[] = [
  // ============ ATRIBUTOS ============
  { id: 'sharp_bone', name: 'Osso Afiado', rarity: 0, trigger: 'passive', icon: 'damage', color: 0xd9cfb4, desc: '+8% de dano.', mods: [{ stat: 'damage', pct: 0.08 }] },
  { id: 'tallow_candle', name: 'Vela de Sebo', rarity: 0, trigger: 'passive', icon: 'area', color: 0xffcc80, desc: '+10% de área (inclui o raio do congelamento).', mods: [{ stat: 'area', pct: 0.1 }] },
  { id: 'holed_coin', name: 'Moeda Furada', rarity: 0, trigger: 'passive', icon: 'goldGain', color: 0xffc107, desc: '+12% de ouro.', mods: [{ stat: 'goldGain', pct: 0.12 }] },
  { id: 'digger_boots', name: 'Botas de Coveiro', rarity: 0, trigger: 'passive', icon: 'moveSpeed', color: 0x8d6e63, desc: '+6% de velocidade.', mods: [{ stat: 'moveSpeed', pct: 0.06 }] },
  { id: 'scapular', name: 'Escapulário', rarity: 0, trigger: 'passive', icon: 'maxHp', color: 0xff5252, desc: '+12 de vida máxima.', mods: [{ stat: 'maxHp', flat: 12 }] },
  { id: 'crow_feather', name: 'Pena de Corvo', rarity: 1, trigger: 'passive', icon: 'magnet', color: 0x546e7a, desc: '+15% de alcance de coleta.', mods: [{ stat: 'magnet', pct: 0.15 }] },
  { id: 'cracked_hourglass', name: 'Ampulheta Rachada', rarity: 2, trigger: 'passive', icon: 'duration', color: 0xffe082, desc: '+10% de velocidade de ataque e −10% na recarga do congelamento.', mods: [{ stat: 'attackSpeed', pct: 0.1 }], n: { freezeCdr: 0.1 } },
  { id: 'bone_crown', name: 'Coroa de Ossos', rarity: 2, trigger: 'passive', icon: 'solar_crown', color: 0xffd54f, desc: '+1 projétil em todas as armas.', mods: [{ stat: 'amount', flat: 1 }], max: 2 },
  // ============ GELO (status) ============
  { id: 'cracked_crystal', name: 'Cristal Rachado', rarity: 0, trigger: 'onHit', icon: 'frost', color: 0x81d4fa, desc: 'Acertos têm 6% de chance de resfriar o alvo.', n: { chance: 0.06 } },
  { id: 'cold_ember', name: 'Brasa Fria', rarity: 1, trigger: 'rule', icon: 'ember_heart', color: 0xff8a65, desc: 'Inimigos congelados recebem +25% de dano (choque térmico).', n: { pct: 0.25 } },
  { id: 'frost_shield', name: 'Escudo Gélido', rarity: 1, trigger: 'onHurt', icon: 'armor', color: 0x4fc3f7, desc: 'Ao sofrer dano, congela quem está a 3 m (recarga 4 s).', n: { r: 3, cd: 4 }, max: 2 },
  { id: 'swamp_lantern', name: 'Lanterna do Pântano', rarity: 1, trigger: 'passive', icon: 'eternal_prism', color: 0x80cbc4, desc: 'O congelamento dura +0,4 s.', n: { dur: 0.16 } },
  { id: 'ice_rosary', name: 'Rosário de Gelo', rarity: 2, trigger: 'onKill', icon: 'consecrate', color: 0xe1f5fe, desc: 'Cada estilhaço cura 1% da vida máxima.', n: { heal: 0.01 } },
  { id: 'creeping_frost', name: 'Geada Rastejante', rarity: 2, trigger: 'rule', icon: 'frost', color: 0xb3e5fc, desc: 'O congelamento deixa o chão gelado por 4 s, que resfria quem pisa (1 acúmulo/s).', n: { sec: 4, r: 9 }, max: 2 },
  { id: 'eternal_winter', name: 'Inverno Eterno', rarity: 4, trigger: 'rule', icon: 'frost', color: 0x90caf9, desc: 'Estilhaçar tem 25% de chance de congelar os vizinhos (respeita a imunidade).', n: { chance: 0.25, r: 3.5 }, max: 1 },
  { id: 'glacial_heart', name: 'Coração Glacial', rarity: 4, trigger: 'rule', icon: 'ember_heart', color: 0x4dd0e1, desc: 'O congelamento dispara sozinho quando a vida cai abaixo de 35%.', max: 1 },
  // ============ GATILHOS ============
  { id: 'death_bell', name: 'Sino de Defunto', rarity: 1, trigger: 'onKill', icon: 'consecrate', color: 0xb0bec5, desc: 'A cada 100 abates, uma onda de choque em volta.', n: { per: 100, dmg: 40, r: 9 } },
  { id: 'wolf_fang', name: 'Presa de Lobo', rarity: 1, trigger: 'rule', icon: 'critChance', color: 0xeceff1, desc: '+25% de dano contra alvos a menos de 5 m.', n: { pct: 0.25, r: 5 } },
  { id: 'glass_eye', name: 'Olho de Vidro', rarity: 2, trigger: 'rule', icon: 'chain_spark', color: 0x80deea, desc: '+20% de dano contra elites e chefes.', n: { pct: 0.2 } },
  { id: 'grave_shovel', name: 'Pá do Coveiro', rarity: 2, trigger: 'onKill', icon: 'damage', color: 0x8d6e63, desc: 'Matar uma elite tira 5 s da recarga do congelamento.', n: { sec: 5 } },
  { id: 'broken_compass', name: 'Bússola Partida', rarity: 2, trigger: 'rule', icon: 'moveSpeed', color: 0xc0a060, desc: '+30% de dano enquanto você foge da horda.', n: { pct: 0.3 } },
  { id: 'ghost_lantern', name: 'Lanterna Fantasma', rarity: 2, trigger: 'periodic', icon: 'eternal_prism', color: 0x80d8ff, desc: 'Após 3 s andando sem parar, +12% de dano (zera ao parar).', n: { sec: 3, pct: 0.12 } },
  { id: 'stopped_clock', name: 'Relógio Parado', rarity: 4, trigger: 'rule', icon: 'attackSpeed', color: 0xb0bec5, desc: 'Ao congelar, o cronômetro da rodada para por 2 s (no máx. 1× a cada 30 s).', n: { sec: 2, every: 30 }, max: 1 },
  // ============ RISCO ============
  { id: 'blood_vial', name: 'Frasco de Sangue', rarity: 1, trigger: 'passive', icon: 'lifesteal', color: 0xc62828, desc: '+25% de dano, −15% de vida máxima.', mods: [{ stat: 'damage', pct: 0.25 }, { stat: 'maxHp', pct: -0.15 }], max: 2 },
  { id: 'blood_pact', name: 'Pacto de Sangue', rarity: 2, trigger: 'rule', icon: 'silver_dagger', color: 0xd50000, desc: '+50% de dano; cada congelamento custa 5% da vida atual.', mods: [{ stat: 'damage', pct: 0.5 }], n: { cost: 0.05 }, max: 1 },
  { id: 'reaper_shackles', name: 'Grilhões do Ceifador', rarity: 2, trigger: 'rule', icon: 'soul_harvest', color: 0x9575cd, desc: 'Inimigos com +20% de vida e velocidade; você ganha +40% de XP.', mods: [{ stat: 'xpGain', pct: 0.4 }], n: { enemyHp: 0.2, enemySpeed: 0.2 }, max: 1 },
  { id: 'living_ash', name: 'Cinza Viva', rarity: 4, trigger: 'rule', icon: 'ember_breath', color: 0xff7043, desc: 'Na Noite Sem Fim a essência cresce o dobro, mas o chefe enfurecido ganha +100% de vida.', n: { night: 2, bossHp: 1 }, max: 1 },
  { id: 'eclipse_crown', name: 'Coroa do Eclipse', rarity: 4, trigger: 'rule', icon: 'essence', color: 0xffab00, desc: 'XP em dobro; o piloto automático nunca chega a menos de 6 m dos inimigos.', mods: [{ stat: 'xpGain', pct: 1 }], n: { safety: 6 }, max: 1 },
];

/** Itens liberados desde o início; os outros saem de tarefas (content/tasks.ts). */
export const STARTER_ITEMS = [
  'sharp_bone', 'tallow_candle', 'holed_coin', 'digger_boots', 'scapular', 'crow_feather',
  'cracked_crystal', 'death_bell', 'wolf_fang', 'blood_vial', 'glass_eye', 'cracked_hourglass',
];

// cada item tem o próprio desenho em iconPaths (mesmo id)
for (const it of ITEMS) it.icon = it.id;

export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const ITEM_INDEX: Record<string, number> = Object.fromEntries(ITEMS.map((i, k) => [i.id, k]));

/** Itens de gelo (o Altar da Geada oferece só estes). */
export const ICE_ITEMS = ['cracked_crystal', 'cold_ember', 'frost_shield', 'swamp_lantern', 'ice_rosary', 'creeping_frost', 'eternal_winter', 'glacial_heart'];
