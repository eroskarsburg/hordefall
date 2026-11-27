import { ACHIEVEMENTS, type RunSummary } from '../content/achievements';
import { CHARACTERS } from '../content/characters';
import { ENEMIES } from '../content/enemies';
import { SHOP, shopCost } from '../content/meta';
import { PASSIVE_BY_ID } from '../content/passives';
import { WEAPON_BY_ID } from '../content/weapons';
import { PU_GOLD, PU_HEART, PU_MAGNET } from '../game/stores';
import { MAP_HALF } from '../game/terrain';
import { RARITY_COLORS, RARITY_NAMES, describeOption } from '../game/upgrades';
import type { World } from '../game/world';
import { formatNum } from '../render/overlay';
import type { Options, SaveData } from '../save/save';

export interface UIHandlers {
  play(charId: string): void;
  buyShop(id: string): void;
  buyChar(id: string): void;
  setOption<K extends keyof Options>(key: K, value: Options[K]): void;
  resume(): void;
  quitRun(): void;
  choose(i: number): void;
  reroll(): void;
  banish(i: number): void;
  skip(): void;
  continueEndless(): void;
  endVictory(): void;
  click(): void;
}

export interface ResultData {
  summary: RunSummary;
  essence: number;
  newAchievements: string[];
  unlockedChars: string[];
  killedBy: string;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmtTime = (s: number) => {
  const m = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  return `${m.toString().padStart(2, '0')}:${ss.toString().padStart(2, '0')}`;
};

export class UI {
  private readonly screens = $('screens');
  private readonly hudEl = $('hud');
  private readonly toasts = $('toasts');
  private readonly mini = $<HTMLCanvasElement>('minimap').getContext('2d')!;
  private last: Record<string, string | number> = {};
  private loadoutSig = '';
  private frame = 0;
  screen: string = '';
  focus = 0;

  constructor(private readonly h: UIHandlers) {
    this.screens.addEventListener('click', (ev) => {
      const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-a]');
      if (!el || (el as HTMLButtonElement).disabled) return;
      ev.stopPropagation();
      this.h.click();
      const a = el.dataset.a!;
      const v = el.dataset.v ?? '';
      this.onAction(a, v);
    });
    this.screens.addEventListener('input', (ev) => {
      const el = ev.target as HTMLInputElement | HTMLSelectElement;
      const key = el.dataset.opt as keyof Options | undefined;
      if (!key) return;
      let value: unknown = el.value;
      if (el instanceof HTMLInputElement && el.type === 'checkbox') value = el.checked;
      else if (el instanceof HTMLInputElement && el.type === 'range') value = parseFloat(el.value);
      this.h.setOption(key, value as never);
      const out = this.screens.querySelector(`[data-out="${key}"]`);
      if (out && typeof value === 'number') out.textContent = `${Math.round(value * 100)}%`;
    });
  }

  private onAction(a: string, v: string): void {
    switch (a) {
      case 'nav': this.navCb?.(v); break;
      case 'play': this.h.play(v); break;
      case 'shop': this.h.buyShop(v); break;
      case 'buychar': this.h.buyChar(v); break;
      case 'resume': this.h.resume(); break;
      case 'quit': this.h.quitRun(); break;
      case 'choose': this.h.choose(+v); break;
      case 'reroll': this.h.reroll(); break;
      case 'banish': this.h.banish(+v); break;
      case 'skip': this.h.skip(); break;
      case 'endless': this.h.continueEndless(); break;
      case 'endvictory': this.h.endVictory(); break;
    }
  }

  navCb: ((v: string) => void) | null = null;

  private show(name: string, html: string, light = false): void {
    this.screen = name;
    this.screens.innerHTML = html;
    this.screens.classList.toggle('light', light);
  }

  hideScreens(): void {
    this.screen = '';
    this.screens.innerHTML = '';
  }

