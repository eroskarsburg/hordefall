import { TIPS } from './content/tips';
import { adaptiveFor, curveAt, eliteChance } from './game/scaling';
import { POWER_INDEX } from './content/balance';
import { WEAPON_BY_ID } from './content/weapons';
import { makeWeapon } from './game/weapons';
import './ui/style.css';
import { Sfx } from './audio/sfx';
import { Input } from './core/input';
import { scaleModifier, type Modifier } from './core/stats';
import { ACHIEVEMENTS } from './content/achievements';
import { ESSENCE, PRESTIGE, RUN } from './content/balance';
import { PRESTIGE_PERKS } from './content/meta';
import { LAST_STAGE } from './content/stages';
import { CHARACTERS, CHARACTER_BY_ID } from './content/characters';
import { ENEMIES } from './content/enemies';
import { ITEMS, STARTER_ITEMS } from './content/items';
import { BASE_BANISHES, BASE_REROLLS, BASE_SKIPS, SHOP, SHOP_BY_ID, shopCost } from './content/meta';
import { spawnEnemyById } from './game/combat';
import type { FxSink } from './game/fx';
import { addItem, availableItems } from './game/items';
import { EMPTY_INPUT, type InputFrame } from './game/player';
import { autopilot } from './game/autopilot';
import { TICK, World } from './game/world';
import { Overlay } from './render/overlay';
import { GameRenderer } from './render/renderer';
import { loadAssets } from './render/assets';
import { PortraitStudio } from './render/portraitStudio';
import { loadSave, writeSave, type Options } from './save/save';
import { THEME, applyTheme } from './ui/theme';
import { UI, type ResultData } from './ui/ui';
import { MoveHud } from './ui/moveHud';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const params = new URLSearchParams(location.search);

applyTheme();
const save = loadSave();
const renderer = new GameRenderer(canvas);
const overlay = new Overlay(document.getElementById('overlay') as HTMLCanvasElement);
const sfx = new Sfx();
const input = new Input(canvas);

type Mode = 'menu' | 'run' | 'paused';
let mode: Mode = 'menu';
let world: World | null = null;
let acc = 0;
let hitstop = 0;
/** Câmera lenta do level up (segundos reais restantes). */
let slowMo = 0;
let shownState = '';
let shownStage = 1;
let debugOn = params.has('debug');
let devOn = params.has('dev');
let fpsAcc = 0;
let fpsFrames = 0;
let fps = 0;
let ticksThisSecond = 0;
let tps = 0;
let heartT = 0;
let lastResult: ResultData | null = null;
/** Resolução dinâmica: média do tempo de quadro e segundos seguidos com folga. */
const autoRes = { ema: 1 / 60, t: 0, calm: 0 };
/** `?movetest`: pista plana com rampas, sem inimigos, com painel de movimento. */
const moveTest = params.has('movetest');
let moveHud: MoveHud | null = null;

const fx: FxSink = {
  damage: (x, y, z, a, kind, e) => overlay.addFloat(x, y, z, a, kind, e),
  burst: (x, y, z, color, n, speed) => renderer.particles.spawn(x, y, z, color, save.options.quality === 'low' ? Math.ceil(n / 2) : n, speed),
  lightning: (x0, y0, z0, x1, y1, z1, c) => renderer.lightning.add(x0, y0, z0, x1, y1, z1, c),
  cone: (x, y, z, a, r, c) => renderer.cone(x, y, z, a, r, c),
  spell: (id, x, y, z, r, c) => renderer.spell(id, x, y, z, r, c),
  areaFired: (kind, art, slot, x, y, z, r, c) => renderer.areaFired(kind, art, slot, x, y, z, r, c),
  sfx: (n, combo) => sfx.play(n, combo),
  shake: (a) => renderer.shake(a),
  hitstop: (s) => {
    hitstop = Math.max(hitstop, s);
  },
  toast: (t, k) => ui.toast(t, k),
  levelUp: () => {
    slowMo = THEME.time.levelUpSlowMoSec;
    sfx.play('levelup');
    ui.levelUpFx();
    if (world) renderer.shockwave(world.player.x, world.player.y, world.player.z, 0xffd54f);
  },
  itemGet: (id) => {
    ui.itemBanner(id);
    sfx.play('itemGet', ITEMS.find((i) => i.id === id)?.rarity ?? 0);
  },
  playerHit: (amount) => {
    ui.playerHit();
    if (world) overlay.addFloat(world.player.x, world.player.y + 2.4, world.player.z, amount, 4);
  },
};

// ---------------- Ações da UI ----------------

