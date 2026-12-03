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

// ---------------------------------------------------------------------------
// RITMO DA RUN (fases, cronômetro, portal, Enxame Final)
// ---------------------------------------------------------------------------

/**
 * Ritmo da rodada (modo companheiro; docs/DESIGN-SISTEMAS.md, seção 1):
 * - cada rodada é UMA fase de `roundSec`; os marcos estão em `timeline` (s decorridos);
 * - o portal invoca o chefe quando o jogador quiser; em `timeline.boss` ele vem sozinho;
 * - chefe derrotado: vitória ao atravessar o portal ou após `victoryDelay` s;
 * - cronômetro zerado: Noite Sem Fim (sem fim, cada vez mais forte; essência com bônus);
 *   o chefe vivo fica enfurecido;
 * - fase 6: o portal leva à arena do chefe final, com prazo próprio e altares.
 */
export const RUN = {
  roundSec: 480,
  timeline: { enemyB: 45, elitesFrom: 90, champion: 144, enemyC: 180, hordeA: 192, peak: 270, hordeB: 336, boss: 360 },
  /** Enxame: inimigos de uma vez e taxa extra por alguns segundos. */
  horde: { count: 40, rateMult: 1.8, sec: 15 },
  /** Depois do chefe, a rodada termina sozinha em tantos segundos (ou ao atravessar o portal). */
  victoryDelay: 10,
  /** Chefe ainda vivo quando a Noite começa. */
  bossEnrage: { dmg: 1.5, speed: 1.3 },
  /** Prazo da arena final (s). */
  arenaSec: 480,
  /** Noite Sem Fim: assombrações a +1, +3 e +5 min (cada marco mais forte). */
  hauntAtSec: [60, 180, 300],
  hauntRate: [1.2, 2.4, 4],
  hauntElite: [0, 0.35, 1],
  /** Teto de vivos sobe tanto por minuto de Noite. */
  nightMaxAlivePerMin: 60,
  /** Essência na Noite: × (1 + porMinuto·min), até o teto. */
  overtimeEssencePerMin: 0.5,
  overtimeEssenceCap: 4,
  /** Portal: distância do início (m) e raio de interação. */
  portalDist: [80, 150] as [number, number],
  portalRadius: 5,
  /** Arena final: raio jogável e altares que quebram a proteção do chefe em cada fase. */
  arenaRadius: 52,
  /** Vida do chefe final em relação a um chefe de fase (as proteções já alongam a luta). */
  arenaBossHp: 0.7,
  altars: 3,
  altarRadius: 3.5,
  altarSec: 3,
} as const;

/**
 * Degraus de dificuldade por fase (1–6): cada rodada recomeça no nível 1, então a fase pesa
 * como um "tier" (vida e dano dos inimigos), e não continua a linha de poder.
 */
export const PHASE = {
  hpMult: [1, 1.15, 1.3, 1.45, 1.6, 1.7],
  dmgMult: [1, 1.05, 1.1, 1.18, 1.24, 1.28],
} as const;

/**
 * Piloto automático (modo companheiro): faixas e padrões dos 3 sliders e alcances de busca.
 * approach = distância preferida do alvo; safety = raio mínimo de qualquer inimigo;
 * target = 0 (fracos e coleta) … 100 (elites e chefe).
 */
export const AUTOPILOT = {
  approach: { min: 3, max: 18, def: 8 },
  safety: { min: 1.5, max: 10, def: 4.5 },
  target: { min: 0, max: 100, def: 40 },
  /** Com menos que isso no cronômetro, vai ao portal chamar o chefe (s). */
  portalAtRemaining: 140,
  /** Com prioridade até este valor, visita altares de risco num raio (m) quando não há elite viva. */
  shrineMaxTarget: 30,
  shrineRange: 40,
  pickupRange: 30,
  chestRange: 60,
} as const;

/**
 * Congelamento "Inverno Súbito" (habilidade ativa, tecla F) e o status Resfriado.
 * Chefes não congelam: ficam lentos. Imunidade após descongelar evita congelamento eterno.
 */
export const FREEZE = {
  radius: 9,
  duration: 2.5,
  eliteDuration: 1.25,
  bossSlow: 0.6,
  bossSlowSec: 2.5,
  cooldown: 20,
  minCooldown: 8,
  /** Resfriado: −12% de velocidade por acúmulo, até 5; com 5, congela 1,5 s. */
  chillPerStack: 0.12,
  chillMax: 5,
  chillFreezeSec: 1.5,
  chillDecaySec: 3,
  /** Estilhaçar: congelado que morre explode (fração da vida máxima dele, raio em m). */
  shatterPct: 0.25,
  shatterRadius: 3,
  immunity: 3,
  /** Modo automático: dispara quando há pelo menos N inimigos a esta distância. */
  autoCount: 12,
  autoRange: 8,
} as const;

