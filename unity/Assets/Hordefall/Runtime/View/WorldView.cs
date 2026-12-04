// A cena de uma run: terreno, líquido, obstáculos, decoração, baús/santuários/locais/covis/portal,
// inimigos (instanciados, quadros pré-assados), projéteis, coletáveis, áreas, armas visíveis (órbita,
// aura, laser), o herói e a câmera orbital. Port de render/renderer.ts para URP.
using System.Collections.Generic;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using Hordefall.Sim.Game;
using UnityEngine;
using static Hordefall.Sim.Game.Caps;
using B = Hordefall.Sim.Content.BalanceData;
using Terrain = Hordefall.Sim.Game.Terrain; // UnityEngine também tem um Terrain

namespace Hordefall.View
{
    public sealed class WorldView
    {
        public readonly Camera Cam;
        public readonly FxView Fx;
        readonly Transform root;
        Color moonColor = Color.white;
        float fogEnd = 135;
        World w;
        HeroView hero;
        string heroId;
        GameObject map;
        float yaw, pitch = 0.42f, dist = (float)B.Camera.Distance;
        Vector3 camTarget;
        float shakeT;
        public float ShakeScale = 1;
        float time;
        float blood, fogK;
        int shownStage = -1;
        public float Fov = (float)B.Camera.FovBase;

        // lotes
        readonly Dictionary<int, Baked> enemyArt = new Dictionary<int, Baked>();
        readonly Batch shadowBatch, orbBatch, discBatch, hostileBatch, gemBatch, coinBatch, heartBatch, magnetBatch;
        readonly Batch poolBatch, ringBatch, fillBatch, mineBatch, beamBatch, auraBatch, glowRingBatch;
        readonly List<(Baked art, Matrix4x4 m, Vector3 p)> props = new List<(Baked, Matrix4x4, Vector3)>();
        Baked chestArt, goldChestArt, merchantArt;
        Mesh shrineMesh, crystalMesh, campfireMesh, flameMesh, altarMesh, lairMesh, portalMesh, pillarMesh;
        Material propMat, flameMat;

        public WorldView(Transform parent)
        {
            root = new GameObject("WorldView").transform;
            root.SetParent(parent, false);

            var camGo = new GameObject("Main Camera");
            camGo.tag = "MainCamera";
            Cam = camGo.AddComponent<Camera>();
            Cam.nearClipPlane = 0.1f;
            Cam.farClipPlane = 600;
            Cam.fieldOfView = Fov;
            Cam.clearFlags = CameraClearFlags.SolidColor;
            camGo.AddComponent<AudioListener>();

            // luz da lua (vinda de cima, atrás à esquerda) e lanterna: variáveis globais dos shaders
            Shader.SetGlobalVector("_HfLightDir", new Vector4(-30, 55, -40, 0).normalized);
            Shader.SetGlobalVector("_HfLantern", Vector4.zero);

            Fx = new FxView(root);

            var shadow = new MeshKit().Disc(1, 16, new Color(0, 0, 0, 0.55f)).Build("shadow");
            shadowBatch = new Batch(shadow, Mats.Glow(Color.white, false, 0.9f));
            var orb = new MeshKit().Ico(Matrix4x4.identity, 1, Color.white, 1).Build("orb");
            orbBatch = new Batch(orb, Mats.Glow(Color.white, true));
            hostileBatch = new Batch(orb, Mats.Glow(Color.white, true));
            var disc = new MeshKit().Ring(0.35f, 1f, 20, Color.white).Disc(0.35f, 12, new Color(1, 1, 1, 0.5f)).Build("disc");
            discBatch = new Batch(disc, Mats.Glow(Color.white, true));
            gemBatch = new Batch(new MeshKit().Octa(MeshKit.T(0, 0, 0, 0.7f, 1, 0.7f), 0.32f, Color.white).Build("gem"), Mats.Lit(Color.white, null, true, 0.55f));
            coinBatch = new Batch(new MeshKit().Cylinder(MeshKit.T(0, 0, 0, 1, 1, 1, Mathf.PI / 2), 0.3f, 0.3f, 0.08f, 10, new Color(1f, 0.8f, 0.25f)).Build("coin"), Mats.Lit(Color.white, null, true, 0.4f));
            heartBatch = new Batch(new MeshKit().Ico(MeshKit.T(-0.12f, 0, 0), 0.2f, new Color(0.9f, 0.1f, 0.15f)).Ico(MeshKit.T(0.12f, 0, 0), 0.2f, new Color(0.9f, 0.1f, 0.15f)).Cylinder(MeshKit.T(0, -0.15f, 0, 1, 1, 1, Mathf.PI), 0.001f, 0.3f, 0.35f, 6, new Color(0.9f, 0.1f, 0.15f)).Build("heart"), Mats.Lit(Color.white, null, true, 0.4f));
            magnetBatch = new Batch(new MeshKit().Box(MeshKit.T(-0.15f, 0, 0, 0.12f, 0.45f, 0.12f), new Color(0.9f, 0.15f, 0.15f)).Box(MeshKit.T(0.15f, 0, 0, 0.12f, 0.45f, 0.12f), new Color(0.9f, 0.15f, 0.15f)).Box(MeshKit.T(0, -0.22f, 0, 0.42f, 0.12f, 0.12f), new Color(0.75f, 0.75f, 0.8f)).Build("magnet"), Mats.Lit(Color.white, null, true, 0.3f));
            var fillDisc = new MeshKit().Disc(1, 40, Color.white).Build("area_disc");
            var ringMesh = new MeshKit().Ring(0.9f, 1f, 48, Color.white).Build("area_ring");
            poolBatch = new Batch(fillDisc, Mats.Glow(Color.white, true, 0.5f));
            fillBatch = new Batch(fillDisc, Mats.Glow(Color.white, false, 0.15f));
            ringBatch = new Batch(ringMesh, Mats.Glow(Color.white, true));
            glowRingBatch = new Batch(ringMesh, Mats.Glow(Color.white, true));
            auraBatch = new Batch(fillDisc, Mats.Glow(Color.white, true, 0.8f));
            mineBatch = new Batch(new MeshKit().Ico(Matrix4x4.identity, 0.35f, Color.white).Build("mine"), Mats.Lit(Color.white, null, true, 0.6f));
            beamBatch = new Batch(new MeshKit().Box(MeshKit.T(0, 0, 0.5f), Color.white).Build("beam"), Mats.Glow(Color.white, true));
        }

