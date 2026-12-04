// Paridade do núcleo: os valores esperados vêm do código TypeScript (tests/core.parity.ts).
using System;
using System.Collections.Generic;
using Hordefall.Sim.Core;
using Hordefall.Sim.Tests.Fixtures;
using NUnit.Framework;

namespace Hordefall.Sim.Tests
{
    public class CoreParityTests
    {
        [Test]
        public void Rng_SequenciasIguaisAoTypeScript()
        {
            for (int s = 0; s < CoreFixtures.Seeds.Length; s++)
            {
                var r = new Rng(CoreFixtures.Seeds[s]);
                double[] seq = CoreFixtures.RngSeqs[s];
                for (int i = 0; i < seq.Length; i++)
                    Assert.AreEqual(seq[i], r.Next(), $"seed {CoreFixtures.Seeds[s]}, índice {i}");
            }
        }

        [Test]
        public void Rng_RangeIntChancePickShuffle()
        {
            var r = new Rng(2024);
            var exp = CoreFixtures.RngMixed;
            int k = 0;
            var pickFrom = new double[] { 10, 20, 30, 40, 50, 60, 70 };
            for (int i = 0; i < 40; i++)
            {
                Assert.AreEqual(exp[k++], r.Range(-3.5, 9.25), $"range {i}");
                Assert.AreEqual(exp[k++], (double)r.Int(-5, 17), $"int {i}");
                Assert.AreEqual(exp[k++], r.Chance(0.3) ? 1.0 : 0.0, $"chance {i}");
                Assert.AreEqual(exp[k++], r.Pick(pickFrom), $"pick {i}");
            }
            var arr = new List<int>();
            for (int i = 0; i < 25; i++) arr.Add(i);
            r.Shuffle(arr);
            for (int i = 0; i < 25; i++) Assert.AreEqual(exp[k++], (double)arr[i], $"shuffle {i}");
            Assert.AreEqual(exp[k++], (double)r.State, "estado final");
        }

        [Test]
        public void WeightedIndex_IgualAoTypeScript()
        {
            for (int i = 0; i < CoreFixtures.WeightR.Length; i++)
                Assert.AreEqual(CoreFixtures.WeightExpected[i],
                    RngUtil.WeightedIndex(CoreFixtures.WeightSets[i], CoreFixtures.WeightR[i]), $"caso {i}");
        }

        [Test]
        public void HashString_IgualAoTypeScript()
        {
            for (int i = 0; i < CoreFixtures.HashInputs.Length; i++)
                Assert.AreEqual(CoreFixtures.HashExpected[i], RngUtil.HashString(CoreFixtures.HashInputs[i]), $"'{CoreFixtures.HashInputs[i]}'");
        }

        static Modifier ToMod(object[] row)
        {
            var stat = (StatId)Enum.Parse(typeof(StatId), (string)row[0]);
            return new Modifier(stat,
                (bool)row[1] ? (double)row[2] : (double?)null,
                (bool)row[3] ? (double)row[4] : (double?)null,
                (bool)row[5] ? (double)row[6] : (double?)null);
        }

        static List<Modifier> AllMods()
        {
            var list = new List<Modifier>();
            foreach (var row in CoreFixtures.Mods) list.Add(ToMod(row));
            return list;
        }

        [Test]
        public void ComputeStat_IgualAoTypeScript()
        {
            var mods = AllMods();
            var b = StatBlock.Base();
            for (int i = 0; i < StatBlock.Count; i++)
                Assert.AreEqual(CoreFixtures.ComputeExpected[i], Stats.ComputeStat(b[(StatId)i], mods, (StatId)i), ((StatId)i).ToString());
        }

        [Test]
        public void StatSheet_IgualAoTypeScript()
        {
            var mods = AllMods();
            var sheet = new StatSheet();
            int snap = 0;
            for (int i = 0; i < mods.Count; i += 6)
            {
                sheet.Add(mods.GetRange(i, Math.Min(6, mods.Count - i)));
                var exp = CoreFixtures.SheetSnapshots[snap++];
                for (int s = 0; s < StatBlock.Count; s++)
                    Assert.AreEqual(exp[s], sheet.Get((StatId)s), $"passo {snap}, {(StatId)s}");
            }
        }

        [Test]
        public void ScaleModifier_IgualAoTypeScript()
        {
            var mods = AllMods();
            for (int i = 0; i < CoreFixtures.Scaled.Length; i++)
            {
                var got = Stats.ScaleModifier(mods[i], 0.37);
                var exp = ToMod(CoreFixtures.Scaled[i]);
                Assert.AreEqual(exp.Stat, got.Stat);
                Assert.AreEqual(exp.Flat, got.Flat, $"flat {i}");
                Assert.AreEqual(exp.Pct, got.Pct, $"pct {i}");
                Assert.AreEqual(exp.Mult, got.Mult, $"mult {i}");
            }
        }

        [Test]
        public void SoftCap_IgualAoTypeScript()
        {
            foreach (var c in CoreFixtures.SoftCaps)
                Assert.AreEqual(c[3], Stats.SoftCap(c[0], c[1], c[2]), 1e-12, $"softCap({c[0]}, {c[1]}, {c[2]})");
        }

        [Test]
        public void SpatialHash_ConsultasIguaisAoTypeScript()
        {
            int cap = CoreFixtures.SpatialXs.Length;
            var xs = new float[cap];
            var zs = new float[cap];
            var alive = new byte[cap];
            for (int i = 0; i < cap; i++)
            {
                xs[i] = (float)CoreFixtures.SpatialXs[i];
                zs[i] = (float)CoreFixtures.SpatialZs[i];
                alive[i] = (byte)CoreFixtures.SpatialAlive[i];
            }
            var hash = new SpatialHash(4, -64, -64, 128, 128, cap);
            hash.Build(cap, xs, zs, alive);
            var output = new int[64];
            for (int q = 0; q < CoreFixtures.SpatialQueries.Length; q++)
            {
                var qq = CoreFixtures.SpatialQueries[q];
                int n = hash.Query(qq[0], qq[1], qq[2], output);
                var exp = CoreFixtures.SpatialResults[q];
                Assert.AreEqual(exp.Length, n, $"consulta {q}: quantidade");
                for (int i = 0; i < n; i++) Assert.AreEqual(exp[i], output[i], $"consulta {q}, item {i}");
            }
        }

        [Test]
        public void Slots_MesmaSequenciaDeAlocacao()
        {
            var slots = new Slots(16);
            var sl = new Rng(5);
            var log = new List<int>();
            for (int i = 0; i < 80; i++)
            {
                if (sl.Chance(0.6)) log.Add(slots.Alloc());
                else
                {
                    int j = sl.Int(0, 15);
                    slots.Release(j);
                    log.Add(-100 - j);
                }
            }
            log.Add(slots.Count);
            log.Add(slots.AliveCount);
            Assert.AreEqual(CoreFixtures.SlotLog.Length, log.Count);
            for (int i = 0; i < log.Count; i++) Assert.AreEqual(CoreFixtures.SlotLog[i], log[i], $"passo {i}");
        }
    }
}
