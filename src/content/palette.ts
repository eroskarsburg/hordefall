/**
 * Paleta dark fantasy (ver docs/GUIA-DE-ESTILO.md). Cores de cena e de leitura de combate.
 * A UI usa src/ui/theme.ts; aqui ficam as cores usadas pelo render e pela simulação.
 */
export const PALETTE = {
  /** Tudo que fere o jogador usa esta dupla (núcleo → chama). Exclusivo do perigo. */
  alert: 0xff3b2f,
  alertHot: 0xffb02e,
  /** Rim light (contorno) por tipo de entidade. */
  rimEnemy: 0x8fa3d9,
  rimElite: 0xffd27a,
  rimHero: 0xffe2b0,
  /** Coletáveis. */
  soul: 0x5ff0ff,
  blood: 0xc2182b,
  gold: 0xc9a227,
  arcane: 0x9b5cff,
  poison: 0x76ff03,
} as const;

/** Atmosfera por ato: partículas ambientes (cinza, vagalumes espectrais, névoa rasteira). */
export interface AmbientDef {
  ash: number;
  ashRate: number;
  firefly: number;
  fireflyRate: number;
  mist: number;
  mistAlpha: number;
}

export const AMBIENT: Record<number, AmbientDef> = {
  1: { ash: 0x9a9aa8, ashRate: 10, firefly: 0x7dffd0, fireflyRate: 3, mist: 0x8090a8, mistAlpha: 0.09 },
  2: { ash: 0xff7a1a, ashRate: 18, firefly: 0xffb02e, fireflyRate: 1.5, mist: 0x5a2a20, mistAlpha: 0.12 },
};
