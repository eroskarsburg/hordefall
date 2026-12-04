// Port de src/main.ts: fluxo do jogo (menu → run → resultados), passo fixo da simulação (60 Hz) com
// hitstop e câmera lenta, entrada, efeitos (FxSink), meta-progressão (essência, loja, conquistas,
// heróis, pesadelo) e opções. Um único objeto na cena; o resto nasce em código.
using System;
using System.Collections.Generic;
using Hordefall.Audio;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using Hordefall.Sim.Game;
using Hordefall.UI;
using Hordefall.View;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.UI;
using B = Hordefall.Sim.Content.BalanceData;

namespace Hordefall.Core
{
    public sealed class GameManager : MonoBehaviour, IGameActions, IFxSink
    {
        const float LevelUpSlowMo = 0.25f, LevelUpSlowMoSec = 0.5f;

        SaveData save;
        InputReader input;
        WorldView view;
        GameUI ui;
        SynthAudio audioOut;
        World world;
        string mode = "menu"; // menu · run · paused
        string shownState = "";
        double acc;
        float hitstop, slowMo, heartT, deadT = -1;
        bool debugOn;
        float fpsAcc;
        int fpsFrames, ticks, tps, fps;
        GameObject menuBackdrop;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot()
        {
            if (FindAnyObjectByType<GameManager>() != null) return;
            new GameObject("Hordefall").AddComponent<GameManager>();
        }

        void Awake()
        {
            Application.targetFrameRate = -1;
            QualitySettings.vSyncCount = 1;
            save = SaveSystem.Load();
            input = new InputReader();
            input.SetBindings(save);

            if (FindAnyObjectByType<EventSystem>() == null)
            {
                var es = new GameObject("EventSystem", typeof(EventSystem));
                es.AddComponent<InputSystemUIInputModule>();
                es.transform.SetParent(transform, false);
            }
            audioOut = gameObject.AddComponent<SynthAudio>();
            view = new WorldView(transform);
            ui = new GameUI(transform, this);
            UIKit.HoverCb = () => audioOut.Play("uiHover");
            UIKit.ClickCb = () => audioOut.Play("uiConfirm");
            BuildMenuBackdrop();
            ApplyOptions();
            ui.Menu(save);
            audioOut.SetMusic("menu");
        }

        /// <summary>Fundo do menu: céu noturno, névoa e o herói selecionado girando devagar.</summary>
        void BuildMenuBackdrop()
        {
            menuBackdrop = new GameObject("MenuBackdrop");
            menuBackdrop.transform.SetParent(transform, false);
            var ground = new GameObject("ground", typeof(MeshFilter), typeof(MeshRenderer));
            ground.transform.SetParent(menuBackdrop.transform, false);
            ground.GetComponent<MeshFilter>().sharedMesh = new MeshKit().Disc(30, 48, new Color(0.12f, 0.13f, 0.11f)).Build("menu_ground");
            ground.GetComponent<MeshRenderer>().sharedMaterial = Mats.Lit(Color.white);
            Shader.SetGlobalVector("_HfLightDir", new Vector4(-30, 55, -40, 0).normalized);
            Shader.SetGlobalColor("_HfLightColor", new Color(0.55f, 0.6f, 0.85f));
            Shader.SetGlobalColor("_HfAmbient", new Color(0.25f, 0.22f, 0.3f));
            Shader.SetGlobalColor("_HfRim", new Color(0.35f, 0.3f, 0.45f, 0.6f));
            Shader.SetGlobalColor("_HfFogColor", new Color(0.04f, 0.03f, 0.06f));
            Shader.SetGlobalVector("_HfFog", new Vector4(8, 30, 0, 0));
        }

        HeroView menuHero;
        string menuHeroId;

