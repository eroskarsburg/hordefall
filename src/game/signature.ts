/**
 * Armas de assinatura, habilidades e relíquias dos heróis do lote 1 (Capivarão, Pombo Express,
 * Múmia Sonâmbula e Renato). Os golpes têm preparação: a simulação avisa o começo do ataque
 * (`attackSeq`, para a animação) e só acerta depois de ATTACK_WINDUP, junto com o quadro de impacto.
 */
import type { AbilityId } from '../content/types';
import { VFX } from '../content/vfx';
import type { Modifier } from '../core/stats';
import { blastAround, hitEnemy, spawnArea, spawnPickup, spawnProj } from './combat';
import { AR_POOL, PK_BOOMERANG, PK_BOUNCE, PK_BUBBLE, PU_GOLD, PU_HEART, PU_MAGNET } from './stores';
import type { WeaponInst } from './weapons';
import type { WeaponStats } from '../content/types';
import type { World } from './world';

/** Preparação do golpe básico (s): a animação é acelerada para o impacto cair aqui. */
export const ATTACK_WINDUP = 0.13;
/** Preparação das habilidades (s) até o efeito. */
export const CAST_WINDUP: Partial<Record<AbilityId, number>> = { sign_quake: 0.34, bread_batch: 0.3, nightmare: 0.34, pep_talk: 0.24 };
/** Alcance em que cada arma procura alvo (u). */
const SWING_RANGE = 5.2;
const SWING_HALF = 1.25;
const SLOT = 7;
const TAU = Math.PI * 2;
const PEP: readonly Modifier[] = [
  { stat: 'damage', pct: 0.4 }, { stat: 'attackSpeed', pct: 0.25 }, { stat: 'moveSpeed', pct: 0.2 },
];
const tbuf = new Int32Array(16);
const visited = new Int32Array(8);

/** Ângulo do alvo mais próximo, da mira manual, ou null se não há ninguém no alcance. */
function aim(w: World, range: number): number | null {
  if (w.manualAim) return Math.atan2(w.aimX, w.aimZ);
  const p = w.player;
  const t = w.nearestExcludingOne(p.x, p.z, range, -1);
  return t >= 0 ? Math.atan2(w.enemies.x[t] - p.x, w.enemies.z[t] - p.z) : null;
}

/** Recarga + preparação. Devolve o ângulo do golpe no tick em que ele acerta, senão null. */
function strike(w: World, inst: WeaponInst, st: WeaponStats, dt: number, range: number): number | null {
  if (inst.active > 0) {
    inst.active -= dt;
    if (inst.active > 0) return null;
    inst.timer = Math.max(0.05, st.cooldown - ATTACK_WINDUP);
    // o alvo pode ter andado durante a preparação
    return aim(w, range + 2) ?? w.attackAng;
  }
  if (inst.timer > 0) {
    inst.timer -= dt;
    return null;
  }
  const a = aim(w, range);
  if (a === null) return null;
  inst.active = ATTACK_WINDUP;
  w.attackSeq++;
  w.attackAng = a;
  w.attackCd = st.cooldown;
  return null;
}

/** Placa de Pare: arco largo à frente; com mais de um golpe, os outros se distribuem em volta. */
export function swing(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  const range = SWING_RANGE * st.area;
  const base = strike(w, inst, st, dt, range + 0.6);
  if (base === null) return;
  const p = w.player;
  const e = w.enemies;
  const n = Math.min(4, Math.max(1, st.amount));
  const cosH = Math.cos(SWING_HALF);
  for (let c = 0; c < n; c++) {
    const a = base + (c * TAU) / n;
    const sx = Math.sin(a), sz = Math.cos(a);
    w.fx.spell('swing', p.x + sx * range * 0.55, p.y, p.z + sz * range * 0.55, range, inst.def.color);
    const q = w.queryEnemies(p.x, p.z, range + 3.5);
    const buf = w.qbuf;
    for (let k = 0; k < q; k++) {
      const i = buf[k];
      if (!e.s.alive[i]) continue;
      const dx = e.x[i] - p.x, dz = e.z[i] - p.z;
      const d = Math.hypot(dx, dz);
      if (d > range + e.radius[i]) continue;
      if (Math.abs(e.y[i] - p.y) > 4) continue;
      if (d > e.radius[i] + 0.8 && (dx * sx + dz * sz) / d < cosH) continue;
      hitEnemy(w, i, st.damage, inst.slot, st.knockback, p.x, p.z, st.crit);
    }
  }
  w.fx.sfx('explode');
  w.fx.shake(0.12);
}

/** Pão Francês: bumerangue de alcance curto. */
export function bread(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  const base = strike(w, inst, st, dt, 20);
  if (base === null) return;
  const p = w.player;
  const n = Math.max(1, st.amount);
  const outT = 0.42 * st.duration;
  for (let k = 0; k < n; k++) {
    const a = base + (k - (n - 1) / 2) * 0.16;
    spawnProj(w, 0, PK_BOOMERANG, p.x, p.y + 1.3, p.z, Math.sin(a), Math.cos(a), st.speed, st.damage, outT * 4 + 2, 0.65 * st.area, 9999, inst.slot, inst.def.color, 1, st.crit, st.knockback, -1, outT);
  }
  w.fx.sfx('shoot');
}

