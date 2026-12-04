// Efeitos transitórios: partículas, raios, ondas de choque, leques (cone), magias e impactos.
// Equivalente a renderer.particles / lightning / shockwave / cone / spell / areaFired da versão web.
using System.Collections.Generic;
using Hordefall.Sim.Game;
using UnityEngine;

namespace Hordefall.View
{
    public sealed class FxView
    {
        struct Transient
        {
            public int Kind; // 0 anel que cresce, 1 leque, 2 disco que pisca
            public Vector3 Pos;
            public float Angle, R, T, Life;
            public Color Color;
        }

        readonly ParticleSystem ps;
        readonly List<LineRenderer> bolts = new List<LineRenderer>();
        readonly List<float> boltLife = new List<float>();
        readonly List<Transient> live = new List<Transient>();
        readonly Batch ringBatch, fanBatch, discBatch;
        readonly Material boltMat;
        public float ParticleScale = 1;
        public bool ReduceFlashes;

        public FxView(Transform parent)
        {
            var go = new GameObject("Particles");
            go.transform.SetParent(parent, false);
            ps = go.AddComponent<ParticleSystem>();
            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = ps.main;
            main.loop = true; // sem emissão automática: o sistema só fica "tocando" para simular o que Emit() cria
            main.playOnAwake = false;
            main.maxParticles = 4000;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.gravityModifier = 0.6f;
            main.startLifetime = 0.6f;
            var em = ps.emission;
            em.enabled = false;
            var shape = ps.shape;
            shape.enabled = false;
            var col = ps.colorOverLifetime;
            col.enabled = true;
            var g = new Gradient();
            g.SetKeys(new[] { new GradientColorKey(Color.white, 0), new GradientColorKey(Color.white, 1) },
                new[] { new GradientAlphaKey(1, 0), new GradientAlphaKey(1, 0.6f), new GradientAlphaKey(0, 1) });
            col.color = g;
            var size = ps.sizeOverLifetime;
            size.enabled = true;
            size.size = new ParticleSystem.MinMaxCurve(1, AnimationCurve.Linear(0, 1, 1, 0.2f));
            var r = go.GetComponent<ParticleSystemRenderer>();
            r.sharedMaterial = Mats.Glow(Color.white, true, 0.9f, SoftDot());
            r.renderMode = ParticleSystemRenderMode.Billboard;
            ps.Play();

            boltMat = Mats.Glow(Color.white, true);
            var ring = new MeshKit().Ring(0.86f, 1f, 48, Color.white).Build("fx_ring");
            var disc = new MeshKit().Disc(1f, 40, Color.white).Build("fx_disc");
            ringBatch = new Batch(ring, Mats.Glow(Color.white, true));
            discBatch = new Batch(disc, Mats.Glow(Color.white, true, 0.6f));
            fanBatch = new Batch(Fan((float)Weapons.CONE_HALF), Mats.Glow(Color.white, true, 0.5f));
        }

        static Mesh Fan(float half)
        {
            var kit = new MeshKit();
            int seg = 12;
            for (int k = 0; k < seg; k++)
            {
                float a0 = -half + 2 * half * k / seg, a1 = -half + 2 * half * (k + 1) / seg;
                kit.Quad(new Vector3(0, 0, 0), new Vector3(Mathf.Sin(a0), 0, Mathf.Cos(a0)), new Vector3(Mathf.Sin(a1), 0, Mathf.Cos(a1)), new Vector3(0, 0, 0), Color.white);
            }
            return kit.Build("fx_fan");
        }

        /// <summary>Textura de ponto com borda suave (partículas e brilhos).</summary>
        public static Texture2D SoftDot()
        {
            const int S = 32;
            var t = new Texture2D(S, S, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear };
            var px = new Color[S * S];
            for (int y = 0; y < S; y++)
                for (int x = 0; x < S; x++)
                {
                    float d = Vector2.Distance(new Vector2(x + 0.5f, y + 0.5f), new Vector2(S / 2f, S / 2f)) / (S / 2f);
                    float a = Mathf.Clamp01(1 - d);
                    px[y * S + x] = new Color(1, 1, 1, a * a);
                }
            t.SetPixels(px);
            t.Apply();
            return t;
        }

        public void Burst(Vector3 p, Color c, int count, float speed)
        {
            int n = Mathf.Max(1, Mathf.RoundToInt(count * ParticleScale));
            var ep = new ParticleSystem.EmitParams();
            for (int i = 0; i < n; i++)
            {
                var dir = Random.onUnitSphere;
                dir.y = Mathf.Abs(dir.y) * 0.8f + 0.2f;
                ep.position = p;
                ep.velocity = dir * speed * Random.Range(0.4f, 1f);
                ep.startColor = c;
                ep.startSize = Random.Range(0.12f, 0.32f);
                ep.startLifetime = Random.Range(0.35f, 0.8f);
                ps.Emit(ep, 1);
            }
        }