        void UpdateMenuBackdrop(float dt)
        {
            bool show = mode == "menu";
            menuBackdrop.SetActive(show);
            if (!show)
            {
                if (menuHero != null) { menuHero.Destroy(); menuHero = null; menuHeroId = null; }
                return;
            }
            if (menuHeroId != ui.SelChar)
            {
                menuHero?.Destroy();
                menuHero = HeroView.Create(ui.SelChar, Col.Hex(CharactersData.CharacterById[ui.SelChar].Color));
                menuHero.Root.transform.SetParent(menuBackdrop.transform, false);
                menuHeroId = ui.SelChar;
            }
            var cam = view.Cam;
            cam.transform.position = new Vector3(-3.2f, 2.3f, 6.5f);
            cam.transform.LookAt(new Vector3(-1.2f, 1.4f, 0));
            cam.backgroundColor = new Color(0.04f, 0.03f, 0.06f);
            cam.fieldOfView = 50;
            Shader.SetGlobalVector("_HfLantern", new Vector4(0, 2.4f, 2, 9));
            Shader.SetGlobalColor("_HfLanternColor", new Color(1f, 0.72f, 0.45f) * 0.9f);
            Shader.SetGlobalColor("_HfFogColor", new Color(0.04f, 0.03f, 0.06f));
            Shader.SetGlobalVector("_HfFog", new Vector4(8, 30, 0, 0));
            var fake = MenuPlayer();
            menuHero.Update(fake, Vector3.zero, Time.unscaledTime * 0.4f, dt, false, false);
        }

        Player menuPlayer;
        Player MenuPlayer()
        {
            if (menuPlayer == null || menuPlayer.Char.Id != ui.SelChar)
            {
                var ch = CharactersData.CharacterById[ui.SelChar];
                menuPlayer = new Player(ch, new StatSheet(StatBlock.Base()), 1);
            }
            menuPlayer.OnGround = true;
            menuPlayer.Vx = menuPlayer.Vz = 0;
            return menuPlayer;
        }

        // ---------------------------------------------------------------- opções

        void ApplyOptions()
        {
            var o = save.options;
            audioOut.SetVolume(o.masterVolume, o.sfxVolume, o.musicVolume, o.uiVolume);
            view.ShakeScale = o.shake;
            view.Fx.ParticleScale = o.particles * (o.quality == "low" ? 0.5f : 1);
            view.Fx.ReduceFlashes = o.reduceFlashes;
            Application.targetFrameRate = o.fpsCap > 0 ? o.fpsCap : -1;
            QualitySettings.vSyncCount = o.fpsCap > 0 ? 0 : 1;
            if (Screen.fullScreen != o.fullscreen) Screen.fullScreen = o.fullscreen;
            ScalableBufferManager.ResizeBuffers(o.renderScale, o.renderScale);
            if (world != null) world.ManualAim = o.manualAim;
            input.SetBindings(save);
        }

        public void OptionsChanged()
        {
            ApplyOptions();
            SaveSystem.Write(save);
        }

        // ---------------------------------------------------------------- navegação (IGameActions)

        public void Nav(string v)
        {
            if (v != ui.Screen) audioOut.Play("uiOpen");
            ui.Rebinding = null;
            switch (v)
            {
                case "menu": ui.Menu(save); break;
                case "chars": ui.Chars(save); break;
                case "gallery": ui.Chars(save, true); break;
                case "progress": ui.Progress(save); break;
                case "quitgame": ui.Farewell(); break;
                case "credits": ui.Credits(); break;
                case "options": ui.OptionsBack = "menu"; ui.Options(save); break;
                case "pause-options": ui.OptionsBack = "pause"; ui.Options(save); break;
                case "pause": if (world != null) ui.Pause(world); break;
            }
        }

        public void QuitGame()
        {
            SaveSystem.Write(save);
            Application.Quit();
        }

        public void BuyShop(string id)
        {
            var def = MetaData.ShopById[id];
            double lvl = SaveData.Get(save.shop, id);
            double cost = MetaData.ShopCost(def, lvl);
            if (lvl >= def.MaxLevel || save.essence < cost) return;
            save.essence -= cost;
            SaveData.Set(save.shop, id, lvl + 1);
            SaveSystem.Write(save);
            audioOut.Play("chest");
            ui.Progress(save);
        }

        public void BuyChar(string id)
        {
            var c = CharactersData.CharacterById[id];
            if (!c.Unlock.Cost.HasValue || save.essence < c.Unlock.Cost.Value || save.unlocked.Contains(id)) return;
            save.essence -= c.Unlock.Cost.Value;
            save.unlocked.Add(id);
            SaveSystem.Write(save);
            audioOut.Play("evolve");
            ui.Chars(save);
        }