  setHud(visible: boolean): void {
    this.hudEl.classList.toggle('hidden', !visible);
    if (visible) {
      this.last = {};
      this.loadoutSig = '';
    }
  }

  // ---------------- Menus ----------------

  menu(save: SaveData): void {
    this.show('menu', `
      <div class="panel narrow">
        <h1 class="logo">HORDEFALL</h1>
        <p class="tagline">Sobreviva à horda. Fique absurdamente forte.</p>
        <div class="essence">✦ ${save.essence} de essência</div>
        <div class="menu">
          <button class="btn primary" data-a="nav" data-v="chars">Jogar</button>
          <button class="btn" data-a="nav" data-v="shop">Santuário (melhorias)</button>
          <button class="btn" data-a="nav" data-v="ach">Conquistas</button>
          <button class="btn" data-a="nav" data-v="options">Opções</button>
        </div>
        <p class="hint">
          <kbd>WASD</kbd> mover · <kbd>Mouse</kbd> câmera · <kbd>Espaço</kbd> pular · <kbd>Shift</kbd> dash (segure para deslizar)<br>
          <kbd>E</kbd> abrir baú · <kbd>Q</kbd> mira manual · <kbd>Esc</kbd> pausar · <kbd>F3</kbd> debug · gamepad suportado<br>
          Melhor: ${fmtTime(save.best.seconds)} · ${save.best.kills} abates · nível ${save.best.level}
        </p>
      </div>`);
  }

  chars(save: SaveData): void {
    const cards = CHARACTERS.map((c) => {
      const unlocked = save.unlocked.includes(c.id);
      const w = WEAPON_BY_ID[c.weapon];
      const ach = c.unlock.achievement ? ACHIEVEMENTS.find((a) => a.id === c.unlock.achievement) : null;
      const how = unlocked ? '' : `<div class="sub">🔒 ${ach ? `Conquista: ${esc(ach.name)}` : ''}${ach && c.unlock.cost ? ' ou ' : ''}${c.unlock.cost ? `✦ ${c.unlock.cost}` : ''}</div>`;
      const btn = unlocked
        ? `<button class="btn primary small" data-a="play" data-v="${c.id}">Escolher</button>`
        : c.unlock.cost
          ? `<button class="btn small" data-a="buychar" data-v="${c.id}" ${save.essence < c.unlock.cost ? 'disabled' : ''}>Desbloquear ✦${c.unlock.cost}</button>`
          : '';
      return `<div class="card ${unlocked ? '' : 'locked'}" style="border-color:#${c.color.toString(16).padStart(6, '0')}55">
        <div class="ico" style="color:#${c.color.toString(16).padStart(6, '0')}">●</div>
        <div class="name">${esc(c.name)}</div>
        <div class="sub">${esc(c.title)}</div>
        <div class="desc">${esc(c.desc)}</div>
        <div class="desc">Arma: <b>${w.icon} ${esc(w.name)}</b></div>
        <div class="desc">Passiva: ${esc(c.passiveDesc)}</div>
        ${how}${btn}
      </div>`;
    }).join('');
    this.show('chars', `<div class="panel"><h2>Escolha seu herói</h2><div class="essence">✦ ${save.essence}</div><div class="grid">${cards}</div>
      <div class="tabs-back"><button class="btn small" data-a="nav" data-v="menu">Voltar</button></div></div>`);
  }

  shop(save: SaveData): void {
    const cards = SHOP.map((s) => {
      const lvl = save.shop[s.id] ?? 0;
      const max = lvl >= s.maxLevel;
      const cost = shopCost(s, lvl);
      const pips = Array.from({ length: s.maxLevel }, (_, k) => `<div class="pip ${k < lvl ? 'on' : ''}"></div>`).join('');
      return `<div class="card"><div class="ico">${s.icon}</div><div class="name">${esc(s.name)}</div><div class="desc">${esc(s.desc)}</div>
        <div class="pips">${pips}</div>
        <button class="btn small" data-a="shop" data-v="${s.id}" ${max || save.essence < cost ? 'disabled' : ''}>${max ? 'Máximo' : `✦ ${cost}`}</button></div>`;
    }).join('');
    this.show('shop', `<div class="panel"><h2>Santuário</h2><div class="essence">✦ ${save.essence} de essência</div><div class="grid">${cards}</div>
      <div class="tabs-back"><button class="btn small" data-a="nav" data-v="menu">Voltar</button></div></div>`);
  }

