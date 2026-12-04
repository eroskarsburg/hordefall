// Paridade do conteúdo: dados gerados (ContentData.g.cs) e funções portadas (ContentLogic.cs)
// contra os valores do TypeScript (tests/content-logic.parity.ts).
using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using Hordefall.Sim.Tests.Fixtures;
using NUnit.Framework;

namespace Hordefall.Sim.Tests
{
    public class ContentParityTests
    {
        const double Rel = 1e-12;

        static void Near(double expected, double actual, string msg)
        {
            double tol = Rel * Math.Max(1, Math.Abs(expected));
            if (Math.Abs(expected - actual) > tol) Assert.Fail($"{msg}: esperado {expected:R}, obtido {actual:R}");
        }

        sealed class Fp { public int Nums, Strs, Len, T, F; public double Sum; }

        static void Walk(object v, Fp fp)
        {
            switch (v)
            {
                case null: return;
                case double x: fp.Nums++; fp.Sum += x; return;
                case string s: fp.Strs++; fp.Len += s.Length; return;
                case bool b: if (b) fp.T++; else fp.F++; return;
                case Enum e: fp.Strs++; fp.Len += e.ToString().Length; return;
                case IDictionary dict: foreach (var x in dict.Values) Walk(x, fp); return;
                case IEnumerable list: foreach (var x in list) Walk(x, fp); return;
            }
            foreach (var f in v.GetType().GetFields(BindingFlags.Public | BindingFlags.Instance)) Walk(f.GetValue(v), fp);
        }

        [Test]
        public void Dados_ImpressaoDigitalIgualAoTypeScript()
        {
            var asm = typeof(BalanceData).Assembly;
            var expectedNames = new HashSet<string>();
            foreach (var e in ContentFixtures.Fingerprints)
            {
                var type = asm.GetType("Hordefall.Sim.Content." + e.cls);
                Assert.IsTrue(type != null, "classe ausente: " + e.cls);
                var field = type.GetField(e.field, BindingFlags.Public | BindingFlags.Static);
                Assert.IsTrue(field != null, $"campo ausente: {e.cls}.{e.field}");
                expectedNames.Add(e.cls + "." + e.field);
                var fp = new Fp();
                Walk(field.GetValue(null), fp);
                string w = $"{e.cls}.{e.field}";
                Assert.AreEqual(e.nums, fp.Nums, w + " (números)");
                Near(e.sum, fp.Sum, w + " (soma)");
                Assert.AreEqual(e.strs, fp.Strs, w + " (textos)");
                Assert.AreEqual(e.len, fp.Len, w + " (tamanho dos textos)");
                Assert.AreEqual(e.t, fp.T, w + " (true)");
                Assert.AreEqual(e.f, fp.F, w + " (false)");
            }
            // Nenhum campo público a mais nas classes *Data.
            foreach (var cls in ContentFixtures.Fingerprints.Select(e => e.cls).Distinct())
                foreach (var f in asm.GetType("Hordefall.Sim.Content." + cls).GetFields(BindingFlags.Public | BindingFlags.Static))
                    Assert.IsTrue(expectedNames.Contains(cls + "." + f.Name), "campo a mais: " + cls + "." + f.Name);
        }

        [Test]
        public void Balance_Curvas()
        {
            var ms = ContentFixtures.Minutes;
            for (int i = 0; i < ms.Length; i++)
            {
                Near(ContentFixtures.ExpectedDps[i], BalanceData.ExpectedDps(ms[i]), $"ExpectedDps({ms[i]})");
                Assert.AreEqual(ContentFixtures.PressureAt[i], BalanceData.PressureAt(ms[i]), $"PressureAt({ms[i]})");
            }
            for (int n = 0; n < ContentFixtures.PowerOffsetForStage.Length; n++)
                Assert.AreEqual(ContentFixtures.PowerOffsetForStage[n], BalanceData.PowerOffsetForStage(n), $"PowerOffsetForStage({n})");
            for (int n = 0; n < ContentFixtures.XpForLevelFormula.Length; n++)
            {
                Assert.AreEqual(ContentFixtures.XpForLevelFormula[n], BalanceData.XpForLevelFormula(n), $"XpForLevelFormula({n})");
                Assert.AreEqual(ContentFixtures.XpForLevel[n], WavesData.XpForLevel(n), $"XpForLevel({n})");
            }
        }

