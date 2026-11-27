import type { CharacterDef } from './types';

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'kael', name: 'Kael', title: 'Sentinela Arcano', color: 0x4fc3f7, weapon: 'arcane_bolt',
    desc: 'Equilibrado. Começa com a Seta Arcana.',
    passiveDesc: '+1% de dano por nível',
    mods: [], perLevel: [{ stat: 'damage', pct: 0.01 }], dashCooldown: 1.4,
    unlock: {},
  },
  {
    id: 'mira', name: 'Mira', title: 'Piromante', color: 0xff7043, weapon: 'ember_breath',
    desc: 'Frágil, mas incendeia multidões.',
    passiveDesc: '+15% de duração, +1% de área por nível',
    mods: [{ stat: 'duration', pct: 0.15 }, { stat: 'maxHp', flat: -10 }],
    perLevel: [{ stat: 'area', pct: 0.01 }], dashCooldown: 1.4,
    unlock: { cost: 120 },
  },
  {
    id: 'brann', name: 'Brann', title: 'Bastião', color: 0xa1887f, weapon: 'sun_halo',
    desc: 'Lento e resistente como pedra.',
    passiveDesc: '+40 de vida, +10 de armadura, +0,5 de armadura por nível',
    mods: [{ stat: 'maxHp', flat: 40 }, { stat: 'armor', flat: 10 }, { stat: 'moveSpeed', pct: -0.1 }],
    perLevel: [{ stat: 'armor', flat: 0.5 }], dashCooldown: 1.8,
    unlock: { achievement: 'survive_10', cost: 300 },
  },
  {
    id: 'lys', name: 'Lys', title: 'Corredora', color: 0x4dd0e1, weapon: 'ricochet_disc',
    desc: 'Rápida, com dash curto e críticos certeiros.',
    passiveDesc: '+15% de velocidade, dash mais rápido, +0,5% de crítico por nível',
    mods: [{ stat: 'moveSpeed', pct: 0.15 }, { stat: 'critChance', flat: 0.05 }],
    perLevel: [{ stat: 'critChance', flat: 0.005 }], dashCooldown: 0.85,
    unlock: { achievement: 'kills_1500', cost: 400 },
  },
];

export const CHARACTER_BY_ID: Record<string, CharacterDef> = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));
