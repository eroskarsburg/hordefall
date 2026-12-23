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
    base: S({ damage: 17, amount: 2, speed: 3.1, knockback: 3 }),
    perLevel: { damage: 5, amount: 0.5, area: 0.12, speed: 0.3 },
    evolution: { into: 'steel_cyclone', requires: 'area' },
  },
  {
    id: 'sun_halo', name: 'Halo Ardente', icon: '☀', kind: 'aura', color: 0xffb347, maxLevel: 5,
    desc: 'Um anel de calor fere continuamente os inimigos próximos.',
    base: S({ damage: 10, cooldown: 0.5, amount: 0, area: 1.3, knockback: 0.5 }),
    perLevel: { damage: 2, area: 0.1, cooldown: -0.03 },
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
    base: S({ damage: 3.6, cooldown: 3.4, amount: 1, duration: 0.8, slow: 0.35, knockback: 0 }),
    perLevel: { damage: 1.4, amount: 0.5, area: 0.1, duration: 0.08 },
    evolution: { into: 'soul_swamp', requires: 'magnet' },
  },
  {
    id: 'ricochet_disc', name: 'Disco Ricochete', icon: '◎', kind: 'boomerang', color: 0x4dd0e1, maxLevel: 5,
    desc: 'Arremessa discos que vão e voltam atravessando tudo.',
    base: S({ damage: 19, cooldown: 1.3, amount: 1, speed: 21, knockback: 3 }),
    perLevel: { damage: 6, amount: 0.5, speed: 1.5, cooldown: -0.08 },
    evolution: { into: 'reaper_moon', requires: 'projSpeed' },
  },
  {
    id: 'ember_breath', name: 'Sopro Ígneo', icon: '♨', kind: 'cone', color: 0xff7043, maxLevel: 5,
    desc: 'Cone de fogo à frente que deixa os inimigos queimando.',
    base: S({ damage: 14, cooldown: 1.1, amount: 1, burn: 5, knockback: 1 }),
    perLevel: { damage: 3.5, burn: 2, area: 0.1, cooldown: -0.08 },
    evolution: { into: 'living_inferno', requires: 'damage' },
  },
  {
    id: 'blast_seed', name: 'Semente Explosiva', icon: '✹', kind: 'mine', color: 0xff5252, maxLevel: 5,
    desc: 'Planta minas pelo caminho que explodem ao contato.',
    base: S({ damage: 42, cooldown: 1.6, amount: 1, knockback: 8 }),
    perLevel: { damage: 14, amount: 0.5, area: 0.12, cooldown: -0.08 },
    evolution: { into: 'corpse_garden', requires: 'knockback' },
  },
  {
    id: 'shard_rain', name: 'Chuva de Estilhaços', icon: '☄', kind: 'rain', color: 0xb39ddb, maxLevel: 5,
    desc: 'Estilhaços caem do céu sobre os inimigos.',
    base: S({ damage: 22, cooldown: 2, amount: 2, knockback: 3 }),
    perLevel: { damage: 6, amount: 0.7, cooldown: -0.1, area: 0.08 },
    evolution: { into: 'blade_sky', requires: 'attackSpeed' },
  },
  {
    id: 'prism_beam', name: 'Feixe Giratório', icon: '✧', kind: 'laser', color: 0xf48fb1, maxLevel: 5,
    desc: 'Feixes de luz giram ao seu redor por alguns segundos.',
    base: S({ damage: 9, cooldown: 3, amount: 1, duration: 1, speed: 1.6, knockback: 0.5 }),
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
    base: S({ damage: 30, amount: 5, area: 1.25, speed: 4, knockback: 5 }),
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
  {
    id: 'soul_swamp', name: 'Pântano de Almas', icon: '☣', kind: 'pool', color: 0x76ff03, maxLevel: 5, evolved: true,
    desc: 'Poças maiores que prendem e devoram a horda.',
    base: S({ damage: 6.5, cooldown: 2.8, amount: 2, area: 1.3, duration: 1.0, slow: 0.6, knockback: 0 }),
    perLevel: {},
  },
  {
    id: 'reaper_moon', name: 'Lua Ceifadora', icon: '◎', kind: 'boomerang', color: 0xe1f5fe, maxLevel: 5, evolved: true,
    desc: 'Quatro luas afiadas que voltam cortando tudo.',
    base: S({ damage: 34, cooldown: 1.0, amount: 3, area: 1.3, speed: 26, knockback: 4 }),
    perLevel: {},
  },
  {
    id: 'living_inferno', name: 'Inferno Vivo', icon: '♨', kind: 'cone', color: 0xff3d00, maxLevel: 5, evolved: true,
    desc: 'Dois cones de fogo que queimam até os ossos.',
    base: S({ damage: 26, cooldown: 0.8, amount: 2, area: 1.4, burn: 16, knockback: 1 }),
    perLevel: {},
  },
  {
    id: 'corpse_garden', name: 'Jardim de Cadáveres', icon: '✹', kind: 'mine', color: 0xff1744, maxLevel: 5, evolved: true,
    desc: 'Planta minas em trio que explodem em cadeia.',
    base: S({ damage: 75, cooldown: 1.1, amount: 3, area: 1.4, knockback: 10 }),
    perLevel: {},
  },
  {
    id: 'blade_sky', name: 'Céu de Lâminas', icon: '☄', kind: 'rain', color: 0xd1c4e9, maxLevel: 5, evolved: true,
    desc: 'Uma tempestade de lâminas desaba sobre a horda.',
    base: S({ damage: 32, cooldown: 1.2, amount: 6, area: 1.2, knockback: 3 }),
    perLevel: {},
  },
  // ---- Armas de assinatura (só do herói; ver `hero`) ----
  {
    id: 'stop_sign', name: 'Placa de Pare', icon: '⛔', kind: 'swing', color: 0xe53935, maxLevel: 5, hero: 'capivarao',
    desc: 'Uma pancada larga com a placa arrancada da esquina. Empurra a horda para longe.',
    base: S({ damage: 36, cooldown: 1.1, amount: 1, knockback: 6 }),
    perLevel: { damage: 11, area: 0.08, cooldown: -0.06, knockback: 1 },
    evolution: { into: 'four_way_stop', requires: 'area' },
  },
  {
    id: 'french_bread', name: 'Pão Francês', icon: '🥖', kind: 'bread', color: 0xffb74d, maxLevel: 5, hero: 'pombo',
    desc: 'Arremessa um pão que atravessa a fila e volta para a mochila.',
    base: S({ damage: 16, cooldown: 0.95, amount: 1, speed: 23, knockback: 2 }),
    perLevel: { damage: 5, amount: 0.5, speed: 1.5, cooldown: -0.06 },
    evolution: { into: 'baguette_storm', requires: 'projSpeed' },
  },
  {
    id: 'dream_bubble', name: 'Bolha de Sonho', icon: '💭', kind: 'bubble', color: 0x80deea, maxLevel: 5, hero: 'mumia',
    desc: 'Solta uma bolha que estoura num sonho qualquer: explosão, sono, ovelha ou raio.',
    base: S({ damage: 18, cooldown: 1.2, amount: 1, duration: 2.6, speed: 11, knockback: 2 }),
    perLevel: { damage: 6, amount: 0.5, area: 0.1, cooldown: -0.07 },
    evolution: { into: 'lucid_nightmare', requires: 'luck' },
  },
  {
    id: 'golden_kick', name: 'Bola de Capotão', icon: '⚽', kind: 'kick', color: 0xe3f2fd, maxLevel: 5, hero: 'renato',
    desc: 'Um chute que ricocheteia de morto em morto.',
    base: S({ damage: 22, cooldown: 1.15, amount: 1, duration: 1.6, speed: 27, pierce: 2, knockback: 5 }),
    perLevel: { damage: 7, pierce: 1, amount: 0.34, cooldown: -0.07 },
    evolution: { into: 'cup_final', requires: 'critChance' },
  },
  {
    id: 'four_way_stop', name: 'Parada Geral', icon: '⛔', kind: 'swing', color: 0xff5252, maxLevel: 5, evolved: true, hero: 'capivarao',
    desc: 'A placa gira para todos os lados. Ninguém passa.',
    base: S({ damage: 88, cooldown: 0.9, amount: 2, area: 1.35, knockback: 9 }),
    perLevel: {},
  },
  {
    id: 'baguette_storm', name: 'Fornada das Seis', icon: '🥖', kind: 'bread', color: 0xffca28, maxLevel: 5, evolved: true, hero: 'pombo',
    desc: 'Quatro pães quentinhos por arremesso.',
    base: S({ damage: 31, cooldown: 0.75, amount: 4, area: 1.25, speed: 29, knockback: 3 }),
    perLevel: {},
  },
  {
    id: 'lucid_nightmare', name: 'Pesadelo Lúcido', icon: '💭', kind: 'bubble', color: 0xb388ff, maxLevel: 5, evolved: true, hero: 'mumia',
    desc: 'Bolhas maiores, e cada uma estoura em dois sonhos ao mesmo tempo.',
    base: S({ damage: 22, cooldown: 0.95, amount: 2, area: 1.35, duration: 3, speed: 13, knockback: 3 }),
    perLevel: {},
  },
  {
    id: 'cup_final', name: 'Final de Campeonato', icon: '⚽', kind: 'kick', color: 0xffd54f, maxLevel: 5, evolved: true, hero: 'renato',
    desc: 'Duas bolas em brasa que não param de quicar.',
    base: S({ damage: 34, cooldown: 0.9, amount: 2, area: 1.3, duration: 2.2, speed: 33, pierce: 5, knockback: 6, crit: 0.1 }),
    perLevel: {},
  },
];

export const WEAPON_BY_ID: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

export const BASE_WEAPONS = WEAPONS.filter((w) => !w.evolved && !w.hero);

export const WEAPON_STAT_LABELS: Record<keyof WeaponStats, string> = {
  damage: 'dano', cooldown: 'recarga', amount: 'quantidade', area: 'área', duration: 'duração',
  speed: 'velocidade', pierce: 'perfuração', knockback: 'empurrão', crit: 'crítico', burn: 'queimadura', slow: 'lentidão',
};
