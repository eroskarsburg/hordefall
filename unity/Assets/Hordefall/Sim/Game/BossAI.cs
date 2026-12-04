// Port de src/game/bosses.ts — padrões de ataque telegrafados dos chefes e vilões.
using System;
using System.Collections.Generic;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using static Hordefall.Sim.Game.Caps;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    public sealed class BossState
    {
        public int Idx;
        /// <summary>miniboss · boss · villain</summary>
        public string Kind;
        public double AtkT;
        public int Pattern;
        public double Windup;
        public int Phase;
    }

    public static class BossAI
    {
        const double TAU = Math.PI * 2;
        const int P_SLAM = 0, P_NOVA = 1, P_CHARGE = 2, P_SUMMON = 3, P_BLINK = 4, P_SPIRAL = 5, P_SCATTER = 6;

        sealed class Kit
        {
            public int[] Patterns;
            public string[] Summon;
            public double Cooldown, ChargeSpeed;
        }

        static readonly Dictionary<string, Kit> Kits = new Dictionary<string, Kit>
        {
            ["gravedigger"] = new Kit { Patterns = new[] { P_SLAM, P_CHARGE, P_SUMMON, P_NOVA }, Summon = new[] { "skeleton", "ghoul" }, Cooldown = 3, ChargeSpeed = 24 },
            ["devourer"] = new Kit { Patterns = new[] { P_SLAM, P_NOVA, P_CHARGE, P_SUMMON, P_SPIRAL }, Summon = new[] { "ghoul", "skeleton", "shade" }, Cooldown = 2.4, ChargeSpeed = 30 },
            ["butcher"] = new Kit { Patterns = new[] { P_CHARGE, P_SLAM, P_CHARGE, P_NOVA }, Summon = new[] { "ghoul" }, Cooldown = 2.6, ChargeSpeed = 28 },
            ["bride"] = new Kit { Patterns = new[] { P_BLINK, P_NOVA, P_SUMMON, P_SPIRAL }, Summon = new[] { "wraith" }, Cooldown = 2.6, ChargeSpeed = 22 },
            ["witch"] = new Kit { Patterns = new[] { P_SCATTER, P_SUMMON, P_NOVA, P_SCATTER }, Summon = new[] { "rat", "spider" }, Cooldown = 2.8, ChargeSpeed = 20 },
            ["reaper"] = new Kit { Patterns = new[] { P_BLINK, P_SLAM, P_CHARGE, P_SPIRAL, P_SCATTER }, Summon = new[] { "shade" }, Cooldown = 2.2, ChargeSpeed = 32 },
            ["crowned_reaper"] = new Kit { Patterns = new[] { P_BLINK, P_SLAM, P_SPIRAL, P_SUMMON, P_CHARGE, P_NOVA, P_SCATTER }, Summon = new[] { "shade", "wraith", "ember_wraith" }, Cooldown = 2, ChargeSpeed = 34 },
            ["ash_knight"] = new Kit { Patterns = new[] { P_CHARGE, P_SLAM, P_SCATTER, P_CHARGE, P_SUMMON }, Summon = new[] { "husk", "magma_hound" }, Cooldown = 2.6, ChargeSpeed = 30 },
            ["flayed_lord"] = new Kit { Patterns = new[] { P_CHARGE, P_CHARGE, P_SLAM, P_NOVA }, Summon = new[] { "flayed" }, Cooldown = 2.4, ChargeSpeed = 30 },
            ["cinder_witch"] = new Kit { Patterns = new[] { P_SCATTER, P_SPIRAL, P_SUMMON, P_BLINK }, Summon = new[] { "ember_wraith", "ash_spider" }, Cooldown = 2.5, ChargeSpeed = 22 },
            ["ash_mother"] = new Kit { Patterns = new[] { P_SCATTER, P_SUMMON, P_SPIRAL, P_BLINK, P_SLAM, P_NOVA }, Summon = new[] { "husk", "ember_wraith", "horned_demon" }, Cooldown = 2.1, ChargeSpeed = 30 },
        };

        static Kit KitFor(string id) => Kits.TryGetValue(id, out var k) ? k : Kits["gravedigger"];
        static double Clamp(double v) => Math.Max(-Terrain.PlayHalf, Math.Min(Terrain.PlayHalf, v));

        public static void Update(World w, double dt)
        {
            var e = w.Enemies;
            var p = w.Player;
            for (int bi = 0; bi < w.Bosses.Count; bi++)
            {
                var b = w.Bosses[bi];
                int i = b.Idx;
                if (e.S.Alive[i] == 0) continue;
                var def = EnemiesData.Enemies[e.Type[i]];
                var kit = KitFor(def.Id);
                int glow = (int)def.Glow;
                double ratio = e.Hp[i] / e.MaxHp[i];
                int phase = ratio < 0.33 ? 2 : ratio < 0.66 ? 1 : 0;
                if (phase > b.Phase)
                {
                    b.Phase = phase;
                    w.Fx.Toast($"{def.Name} enfurece!", "boss");
                    w.Fx.Sfx("boss");
                    e.Speed[i] *= 1.12;
                    if (b.Kind == "boss" && w.Arena) w.WardBoss(i);
                }

                if (b.Windup > 0)
                {
                    b.Windup -= dt;
                    e.Flash[i] = M.Sin(b.Windup * 30) > 0 ? 0.05 : 0;
                    e.SlowT[i] = 0.1;
                    e.SlowAmt[i] = 0.9;
                    if (b.Windup <= 0)
                    {
                        double dx = p.X - e.X[i];
                        double dz = p.Z - e.Z[i];
                        double l = M.Hypot(dx, dz);
                        if (l == 0 || double.IsNaN(l)) l = 1;
                        double sp = kit.ChargeSpeed;
                        e.Dvx[i] = (dx / l) * sp;
                        e.Dvz[i] = (dz / l) * sp;
                        e.DashT[i] = Math.Min(1.1, l / sp + 0.25);
                        e.SlowAmt[i] = 0;
                    }
                    continue;
                }

                double dist = M.Hypot(p.X - e.X[i], p.Z - e.Z[i]);
                if (dist > 60) continue;

                b.AtkT -= dt * (1 + phase * 0.4);
                if (b.AtkT > 0) continue;
                b.AtkT = kit.Cooldown;
                int pat = kit.Patterns[b.Pattern++ % kit.Patterns.Length];
                double dmg = e.Dmg[i];

                switch (pat)
                {
                    case P_SLAM:
                    {
                        int n = 1 + phase * 3;
                        double r = def.Id == "reaper" ? 6 : 4.5;
                        for (int k = 0; k < n; k++)
                        {
                            double a = ((double)k / Math.Max(1, n - 1)) * TAU;
                            double d = k == 0 ? 0 : 6;
                            Combat.SpawnArea(w, AR_TELEGRAPH, p.X + M.Sin(a) * d + p.Vx * 0.4, p.Z + M.Cos(a) * d + p.Vz * 0.4, r, 0.2, 1.1, dmg * 1.2, -1, glow, art: (int)VfxData.Vfx.BossSlam);
                        }
                        w.Fx.Sfx("warn");
                        break;
                    }
                    case P_NOVA:
                    {
                        int n = 14 + phase * 8;
                        double off = w.Rng.Range(0, TAU);
                        for (int k = 0; k < n; k++)
                        {
                            double a = off + ((double)k / n) * TAU;
                            Combat.SpawnEnemyShot(w, e.X[i], e.Y[i] + 1.5, e.Z[i], M.Sin(a), M.Cos(a), 11 + phase * 2, dmg * 0.6, glow, (int)VfxData.Vfx.BossShot);
                        }
                        w.Fx.Sfx("shoot");
                        break;
                    }
                    case P_CHARGE:
                        b.Windup = 0.7;
                        w.Fx.Sfx("growl");
                        break;
                    case P_SUMMON:
                    {
                        int n = 6 + phase * 4;
                        for (int k = 0; k < n; k++)
                        {
                            double a = ((double)k / n) * TAU;
                            string id = kit.Summon[k % kit.Summon.Length];
                            Combat.SpawnEnemy(w, EnemiesData.EnemyIndex[id], e.X[i] + M.Sin(a) * 5, e.Z[i] + M.Cos(a) * 5);
                        }
                        w.Fx.Burst(e.X[i], e.Y[i] + 2, e.Z[i], glow, 30, 8);
                        w.Fx.Sfx("bell");
                        break;
                    }
                    case P_BLINK:
                    {
                        w.Fx.Burst(e.X[i], e.Y[i] + 2, e.Z[i], glow, 24, 7);
                        double a = M.Atan2(-p.Vx, -p.Vz) + w.Rng.Range(-0.6, 0.6);
                        double nx = Clamp(p.X + M.Sin(a) * 7);
                        double nz = Clamp(p.Z + M.Cos(a) * 7);
                        e.X[i] = nx; e.Px[i] = nx;
                        e.Z[i] = nz; e.Pz[i] = nz;
                        double ny = w.Terrain.Height(nx, nz);
                        e.Y[i] = ny; e.Py[i] = ny;
                        w.Fx.Burst(nx, e.Y[i] + 2, nz, glow, 24, 7);
                        w.Fx.Sfx("blink");
                        b.AtkT = 0.9;
                        break;
                    }
                    case P_SPIRAL:
                    {
                        int n = 10 + phase * 4;
                        double off = w.Rng.Range(0, TAU);
                        for (int ring = 0; ring < 3; ring++)
                        {
                            for (int k = 0; k < n; k++)
                            {
                                double a = off + ((double)k / n) * TAU + ring * 0.2;
                                Combat.SpawnEnemyShot(w, e.X[i], e.Y[i] + 1.5, e.Z[i], M.Sin(a), M.Cos(a), 6 + ring * 3, dmg * 0.5, glow, (int)VfxData.Vfx.BossShot);
                            }
                        }
                        w.Fx.Sfx("shoot");
                        break;
                    }
                    case P_SCATTER:
                    {
                        int n = 6 + phase * 3;
                        for (int k = 0; k < n; k++)
                        {
                            double a = w.Rng.Range(0, TAU);
                            double d = k == 0 ? 0 : w.Rng.Range(3, 11);
                            Combat.SpawnArea(w, AR_TELEGRAPH, p.X + M.Sin(a) * d, p.Z + M.Cos(a) * d, 3.2, 0.2, 1.0 + k * 0.08, dmg, -1, glow, art: (int)VfxData.Vfx.BossSlam);
                        }
                        w.Fx.Sfx("warn");
                        break;
                    }
                }
            }
        }
    }
}
