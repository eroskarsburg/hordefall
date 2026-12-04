// Port de src/game/items.ts — itens passivos e seus gatilhos (acerto, abate, pulo, dano sofrido, periódicos).
using System;
using System.Collections.Generic;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using static Hordefall.Sim.Game.Caps;
using B = Hordefall.Sim.Content.BalanceData;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    public static class Items
    {
        /// <summary>Slot de cooldown/atribuição de dano dos itens (armas usam 0..5, habilidades 7).</summary>
        public const int ITEM_SLOT = 6;

        static double N(string id, string key) => ItemsData.ItemById[id].N[key];
        public static double ItemCount(World w, string id) => w.ItemCounts[ItemsData.ItemIndex[id]];
        /// <summary>Máximo de cópias: o do item ou o padrão da raridade.</summary>
        public static double ItemMax(ItemDef d) => d.Max ?? B.ItemMaxByRarity[(int)d.Rarity];

        static bool T(double v) => v != 0 && !double.IsNaN(v);

        /// <summary>Adiciona uma cópia do item (aplica os modificadores passivos).</summary>
        public static void AddItem(World w, string id)
        {
            var def = ItemsData.ItemById[id];
            int k = ItemsData.ItemIndex[id];
            if (w.ItemCounts[k] >= ItemMax(def)) return;
            w.ItemCounts[k] = w.ItemCounts[k] + 1;
            if (def.Mods != null)
            {
                var list = new List<Modifier>();
                foreach (var m in def.Mods) list.Add(Stats.ScaleModifier(m, 1));
                w.AddStats(list);
            }
            w.ItemVersion++;
        }

        /// <summary>Itens que ainda podem ser obtidos (respeitando `max`).</summary>
        public static List<ItemDef> AvailableItems(World w)
        {
            var o = new List<ItemDef>();
            foreach (var d in ItemsData.Items) if (w.ItemCounts[ItemsData.ItemIndex[d.Id]] < ItemMax(d)) o.Add(d);
            return o;
        }

        /// <summary>Multiplicador de dano de itens + embalo contra o inimigo `i`.</summary>
        public static double ItemDamageMult(World w, int i, EnemyDef def)
        {
            var e = w.Enemies;
            double m = 1 + w.MomentumBonus;
            double crown = ItemCount(w, "bone_crown");
            if (T(crown) && (e.Elite[i] != 0 || EnemiesData.IsBossLike(def))) m *= 1 + crown * N("bone_crown", "pct");
            double sh = ItemCount(w, "reaper_shackles");
            if (T(sh) && (e.SlowT[i] > 0 || e.BurnT[i] > 0)) m *= 1 + sh * N("reaper_shackles", "pct");
            return m;
        }

        /// <summary>Chamado em cada acerto com dano (não em DoT).</summary>
        public static void OnItemHit(World w, int i, double dmg, bool crit)
        {
            var e = w.Enemies;
            double nail = ItemCount(w, "rusty_nail");
            if (T(nail) && w.Rng.Next() < nail * N("rusty_nail", "chance"))
            {
                e.BurnT[i] = 3;
                double d = N("rusty_nail", "dps") * w.Player.Stats.Get(StatId.Damage);
                if (d > e.BurnDps[i]) e.BurnDps[i] = d;
                e.BurnSlot[i] = ITEM_SLOT;
            }
            if (!crit) return;
            if (T(ItemCount(w, "blood_pact")))
            {
                var p = w.Player;
                double max = p.Stats.Get(StatId.MaxHp);
                p.Hp = Math.Min(max, p.Hp + max * N("blood_pact", "heal"));
            }
            double eye = ItemCount(w, "glass_eye");
            if (T(eye) && w.GlassEyeBudget > 0)
            {
                w.GlassEyeBudget--;
                w.DeferChain(e.X[i], e.Y[i] + 1, e.Z[i], i, dmg * eye * N("glass_eye", "frac"), N("glass_eye", "range"));
            }
        }

        /// <summary>Chamado ao matar.</summary>
        public static void OnItemKill(World w, double x, double z, bool elite)
        {
            var p = w.Player;
            double D = p.Stats.Get(StatId.Damage);
            double bell = ItemCount(w, "death_bell");
            if (T(bell) && w.EmberBudget > 0 && w.Rng.Next() < bell * N("death_bell", "chance"))
            {
                w.EmberBudget--;
                w.DeferBlast(x, z, N("death_bell", "r"), N("death_bell", "dmg") * D, 4, ITEM_SLOT, 0xb0bec5);
            }
            if (elite && T(ItemCount(w, "blood_vial")))
            {
                double max = p.Stats.Get(StatId.MaxHp);
                p.Hp = Math.Min(max, p.Hp + max * N("blood_vial", "heal") * ItemCount(w, "blood_vial"));
                w.Fx.Sfx("heal");
            }
            double heart = ItemCount(w, "beating_heart");
            if (T(heart))
            {
                w.HeartKills += heart;
                double per = N("beating_heart", "per");
                if (w.HeartKills >= per && w.HeartBonus < N("beating_heart", "cap"))
                {
                    w.HeartKills -= per;
                    w.HeartBonus++;
                    w.AddStats(new[] { new Modifier(StatId.MaxHp, flat: 1) });
                }
            }
            if (T(ItemCount(w, "necro_tome")) && w.Rng.Next() < N("necro_tome", "chance"))
            {
                double a = w.Rng.Range(0, Math.PI * 2);
                int pi = Combat.SpawnProj(w, 0, PK_HOMING, x, w.Terrain.Height(x, z) + 1.2, z, M.Sin(a), M.Cos(a), 14, N("necro_tome", "dmg") * D,
                    N("necro_tome", "life"), 0.5, 12, ITEM_SLOT, 0x76ff03, 0, 0, 1, -1);
                if (pi >= 0) w.Proj.Art[pi] = (int)VfxData.Vfx.Soul;
            }
        }

        /// <summary>Ao pular.</summary>
        public static void OnItemJump(World w)
        {
            double c = ItemCount(w, "crow_feather");
            if (!T(c)) return;
            var p = w.Player;
            double cnt = N("crow_feather", "count") * c;
            for (int k = 0; k < cnt; k++)
            {
                double a = p.Facing + (k - (cnt - 1) / 2) * 0.28;
                int pi = Combat.SpawnProj(w, 0, PK_STRAIGHT, p.X, p.Y + 1.2, p.Z, M.Sin(a), M.Cos(a), 24, N("crow_feather", "dmg") * p.Stats.Get(StatId.Damage), 1.2, 0.35, 2, ITEM_SLOT, 0x90a4ae, 0, 0, 2);
                if (pi >= 0) w.Proj.Art[pi] = (int)VfxData.Vfx.Feather;
            }
        }

        /// <summary>Ao sofrer dano. Retorna o multiplicador de dano recebido.</summary>
        public static double OnItemHurt(World w, bool strong)
        {
            var p = w.Player;
            double rose = ItemCount(w, "black_rose");
            if (T(rose) && w.Time >= w.RoseT)
            {
                w.RoseT = w.Time + 0.5;
                double cnt = N("black_rose", "count") * rose;
                for (int k = 0; k < cnt; k++)
                {
                    double a = (k / cnt) * Math.PI * 2;
                    int pi = Combat.SpawnProj(w, 0, PK_STRAIGHT, p.X, p.Y + 1, p.Z, M.Sin(a), M.Cos(a), 20, N("black_rose", "dmg") * p.Stats.Get(StatId.Damage), 0.8, 0.35, 3, ITEM_SLOT, 0xad1457, 0, 0, 3);
                    if (pi >= 0) w.Proj.Art[pi] = (int)VfxData.Vfx.Thorn;
                }
            }
            double crown = ItemCount(w, "bone_crown");
            return strong && T(crown) ? Math.Max(0.3, 1 - crown * N("bone_crown", "pct")) : 1;
        }

        /// <summary>Efeitos periódicos (chamado a cada tick).</summary>
        public static void Update(World w, double dt)
        {
            var p = w.Player;
            double baseSpd = p.Stats.Get(StatId.MoveSpeed);
            double fast = Math.Max(0, Math.Min(1, (p.Speed2d / baseSpd - 1) / B.Momentum.Span));
            double hell = ItemCount(w, "hell_momentum");
            w.MomentumBonus = fast * B.Momentum.MaxBonus + (fast > 0.3 ? hell * N("hell_momentum", "dmg") : 0);
            if (T(hell) && fast > 0.3)
            {
                w.TrailT -= dt;
                if (w.TrailT <= 0)
                {
                    w.TrailT = 0.22;
                    Combat.SpawnArea(w, AR_POOL, p.X, p.Z, 1.6, 1.6, 0, N("hell_momentum", "trail") * p.Stats.Get(StatId.Damage), ITEM_SLOT, 0xff6d00, burn: 4, art: (int)VfxData.Vfx.FireTrail);
                }
            }

            if (w.Relic == "cursed_doll")
            {
                w.DollT -= dt;
                if (w.DollT <= 0)
                {
                    w.DollT = 3;
                    int t = w.NearestExcludingOne(p.X, p.Z, 26, -1);
                    if (t >= 0)
                    {
                        double baseA = M.Atan2(w.Enemies.X[t] - p.X, w.Enemies.Z[t] - p.Z);
                        for (int k = -1; k <= 1; k++)
                        {
                            double a = baseA + k * 0.45;
                            int pi = Combat.SpawnProj(w, 0, PK_HOMING, p.X + 0.9, p.Y + 2.1, p.Z, M.Sin(a), M.Cos(a), 17, 9 * p.Stats.Get(StatId.Damage), 2.2, 0.45, 1, 7, 0xff4fa3, 0, 0.1, 1, t);
                            if (pi >= 0) w.Proj.Art[pi] = (int)VfxData.Vfx.Thorn;
                        }
                        w.Fx.Sfx("blink");
                    }
                }
            }

            double lantern = ItemCount(w, "ghost_lantern");
            if (T(lantern))
            {
                w.LanternT -= dt * lantern;
                if (w.LanternT <= 0)
                {
                    w.LanternT = N("ghost_lantern", "every");
                    int t = w.NearestExcludingOne(p.X, p.Z, 30, -1);
                    if (t >= 0)
                    {
                        double a = M.Atan2(w.Enemies.X[t] - p.X, w.Enemies.Z[t] - p.Z);
                        int pi = Combat.SpawnProj(w, 0, PK_HOMING, p.X, p.Y + 1.8, p.Z, M.Sin(a), M.Cos(a), 18, N("ghost_lantern", "dmg") * p.Stats.Get(StatId.Damage), 2.5, 0.5, 2, ITEM_SLOT, 0x80d8ff, 0, 0.1, 2, t);
                        if (pi >= 0) w.Proj.Art[pi] = (int)VfxData.Vfx.Lantern;
                    }
                }
            }

            if (T(ItemCount(w, "stopped_clock")))
            {
                w.ClockT -= dt;
                if (w.ClockT <= 0)
                {
                    w.ClockT = N("stopped_clock", "every");
                    var e = w.Enemies;
                    double R = N("stopped_clock", "r");
                    int q = w.QueryEnemies(p.X, p.Z, R);
                    for (int k = 0; k < q; k++)
                    {
                        int i = w.Qbuf[k];
                        if (e.S.Alive[i] == 0) continue;
                        e.SlowT[i] = N("stopped_clock", "dur");
                        e.SlowAmt[i] = 0.95;
                    }
                    w.Fx.Toast("O tempo para.", "info");
                    w.Fx.Sfx("bell");
                    w.Fx.Burst(p.X, p.Y + 1.5, p.Z, 0xb0bec5, 40, 12);
                }
            }
        }

        /// <summary>Velocidade extra dos inimigos (Coroa do Eclipse).</summary>
        public static double EnemySpeedMult(World w) => 1 + ItemCount(w, "eclipse_crown") * N("eclipse_crown", "enemySpeed");
        /// <summary>Redução de recarga da habilidade (Ampulheta Rachada).</summary>
        public static double AbilityCdMult(World w) => Math.Max(0.5, 1 - ItemCount(w, "cracked_hourglass") * N("cracked_hourglass", "abilityCdr"));
        /// <summary>Chance de supercrítico (Olho do Abismo).</summary>
        public static double SuperCritChance(World w) => ItemCount(w, "abyss_eye") * N("abyss_eye", "chance");
    }
}
