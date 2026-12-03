import { AUTOPILOT } from '../content/balance';
import { isBossLike, ENEMIES } from '../content/enemies';
import { AR_TELEGRAPH } from './stores';
import { itemSafetyMin } from './items';
import type { World } from './world';

/**
 * Piloto automático (modo companheiro): decide a direção de movimento a partir de 3 sliders.
 * - approach: distância preferida até o alvo (m) — perto acerta tudo, longe é seguro;
 * - safety: raio mínimo de qualquer inimigo (m) — inimigo dentro do raio = fuga;
 * - target: 0..100 — 0 prioriza inimigos fracos e coleta; 100 prioriza elites e chefes.
 * Também desvia de ataques telegrafados, evita penhascos e lava, e segue objetivos (portal,
 * altares do chefe final, destino marcado no mapa). É o mesmo código do bot do `npm run sim`.
 */
export interface PilotSettings {
  approach: number;
  safety: number;
  target: number;
}

export const DEFAULT_PILOT: PilotSettings = { approach: AUTOPILOT.approach.def, safety: AUTOPILOT.safety.def, target: AUTOPILOT.target.def };

export interface PilotOut {
  mx: number;
  mz: number;
  /** Sugere usar o dash (inimigo colado). */
  dash: boolean;
  /** Ponto de interesse atual (para o HUD/debug). */
  goal: { x: number; z: number } | null;
}

const out: PilotOut = { mx: 0, mz: 0, dash: false, goal: null };

/** Objetivo do piloto: altares (chefe protegido), portal, destino do mapa, altares de risco. */
export function pilotObjective(w: World, s: PilotSettings): { x: number; z: number } | null {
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
  if (pt && w.portalState === 'open') return pt;
  if (w.waypoint) {
    if (Math.hypot(w.waypoint.x - p.x, w.waypoint.z - p.z) < 3) w.waypoint = null;
    else return w.waypoint;
  }
  if (pt && w.portalState === 'idle' && w.remaining < AUTOPILOT.portalAtRemaining) return pt;
  // com prioridade baixa (coleta), visita altares de risco próximos se não há elite viva
  if (s.target <= AUTOPILOT.shrineMaxTarget && w.bosses.length === 0) {
    let best: { x: number; z: number } | null = null;
    let bd = AUTOPILOT.shrineRange ** 2;
    for (const sh of w.terrain.shrines) {
      if (sh.used) continue;
      const d = (sh.x - p.x) ** 2 + (sh.z - p.z) ** 2;
      if (d < bd) { bd = d; best = sh; }
    }
    if (best) return best;
  }
  return null;
}

