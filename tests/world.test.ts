import { describe, expect, it } from 'vitest';
import { SpatialHash } from '../src/core/spatial';
import { enemyScaling, xpForLevel, WAVES, segmentAt, segmentAvgHp } from '../src/content/waves';
import { STAGES } from '../src/content/stages';
import { RUN } from '../src/content/balance';
import { ENEMIES } from '../src/content/enemies';
import { ITEM_INDEX } from '../src/content/items';
import { addItem } from '../src/game/items';
import { CHARACTER_BY_ID, CHARACTERS } from '../src/content/characters';
import { World, TICK } from '../src/game/world';
import { MAP_HALF } from '../src/game/terrain';
import { EMPTY_INPUT, type InputFrame } from '../src/game/player';
import { migrate, defaultSave } from '../src/save/save';

describe('hash espacial', () => {
  it('encontra todos os pontos dentro do raio', () => {
    const n = 500;
    const xs = new Float32Array(n);
    const zs = new Float32Array(n);
    const alive = new Uint8Array(n).fill(1);
    for (let i = 0; i < n; i++) {
      xs[i] = Math.sin(i * 12.9898) * 90;
      zs[i] = Math.cos(i * 78.233) * 90;
    }
    alive[7] = 0;
    const h = new SpatialHash(4, -100, -100, 200, 200, n);
    h.build(n, xs, zs, alive);
    const out = new Int32Array(n);
    const q = h.query(10, -5, 20, out);
    const found = new Set(Array.from(out.slice(0, q)));
    for (let i = 0; i < n; i++) {
      if (Math.hypot(xs[i] - 10, zs[i] + 5) <= 20 && alive[i]) expect(found.has(i)).toBe(true);
    }
    expect(found.has(7)).toBe(false);
  });
});

describe('escalonamento', () => {
  it('vida derivada da linha de poder: cresce com o tempo e no modo infinito', () => {
    const ctx = (t: number, endlessSec = 0) => ({ t, playerLevel: 1, endlessSec, waves: WAVES, hpMult: 1, dmgMult: 1 });
    const a = enemyScaling(ctx(0));
    const b = enemyScaling(ctx(600));
    const c = enemyScaling(ctx(900, 300));
    const d = enemyScaling(ctx(900));
    expect(a.hp).toBeCloseTo(1);
    expect(b.hp).toBeGreaterThan(3);
    expect(c.hp).toBeGreaterThan(d.hp * 1.5);
    expect(b.dmg).toBeGreaterThan(a.dmg);
  });

  it('sem degraus: a vida que entra por segundo sobe suavemente minuto a minuto', () => {
    let prev = 0;
    // a partir do minuto 3: antes disso a linha de poder cresce rápido de propósito (montagem da build)
    for (let m = 3; m <= 15; m++) {
      const s = segmentAt(m + 0.5, WAVES);
      const inflow = s.rate * segmentAvgHp(s) * enemyScaling({ t: (m + 0.5) * 60, playerLevel: 1, endlessSec: 0, waves: WAVES, hpMult: 1, dmgMult: 1 }).hp;
      if (prev) expect(inflow / prev).toBeLessThan(1.9);
      prev = inflow;
    }
  });

  it('curva de XP é crescente', () => {
    for (let l = 1; l < 60; l++) expect(xpForLevel(l + 1)).toBeGreaterThan(xpForLevel(l));
  });
});

describe('save', () => {
  it('migra dados parciais', () => {
    const s = migrate({ essence: 50, options: { shake: 0 } });
    expect(s.essence).toBe(50);
    expect(s.options.shake).toBe(0);
    expect(s.options.sensitivity).toBe(1);
    expect(s.unlocked).toContain('kael');
  });

  it('dados inválidos viram save padrão', () => {
    expect(migrate('lixo')).toEqual(defaultSave());
  });
});

/** Bot simples: anda em círculos, dá dash e pula, escolhe a primeira opção. */
function simulate(world: World, seconds: number, moveScale = 1): void {
  const ticks = Math.round(seconds / TICK);
  for (let k = 0; k < ticks; k++) {
    const t = k * TICK;
    const input: InputFrame = {
      ...EMPTY_INPUT,
      mx: Math.sin(t * 0.4) * moveScale,
      mz: Math.cos(t * 0.4) * moveScale,
      jump: k % 90 === 0,
      dash: k % 150 === 0,
      interact: k % 30 === 0,
      aimX: Math.sin(t * 0.4),
      aimZ: Math.cos(t * 0.4),
    };
    if (world.state === 'levelup' || world.state === 'shrine') world.choose(0);
    if (world.state === 'victory') world.continueEndless();
    if (world.state === 'dead') return;
    world.step(input, TICK);
  }
}