        // ---------------- Montagem do mapa ----------------

        public void Attach(World world, string charId)
        {
            w = world;
            if (hero == null || heroId != charId)
            {
                hero?.Destroy();
                hero = HeroView.Create(charId, Col.Hex(CharactersData.CharacterById[charId].Color));
                hero.Root.transform.SetParent(root, false);
                heroId = charId;
            }
            BuildMap();
            shownStage = w.StageVersion;
            camTarget = new Vector3((float)w.Player.X, (float)w.Player.Y + 1.6f, (float)w.Player.Z);
            yaw = 0;
            Fx.Clear();
        }

        public void Detach()
        {
            w = null;
            Shader.SetGlobalVector("_HfLantern", Vector4.zero);
            if (map != null) Object.Destroy(map);
            map = null;
            hero?.Destroy();
            hero = null;
            heroId = null;
            Fx.Clear();
        }

        void BuildMap()
        {
            if (map != null) Object.Destroy(map);
            map = new GameObject("Map");
            map.transform.SetParent(root, false);
            props.Clear();
            var t = w.Terrain;
            bool abyss = t.Abyss;
            bool arena = t.Layout == "arena";

            // terreno em blocos de 64×64 quadrados
            var terrainMat = Mats.Lit(Color.white);
            int N = t.N;
            const int C = 64;
            var hs = t.Heights.A;
            float half = (float)Terrain.MapHalf;
            for (int cz = 0; cz < N - 1; cz += C)
            {
                for (int cx = 0; cx < N - 1; cx += C)
                {
                    int w0 = Mathf.Min(C, N - 1 - cx), h0 = Mathf.Min(C, N - 1 - cz);
                    var verts = new Vector3[(w0 + 1) * (h0 + 1)];
                    var cols = new Color[verts.Length];
                    var tris = new int[w0 * h0 * 6];
                    for (int z = 0; z <= h0; z++)
                        for (int x = 0; x <= w0; x++)
                        {
                            int ix = cx + x, iz = cz + z;
                            float h = hs[iz * N + ix];
                            float wx = ix - half, wz = iz - half;
                            verts[z * (w0 + 1) + x] = new Vector3(wx, h, wz);
                            cols[z * (w0 + 1) + x] = GroundColor(t, wx, wz, h, abyss, arena);
                        }
                    int k = 0;
                    for (int z = 0; z < h0; z++)
                        for (int x = 0; x < w0; x++)
                        {
                            int i0 = z * (w0 + 1) + x, i1 = i0 + 1, i2 = i0 + (w0 + 1), i3 = i2 + 1;
                            tris[k++] = i0; tris[k++] = i2; tris[k++] = i1;
                            tris[k++] = i1; tris[k++] = i2; tris[k++] = i3;
                        }
                    var mesh = new Mesh { name = $"terrain_{cx}_{cz}" };
                    mesh.vertices = verts;
                    mesh.colors = cols;
                    mesh.triangles = tris;
                    mesh.RecalculateNormals();
                    mesh.RecalculateBounds();
                    var go = new GameObject(mesh.name, typeof(MeshFilter), typeof(MeshRenderer));
                    go.transform.SetParent(map.transform, false);
                    go.GetComponent<MeshFilter>().sharedMesh = mesh;
                    var mr = go.GetComponent<MeshRenderer>();
                    mr.sharedMaterial = terrainMat;
                    mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                }
            }

            // água do pântano / lava do Ato II
            var liquid = new GameObject("Liquid", typeof(MeshFilter), typeof(MeshRenderer));
            liquid.transform.SetParent(map.transform, false);
            liquid.transform.position = new Vector3(0, (float)Terrain.LiquidY, 0);
            liquid.GetComponent<MeshFilter>().sharedMesh = new MeshKit().Quad(new Vector3(-half, 0, -half), new Vector3(-half, 0, half), new Vector3(half, 0, half), new Vector3(half, 0, -half), Color.white).Build("liquid");
            liquid.GetComponent<MeshRenderer>().sharedMaterial = abyss ? Mats.Lit(new Color(1f, 0.38f, 0.06f), null, false, 1) : Mats.Glow(new Color(0.05f, 0.11f, 0.12f, 0.86f), false);

            // obstáculos com a arte da versão web (variação estável por índice)
            for (int i = 0; i < t.Obstacles.Count; i++)
            {
                var o = t.Obstacles[i];
                var variants = ModelLibrary.ObstacleArt[o.Kind];
                var (model, byHeight, kf, tint) = variants[(i * 7919) % variants.Length];
                var art = ModelLibrary.Bake(model, null, 1, 1, false, tint, !byHeight);
                float s = byHeight ? (float)o.H : (float)o.R * kf;
                var p = new Vector3((float)o.X, (float)t.Height(o.X, o.Z) - 0.05f, (float)o.Z);
                props.Add((art, Matrix4x4.TRS(p, Quaternion.Euler(0, (float)o.Rot * Mathf.Rad2Deg, 0), Vector3.one * s), p));
            }

            // decoração sem colisão (abóboras, ossos, velas, lanternas, cercas, ruínas)
            var rnd = new System.Random(w.StageVersion * 7919 + (int)(t.Heights[123] * 1000));
            int[] counts = { abyss ? 0 : 110, 120, 60, 40, 70, 60 };
            float[] sizes = { 0.9f, 0.5f, 0.6f, 1.8f, 1.2f, 1.1f };
            for (int g = 0; g < counts.Length && !arena; g++)
            {
                for (int c = 0; c < counts[g]; c++)
                {
                    float x = (float)(rnd.NextDouble() * 2 - 1) * ((float)Terrain.PlayHalf - 10);
                    float z = (float)(rnd.NextDouble() * 2 - 1) * ((float)Terrain.PlayHalf - 10);
                    if (t.SlopeAt(x, z) > 0.6 || t.Swampness(x, z) > 0.5 || (x * x + z * z) < 200) continue;
                    if (g == 0 && t.BiomeAt(x, z) != "cemetery") continue;
                    var list = ModelLibrary.Decor[g];
                    var art = ModelLibrary.Bake(list[rnd.Next(list.Length)], null, 1, 1, false, 0xffffff);
                    var p = new Vector3(x, (float)t.Height(x, z), z);
                    float s = sizes[g] * (0.85f + (float)rnd.NextDouble() * 0.4f);
                    props.Add((art, Matrix4x4.TRS(p, Quaternion.Euler(0, (float)rnd.NextDouble() * 360, 0), Vector3.one * s), p));
                }
            }

            // modelos dos interativos
            chestArt = ModelLibrary.Bake("dg/chest", null, 1, 1.1f, false, 0xffffff);
            goldChestArt = ModelLibrary.Bake("dg/chest_gold", null, 1, 1.2f, false, 0xffffff);
            merchantArt = ModelLibrary.Bake("kk/Rogue_Hooded", "^Idle$", 1, 2.1f, false, 0x8a7a9a);
            propMat = Mats.Lit(Color.white);
            flameMat = Mats.Lit(Color.white, null, true, 1);
            BuildPropMeshes();
            ApplyPalette(1);
            Prewarm();
        }