        public void SetNightmare(int n)
        {
            if (n > save.nightmare) return;
            save.nightmareSel = n;
            SaveSystem.Write(save);
            ui.Chars(save);
        }

        string rebind;
        public void StartRebind(string id)
        {
            rebind = id;
            ui.Rebinding = id;
            ui.Options(save);
        }

        public void ResetKeys()
        {
            save.options.keys.Clear();
            OptionsChanged();
            ui.Options(save);
        }

        // ---------------------------------------------------------------- run

        List<Modifier> MetaMods()
        {
            var mods = new List<Modifier>();
            foreach (var s in MetaData.Shop)
            {
                double lvl = SaveData.Get(save.shop, s.Id);
                if (lvl > 0 && s.Mods != null) foreach (var m in s.Mods) mods.Add(Stats.ScaleModifier(m, lvl));
            }
            return mods;
        }

        public void Play(string charId)
        {
            var character = CharactersData.CharacterById.TryGetValue(charId, out var ch) ? ch : CharactersData.Characters[0];
            double seed = (uint)UnityEngine.Random.Range(int.MinValue, int.MaxValue);
            world = new World(new RunSetup
            {
                Seed = seed,
                Character = character,
                Fx = this,
                MetaMods = MetaMods(),
                Rerolls = MetaData.BaseRerolls + SaveData.Get(save.shop, "reroll"),
                Banishes = MetaData.BaseBanishes + SaveData.Get(save.shop, "banish"),
                Skips = MetaData.BaseSkips + SaveData.Get(save.shop, "skip"),
                Revives = SaveData.Get(save.shop, "revive"),
                Nightmare = save.nightmareSel,
            });
            world.ManualAim = save.options.manualAim;
            ui.SelChar = character.Id;
            view.Attach(world, character.Id);
            ui.ClearFloats();
            ui.ClearToasts();
            ui.HideScreens();
            ui.SetHud(true);
            mode = "run";
            audioOut.SetMusic("run");
            shownState = "";
            acc = 0;
            hitstop = 0;
            slowMo = 0;
            deadT = -1;
            input.ClearEdges();
            input.Lock();
            ui.Toast($"{character.Name} acende a lanterna. Sobreviva até o amanhecer.", "info");
            if (world.Nightmare > 0) ui.Toast($"Pesadelo {world.Nightmare:0}", "boss");
        }

        void Pause()
        {
            if (mode != "run" || world == null || world.State != WorldState.Playing) return;
            mode = "paused";
            input.Unlock();
            ui.Pause(world);
        }

        public void Resume()
        {
            if (world == null) return;
            mode = "run";
            audioOut.SetMusic("run");
            ui.HideScreens();
            input.ClearEdges();
            input.Lock();
        }

        public void OpenMap()
        {
            if (world == null) return;
            if (mode == "run") Pause();
            if (mode == "paused") ui.MapView(world);
        }

        public void QuitRun() => EndRun();
        public void EndVictory() => EndRun();

        void RefreshModal(World w)
        {
            if (w.State == WorldState.Merchant) ui.Merchant(w);
            else ui.LevelUp(w);
        }

        void AfterModal()
        {
            if (world == null) return;
            if (world.State == WorldState.Playing)
            {
                shownState = "";
                ui.HideScreens();
                input.ClearEdges();
                input.Lock();
            }
            else if (world.State == WorldState.LevelUp || world.State == WorldState.Shrine || world.State == WorldState.Merchant) RefreshModal(world);
        }

        public void Choose(int i)
        {
            world?.Choose(i);
            AfterModal();
        }

        public void Reroll()
        {
            if (world == null) return;
            world.Reroll();
            RefreshModal(world);
        }

        public void Banish(int i)
        {
            if (world == null) return;
            world.Banish(i);
            ui.LevelUp(world);
        }

        public void Skip()
        {
            world?.Skip();
            AfterModal();
        }

        public void ContinueEndless()
        {
            world?.ContinueEndless();
            shownState = "";
            ui.HideScreens();
            input.Lock();
        }

