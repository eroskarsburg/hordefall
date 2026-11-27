import type { EnemyDef } from './types';

export const ENEMIES: EnemyDef[] = [
  { id: 'grunt', name: 'Brotoide', hp: 10, speed: 4.2, damage: 5, radius: 0.6, xp: 1, behavior: 'chase', shape: 'blob', color: 0x8bc34a, scale: 1, kbResist: 0 },
  { id: 'runner', name: 'Espinhudo', hp: 6, speed: 7.5, damage: 3, radius: 0.45, xp: 1, behavior: 'chase', shape: 'spike', color: 0xffc93c, scale: 0.9, kbResist: 0 },
  { id: 'brute', name: 'Blocão', hp: 60, speed: 3, damage: 14, radius: 1.1, xp: 5, behavior: 'chase', shape: 'cube', color: 0x8d6e63, scale: 1.6, kbResist: 0.7 },
  { id: 'spitter', name: 'Olho Cuspidor', hp: 18, speed: 3.6, damage: 8, radius: 0.6, xp: 2, behavior: 'ranged', shape: 'eye', color: 0xb388ff, scale: 1, kbResist: 0.2 },
  { id: 'bomber', name: 'Pavio', hp: 14, speed: 5.2, damage: 25, radius: 0.6, xp: 2, behavior: 'bomber', shape: 'bomb', color: 0xff7043, scale: 1, kbResist: 0.1 },
  { id: 'wisp', name: 'Fagulha', hp: 12, speed: 5, damage: 6, radius: 0.5, xp: 2, behavior: 'flyer', shape: 'wisp', color: 0x80deea, scale: 0.9, kbResist: 0 },
  { id: 'summoner', name: 'Totem Clamante', hp: 45, speed: 2.8, damage: 6, radius: 0.8, xp: 6, behavior: 'summoner', shape: 'totem', color: 0x26a69a, scale: 1.3, kbResist: 0.5 },
  { id: 'splitter', name: 'Geleia Partida', hp: 30, speed: 3.8, damage: 8, radius: 0.85, xp: 3, behavior: 'splitter', shape: 'split', color: 0xec407a, scale: 1.3, kbResist: 0.2, splitInto: 'splitling' },
  { id: 'splitling', name: 'Gotinha', hp: 8, speed: 5.5, damage: 4, radius: 0.45, xp: 1, behavior: 'chase', shape: 'split', color: 0xf48fb1, scale: 0.65, kbResist: 0 },
  { id: 'warden', name: 'Guardião Rubro', hp: 3000, speed: 3.6, damage: 20, radius: 2.2, xp: 120, behavior: 'miniboss', shape: 'mini', color: 0xff5252, scale: 3.2, kbResist: 0.95 },
  { id: 'colossus', name: 'Colosso do Eclipse', hp: 12000, speed: 3.2, damage: 30, radius: 3.2, xp: 600, behavior: 'boss', shape: 'boss', color: 0x7c4dff, scale: 4.5, kbResist: 1 },
];

export const ENEMY_INDEX: Record<string, number> = Object.fromEntries(ENEMIES.map((e, i) => [e.id, i]));
