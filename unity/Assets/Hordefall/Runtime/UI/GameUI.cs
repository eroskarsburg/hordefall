// Port de src/ui/ui.ts: título, heróis, progressão (santuário, conquistas, bestiário), configurações,
// créditos, pausa, mapa, cartas de nível/santuário, mercador, vitória, resultados e a HUD
// (vida com dano atrasado, XP, cronômetro, ouro, habilidade, chefes, avisos, números de dano).
using System;
using System.Collections.Generic;
using System.Linq;
using Hordefall.Core;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using Hordefall.Sim.Game;
using Hordefall.View;
using UnityEngine;
using UnityEngine.UI;
using B = Hordefall.Sim.Content.BalanceData;
using Terrain = Hordefall.Sim.Game.Terrain; // UnityEngine também tem um Terrain

namespace Hordefall.UI
{
    public interface IGameActions
    {
        void Play(string charId);
        void BuyShop(string id);
        void BuyChar(string id);
        void SetNightmare(int n);
        void Resume();
        void QuitRun();
        void OpenMap();
        void Choose(int i);
        void Reroll();
        void Banish(int i);
        void Skip();
        void ContinueEndless();
        void EndVictory();
        void StartRebind(string id);
        void ResetKeys();
        void OptionsChanged();
        void QuitGame();
        void Nav(string screen);
    }

    public sealed class ResultData
    {
        public RunSummary Summary;
        public double Essence;
        public List<string> NewAchievements = new List<string>();
        public List<string> UnlockedChars = new List<string>();
        public string KilledBy = "";
    }

    public sealed class GameUI
    {
        readonly IGameActions act;
        readonly RectTransform root, screens, hudRoot, toastsRt, floatsRt;
        public string Screen = "";
        public int Focus;
        public string SelChar = "renato";
        public string ProgressTab = "shop";
        public string BestiaryCat = "all";
        public string OptionsBack = "menu";
        public string OptionsTab = "video";
        public string Rebinding;
        Text debugText, fpsText;

        // HUD
        UIKit.Bar hpBar, xpBar, abilityBar;
        Text hpText, levelText, timerText, stageText, goldText, killsText, abilityText, weaponsText, promptText, warnText, bannerText, bigText, aimText;
        RectTransform bossRoot, bannerRt, bigRt, vignetteRt;
        Image vignette;
        readonly List<(UIKit.Bar bar, Text name)> bossBars = new List<(UIKit.Bar, Text)>();
        float hpGhost = 1, ghostWait, goldShown, bannerT, bigT, hitT;
        readonly List<(Text t, float life)> toasts = new List<(Text, float)>();

        // números flutuantes
        sealed class Float
        {
            public Text T;
            public Vector3 Pos;
            public float Life, Max;
            public Vector2 Drift;
        }
        readonly List<Float> floats = new List<Float>();
        readonly Stack<Text> floatPool = new Stack<Text>();

        public GameUI(Transform parent, IGameActions actions)
        {
            act = actions;
            var canvasGo = new GameObject("UI", typeof(RectTransform));
            canvasGo.transform.SetParent(parent, false);
            var canvas = canvasGo.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 10;
            var scaler = canvasGo.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920, 1080);
            scaler.matchWidthOrHeight = 0.5f;
            canvasGo.AddComponent<GraphicRaycaster>();
            root = (RectTransform)canvasGo.transform;

            floatsRt = UIKit.Fill(root, "floats");
            hudRoot = UIKit.Fill(root, "hud");
            BuildHud();
            toastsRt = UIKit.Box(root, "toasts", new Vector2(0.5f, 1), new Vector2(0, -150), new Vector2(900, 400));
            UIKit.VList(toastsRt, 6, 0, TextAnchor.UpperCenter);
            screens = UIKit.Fill(root, "screens");
            var dbg = UIKit.Box(root, "debug", new Vector2(0, 1), new Vector2(12, -12), new Vector2(520, 300));
            debugText = UIKit.Label(dbg, "", 16, Color.white, TextAnchor.UpperLeft);
            var fps = UIKit.Box(root, "fps", new Vector2(1, 0), new Vector2(-10, 8), new Vector2(160, 30));
            fpsText = UIKit.Label(fps, "", 16, Theme.Muted, TextAnchor.LowerRight);
            SetHud(false);
        }

        public static string FmtTime(double s)
        {
            s = Math.Max(0, Math.Floor(s));
            return $"{(int)(s / 60):00}:{(int)(s % 60):00}";
        }

        static string Esc(string s) => s ?? "";

        // ---------------------------------------------------------------- telas

        public void HideScreens()
        {
            foreach (Transform c in screens) UnityEngine.Object.Destroy(c.gameObject);
            Screen = "";
        }

        RectTransform Show(string name, bool dim = true, float w = 1200, float h = 820)
        {
            HideScreens();
            Screen = name;
            var bg = UIKit.Fill(screens, name);
            if (dim) UIKit.Panel(bg, Theme.Dim);
            var panel = UIKit.Box(bg, "panel", new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(w, h));
            UIKit.Panel(panel, Theme.Panel);
            return panel;
        }

        RectTransform Content(RectTransform panel, int pad = 28, float spacing = 10)
        {
            var c = UIKit.Fill(panel, "content");
            UIKit.VList(c, spacing, pad, TextAnchor.UpperCenter);
            return c;
        }

        public void Menu(SaveData save)
        {
            HideScreens();
            Screen = "menu";
            var bg = UIKit.Fill(screens, "menu");
            UIKit.Panel(bg, new Color(0, 0, 0, 0.35f));
            var left = UIKit.Rect(bg, "left", new Vector2(0, 0), new Vector2(0.45f, 1), new Vector2(120, 90), new Vector2(0, -90));
            var v = UIKit.VList(left, 14, 0, TextAnchor.MiddleLeft, false);
            UIKit.Line(left, "HORDEFALL", 110, Theme.Blood, TextAnchor.MiddleLeft, FontStyle.Bold, 130);
            UIKit.Line(left, "ᚺᛟᚱᛞᛖᚠᚨᛚᛚ", 22, Theme.Muted, TextAnchor.MiddleLeft);
            UIKit.Line(left, "A lua foi engolida. Os mortos acordaram. Sobreviva até o amanhecer.", 24, Theme.Text, TextAnchor.MiddleLeft, FontStyle.Italic, 40);
            foreach (var (label, nav, primary) in new[] { ("Jogar", "chars", true), ("Personagens", "gallery", false), ("Progressão", "progress", false), ("Configurações", "options", false), ("Créditos", "credits", false), ("Sair", "quitgame", false) })
                UIKit.Button(left, label, () => act.Nav(nav), primary, 26, 58, 380);
            UIKit.Line(left, $"<color=#b388ff>✦ {save.essence:0} de essência</color>", 22, Theme.Text);
            UIKit.Line(left, $"Recorde: {FmtTime(save.best.seconds)} · {save.best.kills:0} abates · nível {save.best.level:0}", 18, Theme.Muted);
            var tips = TipsData.Tips;
            var tip = tips[UnityEngine.Random.Range(0, tips.Length)];
            var tipRt = UIKit.Box(bg, "tip", new Vector2(1, 0), new Vector2(-60, 60), new Vector2(620, 160));
            UIKit.Panel(tipRt, Theme.Panel);
            var tt = UIKit.Label(tipRt, $"<b>{(tip.Kind == "dica" ? "Dica" : "Fragmento")}</b>  {Esc(tip.Text)}", 20, Theme.Text, TextAnchor.MiddleLeft);
            tt.rectTransform.offsetMin = new Vector2(20, 10);
            tt.rectTransform.offsetMax = new Vector2(-20, -10);
        }