        void EndRun()
        {
            if (world == null) return;
            var s = world.Summary();
            var E = B.Essence;
            double raw = Math.Min(s.Gold, E.GoldCap) * E.PerGold + s.Kills / E.KillsPer + (s.Seconds / 60) * E.PerMinute;
            double overtime = Math.Min(B.Run.OvertimeEssenceCap, 1 + (s.OvertimeSec / 60) * B.Run.OvertimeEssencePerMin);
            double essence = Math.Floor(raw * overtime * (s.Won ? E.WinMult : 1) * (1 + Math.Max(0, s.Acts - 1) * E.PerAct) * (1 + s.Nightmare * B.Nightmare.Essence));
            double bonus = 0;
            var result = new ResultData { Summary = s, KilledBy = world.State == WorldState.Dead ? world.LastHitBy : "" };
            foreach (var a in AchievementsData.Achievements)
            {
                if (!save.achievements.Contains(a.Id) && AchievementsData.Check(a.Id, s))
                {
                    save.achievements.Add(a.Id);
                    result.NewAchievements.Add(a.Id);
                    bonus += a.Essence;
                }
            }
            foreach (var c in CharactersData.Characters)
            {
                if (!save.unlocked.Contains(c.Id) && c.Unlock.Achievement != null && save.achievements.Contains(c.Unlock.Achievement))
                {
                    save.unlocked.Add(c.Id);
                    result.UnlockedChars.Add(c.Id);
                }
            }
            if (s.Won && s.Nightmare >= save.nightmare && save.nightmare < B.Nightmare.Max) save.nightmare = (int)s.Nightmare + 1;
            save.essence += essence + bonus;
            foreach (var kv in s.KillsByEnemy) SaveData.Set(save.bestiary, kv.Key, SaveData.Get(save.bestiary, kv.Key) + kv.Value);
            save.totals.runs++;
            save.totals.kills += s.Kills;
            if (s.Won) save.totals.wins++;
            save.best.seconds = Math.Max(save.best.seconds, s.Seconds);
            save.best.kills = Math.Max(save.best.kills, s.Kills);
            save.best.level = Math.Max(save.best.level, s.Level);
            save.runLog.Add(new RunLogEntry
            {
                at = DateTime.UtcNow.ToString("o"), @char = s.Character, seconds = Math.Round(s.Seconds), level = s.Level, stage = s.Stage, acts = s.Acts,
                kills = s.Kills, cause = result.KilledBy, nightmare = s.Nightmare,
            });
            if (save.runLog.Count > 30) save.runLog.RemoveRange(0, save.runLog.Count - 30);
            Debug.Log($"[hordefall] run: {s.Character} {Math.Round(s.Seconds)}s nível {s.Level} ato {s.Stage} abates {s.Kills} causa '{result.KilledBy}'");
            SaveSystem.Write(save);

            result.Essence = essence + bonus;
            world = null;
            view.Detach();
            mode = "menu";
            audioOut.SetMusic("menu");
            input.Unlock();
            ui.SetHud(false);
            ui.ClearToasts();
            ui.Results(result);
        }

        // ---------------------------------------------------------------- IFxSink

        public void Damage(double x, double y, double z, double amount, int kind, int enemy)
        {
            if (save.options.damageNumbers) ui.AddFloat(new Vector3((float)x, (float)y, (float)z), amount, kind);
        }

        public void Burst(double x, double y, double z, int color, int count, double speed = double.NaN) =>
            view.Fx.Burst(new Vector3((float)x, (float)y, (float)z), Col.Hex(color), count, double.IsNaN(speed) ? 5 : (float)speed);

        public void Lightning(double x0, double y0, double z0, double x1, double y1, double z1, int color) =>
            view.Fx.Lightning(new Vector3((float)x0, (float)y0, (float)z0), new Vector3((float)x1, (float)y1, (float)z1), Col.Hex(color));

        public void Cone(double x, double y, double z, double angle, double range, int color) =>
            view.Fx.Cone(new Vector3((float)x, (float)y, (float)z), (float)angle, (float)range, Col.Hex(color));

        public void Spell(string id, double x, double y, double z, double r, int color) =>
            view.Fx.Spell(id, new Vector3((float)x, (float)y, (float)z), (float)r, Col.Hex(color));

