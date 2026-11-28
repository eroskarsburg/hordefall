import './ui/style.css';
import { Sfx } from './audio/sfx';
import { Input } from './core/input';
import { scaleModifier, type Modifier } from './core/stats';
import { ACHIEVEMENTS } from './content/achievements';
import { CHARACTERS, CHARACTER_BY_ID } from './content/characters';
import { BASE_BANISHES, BASE_REROLLS, BASE_SKIPS, SHOP, SHOP_BY_ID, essenceFromRun, shopCost } from './content/meta';
import { EVENTS } from './content/waves';
import type { FxSink } from './game/fx';
import { EMPTY_INPUT, type InputFrame } from './game/player';
import { TICK, World } from './game/world';
import { Overlay } from './render/overlay';
import { GameRenderer } from './render/renderer';
import { loadAssets } from './render/assets';
import { PortraitStudio } from './render/portraitStudio';
import { loadSave, writeSave, type Options } from './save/save';
import { UI, type ResultData } from './ui/ui';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const params = new URLSearchParams(location.search);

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
let shownState = '';
let debugOn = params.has('debug');
let fpsAcc = 0;
let fpsFrames = 0;
let fps = 0;
let ticksThisSecond = 0;
let tps = 0;
let lastResult: ResultData | null = null;

const fx: FxSink = {
  damage: (x, y, z, a, c, e) => overlay.addDamage(x, y, z, a, c, e),
  burst: (x, y, z, color, n, speed) => renderer.particles.spawn(x, y, z, color, save.options.quality === 'low' ? Math.ceil(n / 2) : n, speed),
  lightning: (x0, y0, z0, x1, y1, z1, c) => renderer.lightning.add(x0, y0, z0, x1, y1, z1, c),
  cone: (x, y, z, a, r, c) => renderer.cones.add(x, y, z, a, r, c),
  sfx: (n, combo) => sfx.play(n, combo),
  shake: (a) => renderer.shake(a),
  hitstop: (s) => {
    hitstop = Math.max(hitstop, s);
  },
  toast: (t, k) => ui.toast(t, k),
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
    ui.shop(save);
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
  quitRun: () => endRun(),
  choose: (i) => {
    world?.choose(i);
    afterModal();
  },
  reroll: () => {
    world?.reroll();
    if (world) ui.levelUp(world);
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
  endVictory: () => endRun(),
  click: () => {
    sfx.unlock();
    sfx.play('click');
  },
});

ui.navCb = (v) => {
  if (v === 'menu') ui.menu(save);
  else if (v === 'chars') ui.chars(save);
  else if (v === 'shop') ui.shop(save);
  else if (v === 'bestiary') ui.bestiary(save);
  else if (v === 'credits') ui.credits();
  else if (v === 'ach') ui.achievements(save);
  else if (v === 'options') ui.options(save.options);
  else if (v === 'pause-options') ui.options(save.options, 'pause');
  else if (v === 'pause' && world) ui.pause(world);
};

function setOption<K extends keyof Options>(key: K, value: Options[K]): void {
  save.options[key] = value;
  writeSave(save);
  applyOptions();
}

function applyOptions(): void {
  const o = save.options;
  sfx.setVolume(o.masterVolume, o.sfxVolume);
  renderer.shakeScale = o.shake;
  overlay.enabled = o.damageNumbers;
  renderer.setQuality(o.quality);
  if (world) world.manualAim = o.manualAim;
}

// ---------------- Fluxo da run ----------------

function metaMods(): Modifier[] {
  const mods: Modifier[] = [];
  for (const s of SHOP) {
    const lvl = save.shop[s.id] ?? 0;
    if (lvl > 0 && s.mods) for (const m of s.mods) mods.push(scaleModifier(m, lvl));
  }
  return mods;
}

// ---------------- Carregamento dos modelos ----------------

let assetsReady = false;
let pendingPlay: string | null = null;
loadAssets((p) => {
  const pct = `${Math.round(p * 100)}%`;
  (document.getElementById('loadFill') as HTMLElement).style.width = pct;
  (document.getElementById('loadPct') as HTMLElement).textContent = pct;
})
  .then((a) => {
    renderer.setAssets(a);
    const studio = new PortraitStudio(a);
    ui.portraits = { enemy: (d) => studio.enemy(d), hero: (id, c, bust) => studio.hero(id, c, bust) };
    assetsReady = true;
    document.getElementById('loading')?.remove();
    if (pendingPlay) startRun(pendingPlay);
    else if (ui.screen) ui.navCb?.(ui.screen === 'menu' ? 'menu' : ui.screen);
  })
  .catch((err) => {
    console.error(err);
    const l = document.querySelector('#loading .lbl');
    if (l) l.textContent = 'Falha ao carregar os modelos. Recarregue a página.';
  });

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
  });
  world.manualAim = save.options.manualAim;
  if (params.has('god')) world.godMode = true;
  if (params.has('stress')) {
    world.spawner.stressTarget = Number(params.get('stress')) || 600;
    world.godMode = true;
  }
  if (params.has('time')) {
    const t = Number(params.get('time'));
    world.time = t;
    while (world.spawner.eventIdx < EVENTS.length && EVENTS[world.spawner.eventIdx].at < t) world.spawner.eventIdx++;
  }
  renderer.attach(world);
  overlay.clear();
  ui.clearToasts();
  ui.hideScreens();
  ui.setHud(true);
  mode = 'run';
  shownState = '';
  acc = 0;
  hitstop = 0;
  input.clearEdges();
  input.lock();
  ui.toast(`${character.name} acende a lanterna. Sobreviva até o amanhecer.`, 'info');
}