        /// <summary>Assa antes os inimigos do ato (ondas, eventos, chefe, covis): evita travadas na primeira aparição.</summary>
        void Prewarm()
        {
            var ids = new HashSet<string>();
            foreach (var seg in w.StageDef.Waves) foreach (var m in seg.Mix) ids.Add(m.Id);
            foreach (var ev in w.StageDef.Events) if (!string.IsNullOrEmpty(ev.Enemy)) ids.Add(ev.Enemy);
            if (!string.IsNullOrEmpty(w.StageDef.BossId)) ids.Add(w.StageDef.BossId);
            foreach (var l in w.Terrain.Lairs) ids.Add(l.Villain);
            foreach (var id in ids)
                if (EnemiesData.EnemyIndex.TryGetValue(id, out var idx)) ArtFor(idx);
        }

        static float Hash(float x, float z)
        {
            float h = Mathf.Sin(x * 12.9898f + z * 78.233f) * 43758.5453f;
            return h - Mathf.Floor(h);
        }

        static Color GroundColor(Terrain t, float x, float z, float h, bool abyss, bool arena)
        {
            float n = Hash(x, z) * 0.08f - 0.04f;
            float slope = (float)t.SlopeAt(x, z);
            Color c;
            if (arena) c = new Color(0.24f, 0.22f, 0.24f);
            else if (abyss)
            {
                c = new Color(0.2f, 0.15f, 0.14f);
                if (h < Terrain.LiquidY + 0.6f) c = Color.Lerp(new Color(0.35f, 0.12f, 0.05f), c, (h - (float)Terrain.LiquidY) / 0.6f);
            }
            else
            {
                switch (t.BiomeAt(x, z))
                {
                    case "forest": c = new Color(0.13f, 0.19f, 0.11f); break;
                    case "swamp": c = new Color(0.12f, 0.16f, 0.13f); break;
                    case "ruins": c = new Color(0.24f, 0.22f, 0.21f); break;
                    default: c = new Color(0.19f, 0.21f, 0.17f); break;
                }
                float mud = Mathf.Min(1, (float)t.Swampness(x, z) * 1.3f + Mathf.Max(0, (-2 - h) / 3));
                c = Color.Lerp(c, new Color(0.13f, 0.11f, 0.08f), mud * 0.7f);
            }
            // encostas viram rocha; topos ficam um pouco mais claros
            c = Color.Lerp(c, new Color(0.3f, 0.29f, 0.31f), Mathf.Clamp01((slope - 0.55f) * 1.6f));
            c *= 1 + Mathf.Clamp(h / 40f, -0.15f, 0.25f) + n;
            c.a = 1;
            return c;
        }

