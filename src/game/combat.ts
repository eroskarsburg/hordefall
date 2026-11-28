import { ENEMIES, ENEMY_INDEX, isBossLike } from '../content/enemies';
import { enemyScaling } from '../content/waves';
import {
  AR_BLAST, HIT_SLOTS, PK_STRAIGHT, PU_GOLD, PU_HEART, PU_MAGNET, PU_XP,
} from './stores';
import type { World } from './world';

// ---------------- Spawns ----------------

export function spawnEnemy(w: World, defIdx: number, x: number, z: number, elite = false): number {
  const e = w.enemies;
  const i = e.s.alloc();
  if (i < 0) return -1;
  const def = ENEMIES[defIdx];
  const sc = enemyScaling(w.time, w.player.level, w.endless);
  const eliteHp = elite ? 10 : 1;
  e.type[i] = defIdx;
  e.x[i] = e.px[i] = x;
  e.z[i] = e.pz[i] = z;
  e.y[i] = e.py[i] = w.terrain.height(x, z);
  e.kbx[i] = e.kbz[i] = 0;
  e.dvx[i] = e.dvz[i] = e.dashT[i] = 0;
  // Chefes escalam pela metade: a luta não deve virar esponja de dano.
  const isBoss = isBossLike(def);
  const hpMul = isBoss ? 1 + (sc.hp - 1) * 0.5 : sc.hp;
  e.maxHp[i] = e.hp[i] = def.hp * hpMul * eliteHp;
  // Chefes/vilões também escalam o dano pela metade: o perigo vem dos padrões, não de números.
  e.dmg[i] = def.damage * (isBoss ? 1 + (sc.dmg - 1) * 0.5 : sc.dmg) * (elite ? 1.5 : 1);
  e.speed[i] = def.speed * (elite ? 1.08 : 1) * w.rng.range(0.92, 1.08);
  e.radius[i] = def.radius * (elite ? 1.5 : 1);
  e.scale[i] = def.scale * (elite ? 1.6 : 1);
  e.flash[i] = 0;
  e.burnT[i] = e.burnDps[i] = e.burnTick[i] = 0;
  e.burnSlot[i] = -1;
  e.slowT[i] = e.slowAmt[i] = 0;
  e.atkT[i] = 0.5;
  e.stateT[i] = w.rng.range(1, 3);
  e.state[i] = 0;
  e.facing[i] = 0;
  e.phase[i] = w.rng.range(0, Math.PI * 2);
  e.elite[i] = elite ? 1 : 0;
  e.hitCd.fill(0, i * HIT_SLOTS, i * HIT_SLOTS + HIT_SLOTS);
  return i;
}

export function spawnEnemyById(w: World, id: string, x: number, z: number, elite = false): number {
  return spawnEnemy(w, ENEMY_INDEX[id], x, z, elite);
}

export function spawnProj(
  w: World, owner: number, kind: number, x: number, y: number, z: number, dirX: number, dirZ: number,
  speed: number, dmg: number, life: number, radius: number, pierce: number, slot: number, color: number,
  visual = 0, crit = 0, kb = 0, target = -1, aux = 0,
): number {
  const p = w.proj;
  const i = p.s.alloc();
  if (i < 0) return -1;
  const l = Math.hypot(dirX, dirZ) || 1;
  p.x[i] = p.px[i] = x;
  p.y[i] = p.py[i] = y;
  p.z[i] = p.pz[i] = z;
  p.vx[i] = (dirX / l) * speed;
  p.vz[i] = (dirZ / l) * speed;
  p.speed[i] = speed;
  p.dmg[i] = dmg;
  p.life[i] = life;
  p.t[i] = 0;
  p.aux[i] = aux;
  p.radius[i] = radius;
  p.pierce[i] = pierce;
  p.owner[i] = owner;
  p.kind[i] = kind;
  p.slot[i] = slot;
  p.target[i] = target;
  p.last0[i] = p.last1[i] = -1;
  p.color[i] = color;
  p.visual[i] = visual;
  p.crit[i] = crit;
  p.kb[i] = kb;
  return i;
}

