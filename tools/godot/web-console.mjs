// Abre uma página no Chrome sem janela e imprime o console (usado no CI para medir a versão Web):
//   node tools/godot/web-console.mjs "http://localhost:8765/index.html?bench" 60
// Abre uma URL no Chrome headless via CDP e imprime as mensagens do console por N segundos.
import { spawn } from 'node:child_process';
const [url, secs = '120', shot = ''] = process.argv.slice(2);
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--user-data-dir=/tmp/chrome-' + Date.now(), '--remote-debugging-port=9333', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
let targets = null;
for (let k = 0; k < 40 && !targets; k++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    targets = await (await fetch('http://127.0.0.1:9333/json')).json();
  } catch {
    // o Chrome ainda está subindo
  }
}
if (!targets) throw new Error('o Chrome não respondeu na porta 9333');
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
  if (m.method === 'Runtime.consoleAPICalled') console.log('[console]', m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Runtime.exceptionThrown') console.log('[exception]', m.params.exceptionDetails.text, m.params.exceptionDetails.exception?.description);
};
await new Promise((r) => (ws.onopen = r));
await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url });
await new Promise((r) => setTimeout(r, Number(secs) * 1000));
if (shot) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  (await import('node:fs')).writeFileSync(shot, Buffer.from(data, 'base64'));
  console.log('captura salva em', shot);
}
chrome.kill();
process.exit(0);