function pause(): void {
  if (mode !== 'run' || !world || world.state !== 'playing') return;
  mode = 'paused';
  input.unlock();
  ui.pause(world);
}

function resume(): void {
  if (!world) return;
  mode = 'run';
  ui.hideScreens();
  input.clearEdges();
  input.lock();
}

function afterModal(): void {
  if (!world) return;
  if (world.state === 'playing') {
    shownState = '';
    ui.hideScreens();
    input.clearEdges();
    input.lock();
  } else if (world.state === 'levelup' || world.state === 'shrine') {
    ui.levelUp(world);
  }
}

function endRun(): void {
  if (!world) return;
  const s = world.summary();
  const essence = essenceFromRun(s.gold, s.kills, s.seconds, s.won);
  let bonus = 0;
  const newAch: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (!save.achievements.includes(a.id) && a.check(s)) {
      save.achievements.push(a.id);
      newAch.push(a.id);
      bonus += a.essence;
    }
  }
  const unlockedChars: string[] = [];
  for (const c of CHARACTERS) {
    if (!save.unlocked.includes(c.id) && c.unlock.achievement && save.achievements.includes(c.unlock.achievement)) {
      save.unlocked.push(c.id);
      unlockedChars.push(c.id);
    }
  }
  save.essence += essence + bonus;
  for (const [id, n] of Object.entries(s.killsByEnemy)) save.bestiary[id] = (save.bestiary[id] ?? 0) + n;
  save.totals.runs++;
  save.totals.kills += s.kills;
  if (s.won) save.totals.wins++;
  save.best.seconds = Math.max(save.best.seconds, s.seconds);
  save.best.kills = Math.max(save.best.kills, s.kills);
  save.best.level = Math.max(save.best.level, s.level);
  writeSave(save);

  lastResult = { summary: s, essence: essence + bonus, newAchievements: newAch, unlockedChars, killedBy: world.state === 'dead' ? world.lastHitBy : '' };
  mode = 'menu';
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

// ---------------- Loop ----------------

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
  frameInput.interact = input.take('interact');
  frameInput.ability = input.take('ability');
  frameInput.jumpHeld = input.jumpHeld();
  frameInput.dashHeld = input.dashHeld();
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
    ui.levelUp(w);
  }
  if (input.take('right')) {
    ui.focus = (ui.focus + 1) % n;
    ui.levelUp(w);
  }
  if (input.take('confirm')) {
    w.choose(ui.focus);
    afterModal();
    return;
  }
  if (w.state === 'levelup') {
    if (input.take('reroll')) {
      w.reroll();
      ui.levelUp(w);
    }
    if (input.take('skip')) {
      w.skip();
      afterModal();
    }
  }
}

let last = performance.now();

function frame(now: number): void {
  requestAnimationFrame(frame);
  const realDt = Math.min(0.1, (now - last) / 1000);
  last = now;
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
    }

    if (w.state === 'playing' && mode === 'run') {
      let dt = realDt;
      if (hitstop > 0) {
        hitstop -= realDt;
        dt *= 0.08;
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

    if (w.state !== 'playing' && shownState !== w.state) {
      shownState = w.state;
      acc = 0;
      input.unlock();
      input.clearEdges();
      if (w.state === 'levelup' || w.state === 'shrine') {
        ui.focus = 0;
        ui.levelUp(w);
      } else if (w.state === 'victory') ui.victory();
      else if (w.state === 'dead') setTimeout(() => endRun(), 900);
    }
    if (w.state === 'levelup' || w.state === 'shrine') handleModalKeys(w);
    if (mode === 'run') ui.hud(w, save.options.manualAim);
  } else if (mode === 'paused') {
    if (input.take('pause')) resume();
    if (input.take('confirm')) resume();
  }

  const alpha = world && mode === 'run' && world.state === 'playing' ? acc / TICK : 1;
  renderer.render(alpha, mode === 'run' && world?.state === 'playing' ? realDt : 0);
  overlay.draw(renderer, mode === 'menu' ? null : world, mode === 'run' ? realDt : 0);

  fpsAcc += realDt;
  fpsFrames++;
  if (fpsAcc >= 1) {
    fps = Math.round(fpsFrames / fpsAcc);
    tps = ticksThisSecond;
    fpsAcc = 0;
    fpsFrames = 0;
    ticksThisSecond = 0;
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

if (import.meta.env.DEV) Object.defineProperty(window, '__hf', { get: () => ({ world, renderer, save }) });

applyOptions();
ui.menu(save);
if (params.has('play')) startRun(params.get('play') || 'kael');
requestAnimationFrame(frame);