const ui = new UI({
  play: (id) => startRun(id),
  buyShop: (id) => {
    const def = SHOP_BY_ID[id];
    const lvl = save.shop[id] ?? 0;
    const cost = shopCost(def, lvl);
    if (lvl >= def.maxLevel || save.essence < cost) return;
    save.essence -= cost;
    save.shop[id] = lvl + 1;
    writeSave(save);
    sfx.play('chest');
    ui.progress(save);
  },
  buyChar: (id) => {
    const c = CHARACTER_BY_ID[id];
    if (!c.unlock.cost || save.essence < c.unlock.cost || save.unlocked.includes(id)) return;
    save.essence -= c.unlock.cost;
    save.unlocked.push(id);
    writeSave(save);
    sfx.play('evolve');
    ui.chars(save);
  },
  setOption: (key, value) => setOption(key, value),
  resume: () => resume(),
  openMap: () => {
    if (!world) return;
    if (mode === 'run') pause();
    if (mode === 'paused') ui.mapView(world);
  },
  quitRun: () => endRun(),
  choose: (i) => {
    world?.choose(i);
    afterModal();
  },
  reroll: () => {
    world?.reroll();
    if (world) refreshModal(world);
  },
  banish: (i) => {
    world?.banish(i);
    if (world) ui.levelUp(world);
  },
  skip: () => {
    world?.skip();
    afterModal();
  },
  continueEndless: () => {
    world?.continueEndless();
    shownState = '';
    ui.hideScreens();
    input.lock();
  },
  /** Depois do resultado de uma fase vencida: joga a próxima com o mesmo herói. */
  nextStage: () => {
    const s = lastResult?.summary;
    if (!s) return;
    save.phaseSel = Math.min(save.phaseMax, s.phase + 1);
    writeSave(save);
    startRun(s.character);
  },
  setPhase: (n: number) => {
    if (n > save.phaseMax) return;
    save.phaseSel = n;
    writeSave(save);
    ui.chars(save);
  },
  /** Ascender: depois de vencer a fase 6, volta à fase 1 com +1 de prestígio e +1 selo. */
  ascend: () => {
    if (!save.phasesBeaten.includes(LAST_STAGE) || save.prestige >= PRESTIGE.max) return;
    save.prestige++;
    save.seals++;
    save.phaseMax = 1;
    save.phaseSel = 1;
    save.phasesBeaten = [];
    writeSave(save);
    sfx.play('levelup');
    ui.toast(`Prestígio ${save.prestige}! As fases recomeçam, mais fortes. +1 Selo.`, 'boss');
    ui.chars(save);
  },
  buyPerk: (id: string) => {
    const def = PRESTIGE_PERKS.find((p) => p.id === id);
    const lvl = save.perks[id] ?? 0;
    if (!def || lvl >= def.max || save.seals < 1) return;
    save.seals--;
    save.perks[id] = lvl + 1;
    writeSave(save);
    sfx.play('gold');
    ui.chars(save);
  },
  endVictory: () => endRun(),
  hover: () => sfx.play('uiHover'),
  click: () => {
    sfx.unlock();
    sfx.play('uiConfirm');
  },
  rebind: (id, code) => {
    save.options.keys = { ...save.options.keys, [id]: code };
    writeSave(save);
    applyOptions();
    ui.options(save.options, ui.optionsBack, 'controls');
  },
  resetKeys: () => {
    save.options.keys = {};
    writeSave(save);
    applyOptions();
    ui.options(save.options, ui.optionsBack, 'controls');
  },
});

ui.onHeal = (amount) => {
  if (world) overlay.addFloat(world.player.x, world.player.y + 2.6, world.player.z, amount, 3);
  renderer.particles.spawn(world?.player.x ?? 0, (world?.player.y ?? 0) + 1, world?.player.z ?? 0, 0x4cff8f, 10, 3);
};

ui.navCb = (v) => {
  if (v !== ui.screen) sfx.play('uiOpen');
  if (v === 'menu') ui.menu(save);
  else if (v === 'chars') ui.chars(save);
  else if (v === 'gallery') ui.chars(save, true);
  else if (v === 'progress') ui.progress(save);
  else if (v === 'quitgame') ui.farewell();
  else if (v === 'shop') ui.shop(save);
  else if (v === 'bestiary') ui.bestiary(save);
  else if (v === 'credits') ui.credits();
  else if (v === 'ach') ui.achievements(save);
  else if (v.startsWith('options')) ui.options(save.options, 'menu', v.split(':')[1]);
  else if (v.startsWith('pause-options')) ui.options(save.options, 'pause', v.split(':')[1]);
  else if (v === 'pause' && world) ui.pause(world, save.options);
};