        [Test]
        public void Stages_MarcasEDefinicoes()
        {
            for (int s = 1; s <= 3; s++)
                for (int i = 0; i < ContentFixtures.Fracs.Length; i++)
                    Assert.AreEqual(ContentFixtures.MarkSec[s - 1][i], StagesData.MarkSec(s, ContentFixtures.Fracs[i]), $"MarkSec({s}, {ContentFixtures.Fracs[i]})");
            int[] ns = { -2, -1, 0, 1, 2, 3, 4, 9 };
            for (int i = 0; i < ns.Length; i++)
                Assert.AreEqual(ContentFixtures.StageDefIndex[i], Array.IndexOf(StagesData.Stages, StagesData.StageDef(ns[i])), $"StageDef({ns[i]})");
        }

        static WaveSegment[] Table(int i) => i == 0 ? WavesData.Waves : i == 1 ? WavesData.WavesAct2 : WavesData.WavesAct3;

        [Test]
        public void Waves_SegmentosEVidaMedia()
        {
            for (int t = 0; t < 3; t++)
            {
                var tab = Table(t);
                for (int i = 0; i < ContentFixtures.SegMinutes.Length; i++)
                    Assert.AreEqual(ContentFixtures.SegmentAt[t][i], Array.IndexOf(tab, WavesData.SegmentAt(ContentFixtures.SegMinutes[i], tab)), $"SegmentAt tabela {t}, minuto {ContentFixtures.SegMinutes[i]}");
                for (int s = 0; s < tab.Length; s++)
                    Assert.AreEqual(ContentFixtures.SegmentAvgHp[t][s], WavesData.SegmentAvgHp(tab[s]), $"SegmentAvgHp tabela {t}, segmento {s}");
            }
        }

        [Test]
        public void Waves_EscalaDosInimigos()
        {
            foreach (var c in ContentFixtures.EnemyScaling)
            {
                var ctx = new ScalingCtx { Waves = Table((int)c[0]), T = c[1], PlayerLevel = c[2], EndlessSec = c[3], HpMult = c[4], DmgMult = c[5], PowerOffsetSec = c[6] };
                var (hp, dmg) = WavesData.EnemyScaling(ctx);
                Near(c[7], hp, $"hp t={c[1]}");
                Near(c[8], dmg, $"dmg t={c[1]}");
            }
        }

        [Test]
        public void Enemies_Meta()
        {
            for (int i = 0; i < EnemiesData.Enemies.Length; i++)
                Assert.AreEqual(ContentFixtures.IsBossLike[i], EnemiesData.IsBossLike(EnemiesData.Enemies[i]), EnemiesData.Enemies[i].Id);
            for (int s = 0; s < MetaData.Shop.Length; s++)
                for (int l = 0; l < ContentFixtures.ShopCost[s].Length; l++)
                    Assert.AreEqual(ContentFixtures.ShopCost[s][l], MetaData.ShopCost(MetaData.Shop[s], l), $"ShopCost {MetaData.Shop[s].Id} nível {l}");
            foreach (var e in ContentFixtures.EssenceFromRun)
                Assert.AreEqual(e[4], MetaData.EssenceFromRun(e[0], e[1], e[2], e[3] != 0), $"EssenceFromRun({e[0]}, {e[1]}, {e[2]}, {e[3]})");
        }

        [Test]
        public void Conquistas_Checks()
        {
            CollectionAssertSame(ContentFixtures.AchievementIds, AchievementsData.Achievements.Select(a => a.Id).ToArray());
            foreach (var (n, exp) in ContentFixtures.Achievements)
            {
                var r = new RunSummary
                {
                    Seconds = n[0], Kills = n[1], Level = n[2], Gold = n[3], MaxGold = n[4], Won = n[5] != 0, MinibossKilled = n[6] != 0,
                    Evolutions = n[7], Villains = n[8], ReaperKilled = n[9] != 0, Acts = n[10], Stage = n[11], Nightmare = n[12], Items = n[13],
                };
                if (n[14] >= 0) r.KillsByEnemy["mimic"] = n[14];
                if (n[15] >= 0) r.KillsByWeapon["sun_halo"] = n[15];
                if (n[16] >= 0) r.KillsByWeapon["solar_crown"] = n[16];
                for (int i = 0; i < exp.Length; i++)
                    Assert.AreEqual(exp[i], AchievementsData.Check(ContentFixtures.AchievementIds[i], r), ContentFixtures.AchievementIds[i]);
            }
        }

        static void CollectionAssertSame(string[] a, string[] b)
        {
            Assert.AreEqual(a.Length, b.Length, "quantidade de conquistas");
            for (int i = 0; i < a.Length; i++) Assert.AreEqual(a[i], b[i], $"conquista {i}");
        }
    }
}
