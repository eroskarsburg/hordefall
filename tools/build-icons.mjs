// Gera src/ui/iconPaths.ts a partir dos SVGs de game-icons.net (CC BY 3.0) em tools/icons-src/.
// Cada SVG original tem um retângulo preto de fundo e o desenho em branco: guardamos só o desenho.
// Uso: node tools/build-icons.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const SRC = 'tools/icons-src';
const out = {};
for (const f of readdirSync(SRC)) {
  if (!f.endsWith('.svg')) continue;
  const svg = readFileSync(`${SRC}/${f}`, 'utf8');
  const paths = [...svg.matchAll(/<path([^>]*)\/>/g)]
    .map((m) => m[1])
    .filter((attrs) => !/d="M0 0h512v512H0z"/.test(attrs))
    .map((attrs) => (attrs.match(/ d="([^"]+)"/) || [])[1])
    .filter(Boolean);
  out[f.replace('.svg', '')] = paths.join(' ');
}
const sources = readFileSync(`${SRC}/SOURCES.txt`, 'utf8').trim();
const body = Object.entries(out).map(([k, d]) => `  ${JSON.stringify(k)}: ${JSON.stringify(d)},`).join('\n');
writeFileSync('src/ui/iconPaths.ts', `// GERADO por tools/build-icons.mjs — não editar à mão.
// Ícones de https://game-icons.net (CC BY 3.0). Autores: Lorc, Delapouite, sbed, Heavenly Dog.
// Origem de cada ícone:
${sources.split(/\r?\n/).map((l) => '//   ' + l).join('\n')}

/** Caminho SVG (viewBox 0 0 512 512) por id de arma/tomo/habilidade/relíquia/loja. */
export const ICON_PATHS: Record<string, string> = {
${body}
};
`);
console.log(`${Object.keys(out).length} ícones -> src/ui/iconPaths.ts`);
