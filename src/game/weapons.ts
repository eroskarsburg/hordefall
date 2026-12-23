import type { WeaponDef, WeaponStats } from '../content/types';
import { blastAround, hitEnemy, hitReady, spawnArea, spawnProj } from './combat';
import { AR_MINE, AR_POOL, AR_STRIKE, PK_BOOMERANG, PK_HOMING, PK_STRAIGHT } from './stores';
import { computeWeaponStats, emptyWeaponStats } from './weaponStats';
import { bread, bubble, kick, swing } from './signature';
import { WEAPON_GEOMETRY } from '../content/balance';
import type { World } from './world';

export interface WeaponInst {
  def: WeaponDef;
  level: number;
  bonus: WeaponStats;
  /** Stats efetivos (cache). */
  st: WeaponStats;
  ver: number;
  timer: number;
  angle: number;
  /** Tempo restante ativo (laser). */
  active: number;
  slot: number;
}

export function makeWeapon(def: WeaponDef, slot: number): WeaponInst {
  return { def, level: 1, bonus: emptyWeaponStats(), st: emptyWeaponStats(), ver: -1, timer: 0.3, angle: 0, active: 0, slot };
}

const TAU = Math.PI * 2;
const tbuf = new Int32Array(64);
const visited = new Int32Array(64);

function refresh(w: World, inst: WeaponInst): WeaponStats {
  const v = w.player.stats.version * 64 + inst.level;
  if (inst.ver !== v) {
    computeWeaponStats(inst.def, inst.bonus, w.player.stats.all(), inst.st);
    inst.ver = v;
  }
  return inst.st;
}

export function markWeaponDirty(inst: WeaponInst): void {
  inst.ver = -1;
}

export function updateWeapons(w: World, dt: number): void {
  for (const inst of w.player.weapons) {
    const st = refresh(w, inst);
    switch (inst.def.kind) {
      case 'bolt': bolt(w, inst, st, dt); break;
      case 'orbit': orbit(w, inst, st, dt); break;
      case 'aura': aura(w, inst, st, dt); break;
      case 'chain': chain(w, inst, st, dt); break;
      case 'pool': pool(w, inst, st, dt); break;
      case 'boomerang': boomerang(w, inst, st, dt); break;
      case 'cone': cone(w, inst, st, dt); break;
      case 'mine': mine(w, inst, st, dt); break;
      case 'rain': rain(w, inst, st, dt); break;
      case 'laser': laser(w, inst, st, dt); break;
      case 'swing': swing(w, inst, st, dt); break;
      case 'bread': bread(w, inst, st, dt); break;
      case 'bubble': bubble(w, inst, st, dt); break;
      case 'kick': kick(w, inst, st, dt); break;
    }
  }
}

function ready(inst: WeaponInst, st: WeaponStats, dt: number): boolean {
  inst.timer -= dt;
  if (inst.timer > 0) return false;
  inst.timer += st.cooldown;
  if (inst.timer < 0) inst.timer = st.cooldown * 0.5;
  return true;
}

/** Decrementa a recarga; true enquanto ainda está recarregando. */
function cooling(inst: WeaponInst, dt: number): boolean {
  if (inst.timer > 0) {
    inst.timer -= dt;
    return true;
  }
  return false;
}

function bolt(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  if (cooling(inst, dt)) return;
  const p = w.player;
  const n = Math.max(1, st.amount);
  const radius = 0.35 * Math.sqrt(st.area);
  if (w.manualAim) {
    const base = Math.atan2(w.aimX, w.aimZ);
    for (let k = 0; k < n; k++) {
      const a = base + (k - (n - 1) / 2) * 0.12;
      spawnProj(w, 0, PK_STRAIGHT, p.x, p.y + 1.2, p.z, Math.sin(a), Math.cos(a), st.speed, st.damage, st.duration, radius, st.pierce, inst.slot, inst.def.color, 0, st.crit, st.knockback);
    }
  } else {
    const cnt = w.nearestN(p.x, p.z, 34, n, tbuf);
    if (cnt === 0) return;
    const e = w.enemies;
    for (let k = 0; k < n; k++) {
      const t = tbuf[k % cnt];
      let a = Math.atan2(e.x[t] - p.x, e.z[t] - p.z);
      if (k >= cnt) a += (k - (n - 1) / 2) * 0.15;
      spawnProj(w, 0, PK_HOMING, p.x, p.y + 1.2, p.z, Math.sin(a), Math.cos(a), st.speed, st.damage, st.duration, radius, st.pierce, inst.slot, inst.def.color, 0, st.crit, st.knockback, t);
    }
  }
  inst.timer = st.cooldown;
  w.fx.sfx('shoot');
}

function countPools(w: World, slot: number): number {
  const a = w.areas;
  let n = 0;
  for (let i = 0; i < a.s.count; i++) if (a.s.alive[i] && a.kind[i] === AR_POOL && a.slot[i] === slot) n++;
  return n;
}

export function orbitRadius(st: WeaponStats): number {
  return 3.2 * st.area;
}

