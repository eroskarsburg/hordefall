export interface Options {
  masterVolume: number;
  sfxVolume: number;
  sensitivity: number;
  invertY: boolean;
  shake: number;
  quality: 'low' | 'medium' | 'high';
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
  nightmare: number;
  nightmareSel: number;
  /** Últimas runs (estatísticas para balanceamento). */
  runLog: RunLogEntry[];
}

export interface RunLogEntry { at: number; char: string; seconds: number; level: number; stage: number; acts: number; kills: number; cause: string; nightmare: number; dmg: Record<string, number> }

export const SAVE_VERSION = 1;

/** Heróis liberados desde o início (sem custo nem conquista). */
export const FREE_HEROES = ['kael', 'duda'];
const KEY = 'hordefall.save';

export function defaultOptions(): Options {
  return {
    masterVolume: 0.7, sfxVolume: 0.8, sensitivity: 1, invertY: false, shake: 1,
    quality: 'medium', damageNumbers: true, manualAim: false,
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
    nightmare: 0,
    nightmareSel: 0,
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
    options: { ...d.options, ...(r.options ?? {}) },
    best: { ...d.best, ...(r.best ?? {}) },
    totals: { ...d.totals, ...(r.totals ?? {}) },
    bestiary: { ...(r.bestiary ?? {}) },
    nightmare: typeof r.nightmare === 'number' ? r.nightmare : 0,
    nightmareSel: typeof r.nightmareSel === 'number' ? Math.min(r.nightmareSel, r.nightmare ?? 0) : 0,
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