        public void AreaFired(int kind, int art, int slot, double x, double y, double z, double r, int color) =>
            view.Fx.AreaFired(kind, new Vector3((float)x, (float)y, (float)z), (float)r, Col.Hex(color));

        public void Sfx(string name, double combo = double.NaN) => audioOut.Play(name, combo);
        public void Shake(double amount) => view.Shake((float)amount);
        public void Hitstop(double seconds) => hitstop = Mathf.Max(hitstop, (float)seconds);
        public void Toast(string text, string kind = "info") => ui.Toast(text, kind);

        public void LevelUp()
        {
            slowMo = LevelUpSlowMoSec;
            audioOut.Play("levelup");
            ui.LevelUpFx();
            if (world != null) view.Fx.Shockwave(new Vector3((float)world.Player.X, (float)world.Player.Y + 0.2f, (float)world.Player.Z), Col.Hex(0xffd54f));
        }

        public void ItemGet(string id)
        {
            ui.ItemBanner(id);
            audioOut.Play("itemGet", ItemsData.ItemById.TryGetValue(id, out var d) ? d.Rarity : 0);
        }

        public void PlayerHit(double amount)
        {
            ui.PlayerHit();
            if (world != null && save.options.damageNumbers) ui.AddFloat(new Vector3((float)world.Player.X, (float)world.Player.Y + 2.4f, (float)world.Player.Z), amount, 4);
        }

        // ---------------------------------------------------------------- quadro

        InputFrame BuildInput()
        {
            var m = input.MoveAxis();
            var f = view.Forward();
            // no Unity (mão esquerda) a direita de (fx, fz) é (fz, -fx)
            float rx = f.y, rz = -f.x;
            return new InputFrame
            {
                Mx = f.x * m.y + rx * m.x,
                Mz = f.y * m.y + rz * m.x,
                Jump = input.Take("jump"),
                Dash = input.Take("dash"),
                Interact = input.Take("interact"),
                Ability = input.Take("ability"),
                JumpHeld = input.JumpHeld(),
                DashHeld = input.DashHeld(),
                SlideHeld = input.SlideHeld(),
                AimX = f.x,
                AimZ = f.y,
            };
        }

        void HandleModalKeys(World w)
        {
            int n = w.Options.Count;
            string[] picks = { "pick1", "pick2", "pick3" };
            for (int i = 0; i < picks.Length; i++)
                if (input.Take(picks[i]) && i < n)
                {
                    Choose(i);
                    return;
                }
            if (n > 0 && input.Take("left")) { ui.Focus = (ui.Focus + n - 1) % n; RefreshModal(w); }
            if (n > 0 && input.Take("right")) { ui.Focus = (ui.Focus + 1) % n; RefreshModal(w); }
            if (input.Take("confirm") && n > 0)
            {
                Choose(ui.Focus);
                return;
            }
            if (w.State == WorldState.LevelUp || w.State == WorldState.Merchant)
            {
                if (input.Take("reroll")) Reroll();
                if (input.Take("skip")) Skip();
            }
        }

