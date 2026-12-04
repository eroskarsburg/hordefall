// Modelos 3D (CC0, os mesmos da versão web: KayKit e Quaternius, importados pelo glTFast em
// Resources/Models) e a direção de arte de render/art.ts. Inimigos e adereços viram quadros
// pré-assados (como bakeModel em render/assets.ts): cada quadro é uma lista de partes (malha +
// material + matriz) desenhada instanciada. Se um modelo faltar, entra uma forma procedural.
using System.Collections.Generic;
using System.Text.RegularExpressions;
using UnityEngine;

namespace Hordefall.View
{
    public sealed class Part
    {
        public Mesh Mesh;
        public int SubMesh;
        public Material Mat;
        public Matrix4x4 Local;
        public Batch Batch;
    }

    public sealed class Baked
    {
        public List<Part>[] Frames;
        public float Height = 1;

        public int FrameCount => Frames.Length;

        /// <summary>Desenha o quadro `frame` com a matriz `world` (cada parte tem seu lote instanciado).</summary>
        public void Draw(int frame, in Matrix4x4 world, Color tint, float flash = 0)
        {
            var parts = Frames[frame % Frames.Length];
            for (int i = 0; i < parts.Count; i++)
            {
                var p = parts[i];
                p.Batch.Add(world * p.Local, tint, flash);
            }
        }

        public void Flush()
        {
            foreach (var f in Frames)
                foreach (var p in f) p.Batch.Flush();
        }
    }

    public sealed class Art
    {
        public string Model;
        public string Clip;
        public float Height;
        public bool Center;
        public int Tint = 0xffffff;
        public float AnimRate = 1;
        public Art(string model, string clip, float height, int tint = 0xffffff, bool center = false, float animRate = 1)
        {
            Model = model; Clip = clip; Height = height; Tint = tint; Center = center; AnimRate = animRate;
        }
    }

    public static class ModelLibrary
    {
        const string Walk = "^(Walk|Walking_A)$";
        const string Fly = "^(Fast_Flying|Flying_Idle|Bat_Flying)$";