export function spawnEnemyShot(w: World, x: number, y: number, z: number, dx: number, dz: number, speed: number, dmg: number, color = 0xff4fa0): void {
  spawnProj(w, 1, PK_STRAIGHT, x, y, z, dx, dz, speed, dmg, 4, 0.45, 0, -1, color);
}

export function spawnPickup(w: World, type: number, x: number, z: number, value: number): number {
  const g = w.pickups;
  const i = g.s.alloc();
  if (i < 0) return -1;
  g.type[i] = type;
  g.x[i] = g.px[i] = x + w.rng.range(-0.4, 0.4);
  g.z[i] = g.pz[i] = z + w.rng.range(-0.4, 0.4);
  g.y[i] = g.py[i] = w.terrain.height(g.x[i], g.z[i]) + 0.6;
  g.value[i] = value;
  g.attract[i] = 0;
  g.vel[i] = 0;
  g.age[i] = 0;
  return i;
}

export function spawnArea(
  w: World, kind: number, x: number, z: number, r: number, life: number, delay: number, dmg: number,
  slot: number, color: number, opts: { slow?: number; burn?: number; crit?: number; kb?: number; hurtsEnemies?: boolean } = {},
): number {
  const a = w.areas;
  const i = a.s.alloc();
  if (i < 0) return -1;
  a.kind[i] = kind;
  a.x[i] = x;
  a.z[i] = z;
  a.y[i] = w.terrain.height(x, z);
  a.r[i] = r;
  a.life[i] = a.maxLife[i] = life;
  a.delay[i] = a.maxDelay[i] = delay;
  a.dmg[i] = dmg;
  a.slot[i] = slot;
  a.color[i] = color;
  a.tickT[i] = 0;
  a.slow[i] = opts.slow ?? 0;
  a.burn[i] = opts.burn ?? 0;
  a.crit[i] = opts.crit ?? 0;
  a.kb[i] = opts.kb ?? 0;
  a.hurtsEnemies[i] = opts.hurtsEnemies ? 1 : 0;
  return i;
}

// ---------------- Dano ----------------

/** Pronto para acertar o inimigo `ei` pelo slot `slot`? Registra o próximo instante permitido. */
export function hitReady(w: World, ei: number, slot: number, cd: number): boolean {
  if (slot < 0) return true;
  const k = ei * HIT_SLOTS + slot;
  if (w.enemies.hitCd[k] > w.time) return false;
  w.enemies.hitCd[k] = w.time + cd;
  return true;
}

export function weaponIdForSlot(w: World, slot: number): string {
  return slot >= 0 && slot < w.player.weapons.length ? w.player.weapons[slot].def.id : 'ambiente';
}

/**
 * Aplica dano a um inimigo. Retorna o dano causado.
 * `critBonus` soma à chance de crítico do jogador; `canCrit=false` para DoTs.
 */