function setOption<K extends keyof Options>(key: K, value: Options[K]): void {
  save.options[key] = value;
  writeSave(save);
  applyOptions();
}

function applyOptions(): void {
  const o = save.options;
  sfx.setVolume(o.masterVolume, o.sfxVolume, o.musicVolume, o.uiVolume);
  renderer.shakeScale = o.reduceFlashes ? Math.min(o.shake, 0.4) : o.shake;
  overlay.enabled = o.damageNumbers;
  renderer.renderScale = o.renderScale;
  renderer.setQuality(o.quality);
  renderer.setBloom(o.reduceFlashes ? o.bloom * 0.5 : o.bloom);
  renderer.vfx.fx.density = o.particles;
  input.setBindings(o.keys);
  const root = document.documentElement;
  root.style.setProperty('--ui-scale', String(o.uiScale));
  (document.getElementById('game') as HTMLElement).style.filter = [
    o.brightness !== 1 ? `brightness(${o.brightness})` : '',
    o.colorblind !== 'off' ? `url(#cb-${o.colorblind})` : '',
  ].join(' ').trim();
  document.body.classList.toggle('no-flash', o.reduceFlashes);
  document.getElementById('fps')!.classList.toggle('hidden', !o.showFps);
  const fs = !!document.fullscreenElement;
  if (o.fullscreen !== fs) {
    if (o.fullscreen) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  }
  if (world) world.manualAim = o.manualAim;
}

// ---------------- Carregamento dos modelos ----------------

// dicas e lore girando enquanto os modelos carregam
const tipEl = document.getElementById('loadTip') as HTMLElement;
const showTip = () => {
  const t = TIPS[Math.floor(Math.random() * TIPS.length)];
  tipEl.innerHTML = `<b>${t.kind === 'dica' ? 'DICA' : 'LORE'}</b>${t.text}`;
};
showTip();
const tipTimer = window.setInterval(showTip, 4000);

let assetsReady = false;
let pendingPlay: string | null = null;
loadAssets((p) => {
  const pct = `${Math.round(p * 100)}%`;
  (document.getElementById('loadFill') as HTMLElement).style.width = pct;
  (document.getElementById('loadPct') as HTMLElement).textContent = pct;
})
  .then((a) => {
    renderer.setAssets(a);
    renderer.ravens.onTakeoff = () => sfx.play('caw');
    if (renderer.menu) {
      renderer.menu.onThunder = () => sfx.play('thunder');
      renderer.menu.setHero(ui.selChar);
    }
    renderer.vfx.fx.density = save.options.particles;
    const studio = new PortraitStudio(a);
    ui.portraits = { enemy: (d) => studio.enemy(d), hero: (id, c, bust) => studio.hero(id, c, bust) };
    assetsReady = true;
    window.clearInterval(tipTimer);
    document.getElementById('loading')?.remove();
    if (pendingPlay) startRun(pendingPlay);
    else if (ui.screen) ui.navCb?.(ui.screen);
  })
  .catch((err) => {
    console.error(err);
    const l = document.querySelector('#loading .lbl');
    if (l) l.textContent = 'Falha ao carregar os modelos. Recarregue a página.';
  });

// ---------------- Fluxo da run ----------------

function metaMods(): Modifier[] {
  const mods: Modifier[] = [];
  for (const s of SHOP) {
    const lvl = save.shop[s.id] ?? 0;
    if (lvl > 0 && s.mods) for (const m of s.mods) mods.push(scaleModifier(m, lvl));
  }
  return mods;
}

