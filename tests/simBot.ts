import type { World } from '../src/game/world';
import { AR_TELEGRAPH } from '../src/game/stores';

/**
 * Objetivo do ritmo de fases: altares (chefe final protegido), o portal aberto, ou o portal
 * fechado quando faltam ~2 min (hora de chamar o chefe). null = só sobreviver.
 */
export function objective(w: World): { x: number; z: number } | null {
  const p = w.player;
  if (w.bossWarded) {
    let best: { x: number; z: number } | null = null;
    let bd = 1e9;
    for (const a of w.altars) {
      if (a.done) continue;
      const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2;
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
  const pt = w.terrain.portal;
  if (!pt) return null;
  if (w.portalState === 'open' && w.hasNextStage) return pt;
  if (w.portalState === 'idle' && w.remaining < 140) return pt;
  return null;
}

/** Bot de simulação: kite em círculo, desvia de telegrafias, busca gemas, baús e (se houver) um objetivo. */
export function bot(w: World, chests = true, goal: { x: number; z: number } | null = null): { mx: number; mz: number } {
  const p = w.player;
  const e = w.enemies;
  let ax = 0, az = 0;
  for (let i = 0; i < e.s.count; i++) {
    if (!e.s.alive[i]) continue;
    const dx = p.x - e.x[i], dz = p.z - e.z[i];
    const d2 = dx * dx + dz * dz;
    if (d2 > 144) continue;
    const k = 1 / (d2 + 1);
    ax += dx * k; az += dz * k;
  }
  const g = w.pickups;
  let gx = 0, gz = 0, gd = 1e9;
  for (let i = 0; i < g.s.count; i++) {
    if (!g.s.alive[i]) continue;
    const d = (g.x[i] - p.x) ** 2 + (g.z[i] - p.z) ** 2;
    if (d < gd) { gd = d; gx = g.x[i] - p.x; gz = g.z[i] - p.z; }
  }
  if (gd < 900) { const q = Math.sqrt(gd) || 1; ax += (gx / q) * 0.6; az += (gz / q) * 0.6; }
  const a = w.areas;
  for (let i = 0; i < a.s.count; i++) {
    if (!a.s.alive[i] || a.kind[i] !== AR_TELEGRAPH || a.dmg[i] <= 0) continue;
    const dx = p.x - a.x[i], dz = p.z - a.z[i];
    const d = Math.hypot(dx, dz) || 0.01;
    if (d < a.r[i] + 2.5) { ax += (dx / d) * 4; az += (dz / d) * 4; }
  }
  if (chests) {
    let best = -1, bd = 3600;
    for (let k = 0; k < w.terrain.chests.length; k++) {
      const ch = w.terrain.chests[k];
      if (ch.opened || ch.kind === 'blood' || p.gold < w.costOf(ch)) continue;
      const d = (ch.x - p.x) ** 2 + (ch.z - p.z) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
    if (best >= 0) { const ch = w.terrain.chests[best]; const q = Math.sqrt(bd) || 1; ax += ((ch.x - p.x) / q) * 1.2; az += ((ch.z - p.z) / q) * 1.2; }
  }
  if (goal) {
    // o objetivo pesa mais que o kite; telegrafias (somadas acima, peso 4) ainda desviam
    const gx = goal.x - p.x;
    const gz = goal.z - p.z;
    const gl = Math.hypot(gx, gz) || 1;
    ax += (gx / gl) * 3;
    az += (gz / gl) * 3;
  }
  const l = Math.hypot(ax, az) || 1;
  const orbit = goal ? 0.25 : 0.8;
  const home = goal ? 0 : 0.004;
  let mx = ax / l + (-az / l) * orbit - p.x * home;
  let mz = az / l + (ax / l) * orbit - p.z * home;
  let m = Math.hypot(mx, mz) || 1;
  mx /= m; mz /= m;
  for (let tries = 0; tries < 6; tries++) {
    const h0 = w.terrain.height(p.x, p.z);
    const h1 = w.terrain.height(p.x + mx * 2, p.z + mz * 2);
    if ((h1 - h0) / 2 < 0.9 && !w.terrain.isLava(p.x + mx * 3, p.z + mz * 3)) break;
    const ang = Math.atan2(mx, mz) + 0.6;
    mx = Math.sin(ang); mz = Math.cos(ang);
  }
  m = Math.hypot(mx, mz) || 1;
  return { mx: mx / m, mz: mz / m };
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