        public void Lightning(Vector3 a, Vector3 b, Color c)
        {
            LineRenderer lr = null;
            for (int i = 0; i < bolts.Count; i++)
                if (boltLife[i] <= 0) { lr = bolts[i]; boltLife[i] = 0.14f; break; }
            if (lr == null)
            {
                if (bolts.Count >= 48) return;
                var go = new GameObject("bolt");
                go.transform.SetParent(ps.transform.parent, false);
                lr = go.AddComponent<LineRenderer>();
                lr.sharedMaterial = boltMat;
                lr.widthMultiplier = 0.12f;
                lr.positionCount = 8;
                lr.useWorldSpace = true;
                bolts.Add(lr);
                boltLife.Add(0.14f);
            }
            lr.enabled = true;
            for (int k = 0; k < 8; k++)
            {
                float t = k / 7f;
                var p = Vector3.Lerp(a, b, t);
                if (k > 0 && k < 7) p += Random.insideUnitSphere * 0.45f;
                lr.SetPosition(k, p);
            }
            lr.startColor = c;
            lr.endColor = Color.white;
        }

        public void Shockwave(Vector3 p, Color c, float r = 9, float life = 0.55f) => live.Add(new Transient { Kind = 0, Pos = p, R = r, Life = life, Color = c });
        public void Cone(Vector3 p, float angle, float range, Color c) => live.Add(new Transient { Kind = 1, Pos = p, Angle = angle, R = range, Life = 0.18f, Color = c });
        public void Flash(Vector3 p, float r, Color c, float life = 0.3f) => live.Add(new Transient { Kind = 2, Pos = p, R = r, Life = life, Color = c });

        /// <summary>Efeito de habilidade: anel + clarão + partículas na cor da magia.</summary>
        public void Spell(string id, Vector3 p, float r, Color c)
        {
            Shockwave(p + Vector3.up * 0.15f, c, Mathf.Max(2, r), 0.6f);
            Flash(p + Vector3.up * 0.1f, Mathf.Max(1.5f, r * 0.8f), c * 0.8f, 0.35f);
            Burst(p + Vector3.up, c, id == "silver_dagger" ? 6 : 36, id == "silver_dagger" ? 4 : 10);
        }

        public void AreaFired(int kind, Vector3 p, float r, Color c)
        {
            Flash(p + Vector3.up * 0.12f, r, c, 0.28f);
            Shockwave(p + Vector3.up * 0.2f, c, r * 1.2f, 0.4f);
            Burst(p + Vector3.up * 0.4f, c, kind == Caps.AR_STRIKE ? 10 : 18, 8);
        }

        public void Update(float dt)
        {
            for (int i = 0; i < bolts.Count; i++)
            {
                if (boltLife[i] <= 0) continue;
                boltLife[i] -= dt;
                var lr = bolts[i];
                float a = Mathf.Clamp01(boltLife[i] / 0.14f);
                var c = lr.startColor;
                c.a = a;
                lr.startColor = c;
                if (boltLife[i] <= 0) lr.enabled = false;
            }
            for (int i = live.Count - 1; i >= 0; i--)
            {
                var t = live[i];
                t.T += dt;
                if (t.T >= t.Life)
                {
                    live.RemoveAt(i);
                    continue;
                }
                live[i] = t;
                float k = t.T / t.Life;
                var c = t.Color;
                c.a = 1 - k;
                if (ReduceFlashes) c *= 0.5f;
                switch (t.Kind)
                {
                    case 0:
                        ringBatch.Add(Matrix4x4.TRS(t.Pos, Quaternion.identity, Vector3.one * Mathf.Max(0.1f, t.R * (0.15f + 0.85f * Mathf.Sqrt(k)))), c * (1 - k));
                        break;
                    case 1:
                        fanBatch.Add(Matrix4x4.TRS(t.Pos, Quaternion.Euler(0, t.Angle * Mathf.Rad2Deg, 0), new Vector3(t.R, 1, t.R)), c * (1 - k));
                        break;
                    default:
                        discBatch.Add(Matrix4x4.TRS(t.Pos, Quaternion.identity, Vector3.one * t.R), c * (1 - k) * 0.8f);
                        break;
                }
            }
            ringBatch.Flush();
            fanBatch.Flush();
            discBatch.Flush();
        }

        public int ParticleCount => ps.particleCount;

        public void Clear()
        {
            ps.Clear();
            live.Clear();
            for (int i = 0; i < bolts.Count; i++)
            {
                boltLife[i] = 0;
                bolts[i].enabled = false;
            }
        }
    }
}
