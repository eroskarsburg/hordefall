export interface RunSummary {
  character: string;
  seconds: number;
  /** Segundos vividos na Noite Sem Fim (multiplica a essência). */
  overtimeSec: number;
  /** Fase da rodada (1–6) e se o chefe caiu só depois de a Noite começar. */
  phase: number;
  nightWin: boolean;
  /** Multiplicador da essência por minuto de Noite (item Cinza Viva). */
  nightEssenceMult: number;
  /** Bônus de essência dos Altares do Sacrifício e altares usados por tipo. */
  sacrificeEssence: number;
  shrinesUsed: Record<string, number>;
  kills: number;
  level: number;
  gold: number;
  maxGold: number;
  won: boolean;
  minibossKilled: boolean;
  evolutions: number;
  /** Vilões derrotados (inclui o Coveiro). */
  villains: number;
  reaperKilled: boolean;
  /** Atos concluídos (chefes finais derrotados). */
  acts: number;
  /** Ato em que a run terminou. */
  stage: number;
  /** Nível de prestígio da rodada. */
  prestige: number;
  items: number;
  /** Abates por tipo de inimigo (bestiário). */
  killsByEnemy: Record<string, number>;
  killsByWeapon: Record<string, number>;
  damageByWeapon: Record<string, number>;
  // ---- dados das tarefas ----
  shatters: number;
  freezesUsed: number;
  /** Pico de inimigos resfriados/congelados ao mesmo tempo. */
  peakChilled: number;
  elitesKilled: number;
  /** Abates com fogo em inimigos congelados (choque térmico). */
  thermalKills: number;
  /** Segundos da rodada em que o chefe da fase caiu (−1 se não caiu). */
  bossKilledAt: number;
  /** Segundos desde o último dano recebido até o fim da rodada. */
  sinceHurt: number;
  lavaDamage: number;
  iceItems: number;
  riskItems: number;
  rareItems: number;
  rerollsUsed: number;
  /** Sliders no fim da rodada e se foram mexidos depois do início. */
  pilot: { approach: number; safety: number; target: number };
  pilotTouched: boolean;
  manualSec: number;
  autoSec: number;
  /** Segundos com o raio de segurança no mínimo. */
  minSafetySec: number;
  /** Vezes que o congelamento pegou o chefe da fase. */
  bossFreezeHits: number;
  /** Menor tempo (s) para tomar os altares de uma proteção do chefe final (−1 se não houve). */
  wardFastest: number;
  /** Segundos de arena até a vitória (−1 se não houve). */
  arenaWinSec: number;
}


/** Contexto permanente que algumas tarefas leem (save). */
export interface TaskCtx {
  prestige: number;
  heroesUnlocked: number;
  heroesTotal: number;
  /** Estilhaços acumulados em todas as rodadas (já incluindo esta). */
  shatterTotal: number;
  /** Últimas vitórias (fase e sliders), mais recente por último. */
  recentWins: { phase: number; pilot: string }[];
}

export type TaskCategory = 'personagem' | 'fase' | 'maestria';

/**
 * Tarefas (docs/DESIGN-SISTEMAS.md, seção 2): pagam essência uma única vez e podem liberar um
 * item, um herói (content/characters.ts → unlock.achievement), selos ou recarga do gelo.
 */
export interface AchievementDef {
  id: string;
  cat: TaskCategory;
  name: string;
  desc: string;
  essence: number;
  check: (r: RunSummary, c: TaskCtx) => boolean;
  /** Item liberado no pool. */
  unlockItem?: string;
  /** Selos de prestígio extras. */
  seals?: number;
  /** Segundos a menos, permanentes, na recarga do congelamento. */
  freezeCdr?: number;
}

const win = (r: RunSummary, phase?: number) => r.won && (phase === undefined || r.phase === phase);
const hero = (r: RunSummary, id: string) => r.character === id;

