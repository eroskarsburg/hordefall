export type ColorblindMode = 'off' | 'protanopia' | 'deuteranopia' | 'tritanopia';

export interface Options {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  uiVolume: number;
  /** Escala de resolução interna (0,5–1). */
  renderScale: number;
  fullscreen: boolean;
  /** Limite de FPS (0 = sem limite / sincronizado com a tela). */
  fpsCap: number;
  brightness: number;
  /** Intensidade do bloom (0 = desligado). */
  bloom: number;
  /** Densidade de partículas (0,25–1). */
  particles: number;
  showFps: boolean;
  colorblind: ColorblindMode;
  uiScale: number;
  reduceFlashes: boolean;
  /** Teclas remapeadas: ação → código de tecla. */
  keys: Record<string, string>;
  sensitivity: number;
  invertY: boolean;
  shake: number;
  quality: 'low' | 'medium' | 'high';
  /** Resolução dinâmica: baixa a resolução interna quando o quadro passa do orçamento. */
  autoRes: boolean;
  /** Piloto automático (modo companheiro) e seus 3 sliders. WASD assume o controle. */
  autopilot: boolean;
  pilotApproach: number;
  pilotSafety: number;
  pilotTarget: number;
  /** Congelamento dispara sozinho quando a horda aperta. */
  autoFreeze: boolean;
  damageNumbers: boolean;
  manualAim: boolean;
}

export interface SaveData {
  version: number;
  essence: number;
  shop: Record<string, number>;
  unlocked: string[];
  achievements: string[];
  options: Options;
  best: { seconds: number; kills: number; level: number };
  totals: { runs: number; kills: number; wins: number };
  /** Abates acumulados por inimigo (bestiário). */
  bestiary: Record<string, number>;
  /** Maior nível de Pesadelo desbloqueado e o selecionado. */
  /** Prestígio: nível atual, selos disponíveis e níveis das passivas compradas com selos. */
  prestige: number;
  seals: number;
  perks: Record<string, number>;
  /** Tarefas: estilhaços acumulados, últimas vitórias, itens liberados e recarga do gelo ganha. */
  tasks: { shatters: number; recentWins: { phase: number; pilot: string }[]; items: string[]; freezeCdr: number };
  /** Fases: a maior liberada (1–6), a escolhida para a próxima rodada e as já vencidas. */
  phaseMax: number;
  phaseSel: number;
  phasesBeaten: number[];
  /** Últimas runs (estatísticas para balanceamento). */
  runLog: RunLogEntry[];
}

export interface RunLogEntry { at: number; char: string; seconds: number; level: number; stage: number; acts: number; kills: number; cause: string; prestige: number; dmg: Record<string, number> }

export const SAVE_VERSION = 1;

/** Heróis liberados desde o início (sem custo nem conquista). */
export const FREE_HEROES = ['kael', 'duda'];
const KEY = 'hordefall.save';

export function defaultOptions(): Options {
  return {
    masterVolume: 0.7, sfxVolume: 0.8, musicVolume: 0.5, uiVolume: 0.7, sensitivity: 1, invertY: false, shake: 1,
    quality: 'medium', autoRes: true, autopilot: true, pilotApproach: 8, pilotSafety: 4.5, pilotTarget: 40, autoFreeze: false, damageNumbers: true, manualAim: false,
    renderScale: 1, fullscreen: false, fpsCap: 0, brightness: 1, bloom: 0.6, particles: 1,
    showFps: false, colorblind: 'off', uiScale: 1, reduceFlashes: false, keys: {},
  };
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    essence: 0,
    shop: {},
    unlocked: [...FREE_HEROES],
    achievements: [],
    options: defaultOptions(),
    best: { seconds: 0, kills: 0, level: 0 },
    totals: { runs: 0, kills: 0, wins: 0 },
    bestiary: {},
    prestige: 0,
    seals: 0,
    perks: {},
    tasks: { shatters: 0, recentWins: [], items: [], freezeCdr: 0 },
    phaseMax: 1,
    phaseSel: 1,
    phasesBeaten: [],
    runLog: [],
  };
}

/** Migra saves antigos/incompletos preenchendo campos ausentes. */
export function migrate(raw: unknown): SaveData {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<SaveData>;
  return {
    version: SAVE_VERSION,
    essence: typeof r.essence === 'number' ? r.essence : 0,
    shop: { ...(r.shop ?? {}) },
    unlocked: Array.from(new Set([...FREE_HEROES, ...(r.unlocked ?? [])])),
    achievements: [...(r.achievements ?? [])],
    options: { ...d.options, ...(r.options ?? {}), keys: { ...(r.options?.keys ?? {}) } },
    best: { ...d.best, ...(r.best ?? {}) },
    totals: { ...d.totals, ...(r.totals ?? {}) },
    bestiary: { ...(r.bestiary ?? {}) },
    prestige: typeof r.prestige === 'number' ? r.prestige : 0,
    seals: typeof r.seals === 'number' ? r.seals : 0,
    perks: { ...(r.perks ?? {}) },
    tasks: { shatters: 0, recentWins: [], items: [], freezeCdr: 0, ...(r.tasks ?? {}) },
    phaseMax: typeof r.phaseMax === 'number' ? Math.max(1, Math.min(6, r.phaseMax)) : 1,
    phaseSel: typeof r.phaseSel === 'number' ? Math.max(1, Math.min(r.phaseMax ?? 1, r.phaseSel)) : 1,
    phasesBeaten: Array.isArray(r.phasesBeaten) ? r.phasesBeaten.filter((n) => typeof n === 'number') : [],
    runLog: Array.isArray(r.runLog) ? r.runLog.slice(-30) : [],
  };
}

export function loadSave(): SaveData {
  try {
    const s = localStorage.getItem(KEY);
    return migrate(s ? JSON.parse(s) : null);
  } catch {
    return defaultSave();
  }
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* armazenamento indisponível: segue sem salvar */
  }
}