        void BuildPropMeshes()
        {
            Color bone = Col.Hex(0xd9cfb4), stone = Col.Hex(0x4a4650);
            var k = new MeshKit();
            for (int i = 0; i < 4; i++)
            {
                float a = i * Mathf.PI / 2 + Mathf.PI / 4;
                k.Box(MeshKit.T(Mathf.Sin(a) * 3.3f, 1.1f, Mathf.Cos(a) * 3.3f, 0.5f, 2.2f, 0.5f, 0, 0, (i % 2 == 1 ? 1 : -1) * 0.08f), stone);
            }
            shrineMesh = k.Build("shrine");
            crystalMesh = new MeshKit().Octa(MeshKit.T(0, 0, 0, 1, 1.6f, 1), 0.7f, Color.white).Build("crystal");
            var cf = new MeshKit();
            for (int i = 0; i < 4; i++) cf.Cylinder(MeshKit.T(0, 0.15f, 0, 1, 1, 1, Mathf.PI / 2, i * Mathf.PI / 4, 0.25f), 0.12f, 0.12f, 1.4f, 5, Col.Hex(0x3e2723));
            for (int i = 0; i < 9; i++)
            {
                float a = i * Mathf.PI * 2 / 9;
                cf.Ico(MeshKit.T(Mathf.Sin(a), 0.1f, Mathf.Cos(a)), 0.22f, stone);
            }
            campfireMesh = cf.Build("campfire");
            flameMesh = new MeshKit().Cylinder(MeshKit.T(0, 0.75f, 0), 0, 0.45f, 1.2f, 6, Col.Hex(0xff6d00)).Cylinder(MeshKit.T(0.05f, 0.65f, 0.05f), 0, 0.25f, 0.8f, 5, Col.Hex(0xffd54f)).Build("flame");
            altarMesh = new MeshKit()
                .Box(MeshKit.T(0, 0.15f, 0, 2.2f, 0.3f, 1.4f), Col.Hex(0x2f2b33))
                .Box(MeshKit.T(0, 0.7f, 0, 1.8f, 0.8f, 1.0f), Col.Hex(0x403a45))
                .Box(MeshKit.T(0, 1.15f, 0, 2.0f, 0.15f, 1.2f), Col.Hex(0x2f2b33))
                .Box(MeshKit.T(0, 1.24f, 0, 1.4f, 0.04f, 0.8f), Col.Hex(0x5c0000))
                .Ico(MeshKit.T(-0.85f, 1.35f, -0.3f), 0.2f, bone).Ico(MeshKit.T(0.85f, 1.35f, -0.3f), 0.2f, bone)
                .Cylinder(MeshKit.T(-1.3f, 1.2f, -0.5f), 0.04f, 0.04f, 2.4f, 4, Col.Hex(0x212121))
                .Cylinder(MeshKit.T(1.3f, 1.2f, -0.5f), 0.04f, 0.04f, 2.4f, 4, Col.Hex(0x212121))
                .Ico(MeshKit.T(-1.3f, 2.45f, -0.5f), 0.18f, bone).Ico(MeshKit.T(1.3f, 2.45f, -0.5f), 0.18f, bone)
                .Build("altar");
            var lk = new MeshKit();
            for (int i = 0; i < 10; i++)
            {
                float a = i * Mathf.PI * 2 / 10;
                lk.Cylinder(MeshKit.T(Mathf.Sin(a) * 9, 1.1f, Mathf.Cos(a) * 9, 1, 1, 1, Mathf.Cos(a) * 0.25f, 0, -Mathf.Sin(a) * 0.25f), 0.08f, 0.15f, 2.6f, 4, Col.Hex(0x3e2723));
                lk.Ico(MeshKit.T(Mathf.Sin(a) * 9.3f, 2.5f, Mathf.Cos(a) * 9.3f), 0.3f, bone);
            }
            for (int i = 0; i < 7; i++)
            {
                float a = Mathf.PI * i / 6;
                lk.Ico(MeshKit.T(Mathf.Cos(a) * 3, Mathf.Sin(a) * 3.8f, -2, 1, 1.3f, 1), 0.45f, i % 2 == 1 ? bone : Col.Hex(0x9e937a));
            }
            lk.Ico(MeshKit.T(0, 4.1f, -2), 0.6f, bone);
            lairMesh = lk.Build("lair");
            var pk = new MeshKit();
            for (int i = 0; i < 12; i++)
            {
                float a = i * Mathf.PI * 2 / 12;
                pk.Box(MeshKit.T(Mathf.Sin(a) * 5.2f, 1.4f + (i % 3) * 0.6f, Mathf.Cos(a) * 5.2f, 0.7f, 2.8f + (i % 3) * 1.2f, 0.7f, 0, a, 0), stone);
            }
            portalMesh = pk.Build("portal");
            pillarMesh = new MeshKit().Cylinder(MeshKit.T(0, 1.6f, 0), 0.5f, 0.7f, 3.2f, 6, stone).Octa(MeshKit.T(0, 3.8f, 0), 0.45f, Col.Hex(0xb388ff)).Build("altar_pillar");
        }

        void ApplyPalette(float dt)
        {
            var P = w.StageDef.Palette;
            float k = 1 - Mathf.Exp(-1.5f * Mathf.Max(dt, 0.016f));
            blood += ((w.BloodMoon > 0 ? 1 : 0) - blood) * k;
            fogK += ((w.FogT > 0 ? 1 : 0) - fogK) * k;
            var sky = Color.Lerp(Col.Hex(P.Sky), Col.Hex(P.SkyEvent), blood);
            Cam.backgroundColor = sky;
            fogEnd = Mathf.Lerp((float)P.FogFar, 48, fogK);
            Shader.SetGlobalColor("_HfFogColor", sky);
            Shader.SetGlobalVector("_HfFog", new Vector4(Mathf.Lerp((float)P.FogNear, 8, fogK), fogEnd, 0, 0));
            moonColor = Color.Lerp(Col.Hex(P.Moon), new Color(0.8f, 0.22f, 0.2f), blood);
            Shader.SetGlobalColor("_HfLightColor", moonColor * 0.75f);
            var amb = Color.Lerp(Color.Lerp(Col.Hex(P.HemiSky), Col.Hex(P.HemiGround), 0.45f), new Color(0.46f, 0.16f, 0.18f), blood * 0.6f) * 0.75f;
            Shader.SetGlobalColor("_HfAmbient", amb);
            Shader.SetGlobalColor("_HfRim", new Color(0.35f, 0.3f, 0.45f, 0.6f));
        }

        // ---------------- Câmera ----------------

        /// <summary>Vetor "para frente" no chão, a partir da câmera.</summary>
        public Vector2 Forward() => new Vector2(-Mathf.Sin(yaw), -Mathf.Cos(yaw));

        /// <summary>No Unity (mão esquerda) girar para a direita aumenta o yaw.</summary>
        public void Rotate(float dx, float dy)
        {
            yaw += dx;
            pitch = Mathf.Clamp(pitch + dy, 0.08f, 1.25f);
        }

        public void Zoom(float delta) => dist = Mathf.Clamp(dist * (1 + delta), 7, 26);
        public void Shake(float a) => shakeT = Mathf.Max(shakeT, Mathf.Min(1.2f, a));

        // ---------------- Quadro ----------------

        static float L(double a, double b, float t) => (float)(a + (b - a) * t);

