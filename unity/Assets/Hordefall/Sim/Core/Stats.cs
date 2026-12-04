// Tradução de src/core/stats.ts.
using System;
using System.Collections.Generic;

namespace Hordefall.Sim.Core
{
    /// <summary>Mesma ordem de STAT_IDS no TS (a ordem importa para o recálculo).</summary>
    public enum StatId
    {
        MaxHp, Regen, Armor, MoveSpeed, Damage, AttackSpeed, Area, Amount,
        Duration, ProjSpeed, CritChance, CritDamage, Lifesteal, Magnet, Luck,
        XpGain, GoldGain, Knockback,
    }

    /// <summary>
    /// Modificador de atributo. final = (base + Σflat) × (1 + Σpct) × Πmult.
    /// Campos nulos equivalem às chaves ausentes do objeto TS.
    /// </summary>
    public sealed class Modifier
    {
        public StatId Stat;
        public double? Flat;
        public double? Pct;
        public double? Mult;

        public Modifier(StatId stat, double? flat = null, double? pct = null, double? mult = null)
        {
            Stat = stat;
            Flat = flat;
            Pct = pct;
            Mult = mult;
        }
    }

    /// <summary>Bloco de atributos indexado por <see cref="StatId"/>.</summary>
    public sealed class StatBlock
    {
        public const int Count = 18;
        readonly double[] v = new double[Count];

        public double this[StatId id]
        {
            get => v[(int)id];
            set => v[(int)id] = value;
        }

        public StatBlock Clone()
        {
            var b = new StatBlock();
            Array.Copy(v, b.v, Count);
            return b;
        }

        public static StatBlock Base()
        {
            var b = new StatBlock();
            b[StatId.MaxHp] = 100;
            b[StatId.Regen] = 0;
            b[StatId.Armor] = 0;
            b[StatId.MoveSpeed] = 9;
            b[StatId.Damage] = 1;
            b[StatId.AttackSpeed] = 1;
            b[StatId.Area] = 1;
            b[StatId.Amount] = 0;
            b[StatId.Duration] = 1;
            b[StatId.ProjSpeed] = 1;
            b[StatId.CritChance] = 0.05;
            b[StatId.CritDamage] = 1.5;
            b[StatId.Lifesteal] = 0;
            b[StatId.Magnet] = 4;
            b[StatId.Luck] = 0;
            b[StatId.XpGain] = 1;
            b[StatId.GoldGain] = 1;
            b[StatId.Knockback] = 1;
            return b;
        }
    }

    public static class Stats
    {
        /// <summary>Soft caps globais: stat → (joelho, máximo). Preenchido pelo balanceamento.</summary>
        public static readonly Dictionary<StatId, (double knee, double max)> SoftCaps =
            new Dictionary<StatId, (double, double)>();

        public static double ComputeStat(double baseValue, IReadOnlyList<Modifier> mods, StatId stat)
        {
            double flat = 0, pct = 0, mult = 1;
            foreach (var m in mods)
            {
                if (m.Stat != stat) continue;
                // `if (m.flat)` no TS ignora 0 e ausente; somar 0 dá o mesmo resultado.
                if (m.Flat.HasValue && m.Flat.Value != 0) flat += m.Flat.Value;
                if (m.Pct.HasValue && m.Pct.Value != 0) pct += m.Pct.Value;
                if (m.Mult.HasValue) mult *= m.Mult.Value;
            }
            return (baseValue + flat) * Math.Max(0, 1 + pct) * mult;
        }

        public static Modifier ScaleModifier(Modifier m, double k)
        {
            return new Modifier(
                m.Stat,
                m.Flat.HasValue ? m.Flat.Value * k : (double?)null,
                m.Pct.HasValue ? m.Pct.Value * k : (double?)null,
                m.Mult.HasValue ? 1 + (m.Mult.Value - 1) * k : (double?)null);
        }

        /// <summary>Retorno decrescente acima do joelho: aproxima-se do máximo sem passar.</summary>
        public static double SoftCap(double v, double knee, double max)
        {
            if (v <= knee) return v;
            double span = max - knee;
            return knee + span * (1 - JsMath.Exp(-(v - knee) / span));
        }
    }

    /// <summary>Ficha de atributos com cache; <see cref="Version"/> muda a cada alteração.</summary>
    public sealed class StatSheet
    {
        public readonly List<Modifier> Mods = new List<Modifier>();
        public readonly StatBlock BaseBlock;
        readonly StatBlock cache;
        bool dirty = true;
        public int Version;

        public StatSheet(StatBlock baseBlock = null)
        {
            BaseBlock = baseBlock ?? StatBlock.Base();
            cache = BaseBlock.Clone();
        }

        public void Add(Modifier m)
        {
            Mods.Add(m);
            dirty = true;
            Version++;
        }

        public void Add(IEnumerable<Modifier> ms)
        {
            Mods.AddRange(ms);
            dirty = true;
            Version++;
        }

        public double Get(StatId id)
        {
            if (dirty) Recompute();
            return cache[id];
        }

        public StatBlock All()
        {
            if (dirty) Recompute();
            return cache;
        }

        void Recompute()
        {
            for (int i = 0; i < StatBlock.Count; i++)
            {
                var id = (StatId)i;
                cache[id] = Stats.ComputeStat(BaseBlock[id], Mods, id);
            }
            cache[StatId.CritChance] = Math.Max(0, cache[StatId.CritChance]);
            cache[StatId.AttackSpeed] = Math.Max(0.1, cache[StatId.AttackSpeed]);
            cache[StatId.MoveSpeed] = Math.Max(2, cache[StatId.MoveSpeed]);
            // piso: tomos malditos + Pacto de Sangue não podem zerar a vida
            cache[StatId.MaxHp] = Math.Max(20, cache[StatId.MaxHp]);
            foreach (var kv in Stats.SoftCaps)
                cache[kv.Key] = Stats.SoftCap(cache[kv.Key], kv.Value.knee, kv.Value.max);
            dirty = false;
        }
    }
}
