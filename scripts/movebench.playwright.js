// Medidor de movimento do `?movetest` (Etapa 3 de docs/REFERENCIA-MOVIMENTO.md).
// Repete no Hordefall os ensaios feitos no jogo de referência: teclado real (eventos de tecla),
// giro de câmera a taxa constante e registro de cada tick da simulação.
// Uso: com `npm run dev -- --port 5179` rodando, passe este arquivo ao Playwright
// (browser_run_code / page => ...). Devolve um objeto com cada ensaio e o valor de referência.

async (page) => {
  await page.goto('http://localhost:5179/?movetest');
  await page.bringToFront();
  await page.waitForTimeout(9000);
  return await page.evaluate(async () => {
    const { world: w, renderer: R } = window.__hf;
    const p = w.player;
    const RUN = p.stats.get('moveSpeed');
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const key = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, key: c, bubbles: true }));
    let log = [];
    let turn = 0; // graus/s aplicados ao yaw da câmera
    const step0 = w.step.bind(w);
    w.step = (inp, dt) => {
      if (turn) R.yaw -= (turn * Math.PI / 180) * dt;
      step0(inp, dt);
      log.push({ t: w.time, s: p.speed2d / RUN, y: p.y - w.terrain.height(p.x, p.z), g: p.onGround, st: p.moveState, c: p.chain });
    };
    const reset = async (x = 0, z = 0, yaw = -Math.PI / 2) => {
      for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'Space', 'ShiftLeft']) key('keyup', c);
      turn = 0;
      await sleep(80);
      p.x = p.px = x; p.z = p.pz = z; p.y = p.py = w.terrain.height(x, z);
      p.vx = p.vy = p.vz = 0; p.onGround = true; p.groundT = 99; p.chain = 0; p.sliding = false; p.slideArmed = true;
      R.yaw = yaw;
      await sleep(250);
      log = [];
    };
    const run = async (seq, total) => {
      const t0 = performance.now();
      for (const [ms, fn] of seq) { const d = ms - (performance.now() - t0); if (d > 0) await sleep(d); fn(); }
      const d = total - (performance.now() - t0); if (d > 0) await sleep(d);
      return log.slice();
    };
    const tap = (c) => () => { key('keydown', c); setTimeout(() => key('keyup', c), 30); };
    const down = (c) => () => key('keydown', c);
    const up = (c) => () => key('keyup', c);
    const spam = (from, to, every = 100) => { const a = []; for (let t = from; t < to; t += every) a.push([t, tap('Space')]); return a; };
    const landings = (L) => { const out = []; for (let i = 1; i < L.length; i++) if (L[i].g && !L[i - 1].g) out.push(i); return out; };
    const takeoffs = (L) => { const out = []; for (let i = 1; i < L.length; i++) if (!L[i].g && L[i - 1].g) out.push(i); return out; };
    const r2 = (v) => Math.round(v * 100) / 100;
    const res = {};

    // T1 corrida: arranque e parada
    await reset();
    let L = await run([[0, down('KeyW')], [1200, up('KeyW')]], 2000);
    { const i0 = L.findIndex((e) => e.s > 0.01); const i1 = L.findIndex((e) => e.s >= 0.99);
      const iu = L.findIndex((e, i) => i > i1 + 5 && e.s < 0.99); const iz = L.findIndex((e, i) => i > iu && e.s < 0.01);
      res.T1_corrida = { arranque_s: r2((i1 - i0) / 60), parada_s: r2((iz - iu) / 60), ref: '0,3 s e 0,3 s' }; }

    // T2 pulo parado
    await reset();
    L = await run([[100, tap('Space')]], 1600);
    { const to = takeoffs(L)[0], la = landings(L)[0]; const peak = Math.max(...L.map((e) => e.y)); const ip = L.findIndex((e) => e.y === peak);
      res.T2_pulo = { ar_s: r2((la - to) / 60), subida_s: r2((ip - to) / 60), altura_m: r2(peak), ref: '1,10–1,13 s, simétrico, ~1 altura do herói' }; }

    // T3 pulos encadeados correndo (aperto a cada 100 ms)
    await reset();
    L = await run([[0, down('KeyW')], ...spam(500, 5000)], 5200);
    { const la = landings(L), to = takeoffs(L); const ground = []; for (const i of la) { const j = to.find((k) => k > i); if (j) ground.push((j - i) / 60); }
      res.T3_bhop_reto = { vel_nos_pousos: la.map((i) => r2(L[i].s)), chao_s: ground.map(r2), max: r2(Math.max(...L.map((e) => e.s))), encadeados: Math.max(...L.map((e) => e.c)), ref: '1,05× estável; chão 0,12–0,15 s' }; }

    // T4 deslize no plano
    await reset();
    L = await run([[0, down('KeyW')], [800, down('KeyC')]], 2800);
    { const i = L.findIndex((e) => e.st === 'deslize'); const v0 = L[i].s; const v1 = L[Math.min(L.length - 1, i + 60)].s;
      res.T4_deslize = { antes: r2(L[i - 1].s), entrada: r2(v0), perda_por_s: r2(v0 - v1), depois_2s: r2(L[L.length - 1].s), ref: '+35%; −0,51×/s; continua abaixo da corrida' }; }

    // T5 slide-hop em linha reta
    await reset();
    L = await run([[0, down('KeyW')], [600, down('KeyC')], ...spam(700, 5200)], 5400);
    { const la = landings(L); res.T5_slidehop = { vel_nos_pousos: la.map((i) => r2(L[i].s)), ref: 'perde ~0,075× por pouso (13,8 → 13,0 → 12,3 SPD)' }; }

    // T6 giro de câmera com slide-hop
    res.T6_giro = {};
    for (const deg of [30, 60, 120, 240]) {
      await reset(0, 0, -Math.PI / 2);
      L = await run([[0, down('KeyW')], [600, down('KeyC')], [700, () => { turn = deg; }], ...spam(700, 8700)], 8800);
      const i0 = L.findIndex((e) => e.t >= L[0].t + 0.7);
      const at = (sec) => L[Math.min(L.length - 1, i0 + Math.round(sec * 60))].s;
      res.T6_giro[deg + '°/s'] = { em_1_3s: r2(at(1.3)), em_4s: r2(at(4)), em_8s: r2(at(7.9)), max: r2(Math.max(...L.map((e) => e.s))), ganho_1s: r2(at(1.3) - at(0.3)) };
    }
    res.T6_giro.ref = '30°/s +0,31×/s · 60°/s +0,75×/s, platô 2,26× · 120°/s +1,4×/s, pico 4,1× · 240°/s instável';

    // T7 controle no ar
    res.T7_ar = {};
    for (const [nome, keys] of [['S', ['KeyS']], ['A', ['KeyA']], ['nada', []]]) {
      await reset();
      L = await run([[0, down('KeyW')], [700, tap('Space')], [850, up('KeyW')], ...keys.map((k) => [850, down(k)])], 1800);
      const i = L.findIndex((e) => e.t >= L[0].t + 0.85);
      res.T7_ar[nome] = [0, 0.1, 0.2, 0.3, 0.4].map((d) => r2(L[Math.min(L.length - 1, i + Math.round(d * 60))].s));
    }
    res.T7_ar.ref = 'S: zera em ~0,35 s · A: 1,09 → 1,42 em 0,4 s · nada: −1,9×/s';

    // T8 deslize em ladeira (inclinação 0,35, descendo para −z)
    await reset(40, 50 + 36 / 0.35 - 3, 0);
    L = await run([[0, down('KeyW')], [300, down('KeyC')]], 2600);
    { const i = L.findIndex((e) => e.st === 'deslize'); const pk = Math.max(...L.map((e) => e.s));
      res.T8_ladeira = { entrada: r2(L[i].s), apos_1s: r2(L[Math.min(L.length - 1, i + 60)].s), pico: r2(pk), ref: '+1,9×/s, pico ~4,1× (43 SPD)' }; }

    // T9 trava pós-pouso: aperto disparado exatamente N ticks após o pouso
    res.T9_trava = {};
    for (const n of [1, 3, 6, 8, 10, 12]) {
      await reset();
      let since = -1, fired = -1, took = -1;
      const prev = w.step;
      w.step = (inp, dt) => {
        const g0 = p.onGround;
        prev(inp, dt);
        if (since >= 0) since++;
        if (!g0 && p.onGround && since < 0) since = 0;
        if (since === n && fired < 0) { fired = since; key('keydown', 'Space'); setTimeout(() => key('keyup', 'Space'), 30); }
        if (fired >= 0 && took < 0 && !p.onGround) took = since;
      };
      await run([[100, tap('Space')]], 1900);
      w.step = prev;
      res.T9_trava['+' + Math.round(n * 1000 / 60) + 'ms'] = took < 0 ? 'ignorado' : 'saiu ' + Math.round(took * 1000 / 60) + ' ms após o pouso';
    }
    res.T9_trava.ref = '+44 ms ignorado · +87 ms guardado, sai ~150 ms · +163 ms sai na hora';

    // C: câmera — altura do herói na tela (fração da altura)
    await reset();
    await sleep(400);
    const cam = R.camera;
    cam.updateMatrixWorld();
    const proj = (x, y, z) => { const e = cam.matrixWorldInverse.elements; const pe = cam.projectionMatrix.elements;
      const vx = e[0]*x + e[4]*y + e[8]*z + e[12], vy = e[1]*x + e[5]*y + e[9]*z + e[13], vz = e[2]*x + e[6]*y + e[10]*z + e[14], vw = e[3]*x + e[7]*y + e[11]*z + e[15];
      const cy = pe[1]*vx + pe[5]*vy + pe[9]*vz + pe[13]*vw, cw = pe[3]*vx + pe[7]*vy + pe[11]*vz + pe[15]*vw; return cy / cw; };
    const hb = proj(p.x, p.y, p.z), ht = proj(p.x, p.y + 1.8, p.z);
    res.C_camera = { fov: r2(cam.fov), distancia_m: R.dist, pitch: r2(R.pitch), heroi_na_tela: r2((ht - hb) / 2), ref: 'herói ~17–20% da altura da tela; FOV 85 (opção)' };
    w.step = step0;
    return res;
  });
}