/** Bola de Capotão: vai no alvo e quica em `pierce` outros. */
export function kick(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  const base = strike(w, inst, st, dt, 26);
  if (base === null) return;
  const p = w.player;
  const e = w.enemies;
  const n = Math.max(1, st.amount);
  const cnt = w.manualAim ? 0 : w.nearestN(p.x, p.z, 28, Math.min(n, tbuf.length), tbuf);
  for (let k = 0; k < n; k++) {
    const t = cnt > 0 ? tbuf[k % cnt] : -1;
    const a = t >= 0 ? Math.atan2(e.x[t] - p.x, e.z[t] - p.z) : base + (k - (n - 1) / 2) * 0.2;
    spawnProj(w, 0, PK_BOUNCE, p.x + Math.sin(a) * 0.8, p.y + 0.6, p.z + Math.cos(a) * 0.8, Math.sin(a), Math.cos(a), st.speed, st.damage, st.duration, 0.55 * st.area, st.pierce, inst.slot, inst.def.color, 0, st.crit, st.knockback, t);
  }
  w.fx.sfx('shoot');
}

/** Bolha de Sonho: devagar e teleguiada; o efeito é sorteado no estouro (dreamBurst). */
export function bubble(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  const base = strike(w, inst, st, dt, 24);
  if (base === null) return;
  const p = w.player;
  const e = w.enemies;
  const n = Math.max(1, st.amount);
  const cnt = w.manualAim ? 0 : w.nearestN(p.x, p.z, 26, Math.min(n, tbuf.length), tbuf);
  for (let k = 0; k < n; k++) {
    const t = cnt > 0 ? tbuf[k % cnt] : -1;
    let a = t >= 0 ? Math.atan2(e.x[t] - p.x, e.z[t] - p.z) : base;
    a += (k - (n - 1) / 2) * 0.35;
    spawnProj(w, 0, PK_BUBBLE, p.x, p.y + 1.4, p.z, Math.sin(a), Math.cos(a), st.speed, st.damage, st.duration, 0.6 * st.area, 0, inst.slot, inst.def.color, inst.def.evolved ? 2 : 1, st.crit, st.knockback, t, st.area);
  }
  w.fx.sfx('blink');
}

/** Estouro de sonho em (x, z): explosão, sono (lentidão), ovelha que quica ou raio em cadeia. */
export function dreamBurst(w: World, x: number, y: number, z: number, dmg: number, area: number, slot: number, crit: number, kb: number, times = 1): void {
  const e = w.enemies;
  let last = -1;
  for (let c = 0; c < times; c++) {
    let kind = w.rng.int(0, 3);
    if (kind === last) kind = (kind + 1) % 4;
    last = kind;
    w.fx.spell('dream', x, y, z, 2 * area, 0x80deea);
    if (kind === 0) blastAround(w, x, z, 3.4 * area, dmg * 1.1, kb + 3, slot, crit, 0xff80ab);
    else if (kind === 1) {
      blastAround(w, x, z, 2.2 * area, dmg * 0.6, 0, slot, crit, 0x9fa8da);
      spawnArea(w, AR_POOL, x, z, 3.2 * area, 2.6, 0, dmg * 0.14, slot, 0x9fa8da, { slow: 0.6, art: VFX.DREAM });
    } else if (kind === 2) {
      blastAround(w, x, z, 1.8 * area, dmg * 0.7, kb, slot, crit, 0xffffff);
      const t = w.nearestExcludingOne(x, z, 14, -1);
      const a = t >= 0 ? Math.atan2(e.x[t] - x, e.z[t] - z) : w.rng.range(0, TAU);
      const pi = spawnProj(w, 0, PK_BOUNCE, x, y, z, Math.sin(a), Math.cos(a), 15, dmg * 0.6, 2.4, 0.7 * Math.sqrt(area), 4, slot, 0xffffff, 0, crit, 6, t);
      if (pi >= 0) w.proj.art[pi] = VFX.SHEEP;
    } else {
      let fx = x, fy = y, fz = z, nv = 0;
      let cur = w.nearestExcluding(x, z, 8, visited, 0);
      for (let j = 0; j < 4 && cur >= 0; j++) {
        visited[nv++] = cur;
        const tx = e.x[cur], ty = e.y[cur] + 0.8, tz = e.z[cur];
        w.fx.lightning(fx, fy, fz, tx, ty, tz, 0xb388ff);
        hitEnemy(w, cur, dmg * 0.85, slot, 1, fx, fz, crit);
        fx = tx; fy = ty; fz = tz;
        cur = w.nearestExcluding(tx, tz, 8, visited, nv);
      }
    }
  }
}

