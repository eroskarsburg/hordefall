/**
 * Mapa de arte das habilidades (VFX). A simulação só marca QUAL arte um projétil/área usa;
 * o desenho de cada uma fica em src/render/vfxStyles.ts.
 *
 * Mapeamento completo (fonte → arte):
 *  ARMAS DO JOGADOR (projéteis/áreas pelo slot da arma)
 *   arcane_bolt → ARCANE (orbe com estrela + rastro de faíscas)
 *   arcane_storm → STORM (orbe maior com runa giratória)
 *   ricochet_disc → DISC (crescente cortante girando)
 *   reaper_moon → MOON (lua crescente com ecos)
 *   orbit_blades / steel_cyclone → adagas orbitando com rastro (desenhadas em drawWeapons)
 *   sun_halo / solar_crown → aura de raios solares + runa (drawWeapons)
 *   chain_spark / wrath_of_sky → raios com brilho (Bolts)
 *   acid_pool → ACID (poça borbulhante)       soul_swamp → SWAMP (poça com almas subindo)
 *   ember_breath / living_inferno → chamas em cone (partículas de fogo)
 *   blast_seed → SEED (semente espinhosa)     corpse_garden → GARDEN (olho que pulsa)
 *   shard_rain → SHARD (cristal caindo do céu) blade_sky → BLADESKY (adagas caindo)
 *   prism_beam / eternal_prism → feixe com núcleo branco (drawWeapons)
 *  ITENS
 *   necro_tome → SOUL · crow_feather → FEATHER · black_rose → THORN · ghost_lantern → LANTERN
 *   hell_momentum → FIRE_TRAIL · death_bell → explosão BELL
 *  HABILIDADES DOS HERÓIS (FxSink.spell)
 *   void_rune · funeral_pyre · iron_wall · shadow_step · consecrate (+ área HOLY) · soul_harvest
 *  INIMIGOS
 *   tiro comum → HOSTILE (caveira em chamas) · tiro de chefe/vilão → BOSS_SHOT
 *   pancada telegrafada → SLAM · golpe de chefe → BOSS_SLAM · Mãos da Cova → HANDS · brasa → METEOR
 *  COLETÁVEIS (drawPickups): alma/XP (cristal + brilho, alma grande vira espírito), coração pulsante,
 *   ímã ritual, moeda 3D com brilho e cintilar.
 */
export const VFX = {
  NONE: 0,
  ARCANE: 1, STORM: 2, DISC: 3, MOON: 4, ACID: 5, SWAMP: 6, SEED: 7, GARDEN: 8, SHARD: 9, BLADESKY: 10,
  SOUL: 11, FEATHER: 12, THORN: 13, LANTERN: 14, FIRE_TRAIL: 15, BELL: 16, HOLY: 17,
  BREAD: 30, BALL: 31, BUBBLE: 32, SHEEP: 33, DREAM: 34, NIGHTMARE: 35,
  HOSTILE: 20, BOSS_SHOT: 21, SLAM: 22, BOSS_SLAM: 23, HANDS: 24, METEOR: 25,
} as const;

/** Arte padrão dos projéteis/áreas de cada arma (pelo id). */
export const WEAPON_VFX: Record<string, number> = {
  arcane_bolt: VFX.ARCANE,
  arcane_storm: VFX.STORM,
  ricochet_disc: VFX.DISC,
  reaper_moon: VFX.MOON,
  acid_pool: VFX.ACID,
  soul_swamp: VFX.SWAMP,
  blast_seed: VFX.SEED,
  corpse_garden: VFX.GARDEN,
  shard_rain: VFX.SHARD,
  blade_sky: VFX.BLADESKY,
  french_bread: VFX.BREAD,
  baguette_storm: VFX.BREAD,
  dream_bubble: VFX.BUBBLE,
  lucid_nightmare: VFX.BUBBLE,
  golden_kick: VFX.BALL,
  cup_final: VFX.BALL,
};

/** Habilidades de herói com efeito próprio (FxSink.spell). */
export type SpellFx =
  | 'void_rune' | 'funeral_pyre' | 'iron_wall' | 'shadow_step' | 'shadow_step_end' | 'consecrate' | 'soul_harvest'
  | 'silver_dagger' | 'thorn_waltz' | 'blast'
  | 'sign_quake' | 'bread_batch' | 'nightmare' | 'pep_talk' | 'swing' | 'block' | 'yawn' | 'dream';
