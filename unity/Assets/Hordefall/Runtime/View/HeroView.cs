// O herói na tela: modelo próprio (Renato: o low-poly do Blender com Correr/Pular/Deslizar; os demais:
// os estilizados de tools/blender/stylized.py, como em render/assets.ts → HERO_LOOKS), animação escolhida pelo estado do movimento.
// As poses são amostradas direto do clipe (AnimationClip.SampleAnimation), opcionalmente em degraus
// de 12 quadros por segundo (o visual "choppy" do RetroAnimator).
using System.Collections.Generic;
using Hordefall.Sim.Content;
using Hordefall.Sim.Game;
using UnityEngine;

namespace Hordefall.View
{
    public sealed class HeroLook
    {
        public string Model;
        public string[] Show = new string[0];
        public string[] Optional = new string[0];
        public int Tint = 0xffffff;
        public float Height = 2.3f;
        /// <summary>Correção de frente do modelo (graus).</summary>
        public float Yaw;
        public string Run = "^(Run_Real|Running_A)$", Idle = "^(Idle_Real|Idle)$", Air = "^(Jump_Real|Jump_Idle)$", Slide = "^(Running_A)$";
        /// <summary>Pasta Resources com uma textura que substitui a do modelo (Renato).</summary>
        public string Texture;
    }

    public sealed class HeroView
    {
        static readonly string[] KnightOpt = { "1H_Sword_Offhand", "Badge_Shield", "Rectangle_Shield", "Round_Shield", "Spike_Shield", "1H_Sword", "2H_Sword" };
        static readonly string[] MageOpt = { "Spellbook", "Spellbook_open", "1H_Wand", "2H_Staff" };
        static readonly string[] RogueOpt = { "Knife_Offhand", "1H_Crossbow", "2H_Crossbow", "Knife", "Throwable" };

        public static readonly Dictionary<string, HeroLook> Looks = new Dictionary<string, HeroLook>
        {
            // heróis estilizados de ~5,5 cabeças (tools/blender/stylized.py); Height = malha inteira
            ["kael"] = new HeroLook { Model = "Models/adult/kael", Show = new[] { "2H_Staff" }, Optional = MageOpt, Height = 2.85f },
            ["mira"] = new HeroLook { Model = "Models/adult/mira", Show = new[] { "1H_Wand", "Spellbook_open" }, Optional = MageOpt, Height = 2.52f },
            ["brann"] = new HeroLook { Model = "Models/adult/brann", Show = new[] { "1H_Axe", "Barbarian_Round_Shield" }, Optional = new[] { "1H_Axe_Offhand", "Barbarian_Round_Shield", "1H_Axe", "2H_Axe", "Mug" }, Height = 2.6f },
            ["lys"] = new HeroLook { Model = "Models/adult/lys", Show = new[] { "Knife", "Knife_Offhand" }, Optional = RogueOpt, Height = 2.48f },
            ["ezra"] = new HeroLook { Model = "Models/adult/ezra", Show = new[] { "2H_Sword" }, Optional = KnightOpt, Height = 2.52f },
            ["duda"] = new HeroLook { Model = "Models/adult/duda", Show = new[] { "Knife", "Throwable" }, Optional = RogueOpt, Height = 2.45f },
            ["morgana"] = new HeroLook { Model = "Models/adult/morgana", Show = new[] { "Knife" }, Optional = RogueOpt, Height = 2.6f },
            // Renato: o modelo do Blender (1.942 triângulos, 21 ossos) com as três ações aprovadas
            ["renato"] = new HeroLook
            {
                Model = "Retro/Renato/Renato", Texture = "Retro/Renato/renato_basecolor", Height = 2.9f,
                Run = "Correr$", Idle = "Correr$", Air = "Pular$", Slide = "Deslizar$",
            },
        };

        public readonly GameObject Root;
        readonly Transform model;
        readonly List<AnimationClip> clips;
        readonly AnimationClip run, idle, air, slide;
        readonly bool idleIsRunFrame;
        readonly Material[] materials;
        float runT, airT, slideT;
        /// <summary>Quadros por segundo da pose (12 = retrô; 0 = suave).</summary>
        public int PoseFps = 12;
        float poseAcc;
        AnimationClip lastClip;
        float lastTime = -1;

        HeroView(GameObject root, Transform model, List<AnimationClip> clips, HeroLook look, Material[] materials)
        {
            Root = root;
            this.model = model;
            this.clips = clips;
            this.materials = materials;
            run = ModelLibrary.FindClip(clips, look.Run);
            idle = ModelLibrary.FindClip(clips, look.Idle);
            air = ModelLibrary.FindClip(clips, look.Air) ?? run;
            slide = ModelLibrary.FindClip(clips, look.Slide) ?? run;
            idleIsRunFrame = look.Idle == look.Run;
        }

