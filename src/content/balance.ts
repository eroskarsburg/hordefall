/**
 * BALANCEAMENTO CENTRAL
 * ======================
 * Todos os números que controlam a dificuldade, a economia e o ritmo da run ficam aqui.
 * Os sistemas em `src/game/` só leem este arquivo (e as tabelas de conteúdo: armas, inimigos, ondas…).
 *
 * Filosofia (referência: survivors 3D como Megabonk):
 * - 0–3 min: acessível; o jogador aprende e monta a base.
 * - 3–10 min: crescimento; a build começa a "quebrar" o jogo de um jeito divertido.
 * - 10–15 min: pressão real; a horda acompanha o poder do jogador e o chefe testa a esquiva.
 * - Ficar parado nunca deve ser a melhor estratégia (ver STILLNESS e MOMENTUM).
 */

// ---------------------------------------------------------------------------
// LINHA DE PODER
// ---------------------------------------------------------------------------

/**
 * DPS instantâneo esperado de um jogador médio no minuto `m`.
 *
 *   P(m) = P0 · (1 + m)^K
 *
 * Calibrado com o DPS instantâneo (janela de 30 s) medido em `npm run sim` antes do rebalanceamento:
 * ~40 no minuto 1, ~240 no 5, ~1.300 no 10 e ~4.000 no 15. É a referência para a vida dos
 * inimigos e para o diretor: se o jogador passa da linha, a horda engrossa.
 */
export const POWER_LINE = { P0: 9, K: 2.15 } as const;
export const expectedDps = (m: number) => POWER_LINE.P0 * Math.pow(1 + Math.max(0, m), POWER_LINE.K);

/** Cada ato continua a linha de poder de onde o anterior parou (Ato II começa no 'minuto 15'). */
export const ACT_POWER_OFFSET_SEC = 900;

/**
 * Pressão desejada: razão entre a vida de inimigos que entra por segundo e P(m).
 * < 1 = folga (o jogador limpa a tela e respira); > 1 = aperto (a horda acumula).
 * Interpolada linearmente entre os pontos (minuto, pressão).
 */
export const PRESSURE_CURVE: [number, number][] = [
  [0, 0.45], [3, 0.55], [5, 0.62], [8, 0.92], [11, 1.2], [15, 1.45], [20, 1.6], [30, 1.8],
];

export function pressureAt(m: number): number {
  const c = PRESSURE_CURVE;
  if (m <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (m <= c[i][0]) {
      const [m0, p0] = c[i - 1];
      const [m1, p1] = c[i];
      return p0 + ((m - m0) / (m1 - m0)) * (p1 - p0);
    }
  }
  return c[c.length - 1][1];
}

// ---------------------------------------------------------------------------
// INIMIGOS: VIDA E DANO
// ---------------------------------------------------------------------------

/**
 * Vida dos inimigos comuns (multiplicador sobre a vida base da tabela):
 *
 *   hp(m) = P(m) · pressão(m) / (spawn/s(m) · vidaBaseMédia(m))      ← derivada da linha de poder
 *
 * Assim, quando a mistura de inimigos muda (ex.: entram Abominações no minuto 5), a vida por
 * inimigo se ajusta e a vida total que entra por segundo continua numa rampa suave — sem os
 * degraus de 3× e 2× medidos na Fase 0. `HP_FLOOR` impede que fique abaixo de 1×.
 * Por cima disso entram o nível de pesadelo, o ato e o modo infinito.
 */
export const ENEMY_HP = {
  floor: 1,
  /** Bônus por nível do jogador acima do esperado para o minuto (pune quem está "sobrando"). */
  perLevelAhead: 0.015,
  /** Nível esperado no minuto m: L(m) = a + b·m */
  expectedLevel: { a: 1, b: 2.8 },
} as const;

/** Dano dos inimigos: dmg(m) = 1 + slope·m (linear; o perigo vem da densidade, não de one-shots). */
export const ENEMY_DMG = { slope: 0.09 } as const;

/** Chefes e vilões recebem só esta fração do escalonamento (luta de padrões, não de esponja). */
export const BOSS_SCALE_SHARE = 0.5;

/** Modo infinito (após o chefe): crescimento exponencial suave + mais elites. */
export const ENDLESS = { hpPerMin: 1.12, dmgPerMin: 1.07, rateRampSec: 150, eventEvery: 35 } as const;

/** Elites: multiplicadores sobre o inimigo base. */
export const ELITE = { hp: 10, dmg: 1.5, speed: 1.08, radius: 1.5, scale: 1.6, xp: 12, kbResistMin: 0.6 } as const;

// ---------------------------------------------------------------------------
// SPAWN E DIRETOR
// ---------------------------------------------------------------------------

export const SPAWN = {
  /** Anel de surgimento em volta do jogador (m). */
  ringMin: 34,
  ringMax: 44,
  /** Inimigos a mais que isso são reposicionados à frente do jogador. */
  leashDist: 85,
  /** Spawn enquanto um chefe está vivo. */
  bossAliveRate: 0.55,
  /** Cada maldição aceita: +taxa e +teto. */
  cursePerStack: { rate: 0.15, maxAlive: 0.1 },
} as const;

