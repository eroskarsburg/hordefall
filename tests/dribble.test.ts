import { describe, expect, it } from 'vitest';
import { BALL, Dribble, type DribbleInput } from '../src/render/dribble';

const DT = 1 / 60;
const CYCLE = 22 / 30; // Run_Real: 2 passos em ~0,73 s
const RUN = 6.65;

/** Herói correndo com a passada avançando no ritmo do clipe; devolve a série de distâncias. */
function run(d: Dribble, secs: number, s: DribbleInput, turnRate = 0, speed = RUN): number[] {
  const out: number[] = [];
  for (let t = 0; t < secs; t += DT) {
    s.facing += turnRate * DT;
    s.speed = speed;
    s.x += Math.sin(s.facing) * speed * DT;
    s.z += Math.cos(s.facing) * speed * DT;
    s.phase = (s.phase + (DT / CYCLE) * Math.max(0.8, speed / RUN / 0.9)) % 1;
    d.update(DT, s);
    const fx = Math.sin(s.facing), fz = Math.cos(s.facing);
    out.push((d.x - s.x) * fx + (d.z - s.z) * fz);
  }
  return out;
}
const start = (): DribbleInput => ({ x: 0, y: 0, z: 0, facing: 0, speed: 0, onGround: true, phase: 0, moving: true });

describe('condução de bola', () => {
  it('correndo reto: toques periódicos e a bola vai e volta à frente, sem colar no pé', () => {
    const d = new Dribble(() => 0);
    const s = start();
    d.place(s);
    const ahead = run(d, 6, s).slice(60); // ignora o primeiro segundo
    expect(d.touches).toBeGreaterThanOrEqual(3);
    expect(d.touches).toBeLessThanOrEqual(8); // um toque a cada 1–2 ciclos
    expect(Math.min(...ahead)).toBeGreaterThan(0.05);
    expect(Math.max(...ahead)).toBeLessThan(2.6);
    expect(Math.max(...ahead) - Math.min(...ahead)).toBeGreaterThan(0.4); // a distância oscila
  });

  it('na curva a bola segue reta até o próximo toque e volta para a frente', () => {
    const d = new Dribble(() => 0);
    const s = start();
    d.place(s);
    run(d, 2, s);
    const ahead = run(d, 4, s, Math.PI / 4); // meia volta em 4 s
    const fx = Math.sin(s.facing), fz = Math.cos(s.facing);
    const lat = (d.x - s.x) * -fz + (d.z - s.z) * fx;
    expect(ahead[ahead.length - 1]).toBeGreaterThan(0);
    expect(Math.abs(lat)).toBeLessThan(1.2);
  });

  it('ao parar, a bola assenta a meio passo à frente', () => {
    const d = new Dribble(() => 0);
    const s = start();
    d.place(s);
    run(d, 3, s);
    const ahead = run(d, 3, s, 0, 0);
    expect(ahead[ahead.length - 1]).toBeGreaterThan(BALL.rest - 0.3);
    expect(ahead[ahead.length - 1]).toBeLessThan(BALL.rest + 0.4);
    expect(Math.hypot(d.vx, d.vz)).toBeLessThan(0.3);
  });
});