export function hitEnemy(
  w: World, i: number, base: number, slot: number, kb: number, fromX: number, fromZ: number,
  critBonus = 0, burn = 0, slow = 0, canCrit = true,
): number {
  const e = w.enemies;
  if (!e.s.alive[i]) return 0;
  const st = w.player.stats;
  let dmg = base;
  let crit = false;
  if (canCrit && w.rng.next() < st.get('critChance') + critBonus) {
    crit = true;
    dmg *= st.get('critDamage');
  }
  dmg *= w.rng.range(0.92, 1.08);
  const def = ENEMIES[e.type[i]];
  if (w.relic === 'holy_rosary' && (e.elite[i] || isBossLike(def))) dmg *= 1.3;
  e.hp[i] -= dmg;
  e.flash[i] = 0.09;

  if (kb > 0) {
    const res = e.elite[i] ? Math.max(def.kbResist, 0.6) : def.kbResist;
    const k = kb * (1 - res);
    if (k > 0) {
      let dx = e.x[i] - fromX;
      let dz = e.z[i] - fromZ;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      e.kbx[i] += dx * k * 2.2;
      e.kbz[i] += dz * k * 2.2;
    }
  }
  if (burn > 0) {
    e.burnT[i] = 3;
    if (burn > e.burnDps[i]) e.burnDps[i] = burn;
    e.burnSlot[i] = slot;
  }
  if (slow > 0) {
    e.slowT[i] = 0.6;
    if (slow > e.slowAmt[i]) e.slowAmt[i] = slow;
  }
  const ls = st.get('lifesteal');
  if (ls > 0 && w.rng.next() < ls) {
    const p = w.player;
    p.hp = Math.min(st.get('maxHp'), p.hp + 1);
  }

  const wid = weaponIdForSlot(w, slot);
  w.damageBy[wid] = (w.damageBy[wid] ?? 0) + dmg;
  w.fx.damage(e.x[i], e.y[i] + def.radius * e.scale[i] + 0.8, e.z[i], dmg, crit, i);
  if (crit) w.fx.sfx('crit');
  else w.fx.sfx('hit');
  if (e.hp[i] <= 0) killEnemy(w, i, slot);
  return dmg;
}

export function killEnemy(w: World, i: number, slot: number, dropLoot = true): void {
  const e = w.enemies;
  if (!e.s.alive[i]) return;
  const def = ENEMIES[e.type[i]];
  const x = e.x[i];
  const z = e.z[i];
  const elite = e.elite[i] === 1;
  const burning = e.burnT[i] > 0;
  e.s.release(i);
  w.player.kills++;
  const wid = weaponIdForSlot(w, slot);
  w.killsBy[wid] = (w.killsBy[wid] ?? 0) + 1;
  w.killsByEnemy[def.id] = (w.killsByEnemy[def.id] ?? 0) + 1;
  // sangue escuro + a cor da criatura
  w.fx.burst(x, e.y[i] + 0.6, z, 0x5a0008, elite || isBossLike(def) ? 30 : 4, 5);
  w.fx.burst(x, e.y[i] + 0.6, z, def.color, elite || isBossLike(def) ? 40 : 5, elite ? 9 : 6);
  w.fx.sfx('kill');

  // Relíquia da Mira: quem morre queimando explode.
  if (burning && w.relic === 'ember_heart' && w.emberBudget > 0) {
    w.emberBudget--;
    blastAround(w, x, z, 3.2, 10 * w.player.stats.get('damage'), 3, -1, 0, 0xff6d00);
  }

  if (dropLoot) {
    const xp = def.xp * (elite ? 12 : 1) * (w.bloodMoon > 0 ? 1.5 : 1);
    if (xp >= 100) {
      for (let k = 0; k < 10; k++) spawnPickup(w, PU_XP, x + w.rng.range(-3, 3), z + w.rng.range(-3, 3), xp / 10);
    } else spawnPickup(w, PU_XP, x, z, xp);
    const gg = w.player.stats.get('goldGain');
    if (w.rng.next() < 0.12) spawnPickup(w, PU_GOLD, x, z, Math.max(1, Math.round(w.rng.int(1, 4) * gg)));
    if (w.rng.next() < 0.012) spawnPickup(w, PU_HEART, x, z, 20);
    if (w.rng.next() < 0.0025) spawnPickup(w, PU_MAGNET, x, z, 0);
    if (elite) {
      for (let k = 0; k < 6; k++) spawnPickup(w, PU_GOLD, x + w.rng.range(-2, 2), z + w.rng.range(-2, 2), Math.round(3 * gg));
    }
  }

  if (def.splitInto) {
    for (let k = 0; k < 2; k++) {
      const a = w.rng.range(0, Math.PI * 2);
      spawnEnemyById(w, def.splitInto, x + Math.sin(a) * 1.2, z + Math.cos(a) * 1.2);
    }
  }

  if (def.id === 'mimic') {
    w.addChest(x, z, true, 'gold');
    w.fx.toast('O Mímico deixou o tesouro de verdade para trás.', 'good');
  }
  if (elite && !isBossLike(def)) {
    w.addChest(x, z, true, 'elite');
    w.fx.toast(`${def.name} de elite derrotado! Um baú gratuito apareceu.`, 'good');
    w.fx.hitstop(0.06);
  }

  if (def.behavior === 'miniboss' || def.behavior === 'villain') {
    if (def.behavior === 'miniboss') w.minibossKilled = true;
    if (def.id === 'reaper') w.reaperKilled = true;
    w.villainsKilled++;
    for (const l of w.terrain.lairs) if (l.state === 1 && l.villain === def.id) l.state = 2;
    w.addChest(x, z, true, 'gold');
    w.fx.toast(`${def.name} caiu! Um relicário apareceu.`, 'good');
    w.fx.sfx('villainDown');
    w.fx.shake(1.2);
    w.fx.hitstop(0.12);
    w.removeBoss(i);
  } else if (def.behavior === 'boss') {
    w.removeBoss(i);
    w.addChest(x + 3, z, true, 'gold');
    w.addChest(x - 3, z, true, 'gold');
    w.fx.shake(2);
    w.fx.hitstop(0.25);
    w.onBossDefeated();
  }
}