function startRun(charId: string): void {
  if (!assetsReady) {
    pendingPlay = charId;
    ui.toast('Ainda carregando os modelos…', 'info');
    return;
  }
  pendingPlay = null;
  sfx.unlock();
  const character = CHARACTER_BY_ID[charId] ?? CHARACTERS[0];
  const seed = params.has('seed') ? Number(params.get('seed')) : (Math.random() * 2 ** 32) >>> 0;
  world = new World({
    seed,
    character,
    fx,
    metaMods: metaMods(),
    rerolls: BASE_REROLLS + (save.shop.reroll ?? 0),
    banishes: BASE_BANISHES + (save.shop.banish ?? 0),
    skips: BASE_SKIPS + (save.shop.skip ?? 0),
    revives: save.shop.revive ?? 0,
    prestige: params.has('prestige') ? Number(params.get('prestige')) : save.prestige,
    phase: params.has('phase') ? Number(params.get('phase')) : params.has('arena') ? 6 : save.phaseSel,
    movetest: moveTest,
  });
  world.manualAim = save.options.manualAim;
  // Passivas de prestígio (selos)
  const perk = (id: string) => save.perks[id] ?? 0;
  world.freezeCdFlat += 1.5 * perk('early_winter');
  if (perk('ancestral_luck')) world.addStats({ stat: 'luck', flat: 0.08 * perk('ancestral_luck') });
  if (perk('trained_eye')) world.addStats({ stat: 'xpGain', pct: 0.06 * perk('trained_eye') });
  world.player.gold += 40 * perk('rich_start');
  world.player.rerolls += perk('second_wind');
  ui.pilotBonus = 2 * perk('fine_pilot');
  // itens fora do pool até a tarefa liberar; recarga do gelo ganha em tarefas
  world.lockedItems = new Set(ITEMS.filter((d) => !STARTER_ITEMS.includes(d.id) && !save.tasks.items.includes(d.id)).map((d) => d.id));
  world.freezeCdFlat += save.tasks.freezeCdr;
  if (params.has('god') || moveTest) world.godMode = true;
  if (moveTest) moveHud ??= new MoveHud();
  if (params.has('stress')) {
    world.spawner.stressTarget = Number(params.get('stress')) || 600;
    world.godMode = true;
  }
  if (params.has('time')) skipTo(world, Number(params.get('time')));
  // ?weapons=arcane_storm,soul_swamp — começa com essas armas no nível máximo (testar arte/DPS)
  if (params.has('weapons')) {
    const ids = params.get('weapons')!.split(',').filter((id) => WEAPON_BY_ID[id]).slice(0, 6);
    if (ids.length) {
      world.player.weapons = ids.map((id, k) => {
        const inst = makeWeapon(WEAPON_BY_ID[id], k);
        const def = WEAPON_BY_ID[id];
        const bonus = inst.bonus as unknown as Record<string, number>;
        for (; inst.level < def.maxLevel; inst.level++) for (const [key, v] of Object.entries(def.perLevel)) bonus[key] = (bonus[key] ?? 0) + (v as number);
        return inst;
      });
    }
  }
  // ?phase=N começa na fase N; ?arena vai direto à arena da fase 6 (testar conteúdo)
  if (params.has('arena')) world.enterArena();
  renderer.attach(world);
  shownStage = world.stageVersion;
  overlay.clear();
  ui.clearToasts();
  ui.hideScreens();
  ui.setHud(true);
  mode = 'run';
  sfx.setMusic('run');
  shownState = '';
  acc = 0;
  hitstop = 0;
  input.clearEdges();
  input.lock();
  ui.toast(`${character.name} acende a lanterna. Sobreviva até o amanhecer.`, 'info');
  if (world.prestige > 0) ui.toast(`Prestígio ${world.prestige}`, 'boss');
}

/** Pula o tempo do ato (eventos anteriores são ignorados). */
function skipTo(w: World, t: number): void {
  w.time = t;
  const evs = w.stageDef.events;
  while (w.spawner.eventIdx < evs.length && evs[w.spawner.eventIdx].at < t) w.spawner.eventIdx++;
}

function pause(): void {
  if (mode !== 'run' || !world || world.state !== 'playing') return;
  mode = 'paused';
  input.unlock();
  ui.pause(world, save.options);
}

function resume(): void {
  if (!world) return;
  mode = 'run';
  sfx.setMusic('run');
  ui.hideScreens();
  input.clearEdges();
  input.lock();
}

function refreshModal(w: World): void {
  if (w.state === 'merchant') ui.merchant(w);
  else ui.levelUp(w);
}

function afterModal(): void {
  if (!world) return;
  if (world.state === 'playing') {
    shownState = '';
    ui.hideScreens();
    input.clearEdges();
    input.lock();
  } else if (world.state === 'levelup' || world.state === 'shrine' || world.state === 'merchant') {
    refreshModal(world);
  }
}

