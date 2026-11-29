import type { SpellFx } from '../content/vfx';
export type SfxName =
  | 'hit' | 'crit' | 'kill' | 'gem' | 'gold' | 'levelup' | 'hurt' | 'explode' | 'shoot'
  | 'zap' | 'chest' | 'shrine' | 'boss' | 'dash' | 'jump' | 'heal' | 'evolve' | 'warn' | 'click'
  | 'growl' | 'blink' | 'bell' | 'ability' | 'altar' | 'villainDown' | 'heartbeat' | 'itemGet' | 'caw' | 'thunder' | 'uiHover' | 'uiConfirm' | 'uiOpen';

/** Interface entre a simulação e a apresentação (render/áudio/UI). */
export interface FxSink {
  /** kind: 0 normal · 1 crítico · 2 supercrítico */
  damage(x: number, y: number, z: number, amount: number, kind: number, enemy: number): void;
  burst(x: number, y: number, z: number, color: number, count: number, speed?: number): void;
  lightning(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number): void;
  cone(x: number, y: number, z: number, angle: number, range: number, color: number): void;
  /** Efeito visual próprio de uma habilidade (arte em src/render/vfxStyles.ts). */
  spell(id: SpellFx, x: number, y: number, z: number, r: number, color: number): void;
  /** Uma telegrafia/golpe do céu terminou o atraso e acertou (impacto visual). */
  areaFired(kind: number, art: number, slot: number, x: number, y: number, z: number, r: number, color: number): void;
  sfx(name: SfxName, combo?: number): void;
  shake(amount: number): void;
  hitstop(seconds: number): void;
  toast(text: string, kind?: 'info' | 'warn' | 'good' | 'boss'): void;
  /** Subiu de nível (flash, onda de choque, câmera lenta). */
  levelUp(): void;
  /** Item obtido (destaque na HUD). */
  itemGet(id: string): void;
  /** Jogador levou dano (número vermelho, tremida da barra). */
  playerHit(amount: number): void;
}

export const NOOP_FX: FxSink = {
  damage() {},
  burst() {},
  lightning() {},
  cone() {},
  spell() {},
  areaFired() {},
  sfx() {},
  shake() {},
  hitstop() {},
  toast() {},
  levelUp() {},
  itemGet() {},
  playerHit() {},
};
