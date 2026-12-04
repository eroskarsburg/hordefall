// Utilitários de desenho: cores do conteúdo (0xRRGGBB), materiais dos shaders do jogo, malhas
// procedurais (as primitivas de render/models.ts) e o desenho instanciado em lote.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Hordefall.View
{
    public static class Col
    {
        public static Color Hex(double rgb, float a = 1f)
        {
            int c = (int)rgb;
            return new Color(((c >> 16) & 255) / 255f, ((c >> 8) & 255) / 255f, (c & 255) / 255f, a);
        }

        /// <summary>"#rrggbb" (cores de raridade e categorias).</summary>
        public static Color Css(string s, float a = 1f)
        {
            if (!string.IsNullOrEmpty(s) && ColorUtility.TryParseHtmlString(s, out var c))
            {
                c.a = a;
                return c;
            }
            return new Color(1, 1, 1, a);
        }
    }

    public static class Mats
    {
        static Shader retro, glow;
        public static Shader Retro => retro != null ? retro : retro = Shader.Find("Hordefall/Retro");
        public static Shader GlowShader => glow != null ? glow : glow = Shader.Find("Hordefall/Glow");

        public static Material Lit(Color color, Texture tex = null, bool vertexColor = true, float emission = 0)
        {
            var m = new Material(Retro) { enableInstancing = true };
            m.SetColor("_BaseColor", color);
            if (tex != null) m.SetTexture("_BaseMap", tex);
            m.SetFloat("_UseVertexColor", vertexColor ? 1 : 0);
            m.SetFloat("_Emission", emission);
            return m;
        }

        /// <summary>Material sem luz: aditivo (brilho) ou transparente (alfa).</summary>
        public static Material Glow(Color color, bool additive = true, float soft = 0, Texture tex = null)
        {
            var m = new Material(GlowShader) { enableInstancing = true };
            m.SetColor("_BaseColor", color);
            if (tex != null) m.SetTexture("_BaseMap", tex);
            m.SetFloat("_SrcBlend", (float)(additive ? BlendMode.One : BlendMode.SrcAlpha));
            m.SetFloat("_DstBlend", (float)(additive ? BlendMode.One : BlendMode.OneMinusSrcAlpha));
            m.SetFloat("_Soft", soft);
            m.renderQueue = 3000;
            return m;
        }
    }

    /// <summary>Monta malhas por partes coloridas (como `merge` em render/models.ts).</summary>
    public sealed class MeshKit
    {
        readonly List<Vector3> v = new List<Vector3>();
        readonly List<Vector3> n = new List<Vector3>();
        readonly List<Color> c = new List<Color>();
        readonly List<Vector2> uv = new List<Vector2>();
        readonly List<int> t = new List<int>();

        public int VertexCount => v.Count;
        /// <summary>Centro da primitiva em construção: cada triângulo é virado para fora dele.</summary>
        Vector3? center;

        /// <summary>Triângulo com normal chapada (estilo low-poly), sempre de frente para fora.</summary>
        void Tri(Vector3 a, Vector3 b, Vector3 d, Color col, Vector2 ua, Vector2 ub, Vector2 ud)
        {
            var nn = Vector3.Cross(b - a, d - a).normalized;
            if (center.HasValue && Vector3.Dot(nn, (a + b + d) / 3 - center.Value) < 0)
            {
                var tmp = b; b = d; d = tmp;
                var tu = ub; ub = ud; ud = tu;
                nn = -nn;
            }
            int i = v.Count;
            v.Add(a); v.Add(b); v.Add(d);
            n.Add(nn); n.Add(nn); n.Add(nn);
            c.Add(col); c.Add(col); c.Add(col);
            uv.Add(ua); uv.Add(ub); uv.Add(ud);
            t.Add(i); t.Add(i + 1); t.Add(i + 2);
        }

        public MeshKit Box(Matrix4x4 m, Color col)
        {
            var p = new Vector3[8];
            for (int i = 0; i < 8; i++) p[i] = m.MultiplyPoint3x4(new Vector3((i & 1) == 0 ? -0.5f : 0.5f, (i & 2) == 0 ? -0.5f : 0.5f, (i & 4) == 0 ? -0.5f : 0.5f));
            int[][] faces = { new[] { 0, 2, 3, 1 }, new[] { 4, 5, 7, 6 }, new[] { 0, 1, 5, 4 }, new[] { 2, 6, 7, 3 }, new[] { 0, 4, 6, 2 }, new[] { 1, 3, 7, 5 } };
            center = m.MultiplyPoint3x4(Vector3.zero);
            foreach (var f in faces) Quad(p[f[0]], p[f[1]], p[f[2]], p[f[3]], col);
            center = null;
            return this;
        }

        public MeshKit Quad(Vector3 a, Vector3 b, Vector3 d, Vector3 e, Color col)
        {
            Tri(a, b, d, col, new Vector2(0, 0), new Vector2(1, 0), new Vector2(1, 1));
            Tri(a, d, e, col, new Vector2(0, 0), new Vector2(1, 1), new Vector2(0, 1));
            return this;
        }

        /// <summary>Cilindro/cone (rTop = 0 é cone), centrado na origem, eixo Y.</summary>
        public MeshKit Cylinder(Matrix4x4 m, float rTop, float rBottom, float h, int seg, Color col, bool caps = true)
        {
            center = m.MultiplyPoint3x4(new Vector3(0, rTop > 0 ? 0 : -h / 4, 0));
            for (int k = 0; k < seg; k++)
            {
                float a0 = k * Mathf.PI * 2 / seg, a1 = (k + 1) * Mathf.PI * 2 / seg;
                Vector3 b0 = new Vector3(Mathf.Sin(a0) * rBottom, -h / 2, Mathf.Cos(a0) * rBottom);
                Vector3 b1 = new Vector3(Mathf.Sin(a1) * rBottom, -h / 2, Mathf.Cos(a1) * rBottom);
                Vector3 t0 = new Vector3(Mathf.Sin(a0) * rTop, h / 2, Mathf.Cos(a0) * rTop);
                Vector3 t1 = new Vector3(Mathf.Sin(a1) * rTop, h / 2, Mathf.Cos(a1) * rTop);
                b0 = m.MultiplyPoint3x4(b0); b1 = m.MultiplyPoint3x4(b1); t0 = m.MultiplyPoint3x4(t0); t1 = m.MultiplyPoint3x4(t1);
                if (rTop > 0) Quad(b0, b1, t1, t0, col);
                else Tri(b0, b1, t0, col, Vector2.zero, Vector2.right, Vector2.up);
                if (caps)
                {
                    var cb = m.MultiplyPoint3x4(new Vector3(0, -h / 2, 0));
                    Tri(cb, b1, b0, col, Vector2.zero, Vector2.right, Vector2.up);
                    if (rTop > 0)
                    {
                        var ct = m.MultiplyPoint3x4(new Vector3(0, h / 2, 0));
                        Tri(ct, t0, t1, col, Vector2.zero, Vector2.right, Vector2.up);
                    }
                }
            }
            center = null;
            return this;
        }

        /// <summary>Icosaedro (detalhe 0) ou subdividido uma vez (detalhe 1).</summary>
        public MeshKit Ico(Matrix4x4 m, float r, Color col, int detail = 0)
        {
            float g = (1 + Mathf.Sqrt(5)) / 2;
            var p = new List<Vector3>
            {
                new Vector3(-1, g, 0), new Vector3(1, g, 0), new Vector3(-1, -g, 0), new Vector3(1, -g, 0),
                new Vector3(0, -1, g), new Vector3(0, 1, g), new Vector3(0, -1, -g), new Vector3(0, 1, -g),
                new Vector3(g, 0, -1), new Vector3(g, 0, 1), new Vector3(-g, 0, -1), new Vector3(-g, 0, 1),
            };
            int[] f =
            {
                0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
                3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
            };
            var tris = new List<Vector3[]>();
            for (int i = 0; i < f.Length; i += 3) tris.Add(new[] { p[f[i]].normalized, p[f[i + 1]].normalized, p[f[i + 2]].normalized });
            for (int d = 0; d < detail; d++)
            {
                var next = new List<Vector3[]>();
                foreach (var tr in tris)
                {
                    var ab = ((tr[0] + tr[1]) / 2).normalized;
                    var bc = ((tr[1] + tr[2]) / 2).normalized;
                    var ca = ((tr[2] + tr[0]) / 2).normalized;
                    next.Add(new[] { tr[0], ab, ca });
                    next.Add(new[] { ab, tr[1], bc });
                    next.Add(new[] { ca, bc, tr[2] });
                    next.Add(new[] { ab, bc, ca });
                }
                tris = next;
            }
            center = m.MultiplyPoint3x4(Vector3.zero);
            foreach (var tr in tris) Tri(m.MultiplyPoint3x4(tr[0] * r), m.MultiplyPoint3x4(tr[2] * r), m.MultiplyPoint3x4(tr[1] * r), col, Vector2.zero, Vector2.up, Vector2.right);
            center = null;
            return this;
        }

        /// <summary>Octaedro (gema).</summary>
        public MeshKit Octa(Matrix4x4 m, float r, Color col)
        {
            Vector3[] p = { Vector3.up, Vector3.down, Vector3.right, Vector3.left, Vector3.forward, Vector3.back };
            int[] f = { 0, 4, 2, 0, 2, 5, 0, 5, 3, 0, 3, 4, 1, 2, 4, 1, 5, 2, 1, 3, 5, 1, 4, 3 };
            center = m.MultiplyPoint3x4(Vector3.zero);
            for (int i = 0; i < f.Length; i += 3)
                Tri(m.MultiplyPoint3x4(p[f[i]] * r), m.MultiplyPoint3x4(p[f[i + 1]] * r), m.MultiplyPoint3x4(p[f[i + 2]] * r), col, Vector2.zero, Vector2.up, Vector2.right);
            center = null;
            return this;
        }

        /// <summary>Disco deitado no plano XZ (UV radial 0..1 para o _Soft do shader de brilho).</summary>
        public MeshKit Disc(float r, int seg, Color col, float y = 0)
        {
            center = new Vector3(0, y - 1, 0);
            for (int k = 0; k < seg; k++)
            {
                float a0 = k * Mathf.PI * 2 / seg, a1 = (k + 1) * Mathf.PI * 2 / seg;
                var c0 = new Vector3(0, y, 0);
                var p0 = new Vector3(Mathf.Sin(a0) * r, y, Mathf.Cos(a0) * r);
                var p1 = new Vector3(Mathf.Sin(a1) * r, y, Mathf.Cos(a1) * r);
                Tri(c0, p0, p1, col, new Vector2(0.5f, 0.5f), new Vector2(0.5f + Mathf.Sin(a0) / 2, 0.5f + Mathf.Cos(a0) / 2), new Vector2(0.5f + Mathf.Sin(a1) / 2, 0.5f + Mathf.Cos(a1) / 2));
            }
            center = null;
            return this;
        }

        /// <summary>Anel deitado no plano XZ.</summary>
        public MeshKit Ring(float r0, float r1, int seg, Color col, float y = 0)
        {
            center = new Vector3(0, y - 1, 0);
            for (int k = 0; k < seg; k++)
            {
                float a0 = k * Mathf.PI * 2 / seg, a1 = (k + 1) * Mathf.PI * 2 / seg;
                var i0 = new Vector3(Mathf.Sin(a0) * r0, y, Mathf.Cos(a0) * r0);
                var i1 = new Vector3(Mathf.Sin(a1) * r0, y, Mathf.Cos(a1) * r0);
                var o0 = new Vector3(Mathf.Sin(a0) * r1, y, Mathf.Cos(a0) * r1);
                var o1 = new Vector3(Mathf.Sin(a1) * r1, y, Mathf.Cos(a1) * r1);
                Quad(i0, o0, o1, i1, col);
            }
            center = null;
            return this;
        }

        public Mesh Build(string name = "kit")
        {
            var mesh = new Mesh { name = name };
            if (v.Count > 65000) mesh.indexFormat = IndexFormat.UInt32;
            mesh.SetVertices(v);
            mesh.SetNormals(n);
            mesh.SetColors(c);
            mesh.SetUVs(0, uv);
            mesh.SetTriangles(t, 0);
            mesh.RecalculateBounds();
            return mesh;
        }

        public static Matrix4x4 T(float x, float y, float z, float sx = 1, float sy = 1, float sz = 1, float rx = 0, float ry = 0, float rz = 0) =>
            Matrix4x4.TRS(new Vector3(x, y, z), Quaternion.Euler(rx * Mathf.Rad2Deg, ry * Mathf.Rad2Deg, rz * Mathf.Rad2Deg), new Vector3(sx, sy, sz));
    }

    /// <summary>Desenho instanciado em lotes (WebGL 2 aceita ~120 instâncias por chamada com matriz + cor).</summary>
    public sealed class Batch
    {
        public const int Max = 120;
        public readonly Mesh Mesh;
        public readonly Material Mat;
        public readonly int SubMesh;
        public ShadowCastingMode Shadows = ShadowCastingMode.Off;
        readonly Matrix4x4[] m = new Matrix4x4[Max];
        readonly Vector4[] col = new Vector4[Max];
        readonly float[] flash = new float[Max];
        readonly MaterialPropertyBlock mpb = new MaterialPropertyBlock();
        int n;
        bool hasFlash;

        public Batch(Mesh mesh, Material mat, int subMesh = 0, bool flashProp = false)
        {
            Mesh = mesh;
            Mat = mat;
            SubMesh = subMesh;
            hasFlash = flashProp;
            for (int i = 0; i < Max; i++) col[i] = Vector4.one;
        }

        public void Add(in Matrix4x4 matrix, Color c, float f = 0)
        {
            if (n == Max) Flush();
            m[n] = matrix;
            col[n] = c;
            flash[n] = f;
            n++;
        }

        public void Flush()
        {
            if (n == 0 || Mesh == null || Mat == null) return;
            mpb.SetVectorArray("_InstColor", col);
            if (hasFlash) mpb.SetFloatArray("_InstFlash", flash);
            var rp = new RenderParams(Mat) { matProps = mpb, shadowCastingMode = Shadows, receiveShadows = false };
            Graphics.RenderMeshInstanced(rp, Mesh, SubMesh, m, n);
            n = 0;
        }
    }
}