function endRun(): void {
  if (!world) return;
  const s = world.summary();
  // Essência (fórmula em balance.ts → ESSENCE)
  const raw = Math.min(s.gold, ESSENCE.goldCap) * ESSENCE.perGold + s.kills / ESSENCE.killsPer + (s.seconds / 60) * ESSENCE.perMinute;
  // Enxame Final: quanto mais tempo sobrevivendo depois do zero, mais essência (com teto)
  const overtime = Math.min(RUN.overtimeEssenceCap * s.nightEssenceMult, 1 + (s.overtimeSec / 60) * RUN.overtimeEssencePerMin * s.nightEssenceMult);
  // vitória dá bônus só se o chefe caiu antes da Noite; fases mais altas pagam mais
  const essence = Math.floor(raw * overtime * s.sacrificeEssence * (s.won && !s.nightWin ? ESSENCE.winMult : 1) * (1 + (s.phase - 1) * ESSENCE.perPhase) * (1 + s.prestige * PRESTIGE.essence));
  let bonus = 0;
  const newAch: string[] = [];
  // Tarefas (content/achievements.ts): essência única, itens, selos e recarga do gelo
  const T = save.tasks;
  T.shatters += s.shatters;
  if (s.won) T.recentWins = [...T.recentWins, { phase: s.phase, pilot: `${s.pilot.approach}/${s.pilot.safety}/${s.pilot.target}` }].slice(-5);
  const ctx = { prestige: save.prestige, heroesUnlocked: save.unlocked.length, heroesTotal: CHARACTERS.length, shatterTotal: T.shatters, recentWins: T.recentWins };
  for (const a of ACHIEVEMENTS) {
    if (!save.achievements.includes(a.id) && a.check(s, ctx)) {
      save.achievements.push(a.id);
      newAch.push(a.id);
      bonus += a.essence;
      if (a.unlockItem && !T.items.includes(a.unlockItem)) T.items.push(a.unlockItem);
      if (a.seals) save.seals += a.seals;
      if (a.freezeCdr) T.freezeCdr += a.freezeCdr;
    }
  }
  const unlockedChars: string[] = [];
  for (const c of CHARACTERS) {
    if (!save.unlocked.includes(c.id) && c.unlock.achievement && save.achievements.includes(c.unlock.achievement)) {
      save.unlocked.push(c.id);
      unlockedChars.push(c.id);
    }
  }
  // vencer o Ato I num nível de pesadelo libera o próximo
  // fase vencida libera a próxima
  if (s.won) {
    if (!save.phasesBeaten.includes(s.phase)) save.phasesBeaten.push(s.phase);
    save.phaseMax = Math.max(save.phaseMax, Math.min(LAST_STAGE, s.phase + 1));
  }
  save.essence += essence + bonus;
  for (const [id, n] of Object.entries(s.killsByEnemy)) save.bestiary[id] = (save.bestiary[id] ?? 0) + n;
  save.totals.runs++;
  save.totals.kills += s.kills;
  if (s.won) save.totals.wins++;
  save.best.seconds = Math.max(save.best.seconds, s.seconds);
  save.best.kills = Math.max(save.best.kills, s.kills);
  save.best.level = Math.max(save.best.level, s.level);
  const cause = world.state === 'dead' ? world.lastHitBy : '';
  // Registro da run (estatísticas para balanceamento; também no console)
  const entry = { at: Date.now(), char: s.character, seconds: Math.round(s.seconds), level: s.level, stage: s.stage, acts: s.acts, kills: s.kills, cause, prestige: s.prestige, dmg: Object.fromEntries(Object.entries(s.damageByWeapon).map(([k, v]) => [k, Math.round(v)])) };
  save.runLog.push(entry);
  save.runLog = save.runLog.slice(-30);
  console.info('[hordefall] run', entry);
  writeSave(save);

  lastResult = { summary: s, essence: essence + bonus, newAchievements: newAch, unlockedChars, killedBy: cause };
  mode = 'menu';
  sfx.setMusic('menu');
  input.unlock();
  ui.setHud(false);
  ui.results(lastResult);
}

document.addEventListener('pointerlockchange', () => {
  if (!input.locked && mode === 'run' && world?.state === 'playing') pause();
});

canvas.addEventListener('click', () => {
  sfx.unlock();
  if (mode === 'run' && world?.state === 'playing') input.lock();
});

window.addEventListener('resize', () => {
  renderer.resize();
  overlay.resize();
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'F4') {
    devOn = !devOn;
    e.preventDefault();
  }
});

// ---------------- Painel de desenvolvedor (F4 ou ?dev) ----------------

const devEl = document.getElementById('devPanel') as HTMLElement;
let devBuilt = false;
let devText: HTMLElement | null = null;

