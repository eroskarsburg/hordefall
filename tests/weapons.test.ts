import { expect, it } from 'vitest';
import { CHARACTER_BY_ID } from '../src/content/characters';
import { WEAPONS } from '../src/content/weapons';
import { spawnEnemyById } from '../src/game/combat';
import { EMPTY_INPUT } from '../src/game/player';
import { World } from '../src/game/world';

it.each(WEAPONS.map((w) => w.id))('%s acerta inimigos próximos', (id) => {
  const w = new World({ seed: 1, character: CHARACTER_BY_ID.kael });
  w.godMode = true;
  w.player.weapons.length = 0;
  w.applyOption({ type: 'newWeapon', id, rarity: 0 });
  w.spawner.update = () => {};
  for (let k = 0; k < 8; k++) spawnEnemyById(w, 'abomination', w.player.x + 2.5 + k * 0.3, w.player.z + 1);
  for (let k = 0; k < 600; k++) w.step(EMPTY_INPUT);
  expect(w.damageBy[id] ?? 0).toBeGreaterThan(0);
});