export const ACHIEVEMENTS: AchievementDef[] = [
  // ================= PERSONAGEM (2 por herói) =================
  { id: 'kael_shatter', cat: 'personagem', name: 'Kael: Mil Cacos', desc: 'Com Kael, estilhaçar 300 inimigos numa rodada.', essence: 80, unlockItem: 'creeping_frost', check: (r) => hero(r, 'kael') && r.shatters >= 300 },
  { id: 'kael_far', cat: 'personagem', name: 'Kael: Artilharia Arcana', desc: 'Vencer a fase 3 com Kael e Aproximação ≥ 14 m.', essence: 150, check: (r) => hero(r, 'kael') && win(r, 3) && r.pilot.approach >= 14 },
  { id: 'mira_thermal', cat: 'personagem', name: 'Choque Térmico', desc: 'Matar 50 inimigos congelados com fogo numa rodada (libera a Mira).', essence: 100, unlockItem: 'cold_ember', check: (r) => r.thermalKills >= 50 },
  { id: 'mira_clean', cat: 'personagem', name: 'Mira: Chama Intocável', desc: 'Vencer a fase 2 com Mira sem levar dano nos últimos 60 s.', essence: 150, check: (r) => hero(r, 'mira') && win(r, 2) && r.sinceHurt >= 60 },
  { id: 'brann_safety', cat: 'personagem', name: 'Sem Recuar', desc: 'Sobreviver 2 min com o Raio de segurança no mínimo (libera o Brann).', essence: 100, check: (r) => r.minSafetySec >= 120 },
  { id: 'brann_focus', cat: 'personagem', name: 'Brann: Caçador de Chefes', desc: 'Vencer a fase 4 com Brann e Prioridade de alvo em 100.', essence: 200, unlockItem: 'grave_shovel', check: (r) => hero(r, 'brann') && win(r, 4) && r.pilot.target >= 100 },
  { id: 'lys_elites', cat: 'personagem', name: 'Caça às Elites', desc: 'Matar 20 elites numa rodada (libera a Lys).', essence: 120, check: (r) => r.elitesKilled >= 20 },
  { id: 'lys_abyss', cat: 'personagem', name: 'Lys: Sombra do Abismo', desc: 'Vencer a fase 5 com Lys.', essence: 250, unlockItem: 'broken_compass', check: (r) => hero(r, 'lys') && win(r, 5) },
  { id: 'ezra_nofreeze', cat: 'personagem', name: 'Fé Sem Gelo', desc: 'Vencer uma fase sem usar o congelamento (libera o Ezra).', essence: 200, unlockItem: 'ice_rosary', check: (r) => r.won && r.freezesUsed === 0 },
  { id: 'ezra_forest', cat: 'personagem', name: 'Ezra: Exorcismo na Floresta', desc: 'Vencer a fase 4 com Ezra.', essence: 200, check: (r) => hero(r, 'ezra') && win(r, 4) },
  { id: 'morgana_chill', cat: 'personagem', name: 'Inverno Coletivo', desc: 'Ter 150 inimigos resfriados ou congelados ao mesmo tempo (libera a Morgana).', essence: 150, unlockItem: 'swamp_lantern', check: (r) => r.peakChilled >= 150 },
  { id: 'morgana_throne', cat: 'personagem', name: 'Morgana: Rainha do Trono', desc: 'Vencer a fase 6 com Morgana.', essence: 400, check: (r) => hero(r, 'morgana') && win(r, 6) },
  { id: 'duda_swamp', cat: 'personagem', name: 'Duda: Luto no Pântano', desc: 'Vencer a fase 2 com Duda.', essence: 120, unlockItem: 'frost_shield', check: (r) => hero(r, 'duda') && win(r, 2) },
  { id: 'duda_crown', cat: 'personagem', name: 'Duda: Coroa de Luto', desc: 'Vencer a fase 6 com Duda no prestígio 1 ou maior.', essence: 400, check: (r) => hero(r, 'duda') && win(r, 6) && r.prestige >= 1 },
  // ================= FASE (3 por fase) =================
  { id: 'p1_win', cat: 'fase', name: 'Fase 1: Cemitério Vencido', desc: 'Vencer a fase 1.', essence: 60, check: (r) => win(r, 1) },
  { id: 'p1_early', cat: 'fase', name: 'Cova Antecipada', desc: 'Matar o Coveiro Rubro antes de 6:00, indo ao portal.', essence: 100, unlockItem: 'bone_crown', check: (r) => r.phase === 1 && r.bossKilledAt >= 0 && r.bossKilledAt < 360 },
  { id: 'p1_auto', cat: 'fase', name: 'Mãos Livres', desc: 'Vencer a fase 1 só no piloto automático (menos de 5 s de WASD).', essence: 80, check: (r) => win(r, 1) && r.manualSec < 5 },
  { id: 'p2_win', cat: 'fase', name: 'Fase 2: Pântano Vencido', desc: 'Vencer a fase 2.', essence: 90, check: (r) => win(r, 2) },
  { id: 'p2_one_altar', cat: 'fase', name: 'Sem Barganhas', desc: 'Vencer a fase 2 usando no máximo 1 altar.', essence: 120, check: (r) => win(r, 2) && Object.values(r.shrinesUsed).reduce((a, b) => a + b, 0) <= 1 },
  { id: 'p2_night', cat: 'fase', name: 'Febre da Noite', desc: 'Sobreviver 3 min na Noite Sem Fim da fase 2.', essence: 150, unlockItem: 'living_ash', check: (r) => r.phase === 2 && r.overtimeSec >= 180 },
  { id: 'p3_win', cat: 'fase', name: 'Fase 3: Catedral Vencida', desc: 'Vencer a fase 3.', essence: 120, check: (r) => win(r, 3) },
  { id: 'p3_bride', cat: 'fase', name: 'Noiva de Gelo', desc: 'Pegar a Noiva Pálida com o congelamento 5 vezes na mesma luta.', essence: 150, unlockItem: 'ghost_lantern', check: (r) => r.phase === 3 && r.bossFreezeHits >= 5 },
  { id: 'p3_ice', cat: 'fase', name: 'Catedral Gelada', desc: 'Vencer a fase 3 com 3 ou mais itens de gelo.', essence: 150, check: (r) => win(r, 3) && r.iceItems >= 3 },
  { id: 'p4_win', cat: 'fase', name: 'Fase 4: Floresta Vencida', desc: 'Vencer a fase 4.', essence: 150, check: (r) => win(r, 4) },
  { id: 'p4_close', cat: 'fase', name: 'Entre os Lobos', desc: 'Vencer a fase 4 com Raio de segurança ≤ 3 m.', essence: 200, unlockItem: 'reaper_shackles', check: (r) => win(r, 4) && r.pilot.safety <= 3 },
  { id: 'p4_shatter', cat: 'fase', name: 'Floresta de Cristal', desc: 'Estilhaçar 150 inimigos na fase 4.', essence: 150, check: (r) => r.phase === 4 && r.shatters >= 150 },
  { id: 'p5_win', cat: 'fase', name: 'Fase 5: Abismo Vencido', desc: 'Vencer a fase 5.', essence: 200, check: (r) => win(r, 5) },
  { id: 'p5_nolava', cat: 'fase', name: 'Pés Frios', desc: 'Vencer a fase 5 sem pisar na lava.', essence: 200, check: (r) => win(r, 5) && r.lavaDamage <= 0 },
  { id: 'p5_risk', cat: 'fase', name: 'Brincando com Fogo', desc: 'Vencer a fase 5 com 3 itens de risco.', essence: 250, unlockItem: 'blood_pact', check: (r) => win(r, 5) && r.riskItems >= 3 },
  { id: 'p6_win', cat: 'fase', name: 'Fase 6: O Trono Caiu', desc: 'Vencer a fase 6 (libera Ascender).', essence: 400, check: (r) => win(r, 6) },
  { id: 'p6_altars', cat: 'fase', name: 'Coroa Quebrada', desc: 'Tomar os 3 altares do Ceifador Coroado em menos de 20 s.', essence: 300, unlockItem: 'stopped_clock', check: (r) => r.wardFastest >= 0 && r.wardFastest < 20 },
  { id: 'p6_fast', cat: 'fase', name: 'Regicídio', desc: 'Derrotar o Ceifador Coroado em menos de 3 min de arena.', essence: 300, check: (r) => win(r, 6) && r.arenaWinSec >= 0 && r.arenaWinSec < 180 },
  // ================= MAESTRIA =================
  { id: 'm_shatter', cat: 'maestria', name: 'Mestre dos Cacos', desc: 'Estilhaçar 1.000 inimigos (acumulado).', essence: 150, freezeCdr: 1, check: (_r, c) => c.shatterTotal >= 1000 },
  { id: 'm_hands_off', cat: 'maestria', name: 'Confiança Cega', desc: 'Vencer uma fase sem mexer nos sliders desde o início.', essence: 100, check: (r) => r.won && !r.pilotTouched && r.autoSec > 60 },
  { id: 'm_variety', cat: 'maestria', name: 'Três Estilos', desc: 'Vencer 3 fases seguidas com sliders diferentes em cada uma.', essence: 200, unlockItem: 'eclipse_crown', check: (_r, c) => {
    const w = c.recentWins.slice(-3);
    return w.length === 3 && new Set(w.map((x) => x.pilot)).size === 3;
  } },
  { id: 'm_altars', cat: 'maestria', name: 'Barganhista', desc: 'Usar os 3 tipos de altar numa mesma rodada.', essence: 150, check: (r) => ['frost', 'greed', 'sacrifice'].every((k) => (r.shrinesUsed[k] ?? 0) > 0) },
  { id: 'm_p1', cat: 'maestria', name: 'Primeira Ascensão', desc: 'Chegar ao prestígio 1.', essence: 0, seals: 2, check: (_r, c) => c.prestige >= 1 },
  { id: 'm_p3', cat: 'maestria', name: 'Terceira Ascensão', desc: 'Chegar ao prestígio 3.', essence: 300, unlockItem: 'glacial_heart', check: (_r, c) => c.prestige >= 3 },
  { id: 'm_p5', cat: 'maestria', name: 'Panteão Completo', desc: 'Prestígio 5 com todos os heróis liberados.', essence: 500, check: (_r, c) => c.prestige >= 5 && c.heroesUnlocked >= c.heroesTotal },
  { id: 'm_night', cat: 'maestria', name: 'Filho da Noite', desc: 'Sobreviver 10 min de Noite Sem Fim numa rodada.', essence: 300, unlockItem: 'eternal_winter', check: (r) => r.overtimeSec >= 600 },
  { id: 'm_pure', cat: 'maestria', name: 'Sorte Pura', desc: 'Vencer sem usar reroll e com 5 ou mais itens raros.', essence: 250, check: (r) => r.won && r.rerollsUsed === 0 && r.rareItems >= 5 },
  { id: 'm_p10', cat: 'maestria', name: 'Eterno', desc: 'Chegar ao prestígio 10.', essence: 1000, check: (_r, c) => c.prestige >= 10 },
];