/** Névoa do mapa (tela M): grade de células sobre o mapa e raio revelado em volta do herói (m). */
export const FOG = { cells: 64, revealRadius: 38, everySec: 0.2 } as const;


/**
 * Pressão desejada: razão entre a vida de inimigos que entra por segundo e P(m).
 * < 1 = folga (o jogador limpa a tela e respira); > 1 = aperto (a horda acumula).
 * Interpolada linearmente entre os pontos (minuto, pressão).
 */
export const PRESSURE_CURVE: [number, number][] = [
  [0, 0.45], [3, 0.5], [5, 0.55], [8, 0.72], [11, 0.95], [15, 1.25], [20, 1.5], [30, 1.8],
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
/** Overtime (após o chefe): escala acelerada — vida ×1,2/min, dano ×1,1/min, mais spawn e elites. */
export const ENDLESS = { hpPerMin: 1.2, dmgPerMin: 1.1, rateRampSec: 240, eventEvery: 25 } as const;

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
  /** Arena final: horda rala (o foco é o chefe), até o prazo acabar. */
  arenaRate: 0.5,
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

/**
 * Pool de itens por momento da rodada: pesos de [Comum, Incomum, Raro, Lendário].
 * Baú dourado e relicário de chefe/campeão usam `premium`. Cada 10% de sorte move 3 pontos do
 * Comum para as raridades altas.
 */
export const ITEM_RARITY_POOL = {
  byMinute: [[0, [75, 25, 0, 0]], [2, [55, 33, 11, 1]], [5, [42, 35, 19, 4]]] as [number, number[]][],
  night: [35, 35, 24, 6],
  premium: [0, 40, 45, 15],
  luckShift: 30,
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

/**
 * Física do jogador. Velocidades e acelerações em múltiplos da velocidade de corrida (stat
 * `moveSpeed`), para que bônus de velocidade escalem o movimento inteiro.
 * Ponto de partida: hipóteses medidas em docs/REFERENCIA-MOVIMENTO.md, ajustadas no `?movetest`.
 */
export const PLAYER = {
  // --- Pulo: parábola simétrica (gravidade única), derivada de altura e tempo no ar ---
  /** Altura do pulo parado (m; o herói tem ~1,8 m). */
  jumpHeight: 1.9,
  /** Tempo no ar de um pulo no plano (s): pulo longo e "flutuante". */
  jumpAirTime: 1.08,
  /** Cada pulo a partir da corrida multiplica a velocidade horizontal por (1 + jumpBoost). Pular de
   * dentro do deslize não ganha: o slide-hop só conserva (perde o atrito do tempo no chão). */
  jumpBoost: 0.05,
  /** Fração do impulso do pulo que segue a normal do terreno (pular na descida lança para frente). */
  slopeJump: 0.6,
  /** Após pousar, o pulo fica travado por este tempo (s): no chão o atrito age cheio. */
  jumpLockout: 0.15,
  /** Um aperto de pulo fica guardado por este tempo (s). Menor que a trava: apertar no ar não vale. */
  jumpBuffer: 0.08,
  /** Tempo após sair de uma borda em que ainda dá para pular (s). */
  coyoteTime: 0.1,
  /** Pulo que sai até este tempo após o pouso conta como encadeado (s). */
  chainWindow: 0.3,

  // --- Chão: aceleração linear (×corrida/s) ---
  /** 0 → corrida em 1/groundAccel s. */
  groundAccel: 3.4,
  /** Parada e perda do excedente acima da corrida (sem deslizar). */
  groundDecel: 3.4,

  // --- Deslize (segurar a tecla) ---
  /** Ao começar a deslizar, a velocidade vai a pelo menos este múltiplo da corrida. */
  slideBoost: 1.35,
  /** Perda linear no plano (×corrida/s); continua abaixo da corrida. */
  slideDecay: 0.5,
  /** Abaixo disso (×corrida) o deslize acaba e o herói volta a correr. */
  slideMinSpeed: 0.35,
  /** Aceleração do declive no deslize (m/s² por unidade de inclinação). */
  slideSlopeAccel: 62,
  /** Quanto o deslize gira em direção ao input (rad/s) e quanto perde por radiano girado. */
  slideTurnRate: 1.8,
  slideTurnLoss: 0.3,

  // --- Ar: controle forte, estilo strafe (girar a câmera ganha velocidade) ---
  /** Aceleração no ar (×velocidade desejada/s), só até a projeção na direção desejada chegar à corrida. */
  airAccel: 2.6,
  /** Sem input no ar, freia (×corrida/s). */
  airIdleDecel: 1.9,
  /** Até este ângulo entre trajetória e direção desejada (rad), a trajetória acompanha o giro. */
  airSteerMaxAngle: 0.75,
  /** Giro máximo da trajetória no ar (rad/s): girar a câmera mais rápido que isso perde o controle. */
  airTurnRate: 2.6,
  /** Velocidade ganha por radiano acompanhado (×corrida). */
  airTurnGain: 1.05,
  /** Arrasto ao girar acima da corrida: perda = airDrag·(v/corrida − 1)·corrida por segundo. */
  airDrag: 0.75,
  /** Taxa de giro da trajetória (rad/s) a partir da qual o arrasto age por inteiro… */
  airDragFullAt: 0.5,
  /** …e acima da qual ele enfraquece (∝ 1/giro): girar rápido sustenta velocidades altas. */
  airDragFadeFrom: 1.05,

  // --- Dash ---
  dashSpeedMult: 2.8,
  dashTime: 0.18,
  dashIframes: 0.28,

  /** Teto de segurança (×corrida). O teto real é o equilíbrio entre ganho no ar e perda no pouso. */
  speedCapMult: 4.5,
  cliffGrade: 1.15,
  uphillSlowFrom: 0.45,
  /** Inimigos em penhasco: fração da velocidade. */
  enemyClimb: 0.35,
} as const;

/** Gravidade e impulso derivados da altura e do tempo no ar (parábola simétrica). */
export const JUMP_GRAVITY = (8 * PLAYER.jumpHeight) / (PLAYER.jumpAirTime * PLAYER.jumpAirTime);
export const JUMP_VELOCITY = (4 * PLAYER.jumpHeight) / PLAYER.jumpAirTime;

/** Câmera (lida por src/render). */
export const CAMERA = {
  /** Distância inicial atrás do herói (m; a roda do mouse ajusta de 7 a 26). */
  distance: 9,
  /** FOV vertical parado (graus). */
  fovBase: 70,
  /** Graus a mais por múltiplo da corrida acima de 1× (até fovMaxExtra). */
  fovPerSpeed: 7,
  fovMaxExtra: 16,
  /** Resposta do FOV (1/s). */
  fovLerp: 5,
  /** Seguimento horizontal e vertical (1/s): o vertical atrasa, o pulo "sobe" na tela. */
  followXZ: 14,
  followY: 6,
  /** Afundada da câmera no pouso: m por m/s de queda (máx. landDipMax), duração em s. */
  landDip: 0.025,
  landDipMax: 0.35,
  landDipTime: 0.18,
} as const;

// ---------------------------------------------------------------------------
// ECONOMIA
// ---------------------------------------------------------------------------

/**
 * Preço do baú (ouro): (base + porCompra·k + quadrático·k²) · multiplicador do tipo.
 * k = baús COMPRADOS (grátis e de sangue não contam). O tempo não encarece o baú:
 * o preço só sobe quando o jogador gasta, então guardar ouro é uma escolha válida.
 */
export const CHEST = {
  base: 14, perOpen: 19, perOpenSq: 0.4,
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

/**
 * Altares de risco (docs/DESIGN-SISTEMAS.md, seção 4): nenhum é grátis — cada um tem um custo
 * que dura até o fim da rodada. Carga: ficar dentro do círculo. A cada 2 níveis de prestígio,
 * custo e recompensa sobem `prestigeStep`.
 */
export const ALTARS = {
  perMap: 3,
  frost: { sec: 2, minFrozen: 5, range: 8, cdPenalty: 4 },
  greed: { sec: 3, debuffSec: 60, enemyHp: 0.4, spawn: 0.3, goldMult: 2 },
  sacrifice: { sec: 2, maxHpLoss: 0.2, essence: 0.25, essenceCap: 1.5 },
  prestigeStep: 0.1,
} as const;

/** Lava (Ato II): dano por segundo em fração da vida máxima. */
export const LAVA = { dmgPctPerSec: 0.08 } as const;

// ---------------------------------------------------------------------------
// META
// ---------------------------------------------------------------------------

/**
 * Prestígio (substitui o Pesadelo): depois de vencer a fase 6, "Ascender" volta à fase 1 e sobe
 * um nível. Vida e dano dos inimigos crescem compostos; spawn e essência, lineares. Cada nível
 * dá 1 Selo para as passivas de prestígio (content/meta.ts → PRESTIGE_PERKS).
 */
export const PRESTIGE = { max: 10, hpMul: 1.18, dmgMul: 1.1, rate: 0.06, essence: 0.25 } as const;
export const prestigeHp = (n: number) => Math.pow(PRESTIGE.hpMul, n);
export const prestigeDmg = (n: number) => Math.pow(PRESTIGE.dmgMul, n);

/** Essência = (min(ouro, cap)·kOuro + abates/kAbates + minutos·kMin) · (vitória? kVitória) · pesadelo */
/** Essência = (min(ouro, cap)·kOuro + abates/kAbates + minutos·kMin) · vitória · fase · Noite · prestígio */
export const ESSENCE = { goldCap: 1500, perGold: 0.2, killsPer: 30, perMinute: 6, winMult: 1.5, perAct: 0.5, perPhase: 0.4 } as const;

// ---------------------------------------------------------------------------
// ESCALA ADAPTATIVA (Fase 1 do rebalanceamento) — ver src/game/scaling.ts
// ---------------------------------------------------------------------------

/** Curva (minuto → valor), interpolada em escala logarítmica entre os pontos. */
export type Curve = [number, number][];

/**
 * ÍNDICE DE PODER DO JOGADOR
 *   IP = (DPS/DPS*)^wd · (EHP/EHP*)^we · (nível/nível*)^wl · (itens/itens*)^wi
 * onde X* é a "linha de poder esperada" no minuto (calibrada com a build média em `npm run scaling`).
 *   DPS  = média móvel exponencial do dano causado (janela `dpsWindowSec`)
 *   EHP  = vida máx · (1 + armadura/armorK) · (1 + 20·regen/vida + 4·roubo de vida)
 *   itens = Σ cópias · (raridade + 1)
 */
export const POWER_INDEX = {
  expectedDps: [[0, 25], [1, 45], [2, 95], [3, 145], [5, 330], [7, 860], [10, 2000], [12, 3400], [15, 8000], [20, 15500], [25, 40000], [30, 80000], [60, 900000]] as Curve,
  expectedLevel: [[0, 1], [1, 4], [2, 8], [3, 10], [5, 15], [7, 22], [10, 32], [12, 38], [15, 46], [20, 54], [25, 61], [30, 68], [60, 110]] as Curve,
  expectedEhp: [[0, 100], [5, 120], [10, 140], [15, 220], [20, 245], [30, 300], [60, 500]] as Curve,
  expectedItems: [[0, 1], [1, 2], [3, 6], [5, 20], [7, 34], [10, 55], [12, 70], [15, 84], [20, 103], [25, 125], [30, 140], [60, 200]] as Curve,
  weights: { dps: 0.55, ehp: 0.2, level: 0.1, items: 0.15 },
  dpsWindowSec: 15,
  activeFromMin: 2,
} as const;

/**
 * Multiplicador adaptativo da horda a partir do IP:
 * - zona morta [deadLo, deadHi] → 1 (quem está na linha joga o jogo "de tabela")
 * - acima: 1 + (IP − deadHi)·gainUp ; abaixo: 1 − (deadLo − IP)·gainDown
 * - limitado a [min, max] e interpolado (sobe devagar, desce mais rápido).
 * Como cada canal recebe só uma fração do excesso (shares), builds fortes continuam fortes.
 */
export const ADAPTIVE = {
  deadLo: 0.9, deadHi: 1.15, gainUp: 0.9, gainDown: 0.8,
  min: 0.85, max: 2.5,
  lerpUpPerSec: 0.03, lerpDownPerSec: 0.08,
  /** Fração do multiplicador aplicada em cada canal. */
  shares: { hp: 1, dmg: 0.45, rate: 0.25, elite: 1 },
  /** Chefes, vilões e elites usam o IP direto (limitado) para mirar o TTK alvo. */
  bossMin: 0.35, bossMax: 2.5,
} as const;

/** TTK alvo (s) por categoria, usado para a vida de elites, campeões/vilões e chefes. */
export const TTK_TARGET = {
  /** Minichefes e vilões caem em ~15 s (o 1º chega aos 3 min); o chefe da fase em ~60 s. */
  elite: 4.5, mini: 15, boss: 60,
  /** Fração do DPS total que costuma cair num alvo único (o resto vai para a horda). */
  focusShare: { elite: 0.3, mini: 0.45, boss: 0.55 },
} as const;

/**
 * Dano de chefes e vilões cresce com os minutos na linha de poder: o minichefe dos 3 min
 * ensina o padrão sem matar de uma vez; os da fase 2 em diante batem cheio.
 */
export const BOSS_DMG_RAMP = { base: 0.35, perMin: 0.065, max: 1.4 } as const;

/** Velocidade dos inimigos cresce pouco com o tempo e tem teto. */
export const ENEMY_SPEED = { perMin: 0.008, cap: 1.2 } as const;

/** Elites ao longo do tempo: chance por spawn = base + perMin·m (teto), × multiplicador adaptativo. */
export const ELITE_SPAWN = { fromMin: 1.5, base: 0.003, perMin: 0.002, cap: 0.012, nightPerMin: 0.01, nightCap: 0.08, twoAffixesFromMin: 12, xpMult: 2, goldPiles: 3 } as const;

/**
 * Armadura plana dos inimigos: cada acerto direto perde `armadura` de dano (mínimo minFrac do golpe).
 * armadura = rampa(m) · vidaComum(m) · mult(categoria/comportamento). DoTs (queimadura) ignoram armadura:
 * builds de fogo e veneno viram resposta natural a hordas blindadas.
 */
export const ARMOR = {
  fromMin: 8, fullAtMin: 16, pctOfCommonHp: 0.035, minFrac: 0.25, elite: 1.5, boss: 2,
  byCategory: { undead: 1, spirit: 0, beast: 0.6, aberration: 1.2, occult: 0.6, demon: 1.4, infernal: 1.4, villain: 1.5, boss: 2 } as Record<string, number>,
} as const;

/** Elemento de cada tipo de arma. */
export const WEAPON_ELEMENT: Record<string, string> = {
  bolt: 'arcane', orbit: 'physical', aura: 'fire', chain: 'lightning', pool: 'poison',
  boomerang: 'physical', cone: 'fire', mine: 'fire', rain: 'physical', laser: 'arcane',
};

/** Resistências por categoria (fração do dano anulada; negativo = fraqueza). */
export const RESIST: Record<string, Record<string, number>> = {
  undead: { poison: 0.4, fire: -0.2 },
  spirit: { physical: 0.5, arcane: -0.25 },
  beast: { fire: -0.25, poison: -0.15 },
  aberration: { lightning: 0.35, physical: 0.15 },
  occult: { arcane: 0.4, physical: -0.15 },
  demon: { fire: 0.6, lightning: -0.2 },
  infernal: { fire: 0.6, poison: 0.2, physical: -0.15 },
};

/**
 * Afixos de elite (1 afixo; 2 a partir de ELITE_SPAWN.twoAffixesFromMin):
 * - shielded: escudo de `shieldPct` da vida que regenera após `regenDelay` s sem levar dano
 * - volatile: ao morrer, explosão telegrafada (`delay` s) com `dmgMult` × o dano do elite
 * - aura: inimigos num raio ficam mais rápidos e levam menos dano
 * - summoner: invoca `count` lacaios a cada `every` s
 * - warded: fica imune por `duration` s a cada `every` s
 */
export const AFFIXES = {
  shielded: { shieldPct: 0.5, regenDelay: 3, regenPerSec: 0.3 },
  volatile: { radius: 4.2, delay: 0.9, dmgMult: 2.5 },
  aura: { radius: 7, speed: 1.25, dmgTaken: 0.7 },
  summoner: { every: 5, count: 3 },
  warded: { every: 6, duration: 1.6 },
} as const;

/** Campeões (minichefes) periódicos: um elite de 2 afixos com vida de minichefe. */
export const CHAMPION = { enabled: false, firstAtSec: 300, everySec: 240, scale: 1.25, hpMult: 2.5, dmgMult: 1.1 } as const;

/**
 * Soft caps (retorno decrescente): acima de `knee`, v → knee + (max − knee)·(1 − e^(−(v − knee)/(max − knee))).
 */
export const SOFT_CAPS: Record<string, [number, number]> = {
  critChance: [0.5, 0.85],
  lifesteal: [0.08, 0.2],
  attackSpeed: [2.2, 3.5],
  area: [2.5, 4],
  duration: [2.5, 4],
  moveSpeed: [16, 22],
  armor: [60, 110],
  regen: [5, 10],
  critDamage: [3.5, 5],
};