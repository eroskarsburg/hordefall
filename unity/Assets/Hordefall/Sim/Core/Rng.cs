// Tradução de src/core/rng.ts. Mesma seed => mesma sequência que a versão TypeScript.
using System;
using System.Collections.Generic;

namespace Hordefall.Sim.Core
{
    /// <summary>RNG determinístico (mulberry32), bit a bit igual ao do jogo em TypeScript.</summary>
    public sealed class Rng
    {
        uint s;

        public Rng(double seed) { s = ToUint32(seed); }
        public Rng(uint seed) { s = seed; }

        /// <summary>Estado bruto (para salvar/restaurar a partida).</summary>
        public uint State
        {
            get => s;
            set => s = value;
        }

        public double Next()
        {
            uint t = s = unchecked(s + 0x6d2b79f5u);
            t = unchecked((t ^ (t >> 15)) * (t | 1u));
            t ^= unchecked(t + (t ^ (t >> 7)) * (t | 61u));
            return (t ^ (t >> 14)) / 4294967296.0;
        }

        public double Range(double a, double b) => a + (b - a) * Next();

        /// <summary>Inteiro em [a, b] (inclusivo).</summary>
        public int Int(int a, int b) => a + (int)Math.Floor(Next() * (b - a + 1));

        public bool Chance(double p) => Next() < p;

        public T Pick<T>(IReadOnlyList<T> arr) => arr[(int)Math.Floor(Next() * arr.Count)];

        /// <summary>Embaralha no lugar (Fisher-Yates), igual ao TS.</summary>
        public IList<T> Shuffle<T>(IList<T> arr)
        {
            for (int i = arr.Count - 1; i > 0; i--)
            {
                int j = (int)Math.Floor(Next() * (i + 1));
                T t = arr[i];
                arr[i] = arr[j];
                arr[j] = t;
            }
            return arr;
        }

        /// <summary>Equivalente a <c>x &gt;&gt;&gt; 0</c> do JavaScript para qualquer número.</summary>
        public static uint ToUint32(double x)
        {
            if (double.IsNaN(x) || double.IsInfinity(x)) return 0;
            double t = Math.Truncate(x);
            double m = t - 4294967296.0 * Math.Floor(t / 4294967296.0);
            return (uint)m;
        }
    }

    public static class RngUtil
    {
        /// <summary>Índice sorteado proporcional aos pesos; -1 se todos forem &lt;= 0. <paramref name="r"/> em [0,1).</summary>
        public static int WeightedIndex(IReadOnlyList<double> weights, double r)
        {
            double total = 0;
            foreach (double w in weights) if (w > 0) total += w;
            if (total <= 0) return -1;
            double acc = r * total;
            for (int i = 0; i < weights.Count; i++)
            {
                double w = weights[i];
                if (w <= 0) continue;
                acc -= w;
                if (acc < 0) return i;
            }
            for (int i = weights.Count - 1; i >= 0; i--) if (weights[i] > 0) return i;
            return -1;
        }

        /// <summary>FNV-1a sobre unidades UTF-16, igual a <c>hashString</c> do TS.</summary>
        public static uint HashString(string str)
        {
            uint h = 2166136261u;
            foreach (char c in str)
            {
                h ^= c;
                h = unchecked(h * 16777619u);
            }
            return h;
        }
    }
}
