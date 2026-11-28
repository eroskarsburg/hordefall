import { ENEMY_DMG, ENEMY_HP, ENDLESS, expectedDps, pressureAt, xpForLevelFormula } from './balance';
import { ENEMY_BY_ID } from './enemies';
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
  { at: 360, type: 'villain', enemy: 'butcher', message: 'O CARNICEIRO sentiu seu cheiro…' },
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

/** Segmento de onda ativo no minuto `minute` de uma tabela. */
export function segmentAt(minute: number, waves: WaveSegment[] = WAVES): WaveSegment {
  for (const s of waves) if (minute >= s.from && minute < s.to) return s;
  return waves[waves.length - 1];
}

/** XP necessário para passar do nível `level` ao próximo (fórmula em balance.ts). */
export function xpForLevel(level: number): number {
  return xpForLevelFormula(level);
}

const avgHpCache = new WeakMap<WaveSegment, number>();
/** Vida base média ponderada da mistura de um segmento. */
export function segmentAvgHp(s: WaveSegment): number {
  let v = avgHpCache.get(s);
  if (v === undefined) {
    const tw = s.mix.reduce((a, x) => a + x.w, 0);
    v = s.mix.reduce((a, x) => a + ENEMY_BY_ID[x.id].hp * x.w, 0) / tw;
    avgHpCache.set(s, v);
  }
  return v;
}

export interface ScalingCtx {
  /** Segundos desde o início do ato. */
  t: number;
  playerLevel: number;
  /** Segundos de modo infinito (0 se não estiver). */
  endlessSec: number;
  waves: WaveSegment[];
  /** Multiplicadores do ato, do pesadelo e do diretor. */
  hpMult: number;
  dmgMult: number;
  /** Segundos somados ao tempo na linha de poder (atos seguintes continuam a curva). */
  powerOffsetSec?: number;
}

/**
 * Multiplicadores de vida e dano dos inimigos comuns.
 * Vida derivada da linha de poder (ver balance.ts): a vida que entra por segundo acompanha
 * P(m)·pressão(m), independentemente de qual mistura de inimigos está ativa.
 */
export function enemyScaling(c: ScalingCtx): { hp: number; dmg: number } {
  const m = c.t / 60;
  const mp = (c.t + (c.powerOffsetSec ?? 0)) / 60;
  const seg = segmentAt(m, c.waves);
  const target = expectedDps(mp) * pressureAt(mp);
  let hp = Math.max(ENEMY_HP.floor, target / (seg.rate * segmentAvgHp(seg)));
  const expected = ENEMY_HP.expectedLevel.a + ENEMY_HP.expectedLevel.b * mp;
  hp *= 1 + ENEMY_HP.perLevelAhead * Math.max(0, c.playerLevel - expected);
  let dmg = 1 + ENEMY_DMG.slope * mp;
  if (c.endlessSec > 0) {
    const extra = c.endlessSec / 60;
    hp *= Math.pow(ENDLESS.hpPerMin, extra);
    dmg *= Math.pow(ENDLESS.dmgPerMin, extra);
  }
  return { hp: hp * c.hpMult, dmg: dmg * c.dmgMult };
}

// ---------------------------------------------------------------------------
// ATO II — O Abismo de Cinzas
// ---------------------------------------------------------------------------

