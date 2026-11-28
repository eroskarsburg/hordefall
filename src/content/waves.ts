import type { WaveEvent, WaveSegment } from './types';

/** Duração da run até o chefe final (segundos). */
export const BOSS_TIME = 900;
export const MINIBOSS_TIME = 600;
/** No modo infinito, o Ceifador chega neste instante. */
export const REAPER_TIME = 1200;

export const WAVES: WaveSegment[] = [
  { from: 0, to: 1, rate: 2.1, maxAlive: 70, mix: [{ id: 'ghoul', w: 3 }, { id: 'rat', w: 1 }] },
  { from: 1, to: 2, rate: 2.6, maxAlive: 120, mix: [{ id: 'ghoul', w: 3 }, { id: 'skeleton', w: 1.5 }, { id: 'rat', w: 1 }, { id: 'bat', w: 0.8 }] },
  { from: 2, to: 3, rate: 3.4, maxAlive: 170, mix: [{ id: 'ghoul', w: 3 }, { id: 'skeleton', w: 2 }, { id: 'bat', w: 1 }, { id: 'wraith', w: 1 }, { id: 'spider', w: 0.6 }] },
  { from: 3, to: 5, rate: 4.4, maxAlive: 230, mix: [{ id: 'ghoul', w: 2.5 }, { id: 'skeleton', w: 2 }, { id: 'bone_archer', w: 0.7 }, { id: 'spider', w: 1 }, { id: 'rat', w: 1.4 }] },
  { from: 5, to: 7, rate: 5.4, maxAlive: 290, mix: [{ id: 'ghoul', w: 2 }, { id: 'skeleton', w: 1.5 }, { id: 'bone_archer', w: 0.7 }, { id: 'abomination', w: 1 }, { id: 'bloated', w: 1 }, { id: 'crawler', w: 0.8 }, { id: 'eye', w: 0.5 }, { id: 'hellhound', w: 0.6 }] },
  { from: 7, to: 10, rate: 6.6, maxAlive: 360, mix: [{ id: 'ghoul', w: 2 }, { id: 'skeleton', w: 1.5 }, { id: 'wraith', w: 1.5 }, { id: 'abomination', w: 1.2 }, { id: 'bloated', w: 1 }, { id: 'crawler', w: 1 }, { id: 'cultist', w: 0.4 }, { id: 'werewolf', w: 0.5 }, { id: 'shade', w: 0.6 }, { id: 'imp', w: 0.5 }] },
  { from: 10, to: 12, rate: 8, maxAlive: 440, mix: [{ id: 'skeleton', w: 1 }, { id: 'abomination', w: 2 }, { id: 'bone_archer', w: 0.9 }, { id: 'crawler', w: 1.5 }, { id: 'bloated', w: 1 }, { id: 'cultist', w: 0.5 }, { id: 'werewolf', w: 0.8 }, { id: 'shade', w: 1 }, { id: 'imp', w: 0.8 }, { id: 'hellhound', w: 1 }] },
  { from: 12, to: 15, rate: 9.5, maxAlive: 540, mix: [{ id: 'ghoul', w: 1 }, { id: 'skeleton', w: 1 }, { id: 'abomination', w: 2 }, { id: 'bone_archer', w: 0.9 }, { id: 'bloated', w: 1.2 }, { id: 'wraith', w: 1.2 }, { id: 'crawler', w: 1.5 }, { id: 'cultist', w: 0.6 }, { id: 'werewolf', w: 1 }, { id: 'shade', w: 1 }, { id: 'eye', w: 0.8 }, { id: 'hellhound', w: 1 }, { id: 'spider', w: 1 }] },
  { from: 15, to: 9999, rate: 11.5, maxAlive: 660, mix: [{ id: 'skeleton', w: 1 }, { id: 'abomination', w: 2.5 }, { id: 'bone_archer', w: 1 }, { id: 'bloated', w: 1.5 }, { id: 'wraith', w: 1.5 }, { id: 'crawler', w: 2 }, { id: 'cultist', w: 0.8 }, { id: 'werewolf', w: 1.4 }, { id: 'shade', w: 1.2 }, { id: 'imp', w: 1 }, { id: 'hellhound', w: 1.4 }] },
];