  achievements(save: SaveData): void {
    const cards = ACHIEVEMENTS.map((a) => {
      const done = save.achievements.includes(a.id);
      return `<div class="card ${done ? 'done' : 'locked'}"><div class="ico">${done ? '🏆' : '🔒'}</div><div class="name">${esc(a.name)}</div>
        <div class="desc">${esc(a.desc)}</div><div class="sub">+✦ ${a.essence}</div></div>`;
    }).join('');
    this.show('ach', `<div class="panel"><h2>Conquistas</h2>
      <div class="essence">${save.achievements.length}/${ACHIEVEMENTS.length} · ${save.totals.runs} runs · ${save.totals.kills} abates · ${save.totals.wins} vitórias</div>
      <div class="grid">${cards}</div><div class="tabs-back"><button class="btn small" data-a="nav" data-v="menu">Voltar</button></div></div>`);
  }

  options(o: Options, back = 'menu'): void {
    const range = (k: keyof Options, label: string, min: number, max: number, step: number) => {
      const v = o[k] as number;
      return `<div class="opt"><span>${label} <span data-out="${k}">${Math.round(v * 100)}%</span></span>
        <input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-opt="${k}"></div>`;
    };
    const check = (k: keyof Options, label: string) =>
      `<div class="opt"><span>${label}</span><input type="checkbox" data-opt="${k}" ${o[k] ? 'checked' : ''}></div>`;
    this.show('options', `<div class="panel narrow"><h2>Opções</h2>
      ${range('masterVolume', 'Volume geral', 0, 1, 0.05)}
      ${range('sfxVolume', 'Efeitos', 0, 1, 0.05)}
      ${range('sensitivity', 'Sensibilidade', 0.2, 3, 0.05)}
      ${range('shake', 'Tremor de tela', 0, 1.5, 0.05)}
      <div class="opt"><span>Qualidade gráfica</span><select data-opt="quality">
        ${(['low', 'medium', 'high'] as const).map((q) => `<option value="${q}" ${o.quality === q ? 'selected' : ''}>${{ low: 'Baixa', medium: 'Média', high: 'Alta (sombras)' }[q]}</option>`).join('')}
      </select></div>
      ${check('invertY', 'Inverter eixo Y')}
      ${check('damageNumbers', 'Números de dano')}
      ${check('manualAim', 'Mira manual (Q alterna)')}
      <div class="tabs-back"><button class="btn small" data-a="nav" data-v="${back}">Voltar</button></div></div>`);
  }

  pause(w: World): void {
    const p = w.player;
    const s = p.stats.all();
    const rows: [string, string][] = [
      ['Vida máxima', Math.round(s.maxHp).toString()], ['Regeneração', `${s.regen.toFixed(1)}/s`], ['Armadura', Math.round(s.armor).toString()],
      ['Dano', `${Math.round(s.damage * 100)}%`], ['Vel. de ataque', `${Math.round(s.attackSpeed * 100)}%`], ['Área', `${Math.round(s.area * 100)}%`],
      ['Projéteis extras', Math.floor(s.amount).toString()], ['Crítico', `${Math.round(s.critChance * 100)}% · ×${s.critDamage.toFixed(2)}`],
      ['Velocidade', s.moveSpeed.toFixed(1)], ['Sorte', `${Math.round(s.luck * 100)}%`], ['Coleta', s.magnet.toFixed(1)], ['XP', `${Math.round(s.xpGain * 100)}%`],
    ];
    this.show('pause', `<div class="panel narrow"><h2>Pausado</h2>
      <table class="stats-table">${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
      <div class="row"><button class="btn primary" data-a="resume">Continuar</button><button class="btn" data-a="nav" data-v="pause-options">Opções</button><button class="btn" data-a="quit">Desistir</button></div>
      <p class="hint">Clique em Continuar para recapturar o mouse.</p></div>`, true);
  }

