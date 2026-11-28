import { ACHIEVEMENTS, type RunSummary } from '../content/achievements';
import { CHARACTERS } from '../content/characters';
import { CATEGORY_INFO, ENEMIES } from '../content/enemies';
import { SHOP, shopCost } from '../content/meta';
import { PASSIVE_BY_ID } from '../content/passives';
import type { EnemyCategory } from '../content/types';
import { WEAPON_BY_ID } from '../content/weapons';
import { PU_GOLD, PU_HEART, PU_MAGNET } from '../game/stores';
import { MAP_HALF } from '../game/terrain';
import { RARITY_COLORS, RARITY_NAMES, describeOption, type UpgradeOption } from '../game/upgrades';
import { CHEST_NAMES, type World } from '../game/world';
import { formatNum } from '../render/overlay';
import type { Options, SaveData } from '../save/save';
import { iconSvg, toHex } from './icons';
import { enemyPortrait, heroPortrait } from './portraits';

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

const SHOP_COLORS: Record<string, number> = {
  hp: 0xff1744, dmg: 0xff7043, spd: 0x4dd0e1, xp: 0x7fd4ff, gold: 0xffc107, luck: 0x69f0ae, magnet: 0xb388ff,
  regen: 0x76ff03, reroll: 0x40c4ff, banish: 0xff5252, skip: 0xffd740, revive: 0xffe082,
};
const PASSIVE_COLOR = 0xc9a0ff;

/** Ícone SVG de uma opção de upgrade. */
function optionIcon(o: UpgradeOption, size: number, frame?: string): string {
  switch (o.type) {
    case 'newWeapon':
    case 'weaponUp':
      return iconSvg(o.id, WEAPON_BY_ID[o.id].color, { size, frame });
    case 'newPassive':
    case 'passiveUp':
      return iconSvg(o.id, PASSIVE_COLOR, { size, frame, round: true });
    case 'statBuff':
      return iconSvg('statBuff', 0x40c4ff, { size, frame });
    case 'gold':
      return iconSvg('goldGain', 0xffc107, { size, frame });
    case 'heal':
      return iconSvg('heal', 0xff1744, { size, frame });
  }
}

