import { PHASE, RUN } from './balance';
import type { WaveEvent, WaveSegment } from './types';

/**
 * Fases (modo companheiro): cada rodada é UMA fase de RUN.roundSec (8 min), começando do zero
 * (nível 1). Cada fase tem 3 inimigos — A (horda), B (rápido/à distância), C (pesado) — e um
 * chefe. Vencer a fase N libera a N+1; a dificuldade entre fases vem dos multiplicadores
 * (como tiers), não da linha de poder, porque o herói recomeça a cada rodada.
 */
export interface StageDef {
  id: number;
  name: string;
  subtitle: string;
  /** Duração (s) do cronômetro da fase. */
  duration: number;
  /** Segundos de linha de poder antes da fase (0: cada rodada começa do zero). */
  powerOffsetSec: number;
  waves: WaveSegment[];
  events: WaveEvent[];
  /** Chefe da fase (o portal o invoca; aos 6:00 vem sozinho). */
  bossId: string;
  /** O portal leva à arena do chefe final em vez de invocá-lo no mapa (fase 6). */
  finalArena: boolean;
  /** Os três inimigos da fase. */
  enemies: { a: string; b: string; c: string };
  /** Multiplicadores de vida/dano da fase (degraus de dificuldade). */
  hpMult: number;
  dmgMult: number;
  /** Tipo de mapa: cemitério com bioma em destaque, ou abismo com lava. */
  terrain: 'graveyard' | 'abyss';
  biome: 'cemetery' | 'swamp' | 'ruins' | 'forest' | 'abyss';
  /** Vilão que guarda o covil desta fase. */
  lair: string;
  /** Inimigos que formam os enxames (A e depois B). */
  horde: [string, string];
  /** Paleta do céu/névoa/luz (render). */
  palette: { sky: number; skyEvent: number; hemiSky: number; hemiGround: number; moon: number; moonDisc: number; fogNear: number; fogFar: number };
}

/**
 * Curva da rodada (docs/DESIGN-SISTEMAS.md, 1.2): só A no início, B aos 0:45, C aos 3:00;
 * taxa e teto de vivos sobem até o pico às 4:30. Depois das 8:00 (Noite Sem Fim) o spawner
 * acelera sozinho (ENDLESS.rateRampSec).
 */
function waves(a: string, b: string, c: string): WaveSegment[] {
  const T = RUN.timeline;
  const m = (s: number) => s / 60;
  return [
    { from: 0, to: m(T.enemyB), rate: 2.0, maxAlive: 60, mix: [{ id: a, w: 1 }] },
    { from: m(T.enemyB), to: m(T.elitesFrom), rate: 2.6, maxAlive: 90, mix: [{ id: a, w: 7 }, { id: b, w: 3 }] },
    { from: m(T.elitesFrom), to: m(T.enemyC), rate: 3.0, maxAlive: 110, mix: [{ id: a, w: 7 }, { id: b, w: 3 }] },
    { from: m(T.enemyC), to: m(T.peak), rate: 3.6, maxAlive: 140, mix: [{ id: a, w: 5 }, { id: b, w: 3 }, { id: c, w: 2 }] },
    { from: m(T.peak), to: 9999, rate: 4.4, maxAlive: 180, mix: [{ id: a, w: 5 }, { id: b, w: 3 }, { id: c, w: 2 }] },
  ];
}

/** Marcos da rodada: campeão (elite de C), dois enxames (A, depois B). O chefe vem pelo portal. */
function events(a: string, b: string, c: string): WaveEvent[] {
  const T = RUN.timeline;
  const evs: WaveEvent[] = [
    { at: T.champion, type: 'champion', enemy: c, count: 1, message: 'Um CAMPEÃO se ergue da horda!' },
    { at: T.hordeA, type: 'horde', enemy: a, count: RUN.horde.count, message: 'ENXAME A CAMINHO!' },
    { at: T.hordeB, type: 'horde', enemy: b, count: RUN.horde.count, message: 'OUTRO ENXAME!' },
  ];
  return evs.sort((x, y) => x.at - y.at);
}

interface PhaseSpec {
  name: string;
  subtitle: string;
  a: string;
  b: string;
  c: string;
  boss: string;
  terrain: StageDef['terrain'];
  biome: StageDef['biome'];
  lair: string;
  palette: StageDef['palette'];
}

