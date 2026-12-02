import type { BakeOptions } from './assets';

/**
 * Direção de arte: qual modelo 3D representa cada inimigo e como ele é ajustado
 * (altura em unidades do jogo antes do `scale` do inimigo, tom de cor e animação).
 * Os tons escurecem/dessaturam os modelos cartunescos para a atmosfera de terror.
 */
export interface EnemyArt extends BakeOptions {
  model: string;
  /** Multiplica a velocidade da animação de andar. */
  animRate?: number;
}

const WALK = /^(Walk|Walking_A)$/;
const FLY = /^(Fast_Flying|Flying_Idle|Bat_Flying)$/;

export const ENEMY_ART: Record<string, EnemyArt> = {
  ghoul: { model: 'q/zombie_a.glb', clip: WALK, height: 1.75, tint: 0x9aa58a },
  skeleton: { model: 'kk/Skeleton_Minion.glb', clip: /^Running_A$/, height: 1.85, animRate: 1.2 },
  abomination: { model: 'q/yeti_a.glb', clip: WALK, height: 1.9, tint: 0xc08a84 },
  bone_archer: { model: 'kk/Skeleton_Rogue.glb', clip: /^Walking_A$/, height: 1.9 },
  bloated: { model: 'q/blob.glb', clip: WALK, height: 1.5, tint: 0xb8c070 },
  wraith: { model: 'q/ghost.glb', clip: FLY, height: 1.9, center: true, tint: 0xb8d8ff },
  shade: { model: 'q/ghost_skull.glb', clip: FLY, height: 2.0, center: true, tint: 0x6a5070 },
  rat: { model: 'q/rat.glb', clip: /^Rat_Run$/, height: 0.75, animRate: 1.4 },
  bat: { model: 'q/bat.glb', clip: FLY, height: 1.1, center: true, tint: 0x9a7a8a },
  werewolf: { model: 'q/wolf_a.glb', clip: /^Gallop$/, height: 1.5, tint: 0x6a5a50 },
  eye: { model: 'q/alien.glb', clip: WALK, height: 1.7, tint: 0xd090b0 },
  crawler: { model: 'q/spiky_blob.glb', clip: WALK, height: 1.4, tint: 0xd08aa0 },
  larva: { model: 'q/enemy_small.glb', clip: FLY, height: 1.0, tint: 0xe8dcc0 },
  spider: { model: 'q/spider.glb', clip: /^Spider_Walk$/, height: 0.9, tint: 0x8a8a90 },
  cultist: { model: 'kk/Skeleton_Mage.glb', clip: /^Walking_A$/, height: 1.9, tint: 0xd07080 },
  mimic: { model: 'q/mimic.glb', height: 1.6 },
  imp: { model: 'q/demon_a.glb', clip: WALK, height: 1.3 },
  hellhound: { model: 'q/wolf_a.glb', clip: /^Gallop$/, height: 1.4, tint: 0xa04030 },
  gravedigger: { model: 'kk/Skeleton_Warrior.glb', clip: /^Walking_A$/, height: 1.9, tint: 0xd09090 },
  butcher: { model: 'q/orc.glb', clip: WALK, height: 1.9, tint: 0xe0a8a0 },
  bride: { model: 'q/witch.glb', clip: WALK, height: 1.9, tint: 0xf0f0ff },
  witch: { model: 'q/witch.glb', clip: WALK, height: 1.9, tint: 0xa0d090 },
  reaper: { model: 'kk/Skeleton_Mage.glb', clip: /^Walking_A$/, height: 1.9, tint: 0x504858 },
  crowned_reaper: { model: 'kk/Skeleton_Mage.glb', clip: /^Walking_A$/, height: 1.9, tint: 0x8a70c0 },
  devourer: { model: 'q/dragon_evolved.glb', clip: FLY, height: 1.6, tint: 0x8060a0, animRate: 0.6 },

  // ---- Ato II: tons de carvão, brasa e carne viva ----
  husk: { model: 'q/zombie_a.glb', clip: WALK, height: 1.8, tint: 0x6a4a3a },
  ash_spider: { model: 'q/spider.glb', clip: /^Spider_Walk$/, height: 0.95, tint: 0xd06040 },
  ember_wraith: { model: 'q/ghost.glb', clip: FLY, height: 1.9, center: true, tint: 0xffa060 },
  gargoyle: { model: 'q/bat.glb', clip: FLY, height: 1.2, center: true, tint: 0x8a8480 },
  magma_hound: { model: 'q/wolf_a.glb', clip: /^Gallop$/, height: 1.45, tint: 0xff7040 },
  cinder_eye: { model: 'q/alien.glb', clip: WALK, height: 1.8, tint: 0xffa050 },
  bone_golem: { model: 'q/yeti_a.glb', clip: WALK, height: 1.9, tint: 0xf0e0c0 },
  flayed: { model: 'q/orc.glb', clip: WALK, height: 1.85, tint: 0xff7a6a },
  horned_demon: { model: 'q/demon_a.glb', clip: WALK, height: 1.5, tint: 0xc04030 },
  pyre_priest: { model: 'kk/Skeleton_Mage.glb', clip: /^Walking_A$/, height: 1.9, tint: 0xff9a50 },
  ash_knight: { model: 'kk/Skeleton_Warrior.glb', clip: /^Walking_A$/, height: 1.9, tint: 0x806050 },
  flayed_lord: { model: 'q/orc.glb', clip: WALK, height: 1.9, tint: 0xff5040 },
  cinder_witch: { model: 'q/witch.glb', clip: WALK, height: 1.9, tint: 0xff8a50 },
  ash_mother: { model: 'q/witch.glb', clip: WALK, height: 1.9, tint: 0xd04020, animRate: 0.7 },
};

