import type { WaveEvent, WaveSegment } from './types';

/** Duração da run até o chefe final (segundos). */
export const BOSS_TIME = 900;
export const MINIBOSS_TIME = 600;

export const WAVES: WaveSegment[] = [
  { from: 0, to: 1, rate: 1.4, maxAlive: 60, mix: [{ id: 'grunt', w: 1 }] },
  { from: 1, to: 2, rate: 2.2, maxAlive: 110, mix: [{ id: 'grunt', w: 3 }, { id: 'runner', w: 1 }] },
  { from: 2, to: 3, rate: 3, maxAlive: 150, mix: [{ id: 'grunt', w: 3 }, { id: 'runner', w: 2 }, { id: 'wisp', w: 1 }] },
  { from: 3, to: 5, rate: 3.8, maxAlive: 210, mix: [{ id: 'grunt', w: 3 }, { id: 'runner', w: 2 }, { id: 'spitter', w: 1 }, { id: 'brute', w: 0.6 }] },
  { from: 5, to: 7, rate: 4.8, maxAlive: 270, mix: [{ id: 'grunt', w: 2 }, { id: 'runner', w: 2 }, { id: 'spitter', w: 1 }, { id: 'brute', w: 1 }, { id: 'bomber', w: 1 }, { id: 'splitter', w: 0.8 }] },
  { from: 7, to: 10, rate: 6, maxAlive: 340, mix: [{ id: 'grunt', w: 2 }, { id: 'runner', w: 1.5 }, { id: 'wisp', w: 1.5 }, { id: 'brute', w: 1.2 }, { id: 'bomber', w: 1 }, { id: 'splitter', w: 1 }, { id: 'summoner', w: 0.4 }] },
  { from: 10, to: 12, rate: 7.5, maxAlive: 420, mix: [{ id: 'runner', w: 1 }, { id: 'brute', w: 2 }, { id: 'spitter', w: 1.5 }, { id: 'splitter', w: 1.5 }, { id: 'bomber', w: 1 }, { id: 'summoner', w: 0.5 }] },
  { from: 12, to: 15, rate: 9, maxAlive: 520, mix: [{ id: 'grunt', w: 1 }, { id: 'runner', w: 1 }, { id: 'brute', w: 2 }, { id: 'spitter', w: 1.5 }, { id: 'bomber', w: 1.2 }, { id: 'wisp', w: 1.2 }, { id: 'splitter', w: 1.5 }, { id: 'summoner', w: 0.6 }] },
  { from: 15, to: 9999, rate: 11, maxAlive: 650, mix: [{ id: 'runner', w: 1 }, { id: 'brute', w: 2.5 }, { id: 'spitter', w: 1.5 }, { id: 'bomber', w: 1.5 }, { id: 'wisp', w: 1.5 }, { id: 'splitter', w: 2 }, { id: 'summoner', w: 0.8 }] },
];

export const EVENTS: WaveEvent[] = [
  { at: 60, type: 'ring', enemy: 'grunt', count: 36, message: 'Cerco! Eles vêm de todos os lados.' },
  { at: 150, type: 'elite', enemy: 'brute', count: 1, message: 'Um Blocão de elite apareceu!' },
  { at: 240, type: 'meteors', count: 20, message: 'Chuva de meteoros!' },
  { at: 300, type: 'elite', enemy: 'spitter', count: 1, message: 'Um Olho de elite espreita…' },
  { at: 310, type: 'rush', enemy: 'runner', count: 40, message: 'Debandada de Espinhudos!' },
  { at: 420, type: 'ring', enemy: 'splitter', count: 24, message: 'As geleias cercam você!' },
  { at: 480, type: 'elite', enemy: 'summoner', count: 1, message: 'Um Totem de elite chama reforços!' },
  { at: 540, type: 'meteors', count: 30, message: 'Chuva de meteoros!' },
  { at: MINIBOSS_TIME, type: 'miniboss', enemy: 'warden', count: 1, message: 'O Guardião Rubro desperta!' },
  { at: 720, type: 'elite', enemy: 'bomber', count: 2, message: 'Pavios de elite!' },
  { at: 780, type: 'ring', enemy: 'brute', count: 20, message: 'Muralha de Blocões!' },
  { at: 840, type: 'meteors', count: 40, message: 'O céu desaba!' },
  { at: BOSS_TIME, type: 'boss', enemy: 'colossus', count: 1, message: 'O COLOSSO DO ECLIPSE CHEGOU' },
];

export function segmentAt(minute: number): WaveSegment {
  for (const s of WAVES) if (minute >= s.from && minute < s.to) return s;
  return WAVES[WAVES.length - 1];
}

/** XP necessário para passar do nível `level` ao próximo. */
export function xpForLevel(level: number): number {
  return Math.floor(5 + level * 3 + Math.pow(level, 1.45));
}

/** Multiplicadores de vida/dano dos inimigos por tempo (s), nível do jogador e modo infinito. */
export function enemyScaling(t: number, playerLevel: number, endless: boolean): { hp: number; dmg: number } {
  const m = t / 60;
  let hp = 1 + 0.1 * m + 0.014 * m * m + 0.008 * Math.max(0, playerLevel - 1);
  let dmg = 1 + 0.07 * m;
  if (endless) {
    const extra = Math.max(0, (t - BOSS_TIME) / 60);
    hp *= Math.pow(1.18, extra);
    dmg *= Math.pow(1.1, extra);
  }
  return { hp, dmg };
}