export const EVENTS: WaveEvent[] = [
  { at: 45, type: 'swarm', enemy: 'bat', count: 30, message: 'Morcegos descem do campanário!' },
  { at: 75, type: 'ring', enemy: 'ghoul', count: 36, message: 'Cerco! Os mortos saem da névoa.' },
  { at: 120, type: 'fog', duration: 45, message: 'Uma névoa espessa cobre o cemitério…' },
  { at: 150, type: 'elite', enemy: 'ghoul', count: 1, message: 'Um Carniçal de elite fareja você!' },
  { at: 200, type: 'graves', enemy: 'skeleton', count: 30, message: 'Os túmulos se abrem!' },
  { at: 240, type: 'meteors', count: 18, message: 'Brasas infernais caem do céu!' },
  { at: 300, type: 'villain', enemy: 'butcher', message: 'O CARNICEIRO sentiu seu cheiro…' },
  { at: 320, type: 'elite', enemy: 'abomination', count: 1, message: 'Uma Abominação de elite arrasta-se até você!' },
  { at: 330, type: 'bloodmoon', duration: 60, message: 'LUA DE SANGUE! Eles ficam mais rápidos — e valem mais.' },
  { at: 360, type: 'rush', enemy: 'skeleton', count: 40, message: 'Debandada de Esqueletos!' },
  { at: 420, type: 'ring', enemy: 'crawler', count: 24, message: 'A carne rastejante cerca você!' },
  { at: 480, type: 'elite', enemy: 'cultist', count: 1, message: 'Um Sumo-Cultista inicia o ritual!' },
  { at: 510, type: 'villain', enemy: 'bride', message: 'Um véu branco flutua entre as lápides… A NOIVA PÁLIDA.' },
  { at: 540, type: 'meteors', count: 30, message: 'Brasas infernais caem do céu!' },
  { at: MINIBOSS_TIME, type: 'miniboss', enemy: 'gravedigger', count: 1, message: 'O COVEIRO RUBRO veio cavar a sua cova!' },
  { at: 660, type: 'swarm', enemy: 'rat', count: 50, message: 'A peste chega: ratos por toda parte!' },
  { at: 690, type: 'villain', enemy: 'witch', message: 'Um cacarejo ecoa no pântano… A BRUXA chegou.' },
  { at: 720, type: 'elite', enemy: 'bloated', count: 2, message: 'Cadáveres Inchados de elite!' },
  { at: 750, type: 'bloodmoon', duration: 60, message: 'A LUA SANGRA DE NOVO!' },
  { at: 780, type: 'ring', enemy: 'abomination', count: 20, message: 'Muralha de Abominações!' },
  { at: 840, type: 'meteors', count: 40, message: 'O céu sangra fogo!' },
  { at: 870, type: 'graves', enemy: 'ghoul', count: 50, message: 'O cemitério inteiro desperta!' },
  { at: BOSS_TIME, type: 'boss', enemy: 'devourer', count: 1, message: 'O DEVORADOR DO ECLIPSE ENGOLE A LUA' },
];

export function segmentAt(minute: number): WaveSegment {
  for (const s of WAVES) if (minute >= s.from && minute < s.to) return s;
  return WAVES[WAVES.length - 1];
}

/** XP necessário para passar do nível `level` ao próximo. */
export function xpForLevel(level: number): number {
  return Math.floor(6 + level * 3.6 + Math.pow(level, 1.6));
}

/** Multiplicadores de vida/dano dos inimigos por tempo (s), nível do jogador e modo infinito. */
export function enemyScaling(t: number, playerLevel: number, endless: boolean): { hp: number; dmg: number } {
  const m = t / 60;
  let hp = 1 + 0.12 * m + 0.024 * m * m + 0.006 * Math.max(0, playerLevel - 1);
  let dmg = 1 + 0.09 * m;
  if (endless) {
    const extra = Math.max(0, (t - BOSS_TIME) / 60);
    hp *= Math.pow(1.18, extra);
    dmg *= Math.pow(1.1, extra);
  }
  return { hp, dmg };
}
