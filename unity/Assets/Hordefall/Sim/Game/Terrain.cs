// Port de src/game/terrain.ts — terreno procedural: heightmap, biomas, obstáculos, baús, santuários, locais e covis.
using System;
using System.Collections.Generic;
using Hordefall.Sim.Core;
using B = Hordefall.Sim.Content.BalanceData;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    public sealed class Obstacle
    {
        public double X, Z, R, H, Rot;
        /// <summary>OB_*</summary>
        public int Kind;
    }

    /// <summary>wood · iron · gold · blood · mimic · elite</summary>
    public sealed class Chest
    {
        public double X, Z, Cost;
        public bool Opened, Free;
        public string Kind;
    }

    /// <summary>power · greed · curse</summary>
    public sealed class Shrine
    {
        public double X, Z, R, Charge;
        public string Kind;
        public bool Used;
    }

    /// <summary>campfire · altar · merchant</summary>
    public sealed class Site
    {
        public double X, Z, Charge;
        public string Kind;
        public List<UpgradeOption> Offers;
        public bool Used;
    }

    public sealed class Lair
    {
        public double X, Z;
        public string Villain;
        /// <summary>0 adormecido, 1 desperto, 2 limpo</summary>
        public int State;
    }

    public sealed class Plateau
    {
        public double X, Z, R, H, Ramp;
    }

    public struct Vec2
    {
        public double X, Z;
        public Vec2(double x, double z) { X = x; Z = z; }
    }

    /// <summary>Ruído de valor 2D com reticulado aleatório.</summary>
    sealed class ValueNoise
    {
        const int N = 256;
        readonly F32 v = new F32(N * N);

        public ValueNoise(Rng rng)
        {
            for (int i = 0; i < v.Length; i++) v[i] = rng.Next() * 2 - 1;
        }

        double At(double ix, double iz)
        {
            double a = ((iz % N) + N) % N, b = ((ix % N) + N) % N;
            return v[(int)(a * N + b)];
        }

        public double Sample(double x, double z)
        {
            double ix = Math.Floor(x), iz = Math.Floor(z);
            double fx = TerrainMath.Smooth(x - ix), fz = TerrainMath.Smooth(z - iz);
            double a = At(ix, iz), b = At(ix + 1, iz), c = At(ix, iz + 1), d = At(ix + 1, iz + 1);
            return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
        }
    }

    public static class TerrainMath
    {
        public static double Smooth(double t) => t * t * (3 - 2 * t);
        public static double Smoothstep(double a, double b, double x)
        {
            double t = Math.Min(1, Math.Max(0, (x - a) / (b - a)));
            return Smooth(t);
        }
    }

    public sealed class Terrain
    {
        public const double MapAreaScale = 0.5;
        public static readonly double MapHalf = M.Round(345 * Math.Sqrt(MapAreaScale));
        public static readonly double PlayHalf = MapHalf - 10;
        public static int ByArea(double n) => (int)Math.Max(1, M.Round(n * MapAreaScale));

        public const int OB_ROCK = 0, OB_TREE = 1, OB_PILLAR = 2, OB_GRAVE = 3, OB_CRYPT = 4, OB_STATUE = 5, OB_CAIRN = 6, OBSTACLE_KINDS = 7;

        public static readonly Dictionary<int, string[]> LairVillains = new Dictionary<int, string[]>
        {
            [1] = new[] { "butcher", "bride", "witch" },
            [2] = new[] { "flayed_lord", "cinder_witch", "reaper" },
            [3] = new[] { "butcher", "witch", "reaper" },
        };

        /// <summary>Altura da superfície da água/lava.</summary>
        public const double LiquidY = -3.4;

        /// <summary>Amostras por eixo (1 por unidade).</summary>
        public readonly int N = (int)(MapHalf * 2 + 1);
        public readonly F32 Heights;
        public readonly List<Obstacle> Obstacles = new List<Obstacle>();
        public readonly List<Chest> Chests = new List<Chest>();
        public readonly List<Shrine> Shrines = new List<Shrine>();
        public readonly List<Site> Sites = new List<Site>();
        public readonly List<Lair> Lairs = new List<Lair>();
        public readonly List<Plateau> Plateaus = new List<Plateau>();
        readonly List<int>[] grid;
        const double GridCell = 10;
        readonly int gridCols;
        readonly ValueNoise biomeNoise;

        public readonly int Stage;
        public readonly bool Abyss;
        /// <summary>run · movetest · arena</summary>
        public readonly string Layout;
        /// <summary>Portal do chefe (null na pista de movimento e na arena).</summary>
        public Vec2? Portal;

        struct Taken { public double X, Z, R; }

        public Terrain(Rng rng, int stage = 1, string layout = "run")
        {
            Stage = stage;
            Layout = layout;
            Abyss = stage == 2 && layout == "run";
            bool abyss = Abyss;
            var noise = new ValueNoise(rng);
            biomeNoise = new ValueNoise(rng);
            var ridgeNoise = new ValueNoise(rng);
            gridCols = (int)Math.Ceiling((MapHalf * 2) / GridCell);
            grid = new List<int>[gridCols * gridCols];
            for (int i = 0; i < grid.Length; i++) grid[i] = new List<int>();

            if (layout != "run")
            {
                Heights = new F32(N * N);
                for (int iz = 0; iz < N; iz++)
                    for (int ix = 0; ix < N; ix++)
                        Heights[iz * N + ix] = layout == "arena" ? ArenaHeight(ix - MapHalf, iz - MapHalf) : MoveTestHeight(ix - MapHalf, iz - MapHalf);
                return;
            }

            for (int i = 0; i < ByArea(abyss ? 22 : 16); i++)
            {
                double a = rng.Range(0, Math.PI * 2);
                double d = rng.Range(70, PlayHalf - 45);
                double px = M.Cos(a) * d, pz = M.Sin(a) * d;
                double pr = rng.Range(13, 26), ph = rng.Range(6.5, 12), ramp = rng.Range(0, Math.PI * 2);
                Plateaus.Add(new Plateau { X = px, Z = pz, R = pr, H = ph, Ramp = ramp });
            }

            Heights = new F32(N * N);
            for (int iz = 0; iz < N; iz++)
            {
                for (int ix = 0; ix < N; ix++)
                {
                    double x = ix - MapHalf;
                    double z = iz - MapHalf;
                    double h =
                        noise.Sample(x / 95, z / 95) * 13 +
                        noise.Sample(x / 34 + 50, z / 34 + 50) * 4.5 +
                        noise.Sample(x / 11 + 100, z / 11 + 100) * 0.8;
                    double mountMask = TerrainMath.Smoothstep(0.05, 0.4, ridgeNoise.Sample(x / 170 + 9, z / 170 - 4));
                    if (mountMask > 0)
                    {
                        double rn = 1 - Math.Abs(ridgeNoise.Sample(x / 62, z / 62));
                        h += rn * rn * rn * (abyss ? 40 : 30) * mountMask;
                    }
                    double rv = 1 - Math.Abs(noise.Sample(x / 58 + 200, z / 58 - 70));
                    double ravMask = TerrainMath.Smoothstep(-0.1, 0.3, ridgeNoise.Sample(x / 140 - 30, z / 140 + 60));
                    h -= TerrainMath.Smoothstep(0.9, 0.985, rv) * 9 * ravMask;
                    foreach (var m in Plateaus)
                    {
                        double dx = x - m.X;
                        double dz = z - m.Z;
                        if (Math.Abs(dx) > m.R * 2 || Math.Abs(dz) > m.R * 2) continue;
                        double d = M.Hypot(dx, dz);
                        double da = Math.Abs(M.Atan2(dz, dx) - m.Ramp) % (Math.PI * 2);
                        if (da > Math.PI) da = Math.PI * 2 - da;
                        double rampW = TerrainMath.Smoothstep(0.42, 0.18, da);
                        double outer = m.R * (1 + rampW * 1.1);
                        double inner = m.R * 0.86;
                        double top = m.H + noise.Sample(x / 9 + 300, z / 9) * 0.35;
                        double k = 1 - TerrainMath.Smoothstep(inner, outer, d);
                        if (k > 0) h = Math.Max(h, h * (1 - k) + (h * 0.3 + top) * k);
                    }
                    double sw = Swampness(x, z);
                    if (sw > 0) h = h * (1 - sw * 0.75) - sw * 3.2;
                    double dc = M.Hypot(x, z);
                    h *= TerrainMath.Smoothstep(12, 55, dc);
                    h += TerrainMath.Smoothstep(PlayHalf - 45, MapHalf, Math.Max(Math.Abs(x), Math.Abs(z))) * 38;
                    Heights[iz * N + ix] = h;
                }
            }

            if (abyss)
                for (int i = 0; i < Heights.Length; i++)
                    if (Heights[i] < LiquidY - 0.12) Heights[i] = LiquidY - 0.12;

            var taken = new List<Taken>();
            bool Free(double x, double z, double r)
            {
                if (M.Hypot(x, z) < 14 + r) return false;
                if (SlopeAt(x, z) > 0.75) return false;
                if (Abyss && Swampness(x, z) > 0.25) return false;
                foreach (var t in taken)
                    if (Math.Abs(t.X - x) < t.R + r + 1.5 && M.Hypot(t.X - x, t.Z - z) < t.R + r + 1.5) return false;
                return true;
            }
            Vec2? Place(double r, int tries = 30, double minD = 0)
            {
                for (int k = 0; k < tries; k++)
                {
                    double x = rng.Range(-PlayHalf + 8, PlayHalf - 8);
                    double z = rng.Range(-PlayHalf + 8, PlayHalf - 8);
                    if (minD != 0 && M.Hypot(x, z) < minD) continue;
                    if (Free(x, z, r))
                    {
                        taken.Add(new Taken { X = x, Z = z, R = r });
                        return new Vec2(x, z);
                    }
                }
                return null;
            }

            for (int k = 0; k < Plateaus.Count; k++)
            {
                var m = Plateaus[k];
                if (k % 2 == 0)
                {
                    Chests.Add(new Chest { X = m.X, Z = m.Z, Cost = 0, Kind = k % 4 == 0 ? "gold" : "blood" });
                    taken.Add(new Taken { X = m.X, Z = m.Z, R = 3 });
                }
                else if (k % 4 == 1)
                {
                    Shrines.Add(new Shrine { X = m.X, Z = m.Z, R = 3.5, Kind = "power" });
                    taken.Add(new Taken { X = m.X, Z = m.Z, R = 5 });
                }
            }

            double lairAngle = rng.Range(0, Math.PI * 2);
            var lairs = LairVillains[Math.Min(3, stage)];
            for (int k = 0; k < lairs.Length; k++)
            {
                double a = lairAngle + ((double)k / lairs.Length) * Math.PI * 2 + rng.Range(-0.3, 0.3);
                double d = rng.Range(PlayHalf * 0.55, PlayHalf - 40);
                double x = M.Cos(a) * d;
                double z = M.Sin(a) * d;
                taken.Add(new Taken { X = x, Z = z, R = 12 });
                Lairs.Add(new Lair { X = x, Z = z, Villain = lairs[k], State = 0 });
            }

            for (int k = 0; k < 60 && Portal == null; k++)
            {
                double a = rng.Range(0, Math.PI * 2);
                double d = rng.Range(B.Run.PortalDist[0], B.Run.PortalDist[1]);
                double x = M.Cos(a) * d;
                double z = M.Sin(a) * d;
                if (Free(x, z, 7) && SlopeAt(x, z) < 0.3)
                {
                    taken.Add(new Taken { X = x, Z = z, R = 9 });
                    Portal = new Vec2(x, z);
                }
            }
            if (Portal == null) Portal = new Vec2(B.Run.PortalDist[0], 0);

            var shrineKinds = new List<string>();
            for (int i = 0; i < ByArea(9); i++) shrineKinds.Add("power");
            for (int i = 0; i < ByArea(5); i++) shrineKinds.Add("greed");
            for (int i = 0; i < ByArea(6); i++) shrineKinds.Add("curse");
            foreach (var kind in shrineKinds)
            {
                var p = Place(5);
                if (p.HasValue) Shrines.Add(new Shrine { X = p.Value.X, Z = p.Value.Z, R = 3.5, Kind = kind });
            }
            for (int i = 0; i < ByArea(10); i++)
            {
                var p = Place(3, 30, 30);
                if (p.HasValue) Sites.Add(new Site { X = p.Value.X, Z = p.Value.Z, Kind = "campfire", Charge = B.Sites.CampfireCharge });
            }
            for (int i = 0; i < ByArea(8); i++)
            {
                var p = Place(3, 30, 40);
                if (p.HasValue) Sites.Add(new Site { X = p.Value.X, Z = p.Value.Z, Kind = "altar" });
            }
            for (int i = 0; i < ByArea(B.Merchant.Count); i++)
            {
                var p = Place(3, 30, 35);
                if (p.HasValue) Sites.Add(new Site { X = p.Value.X, Z = p.Value.Z, Kind = "merchant" });
            }

            string ChestRoll()
            {
                double r = rng.Next();
                return r < 0.34 ? "wood" : r < 0.68 ? "iron" : r < 0.8 ? "gold" : r < 0.9 ? "blood" : "mimic";
            }
            for (int i = 0; i < ByArea(48); i++)
            {
                var p = Place(2);
                if (p.HasValue) Chests.Add(new Chest { X = p.Value.X, Z = p.Value.Z, Cost = 0, Kind = i < 4 ? "wood" : ChestRoll() });
            }

            for (int i = 0; i < ByArea(1300); i++)
            {
                double x = rng.Range(-PlayHalf + 8, PlayHalf - 8);
                double z = rng.Range(-PlayHalf + 8, PlayHalf - 8);
                string biome = BiomeAt(x, z);
                double u = rng.Next();
                int kind;
                if (biome == "cemetery") kind = u < 0.55 ? OB_GRAVE : u < 0.63 ? OB_CRYPT : u < 0.72 ? OB_STATUE : u < 0.87 ? OB_TREE : OB_ROCK;
                else if (biome == "forest") kind = u < 0.72 ? OB_TREE : u < 0.9 ? OB_ROCK : OB_CAIRN;
                else if (biome == "swamp")
                {
                    if (rng.Next() < 0.5) continue;
                    kind = u < 0.55 ? OB_TREE : u < 0.75 ? OB_ROCK : OB_CAIRN;
                }
                else kind = u < 0.4 ? OB_PILLAR : u < 0.58 ? OB_STATUE : u < 0.88 ? OB_ROCK : OB_CRYPT;

                double r = ObSize(kind, rng);
                if (!Free(x, z, r)) continue;
                taken.Add(new Taken { X = x, Z = z, R = r });
                double h = ObHeight(kind, rng, r);
                var o = new Obstacle { X = x, Z = z, R = r, H = h, Kind = kind, Rot = rng.Range(0, Math.PI * 2) };
                Obstacles.Add(o);
                InsertGrid(Obstacles.Count - 1, o);
            }
        }

        static double ObSize(int kind, Rng r)
        {
            switch (kind)
            {
                case 0: return r.Range(1.2, 3.2);
                case 1: return r.Range(0.5, 0.9);
                case 2: return r.Range(1.0, 1.6);
                case 3: return r.Range(0.45, 0.6);
                case 4: return r.Range(2.6, 3.4);
                case 5: return r.Range(0.9, 1.2);
                default: return r.Range(0.8, 1.1);
            }
        }

        static double ObHeight(int kind, Rng rng, double r)
        {
            switch (kind)
            {
                case 0: return r * rng.Range(0.7, 1.3);
                case 1: return rng.Range(5, 9);
                case 2: return rng.Range(3, 10);
                case 3: return rng.Range(1.1, 1.6);
                case 4: return rng.Range(4.5, 6);
                case 5: return rng.Range(3.6, 4.6);
                default: return rng.Range(1, 1.5);
            }
        }

        /// <summary>Lava (Ato II): baixadas do 'pântano' viram rios de magma.</summary>
        public bool IsLava(double x, double z) => Abyss && Height(x, z) < LiquidY - 0.05;

        /// <summary>0..1: quanto o ponto é pântano.</summary>
        public double Swampness(double x, double z)
        {
            double a = biomeNoise.Sample(x / 110 + 7, z / 110 + 3);
            return TerrainMath.Smoothstep(-0.18, -0.4, a);
        }

        /// <summary>cemetery · forest · swamp · ruins</summary>
        public string BiomeAt(double x, double z)
        {
            if (Layout != "run") return Layout == "arena" ? "ruins" : "cemetery";
            if (M.Hypot(x, z) < 45) return "cemetery";
            double a = biomeNoise.Sample(x / 110 + 7, z / 110 + 3);
            if (a < -0.25) return "swamp";
            if (a > 0.18) return "forest";
            return biomeNoise.Sample(x / 80 + 40, z / 80 + 11) > -0.05 ? "cemetery" : "ruins";
        }

        void InsertGrid(int idx, Obstacle o)
        {
            int x0 = (int)Math.Floor((o.X - o.R + MapHalf) / GridCell);
            int x1 = (int)Math.Floor((o.X + o.R + MapHalf) / GridCell);
            int z0 = (int)Math.Floor((o.Z - o.R + MapHalf) / GridCell);
            int z1 = (int)Math.Floor((o.Z + o.R + MapHalf) / GridCell);
            for (int z = z0; z <= z1; z++)
                for (int x = x0; x <= x1; x++)
                    if (x >= 0 && z >= 0 && x < gridCols && z < gridCols) grid[z * gridCols + x].Add(idx);
        }

        public double Height(double x, double z)
        {
            double fx = x + MapHalf;
            double fz = z + MapHalf;
            if (fx < 0) fx = 0;
            else if (fx > N - 1.001) fx = N - 1.001;
            if (fz < 0) fz = 0;
            else if (fz > N - 1.001) fz = N - 1.001;
            int ix = (int)fx;
            int iz = (int)fz;
            double tx = fx - ix;
            double tz = fz - iz;
            int i = iz * N + ix;
            double a = Heights[i], b = Heights[i + 1], c = Heights[i + N], d = Heights[i + N + 1];
            return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
        }

        /// <summary>Inclinação (subida por unidade horizontal). &gt;1,2 é penhasco.</summary>
        public double SlopeAt(double x, double z) => M.Hypot(GradX(x, z), GradZ(x, z));
        public double GradX(double x, double z) => Height(x + 0.5, z) - Height(x - 0.5, z);
        public double GradZ(double x, double z) => Height(x, z + 0.5) - Height(x, z - 0.5);

        /// <summary>Lápides num raio (para o evento "os túmulos se abrem").</summary>
        public List<Obstacle> GravesNear(double x, double z, double r, int max)
        {
            var output = new List<Obstacle>();
            foreach (var o in Obstacles)
            {
                if (o.Kind != OB_GRAVE && o.Kind != OB_CRYPT) continue;
                double d = M.Hypot(o.X - x, o.Z - z);
                if (d < r && d > 8) output.Add(o);
                if (output.Count >= max) break;
            }
            return output;
        }

        /// <summary>Empurra um círculo para fora dos obstáculos. Retorna true se houve colisão.</summary>
        public bool PushOut(double x, double z, double r, out double ox, out double oz)
        {
            ox = x;
            oz = z;
            int cx = (int)Math.Floor((x + MapHalf) / GridCell);
            int cz = (int)Math.Floor((z + MapHalf) / GridCell);
            if (cx < 0 || cz < 0 || cx >= gridCols || cz >= gridCols) return false;
            var list = grid[cz * gridCols + cx];
            bool hit = false;
            for (int k = 0; k < list.Count; k++)
            {
                var o = Obstacles[list[k]];
                double dx = ox - o.X;
                double dz = oz - o.Z;
                double min = o.R + r;
                double d2 = dx * dx + dz * dz;
                if (d2 >= min * min) continue;
                double d = Math.Sqrt(d2);
                if (d == 0 || double.IsNaN(d)) d = 0.0001;
                ox = o.X + (dx / d) * min;
                oz = o.Z + (dz / d) * min;
                hit = true;
            }
            return hit;
        }

        // ------------------------------------------------------------- pista de movimento e arena

        public static class MoveTest
        {
            public static readonly (double x, double grade)[] Ramps = { (-64, 0.15), (-32, 0.3), (0, 0.45), (32, 0.7), (64, 1.0) };
            public const double RampStartZ = -40, RampHeight = 8, RampHalfWidth = 9, PlateauLen = 24;
            public static readonly (double x, double grade)[] Slopes = { (-40, 0.2), (40, 0.35) };
            public const double SlopeStartZ = 30, SlopeHeight = 30, SlopeHalfWidth = 14;
        }

        public static double MoveTestHeight(double x, double z)
        {
            double h = 0;
            foreach (var r in MoveTest.Ramps)
            {
                if (Math.Abs(x - r.x) > MoveTest.RampHalfWidth) continue;
                double d = MoveTest.RampStartZ - z;
                double len = MoveTest.RampHeight / r.grade;
                if (d > 0 && d <= len) h = d * r.grade;
                else if (d > len && d <= len + MoveTest.PlateauLen) h = MoveTest.RampHeight;
            }
            foreach (var sl in MoveTest.Slopes)
            {
                if (Math.Abs(x - sl.x) > MoveTest.SlopeHalfWidth) continue;
                double d = z - MoveTest.SlopeStartZ;
                if (d > 0) h = Math.Max(h, Math.Min(MoveTest.SlopeHeight, d * sl.grade));
            }
            h += TerrainMath.Smoothstep(PlayHalf - 45, MapHalf, Math.Max(Math.Abs(x), Math.Abs(z))) * 38;
            return h;
        }

        /// <summary>Arena do chefe final: disco plano cercado por um paredão.</summary>
        public static double ArenaHeight(double x, double z)
        {
            double d = M.Hypot(x, z);
            double ar = B.Run.ArenaRadius;
            return TerrainMath.Smoothstep(ar, ar + 6, d) * 14 + TerrainMath.Smoothstep(ar + 6, ar + 40, d) * 24;
        }
    }
}