        void Update()
        {
            float realDt = Mathf.Min(0.1f, Time.unscaledDeltaTime);
            input.Poll();

            // remapeamento: a próxima tecla vira a nova ligação
            if (rebind != null)
            {
                var k = InputReader.AnyKeyDown();
                if (k != Key.None)
                {
                    if (k != Key.Escape) save.SetKey(rebind, InputReader.FromKey(k));
                    rebind = null;
                    ui.Rebinding = null;
                    OptionsChanged();
                    ui.Options(save);
                    input.ClearEdges();
                }
            }

            var (mdx, mdy, wheel) = input.ConsumeMouse();
            if (input.Take("debug")) debugOn = !debugOn;

            if (world != null && mode == "run")
            {
                var w = world;
                if (input.Take("toggleAim"))
                {
                    save.options.manualAim = !save.options.manualAim;
                    OptionsChanged();
                    ui.Toast(save.options.manualAim ? "Mira manual" : "Mira automática", "info");
                }
                if (w.State == WorldState.Playing)
                {
                    // clicar na tela recaptura o cursor (o navegador solta o ponteiro no Esc)
                    if (!input.Locked && Mouse.current != null && Mouse.current.leftButton.wasPressedThisFrame) input.Lock();
                    float sens = 0.0026f * save.options.sensitivity;
                    view.Rotate(mdx * sens + input.PadLookX * realDt * 2.6f * save.options.sensitivity,
                        (save.options.invertY ? -1 : 1) * (mdy * sens + input.PadLookY * realDt * 1.8f * save.options.sensitivity));
                    if (wheel != 0) view.Zoom(wheel * 0.08f);
                    if (input.Take("pause")) Pause();
                    if (input.Take("map")) { Pause(); if (mode == "paused") ui.MapView(w); }
                }

                if (w.State == WorldState.Playing && mode == "run")
                {
                    float dt = realDt;
                    if (hitstop > 0) { hitstop -= realDt; dt *= 0.08f; }
                    if (slowMo > 0) { slowMo -= realDt; dt *= LevelUpSlowMo; }
                    acc += dt;
                    int steps = 0;
                    while (acc >= World.TICK && steps < 5)
                    {
                        w.Step(BuildInput(), World.TICK);
                        acc -= World.TICK;
                        steps++;
                        ticks++;
                        if (w.State != WorldState.Playing) break;
                    }
                    if (acc > World.TICK * 5) acc = 0;
                }

                // batimento com vida baixa
                double hpFrac = w.Player.Hp / w.Player.Stats.Get(StatId.MaxHp);
                if (w.State == WorldState.Playing && hpFrac < 0.3 && hpFrac > 0)
                {
                    heartT -= realDt;
                    if (heartT <= 0) { heartT = 0.55f + (float)hpFrac * 1.2f; audioOut.Play("heartbeat"); }
                }
                else heartT = 0;

                string st = w.State.ToString();
                if (w.State != WorldState.Playing && shownState != st)
                {
                    shownState = st;
                    acc = 0;
                    input.Unlock();
                    input.ClearEdges();
                    if (w.State == WorldState.LevelUp || w.State == WorldState.Shrine || w.State == WorldState.Merchant)
                    {
                        ui.Focus = 0;
                        RefreshModal(w);
                    }
                    else if (w.State == WorldState.Victory) ui.Victory();
                    else if (w.State == WorldState.Dead) deadT = 0.9f;
                }
                if (deadT > 0)
                {
                    deadT -= realDt;
                    if (deadT <= 0) { deadT = -1; EndRun(); }
                }
                if (world != null && (w.State == WorldState.LevelUp || w.State == WorldState.Shrine || w.State == WorldState.Merchant)) HandleModalKeys(w);
                if (world != null && mode == "run") ui.Hud(w, save.options.manualAim, realDt);
            }
            else if (mode == "paused")
            {
                if (input.Take("pause") || input.Take("map") || input.Take("confirm")) Resume();
            }

            bool playing = world != null && mode == "run" && world.State == WorldState.Playing;
            float alpha = playing ? (float)(acc / World.TICK) : 1;
            if (world != null)
            {
                view.Render(alpha, playing ? realDt * (slowMo > 0 ? LevelUpSlowMo : 1) : 0);
            }
            UpdateMenuBackdrop(realDt);
            ui.UpdateFloats(world != null ? view : null, mode == "run" ? realDt : 0);

            fpsAcc += realDt;
            fpsFrames++;
            if (fpsAcc >= 1)
            {
                fps = Mathf.RoundToInt(fpsFrames / fpsAcc);
                tps = ticks;
                fpsAcc = 0;
                fpsFrames = 0;
                ticks = 0;
            }
            ui.Fps(save.options.showFps ? $"FPS {fps}" : "");
            if (debugOn && world != null)
                ui.Debug($"FPS {fps}  ticks/s {tps}\ninimigos {world.Enemies.S.AliveCount}  projéteis {world.Proj.S.AliveCount}\ncoletáveis {world.Pickups.S.AliveCount}  áreas {world.Areas.S.AliveCount}  partículas {view.ParticleCount}\nIP {world.PowerIndex:0.00}  adaptativo {world.Adaptive:0.00}  diretor {world.Spawner.Director:0.00}");
            else ui.Debug(null);
        }

        void OnApplicationQuit() => SaveSystem.Write(save);
    }
}
