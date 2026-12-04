// Port de src/game/enemies.ts — comportamento dos inimigos (perseguir, atirar, investir, teleportar, explodir, voar, invocar).
using System;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using static Hordefall.Sim.Game.Caps;
using B = Hordefall.Sim.Content.BalanceData;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    public static class EnemyAI
    {
        const double FLY_HEIGHT = 2.4;

        static double Clamp(double v) => v < -Terrain.PlayHalf ? -Terrain.PlayHalf : v > Terrain.PlayHalf ? Terrain.PlayHalf : v;

        public static void Update(World w, double dt)
        {
            var e = w.Enemies;
            var p = w.Player;
            var t = w.Terrain;
            var sepBuf = w.SepBuf;
            double kbDecay = M.Exp(-7 * dt);
            double globalSpeed = (w.BloodMoon > 0 ? 1.2 : 1) * Items.EnemySpeedMult(w) * (w.StillT >= B.Stillness.GraceSec ? B.Stillness.FrenzySpeed : 1);

            for (int i = 0; i < e.S.Count; i++)
            {
                if (e.S.Alive[i] == 0) continue;
                var def = EnemiesData.Enemies[e.Type[i]];
                e.Px[i] = e.X[i];
                e.Py[i] = e.Y[i];
                e.Pz[i] = e.Z[i];
                e.Flash[i] -= dt;
                e.AtkT[i] -= dt;
                e.StateT[i] -= dt;
                if (e.BuffT[i] > 0) e.BuffT[i] -= dt;
                if (e.Affix[i] != 0)
                {
                    Scaling.UpdateAffixes(w, i, dt);
                    if (e.S.Alive[i] == 0) continue;
                }
                if (e.SlowT[i] > 0)
                {
                    e.SlowT[i] -= dt;
                    if (e.SlowT[i] <= 0) e.SlowAmt[i] = 0;
                }

                if (e.BurnT[i] > 0)
                {
                    e.BurnT[i] -= dt;
                    e.BurnTick[i] -= dt;
                    if (e.BurnTick[i] <= 0)
                    {
                        e.BurnTick[i] = 0.5;
                        Combat.HitEnemy(w, i, e.BurnDps[i] * 0.5, e.BurnSlot[i], 0, e.X[i], e.Z[i], 0, 0, 0, false);
                        if (e.S.Alive[i] == 0) continue;
                    }
                    if (e.BurnT[i] <= 0) e.BurnDps[i] = 0;
                }

                double dx = p.X - e.X[i];
                double dz = p.Z - e.Z[i];
                double dist = M.Hypot(dx, dz);
                if (dist == 0 || double.IsNaN(dist)) dist = 0.001;
                dx /= dist;
                dz /= dist;

                if (dist > B.Spawn.LeashDist && !EnemiesData.IsBossLike(def))
                {
                    double a0 = M.Atan2(p.Vx, p.Vz) + w.Rng.Range(-0.8, 0.8);
                    double d0 = w.Rng.Range(36, 44);
                    double cx = Clamp(p.X + M.Sin(a0) * d0);
                    e.X[i] = cx; e.Px[i] = cx;
                    double cz = Clamp(p.Z + M.Cos(a0) * d0);
                    e.Z[i] = cz; e.Pz[i] = cz;
                    continue;
                }

                double mvx = dx;
                double mvz = dz;
                double speedMul = 1;

                switch (def.Behavior)
                {
                    case "ranged":
                    {
                        if (dist < 11)
                        {
                            mvx = -dx;
                            mvz = -dz;
                        }
                        else if (dist < 18)
                        {
                            mvx = -dz * (e.Phase[i] > Math.PI ? 1 : -1);
                            mvz = dx * (e.Phase[i] > Math.PI ? 1 : -1);
                            speedMul = 0.6;
                        }
                        if (e.StateT[i] <= 0 && dist < 22)
                        {
                            e.StateT[i] = e.Elite[i] != 0 ? 1.6 : 3.4;
                            int shots = e.Elite[i] != 0 ? 5 : 1;
                            for (int k = 0; k < shots; k++)
                            {
                                double a = M.Atan2(dx, dz) + (k - (shots - 1) / 2.0) * 0.22;
                                Combat.SpawnEnemyShot(w, e.X[i], e.Y[i] + 1, e.Z[i], M.Sin(a), M.Cos(a), 10, e.Dmg[i] * 0.6, (int)def.Glow);
                            }
                        }
                        break;
                    }
                    case "charger":
                    {
                        if (e.State[i] == 0 && e.StateT[i] <= 0 && dist < 16 && dist > 3)
                        {
                            e.State[i] = 1;
                            e.StateT[i] = e.Elite[i] != 0 ? 0.45 : 0.65;
                            w.Fx.Sfx("growl");
                        }
                        if (e.State[i] == 1)
                        {
                            speedMul = 0;
                            e.Flash[i] = M.Sin(e.StateT[i] * 40) > 0 ? 0.04 : 0;
                            if (e.StateT[i] <= 0)
                            {
                                double sp = e.Speed[i] * 3.4;
                                e.Dvx[i] = dx * sp;
                                e.Dvz[i] = dz * sp;
                                e.DashT[i] = 0.5;
                                e.State[i] = 0;
                                e.StateT[i] = w.Rng.Range(3.2, 4.8);
                            }
                        }
                        break;
                    }
                    case "blinker":
                    {
                        if (e.StateT[i] <= 0 && dist > 7 && dist < 45)
                        {
                            e.StateT[i] = e.Elite[i] != 0 ? 2.5 : w.Rng.Range(4, 6);
                            w.Fx.Burst(e.X[i], e.Y[i] + 1, e.Z[i], (int)def.Glow, 10, 5);
                            double a = w.Rng.Range(0, Math.PI * 2);
                            w.Terrain.PushOut(Clamp(p.X + M.Sin(a) * 4.5), Clamp(p.Z + M.Cos(a) * 4.5), e.Radius[i], out double tx, out double tz);
                            e.X[i] = tx; e.Px[i] = tx;
                            e.Z[i] = tz; e.Pz[i] = tz;
                            double ty = t.Height(tx, tz);
                            e.Y[i] = ty; e.Py[i] = ty;
                            e.AtkT[i] = 0.35;
                            w.Fx.Burst(tx, e.Y[i] + 1, tz, (int)def.Glow, 14, 6);
                            w.Fx.Sfx("blink");
                            goto nextEnemy;
                        }
                        break;
                    }
                    case "bomber":
                    {
                        if (e.State[i] == 0 && dist < 3.4)
                        {
                            e.State[i] = 1;
                            e.StateT[i] = 0.85;
                            Combat.SpawnArea(w, AR_TELEGRAPH, e.X[i], e.Z[i], 3.6, 0.2, 0.85, 0, -1, 0xff5722, art: (int)VfxData.Vfx.Slam);
                            w.Fx.Sfx("warn");
                        }
                        if (e.State[i] == 1)
                        {
                            speedMul = 0;
                            e.Flash[i] = M.Sin(e.StateT[i] * 40) > 0 ? 0.05 : 0;
                            if (e.StateT[i] <= 0)
                            {
                                ExplodeBomber(w, i);
                                goto nextEnemy;
                            }
                        }
                        break;
                    }
                    case "flyer":
                    {
                        double s = M.Sin(w.Time * 3 + e.Phase[i]);
                        mvx = dx + -dz * s * 0.6;
                        mvz = dz + dx * s * 0.6;
                        break;
                    }
                    case "summoner":
                    {
                        if (dist < 15)
                        {
                            mvx = -dx;
                            mvz = -dz;
                            speedMul = 0.8;
                        }
                        else if (dist < 22) speedMul = 0;
                        if (e.StateT[i] <= 0)
                        {
                            e.StateT[i] = e.Elite[i] != 0 ? 3 : 6;
                            int count = e.Elite[i] != 0 ? 6 : 3;
                            int sid = EnemiesData.EnemyIndex[def.Summons ?? "ghoul"];
                            for (int k = 0; k < count; k++)
                            {
                                double a = w.Rng.Range(0, Math.PI * 2);
                                Combat.SpawnEnemy(w, sid, e.X[i] + M.Sin(a) * 2, e.Z[i] + M.Cos(a) * 2);
                            }
                            w.Fx.Burst(e.X[i], e.Y[i] + 1.5, e.Z[i], (int)def.Color, 10, 5);
                        }
                        break;
                    }
                }

                double vx, vz;
                if (e.DashT[i] > 0)
                {
                    e.DashT[i] -= dt;
                    vx = e.Dvx[i];
                    vz = e.Dvz[i];
                }
                else
                {
                    double ml = M.Hypot(mvx, mvz);
                    if (ml == 0 || double.IsNaN(ml)) ml = 1;
                    double sp = e.Speed[i] * speedMul * (1 - e.SlowAmt[i]) * globalSpeed * (e.BuffT[i] > 0 ? B.Affixes.Aura.Speed : 1);
                    vx = (mvx / ml) * sp;
                    vz = (mvz / ml) * sp;
                }

                double r = e.Radius[i];
                int n = w.Hash.Query(e.X[i], e.Z[i], r * 2 + 0.6, sepBuf);
                double sx = 0, sz = 0;
                for (int k = 0; k < n; k++)
                {
                    int j = sepBuf[k];
                    if (j == i || e.S.Alive[j] == 0) continue;
                    double ox = e.X[i] - e.X[j];
                    double oz = e.Z[i] - e.Z[j];
                    double min = r + e.Radius[j];
                    double d2 = ox * ox + oz * oz;
                    if (d2 >= min * min || d2 < 1e-6) continue;
                    double d = Math.Sqrt(d2);
                    double push = (min - d) / min;
                    sx += (ox / d) * push;
                    sz += (oz / d) * push;
                }
                vx += sx * 6 + e.Kbx[i];
                vz += sz * 6 + e.Kbz[i];
                e.Kbx[i] *= kbDecay;
                e.Kbz[i] *= kbDecay;

                double nx = e.X[i] + vx * dt;
                double nz = e.Z[i] + vz * dt;
                if (def.Behavior != "flyer")
                {
                    double sl = M.Hypot(nx - e.X[i], nz - e.Z[i]);
                    if (sl > 1e-5 && (t.Height(nx, nz) - t.Height(e.X[i], e.Z[i])) / sl > 1.0)
                    {
                        nx = e.X[i] + (nx - e.X[i]) * B.Player.EnemyClimb;
                        nz = e.Z[i] + (nz - e.Z[i]) * B.Player.EnemyClimb;
                    }
                }
                if (def.Behavior != "flyer" && t.PushOut(nx, nz, r, out double px, out double pz))
                {
                    nx = px;
                    nz = pz;
                }
                e.X[i] = Clamp(nx);
                e.Z[i] = Clamp(nz);
                double gh = t.Height(e.X[i], e.Z[i]);
                e.Y[i] = def.Behavior == "flyer" ? gh + FLY_HEIGHT + M.Sin(w.Time * 2 + e.Phase[i]) * 0.4 : gh;
                if (vx * vx + vz * vz > 0.05) e.Facing[i] = M.Atan2(vx, vz);

                if (e.AtkT[i] <= 0)
                {
                    double pdx = p.X - e.X[i];
                    double pdz = p.Z - e.Z[i];
                    double rr = r + Player.Radius;
                    if (pdx * pdx + pdz * pdz < rr * rr && Math.Abs(p.Y - e.Y[i]) < 2 + r)
                    {
                        e.AtkT[i] = 1;
                        if (def.Behavior == "bomber")
                        {
                            ExplodeBomber(w, i);
                            goto nextEnemy;
                        }
                        Combat.DamagePlayer(w, e.Dmg[i], def.Name, e.Elite[i] >= 1 || EnemiesData.IsBossLike(def));
                    }
                }
            nextEnemy:;
            }
        }

        static void ExplodeBomber(World w, int i)
        {
            var e = w.Enemies;
            var p = w.Player;
            double x = e.X[i];
            double z = e.Z[i];
            double r = e.Elite[i] != 0 ? 6 : 3.6;
            if (M.Hypot(p.X - x, p.Z - z) < r + Player.Radius) Combat.DamagePlayer(w, e.Dmg[i], "explosão de Cadáver Inchado");
            w.Fx.Burst(x, e.Y[i] + 0.5, z, 0xa4c639, 28, 10);
            w.Fx.Sfx("explode");
            w.Fx.Shake(0.4);
            Combat.KillEnemy(w, i, -1, true);
        }
    }
}