  levelUp(w: World): void {
    const p = w.player;
    const shrine = w.state === 'shrine';
    this.focus = Math.min(this.focus, w.options.length - 1);
    const cards = w.options.map((o, i) => {
      const t = describeOption(o, w.levelOf(o));
      const isUp = o.type === 'weaponUp' || o.type === 'passiveUp' || o.type === 'statBuff';
      const rc = isUp ? RARITY_COLORS[o.rarity] : o.type.startsWith('new') ? '#69f0ae' : '#cfd8dc';
      const rname = isUp ? RARITY_NAMES[o.rarity] : o.type.startsWith('new') ? 'Novo' : '';
      const banish = !shrine && p.banishes > 0 && o.type !== 'gold' && o.type !== 'heal'
        ? `<span class="banish" data-a="banish" data-v="${i}">⊘ Banir</span>` : '';
      return `<button class="choice ${i === this.focus ? 'focus' : ''}" style="--rc:${rc}" ${o.rarity === 3 && isUp ? 'data-legendary' : ''} data-a="choose" data-v="${i}">
        <span class="key">${i + 1}</span><span class="rarity">${rname}</span>
        <span class="ico">${t.icon}</span><span class="name">${esc(t.title)}</span><span class="tag">${esc(t.tag)}</span>
        <ul>${t.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>${banish}</button>`;
    }).join('');
    const actions = shrine ? '' : `<div class="row">
      <button class="btn small" data-a="reroll" ${p.rerolls <= 0 ? 'disabled' : ''}>↻ Reroll (${p.rerolls}) <kbd>R</kbd></button>
      <button class="btn small" data-a="skip" ${p.skips <= 0 ? 'disabled' : ''}>⇥ Pular +10🪙 (${p.skips}) <kbd>X</kbd></button>
      <span class="hint" style="margin:0;align-self:center">Banimentos: ${p.banishes}</span></div>`;
    const title = shrine ? 'Bênção do Santuário' : `Nível ${p.level - w.pendingLevels + 1}!`;
    this.show('levelup', `<div class="panel"><div class="levelup-title">${title}</div>
      ${!shrine && w.pendingLevels > 1 ? `<p class="hint" style="margin:0">+${w.pendingLevels - 1} escolhas na fila</p>` : ''}
      <div class="choices">${cards}</div>${actions}</div>`, true);
  }

  victory(): void {
    this.show('victory', `<div class="panel narrow"><h1 class="logo" style="font-size:64px">VITÓRIA!</h1>
      <p class="tagline">O Colosso do Eclipse caiu. A horda, porém, não para.</p>
      <div class="row"><button class="btn primary" data-a="endless">Modo infinito</button><button class="btn" data-a="endvictory">Encerrar run</button></div></div>`);
  }

