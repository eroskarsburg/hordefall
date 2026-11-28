import type { EnemyCategory, EnemyDef } from './types';

export const CATEGORY_INFO: Record<EnemyCategory, { name: string; color: string; desc: string }> = {
  undead: { name: 'Mortos-Vivos', color: '#9ccc65', desc: 'Corpos que a terra devolveu.' },
  spirit: { name: 'Espectros', color: '#80d8ff', desc: 'Almas presas entre a vela e o túmulo.' },
  beast: { name: 'Bestas', color: '#ffb74d', desc: 'Fome com dentes.' },
  aberration: { name: 'Aberrações', color: '#f06292', desc: 'Carne que esqueceu a forma certa.' },
  occult: { name: 'Ocultistas', color: '#ce93d8', desc: 'Os que chamaram a noite.' },
  demon: { name: 'Demônios', color: '#ff7043', desc: 'Vieram pelo cheiro de enxofre.' },
  villain: { name: 'Vilões', color: '#ff1744', desc: 'Nomes sussurrados em velórios.' },
  boss: { name: 'Chefes', color: '#d500f9', desc: 'O fim da noite.' },
};

export const ENEMIES: EnemyDef[] = [
  // ---- Mortos-vivos ----
  { id: 'ghoul', name: 'Carniçal', category: 'undead', lore: 'Arrasta-se pela lama atrás de carne fresca. Sozinho é fraco; nunca está sozinho.',
    hp: 12, speed: 4.2, damage: 5, radius: 0.6, xp: 1, behavior: 'chase', shape: 'ghoul', color: 0x6f7d5c, glow: 0xd4ff3d, scale: 1, kbResist: 0 },
  { id: 'skeleton', name: 'Esqueleto Errante', category: 'undead', lore: 'Ossos leves, passos rápidos. Corre como se ainda tivesse para onde ir.',
    hp: 9, speed: 7.2, damage: 4, radius: 0.45, xp: 1, behavior: 'chase', shape: 'skeleton', color: 0xd9cfb4, glow: 0x5cf0ff, scale: 0.95, kbResist: 0 },
  { id: 'abomination', name: 'Abominação', category: 'undead', lore: 'Costurada com pedaços de doze homens. Os pontos nunca cicatrizam.',
    hp: 65, speed: 3, damage: 13, radius: 1.1, xp: 5, behavior: 'chase', shape: 'abomination', color: 0x9b6a62, glow: 0xffd23d, scale: 1.55, kbResist: 0.7 },
  { id: 'bone_archer', name: 'Arqueiro Ossudo', category: 'undead', lore: 'Mantém distância e dispara flechas de osso afiado.',
    hp: 16, speed: 3.6, damage: 8, radius: 0.55, xp: 2, behavior: 'ranged', shape: 'archer', color: 0xbfb59a, glow: 0xff3b3b, scale: 1, kbResist: 0.2 },
  { id: 'bloated', name: 'Cadáver Inchado', category: 'undead', lore: 'Cheio de gases da cova. Quando para de andar, corra.',
    hp: 16, speed: 5, damage: 26, radius: 0.6, xp: 2, behavior: 'bomber', shape: 'bloated', color: 0x8a9452, glow: 0xb6ff00, scale: 1.05, kbResist: 0.1 },

  // ---- Espectros ----
  { id: 'wraith', name: 'Alma Penada', category: 'spirit', lore: 'Flutua sobre lápides e atravessa qualquer obstáculo.',
    hp: 12, speed: 5, damage: 6, radius: 0.5, xp: 2, behavior: 'flyer', shape: 'wraith', color: 0xa9d8ff, glow: 0xe6fbff, scale: 1, kbResist: 0 },
  { id: 'shade', name: 'Sombra Rastejante', category: 'spirit', lore: 'Some na escuridão e reaparece ao seu lado.',
    hp: 22, speed: 5.4, damage: 9, radius: 0.55, xp: 3, behavior: 'blinker', shape: 'shade', color: 0x1d1528, glow: 0xff2a6d, scale: 1.1, kbResist: 0.3 },

  // ---- Bestas ----
  { id: 'rat', name: 'Rato da Peste', category: 'beast', lore: 'Vem em ondas. Cada mordida carrega a febre.',
    hp: 5, speed: 8, damage: 3, radius: 0.4, xp: 1, behavior: 'chase', shape: 'rat', color: 0x5d4b43, glow: 0xff3030, scale: 0.85, kbResist: 0 },
  { id: 'bat', name: 'Morcego Vampiro', category: 'beast', lore: 'Desce do campanário em nuvens famintas.',
    hp: 8, speed: 7.5, damage: 4, radius: 0.45, xp: 1, behavior: 'flyer', shape: 'bat', color: 0x3b2632, glow: 0xff2020, scale: 0.9, kbResist: 0 },
  { id: 'werewolf', name: 'Lobisomem', category: 'beast', lore: 'Para, rosna e então salta. Fuja para o lado, não para trás.',
    hp: 55, speed: 5, damage: 14, radius: 0.9, xp: 6, behavior: 'charger', shape: 'werewolf', color: 0x4d3c30, glow: 0xffcc00, scale: 1.35, kbResist: 0.5 },

  // ---- Aberrações ----
  { id: 'eye', name: 'Olho Profano', category: 'aberration', lore: 'Nunca pisca. Cospe bile ácida de longe.',
    hp: 20, speed: 3.6, damage: 8, radius: 0.6, xp: 2, behavior: 'ranged', shape: 'eye', color: 0x7a2f4a, glow: 0xffe14d, scale: 1, kbResist: 0.2 },
  { id: 'crawler', name: 'Massa Rastejante', category: 'aberration', lore: 'Ao morrer, se desfaz em larvas famintas.',
    hp: 30, speed: 3.8, damage: 8, radius: 0.85, xp: 3, behavior: 'splitter', shape: 'crawler', color: 0x8a3550, glow: 0xff8ab0, scale: 1.3, kbResist: 0.2, splitInto: 'larva' },
  { id: 'larva', name: 'Larva', category: 'aberration', lore: 'Pequena, pálida e rápida.',
    hp: 8, speed: 5.5, damage: 4, radius: 0.45, xp: 1, behavior: 'chase', shape: 'larva', color: 0xd9c7a0, glow: 0x111111, scale: 0.7, kbResist: 0 },
  { id: 'spider', name: 'Aranha Tecelã', category: 'aberration', lore: 'Oito olhos, oito patas e nenhuma pressa — até estar perto.',
    hp: 14, speed: 7, damage: 6, radius: 0.6, xp: 2, behavior: 'chase', shape: 'spider', color: 0x2a2830, glow: 0x9cff3a, scale: 1.05, kbResist: 0.1 },

  // ---- Ocultistas ----
  { id: 'cultist', name: 'Cultista Encapuzado', category: 'occult', lore: 'Reza em voz baixa, e a terra responde com mortos.',
    hp: 45, speed: 2.8, damage: 6, radius: 0.8, xp: 6, behavior: 'summoner', shape: 'cultist', color: 0x3d1222, glow: 0xff3355, scale: 1.25, kbResist: 0.5, summons: 'ghoul' },
  { id: 'mimic', name: 'Mímico', category: 'occult', lore: 'Parece um baú. Tem dentes de baú. Morde como baú nenhum.',
    hp: 140, speed: 6, damage: 14, radius: 0.9, xp: 12, behavior: 'chase', shape: 'mimic', color: 0x5a3a22, glow: 0xff2a2a, scale: 1.4, kbResist: 0.6 },

  // ---- Demônios ----
  { id: 'imp', name: 'Diabrete', category: 'demon', lore: 'Ri enquanto atira brasas. Fraco, mas irritante.',
    hp: 14, speed: 5.2, damage: 7, radius: 0.45, xp: 2, behavior: 'ranged', shape: 'imp', color: 0x8c1d12, glow: 0xffa000, scale: 0.9, kbResist: 0.1 },
  { id: 'hellhound', name: 'Cão Infernal', category: 'demon', lore: 'Investe em linha reta deixando um rastro de enxofre.',
    hp: 30, speed: 6, damage: 10, radius: 0.7, xp: 4, behavior: 'charger', shape: 'hound', color: 0x3b1a12, glow: 0xff6a00, scale: 1.1, kbResist: 0.3 },

  // ---- Chefes e vilões ----
  { id: 'gravedigger', name: 'O Coveiro Rubro', category: 'villain', lore: 'Cavou mil covas. Agora precisa de mais uma.',
    hp: 3000, speed: 3.6, damage: 20, radius: 2.2, xp: 120, behavior: 'miniboss', shape: 'gravedigger', color: 0x7a1f1f, glow: 0xff5252, scale: 3, kbResist: 0.95 },
  { id: 'butcher', name: 'O Carniceiro', category: 'villain', lore: 'Arrasta um cutelo do tamanho de uma porta. Investe sem aviso — quase.',
    hp: 1100, speed: 3.5, damage: 12, radius: 1.8, xp: 80, behavior: 'villain', shape: 'butcher', color: 0x9c6b5e, glow: 0xff1a1a, scale: 2.5, kbResist: 0.95 },
  { id: 'bride', name: 'A Noiva Pálida', category: 'villain', lore: 'Ainda espera o noivo. Grita, e o grito corta.',
    hp: 1600, speed: 4.2, damage: 11, radius: 1.4, xp: 80, behavior: 'villain', shape: 'bride', color: 0xe8e4f0, glow: 0x80d8ff, scale: 2.3, kbResist: 0.9 },
  { id: 'witch', name: 'A Bruxa do Pântano', category: 'villain', lore: 'Ferve venenos no caldeirão e chama os ratos pelo nome.',
    hp: 1800, speed: 3.4, damage: 12, radius: 1.4, xp: 80, behavior: 'villain', shape: 'witch', color: 0x3e5a2c, glow: 0x76ff03, scale: 2.4, kbResist: 0.9 },
  { id: 'reaper', name: 'O Ceifador', category: 'villain', lore: 'Não corre. Não precisa. Ele sempre chega.',
    hp: 9000, speed: 4.6, damage: 40, radius: 1.6, xp: 300, behavior: 'villain', shape: 'reaper', color: 0x141018, glow: 0xb388ff, scale: 2.8, kbResist: 1 },
  { id: 'devourer', name: 'O Devorador do Eclipse', category: 'boss', lore: 'A boca que engoliu a lua. Quando ela cair, a noite acaba.',
    hp: 12000, speed: 3.2, damage: 30, radius: 3.2, xp: 600, behavior: 'boss', shape: 'boss', color: 0x3a0f3f, glow: 0xff1744, scale: 4.5, kbResist: 1 },
];

export const ENEMY_INDEX: Record<string, number> = Object.fromEntries(ENEMIES.map((e, i) => [e.id, i]));
export const ENEMY_BY_ID: Record<string, EnemyDef> = Object.fromEntries(ENEMIES.map((e) => [e.id, e]));

export const isBossLike = (d: EnemyDef) => d.behavior === 'boss' || d.behavior === 'miniboss' || d.behavior === 'villain';

/** Vilões que podem guardar covis no mapa. */
export const LAIR_VILLAINS = ['butcher', 'bride', 'witch'] as const;
