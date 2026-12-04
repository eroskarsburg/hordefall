// Paridade do mundo inteiro: o mesmo roteiro de entrada e escolhas de tests/world.parity.ts é repetido
// no C# e cada fotografia do estado precisa bater bit a bit com a do TypeScript.
using System;
using System.Collections.Generic;
using System.Globalization;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using Hordefall.Sim.Game;
using Hordefall.Sim.Tests.Fixtures;
using NUnit.Framework;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Tests
{
    public static class WorldScript
    {
        /// <summary>Entrada do roteiro no tick n (mesma fórmula do TypeScript).</summary>
        public static InputFrame Input(int n)
        {
            double ang = n * 0.004 + M.Sin(n * 0.0013) * 2;
            bool stop = n % 1500 >= 1380;
            return new InputFrame
            {
                Mx = stop ? 0 : M.Sin(ang),
                Mz = stop ? 0 : M.Cos(ang),
                Jump = n % 97 == 0,
                JumpHeld = n % 97 < 20,
                Dash = n % 263 == 0,
                DashHeld = n % 263 < 40 && n % 500 > 250,
                SlideHeld = n % 410 < 60,
                Interact = n % 31 == 0,
                Ability = n % 900 == 450,
                AimX = M.Sin(n * 0.01),
                AimZ = M.Cos(n * 0.01),
            };
        }

        public static void Choose(World w, int c)
        {
            switch (w.State)
            {
                case WorldState.LevelUp:
                    if (c % 7 == 3) w.Reroll();
                    else if (c % 11 == 5) w.Banish(1);
                    else if (c % 13 == 6) w.Skip();
                    else w.Choose(c % Math.Max(1, w.Options.Count));
                    break;
                case WorldState.Shrine:
                    w.Choose(c % Math.Max(1, w.Options.Count));
                    break;
                case WorldState.Merchant:
                    if (c % 2 == 0) w.Choose(c % 3);
                    else w.CloseMerchant();
                    break;
                case WorldState.Victory:
                    w.ContinueEndless();
                    break;
            }
        }

        static uint F32Hash(F32 arr, byte[] alive, int count)
        {
            uint h = 0x811c9dc5;
            for (int i = 0; i < count; i++)
            {
                if (alive[i] == 0) continue;
                h = unchecked((h ^ (uint)i) * 16777619u);
                h = unchecked((h ^ (uint)BitConverter.SingleToInt32Bits(arr.A[i])) * 16777619u);
            }
            return h;
        }

        public static double[] Snapshot(World w, int n)
        {
            var p = w.Player;
            var e = w.Enemies;
            var pr = w.Proj;
            var g = w.Pickups;
            var a = w.Areas;
            double items = 0;
            for (int i = 0; i < w.ItemCounts.Length; i++) items += w.ItemCounts[i];
            return new double[]
            {
                n, w.Time, (int)w.State, w.Stage, p.X, p.Y, p.Z, p.Vx, p.Vy, p.Vz, p.Hp, p.Xp, p.Level, p.Gold, p.Kills,
                e.S.AliveCount, pr.S.AliveCount, g.S.AliveCount, a.S.AliveCount, w.Rng.State,
                F32Hash(e.X, e.S.Alive, e.S.Count), F32Hash(e.Hp, e.S.Alive, e.S.Count), F32Hash(pr.X, pr.S.Alive, pr.S.Count),
                F32Hash(g.Z, g.S.Alive, g.S.Count), F32Hash(a.R, a.S.Alive, a.S.Count),
                w.Adaptive, w.PowerIndex, w.Spawner.Director, w.ChestsOpened, w.Evolutions, p.Weapons.Count, p.Passives.Count,
                items, w.Bosses.Count, w.DamageTaken, w.DpsEma,
            };
        }

        public static bool ShouldSnap(int n) => n < 600 ? n % 10 == 0 : n < 14400 ? n % 60 == 0 : n % 180 == 0;
    }

    public class WorldParityTests
    {
        static void Run(int k)
        {
            var (header, snapsText) = WorldFixtures.Runs[k];
            var h = header.Split('|');
            string name = h[0];
            var cfg = new RunSetup
            {
                Seed = double.Parse(h[1], CultureInfo.InvariantCulture),
                Character = CharactersData.CharacterById[h[2]],
                Nightmare = double.Parse(h[4], CultureInfo.InvariantCulture),
                Revives = double.Parse(h[5], CultureInfo.InvariantCulture),
                Movetest = h[7] == "1",
            };
            int ticks = int.Parse(h[3], CultureInfo.InvariantCulture);
            var actions = new List<(int at, string act)>();
            if (h[8].Length > 0)
                foreach (var part in h[8].Split(';'))
                {
                    var kv = part.Split(':');
                    actions.Add((int.Parse(kv[0], CultureInfo.InvariantCulture), kv[1]));
                }

            var expected = new List<double[]>();
            foreach (var line in snapsText.Split('\n'))
            {
                if (line.Length == 0) continue;
                var parts = line.Split(' ');
                var row = new double[parts.Length];
                for (int i = 0; i < parts.Length; i++) row[i] = double.Parse(parts[i], CultureInfo.InvariantCulture);
                expected.Add(row);
            }

            var w = new World(cfg) { GodMode = h[6] == "1" };
            int choices = 0, snap = 0;
            for (int n = 0; n < ticks; n++)
            {
                foreach (var (at, act) in actions)
                {
                    if (at != n) continue;
                    if (act == "arena") w.EnterArena();
                    else if (act == "advance")
                    {
                        w.PortalState = "open";
                        w.AdvanceStage();
                    }
                    else if (act == "endless") w.Time = w.Duration - 1;
                    else if (act == "evolve")
                    {
                        var inst = w.Player.Weapons.Find(x => x.Def.Evolution != null);
                        if (inst != null)
                        {
                            inst.Level = inst.Def.MaxLevel;
                            string req = inst.Def.Evolution.Requires;
                            if (!w.Player.Passives.Exists(q => q.Id == req)) w.ApplyOption(new UpgradeOption { Type = "newPassive", Id = req, Rarity = 0 });
                        }
                        w.AddChest(w.Player.X, w.Player.Z, true, "gold");
                        w.OpenChest(w.Terrain.Chests.Count - 1);
                    }
                }
                if (w.State != WorldState.Playing && w.State != WorldState.Dead) WorldScript.Choose(w, choices++);
                w.Step(WorldScript.Input(n));
                if (!WorldScript.ShouldSnap(n)) continue;
                var got = WorldScript.Snapshot(w, n);
                var exp = expected[snap++];
                for (int f = 0; f < exp.Length; f++)
                {
                    if (BitConverter.DoubleToInt64Bits(exp[f]) != BitConverter.DoubleToInt64Bits(got[f]) && !(exp[f] == 0 && got[f] == 0))
                        Assert.Fail($"{name}: tick {n}, campo '{WorldFixtures.Fields[f]}': esperado {exp[f].ToString("R", CultureInfo.InvariantCulture)}, obtido {got[f].ToString("R", CultureInfo.InvariantCulture)}");
                }
            }
            Assert.AreEqual(expected.Count, snap, name + ": número de fotos");
        }

        [Test] public void Run_kael_12min() => Run(0);
        [Test] public void Run_renato_10min() => Run(1);
        [Test] public void Run_mira_pesadelo() => Run(2);
        [Test] public void Run_lys_morre() => Run(3);
        [Test] public void Run_duda_atos() => Run(4);
        [Test] public void Run_brann_arena() => Run(5);
        [Test] public void Run_pista() => Run(6);
    }
}