        public static HeroView Create(string charId, Color fallbackColor)
        {
            var root = new GameObject("Hero");
            Looks.TryGetValue(charId, out var look);
            var prefab = look != null ? Resources.Load<GameObject>(look.Model) : null;
            if (prefab == null)
            {
                // sem modelo: figura procedural na cor do herói
                var mesh = new MeshKit()
                    .Cylinder(MeshKit.T(0, 0.9f, 0), 0.32f, 0.45f, 1.5f, 8, fallbackColor * 0.8f)
                    .Ico(MeshKit.T(0, 1.95f, 0), 0.32f, new Color(0.93f, 0.8f, 0.68f), 1)
                    .Build("hero_fallback");
                var go = new GameObject("model", typeof(MeshFilter), typeof(MeshRenderer));
                go.transform.SetParent(root.transform, false);
                go.GetComponent<MeshFilter>().sharedMesh = mesh;
                var m = Mats.Lit(Color.white);
                go.GetComponent<MeshRenderer>().sharedMaterial = m;
                return new HeroView(root, go.transform, new List<AnimationClip>(), new HeroLook(), new[] { m });
            }

            var inst = Object.Instantiate(prefab, root.transform, false);
            inst.name = "model";
            foreach (var a in inst.GetComponentsInChildren<Animator>()) a.enabled = false;
            foreach (var a in inst.GetComponentsInChildren<Animation>()) a.enabled = false;
            // armas/acessórios: mostra só os da lista do herói
            var show = new HashSet<string>(look.Show);
            foreach (var t in inst.GetComponentsInChildren<Transform>(true))
                if (System.Array.IndexOf(look.Optional, t.name) >= 0 && !show.Contains(t.name)) t.gameObject.SetActive(false);

            var tex = look.Texture != null ? Resources.Load<Texture2D>(look.Texture) : null;
            var mats = new List<Material>();
            var tint = Col.Hex(look.Tint);
            foreach (var r in inst.GetComponentsInChildren<Renderer>(true))
            {
                var src = r.sharedMaterials;
                var dst = new Material[Mathf.Max(1, src.Length)];
                for (int i = 0; i < dst.Length; i++)
                {
                    Texture t = tex;
                    Color c = tint;
                    if (t == null && i < src.Length && src[i] != null)
                    {
                        foreach (var p in new[] { "baseColorTexture", "_BaseMap", "_MainTex" })
                            if (src[i].HasProperty(p) && src[i].GetTexture(p) != null) { t = src[i].GetTexture(p); break; }
                        foreach (var p in new[] { "baseColorFactor", "_BaseColor", "_Color" })
                            if (src[i].HasProperty(p)) { c *= src[i].GetColor(p); break; }
                    }
                    c.a = 1;
                    dst[i] = Mats.Lit(c, t, false);
                    mats.Add(dst[i]);
                }
                r.sharedMaterials = dst;
                if (r is SkinnedMeshRenderer smr) smr.updateWhenOffscreen = true;
            }

            var clips = new List<AnimationClip>(Resources.LoadAll<AnimationClip>(look.Model));
            var legacy = inst.GetComponentInChildren<Animation>();
            if (legacy != null)
                foreach (AnimationState s in legacy)
                    if (s.clip != null && !clips.Contains(s.clip)) clips.Add(s.clip);

            // altura: encaixa pela caixa do modelo na pose de repouso
            var b = new Bounds(inst.transform.position, Vector3.zero);
            bool any = false;
            // só o corpo (malhas com esqueleto) conta para a altura, como na versão web; armas ficam de fora
            bool skinned = inst.GetComponentInChildren<SkinnedMeshRenderer>() != null;
            foreach (var r in inst.GetComponentsInChildren<Renderer>())
            {
                if (skinned && !(r is SkinnedMeshRenderer)) continue;
                if (!any) { b = r.bounds; any = true; }
                else b.Encapsulate(r.bounds);
            }
            if (any && b.size.y > 1e-3f)
            {
                float k = look.Height / b.size.y;
                inst.transform.localScale *= k;
                inst.transform.localPosition = new Vector3(0, -(b.min.y - root.transform.position.y) * k, 0);
            }
            inst.transform.localRotation = Quaternion.Euler(0, look.Yaw, 0);
            return new HeroView(root, inst.transform, clips, look, mats.ToArray());
        }

        /// <summary>Atualiza posição, rotação, pose e o piscar de dano.</summary>
        public void Update(Player p, Vector3 pos, float facingRad, float dt, bool hurt, bool invulnerable)
        {
            Root.transform.position = pos;
            Root.transform.rotation = Quaternion.Euler(0, facingRad * Mathf.Rad2Deg, 0);
            float speed = (float)p.Speed2d;
            float baseSpeed = Mathf.Max(1f, (float)p.Stats.Get(Hordefall.Sim.Core.StatId.MoveSpeed));

            AnimationClip clip;
            float time;
            if (!p.OnGround)
            {
                airT += dt;
                clip = air;
                // o pulo toca uma vez, alinhado ao tempo no ar (parado no ápice se o clipe acabar)
                time = air != null ? Mathf.Min(airT, air.length * 0.98f) : 0;
            }
            else if (p.Sliding)
            {
                airT = 0;
                slideT += dt;
                clip = slide;
                time = slide != null ? slideT % Mathf.Max(0.01f, slide.length) : 0;
            }
            else if (speed > 0.6f)
            {
                airT = 0;
                slideT = 0;
                runT += dt * Mathf.Clamp(speed / baseSpeed, 0.45f, 1.6f);
                clip = run;
                time = run != null ? runT % Mathf.Max(0.01f, run.length) : 0;
            }
            else
            {
                airT = 0;
                slideT = 0;
                runT += dt * 0.25f;
                clip = idle ?? run;
                time = clip != null ? (idleIsRunFrame ? 0 : runT % Mathf.Max(0.01f, clip.length)) : 0;
            }

            if (clip != null)
            {
                bool step = true;
                if (PoseFps > 0)
                {
                    poseAcc += dt;
                    step = poseAcc >= 1f / PoseFps || clip != lastClip;
                    if (step) poseAcc = 0;
                }
                if (step && (clip != lastClip || Mathf.Abs(time - lastTime) > 1e-4f))
                {
                    clip.SampleAnimation(model.gameObject, time);
                    lastClip = clip;
                    lastTime = time;
                }
            }

            float flash = hurt ? 0.6f : 0f;
            float blink = invulnerable && Mathf.Repeat(Time.unscaledTime * 12, 1) > 0.5f ? 0.35f : 0f;
            foreach (var m in materials) m.SetFloat("_InstFlash", Mathf.Max(flash, blink));
        }

        public void Destroy() => Object.Destroy(Root);
    }
}
