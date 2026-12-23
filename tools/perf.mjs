// Mede as duas versões no Chrome, na mesma cena (?perf=N), e imprime o relatório de cada uma.
//   node tools/perf.mjs <pasta do build> [N] [consulta extra] [--gpu]
// Sem placa de vídeo (CI, servidor) as chamadas de desenho viram "nada" (--gpu desliga isso): o que
// se mede é o custo de CPU do jogo, do motor e das chamadas WebGL, sem o rasterizador por software.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flags = new Set(process.argv.slice(2).filter((a) => a.startsWith('--')));
const [dir, n = '600', extra = ''] = args;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const root = resolve(dir);
const srv = createServer(async (q, r) => {
  try {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/hordefall/, '');
    if (p.endsWith('/')) p += 'index.html';
    const b = await readFile(join(root, p));
    r.writeHead(200, { 'content-type': MIME[extname(p)] ?? 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' });
    r.end(b);
  } catch {
    r.writeHead(404);
    r.end();
  }
}).listen(0);
await new Promise((r) => srv.once('listening', r));
const port = 9300 + Math.floor(Math.random() * 600);
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', `--user-data-dir=/tmp/perf-${Date.now()}`, `--remote-debugging-port=${port}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
let targets;
for (let k = 0; k < 60 && !targets; k++) {
  await new Promise((r) => setTimeout(r, 300));
  targets = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => undefined);
}
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
let id = 0;
const pend = new Map();
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
let finish;
let inReport = false;
const ended = new Promise((r) => (finish = r));
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id) { pend.get(m.id)?.(m.result); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') console.log('[erro]', m.params.exceptionDetails.exception?.description?.slice(0, 400));
  if (m.method === 'Runtime.consoleAPICalled') {
    const t = m.params.args.map((a) => a.value ?? a.description).join(' ');
    // o Godot manda uma linha por mensagem: depois de [perf], imprime até o custo de desenho
    if (t.includes('[perf]')) inReport = true;
    if (flags.has('--log') || inReport || /SCRIPT ERROR/.test(t)) console.log(t);
    if (/chamadas de desenho/.test(t)) inReport = false;
    if (/chamadas de desenho/.test(t)) setTimeout(finish, 100);
  }
};
await new Promise((r) => (ws.onopen = r));
await send('Runtime.enable');
await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  const P = WebGL2RenderingContext.prototype, noop = ${!flags.has('--gpu')};
  const S = (window.__gl = { frames: 0, draws: 0, tris: 0, upMB: 0, uploads: 0, tex: 0, prog: 0, bind: 0, uni: 0, js: 0 });
  let on = false;
  // shaders compilados: cada um pode congelar o quadro no Windows (o Chrome traduz para Direct3D)
  const links = (window.__links = []);
  { const o = P.linkProgram; P.linkProgram = function (p) { links.push(Math.round(performance.now())); return o.call(this, p); }; }
  const wrap = (k, f) => { const o = P[k]; P[k] = function (...a) { if (on) f(a); return noop && /^draw(Arrays|Elements|Range)/.test(k) ? undefined : o.apply(this, a); }; };
  wrap('drawElements', (a) => { S.draws++; S.tris += a[1] / 3; });
  wrap('drawArrays', (a) => { S.draws++; S.tris += a[2] / 3; });
  wrap('drawElementsInstanced', (a) => { S.draws++; S.tris += (a[1] / 3) * a[4]; });
  wrap('drawArraysInstanced', (a) => { S.draws++; S.tris += (a[2] / 3) * a[3]; });
  wrap('drawRangeElements', (a) => { S.draws++; S.tris += a[3] / 3; });
  const len = (d, l, sz) => (typeof d === 'number' ? 0 : l ? l * (d.BYTES_PER_ELEMENT || 1) : (d?.byteLength ?? 0));
  wrap('bufferSubData', (a) => { S.uploads++; S.upMB += len(a[2], a[4]) / 1e6; });
  wrap('bufferData', (a) => { S.uploads++; S.upMB += len(a[1], a[4]) / 1e6; });
  wrap('texSubImage2D', () => S.tex++);
  wrap('useProgram', () => S.prog++);
  wrap('bindTexture', () => S.bind++);
  for (const k of Object.getOwnPropertyNames(P)) if (/^uniform/.test(k) && k !== 'uniformBlockBinding') wrap(k, () => S.uni++);
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { const t0 = performance.now(); cb(t); if (window.__runAt && performance.now() - t0 > 40) (window.__long ??= []).push([t0, Math.round(performance.now() - t0)]); if (on) S.js += performance.now() - t0; });
  let cnt = 0;
  const loop = () => { if (on) S.frames++; raf(loop); };
  raf(loop);
  window.__glStart = () => { for (const k in S) S[k] = 0; on = true; };
  window.__glStop = () => { on = false; const f = S.frames || 1; return Object.fromEntries(Object.entries(S).map(([k, v]) => [k, k === 'frames' ? v : +(v / f).toFixed(3)])); };
})()` });
await send('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/index.html?perf=${n}${extra ? '&' + extra : ''}` });
// a janela de contagem do WebGL fica dentro da medição (os últimos ~8 s)
const wait = Number(process.env.WAIT || 200);
let started = false;
const poll = setInterval(async () => {
  // conta a partir de 6 s de partida; builds antigos não marcam __runAt e usam START
  const r = await send('Runtime.evaluate', { expression: `window.__runAt ? performance.now() - __runAt > 6000 : ${process.env.START ? `performance.now() > ${Number(process.env.START) * 1000}` : false}`, returnByValue: true });
  if (!started && r?.result?.value) { started = true; await send('Runtime.evaluate', { expression: '__glStart()' }); }
}, 500);
await Promise.race([ended, new Promise((r) => setTimeout(() => { console.log('[perf] tempo esgotado'); r(); }, wait * 1000))]);
clearInterval(poll);
{
  const r = await send('Runtime.evaluate', { expression: 'JSON.stringify({links: __links, run: window.__runAt ?? 0, long: window.__long ?? []})', returnByValue: true });
  const { links, run, long } = JSON.parse(r.result.value);
  const late = links.filter((t) => run && t > run);
  console.log(`shaders compilados: ${links.length} no total, ${late.length} depois de a partida começar`, late.map((t) => ((t - run) / 1000).toFixed(1) + 's').join(' ').slice(0, 300));
  console.log(`quadros que prenderam a CPU por mais de 40 ms desde o início da partida: ${long.length}`, long.map(([t, d]) => `${((t - run) / 1000).toFixed(1)}s:${d}ms`).join(' ').slice(0, 400));
}
const g = await send('Runtime.evaluate', { expression: '__glStop()', returnByValue: true });
if (g?.result?.value) {
  const v = g.result.value;
  console.log(`WebGL por quadro (${v.frames} quadros): ${v.draws.toFixed(0)} desenhos · ${(v.tris / 1000).toFixed(0)}k triângulos · ${v.uploads.toFixed(0)} envios de buffer = ${v.upMB.toFixed(2)} MB · ${v.prog.toFixed(0)} trocas de shader · ${v.bind.toFixed(0)} de textura · ${v.uni.toFixed(0)} uniforms · quadro inteiro na CPU ${v.js.toFixed(2)} ms`);
}
if (process.env.SHOT) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  (await import('node:fs')).writeFileSync(process.env.SHOT, Buffer.from(data, 'base64'));
}
chrome.kill();
srv.close();
process.exit(0);