        public void Farewell()
        {
            var p = Show("farewell", true, 900, 420);
            var c = Content(p, 40, 18);
            UIKit.Line(c, "A NOITE ESPERA", 56, Theme.Blood, TextAnchor.MiddleCenter, FontStyle.Bold, 80);
            UIKit.Line(c, "Os mortos não têm pressa. Volte quando quiser.", 24, Theme.Text, TextAnchor.MiddleCenter);
            var row = UIKit.Row(c, 56, 16);
            UIKit.Button(row, "Fechar o jogo", () => act.QuitGame(), false, 22, 52, 260);
            UIKit.Button(row, "Voltar", () => act.Nav("menu"), true, 22, 52, 220);
            UIKit.Line(c, "No navegador, feche a aba normalmente.", 16, Theme.Muted, TextAnchor.MiddleCenter);
        }

        public void Credits()
        {
            var p = Show("credits", true, 1000, 700);
            var c = Content(p, 36, 12);
            UIKit.Line(c, "Créditos", 44, Theme.Bone, TextAnchor.MiddleCenter, FontStyle.Bold, 60);
            UIKit.Line(c, "Hordefall — jogo e código. Versão Unity (WebGL) migrada da versão Three.js, com as mesmas regras.", 20, Theme.Text, TextAnchor.MiddleCenter);
            UIKit.Line(c, "Modelos 3D: Kay Lousberg (KayKit: Adventurers, Skeletons, Dungeon Remastered, Halloween Bits) — CC0.", 18, Theme.Muted, TextAnchor.MiddleCenter);
            UIKit.Line(c, "Quaternius (Ultimate Monsters, Animals) — CC0; witch.glb — CC BY 3.0.", 18, Theme.Muted, TextAnchor.MiddleCenter);
            UIKit.Line(c, "Renato Clark Gaucho: modelo low-poly feito no Blender para o jogo.", 18, Theme.Muted, TextAnchor.MiddleCenter);
            UIKit.Line(c, "Sons e trilha: sintetizados em tempo real (sem arquivos).", 18, Theme.Muted, TextAnchor.MiddleCenter);
            UIKit.Button(c, "Voltar", () => act.Nav("menu"), true, 22, 52, 220);
        }

        static string Pips(double v)
        {
            int n = (int)Math.Round(v);
            return new string('●', Math.Max(0, Math.Min(5, n))) + new string('○', Math.Max(0, 5 - n));
        }

        public void Chars(SaveData save, bool gallery = false)
        {
            if (!CharactersData.CharacterById.ContainsKey(SelChar)) SelChar = "kael";
            var p = Show(gallery ? "gallery" : "chars", true, 1500, 900);
            var c = Content(p, 26, 12);
            UIKit.Line(c, gallery ? "Personagens" : "Escolha seu herói", 40, Theme.Bone, TextAnchor.MiddleCenter, FontStyle.Bold, 56);
            UIKit.Line(c, $"<color=#b388ff>✦ {save.essence:0}</color>", 22, Theme.Text, TextAnchor.MiddleCenter);
            var tabs = UIKit.Row(c, 52, 8);
            foreach (var ch in CharactersData.Characters)
            {
                bool un = save.unlocked.Contains(ch.Id);
                string id = ch.Id;
                var b = UIKit.Button(tabs, (un ? "" : "🔒 ") + ch.Name.Split(' ')[0], () => { SelChar = id; act.Nav(gallery ? "gallery" : "chars"); }, id == SelChar, 18, 48, 150);
                if (id == SelChar) b.GetComponent<Image>().color = Col.Hex(ch.Color) * 0.6f;
            }
            var chr = CharactersData.CharacterById[SelChar];
            bool unlocked = save.unlocked.Contains(chr.Id);
            var w = WeaponsData.WeaponById[chr.Weapon];
            var sheet = UIKit.Rect(c, "sheet", Vector2.zero, Vector2.one);
            var le = sheet.gameObject.AddComponent<LayoutElement>();
            le.minHeight = 600;
            le.flexibleHeight = 1;
            UIKit.VList(sheet, 8, 10, TextAnchor.UpperLeft);
            UIKit.Line(sheet, $"<color=#{ColorUtility.ToHtmlStringRGB(Col.Hex(chr.Color))}>{chr.Name}</color>  <size=22><i>{chr.Title}</i></size>", 38, Theme.Text, TextAnchor.MiddleLeft, FontStyle.Bold, 50);
            UIKit.Line(sheet, $"“{chr.Lore}”", 19, Theme.Muted, TextAnchor.UpperLeft, FontStyle.Italic);
            UIKit.Line(sheet, chr.Desc, 20, Theme.Text, TextAnchor.UpperLeft);
            var r = chr.Rating;
            UIKit.Line(sheet, $"Vida {Pips(r.Vida)}    Dano {Pips(r.Dano)}    Velocidade {Pips(r.Velocidade)}    Controle {Pips(r.Controle)}", 20, Theme.Bone);
            UIKit.Line(sheet, $"<b>Arma inicial:</b> {w.Name} — {w.Desc}", 19, Theme.Text);
            UIKit.Line(sheet, $"<b><color=#c9a227>Objeto especial:</color></b> {chr.Relic.Name} — {chr.Relic.Desc}", 19, Theme.Text);
            UIKit.Line(sheet, $"<b><color=#ff1744>Habilidade [F] · {chr.Ability.Cooldown}s:</color></b> {chr.Ability.Name} — {chr.Ability.Desc}", 19, Theme.Text);
            UIKit.Line(sheet, $"<b>Passiva:</b> {chr.PassiveDesc}", 19, Theme.Text);
            if (!unlocked)
            {
                var ach = chr.Unlock.Achievement != null ? AchievementsData.Achievements.FirstOrDefault(a => a.Id == chr.Unlock.Achievement) : null;
                string how = (ach != null ? $"Conquista <b>{ach.Name}</b>" : "") + (ach != null && chr.Unlock.Cost.HasValue ? " ou " : "") + (chr.Unlock.Cost.HasValue ? $"✦ {chr.Unlock.Cost} de essência" : "");
                UIKit.Line(sheet, "🔒 " + how, 20, Theme.Shield);
            }
            // pesadelo
            if (save.nightmare > 0)
            {
                var nr = UIKit.Row(sheet, 44, 8, TextAnchor.MiddleLeft);
                UIKit.Line(nr, "Pesadelo:", 20, Theme.Text);
                for (int n = 0; n <= save.nightmare; n++)
                {
                    int nn = n;
                    UIKit.Button(nr, n == 0 ? "Normal" : n.ToString(), () => act.SetNightmare(nn), n == save.nightmareSel, 18, 40, n == 0 ? 120 : 60);
                }
            }
            var row = UIKit.Row(sheet, 60, 14, TextAnchor.MiddleLeft);
            if (unlocked) UIKit.Button(row, $"Jogar com {chr.Name.Split(' ')[0]}", () => act.Play(chr.Id), true, 24, 56, 380);
            else if (chr.Unlock.Cost.HasValue) UIKit.Button(row, $"Desbloquear ✦{chr.Unlock.Cost}", () => act.BuyChar(chr.Id), false, 22, 56, 300, save.essence >= chr.Unlock.Cost.Value);
            UIKit.Button(row, "Voltar", () => act.Nav("menu"), false, 20, 50, 180);
        }

