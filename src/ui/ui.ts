import { ACHIEVEMENTS, type RunSummary } from '../content/achievements';
import { CHARACTERS } from '../content/characters';
import { CATEGORY_INFO, ENEMIES } from '../content/enemies';
import { SHOP, shopCost } from '../content/meta';
import { ITEMS, ITEM_BY_ID, ITEM_INDEX } from '../content/items';
import { MERCHANT, PRESTIGE } from '../content/balance';
import { PRESTIGE_PERKS } from '../content/meta';
import { THEME } from './theme';
import { PASSIVE_BY_ID } from '../content/passives';
import type { EnemyCategory } from '../content/types';
import { WEAPON_BY_ID } from '../content/weapons';
import { PU_GOLD, PU_HEART, PU_MAGNET } from '../game/stores';
import { MAP_HALF } from '../game/terrain';
import { STAGES } from '../content/stages';
import { FOG } from '../content/balance';
import { RARITY_COLORS, RARITY_NAMES, describeOption, type UpgradeOption } from '../game/upgrades';
import { CHEST_NAMES, type World } from '../game/world';
import { formatNum } from '../render/overlay';
import type { Options, SaveData } from '../save/save';
import { iconSvg, toHex } from './icons';
import { enemyPortrait, heroPortrait } from './portraits';
import { BINDABLE, type BindId } from '../core/input';
import { TIPS } from '../content/tips';

export interface UIHandlers {
  play(charId: string): void;
  buyShop(id: string): void;
  buyChar(id: string): void;
  setOption<K extends keyof Options>(key: K, value: Options[K]): void;
  resume(): void;
  quitRun(): void;
  /** Abre a tela de mapa (pausa a run). */
  openMap(): void;
  choose(i: number): void;
  reroll(): void;
  banish(i: number): void;
  skip(): void;
  continueEndless(): void;
  nextStage(): void;
  ascend(): void;
  buyPerk(id: string): void;
  setPhase(n: number): void;
  endVictory(): void;
  click(): void;
  hover(): void;
  /** Remapeia a tecla de uma ação. */
  rebind(id: string, code: string): void;
  resetKeys(): void;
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
    case 'item':
      return iconSvg(o.id, ITEM_BY_ID[o.id].color, { size, frame, round: true });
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
  selChar = 'kael';
  private bestiaryCat: EnemyCategory | 'all' = 'all';

