import type { EnemyCategory, EnemyDef } from './types';

export const CATEGORY_INFO: Record<EnemyCategory, { name: string; color: string; desc: string }> = {
  undead: { name: 'Mortos-Vivos', color: '#9ccc65', desc: 'Corpos que a terra devolveu.' },
  spirit: { name: 'Espectros', color: '#80d8ff', desc: 'Almas presas entre a vela e o túmulo.' },
  beast: { name: 'Bestas', color: '#ffb74d', desc: 'Fome com dentes.' },
  aberration: { name: 'Aberrações', color: '#f06292', desc: 'Carne que esqueceu a forma certa.' },
  occult: { name: 'Ocultistas', color: '#ce93d8', desc: 'Os que chamaram a noite.' },
  demon: { name: 'Demônios', color: '#ff7043', desc: 'Vieram pelo cheiro de enxofre.' },
  infernal: { name: 'Infernais', color: '#ff6d00', desc: 'Os que moram abaixo do cemitério, no Abismo de Cinzas (Ato II).' },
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
  // ---- Ato II: O Abismo de Cinzas ----
  { id: 'husk', name: 'Casca Calcinada', category: 'infernal', lore: 'Um morto que queimou por dentro e continuou andando. Ainda fumega.',
    hp: 16, speed: 4.4, damage: 7, radius: 0.6, xp: 2, behavior: 'chase', shape: 'ghoul', color: 0x3a2620, glow: 0xff6d00, scale: 1, kbResist: 0.1 },
  { id: 'ash_spider', name: 'Aranha de Cinzas', category: 'infernal', lore: 'Tece teias de brasa. Corre em bandos sobre a lava fria.',
    hp: 12, speed: 7.6, damage: 6, radius: 0.6, xp: 2, behavior: 'chase', shape: 'spider', color: 0x5a1a10, glow: 0xffab40, scale: 1.1, kbResist: 0.1 },
  { id: 'ember_wraith', name: 'Alma em Brasa', category: 'infernal', lore: 'O fantasma de quem morreu na fogueira. Ainda grita.',
    hp: 18, speed: 5.4, damage: 8, radius: 0.5, xp: 2, behavior: 'flyer', shape: 'wraith', color: 0xff8a40, glow: 0xffe0b2, scale: 1, kbResist: 0 },
  { id: 'gargoyle', name: 'Gárgula', category: 'infernal', lore: 'Pedra que aprendeu a ter fome. Mergulha das torres de obsidiana.',
    hp: 14, speed: 7.2, damage: 6, radius: 0.5, xp: 1, behavior: 'flyer', shape: 'bat', color: 0x6a6460, glow: 0xff3d00, scale: 1.1, kbResist: 0.2 },
  { id: 'magma_hound', name: 'Sabujo de Magma', category: 'infernal', lore: 'Investe deixando pegadas de fogo. Sempre em matilha.',
    hp: 40, speed: 6.4, damage: 12, radius: 0.75, xp: 4, behavior: 'charger', shape: 'hound', color: 0x7a2a10, glow: 0xffd740, scale: 1.2, kbResist: 0.3 },
  { id: 'cinder_eye', name: 'Olho de Cinzas', category: 'infernal', lore: 'Arde sem pálpebras e cospe gotas de magma.',
    hp: 26, speed: 3.6, damage: 10, radius: 0.6, xp: 3, behavior: 'ranged', shape: 'eye', color: 0x8a3a10, glow: 0xffea00, scale: 1.1, kbResist: 0.2 },
  { id: 'bone_golem', name: 'Golem de Ossos', category: 'infernal', lore: 'Mil ossos fundidos pelo calor num só corpo. Lento e incansável.',
    hp: 110, speed: 2.8, damage: 18, radius: 1.2, xp: 8, behavior: 'chase', shape: 'abomination', color: 0xd8ccb0, glow: 0xff6d00, scale: 1.7, kbResist: 0.85 },
  { id: 'flayed', name: 'Esfolado', category: 'infernal', lore: 'Sem pele, sem medo. Rosna e dispara contra você.',
    hp: 60, speed: 5, damage: 15, radius: 0.9, xp: 6, behavior: 'charger', shape: 'butcher', color: 0xa03028, glow: 0xffffff, scale: 1.3, kbResist: 0.5 },
  { id: 'horned_demon', name: 'Demônio Cornífero', category: 'infernal', lore: 'Guarda os portões do abismo. Agora guarda você.',
    hp: 90, speed: 3.8, damage: 12, radius: 1.0, xp: 8, behavior: 'chase', shape: 'imp', color: 0x8a1a10, glow: 0xffc400, scale: 1.8, kbResist: 0.6 },
  { id: 'pyre_priest', name: 'Sacerdote da Pira', category: 'infernal', lore: 'Reza em chamas. Cada oração tira uma Casca das cinzas.',
    hp: 70, speed: 2.8, damage: 8, radius: 0.8, xp: 8, behavior: 'summoner', shape: 'cultist', color: 0x5a1a08, glow: 0xff9100, scale: 1.3, kbResist: 0.5, summons: 'husk' },
  { id: 'ash_knight', name: 'O Cavaleiro de Cinzas', category: 'villain', lore: 'Jurou proteger a Mãe das Cinzas. Juramento é tudo o que restou dele.',
    hp: 4200, speed: 3.8, damage: 22, radius: 2.2, xp: 150, behavior: 'miniboss', shape: 'gravedigger', color: 0x3a2a24, glow: 0xff6d00, scale: 3.1, kbResist: 0.95 },
  { id: 'flayed_lord', name: 'O Senhor Esfolado', category: 'villain', lore: 'Coleciona peles. A sua combina com o resto.',
    hp: 2600, speed: 3.8, damage: 15, radius: 1.8, xp: 100, behavior: 'villain', shape: 'butcher', color: 0xb04030, glow: 0xffffff, scale: 2.6, kbResist: 0.95 },
  { id: 'cinder_witch', name: 'A Bruxa de Cinzas', category: 'villain', lore: 'Irmã da Bruxa do Pântano. Prefere fogo a veneno.',
    hp: 2400, speed: 3.6, damage: 14, radius: 1.4, xp: 100, behavior: 'villain', shape: 'witch', color: 0x6a1a10, glow: 0xff9100, scale: 2.5, kbResist: 0.9 },
  { id: 'ash_mother', name: 'A Mãe das Cinzas', category: 'boss', lore: 'Ela deu à luz o fogo que queimou o mundo. Agora quer o seu.',
    hp: 18000, speed: 3.4, damage: 34, radius: 3.4, xp: 900, behavior: 'boss', shape: 'witch', color: 0x8a1a08, glow: 0xffab00, scale: 4.6, kbResist: 1 },
  { id: 'devourer', name: 'O Devorador do Eclipse', category: 'boss', lore: 'A boca que engoliu a lua. Quando ela cair, a noite acaba.',
    hp: 16000, speed: 3.4, damage: 32, radius: 3.2, xp: 600, behavior: 'boss', shape: 'boss', color: 0x3a0f3f, glow: 0xff1744, scale: 4.5, kbResist: 1 },
  // Ato III: chefe final, na arena (fica protegido entre as fases até os altares caírem)
  { id: 'crowned_reaper', name: 'O Ceifador Coroado', category: 'boss', lore: 'Ceifou os três reinos. Guardou a coroa do último rei para quem chegasse até ele.',
    hp: 26000, speed: 3.8, damage: 26, radius: 2.6, xp: 1500, behavior: 'boss', shape: 'reaper', color: 0x1a1024, glow: 0xb388ff, scale: 4.6, kbResist: 1 },
];

export const ENEMY_INDEX: Record<string, number> = Object.fromEntries(ENEMIES.map((e, i) => [e.id, i]));
export const ENEMY_BY_ID: Record<string, EnemyDef> = Object.fromEntries(ENEMIES.map((e) => [e.id, e]));

export const isBossLike = (d: EnemyDef) => d.behavior === 'boss' || d.behavior === 'miniboss' || d.behavior === 'villain';

/** Vilões que podem guardar covis no mapa. */
export const LAIR_VILLAINS = ['butcher', 'bride', 'witch'] as const;