function buildDev(): void {
  devBuilt = true;
  const acts: [string, (w: World) => void][] = [
    ['+1 nível', (w) => w.addXp(w.player.xpNext - w.player.xp + 0.01)],
    ['+500 ouro', (w) => (w.player.gold += 500)],
    ['Item aleatório', (w) => {
      const pool = availableItems(w);
      if (pool.length) {
        const it = pool[Math.floor(Math.random() * pool.length)];
        addItem(w, it.id);
        fx.itemGet(it.id);
      }
    }],
    ['Item lendário', (w) => {
      const pool = availableItems(w).filter((i) => i.rarity === 4);
      if (pool.length) {
        const it = pool[Math.floor(Math.random() * pool.length)];
        addItem(w, it.id);
        fx.itemGet(it.id);
      }
    }],
    ['Spawn 50', (w) => {
      const mix = w.stageDef.waves[Math.min(w.stageDef.waves.length - 1, Math.floor(w.time / 120))].mix;
      for (let k = 0; k < 50; k++) {
        const [x, z] = w.spawner.ringPos(w, 14, 26);
        spawnEnemyById(w, mix[k % mix.length].id, x, z);
      }
    }],
    ['Elite', (w) => {
      const [x, z] = w.spawner.ringPos(w, 14, 20);
      spawnEnemyById(w, w.stageDef.waves[3].mix[0].id, x, z, true);
    }],
    ['Vilão', (w) => {
      const vs = ENEMIES.filter((d) => d.behavior === 'villain');
      const d = vs[Math.floor(Math.random() * vs.length)];
      const [x, z] = w.spawner.ringPos(w, 20, 26);
      w.spawner.spawnVillain(w, ENEMIES.indexOf(d), x, z);
    }],
    ['+60 s', (w) => skipTo(w, w.time + 60)],
    ['Ir ao portal', (w) => {
      const pt = w.terrain.portal;
      if (pt) { w.player.x = w.player.px = pt.x + 3; w.player.z = w.player.pz = pt.z; w.player.y = w.player.py = w.terrain.height(pt.x + 3, pt.z); }
    }],
    ['Enxame Final', (w) => skipTo(w, w.duration - 3)],
    ['God mode', (w) => (w.godMode = !w.godMode)],
    ['Matar todos', (w) => {
      const e = w.enemies;
      for (let i = 0; i < e.s.count; i++) if (e.s.alive[i]) e.hp[i] = 0.001;
    }],
    ['Chamar o chefe', (w) => w.usePortal(true)],
  ];
  devEl.innerHTML = `<h4>DEV (F4) — balanceamento</h4><div class="grid2">${acts.map(([n], i) => `<button data-i="${i}">${n}</button>`).join('')}</div><pre id="devText"></pre>`;
  devEl.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-i]');
    if (b && world) acts[+b.dataset.i!][1](world);
  });
  devText = document.getElementById('devText');
}

function updateDev(w: World | null): void {
  devEl.classList.toggle('hidden', !devOn || !w);
  if (!devOn || !w) return;
  if (!devBuilt) buildDev();
  if (devText) {
    const p = w.player;
    devText.textContent =
      `ato ${w.stage}  t ${(w.time / 60).toFixed(1)}min  nv ${p.level}\n` +
      `DPS (ema 15s) ${Math.round(w.dpsEma)}  esperado ${Math.round(curveAt(POWER_INDEX.expectedDps, w.powerMinutes()))}\n` +
      `ÍNDICE DE PODER ${w.powerIndex.toFixed(2)}  (dps ${w.pi.dps.toFixed(2)} · ehp ${w.pi.ehp.toFixed(2)} · nv ${w.pi.level.toFixed(2)} · itens ${w.pi.items.toFixed(2)})\n` +
      `adaptativo ×${w.adaptive.toFixed(2)} → ×${w.adaptiveTarget.toFixed(2)}\n` +
      `  vida ×${adaptiveFor(w, 'hp').toFixed(2)}  dano ×${adaptiveFor(w, 'dmg').toFixed(2)}  spawn ×${(adaptiveFor(w, 'rate') * w.spawner.director).toFixed(2)}  elite ${(eliteChance(w) * 100).toFixed(1)}%\n` +
      `TTK comum ${w.ttkEma[0].toFixed(2)}s  elite ${w.ttkEma[1].toFixed(1)}s  mini ${w.ttkEma[2].toFixed(0)}s  chefe ${w.ttkEma[3].toFixed(0)}s\n` +
      `vivos ${w.enemies.s.aliveCount}  parado ${w.stillT.toFixed(1)}s  embalo +${Math.round(w.momentumBonus * 100)}%\n` +
      `itens ${w.itemCounts.reduce((a, b) => a + b, 0)}  god ${w.godMode ? 'sim' : 'não'}  prestígio ${w.prestige}\n` +
      `dano por arma:\n` +
      Object.entries(w.damageBy).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v]) => `  ${k.padEnd(16)}${Math.round(v)}`).join('\n');
  }
}

// ---------------- Loop ----------------

/**
 * Resolução dinâmica: a cada segundo de jogo, se o quadro médio passa de ~22 ms (abaixo de
 * ~45 FPS), a resolução interna cai 10% (até 55%); com 4 s seguidos de folga, sobe 5%.
 * Com limite de FPS, o orçamento é o próprio limite.
 */