function orbit(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  const p = w.player;
  inst.angle = (inst.angle + st.speed * dt) % TAU;
  const n = Math.max(1, st.amount);
  const R = orbitRadius(st);
  const br = 0.8 * st.area;
  const e = w.enemies;
  for (let b = 0; b < n; b++) {
    const a = inst.angle + (b * TAU) / n;
    const bx = p.x + Math.sin(a) * R;
    const bz = p.z + Math.cos(a) * R;
    const q = w.queryEnemies(bx, bz, br + 3.5);
    const buf = w.qbuf;
    for (let k = 0; k < q; k++) {
      const i = buf[k];
      if (!e.s.alive[i]) continue;
      const dx = e.x[i] - bx;
      const dz = e.z[i] - bz;
      const rr = br + e.radius[i];
      if (dx * dx + dz * dz > rr * rr) continue;
      if (Math.abs(e.y[i] - p.y) > 4) continue;
      if (!hitReady(w, i, inst.slot, WEAPON_GEOMETRY.orbitHitCd)) continue;
      hitEnemy(w, i, st.damage, inst.slot, st.knockback, p.x, p.z, st.crit);
    }
  }
}

export function auraRadius(st: WeaponStats): number {
  return 3.6 * st.area;
}

function aura(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  if (!ready(inst, st, dt)) return;
  const p = w.player;
  const R = auraRadius(st);
  const e = w.enemies;
  const q = w.queryEnemies(p.x, p.z, R + 3.5);
  const buf = w.qbuf;
  for (let k = 0; k < q; k++) {
    const i = buf[k];
    if (!e.s.alive[i]) continue;
    const dx = e.x[i] - p.x;
    const dz = e.z[i] - p.z;
    const rr = R + e.radius[i];
    if (dx * dx + dz * dz > rr * rr) continue;
    hitEnemy(w, i, st.damage, inst.slot, st.knockback, p.x, p.z, st.crit, st.burn);
  }
}

function chain(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  if (!ready(inst, st, dt)) return;
  const p = w.player;
  const e = w.enemies;
  let nv = 0;
  const chains = Math.max(1, st.amount);
  const jumps = st.pierce;
  const jumpR = 8 * Math.sqrt(st.area);
  let fired = false;
  for (let c = 0; c < chains; c++) {
    let cur = w.nearestExcluding(p.x, p.z, 24, visited, nv);
    if (cur < 0) break;
    let fx = p.x;
    let fy = p.y + 1.4;
    let fz = p.z;
    for (let j = 0; j <= jumps && cur >= 0; j++) {
      visited[nv++ % visited.length] = cur;
      const tx = e.x[cur];
      const ty = e.y[cur] + 0.8;
      const tz = e.z[cur];
      w.fx.lightning(fx, fy, fz, tx, ty, tz, inst.def.color);
      hitEnemy(w, cur, st.damage, inst.slot, st.knockback, fx, fz, st.crit);
      fired = true;
      fx = tx;
      fy = ty;
      fz = tz;
      cur = w.nearestExcluding(tx, tz, jumpR, visited, Math.min(nv, visited.length));
    }
  }
  if (fired) w.fx.sfx('zap');
}

function pool(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  if (cooling(inst, dt)) return;
  const p = w.player;
  const n = Math.max(1, st.amount);
  const cnt = w.nearestN(p.x, p.z, 22, Math.min(64, n * 4), tbuf);
  if (cnt === 0) return;
  inst.timer = st.cooldown;
  const e = w.enemies;
  // limite de poças ativas por arma: era a arma dominante (poças acumulavam sem teto)
  if (countPools(w, inst.slot) >= WEAPON_GEOMETRY.poolMaxActive + n) return;
  for (let k = 0; k < n; k++) {
    const t = tbuf[w.rng.int(0, cnt - 1)];
    spawnArea(w, AR_POOL, e.x[t], e.z[t], 2.6 * st.area, 3 * st.duration, 0, st.damage, inst.slot, inst.def.color, { slow: st.slow, crit: st.crit });
  }
}

function boomerang(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  if (!ready(inst, st, dt)) return;
  const p = w.player;
  const n = Math.max(1, st.amount);
  let base: number;
  if (w.manualAim) base = Math.atan2(w.aimX, w.aimZ);
  else {
    const t = w.nearestN(p.x, p.z, 26, 1, tbuf) > 0 ? tbuf[0] : -1;
    base = t >= 0 ? Math.atan2(w.enemies.x[t] - p.x, w.enemies.z[t] - p.z) : p.facing;
  }
  const outT = 0.55 * st.duration;
  for (let k = 0; k < n; k++) {
    // discos convergem no alvo (antes abriam em leque e só um acertava: não escalava em alvo único)
    const a = base + (n > 1 ? (k - (n - 1) / 2) * WEAPON_GEOMETRY.discSpread : 0);
    spawnProj(w, 0, PK_BOOMERANG, p.x, p.y + 1.1, p.z, Math.sin(a), Math.cos(a), st.speed, st.damage, outT * 4 + 2, 0.7 * st.area, 9999, inst.slot, inst.def.color, 1, st.crit, st.knockback, -1, outT);
  }
  w.fx.sfx('shoot');
}