        public void Render(float alpha, float dt)
        {
            if (w == null) return;
            time += dt;
            if (w.StageVersion != shownStage)
            {
                BuildMap();
                shownStage = w.StageVersion;
                Fx.Clear();
            }
            ApplyPalette(dt);
            var p = w.Player;
            var t = w.Terrain;
            float px = L(p.Px, p.X, alpha), py = L(p.Py, p.Y, alpha), pz = L(p.Pz, p.Z, alpha);

            // câmera orbital suave; o vertical atrasa e afunda no pouso
            var CAM = B.Camera;
            float kxz = 1 - Mathf.Exp(-(float)CAM.FollowXZ * dt), ky = 1 - Mathf.Exp(-(float)CAM.FollowY * dt);
            float dip = 0;
            if (p.OnGround && p.GroundT < CAM.LandDipTime)
                dip = Mathf.Sin(Mathf.PI * (float)p.GroundT / (float)CAM.LandDipTime) * Mathf.Min((float)CAM.LandDipMax, -(float)p.LandVy * (float)CAM.LandDip);
            camTarget.x += (px - camTarget.x) * kxz;
            camTarget.y += (py + 1.6f - dip - camTarget.y) * ky;
            camTarget.z += (pz - camTarget.z) * kxz;
            float over = (float)(p.Speed2d / p.Stats.Get(StatId.MoveSpeed)) - 1;
            float fov = (float)CAM.FovBase + Mathf.Min((float)CAM.FovMaxExtra, Mathf.Max(0, over) * (float)CAM.FovPerSpeed);
            Fov += (fov - Fov) * (1 - Mathf.Exp(-(float)CAM.FovLerp * dt));
            Cam.fieldOfView = Fov;
            float cp = Mathf.Cos(pitch);
            var cpos = camTarget + new Vector3(Mathf.Sin(yaw) * cp * dist, Mathf.Sin(pitch) * dist, Mathf.Cos(yaw) * cp * dist);
            float ground = (float)t.Height(cpos.x, cpos.z) + 1;
            if (cpos.y < ground) cpos.y = ground;
            shakeT = Mathf.Max(0, shakeT - dt * 2.5f);
            float sh = shakeT * shakeT * ShakeScale * 0.6f;
            if (sh > 0) cpos += new Vector3(Random.value - 0.5f, Random.value - 0.5f, Random.value - 0.5f) * sh;
            Cam.transform.position = cpos;
            Cam.transform.LookAt(camTarget);

            float flick = 1 + Mathf.Sin(time * 13) * 0.04f + Mathf.Sin(time * 7.3f) * 0.05f;
            float lampI = 1.1f * flick * (w.AbilityFlash > 0 ? 1 + (float)w.AbilityFlash * 3 : 1);
            Shader.SetGlobalVector("_HfLantern", new Vector4(px, py + 2.2f, pz, 16));
            Shader.SetGlobalColor("_HfLanternColor", new Color(1f, 0.72f, 0.45f) * lampI);

            hero?.Update(p, new Vector3(px, py, pz), (float)p.Facing, dt, p.HurtFlash > 0, p.Iframes > 0 && p.HurtFlash <= 0);
            shadowBatch.Add(Matrix4x4.TRS(new Vector3(px, (float)t.Height(px, pz) + 0.05f, pz), Quaternion.identity, Vector3.one * 0.8f), new Color(1, 1, 1, 0.6f));

            DrawProps(cpos);
            DrawInteractables();
            DrawEnemies(alpha);
            DrawProjectiles(alpha);
            DrawPickups(alpha);
            DrawAreas();
            DrawWeapons(px, py, pz);

            foreach (var a in enemyArt.Values) a.Flush();
            shadowBatch.Flush(); orbBatch.Flush(); hostileBatch.Flush(); discBatch.Flush(); gemBatch.Flush(); coinBatch.Flush();
            heartBatch.Flush(); magnetBatch.Flush(); poolBatch.Flush(); fillBatch.Flush(); ringBatch.Flush(); glowRingBatch.Flush();
            auraBatch.Flush(); mineBatch.Flush(); beamBatch.Flush();
            Fx.Update(dt);
        }

        void DrawProps(Vector3 cam)
        {
            float far2 = Mathf.Pow(fogEnd + 20, 2);
            var drawn = new HashSet<Baked>();
            foreach (var (art, m, p) in props)
            {
                float dx = p.x - cam.x, dz = p.z - cam.z;
                if (dx * dx + dz * dz > far2) continue;
                art.Draw(0, m, Color.white);
                drawn.Add(art);
            }
            foreach (var a in drawn) a.Flush();
        }

        void DrawMesh(Mesh mesh, Material mat, Matrix4x4 m) => Graphics.RenderMesh(new RenderParams(mat), mesh, 0, m);

