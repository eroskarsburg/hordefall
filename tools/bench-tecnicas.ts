// Bancos pequenos das técnicas de desempenho avaliadas (docs/DESEMPENHO.md): npx tsx tools/bench-tecnicas.ts
import { performance } from 'node:perf_hooks';
import { CHARACTERS } from '../src/content/characters';
import { SpatialHash } from '../src/core/spatial';
import { EMPTY_INPUT } from '../src/game/player';
import { MAP_HALF } from '../src/game/terrain';
import { TICK, World } from '../src/game/world';

const ms = (f: () => void, n = 300): number => {
  for (let i = 0; i < 60; i++) f();
  const t = performance.now();
  for (let i = 0; i < n; i++) f();
  return (performance.now() - t) / n;
};
const say = (k: string, v: string) => console.log(k.padEnd(46), v);

// horda de verdade: posições depois de 40 s de partida com 600 inimigos
const w = new World({ seed: 7, character: CHARACTERS[0] });
w.godMode = true;
w.spawner.stressTarget = 600;
const step = () => { if (w.state !== 'playing') w.choose(0); w.step({ ...EMPTY_INPUT, mx: Math.sin(w.time * 0.3), mz: Math.cos(w.time * 0.3) }, TICK); };
for (let i = 0; i < 2400; i++) step();
const e = w.enemies;
const ids: number[] = [];
for (let i = 0; i < e.s.count; i++) if (e.s.alive[i]) ids.push(i);
const X = Float32Array.from(ids, (i) => e.x[i]);
const Z = Float32Array.from(ids, (i) => e.z[i]);
const N = ids.length;
const R = 1.5;
say('inimigos', String(N));

// ---- hash espacial × quadtree: montar + uma consulta de vizinhos por inimigo
{
  let sum = 0;
  const h = new SpatialHash(4, -MAP_HALF, -MAP_HALF, MAP_HALF * 2, MAP_HALF * 2, N);
  const alive = new Uint8Array(N).fill(1);
  const out = new Int32Array(N);
  const hash = ms(() => {
    h.build(N, X, Z, alive);
    for (let i = 0; i < N; i++) {
      const c = h.query(X[i], Z[i], R, out);
      for (let k = 0; k < c; k++) { const j = out[k]; const dx = X[j] - X[i]; const dz = Z[j] - Z[i]; if (dx * dx + dz * dz < R * R) sum++; }
    }
  });
  const hits = sum / 360;
  sum = 0;
  const CAP = 8;
  const kid = new Int32Array(4 * 8192); const cnt = new Int32Array(8192); const item = new Int32Array(8192 * CAP);
  let nodes = 0;
  const mk = () => { kid.fill(-1, nodes * 4, nodes * 4 + 4); cnt[nodes] = 0; return nodes++; };
  const ins = (n: number, cx: number, cz: number, s: number, i: number, d: number): void => {
    while (cnt[n] < 0) { const q = (X[i] > cx ? 1 : 0) | (Z[i] > cz ? 2 : 0); s /= 2; cx += q & 1 ? s : -s; cz += q & 2 ? s : -s; n = kid[n * 4 + q]; d++; }
    if (cnt[n] < CAP || d > 12) { if (cnt[n] < CAP) item[n * CAP + cnt[n]++] = i; return; }
    const old = Array.from(item.subarray(n * CAP, n * CAP + CAP));
    for (let q = 0; q < 4; q++) kid[n * 4 + q] = mk();
    cnt[n] = -1;
    for (const o of old) ins(n, cx, cz, s, o, d);
    ins(n, cx, cz, s, i, d);
  };
  const qry = (n: number, cx: number, cz: number, s: number, i: number): void => {
    if (Math.abs(X[i] - cx) > s + R || Math.abs(Z[i] - cz) > s + R) return;
    if (cnt[n] >= 0) { for (let k = 0; k < cnt[n]; k++) { const j = item[n * CAP + k]; const dx = X[j] - X[i]; const dz = Z[j] - Z[i]; if (dx * dx + dz * dz < R * R) sum++; } return; }
    s /= 2;
    for (let q = 0; q < 4; q++) qry(kid[n * 4 + q], cx + (q & 1 ? s : -s), cz + (q & 2 ? s : -s), s, i);
  };
  const quad = ms(() => { nodes = 0; const r = mk(); for (let i = 0; i < N; i++) ins(r, 0, 0, MAP_HALF, i, 0); for (let i = 0; i < N; i++) qry(r, 0, 0, MAP_HALF, i); });
  say('hash espacial: montar + consultar', `${hash.toFixed(3)} ms (${hits.toFixed(0)} pares)`);
  say('quadtree: montar + consultar', `${quad.toFixed(3)} ms (${(sum / 360).toFixed(0)} pares)`);
}