/**
 * Diretor de dificuldade — sinal: SATURAÇÃO da tela (vivos / teto de vivos).
 * - Tela quase vazia (< clearFrac) com vida alta → o jogador está \"limpando parado\": a vida da
 *   horda sobe hpUpPerSec por segundo (até hpMax) e o spawn vai a rateMax.
 * - Horda acumulando (> crowdFrac) → a vida extra cai hpDownPerSec por segundo.
 * - Vida baixa → alivia (rateMin).
 * (Medir pelo dano causado criava bola de neve: mais vida → mais dano causado → mais vida.)
 */
export const DIRECTOR = {
  lowHp: 0.3,
  highHp: 0.6,
  rateMin: 0.6,
  rateMax: 1.5,
  clearFrac: 0.1,
  /** Segundos seguidos de tela vazia antes de apertar. */
  clearHoldSec: 5,
  crowdFrac: 0.6,
  hpUpPerSec: 0.01,
  /** O diretor só aperta depois deste minuto do ato (início acessível). */
  activeFromMin: 7,
  hpDownPerSec: 0.04,
  overPower: 1.25,
  /** Quanto o excesso de DPS vira taxa extra (1,0 = proporcional). */
  overGain: 0.8,
  lerpPerSec: 0.25,
  /** Janela da média móvel do DPS do jogador (s). */
  dpsWindow: 8,
  /**
   * Além de mais inimigos, quem passa muito da linha enfrenta inimigos mais resistentes:
   * vida × clamp(1 + (DPS/(P·overPower) − 1)·hpGain, 1, hpMax).
   * É o que impede a build de \"limpar a tela parado\" no fim de cada ato.
   */
  hpGain: 0.6,
  hpMax: 4,
} as const;

/** Itens: máximo de cópias por raridade (quando o item não define o próprio max). */
export const ITEM_MAX_BY_RARITY = [5, 4, 3, 2, 1] as const;
/** Itens oferecidos no level-up quando armas e tomos já lotaram (o resto é ouro/cura). */
export const ITEMS_PER_FILLER_LEVELUP = 1;

/**
 * Inimigos extras do diretor valem menos XP: XP × 1/diretor (quando diretor > 1).
 * Sem isso, jogador forte → mais inimigos → mais XP → mais forte (bola de neve).
 */
export const DIRECTOR_XP_DAMPING = true;

/** Aviso antes da chegada de vilões e chefes (s). */
export const BOSS_WARNING_SEC = 5;

// ---------------------------------------------------------------------------
// ANTI-"PARADO": MÃOS DA COVA e EMBALO
// ---------------------------------------------------------------------------

/**
 * Mãos da Cova: se o jogador se desloca menos que `radius` em `window` segundos, a terra
 * começa a puxá-lo: círculos telegrafados surgem sob ele a cada `interval` s.
 * Resolve "fico parado e mato tudo": a horda nunca deixa um ponto fixo seguro.
 */
export const STILLNESS = { window: 5, radius: 4, graceSec: 3, interval: 1.4, telegraph: 1.0, radiusHit: 2.8, dmgPctMaxHp: 0.07, frenzySpeed: 1.25, fromMin: 2 } as const;

/**
 * Embalo: correr rápido (bhop, deslize, dash) dá dano extra.
 * bônus = clamp((vel / velBase − 1) / span, 0, 1) · maxBonus
 */
export const MOMENTUM = { span: 1, maxBonus: 0.2 } as const;

// ---------------------------------------------------------------------------
// COMBATE
// ---------------------------------------------------------------------------

export const COMBAT = {
  damageJitter: 0.08,
  knockbackGain: 2.2,
  knockbackDecay: 7,
  burnDuration: 3,
  burnTick: 0.5,
  slowDuration: 0.6,
  maxSlow: 0.8,
  /** Armadura: dano × K/(K + armadura). */
  armorK: 50,
  hurtIframes: 0.12,
  contactCooldown: 1,
  /** Roubo de vida: cura fixa + % da vida máxima por proc. */
  lifesteal: { flat: 1, pctMaxHp: 0.005 },
  /** Recarga mínima das armas como fração da base. */
  minCooldownFrac: 0.25,
} as const;

/** Geometria/ritmo das armas que não cabem na tabela de stats. */
export const WEAPON_GEOMETRY = {
  /** Abertura (rad) entre discos do Disco Ricochete: convergem no alvo. */
  discSpread: 0.22,
  /** Poças ativas por arma além da quantidade por disparo. */
  poolMaxActive: 3,
  /** Intervalo entre acertos das lâminas orbitais no mesmo inimigo. */
  orbitHitCd: 0.35,
} as const;

/** Drops ao matar. */
export const DROPS = {
  goldChance: 0.12, goldMin: 1, goldMax: 4,
  heartChance: 0.012, heartHealPct: 0.2,
  magnetChance: 0.0025,
  eliteGoldPiles: 6, eliteGoldValue: 3,
  /** XP acima disso vira 10 gemas. */
  bigXpSplit: 100,
} as const;