const NIGHT = { sky: 0x0b0a14, skyEvent: 0x2a0508, hemiSky: 0x6f7fb0, hemiGround: 0x1a0f12, moon: 0xa8bcff, moonDisc: 0xf3ecd6, fogNear: 30, fogFar: 135 };

const SPECS: PhaseSpec[] = [
  { name: 'Fase 1 — O Cemitério Sem Lua', subtitle: 'A lua foi engolida. Os mortos acordaram.', a: 'ghoul', b: 'bat', c: 'skeleton', boss: 'gravedigger', terrain: 'graveyard', biome: 'cemetery', lair: 'butcher', palette: NIGHT },
  { name: 'Fase 2 — O Pântano da Peste', subtitle: 'A água parada fede a febre e a reza.', a: 'rat', b: 'spider', c: 'bloated', boss: 'witch', terrain: 'graveyard', biome: 'swamp', lair: 'bride',
    palette: { sky: 0x08110c, skyEvent: 0x1f2a08, hemiSky: 0x6a9a7a, hemiGround: 0x101a0c, moon: 0xb8e0a0, moonDisc: 0xe8f0c8, fogNear: 24, fogFar: 115 } },
  { name: 'Fase 3 — A Catedral Afogada', subtitle: 'Os sinos ainda tocam debaixo d’água.', a: 'wraith', b: 'bone_archer', c: 'abomination', boss: 'bride', terrain: 'graveyard', biome: 'ruins', lair: 'witch',
    palette: { sky: 0x070d16, skyEvent: 0x1a0a2a, hemiSky: 0x6a8ab8, hemiGround: 0x0c1418, moon: 0x9ad0ff, moonDisc: 0xd8f0ff, fogNear: 28, fogFar: 125 } },
  { name: 'Fase 4 — A Floresta dos Uivos', subtitle: 'Algo grande se move entre os troncos.', a: 'crawler', b: 'hellhound', c: 'werewolf', boss: 'devourer', terrain: 'graveyard', biome: 'forest', lair: 'reaper',
    palette: { sky: 0x0a0c08, skyEvent: 0x2a0a05, hemiSky: 0x8a8060, hemiGround: 0x14100a, moon: 0xffd8a0, moonDisc: 0xfff0d0, fogNear: 22, fogFar: 110 } },
  { name: 'Fase 5 — O Abismo de Cinzas', subtitle: 'Abaixo do cemitério, o mundo ainda queima.', a: 'husk', b: 'magma_hound', c: 'bone_golem', boss: 'ash_mother', terrain: 'abyss', biome: 'abyss', lair: 'flayed_lord',
    palette: { sky: 0x1a0706, skyEvent: 0x3a0804, hemiSky: 0xb06a50, hemiGround: 0x2a0a04, moon: 0xff9a6a, moonDisc: 0xff5a2a, fogNear: 26, fogFar: 120 } },
  { name: 'Fase 6 — O Trono do Ceifador', subtitle: 'A coroa espera no fim de tudo.', a: 'shade', b: 'ember_wraith', c: 'horned_demon', boss: 'crowned_reaper', terrain: 'abyss', biome: 'abyss', lair: 'cinder_witch',
    palette: { sky: 0x0c0612, skyEvent: 0x2a0418, hemiSky: 0x8a6ab0, hemiGround: 0x160a14, moon: 0xc8a0ff, moonDisc: 0xf0d8ff, fogNear: 24, fogFar: 118 } },
];

export const STAGES: StageDef[] = SPECS.map((s, k) => ({
  id: k + 1,
  name: s.name,
  subtitle: s.subtitle,
  duration: RUN.roundSec,
  powerOffsetSec: 0,
  waves: waves(s.a, s.b, s.c),
  events: events(s.a, s.b, s.c),
  bossId: s.boss,
  finalArena: k === SPECS.length - 1,
  enemies: { a: s.a, b: s.b, c: s.c },
  hpMult: PHASE.hpMult[k],
  dmgMult: PHASE.dmgMult[k],
  terrain: s.terrain,
  biome: s.biome,
  lair: s.lair,
  horde: [s.a, s.b],
  palette: s.palette,
}));

export const LAST_STAGE = STAGES.length;
export const stageDef = (n: number) => STAGES[Math.max(0, Math.min(STAGES.length - 1, n - 1))];
