// Equivalentes dos TypedArrays do JS com a mesma semântica de leitura/escrita:
// F32 lê como double e arredonda para float a cada escrita (Float32Array), então toda a aritmética
// acontece em double, como no JS. U8/I8/I16 truncam na escrita como Uint8Array/Int8Array/Int16Array.
// A camada de visual (Unity) lê o array cru (.A) sem cópia.
namespace Hordefall.Sim.Core
{
    public sealed class F32
    {
        public readonly float[] A;
        public F32(int n) { A = new float[n]; }
        public int Length => A.Length;
        public double this[int i]
        {
            get => A[i];
            set => A[i] = (float)value;
        }
        public void Fill(double v) { float f = (float)v; for (int i = 0; i < A.Length; i++) A[i] = f; }
    }

    public sealed class U8
    {
        public readonly byte[] A;
        public U8(int n) { A = new byte[n]; }
        public int Length => A.Length;
        public int this[int i]
        {
            get => A[i];
            set => A[i] = unchecked((byte)value);
        }
        public void Fill(int v) { byte b = unchecked((byte)v); for (int i = 0; i < A.Length; i++) A[i] = b; }
    }

    public sealed class I8
    {
        public readonly sbyte[] A;
        public I8(int n) { A = new sbyte[n]; }
        public int Length => A.Length;
        public int this[int i]
        {
            get => A[i];
            set => A[i] = unchecked((sbyte)value);
        }
    }

    public sealed class I16
    {
        public readonly short[] A;
        public I16(int n) { A = new short[n]; }
        public int Length => A.Length;
        public int this[int i]
        {
            get => A[i];
            set => A[i] = unchecked((short)value);
        }
    }

    /// <summary>Conversão ToInt32 do JS (usada em `x | 0` e escrita em Int32Array).</summary>
    public static class JsInt
    {
        public static int ToInt32(double x)
        {
            if (double.IsNaN(x) || double.IsInfinity(x)) return 0;
            double t = x < 0 ? System.Math.Ceiling(x) : System.Math.Floor(x);
            if (t >= -2147483648.0 && t <= 2147483647.0) return (int)t;
            double m = t % 4294967296.0;
            if (m < 0) m += 4294967296.0;
            return unchecked((int)(uint)m);
        }
    }
}
