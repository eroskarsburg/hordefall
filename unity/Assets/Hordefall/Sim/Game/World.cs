// Port de src/game/world.ts — o estado da run e o passo fixo da simulação.
using System;
using System.Collections.Generic;
using System.Linq;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using static Hordefall.Sim.Game.Caps;
using B = Hordefall.Sim.Content.BalanceData;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    public enum WorldState { Playing, LevelUp, Shrine, Merchant, Dead, Victory }

    public sealed class RunSetup
    {
        public double Seed;
        public CharacterDef Character;
        public List<Modifier> MetaMods;
        public double Rerolls = 2, Banishes = 1, Skips = 1, Revives = 0;
        /// <summary>Nível de pesadelo (0 = normal).</summary>
        public double Nightmare;
        public IFxSink Fx;
        /// <summary>Pista de movimento: mapa plano com rampas, sem inimigos nem progressão.</summary>
        public bool Movetest;
    }

    public sealed class Altar
    {
        public double X, Z, Charge;
        public bool Done;
    }

    public sealed class PowerParts
    {
        public double Dps = 1, Ehp = 1, Level = 1, Items = 1;
    }

    public sealed class World
    {
        public const double TICK = 1.0 / 60;

        /// <summary>Efeito adiado para o fim do tick (evita consultas espaciais aninhadas).</summary>
        sealed class Deferred
        {
            public int Kind;
            public double X, Y, Z, R, Dmg, Kb;
            public int Slot, Color, From;
        }

        public readonly Rng Rng;
        public IFxSink Fx;
        public Terrain Terrain;
        public readonly EnemyStore Enemies = new EnemyStore();
        public readonly ProjStore Proj = new ProjStore();
        public readonly PickupStore Pickups = new PickupStore();
        public readonly AreaStore Areas = new AreaStore();
        public readonly SpatialHash Hash = new SpatialHash(4, -Terrain.MapHalf, -Terrain.MapHalf, Terrain.MapHalf * 2, Terrain.MapHalf * 2, ENEMY_CAP);
        public readonly int[] Qbuf = new int[2048];
        // buffers que no TypeScript são de módulo (mesma semântica: só os primeiros n valem)
        public readonly int[] Tbuf = new int[64];
        public readonly int[] Visited = new int[64];
        public readonly int[] Pbuf = new int[96];
        public readonly int[] SepBuf = new int[24];
        readonly F32 nearestDist = new F32(64);
        readonly int[] single = new int[1];

        public readonly Player Player;
        public Spawner Spawner = new Spawner();
        public readonly List<BossState> Bosses = new List<BossState>();
        readonly double seed;

        /// <summary>Segundos desde o início da fase atual.</summary>
        public double Time;
        /// <summary>Segundos de atos anteriores (para o resumo).</summary>
        public double TotalTime;
        public int Stage = 1;
        public StageDef StageDef = StagesData.StageDef(1);
        /// <summary>Muda quando o ato muda (o visual reconstrói o mapa).</summary>
        public int StageVersion;
        public double ActsCleared;
        public readonly double Nightmare;

        public WorldState State = WorldState.Playing;
        public int PendingLevels;
        double levelHold = -1;
        public List<UpgradeOption> Options = new List<UpgradeOption>();
        public readonly HashSet<string> Banished = new HashSet<string>();
        public bool Endless;
        double endlessStart;
        /// <summary>idle · boss · open</summary>
        public string PortalState = "idle";
        public bool NearPortal;
        public bool Arena;
        public List<Altar> Altars = new List<Altar>();
        public bool BossWarded;
        public readonly U8 Explored = new U8((int)(B.Fog.Cells * B.Fog.Cells));
        double exploreT;
        public double HordeT;
        bool swarmWarned;
        public bool Won;
        public bool MinibossKilled;
        public double Evolutions;
        public double Curse;
        public double ChestsOpened;
        public double MaxGold;
        public double DamageTaken;
        public int NearChest = -1;
        public int NearSite = -1;
        public int ActiveShrine = -1;
        public int MerchantSite = -1;
        public readonly string Relic;
        public double EmberBudget = 25;
        public double GlassEyeBudget = 12;
        public double MartyrT;
        public double AbilityCd;
        public double AbilityCdMax = 1;
        public double AbilityFlash;
        public double WallT;
        public double BloodMoon;
        public double FogT;
        public double BossWarning;
        public double VillainsKilled;
        public bool ReaperKilled;
        public readonly Dictionary<string, double> KillsByEnemy = new Dictionary<string, double>();

        // itens
        public readonly U8 ItemCounts = new U8(64);
        public int ItemVersion;
        public double MomentumBonus;
        public double TrailT;
        public double LanternT = 2;
        public double DollT = 2;
        public double ClockT = 10;
        public double HeartKills;
        public double HeartBonus;
        public double RoseT;

        // diretor e Índice de Poder
        public double RecentDmg;
        public double DpsEma;
        public double DirectorHp = 1;
        public double PowerIndex = 1;
        public readonly PowerParts Pi = new PowerParts();
        public double PiT = 1;
        public double Adaptive = 1;
        public double AdaptiveTarget = 1;
        public bool AdaptiveOff;
        public double ChampionT = B.Champion.FirstAtSec;
        public readonly double[] TtkSum = new double[4];
        public readonly double[] TtkN = new double[4];
        public readonly F32 TtkEma = new F32(4);
        double dpsT;

        // Mãos da Cova
        public double StillT;
        public bool HandsWarned;
        readonly F32 trail = new F32(16);
        int trailN;
        double trailTick;
        double lavaT;

        List<Deferred> deferred = new List<Deferred>();
        List<Deferred> deferredSpare = new List<Deferred>();
        int deferredN;

        public double MergeT = 1.5;
        public double GemCombo;
        public double GemComboT;
        public bool GodMode;
        public readonly bool Movetest;
        public bool ManualAim;
        public double AimX;
        public double AimZ = 1;
        public readonly Dictionary<string, double> KillsBy = new Dictionary<string, double>();
        public readonly Dictionary<string, double> DamageFrom = new Dictionary<string, double>();
        public string LastHitBy = "";
        public readonly Dictionary<string, double> DamageBy = new Dictionary<string, double>();

        public static readonly Dictionary<string, string> ChestNames = new Dictionary<string, string>
        {
            ["wood"] = "Caixote Podre", ["iron"] = "Baú de Ferro", ["gold"] = "Relicário Dourado", ["blood"] = "Baú de Sangue", ["mimic"] = "Baú de Ferro", ["elite"] = "Baú do Elite",
        };

        static int Xor(double a, double b) => JsInt.ToInt32(a) ^ JsInt.ToInt32(b);

        public World(RunSetup cfg)
        {
            Scaling.EnsureSoftCaps();
            seed = cfg.Seed;
            Rng = new Rng(cfg.Seed);
            Fx = cfg.Fx ?? NoopFx.Instance;
            Nightmare = Math.Max(0, Math.Min(B.Nightmare.Max, cfg.Nightmare));
            Movetest = cfg.Movetest;
            Terrain = new Terrain(new Rng(Xor(cfg.Seed, 0x5bd1e995)), 1, Movetest ? "movetest" : "run");
            var stats = new StatSheet(StatBlock.Base());
            stats.Add(cfg.Character.Mods);
            if (cfg.MetaMods != null) stats.Add(cfg.MetaMods);
            Player = new Player(cfg.Character, stats, WavesData.XpForLevel(1));
            Player.Rerolls = cfg.Rerolls;
            Player.Banishes = cfg.Banishes;
            Player.Skips = cfg.Skips;
            Player.Revives = cfg.Revives;
            Player.Y = Terrain.Height(0, 0);
            Player.Py = Player.Y;
            Player.Weapons.Add(Weapons.Make(WeaponsData.WeaponById[cfg.Character.Weapon], 0));
            Relic = cfg.Character.Relic.Id;
            if (Relic == "cracked_grimoire") Player.Rerolls++;
            if (Relic == "whispering_skull") stats.Add(new Modifier(StatId.XpGain, pct: 0.15));
            AbilityCd = 5;
            AbilityCdMax = 5;
        }

        // ---------------- Loop ----------------

        public void Step(in InputFrame input, double dt = TICK)
        {
            if (State != WorldState.Playing) return;
            Time += dt;
            if (!Movetest)
            {
                if (!Endless && Time >= Duration) StartFinalSwarm();
                else if (!Endless && !swarmWarned && Remaining <= 30)
                {
                    swarmWarned = true;
                    Fx.Toast("30 segundos para o Enxame Final.", "warn");
                }
            }
            HordeT -= dt;
            AimX = input.AimX;
            AimZ = input.AimZ;
            GemComboT -= dt;
            if (GemComboT <= 0) GemCombo = 0;
            EmberBudget = 25;
            GlassEyeBudget = 12;
            AbilityCd -= dt;
            AbilityFlash -= dt;
            WallT -= dt;
            BossWarning -= dt;
            if (BloodMoon > 0)
            {
                BloodMoon -= dt;
                if (BloodMoon <= 0) Fx.Toast("O céu volta ao normal… por enquanto.", "info");
            }
            if (FogT > 0) FogT -= dt;

            Player.Update(this, input, dt);
            if (Movetest) return;
            Hash.Build(Enemies.S.Count, Enemies.X.A, Enemies.Z.A, Enemies.S.Alive);
            Spawner.Update(this, dt);
            EnemyAI.Update(this, dt);
            BossAI.Update(this, dt);
            Weapons.Update(this, dt);
            Items.Update(this, dt);
            Entities.UpdateProjectiles(this, dt);
            Entities.UpdateAreas(this, dt);
            FlushDeferred();
            Entities.UpdatePickups(this, dt);
            UpdateTracking(dt);
            UpdateInteractables(input, dt);

            if (State == WorldState.Playing && PendingLevels > 0)
            {
                if (levelHold < 0)
                {
                    levelHold = B.LevelupHoldSec;
                    Fx.LevelUp();
                }
                else
                {
                    levelHold -= dt;
                    if (levelHold <= 0)
                    {
                        levelHold = -1;
                        OpenLevelUp();
                    }
                }
            }
        }

        /// <summary>DPS recente (diretor), jogador parado (Mãos da Cova) e lava.</summary>
        void UpdateTracking(double dt)
        {
            var p = Player;
            exploreT -= dt;
            if (exploreT <= 0)
            {
                exploreT = B.Fog.EverySec;
                Reveal(p.X, p.Z);
            }
            dpsT += dt;
            if (dpsT >= 1)
            {
                DpsEma += (RecentDmg / dpsT - DpsEma) / B.PowerIndex.DpsWindowSec;
                RecentDmg = 0;
                dpsT = 0;
            }
            Scaling.UpdatePowerIndex(this, dt);
            trailTick -= dt;
            if (trailTick <= 0)
            {
                trailTick = B.Stillness.Window / 8;
                int k = (trailN++ % 8) * 2;
                trail[k] = p.X;
                trail[k + 1] = p.Z;
            }
            bool still = trailN >= 8 && Bosses.Count == 0 && Time >= B.Stillness.FromMin * 60;
            if (still)
            {
                for (int k = 0; k < 16; k += 2)
                {
                    if (M.Hypot(trail[k] - p.X, trail[k + 1] - p.Z) > B.Stillness.Radius)
                    {
                        still = false;
                        break;
                    }
                }
            }
            StillT = still ? StillT + dt : Math.Max(0, StillT - dt * 2);

            if (p.OnGround && Terrain.IsLava(p.X, p.Z))
            {
                lavaT -= dt;
                if (lavaT <= 0)
                {
                    lavaT = 0.25;
                    Combat.DamagePlayer(this, p.Stats.Get(StatId.MaxHp) * B.Lava.DmgPctPerSec * 0.25 * (1 + p.Stats.Get(StatId.Armor) / 50), "lava");
                    Fx.Burst(p.X, p.Y + 0.3, p.Z, 0xff6d00, 6, 4);
                }
            }
        }

        // ---------------- Efeitos adiados ----------------

        Deferred PushDeferred()
        {
            if (deferredN >= deferred.Count) deferred.Add(new Deferred { Slot = -1, From = -1 });
            return deferred[deferredN++];
        }

        /// <summary>Explosão no fim do tick (não dentro de laços que usam o buffer de consulta).</summary>
        public void DeferBlast(double x, double z, double r, double dmg, double kb, int slot, int color)
        {
            if (deferredN > 256) return;
            var d = PushDeferred();
            d.Kind = 0; d.X = x; d.Z = z; d.R = r; d.Dmg = dmg; d.Kb = kb; d.Slot = slot; d.Color = color;
        }

        /// <summary>Raio para o inimigo mais próximo de (x,z), excluindo `from`.</summary>
        public void DeferChain(double x, double y, double z, int from, double dmg, double range)
        {
            if (deferredN > 256) return;
            var d = PushDeferred();
            d.Kind = 1; d.X = x; d.Y = y; d.Z = z; d.From = from; d.Dmg = dmg; d.R = range;
        }

        void FlushDeferred()
        {
            for (int pass = 0; pass < 4 && deferredN > 0; pass++)
            {
                int n = deferredN;
                var batch = deferred;
                deferred = deferredSpare;
                deferredSpare = batch;
                deferredN = 0;
                for (int q = 0; q < n; q++)
                {
                    var d = batch[q];
                    if (d.Kind == 0) Combat.BlastAround(this, d.X, d.Z, d.R, d.Dmg, d.Kb, d.Slot, 0, d.Color);
                    else
                    {
                        int j = NearestExcludingOne(d.X, d.Z, d.R, d.From);
                        if (j >= 0)
                        {
                            var e = Enemies;
                            Fx.Lightning(d.X, d.Y, d.Z, e.X[j], e.Y[j] + 1, e.Z[j], 0x80deea);
                            Combat.HitEnemy(this, j, d.Dmg, Items.ITEM_SLOT, 0, d.X, d.Z, -1);
                        }
                    }
                }
            }
            deferredN = 0;
        }

        // ---------------- Consultas ----------------

        public int QueryEnemies(double x, double z, double r) => Hash.Query(x, z, r, Qbuf);

        /// <summary>Os `n` inimigos vivos mais próximos dentro de `range`, ordenados.</summary>
        public int NearestN(double x, double z, double range, int n, int[] output)
        {
            var e = Enemies;
            int q = Hash.Query(x, z, range, Qbuf);
            double r2 = range * range;
            var best = nearestDist;
            int cnt = 0;
            int lim = Math.Min(n, output.Length);
            for (int k = 0; k < q; k++)
            {
                int i = Qbuf[k];
                if (e.S.Alive[i] == 0) continue;
                double dx = e.X[i] - x;
                double dz = e.Z[i] - z;
                double d = dx * dx + dz * dz;
                if (d > r2) continue;
                if (cnt < lim)
                {
                    int j = cnt++;
                    while (j > 0 && best[j - 1] > d)
                    {
                        best[j] = best[j - 1];
                        output[j] = output[j - 1];
                        j--;
                    }
                    best[j] = d;
                    output[j] = i;
                }
                else if (d < best[lim - 1])
                {
                    int j = lim - 1;
                    while (j > 0 && best[j - 1] > d)
                    {
                        best[j] = best[j - 1];
                        output[j] = output[j - 1];
                        j--;
                    }
                    best[j] = d;
                    output[j] = i;
                }
            }
            return cnt;
        }

        public int NearestExcluding(double x, double z, double range, int[] excl, int nExcl)
        {
            var e = Enemies;
            int q = Hash.Query(x, z, range, Qbuf);
            int best = -1;
            double bd = range * range;
            for (int k = 0; k < q; k++)
            {
                int i = Qbuf[k];
                if (e.S.Alive[i] == 0) continue;
                double dx = e.X[i] - x;
                double dz = e.Z[i] - z;
                double d = dx * dx + dz * dz;
                if (d >= bd) continue;
                bool excluded = false;
                for (int m = 0; m < nExcl; m++) if (excl[m] == i) { excluded = true; break; }
                if (excluded) continue;
                bd = d;
                best = i;
            }
            return best;
        }

        /// <summary>Invoca `n` inimigos em volta de (x, z) (afixo Invocador).</summary>
        public void DeferSummon(int defIdx, double x, double z, double n)
        {
            for (int k = 0; k < n; k++)
            {
                double a = Rng.Range(0, Math.PI * 2);
                Combat.SpawnEnemy(this, defIdx, x + M.Sin(a) * 2, z + M.Cos(a) * 2);
            }
            Fx.Burst(x, Terrain.Height(x, z) + 1.2, z, 0x76ff03, 10, 5);
        }

        public int NearestExcludingOne(double x, double z, double range, int excl)
        {
            single[0] = excl;
            return NearestExcluding(x, z, range, single, 1);
        }

        /// <summary>Contexto do escalonamento dos inimigos (ato, pesadelo, infinito).</summary>
        public ScalingCtx ScalingCtx() => new ScalingCtx
        {
            T = Time,
            PlayerLevel = Player.Level,
            EndlessSec = EndlessSec(),
            Waves = StageDef.Waves,
            HpMult = StageDef.HpMult * (1 + Nightmare * B.Nightmare.Hp) * Scaling.AdaptiveFor(this, "hp"),
            PowerOffsetSec = PowerOffsetSec,
            DmgMult = StageDef.DmgMult * (1 + Nightmare * B.Nightmare.Dmg) * Scaling.AdaptiveFor(this, "dmg"),
        };

        /// <summary>Segundos de linha de poder vividos antes desta fase.</summary>
        public double PowerOffsetSec => Arena ? BalanceData.PowerOffsetForStage(Stage + 1) : StageDef.PowerOffsetSec;

        /// <summary>Minutos na linha de poder.</summary>
        public double PowerMinutes() => (Time + PowerOffsetSec) / 60;

        public double EndlessSec() => Endless ? Math.Max(0, Time - endlessStart) : 0;

        /// <summary>Duração do cronômetro da fase atual (ou da arena final).</summary>
        public double Duration => Arena ? B.Run.ArenaSec : StageDef.Duration;

        /// <summary>Segundos restantes no cronômetro (negativo durante o Enxame Final).</summary>
        public double Remaining => Duration - Time;

        void StartFinalSwarm()
        {
            Endless = true;
            endlessStart = Duration;
            Fx.Toast("O ENXAME FINAL COMEÇOU. Ele não para.", "boss");
            Fx.Sfx("boss");
            Fx.Shake(1.2);
        }

        /// <summary>Marca como vistas as células da névoa num raio em volta de (x, z).</summary>
        public void Reveal(double x, double z)
        {
            int n = (int)B.Fog.Cells;
            double half = Terrain.MapHalf;
            double cell = (half * 2) / n;
            double r = B.Fog.RevealRadius;
            int c0 = (int)Math.Max(0, Math.Floor((x - r + half) / cell));
            int c1 = (int)Math.Min(n - 1, Math.Floor((x + r + half) / cell));
            int r0 = (int)Math.Max(0, Math.Floor((z - r + half) / cell));
            int r1 = (int)Math.Min(n - 1, Math.Floor((z + r + half) / cell));
            for (int rz = r0; rz <= r1; rz++)
            {
                for (int cx = c0; cx <= c1; cx++)
                {
                    double px = -half + (cx + 0.5) * cell;
                    double pz = -half + (rz + 0.5) * cell;
                    if ((px - x) * (px - x) + (pz - z) * (pz - z) <= r * r) Explored[rz * n + cx] = 1;
                }
            }
        }

        /// <summary>A célula da névoa que contém (x, z) já foi vista?</summary>
        public bool IsExplored(double x, double z)
        {
            int n = (int)B.Fog.Cells;
            double half = Terrain.MapHalf;
            double cell = (half * 2) / n;
            double cx = Math.Floor((x + half) / cell);
            double cz = Math.Floor((z + half) / cell);
            return cx >= 0 && cz >= 0 && cx < n && cz < n && Explored[(int)(cz * n + cx)] == 1;
        }

        /// <summary>Toda a XP do chão vem até o jogador (chefe derrotado).</summary>
        public void MagnetAll()
        {
            var g = Pickups;
            for (int k = 0; k < g.S.Count; k++) if (g.S.Alive[k] != 0 && g.Type[k] == PU_XP) g.Attract[k] = 1;
        }

        // ---------------- Progressão ----------------

        public void AddXp(double v)
        {
            var p = Player;
            p.Xp += v;
            while (p.Xp >= p.XpNext)
            {
                p.Xp -= p.XpNext;
                p.Level++;
                p.XpNext = WavesData.XpForLevel(p.Level);
                PendingLevels++;
                if (p.Char.PerLevel != null && p.Char.PerLevel.Length > 0) AddStats(p.Char.PerLevel);
            }
        }

        public Loadout Loadout()
        {
            var l = new Loadout();
            foreach (var w in Player.Weapons) l.Weapons.Add(new LoadoutEntry { Id = w.Def.Id, Level = w.Level, MaxLevel = w.Def.MaxLevel });
            foreach (var p in Player.Passives) l.Passives.Add(new LoadoutEntry { Id = p.Id, Level = p.Level, MaxLevel = p.MaxLevel });
            return l;
        }

        /// <summary>Adiciona modificadores preservando a vida perdida quando a vida máxima muda.</summary>
        public void AddStats(IEnumerable<Modifier> mods)
        {
            var p = Player;
            double before = p.Stats.Get(StatId.MaxHp);
            p.Stats.Add(mods);
            double after = p.Stats.Get(StatId.MaxHp);
            if (after > before) p.Hp += after - before;
            p.Hp = Math.Min(p.Hp, after);
        }

        public void AddStats(Modifier mod) => AddStats(new[] { mod });

        List<UpgradeOption> Roll(double luck, int count = 3, ICollection<string> exclude = null) =>
            Upgrades.RollOptions(Rng, Loadout(), Banished, luck, count, exclude, Items.AvailableItems(this));

        public void OpenLevelUp()
        {
            Options = Roll(Player.Stats.Get(StatId.Luck));
            State = WorldState.LevelUp;
        }

        public double LevelOf(UpgradeOption o)
        {
            if (o.Type == "weaponUp") return Player.Weapons.FirstOrDefault(w => w.Def.Id == o.Id)?.Level ?? 0;
            if (o.Type == "passiveUp") return Player.Passives.FirstOrDefault(p => p.Id == o.Id)?.Level ?? 0;
            if (o.Type == "item") return ItemsData.ItemIndex.TryGetValue(o.Id, out var ix) ? ItemCounts[ix] : 0;
            return 0;
        }

        public void ApplyOption(UpgradeOption o)
        {
            var p = Player;
            double k = Upgrades.RarityMult[o.Rarity];
            switch (o.Type)
            {
                case "newWeapon":
                    if (p.Weapons.Count < Upgrades.MaxWeapons) p.Weapons.Add(Weapons.Make(WeaponsData.WeaponById[o.Id], p.Weapons.Count));
                    break;
                case "weaponUp":
                {
                    var inst = p.Weapons.FirstOrDefault(w => w.Def.Id == o.Id);
                    if (inst == null) break;
                    inst.Level++;
                    WeaponStatsUtil.AddScaled(inst.Bonus, inst.Def.PerLevel, k);
                    Weapons.MarkDirty(inst);
                    break;
                }
                case "newPassive":
                {
                    var def = PassivesData.PassiveById[o.Id];
                    if (p.Passives.Count >= Upgrades.MaxPassives) break;
                    p.Passives.Add(new OwnedPassive { Id = def.Id, Level = 1, MaxLevel = def.MaxLevel });
                    AddStats(def.PerLevel);
                    break;
                }
                case "passiveUp":
                {
                    var own = p.Passives.FirstOrDefault(x => x.Id == o.Id);
                    if (own == null) break;
                    own.Level++;
                    AddStats(PassivesData.PassiveById[o.Id].PerLevel.Select(m => Stats.ScaleModifier(m, k)).ToList());
                    break;
                }
                case "item":
                    Items.AddItem(this, o.Id);
                    break;
                case "statBuff":
                    if (o.Mod != null) AddStats(o.Mod);
                    break;
                case "gold":
                    p.Gold += B.UpgradePool.FillerGold;
                    MaxGold = Math.Max(MaxGold, p.Gold);
                    break;
                case "heal":
                    p.Hp = Math.Min(p.Stats.Get(StatId.MaxHp), p.Hp + p.Stats.Get(StatId.MaxHp) * B.UpgradePool.FillerHealPct);
                    break;
            }
        }

        static string Fmt(double v, int d = 0)
        {
            double f = M.Pow(10, d);
            return (M.Round(v * f) / f).ToString("R", System.Globalization.CultureInfo.InvariantCulture).Replace('.', ',');
        }

        /// <summary>Linhas "antes → depois" para a carta de upgrade (ex.: "Dano: 13 → 17").</summary>
        public List<string> PreviewLines(UpgradeOption o)
        {
            var p = Player;
            var o2 = new List<string>();
            if (o.Type == "weaponUp")
            {
                var inst = p.Weapons.FirstOrDefault(w => w.Def.Id == o.Id);
                if (inst == null) return o2;
                var next = WeaponStatsUtil.Clone(inst.Bonus);
                WeaponStatsUtil.AddScaled(next, inst.Def.PerLevel, Upgrades.RarityMult[o.Rarity]);
                var a = WeaponStatsUtil.Compute(inst.Def, inst.Bonus, p.Stats.All(), WeaponStatsUtil.Empty());
                var b = WeaponStatsUtil.Compute(inst.Def, next, p.Stats.All(), WeaponStatsUtil.Empty());
                void Row(string label, string key, int d = 0, string suf = "", double mul = 1)
                {
                    double av = WeaponStatsUtil.Get(a, key), bv = WeaponStatsUtil.Get(b, key);
                    if (Math.Abs(av - bv) > 1e-4) o2.Add($"{label}: {Fmt(av * mul, d)}{suf} → {Fmt(bv * mul, d)}{suf}");
                }
                Row("Dano", "damage", 0);
                Row("Recarga", "cooldown", 2, "s");
                Row("Quantidade", "amount");
                Row("Área", "area", 0, "%", 100);
                Row("Duração", "duration", 0, "%", 100);
                Row("Perfuração", "pierce");
                Row("Queimadura", "burn", 0, "/s");
                Row("Velocidade", "speed", 1);
                return o2;
            }
            if (o.Type == "passiveUp" || o.Type == "newPassive" || o.Type == "statBuff")
            {
                var mods = o.Type == "statBuff"
                    ? new List<Modifier> { o.Mod }
                    : PassivesData.PassiveById[o.Id].PerLevel.Select(m => Stats.ScaleModifier(m, o.Type == "newPassive" ? 1 : Upgrades.RarityMult[o.Rarity])).ToList();
                foreach (var m in mods)
                {
                    var st = m.Stat;
                    double before = p.Stats.Get(st);
                    var all = new List<Modifier>(p.Stats.Mods) { m };
                    double after = Stats.ComputeStat(p.Stats.BaseBlock[st], all, st);
                    bool pctStat = st == StatId.Damage || st == StatId.AttackSpeed || st == StatId.Area || st == StatId.Duration || st == StatId.ProjSpeed
                        || st == StatId.XpGain || st == StatId.GoldGain || st == StatId.Knockback || st == StatId.CritChance || st == StatId.CritDamage
                        || st == StatId.Lifesteal || st == StatId.Luck;
                    string lab = Upgrades.StatLabels[st];
                    string label = char.ToUpperInvariant(lab[0]) + lab.Substring(1);
                    o2.Add(pctStat ? $"{label}: {Fmt(before * 100)}% → {Fmt(after * 100)}%" : $"{label}: {Fmt(before, 1)} → {Fmt(after, 1)}");
                }
            }
            return o2;
        }

        public void Choose(int index)
        {
            var o = index >= 0 && index < Options.Count ? Options[index] : null;
            if (State == WorldState.Merchant)
            {
                Buy(index);
                return;
            }
            if (o == null || (State != WorldState.LevelUp && State != WorldState.Shrine)) return;
            ApplyOption(o);
            Fx.Sfx("click");
            FinishChoice();
        }

        void FinishChoice()
        {
            if (State == WorldState.LevelUp)
            {
                PendingLevels = Math.Max(0, PendingLevels - 1);
                if (PendingLevels > 0)
                {
                    OpenLevelUp();
                    return;
                }
            }
            Options = new List<UpgradeOption>();
            State = WorldState.Playing;
        }

        public void Reroll()
        {
            if (State == WorldState.Merchant)
            {
                RerollMerchant();
                return;
            }
            if (State != WorldState.LevelUp || Player.Rerolls <= 0) return;
            Player.Rerolls--;
            Options = Roll(Player.Stats.Get(StatId.Luck));
        }

        public void Banish(int index)
        {
            var o = index >= 0 && index < Options.Count ? Options[index] : null;
            if (State != WorldState.LevelUp || o == null || Player.Banishes <= 0 || o.Type == "gold" || o.Type == "heal") return;
            Player.Banishes--;
            Banished.Add(o.Id);
            var keep = new HashSet<string>(Options.Select(x => x.Id));
            var repl = Roll(Player.Stats.Get(StatId.Luck), 1, keep);
            Options.RemoveAt(index);
            if (repl.Count > 0) Options.Insert(index, repl[0]);
        }

        public void Skip()
        {
            if (State == WorldState.Merchant)
            {
                CloseMerchant();
                return;
            }
            if (State != WorldState.LevelUp || Player.Skips <= 0) return;
            Player.Skips--;
            Player.Gold += B.UpgradePool.SkipGold;
            FinishChoice();
        }

        // ---------------- Mercador ----------------

        public double ItemPrice(int rarity) => M.Round(B.Merchant.Price[rarity] * (1 + (TotalTime + Time) / B.Merchant.DoubleEverySec));

        List<UpgradeOption> RollMerchantOffers()
        {
            var avail = Items.AvailableItems(this);
            var o = new List<UpgradeOption>();
            for (int t = 0; t < 20 && o.Count < B.Merchant.Offers; t++)
            {
                var it = Upgrades.RollItem(Rng, Player.Stats.Get(StatId.Luck) + 0.5, avail, 1);
                if (it == null || o.Exists(x => x.Id == it.Id)) continue;
                o.Add(new UpgradeOption { Type = "item", Id = it.Id, Rarity = (int)it.Rarity, Price = ItemPrice((int)it.Rarity) });
            }
            return o;
        }

        public void OpenMerchant(int idx)
        {
            var s = idx >= 0 && idx < Terrain.Sites.Count ? Terrain.Sites[idx] : null;
            if (s == null || s.Kind != "merchant") return;
            if (s.Offers == null) s.Offers = RollMerchantOffers();
            MerchantSite = idx;
            Options = s.Offers;
            State = WorldState.Merchant;
            Fx.Sfx("chest");
        }

        void Buy(int index)
        {
            var o = index >= 0 && index < Options.Count ? Options[index] : null;
            if (o == null || o.Sold || o.Price == null) return;
            if (Player.Gold < o.Price.Value)
            {
                Fx.Toast($"Ouro insuficiente (precisa de {o.Price.Value}).", "warn");
                return;
            }
            Player.Gold -= o.Price.Value;
            o.Sold = true;
            Items.AddItem(this, o.Id);
            Fx.Sfx("gold");
            Fx.Toast($"Comprado: {ItemsData.ItemById[o.Id].Name}", "good");
        }

        void RerollMerchant()
        {
            var s = MerchantSite >= 0 && MerchantSite < Terrain.Sites.Count ? Terrain.Sites[MerchantSite] : null;
            if (s == null || Player.Gold < B.Merchant.RerollCost) return;
            Player.Gold -= B.Merchant.RerollCost;
            s.Offers = RollMerchantOffers();
            Options = s.Offers;
        }

        public void CloseMerchant()
        {
            if (State != WorldState.Merchant) return;
            MerchantSite = -1;
            Options = new List<UpgradeOption>();
            State = WorldState.Playing;
        }

        // ---------------- Baús e santuários ----------------

        public void AddChest(double x, double z, bool free, string kind = null)
        {
            Terrain.Chests.Add(new Chest { X = x, Z = z, Cost = 0, Opened = false, Free = free, Kind = kind ?? (free ? "elite" : "iron") });
        }

        /// <summary>Custo em ouro (0 para baús grátis e de sangue).</summary>
        public double ChestCost(string kind = "iron")
        {
            if (!B.Chest.KindMult.TryGetValue(kind, out var k) || k == 0) return 0;
            double n = ChestsOpened;
            double baseCost = B.Chest.Base + n * B.Chest.PerOpen + n * n * B.Chest.PerOpenSq;
            return M.Round(baseCost * k);
        }

        /// <summary>Custo em vida do baú de sangue.</summary>
        public double BloodCost() => M.Round(Player.Stats.Get(StatId.MaxHp) * B.Chest.BloodHpPct);

        public double CostOf(Chest c) => c.Free ? 0 : ChestCost(c.Kind);

        /// <summary>Arma pronta para evoluir (nível máximo + tomo exigido).</summary>
        public WeaponInst EvolutionCandidate() => Player.Weapons.FirstOrDefault(w =>
        {
            var ev = w.Def.Evolution;
            return ev != null && w.Level >= w.Def.MaxLevel && Player.Passives.Any(p => p.Id == ev.Requires);
        });

        public void OpenChest(int idx)
        {
            var c = idx >= 0 && idx < Terrain.Chests.Count ? Terrain.Chests[idx] : null;
            if (c == null || c.Opened) return;
            double cost = CostOf(c);
            var p = Player;
            if (p.Gold < cost)
            {
                Fx.Toast($"Ouro insuficiente (precisa de {cost}).", "warn");
                return;
            }
            if (c.Kind == "blood")
            {
                double hpCost = BloodCost();
                if (p.Hp <= hpCost + 1)
                {
                    Fx.Toast($"O baú pede {hpCost} de vida. Você não aguentaria.", "warn");
                    return;
                }
                p.Hp -= hpCost;
                p.HurtFlash = 0.3;
                Fx.Sfx("hurt");
                Fx.Burst(c.X, Terrain.Height(c.X, c.Z) + 1, c.Z, 0x8b0000, 30, 6);
            }
            c.Opened = true;
            double y = Terrain.Height(c.X, c.Z);

            if (c.Kind == "mimic")
            {
                int i = Combat.SpawnEnemy(this, EnemiesData.EnemyIndex["mimic"], c.X, c.Z);
                if (i >= 0) Enemies.AtkT[i] = 0.8;
                Fx.Toast("É UM MÍMICO!", "boss");
                Fx.Sfx("growl");
                Fx.Shake(0.8);
                Fx.Burst(c.X, y + 1, c.Z, 0x8b0000, 30, 8);
                return;
            }

            p.Gold -= cost;
            if (cost > 0) ChestsOpened++;
            Fx.Sfx("chest");
            Fx.Burst(c.X, y + 1, c.Z, c.Kind == "gold" ? 0xffd54f : c.Kind == "blood" ? 0xff1744 : 0xd7ccc8, 30, 8);

            var evo = EvolutionCandidate();
            if (evo != null && evo.Def.Evolution != null)
            {
                string from = evo.Def.Name;
                evo.Def = WeaponsData.WeaponById[evo.Def.Evolution.Into];
                Weapons.MarkDirty(evo);
                Evolutions++;
                Fx.Toast($"EVOLUÇÃO! {from} → {evo.Def.Name}", "boss");
                Fx.Sfx("evolve");
                Fx.Shake(0.6);
                if (c.Kind != "gold") return;
            }
            double luck = p.Stats.Get(StatId.Luck) + B.Chest.Luck[c.Kind];
            int rolls = c.Kind == "gold" && evo == null ? 2 : 1;
            for (int r = 0; r < rolls; r++)
            {
                if (Rng.Next() < B.Chest.ItemChance[c.Kind])
                {
                    var it = Upgrades.RollItem(Rng, luck, Items.AvailableItems(this), c.Kind == "gold" ? 2 : 0);
                    if (it != null)
                    {
                        Items.AddItem(this, it.Id);
                        Fx.ItemGet(it.Id);
                        Fx.Toast($"{ChestNames[c.Kind]}: {it.Name} ({Upgrades.RarityNames[(int)it.Rarity]})", it.Rarity >= 3 ? "boss" : "good");
                        continue;
                    }
                }
                var opts = Upgrades.RollOptions(Rng, Loadout(), Banished, luck, 1);
                if (opts.Count == 0) return;
                var opt = opts[0];
                double lvl = LevelOf(opt);
                ApplyOption(opt);
                var t = Upgrades.DescribeOption(opt, lvl);
                string rarity = opt.Type == "weaponUp" || opt.Type == "passiveUp" ? $" ({Upgrades.RarityNames[opt.Rarity]})" : "";
                Fx.Toast($"{ChestNames[c.Kind]}: {t.Title} — {t.Tag}{rarity}", "good");
            }
        }

        /// <summary>Altar de sangue: troca vida máxima por uma bênção forte.</summary>
        public void UseAltar(int idx)
        {
            var s = idx >= 0 && idx < Terrain.Sites.Count ? Terrain.Sites[idx] : null;
            var p = Player;
            if (s == null || s.Used || s.Kind != "altar") return;
            double cost = M.Round(p.Stats.Get(StatId.MaxHp) * B.Sites.AltarHpPct);
            if (p.Hp <= cost + 1)
            {
                Fx.Toast($"O altar exige {cost} de vida.", "warn");
                return;
            }
            s.Used = true;
            p.Hp -= cost;
            p.HurtFlash = 0.3;
            Fx.Sfx("altar");
            Fx.Burst(s.X, Terrain.Height(s.X, s.Z) + 1.5, s.Z, 0xb71c1c, 50, 9);
            Options = Upgrades.RollShrineBuffs(Rng, p.Stats.Get(StatId.Luck) + B.Sites.AltarLuck);
            State = WorldState.Shrine;
        }

        void UpdateInteractables(in InputFrame input, double dt)
        {
            var p = Player;
            NearChest = -1;
            var chests = Terrain.Chests;
            for (int i = 0; i < chests.Count; i++)
            {
                var c = chests[i];
                if (c.Opened) continue;
                double dx = c.X - p.X;
                double dz = c.Z - p.Z;
                if (dx * dx + dz * dz < 2.8 * 2.8)
                {
                    NearChest = i;
                    break;
                }
            }
            NearSite = -1;
            var sites = Terrain.Sites;
            for (int i = 0; i < sites.Count; i++)
            {
                var s = sites[i];
                if (s.Used) continue;
                double d = M.Hypot(s.X - p.X, s.Z - p.Z);
                if (s.Kind == "campfire")
                {
                    if (d < 4.5)
                    {
                        NearSite = i;
                        double max = p.Stats.Get(StatId.MaxHp);
                        if (p.Hp < max)
                        {
                            double heal = Math.Min(Math.Min(max * B.Sites.CampfireHealPerSec * dt, max - p.Hp), s.Charge * max);
                            p.Hp += heal;
                            s.Charge -= heal / max;
                            if (s.Charge <= 0.001)
                            {
                                s.Used = true;
                                Fx.Toast("A fogueira se apaga.", "info");
                            }
                        }
                    }
                }
                else if (d < 3.4 && NearChest < 0) NearSite = i;
            }

            var portal = Terrain.Portal;
            NearPortal = portal.HasValue && PortalState != "boss" && M.Hypot(portal.Value.X - p.X, portal.Value.Z - p.Z) < B.Run.PortalRadius;

            if (input.Interact)
            {
                if (NearChest >= 0) OpenChest(NearChest);
                else if (NearSite >= 0)
                {
                    string kind = sites[NearSite].Kind;
                    if (kind == "altar") UseAltar(NearSite);
                    else if (kind == "merchant") OpenMerchant(NearSite);
                }
                else if (NearPortal) UsePortal();
            }

            if (BossWarded)
            {
                int left = 0;
                foreach (var a in Altars)
                {
                    if (a.Done) continue;
                    if (M.Hypot(a.X - p.X, a.Z - p.Z) < B.Run.AltarRadius)
                    {
                        a.Charge += dt;
                        if (a.Charge >= B.Run.AltarSec)
                        {
                            a.Done = true;
                            Fx.Sfx("shrine");
                            Fx.Burst(a.X, Terrain.Height(a.X, a.Z) + 1, a.Z, 0xb388ff, 40, 9);
                        }
                    }
                    else a.Charge = Math.Max(0, a.Charge - dt * 0.5);
                    if (!a.Done) left++;
                }
                if (left == 0) UnwardBoss();
            }

            foreach (var l in Terrain.Lairs)
            {
                if (l.State != 0) continue;
                if (M.Hypot(l.X - p.X, l.Z - p.Z) < B.Sites.LairWakeDist)
                {
                    l.State = 1;
                    int idx = EnemiesData.EnemyIndex[l.Villain];
                    Spawner.SpawnVillain(this, idx, l.X, l.Z);
                    Fx.Toast($"Você invadiu o covil de {EnemiesData.Enemies[idx].Name}!", "boss");
                }
            }

            ActiveShrine = -1;
            var shrines = Terrain.Shrines;
            for (int i = 0; i < shrines.Count; i++)
            {
                var s = shrines[i];
                if (s.Used) continue;
                bool inside = M.Hypot(s.X - p.X, s.Z - p.Z) < s.R;
                if (!inside)
                {
                    s.Charge = Math.Max(0, s.Charge - dt * 0.5);
                    continue;
                }
                ActiveShrine = i;
                s.Charge += dt;
                if (s.Charge >= B.Sites.ShrineTime[s.Kind])
                {
                    s.Used = true;
                    ActivateShrine(s.Kind, s.X, s.Z);
                }
            }
        }

        public double ShrineProgress(int i)
        {
            var s = i >= 0 && i < Terrain.Shrines.Count ? Terrain.Shrines[i] : null;
            return s != null ? Math.Min(1, s.Charge / B.Sites.ShrineTime[s.Kind]) : 0;
        }

        void ActivateShrine(string kind, double x, double z)
        {
            Fx.Sfx("shrine");
            Fx.Burst(x, Terrain.Height(x, z) + 1, z, kind == "curse" ? 0xb71c1c : 0x80d8ff, 40, 9);
            if (kind == "power")
            {
                Options = Upgrades.RollShrineBuffs(Rng, Player.Stats.Get(StatId.Luck));
                State = WorldState.Shrine;
            }
            else if (kind == "greed")
            {
                double g = M.Round((B.Sites.GreedGold.Base + Time * B.Sites.GreedGold.PerSec) * Player.Stats.Get(StatId.GoldGain));
                Player.Gold += g;
                MaxGold = Math.Max(MaxGold, Player.Gold);
                Fx.Toast($"Santuário da Ganância: +{g} de ouro… e eles ouviram.", "warn");
                string ring = StageDef.Waves[0].Mix[0].Id;
                Spawner.RunEvent(this, new WaveEvent { At = Time, Type = "ring", Enemy = ring, Count = 20, Message = "" });
            }
            else
            {
                Curse++;
                AddStats(new Modifier(StatId.XpGain, pct: B.Sites.CurseXp));
                Fx.Toast($"Maldição aceita: mais inimigos, +{M.Round(B.Sites.CurseXp * 100)}% de XP.", "warn");
            }
        }

        // ---------------- Chefes e atos ----------------

        public void AddBoss(int idx, string kind) => Bosses.Add(new BossState { Idx = idx, Kind = kind, AtkT = 2.5 });

        public void RemoveBoss(int idx)
        {
            int k = Bosses.FindIndex(b => b.Idx == idx);
            if (k >= 0) Bosses.RemoveAt(k);
        }

        /// <summary>Chefe derrotado: vitória na arena; numa fase, abre o portal.</summary>
        public void OnBossDefeated()
        {
            MagnetAll();
            ActsCleared = Math.Max(ActsCleared, Stage);
            if (Arena)
            {
                Won = true;
                BossWarded = false;
                Altars = new List<Altar>();
                State = WorldState.Victory;
                Fx.Toast("O CEIFADOR COROADO CAIU! A NOITE ACABOU.", "boss");
                return;
            }
            PortalState = "open";
            if (!Endless && Time < Duration - B.Run.AfterBossSec)
            {
                Time = Duration - B.Run.AfterBossSec;
                var evs = StageDef.Events;
                while (Spawner.EventIdx < evs.Length && evs[Spawner.EventIdx].At <= Time) Spawner.EventIdx++;
            }
            Fx.Toast($"{EnemiesData.EnemyById[StageDef.BossId].Name.ToUpperInvariant()} CAIU!", "boss");
            Fx.Toast(HasNextStage ? "O portal se abriu. Entre antes do Enxame Final!" : "O portal se abriu.", "warn");
        }

        /// <summary>Há uma próxima fase?</summary>
        public bool HasNextStage => Stage < StagesData.LastStage;

        /// <summary>Portal: invoca o chefe da fase, leva à arena final ou atravessa para a próxima fase.</summary>
        public void UsePortal()
        {
            var portal = Terrain.Portal;
            if (!portal.HasValue || State != WorldState.Playing) return;
            if (PortalState == "idle")
            {
                if (StageDef.FinalArena)
                {
                    EnterArena();
                    return;
                }
                PortalState = "boss";
                int idx = EnemiesData.EnemyIndex[StageDef.BossId];
                double a = Rng.Range(0, Math.PI * 2);
                Spawner.SpawnVillain(this, idx, portal.Value.X + M.Sin(a) * 9, portal.Value.Z + M.Cos(a) * 9);
                Fx.Toast($"{EnemiesData.Enemies[idx].Name.ToUpperInvariant()} ATRAVESSA O PORTAL!", "boss");
            }
            else if (PortalState == "open" && HasNextStage) AdvanceStage();
        }

        /// <summary>Arena do chefe final: mapa pequeno e fechado, cronômetro próprio, sem eventos.</summary>
        public void EnterArena()
        {
            TotalTime += Time;
            Time = 0;
            Arena = true;
            Endless = false;
            swarmWarned = false;
            PortalState = "boss";
            StageVersion++;
            Terrain = new Terrain(new Rng(Xor(seed, 0xa5e1a)), Stage, "arena");
            ResetMap();
            var p = Player;
            p.X = p.Px = 0;
            p.Z = p.Pz = B.Run.ArenaRadius * 0.6;
            p.Y = p.Py = Terrain.Height(p.X, p.Z);
            int idx = EnemiesData.EnemyIndex[StageDef.BossId];
            Spawner.SpawnVillain(this, idx, 0, -B.Run.ArenaRadius * 0.4);
            Fx.Toast("A ARENA DO CEIFADOR COROADO", "boss");
            Fx.Toast($"Derrote-o em {M.Round(B.Run.ArenaSec / 60)} minutos.", "warn");
        }

        /// <summary>O chefe final muda de fase: fica protegido e surgem altares na arena.</summary>
        public void WardBoss(int i)
        {
            if (!Arena || BossWarded) return;
            BossWarded = true;
            Enemies.ImmuneT[i] = 1e9;
            double a0 = Rng.Range(0, Math.PI * 2);
            double r = B.Run.ArenaRadius * 0.65;
            Altars = new List<Altar>();
            for (int k = 0; k < B.Run.Altars; k++)
            {
                double a = a0 + (k / B.Run.Altars) * Math.PI * 2;
                Altars.Add(new Altar { X = M.Sin(a) * r, Z = M.Cos(a) * r });
            }
            Fx.Toast("Ele se protege com a coroa! Tome os altares.", "boss");
            Fx.Sfx("bell");
        }

        void UnwardBoss()
        {
            BossWarded = false;
            Altars = new List<Altar>();
            foreach (var b in Bosses) if (b.Kind == "boss") Enemies.ImmuneT[b.Idx] = 0;
            Fx.Toast("A proteção caiu! Ataque!", "good");
            Fx.Shake(1);
        }

        public void ContinueEndless()
        {
            if (State == WorldState.Victory)
            {
                State = WorldState.Playing;
                Endless = true;
                endlessStart = Math.Min(Time, Duration);
                Fx.Toast("Noite eterna: a horda não para de crescer.", "warn");
            }
        }

        /// <summary>Desce para o próximo ato: novo mapa e novos inimigos; a build continua.</summary>
        public void AdvanceStage()
        {
            if (PortalState != "open" || !HasNextStage) return;
            TotalTime += Time;
            Time = 0;
            Stage++;
            ChampionT = B.Champion.FirstAtSec;
            StageDef = StagesData.StageDef(Stage);
            StageVersion++;
            Endless = false;
            swarmWarned = false;
            PortalState = "idle";
            Terrain = new Terrain(new Rng(Xor(seed, 0x9e3779b9 * (double)Stage)), Stage);
            ResetMap();
            var p = Player;
            p.X = p.Px = 0;
            p.Z = p.Pz = 0;
            p.Y = p.Py = Terrain.Height(0, 0);
            Fx.Toast(StageDef.Name.ToUpperInvariant(), "boss");
            Fx.Toast(StageDef.Subtitle, "warn");
            Fx.Sfx("boss");
        }

        /// <summary>Limpa o mapa para uma fase nova e cura o jogador.</summary>
        void ResetMap()
        {
            Explored.Fill(0);
            Enemies.S.Clear();
            Proj.S.Clear();
            Pickups.S.Clear();
            Areas.S.Clear();
            Bosses.Clear();
            Spawner = new Spawner();
            BloodMoon = 0;
            FogT = 0;
            StillT = 0;
            trailN = 0;
            ChestsOpened = Math.Floor(ChestsOpened / 2);
            HordeT = 0;
            BossWarded = false;
            Altars = new List<Altar>();
            var p = Player;
            p.Vx = p.Vz = p.Vy = 0;
            p.Hp = p.Stats.Get(StatId.MaxHp);
            p.Iframes = 2;
            State = WorldState.Playing;
        }

        // ---------------- Resultado ----------------

        public RunSummary Summary()
        {
            double items = 0;
            for (int i = 0; i < ItemCounts.Length; i++) items += ItemCounts[i];
            return new RunSummary
            {
                Character = Player.Char.Id,
                Seconds = TotalTime + Time,
                OvertimeSec = EndlessSec(),
                Kills = Player.Kills,
                Level = Player.Level,
                Gold = Player.Gold,
                MaxGold = MaxGold,
                Won = Won,
                MinibossKilled = MinibossKilled,
                Evolutions = Evolutions,
                Villains = VillainsKilled,
                ReaperKilled = ReaperKilled,
                Acts = ActsCleared,
                Stage = Stage,
                Nightmare = Nightmare,
                Items = items,
                KillsByEnemy = new Dictionary<string, double>(KillsByEnemy),
                KillsByWeapon = new Dictionary<string, double>(KillsBy),
                DamageByWeapon = new Dictionary<string, double>(DamageBy),
            };
        }
    }
}