function updateAutoRes(dt: number): void {
  const playing = !!world && mode === 'run' && world.state === 'playing';
  if (!save.options.autoRes || !playing) {
    if (!save.options.autoRes) renderer.setDynamicScale(1);
    autoRes.t = 0;
    return;
  }
  autoRes.ema += (dt - autoRes.ema) * 0.1;
  autoRes.t += dt;
  if (autoRes.t < 1) return;
  autoRes.t = 0;
  const cap = save.options.fpsCap;
  const budget = cap > 0 ? 1.15 / cap : 1 / 45;
  const s = renderer.dynamicScale;
  if (autoRes.ema > budget) {
    autoRes.calm = 0;
    renderer.setDynamicScale(Math.max(0.55, s - 0.1));
  } else if (autoRes.ema < budget * 0.75 && s < 1) {
    if (++autoRes.calm >= 4) {
      autoRes.calm = 0;
      renderer.setDynamicScale(Math.min(1, s + 0.05));
    }
  } else autoRes.calm = 0;
}

const frameInput: InputFrame = { ...EMPTY_INPUT };

function buildInput(): InputFrame {
  const [ix, iy] = input.moveAxis();
  const [fx2, fz2] = renderer.forward();
  // direita = (-fz, fx)
  const rx = -fz2;
  const rz = fx2;
  frameInput.mx = fx2 * iy + rx * ix;
  frameInput.mz = fz2 * iy + rz * ix;
  frameInput.jump = input.take('jump');
  frameInput.dash = input.take('dash');
  // Piloto automático: sem WASD, ele dirige; com WASD, o jogador assume (e devolve ao soltar).
  const o = save.options;
  const manual = Math.hypot(ix, iy) > 0.1;
  if (world) {
    const pil = world.pilot;
    if (pil.approach !== o.pilotApproach || pil.safety !== o.pilotSafety || pil.target !== o.pilotTarget) {
      if (world.time > 3) world.pilotTouched = true;
      pil.approach = o.pilotApproach;
      pil.safety = o.pilotSafety;
      pil.target = o.pilotTarget;
    }
    if (o.autopilot && !manual) {
      const ap = autopilot(world, pil);
      frameInput.mx = ap.mx;
      frameInput.mz = ap.mz;
      if (ap.dash && world.player.dashCd <= 0) frameInput.dash = true;
      world.autoSec += TICK;
    } else world.manualSec += TICK;
    if (o.pilotSafety <= 1.6) world.minSafetySec += TICK;
    world.autoFreeze = o.autoFreeze;
  }
  frameInput.interact = input.take('interact');
  frameInput.ability = input.take('ability');
  frameInput.jumpHeld = input.jumpHeld();
  frameInput.dashHeld = input.dashHeld();
  frameInput.slideHeld = input.slideHeld();
  frameInput.aimX = fx2;
  frameInput.aimZ = fz2;
  return frameInput;
}

function handleModalKeys(w: World): void {
  const n = w.options.length;
  for (const [a, i] of [['pick1', 0], ['pick2', 1], ['pick3', 2]] as const) {
    if (input.take(a) && i < n) {
      w.choose(i);
      afterModal();
      return;
    }
  }
  if (input.take('left')) {
    ui.focus = (ui.focus + n - 1) % n;
    refreshModal(w);
  }
  if (input.take('right')) {
    ui.focus = (ui.focus + 1) % n;
    refreshModal(w);
  }
  if (input.take('confirm')) {
    w.choose(ui.focus);
    afterModal();
    return;
  }
  if (w.state === 'levelup' || w.state === 'merchant') {
    if (input.take('reroll')) {
      w.reroll();
      refreshModal(w);
    }
    if (input.take('skip')) {
      w.skip();
      afterModal();
    }
  }
}

let last = performance.now();

