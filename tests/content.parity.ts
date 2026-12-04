/**
 * Gera o conteúdo do jogo (src/content) em C# para a versão Unity, inferindo os tipos a partir
 * dos próprios valores. Funções do conteúdo (curvas, fórmulas, checagens de conquista) não entram:
 * elas são traduzidas à mão em Assets/Hordefall/Sim/Content/ContentLogic.cs.
 * Saída: unity/Assets/Hordefall/Sim/Content/ContentData.g.cs — rodar: npm run parity
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'vitest';
import * as achievements from '../src/content/achievements';
import * as balance from '../src/content/balance';
import * as characters from '../src/content/characters';
import * as enemies from '../src/content/enemies';
import * as items from '../src/content/items';
import * as meta from '../src/content/meta';
import * as palette from '../src/content/palette';
import * as passives from '../src/content/passives';
import * as stages from '../src/content/stages';
import * as tips from '../src/content/tips';
import * as vfx from '../src/content/vfx';
import * as waves from '../src/content/waves';
import * as weapons from '../src/content/weapons';

const OUT = resolve(__dirname, '../unity/Assets/Hordefall/Sim/Content/ContentData.g.cs');

const MODULES: [string, Record<string, unknown>][] = [
  ['Balance', balance], ['Characters', characters], ['Enemies', enemies], ['Items', items],
  ['Meta', meta], ['Stages', stages], ['Passives', passives], ['Tips', tips], ['Waves', waves],
  ['Weapons', weapons], ['Vfx', vfx], ['Palette', palette], ['Achievements', achievements],
];
/** Exportações derivadas de outras (recriadas em C#) ou só de tela. */
const SKIP = /_BY_ID$|^(ITEM_INDEX|ENEMY_INDEX|BASE_WEAPONS)$/;
/** Nome da classe dos itens das listas. */
const LIST_ITEM: Record<string, string> = {
  CHARACTERS: 'CharacterDef', WEAPONS: 'WeaponDef', ENEMIES: 'EnemyDef', ITEMS: 'ItemDef', PASSIVES: 'PassiveDef',
  SHOP: 'ShopDef', STAGES: 'StageDef', WAVES: 'WaveSegment', WAVES_ACT2: 'WaveSegment', WAVES_ACT3: 'WaveSegment',
  ACHIEVEMENTS: 'AchievementDef', TIPS: 'TipDef',
};
/** Campos aninhados que são tipos compartilhados. */
const NESTED: Record<string, string> = {
  'StageDef.waves': 'WaveSegment', 'StageDef.events': 'WaveEvent', 'WeaponDef.base': 'WeaponStats',
  'WeaponDef.perLevel': 'WeaponStatsDelta', 'WaveSegment.mix': 'WaveMixEntry',
};
/** Objetos com chaves livres (Record<string, …>) viram Dictionary. */
const DICT = new Set(['CATEGORY_INFO', 'AMBIENT', 'WEAPON_ELEMENT', 'RESIST', 'RESIST.*', 'SOFT_CAPS', 'WEAPON_VFX',
  'WEAPON_STAT_LABELS', 'ItemDef.n', 'ArmorConfig.byCategory', 'ChestConfig.kindMult', 'ChestConfig.luck', 'ChestConfig.itemChance', 'SitesConfig.shrineTime']);

type T =
  | { k: 'num' } | { k: 'bool' } | { k: 'str' } | { k: 'mod' }
  | { k: 'arr'; e: T | null } | { k: 'cls'; name: string } | { k: 'dict'; v: T | null };

interface Cls { fields: Map<string, T>; present: Map<string, number>; instances: number }
const classes = new Map<string, Cls>();