export function autopilot(w: World, s: PilotSettings = DEFAULT_PILOT): PilotOut {
  const p = w.player;
  const e = w.enemies;
  const tw = Math.max(0, Math.min(1, s.target / 100));
  let ax = 0;
  let az = 0;
  out.dash = false;

  // 1) fuga: inimigos dentro do raio de segurança empurram para longe (mais forte quanto mais perto)
  // 2) alvo: escolhe o inimigo de maior pontuação (prioridade × proximidade)
  let tgt = -1;
  let best = -1e9;
  let threat = 0;
  const safety = Math.max(s.safety, itemSafetyMin(w));
  for (let i = 0; i < e.s.count; i++) {
    if (!e.s.alive[i]) continue;
    const dx = p.x - e.x[i];
    const dz = p.z - e.z[i];
    const d2 = dx * dx + dz * dz;
    if (d2 > 60 * 60) continue;
    const d = Math.sqrt(d2) || 0.01;
    const reach = safety + e.radius[i];
    if (d < reach) {
      const k = (reach - d) / reach;
      ax += (dx / d) * k * 3;
      az += (dz / d) * k * 3;
      threat += k;
      if (d < e.radius[i] + 1.2) out.dash = true;
    }
    if (e.frozenT[i] > 0 && !isBossLike(ENEMIES[e.type[i]])) continue; // congelado: não é ameaça nem alvo
    const big = e.elite[i] >= 1 || isBossLike(ENEMIES[e.type[i]]);
    const prio = big ? 0.2 + tw * 1.8 : 1.2 - tw;
    const score = prio * 40 - d;
    if (score > best) { best = score; tgt = i; }
  }

  // 3) orbitar o alvo na distância de aproximação
  if (tgt >= 0 && threat < 1.5) {
    const dx = e.x[tgt] - p.x;
    const dz = e.z[tgt] - p.z;
    const d = Math.hypot(dx, dz) || 0.01;
    const ux = dx / d;
    const uz = dz / d;
    const err = d - s.approach;
    const radial = Math.max(-1, Math.min(1, err / 4));
    // tangente: gira em volta do alvo (sentido fixo por alvo, evita ficar parado)
    const side = tgt % 2 ? 1 : -1;
    ax += ux * radial + -uz * side * 0.7;
    az += uz * radial + ux * side * 0.7;
  }

  // 4) coleta: gemas e moedas puxam mais com prioridade baixa
  const g = w.pickups;
  let gx = 0;
  let gz = 0;
  let gd = AUTOPILOT.pickupRange ** 2;
  for (let i = 0; i < g.s.count; i++) {
    if (!g.s.alive[i] || g.attract[i]) continue;
    const d = (g.x[i] - p.x) ** 2 + (g.z[i] - p.z) ** 2;
    if (d < gd) { gd = d; gx = g.x[i] - p.x; gz = g.z[i] - p.z; }
  }
  if (gd < AUTOPILOT.pickupRange ** 2) {
    const q = Math.sqrt(gd) || 1;
    const k = 0.25 + (1 - tw) * 0.9;
    ax += (gx / q) * k;
    az += (gz / q) * k;
  }

  // 5) baús que dá para pagar
  let cb = -1;
  let cd = AUTOPILOT.chestRange ** 2;
  for (let k = 0; k < w.terrain.chests.length; k++) {
    const ch = w.terrain.chests[k];
    if (ch.opened || ch.kind === 'blood' || p.gold < w.costOf(ch)) continue;
    const d = (ch.x - p.x) ** 2 + (ch.z - p.z) ** 2;
    if (d < cd) { cd = d; cb = k; }
  }
  if (cb >= 0) {
    const ch = w.terrain.chests[cb];
    const q = Math.sqrt(cd) || 1;
    ax += ((ch.x - p.x) / q) * 1.1;
    az += ((ch.z - p.z) / q) * 1.1;
  }

  // 6) objetivo (portal, altares, destino marcado): pesa mais que o resto, menos que a fuga
  const goal = pilotObjective(w, s);
  out.goal = goal;
  if (goal) {
    const gx2 = goal.x - p.x;
    const gz2 = goal.z - p.z;
    const gl = Math.hypot(gx2, gz2) || 1;
    ax += (gx2 / gl) * 2.6;
    az += (gz2 / gl) * 2.6;
  }

  // 7) telegrafias: sai da área antes do impacto
  const a = w.areas;
  for (let i = 0; i < a.s.count; i++) {
    if (!a.s.alive[i] || a.kind[i] !== AR_TELEGRAPH || a.dmg[i] <= 0) continue;
    const dx = p.x - a.x[i];
    const dz = p.z - a.z[i];
    const d = Math.hypot(dx, dz) || 0.01;
    if (d < a.r[i] + 2.5) {
      ax += (dx / d) * 5;
      az += (dz / d) * 5;
    }
  }

  // 7b) projéteis inimigos vindo na direção do herói: passo lateral
  const pr = w.proj;
  for (let i = 0; i < pr.s.count; i++) {
    if (!pr.s.alive[i] || pr.owner[i] !== 1) continue;
    const dx = p.x - pr.x[i];
    const dz = p.z - pr.z[i];
    const d2 = dx * dx + dz * dz;
    if (d2 > 49) continue;
    const vl = Math.hypot(pr.vx[i], pr.vz[i]) || 1;
    const ux = pr.vx[i] / vl;
    const uz = pr.vz[i] / vl;
    if (ux * dx + uz * dz <= 0) continue; // já passou
    // lado da trajetória em que o herói está: sai para esse lado
    const side = ux * dz - uz * dx >= 0 ? 1 : -1;
    const k = 2.2 * (1 - Math.sqrt(d2) / 7);
    ax += -uz * side * k;
    az += ux * side * k;
  }

  // sem nada a fazer: passeia em círculo largo (a Mão da Cova pune quem para)
  if (Math.hypot(ax, az) < 0.05) {
    const t = w.time * 0.25;
    ax = Math.cos(t) - p.x * 0.01;
    az = Math.sin(t) - p.z * 0.01;
  }
  let l = Math.hypot(ax, az) || 1;
  let mx = ax / l;
  let mz = az / l;

  // 8) terreno: não anda para penhasco nem para lava; se já está na lava, sai pelo lado mais perto
  const t = w.terrain;
  if (t.isLava(p.x, p.z)) {
    let bx = 0;
    let bz = 0;
    for (let r = 2; r <= 16 && !bx && !bz; r += 2) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        if (!t.isLava(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r)) { bx = Math.sin(a); bz = Math.cos(a); break; }
      }
    }
    if (bx || bz) { ax = bx * 10; az = bz * 10; mx = bx; mz = bz; }
  }
  const lavaAhead = (dx: number, dz: number) => t.isLava(p.x + dx, p.z + dz) || t.isLava(p.x + dx * 2, p.z + dz * 2) || t.isLava(p.x + dx * 3.5, p.z + dz * 3.5);
  for (let tries = 0; tries < 12; tries++) {
    const h0 = t.height(p.x, p.z);
    const h1 = t.height(p.x + mx * 2, p.z + mz * 2);
    if ((h1 - h0) / 2 < 0.9 && (t.isLava(p.x, p.z) || !lavaAhead(mx, mz))) break;
    const ang = Math.atan2(mx, mz) + 0.55 * (tries % 2 ? -1 : 1) * (1 + (tries >> 1));
    mx = Math.sin(ang);
    mz = Math.cos(ang);
  }
  l = Math.hypot(mx, mz) || 1;
  out.mx = mx / l;
  out.mz = mz / l;
  return out;
}