        /// <summary>Inimigo → modelo (render/art.ts → ENEMY_ART).</summary>
        public static readonly Dictionary<string, Art> EnemyArt = new Dictionary<string, Art>
        {
            ["ghoul"] = new Art("q/zombie_a", Walk, 1.75f, 0x9aa58a),
            ["skeleton"] = new Art("kk/Skeleton_Minion", "^Running_A$", 1.85f, animRate: 1.2f),
            ["abomination"] = new Art("q/yeti_a", Walk, 1.9f, 0xc08a84),
            ["bone_archer"] = new Art("kk/Skeleton_Rogue", "^Walking_A$", 1.9f),
            ["bloated"] = new Art("q/blob", Walk, 1.5f, 0xb8c070),
            ["wraith"] = new Art("q/ghost", Fly, 1.9f, 0xb8d8ff, true),
            ["shade"] = new Art("q/ghost_skull", Fly, 2.0f, 0x6a5070, true),
            ["rat"] = new Art("q/rat", "^Rat_Run$", 0.75f, animRate: 1.4f),
            ["bat"] = new Art("q/bat", Fly, 1.1f, 0x9a7a8a, true),
            ["werewolf"] = new Art("q/wolf_a", "^Gallop$", 1.5f, 0x6a5a50),
            ["eye"] = new Art("q/alien", Walk, 1.7f, 0xd090b0),
            ["crawler"] = new Art("q/spiky_blob", Walk, 1.4f, 0xd08aa0),
            ["larva"] = new Art("q/enemy_small", Fly, 1.0f, 0xe8dcc0),
            ["spider"] = new Art("q/spider", "^Spider_Walk$", 0.9f, 0x8a8a90),
            ["cultist"] = new Art("kk/Skeleton_Mage", "^Walking_A$", 1.9f, 0xd07080),
            ["mimic"] = new Art("q/mimic", null, 1.6f),
            ["imp"] = new Art("q/demon_a", Walk, 1.3f),
            ["hellhound"] = new Art("q/wolf_a", "^Gallop$", 1.4f, 0xa04030),
            ["gravedigger"] = new Art("kk/Skeleton_Warrior", "^Walking_A$", 1.9f, 0xd09090),
            ["butcher"] = new Art("q/orc", Walk, 1.9f, 0xe0a8a0),
            ["bride"] = new Art("q/witch", Walk, 1.9f, 0xf0f0ff),
            ["witch"] = new Art("q/witch", Walk, 1.9f, 0xa0d090),
            ["reaper"] = new Art("kk/Skeleton_Mage", "^Walking_A$", 1.9f, 0x504858),
            ["crowned_reaper"] = new Art("kk/Skeleton_Mage", "^Walking_A$", 1.9f, 0x8a70c0),
            ["devourer"] = new Art("q/dragon_evolved", Fly, 1.6f, 0x8060a0, animRate: 0.6f),
            ["husk"] = new Art("q/zombie_a", Walk, 1.8f, 0x6a4a3a),
            ["ash_spider"] = new Art("q/spider", "^Spider_Walk$", 0.95f, 0xd06040),
            ["ember_wraith"] = new Art("q/ghost", Fly, 1.9f, 0xffa060, true),
            ["gargoyle"] = new Art("q/bat", Fly, 1.2f, 0x8a8480, true),
            ["magma_hound"] = new Art("q/wolf_a", "^Gallop$", 1.45f, 0xff7040),
            ["cinder_eye"] = new Art("q/alien", Walk, 1.8f, 0xffa050),
            ["bone_golem"] = new Art("q/yeti_a", Walk, 1.9f, 0xf0e0c0),
            ["flayed"] = new Art("q/orc", Walk, 1.85f, 0xff7a6a),
            ["horned_demon"] = new Art("q/demon_a", Walk, 1.5f, 0xc04030),
            ["pyre_priest"] = new Art("kk/Skeleton_Mage", "^Walking_A$", 1.9f, 0xff9a50),
            ["ash_knight"] = new Art("kk/Skeleton_Warrior", "^Walking_A$", 1.9f, 0x806050),
            ["flayed_lord"] = new Art("q/orc", Walk, 1.9f, 0xff5040),
            ["cinder_witch"] = new Art("q/witch", Walk, 1.9f, 0xff8a50),
            ["ash_mother"] = new Art("q/witch", Walk, 1.9f, 0xd04020, animRate: 0.7f),
        };

        /// <summary>Variações de obstáculo por tipo (OB_*): modelo, encaixe pela altura (true) ou pelo raio, fator, tom.</summary>
        public static readonly (string model, bool byHeight, float k, int tint)[][] ObstacleArt =
        {
            new[] { ("q/rock", false, 1.15f, 0x8a8a90), ("dg/rubble_large", false, 1.1f, 0x9a9aa0) },
            new[] { ("hw/tree_dead_large", true, 1f, 0xffffff), ("hw/tree_dead_medium", true, 1f, 0xffffff), ("hw/tree_dead_large_decorated", true, 1f, 0xffffff), ("hw/tree_dead_small", true, 1f, 0xffffff) },
            new[] { ("hw/pillar", true, 1f, 0xffffff), ("dg/pillar_decorated", true, 1f, 0xb0b0b8) },
            new[] { ("hw/gravestone", true, 1f, 0xffffff), ("hw/grave_A", true, 1f, 0xffffff), ("hw/grave_B", true, 1f, 0xffffff), ("hw/gravemarker_A", true, 1f, 0xffffff), ("hw/gravemarker_B", true, 1f, 0xffffff), ("hw/grave_A_destroyed", true, 1f, 0xffffff) },
            new[] { ("hw/crypt", false, 1.05f, 0xffffff) },
            new[] { ("hw/shrine_candles", true, 1f, 0xffffff), ("hw/arch", true, 1f, 0xffffff), ("hw/shrine", true, 1f, 0xffffff) },
            new[] { ("hw/post_skull", true, 1f, 0xffffff), ("hw/coffin_decorated", false, 1.2f, 0xffffff), ("hw/ribcage", false, 1.2f, 0xffffff) },
        };