/** Variações de obstáculo por tipo (OB_* do terreno). `fit`: encaixe pela altura ou pelo raio. */
export interface PropArt { model: string; fit: 'height' | 'radius'; k?: number; tint?: number; yaw?: number }

export const OBSTACLE_ART: PropArt[][] = [
  // 0 rocha
  [{ model: 'q/rock.glb', fit: 'radius', k: 1.15, tint: 0x8a8a90 }, { model: 'dg/rubble_large.glb', fit: 'radius', k: 1.1, tint: 0x9a9aa0 }],
  // 1 árvore morta
  [{ model: 'hw/tree_dead_large.gltf', fit: 'height' }, { model: 'hw/tree_dead_medium.gltf', fit: 'height' }, { model: 'hw/tree_dead_large_decorated.gltf', fit: 'height' }, { model: 'hw/tree_dead_small.gltf', fit: 'height' }],
  // 2 pilar
  [{ model: 'hw/pillar.gltf', fit: 'height' }, { model: 'dg/pillar_decorated.glb', fit: 'height', tint: 0xb0b0b8 }],
  // 3 lápide
  [{ model: 'hw/gravestone.gltf', fit: 'height' }, { model: 'hw/grave_A.gltf', fit: 'height' }, { model: 'hw/grave_B.gltf', fit: 'height' }, { model: 'hw/gravemarker_A.gltf', fit: 'height' }, { model: 'hw/gravemarker_B.gltf', fit: 'height' }, { model: 'hw/grave_A_destroyed.gltf', fit: 'height' }],
  // 4 cripta
  [{ model: 'hw/crypt.gltf', fit: 'radius', k: 1.05 }],
  // 5 estátua/santuário
  [{ model: 'hw/shrine_candles.gltf', fit: 'height' }, { model: 'hw/arch.gltf', fit: 'height' }, { model: 'hw/shrine.gltf', fit: 'height' }],
  // 6 pilha de ossos
  [{ model: 'hw/post_skull.gltf', fit: 'height' }, { model: 'hw/coffin_decorated.gltf', fit: 'radius', k: 1.2 }, { model: 'hw/ribcage.gltf', fit: 'radius', k: 1.2 }],
];

/** Decoração sem colisão. */
export const DECOR_ART = {
  pumpkins: ['hw/pumpkin_orange_jackolantern.gltf', 'hw/pumpkin_yellow_jackolantern.gltf', 'hw/pumpkin_orange.gltf'],
  bones: ['hw/bone_A.gltf', 'hw/bone_B.gltf', 'hw/skull.gltf', 'hw/ribcage.gltf'],
  candles: ['hw/candle_triple.gltf', 'hw/skull_candle.gltf'],
  lanterns: ['hw/lantern_standing.gltf', 'hw/post_lantern.gltf'],
  fences: ['hw/fence.gltf', 'hw/fence_broken.gltf', 'hw/fence_pillar.gltf'],
  ruins: ['dg/barrel_large.glb', 'dg/sword_shield_broken.glb', 'dg/banner_patternA_red.glb', 'hw/bench_decorated.gltf', 'hw/coffin.gltf'],
};
