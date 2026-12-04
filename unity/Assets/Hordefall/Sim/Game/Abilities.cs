// Port de src/game/abilities.ts — habilidade ativa de cada herói e a relíquia Adaga de Prata.
using System;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using static Hordefall.Sim.Game.Caps;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    public static class Abilities
    {
        /// <summary>Slot de cooldown de acerto reservado para a relíquia/habilidades (as armas usam 0..5).</summary>
        public const int ABILITY_SLOT = 7;

        /// <summary>Habilidade ativa do herói. Retorna true se foi usada.</summary>
        public static bool UseAbility(World w)
        {
            var p = w.Player;
            if (w.AbilityCd > 0 || w.State != WorldState.Playing) return false;
            var ab = p.Char.Ability;
            double D = p.Stats.Get(StatId.Damage);
            w.AbilityCd = ab.Cooldown * Items.AbilityCdMult(w);
            w.AbilityCdMax = w.AbilityCd;
            w.AbilityFlash = 0.6;
            w.Fx.Sfx("ability");
            switch (ab.Id)
            {
                case "void_rune":
                    Combat.BlastAround(w, p.X, p.Z, 9, 45 * D, 14, -1, 0, 0x7c4dff);
                    w.Fx.Spell("void_rune", p.X, p.Y, p.Z, 9, 0x7c4dff);
                    w.Fx.Burst(p.X, p.Y + 1, p.Z, 0xb388ff, 50, 12);
                    w.Fx.Shake(0.7);
                    break;
                case "funeral_pyre":
                {
                    double R = 13 * p.Stats.Get(StatId.Area);
                    int n = w.QueryEnemies(p.X, p.Z, R + 3.5);
                    var e = w.Enemies;
                    for (int k = 0; k < n; k++)
                    {
                        int i = w.Qbuf[k];
                        if (e.S.Alive[i] == 0 || M.Hypot(e.X[i] - p.X, e.Z[i] - p.Z) > R + e.Radius[i]) continue;
                        Combat.HitEnemy(w, i, 20 * D, ABILITY_SLOT, 4, p.X, p.Z, 0, 18 * D);
                    }
                    Combat.SpawnArea(w, AR_BLAST, p.X, p.Z, R, 0.5, 0, 0, -1, 0xff6d00);
                    w.Fx.Spell("funeral_pyre", p.X, p.Y, p.Z, R, 0xff6d00);
                    w.Fx.Burst(p.X, p.Y + 1, p.Z, 0xff9100, 60, 14);
                    w.Fx.Shake(0.6);
                    break;
                }
                case "iron_wall":
                    p.Iframes = Math.Max(p.Iframes, 3);
                    w.WallT = 3;
                    Combat.BlastAround(w, p.X, p.Z, 7, 20 * D, 25, -1, 0, 0xffcc80);
                    w.Fx.Spell("iron_wall", p.X, p.Y, p.Z, 7, 0xffcc80);
                    w.Fx.Shake(0.8);
                    break;
                case "shadow_step":
                {
                    double dx = p.Vx;
                    double dz = p.Vz;
                    if (M.Hypot(dx, dz) < 0.5)
                    {
                        dx = M.Sin(p.Facing);
                        dz = M.Cos(p.Facing);
                    }
                    double l = M.Hypot(dx, dz);
                    if (l == 0 || double.IsNaN(l)) l = 1;
                    Combat.BlastAround(w, p.X, p.Z, 5, 35 * D, 8, -1, 0, 0x26c6da);
                    w.Fx.Spell("shadow_step", p.X, p.Y, p.Z, 5, 0x26c6da);
                    double nx = Math.Max(-Terrain.PlayHalf, Math.Min(Terrain.PlayHalf, p.X + (dx / l) * 12));
                    double nz = Math.Max(-Terrain.PlayHalf, Math.Min(Terrain.PlayHalf, p.Z + (dz / l) * 12));
                    w.Terrain.PushOut(nx, nz, 0.6, out double tx, out double tz);
                    p.X = p.Px = tx;
                    p.Z = p.Pz = tz;
                    p.Y = p.Py = w.Terrain.Height(tx, tz);
                    p.Iframes = Math.Max(p.Iframes, 0.8);
                    w.Fx.Spell("shadow_step_end", p.X, p.Y, p.Z, 5, 0x26c6da);
                    break;
                }
                case "consecrate":
                {
                    double max = p.Stats.Get(StatId.MaxHp);
                    p.Hp = Math.Min(max, p.Hp + max * 0.3);
                    Combat.SpawnArea(w, AR_POOL, p.X, p.Z, 8 * p.Stats.Get(StatId.Area), 6, 0, 14 * D, -1, 0xffe082, slow: 0.4, art: (int)VfxData.Vfx.Holy);
                    w.Fx.Spell("consecrate", p.X, p.Y, p.Z, 8 * p.Stats.Get(StatId.Area), 0xffe082);
                    w.Fx.Sfx("heal");
                    break;
                }
                case "soul_harvest":
                {
                    var g = w.Pickups;
                    for (int k = 0; k < g.S.Count; k++) if (g.S.Alive[k] != 0 && g.Type[k] == PU_XP) g.Attract[k] = 1;
                    double R = 10;
                    int n = w.QueryEnemies(p.X, p.Z, R + 3.5);
                    var e = w.Enemies;
                    double healed = 0;
                    double max = p.Stats.Get(StatId.MaxHp);
                    for (int k = 0; k < n; k++)
                    {
                        int i = w.Qbuf[k];
                        if (e.S.Alive[i] == 0 || M.Hypot(e.X[i] - p.X, e.Z[i] - p.Z) > R + e.Radius[i]) continue;
                        w.Fx.Lightning(e.X[i], e.Y[i] + 1, e.Z[i], p.X, p.Y + 1.2, p.Z, 0x9575cd);
                        Combat.HitEnemy(w, i, 30 * D, ABILITY_SLOT, 0, p.X, p.Z);
                        healed += 1.5;
                    }
                    p.Hp = Math.Min(max, p.Hp + Math.Min(healed, max * 0.25));
                    w.Fx.Spell("soul_harvest", p.X, p.Y, p.Z, R, 0x9575cd);
                    break;
                }
                case "thorn_waltz":
                {
                    for (int ring = 0; ring < 2; ring++)
                    {
                        for (int k = 0; k < 16; k++)
                        {
                            double a = ((k + ring * 0.5) / 16) * Math.PI * 2 + p.Facing;
                            int pi = Combat.SpawnProj(w, 0, PK_STRAIGHT, p.X, p.Y + 1.1, p.Z, M.Sin(a), M.Cos(a), 20 - ring * 6, 22 * D, 1.1, 0.5, 3, ABILITY_SLOT, 0xff4fa3, 0, 0.1, 3);
                            if (pi >= 0) w.Proj.Art[pi] = (int)VfxData.Vfx.Thorn;
                        }
                    }
                    p.Iframes = Math.Max(p.Iframes, 0.6);
                    w.Fx.Spell("thorn_waltz", p.X, p.Y, p.Z, 8, 0xff4fa3);
                    w.Fx.Shake(0.4);
                    break;
                }
            }
            return true;
        }

        /// <summary>Relíquia da Lys: o dash corta quem estiver no caminho.</summary>
        public static void SilverDagger(World w)
        {
            var p = w.Player;
            var e = w.Enemies;
            int n = w.QueryEnemies(p.X, p.Z, 1.8 + 3.5);
            double D = p.Stats.Get(StatId.Damage);
            for (int k = 0; k < n; k++)
            {
                int i = w.Qbuf[k];
                if (e.S.Alive[i] == 0 || M.Hypot(e.X[i] - p.X, e.Z[i] - p.Z) > 1.8 + e.Radius[i]) continue;
                if (!Combat.HitReady(w, i, ABILITY_SLOT, 0.4)) continue;
                Combat.HitEnemy(w, i, 18 * D, ABILITY_SLOT, 3, p.X, p.Z, 0.15);
                w.Fx.Spell("silver_dagger", e.X[i], e.Y[i], e.Z[i], 1, 0xe0e0e0);
            }
        }
    }
}