/** Dano ao jogador, já com armadura e i-frames. */
export function damagePlayer(w: World, amount: number, source = 'contato'): void {
  const p = w.player;
  if (p.iframes > 0 || w.state === 'dead' || w.godMode) return;
  const armor = p.stats.get('armor');
  const dmg = amount * (50 / (50 + Math.max(0, armor)));
  p.hp -= dmg;
  p.iframes = 0.12;
  p.hurtFlash = 0.25;
  w.damageTaken += dmg;
  w.damageFrom[source] = (w.damageFrom[source] ?? 0) + dmg;
  w.lastHitBy = source;
  w.fx.sfx('hurt');
  w.fx.shake(Math.min(1, 0.25 + dmg / 30));
  // Relíquia do Brann: devolve uma onda de choque.
  if (w.relic === 'martyr_shield' && w.time >= w.martyrT && p.hp > 0) {
    w.martyrT = w.time + 1;
    blastAround(w, p.x, p.z, 5, 12 * p.stats.get('damage') + amount * 1.5, 10, -1, 0, 0xffcc80);
  }
  if (p.hp <= 0) {
    if (p.revives > 0) {
      p.revives--;
      p.hp = p.stats.get('maxHp') * 0.5;
      p.iframes = 2.5;
      w.fx.toast('Segunda Chance!', 'good');
      w.fx.sfx('heal');
      blastAround(w, p.x, p.z, 14, 0, 30);
    } else {
      p.hp = 0;
      w.state = 'dead';
      w.fx.hitstop(0.3);
    }
  }
}

/** Explosão do jogador: dano em área + visual. */
export function blastAround(w: World, x: number, z: number, r: number, dmg: number, kb: number, slot = -1, crit = 0, color = 0xffffff): void {
  const n = w.queryEnemies(x, z, r + 3.5);
  const buf = w.qbuf;
  const e = w.enemies;
  for (let k = 0; k < n; k++) {
    const i = buf[k];
    if (!e.s.alive[i]) continue;
    const dx = e.x[i] - x;
    const dz = e.z[i] - z;
    const rr = r + e.radius[i];
    if (dx * dx + dz * dz > rr * rr) continue;
    if (dmg > 0) hitEnemy(w, i, dmg, slot, kb, x, z, crit);
    else {
      const l = Math.hypot(dx, dz) || 1;
      e.kbx[i] += (dx / l) * kb;
      e.kbz[i] += (dz / l) * kb;
    }
  }
  spawnArea(w, AR_BLAST, x, z, r, 0.35, 0, 0, -1, color);
  w.fx.burst(x, w.terrain.height(x, z) + 0.5, z, color, 14, 10);
}