const pascal = (s: string) => {
  if (/^[A-Z0-9_]+$/.test(s)) return s.toLowerCase().split('_').filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join('');
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const isMod = (o: Record<string, unknown>) =>
  typeof o.stat === 'string' && Object.keys(o).every((k) => ['stat', 'flat', 'pct', 'mult'].includes(k));

function merge(a: T | null, b: T | null, where: string): T | null {
  if (!a) return b;
  if (!b) return a;
  if (a.k !== b.k) throw new Error(`tipos diferentes em ${where}: ${a.k} x ${b.k}`);
  if (a.k === 'arr' && b.k === 'arr') return { k: 'arr', e: merge(a.e, b.e, where + '[]') };
  if (a.k === 'dict' && b.k === 'dict') return { k: 'dict', v: merge(a.v, b.v, where + '{}') };
  return a;
}

function infer(v: unknown, name: string, dictKey: string): T | null {
  if (typeof v === 'function' || v === undefined) return null;
  if (typeof v === 'number') return { k: 'num' };
  if (typeof v === 'boolean') return { k: 'bool' };
  if (typeof v === 'string') return { k: 'str' };
  if (Array.isArray(v)) {
    let e: T | null = null;
    for (const x of v) e = merge(e, infer(x, name, dictKey), name);
    return { k: 'arr', e };
  }
  const o = v as Record<string, unknown>;
  if (isMod(o)) return { k: 'mod' };
  if (DICT.has(dictKey)) {
    let t: T | null = null;
    for (const x of Object.values(o)) t = merge(t, infer(x, name + 'Value', dictKey + '.*'), name);
    return { k: 'dict', v: t };
  }
  let c = classes.get(name);
  if (!c) classes.set(name, (c = { fields: new Map(), present: new Map(), instances: 0 }));
  c.instances++;
  for (const [key, val] of Object.entries(o)) {
    const hint = NESTED[`${name}.${key}`] ?? name + pascal(key);
    const t = infer(val, hint, `${name}.${key}`);
    if (!t) continue;
    c.fields.set(key, merge(c.fields.get(key) ?? null, t, `${name}.${key}`)!);
    c.present.set(key, (c.present.get(key) ?? 0) + 1);
  }
  return { k: 'cls', name };
}

const d = (x: number) => {
  if (!Number.isFinite(x)) throw new Error(`não finito: ${x}`);
  const s = String(x);
  return /[.eE]/.test(s) ? s : `${s}.0`;
};
const fieldName = (cls: string, key: string) => {
  const f = pascal(key);
  return f === cls ? f + '_' : /^[0-9]/.test(f) ? '_' + f : f;
};
const optional = (cls: string, key: string) => {
  const c = classes.get(cls)!;
  return (c.present.get(key) ?? 0) < c.instances;
};
function cs(t: T | null, opt = false): string {
  if (!t) return 'double';
  switch (t.k) {
    case 'num': return opt ? 'double?' : 'double';
    case 'bool': return opt ? 'bool?' : 'bool';
    case 'str': return 'string';
    case 'mod': return 'Modifier';
    case 'arr': return cs(t.e) + '[]';
    case 'dict': return `Dictionary<string, ${cs(t.v)}>`;
    case 'cls': return t.name;
  }
}
function val(v: unknown, t: T | null, indent: string): string {
  if (!t) return 'default';
  switch (t.k) {
    case 'num': return d(v as number);
    case 'bool': return v ? 'true' : 'false';
    case 'str': return JSON.stringify(v);
    case 'mod': {
      const m = v as { stat: string; flat?: number; pct?: number; mult?: number };
      const parts = [`StatId.${pascal(m.stat)}`];
      if (m.flat !== undefined) parts.push(`flat: ${d(m.flat)}`);
      if (m.pct !== undefined) parts.push(`pct: ${d(m.pct)}`);
      if (m.mult !== undefined) parts.push(`mult: ${d(m.mult)}`);
      return `new Modifier(${parts.join(', ')})`;
    }
    case 'arr': {
      const xs = v as unknown[];
      const inner = indent + '    ';
      const simple = !t.e || t.e.k === 'num' || t.e.k === 'str' || t.e.k === 'bool';
      if (simple) return `new ${cs(t.e)}[] { ${xs.map((x) => val(x, t.e, inner)).join(', ')} }`;
      return `new ${cs(t.e)}[]\n${indent}{\n${xs.map((x) => inner + val(x, t.e, inner)).join(',\n')}\n${indent}}`;
    }
    case 'dict': {
      const inner = indent + '    ';
      const o = v as Record<string, unknown>;
      return `new ${cs(t)}\n${indent}{\n${Object.entries(o).map(([k, x]) => `${inner}[${JSON.stringify(k)}] = ${val(x, t.v, inner)}`).join(',\n')}\n${indent}}`;
    }
    case 'cls': {
      const c = classes.get(t.name)!;
      const inner = indent + '    ';
      const o = v as Record<string, unknown>;
      const parts: string[] = [];
      for (const [key, ft] of c.fields) {
        if (o[key] === undefined || typeof o[key] === 'function') continue;
        parts.push(`${inner}${fieldName(t.name, key)} = ${val(o[key], ft, inner)}`);
      }
      return `new ${t.name}\n${indent}{\n${parts.join(',\n')}\n${indent}}`;
    }
  }
}

test('gera o conteúdo em C#', () => {
  // 1) inferir tipos de todas as exportações
  const plan: { mod: string; name: string; value: unknown; t: T | null; prim: boolean }[] = [];
  for (const [mod, ns] of MODULES) {
    for (const [name, value] of Object.entries(ns)) {
      if (SKIP.test(name) || typeof value === 'function' || value === undefined) continue;
      const prim = typeof value !== 'object';
      const clsName = LIST_ITEM[name] ?? pascal(name) + (Array.isArray(value) ? 'Item' : 'Config');
      const t = prim ? infer(value, '', name) : infer(value, clsName, name);
      plan.push({ mod, name, value, t, prim });
    }
  }
  // 2) emitir
  const out: string[] = [];
  const w = (s = '') => out.push(s);
  w('// <auto-generated> por tests/content.parity.ts (npm run parity) a partir de src/content. Não editar à mão. </auto-generated>');
  w('using System.Collections.Generic;');
  w('using Hordefall.Sim.Core;');
  w('');
  w('namespace Hordefall.Sim.Content');
  w('{');
  for (const [name, c] of [...classes].sort(([a], [b]) => a.localeCompare(b))) {
    w(`    public sealed class ${name}`);
    w('    {');
    for (const [key, t] of c.fields) w(`        public ${cs(t, optional(name, key))} ${fieldName(name, key)};`);
    w('    }');
    w('');
  }
  for (const [mod] of MODULES) {
    const rows = plan.filter((p) => p.mod === mod);
    if (!rows.length) continue;
    w(`    public static partial class ${mod}Data`);
    w('    {');
    for (const p of rows) {
      const n = pascal(p.name);
      if (p.prim) {
        const kind = typeof p.value === 'number' ? 'double' : typeof p.value === 'boolean' ? 'bool' : 'string';
        w(`        public const ${kind} ${n} = ${val(p.value, p.t, '        ')};`);
      } else {
        w(`        public static readonly ${cs(p.t)} ${n} = ${val(p.value, p.t, '        ')};`);
      }
      w('');
    }
    w('    }');
    w('');
  }
  w('}');
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, out.join('\n'));
});
