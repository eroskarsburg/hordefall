import type { WaveEvent, WaveSegment } from './types';
import { EVENTS, EVENTS_ACT2, WAVES, WAVES_ACT2 } from './waves';

/**
 * Atos da campanha. Derrotar o chefe de um ato abre o próximo: o jogador desce para um mapa
 * novo, com inimigos novos, mantendo a build (armas, tomos, itens, nível e ouro).
 */
export interface StageDef {
  id: number;
  name: string;
  subtitle: string;
  waves: WaveSegment[];
  events: WaveEvent[];
  bossId: string;
  /** Multiplicadores de vida/dano sobre o escalonamento normal (o ato II começa duro). */
  hpMult: number;
  dmgMult: number;
  /** Biomas do terreno deste ato. */
  terrain: 'graveyard' | 'abyss';
  /** Paleta do céu/névoa/luz (render). */
  palette: { sky: number; skyEvent: number; hemiSky: number; hemiGround: number; moon: number; moonDisc: number; fogNear: number; fogFar: number };
}

/** O spawner lê os eventos em sequência: garante a ordem por horário. */
const byTime = (evs: WaveEvent[]) => [...evs].sort((a, b) => a.at - b.at);

export const STAGES: StageDef[] = [
  {
    id: 1, name: 'Ato I — O Cemitério Sem Lua', subtitle: 'A lua foi engolida. Os mortos acordaram.',
    waves: WAVES, events: byTime(EVENTS), bossId: 'devourer', hpMult: 1, dmgMult: 1, terrain: 'graveyard',
    palette: { sky: 0x0b0a14, skyEvent: 0x2a0508, hemiSky: 0x6f7fb0, hemiGround: 0x1a0f12, moon: 0xa8bcff, moonDisc: 0xf3ecd6, fogNear: 30, fogFar: 135 },
  },
  {
    id: 2, name: 'Ato II — O Abismo de Cinzas', subtitle: 'Abaixo do cemitério, o mundo ainda queima.',
    waves: WAVES_ACT2, events: byTime(EVENTS_ACT2), bossId: 'ash_mother', hpMult: 1.9, dmgMult: 1.6, terrain: 'abyss',
    palette: { sky: 0x1a0706, skyEvent: 0x3a0804, hemiSky: 0xb06a50, hemiGround: 0x2a0a04, moon: 0xff9a6a, moonDisc: 0xff5a2a, fogNear: 26, fogFar: 120 },
  },
];

export const LAST_STAGE = STAGES.length;
export const stageDef = (n: number) => STAGES[Math.max(0, Math.min(STAGES.length - 1, n - 1))];