        public void Progress(SaveData save)
        {
            var p = Show("progress", true, 1300, 880);
            var c = Content(p, 24, 10);
            var tabs = UIKit.Row(c, 50, 10);
            foreach (var (id, name) in new[] { ("shop", "Santuário"), ("ach", "Conquistas"), ("bestiary", "Bestiário") })
            {
                string tid = id;
                UIKit.Button(tabs, name, () => { ProgressTab = tid; act.Nav("progress"); }, ProgressTab == id, 22, 46, 240);
            }
            UIKit.Line(c, $"<color=#b388ff>✦ {save.essence:0} de essência</color>", 22, Theme.Text, TextAnchor.MiddleCenter);
            var area = UIKit.Rect(c, "area", Vector2.zero, Vector2.one);
            var le = area.gameObject.AddComponent<LayoutElement>();
            le.minHeight = 620;
            le.flexibleHeight = 1;
            var list = UIKit.Scroll(area, 8);
            if (ProgressTab == "ach")
            {
                foreach (var a in AchievementsData.Achievements)
                {
                    bool got = save.achievements.Contains(a.Id);
                    UIKit.Line(list, $"{(got ? "<color=#4cff8f>✔</color>" : "<color=#555>○</color>")}  <b>{a.Name}</b> — {a.Desc}  <color=#b388ff>✦{a.Essence}</color>", 20, got ? Theme.Text : Theme.Muted, TextAnchor.MiddleLeft, FontStyle.Normal, 34);
                }
            }
            else if (ProgressTab == "bestiary")
            {
                var cats = new List<string> { "all" };
                cats.AddRange(EnemiesData.CategoryInfo.Keys);
                var cr = UIKit.Row(list, 44, 6, TextAnchor.MiddleLeft);
                foreach (var cat in cats)
                {
                    string cc = cat;
                    UIKit.Button(cr, cat == "all" ? "Todos" : EnemiesData.CategoryInfo[cat].Name, () => { BestiaryCat = cc; act.Nav("progress"); }, BestiaryCat == cat, 16, 40, 150);
                }
                int found = EnemiesData.Enemies.Count(e => SaveData.Get(save.bestiary, e.Id) > 0);
                UIKit.Line(list, $"Descobertos: {found}/{EnemiesData.Enemies.Length}", 18, Theme.Muted);
                foreach (var e in EnemiesData.Enemies)
                {
                    if (BestiaryCat != "all" && e.Category != BestiaryCat) continue;
                    double k = SaveData.Get(save.bestiary, e.Id);
                    if (k <= 0) UIKit.Line(list, "<color=#555>??? — ainda não encontrado</color>", 18, Theme.Muted, TextAnchor.MiddleLeft, FontStyle.Normal, 30);
                    else UIKit.Line(list, $"<b><color=#{ColorUtility.ToHtmlStringRGB(Col.Hex(e.Color))}>{e.Name}</color></b> · {k:0} abates — <i>{e.Lore}</i>", 18, Theme.Text, TextAnchor.MiddleLeft, FontStyle.Normal, 30);
                }
            }
            else
            {
                foreach (var s in MetaData.Shop)
                {
                    double lvl = SaveData.Get(save.shop, s.Id);
                    double cost = MetaData.ShopCost(s, lvl);
                    bool max = lvl >= s.MaxLevel;
                    var row = UIKit.Row(list, 56, 12, TextAnchor.MiddleLeft);
                    var t = UIKit.Line(row, $"<b>{s.Name}</b> <color=#9e9184>({lvl:0}/{s.MaxLevel:0})</color>\n<size=16>{s.Desc}</size>", 20, Theme.Text);
                    t.GetComponent<LayoutElement>().preferredWidth = 880;
                    string sid = s.Id;
                    UIKit.Button(row, max ? "Máximo" : $"✦ {cost:0}", () => act.BuyShop(sid), false, 20, 48, 180, !max && save.essence >= cost);
                }
            }
            UIKit.Button(c, "Voltar", () => act.Nav("menu"), true, 22, 50, 220);
        }

        public void Options(SaveData save)
        {
            var o = save.options;
            var p = Show("options", true, 1200, 880);
            var c = Content(p, 24, 8);
            UIKit.Line(c, "Configurações", 40, Theme.Bone, TextAnchor.MiddleCenter, FontStyle.Bold, 54);
            var tabs = UIKit.Row(c, 48, 10);
            foreach (var (id, name) in new[] { ("video", "Vídeo"), ("audio", "Áudio"), ("game", "Jogo"), ("controls", "Controles") })
            {
                string tid = id;
                UIKit.Button(tabs, name, () => { OptionsTab = tid; act.Nav(OptionsBack == "pause" ? "pause-options" : "options"); }, OptionsTab == id, 20, 44, 200);
            }
            var area = UIKit.Rect(c, "area", Vector2.zero, Vector2.one);
            var le = area.gameObject.AddComponent<LayoutElement>();
            le.minHeight = 600;
            le.flexibleHeight = 1;
            var list = UIKit.Scroll(area, 10);

            void SliderRow(string label, float min, float max, float val, Action<float> set, Func<float, string> fmt)
            {
                var row = UIKit.Row(list, 44, 16, TextAnchor.MiddleLeft);
                var lt = UIKit.Line(row, label, 20, Theme.Text);
                lt.GetComponent<LayoutElement>().preferredWidth = 360;
                Text vt = null;
                UIKit.Slider(row, min, max, val, v => { set(v); if (vt != null) vt.text = fmt(v); act.OptionsChanged(); });
                vt = UIKit.Line(row, fmt(val), 20, Theme.Muted);
                vt.GetComponent<LayoutElement>().preferredWidth = 120;
            }
            void Toggle(string label, bool val, Action<bool> set)
            {
                var row = UIKit.Row(list, 44, 16, TextAnchor.MiddleLeft);
                var lt = UIKit.Line(row, label, 20, Theme.Text);
                lt.GetComponent<LayoutElement>().preferredWidth = 360;
                UIKit.Button(row, val ? "Ligado" : "Desligado", () => { set(!val); act.OptionsChanged(); act.Nav(OptionsBack == "pause" ? "pause-options" : "options"); }, val, 18, 40, 180);
            }
            string Pct(float v) => $"{Mathf.RoundToInt(v * 100)}%";

            switch (OptionsTab)
            {
                case "audio":
                    SliderRow("Volume geral", 0, 1, o.masterVolume, v => o.masterVolume = v, Pct);
                    SliderRow("Efeitos", 0, 1, o.sfxVolume, v => o.sfxVolume = v, Pct);
                    SliderRow("Música", 0, 1, o.musicVolume, v => o.musicVolume = v, Pct);
                    SliderRow("Interface", 0, 1, o.uiVolume, v => o.uiVolume = v, Pct);
                    break;
                case "game":
                    SliderRow("Tremor de câmera", 0, 1.5f, o.shake, v => o.shake = v, Pct);
                    Toggle("Números de dano", o.damageNumbers, v => o.damageNumbers = v);
                    Toggle("Mira manual (Q)", o.manualAim, v => o.manualAim = v);
                    Toggle("Reduzir clarões", o.reduceFlashes, v => o.reduceFlashes = v);
                    Toggle("Mostrar FPS", o.showFps, v => o.showFps = v);
                    SliderRow("Pose do herói (quadros/s; 0 = suave)", 0, 30, o.poseFps, v => o.poseFps = Mathf.RoundToInt(v), v => Mathf.RoundToInt(v) == 0 ? "suave" : Mathf.RoundToInt(v).ToString());
                    break;
                case "controls":
                    SliderRow("Sensibilidade", 0.2f, 3, o.sensitivity, v => o.sensitivity = v, v => v.ToString("0.0"));
                    Toggle("Inverter eixo Y", o.invertY, v => o.invertY = v);
                    foreach (var (id, label, def) in InputReader.Bindable)
                    {
                        var row = UIKit.Row(list, 42, 16, TextAnchor.MiddleLeft);
                        var lt = UIKit.Line(row, label, 20, Theme.Text);
                        lt.GetComponent<LayoutElement>().preferredWidth = 360;
                        string bid = id;
                        string cur = save.Key(id) ?? def;
                        UIKit.Button(row, Rebinding == id ? "Pressione uma tecla…" : cur, () => act.StartRebind(bid), Rebinding == id, 18, 38, 260);
                    }
                    UIKit.Button(list, "Restaurar teclas padrão", () => act.ResetKeys(), false, 18, 42, 320);
                    UIKit.Line(list, "Gamepad: A pula · B dash · X interage · LB habilidade · Start pausa · Y reroll · RT desliza.", 16, Theme.Muted);
                    break;
                default:
                    var qrow = UIKit.Row(list, 44, 12, TextAnchor.MiddleLeft);
                    var qt = UIKit.Line(qrow, "Qualidade", 20, Theme.Text);
                    qt.GetComponent<LayoutElement>().preferredWidth = 360;
                    foreach (var (q, ql) in new[] { ("low", "Baixa"), ("medium", "Média"), ("high", "Alta") })
                    {
                        string qq = q;
                        UIKit.Button(qrow, ql, () => { o.quality = qq; act.OptionsChanged(); act.Nav(OptionsBack == "pause" ? "pause-options" : "options"); }, o.quality == q, 18, 40, 140);
                    }
                    SliderRow("Resolução interna", 0.5f, 1, o.renderScale, v => o.renderScale = v, Pct);
                    SliderRow("Partículas", 0.25f, 1, o.particles, v => o.particles = v, Pct);
                    SliderRow("Limite de FPS (0 = sem limite)", 0, 144, o.fpsCap, v => o.fpsCap = Mathf.RoundToInt(v / 30) * 30, v => (Mathf.RoundToInt(v / 30) * 30).ToString());
                    Toggle("Tela cheia", o.fullscreen, v => o.fullscreen = v);
                    break;
            }
            UIKit.Button(c, "Voltar", () => act.Nav(OptionsBack), true, 22, 50, 220);
        }

        public void Pause(World w)
        {
            var p = Show("pause", true, 1000, 820);
            var c = Content(p, 30, 12);
            UIKit.Line(c, "PAUSA", 52, Theme.Bone, TextAnchor.MiddleCenter, FontStyle.Bold, 70);
            var pl = w.Player;
            UIKit.Line(c, $"{pl.Char.Name} · nível {pl.Level:0} · {FmtTime(w.TotalTime + w.Time)} · {pl.Kills:0} abates · {w.StageDef.Name}", 20, Theme.Text, TextAnchor.MiddleCenter);
            string weapons = string.Join("   ", pl.Weapons.Select(x => $"<b>{x.Def.Name}</b> {x.Level:0}"));
            string tomes = string.Join("   ", pl.Passives.Select(x => $"{PassivesData.PassiveById[x.Id].Name} {x.Level:0}"));
            var items = new List<string>();
            for (int i = 0; i < ItemsData.Items.Length && i < w.ItemCounts.Length; i++) if (w.ItemCounts[i] > 0) items.Add($"{ItemsData.Items[i].Name} ×{w.ItemCounts[i]}");
            UIKit.Line(c, "<color=#9e9184>Armas</color>  " + weapons, 18, Theme.Text, TextAnchor.MiddleCenter);
            UIKit.Line(c, "<color=#9e9184>Tomos</color>  " + (tomes.Length > 0 ? tomes : "—"), 18, Theme.Text, TextAnchor.MiddleCenter);
            UIKit.Line(c, "<color=#9e9184>Itens</color>  " + (items.Count > 0 ? string.Join(" · ", items) : "—"), 18, Theme.Text, TextAnchor.MiddleCenter);
            foreach (var (label, a, primary) in new (string, Action, bool)[] { ("Continuar", act.Resume, true), ("Mapa (M)", act.OpenMap, false), ("Configurações", () => { OptionsBack = "pause"; act.Nav("pause-options"); }, false), ("Encerrar run", act.QuitRun, false) })
                UIKit.Button(c, label, a, primary, 24, 54, 420);
        }

        /// <summary>Mapa com névoa de guerra (células exploradas), portal, baús, santuários, locais e covis.</summary>
        public void MapView(World w)
        {
            var p = Show("map", true, 980, 1000);
            var c = Content(p, 20, 8);
            UIKit.Line(c, "Mapa", 36, Theme.Bone, TextAnchor.MiddleCenter, FontStyle.Bold, 48);
            const int S = 256;
            var tex = new Texture2D(S, S, TextureFormat.RGBA32, false) { filterMode = FilterMode.Point };
            var px = new Color32[S * S];
            int cells = (int)B.Fog.Cells;
            var t = w.Terrain;
            double half = Terrain.MapHalf;
            for (int y = 0; y < S; y++)
                for (int x = 0; x < S; x++)
                {
                    double wx = -half + (x + 0.5) * half * 2 / S, wz = -half + (y + 0.5) * half * 2 / S;
                    if (!w.IsExplored(wx, wz)) { px[y * S + x] = new Color32(8, 6, 10, 255); continue; }
                    float h = (float)t.Height(wx, wz);
                    var col = t.IsLava(wx, wz) ? new Color(0.8f, 0.3f, 0.05f) : h < Terrain.LiquidY ? new Color(0.06f, 0.14f, 0.15f) : Color.Lerp(new Color(0.12f, 0.15f, 0.11f), new Color(0.4f, 0.4f, 0.38f), Mathf.Clamp01(h / 20));
                    px[y * S + x] = col;
                }
            void Dot(double wx, double wz, Color32 col, int r)
            {
                int cx = (int)((wx + half) / (half * 2) * S), cy = (int)((wz + half) / (half * 2) * S);
                for (int dy = -r; dy <= r; dy++)
                    for (int dx = -r; dx <= r; dx++)
                    {
                        int xx = cx + dx, yy = cy + dy;
                        if (xx >= 0 && yy >= 0 && xx < S && yy < S) px[yy * S + xx] = col;
                    }
            }
            foreach (var ch in t.Chests) if (!ch.Opened && w.IsExplored(ch.X, ch.Z)) Dot(ch.X, ch.Z, new Color32(255, 213, 79, 255), 1);
            foreach (var s in t.Shrines) if (!s.Used && w.IsExplored(s.X, s.Z)) Dot(s.X, s.Z, new Color32(128, 216, 255, 255), 2);
            foreach (var s in t.Sites) if (!s.Used && w.IsExplored(s.X, s.Z)) Dot(s.X, s.Z, s.Kind == "merchant" ? new Color32(255, 201, 74, 255) : s.Kind == "altar" ? new Color32(255, 23, 68, 255) : new Color32(255, 140, 40, 255), 2);
            foreach (var l in t.Lairs) if (l.State < 2) Dot(l.X, l.Z, new Color32(179, 136, 255, 255), 3);
            if (t.Portal.HasValue) Dot(t.Portal.Value.X, t.Portal.Value.Z, new Color32(200, 120, 255, 255), 4);
            Dot(w.Player.X, w.Player.Z, new Color32(255, 255, 255, 255), 3);
            tex.SetPixels32(px);
            tex.Apply();
            var imgRt = UIKit.Rect(c, "map", Vector2.zero, Vector2.one);
            var le = imgRt.gameObject.AddComponent<LayoutElement>();
            le.minHeight = 760;
            le.preferredWidth = 760;
            var raw = imgRt.gameObject.AddComponent<RawImage>();
            raw.texture = tex;
            UIKit.Line(c, "Branco: você · roxo: portal e covis · amarelo: baús · azul: santuários · laranja: fogueiras e mercador · vermelho: altares", 15, Theme.Muted, TextAnchor.MiddleCenter);
            UIKit.Button(c, "Voltar", () => act.Nav("pause"), true, 20, 48, 220);
        }

        static Color RarityColor(int r) => Col.Css(Upgrades.RarityColors[Mathf.Clamp(r, 0, Upgrades.RarityColors.Length - 1)]);

        public void LevelUp(World w)
        {
            var pl = w.Player;
            bool shrine = w.State == WorldState.Shrine;
            Focus = Mathf.Clamp(Focus, 0, Mathf.Max(0, w.Options.Count - 1));
            var p = Show("levelup", true, 1500, 760);
            var c = Content(p, 24, 12);
            UIKit.Line(c, shrine ? "Bênção Profana" : $"Nível {pl.Level - w.PendingLevels + 1:0}", 48, Theme.Shield, TextAnchor.MiddleCenter, FontStyle.Bold, 64);
            if (!shrine && w.PendingLevels > 1) UIKit.Line(c, $"+{w.PendingLevels - 1} escolhas na fila", 18, Theme.Muted, TextAnchor.MiddleCenter);
            var cards = UIKit.Row(c, 500, 22);
            for (int i = 0; i < w.Options.Count; i++)
            {
                var o = w.Options[i];
                var t = Upgrades.DescribeOption(o, w.LevelOf(o));
                bool isUp = o.Type == "weaponUp" || o.Type == "passiveUp" || o.Type == "statBuff" || o.Type == "item";
                bool cursed = (o.Type == "newPassive" || o.Type == "passiveUp") && PassivesData.PassiveById.TryGetValue(o.Id, out var pd) && pd.Cursed == true;
                var rc = cursed ? Col.Hex(0xff1744) : isUp ? RarityColor(o.Rarity) : o.Type.StartsWith("new") ? Col.Css("#e8dcc0") : Col.Css("#9e9e9e");
                string rname = cursed ? "Maldito" : isUp ? Upgrades.RarityNames[o.Rarity] : o.Type.StartsWith("new") ? "Novo" : "";
                var preview = w.PreviewLines(o);
                var lines = preview.Count > 0 ? preview : t.Lines;
                int idx = i;
                Card(cards, i, rc, rname, t.Icon, t.Title, t.Tag, lines, () => act.Choose(idx), i == Focus,
                    !shrine && pl.Banishes > 0 && o.Type != "gold" && o.Type != "heal" ? (Action)(() => act.Banish(idx)) : null, null);
            }
            if (!shrine)
            {
                var row = UIKit.Row(c, 54, 16);
                UIKit.Button(row, $"↻ Reroll ({pl.Rerolls:0}) [R]", act.Reroll, false, 20, 48, 280, pl.Rerolls > 0);
                UIKit.Button(row, $"⇥ Pular +{B.UpgradePool.SkipGold:0} ouro ({pl.Skips:0}) [X]", act.Skip, false, 20, 48, 360, pl.Skips > 0);
                UIKit.Line(row, $"Banimentos: {pl.Banishes:0}", 18, Theme.Muted);
            }
        }

        void Card(RectTransform parent, int i, Color rc, string rarity, string icon, string title, string tag, List<string> lines, Action onClick, bool focus, Action banish, string price)
        {
            var go = new GameObject("card", typeof(RectTransform));
            go.transform.SetParent(parent, false);
            var le = go.AddComponent<LayoutElement>();
            le.preferredWidth = 420;
            le.minHeight = 480;
            var img = go.AddComponent<Image>();
            img.color = focus ? Theme.PanelLight : new Color(0.1f, 0.06f, 0.09f, 0.98f);
            var btn = go.AddComponent<Button>();
            btn.targetGraphic = img;
            btn.onClick.AddListener(() => { UIKit.ClickCb?.Invoke(); onClick(); });
            go.AddComponent<HoverSound>().OnHover = () => UIKit.HoverCb?.Invoke();
            var border = UIKit.Rect(go.transform, "top", new Vector2(0, 1), new Vector2(1, 1), new Vector2(0, -8), Vector2.zero);
            UIKit.Panel(border, rc);
            var body = UIKit.Fill(go.transform, "body");
            body.offsetMin = new Vector2(18, 18);
            body.offsetMax = new Vector2(-18, -18);
            UIKit.VList(body, 8, 0, TextAnchor.UpperCenter);
            UIKit.Line(body, $"<color=#9e9184>{i + 1}</color>   <color=#{ColorUtility.ToHtmlStringRGB(rc)}>{rarity}</color>", 18, Theme.Text, TextAnchor.MiddleCenter);
            // ícone: monograma na cor da raridade (os ícones SVG da web ficam para depois)
            var icoRow = UIKit.Row(body, 96, 0);
            var ico = new GameObject("icon", typeof(RectTransform));
            ico.transform.SetParent(icoRow, false);
            var ile = ico.AddComponent<LayoutElement>();
            ile.preferredWidth = 96;
            ile.minHeight = 96;
            var iimg = ico.AddComponent<Image>();
            iimg.color = rc * 0.35f;
            UIKit.Label(ico.transform, string.IsNullOrEmpty(title) ? "?" : title.Substring(0, 1), 54, rc, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Line(body, title, 28, Theme.Bone, TextAnchor.MiddleCenter, FontStyle.Bold, 36);
            UIKit.Line(body, tag, 18, Theme.Muted, TextAnchor.MiddleCenter);
            foreach (var l in lines) UIKit.Line(body, "• " + l.Replace("→", "<color=#ffd54f>→</color>"), 19, Theme.Text, TextAnchor.MiddleLeft);
            if (price != null) UIKit.Line(body, price, 26, Theme.Gold, TextAnchor.MiddleCenter, FontStyle.Bold, 40);
            if (banish != null)
            {
                var bRt = UIKit.Box(go.transform, "banish", new Vector2(1, 0), new Vector2(-12, 12), new Vector2(130, 36));
                var bb = UIKit.Button(bRt, "⊘ Banir", banish, false, 16, 34);
                var brt = (RectTransform)bb.transform;
                brt.anchorMin = Vector2.zero;
                brt.anchorMax = Vector2.one;
                brt.offsetMin = Vector2.zero;
                brt.offsetMax = Vector2.zero;
            }
        }

        public void Merchant(World w)
        {
            Focus = Mathf.Clamp(Focus, 0, Mathf.Max(0, w.Options.Count - 1));
            var p = Show("merchant", true, 1500, 760);
            var c = Content(p, 24, 12);
            UIKit.Line(c, "O Mercador Encapuzado", 46, Theme.Gold, TextAnchor.MiddleCenter, FontStyle.Bold, 60);
            UIKit.Line(c, $"“Ouro não serve para os mortos. Para você, ainda serve.” · Seu ouro: <color=#ffc94a><b>{Math.Floor(w.Player.Gold)}</b></color>", 20, Theme.Text, TextAnchor.MiddleCenter);
            var cards = UIKit.Row(c, 500, 22);
            for (int i = 0; i < w.Options.Count; i++)
            {
                var o = w.Options[i];
                var d = ItemsData.ItemById[o.Id];
                var rc = RarityColor((int)d.Rarity);
                int idx = i;
                bool can = !o.Sold && w.Player.Gold >= (o.Price ?? 0);
                Card(cards, i, rc, Upgrades.RarityNames[(int)d.Rarity], d.Icon, d.Name, "Item", new List<string> { d.Desc }, () => act.Choose(idx), i == Focus, null,
                    o.Sold ? "VENDIDO" : (can ? "" : "<color=#ff1744>") + $"● {o.Price}" + (can ? "" : "</color>"));
            }
            var row = UIKit.Row(c, 54, 16);
            UIKit.Button(row, $"↻ Novas ofertas ({B.Merchant.RerollCost:0} ouro) [R]", act.Reroll, false, 20, 48, 420, w.Player.Gold >= B.Merchant.RerollCost);
            UIKit.Button(row, "Sair [X]", act.Skip, false, 20, 48, 200);
        }

        public void Victory()
        {
            var p = Show("victory", true, 1000, 460);
            var c = Content(p, 36, 16);
            UIKit.Line(c, "A NOITE ACABOU", 60, Theme.Shield, TextAnchor.MiddleCenter, FontStyle.Bold, 80);
            UIKit.Line(c, "O Ceifador Coroado caiu. Você atravessou os três reinos. A horda, porém, nunca dorme.", 22, Theme.Text, TextAnchor.MiddleCenter);
            var row = UIKit.Row(c, 60, 16);
            UIKit.Button(row, "Noite eterna (Enxame Final)", act.ContinueEndless, false, 22, 54, 420);
            UIKit.Button(row, "Encerrar run", act.EndVictory, true, 22, 54, 300);
        }

        public void Results(ResultData d)
        {
            var s = d.Summary;
            var p = Show("results", true, 1200, 900);
            var c = Content(p, 28, 10);
            UIKit.Line(c, s.Won ? "VITÓRIA" : "VOCÊ CAIU", 56, s.Won ? Theme.Shield : Theme.Blood, TextAnchor.MiddleCenter, FontStyle.Bold, 76);
            if (!string.IsNullOrEmpty(d.KilledBy)) UIKit.Line(c, $"Derrubado por: <b>{d.KilledBy}</b>", 20, Theme.Muted, TextAnchor.MiddleCenter);
            UIKit.Line(c, $"{CharactersData.CharacterById[s.Character].Name} · {FmtTime(s.Seconds)} · nível {s.Level:0} · {s.Kills:0} abates · ouro máx. {s.MaxGold:0} · ato {s.Stage:0}" + (s.Nightmare > 0 ? $" · pesadelo {s.Nightmare:0}" : ""), 22, Theme.Text, TextAnchor.MiddleCenter);
            UIKit.Line(c, $"<color=#b388ff>✦ +{d.Essence:0} de essência</color>", 30, Theme.Text, TextAnchor.MiddleCenter, FontStyle.Bold, 44);
            foreach (var id in d.NewAchievements)
            {
                var a = AchievementsData.Achievements.First(x => x.Id == id);
                UIKit.Line(c, $"<color=#4cff8f>Conquista:</color> <b>{a.Name}</b> (+{a.Essence} ✦)", 20, Theme.Text, TextAnchor.MiddleCenter);
            }
            foreach (var id in d.UnlockedChars) UIKit.Line(c, $"<color=#ffd54f>Herói liberado:</color> <b>{CharactersData.CharacterById[id].Name}</b>", 22, Theme.Text, TextAnchor.MiddleCenter);
            var dmg = s.DamageByWeapon.Where(kv => kv.Key != "ambiente").OrderByDescending(kv => kv.Value).ToList();
            double max = dmg.Count > 0 ? dmg[0].Value : 1;
            foreach (var (id, v) in dmg.Select(kv => (kv.Key, kv.Value)))
            {
                string label = id == "itens" ? "Itens" : id == "habilidade" ? "Habilidade" : WeaponsData.WeaponById.TryGetValue(id, out var wd) ? wd.Name : id;
                var row = UIKit.Row(c, 30, 10, TextAnchor.MiddleLeft);
                var lt = UIKit.Line(row, label, 18, Theme.Text);
                lt.GetComponent<LayoutElement>().preferredWidth = 300;
                var barGo = new GameObject("bar", typeof(RectTransform));
                barGo.transform.SetParent(row, false);
                var ble = barGo.AddComponent<LayoutElement>();
                ble.preferredWidth = 560;
                ble.minHeight = 18;
                var bar = new UIKit.Bar(barGo.transform, "b", Theme.Button, Theme.Blood);
                bar.Set((float)(v / max));
                var vt = UIKit.Line(row, $"{v:0}", 18, Theme.Muted);
                vt.GetComponent<LayoutElement>().preferredWidth = 140;
            }
            var brow = UIKit.Row(c, 60, 16);
            UIKit.Button(brow, "Jogar de novo", () => act.Play(s.Character), true, 22, 54, 300);
            UIKit.Button(brow, "Menu", () => act.Nav("menu"), false, 22, 54, 220);
        }

        // ---------------------------------------------------------------- HUD

        void BuildHud()
        {
            // vida (canto inferior esquerdo)
            var hp = UIKit.Box(hudRoot, "hp", new Vector2(0, 0), new Vector2(40, 70), new Vector2(420, 30));
            hpBar = new UIKit.Bar(hp, "bar", new Color(0.1f, 0.02f, 0.04f, 0.9f), Theme.Blood, Theme.HpGhost);
            hpText = UIKit.Label(hp, "", 18, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            var ab = UIKit.Box(hudRoot, "ability", new Vector2(0, 0), new Vector2(40, 30), new Vector2(420, 26));
            abilityBar = new UIKit.Bar(ab, "bar", new Color(0.08f, 0.04f, 0.08f, 0.9f), Theme.Essence);
            abilityText = UIKit.Label(ab, "", 16, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            // XP (topo, largura total)
            var xp = UIKit.Rect(hudRoot, "xp", new Vector2(0, 1), new Vector2(1, 1), new Vector2(0, -16), Vector2.zero);
            xpBar = new UIKit.Bar(xp, "bar", new Color(0.03f, 0.05f, 0.08f, 0.85f), Theme.XpB);
            var lvl = UIKit.Box(hudRoot, "level", new Vector2(0, 1), new Vector2(20, -22), new Vector2(300, 40));
            levelText = UIKit.Label(lvl, "", 26, Theme.XpB, TextAnchor.UpperLeft, FontStyle.Bold);
            var tm = UIKit.Box(hudRoot, "timer", new Vector2(0.5f, 1), new Vector2(0, -22), new Vector2(400, 56));
            timerText = UIKit.Label(tm, "", 44, Theme.Bone, TextAnchor.UpperCenter, FontStyle.Bold);
            var st = UIKit.Box(hudRoot, "stage", new Vector2(0.5f, 1), new Vector2(0, -78), new Vector2(700, 30));
            stageText = UIKit.Label(st, "", 18, Theme.Muted, TextAnchor.UpperCenter);
            var gold = UIKit.Box(hudRoot, "gold", new Vector2(1, 1), new Vector2(-24, -22), new Vector2(360, 40));
            goldText = UIKit.Label(gold, "", 28, Theme.Gold, TextAnchor.UpperRight, FontStyle.Bold);
            var kills = UIKit.Box(hudRoot, "kills", new Vector2(1, 1), new Vector2(-24, -62), new Vector2(360, 30));
            killsText = UIKit.Label(kills, "", 20, Theme.Text, TextAnchor.UpperRight);
            var aim = UIKit.Box(hudRoot, "aim", new Vector2(1, 1), new Vector2(-24, -92), new Vector2(360, 26));
            aimText = UIKit.Label(aim, "", 16, Theme.Muted, TextAnchor.UpperRight);
            var wl = UIKit.Box(hudRoot, "weapons", new Vector2(1, 0), new Vector2(-24, 24), new Vector2(560, 220));
            weaponsText = UIKit.Label(wl, "", 18, Theme.Text, TextAnchor.LowerRight);
            var pr = UIKit.Box(hudRoot, "prompt", new Vector2(0.5f, 0), new Vector2(0, 200), new Vector2(900, 40));
            promptText = UIKit.Label(pr, "", 24, Theme.Bone, TextAnchor.MiddleCenter, FontStyle.Bold);
            var wn = UIKit.Box(hudRoot, "warn", new Vector2(0.5f, 1), new Vector2(0, -120), new Vector2(900, 40));
            warnText = UIKit.Label(wn, "", 26, Theme.DmgPlayer, TextAnchor.MiddleCenter, FontStyle.Bold);
            bossRoot = UIKit.Box(hudRoot, "bosses", new Vector2(0.5f, 1), new Vector2(0, -160), new Vector2(900, 200));
            UIKit.VList(bossRoot, 6, 0, TextAnchor.UpperCenter);
            bannerRt = UIKit.Box(hudRoot, "banner", new Vector2(0.5f, 0.5f), new Vector2(0, 220), new Vector2(900, 80));
            UIKit.Panel(bannerRt, Theme.Panel);
            bannerText = UIKit.Label(bannerRt, "", 28, Theme.Shield, TextAnchor.MiddleCenter, FontStyle.Bold);
            bannerRt.gameObject.SetActive(false);
            bigRt = UIKit.Box(hudRoot, "big", new Vector2(0.5f, 0.5f), new Vector2(0, 80), new Vector2(1200, 140));
            bigText = UIKit.Label(bigRt, "", 96, Theme.Shield, TextAnchor.MiddleCenter, FontStyle.Bold);
            bigRt.gameObject.SetActive(false);
            vignetteRt = UIKit.Fill(hudRoot, "vignette");
            vignette = UIKit.Panel(vignetteRt, new Color(0.6f, 0, 0.05f, 0));
            vignette.raycastTarget = false;
            vignetteRt.SetAsFirstSibling();
        }

        public void SetHud(bool visible)
        {
            hudRoot.gameObject.SetActive(visible);
            floatsRt.gameObject.SetActive(visible);
            if (!visible) ClearFloats();
        }

        public void Hud(World w, bool manualAim, float dt)
        {
            var p = w.Player;
            double max = p.Stats.Get(StatId.MaxHp);
            float hpK = (float)(p.Hp / Math.Max(1, max));
            if (hpK < hpGhost)
            {
                ghostWait -= dt;
                if (ghostWait <= 0) hpGhost = Mathf.Max(hpK, hpGhost - 0.9f * dt);
            }
            else
            {
                hpGhost = hpK;
                ghostWait = 0.45f;
            }
            hpBar.Set(hpK, hpGhost);
            hpText.text = $"{Math.Ceiling(p.Hp)} / {Math.Ceiling(max)}";
            xpBar.Set((float)(p.Xp / Math.Max(1, p.XpNext)));
            levelText.text = $"Nv {p.Level:0}";
            double rem = w.Remaining;
            timerText.text = w.Endless ? $"<color=#ff1744>+{FmtTime(w.EndlessSec())}</color>" : FmtTime(rem);
            stageText.text = w.Arena ? "Arena do Ceifador Coroado" : w.StageDef.Name + (w.Nightmare > 0 ? $" · Pesadelo {w.Nightmare:0}" : "");
            goldShown += (float)(p.Gold - goldShown) * Mathf.Min(1, 9 * dt);
            if (Mathf.Abs((float)p.Gold - goldShown) < 0.5f) goldShown = (float)p.Gold;
            goldText.text = $"● {Mathf.Floor(goldShown)}";
            killsText.text = $"☠ {p.Kills:0}";
            aimText.text = manualAim ? "Mira manual (Q)" : "Mira automática (Q)";
            float cdK = w.AbilityCd > 0 ? 1 - (float)(w.AbilityCd / Math.Max(0.01, w.AbilityCdMax)) : 1;
            abilityBar.Set(cdK);
            abilityText.text = w.AbilityCd > 0 ? $"{p.Char.Ability.Name} {Math.Ceiling(w.AbilityCd)}s" : $"{p.Char.Ability.Name} [F] pronta";
            weaponsText.text = string.Join("\n", p.Weapons.Select(x => $"{x.Def.Name} <color=#ffd54f>{x.Level:0}</color>")) +
                (p.Passives.Count > 0 ? "\n<color=#9e9184>" + string.Join(" · ", p.Passives.Select(x => $"{PassivesData.PassiveById[x.Id].Name} {x.Level:0}")) + "</color>" : "");

            // prompts de interação
            string prompt = "";
            if (w.NearChest >= 0)
            {
                var c = w.Terrain.Chests[w.NearChest];
                double cost = w.CostOf(c);
                string name = World.ChestNames.TryGetValue(c.Kind, out var cn) ? cn : "Baú";
                prompt = c.Kind == "blood" ? $"[E] {name} — custa {w.BloodCost():0} de vida" : cost > 0 ? $"[E] {name} — {cost:0} de ouro" : $"[E] {name} — grátis";
            }
            else if (w.NearSite >= 0)
            {
                var s = w.Terrain.Sites[w.NearSite];
                prompt = s.Kind == "campfire" ? "A fogueira aquece… (cura)" : s.Kind == "altar" ? $"[E] Altar de Sangue — {Math.Round(p.Stats.Get(StatId.MaxHp) * B.Sites.AltarHpPct)} de vida por uma bênção" : "[E] Mercador";
            }
            else if (w.NearPortal) prompt = w.PortalState == "open" ? (w.HasNextStage ? "[E] Atravessar o portal" : "O portal está aberto") : w.StageDef.FinalArena ? "[E] Entrar na arena" : "[E] Invocar o chefe do portal";
            else if (w.ActiveShrine >= 0) prompt = $"Santuário {Mathf.RoundToInt((float)w.ShrineProgress(w.ActiveShrine) * 100)}%";
            promptText.text = prompt;
            warnText.text = w.BossWarning > 0 ? "⚠ Algo grande se aproxima" : w.StillT > B.Stillness.GraceSec * 0.6 ? "A terra puxa! Mexa-se!" : w.BloodMoon > 0 ? "Lua de Sangue" : "";

            // barras de chefes
            int bi = 0;
            foreach (var b in w.Bosses)
            {
                if (w.Enemies.S.Alive[b.Idx] == 0) continue;
                if (bi >= bossBars.Count)
                {
                    var rowGo = new GameObject("boss", typeof(RectTransform));
                    rowGo.transform.SetParent(bossRoot, false);
                    var le = rowGo.AddComponent<LayoutElement>();
                    le.minHeight = 40;
                    var bar = new UIKit.Bar(rowGo.transform, "bar", new Color(0.1f, 0.02f, 0.04f, 0.9f), Theme.DmgPlayer);
                    var nt = UIKit.Label(rowGo.transform, "", 18, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
                    bossBars.Add((bar, nt));
                }
                var def = EnemiesData.Enemies[w.Enemies.Type[b.Idx]];
                bossBars[bi].bar.Root.parent.gameObject.SetActive(true);
                bossBars[bi].bar.Set((float)(w.Enemies.Hp[b.Idx] / Math.Max(1, w.Enemies.MaxHp[b.Idx])));
                bossBars[bi].name.text = def.Name + (w.Enemies.ImmuneT[b.Idx] > 0 ? " — protegido" : "");
                bi++;
            }
            for (int i = bi; i < bossBars.Count; i++) bossBars[i].bar.Root.parent.gameObject.SetActive(false);

            // vinheta de vida baixa / dano
            hitT = Mathf.Max(0, hitT - dt);
            float low = hpK < 0.3f ? (0.3f - hpK) / 0.3f * (0.25f + 0.1f * Mathf.Sin(Time.unscaledTime * 6)) : 0;
            vignette.color = new Color(0.6f, 0, 0.05f, Mathf.Max(low, hitT * 0.6f));

            if (bannerT > 0)
            {
                bannerT -= dt;
                if (bannerT <= 0) bannerRt.gameObject.SetActive(false);
            }
            if (bigT > 0)
            {
                bigT -= dt;
                bigRt.localScale = Vector3.one * (1 + Mathf.Max(0, bigT - 0.4f));
                if (bigT <= 0) bigRt.gameObject.SetActive(false);
            }
            UpdateToasts(dt);
        }

        public void PlayerHit() => hitT = 0.4f;

        public void LevelUpFx()
        {
            bigText.text = "LEVEL UP!";
            bigRt.gameObject.SetActive(true);
            bigT = 0.9f;
        }

        public void ItemBanner(string id)
        {
            if (!ItemsData.ItemById.TryGetValue(id, out var d)) return;
            bannerText.text = $"<color=#{ColorUtility.ToHtmlStringRGB(RarityColor((int)d.Rarity))}>{d.Name}</color>\n<size=18>{d.Desc}</size>";
            bannerRt.gameObject.SetActive(true);
            bannerT = 2.6f;
        }

        public void Toast(string text, string kind = "info")
        {
            var c = kind == "warn" ? Theme.Shield : kind == "good" ? Theme.Heal : kind == "boss" ? Theme.DmgPlayer : Theme.Bone;
            var t = UIKit.Line(toastsRt, text, kind == "boss" ? 28 : 22, c, TextAnchor.MiddleCenter, kind == "boss" ? FontStyle.Bold : FontStyle.Normal, 32);
            toasts.Add((t, kind == "boss" ? 4.5f : 3.2f));
            while (toasts.Count > 6)
            {
                UnityEngine.Object.Destroy(toasts[0].t.gameObject);
                toasts.RemoveAt(0);
            }
        }

        void UpdateToasts(float dt)
        {
            for (int i = toasts.Count - 1; i >= 0; i--)
            {
                var (t, life) = toasts[i];
                life -= dt;
                if (life <= 0)
                {
                    UnityEngine.Object.Destroy(t.gameObject);
                    toasts.RemoveAt(i);
                    continue;
                }
                toasts[i] = (t, life);
                var col = t.color;
                col.a = Mathf.Clamp01(life / 0.5f);
                t.color = col;
            }
        }

        public void ClearToasts()
        {
            foreach (var (t, _) in toasts) UnityEngine.Object.Destroy(t.gameObject);
            toasts.Clear();
        }

        // ---------------------------------------------------------------- números de dano

        /// <summary>kind: 0 normal · 1 crítico · 2 supercrítico · 3 cura · 4 dano no jogador</summary>
        public void AddFloat(Vector3 pos, double amount, int kind)
        {
            if (floats.Count > 120) return;
            var t = floatPool.Count > 0 ? floatPool.Pop() : null;
            if (t == null)
            {
                t = UIKit.Label(floatsRt, "", 22, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold, "float");
                var rt = t.rectTransform;
                rt.anchorMin = rt.anchorMax = Vector2.zero;
                rt.sizeDelta = new Vector2(220, 60);
            }
            t.gameObject.SetActive(true);
            var c = kind == 1 ? Theme.DmgCrit : kind == 2 ? Theme.DmgSuper : kind == 3 ? Theme.DmgHeal : kind == 4 ? Theme.DmgPlayer : Theme.DmgNormal;
            int size = Mathf.RoundToInt(15 * (kind == 1 ? 1.45f : kind == 2 ? 1.85f : kind == 4 ? 1.25f : 1f) * 1.4f);
            t.fontSize = size;
            t.color = c;
            t.text = (kind == 3 ? "+" : "") + Math.Max(1, Math.Round(amount)) + (kind == 2 ? "!!" : kind == 1 ? "!" : "");
            floats.Add(new Float { T = t, Pos = pos, Life = 0.85f, Max = 0.85f, Drift = new Vector2(UnityEngine.Random.Range(-30f, 30f), 0) });
        }

        public void UpdateFloats(WorldView view, float dt)
        {
            for (int i = floats.Count - 1; i >= 0; i--)
            {
                var f = floats[i];
                f.Life -= dt;
                if (f.Life <= 0 || view == null)
                {
                    f.T.gameObject.SetActive(false);
                    floatPool.Push(f.T);
                    floats.RemoveAt(i);
                    continue;
                }
                float k = 1 - f.Life / f.Max;
                if (!view.Project(f.Pos + Vector3.up * k * 1.2f, out var sp))
                {
                    f.T.gameObject.SetActive(false);
                    continue;
                }
                f.T.gameObject.SetActive(true);
                f.T.rectTransform.position = sp + f.Drift * k;
                var c = f.T.color;
                c.a = Mathf.Clamp01(f.Life / (f.Max * 0.4f));
                f.T.color = c;
                f.T.rectTransform.localScale = Vector3.one * (k < 0.15f ? 0.6f + k / 0.15f * 0.6f : 1.2f - Mathf.Min(0.2f, (k - 0.15f)));
            }
        }

        public void ClearFloats()
        {
            foreach (var f in floats)
            {
                f.T.gameObject.SetActive(false);
                floatPool.Push(f.T);
            }
            floats.Clear();
        }

        public void Debug(string text) => debugText.text = text ?? "";
        public void Fps(string text) => fpsText.text = text ?? "";
    }
}
