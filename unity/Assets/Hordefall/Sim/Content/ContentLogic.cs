// Port manual das funções de src/content (balance, stages, waves, enemies, meta, achievements).
// Os dados vêm de ContentData.g.cs (gerado). Paridade em Tests/EditMode/ContentParityTests.cs.
using System;
using System.Collections.Generic;
using Hordefall.Sim.Core;

namespace Hordefall.Sim.Content
{
    public static partial class BalanceData
    {
        public static double ExpectedDps(double m) => PowerLine.P0 * JsMath.Pow(1 + Math.Max(0, m), PowerLine.K);

        public static double PowerOffsetForStage(int n)
        {
            double s = 0;
            for (int i = 0; i < Math.Min(Math.Max(0, n - 1), Run.StageSec.Length); i++) s += Run.StageSec[i];
            return s;
        }

        public static double PressureAt(double m)
        {
            var c = PressureCurve;
            if (m <= c[0][0]) return c[0][1];
            for (int i = 1; i < c.Length; i++)
            {
                if (m <= c[i][0])
                {
                    double m0 = c[i - 1][0], p0 = c[i - 1][1], m1 = c[i][0], p1 = c[i][1];
                    return p0 + ((m - m0) / (m1 - m0)) * (p1 - p0);
                }
            }
            return c[c.Length - 1][1];
        }

        public static double XpForLevelFormula(double n) => Math.Floor(XpCurve.A + XpCurve.B * n + XpCurve.D * JsMath.Pow(n, XpCurve.C));
    }

    public static partial class StagesData
    {
        public static double MarkSec(int stage, double frac) => JsMath.Round(BalanceData.Run.StageSec[stage - 1] * frac);

        public static StageDef StageDef(int n) => Stages[Math.Max(0, Math.Min(Stages.Length - 1, n - 1))];
    }

    public static partial class EnemiesData
    {
        static Dictionary<string, EnemyDef> _byId;
        static Dictionary<string, int> _index;

        public static Dictionary<string, EnemyDef> EnemyById
        {
            get
            {
                if (_byId == null)
                {
                    var d = new Dictionary<string, EnemyDef>();
                    foreach (var e in Enemies) d[e.Id] = e;
                    _byId = d;
                }
                return _byId;
            }
        }

        public static Dictionary<string, int> EnemyIndex
        {
            get
            {
                if (_index == null)
                {
                    var d = new Dictionary<string, int>();
                    for (int i = 0; i < Enemies.Length; i++) d[Enemies[i].Id] = i;
                    _index = d;
                }
                return _index;
            }
        }

        public static bool IsBossLike(EnemyDef d) => d.Behavior == "boss" || d.Behavior == "miniboss" || d.Behavior == "villain";
    }

    public struct ScalingCtx
    {
        /// <summary>Segundos desde o início do ato.</summary>
        public double T;
        public double PlayerLevel;
        /// <summary>Segundos de modo infinito (0 se não estiver).</summary>
        public double EndlessSec;
        public WaveSegment[] Waves;
        public double HpMult;
        public double DmgMult;
        /// <summary>Segundos somados ao tempo na linha de poder.</summary>
        public double PowerOffsetSec;
    }

    public static partial class WavesData
    {
        public static WaveSegment SegmentAt(double minute, WaveSegment[] waves = null)
        {
            waves = waves ?? Waves;
            foreach (var s in waves) if (minute >= s.From && minute < s.To) return s;
            return waves[waves.Length - 1];
        }

        public static double XpForLevel(double level) => BalanceData.XpForLevelFormula(level);

        static readonly Dictionary<WaveSegment, double> AvgHpCache = new Dictionary<WaveSegment, double>();

        public static double SegmentAvgHp(WaveSegment s)
        {
            if (AvgHpCache.TryGetValue(s, out var v)) return v;
            double tw = 0, sum = 0;
            foreach (var x in s.Mix) tw += x.W;
            foreach (var x in s.Mix) sum += EnemiesData.EnemyById[x.Id].Hp * x.W;
            v = sum / tw;
            AvgHpCache[s] = v;
            return v;
        }

        /// <summary>Multiplicadores de vida e dano dos inimigos comuns (ver waves.ts).</summary>
        public static (double hp, double dmg) EnemyScaling(in ScalingCtx c)
        {
            double m = c.T / 60;
            double mp = (c.T + c.PowerOffsetSec) / 60;
            var seg = SegmentAt(m, c.Waves);
            double target = BalanceData.ExpectedDps(mp) * BalanceData.PressureAt(mp);
            double hp = Math.Max(BalanceData.EnemyHp.Floor, target / (seg.Rate * SegmentAvgHp(seg)));
            double dmg = 1 + BalanceData.EnemyDmg.Slope * mp;
            if (c.EndlessSec > 0)
            {
                double extra = c.EndlessSec / 60;
                hp *= JsMath.Pow(BalanceData.Endless.HpPerMin, extra);
                dmg *= JsMath.Pow(BalanceData.Endless.DmgPerMin, extra);
            }
            return (hp * c.HpMult, dmg * c.DmgMult);
        }
    }