  results(d: ResultData): void {
    const s = d.summary;
    const dmg = Object.entries(s.damageByWeapon).filter(([id]) => id !== 'ambiente').sort((a, b) => b[1] - a[1]);
    const max = dmg[0]?.[1] ?? 1;
    const rows = dmg.map(([id, v]) => {
      const def = WEAPON_BY_ID[id];
      return `<tr><td>${def ? def.icon + ' ' + esc(def.name) : esc(id)}<div class="bar"><div style="width:${(v / max) * 100}%"></div></div></td>
        <td>${formatNum(v)} · ${s.killsByWeapon[id] ?? 0}☠</td></tr>`;
    }).join('');
    const ach = d.newAchievements.map((id) => ACHIEVEMENTS.find((a) => a.id === id)!).map((a) => `<div class="toast good" style="animation:none">🏆 ${esc(a.name)} +✦${a.essence}</div>`).join('');
    const chars = d.unlockedChars.map((id) => `<div class="toast boss" style="animation:none">Novo herói: ${esc(CHARACTERS.find((c) => c.id === id)!.name)}</div>`).join('');
    const cause = !s.won && d.killedBy ? `<p class="hint" style="margin:-6px 0 8px">Derrotado por: ${esc(d.killedBy)}</p>` : '';
    this.show('results', `<div class="panel"><h2>${s.won ? 'Vitória!' : 'Você caiu…'}</h2>${cause}
      <div class="result-big"><div>${fmtTime(s.seconds)}<small>tempo</small></div><div>${s.kills}<small>abates</small></div>
      <div>${s.level}<small>nível</small></div><div style="color:#b388ff">+${d.essence}<small>essência</small></div></div>
      <div style="display:flex;flex-direction:column;align-items:center;gap:6px">${ach}${chars}</div>
      <table class="stats-table">${rows}</table>
      <div class="row"><button class="btn primary" data-a="play" data-v="${s.character}">Jogar de novo</button><button class="btn" data-a="nav" data-v="menu">Menu</button></div></div>`);
  }

  // ---------------- HUD ----------------

  private set(id: string, key: 'text' | 'width', v: string): void {
    const k = id + key;
    if (this.last[k] === v) return;
    this.last[k] = v;
    const el = $(id);
    if (key === 'text') el.textContent = v;
    else el.style.width = v;
  }

  hud(w: World, manualAim: boolean): void {
    const p = w.player;
    const maxHp = p.stats.get('maxHp');
    this.set('xpFill', 'width', `${Math.min(100, (p.xp / p.xpNext) * 100).toFixed(1)}%`);
    this.set('lvl', 'text', `Nv ${p.level}`);
    this.set('timer', 'text', fmtTime(w.time));
    this.set('hpFill', 'width', `${Math.max(0, (p.hp / maxHp) * 100).toFixed(1)}%`);
    this.set('hpText', 'text', `${Math.ceil(Math.max(0, p.hp))}/${Math.round(maxHp)}`);
    this.set('kills', 'text', `☠ ${p.kills}`);
    this.set('gold', 'text', `🪙 ${Math.floor(p.gold)}`);
    this.set('dashFill', 'width', `${Math.max(0, Math.min(100, (1 - p.dashCd / p.char.dashCooldown) * 100)).toFixed(0)}%`);
    $('crosshair').classList.toggle('hidden', !manualAim);

    const boss = w.bosses.find((b) => w.enemies.s.alive[b.idx]);
    $('bossbar').classList.toggle('hidden', !boss);
    if (boss) {
      const e = w.enemies;
      this.set('bossName', 'text', ENEMIES[e.type[boss.idx]].name);
      this.set('bossFill', 'width', `${Math.max(0, (e.hp[boss.idx] / e.maxHp[boss.idx]) * 100).toFixed(1)}%`);
    }

    let prompt = '';
    if (w.nearChest >= 0) {
      const c = w.terrain.chests[w.nearChest];
      const cost = c.free ? 0 : w.chestCost();
      prompt = cost === 0 ? '[E] Abrir baú (grátis)' : `[E] Abrir baú — ${cost} 🪙${p.gold < cost ? ' (sem ouro)' : ''}`;
    } else if (w.activeShrine >= 0) {
      const s = w.terrain.shrines[w.activeShrine];
      const name = { power: 'Santuário do Poder', greed: 'Santuário da Ganância', curse: 'Santuário Maldito' }[s.kind];
      prompt = `${name}… ${Math.round(w.shrineProgress(w.activeShrine) * 100)}%`;
    }
    $('prompt').classList.toggle('hidden', !prompt);
    if (prompt) this.set('prompt', 'text', prompt);

    const sig = p.weapons.map((x) => x.def.id + x.level).join() + '|' + p.passives.map((x) => x.id + x.level).join();
    if (sig !== this.loadoutSig) {
      this.loadoutSig = sig;
      $('loadout').innerHTML =
        p.weapons.map((x) => `<div class="slot ${x.def.evolved ? 'evolved' : ''}" title="${esc(x.def.name)}">${x.def.icon}<b>${x.def.evolved ? '★' : x.level}</b></div>`).join('') +
        '<div class="sep"></div>' +
        p.passives.map((x) => `<div class="slot passive" title="${esc(PASSIVE_BY_ID[x.id].name)}">${PASSIVE_BY_ID[x.id].icon}<b>${x.level}</b></div>`).join('');
    }

    if (++this.frame % 3 === 0) this.minimap(w);
  }