        public static readonly string[][] Decor =
        {
            new[] { "hw/pumpkin_orange_jackolantern", "hw/pumpkin_yellow_jackolantern", "hw/pumpkin_orange" },
            new[] { "hw/bone_A", "hw/bone_B", "hw/skull", "hw/ribcage" },
            new[] { "hw/candle_triple", "hw/skull_candle" },
            new[] { "hw/lantern_standing", "hw/post_lantern" },
            new[] { "hw/fence", "hw/fence_broken", "hw/fence_pillar" },
            new[] { "dg/barrel_large", "dg/sword_shield_broken", "dg/banner_patternA_red", "hw/bench_decorated", "hw/coffin" },
        };

        static readonly Dictionary<string, Baked> cache = new Dictionary<string, Baked>();
        static readonly Dictionary<(Material, Color), Material> matCache = new Dictionary<(Material, Color), Material>();

        static Texture FindTexture(Material m)
        {
            foreach (var p in new[] { "baseColorTexture", "_BaseMap", "_MainTex", "_BaseColorMap" })
                if (m.HasProperty(p) && m.GetTexture(p) != null) return m.GetTexture(p);
            return null;
        }

        static Color FindColor(Material m)
        {
            foreach (var p in new[] { "baseColorFactor", "_BaseColor", "_Color" })
                if (m.HasProperty(p)) return m.GetColor(p);
            return Color.white;
        }

        static bool IsGlow(Material m)
        {
            if (m.name.ToLowerInvariant().Contains("glow")) return true;
            foreach (var p in new[] { "emissiveFactor", "_EmissionColor" })
                if (m.HasProperty(p))
                {
                    var e = m.GetColor(p);
                    if (e.maxColorComponent > 0.05f && FindTexture(m) == null) return true;
                }
            return false;
        }

        /// <summary>Converte o material importado para o shader do jogo (textura + cor × tom).</summary>
        static Material Convert(Material src, Color tint)
        {
            var tex = FindTexture(src);
            var color = FindColor(src) * tint;
            color.a = 1;
            var m = Mats.Lit(color, tex, false, IsGlow(src) ? 1 : 0);
            m.name = src.name;
            return m;
        }

        /// <summary>Clipes do modelo: sub-assets do arquivo e os do componente Animation (glTFast legado).</summary>
        static List<AnimationClip> Clips(string path, GameObject go)
        {
            var list = new List<AnimationClip>(Resources.LoadAll<AnimationClip>(path));
            var anim = go.GetComponentInChildren<Animation>();
            if (anim != null)
                foreach (AnimationState s in anim)
                    if (s.clip != null && !list.Contains(s.clip)) list.Add(s.clip);
            return list;
        }

        public static AnimationClip FindClip(List<AnimationClip> clips, string pattern)
        {
            if (string.IsNullOrEmpty(pattern)) return null;
            var re = new Regex(pattern);
            foreach (var c in clips)
            {
                string n = c.name;
                int bar = n.LastIndexOf('|');
                if (bar >= 0) n = n.Substring(bar + 1);
                if (re.IsMatch(n)) return c;
            }
            return null;
        }

        /// <summary>Quadros pré-assados de um modelo (cache por modelo + parâmetros).</summary>
        public static Baked Bake(string model, string clip, int frames, float height, bool center, int tint, bool fitRadius = false)
        {
            string key = $"{model}|{clip}|{frames}|{height}|{center}|{tint}|{fitRadius}";
            if (cache.TryGetValue(key, out var hit)) return hit;
            Baked b = null;
            var prefab = Resources.Load<GameObject>("Models/" + model);
            if (prefab != null) b = BakeFrom(prefab, Clips("Models/" + model, prefab), clip, frames, height, center, Col.Hex(tint), fitRadius);
            if (b == null) b = Fallback(height, Col.Hex(tint));
            cache[key] = b;
            return b;
        }

