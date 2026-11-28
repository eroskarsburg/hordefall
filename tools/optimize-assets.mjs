// Otimiza os modelos em public/assets/models:
// - mantém só as animações que o jogo usa (os pacotes KayKit trazem ~90 cada);
// - remove buffers/acessores órfãos e deduplica dados.
// Uso: node tools/optimize-assets.mjs
import { NodeIO } from '@gltf-transform/core';
import { dedup, prune, resample } from '@gltf-transform/functions';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'public/assets/models';
/** Animações mantidas (comparação pelo nome sem o prefixo "Armature|"). */
const KEEP = [
  'Idle', 'Walking_A', 'Running_A', 'Jump_Idle', 'Dodge_Forward', 'Hit_A', 'Death_A', 'Spellcast_Shoot', 'Cheer',
  'Walk', 'Run', 'Fast_Flying', 'Flying_Idle', 'Bat_Flying', 'Rat_Run', 'Rat_Walk', 'Spider_Walk', 'Gallop', 'Death',
];
const base = (n) => n.split('|').pop();

const io = new NodeIO();
for (const dir of readdirSync(ROOT)) {
  for (const f of readdirSync(join(ROOT, dir))) {
    if (!f.endsWith('.glb')) continue;
    const path = join(ROOT, dir, f);
    const before = statSync(path).size;
    const doc = await io.read(path);
    const anims = doc.getRoot().listAnimations();
    // Alguns arquivos da Quaternius duplicam cada animação (com e sem prefixo): fica uma de cada.
    const seen = new Set();
    // Esqueletos viram inimigos "assados" (só precisam de andar/correr/parado).
    const keep = f.startsWith('Skeleton_') ? ['Walking_A', 'Running_A', 'Idle'] : KEEP;
    for (const a of anims) {
      const n = base(a.getName());
      if (!keep.includes(n) || seen.has(n)) a.dispose();
      else seen.add(n);
    }
    // resample: remove quadros-chave redundantes (as curvas KayKit vêm amostradas a 30 fps).
    await doc.transform(resample(), dedup(), prune());
    await io.write(path, doc);
    const after = statSync(path).size;
    console.log(`${dir}/${f}: ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB, anims: ${[...seen].join(',')}`);
  }
}