        void DrawInteractables()
        {
            var t = w.Terrain;
            var drawn = new HashSet<Baked>();
            foreach (var c in t.Chests)
            {
                var pos = new Vector3((float)c.X, (float)t.Height(c.X, c.Z), (float)c.Z);
                var art = c.Kind == "gold" || c.Kind == "blood" ? goldChestArt : chestArt;
                var tint = c.Kind == "blood" ? new Color(1f, 0.45f, 0.45f) : c.Kind == "wood" ? new Color(0.8f, 0.7f, 0.6f) : Color.white;
                if (c.Opened) tint *= 0.45f;
                art.Draw(0, Matrix4x4.TRS(pos, Quaternion.Euler(0, (float)(c.X * 37 % 360), 0), Vector3.one), tint);
                drawn.Add(art);
                if (!c.Opened)
                {
                    var rc = c.Kind == "gold" ? Col.Hex(0xffd54f) : c.Kind == "blood" ? Col.Hex(0xff1744) : c.Free ? Col.Hex(0x76ff03) : Col.Hex(0xd7ccc8);
                    glowRingBatch.Add(Matrix4x4.TRS(pos + Vector3.up * 0.06f, Quaternion.identity, Vector3.one * (1.4f + Mathf.Sin(time * 3) * 0.08f)), rc * 0.7f);
                }
            }
            foreach (var a in drawn) a.Flush();

            for (int i = 0; i < t.Shrines.Count; i++)
            {
                var s = t.Shrines[i];
                var pos = new Vector3((float)s.X, (float)t.Height(s.X, s.Z), (float)s.Z);
                var color = s.Kind == "curse" ? Col.Hex(0xff1744) : s.Kind == "greed" ? Col.Hex(0xffd54f) : Col.Hex(0x80d8ff);
                if (s.Used) color *= 0.25f;
                DrawMesh(shrineMesh, propMat, Matrix4x4.Translate(pos));
                glowRingBatch.Add(Matrix4x4.TRS(pos + Vector3.up * 0.12f, Quaternion.identity, Vector3.one * (float)s.R), color);
                float prog = s.Used ? 0 : (float)w.ShrineProgress(i);
                if (prog > 0) fillBatch.Add(Matrix4x4.TRS(pos + Vector3.up * 0.1f, Quaternion.identity, Vector3.one * (float)s.R * prog), new Color(color.r, color.g, color.b, 0.35f));
                var cm = Matrix4x4.TRS(pos + Vector3.up * (2.6f + Mathf.Sin(time * 2 + i) * 0.15f), Quaternion.Euler(0, time * 40, 0), Vector3.one);
                Graphics.RenderMesh(new RenderParams(flameMat) { matProps = Tint(color) }, crystalMesh, 0, cm);
            }

            foreach (var s in t.Sites)
            {
                var pos = new Vector3((float)s.X, (float)t.Height(s.X, s.Z), (float)s.Z);
                switch (s.Kind)
                {
                    case "campfire":
                        DrawMesh(campfireMesh, propMat, Matrix4x4.Translate(pos));
                        if (!s.Used)
                        {
                            float fl = 0.85f + Mathf.Sin(time * 11) * 0.1f + Mathf.Sin(time * 7) * 0.08f;
                            DrawMesh(flameMesh, flameMat, Matrix4x4.TRS(pos, Quaternion.identity, new Vector3(1, fl * (0.5f + (float)s.Charge), 1)));
                        }
                        break;
                    case "altar":
                        DrawMesh(altarMesh, propMat, Matrix4x4.Translate(pos));
                        if (!s.Used) orbBatch.Add(Matrix4x4.TRS(pos + Vector3.up * (2.1f + Mathf.Sin(time * 2) * 0.1f), Quaternion.identity, Vector3.one * 0.3f), Col.Hex(0xff1744));
                        break;
                    default:
                        merchantArt.Draw(0, Matrix4x4.TRS(pos, Quaternion.Euler(0, 180, 0), Vector3.one), Color.white);
                        orbBatch.Add(Matrix4x4.TRS(pos + new Vector3(0.7f, 1.6f, 0.3f), Quaternion.identity, Vector3.one * (0.18f + Mathf.Sin(time * 5) * 0.02f)), Col.Hex(0xffc94a));
                        break;
                }
            }
            merchantArt.Flush();

            foreach (var l in t.Lairs)
            {
                if (l.State == 2) continue;
                var pos = new Vector3((float)l.X, (float)t.Height(l.X, l.Z), (float)l.Z);
                DrawMesh(lairMesh, propMat, Matrix4x4.Translate(pos));
                var c = l.State == 1 ? Col.Hex(0xff1744) : Col.Hex(0xb388ff);
                glowRingBatch.Add(Matrix4x4.TRS(pos + Vector3.up * 0.1f, Quaternion.identity, Vector3.one * 9.5f), c * (0.5f + Mathf.Sin(time * 2) * 0.2f));
                beamBatch.Add(Matrix4x4.TRS(pos + Vector3.up * 0.1f, Quaternion.Euler(-90, 0, 0), new Vector3(0.5f, 0.5f, 40)), c * 0.18f);
            }

            if (t.Portal.HasValue)
            {
                var pp = t.Portal.Value;
                var pos = new Vector3((float)pp.X, (float)t.Height(pp.X, pp.Z), (float)pp.Z);
                DrawMesh(portalMesh, propMat, Matrix4x4.Translate(pos));
                var c = w.PortalState == "open" ? Col.Hex(0x80d8ff) : w.PortalState == "boss" ? Col.Hex(0xff1744) : Col.Hex(0xb388ff);
                float pulse = 1 + Mathf.Sin(time * 3) * 0.06f;
                fillBatch.Add(Matrix4x4.TRS(pos + Vector3.up * 0.1f, Quaternion.identity, Vector3.one * 4.6f * pulse), new Color(c.r, c.g, c.b, 0.3f));
                glowRingBatch.Add(Matrix4x4.TRS(pos + Vector3.up * 0.15f, Quaternion.identity, Vector3.one * (float)B.Run.PortalRadius), c);
                beamBatch.Add(Matrix4x4.TRS(pos, Quaternion.Euler(-90, 0, 0), new Vector3(2.2f, 2.2f, 60)), c * 0.22f);
            }

            foreach (var a in w.Altars)
            {
                var pos = new Vector3((float)a.X, (float)t.Height(a.X, a.Z), (float)a.Z);
                DrawMesh(pillarMesh, propMat, Matrix4x4.Translate(pos));
                var c = a.Done ? Col.Hex(0x76ff03) : Col.Hex(0xb388ff);
                glowRingBatch.Add(Matrix4x4.TRS(pos + Vector3.up * 0.1f, Quaternion.identity, Vector3.one * (float)B.Run.AltarRadius), c);
                if (!a.Done && a.Charge > 0) fillBatch.Add(Matrix4x4.TRS(pos + Vector3.up * 0.08f, Quaternion.identity, Vector3.one * (float)(B.Run.AltarRadius * a.Charge / B.Run.AltarSec)), new Color(c.r, c.g, c.b, 0.35f));
            }
        }