const pips = (n: number, max = 5) => Array.from({ length: max }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('');

export class UI {
  /** Retratos 3D (preenchido quando os modelos terminam de carregar). */
  portraits: { enemy(d: import('../content/types').EnemyDef): string; hero(id: string, color: number, bust?: boolean): string } | null = null;
  private readonly screens = $('screens');
  private readonly hudEl = $('hud');
  private readonly toasts = $('toasts');
  private readonly mini = $<HTMLCanvasElement>('minimap').getContext('2d')!;
  private last: Record<string, string | number> = {};
  private loadoutSig = '';
  private abilitySig = '';
  private frame = 0;
  screen: string = '';
  focus = 0;
  /** Herói selecionado na tela de heróis. */
  private selChar = 'kael';
  private bestiaryCat: EnemyCategory | 'all' = 'all';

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
      case 'selchar': this.selChar = v; this.navCb?.('chars'); break;
      case 'bcat': this.bestiaryCat = v as EnemyCategory | 'all'; this.navCb?.('bestiary'); break;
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

  private heroImg(c: (typeof CHARACTERS)[number], locked: boolean, bust: boolean): string {
    if (!this.portraits) return heroPortrait(c, locked);
    return `<img class="hero-img ${locked ? 'locked' : ''}" src="${this.portraits.hero(c.id, c.color, bust)}" alt="">`;
  }

  private enemyImg(e: (typeof ENEMIES)[number], hidden: boolean): string {
    if (!this.portraits) return enemyPortrait(e, hidden);
    return `<div class="portrait3d"><img class="${hidden ? 'hidden-beast' : ''}" src="${this.portraits.enemy(e)}" alt="">${hidden ? '<span>?</span>' : ''}</div>`;
  }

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
    document.body.classList.toggle('in-run', visible);
    if (visible) {
      this.last = {};
      this.loadoutSig = '';
      this.abilitySig = '';
    }
  }

  // ---------------- Menus ----------------

  menu(save: SaveData): void {
    this.show('menu', `
      <div class="panel narrow menu-panel">
        <h1 class="logo">HORDEFALL</h1>
        <p class="tagline">A lua foi engolida. Os mortos acordaram. Sobreviva até o amanhecer.</p>
        <div class="essence">${iconSvg('essence', 0xb388ff, { size: 22, bare: true })} ${save.essence} de essência</div>
        <div class="menu">
          <button class="btn primary" data-a="nav" data-v="chars">Entrar na Noite</button>
          <button class="btn" data-a="nav" data-v="bestiary">Bestiário</button>
          <button class="btn" data-a="nav" data-v="shop">Santuário (melhorias)</button>
          <button class="btn" data-a="nav" data-v="ach">Conquistas</button>
          <button class="btn" data-a="nav" data-v="options">Opções</button>
          <button class="btn small" data-a="nav" data-v="credits">Créditos</button>
        </div>
        <p class="hint">
          <kbd>WASD</kbd> mover · <kbd>Mouse</kbd> câmera · <kbd>Espaço</kbd> pular · <kbd>Shift</kbd> dash · <kbd>F</kbd> habilidade<br>
          <kbd>E</kbd> abrir baú / usar altar · <kbd>Q</kbd> mira manual · <kbd>Esc</kbd> pausar · gamepad suportado<br>
          Melhor: ${fmtTime(save.best.seconds)} · ${save.best.kills} abates · nível ${save.best.level}
        </p>
      </div>`);
  }

  chars(save: SaveData): void {
    if (!CHARACTERS.some((c) => c.id === this.selChar)) this.selChar = 'kael';
    const tabs = CHARACTERS.map((c) => {
      const unlocked = save.unlocked.includes(c.id);
      return `<button class="hero-tab ${c.id === this.selChar ? 'sel' : ''} ${unlocked ? '' : 'locked'}" data-a="selchar" data-v="${c.id}" style="--hc:${toHex(c.color)}">
        ${this.heroImg(c, !unlocked, true)}<span>${esc(c.name)}</span>${unlocked ? '' : '<b class="lock">🔒</b>'}</button>`;
    }).join('');

    const c = CHARACTERS.find((x) => x.id === this.selChar)!;
    const unlocked = save.unlocked.includes(c.id);
    const w = WEAPON_BY_ID[c.weapon];
    const col = toHex(c.color);
    const ach = c.unlock.achievement ? ACHIEVEMENTS.find((a) => a.id === c.unlock.achievement) : null;
    const how = unlocked ? '' : `<div class="unlock-how">🔒 ${ach ? `Conquista <b>${esc(ach.name)}</b>` : ''}${ach && c.unlock.cost ? ' ou ' : ''}${c.unlock.cost ? `✦ ${c.unlock.cost} de essência` : ''}</div>`;
    const btn = unlocked
      ? `<button class="btn primary" data-a="play" data-v="${c.id}">Jogar com ${esc(c.name)}</button>`
      : c.unlock.cost
        ? `<button class="btn" data-a="buychar" data-v="${c.id}" ${save.essence < c.unlock.cost ? 'disabled' : ''}>Desbloquear ✦${c.unlock.cost}</button>`
        : '';
    const rating = ([['Vida', c.rating.vida], ['Dano', c.rating.dano], ['Velocidade', c.rating.velocidade], ['Controle', c.rating.controle]] as const)
      .map(([n, v]) => `<div class="rate"><span>${n}</span><span class="pips5">${pips(v)}</span></div>`).join('');

    this.show('chars', `<div class="panel wide">
      <h2>Escolha seu herói</h2>
      <div class="essence">✦ ${save.essence}</div>
      <div class="hero-tabs">${tabs}</div>
      <div class="hero-sheet ${unlocked ? '' : 'locked'}" style="--hc:${col}">
        <div class="hero-art">${this.heroImg(c, !unlocked, false)}</div>
        <div class="hero-info">
          <div class="hero-name">${esc(c.name)} <small>${esc(c.title)}</small></div>
          <p class="lore">“${esc(c.lore)}”</p>
          <p class="desc">${esc(c.desc)}</p>
          <div class="ratings">${rating}</div>
          <div class="kit">
            <div class="kit-row">${iconSvg(w.id, w.color, { size: 52 })}<div><span class="kit-tag">Arma inicial</span><b>${esc(w.name)}</b><p>${esc(w.desc)}</p></div></div>
            <div class="kit-row">${iconSvg(c.relic.id, c.color, { size: 52, round: true, frame: '#c9a227' })}<div><span class="kit-tag relic">Objeto especial</span><b>${esc(c.relic.name)}</b><p>${esc(c.relic.desc)}</p></div></div>
            <div class="kit-row">${iconSvg(c.ability.id, c.color, { size: 52, frame: '#ff1744' })}<div><span class="kit-tag ability">Habilidade <kbd>F</kbd> · ${c.ability.cooldown}s</span><b>${esc(c.ability.name)}</b><p>${esc(c.ability.desc)}</p></div></div>
            <div class="kit-row passive"><span class="kit-tag">Passiva</span> ${esc(c.passiveDesc)}</div>
          </div>
          ${how}
          <div class="row left">${btn}<button class="btn small" data-a="nav" data-v="menu">Voltar</button></div>
        </div>
      </div></div>`);
  }

  bestiary(save: SaveData): void {
    const cats = Object.keys(CATEGORY_INFO) as EnemyCategory[];
    const seen = (id: string) => (save.bestiary[id] ?? 0) > 0;
    const found = ENEMIES.filter((e) => seen(e.id)).length;
    const tabs = [`<button class="ctab ${this.bestiaryCat === 'all' ? 'sel' : ''}" data-a="bcat" data-v="all">Todos</button>`,
      ...cats.map((c) => `<button class="ctab ${this.bestiaryCat === c ? 'sel' : ''}" data-a="bcat" data-v="${c}" style="--cc:${CATEGORY_INFO[c].color}">${CATEGORY_INFO[c].name}</button>`)].join('');
    const list = ENEMIES.filter((e) => this.bestiaryCat === 'all' || e.category === this.bestiaryCat);
    const cards = list.map((e) => {
      const s = seen(e.id);
      const cat = CATEGORY_INFO[e.category];
      return `<div class="beast ${s ? '' : 'unknown'}" style="--cc:${cat.color}">
        ${this.enemyImg(e, !s)}
        <div class="beast-body">
          <div class="beast-cat">${cat.name}</div>
          <div class="beast-name">${s ? esc(e.name) : '???'}</div>
          <p>${s ? esc(e.lore) : 'Derrote esta criatura para registrá-la.'}</p>
          ${s ? `<div class="beast-stats"><span>♥ ${e.hp}</span><span>⚔ ${e.damage}</span><span>➶ ${e.speed}</span><span>☠ ${save.bestiary[e.id]}</span></div>` : ''}
        </div></div>`;
    }).join('');
    this.show('bestiary', `<div class="panel wide"><h2>Bestiário</h2>
      <div class="essence">${found}/${ENEMIES.length} criaturas registradas</div>
      <div class="ctabs">${tabs}</div>
      ${this.bestiaryCat !== 'all' ? `<p class="hint cat-desc">${CATEGORY_INFO[this.bestiaryCat].desc}</p>` : ''}
      <div class="beasts">${cards}</div>
      <div class="tabs-back"><button class="btn small" data-a="nav" data-v="menu">Voltar</button></div></div>`);
  }

  credits(): void {
    const row = (what: string, who: string, lic: string) => `<tr><td>${what}</td><td>${who}</td><td>${lic}</td></tr>`;
    this.show('credits', `<div class="panel narrow"><h2>Créditos</h2>
      <p class="hint" style="margin-top:0">Jogo por Eros Karsburg. Assets de artistas que liberam seu trabalho para todos:</p>
      <table class="stats-table credits">
        ${row('Heróis, esqueletos, masmorra e cemitério', 'Kay Lousberg (KayKit)', 'CC0')}
        ${row('Monstros e criaturas', 'Quaternius', 'CC0 · Bruxa: CC BY 3.0')}
        ${row('Texturas de terreno', 'Poly Haven', 'CC0')}
        ${row('Ícones', 'Lorc, Delapouite, sbed e Heavenly Dog (game-icons.net)', 'CC BY 3.0')}
        ${row('Fontes', 'Nosifer, Cinzel, Crimson Pro (Google Fonts)', 'OFL')}
      </table>
      <div class="tabs-back"><button class="btn small" data-a="nav" data-v="menu">Voltar</button></div></div>`);
  }

  shop(save: SaveData): void {
    const cards = SHOP.map((s) => {
      const lvl = save.shop[s.id] ?? 0;
      const max = lvl >= s.maxLevel;
      const cost = shopCost(s, lvl);
      const p = Array.from({ length: s.maxLevel }, (_, k) => `<div class="pip ${k < lvl ? 'on' : ''}"></div>`).join('');
      return `<div class="card">${iconSvg(s.id, SHOP_COLORS[s.id] ?? 0xb388ff, { size: 48 })}<div class="name">${esc(s.name)}</div><div class="desc">${esc(s.desc)}</div>
        <div class="pips">${p}</div>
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
        ${(['low', 'medium', 'high'] as const).map((q) => `<option value="${q}" ${o.quality === q ? 'selected' : ''}>${{ low: 'Baixa (sem lanterna)', medium: 'Média', high: 'Alta (sombras)' }[q]}</option>`).join('')}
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
      ['Vilões derrotados', w.villainsKilled.toString()],
    ];
    const c = p.char;
    this.show('pause', `<div class="panel narrow"><h2>Pausado</h2>
      <div class="pause-kit">${iconSvg(c.relic.id, c.color, { size: 40, round: true, frame: '#c9a227' })}<div><b>${esc(c.relic.name)}</b><br><small>${esc(c.relic.desc)}</small></div></div>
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
        <span class="ico">${optionIcon(o, 64, rc)}</span><span class="name">${esc(t.title)}</span><span class="tag">${esc(t.tag)}</span>
        <ul>${t.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>${banish}</button>`;
    }).join('');
    const actions = shrine ? '' : `<div class="row">
      <button class="btn small" data-a="reroll" ${p.rerolls <= 0 ? 'disabled' : ''}>↻ Reroll (${p.rerolls}) <kbd>R</kbd></button>
      <button class="btn small" data-a="skip" ${p.skips <= 0 ? 'disabled' : ''}>⇥ Pular +10🪙 (${p.skips}) <kbd>X</kbd></button>
      <span class="hint" style="margin:0;align-self:center">Banimentos: ${p.banishes}</span></div>`;
    const title = shrine ? 'Bênção Profana' : `Nível ${p.level - w.pendingLevels + 1}!`;
    this.show('levelup', `<div class="panel"><div class="levelup-title">${title}</div>
      ${!shrine && w.pendingLevels > 1 ? `<p class="hint" style="margin:0">+${w.pendingLevels - 1} escolhas na fila</p>` : ''}
      <div class="choices">${cards}</div>${actions}</div>`, true);
  }

  victory(): void {
    this.show('victory', `<div class="panel narrow"><h1 class="logo" style="font-size:56px">AMANHECEU</h1>
      <p class="tagline">O Devorador caiu e a lua voltou ao céu. Mas a horda… a horda não dorme.</p>
      <div class="row"><button class="btn primary" data-a="endless">Continuar na noite eterna</button><button class="btn" data-a="endvictory">Encerrar run</button></div></div>`);
  }

  results(d: ResultData): void {
    const s = d.summary;
    const dmg = Object.entries(s.damageByWeapon).filter(([id]) => id !== 'ambiente').sort((a, b) => b[1] - a[1]);
    const max = dmg[0]?.[1] ?? 1;
    const rows = dmg.map(([id, v]) => {
      const def = WEAPON_BY_ID[id];
      return `<tr><td><span class="res-w">${def ? iconSvg(id, def.color, { size: 26 }) + ' ' + esc(def.name) : esc(id)}</span><div class="bar"><div style="width:${(v / max) * 100}%"></div></div></td>
        <td>${formatNum(v)} · ${s.killsByWeapon[id] ?? 0}☠</td></tr>`;
    }).join('');
    const ach = d.newAchievements.map((id) => ACHIEVEMENTS.find((a) => a.id === id)!).map((a) => `<div class="toast good" style="animation:none">🏆 ${esc(a.name)} +✦${a.essence}</div>`).join('');
    const chars = d.unlockedChars.map((id) => `<div class="toast boss" style="animation:none">Novo herói: ${esc(CHARACTERS.find((c) => c.id === id)!.name)}</div>`).join('');
    const cause = !s.won && d.killedBy ? `<p class="hint" style="margin:-6px 0 8px">Morto por: ${esc(d.killedBy)}</p>` : '';
    this.show('results', `<div class="panel"><h2>${s.won ? 'Você viu o amanhecer!' : 'Você tombou na escuridão…'}</h2>${cause}
      <div class="result-big"><div>${fmtTime(s.seconds)}<small>tempo</small></div><div>${s.kills}<small>abates</small></div>
      <div>${s.level}<small>nível</small></div><div>${s.villains}<small>vilões</small></div><div style="color:#b388ff">+${d.essence}<small>essência</small></div></div>
      <div style="display:flex;flex-direction:column;align-items:center;gap:6px">${ach}${chars}</div>
      <table class="stats-table">${rows}</table>
      <div class="row"><button class="btn primary" data-a="play" data-v="${s.character}">Jogar de novo</button><button class="btn" data-a="nav" data-v="menu">Menu</button></div></div>`);
  }

  // ---------------- HUD ----------------

  private set(id: string, key: 'text' | 'width' | 'height', v: string): void {
    const k = id + key;
    if (this.last[k] === v) return;
    this.last[k] = v;
    const el = $(id);
    if (key === 'text') el.textContent = v;
    else if (key === 'width') el.style.width = v;
    else el.style.height = v;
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
    document.body.classList.toggle('low-hp', p.hp / maxHp < 0.3);
    document.body.classList.toggle('blood-moon', w.bloodMoon > 0);

    // Habilidade
    if (this.abilitySig !== p.char.id) {
      this.abilitySig = p.char.id;
      $('abilityIcon').innerHTML = iconSvg(p.char.ability.id, p.char.color, { size: 58, frame: '#ff1744' });
      $('ability').title = `${p.char.ability.name}: ${p.char.ability.desc}`;
    }
    const cdFrac = Math.max(0, w.abilityCd) / p.char.ability.cooldown;
    this.set('abilityCd', 'height', `${(cdFrac * 100).toFixed(0)}%`);
    this.set('abilityTxt', 'text', w.abilityCd > 0 ? Math.ceil(w.abilityCd).toString() : '');
    $('ability').classList.toggle('ready', w.abilityCd <= 0);

    // Clima
    let status = '';
    if (w.bloodMoon > 0) status = `🌕 LUA DE SANGUE ${Math.ceil(w.bloodMoon)}s`;
    else if (w.fogT > 0) status = `🌫 NÉVOA ${Math.ceil(w.fogT)}s`;
    $('status').classList.toggle('hidden', !status);
    if (status) this.set('status', 'text', status);

    const boss = w.bosses.find((b) => w.enemies.s.alive[b.idx] && Math.hypot(w.enemies.x[b.idx] - p.x, w.enemies.z[b.idx] - p.z) < 70);
    $('bossbar').classList.toggle('hidden', !boss);
    if (boss) {
      const e = w.enemies;
      this.set('bossName', 'text', ENEMIES[e.type[boss.idx]].name);
      this.set('bossFill', 'width', `${Math.max(0, (e.hp[boss.idx] / e.maxHp[boss.idx]) * 100).toFixed(1)}%`);
    }

    let prompt = '';
    if (w.nearChest >= 0) {
      const c = w.terrain.chests[w.nearChest];
      const name = CHEST_NAMES[c.kind];
      if (c.kind === 'blood') prompt = `[E] ${name} — pague ${w.bloodCost()} de vida`;
      else {
        const cost = w.costOf(c);
        prompt = cost === 0 ? `[E] Abrir ${name} (grátis)` : `[E] Abrir ${name} — ${cost} 🪙${p.gold < cost ? ' (sem ouro)' : ''}`;
      }
    } else if (w.nearSite >= 0) {
      const s = w.terrain.sites[w.nearSite];
      prompt = s.kind === 'campfire'
        ? `🔥 Fogueira: recuperando vida… (${Math.round(s.charge / 0.6 * 100)}%)`
        : `[E] Altar de Sangue — sacrifique ${Math.round(p.stats.get('maxHp') * 0.25)} de vida por uma bênção`;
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
        p.weapons.map((x) => `<div class="slot ${x.def.evolved ? 'evolved' : ''}" title="${esc(x.def.name)}">${iconSvg(x.def.id, x.def.color, { size: 40, frame: x.def.evolved ? '#ffcf4a' : undefined })}<b>${x.def.evolved ? '★' : x.level}</b></div>`).join('') +
        '<div class="sep"></div>' +
        p.passives.map((x) => `<div class="slot passive" title="${esc(PASSIVE_BY_ID[x.id].name)}">${iconSvg(x.id, PASSIVE_COLOR, { size: 32, round: true })}<b>${x.level}</b></div>`).join('');
    }

    if (++this.frame % 3 === 0) this.minimap(w);
  }

  private minimap(w: World): void {
    const ctx = this.mini;
    const S = 170;
    const R = 90;
    const p = w.player;
    const k = (S / 2) / R;
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = w.bloodMoon > 0 ? 'rgba(60,8,12,0.55)' : 'rgba(18,14,24,0.55)';
    ctx.fillRect(0, 0, S, S);
    const toX = (x: number) => S / 2 + (x - p.x) * k;
    const toY = (z: number) => S / 2 + (z - p.z) * k;
    ctx.strokeStyle = 'rgba(255,40,60,0.6)';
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
    const CH: Record<string, string> = { wood: '#a1887f', iron: '#cfd8dc', mimic: '#cfd8dc', gold: '#ffd740', blood: '#ff1744', elite: '#ffecb3' };
    for (const c of w.terrain.chests) {
      if (c.opened) continue;
      ctx.fillStyle = CH[c.kind];
      ctx.fillRect(toX(c.x) - 3, toY(c.z) - 3, 6, 6);
    }
    for (const s of w.terrain.sites) {
      if (s.used) continue;
      ctx.fillStyle = s.kind === 'campfire' ? '#ff9100' : '#b71c1c';
      ctx.beginPath();
      ctx.moveTo(toX(s.x), toY(s.z) - 4);
      ctx.lineTo(toX(s.x) + 4, toY(s.z) + 3);
      ctx.lineTo(toX(s.x) - 4, toY(s.z) + 3);
      ctx.fill();
    }
    for (const s of w.terrain.shrines) {
      if (s.used) continue;
      ctx.fillStyle = s.kind === 'power' ? '#40c4ff' : s.kind === 'greed' ? '#ffd740' : '#ff1744';
      ctx.beginPath();
      ctx.arc(toX(s.x), toY(s.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = '14px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of w.terrain.lairs) {
      if (l.state === 2) continue;
      // covis aparecem na borda do minimapa mesmo longe
      let x = toX(l.x);
      let y = toY(l.z);
      const dx = x - S / 2;
      const dy = y - S / 2;
      const d = Math.hypot(dx, dy);
      if (d > S / 2 - 10) {
        x = S / 2 + (dx / d) * (S / 2 - 10);
        y = S / 2 + (dy / d) * (S / 2 - 10);
      }
      ctx.fillStyle = '#ff1744';
      ctx.fillText('☠', x, y);
    }
    for (const b of w.bosses) {
      if (!e.s.alive[b.idx]) continue;
      ctx.fillStyle = '#ff1744';
      ctx.beginPath();
      ctx.arc(toX(e.x[b.idx]), toY(e.z[b.idx]), 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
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