  constructor(private readonly h: UIHandlers) {
    // runas da barra de XP: camada apagada e camada acesa (recortada pelo preenchimento)
    const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    const runeHtml = Array.from({ length: 48 }, (_, k) => `<i>${RUNES[k % RUNES.length]}</i>`).join('');
    document.getElementById('runesDim')!.innerHTML = runeHtml;
    document.getElementById('runesLit')!.innerHTML = runeHtml;
    this.screens.addEventListener('click', (ev) => {
      const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-a]');
      if (!el || (el as HTMLButtonElement).disabled) return;
      ev.stopPropagation();
      this.h.click();
      const a = el.dataset.a!;
      const v = el.dataset.v ?? '';
      this.onAction(a, v);
    });
    // som de metal ao passar o mouse sobre botões e cartas
    this.screens.addEventListener('mouseover', (ev) => {
      const el = (ev.target as HTMLElement).closest<HTMLElement>('.btn, .choice, .hero-tab, .otab, .ptab');
      if (el && el !== this.hoverEl) {
        this.hoverEl = el;
        this.h.hover();
      }
    });
    // remapeamento: a próxima tecla pressionada vira a nova tecla da ação
    window.addEventListener('keydown', (ev) => {
      if (!this.capturing) return;
      ev.preventDefault();
      ev.stopPropagation();
      const id = this.capturing;
      this.capturing = null;
      if (ev.code !== 'Escape') this.h.rebind(id, ev.code);
      else this.options(this.lastOptions!, this.optionsBack, 'controls');
    }, true);
    this.screens.addEventListener('input', (ev) => {
      const el = ev.target as HTMLInputElement | HTMLSelectElement;
      const key = el.dataset.opt as keyof Options | undefined;
      if (!key) return;
      let value: unknown = el.value;
      if (el instanceof HTMLInputElement && el.type === 'checkbox') value = el.checked;
      else if (el instanceof HTMLInputElement && el.type === 'range') value = parseFloat(el.value);
      else if (el instanceof HTMLSelectElement && el.dataset.num === '1') value = parseFloat(el.value);
      this.h.setOption(key, value as never);
      const out = this.screens.querySelector(`[data-out="${key}"]`);
      if (out && typeof value === 'number') {
        const unit = (out as HTMLElement).dataset.unit;
        out.textContent = unit !== undefined ? `${value}${unit}` : `${Math.round(value * 100)}%`;
      }
      if (key === 'quality' || key === 'colorblind' || key === 'fullscreen') this.h.hover();
    });
  }

  private onAction(a: string, v: string): void {
    switch (a) {
      case 'nav': this.navCb?.(v); break;
      case 'play': this.h.play(v); break;
      case 'shop': this.h.buyShop(v); break;
      case 'buychar': this.h.buyChar(v); break;
      case 'selchar': this.selChar = v; this.navCb?.(this.screen === 'gallery' ? 'gallery' : 'chars'); break;
      case 'bcat': this.bestiaryCat = v as EnemyCategory | 'all'; this.progressTab = 'bestiary'; this.navCb?.('progress'); break;
      case 'resume': this.h.resume(); break;
      case 'map': this.h.openMap(); break;
      case 'quit': this.h.quitRun(); break;
      case 'choose': this.h.choose(+v); break;
      case 'reroll': this.h.reroll(); break;
      case 'banish': this.h.banish(+v); break;
      case 'skip': this.h.skip(); break;
      case 'endless': this.h.continueEndless(); break;
      case 'ascend': this.h.ascend(); break;
      case 'perk': this.h.buyPerk(v); break;
      case 'phase': this.h.setPhase(+v); break;
      case 'nextstage': this.h.nextStage(); break;
      case 'endvictory': this.h.endVictory(); break;
      case 'otab': if (this.lastOptions) this.options(this.lastOptions, this.optionsBack, v); break;
      case 'ptab': this.progressTab = v; this.navCb?.('progress'); break;
      case 'bind': this.capturing = v; this.screens.querySelector(`[data-v="${v}"]`)?.classList.add('capturing'); break;
      case 'resetkeys': this.h.resetKeys(); break;
      case 'closegame': window.close(); break;
    }
  }

  navCb: ((v: string) => void) | null = null;
  private hoverEl: HTMLElement | null = null;
  private capturing: string | null = null;
  private lastOptions: Options | null = null;
  /** Passiva de prestígio Piloto Fino: metros extras no alcance dos sliders. */
  pilotBonus = 0;
  /** Tela de onde as Configurações foram abertas ('menu' ou 'pause'). */
  optionsBack = 'menu';
  private progressTab = 'shop';

  /** Seletor de dificuldade: Pesadelo 0..N (desbloqueia vencendo o Ato I no nível anterior). */
  /** Escolha da fase (1–6): as liberadas ficam clicáveis; vencidas ganham uma marca. */
  private phaseRow(save: SaveData): string {
    const btns = STAGES.map((s) => {
      const locked = s.id > save.phaseMax;
      const beaten = save.phasesBeaten.includes(s.id);
      return `<button class="nm ${s.id === save.phaseSel ? 'sel' : ''}" data-a="phase" data-v="${s.id}" ${locked ? 'disabled' : ''} title="${esc(s.name)}">${locked ? '🔒' : beaten ? `${s.id}✓` : s.id}</button>`;
    }).join('');
    const cur = STAGES[save.phaseSel - 1];
    return `<div class="nm-row"><span class="kit-tag">Fase</span>${btns}<span class="nm-hint">${esc(cur?.name ?? '')}</span></div>`;
  }

  /** Prestígio: nível, selos, botão Ascender (depois da fase 6) e as passivas compradas com selos. */
  private prestigeRow(save: SaveData): string {
    const canAscend = save.phasesBeaten.includes(STAGES.length) && save.prestige < PRESTIGE.max;
    const perks = PRESTIGE_PERKS.map((p) => {
      const lvl = save.perks[p.id] ?? 0;
      const can = lvl < p.max && save.seals > 0;
      return `<button class="nm perk ${lvl ? 'sel' : ''}" data-a="perk" data-v="${p.id}" ${can ? '' : 'disabled'} title="${esc(p.desc)}">${esc(p.name)} ${lvl}/${p.max}</button>`;
    }).join('');
    const next = save.prestige < PRESTIGE.max
      ? `próximo: inimigos ×${Math.pow(PRESTIGE.hpMul, save.prestige + 1).toFixed(2)} vida, essência +${Math.round((save.prestige + 1) * PRESTIGE.essence * 100)}%`
      : 'prestígio máximo';
    return `<div class="nm-row"><span class="kit-tag">Prestígio ${save.prestige}</span>
      <button class="nm ${canAscend ? 'sel' : ''}" data-a="ascend" ${canAscend ? '' : 'disabled'} title="Vença a fase 6 para ascender">Ascender ✦</button>
      <span class="nm-hint">Selos: ${save.seals} · ${next}</span></div>
      <div class="nm-row perks">${perks}</div>`;
  }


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
    const tip = TIPS[Math.floor(Math.random() * TIPS.length)];
    this.show('menu', `
      <div class="title-screen">
        <div class="title-left">
          <div class="logo-wrap"><div class="logo-smoke"></div><h1 class="logo">HORDEFALL</h1><div class="logo-runes">ᚺᛟᚱᛞᛖᚠᚨᛚᛚ</div></div>
          <p class="tagline">A lua foi engolida. Os mortos acordaram. Sobreviva até o amanhecer.</p>
          <nav class="title-menu">
            <button class="btn tbtn primary" data-a="nav" data-v="chars"><span>Jogar</span></button>
            <button class="btn tbtn" data-a="nav" data-v="gallery"><span>Personagens</span></button>
            <button class="btn tbtn" data-a="nav" data-v="progress"><span>Progressão</span></button>
            <button class="btn tbtn" data-a="nav" data-v="options"><span>Configurações</span></button>
            <button class="btn tbtn" data-a="nav" data-v="credits"><span>Créditos</span></button>
            <button class="btn tbtn" data-a="nav" data-v="quitgame"><span>Sair</span></button>
          </nav>
          <div class="title-foot">
            <div class="essence">${iconSvg('essence', 0xb388ff, { size: 20, bare: true })} ${save.essence} de essência</div>
            <p class="hint">Recorde: ${fmtTime(save.best.seconds)} · ${save.best.kills} abates · nível ${save.best.level}</p>
          </div>
        </div>
        <div class="title-tip"><b>${tip.kind === 'dica' ? 'Dica' : 'Fragmento'}</b> ${esc(tip.text)}</div>
      </div>`);
  }

  /** Progressão: melhorias permanentes, conquistas e bestiário em abas. */
  progress(save: SaveData): void {
    const tab = this.progressTab;
    const tabs = ([['shop', 'Santuário'], ['ach', 'Conquistas'], ['bestiary', 'Bestiário']] as const)
      .map(([id, n]) => `<button class="ptab ${tab === id ? 'sel' : ''}" data-a="ptab" data-v="${id}">${n}</button>`).join('');
    if (tab === 'ach') this.achievements(save);
    else if (tab === 'bestiary') this.bestiary(save);
    else this.shop(save);
    this.screens.querySelector('.panel')?.insertAdjacentHTML('afterbegin', `<div class="ptabs">${tabs}</div>`);
    this.screen = 'progress';
  }

  /** "Sair": tenta fechar a aba; navegadores só deixam fechar janelas abertas por script. */
  farewell(): void {
    this.show('farewell', `<div class="panel narrow farewell"><h1 class="logo" style="font-size:46px">A NOITE ESPERA</h1>
      <p class="tagline">Os mortos não têm pressa. Volte quando quiser.</p>
      <div class="row"><button class="btn" data-a="closegame">Fechar o jogo</button><button class="btn primary" data-a="nav" data-v="menu">Voltar</button></div>
      <p class="hint">Se a aba não fechar, o navegador bloqueou o fechamento. Feche-a normalmente.</p></div>`);
  }

  chars(save: SaveData, gallery = false): void {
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

    this.show(gallery ? 'gallery' : 'chars', `<div class="panel wide chars-panel">
      <h2>${gallery ? 'Personagens' : 'Escolha seu herói'}</h2>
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
          ${this.phaseRow(save)}
          ${this.prestigeRow(save)}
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

  /** Configurações em abas (tudo salvo no localStorage). */
  options(o: Options, back = 'menu', tab = 'video'): void {
    this.lastOptions = o;
    this.optionsBack = back;
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const range = (k: keyof Options, label: string, min: number, max: number, step: number, fmt = pct) => {
      const v = o[k] as number;
      return `<div class="opt"><span>${label} <span class="ov" data-out="${k}">${fmt(v)}</span></span>
        <input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-opt="${k}"></div>`;
    };
    const check = (k: keyof Options, label: string, hint = '') =>
      `<label class="opt"><span>${label}${hint ? `<small>${hint}</small>` : ''}</span><input type="checkbox" data-opt="${k}" ${o[k] ? 'checked' : ''}></label>`;
    const select = (k: keyof Options, label: string, opts: [string | number, string][]) =>
      `<div class="opt"><span>${label}</span><select data-opt="${k}" data-num="${typeof opts[0][0] === 'number' ? 1 : 0}">
        ${opts.map(([v, n]) => `<option value="${v}" ${String(o[k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
    const keyName = (code: string) => code.replace(/^Key/, '').replace(/^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'Shift dir.').replace('Space', 'Espaço').replace('ControlLeft', 'Ctrl').replace('Arrow', 'Seta ');
    let body = '';
    if (tab === 'video') {
      body = `${select('quality', 'Qualidade gráfica', [['low', 'Baixa (sem lanterna, sem bloom)'], ['medium', 'Média'], ['high', 'Alta (sombras)']])}
        ${range('renderScale', 'Resolução interna', 0.5, 1, 0.05)}
        ${check('autoRes', 'Resolução automática (baixa quando o jogo pesa)')}
        ${check('fullscreen', 'Tela cheia')}
        ${select('fpsCap', 'Limite de FPS', [[0, 'Sincronizado com a tela (V-Sync)'], [30, '30'], [60, '60'], [120, '120'], [144, '144']])}
        ${range('brightness', 'Brilho', 0.6, 1.6, 0.05)}
        ${range('bloom', 'Bloom (brilho da magia)', 0, 1.5, 0.05)}
        ${range('particles', 'Partículas', 0.25, 1, 0.05)}`;
    } else if (tab === 'audio') {
      body = `${range('masterVolume', 'Volume geral', 0, 1, 0.05)}${range('musicVolume', 'Música', 0, 1, 0.05)}
        ${range('sfxVolume', 'Efeitos', 0, 1, 0.05)}${range('uiVolume', 'Interface', 0, 1, 0.05)}`;
    } else if (tab === 'controls') {
      const rows = (Object.keys(BINDABLE) as BindId[]).map((id) => {
        const code = o.keys[id] ?? BINDABLE[id].key;
        return `<div class="opt bind-row"><span>${BINDABLE[id].label}</span><button class="btn small keycap" data-a="bind" data-v="${id}">${esc(keyName(code))}</button></div>`;
      }).join('');
      body = `${rows}${range('sensitivity', 'Sensibilidade do mouse', 0.2, 3, 0.05)}${check('invertY', 'Inverter eixo Y')}
        <div class="row left"><button class="btn small" data-a="resetkeys">Restaurar padrão</button></div>
        <p class="hint">Clique numa tecla e pressione a nova (Esc cancela). Controle: analógicos movem e giram a câmera; A pula, B dash, LB habilidade, X interage, Start pausa.</p>`;
    } else if (tab === 'gameplay') {
      body = `${range('shake', 'Tremor de tela', 0, 1.5, 0.05)}${check('damageNumbers', 'Números de dano')}
        ${check('showFps', 'Mostrar FPS')}${check('manualAim', 'Mira manual', 'Q alterna em jogo')}`;
    } else {
      body = `${select('colorblind', 'Modo daltônico', [['off', 'Desligado'], ['protanopia', 'Protanopia (vermelho)'], ['deuteranopia', 'Deuteranopia (verde)'], ['tritanopia', 'Tritanopia (azul)']])}
        ${range('uiScale', 'Tamanho da interface', 0.8, 1.4, 0.05)}
        ${check('reduceFlashes', 'Reduzir flashes', 'menos clarões, tremor e bloom')}
        <div class="opt"><span>Idioma</span><select disabled><option>Português (Brasil)</option></select></div>`;
    }
    const tabs = ([['video', 'Vídeo'], ['audio', 'Áudio'], ['controls', 'Controles'], ['gameplay', 'Jogabilidade'], ['access', 'Acessibilidade']] as const)
      .map(([id, n]) => `<button class="otab ${tab === id ? 'sel' : ''}" data-a="otab" data-v="${id}">${n}</button>`).join('');
    this.show(back === 'pause' ? 'pause-options' : 'options', `<div class="panel options-panel"><h2>Configurações</h2>
      <div class="otabs">${tabs}</div><div class="opt-body">${body}</div>
      <div class="tabs-back"><button class="btn small" data-a="nav" data-v="${back}">Voltar</button></div></div>`, back === 'pause');
  }

  pause(w: World, opts?: Options): void {
    if (opts) this.lastOptions = opts;
    const p = w.player;
    const s = p.stats.all();
    const rows: [string, string][] = [
      ['Vida máxima', Math.round(s.maxHp).toString()], ['Regeneração', `${s.regen.toFixed(1)}/s`], ['Armadura', Math.round(s.armor).toString()],
      ['Dano', `${Math.round(s.damage * 100)}%`], ['Vel. de ataque', `${Math.round(s.attackSpeed * 100)}%`], ['Área', `${Math.round(s.area * 100)}%`],
      ['Projéteis extras', Math.floor(s.amount).toString()], ['Crítico', `${Math.round(s.critChance * 100)}% · ×${s.critDamage.toFixed(2)}`],
      ['Velocidade', s.moveSpeed.toFixed(1)], ['Sorte', `${Math.round(s.luck * 100)}%`], ['Coleta', s.magnet.toFixed(1)], ['XP', `${Math.round(s.xpGain * 100)}%`],
      ['Vilões derrotados', w.villainsKilled.toString()], ['DPS recente', formatNum(w.dpsEma)],
    ];
    const c = p.char;
    const weapons = p.weapons.map((x) => {
      const st = x.st;
      return `<div class="tip-card">${iconSvg(x.def.id, x.def.color, { size: 40, frame: x.def.evolved ? '#ffcf4a' : undefined })}
        <div><b>${esc(x.def.name)}</b> <small>${x.def.evolved ? '★ evoluída' : `nível ${x.level}/5`}</small>
        <p>Dano ${formatNum(st.damage)} · recarga ${st.cooldown.toFixed(2)}s · qtd ${st.amount} · área ${Math.round(st.area * 100)}%</p>
        ${x.def.evolution && !x.def.evolved ? `<p class="evo">Evolui com ${esc(PASSIVE_BY_ID[x.def.evolution.requires]?.name ?? '')} + baú</p>` : ''}</div></div>`;
    }).join('');
    const items = ITEMS.filter((d) => w.itemCounts[ITEM_INDEX[d.id]] > 0).map((d) =>
      `<div class="tip-card small" style="--rc:${RARITY_COLORS[d.rarity]}">${iconSvg(d.id, d.color, { size: 30, round: true, frame: RARITY_COLORS[d.rarity] })}
        <div><b>${esc(d.name)} ×${w.itemCounts[ITEM_INDEX[d.id]]}</b><p>${esc(d.desc)}</p></div></div>`).join('');
    const o = this.lastOptions;
    const slider = (k: 'pilotApproach' | 'pilotSafety' | 'pilotTarget', label: string, min: number, max: number, step: number, unit: string, hint: string) =>
      `<div class="opt"><span>${label} <span class="ov" data-out="${k}" data-unit="${unit}">${o ? o[k] : ''}${unit}</span><small>${hint}</small></span>
        <input type="range" min="${min}" max="${max}" step="${step}" value="${o ? o[k] : min}" data-opt="${k}"></div>`;
    const pb = this.pilotBonus;
    const pilot = `<div class="pilot-box"><h3>Piloto automático</h3>
      <label class="opt"><span>Ligado<small>WASD assume o controle; soltar devolve ao piloto</small></span><input type="checkbox" data-opt="autopilot" ${o?.autopilot ? 'checked' : ''}></label>
      ${slider('pilotApproach', 'Aproximação', 3, 18 + pb, 0.5, ' m', 'perto = mais dano e mais risco')}
      ${slider('pilotSafety', 'Raio de segurança', 1.5, 10 + pb, 0.5, ' m', 'grande = cauteloso, coleta menos')}
      ${slider('pilotTarget', 'Prioridade de alvo', 0, 100, 5, '', '0 = fracos e coleta · 100 = elites e chefe')}
      <label class="opt"><span>Congelamento automático<small>dispara sozinho quando a horda aperta</small></span><input type="checkbox" data-opt="autoFreeze" ${o?.autoFreeze ? 'checked' : ''}></label></div>`;
    this.show('pause', `<div class="panel wide pause-panel"><h2>Pausado <small class="act-small">${esc(w.stageDef.name)}</small></h2>
      ${pilot}
      <div class="pause-cols">
        <div><div class="pause-kit">${iconSvg(c.relic.id, c.color, { size: 40, round: true, frame: '#c9a227' })}<div><b>${esc(c.relic.name)}</b><br><small>${esc(c.relic.desc)}</small></div></div>
        <table class="stats-table">${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table></div>
        <div><h3>Armas</h3>${weapons}${items ? `<h3>Itens</h3><div class="tip-items">${items}</div>` : ''}</div>
      </div>
      <div class="row"><button class="btn primary" data-a="resume">Continuar</button><button class="btn" data-a="map">Mapa <kbd>M</kbd></button><button class="btn" data-a="nav" data-v="pause-options">Opções</button><button class="btn" data-a="quit">Desistir</button></div>
      <p class="hint">Clique em Continuar para recapturar o mouse.</p></div>`, true);
  }

  /**
   * Tela de mapa: visão de cima, norte para cima, com névoa onde o herói ainda não passou.
   * Mostra baús, santuários, locais, covis e o portal das áreas já vistas.
   */
  mapView(w: World): void {
    const SIZE = 640;
    this.show('map', `<div class="panel map-panel"><h2>Mapa <small class="act-small">${esc(w.arena ? 'Arena do Ceifador Coroado' : w.stageDef.name)}</small></h2>
      <div class="map-wrap"><span class="cardinal n">N</span><span class="cardinal s">S</span><span class="cardinal w">O</span><span class="cardinal e">L</span>
      <canvas id="bigmap" width="${SIZE}" height="${SIZE}"></canvas></div>
      <p class="hint map-legend"><i style="background:#ffc94a"></i>baú <i style="background:#69f0ae"></i>santuário <i style="background:#ff7043"></i>local <i style="background:#ff1744"></i>portal / covil <i style="background:#40c4ff"></i>você</p>
      <div class="row"><button class="btn primary" data-a="resume">Voltar <kbd>M</kbd></button></div></div>`, true);
    const cv = document.getElementById('bigmap') as HTMLCanvasElement | null;
    const ctx = cv?.getContext('2d');
    if (!ctx) return;
    const t = w.terrain;
    const n = FOG.cells;
    const cs = SIZE / n;
    const toPx = (v: number) => ((v + MAP_HALF) / (MAP_HALF * 2)) * SIZE;
    // névoa: preto com manchas fixas; áreas vistas em ardósia, mais clara no alto
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const wx = -MAP_HALF + ((c + 0.5) / n) * MAP_HALF * 2;
        const wz = -MAP_HALF + ((r + 0.5) / n) * MAP_HALF * 2;
        if (w.explored[r * n + c]) {
          const h = Math.max(-6, Math.min(30, t.height(wx, wz)));
          const k = (h + 6) / 36;
          ctx.fillStyle = t.isLava(wx, wz) ? '#5a1a0c' : `rgb(${Math.round(26 + k * 40)},${Math.round(30 + k * 42)},${Math.round(44 + k * 46)})`;
        } else {
          const g = 8 + ((((c * 73856093) ^ (r * 19349663)) >>> 0) % 14);
          ctx.fillStyle = `rgb(${g},${g},${g})`;
        }
        ctx.fillRect(c * cs, r * cs, cs + 0.5, cs + 0.5);
      }
    }
    const seen = (x: number, z: number) => w.isExplored(x, z);
    const diamond = (x: number, z: number, s: number, col: string) => {
      const px = toPx(x), py = toPx(z);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(px, py - s); ctx.lineTo(px + s, py); ctx.lineTo(px, py + s); ctx.lineTo(px - s, py);
      ctx.closePath();
      ctx.fill();
    };
    for (const c of t.chests) if (!c.opened && seen(c.x, c.z)) { ctx.fillStyle = '#ffc94a'; ctx.fillRect(toPx(c.x) - 4, toPx(c.z) - 3, 8, 6); }
    for (const s of t.shrines) if (!s.used && seen(s.x, s.z)) diamond(s.x, s.z, 6, s.kind === 'sacrifice' ? '#ff1744' : s.kind === 'greed' ? '#ffd740' : '#80d8ff');
    for (const s of t.sites) if (!s.used && seen(s.x, s.z)) { ctx.fillStyle = s.kind === 'merchant' ? '#b388ff' : '#ff7043'; ctx.beginPath(); ctx.arc(toPx(s.x), toPx(s.z), 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.font = '16px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const l of t.lairs) if (l.state !== 2 && seen(l.x, l.z)) { ctx.fillStyle = '#ff1744'; ctx.fillText('☠', toPx(l.x), toPx(l.z)); }
    if (t.portal && seen(t.portal.x, t.portal.z)) diamond(t.portal.x, t.portal.z, 9, w.portalState === 'open' ? '#69f0ae' : '#ff1744');
    for (const a of w.altars) if (!a.done) diamond(a.x, a.z, 7, '#b388ff');
    // herói: seta azul na direção em que se move
    const p = w.player;
    const px = toPx(p.x), py = toPx(p.z);
    const f = p.facing;
    ctx.fillStyle = '#40c4ff';
    ctx.beginPath();
    ctx.moveTo(px + Math.sin(f) * 11, py + Math.cos(f) * 11);
    ctx.lineTo(px + Math.sin(f + 2.5) * 8, py + Math.cos(f + 2.5) * 8);
    ctx.lineTo(px + Math.sin(f - 2.5) * 8, py + Math.cos(f - 2.5) * 8);
    ctx.closePath();
    ctx.fill();
  }

  levelUp(w: World): void {
    const p = w.player;
    const shrine = w.state === 'shrine';
    this.focus = Math.min(this.focus, w.options.length - 1);
    const cards = w.options.map((o, i) => {
      const t = describeOption(o, w.levelOf(o));
      const isUp = o.type === 'weaponUp' || o.type === 'passiveUp' || o.type === 'statBuff' || o.type === 'item';
      const cursed = (o.type === 'newPassive' || o.type === 'passiveUp') && PASSIVE_BY_ID[o.id]?.cursed;
      const rc = cursed ? '#ff1744' : isUp ? RARITY_COLORS[o.rarity] : o.type.startsWith('new') ? '#e8dcc0' : '#9e9e9e';
      const rname = cursed ? 'Maldito' : isUp ? RARITY_NAMES[o.rarity] : o.type.startsWith('new') ? 'Novo' : '';
      const preview = w.previewLines(o);
      const lines = preview.length ? preview : t.lines;
      const banish = !shrine && p.banishes > 0 && o.type !== 'gold' && o.type !== 'heal'
        ? `<span class="banish" data-a="banish" data-v="${i}">⊘ Banir</span>` : '';
      return `<button class="choice ${i === this.focus ? 'focus' : ''} ${cursed ? 'cursed' : ''} r${isUp ? o.rarity : 0}" style="--rc:${rc}; --i:${i}" ${o.rarity >= 3 && isUp ? 'data-legendary' : ''} data-a="choose" data-v="${i}">
        <span class="key">${i + 1}</span><span class="rarity">${rname}</span>
        <span class="ico">${optionIcon(o, 72, rc)}</span><span class="name">${esc(t.title)}</span><span class="tag">${esc(t.tag)}</span>
        <ul class="${preview.length ? 'nums' : ''}">${lines.map((l) => `<li>${esc(l).replace('→', '<i>→</i>')}</li>`).join('')}</ul>
        ${preview.length && o.type !== 'statBuff' && t.lines.length && o.type !== 'weaponUp' ? '' : ''}${banish}</button>`;
    }).join('');
    const actions = shrine ? '' : `<div class="row">
      <button class="btn small" data-a="reroll" ${p.rerolls <= 0 ? 'disabled' : ''}>↻ Reroll (${p.rerolls}) <kbd>R</kbd></button>
      <button class="btn small" data-a="skip" ${p.skips <= 0 ? 'disabled' : ''}>⇥ Pular +10 ouro (${p.skips}) <kbd>X</kbd></button>
      <span class="hint" style="margin:0;align-self:center">Banimentos: ${p.banishes}</span></div>`;
    const title = shrine ? 'Bênção Profana' : `Nível ${p.level - w.pendingLevels + 1}`;
    this.show('levelup', `<div class="panel levelup-panel"><div class="levelup-title">${title}</div>
      ${!shrine && w.pendingLevels > 1 ? `<p class="hint" style="margin:0">+${w.pendingLevels - 1} escolhas na fila</p>` : ''}
      <div class="choices">${cards}</div>${actions}</div>`, true);
  }

  merchant(w: World): void {
    this.focus = Math.min(this.focus, w.options.length - 1);
    const cards = w.options.map((o, i) => {
      const d = ITEM_BY_ID[o.id];
      const rc = RARITY_COLORS[d.rarity];
      const can = !o.sold && w.player.gold >= (o.price ?? 0);
      return `<button class="choice merch ${o.sold ? 'sold' : ''} ${i === this.focus ? 'focus' : ''}" style="--rc:${rc}; --i:${i}" ${o.sold ? 'disabled' : ''} data-a="choose" data-v="${i}">
        <span class="key">${i + 1}</span><span class="rarity">${RARITY_NAMES[d.rarity]}</span>
        <span class="ico">${iconSvg(d.id, d.color, { size: 72, round: true, frame: rc })}</span><span class="name">${esc(d.name)}</span>
        <ul><li>${esc(d.desc)}</li></ul>
        <span class="price ${can ? '' : 'no'}">${o.sold ? 'VENDIDO' : `<i class="coin"></i>${o.price}`}</span></button>`;
    }).join('');
    this.show('merchant', `<div class="panel levelup-panel"><div class="levelup-title merchant-title">O Mercador Encapuzado</div>
      <p class="hint" style="margin:0">“Ouro não serve para os mortos. Para você, ainda serve.” · Seu ouro: <b style="color:var(--t-gold)">${Math.floor(w.player.gold)}</b></p>
      <div class="choices">${cards}</div>
      <div class="row"><button class="btn small" data-a="reroll" ${w.player.gold < MERCHANT.rerollCost ? 'disabled' : ''}>↻ Novas ofertas (${MERCHANT.rerollCost} ouro) <kbd>R</kbd></button>
      <button class="btn small" data-a="skip">Sair <kbd>X</kbd></button></div></div>`, true);
  }

  victory(w: World): void {
    const last = w.stage >= STAGES.length;
    this.show('victory', `<div class="panel narrow"><h1 class="logo" style="font-size:52px">${last ? 'A NOITE ACABOU' : `FASE ${w.stage} VENCIDA`}</h1>
      <p class="tagline">${last
        ? 'O Ceifador Coroado caiu. Você atravessou os seis reinos. Agora pode Ascender (prestígio).'
        : `${esc(w.stageDef.name)} ficou para trás. A fase ${w.stage + 1} foi liberada.`}${w.nightWin ? ' (Chefe derrotado na Noite: sem bônus de vitória.)' : ''}</p>
      <div class="row">
        <button class="btn primary" data-a="endvictory">Ver resultado</button>
        <button class="btn" data-a="endless">Continuar na Noite Sem Fim</button></div></div>`);
  }

  results(d: ResultData): void {
    const s = d.summary;
    const dmg = Object.entries(s.damageByWeapon).filter(([id]) => id !== 'ambiente').sort((a, b) => b[1] - a[1]);
    const max = dmg[0]?.[1] ?? 1;
    const label = (id: string) => (id === 'itens' ? 'Itens' : id === 'habilidade' ? 'Habilidade' : id);
    const rows = dmg.map(([id, v]) => {
      const def = WEAPON_BY_ID[id];
      return `<tr><td><span class="res-w">${def ? iconSvg(id, def.color, { size: 26 }) + ' ' + esc(def.name) : esc(label(id))}</span><div class="bar"><div style="width:${(v / max) * 100}%"></div></div></td>
        <td>${formatNum(v)} · ${s.killsByWeapon[id] ?? 0}☠</td></tr>`;
    }).join('');
    const ach = d.newAchievements.map((id) => ACHIEVEMENTS.find((a) => a.id === id)!).map((a) => `<div class="toast good" style="animation:none">🏆 ${esc(a.name)} +✦${a.essence}</div>`).join('');
    const chars = d.unlockedChars.map((id) => `<div class="toast boss" style="animation:none">Novo herói: ${esc(CHARACTERS.find((c) => c.id === id)!.name)}</div>`).join('');
    const cause = d.killedBy ? `<p class="hint" style="margin:-6px 0 8px">Morto por: <b>${esc(d.killedBy)}</b> no Ato ${s.stage}</p>` : '';
    const dead = !s.won && s.acts < 1;
    const title = s.acts >= 2 ? 'VOCÊ ATRAVESSOU A NOITE' : s.won ? 'A LUA RETORNA' : 'VOCÊ CAIU';
    const sub = s.acts >= 2 ? 'Nem o abismo conseguiu segurar você.' : s.won ? 'A horda recua por enquanto.' : 'A terra fria do cemitério guarda mais um nome.';
    this.show('results', `<div class="panel results-panel ${dead ? 'dead' : 'won'}"><h1 class="death-title">${title}</h1><p class="tagline">${sub}</p>${cause}
      <div class="result-big"><div>${fmtTime(s.seconds)}<small>tempo</small></div><div>${s.kills}<small>abates</small></div>
      <div>${s.level}<small>nível</small></div><div>${s.acts}<small>atos vencidos</small></div><div>${s.villains}<small>vilões</small></div><div>${s.items}<small>itens</small></div>
      <div class="essence-big">${iconSvg('essence', 0xb388ff, { size: 30, bare: true })}+${d.essence}<small>essência (permanente)</small></div></div>
      <div style="display:flex;flex-direction:column;align-items:center;gap:6px">${ach}${chars}</div>
      <table class="stats-table">${rows}</table>
      <div class="row">${s.won && s.phase < STAGES.length ? `<button class="btn primary" data-a="nextstage">Próxima fase (${s.phase + 1})</button>` : ''}<button class="btn ${s.won && s.phase < STAGES.length ? '' : 'primary'}" data-a="play" data-v="${s.character}">Jogar de novo</button><button class="btn" data-a="nav" data-v="menu">Menu</button></div></div>`);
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

  private setVar(id: string, name: string, v: string): void {
    const k = id + name;
    if (this.last[k] === v) return;
    this.last[k] = v;
    $(id).style.setProperty(name, v);
  }

  /** Liga uma classe por `ms` milissegundos (reinicia a animação). */
  private pulse(el: HTMLElement, cls: string, ms: number): void {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    const key = cls + (el.id || '');
    clearTimeout(this.pulseTimers[key]);
    this.pulseTimers[key] = window.setTimeout(() => el.classList.remove(cls), ms);
  }

  private pulseTimers: Record<string, number> = {};
  private ghost = 1;
  private ghostHold = 0;
  private lastHp = -1;
  private healAcc = 0;
  private healT = 0;
  private goldShown = 0;
  private lastLevel = 0;
  private bossGhost = 1;
  private itemSig = '';
  private wasReady = true;
  private readySlots: boolean[] = [];
  /** Cura agregada (para o número verde subir na cabeça do jogador). */
  onHeal: ((amount: number) => void) | null = null;

  /** Dano recebido: tremida e flash da barra. */
  playerHit(): void {
    this.pulse($('hpFrame'), 'hit', 300);
    this.ghostHold = THEME.time.ghostDelay;
    const f = $('flash');
    f.className = '';
    void f.offsetWidth;
    f.className = 'hurt';
  }

  /** Efeito de level up (texto, anel, flash). */
  levelUpFx(): void {
    const el = $('levelupFx');
    el.classList.remove('hidden');
    el.innerHTML = '<div class="lu-ring"></div><div class="lu-text">LEVEL UP!</div>';
    const f = $('flash');
    f.className = '';
    void f.offsetWidth;
    f.className = 'go';
    clearTimeout(this.pulseTimers.lu);
    this.pulseTimers.lu = window.setTimeout(() => el.classList.add('hidden'), THEME.time.levelUpIntroMs + 100);
  }

  /** Cartaz de item obtido. */
  itemBanner(id: string): void {
    const d = ITEM_BY_ID[id];
    if (!d) return;
    const el = document.createElement('div');
    el.className = 'ib';
    el.style.setProperty('--rc', RARITY_COLORS[d.rarity]);
    el.innerHTML = `${iconSvg(d.id, d.color, { size: 46, round: true, frame: RARITY_COLORS[d.rarity] })}<div><span class="rar">${RARITY_NAMES[d.rarity]} · item</span><b>${esc(d.name)}</b><p>${esc(d.desc)}</p></div>`;
    const box = $('itemBanner');
    box.appendChild(el);
    while (box.children.length > 3) box.firstElementChild!.remove();
    setTimeout(() => el.remove(), THEME.time.itemBannerMs);
  }

  hud(w: World, manualAim: boolean, dt = 1 / 60): void {
    const p = w.player;
    const maxHp = p.stats.get('maxHp');
    const hpFrac = Math.max(0, p.hp / maxHp);

    // XP + nível
    const xpFrac = Math.min(1, p.xp / p.xpNext);
    this.set('xpFill', 'width', `${(xpFrac * 100).toFixed(1)}%`);
    if (p.level !== this.lastLevel) {
      if (this.lastLevel) this.pulse($('lvl'), 'pop', 500);
      this.lastLevel = p.level;
      this.set('lvl', 'text', `${p.level}`);
    }
    document.querySelector('.xpbar')?.classList.toggle('full', xpFrac > 0.92);

    // Cronômetro regressivo da fase; no Enxame Final, conta o tempo extra em vermelho.
    const rem = w.remaining;
    this.set('timer', 'text', rem >= 0 ? fmtTime(Math.ceil(rem)) : `+${fmtTime(-rem)}`);
    $('timer').classList.toggle('overtime', rem < 0);
    $('timer').classList.toggle('hurry', rem >= 0 && rem <= 30);
    this.set('act', 'text', w.arena ? 'Arena do Ceifador Coroado' : w.endless ? 'ENXAME FINAL' : w.stageDef.name);

    // Vida: barra principal + barra "atrasada" + cura + escudo
    this.set('hpFill', 'height', `${(hpFrac * 100).toFixed(1)}%`);
    if (this.lastHp >= 0 && p.hp > this.lastHp + 0.01) {
      this.healAcc += p.hp - this.lastHp;
      this.healT = 0.35;
    }
    this.lastHp = p.hp;
    if (this.healT > 0) {
      this.healT -= dt;
      if (this.healT <= 0 && this.healAcc >= 1) {
        this.pulse($('hpFrame'), 'heal', 450);
        this.onHeal?.(this.healAcc);
        this.healAcc = 0;
      }
    }
    if (hpFrac >= this.ghost) {
      this.ghost = hpFrac;
    } else if (this.ghostHold > 0) this.ghostHold -= dt;
    else this.ghost = Math.max(hpFrac, this.ghost - THEME.time.ghostSpeed * dt);
    this.set('hpGhost', 'height', `${(this.ghost * 100).toFixed(1)}%`);
    const shield = w.wallT > 0 ? 1 : p.iframes > 0.4 ? Math.min(1, p.iframes / 2) : 0;
    this.set('hpShield', 'height', `${(shield * 100).toFixed(0)}%`);
    $('hpFrame').classList.toggle('shielded', shield > 0);
    this.set('hpText', 'text', `${Math.ceil(Math.max(0, p.hp))} / ${Math.round(maxHp)}`);
    document.body.classList.toggle('low-hp', hpFrac < 0.3);
    document.body.classList.toggle('blood-moon', w.bloodMoon > 0);

    // Contadores (ouro rola até o valor real com um "pop")
    this.set('kills', 'text', `${p.kills}`);
    const g = Math.floor(p.gold);
    if (g > this.goldShown + 0.5) {
      this.goldShown += Math.max(1, (g - this.goldShown) * Math.min(1, THEME.time.goldRoll * dt));
      if (this.goldShown > g) this.goldShown = g;
      if (!$('goldBox').classList.contains('pop')) this.pulse($('goldBox'), 'pop', 160);
    } else this.goldShown = g;
    this.set('gold', 'text', `${Math.floor(this.goldShown)}`);

    // Medidores
    this.set('dashFill', 'width', `${Math.max(0, Math.min(100, (1 - p.dashCd / p.char.dashCooldown) * 100)).toFixed(0)}%`);
    this.set('momFill', 'width', `${Math.min(100, (w.momentumBonus / 0.55) * 100).toFixed(0)}%`);
    $('crosshair').classList.toggle('hidden', !manualAim);

    // Habilidade: recarga radial + flash ao ficar pronta
    if (this.abilitySig !== p.char.id) {
      this.abilitySig = p.char.id;
      $('abilityIcon').innerHTML = iconSvg(p.char.ability.id, p.char.color, { size: 62, frame: '#ff1744' });
      $('ability').title = `${p.char.ability.name}: ${p.char.ability.desc}`;
      if (!$('hpHeart').innerHTML) $('hpHeart').innerHTML = iconSvg('maxHp', 0xff1744, { size: 44, round: true, frame: '#c9a227' });
    }
    const ready = w.abilityCd <= 0;
    this.setVar('abilityCd', '--cd', (Math.max(0, w.abilityCd) / Math.max(0.01, w.abilityCdMax)).toFixed(3));
    this.set('abilityTxt', 'text', ready ? '' : Math.ceil(w.abilityCd).toString());
    $('ability').classList.toggle('ready', ready);
    if (ready && !this.wasReady) this.pulse($('ability'), 'flash', 500);
    this.wasReady = ready;

    // Clima e avisos
    let status = '';
    if (w.bloodMoon > 0) status = `${w.stage > 1 ? 'ECLIPSE DE SANGUE' : 'LUA DE SANGUE'} ${Math.ceil(w.bloodMoon)}s`;
    else if (w.fogT > 0) status = `NÉVOA ${Math.ceil(w.fogT)}s`;
    else if (w.stillT >= 3) status = 'A TERRA PUXA QUEM FICA PARADO';
    $('status').classList.toggle('hidden', !status);
    if (status) this.set('status', 'text', status);
    $('warn').classList.toggle('hidden', !(w.bossWarning > 0));

    // Chefe: barra com dano atrasado e fase
    const boss = w.bosses.find((b) => w.enemies.s.alive[b.idx] && Math.hypot(w.enemies.x[b.idx] - p.x, w.enemies.z[b.idx] - p.z) < 70);
    $('bossbar').classList.toggle('hidden', !boss);
    if (boss) {
      const e = w.enemies;
      const frac = Math.max(0, e.hp[boss.idx] / e.maxHp[boss.idx]);
      this.set('bossName', 'text', ENEMIES[e.type[boss.idx]].name);
      this.set('bossPhase', 'text', ['', 'FASE II', 'FASE III'][boss.phase] ?? '');
      this.set('bossFill', 'width', `${(frac * 100).toFixed(1)}%`);
      this.bossGhost = frac > this.bossGhost ? frac : Math.max(frac, this.bossGhost - 0.25 * dt);
      this.set('bossGhost', 'width', `${(this.bossGhost * 100).toFixed(1)}%`);
    } else this.bossGhost = 1;

    // Prompt de interação
    let prompt = '';
    if (w.nearChest >= 0) {
      const c = w.terrain.chests[w.nearChest];
      const name = CHEST_NAMES[c.kind];
      if (c.kind === 'blood') prompt = `[E] ${name} — pague ${w.bloodCost()} de vida`;
      else {
        const cost = w.costOf(c);
        prompt = cost === 0 ? `[E] Abrir ${name} (grátis)` : `[E] Abrir ${name} — ${cost} de ouro${p.gold < cost ? ' (sem ouro)' : ''}`;
      }
    } else if (w.nearSite >= 0) {
      const s = w.terrain.sites[w.nearSite];
      prompt = s.kind === 'campfire'
        ? `Fogueira: recuperando vida… (${Math.round(s.charge / 0.6 * 100)}%)`
        : s.kind === 'merchant' ? '[E] Mercador Encapuzado — trocar ouro por itens'
          : `[E] Altar de Sangue — sacrifique ${Math.round(p.stats.get('maxHp') * 0.25)} de vida por uma bênção`;
    } else if (w.nearPortal) {
      prompt = w.portalState === 'open'
        ? `[E] Atravessar o portal — ${w.hasNextStage ? 'próxima fase' : 'fim'}`
        : w.stageDef.finalArena ? '[E] Portal — descer à arena do chefe final' : '[E] Portal — invocar o chefe da fase';
    } else if (w.bossWarded) {
      const a = w.altars.find((x) => !x.done && Math.hypot(x.x - p.x, x.z - p.z) < 3.5);
      const left = w.altars.filter((x) => !x.done).length;
      prompt = a ? `Tomando o altar… ${Math.round((a.charge / 3) * 100)}%` : `O chefe está protegido: tome os altares (${left} restantes)`;
    } else if (w.activeShrine >= 0) {
      const s = w.terrain.shrines[w.activeShrine];
      const name = { frost: 'Altar da Geada', greed: 'Altar da Cobiça', sacrifice: 'Altar do Sacrifício' }[s.kind];
      const cost = { frost: 'custo: +4 s na recarga do congelamento', greed: 'custo: 60 s de horda mais forte', sacrifice: 'custo: −20% de vida máxima' }[s.kind];
      prompt = w.shrineBlocked ? `${name}: ${w.shrineBlocked}` : `${name}… ${Math.round(w.shrineProgress(w.activeShrine) * 100)}% (${cost})`;
    }
    $('prompt').classList.toggle('hidden', !prompt);
    if (prompt) this.set('prompt', 'text', prompt);

    // Armas (recarga radial + níveis), tomos e itens
    const sig = p.weapons.map((x) => x.def.id + x.level).join() + '|' + p.passives.map((x) => x.id + x.level).join();
    if (sig !== this.loadoutSig) {
      const prevCount = this.loadoutSig ? this.loadoutSig.split('|')[0].split(',').length : 0;
      this.loadoutSig = sig;
      $('loadout').innerHTML = p.weapons.map((x, i) => {
        const pips = x.def.evolved ? '<span class="star">★</span>' : `<span class="pips">${Array.from({ length: 5 }, (_, k) => `<i class="${k < x.level ? 'on' : ''}"></i>`).join('')}</span>`;
        return `<div class="slot ${x.def.evolved ? 'evolved' : ''} ${i >= prevCount ? 'new' : ''}" id="wslot${i}" title="${esc(x.def.name)}">${iconSvg(x.def.id, x.def.color, { size: 42, frame: x.def.evolved ? '#ffcf4a' : undefined })}<div class="cd"></div>${pips}</div>`;
      }).join('');
      $('passives').innerHTML = p.passives.map((x) => {
        const d = PASSIVE_BY_ID[x.id];
        return `<div class="slot passive ${d.cursed ? 'cursed' : ''}" title="${esc(d.name)}">${iconSvg(x.id, d.cursed ? 0xff1744 : PASSIVE_COLOR, { size: 32, round: true, frame: d.cursed ? '#ff1744' : undefined })}<b>${x.level}</b></div>`;
      }).join('');
      this.readySlots = [];
    }
    if (this.frame % 2 === 0) {
      p.weapons.forEach((x, i) => {
        const cd = x.st.cooldown > 0 && x.def.kind !== 'orbit' && x.def.kind !== 'aura' ? Math.max(0, Math.min(1, (x.def.kind === 'laser' && x.active > 0 ? 0 : x.timer) / x.st.cooldown)) : 0;
        const el = document.getElementById('wslot' + i);
        if (!el) return;
        el.style.setProperty('--cd', cd.toFixed(3));
        const r = cd <= 0.02;
        if (r && this.readySlots[i] === false && x.st.cooldown >= 1.2) this.pulse(el, 'ready-flash', 350);
        this.readySlots[i] = r;
      });
    }
    const isig = w.itemVersion.toString();
    if (isig !== this.itemSig) {
      this.itemSig = isig;
      $('items').innerHTML = ITEMS.filter((d) => w.itemCounts[ITEM_INDEX[d.id]] > 0).map((d) =>
        `<div class="slot item" title="${esc(d.name)}: ${esc(d.desc)}">${iconSvg(d.id, d.color, { size: 28, round: true, frame: RARITY_COLORS[d.rarity] })}${w.itemCounts[ITEM_INDEX[d.id]] > 1 ? `<b>${w.itemCounts[ITEM_INDEX[d.id]]}</b>` : ''}</div>`).join('');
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
      ctx.fillStyle = s.kind === 'frost' ? '#80d8ff' : s.kind === 'greed' ? '#ffd740' : '#ff1744';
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
    // portal (sempre visível, preso à borda quando longe) e altares da arena
    const portal = w.terrain.portal;
    if (portal) {
      let x = toX(portal.x);
      let y = toY(portal.z);
      const dx = x - S / 2;
      const dy = y - S / 2;
      const d = Math.hypot(dx, dy);
      if (d > S / 2 - 10) {
        x = S / 2 + (dx / d) * (S / 2 - 10);
        y = S / 2 + (dy / d) * (S / 2 - 10);
      }
      ctx.fillStyle = w.portalState === 'open' ? '#69f0ae' : '#b388ff';
      ctx.fillText('⛩', x, y);
    }
    for (const a of w.altars) {
      if (a.done) continue;
      ctx.fillStyle = '#b388ff';
      ctx.beginPath();
      ctx.arc(toX(a.x), toY(a.z), 5, 0, Math.PI * 2);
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