    public static partial class MetaData
    {
        public static double ShopCost(ShopDef def, double level) => JsMath.Round(def.BaseCost * JsMath.Pow(level + 1, 1.4));

        public static double EssenceFromRun(double gold, double kills, double seconds, bool won)
        {
            double raw = Math.Min(gold, 1500) * 0.2 + kills / 30 + (seconds / 60) * 6;
            return Math.Floor(raw * (won ? 1.5 : 1));
        }
    }

    public sealed class RunSummary
    {
        public string Character = "";
        public double Seconds, OvertimeSec, Kills, Level, Gold, MaxGold;
        public bool Won, MinibossKilled, ReaperKilled;
        public double Evolutions, Villains, Acts, Stage, Nightmare, Items;
        public Dictionary<string, double> KillsByEnemy = new Dictionary<string, double>();
        public Dictionary<string, double> KillsByWeapon = new Dictionary<string, double>();
        public Dictionary<string, double> DamageByWeapon = new Dictionary<string, double>();
    }

    public static partial class AchievementsData
    {
        static double Get(Dictionary<string, double> d, string k) => d.TryGetValue(k, out var v) ? v : 0;

        /// <summary>As funções check de achievements.ts, por id.</summary>
        public static bool Check(string id, RunSummary r)
        {
            switch (id)
            {
                case "first_run": return true;
                case "survive_5": return r.Seconds >= 300;
                case "survive_10": return r.Seconds >= 600;
                case "miniboss": return r.MinibossKilled;
                case "villain": return r.Villains - (r.MinibossKilled ? 1 : 0) > 0;
                case "villains_3": return r.Villains >= 3;
                case "win": return r.Won;
                case "reaper": return r.ReaperKilled;
                case "act2": return r.Acts >= 2;
                case "abyss": return r.Stage >= 2;
                case "nightmare1": return r.Won && r.Nightmare >= 1;
                case "hoarder": return r.Items >= 12;
                case "mimic": return Get(r.KillsByEnemy, "mimic") > 0;
                case "kills_1500": return r.Kills >= 1500;
                case "level_30": return r.Level >= 30;
                case "evolve": return r.Evolutions > 0;
                case "halo_1000": return Get(r.KillsByWeapon, "sun_halo") + Get(r.KillsByWeapon, "solar_crown") >= 1000;
                case "rich": return r.MaxGold >= 300;
                case "endless_20": return r.Seconds >= 1200;
                default: throw new ArgumentException("conquista sem check portado: " + id);
            }
        }
    }
}

namespace Hordefall.Sim.Content
{
    /// <summary>Índices por id (os *_BY_ID / *_INDEX do TypeScript), montados sob demanda.</summary>
    static class Lookup
    {
        public static Dictionary<string, T> ById<T>(T[] arr, Func<T, string> id)
        {
            var d = new Dictionary<string, T>();
            foreach (var x in arr) d[id(x)] = x;
            return d;
        }

        public static Dictionary<string, int> Index<T>(T[] arr, Func<T, string> id)
        {
            var d = new Dictionary<string, int>();
            for (int i = 0; i < arr.Length; i++) d[id(arr[i])] = i;
            return d;
        }
    }

    public static partial class ItemsData
    {
        static Dictionary<string, ItemDef> _byId;
        static Dictionary<string, int> _index;
        public static Dictionary<string, ItemDef> ItemById => _byId ?? (_byId = Lookup.ById(Items, x => x.Id));
        public static Dictionary<string, int> ItemIndex => _index ?? (_index = Lookup.Index(Items, x => x.Id));
    }

    public static partial class WeaponsData
    {
        static Dictionary<string, WeaponDef> _byId;
        public static Dictionary<string, WeaponDef> WeaponById => _byId ?? (_byId = Lookup.ById(Weapons, x => x.Id));
    }

    public static partial class PassivesData
    {
        static Dictionary<string, PassiveDef> _byId;
        public static Dictionary<string, PassiveDef> PassiveById => _byId ?? (_byId = Lookup.ById(Passives, x => x.Id));
    }

    public static partial class CharactersData
    {
        static Dictionary<string, CharacterDef> _byId;
        public static Dictionary<string, CharacterDef> CharacterById => _byId ?? (_byId = Lookup.ById(Characters, x => x.Id));
    }

    public static partial class MetaData
    {
        static Dictionary<string, ShopDef> _byId;
        public static Dictionary<string, ShopDef> ShopById => _byId ?? (_byId = Lookup.ById(Shop, x => x.Id));
    }
}
