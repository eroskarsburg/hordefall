export interface RunSummary {
  character: string;
  seconds: number;
  kills: number;
  level: number;
  gold: number;
  maxGold: number;
  won: boolean;
  minibossKilled: boolean;
  evolutions: number;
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
  { id: 'miniboss', name: 'Caça-Guardião', desc: 'Derrote o Guardião Rubro.', essence: 80, check: (r) => r.minibossKilled },
  { id: 'win', name: 'Fim do Eclipse', desc: 'Derrote o Colosso do Eclipse.', essence: 200, check: (r) => r.won },
  { id: 'kills_1500', name: 'Ceifador', desc: 'Elimine 1500 inimigos numa run. Desbloqueia Lys.', essence: 60, check: (r) => r.kills >= 1500 },
  { id: 'level_30', name: 'Ascendido', desc: 'Alcance o nível 30.', essence: 60, check: (r) => r.level >= 30 },
  { id: 'evolve', name: 'Alquimista', desc: 'Evolua uma arma.', essence: 60, check: (r) => r.evolutions > 0 },
  { id: 'halo_1000', name: 'Calor Humano', desc: 'Elimine 1000 inimigos com auras.', essence: 50, check: (r) => (r.killsByWeapon['sun_halo'] ?? 0) + (r.killsByWeapon['solar_crown'] ?? 0) >= 1000 },
  { id: 'rich', name: 'Acumulador', desc: 'Tenha 300 de ouro ao mesmo tempo.', essence: 40, check: (r) => r.maxGold >= 300 },
  { id: 'endless_20', name: 'Além do Fim', desc: 'Sobreviva 20 minutos.', essence: 150, check: (r) => r.seconds >= 1200 },
];