let fpsLabelT = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  // limite de FPS (0 = sem limite / sincronizado com a tela)
  const cap = save.options.fpsCap;
  if (cap > 0 && now - last < 1000 / cap - 1) return;
  const realDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  updateAutoRes(realDt);
  input.pollGamepad();
  const [mdx, mdy, wheel] = input.consumeMouse();

  if (input.take('debug')) debugOn = !debugOn;

  if (world && mode === 'run') {
    const w = world;
    if (input.take('toggleAim')) {
      setOption('manualAim', !save.options.manualAim);
      ui.toast(save.options.manualAim ? 'Mira manual' : 'Mira automática', 'info');
    }
    if (w.state === 'playing') {
      const sens = 0.0026 * save.options.sensitivity;
      renderer.rotate(mdx * sens + input.padLookX * realDt * 2.6 * save.options.sensitivity, (save.options.invertY ? -1 : 1) * (mdy * sens + input.padLookY * realDt * 1.8 * save.options.sensitivity));
      if (wheel) renderer.zoom(wheel * 0.08);
      if (input.take('pause')) pause();
      if (input.take('map')) {
        // estamos em 'playing': pause() sempre abre a pausa, e o mapa a substitui
        pause();
        ui.mapView(w);
      }
    }

    if (w.state === 'playing' && mode === 'run') {
      let dt = realDt;
      if (hitstop > 0) {
        hitstop -= realDt;
        dt *= 0.08;
      }
      if (slowMo > 0) {
        slowMo -= realDt;
        dt *= THEME.time.levelUpSlowMo;
      }
      acc += dt;
      let steps = 0;
      while (acc >= TICK && steps < 5) {
        w.step(buildInput(), TICK);
        acc -= TICK;
        steps++;
        ticksThisSecond++;
        if (w.state !== 'playing') break;
      }
      if (acc > TICK * 5) acc = 0;
    }

    // Troca de ato: reconstrói o mapa e a atmosfera
    if (w.stageVersion !== shownStage) {
      shownStage = w.stageVersion;
      renderer.attach(w);
      overlay.clear();
    }

    // Batimento cardíaco com vida baixa
    const hpFrac = w.player.hp / w.player.stats.get('maxHp');
    if (w.state === 'playing' && hpFrac < 0.3 && hpFrac > 0) {
      heartT -= realDt;
      if (heartT <= 0) {
        heartT = 0.55 + hpFrac * 1.2;
        sfx.play('heartbeat');
      }
    } else heartT = 0;

    if (w.state !== 'playing' && shownState !== w.state) {
      shownState = w.state;
      acc = 0;
      input.unlock();
      input.clearEdges();
      if (w.state === 'levelup' || w.state === 'shrine' || w.state === 'merchant') {
        ui.focus = 0;
        refreshModal(w);
      } else if (w.state === 'victory') ui.victory(w);
      else if (w.state === 'dead') setTimeout(() => endRun(), 900);
    }
    if (w.state === 'levelup' || w.state === 'shrine' || w.state === 'merchant') handleModalKeys(w);
    if (mode === 'run') ui.hud(w, save.options.manualAim, realDt);
    if (moveHud && mode === 'run') moveHud.update(w, realDt);
  } else if (mode === 'paused') {
    if (input.take('pause')) resume();
    if (input.take('map')) resume();
    if (input.take('confirm')) resume();
  }

  const playing = !!world && mode === 'run' && world.state === 'playing';
  const alpha = playing ? acc / TICK : 1;
  if (mode === 'menu') {
    renderer.menu?.setHero(ui.selChar);
    renderer.renderMenu(realDt);
  } else renderer.render(alpha, playing ? realDt * (slowMo > 0 ? THEME.time.levelUpSlowMo : 1) : 0);
  overlay.draw(renderer, mode === 'menu' ? null : world, mode === 'run' ? realDt : 0);
  updateDev(mode === 'menu' ? null : world);

  fpsAcc += realDt;
  fpsFrames++;
  if (fpsAcc >= 1) {
    fps = Math.round(fpsFrames / fpsAcc);
    tps = ticksThisSecond;
    fpsAcc = 0;
    fpsFrames = 0;
    ticksThisSecond = 0;
  }
  fpsLabelT -= realDt;
  if (save.options.showFps && fpsLabelT <= 0) {
    fpsLabelT = 0.5;
    document.getElementById('fps')!.textContent = `FPS ${fps}`;
  }
  if (debugOn && world) {
    const r = renderer.stats();
    const t = world.timings;
    ui.debug(
      `FPS ${fps}  ticks/s ${tps}\n` +
      `inimigos ${world.enemies.s.aliveCount}  projéteis ${world.proj.s.aliveCount}\n` +
      `coletáveis ${world.pickups.s.aliveCount}  áreas ${world.areas.s.aliveCount}  partículas ${r.particles}\n` +
      `draw calls ${r.calls}  triângulos ${(r.tris / 1000).toFixed(0)}k\n` +
      Object.entries(t).map(([k, v]) => `${k.padEnd(12)}${v.toFixed(3)}ms`).join('\n'),
    );
  } else ui.debug(null);
}

if (import.meta.env.DEV || params.has('dev')) Object.defineProperty(window, '__hf', { get: () => ({ world, renderer, save }) });

applyOptions();
ui.menu(save);
if (params.has('play') || moveTest) startRun(params.get('play') || 'kael');
requestAnimationFrame(frame);