export const WAVES_ACT2: WaveSegment[] = [
  { from: 0, to: 1, rate: 2.6, maxAlive: 90, mix: [{ id: 'husk', w: 3 }, { id: 'ash_spider', w: 1 }] },
  { from: 1, to: 3, rate: 3.4, maxAlive: 160, mix: [{ id: 'husk', w: 3 }, { id: 'ash_spider', w: 1.5 }, { id: 'ember_wraith', w: 1 }, { id: 'gargoyle', w: 0.8 }] },
  { from: 3, to: 5, rate: 4.4, maxAlive: 230, mix: [{ id: 'husk', w: 2.5 }, { id: 'ash_spider', w: 1.5 }, { id: 'magma_hound', w: 1 }, { id: 'cinder_eye', w: 0.7 }, { id: 'ember_wraith', w: 1 }] },
  { from: 5, to: 8, rate: 5.6, maxAlive: 300, mix: [{ id: 'husk', w: 2 }, { id: 'magma_hound', w: 1.2 }, { id: 'bone_golem', w: 0.8 }, { id: 'cinder_eye', w: 0.8 }, { id: 'flayed', w: 0.8 }, { id: 'gargoyle', w: 1 }] },
  { from: 8, to: 11, rate: 7, maxAlive: 400, mix: [{ id: 'husk', w: 1.5 }, { id: 'horned_demon', w: 1 }, { id: 'bone_golem', w: 1.2 }, { id: 'pyre_priest', w: 0.5 }, { id: 'flayed', w: 1.2 }, { id: 'ember_wraith', w: 1.2 }, { id: 'cinder_eye', w: 1 }] },
  { from: 11, to: 15, rate: 9, maxAlive: 520, mix: [{ id: 'husk', w: 1 }, { id: 'horned_demon', w: 1.6 }, { id: 'bone_golem', w: 1.5 }, { id: 'pyre_priest', w: 0.7 }, { id: 'flayed', w: 1.4 }, { id: 'magma_hound', w: 1.4 }, { id: 'gargoyle', w: 1.2 }, { id: 'cinder_eye', w: 1 }] },
  { from: 15, to: 9999, rate: 11.5, maxAlive: 660, mix: [{ id: 'horned_demon', w: 2 }, { id: 'bone_golem', w: 2 }, { id: 'pyre_priest', w: 1 }, { id: 'flayed', w: 1.6 }, { id: 'magma_hound', w: 1.6 }, { id: 'ember_wraith', w: 1.4 }, { id: 'cinder_eye', w: 1.2 }] },
];

export const EVENTS_ACT2: WaveEvent[] = [
  { at: 20, type: 'swarm', enemy: 'gargoyle', count: 30, message: 'Gárgulas despencam das torres de obsidiana!' },
  { at: 70, type: 'ring', enemy: 'husk', count: 40, message: 'As Cascas Calcinadas cercam você!' },
  { at: 130, type: 'fog', duration: 40, message: 'Fumaça sulfúrica cobre o abismo…' },
  { at: 170, type: 'elite', enemy: 'magma_hound', count: 2, message: 'Sabujos de Magma de elite farejam seu sangue!' },
  { at: 230, type: 'meteors', count: 30, message: 'Chuva de rochas incandescentes!' },
  { at: 290, type: 'villain', enemy: 'flayed_lord', message: 'O SENHOR ESFOLADO quer a sua pele.' },
  { at: 330, type: 'bloodmoon', duration: 60, message: 'O ECLIPSE DE SANGUE COMEÇA!' },
  { at: 380, type: 'graves', enemy: 'bone_golem', count: 16, message: 'Golems de ossos se erguem das cinzas!' },
  { at: 450, type: 'rush', enemy: 'magma_hound', count: 40, message: 'Matilha de magma!' },
  { at: 510, type: 'villain', enemy: 'cinder_witch', message: 'A BRUXA DE CINZAS desce do céu em chamas.' },
  { at: 570, type: 'elite', enemy: 'pyre_priest', count: 2, message: 'Sacerdotes da Pira iniciam o rito!' },
  { at: 600, type: 'miniboss', enemy: 'ash_knight', count: 1, message: 'O CAVALEIRO DE CINZAS ergue a lâmina!' },
  { at: 660, type: 'swarm', enemy: 'ember_wraith', count: 50, message: 'Almas em brasa uivam ao seu redor!' },
  { at: 720, type: 'ring', enemy: 'horned_demon', count: 22, message: 'Os Demônios Cornífero fecham o círculo!' },
  { at: 780, type: 'bloodmoon', duration: 60, message: 'O CÉU QUEIMA!' },
  { at: 840, type: 'meteors', count: 50, message: 'O abismo cospe fogo!' },
  { at: BOSS_TIME, type: 'boss', enemy: 'ash_mother', count: 1, message: 'A MÃE DAS CINZAS ABRE OS OLHOS' },
];