  private minimap(w: World): void {
    const ctx = this.mini;
    const S = 170;
    const R = 75;
    const p = w.player;
    const k = (S / 2) / R;
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(30,60,30,0.35)';
    ctx.fillRect(0, 0, S, S);
    const toX = (x: number) => S / 2 + (x - p.x) * k;
    const toY = (z: number) => S / 2 + (z - p.z) * k;
    // borda do mapa
    ctx.strokeStyle = 'rgba(160,230,255,0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(toX(-MAP_HALF + 10), toY(-MAP_HALF + 10), (MAP_HALF * 2 - 20) * k, (MAP_HALF * 2 - 20) * k);
    const e = w.enemies;
    ctx.fillStyle = '#ff5252';
    for (let i = 0; i < e.s.count; i++) {
      if (!e.s.alive[i]) continue;
      const x = toX(e.x[i]);
      const y = toY(e.z[i]);
      if (x < 0 || y < 0 || x > S || y > S) continue;
      const s = e.elite[i] ? 4 : 2;
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
    const g = w.pickups;
    for (let i = 0; i < g.s.count; i++) {
      if (!g.s.alive[i]) continue;
      const t = g.type[i];
      if (t !== PU_HEART && t !== PU_MAGNET && t !== PU_GOLD) continue;
      ctx.fillStyle = t === PU_HEART ? '#ff80ab' : t === PU_MAGNET ? '#b388ff' : '#ffd54f';
      ctx.fillRect(toX(g.x[i]) - 1, toY(g.z[i]) - 1, 2, 2);
    }
    for (const c of w.terrain.chests) {
      if (c.opened) continue;
      ctx.fillStyle = c.free ? '#ffd740' : '#fff3c4';
      ctx.fillRect(toX(c.x) - 3, toY(c.z) - 3, 6, 6);
    }
    for (const s of w.terrain.shrines) {
      if (s.used) continue;
      ctx.fillStyle = s.kind === 'power' ? '#40c4ff' : s.kind === 'greed' ? '#ffd740' : '#ff1744';
      ctx.beginPath();
      ctx.arc(toX(s.x), toY(s.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of w.bosses) {
      if (!e.s.alive[b.idx]) continue;
      ctx.fillStyle = '#ff1744';
      ctx.beginPath();
      ctx.arc(toX(e.x[b.idx]), toY(e.z[b.idx]), 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // jogador no centro, apontando para onde olha
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.rotate(-p.facing + Math.PI);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  toast(text: string, kind: 'info' | 'warn' | 'good' | 'boss' = 'info'): void {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    this.toasts.appendChild(el);
    while (this.toasts.children.length > 4) this.toasts.firstElementChild!.remove();
    setTimeout(() => el.remove(), 3200);
  }

  clearToasts(): void {
    this.toasts.innerHTML = '';
  }

  debug(text: string | null): void {
    const el = $('debug');
    el.classList.toggle('hidden', text === null);
    if (text !== null) el.textContent = text;
  }
}
