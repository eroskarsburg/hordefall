// Port de src/game/weaponStats.ts e src/game/weapons.ts — instâncias de arma e os 10 comportamentos.
using System;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using static Hordefall.Sim.Game.Caps;
using B = Hordefall.Sim.Content.BalanceData;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    public sealed class WeaponInst
    {
        public WeaponDef Def;
        public double Level;
        public WeaponStats Bonus;
        /// <summary>Stats efetivos (cache).</summary>
        public WeaponStats St;
        public double Ver;
        public double Timer;
        public double Angle;
        /// <summary>Tempo restante ativo (laser).</summary>
        public double Active;
        public int Slot;
    }

    public static class WeaponStatsUtil
    {
        public static readonly string[] Keys = { "damage", "cooldown", "amount", "area", "duration", "speed", "pierce", "knockback", "crit", "burn", "slow" };

        public static WeaponStats Empty() => new WeaponStats();

        public static WeaponStats Clone(WeaponStats s) => new WeaponStats
        {
            Damage = s.Damage, Cooldown = s.Cooldown, Amount = s.Amount, Area = s.Area, Duration = s.Duration, Speed = s.Speed,
            Pierce = s.Pierce, Knockback = s.Knockback, Crit = s.Crit, Burn = s.Burn, Slow = s.Slow,
        };

        public static double Get(WeaponStats s, string key)
        {
            switch (key)
            {
                case "damage": return s.Damage;
                case "cooldown": return s.Cooldown;
                case "amount": return s.Amount;
                case "area": return s.Area;
                case "duration": return s.Duration;
                case "speed": return s.Speed;
                case "pierce": return s.Pierce;
                case "knockback": return s.Knockback;
                case "crit": return s.Crit;
                case "burn": return s.Burn;
                case "slow": return s.Slow;
                default: throw new ArgumentException(key);
            }
        }

        public static void Set(WeaponStats s, string key, double v)
        {
            switch (key)
            {
                case "damage": s.Damage = v; break;
                case "cooldown": s.Cooldown = v; break;
                case "amount": s.Amount = v; break;
                case "area": s.Area = v; break;
                case "duration": s.Duration = v; break;
                case "speed": s.Speed = v; break;
                case "pierce": s.Pierce = v; break;
                case "knockback": s.Knockback = v; break;
                case "crit": s.Crit = v; break;
                case "burn": s.Burn = v; break;
                case "slow": s.Slow = v; break;
                default: throw new ArgumentException(key);
            }
        }

        static bool Truthy(double? v) => v.HasValue && v.Value != 0 && !double.IsNaN(v.Value);

        /// <summary>Soma `add`×k em `into` (valores ausentes ou zero não contam).</summary>
        public static void AddScaled(WeaponStats into, WeaponStatsDelta add, double k)
        {
            // mesma ordem de WEAPON_STAT_KEYS
            if (Truthy(add.Damage)) into.Damage += add.Damage.Value * k;
            if (Truthy(add.Cooldown)) into.Cooldown += add.Cooldown.Value * k;
            if (Truthy(add.Amount)) into.Amount += add.Amount.Value * k;
            if (Truthy(add.Area)) into.Area += add.Area.Value * k;
            if (Truthy(add.Duration)) into.Duration += add.Duration.Value * k;
            if (Truthy(add.Speed)) into.Speed += add.Speed.Value * k;
            if (Truthy(add.Pierce)) into.Pierce += add.Pierce.Value * k;
            if (Truthy(add.Burn)) into.Burn += add.Burn.Value * k;
        }

        /// <summary>Soma um WeaponStats completo (todas as chaves) ×k.</summary>
        public static void AddScaled(WeaponStats into, WeaponStats add, double k)
        {
            foreach (var key in Keys)
            {
                double v = Get(add, key);
                if (v != 0 && !double.IsNaN(v)) Set(into, key, Get(into, key) + v * k);
            }
        }

        /// <summary>Stats efetivos de uma arma = (base + bônus de nível) combinados com os stats do jogador.</summary>
        public static WeaponStats Compute(WeaponDef def, WeaponStats bonus, StatBlock s, WeaponStats o)
        {
            var b = def.Base;
            o.Damage = Math.Max(0, b.Damage + bonus.Damage) * s[StatId.Damage];
            o.Cooldown = Math.Max(b.Cooldown * B.Combat.MinCooldownFrac, b.Cooldown + bonus.Cooldown) / s[StatId.AttackSpeed];
            o.Amount = Math.Max(0, Math.Floor(b.Amount + bonus.Amount + s[StatId.Amount] + 1e-6));
            o.Area = Math.Max(0.2, b.Area + bonus.Area) * s[StatId.Area];
            o.Duration = Math.Max(0.1, b.Duration + bonus.Duration) * s[StatId.Duration];
            o.Speed = Math.Max(0, b.Speed + bonus.Speed) * (def.Kind == "orbit" || def.Kind == "laser" ? 1 : s[StatId.ProjSpeed]);
            o.Pierce = Math.Max(0, Math.Floor(b.Pierce + bonus.Pierce + 1e-6));
            o.Knockback = Math.Max(0, b.Knockback + bonus.Knockback) * s[StatId.Knockback];
            o.Crit = b.Crit + bonus.Crit;
            o.Burn = Math.Max(0, b.Burn + bonus.Burn) * s[StatId.Damage];
            o.Slow = Math.Min(B.Combat.MaxSlow, Math.Max(0, b.Slow + bonus.Slow));
            return o;
        }
    }

    public static class Weapons
    {
        const double TAU = Math.PI * 2;
        public const double CONE_HALF = 0.55;

        public static WeaponInst Make(WeaponDef def, int slot) => new WeaponInst
        {
            Def = def, Level = 1, Bonus = WeaponStatsUtil.Empty(), St = WeaponStatsUtil.Empty(), Ver = -1, Timer = 0.3, Angle = 0, Active = 0, Slot = slot,
        };

        static WeaponStats Refresh(World w, WeaponInst inst)
        {
            double v = (double)w.Player.Stats.Version * 64 + inst.Level;
            if (inst.Ver != v)
            {
                WeaponStatsUtil.Compute(inst.Def, inst.Bonus, w.Player.Stats.All(), inst.St);
                inst.Ver = v;
            }
            return inst.St;
        }

        public static void MarkDirty(WeaponInst inst) => inst.Ver = -1;

        public static void Update(World w, double dt)
        {
            // cópia defensiva não é necessária: armas não são adicionadas durante o tick
            var list = w.Player.Weapons;
            for (int n = 0; n < list.Count; n++)
            {
                var inst = list[n];
                var st = Refresh(w, inst);
                switch (inst.Def.Kind)
                {
                    case "bolt": Bolt(w, inst, st, dt); break;
                    case "orbit": Orbit(w, inst, st, dt); break;
                    case "aura": Aura(w, inst, st, dt); break;
                    case "chain": Chain(w, inst, st, dt); break;
                    case "pool": Pool(w, inst, st, dt); break;
                    case "boomerang": Boomerang(w, inst, st, dt); break;
                    case "cone": Cone(w, inst, st, dt); break;
                    case "mine": Mine(w, inst, st, dt); break;
                    case "rain": Rain(w, inst, st, dt); break;
                    case "laser": Laser(w, inst, st, dt); break;
                }
            }
        }

        static bool Ready(WeaponInst inst, WeaponStats st, double dt)
        {
            inst.Timer -= dt;
            if (inst.Timer > 0) return false;
            inst.Timer += st.Cooldown;
            if (inst.Timer < 0) inst.Timer = st.Cooldown * 0.5;
            return true;
        }

        static bool Cooling(WeaponInst inst, double dt)
        {
            if (inst.Timer > 0)
            {
                inst.Timer -= dt;
                return true;
            }
            return false;
        }

        static void Bolt(World w, WeaponInst inst, WeaponStats st, double dt)
        {
            if (Cooling(inst, dt)) return;
            var p = w.Player;
            double n = Math.Max(1, st.Amount);
            double radius = 0.35 * Math.Sqrt(st.Area);
            int color = (int)inst.Def.Color;
            if (w.ManualAim)
            {
                double baseA = M.Atan2(w.AimX, w.AimZ);
                for (int k = 0; k < n; k++)
                {
                    double a = baseA + (k - (n - 1) / 2) * 0.12;
                    Combat.SpawnProj(w, 0, PK_STRAIGHT, p.X, p.Y + 1.2, p.Z, M.Sin(a), M.Cos(a), st.Speed, st.Damage, st.Duration, radius, st.Pierce, inst.Slot, color, 0, st.Crit, st.Knockback);
                }
            }
            else
            {
                var tbuf = w.Tbuf;
                int cnt = w.NearestN(p.X, p.Z, 34, (int)n, tbuf);
                if (cnt == 0) return;
                var e = w.Enemies;
                for (int k = 0; k < n; k++)
                {
                    int t = tbuf[k % cnt];
                    double a = M.Atan2(e.X[t] - p.X, e.Z[t] - p.Z);
                    if (k >= cnt) a += (k - (n - 1) / 2) * 0.15;
                    Combat.SpawnProj(w, 0, PK_HOMING, p.X, p.Y + 1.2, p.Z, M.Sin(a), M.Cos(a), st.Speed, st.Damage, st.Duration, radius, st.Pierce, inst.Slot, color, 0, st.Crit, st.Knockback, t);
                }
            }
            inst.Timer = st.Cooldown;
            w.Fx.Sfx("shoot");
        }

        static int CountPools(World w, int slot)
        {
            var a = w.Areas;
            int n = 0;
            for (int i = 0; i < a.S.Count; i++) if (a.S.Alive[i] != 0 && a.Kind[i] == AR_POOL && a.Slot[i] == slot) n++;
            return n;
        }

        public static double OrbitRadius(WeaponStats st) => 3.2 * st.Area;

        static void Orbit(World w, WeaponInst inst, WeaponStats st, double dt)
        {
            var p = w.Player;
            inst.Angle = (inst.Angle + st.Speed * dt) % TAU;
            double n = Math.Max(1, st.Amount);
            double R = OrbitRadius(st);
            double br = 0.8 * st.Area;
            var e = w.Enemies;
            for (int b = 0; b < n; b++)
            {
                double a = inst.Angle + (b * TAU) / n;
                double bx = p.X + M.Sin(a) * R;
                double bz = p.Z + M.Cos(a) * R;
                int q = w.QueryEnemies(bx, bz, br + 3.5);
                var buf = w.Qbuf;
                for (int k = 0; k < q; k++)
                {
                    int i = buf[k];
                    if (e.S.Alive[i] == 0) continue;
                    double dx = e.X[i] - bx;
                    double dz = e.Z[i] - bz;
                    double rr = br + e.Radius[i];
                    if (dx * dx + dz * dz > rr * rr) continue;
                    if (Math.Abs(e.Y[i] - p.Y) > 4) continue;
                    if (!Combat.HitReady(w, i, inst.Slot, B.WeaponGeometry.OrbitHitCd)) continue;
                    Combat.HitEnemy(w, i, st.Damage, inst.Slot, st.Knockback, p.X, p.Z, st.Crit);
                }
            }
        }

        public static double AuraRadius(WeaponStats st) => 3.6 * st.Area;

        static void Aura(World w, WeaponInst inst, WeaponStats st, double dt)
        {
            if (!Ready(inst, st, dt)) return;
            var p = w.Player;
            double R = AuraRadius(st);
            var e = w.Enemies;
            int q = w.QueryEnemies(p.X, p.Z, R + 3.5);
            var buf = w.Qbuf;
            for (int k = 0; k < q; k++)
            {
                int i = buf[k];
                if (e.S.Alive[i] == 0) continue;
                double dx = e.X[i] - p.X;
                double dz = e.Z[i] - p.Z;
                double rr = R + e.Radius[i];
                if (dx * dx + dz * dz > rr * rr) continue;
                Combat.HitEnemy(w, i, st.Damage, inst.Slot, st.Knockback, p.X, p.Z, st.Crit, st.Burn);
            }
        }

        static void Chain(World w, WeaponInst inst, WeaponStats st, double dt)
        {
            if (!Ready(inst, st, dt)) return;
            var p = w.Player;
            var e = w.Enemies;
            var visited = w.Visited;
            int nv = 0;
            double chains = Math.Max(1, st.Amount);
            double jumps = st.Pierce;
            double jumpR = 8 * Math.Sqrt(st.Area);
            bool fired = false;
            int color = (int)inst.Def.Color;
            for (int c = 0; c < chains; c++)
            {
                int cur = w.NearestExcluding(p.X, p.Z, 24, visited, nv);
                if (cur < 0) break;
                double fx = p.X;
                double fy = p.Y + 1.4;
                double fz = p.Z;
                for (int j = 0; j <= jumps && cur >= 0; j++)
                {
                    visited[nv++ % visited.Length] = cur;
                    double tx = e.X[cur];
                    double ty = e.Y[cur] + 0.8;
                    double tz = e.Z[cur];
                    w.Fx.Lightning(fx, fy, fz, tx, ty, tz, color);
                    Combat.HitEnemy(w, cur, st.Damage, inst.Slot, st.Knockback, fx, fz, st.Crit);
                    fired = true;
                    fx = tx;
                    fy = ty;
                    fz = tz;
                    cur = w.NearestExcluding(tx, tz, jumpR, visited, Math.Min(nv, visited.Length));
                }
            }
            if (fired) w.Fx.Sfx("zap");
        }

        static void Pool(World w, WeaponInst inst, WeaponStats st, double dt)
        {
            if (Cooling(inst, dt)) return;
            var p = w.Player;
            double n = Math.Max(1, st.Amount);
            var tbuf = w.Tbuf;
            int cnt = w.NearestN(p.X, p.Z, 22, (int)Math.Min(64, n * 4), tbuf);
            if (cnt == 0) return;
            inst.Timer = st.Cooldown;
            var e = w.Enemies;
            if (CountPools(w, inst.Slot) >= B.WeaponGeometry.PoolMaxActive + n) return;
            for (int k = 0; k < n; k++)
            {
                int t = tbuf[w.Rng.Int(0, cnt - 1)];
                Combat.SpawnArea(w, AR_POOL, e.X[t], e.Z[t], 2.6 * st.Area, 3 * st.Duration, 0, st.Damage, inst.Slot, (int)inst.Def.Color, slow: st.Slow, crit: st.Crit);
            }
        }

        static void Boomerang(World w, WeaponInst inst, WeaponStats st, double dt)
        {
            if (!Ready(inst, st, dt)) return;
            var p = w.Player;
            double n = Math.Max(1, st.Amount);
            double baseA;
            if (w.ManualAim) baseA = M.Atan2(w.AimX, w.AimZ);
            else
            {
                int t = w.NearestN(p.X, p.Z, 26, 1, w.Tbuf) > 0 ? w.Tbuf[0] : -1;
                baseA = t >= 0 ? M.Atan2(w.Enemies.X[t] - p.X, w.Enemies.Z[t] - p.Z) : p.Facing;
            }
            double outT = 0.55 * st.Duration;
            for (int k = 0; k < n; k++)
            {
                double a = baseA + (n > 1 ? (k - (n - 1) / 2) * B.WeaponGeometry.DiscSpread : 0);
                Combat.SpawnProj(w, 0, PK_BOOMERANG, p.X, p.Y + 1.1, p.Z, M.Sin(a), M.Cos(a), st.Speed, st.Damage, outT * 4 + 2, 0.7 * st.Area, 9999, inst.Slot, (int)inst.Def.Color, 1, st.Crit, st.Knockback, -1, outT);
            }
            w.Fx.Sfx("shoot");
        }

        static void Cone(World w, WeaponInst inst, WeaponStats st, double dt)
        {
            if (Cooling(inst, dt)) return;
            var p = w.Player;
            double range = 8 * st.Area;
            double baseA;
            if (w.ManualAim) baseA = M.Atan2(w.AimX, w.AimZ);
            else
            {
                int cnt = w.NearestN(p.X, p.Z, range + 1, 1, w.Tbuf);
                if (cnt == 0) return;
                baseA = M.Atan2(w.Enemies.X[w.Tbuf[0]] - p.X, w.Enemies.Z[w.Tbuf[0]] - p.Z);
            }
            inst.Timer = st.Cooldown;
            double n = Math.Max(1, st.Amount);
            var e = w.Enemies;
            int q = w.QueryEnemies(p.X, p.Z, range + 3.5);
            var buf = w.Qbuf;
            double cosHalf = M.Cos(CONE_HALF);
            for (int c = 0; c < n; c++)
            {
                double a = baseA + (c * TAU) / n;
                w.Fx.Cone(p.X, p.Y + 1, p.Z, a, range, (int)inst.Def.Color);
                double ca = M.Sin(a);
                double cz = M.Cos(a);
                for (int k = 0; k < q; k++)
                {
                    int i = buf[k];
                    if (e.S.Alive[i] == 0) continue;
                    double dx = e.X[i] - p.X;
                    double dz = e.Z[i] - p.Z;
                    double d = M.Hypot(dx, dz);
                    if (d > range + e.Radius[i] || d < 0.01) continue;
                    double dot = (dx * ca + dz * cz) / d;
                    if (dot < cosHalf && d > e.Radius[i] + 0.8) continue;
                    Combat.HitEnemy(w, i, st.Damage, inst.Slot, st.Knockback, p.X, p.Z, st.Crit, st.Burn);
                }
            }
        }

        static void Mine(World w, WeaponInst inst, WeaponStats st, double dt)
        {
            if (!Ready(inst, st, dt)) return;
            var p = w.Player;
            double n = Math.Max(1, st.Amount);
            for (int k = 0; k < n; k++)
            {
                double a = w.Rng.Range(0, TAU);
                double d = n > 1 ? w.Rng.Range(0.5, 2.5) : 0;
                Combat.SpawnArea(w, AR_MINE, p.X + M.Sin(a) * d, p.Z + M.Cos(a) * d, 3.8 * st.Area, 12 * st.Duration, 0.5, st.Damage, inst.Slot, (int)inst.Def.Color, crit: st.Crit, kb: st.Knockback);
            }
        }

        static void Rain(World w, WeaponInst inst, WeaponStats st, double dt)
        {
            if (Cooling(inst, dt)) return;
            var p = w.Player;
            double n = Math.Max(1, st.Amount);
            var tbuf = w.Tbuf;
            int cnt = w.NearestN(p.X, p.Z, 26, (int)Math.Min(64, n * 3), tbuf);
            if (cnt == 0) return;
            inst.Timer = st.Cooldown;
            var e = w.Enemies;
            for (int k = 0; k < n; k++)
            {
                int t = tbuf[k < cnt ? k : w.Rng.Int(0, cnt - 1)];
                double jx = w.Rng.Range(-1, 1);
                double jz = w.Rng.Range(-1, 1);
                Combat.SpawnArea(w, AR_STRIKE, e.X[t] + jx, e.Z[t] + jz, 2.6 * st.Area, 0.25, 0.45 + k * 0.06, st.Damage, inst.Slot, (int)inst.Def.Color, crit: st.Crit, kb: st.Knockback);
            }
        }

        public static double LaserLength(WeaponStats st) => 12 * st.Area;

        static void Laser(World w, WeaponInst inst, WeaponStats st, double dt)
        {
            if (inst.Active <= 0)
            {
                inst.Timer -= dt;
                if (inst.Timer <= 0)
                {
                    inst.Active = 3 * st.Duration;
                    inst.Timer = st.Cooldown;
                }
                return;
            }
            inst.Active -= dt;
            inst.Angle = (inst.Angle + st.Speed * dt) % TAU;
            var p = w.Player;
            double len = LaserLength(st);
            double width = 0.55 * Math.Sqrt(st.Area);
            double n = Math.Max(1, st.Amount);
            var e = w.Enemies;
            int q = w.QueryEnemies(p.X, p.Z, len + 3);
            var buf = w.Qbuf;
            for (int b = 0; b < n; b++)
            {
                double a = inst.Angle + (b * TAU) / n;
                double ux = M.Sin(a);
                double uz = M.Cos(a);
                for (int k = 0; k < q; k++)
                {
                    int i = buf[k];
                    if (e.S.Alive[i] == 0) continue;
                    double dx = e.X[i] - p.X;
                    double dz = e.Z[i] - p.Z;
                    double along = dx * ux + dz * uz;
                    if (along < 0 || along > len + e.Radius[i]) continue;
                    double perp = Math.Abs(dx * uz - dz * ux);
                    if (perp > width + e.Radius[i]) continue;
                    if (!Combat.HitReady(w, i, inst.Slot, 0.22)) continue;
                    Combat.HitEnemy(w, i, st.Damage, inst.Slot, st.Knockback, p.X, p.Z, st.Crit);
                }
            }
        }

        /// <summary>Explode uma mina/estilhaço do jogador.</summary>
        public static void Detonate(World w, double x, double z, double r, double dmg, int slot, double crit, double kb, int color)
        {
            Combat.BlastAround(w, x, z, r, dmg, kb, slot, crit, color);
            w.Fx.Sfx("explode");
        }
    }
}
