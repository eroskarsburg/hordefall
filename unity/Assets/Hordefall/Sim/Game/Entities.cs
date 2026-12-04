// Port de src/game/entities.ts — projéteis, áreas e coletáveis.
using System;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using static Hordefall.Sim.Game.Caps;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    public static class Entities
    {
        static double Or(double v, double alt) => v == 0 || double.IsNaN(v) ? alt : v;

        public static void UpdateProjectiles(World w, double dt)
        {
            var pr = w.Proj;
            var e = w.Enemies;
            var pl = w.Player;
            var t = w.Terrain;
            var pbuf = w.Pbuf;

            for (int i = 0; i < pr.S.Count; i++)
            {
                if (pr.S.Alive[i] == 0) continue;
                pr.Px[i] = pr.X[i];
                pr.Py[i] = pr.Y[i];
                pr.Pz[i] = pr.Z[i];
                pr.Life[i] -= dt;
                pr.T[i] += dt;
                if (pr.Life[i] <= 0)
                {
                    pr.S.Release(i);
                    continue;
                }

                int kind = pr.Kind[i];
                if (kind == PK_HOMING)
                {
                    int tg = pr.Target[i];
                    if (tg >= 0 && e.S.Alive[tg] != 0)
                    {
                        double dx = e.X[tg] - pr.X[i];
                        double dz = e.Z[tg] - pr.Z[i];
                        double l = Or(M.Hypot(dx, dz), 1);
                        dx = (dx / l) * pr.Speed[i];
                        dz = (dz / l) * pr.Speed[i];
                        double k = Math.Min(1, 9 * dt);
                        pr.Vx[i] += (dx - pr.Vx[i]) * k;
                        pr.Vz[i] += (dz - pr.Vz[i]) * k;
                    }
                    else pr.Target[i] = -1;
                }
                else if (kind == PK_BOOMERANG)
                {
                    if (pr.T[i] > pr.Aux[i])
                    {
                        double dx = pl.X - pr.X[i];
                        double dz = pl.Z - pr.Z[i];
                        double l = Or(M.Hypot(dx, dz), 1);
                        if (l < 1.3)
                        {
                            pr.S.Release(i);
                            continue;
                        }
                        double sp = pr.Speed[i] * 1.25;
                        dx = (dx / l) * sp;
                        dz = (dz / l) * sp;
                        double k = Math.Min(1, 6 * dt);
                        pr.Vx[i] += (dx - pr.Vx[i]) * k;
                        pr.Vz[i] += (dz - pr.Vz[i]) * k;
                    }
                }

                pr.X[i] += pr.Vx[i] * dt;
                pr.Z[i] += pr.Vz[i] * dt;
                if (Math.Abs(pr.X[i]) > Terrain.PlayHalf + 6 || Math.Abs(pr.Z[i]) > Terrain.PlayHalf + 6)
                {
                    pr.S.Release(i);
                    continue;
                }
                double gh = t.Height(pr.X[i], pr.Z[i]);
                double targetY = gh + (pr.Owner[i] == 0 ? 1.1 : 1);
                pr.Y[i] += (targetY - pr.Y[i]) * Math.Min(1, 10 * dt);

                if (pr.Owner[i] == 1)
                {
                    double dx = pl.X - pr.X[i];
                    double dz = pl.Z - pr.Z[i];
                    double rr = pr.Radius[i] + Player.Radius;
                    if (dx * dx + dz * dz < rr * rr && Math.Abs(pl.Y + 1 - pr.Y[i]) < 1.8)
                    {
                        Combat.DamagePlayer(w, pr.Dmg[i], "projétil inimigo");
                        pr.S.Release(i);
                    }
                    continue;
                }

                double rad = pr.Radius[i];
                int n = w.Hash.Query(pr.X[i], pr.Z[i], rad + 3.4, pbuf);
                for (int k = 0; k < n; k++)
                {
                    int j = pbuf[k];
                    if (e.S.Alive[j] == 0 || j == pr.Last0[i] || j == pr.Last1[i]) continue;
                    double dx = e.X[j] - pr.X[i];
                    double dz = e.Z[j] - pr.Z[i];
                    double rr = rad + e.Radius[j];
                    if (dx * dx + dz * dz > rr * rr) continue;
                    if (Math.Abs(e.Y[j] + 0.6 - pr.Y[i]) > 1.6 + e.Radius[j]) continue;
                    if (kind == PK_BOOMERANG)
                    {
                        if (!Combat.HitReady(w, j, pr.Slot[i], 0.35)) continue;
                    }
                    else
                    {
                        pr.Last1[i] = pr.Last0[i];
                        pr.Last0[i] = j;
                    }
                    Combat.HitEnemy(w, j, pr.Dmg[i], pr.Slot[i], pr.Kb[i], pr.X[i] - pr.Vx[i], pr.Z[i] - pr.Vz[i], pr.Crit[i]);
                    if (kind != PK_BOOMERANG)
                    {
                        pr.Pierce[i] = pr.Pierce[i] - 1;
                        if (pr.Pierce[i] < 0)
                        {
                            pr.S.Release(i);
                            break;
                        }
                        if (kind == PK_HOMING) pr.Target[i] = w.NearestExcludingOne(pr.X[i], pr.Z[i], 14, j);
                    }
                }
            }
        }

        public static void UpdateAreas(World w, double dt)
        {
            var a = w.Areas;
            var e = w.Enemies;
            var pl = w.Player;
            for (int i = 0; i < a.S.Count; i++)
            {
                if (a.S.Alive[i] == 0) continue;
                int kind = a.Kind[i];
                if (a.Delay[i] > 0)
                {
                    a.Delay[i] -= dt;
                    if (a.Delay[i] > 0) continue;
                    if (kind == AR_STRIKE || kind == AR_TELEGRAPH) w.Fx.AreaFired(kind, a.Art[i], a.Slot[i], a.X[i], a.Y[i], a.Z[i], a.R[i], a.Color[i]);
                    if (kind == AR_STRIKE)
                    {
                        Weapons.Detonate(w, a.X[i], a.Z[i], a.R[i], a.Dmg[i], a.Slot[i], a.Crit[i], a.Kb[i], a.Color[i]);
                        a.S.Release(i);
                        continue;
                    }
                    if (kind == AR_TELEGRAPH)
                    {
                        if (a.Dmg[i] > 0)
                        {
                            double dx = pl.X - a.X[i];
                            double dz = pl.Z - a.Z[i];
                            double rr = a.R[i] + Player.Radius * 0.5;
                            int src = a.Src[i];
                            if (dx * dx + dz * dz < rr * rr)
                                Combat.DamagePlayer(w, a.Dmg[i], src < AreaSourceNames.Length ? AreaSourceNames[src] : "golpe de vilão", src == 0);
                            if (a.HurtsEnemies[i] != 0) Combat.BlastAround(w, a.X[i], a.Z[i], a.R[i], a.Dmg[i] * 3, 4, -1, 0, a.Color[i]);
                            else w.Fx.Burst(a.X[i], a.Y[i] + 0.3, a.Z[i], a.Color[i], 16, 9);
                            w.Fx.Sfx("explode");
                            w.Fx.Shake(0.35);
                        }
                        a.S.Release(i);
                        continue;
                    }
                }

                a.Life[i] -= dt;
                if (a.Life[i] <= 0)
                {
                    a.S.Release(i);
                    continue;
                }

                if (kind == AR_POOL)
                {
                    a.TickT[i] -= dt;
                    if (a.TickT[i] > 0) continue;
                    a.TickT[i] = 0.4;
                    int n = w.QueryEnemies(a.X[i], a.Z[i], a.R[i] + 3.5);
                    var buf = w.Qbuf;
                    for (int k = 0; k < n; k++)
                    {
                        int j = buf[k];
                        if (e.S.Alive[j] == 0) continue;
                        if (EnemiesData.Enemies[e.Type[j]].Behavior == "flyer") continue;
                        double dx = e.X[j] - a.X[i];
                        double dz = e.Z[j] - a.Z[i];
                        double rr = a.R[i] + e.Radius[j];
                        if (dx * dx + dz * dz > rr * rr) continue;
                        Combat.HitEnemy(w, j, a.Dmg[i], a.Slot[i], 0, a.X[i], a.Z[i], a.Crit[i], 0, a.Slow[i]);
                    }
                }
                else if (kind == AR_MINE)
                {
                    int n = w.QueryEnemies(a.X[i], a.Z[i], 1.6 + 3.5);
                    var buf = w.Qbuf;
                    for (int k = 0; k < n; k++)
                    {
                        int j = buf[k];
                        if (e.S.Alive[j] == 0) continue;
                        double dx = e.X[j] - a.X[i];
                        double dz = e.Z[j] - a.Z[i];
                        double rr = 1.6 + e.Radius[j];
                        if (dx * dx + dz * dz > rr * rr) continue;
                        Weapons.Detonate(w, a.X[i], a.Z[i], a.R[i], a.Dmg[i], a.Slot[i], a.Crit[i], a.Kb[i], a.Color[i]);
                        a.S.Release(i);
                        break;
                    }
                }
            }
        }

        public static void UpdatePickups(World w, double dt)
        {
            var g = w.Pickups;
            var p = w.Player;
            double magnet = p.Stats.Get(StatId.Magnet);
            double m2 = magnet * magnet;
            double xpGain = p.Stats.Get(StatId.XpGain);
            for (int i = 0; i < g.S.Count; i++)
            {
                if (g.S.Alive[i] == 0) continue;
                g.Px[i] = g.X[i];
                g.Py[i] = g.Y[i];
                g.Pz[i] = g.Z[i];
                g.Age[i] += dt;
                double dx = p.X - g.X[i];
                double dz = p.Z - g.Z[i];
                double dy = p.Y + 0.8 - g.Y[i];
                double d2 = dx * dx + dz * dz;
                if (g.Attract[i] == 0 && d2 < m2) g.Attract[i] = 1;
                if (g.Attract[i] == 0) continue;
                double d = Or(Math.Sqrt(d2 + dy * dy), 0.001);
                if (d < 1.1)
                {
                    Collect(w, i, xpGain);
                    continue;
                }
                g.Vel[i] = Math.Min(70, g.Vel[i] + 55 * dt);
                double step = Math.Min(d, (g.Vel[i] + 4) * dt);
                g.X[i] += (dx / d) * step;
                g.Z[i] += (dz / d) * step;
                g.Y[i] += (dy / d) * step;
            }

            w.MergeT -= dt;
            if (w.MergeT <= 0)
            {
                w.MergeT = 1.5;
                if (g.S.AliveCount > 450) MergeFarGems(w);
            }
        }

        static void Collect(World w, int i, double xpGain)
        {
            var g = w.Pickups;
            var p = w.Player;
            double v = g.Value[i];
            switch (g.Type[i])
            {
                case PU_XP:
                    w.AddXp(v * xpGain);
                    w.GemCombo = Math.Min(w.GemCombo + 1, 24);
                    w.GemComboT = 0.6;
                    w.Fx.Sfx("gem", w.GemCombo);
                    break;
                case PU_GOLD:
                    p.Gold += v;
                    w.MaxGold = Math.Max(w.MaxGold, p.Gold);
                    w.Fx.Sfx("gold");
                    break;
                case PU_HEART:
                    p.Hp = Math.Min(p.Stats.Get(StatId.MaxHp), p.Hp + p.Stats.Get(StatId.MaxHp) * 0.2);
                    w.Fx.Sfx("heal");
                    break;
                case PU_MAGNET:
                    for (int k = 0; k < g.S.Count; k++) if (g.S.Alive[k] != 0 && g.Type[k] == PU_XP) g.Attract[k] = 1;
                    w.Fx.Toast("Ímã! Toda a XP vem até você.", "good");
                    w.Fx.Sfx("levelup");
                    break;
            }
            g.S.Release(i);
        }

        static void MergeFarGems(World w)
        {
            var g = w.Pickups;
            var p = w.Player;
            double total = 0, fx = 0, fz = 0;
            int merged = 0;
            for (int i = 0; i < g.S.Count; i++)
            {
                if (g.S.Alive[i] == 0 || g.Type[i] != PU_XP || g.Attract[i] != 0) continue;
                double dx = g.X[i] - p.X;
                double dz = g.Z[i] - p.Z;
                if (dx * dx + dz * dz < 45 * 45) continue;
                if (merged == 0)
                {
                    fx = g.X[i];
                    fz = g.Z[i];
                }
                total += g.Value[i];
                merged++;
                g.S.Release(i);
            }
            if (merged > 0) Combat.SpawnPickup(w, PU_XP, fx, fz, total);
        }
    }
}
