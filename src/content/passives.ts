import type { PassiveDef } from './types';

const P = (id: PassiveDef['id'], name: string, icon: string, desc: string, perLevel: PassiveDef['perLevel']): PassiveDef => ({
  id, name, icon, desc, perLevel, maxLevel: 5,
});

/** Tomo maldito (ícone próprio, 3 níveis). */
const C = (id: string, name: string, desc: string, perLevel: PassiveDef['perLevel']): PassiveDef => ({
  id, name, icon: id, desc, perLevel, maxLevel: 3, cursed: true,
});

/** Tomos passivos. O id coincide com o stat principal (usado pelas evoluções). */
export const PASSIVES: PassiveDef[] = [
  P('damage', 'Tomo da Força', '⚔', '+10% de dano', [{ stat: 'damage', pct: 0.1 }]),
  P('attackSpeed', 'Tomo da Celeridade', '⏱', '+8% de velocidade de ataque', [{ stat: 'attackSpeed', pct: 0.08 }]),
  P('area', 'Tomo da Amplitude', '◯', '+10% de área', [{ stat: 'area', pct: 0.1 }]),
  P('amount', 'Tomo da Multiplicação', '⁂', '+0,5 projétil', [{ stat: 'amount', flat: 0.5 }]),
  P('moveSpeed', 'Tomo do Vento', '➶', '+7% de velocidade', [{ stat: 'moveSpeed', pct: 0.07 }]),
  P('maxHp', 'Tomo da Vitalidade', '♥', '+20 de vida máxima', [{ stat: 'maxHp', flat: 20 }]),
  P('regen', 'Tomo da Renovação', '✚', '+0,6 de vida/s', [{ stat: 'regen', flat: 0.6 }]),
  P('armor', 'Tomo da Couraça', '⛨', '+6 de armadura', [{ stat: 'armor', flat: 6 }]),
  P('magnet', 'Tomo do Ímã', '⊕', '+25% de raio de coleta', [{ stat: 'magnet', pct: 0.25 }]),
  P('luck', 'Tomo da Sorte', '☘', '+10% de sorte', [{ stat: 'luck', flat: 0.1 }]),
  P('xpGain', 'Tomo da Sabedoria', '✎', '+10% de XP', [{ stat: 'xpGain', pct: 0.1 }]),
  P('critChance', 'Tomo da Precisão', '◈', '+6% de chance de crítico', [{ stat: 'critChance', flat: 0.06 }]),
  P('critDamage', 'Tomo da Brutalidade', '✖', '+20% de dano crítico', [{ stat: 'critDamage', flat: 0.2 }]),
  P('lifesteal', 'Tomo da Sede', '♆', '+3% de chance de roubar vida', [{ stat: 'lifesteal', flat: 0.03 }]),
  P('duration', 'Tomo da Persistência', '⌛', '+10% de duração', [{ stat: 'duration', pct: 0.1 }]),
  P('projSpeed', 'Tomo do Ímpeto', '➹', '+10% de velocidade de projétil', [{ stat: 'projSpeed', pct: 0.1 }]),
  P('knockback', 'Tomo do Impacto', '⇶', '+20% de empurrão', [{ stat: 'knockback', pct: 0.2 }]),
  P('goldGain', 'Tomo da Ganância', '🪙', '+15% de ouro', [{ stat: 'goldGain', pct: 0.15 }]),

  // ---- Tomos malditos: ganho forte com custo (máx. 3 níveis) ----
  C('fury', 'Tomo da Fúria', '+22% de dano, −10% de vida máxima', [{ stat: 'damage', pct: 0.22 }, { stat: 'maxHp', pct: -0.1 }]),
  C('frenzy', 'Tomo do Frenesi', '+18% de vel. de ataque, −6 de armadura', [{ stat: 'attackSpeed', pct: 0.18 }, { stat: 'armor', flat: -6 }]),
  C('gluttony', 'Tomo da Gula', '+25% de XP e ouro, −8% de velocidade', [{ stat: 'xpGain', pct: 0.25 }, { stat: 'goldGain', pct: 0.25 }, { stat: 'moveSpeed', pct: -0.08 }]),
  C('sacrifice', 'Tomo do Sacrifício', '+1 projétil, −12% de dano', [{ stat: 'amount', flat: 1 }, { stat: 'damage', pct: -0.12 }]),
  C('glass', 'Tomo de Vidro', '+12% de crítico e +30% de dano crítico, −15% de vida máxima', [{ stat: 'critChance', flat: 0.12 }, { stat: 'critDamage', flat: 0.3 }, { stat: 'maxHp', pct: -0.15 }]),
];

export const PASSIVE_BY_ID: Record<string, PassiveDef> = Object.fromEntries(PASSIVES.map((p) => [p.id, p]));