describe('simulação da run', () => {
  it('roda alguns minutos sem quebrar, mata inimigos e sobe de nível', () => {
    const w = new World({ seed: 99, character: CHARACTER_BY_ID.kael });
    w.godMode = true;
    simulate(w, 240);
    expect(w.time).toBeGreaterThan(239);
    expect(w.player.kills).toBeGreaterThan(50);
    expect(w.player.level).toBeGreaterThan(5);
    expect(w.player.weapons.length).toBeGreaterThan(1);
    for (let i = 0; i < w.enemies.s.count; i++) {
      if (!w.enemies.s.alive[i]) continue;
      expect(Number.isFinite(w.enemies.x[i])).toBe(true);
      expect(Number.isFinite(w.enemies.hp[i])).toBe(true);
    }
    expect(Number.isFinite(w.player.x) && Number.isFinite(w.player.y)).toBe(true);
  });

  it('é determinística com a mesma seed', () => {
    const a = new World({ seed: 7, character: CHARACTER_BY_ID.kael });
    const b = new World({ seed: 7, character: CHARACTER_BY_ID.kael });
    a.godMode = b.godMode = true;
    simulate(a, 60);
    simulate(b, 60);
    expect(a.player.kills).toBe(b.player.kills);
    expect(a.player.x).toBe(b.player.x);
  });

  it('todas as armas e personagens funcionam', () => {
    for (const c of CHARACTERS) {
      const w = new World({ seed: 3, character: c });
      w.godMode = true;
      for (const id of ['orbit_blades', 'sun_halo', 'chain_spark', 'acid_pool', 'ricochet_disc', 'ember_breath', 'blast_seed', 'shard_rain', 'prism_beam', 'arcane_bolt']) {
        if (!w.player.weapons.some((x) => x.def.id === id) && w.player.weapons.length < 6) w.applyOption({ type: 'newWeapon', id, rarity: 0 });
      }
      simulate(w, 60, 0.15);
      expect(w.player.kills).toBeGreaterThan(20);
      expect(Object.keys(w.damageBy).length, `${c.id}: ${JSON.stringify(w.damageBy)} ${w.player.weapons.map((x) => x.def.id)}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('seis fases de 8 min: 3 inimigos + chefe cada, campeão e dois enxames nos marcos da rodada', () => {
    expect(STAGES.length).toBe(6);
    for (const s of STAGES) {
      expect(s.duration).toBe(RUN.roundSec);
      expect(new Set([s.enemies.a, s.enemies.b, s.enemies.c]).size).toBe(3);
      const ids = new Set(s.waves.flatMap((seg) => seg.mix.map((m) => m.id)));
      expect([...ids].sort()).toEqual([s.enemies.a, s.enemies.b, s.enemies.c].sort());
      expect(s.events.map((e) => [e.at, e.type])).toEqual([[RUN.timeline.champion, 'champion'], [RUN.timeline.hordeA, 'horde'], [RUN.timeline.hordeB, 'horde']]);
    }
    // dificuldade sobe a cada fase
    for (let k = 1; k < STAGES.length; k++) expect(STAGES[k].hpMult).toBeGreaterThan(STAGES[k - 1].hpMult);
    expect(STAGES[5].finalArena).toBe(true);
    expect(STAGES[4].terrain).toBe('abyss');
  });

  it('cada fase usa o seu mapa: abismo com lava nas fases 5–6, bioma em destaque nas outras', () => {
    const w5 = new World({ seed: 9, character: CHARACTER_BY_ID.kael, phase: 5 });
    expect(w5.terrain.abyss).toBe(true);
    expect(w5.stageDef.bossId).toBe('ash_mother');
    const w1 = new World({ seed: 9, character: CHARACTER_BY_ID.kael, phase: 1 });
    const w2 = new World({ seed: 9, character: CHARACTER_BY_ID.kael, phase: 2 });
    let s1 = 0;
    let s2 = 0;
    for (let x = -200; x <= 200; x += 20) for (let z = -200; z <= 200; z += 20) { s1 += w1.terrain.swampness(x, z); s2 += w2.terrain.swampness(x, z); }
    expect(s2).toBeGreaterThan(s1 * 1.5);
  });

  it('o campeão surge aos 2:24', () => {
    const w = new World({ seed: 21, character: CHARACTER_BY_ID.kael });
    w.godMode = true;
    w.time = RUN.timeline.champion - 1;
    simulate(w, 2, 0.2);
    let champ = false;
    for (let i = 0; i < w.enemies.s.count; i++) if (w.enemies.s.alive[i] && w.enemies.elite[i] === 2) champ = true;
    expect(champ).toBe(true);
  });

  it('portal invoca o chefe; derrotá-lo fecha a rodada como vitória (portal ou 10 s)', () => {
    const w = new World({ seed: 11, character: CHARACTER_BY_ID.kael });
    w.godMode = true;
    const pt = w.terrain.portal!;
    expect(Math.hypot(pt.x, pt.z)).toBeGreaterThanOrEqual(RUN.portalDist[0] - 1);
    w.time = 100;
    w.player.x = pt.x + 1;
    w.player.z = pt.z;
    w.player.y = w.terrain.height(pt.x + 1, pt.z);
    w.step({ ...EMPTY_INPUT, interact: true }, TICK);
    expect(w.portalState).toBe('boss');
    const boss = w.bosses.find((b) => b.kind === 'boss')!;
    expect(ENEMIES[w.enemies.type[boss.idx]].id).toBe('gravedigger');
    w.enemies.hp[boss.idx] = 1;
    for (let k = 0; k < 6000 && w.portalState !== 'open'; k++) {
      if (w.state === 'levelup' || w.state === 'shrine') w.choose(0);
      w.step(EMPTY_INPUT, TICK);
    }
    expect(w.portalState).toBe('open');
    expect(w.won).toBe(true);
    // sem atravessar: a rodada fecha sozinha em RUN.victoryDelay s
    for (let k = 0; k < (RUN.victoryDelay + 1) * 60 && w.state !== 'victory'; k++) {
      if (w.state === 'levelup' || w.state === 'shrine') w.choose(0);
      w.step(EMPTY_INPUT, TICK);
    }
    expect(w.state).toBe('victory');
    expect(w.summary().phase).toBe(1);
    expect(w.summary().nightWin).toBe(false);
  });

  it('aos 6:00 o chefe vem sozinho, perto do herói', () => {
    const w = new World({ seed: 12, character: CHARACTER_BY_ID.kael });
    w.godMode = true;
    w.time = RUN.timeline.boss - 0.5;
    w.spawner.eventIdx = w.stageDef.events.length;
    simulate(w, 1, 0);
    expect(w.portalState).toBe('boss');
    const b = w.bosses.find((x) => x.kind === 'boss')!;
    expect(Math.hypot(w.enemies.x[b.idx] - w.player.x, w.enemies.z[b.idx] - w.player.z)).toBeLessThan(40);
  });

  it('cronômetro zerado: Noite Sem Fim, chefe enfurecido e assombrações a partir de +1 min', () => {
    const w = new World({ seed: 13, character: CHARACTER_BY_ID.kael });
    w.godMode = true;
    w.time = RUN.timeline.boss + 1;
    w.spawner.eventIdx = w.stageDef.events.length;
    simulate(w, 0.5, 0);
    const b = w.bosses.find((x) => x.kind === 'boss')!;
    w.enemies.hp[b.idx] = w.enemies.maxHp[b.idx] = 1e9;
    const dmg0 = w.enemies.dmg[b.idx];
    w.time = RUN.roundSec - 0.5;
    simulate(w, 1, 0);
    expect(w.endless).toBe(true);
    expect(w.remaining).toBeLessThan(0);
    expect(w.enemies.dmg[b.idx]).toBeCloseTo(dmg0 * RUN.bossEnrage.dmg, 3);
    const shade = ENEMIES.findIndex((e) => e.id === 'shade');
    const count = () => { let n = 0; for (let i = 0; i < w.enemies.s.count; i++) if (w.enemies.s.alive[i] && w.enemies.type[i] === shade) n++; return n; };
    const before = count();
    w.time = RUN.roundSec + RUN.hauntAtSec[0] + 1;
    simulate(w, 5, 0.2);
    expect(count()).toBeGreaterThan(before);
    expect(w.scalingCtx().endlessSec).toBeGreaterThan(60);
  });

  it('fase 6: o portal leva à arena; o chefe final fica protegido até os altares; derrotá-lo vence', () => {
    const w = new World({ seed: 14, character: CHARACTER_BY_ID.kael, phase: 6 });
    w.godMode = true;
    expect(w.stageDef.finalArena).toBe(true);
    w.usePortal();
    expect(w.arena).toBe(true);
    expect(w.terrain.layout).toBe('arena');
    expect(w.remaining).toBeCloseTo(RUN.arenaSec, 0);
    const boss = w.bosses.find((b) => b.kind === 'boss')!;
    expect(ENEMIES[w.enemies.type[boss.idx]].id).toBe('crowned_reaper');
    w.enemies.hp[boss.idx] = w.enemies.maxHp[boss.idx] * 0.6;
    w.step(EMPTY_INPUT, TICK);
    expect(w.bossWarded).toBe(true);
    expect(w.altars.length).toBe(RUN.altars);
    for (const a of [...w.altars]) {
      for (let k = 0; k < Math.ceil(RUN.altarSec * 60) + 2; k++) {
        if (w.state === 'levelup' || w.state === 'shrine') w.choose(0);
        w.player.x = w.player.px = a.x;
        w.player.z = w.player.pz = a.z;
        w.step(EMPTY_INPUT, TICK);
      }
    }
    expect(w.bossWarded).toBe(false);
    expect(w.enemies.immuneT[boss.idx]).toBe(0);
    boss.phase = 2; // já passou pela última proteção
    w.enemies.hp[boss.idx] = 1;
    for (let k = 0; k < 6000 && !w.won; k++) {
      if (w.state === 'levelup' || w.state === 'shrine') w.choose(0);
      w.step(EMPTY_INPUT, TICK);
    }
    expect(w.won).toBe(true);
    expect(w.state).toBe('victory');
  });

  it('névoa do mapa: revela em volta do herói e zera ao entrar na arena', () => {
    const w = new World({ seed: 31, character: CHARACTER_BY_ID.kael, phase: 6 });
    w.godMode = true;
    simulate(w, 1, 0);
    expect(w.isExplored(0, 0)).toBe(true);
    expect(w.isExplored(MAP_HALF - 5, MAP_HALF - 5)).toBe(false);
    w.player.x = 120;
    w.player.z = -80;
    simulate(w, 0.5, 0);
    expect(w.isExplored(120, -80)).toBe(true);
    w.enterArena();
    expect(w.isExplored(120, -80)).toBe(false);
  });

  it('continuar depois da vitória liga o Enxame Final', () => {
    const w = new World({ seed: 13, character: CHARACTER_BY_ID.kael });
    w.time = 100;
    w.state = 'victory';
    w.continueEndless();
    expect(w.endless).toBe(true);
    expect(w.state).toBe('playing');
  });

  it('itens: baú dá item e o item muda o jogo (Coroa do Eclipse dobra o XP)', () => {
    const w = new World({ seed: 14, character: CHARACTER_BY_ID.kael });
    const xp0 = w.player.stats.get('xpGain');
    addItem(w, 'eclipse_crown');
    expect(w.player.stats.get('xpGain')).toBeGreaterThan(xp0 * 1.9);
    addItem(w, 'eclipse_crown');
    expect(w.itemCounts[ITEM_INDEX.eclipse_crown]).toBe(1);
    w.player.gold = 9999;
    w.addChest(20, 20, false, 'gold');
    const before = w.itemCounts.reduce((a, b) => a + b, 0);
    w.openChest(w.terrain.chests.length - 1);
    expect(w.itemCounts.reduce((a, b) => a + b, 0)).toBeGreaterThan(before);
  });

  it('Mãos da Cova: ficar parado faz a terra atacar', () => {
    const w = new World({ seed: 15, character: CHARACTER_BY_ID.brann });
    w.godMode = true;
    w.time = 125; // depois de STILLNESS.fromMin e antes do 1º minichefe (2:24)
    let hands = 0;
    for (let k = 0; k < 10 * 60; k++) {
      w.step(EMPTY_INPUT, TICK);
      if (w.state !== 'playing') w.choose(0);
      for (let i = 0; i < w.areas.s.count; i++) if (w.areas.s.alive[i] && w.areas.src[i] === 2) hands++;
    }
    expect(w.stillT).toBeGreaterThan(3);
    expect(hands).toBeGreaterThan(0);
  });

  it('mercador vende itens por ouro', () => {
    const w = new World({ seed: 16, character: CHARACTER_BY_ID.kael });
    const idx = w.terrain.sites.findIndex((s) => s.kind === 'merchant');
    expect(idx).toBeGreaterThanOrEqual(0);
    w.player.gold = 5000;
    w.openMerchant(idx);
    expect(w.state).toBe('merchant');
    expect(w.options.length).toBe(3);
    w.choose(0);
    expect(w.options[0].sold).toBe(true);
    expect(w.player.gold).toBeLessThan(5000);
    w.skip();
    expect(w.state).toBe('playing');
  });

  it('evolui arma ao abrir baú com requisitos', () => {
    const w = new World({ seed: 5, character: CHARACTER_BY_ID.kael });
    const inst = w.player.weapons[0];
    for (let k = 0; k < 4; k++) w.applyOption({ type: 'weaponUp', id: 'arcane_bolt', rarity: 0 });
    expect(inst.level).toBe(5);
    w.applyOption({ type: 'newPassive', id: 'amount', rarity: 0 });
    w.addChest(0, 0, true);
    w.openChest(w.terrain.chests.length - 1);
    expect(inst.def.id).toBe('arcane_storm');
    expect(w.evolutions).toBe(1);
  });

  it('mapa com metade da área anterior (densidade igual), baús variados, covis e locais', () => {
    const w = new World({ seed: 21, character: CHARACTER_BY_ID.kael });
    const t = w.terrain;
    expect(MAP_HALF * 2).toBeLessThan(500);
    expect(t.obstacles.length).toBeGreaterThan(250);
    expect(t.lairs.length).toBe(1); // um covil por fase
    expect(new Set(t.chests.map((c) => c.kind)).size).toBeGreaterThanOrEqual(4);
    expect(t.sites.some((s) => s.kind === 'campfire')).toBe(true);
    expect(t.sites.some((s) => s.kind === 'altar')).toBe(true);
  });

  it('covil desperta o vilão e derrotá-lo dá um relicário', () => {
    const w = new World({ seed: 8, character: CHARACTER_BY_ID.kael });
    w.godMode = true;
    const l = w.terrain.lairs[0];
    w.player.x = l.x + 20;
    w.player.z = l.z;
    simulate(w, 0.2, 0);
    expect(l.state).toBe(1);
    const b = w.bosses.find((x) => x.kind === 'villain')!;
    expect(b).toBeTruthy();
    const chests = w.terrain.chests.length;
    w.enemies.hp[b.idx] = 1;
    for (let k = 0; k < 100 && l.state !== 2; k++) simulate(w, 0.1, 0);
    expect(l.state).toBe(2);
    expect(w.villainsKilled).toBe(1);
    expect(w.terrain.chests.slice(chests).some((c) => c.kind === 'gold')).toBe(true);
  });

  it('mímico acorda ao abrir o baú', () => {
    const w = new World({ seed: 4, character: CHARACTER_BY_ID.kael });
    w.addChest(30, 30, false, 'mimic');
    const before = w.enemies.s.aliveCount;
    w.player.gold = 999;
    w.openChest(w.terrain.chests.length - 1);
    expect(w.enemies.s.aliveCount).toBe(before + 1);
  });

  it('todas as habilidades ativas funcionam', () => {
    for (const c of CHARACTERS) {
      const w = new World({ seed: 2, character: c });
      w.godMode = true;
      simulate(w, 20, 0.2);
      w.abilityCd = 0;
      simulate(w, 0.05, 0.2);
      const input = { ...EMPTY_INPUT, ability: true };
      w.step(input, TICK);
      expect(w.abilityCd, c.id).toBeGreaterThan(5);
    }
  });

  it('todo inimigo tem categoria e lore', () => {
    for (const e of ENEMIES) {
      expect(e.category).toBeTruthy();
      expect(e.lore.length).toBeGreaterThan(10);
    }
  });

  it('jogador morre sem god mode', () => {
    const w = new World({ seed: 1, character: CHARACTER_BY_ID.mira });
    w.player.hp = 1;
    w.time = 400;
    simulate(w, 120);
    expect(w.state).toBe('dead');
  });
});
