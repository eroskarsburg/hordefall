/**
 * Exporta os ícones da interface (src/ui/icons.ts) como SVG para a versão Godot, nas variações que a
 * interface usa (armas, tomos, itens por raridade, relíquias, habilidades, loja, recompensas).
 * Saída: godot/assets/game/icons/<variação>__<id>.svg — rodar: npm run parity
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'vitest';
import { RARITY } from '../src/content/balance';
import { CHARACTERS } from '../src/content/characters';
import { ITEMS } from '../src/content/items';
import { SHOP } from '../src/content/meta';
import { PASSIVES } from '../src/content/passives';
import { WEAPONS } from '../src/content/weapons';
import { iconSvg } from '../src/ui/icons';

const OUT = resolve(__dirname, '../godot/assets/game/icons');
const SHOP_COLORS: Record<string, number> = {
  hp: 0xff1744, dmg: 0xff7043, spd: 0x4dd0e1, xp: 0x7fd4ff, gold: 0xffc107, luck: 0x69f0ae, magnet: 0xb388ff,
  regen: 0x76ff03, reroll: 0x40c4ff, banish: 0xff5252, skip: 0xffd740, revive: 0xffe082,
};
const PASSIVE_COLOR = 0xc9a0ff;

test('exporta ícones para o Godot', () => {
  mkdirSync(OUT, { recursive: true });
  const put = (variant: string, id: string, svg: string) => {
    // tamanho de rasterização: 128 px (o Godot reescala)
    const s = svg.replace(/width="\d+" height="\d+"/, 'width="128" height="128"').replace(/class="ic" /, '').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    writeFileSync(resolve(OUT, `${variant}__${id}.svg`), s);
  };
  for (const w of WEAPONS) {
    put('w', w.id, iconSvg(w.id, w.color, {}));
    put('wevo', w.id, iconSvg(w.id, w.color, { frame: '#ffcf4a' }));
  }
  for (const p of PASSIVES) {
    put('p', p.id, iconSvg(p.id, p.cursed ? 0xff1744 : PASSIVE_COLOR, { round: true, frame: p.cursed ? '#ff1744' : undefined }));
  }
  for (const it of ITEMS) put('i', it.id, iconSvg(it.id, it.color, { round: true, frame: RARITY.colors[it.rarity] }));
  for (const c of CHARACTERS) {
    put('r', c.relic.id, iconSvg(c.relic.id, c.color, { round: true, frame: '#c9a227' }));
    put('a', c.ability.id, iconSvg(c.ability.id, c.color, { frame: '#ff1744' }));
  }
  for (const s of SHOP) put('s', s.id, iconSvg(s.id, SHOP_COLORS[s.id] ?? 0xb388ff, {}));
  put('o', 'statBuff', iconSvg('statBuff', 0x40c4ff, {}));
  put('o', 'jumpBuff', iconSvg('jumpBuff', 0x84ffff, {}));
  put('o', 'goldGain', iconSvg('goldGain', 0xffc107, {}));
  put('o', 'heal', iconSvg('heal', 0xff1744, {}));
  put('o', 'essence', iconSvg('essence', 0xb388ff, { bare: true }));
  put('o', 'maxHp', iconSvg('maxHp', 0xff1744, { round: true, frame: '#c9a227' }));
});
