import { RUN, powerOffsetForStage } from './balance';
import type { WaveEvent, WaveSegment } from './types';
import { WAVES, WAVES_ACT2, WAVES_ACT3 } from './waves';

/**
 * Fases da campanha. Cada fase tem cronômetro regressivo (RUN.stageSec): minichefes e enxames
 * chegam em horários fixos do tempo restante; o chefe da fase espera no portal até o jogador
 * ativá-lo. Derrotá-lo abre a passagem para a próxima fase, mantendo a build.
 */
export interface StageDef {
  id: number;
  name: string;
  subtitle: string;
  /** Duração (s) do cronômetro da fase. */
  duration: number;
  /** Segundos de linha de poder já vividos antes desta fase. */
  powerOffsetSec: number;
  waves: WaveSegment[];
  events: WaveEvent[];
  /** Chefe que o portal invoca. Na última fase, o portal leva à arena do chefe final. */
  bossId: string;
  /** O portal leva à arena final em vez de invocar o chefe aqui. */
  finalArena: boolean;
  /** Multiplicadores de vida/dano sobre o escalonamento normal (cada fase começa mais dura). */
  hpMult: number;
  dmgMult: number;
  /** Biomas do terreno desta fase. */
  terrain: 'graveyard' | 'abyss' | 'cathedral';
  /** Inimigos que formam os enxames desta fase. */
  horde: [string, string];
  /** Paleta do céu/névoa/luz (render). */
  palette: { sky: number; skyEvent: number; hemiSky: number; hemiGround: number; moon: number; moonDisc: number; fogNear: number; fogFar: number };
}

/** Segundos RESTANTES de um marco: fração do cronômetro da fase, arredondada. */
export const markSec = (stage: number, frac: number) => Math.round(RUN.stageSec[stage - 1] * frac);

/**
 * Linha do tempo de uma fase: dois minichefes e dois enxames, em fração do cronômetro
 * RESTANTE (RUN.minibossFrac / RUN.hordeFrac), convertidos em tempo decorrido.
 */
function timeline(stage: number, minis: [string, string], miniMsgs: [string, string], horde: [string, string]): WaveEvent[] {
  const k = stage - 1;
  const dur = RUN.stageSec[k];
  const evs: WaveEvent[] = [
    { at: dur - markSec(stage, RUN.minibossFrac[k][0]), type: 'miniboss', enemy: minis[0], count: 1, message: miniMsgs[0] },
    { at: dur - markSec(stage, RUN.minibossFrac[k][1]), type: 'miniboss', enemy: minis[1], count: 1, message: miniMsgs[1] },
    { at: dur - markSec(stage, RUN.hordeFrac[k][0]), type: 'horde', enemy: horde[0], count: RUN.horde.count, message: 'ENXAME A CAMINHO!' },
    { at: dur - markSec(stage, RUN.hordeFrac[k][1]), type: 'horde', enemy: horde[1], count: RUN.horde.count, message: 'OUTRO ENXAME!' },
  ];
  return evs.sort((a, b) => a.at - b.at);
}

export const STAGES: StageDef[] = [
  {
    id: 1, name: 'Ato I — O Cemitério Sem Lua', subtitle: 'A lua foi engolida. Os mortos acordaram.',
    duration: RUN.stageSec[0], powerOffsetSec: powerOffsetForStage(1),
    waves: WAVES,
    events: timeline(1, ['gravedigger', 'butcher'], ['O COVEIRO RUBRO veio cavar a sua cova!', 'O CARNICEIRO sentiu seu cheiro…'], ['skeleton', 'ghoul']),
    bossId: 'devourer', finalArena: false, hpMult: 1, dmgMult: 1, terrain: 'graveyard', horde: ['skeleton', 'ghoul'],
    palette: { sky: 0x0b0a14, skyEvent: 0x2a0508, hemiSky: 0x6f7fb0, hemiGround: 0x1a0f12, moon: 0xa8bcff, moonDisc: 0xf3ecd6, fogNear: 30, fogFar: 135 },
  },
  {
    id: 2, name: 'Ato II — O Abismo de Cinzas', subtitle: 'Abaixo do cemitério, o mundo ainda queima.',
    duration: RUN.stageSec[1], powerOffsetSec: powerOffsetForStage(2),
    waves: WAVES_ACT2,
    events: timeline(2, ['ash_knight', 'flayed_lord'], ['O CAVALEIRO DE CINZAS ergue a lâmina!', 'O SENHOR ESFOLADO quer a sua pele.'], ['husk', 'magma_hound']),
    bossId: 'ash_mother', finalArena: false, hpMult: 1.9, dmgMult: 1.6, terrain: 'abyss', horde: ['husk', 'magma_hound'],
    palette: { sky: 0x1a0706, skyEvent: 0x3a0804, hemiSky: 0xb06a50, hemiGround: 0x2a0a04, moon: 0xff9a6a, moonDisc: 0xff5a2a, fogNear: 26, fogFar: 120 },
  },
  {
    id: 3, name: 'Ato III — A Catedral Afogada', subtitle: 'O último reino. A coroa espera no fundo da nave.',
    duration: RUN.stageSec[2], powerOffsetSec: powerOffsetForStage(3),
    waves: WAVES_ACT3,
    events: timeline(3, ['bride', 'cinder_witch'], ['A NOIVA PÁLIDA atravessa a nave alagada…', 'A BRUXA DE CINZAS desce pela rosácea em chamas.'], ['abomination', 'horned_demon']),
    bossId: 'crowned_reaper', finalArena: true, hpMult: 3, dmgMult: 2.2, terrain: 'cathedral', horde: ['abomination', 'horned_demon'],
    palette: { sky: 0x070d16, skyEvent: 0x1a0a2a, hemiSky: 0x6a8ab8, hemiGround: 0x0c1418, moon: 0x9ad0ff, moonDisc: 0xd8f0ff, fogNear: 28, fogFar: 125 },
  },
];

export const LAST_STAGE = STAGES.length;
export const stageDef = (n: number) => STAGES[Math.max(0, Math.min(STAGES.length - 1, n - 1))];
