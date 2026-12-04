// Port de src/game/spawner.ts — ondas por tempo, eventos do ato, diretor de dificuldade, meteoros e Mãos da Cova.
using System;
using System.Collections.Generic;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using static Hordefall.Sim.Game.Caps;
using B = Hordefall.Sim.Content.BalanceData;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    public sealed class Spawner
    {
        static readonly WaveEvent[] NoEvents = new WaveEvent[0];
        static readonly Dictionary<WaveSegment, double[]> WeightCache = new Dictionary<WaveSegment, double[]>();

        public double Acc;
        public int EventIdx;
        public double Director = 1;
        double directorT;
        public double Meteors;
        double meteorT;
        double hauntAcc;
        int hauntTier;
        int warnedIdx = -1;
        double handsT;
        double clearT;
        /// <summary>Para testes/performance: força N inimigos simultâneos.</summary>
        public int StressTarget;

        static double[] Weights(WaveSegment s)
        {
            if (!WeightCache.TryGetValue(s, out var w))
            {
                w = new double[s.Mix.Length];
                for (int i = 0; i < w.Length; i++) w[i] = s.Mix[i].W;
                WeightCache[s] = w;
            }
            return w;
        }

        public void Update(World w, double dt)
        {
            double t = w.Time;
            var events = w.Arena ? NoEvents : w.StageDef.Events;
            while (EventIdx < events.Length && t >= events[EventIdx].At) RunEvent(w, events[EventIdx++]);

            for (int k = EventIdx; k < events.Length; k++)
            {
                var ev = events[k];
                if (ev.At - t > B.BossWarningSec) break;
                if (k <= warnedIdx) continue;
                if (ev.Type == "villain" || ev.Type == "miniboss" || ev.Type == "boss")
                {
                    warnedIdx = k;
                    w.BossWarning = B.BossWarningSec;
                    w.Fx.Toast(ev.Type == "boss" ? "O chão treme. Algo enorme se aproxima…" : "Um sino distante toca. Algo vem atrás de você…", "warn");
                    w.Fx.Sfx("bell");
                }
                else if (ev.Type == "horde")
                {
                    warnedIdx = k;
                    w.Fx.Toast("O chão vibra… um enxame se aproxima.", "warn");
                    w.Fx.Sfx("bell");
                }
            }

            var R = B.Run;
            if (w.Endless)
            {
                double es = w.EndlessSec();
                int tier = 0;
                while (tier < R.HauntAtSec.Length && es >= R.HauntAtSec[tier]) tier++;
                if (tier > hauntTier)
                {
                    hauntTier = tier;
                    w.Fx.Toast(tier == 1 ? "As assombrações chegaram." : tier == 2 ? "As assombrações ficam mais fortes!" : "ASSOMBRAÇÕES RUBRAS!", "boss");
                    w.Fx.Sfx("bell");
                }
                if (tier > 0)
                {
                    hauntAcc += R.HauntRate[tier - 1] * dt;
                    int ghost = EnemiesData.EnemyIndex[w.Stage == 2 ? "ember_wraith" : "shade"];
                    while (hauntAcc >= 1)
                    {
                        hauntAcc -= 1;
                        var (x, z) = RingPos(w, B.Spawn.RingMin * 0.8, B.Spawn.RingMax * 0.8);
                        Combat.SpawnEnemy(w, ghost, x, z, w.Rng.Next() < R.HauntElite[tier - 1] ? 1 : 0);
                    }
                }
            }

            var D = B.Director;
            directorT -= dt;
            if (directorT <= 0)
            {
                directorT = 1;
                var p = w.Player;
                double ratio = p.Hp / p.Stats.Get(StatId.MaxHp);
                double sat = w.Enemies.S.AliveCount / Math.Max(1, WavesData.SegmentAt(t / 60, w.StageDef.Waves).MaxAlive);
                double target = 1;
                if (ratio < D.LowHp) target = D.RateMin;
                clearT = sat < D.ClearFrac ? clearT + 1 : 0;
                if (ratio < D.LowHp) target = D.RateMin;
                else if (t / 60 >= D.ActiveFromMin && clearT >= D.ClearHoldSec && ratio > D.HighHp && w.Bosses.Count == 0)
                    target = D.RateMax;
                Director += (target - Director) * D.LerpPerSec;
            }

            UpdateMeteors(w, dt);
            UpdateHands(w, dt);

            var seg = WavesData.SegmentAt(t / 60, w.StageDef.Waves);
            if (B.Champion.Enabled && t >= w.ChampionT && w.Bosses.Count == 0)
            {
                w.ChampionT = t + B.Champion.EverySec;
                var mix = seg.Mix;
                var heavy = mix[0];
                for (int k = 1; k < mix.Length; k++)
                {
                    var bb = mix[k];
                    heavy = EnemiesData.EnemyById[bb.Id].Hp > EnemiesData.EnemyById[heavy.Id].Hp ? bb : heavy;
                }
                var (cx, cz) = RingPos(w, 24, 30);
                int ci = Combat.SpawnEnemy(w, EnemiesData.EnemyIndex[heavy.Id], cx, cz, 2);
                if (ci >= 0)
                {
                    w.Fx.Toast($"Um CAMPEÃO surgiu: {EnemiesData.EnemyById[heavy.Id].Name} {Scaling.AffixLabel(w.Enemies.Affix[ci])}", "boss");
                    w.Fx.Sfx("bell");
                }
            }

            var S = B.Spawn;
            double rate = seg.Rate * Director * Scaling.AdaptiveFor(w, "rate") * (1 + w.Curse * S.CursePerStack.Rate) * (w.BloodMoon > 0 ? 1.4 : 1) * (1 + w.Nightmare * B.Nightmare.Rate);
            if (w.Endless) rate *= 1 + w.EndlessSec() / B.Endless.RateRampSec;
            if (w.Bosses.Count > 0) rate *= S.BossAliveRate;
            if (w.HordeT > 0) rate *= R.Horde.RateMult;
            if (w.Arena && !w.Endless) rate *= S.ArenaRate;
            double maxAlive = Math.Min(ENEMY_CAP - 80, Math.Floor(seg.MaxAlive * (1 + w.Curse * S.CursePerStack.MaxAlive)));
            if (StressTarget > 0)
            {
                maxAlive = Math.Min(ENEMY_CAP - 80, StressTarget);
                rate = 400;
            }
            Acc += rate * dt;
            var weights = Weights(seg);
            while (Acc >= 1)
            {
                Acc -= 1;
                if (w.Enemies.S.AliveCount >= maxAlive)
                {
                    Acc = 0;
                    break;
                }
                var m = seg.Mix[RngUtil.WeightedIndex(weights, w.Rng.Next())];
                var (x, z) = RingPos(w, S.RingMin, S.RingMax);
                Combat.SpawnEnemy(w, EnemiesData.EnemyIndex[m.Id], x, z);
            }
        }

        /// <summary>Mãos da Cova: quem fica parado é puxado pela terra.</summary>
        void UpdateHands(World w, double dt)
        {
            var ST = B.Stillness;
            if (w.StillT < ST.GraceSec)
            {
                handsT = 0;
                return;
            }
            handsT -= dt;
            if (handsT > 0) return;
            handsT = ST.Interval;
            var p = w.Player;
            if (!w.HandsWarned)
            {
                w.HandsWarned = true;
                w.Fx.Toast("A terra puxa quem fica parado! Mexa-se!", "boss");
            }
            Combat.SpawnArea(w, AR_TELEGRAPH, p.X, p.Z, ST.RadiusHit, 0.2, ST.Telegraph, p.Stats.Get(StatId.MaxHp) * ST.DmgPctMaxHp, -1, 0x8d6e63, src: AS_HANDS, art: (int)VfxData.Vfx.Hands);
            w.Fx.Sfx("growl");
        }

        public (double x, double z) RingPos(World w, double dmin, double dmax, double angle = double.NaN)
        {
            var p = w.Player;
            double a = double.IsNaN(angle) ? w.Rng.Range(0, Math.PI * 2) : angle;
            double d = w.Rng.Range(dmin, dmax);
            double x = p.X + M.Sin(a) * d;
            double z = p.Z + M.Cos(a) * d;
            x = Math.Max(-Terrain.PlayHalf + 1, Math.Min(Terrain.PlayHalf - 1, x));
            z = Math.Max(-Terrain.PlayHalf + 1, Math.Min(Terrain.PlayHalf - 1, z));
            w.Terrain.PushOut(x, z, 1.2, out double tx, out double tz);
            return (tx, tz);
        }

        public void RunEvent(World w, WaveEvent ev)
        {
            bool loud = ev.Type == "boss" || ev.Type == "miniboss" || ev.Type == "villain" || ev.Type == "bloodmoon";
            if (!string.IsNullOrEmpty(ev.Message)) w.Fx.Toast(ev.Message, loud ? "boss" : "warn");
            double count = ev.Count;
            int idx = !string.IsNullOrEmpty(ev.Enemy) ? EnemiesData.EnemyIndex[ev.Enemy] : -1;
            var p = w.Player;
            switch (ev.Type)
            {
                case "villain":
                {
                    var (x, z) = RingPos(w, 30, 36);
                    SpawnVillain(w, idx, x, z);
                    break;
                }
                case "bloodmoon":
                    // nenhum evento define `duration`: vale o padrão do TypeScript
                    w.BloodMoon = Math.Max(w.BloodMoon, 60);
                    w.Fx.Sfx("bell");
                    break;
                case "fog":
                    w.FogT = Math.Max(w.FogT, 45);
                    break;
                case "graves":
                {
                    var graves = w.Terrain.GravesNear(p.X, p.Z, 45, (int)count);
                    foreach (var g in graves)
                    {
                        double a = w.Rng.Range(0, Math.PI * 2);
                        double x = g.X + M.Sin(a) * (g.R + 1);
                        double z = g.Z + M.Cos(a) * (g.R + 1);
                        Combat.SpawnEnemy(w, idx, x, z);
                        w.Fx.Burst(x, w.Terrain.Height(x, z) + 0.3, z, 0x4e342e, 6, 4);
                    }
                    for (int k = graves.Count; k < count; k++)
                    {
                        var (x, z) = RingPos(w, 18, 30);
                        Combat.SpawnEnemy(w, idx, x, z);
                    }
                    w.Fx.Sfx("bell");
                    break;
                }
                case "swarm":
                {
                    double a0 = w.Rng.Range(0, Math.PI * 2);
                    for (int k = 0; k < count; k++)
                    {
                        double a = a0 + (k % 2) * Math.PI + w.Rng.Range(-0.5, 0.5);
                        var (x, z) = RingPos(w, 32, 42, a);
                        Combat.SpawnEnemy(w, idx, x, z);
                    }
                    break;
                }
                case "ring":
                    for (int k = 0; k < count; k++)
                    {
                        double a = (k / count) * Math.PI * 2;
                        double x = Math.Max(-Terrain.PlayHalf, Math.Min(Terrain.PlayHalf, p.X + M.Sin(a) * 26));
                        double z = Math.Max(-Terrain.PlayHalf, Math.Min(Terrain.PlayHalf, p.Z + M.Cos(a) * 26));
                        Combat.SpawnEnemy(w, idx, x, z);
                    }
                    break;
                case "rush":
                {
                    double a = w.Rng.Range(0, Math.PI * 2);
                    for (int k = 0; k < count; k++)
                    {
                        var (x, z) = RingPos(w, 38, 46, a + w.Rng.Range(-0.35, 0.35));
                        Combat.SpawnEnemy(w, idx, x, z);
                    }
                    break;
                }
                case "horde":
                {
                    double a0 = w.Rng.Range(0, Math.PI * 2);
                    for (int k = 0; k < count; k++)
                    {
                        double a = a0 + (k % 4) * (Math.PI / 2) + w.Rng.Range(-0.4, 0.4);
                        var (x, z) = RingPos(w, 30, 42, a);
                        Combat.SpawnEnemy(w, idx, x, z);
                    }
                    w.HordeT = B.Run.Horde.Sec;
                    w.Fx.Sfx("growl");
                    w.Fx.Shake(0.6);
                    break;
                }
                case "elite":
                    for (int k = 0; k < count; k++)
                    {
                        var (x, z) = RingPos(w, 28, 34);
                        Combat.SpawnEnemy(w, idx, x, z, 1);
                    }
                    break;
                case "meteors":
                    Meteors += count;
                    meteorT = 0;
                    break;
                case "miniboss":
                case "boss":
                {
                    var (x, z) = RingPos(w, 26, 30);
                    SpawnVillain(w, idx, x, z);
                    break;
                }
            }
        }

        public int SpawnVillain(World w, int idx, double x, double z)
        {
            int i = Combat.SpawnEnemy(w, idx, x, z);
            string b = EnemiesData.Enemies[idx].Behavior;
            if (i >= 0) w.AddBoss(i, b == "boss" ? "boss" : b == "miniboss" ? "miniboss" : "villain");
            w.Fx.Sfx("boss");
            w.Fx.Shake(1);
            return i;
        }

        void UpdateMeteors(World w, double dt)
        {
            if (Meteors <= 0) return;
            meteorT -= dt;
            if (meteorT > 0) return;
            meteorT = 0.45;
            Meteors--;
            var p = w.Player;
            double a = w.Rng.Range(0, Math.PI * 2);
            double d = w.Rng.Next() < 0.35 ? 0 : w.Rng.Range(3, 14);
            double x = p.X + M.Sin(a) * d + p.Vx * 0.6;
            double z = p.Z + M.Cos(a) * d + p.Vz * 0.6;
            double dmg = 14 * (1 + w.Time / 600) * w.StageDef.DmgMult;
            Combat.SpawnArea(w, AR_TELEGRAPH, x, z, 3.6, 0.2, 1.4, dmg, -1, 0xff3d00, hurtsEnemies: true, src: AS_METEOR, art: (int)VfxData.Vfx.Meteor);
        }
    }
}