/** Efeito das habilidades com preparação (chamado quando `castT` zera). */
export function fireCast(w: World, id: AbilityId): void {
  const p = w.player;
  const D = p.stats.get('damage');
  const A = p.stats.get('area');
  const e = w.enemies;
  switch (id) {
    case 'sign_quake': {
      const R = 10 * A;
      const n = w.queryEnemies(p.x, p.z, R + 3.5);
      for (let k = 0; k < n; k++) {
        const i = w.qbuf[k];
        if (!e.s.alive[i] || Math.hypot(e.x[i] - p.x, e.z[i] - p.z) > R + e.radius[i]) continue;
        hitEnemy(w, i, 55 * D, SLOT, 16, p.x, p.z, 0, 0, 0.6);
      }
      p.iframes = Math.max(p.iframes, 0.6);
      w.fx.spell('sign_quake', p.x, p.y, p.z, R, 0xe53935);
      w.fx.sfx('explode');
      w.fx.shake(0.9);
      break;
    }
    case 'bread_batch': {
      const base = aim(w, 26) ?? p.facing;
      for (let k = 0; k < 13; k++) {
        const a = base + ((k - 6) / 6) * 1.3;
        const pi = spawnProj(w, 0, PK_BOOMERANG, p.x, p.y + 1.3, p.z, Math.sin(a), Math.cos(a), 25, 30 * D, 4, 0.7 * A, 9999, SLOT, 0xffb74d, 1, 0.1, 5, -1, 0.5);
        if (pi >= 0) w.proj.art[pi] = VFX.BREAD;
      }
      w.fx.spell('bread_batch', p.x, p.y, p.z, 6, 0xffb74d);
      w.fx.shake(0.3);
      break;
    }
    case 'nightmare': {
      spawnArea(w, AR_POOL, p.x, p.z, 8.5 * A, 5, 0, 10 * D, -1, 0x7e57c2, { slow: 0.5, art: VFX.NIGHTMARE });
      w.fx.spell('nightmare', p.x, p.y, p.z, 8.5 * A, 0x7e57c2);
      const cnt = w.nearestN(p.x, p.z, 18, 4, tbuf);
      // posições antes dos estouros: eles podem matar os outros alvos
      const pos: number[] = [];
      for (let k = 0; k < cnt; k++) pos.push(e.x[tbuf[k]], e.y[tbuf[k]] + 1, e.z[tbuf[k]]);
      for (let k = 0; k < cnt; k++) dreamBurst(w, pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], 32 * D, A, SLOT, 0, 4);
      w.fx.shake(0.4);
      break;
    }
    case 'pep_talk':
      if (w.pepT <= 0) p.stats.add(PEP);
      w.pepT = 6;
      w.fx.spell('pep_talk', p.x, p.y, p.z, 6, 0xffd54f);
      break;
  }
}

/** Cronômetros dos heróis do lote 1 (a cada tick). */
export function updateSignature(w: World, dt: number): void {
  const p = w.player;
  if (w.castT > 0) {
    w.castT -= dt;
    if (w.castT <= 0) fireCast(w, p.char.ability.id);
  }
  if (w.pepT > 0) {
    w.pepT -= dt;
    if (w.pepT <= 0) p.stats.remove(PEP);
  }
  if (w.relic === 'express_bag') {
    w.relicT -= dt;
    if (w.relicT <= 0) {
      w.relicT = 30;
      const k = w.deliveries++ % 3;
      const x = p.x + Math.sin(p.facing) * 2.5, z = p.z + Math.cos(p.facing) * 2.5;
      if (k === 0) spawnPickup(w, PU_HEART, x, z, 20);
      else if (k === 1) for (let q = 0; q < 4; q++) spawnPickup(w, PU_GOLD, x, z, Math.round(5 * p.stats.get('goldGain')));
      else spawnPickup(w, PU_MAGNET, x, z, 0);
      w.fx.toast('Entrega em 30 segundos! Chegou.', 'good');
      w.fx.sfx('chest');
    }
  }
}

/** Paz Interior (Capivarão): bloqueia o golpe inteiro. Devolve true se bloqueou. */
export function tryBlock(w: World): boolean {
  if (w.relic !== 'inner_peace' || w.time < w.relicT) return false;
  const p = w.player;
  w.relicT = w.time + 8;
  w.blockSeq++;
  p.iframes = Math.max(p.iframes, 0.5);
  w.deferBlast(p.x, p.z, 4, 12 * p.stats.get('damage'), 12, SLOT, 0xffcc80);
  w.fx.spell('block', p.x, p.y, p.z, 3, 0xffcc80);
  w.fx.sfx('hit');
  return true;
}

/** Sono Pesado (Múmia): bocejo ao sofrer dano. Adiado: o dano chega de dentro de laços de inimigos. */
export function yawn(w: World): void {
  if (w.relic !== 'heavy_sleep' || w.time < w.relicT) return;
  const p = w.player;
  w.relicT = w.time + 3;
  w.deferBlast(p.x, p.z, 5, 14 * p.stats.get('damage'), 3, SLOT, 0x9fa8da);
  spawnArea(w, AR_POOL, p.x, p.z, 5, 1.8, 0, 2 * p.stats.get('damage'), -1, 0x9fa8da, { slow: 0.7, art: VFX.DREAM });
  w.fx.spell('yawn', p.x, p.y, p.z, 5, 0x9fa8da);
}