// ---------------------------------------------------------------------------
// PROGRESSÃO DO JOGADOR
// ---------------------------------------------------------------------------

/**
 * XP para o próximo nível: ⌊a + b·n + d·n^c⌋  (suave no começo, íngreme no fim).
 * Meta (jogador médio): nível ~16 aos 5 min, ~30 aos 10, ~45 aos 15. O expoente > 2 deixa o fim
 * bem mais caro: as 6 armas + 6 tomos (60 escolhas) só lotam perto do chefe.
 */
export const XP_CURVE = { a: 8, b: 3, d: 0.35, c: 2.3 } as const;
export const xpForLevelFormula = (n: number) => Math.floor(XP_CURVE.a + XP_CURVE.b * n + XP_CURVE.d * Math.pow(n, XP_CURVE.c));

export const RARITY = {
  names: ['Comum', 'Incomum', 'Raro', 'Épico', 'Lendário'] as const,
  /** Multiplicador do ganho do upgrade por raridade. */
  mult: [1, 1.2, 1.45, 1.8, 2.4] as const,
  baseWeights: [55, 25, 13, 5, 2] as const,
  colors: ['#cfd8dc', '#69f0ae', '#4fc3f7', '#ce93d8', '#ffca28'] as const,
  /** peso_i × (1 + luckGain·sorte)^i */
  luckGain: 1.5,
} as const;

/** Tempo de simulação entre o 'LEVEL UP!' e as cartas (a apresentação roda em câmera lenta). */
export const LEVELUP_HOLD_SEC = 0.12;

export const UPGRADE_POOL = {
  maxWeapons: 6,
  maxPassives: 6,
  weights: { weaponUp: 1.3, newWeapon: 0.8, passiveUp: 1, newPassive: 0.55, cursedPassive: 0.35, item: 0.5 },
  fillerGold: 25,
  fillerHealPct: 0.4,
  skipGold: 10,
} as const;

/** Física do jogador. */
export const PLAYER = {
  gravity: 32,
  jumpV: 11.5,
  groundResponse: 12,
  airAccel: 18,
  dashSpeedMult: 2.8,
  dashTime: 0.18,
  dashIframes: 0.28,
  speedCapMult: 3,
  cliffGrade: 1.15,
  uphillSlowFrom: 0.45,
  /** Inimigos em penhasco: fração da velocidade. */
  enemyClimb: 0.35,
} as const;

// ---------------------------------------------------------------------------
// ECONOMIA
// ---------------------------------------------------------------------------

/**
 * Preço do baú (ouro): (base + porAbertura·k) · (1 + t/tempoDobra) · multiplicador do tipo.
 * k = baús já abertos. O tempo encarece o baú junto com o ouro que entra.
 */
export const CHEST = {
  base: 12, perOpen: 9, doubleEverySec: 900,
  kindMult: { wood: 0.55, iron: 1, gold: 2.4, mimic: 1, blood: 0, elite: 0 },
  bloodHpPct: 0.2,
  /** Sorte extra por tipo (melhora raridade do conteúdo). */
  luck: { wood: 0.3, iron: 0.8, elite: 0.8, gold: 2.5, blood: 1.6, mimic: 0 },
  /** Chance de o conteúdo ser um item (o resto é upgrade/evolução). */
  itemChance: { wood: 0.5, iron: 0.6, elite: 0.7, gold: 1, blood: 0.8, mimic: 0 },
} as const;

/** Mercador: itens à venda por ouro (o destino do ouro que sobrava). */
export const MERCHANT = {
  count: 6,
  offers: 3,
  /** preço = base[raridade] · (1 + t/tempoDobra) */
  price: [30, 55, 90, 150, 260],
  doubleEverySec: 1200,
  rerollCost: 15,
} as const;

export const SITES = {
  altarHpPct: 0.25,
  altarLuck: 1.2,
  campfireHealPerSec: 0.12,
  campfireCharge: 0.6,
  lairWakeDist: 24,
  shrineTime: { power: 4, greed: 3, curse: 2 },
  greedGold: { base: 30, perSec: 1 / 8 },
  curseXp: 0.2,
} as const;

/** Lava (Ato II): dano por segundo em fração da vida máxima. */
export const LAVA = { dmgPctPerSec: 0.08 } as const;

// ---------------------------------------------------------------------------
// META
// ---------------------------------------------------------------------------

/** Níveis de Pesadelo (dificuldade escolhida antes da run; desbloqueia vencendo o anterior). */
export const NIGHTMARE = { max: 5, hp: 0.2, dmg: 0.12, rate: 0.1, essence: 0.25 } as const;

/** Essência = (min(ouro, cap)·kOuro + abates/kAbates + minutos·kMin) · (vitória? kVitória) · pesadelo */
export const ESSENCE = { goldCap: 1500, perGold: 0.2, killsPer: 30, perMinute: 6, winMult: 1.5, perAct: 0.5 } as const;
