import type { World } from '../src/game/world';
import { DEFAULT_PILOT, autopilot, pilotObjective, type PilotSettings } from '../src/game/autopilot';

/** Objetivo atual do piloto (portal, altares, destino). */
export function objective(w: World, s: PilotSettings = DEFAULT_PILOT): { x: number; z: number } | null {
  return pilotObjective(w, s);
}

/**
 * Bot de simulação = o piloto automático do jogo (mesmo código), com os sliders padrão ou os
 * passados. Assim o `npm run sim` mede exatamente o que o jogador vê no modo companheiro.
 */
export function bot(w: World, _chests = true, _goal: unknown = null, s: PilotSettings = DEFAULT_PILOT): { mx: number; mz: number; dash: boolean } {
  const o = autopilot(w, s);
  return { mx: o.mx, mz: o.mz, dash: o.dash };
}

export const PRIO = { weaponUp: 5, newWeapon: 4, passiveUp: 3, item: 3.5, newPassive: 2, statBuff: 1, heal: 0, gold: 0 } as const;

/** Escolhe a opção: 'best' (prioridade) ou 'worst' (build fraca). */
export function pick(w: World, mode: 'best' | 'worst'): number {
  let best = 0;
  const score = (i: number) => (PRIO[w.options[i].type as keyof typeof PRIO] ?? 0) + w.options[i].rarity * 0.3;
  for (let i = 1; i < w.options.length; i++) {
    if (mode === 'best' ? score(i) > score(best) : score(i) < score(best)) best = i;
  }
  return best;
}