        static MaterialPropertyBlock tintBlock;
        static MaterialPropertyBlock Tint(Color c)
        {
            if (tintBlock == null) tintBlock = new MaterialPropertyBlock();
            tintBlock.SetColor("_InstColor", c);
            return tintBlock;
        }

        Baked ArtFor(int type)
        {
            if (enemyArt.TryGetValue(type, out var a)) return a;
            var def = EnemiesData.Enemies[type];
            if (ModelLibrary.EnemyArt.TryGetValue(def.Id, out var art) || ModelLibrary.EnemyArt.TryGetValue(def.Shape ?? "", out art))
                a = ModelLibrary.Bake(art.Model, art.Clip, 8, art.Height, art.Center, art.Tint);
            else a = ModelLibrary.Bake("missing/" + def.Id, null, 1, 1.8f, false, (int)def.Color);
            enemyArt[type] = a;
            return a;
        }

        void DrawEnemies(float alpha)
        {
            var e = w.Enemies;
            var t = w.Terrain;
            for (int i = 0; i < e.S.Count; i++)
            {
                if (e.S.Alive[i] == 0) continue;
                int type = e.Type[i];
                var def = EnemiesData.Enemies[type];
                var art = ArtFor(type);
                float x = L(e.Px[i], e.X[i], alpha), y = L(e.Py[i], e.Y[i], alpha), z = L(e.Pz[i], e.Z[i], alpha);
                float sc = (float)e.Scale[i];
                float rate = ModelLibrary.EnemyArt.TryGetValue(def.Id, out var ad) ? ad.AnimRate : 1;
                int frame = art.FrameCount > 1 ? (int)((time * 1.6f * rate + (float)e.Phase[i]) * art.FrameCount) % art.FrameCount : 0;
                var m = Matrix4x4.TRS(new Vector3(x, y, z), Quaternion.Euler(0, (float)e.Facing[i] * Mathf.Rad2Deg, 0), Vector3.one * sc);
                var tint = Color.white;
                if (e.BurnT[i] > 0) tint = new Color(1.2f, 0.75f, 0.55f);
                else if (e.SlowAmt[i] > 0) tint = new Color(0.7f, 0.85f, 1.2f);
                if (e.ImmuneT[i] > 0) tint = Color.Lerp(tint, Col.Hex(0xffd54f), 0.5f);
                art.Draw(frame, m, tint, e.Flash[i] > 0 ? 1 : 0);
                float gy = (float)t.Height(x, z) + 0.05f;
                shadowBatch.Add(Matrix4x4.TRS(new Vector3(x, gy, z), Quaternion.identity, Vector3.one * (float)e.Radius[i] * 1.2f), new Color(1, 1, 1, 0.5f));
                int lvl = e.Elite[i];
                bool boss = EnemiesData.IsBossLike(def);
                if (lvl != 0 || boss)
                {
                    int mask = e.Affix[i];
                    var rc = boss ? Col.Hex(0xff1744) : Col.Hex(PaletteData.Palette.RimElite);
                    foreach (var af in Scaling.AffixList) if ((mask & af) != 0) { rc = Col.Hex(Scaling.AffixColors[af]); break; }
                    glowRingBatch.Add(Matrix4x4.TRS(new Vector3(x, gy + 0.03f, z), Quaternion.Euler(0, time * 60, 0), Vector3.one * ((float)e.Radius[i] * 1.6f + Mathf.Sin(time * 4 + i) * 0.1f)), rc);
                    if (e.Shield[i] > 0) orbBatch.Add(Matrix4x4.TRS(new Vector3(x, y + (float)e.Radius[i], z), Quaternion.identity, Vector3.one * (float)e.Radius[i] * 1.5f), Col.Hex(0x4fc3f7, 0.25f) * 0.3f);
                }
            }
        }

        void DrawProjectiles(float alpha)
        {
            var pr = w.Proj;
            for (int i = 0; i < pr.S.Count; i++)
            {
                if (pr.S.Alive[i] == 0) continue;
                var pos = new Vector3(L(pr.Px[i], pr.X[i], alpha), L(pr.Py[i], pr.Y[i], alpha), L(pr.Pz[i], pr.Z[i], alpha));
                float r = (float)pr.Radius[i];
                var c = Col.Hex(pr.Color[i]);
                if (pr.Owner[i] == 1)
                    hostileBatch.Add(Matrix4x4.TRS(pos, Quaternion.identity, Vector3.one * Mathf.Max(0.3f, r)), c * 1.2f);
                else if (pr.Visual[i] == 1)
                    discBatch.Add(Matrix4x4.TRS(pos, Quaternion.Euler(0, time * 900, 0), Vector3.one * Mathf.Max(0.4f, r * 1.3f)), c);
                else
                {
                    orbBatch.Add(Matrix4x4.TRS(pos, Quaternion.identity, Vector3.one * Mathf.Max(0.15f, r)), c);
                    // rastro curto
                    var dir = new Vector3((float)pr.Vx[i], 0, (float)pr.Vz[i]);
                    if (dir.sqrMagnitude > 0.01f)
                        beamBatch.Add(Matrix4x4.TRS(pos, Quaternion.LookRotation(-dir.normalized), new Vector3(r * 0.9f, r * 0.9f, Mathf.Min(2.5f, dir.magnitude * 0.06f))), c * 0.45f);
                }
            }
        }

