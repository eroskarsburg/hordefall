// Port de src/game/combat.ts — criação de entidades, dano a inimigos e ao jogador, explosões.
using System;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using static Hordefall.Sim.Game.Caps;
using B = Hordefall.Sim.Content.BalanceData;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    public static class Combat
    {
        static double Or1(double v) => v == 0 || double.IsNaN(v) ? 1 : v;

        // ---------------- Spawns ----------------

        /// <summary>
        /// Cria um inimigo. elite: 0 comum · 1 elite (de evento: deixa baú) · 2 campeão · 3 elite errante.
        /// </summary>
        public static int SpawnEnemy(World w, int defIdx, double x, double z, int elite = 0)
        {
            var e = w.Enemies;
            int i = e.S.Alloc();
            if (i < 0) return -1;
            var def = EnemiesData.Enemies[defIdx];
            var sc = WavesData.EnemyScaling(w.ScalingCtx());
            bool isBoss = EnemiesData.IsBossLike(def);
            int lvl = elite;
            if (lvl == 0 && !isBoss && def.Behavior != "summoner" && w.Rng.Next() < Scaling.EliteChance(w)) lvl = 3;
            double eliteHp = lvl != 0 ? B.Elite.Hp : 1;
            e.Type[i] = defIdx;
            e.X[i] = x; e.Px[i] = x;
            e.Z[i] = z; e.Pz[i] = z;
            double hy = w.Terrain.Height(x, z);
            e.Y[i] = hy; e.Py[i] = hy;
            e.Kbx[i] = 0; e.Kbz[i] = 0;
            e.Dvx[i] = 0; e.Dvz[i] = 0; e.DashT[i] = 0;
            double hp = def.Hp * (isBoss ? 1 + (sc.hp / Scaling.AdaptiveFor(w, "hp") - 1) * B.BossScaleShare : sc.hp / Scaling.AdaptiveFor(w, "hp")) * eliteHp;
            if (isBoss)
            {
                bool boss = def.Behavior == "boss";
                double pm = w.PowerMinutes();
                hp = (boss ? B.TtkTarget.Boss : B.TtkTarget.Mini) * BalanceData.ExpectedDps(pm) * (boss ? B.TtkTarget.FocusShare.Boss : B.TtkTarget.FocusShare.Mini)
                     * (1 + w.Nightmare * B.Nightmare.Hp) * Scaling.BossPowerMult(w);
            }
            else if (lvl != 0) hp *= Scaling.BossPowerMult(w) * (lvl == 2 ? B.Champion.HpMult : 1);
            else hp *= Scaling.AdaptiveFor(w, "hp");
            e.MaxHp[i] = hp; e.Hp[i] = hp;
            double bossRamp = Math.Min(B.BossDmgRamp.Max, B.BossDmgRamp.Base + B.BossDmgRamp.PerMin * w.PowerMinutes());
            e.Dmg[i] = def.Damage * (isBoss ? bossRamp * (1 + (sc.dmg - 1) * B.BossScaleShare) : sc.dmg) * (lvl != 0 ? B.Elite.Dmg : 1) * (lvl == 2 ? B.Champion.DmgMult : 1);
            double spT = Math.Min(B.EnemySpeed.Cap, 1 + B.EnemySpeed.PerMin * w.PowerMinutes());
            e.Speed[i] = def.Speed * (lvl != 0 ? B.Elite.Speed : 1) * (isBoss ? 1 : spT) * w.Rng.Range(0.92, 1.08);
            e.Radius[i] = def.Radius * (lvl != 0 ? B.Elite.Radius : 1) * (lvl == 2 ? B.Champion.Scale : 1);
            e.Scale[i] = def.Scale * (lvl != 0 ? B.Elite.Scale : 1) * (lvl == 2 ? B.Champion.Scale : 1);
            e.Armor[i] = Scaling.EnemyArmor(w, def, lvl, def.Hp * sc.hp);
            e.Affix[i] = 0;
            e.Shield[i] = 0; e.ShieldMax[i] = 0; e.ShieldT[i] = 0; e.ImmuneT[i] = 0; e.BuffT[i] = 0;
            e.WardT[i] = 3;
            e.SummonT[i] = 3;
            e.Flash[i] = 0;
            e.BurnT[i] = 0; e.BurnDps[i] = 0; e.BurnTick[i] = 0;
            e.BurnSlot[i] = -1;
            e.SlowT[i] = 0; e.SlowAmt[i] = 0;
            e.AtkT[i] = 0.5;
            e.StateT[i] = w.Rng.Range(1, 3);
            e.State[i] = 0;
            e.Facing[i] = 0;
            e.Phase[i] = w.Rng.Range(0, Math.PI * 2);
            e.Elite[i] = lvl;
            e.Hit0[i] = -1;
            if (lvl != 0) Scaling.RollAffixes(w, i, lvl == 2 || w.Time / 60 >= B.EliteSpawn.TwoAffixesFromMin ? 2 : 1);
            Array.Clear(e.HitCd.A, i * HIT_SLOTS, HIT_SLOTS);
            return i;
        }

        public static int SpawnEnemyById(World w, string id, double x, double z, int elite = 0) =>
            SpawnEnemy(w, EnemiesData.EnemyIndex[id], x, z, elite);

        public static int SpawnProj(
            World w, int owner, int kind, double x, double y, double z, double dirX, double dirZ,
            double speed, double dmg, double life, double radius, double pierce, int slot, int color,
            int visual = 0, double crit = 0, double kb = 0, int target = -1, double aux = 0)
        {
            var p = w.Proj;
            int i = p.S.Alloc();
            if (i < 0) return -1;
            double l = Or1(M.Hypot(dirX, dirZ));
            p.X[i] = x; p.Px[i] = x;
            p.Y[i] = y; p.Py[i] = y;
            p.Z[i] = z; p.Pz[i] = z;
            p.Vx[i] = (dirX / l) * speed;
            p.Vz[i] = (dirZ / l) * speed;
            p.Speed[i] = speed;
            p.Dmg[i] = dmg;
            p.Life[i] = life;
            p.T[i] = 0;
            p.Aux[i] = aux;
            p.Radius[i] = radius;
            p.Pierce[i] = JsInt.ToInt32(pierce);
            p.Owner[i] = owner;
            p.Kind[i] = kind;
            p.Slot[i] = slot;
            p.Target[i] = target;
            p.Last0[i] = -1; p.Last1[i] = -1;
            p.Color[i] = color;
            p.Visual[i] = visual;
            p.Art[i] = 0;
            p.Crit[i] = crit;
            p.Kb[i] = kb;
            return i;
        }

        public static void SpawnEnemyShot(World w, double x, double y, double z, double dx, double dz, double speed, double dmg, int color = 0xff4fa0, int art = -1)
        {
            if (art < 0) art = (int)VfxData.Vfx.Hostile;
            int i = SpawnProj(w, 1, PK_STRAIGHT, x, y, z, dx, dz, speed, dmg, 4, 0.45, 0, -1, color);
            if (i >= 0) w.Proj.Art[i] = art;
        }

        public static int SpawnPickup(World w, int type, double x, double z, double value)
        {
            var g = w.Pickups;
            int i = g.S.Alloc();
            if (i < 0) return -1;
            g.Type[i] = type;
            double px = x + w.Rng.Range(-0.4, 0.4);
            g.X[i] = px; g.Px[i] = px;
            double pz = z + w.Rng.Range(-0.4, 0.4);
            g.Z[i] = pz; g.Pz[i] = pz;
            double py = w.Terrain.Height(g.X[i], g.Z[i]) + 0.6;
            g.Y[i] = py; g.Py[i] = py;
            g.Value[i] = value;
            g.Attract[i] = 0;
            g.Vel[i] = 0;
            g.Age[i] = 0;
            return i;
        }

        public static int SpawnArea(
            World w, int kind, double x, double z, double r, double life, double delay, double dmg, int slot, int color,
            double slow = 0, double burn = 0, double crit = 0, double kb = 0, bool hurtsEnemies = false, int src = 0, int art = 0)
        {
            var a = w.Areas;
            int i = a.S.Alloc();
            if (i < 0) return -1;
            a.Kind[i] = kind;
            a.X[i] = x;
            a.Z[i] = z;
            a.Y[i] = w.Terrain.Height(x, z);
            a.R[i] = r;
            a.Life[i] = life; a.MaxLife[i] = life;
            a.Delay[i] = delay; a.MaxDelay[i] = delay;
            a.Dmg[i] = dmg;
            a.Slot[i] = slot;
            a.Color[i] = color;
            a.TickT[i] = 0;
            a.Slow[i] = slow;
            a.Burn[i] = burn;
            a.Crit[i] = crit;
            a.Kb[i] = kb;
            a.HurtsEnemies[i] = hurtsEnemies ? 1 : 0;
            a.Src[i] = src;
            a.Art[i] = art;
            return i;
        }

        // ---------------- Dano ----------------

        /// <summary>Pronto para acertar o inimigo `ei` pelo slot `slot`? Registra o próximo instante permitido.</summary>
        public static bool HitReady(World w, int ei, int slot, double cd)
        {
            if (slot < 0) return true;
            int k = ei * HIT_SLOTS + slot;
            if (w.Enemies.HitCd[k] > w.Time) return false;
            w.Enemies.HitCd[k] = w.Time + cd;
            return true;
        }

        public static string WeaponIdForSlot(World w, int slot)
        {
            if (slot == Items.ITEM_SLOT) return "itens";
            if (slot == 7) return "habilidade";
            return slot >= 0 && slot < w.Player.Weapons.Count ? w.Player.Weapons[slot].Def.Id : "ambiente";
        }

        /// <summary>Aplica dano a um inimigo. Retorna o dano causado.</summary>
        public static double HitEnemy(
            World w, int i, double baseDmg, int slot, double kb, double fromX, double fromZ,
            double critBonus = 0, double burn = 0, double slow = 0, bool canCrit = true)
        {
            var e = w.Enemies;
            if (e.S.Alive[i] == 0) return 0;
            var st = w.Player.Stats;
            if (e.Hit0[i] < 0) e.Hit0[i] = w.Time;
            double dmg = baseDmg;
            bool crit = false;
            bool superCrit = false;
            if (canCrit && w.Rng.Next() < st.Get(StatId.CritChance) + critBonus)
            {
                crit = true;
                dmg *= st.Get(StatId.CritDamage);
                double sc = Items.SuperCritChance(w);
                if (sc > 0 && w.Rng.Next() < sc)
                {
                    dmg *= 2;
                    superCrit = true;
                }
            }
            dmg *= w.Rng.Range(1 - B.Combat.DamageJitter, 1 + B.Combat.DamageJitter);
            var def = EnemiesData.Enemies[e.Type[i]];
            if (w.Relic == "holy_rosary" && (e.Elite[i] != 0 || EnemiesData.IsBossLike(def))) dmg *= 1.3;
            dmg *= Items.ItemDamageMult(w, i, def);
            dmg = Scaling.Mitigate(w, i, dmg, slot, canCrit);
            if (dmg <= 0 && e.ImmuneT[i] > 0) return 0;
            w.RecentDmg += dmg;
            e.Hp[i] -= dmg;
            e.Flash[i] = 0.09;

            if (kb > 0)
            {
                double res = e.Elite[i] != 0 ? Math.Max(def.KbResist, B.Elite.KbResistMin) : def.KbResist;
                double k = kb * (1 - res);
                if (k > 0)
                {
                    double dx = e.X[i] - fromX;
                    double dz = e.Z[i] - fromZ;
                    double l = Or1(M.Hypot(dx, dz));
                    dx /= l;
                    dz /= l;
                    e.Kbx[i] += dx * k * B.Combat.KnockbackGain;
                    e.Kbz[i] += dz * k * B.Combat.KnockbackGain;
                }
            }
            if (burn > 0)
            {
                e.BurnT[i] = B.Combat.BurnDuration;
                if (burn > e.BurnDps[i]) e.BurnDps[i] = burn;
                e.BurnSlot[i] = slot;
            }
            if (slow > 0)
            {
                e.SlowT[i] = B.Combat.SlowDuration;
                if (slow > e.SlowAmt[i]) e.SlowAmt[i] = slow;
            }
            double ls = st.Get(StatId.Lifesteal);
            if (ls > 0 && w.Rng.Next() < ls)
            {
                var p = w.Player;
                double max = st.Get(StatId.MaxHp);
                p.Hp = Math.Min(max, p.Hp + B.Combat.Lifesteal.Flat + max * B.Combat.Lifesteal.PctMaxHp);
            }
            if (canCrit) Items.OnItemHit(w, i, dmg, crit);

            string wid = WeaponIdForSlot(w, slot);
            w.DamageBy[wid] = w.DamageBy.TryGetValue(wid, out var prev) ? prev + dmg : dmg;
            w.Fx.Damage(e.X[i], e.Y[i] + def.Radius * e.Scale[i] + 0.8, e.Z[i], dmg, superCrit ? 2 : crit ? 1 : 0, i);
            w.Fx.Sfx(crit ? "crit" : "hit");
            if (e.Hp[i] <= 0) KillEnemy(w, i, slot);
            return dmg;
        }

        public static void KillEnemy(World w, int i, int slot, bool dropLoot = true)
        {
            var e = w.Enemies;
            if (e.S.Alive[i] == 0) return;
            var def = EnemiesData.Enemies[e.Type[i]];
            double x = e.X[i];
            double z = e.Z[i];
            bool elite = e.Elite[i] >= 1;
            bool champion = e.Elite[i] == 2;
            bool wanderer = e.Elite[i] == 3;
            bool burning = e.BurnT[i] > 0;
            bool bossLike = EnemiesData.IsBossLike(def);
            if (e.Hit0[i] >= 0)
            {
                int c = def.Behavior == "boss" ? 3 : def.Behavior == "miniboss" || def.Behavior == "villain" || champion ? 2 : elite ? 1 : 0;
                double tk = w.Time - e.Hit0[i];
                w.TtkSum[c] += tk;
                w.TtkN[c]++;
                w.TtkEma[c] = w.TtkN[c] == 1 ? tk : w.TtkEma[c] + (tk - w.TtkEma[c]) * (c == 0 ? 0.05 : 0.3);
            }
            if (e.Affix[i] != 0)
                Scaling.OnAffixDeath(w, i, (tx, tz, r, delay, dmg, color, art) => SpawnArea(w, AR_TELEGRAPH, tx, tz, r, 0.2, delay, dmg, -1, color, art: art));
            e.S.Release(i);
            w.Player.Kills++;
            string wid = WeaponIdForSlot(w, slot);
            w.KillsBy[wid] = w.KillsBy.TryGetValue(wid, out var kb) ? kb + 1 : 1;
            w.KillsByEnemy[def.Id] = w.KillsByEnemy.TryGetValue(def.Id, out var ke) ? ke + 1 : 1;
            w.Fx.Burst(x, e.Y[i] + 0.6, z, 0x5a0008, elite || bossLike ? 30 : 4, 5);
            w.Fx.Burst(x, e.Y[i] + 0.6, z, (int)def.Color, elite || bossLike ? 40 : 5, elite ? 9 : 6);
            w.Fx.Sfx("kill");

            if (burning && w.Relic == "ember_heart" && w.EmberBudget > 0)
            {
                w.EmberBudget--;
                w.DeferBlast(x, z, 3.2, 10 * w.Player.Stats.Get(StatId.Damage), 3, -1, 0xff6d00);
            }
            Items.OnItemKill(w, x, z, elite || bossLike);

            if (dropLoot)
            {
                double damp = B.DirectorXpDamping ? 1 / Math.Max(1, w.Spawner.Director * Scaling.AdaptiveFor(w, "rate")) : 1;
                double xp = def.Xp * (wanderer ? B.EliteSpawn.XpMult : elite ? B.Elite.Xp : 1) * (w.BloodMoon > 0 ? 1.5 : 1) * damp;
                if (xp >= B.Drops.BigXpSplit)
                {
                    for (int k = 0; k < 10; k++)
                    {
                        double ox = x + w.Rng.Range(-3, 3);
                        double oz = z + w.Rng.Range(-3, 3);
                        SpawnPickup(w, PU_XP, ox, oz, xp / 10);
                    }
                }
                else SpawnPickup(w, PU_XP, x, z, xp);
                double gg = w.Player.Stats.Get(StatId.GoldGain);
                if (w.Rng.Next() < B.Drops.GoldChance) SpawnPickup(w, PU_GOLD, x, z, Math.Max(1, M.Round(w.Rng.Int((int)B.Drops.GoldMin, (int)B.Drops.GoldMax) * gg)));
                if (w.Rng.Next() < B.Drops.HeartChance) SpawnPickup(w, PU_HEART, x, z, 20);
                if (w.Rng.Next() < B.Drops.MagnetChance) SpawnPickup(w, PU_MAGNET, x, z, 0);
                if (elite)
                {
                    double piles = wanderer ? B.EliteSpawn.GoldPiles : B.Drops.EliteGoldPiles;
                    for (int k = 0; k < piles; k++)
                    {
                        double ox = x + w.Rng.Range(-2, 2);
                        double oz = z + w.Rng.Range(-2, 2);
                        SpawnPickup(w, PU_GOLD, ox, oz, M.Round(B.Drops.EliteGoldValue * gg));
                    }
                }
            }

            if (def.SplitInto != null)
            {
                for (int k = 0; k < 2; k++)
                {
                    double a = w.Rng.Range(0, Math.PI * 2);
                    SpawnEnemyById(w, def.SplitInto, x + M.Sin(a) * 1.2, z + M.Cos(a) * 1.2);
                }
            }

            if (def.Id == "mimic")
            {
                w.AddChest(x, z, true, "gold");
                w.Fx.Toast("O Mímico deixou o tesouro de verdade para trás.", "good");
            }
            if (elite && !wanderer && !bossLike)
            {
                w.AddChest(x, z, true, champion ? "gold" : "elite");
                w.Fx.Toast(champion ? $"Campeão {def.Name} derrotado! Um relicário apareceu." : $"{def.Name} de elite derrotado! Um baú gratuito apareceu.", "good");
                if (champion) w.MinibossKilled = true;
                w.Fx.Hitstop(0.06);
            }

            if (def.Behavior == "miniboss" || def.Behavior == "villain")
            {
                if (def.Behavior == "miniboss") w.MinibossKilled = true;
                if (def.Id == "reaper") w.ReaperKilled = true;
                w.VillainsKilled++;
                foreach (var l in w.Terrain.Lairs) if (l.State == 1 && l.Villain == def.Id) l.State = 2;
                w.AddChest(x, z, true, "gold");
                w.Fx.Toast($"{def.Name} caiu! Um relicário apareceu.", "good");
                w.Fx.Sfx("villainDown");
                w.Fx.Shake(1.2);
                w.Fx.Hitstop(0.12);
                w.RemoveBoss(i);
            }
            else if (def.Behavior == "boss")
            {
                w.RemoveBoss(i);
                w.AddChest(x + 3, z, true, "gold");
                w.AddChest(x - 3, z, true, "gold");
                w.Fx.Shake(2);
                w.Fx.Hitstop(0.25);
                w.OnBossDefeated();
            }
        }

        /// <summary>Dano ao jogador, já com armadura e i-frames.</summary>
        public static void DamagePlayer(World w, double amount, string source = "contato", bool strong = false)
        {
            var p = w.Player;
            if (p.Iframes > 0 || w.State == WorldState.Dead || w.GodMode) return;
            double armor = p.Stats.Get(StatId.Armor);
            double dmg = amount * (B.Combat.ArmorK / (B.Combat.ArmorK + Math.Max(0, armor))) * Items.OnItemHurt(w, strong);
            p.Hp -= dmg;
            p.Iframes = B.Combat.HurtIframes;
            w.Fx.PlayerHit(dmg);
            p.HurtFlash = 0.25;
            w.DamageTaken += dmg;
            w.DamageFrom[source] = w.DamageFrom.TryGetValue(source, out var prev) ? prev + dmg : dmg;
            w.LastHitBy = source;
            w.Fx.Sfx("hurt");
            w.Fx.Shake(Math.Min(1, 0.25 + dmg / 30));
            if (w.Relic == "martyr_shield" && w.Time >= w.MartyrT && p.Hp > 0)
            {
                w.MartyrT = w.Time + 1;
                w.DeferBlast(p.X, p.Z, 5, 12 * p.Stats.Get(StatId.Damage) + amount * 1.5, 10, -1, 0xffcc80);
            }
            if (p.Hp <= 0)
            {
                if (p.Revives > 0)
                {
                    p.Revives--;
                    p.Hp = p.Stats.Get(StatId.MaxHp) * 0.5;
                    p.Iframes = 2.5;
                    w.Fx.Toast("Segunda Chance!", "good");
                    w.Fx.Sfx("heal");
                    BlastAround(w, p.X, p.Z, 14, 0, 30);
                }
                else
                {
                    p.Hp = 0;
                    w.State = WorldState.Dead;
                    w.Fx.Hitstop(0.3);
                }
            }
        }

        /// <summary>Explosão do jogador: dano em área + visual.</summary>
        public static void BlastAround(World w, double x, double z, double r, double dmg, double kb, int slot = -1, double crit = 0, int color = 0xffffff)
        {
            int n = w.QueryEnemies(x, z, r + 3.5);
            var buf = w.Qbuf;
            var e = w.Enemies;
            for (int k = 0; k < n; k++)
            {
                int i = buf[k];
                if (e.S.Alive[i] == 0) continue;
                double dx = e.X[i] - x;
                double dz = e.Z[i] - z;
                double rr = r + e.Radius[i];
                if (dx * dx + dz * dz > rr * rr) continue;
                if (dmg > 0) HitEnemy(w, i, dmg, slot, kb, x, z, crit);
                else
                {
                    double l = Or1(M.Hypot(dx, dz));
                    e.Kbx[i] += (dx / l) * kb;
                    e.Kbz[i] += (dz / l) * kb;
                }
            }
            SpawnArea(w, AR_BLAST, x, z, r, 0.35, 0, 0, -1, color);
            w.Fx.Burst(x, w.Terrain.Height(x, z) + 0.5, z, color, 14, 10);
        }
    }
}
