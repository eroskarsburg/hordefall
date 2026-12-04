// Port de src/game/upgrades.ts — sorteio de opções de nível, raridades, bênçãos de santuário e textos.
using System;
using System.Collections.Generic;
using System.Globalization;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using B = Hordefall.Sim.Content.BalanceData;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    /// <summary>type: newWeapon · weaponUp · newPassive · passiveUp · statBuff · gold · heal · item</summary>
    public sealed class UpgradeOption
    {
        public string Type;
        public string Id;
        public int Rarity;
        public Modifier Mod;
        /// <summary>Preço em ouro (ofertas do mercador).</summary>
        public double? Price;
        /// <summary>Já comprado (mercador).</summary>
        public bool Sold;
    }

    public struct LoadoutEntry
    {
        public string Id;
        public double Level, MaxLevel;
    }

    public sealed class Loadout
    {
        public List<LoadoutEntry> Weapons = new List<LoadoutEntry>();
        public List<LoadoutEntry> Passives = new List<LoadoutEntry>();
    }

    public sealed class OptionText
    {
        public string Icon, Title, Tag;
        public List<string> Lines;
    }

    public static class Upgrades
    {
        public static string[] RarityNames => B.Rarity.Names;
        public static double[] RarityMult => B.Rarity.Mult;
        public static string[] RarityColors => B.Rarity.Colors;
        public static int MaxWeapons => (int)B.UpgradePool.MaxWeapons;
        public static int MaxPassives => (int)B.UpgradePool.MaxPassives;

        static Dictionary<string, string> evolvedFrom;
        /// <summary>Arma base de cada evolução.</summary>
        public static Dictionary<string, string> EvolvedFrom
        {
            get
            {
                if (evolvedFrom == null)
                {
                    var d = new Dictionary<string, string>();
                    foreach (var w in WeaponsData.Weapons) if (w.Evolution != null) d[w.Evolution.Into] = w.Id;
                    evolvedFrom = d;
                }
                return evolvedFrom;
            }
        }

        static List<WeaponDef> baseWeapons;
        public static List<WeaponDef> BaseWeapons
        {
            get
            {
                if (baseWeapons == null)
                {
                    baseWeapons = new List<WeaponDef>();
                    foreach (var w in WeaponsData.Weapons) if (w.Evolved != true) baseWeapons.Add(w);
                }
                return baseWeapons;
            }
        }

        /// <summary>Pesos de raridade: a sorte multiplica as raridades altas exponencialmente.</summary>
        public static double[] RarityWeights(double luck)
        {
            double l = Math.Max(0, luck);
            var bw = B.Rarity.BaseWeights;
            var o = new double[bw.Length];
            for (int i = 0; i < bw.Length; i++) o[i] = bw[i] * M.Pow(1 + l * B.Rarity.LuckGain, i);
            return o;
        }

        public static int RollRarity(Rng rng, double luck) => Math.Max(0, RngUtil.WeightedIndex(RarityWeights(luck), rng.Next()));

        /// <summary>Sorteia um item (raridade pela sorte; se não houver item daquela raridade, desce).</summary>
        public static ItemDef RollItem(Rng rng, double luck, IReadOnlyList<ItemDef> available, int minRarity = 0)
        {
            if (available.Count == 0) return null;
            int r = Math.Max(minRarity, RollRarity(rng, luck));
            for (; r >= 0; r--)
            {
                var pool = new List<ItemDef>();
                foreach (var i in available) if (i.Rarity == r) pool.Add(i);
                if (pool.Count > 0) return rng.Pick(pool);
            }
            return rng.Pick(available);
        }

        struct Candidate
        {
            public string Type, Id;
            public double W;
        }

        static List<Candidate> Candidates(Loadout l, ICollection<string> banished)
        {
            var o = new List<Candidate>();
            var W = B.UpgradePool.Weights;
            var ownedBase = new HashSet<string>();
            foreach (var w in l.Weapons)
            {
                ownedBase.Add(w.Id);
                if (EvolvedFrom.TryGetValue(w.Id, out var from)) ownedBase.Add(from);
            }
            var ownedP = new HashSet<string>();
            foreach (var p in l.Passives) ownedP.Add(p.Id);

            foreach (var w in l.Weapons) if (w.Level < w.MaxLevel && !banished.Contains(w.Id)) o.Add(new Candidate { Type = "weaponUp", Id = w.Id, W = W.WeaponUp });
            if (l.Weapons.Count < MaxWeapons)
                foreach (var d in BaseWeapons) if (!ownedBase.Contains(d.Id) && !banished.Contains(d.Id)) o.Add(new Candidate { Type = "newWeapon", Id = d.Id, W = W.NewWeapon });
            foreach (var p in l.Passives) if (p.Level < p.MaxLevel && !banished.Contains(p.Id)) o.Add(new Candidate { Type = "passiveUp", Id = p.Id, W = W.PassiveUp });
            if (l.Passives.Count < MaxPassives)
                foreach (var d in PassivesData.Passives)
                    if (!ownedP.Contains(d.Id) && !banished.Contains(d.Id)) o.Add(new Candidate { Type = "newPassive", Id = d.Id, W = d.Cursed == true ? W.CursedPassive : W.NewPassive });
            return o;
        }

        /// <summary>Sorteia até `count` opções distintas (sem reposição); completa com itens e depois com ouro/cura.</summary>
        public static List<UpgradeOption> RollOptions(Rng rng, Loadout l, ICollection<string> banished, double luck, int count = 3,
            ICollection<string> exclude = null, IReadOnlyList<ItemDef> items = null)
        {
            exclude = exclude ?? new HashSet<string>();
            var pool = Candidates(l, banished).FindAll(c => !exclude.Contains(c.Id));
            var o = new List<UpgradeOption>();
            while (o.Count < count && pool.Count > 0)
            {
                var ws = new double[pool.Count];
                for (int i = 0; i < ws.Length; i++) ws[i] = pool[i].W;
                int k = RngUtil.WeightedIndex(ws, rng.Next());
                var c = pool[k];
                pool.RemoveAt(k);
                bool isNew = c.Type == "newWeapon" || c.Type == "newPassive";
                o.Add(new UpgradeOption { Type = c.Type, Id = c.Id, Rarity = isNew ? 0 : RollRarity(rng, luck) });
            }
            if (items != null)
            {
                var avail = new List<ItemDef>();
                foreach (var i in items) if (!exclude.Contains(i.Id)) avail.Add(i);
                int added = 0;
                for (int tries = 0; o.Count < count && added < B.ItemsPerFillerLevelup && tries < 12; tries++)
                {
                    var it = RollItem(rng, luck, avail);
                    if (it == null) break;
                    if (o.Exists(x => x.Id == it.Id)) continue;
                    o.Add(new UpgradeOption { Type = "item", Id = it.Id, Rarity = (int)it.Rarity });
                    added++;
                }
            }
            var fillers = new Queue<string>(new[] { "heal", "gold" });
            while (o.Count < count && fillers.Count > 0)
            {
                string t = fillers.Dequeue();
                if (!exclude.Contains(t)) o.Add(new UpgradeOption { Type = t, Id = t, Rarity = 0 });
            }
            return o;
        }

        static readonly Modifier[] ShrineBuffs =
        {
            new Modifier(StatId.Damage, pct: 0.08),
            new Modifier(StatId.AttackSpeed, pct: 0.07),
            new Modifier(StatId.Area, pct: 0.08),
            new Modifier(StatId.MoveSpeed, pct: 0.06),
            new Modifier(StatId.MaxHp, flat: 15),
            new Modifier(StatId.Armor, flat: 4),
            new Modifier(StatId.CritChance, flat: 0.04),
            new Modifier(StatId.CritDamage, flat: 0.15),
            new Modifier(StatId.XpGain, pct: 0.1),
            new Modifier(StatId.Luck, flat: 0.06),
            new Modifier(StatId.Regen, flat: 0.4),
            new Modifier(StatId.Duration, pct: 0.08),
            new Modifier(StatId.ProjSpeed, pct: 0.1),
            new Modifier(StatId.Magnet, pct: 0.2),
        };

        public static List<UpgradeOption> RollShrineBuffs(Rng rng, double luck, int count = 3)
        {
            var copy = new List<Modifier>(ShrineBuffs);
            rng.Shuffle(copy);
            var o = new List<UpgradeOption>();
            for (int i = 0; i < Math.Min(count, copy.Count); i++)
            {
                var m = copy[i];
                int rarity = RollRarity(rng, luck + 0.3);
                o.Add(new UpgradeOption { Type = "statBuff", Id = StatName(m.Stat), Rarity = rarity, Mod = Stats.ScaleModifier(m, RarityMult[rarity]) });
            }
            return o;
        }

        // ---------- Texto ----------

        public static string StatName(StatId id)
        {
            string s = id.ToString();
            return char.ToLowerInvariant(s[0]) + s.Substring(1);
        }

        public static readonly Dictionary<StatId, string> StatLabels = new Dictionary<StatId, string>
        {
            [StatId.MaxHp] = "vida máxima", [StatId.Regen] = "vida/s", [StatId.Armor] = "armadura", [StatId.MoveSpeed] = "velocidade", [StatId.Damage] = "dano",
            [StatId.AttackSpeed] = "vel. de ataque", [StatId.Area] = "área", [StatId.Amount] = "projéteis", [StatId.Duration] = "duração", [StatId.ProjSpeed] = "vel. de projétil",
            [StatId.CritChance] = "chance de crítico", [StatId.CritDamage] = "dano crítico", [StatId.Lifesteal] = "roubo de vida", [StatId.Magnet] = "coleta",
            [StatId.Luck] = "sorte", [StatId.XpGain] = "XP", [StatId.GoldGain] = "ouro", [StatId.Knockback] = "empurrão",
        };

        static readonly HashSet<StatId> PercentFlat = new HashSet<StatId> { StatId.CritChance, StatId.CritDamage, StatId.Lifesteal, StatId.Luck };

        public static string Num(double v)
        {
            double r = M.Round(v * 100) / 100;
            string s;
            if (r == Math.Floor(r) && !double.IsInfinity(r)) s = r.ToString("R", CultureInfo.InvariantCulture);
            else s = r.ToString(r * 10 == M.Round(r * 10) ? "F1" : "F2", CultureInfo.InvariantCulture);
            return s.Replace('.', ',');
        }

        public static string Pct(double v) => Num(v * 100) + "%";
        static string Sign(double v) => v >= 0 ? "+" : "";
        static bool T(double? v) => v.HasValue && v.Value != 0 && !double.IsNaN(v.Value);

        public static string DescribeModifier(Modifier m)
        {
            string label = StatLabels[m.Stat];
            if (T(m.Pct)) return $"{Sign(m.Pct.Value)}{Pct(m.Pct.Value)} {label}";
            if (T(m.Flat)) return PercentFlat.Contains(m.Stat) ? $"{Sign(m.Flat.Value)}{Pct(m.Flat.Value)} {label}" : $"{Sign(m.Flat.Value)}{Num(m.Flat.Value)} {label}";
            if (T(m.Mult)) return $"×{Num(m.Mult.Value)} {label}";
            return label;
        }

        public static List<string> DescribeWeaponGain(WeaponStatsDelta per, double k)
        {
            var lines = new List<string>();
            double F(double? v) => (v ?? 0) * k;
            if (F(per.Damage) != 0) lines.Add($"+{Num(F(per.Damage))} dano");
            if (F(per.Cooldown) != 0) lines.Add($"{Num(F(per.Cooldown))}s recarga");
            if (F(per.Amount) != 0) lines.Add($"+{Num(F(per.Amount))} quantidade");
            if (F(per.Area) != 0) lines.Add($"+{Pct(F(per.Area))} área");
            if (F(per.Duration) != 0) lines.Add($"+{Pct(F(per.Duration))} duração");
            if (F(per.Speed) != 0) lines.Add($"+{Num(F(per.Speed))} velocidade");
            if (F(per.Pierce) != 0) lines.Add($"+{Num(F(per.Pierce))} perfuração");
            if (F(per.Burn) != 0) lines.Add($"+{Num(F(per.Burn))} queimadura/s");
            return lines;
        }

        public static OptionText DescribeOption(UpgradeOption o, double currentLevel = 0)
        {
            double k = RarityMult[o.Rarity];
            switch (o.Type)
            {
                case "newWeapon":
                {
                    var d = WeaponsData.WeaponById[o.Id];
                    return new OptionText { Icon = d.Icon, Title = d.Name, Tag = "Nova arma", Lines = new List<string> { d.Desc } };
                }
                case "weaponUp":
                {
                    var d = WeaponsData.WeaponById[o.Id];
                    return new OptionText { Icon = d.Icon, Title = d.Name, Tag = $"Nível {currentLevel + 1}", Lines = DescribeWeaponGain(d.PerLevel, k) };
                }
                case "newPassive":
                {
                    var d = PassivesData.PassiveById[o.Id];
                    var lines = new List<string>();
                    foreach (var m in d.PerLevel) lines.Add(DescribeModifier(m));
                    return new OptionText { Icon = d.Icon, Title = d.Name, Tag = d.Cursed == true ? "Tomo maldito" : "Novo tomo", Lines = lines };
                }
                case "passiveUp":
                {
                    var d = PassivesData.PassiveById[o.Id];
                    var lines = new List<string>();
                    foreach (var m in d.PerLevel) lines.Add(DescribeModifier(Stats.ScaleModifier(m, k)));
                    return new OptionText { Icon = d.Icon, Title = d.Name, Tag = $"Nível {currentLevel + 1}", Lines = lines };
                }
                case "statBuff":
                    return new OptionText { Icon = "statBuff", Title = "Bênção do Santuário", Tag = "Permanente", Lines = new List<string> { DescribeModifier(o.Mod) } };
                case "item":
                {
                    var d = ItemsData.ItemById[o.Id];
                    return new OptionText { Icon = d.Icon, Title = d.Name, Tag = "Item ", Lines = new List<string> { d.Desc } };
                }
                case "gold":
                    return new OptionText { Icon = "goldGain", Title = "Bolsa de Ouro", Tag = "Recompensa", Lines = new List<string> { $"+{B.UpgradePool.FillerGold} de ouro" } };
                default:
                    return new OptionText { Icon = "heal", Title = "Poção Vital", Tag = "Recompensa", Lines = new List<string> { $"Recupera {M.Round(B.UpgradePool.FillerHealPct * 100)}% da vida" } };
            }
        }
    }
}
