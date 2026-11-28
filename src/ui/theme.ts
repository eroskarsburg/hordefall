/**
 * TEMA DA HUD E DO FEEDBACK DE COMBATE
 * Cores, tamanhos e durações num só lugar. Aplicado como variáveis CSS (`applyTheme`) e lido
 * pelo overlay de números de dano e pela HUD.
 */
export const THEME = {
  color: {
    blood: '#c4001a',
    bloodDark: '#5c000e',
    hpGhost: '#ffd0b0',
    heal: '#4cff8f',
    shield: '#ffd54f',
    xpA: '#1b5e7a',
    xpB: '#7fd4ff',
    gold: '#ffc94a',
    essence: '#b388ff',
    bone: '#ece2cc',
    // números de dano
    dmgNormal: '#ffffff',
    dmgCrit: '#ffb300',
    dmgSuper: '#ff3d00',
    dmgHeal: '#4cff8f',
    dmgPlayer: '#ff1744',
    outline: 'rgba(16,6,14,0.9)',
  },
  size: {
    /** Tamanho base dos números de dano (px) e multiplicadores por tipo. */
    dmgBase: 15,
    dmgCrit: 1.45,
    dmgSuper: 1.85,
    dmgPlayer: 1.25,
    hpBarW: 300,
    hpBarH: 24,
  },
  time: {
    /** Barra de "dano atrasado": espera antes de começar a descer (s) e velocidade (fração/s). */
    ghostDelay: 0.45,
    ghostSpeed: 0.9,
    /** Vida dos números flutuantes (s). */
    dmgLife: 0.85,
    /** Rolagem do contador de ouro (fração da diferença por segundo). */
    goldRoll: 9,
    /** Duração do "LEVEL UP!" antes das cartas (ms). */
    levelUpIntroMs: 650,
    /** Câmera lenta do level up (fator de tempo e duração em s). */
    levelUpSlowMo: 0.25,
    levelUpSlowMoSec: 0.5,
    /** Cartaz de item obtido (ms). */
    itemBannerMs: 2600,
  },
  ease: {
    out: 'cubic-bezier(0.22, 1, 0.36, 1)',
    back: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  },
} as const;

/** Publica o tema como variáveis CSS (--t-*). */
export function applyTheme(): void {
  const s = document.documentElement.style;
  for (const [k, v] of Object.entries(THEME.color)) s.setProperty(`--t-${k}`, v);
  s.setProperty('--t-hpW', `${THEME.size.hpBarW}px`);
  s.setProperty('--t-hpH', `${THEME.size.hpBarH}px`);
  s.setProperty('--t-ease-out', THEME.ease.out);
  s.setProperty('--t-ease-back', THEME.ease.back);
}
