import type { WeaponDef, WeaponStats } from './types';

const S = (s: Partial<WeaponStats>): WeaponStats => ({
  damage: 10, cooldown: 1, amount: 1, area: 1, duration: 1, speed: 20,
  pierce: 0, knockback: 2, crit: 0, burn: 0, slow: 0, ...s,
});

export const WEAPONS: WeaponDef[] = [
  {
    id: 'arcane_bolt', name: 'Seta Arcana', icon: '✦', kind: 'bolt', color: 0x7fd4ff, maxLevel: 5,
    desc: 'Dispara setas teleguiadas nos inimigos mais próximos.',
    base: S({ damage: 13, cooldown: 0.7, amount: 1, duration: 1.6, speed: 26, pierce: 1, knockback: 2 }),
    perLevel: { damage: 4, amount: 0.5, cooldown: -0.06, pierce: 0.34 },
    evolution: { into: 'arcane_storm', requires: 'amount' },
  },
  {
    id: 'orbit_blades', name: 'Lâminas Orbitais', icon: '⟳', kind: 'orbit', color: 0xd0d8e8, maxLevel: 5,
    desc: 'Lâminas giram ao seu redor cortando quem chegar perto.',
    base: S({ damage: 12, amount: 2, speed: 2.8, knockback: 4 }),
    perLevel: { damage: 3, amount: 0.5, area: 0.1, speed: 0.25 },
    evolution: { into: 'steel_cyclone', requires: 'area' },
  },
  {
    id: 'sun_halo', name: 'Halo Ardente', icon: '☀', kind: 'aura', color: 0xffb347, maxLevel: 5,
    desc: 'Um anel de calor fere continuamente os inimigos próximos.',
    base: S({ damage: 10, cooldown: 0.5, amount: 0, area: 1.3, knockback: 0.5 }),
    perLevel: { damage: 2.5, area: 0.12, cooldown: -0.03 },
    evolution: { into: 'solar_crown', requires: 'regen' },
  },
  {
    id: 'chain_spark', name: 'Faísca em Cadeia', icon: 'ϟ', kind: 'chain', color: 0xfff176, maxLevel: 5,
    desc: 'Um raio salta de inimigo em inimigo.',
    base: S({ damage: 16, cooldown: 1.6, amount: 1, pierce: 3, knockback: 1 }),
    perLevel: { damage: 5, pierce: 1, cooldown: -0.08, amount: 0.34 },
    evolution: { into: 'wrath_of_sky', requires: 'critChance' },
  },
  {
    id: 'acid_pool', name: 'Poça Corrosiva', icon: '☣', kind: 'pool', color: 0x9ccc65, maxLevel: 5,
    desc: 'Cria poças ácidas sob os inimigos que causam dano e lentidão.',
    base: S({ damage: 5, cooldown: 3, amount: 1, duration: 1, slow: 0.35, knockback: 0 }),
    perLevel: { damage: 2, amount: 0.5, area: 0.12, duration: 0.1 },
  },
  {
    id: 'ricochet_disc', name: 'Disco Ricochete', icon: '◎', kind: 'boomerang', color: 0x4dd0e1, maxLevel: 5,
    desc: 'Arremessa discos que vão e voltam atravessando tudo.',
    base: S({ damage: 16, cooldown: 1.4, amount: 1, speed: 20, knockback: 3 }),
    perLevel: { damage: 4, amount: 0.5, speed: 1.5, cooldown: -0.08 },
  },
  {
    id: 'ember_breath', name: 'Sopro Ígneo', icon: '♨', kind: 'cone', color: 0xff7043, maxLevel: 5,
    desc: 'Cone de fogo à frente que deixa os inimigos queimando.',
    base: S({ damage: 14, cooldown: 1.1, amount: 1, burn: 5, knockback: 1 }),
    perLevel: { damage: 3, burn: 2, area: 0.1, cooldown: -0.08 },
  },
  {
    id: 'blast_seed', name: 'Semente Explosiva', icon: '✹', kind: 'mine', color: 0xff5252, maxLevel: 5,
    desc: 'Planta minas pelo caminho que explodem ao contato.',
    base: S({ damage: 30, cooldown: 2.2, amount: 1, knockback: 8 }),
    perLevel: { damage: 10, amount: 0.5, area: 0.12 },
  },
  {
    id: 'shard_rain', name: 'Chuva de Estilhaços', icon: '☄', kind: 'rain', color: 0xb39ddb, maxLevel: 5,
    desc: 'Estilhaços caem do céu sobre os inimigos.',
    base: S({ damage: 22, cooldown: 2, amount: 2, knockback: 3 }),
    perLevel: { damage: 6, amount: 0.7, cooldown: -0.1, area: 0.08 },
  },
  {
    id: 'prism_beam', name: 'Feixe Giratório', icon: '✧', kind: 'laser', color: 0xf48fb1, maxLevel: 5,
    desc: 'Feixes de luz giram ao seu redor por alguns segundos.',
    base: S({ damage: 7, cooldown: 3, amount: 1, duration: 1, speed: 1.6, knockback: 0.5 }),
    perLevel: { damage: 2.5, amount: 0.5, area: 0.1, duration: 0.15 },
    evolution: { into: 'eternal_prism', requires: 'duration' },
  },

  // ---- Evoluções ----
  {
    id: 'arcane_storm', name: 'Tempestade Arcana', icon: '✶', kind: 'bolt', color: 0x40c4ff, maxLevel: 5, evolved: true,
    desc: 'Enxame de setas perfurantes.',
    base: S({ damage: 22, cooldown: 0.55, amount: 3, duration: 1.8, speed: 32, pierce: 3, knockback: 3 }),
    perLevel: {},
  },
  {
    id: 'steel_cyclone', name: 'Ciclone de Aço', icon: '✺', kind: 'orbit', color: 0xffffff, maxLevel: 5, evolved: true,
    desc: 'Um furacão de lâminas em órbita dupla.',
    base: S({ damage: 18, amount: 5, area: 1.5, speed: 4, knockback: 6 }),
    perLevel: {},
  },
  {
    id: 'solar_crown', name: 'Coroa Solar', icon: '☼', kind: 'aura', color: 0xffd54f, maxLevel: 5, evolved: true,
    desc: 'Aura colossal que incendeia tudo.',
    base: S({ damage: 14, cooldown: 0.35, amount: 0, area: 1.6, burn: 8, knockback: 1 }),
    perLevel: {},
  },
  {
    id: 'wrath_of_sky', name: 'Ira Celeste', icon: '⚡', kind: 'chain', color: 0xffff8d, maxLevel: 5, evolved: true,
    desc: 'Raios em cadeia que nunca param.',
    base: S({ damage: 30, cooldown: 1.0, amount: 3, pierce: 8, knockback: 2, crit: 0.1 }),
    perLevel: {},
  },
  {
    id: 'eternal_prism', name: 'Prisma Eterno', icon: '❂', kind: 'laser', color: 0xff80ab, maxLevel: 5, evolved: true,
    desc: 'Feixes que quase não se apagam.',
    base: S({ damage: 14, cooldown: 0.5, amount: 3, area: 1.4, duration: 3, speed: 2, knockback: 1 }),
    perLevel: {},
  },
];

export const WEAPON_BY_ID: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

export const BASE_WEAPONS = WEAPONS.filter((w) => !w.evolved);

export const WEAPON_STAT_LABELS: Record<keyof WeaponStats, string> = {
  damage: 'dano', cooldown: 'recarga', amount: 'quantidade', area: 'área', duration: 'duração',
  speed: 'velocidade', pierce: 'perfuração', knockback: 'empurrão', crit: 'crítico', burn: 'queimadura', slow: 'lentidão',
};
