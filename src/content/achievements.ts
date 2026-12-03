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
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  essence: number;
  check: (r: RunSummary) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_run', name: 'Primeiro Passo', desc: 'Termine uma run.', essence: 30, check: () => true },
  { id: 'survive_5', name: 'Resistente', desc: 'Sobreviva 5 minutos.', essence: 40, check: (r) => r.seconds >= 300 },
  { id: 'survive_10', name: 'Inabalável', desc: 'Sobreviva 10 minutos. Desbloqueia Brann.', essence: 60, check: (r) => r.seconds >= 600 },
  { id: 'miniboss', name: 'Cova Rasa', desc: 'Derrote o Coveiro Rubro.', essence: 80, check: (r) => r.minibossKilled },
  { id: 'villain', name: 'Caçador de Lendas', desc: 'Derrote um vilão (Carniceiro, Noiva ou Bruxa). Desbloqueia Ezra.', essence: 70, check: (r) => r.villains - (r.minibossKilled ? 1 : 0) > 0 },
  { id: 'villains_3', name: 'Pesadelo dos Pesadelos', desc: 'Derrote 3 vilões numa run.', essence: 120, check: (r) => r.villains >= 3 },
  { id: 'win', name: 'A Lua Retorna', desc: 'Derrote o Devorador do Eclipse. Desbloqueia Morgana.', essence: 200, check: (r) => r.won },
  { id: 'reaper', name: 'Enganei a Morte', desc: 'Derrote o Ceifador.', essence: 300, check: (r) => r.reaperKilled },
  { id: 'act2', name: 'O Fogo Se Apaga', desc: 'Derrote a Mãe das Cinzas no Ato II.', essence: 400, check: (r) => r.acts >= 2 },
  { id: 'abyss', name: 'Descida', desc: 'Chegue ao Ato II.', essence: 120, check: (r) => r.stage >= 2 },
  { id: 'nightmare1', name: 'Pesadelo', desc: 'Vença o Ato I no Pesadelo 1 ou maior.', essence: 150, check: (r) => r.won && r.prestige >= 1 },
  { id: 'hoarder', name: 'Colecionador Macabro', desc: 'Tenha 12 itens numa run.', essence: 80, check: (r) => r.items >= 12 },
  { id: 'mimic', name: 'Nem Tudo que Reluz', desc: 'Derrote um Mímico.', essence: 40, check: (r) => (r.killsByEnemy['mimic'] ?? 0) > 0 },
  { id: 'kills_1500', name: 'Ceifador', desc: 'Elimine 1500 inimigos numa run. Desbloqueia Lys.', essence: 60, check: (r) => r.kills >= 1500 },
  { id: 'level_30', name: 'Ascendido', desc: 'Alcance o nível 30.', essence: 60, check: (r) => r.level >= 30 },
  { id: 'evolve', name: 'Alquimista', desc: 'Evolua uma arma.', essence: 60, check: (r) => r.evolutions > 0 },
  { id: 'halo_1000', name: 'Calor Humano', desc: 'Elimine 1000 inimigos com auras.', essence: 50, check: (r) => (r.killsByWeapon['sun_halo'] ?? 0) + (r.killsByWeapon['solar_crown'] ?? 0) >= 1000 },
  { id: 'rich', name: 'Acumulador', desc: 'Tenha 300 de ouro ao mesmo tempo.', essence: 40, check: (r) => r.maxGold >= 300 },
  { id: 'endless_20', name: 'Além do Fim', desc: 'Sobreviva 20 minutos.', essence: 150, check: (r) => r.seconds >= 1200 },
];
