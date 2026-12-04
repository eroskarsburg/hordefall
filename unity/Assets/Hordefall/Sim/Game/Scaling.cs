// Port de src/game/scaling.ts — Índice de Poder, camada adaptativa, elites, armadura, resistências e afixos.
using System;
using System.Collections.Generic;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using B = Hordefall.Sim.Content.BalanceData;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    public delegate void TelegraphSpawner(double x, double z, double r, double delay, double dmg, int color, int art);

    public static class Scaling
    {
        public const int AF_SHIELDED = 1, AF_VOLATILE = 2, AF_AURA = 4, AF_SUMMONER = 8, AF_WARDED = 16;
        public static readonly int[] AffixList = { AF_SHIELDED, AF_VOLATILE, AF_AURA, AF_SUMMONER, AF_WARDED };
        public static readonly Dictionary<int, string> AffixNames = new Dictionary<int, string>
        {
            [AF_SHIELDED] = "Escudado", [AF_VOLATILE] = "Volátil", [AF_AURA] = "Profanador", [AF_SUMMONER] = "Invocador", [AF_WARDED] = "Protegido",
        };
        /// <summary>Cor da aura do afixo (visual).</summary>
        public static readonly Dictionary<int, int> AffixColors = new Dictionary<int, int>
        {
            [AF_SHIELDED] = 0x4fc3f7, [AF_VOLATILE] = 0xff6d00, [AF_AURA] = 0xb388ff, [AF_SUMMONER] = 0x76ff03, [AF_WARDED] = 0xffd54f,
        };

        static bool softCapsReady;

        /// <summary>Soft caps do balanceamento → ficha de atributos (uma vez, como na carga do módulo TS).</summary>
        public static void EnsureSoftCaps()
        {
            if (softCapsReady) return;
            softCapsReady = true;
            foreach (var kv in B.SoftCaps)
            {
                var id = (StatId)Enum.Parse(typeof(StatId), char.ToUpperInvariant(kv.Key[0]) + kv.Key.Substring(1));
                Stats.SoftCaps[id] = (kv.Value[0], kv.Value[1]);
            }
        }

        /// <summary>Nomes dos afixos de uma máscara, ex.: `(Escudado, Volátil)`.</summary>
        public static string AffixLabel(int mask)
        {
            var names = new List<string>();
            foreach (var a in AffixList) if ((mask & a) != 0) names.Add(AffixNames[a]);
            return names.Count > 0 ? "(" + string.Join(", ", names) + ")" : "";
        }

        /// <summary>Valor da curva no minuto `m` (interpolação log-linear; extrapola pelo último trecho).</summary>
        public static double CurveAt(double[][] c, double m)
        {
            if (m <= c[0][0]) return c[0][1];
            for (int i = 1; i < c.Length; i++)
            {
                if (m <= c[i][0] || i == c.Length - 1)
                {
                    double m0 = c[i - 1][0], v0 = c[i - 1][1], m1 = c[i][0], v1 = c[i][1];
                    double k = (m - m0) / (m1 - m0);
                    return M.Exp(M.Log(v0) + k * (M.Log(v1) - M.Log(v0)));
                }
            }
            return c[c.Length - 1][1];
        }

        /// <summary>Vida efetiva do jogador (sobrevivência).</summary>
        public static double PlayerEhp(World w)
        {
            var s = w.Player.Stats;
            double max = s.Get(StatId.MaxHp);
            return max * (1 + Math.Max(0, s.Get(StatId.Armor)) / B.Combat.ArmorK) * (1 + (20 * s.Get(StatId.Regen)) / max + 4 * s.Get(StatId.Lifesteal));
        }

        /// <summary>Pontuação de itens: Σ cópias · (raridade + 1).</summary>
        public static double ItemScore(World w)
        {
            double s = 0;
            var items = ItemsData.Items;
            for (int k = 0; k < items.Length; k++) s += (k < w.ItemCounts.Length ? w.ItemCounts[k] : 0) * (items[k].Rarity + 1);
            return s;
        }

        /// <summary>Recalcula o Índice de Poder (1×/s) e interpola o multiplicador adaptativo.</summary>
        public static void UpdatePowerIndex(World w, double dt)
        {
            w.PiT -= dt;
            if (w.PiT > 0) return;
            double step = 1 - w.PiT;
            w.PiT = 1;
            double m = w.PowerMinutes();
            var pi = w.Pi;
            var PI = B.PowerIndex;
            pi.Dps = Math.Max(0.01, w.DpsEma / CurveAt(PI.ExpectedDps, m));
            pi.Ehp = Math.Max(0.05, PlayerEhp(w) / CurveAt(PI.ExpectedEhp, m));
            pi.Level = Math.Max(0.05, w.Player.Level / CurveAt(PI.ExpectedLevel, m));
            pi.Items = (1 + ItemScore(w)) / (1 + CurveAt(PI.ExpectedItems, m));
            var wt = PI.Weights;
            w.PowerIndex = M.Pow(pi.Dps, wt.Dps) * M.Pow(pi.Ehp, wt.Ehp) * M.Pow(pi.Level, wt.Level) * M.Pow(pi.Items, wt.Items);
            double target = 1;
            var A = B.Adaptive;
            if (!w.AdaptiveOff && (w.Time / 60 >= PI.ActiveFromMin || w.Stage > 1))
            {
                if (w.PowerIndex > A.DeadHi) target = 1 + (w.PowerIndex - A.DeadHi) * A.GainUp;
                else if (w.PowerIndex < A.DeadLo) target = 1 - (A.DeadLo - w.PowerIndex) * A.GainDown;
                target = Math.Min(A.Max, Math.Max(A.Min, target));
            }
            w.AdaptiveTarget = target;
            double rate = target > w.Adaptive ? A.LerpUpPerSec : A.LerpDownPerSec;
            w.Adaptive += (target - w.Adaptive) * Math.Min(1, rate * step);
        }

        /// <summary>Multiplicador de um canal: hp · dmg · rate · elite.</summary>
        public static double AdaptiveFor(World w, string ch)
        {
            var s = B.Adaptive.Shares;
            double share = ch == "hp" ? s.Hp : ch == "dmg" ? s.Dmg : ch == "rate" ? s.Rate : ch == "elite" ? s.Elite : throw new ArgumentException(ch);
            return 1 + (w.Adaptive - 1) * share;
        }

        /// <summary>Multiplicador de chefes/vilões/elites: o IP direto, limitado.</summary>
        public static double BossPowerMult(World w) => Math.Min(B.Adaptive.BossMax, Math.Max(B.Adaptive.BossMin, w.PowerIndex));

        /// <summary>Chance de um spawn comum vir como elite.</summary>
        public static double EliteChance(World w)
        {
            double m = w.Time / 60;
            var E = B.EliteSpawn;
            if (m < E.FromMin && w.Stage == 1) return 0;
            return Math.Min(E.Cap, E.Base + E.PerMin * m) * AdaptiveFor(w, "elite");
        }

        /// <summary>Armadura plana do inimigo.</summary>
        public static double EnemyArmor(World w, EnemyDef def, int elite, double commonHp)
        {
            var A = B.Armor;
            double m = w.PowerMinutes();
            double ramp = Math.Max(0, Math.Min(1, (m - A.FromMin) / (A.FullAtMin - A.FromMin)));
            if (ramp <= 0) return 0;
            double cat = A.ByCategory.TryGetValue(def.Category, out var c) ? c : 1;
            double kind = def.Behavior == "boss" ? A.Boss : elite != 0 ? A.Elite : 1;
            return ramp * A.PctOfCommonHp * commonHp * cat * kind;
        }

        /// <summary>Elemento do dano que vem do slot (armas); itens e habilidades = 'none'.</summary>
        public static string ElementOfSlot(World w, int slot)
        {
            if (slot < 0 || slot >= w.Player.Weapons.Count) return "none";
            return B.WeaponElement.TryGetValue(w.Player.Weapons[slot].Def.Kind, out var el) ? el : "none";
        }

        public static double ResistOf(EnemyDef def, string el)
        {
            if (B.Resist.TryGetValue(def.Category, out var r) && r.TryGetValue(el, out var v)) return v;
            return 0;
        }

        /// <summary>Sorteia `n` afixos distintos para o elite `i`.</summary>
        public static void RollAffixes(World w, int i, int n)
        {
            var e = w.Enemies;
            int mask = 0;
            for (int k = 0; k < n; k++)
            {
                int a = AffixList[(int)Math.Floor(w.Rng.Next() * AffixList.Length)];
                for (int tries = 0; tries < 6 && (mask & a) != 0; tries++) a = AffixList[(int)Math.Floor(w.Rng.Next() * AffixList.Length)];
                mask |= a;
            }
            e.Affix[i] = mask;
            e.AffixT[i] = 2;
            if ((mask & AF_SHIELDED) != 0)
            {
                double sh = e.MaxHp[i] * B.Affixes.Shielded.ShieldPct;
                e.Shield[i] = sh;
                e.ShieldMax[i] = sh;
            }
        }

        /// <summary>Comportamento dos afixos (chamado no loop dos inimigos).</summary>
        public static void UpdateAffixes(World w, int i, double dt)
        {
            var e = w.Enemies;
            var AF = B.Affixes;
            int mask = e.Affix[i];
            if ((mask & AF_SHIELDED) != 0)
            {
                e.ShieldT[i] += dt;
                if (e.ShieldT[i] > AF.Shielded.RegenDelay && e.Shield[i] < e.ShieldMax[i])
                    e.Shield[i] = Math.Min(e.ShieldMax[i], e.Shield[i] + e.ShieldMax[i] * AF.Shielded.RegenPerSec * dt);
            }
            if (e.ImmuneT[i] > 0) e.ImmuneT[i] -= dt;
            e.AffixT[i] -= dt;
            if (e.AffixT[i] > 0) return;
            e.AffixT[i] = 0.5;
            if ((mask & AF_AURA) != 0)
            {
                int n = w.QueryEnemies(e.X[i], e.Z[i], AF.Aura.Radius);
                for (int k = 0; k < n; k++) e.BuffT[w.Qbuf[k]] = 0.8;
            }
            if ((mask & AF_WARDED) != 0)
            {
                e.WardT[i] -= 0.5;
                if (e.WardT[i] <= 0)
                {
                    e.WardT[i] = AF.Warded.Every;
                    e.ImmuneT[i] = AF.Warded.Duration;
                    w.Fx.Burst(e.X[i], e.Y[i] + 1.5, e.Z[i], 0xffd54f, 12, 5);
                }
            }
            if ((mask & AF_SUMMONER) != 0)
            {
                e.SummonT[i] -= 0.5;
                if (e.SummonT[i] <= 0)
                {
                    e.SummonT[i] = AF.Summoner.Every;
                    var def = EnemiesData.Enemies[e.Type[i]];
                    int sid = EnemiesData.EnemyIndex.TryGetValue(def.Summons ?? "ghoul", out var s) ? s : EnemiesData.EnemyIndex["ghoul"];
                    w.DeferSummon(sid, e.X[i], e.Z[i], AF.Summoner.Count);
                }
            }
        }

        /// <summary>Afixo Volátil: explosão telegrafada onde o elite morreu.</summary>
        public static void OnAffixDeath(World w, int i, TelegraphSpawner spawnTelegraph)
        {
            var e = w.Enemies;
            var V = B.Affixes.Volatile;
            if ((e.Affix[i] & AF_VOLATILE) != 0)
                spawnTelegraph(e.X[i], e.Z[i], V.Radius, V.Delay, e.Dmg[i] * V.DmgMult, 0xff6d00, (int)VfxData.Vfx.Slam);
        }

        /// <summary>Dano depois das defesas do inimigo. Retorna o dano na vida.</summary>
        public static double Mitigate(World w, int i, double dmg, int slot, bool direct)
        {
            var e = w.Enemies;
            if (e.ImmuneT[i] > 0) return 0;
            var def = EnemiesData.Enemies[e.Type[i]];
            double res = ResistOf(def, ElementOfSlot(w, slot));
            if (res != 0 && !double.IsNaN(res)) dmg *= 1 - res;
            if (direct && e.Armor[i] > 0) dmg = Math.Max(dmg * B.Armor.MinFrac, dmg - e.Armor[i]);
            if (e.BuffT[i] > 0) dmg *= B.Affixes.Aura.DmgTaken;
            if (e.Shield[i] > 0)
            {
                double a = Math.Min(e.Shield[i], dmg);
                e.Shield[i] -= a;
                e.ShieldT[i] = 0;
                w.RecentDmg += a;
                dmg -= a;
            }
            return dmg;
        }
    }
}