        static Baked BakeFrom(GameObject prefab, List<AnimationClip> clips, string clipPattern, int frames, float height, bool center, Color tint, bool fitRadius)
        {
            var go = Object.Instantiate(prefab);
            go.transform.position = Vector3.zero;
            go.transform.rotation = Quaternion.identity;
            var anim = go.GetComponentInChildren<Animation>();
            if (anim != null) anim.enabled = false;
            var animator = go.GetComponentInChildren<Animator>();
            if (animator != null) animator.enabled = false;
            var clip = FindClip(clips, clipPattern);
            int n = clip != null ? Mathf.Max(1, frames) : 1;
            var result = new Baked { Frames = new List<Part>[n] };
            Bounds? bounds = null;
            var raw = new List<(Mesh mesh, int sub, Material src, Matrix4x4 m)>[n];
            for (int f = 0; f < n; f++)
            {
                if (clip != null) clip.SampleAnimation(go, clip.length * f / n);
                var list = new List<(Mesh, int, Material, Matrix4x4)>();
                foreach (var r in go.GetComponentsInChildren<Renderer>())
                {
                    if (!r.enabled || !r.gameObject.activeInHierarchy) continue;
                    Mesh mesh;
                    Matrix4x4 m;
                    if (r is SkinnedMeshRenderer smr)
                    {
                        mesh = new Mesh { name = smr.name + "_f" + f };
                        smr.BakeMesh(mesh, true);
                        m = Matrix4x4.TRS(smr.transform.position, smr.transform.rotation, Vector3.one);
                    }
                    else if (r is MeshRenderer)
                    {
                        var mf = r.GetComponent<MeshFilter>();
                        if (mf == null || mf.sharedMesh == null) continue;
                        mesh = mf.sharedMesh;
                        m = r.transform.localToWorldMatrix;
                    }
                    else continue;
                    var mats = r.sharedMaterials;
                    for (int s = 0; s < mesh.subMeshCount && s < mats.Length; s++)
                    {
                        if (mats[s] == null) continue;
                        list.Add((mesh, s, mats[s], m));
                    }
                    if (f == 0)
                    {
                        var rb = r.bounds;
                        if (bounds.HasValue) { var bb = bounds.Value; bb.Encapsulate(rb); bounds = bb; }
                        else bounds = rb;
                    }
                }
                raw[f] = list;
            }
            Object.Destroy(go);
            if (!bounds.HasValue || raw[0].Count == 0) return null;
            var bnd = bounds.Value;
            float size = fitRadius ? Mathf.Max(bnd.size.x, bnd.size.z) / 2 : bnd.size.y;
            float scale = size > 1e-4f ? height / size : 1;
            float yOff = center ? -bnd.center.y * scale : -bnd.min.y * scale;
            var norm = Matrix4x4.TRS(new Vector3(-bnd.center.x * scale, yOff, -bnd.center.z * scale), Quaternion.identity, Vector3.one * scale);
            result.Height = fitRadius ? bnd.size.y * scale : height;
            for (int f = 0; f < n; f++)
            {
                var parts = new List<Part>();
                foreach (var (mesh, sub, src, m) in raw[f])
                {
                    var key = (src, tint);
                    if (!matCache.TryGetValue(key, out var mat))
                    {
                        mat = Convert(src, tint);
                        matCache[key] = mat;
                    }
                    parts.Add(new Part { Mesh = mesh, SubMesh = sub, Mat = mat, Local = norm * m, Batch = new Batch(mesh, mat, sub, true) });
                }
                result.Frames[f] = parts;
            }
            return result;
        }

        /// <summary>Forma procedural quando o modelo não está disponível (cápsula escura com olhos).</summary>
        static Baked Fallback(float height, Color tint)
        {
            var mesh = new MeshKit()
                .Cylinder(MeshKit.T(0, height * 0.4f, 0), height * 0.18f, height * 0.25f, height * 0.8f, 7, tint * 0.7f)
                .Ico(MeshKit.T(0, height * 0.88f, 0), height * 0.17f, tint * 0.8f)
                .Ico(MeshKit.T(-height * 0.06f, height * 0.9f, height * 0.14f), height * 0.035f, new Color(1, 0.3f, 0.2f))
                .Ico(MeshKit.T(height * 0.06f, height * 0.9f, height * 0.14f), height * 0.035f, new Color(1, 0.3f, 0.2f))
                .Build("fallback");
            var mat = Mats.Lit(Color.white);
            return new Baked { Height = height, Frames = new[] { new List<Part> { new Part { Mesh = mesh, Mat = mat, Local = Matrix4x4.identity, Batch = new Batch(mesh, mat, 0, true) } } } };
        }
    }
}