        void DrawPickups(float alpha)
        {
            var g = w.Pickups;
            for (int i = 0; i < g.S.Count; i++)
            {
                if (g.S.Alive[i] == 0) continue;
                var pos = new Vector3(L(g.Px[i], g.X[i], alpha), L(g.Py[i], g.Y[i], alpha), L(g.Pz[i], g.Z[i], alpha));
                pos.y += Mathf.Sin(time * 3 + i) * 0.12f;
                var rot = Quaternion.Euler(0, time * 120 + i * 17, 0);
                switch (g.Type[i])
                {
                    case PU_XP:
                    {
                        double v = g.Value[i];
                        var c = v < 5 ? Col.Hex(0x4fc3f7) : v < 25 ? Col.Hex(0x76ff03) : v < 100 ? Col.Hex(0xff1744) : Col.Hex(0xffd54f);
                        float s = v < 5 ? 0.8f : v < 25 ? 1.05f : 1.35f;
                        gemBatch.Add(Matrix4x4.TRS(pos, rot, Vector3.one * s), c);
                        break;
                    }
                    case PU_GOLD: coinBatch.Add(Matrix4x4.TRS(pos, rot, Vector3.one), Color.white); break;
                    case PU_HEART: heartBatch.Add(Matrix4x4.TRS(pos, rot, Vector3.one), Color.white); break;
                    default: magnetBatch.Add(Matrix4x4.TRS(pos, rot, Vector3.one), Color.white); break;
                }
            }
        }

        void DrawAreas()
        {
            var a = w.Areas;
            for (int i = 0; i < a.S.Count; i++)
            {
                if (a.S.Alive[i] == 0) continue;
                var pos = new Vector3((float)a.X[i], (float)a.Y[i] + 0.12f, (float)a.Z[i]);
                float r = (float)a.R[i];
                var c = Col.Hex(a.Color[i]);
                int kind = a.Kind[i];
                if (a.Delay[i] > 0 && (kind == AR_STRIKE || kind == AR_TELEGRAPH || kind == AR_MINE))
                {
                    if (kind == AR_MINE)
                    {
                        mineBatch.Add(Matrix4x4.TRS(pos, Quaternion.identity, Vector3.one), c * 0.6f);
                        continue;
                    }
                    // telegrafia: anel no tamanho final e preenchimento que cresce até o golpe
                    float k = 1 - (float)(a.Delay[i] / Mathf.Max(0.001f, (float)a.MaxDelay[i]));
                    ringBatch.Add(Matrix4x4.TRS(pos, Quaternion.identity, Vector3.one * r), c);
                    fillBatch.Add(Matrix4x4.TRS(pos, Quaternion.identity, Vector3.one * r * k), new Color(c.r, c.g, c.b, 0.35f));
                    continue;
                }
                float life = (float)(a.Life[i] / Mathf.Max(0.001f, (float)a.MaxLife[i]));
                switch (kind)
                {
                    case AR_POOL:
                        poolBatch.Add(Matrix4x4.TRS(pos, Quaternion.Euler(0, time * 20, 0), Vector3.one * r), c * (0.45f + 0.25f * Mathf.Sin(time * 4 + i)) * Mathf.Clamp01(life * 3));
                        break;
                    case AR_MINE:
                        mineBatch.Add(Matrix4x4.TRS(pos + Vector3.up * 0.25f, Quaternion.Euler(0, time * 90, 0), Vector3.one * (1 + Mathf.Sin(time * 8 + i) * 0.15f)), c);
                        ringBatch.Add(Matrix4x4.TRS(pos, Quaternion.identity, Vector3.one * 1.6f), c * 0.35f);
                        break;
                    case AR_BLAST:
                        ringBatch.Add(Matrix4x4.TRS(pos, Quaternion.identity, Vector3.one * r * (1.15f - 0.4f * life)), c * life);
                        fillBatch.Add(Matrix4x4.TRS(pos, Quaternion.identity, Vector3.one * r * (1.1f - 0.4f * life)), new Color(c.r, c.g, c.b, 0.3f * life));
                        break;
                }
            }
        }

        void DrawWeapons(float px, float py, float pz)
        {
            const float TAU = Mathf.PI * 2;
            foreach (var inst in w.Player.Weapons)
            {
                var st = inst.St;
                var c = Col.Hex(inst.Def.Color);
                int n = Mathf.Max(1, (int)st.Amount);
                switch (inst.Def.Kind)
                {
                    case "orbit":
                    {
                        float R = (float)Weapons.OrbitRadius(st), br = 0.8f * (float)st.Area;
                        for (int b = 0; b < n; b++)
                        {
                            float a = (float)inst.Angle + b * TAU / n;
                            var pos = new Vector3(px + Mathf.Sin(a) * R, py + 1.1f, pz + Mathf.Cos(a) * R);
                            orbBatch.Add(Matrix4x4.TRS(pos, Quaternion.identity, Vector3.one * br * 0.6f), c);
                        }
                        break;
                    }
                    case "aura":
                    {
                        float R = (float)Weapons.AuraRadius(st);
                        var pos = new Vector3(px, (float)w.Terrain.Height(px, pz) + 0.15f, pz);
                        auraBatch.Add(Matrix4x4.TRS(pos, Quaternion.Euler(0, time * 30, 0), Vector3.one * R), c * 0.25f);
                        ringBatch.Add(Matrix4x4.TRS(pos, Quaternion.identity, Vector3.one * R), c * (0.5f + 0.2f * Mathf.Sin(time * 6)));
                        break;
                    }
                    case "laser":
                    {
                        if (inst.Active <= 0) break;
                        float len = (float)Weapons.LaserLength(st), width = 0.55f * Mathf.Sqrt((float)st.Area);
                        for (int b = 0; b < n; b++)
                        {
                            float a = (float)inst.Angle + b * TAU / n;
                            beamBatch.Add(Matrix4x4.TRS(new Vector3(px, py + 1.1f, pz), Quaternion.Euler(0, a * Mathf.Rad2Deg, 0), new Vector3(width, width * 0.6f, len)), c);
                        }
                        break;
                    }
                }
            }
        }

        /// <summary>Projeta um ponto do mundo para a tela (pixels; origem embaixo à esquerda). false = atrás da câmera.</summary>
        public bool Project(Vector3 p, out Vector2 screen)
        {
            var v = Cam.WorldToScreenPoint(p);
            screen = new Vector2(v.x, v.y);
            return v.z > 0;
        }

        public int ParticleCount => Fx.ParticleCount;
    }
}
