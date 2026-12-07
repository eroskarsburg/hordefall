// Exporta o atlas de VFX da versão web (desenhado em canvas) para o projeto Godot, para os
// efeitos ficarem idênticos: godot/assets/vfx/atlas.png + atlas.json (mapa de células).
// Precisa do Chrome (google-chrome) e roda o servidor do Vite sozinho.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolve(ROOT, 'godot/assets/vfx');
const PORT = 5199;
const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--remote-debugging-port=9334', `--user-data-dir=/tmp/atlas-${Date.now()}`, 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await wait(4000);
  const page = (await (await fetch('http://127.0.0.1:9334/json')).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } };
  await new Promise((r) => (ws.onopen = r));
  await send('Page.navigate', { url: `http://localhost:${PORT}/tools/godot/atlas.html` });
  let data = null;
  for (let k = 0; k < 60 && !data; k++) {
    await wait(500);
    const r = await send('Runtime.evaluate', { expression: 'window.__atlas ? JSON.stringify(window.__atlas) : ""', returnByValue: true });
    if (r?.result?.value) data = JSON.parse(r.result.value);
  }
  if (!data) throw new Error('atlas não gerado');
  mkdirSync(OUT, { recursive: true });
  writeFileSync(resolve(OUT, 'atlas.png'), Buffer.from(data.png.split(',')[1], 'base64'));
  writeFileSync(resolve(OUT, 'atlas.json'), JSON.stringify({ cols: data.cols, rows: data.rows, cell: data.cell }, null, 1));
  console.log('atlas exportado para', OUT);
} finally {
  chrome.kill();
  vite.kill();
}