export const CONE_HALF = 0.55;

function cone(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  if (cooling(inst, dt)) return;
  const p = w.player;
  const range = 8 * st.area;
  let base: number;
  if (w.manualAim) base = Math.atan2(w.aimX, w.aimZ);
  else {
    const cnt = w.nearestN(p.x, p.z, range + 1, 1, tbuf);
    if (cnt === 0) return;
    base = Math.atan2(w.enemies.x[tbuf[0]] - p.x, w.enemies.z[tbuf[0]] - p.z);
  }
  inst.timer = st.cooldown;
  const n = Math.max(1, st.amount);
  const e = w.enemies;
  const q = w.queryEnemies(p.x, p.z, range + 3.5);
  const buf = w.qbuf;
  for (let c = 0; c < n; c++) {
    const a = base + (c * TAU) / n;
    w.fx.cone(p.x, p.y + 1, p.z, a, range, inst.def.color);
    const ca = Math.sin(a);
    const cz = Math.cos(a);
    for (let k = 0; k < q; k++) {
      const i = buf[k];
      if (!e.s.alive[i]) continue;
      const dx = e.x[i] - p.x;
      const dz = e.z[i] - p.z;
      const d = Math.hypot(dx, dz);
      if (d > range + e.radius[i] || d < 0.01) continue;
      const dot = (dx * ca + dz * cz) / d;
      if (dot < Math.cos(CONE_HALF) && d > e.radius[i] + 0.8) continue;
      hitEnemy(w, i, st.damage, inst.slot, st.knockback, p.x, p.z, st.crit, st.burn);
    }
  }
}

function mine(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  if (!ready(inst, st, dt)) return;
  const p = w.player;
  const n = Math.max(1, st.amount);
  for (let k = 0; k < n; k++) {
    const a = w.rng.range(0, TAU);
    const d = n > 1 ? w.rng.range(0.5, 2.5) : 0;
    spawnArea(w, AR_MINE, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, 3.8 * st.area, 12 * st.duration, 0.5, st.damage, inst.slot, inst.def.color, { crit: st.crit, kb: st.knockback });
  }
}

function rain(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  if (cooling(inst, dt)) return;
  const p = w.player;
  const n = Math.max(1, st.amount);
  const cnt = w.nearestN(p.x, p.z, 26, Math.min(64, n * 3), tbuf);
  if (cnt === 0) return;
  inst.timer = st.cooldown;
  const e = w.enemies;
  for (let k = 0; k < n; k++) {
    const t = tbuf[k < cnt ? k : w.rng.int(0, cnt - 1)];
    const jx = w.rng.range(-1, 1);
    const jz = w.rng.range(-1, 1);
    spawnArea(w, AR_STRIKE, e.x[t] + jx, e.z[t] + jz, 2.6 * st.area, 0.25, 0.45 + k * 0.06, st.damage, inst.slot, inst.def.color, { crit: st.crit, kb: st.knockback });
  }
}

export function laserLength(st: WeaponStats): number {
  return 12 * st.area;
}

function laser(w: World, inst: WeaponInst, st: WeaponStats, dt: number): void {
  if (inst.active <= 0) {
    inst.timer -= dt;
    if (inst.timer <= 0) {
      inst.active = 3 * st.duration;
      inst.timer = st.cooldown;
    }
    return;
  }
  inst.active -= dt;
  inst.angle = (inst.angle + st.speed * dt) % TAU;
  const p = w.player;
  const len = laserLength(st);
  const width = 0.55 * Math.sqrt(st.area);
  const n = Math.max(1, st.amount);
  const e = w.enemies;
  const q = w.queryEnemies(p.x, p.z, len + 3);
  const buf = w.qbuf;
  for (let b = 0; b < n; b++) {
    const a = inst.angle + (b * TAU) / n;
    const ux = Math.sin(a);
    const uz = Math.cos(a);
    for (let k = 0; k < q; k++) {
      const i = buf[k];
      if (!e.s.alive[i]) continue;
      const dx = e.x[i] - p.x;
      const dz = e.z[i] - p.z;
      const along = dx * ux + dz * uz;
      if (along < 0 || along > len + e.radius[i]) continue;
      const perp = Math.abs(dx * uz - dz * ux);
      if (perp > width + e.radius[i]) continue;
      if (!hitReady(w, i, inst.slot, 0.22)) continue;
      hitEnemy(w, i, st.damage, inst.slot, st.knockback, p.x, p.z, st.crit);
    }
  }
}

/** Explode uma mina/estilhaço do jogador. */
export function detonate(w: World, x: number, z: number, r: number, dmg: number, slot: number, crit: number, kb: number, color: number): void {
  blastAround(w, x, z, r, dmg, kb, slot, crit, color);
  w.fx.sfx('explode');
}