// ---- campo de fluxo: custo e se resolveria algum problema
{
  const C = 2; const G = (MAP_HALF * 2) / C; const t = w.terrain;
  const wall = new Uint8Array(G * G);
  for (const o of t.obstacles) for (let gz = Math.floor((o.z - o.r + MAP_HALF) / C); gz <= (o.z + o.r + MAP_HALF) / C; gz++) for (let gx = Math.floor((o.x - o.r + MAP_HALF) / C); gx <= (o.x + o.r + MAP_HALF) / C; gx++) if (Math.hypot(gx * C - MAP_HALF + 1 - o.x, gz * C - MAP_HALF + 1 - o.z) < o.r) wall[gz * G + gx] = 1;
  const dist = new Int32Array(G * G); const q = new Int32Array(G * G);
  const flow = ms(() => {
    dist.fill(-1);
    let a = 0; let b = 0;
    const s = Math.floor((w.player.z + MAP_HALF) / C) * G + Math.floor((w.player.x + MAP_HALF) / C);
    dist[s] = 0; q[b++] = s;
    while (a < b) { const c = q[a++]; const x = c % G; for (const n of [x > 0 ? c - 1 : -1, x < G - 1 ? c + 1 : -1, c - G, c + G]) if (n >= 0 && n < G * G && dist[n] < 0 && !wall[n]) { dist[n] = dist[c] + 1; q[b++] = n; } }
  }, 60);
  say('campo de fluxo: recalcular o mapa (2 m)', `${flow.toFixed(2)} ms`);
  // presos: longe do herói, sem vizinhos colados, e mesmo assim quase sem avançar por 1 s
  let stuck = 0; let total = 0;
  for (let s = 0; s < 20; s++) {
    const x0 = e.x.slice(); const z0 = e.z.slice(); const g = ids.map((i) => e.type[i]);
    for (let k = 0; k < 60; k++) step();
    ids.forEach((i, k) => {
      if (!e.s.alive[i] || e.type[i] !== g[k] || Math.hypot(e.x[i] - w.player.x, e.z[i] - w.player.z) < 12) return;
      total++;
      if (Math.hypot(e.x[i] - x0[i], e.z[i] - z0[i]) < 0.8) stuck++;
    });
  }
  say('perseguição direta: inimigos presos', `${((100 * stuck) / Math.max(1, total)).toFixed(1)}% de ${total} amostras`);
}

// ---- TypedArrays (DOD) × objetos: integrar posição de 600 e de 6.000
for (const n of [600, 6000]) {
  const a = { x: new Float32Array(n), z: new Float32Array(n), vx: new Float32Array(n).fill(1), vz: new Float32Array(n).fill(1) };
  const o = Array.from({ length: n }, () => ({ x: 0, z: 0, vx: 1, vz: 1, hp: 1, name: 'x', pos: { x: 0, z: 0 } }));
  const dod = ms(() => { for (let i = 0; i < n; i++) { const d = Math.sqrt(a.x[i] * a.x[i] + a.z[i] * a.z[i]) + 1; a.x[i] += a.vx[i] / d; a.z[i] += a.vz[i] / d; } }, 2000);
  const obj = ms(() => { for (let i = 0; i < n; i++) { const p = o[i]; const d = Math.sqrt(p.pos.x * p.pos.x + p.pos.z * p.pos.z) + 1; p.pos.x += p.vx / d; p.pos.z += p.vz / d; } }, 2000);
  say(`TypedArrays × objetos, ${n}`, `${(dod * 1000).toFixed(1)} µs × ${(obj * 1000).toFixed(1)} µs`);
}

// ---- simulação inteira por passo: é o teto do que Worker ou WebAssembly podem economizar
say('simulação inteira por passo (TypeScript)', `${ms(step, 600).toFixed(3)} ms`);

// ---- impostores: quantos inimigos ficam longe a ponto de trocar a malha simples por uma foto
{
  let far = 0;
  for (const i of ids) if (Math.hypot(e.x[i] - w.player.x, e.z[i] - w.player.z) > 38) far++;
  say('inimigos a mais de 38 m (alvo de impostor)', `${far} de ${N} = ${((far * 520) / 1000).toFixed(0)}k triângulos no máximo`);
}
