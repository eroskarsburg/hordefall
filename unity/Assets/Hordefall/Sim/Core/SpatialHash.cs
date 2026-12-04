// Tradução de src/core/spatial.ts.
using System;

namespace Hordefall.Sim.Core
{
    /// <summary>
    /// Grade de hash espacial reconstruída a cada tick (counting sort, sem alocação).
    /// Consultas devolvem candidatos; o chamador faz o teste fino de distância.
    /// </summary>
    public sealed class SpatialHash
    {
        public readonly double CellSize, MinX, MinZ;
        public readonly int Cols, Rows;
        readonly int[] cellStart, cursor, items, cellOf;
        readonly double inv;

        public SpatialHash(double cellSize, double minX, double minZ, double width, double depth, int capacity)
        {
            CellSize = cellSize;
            MinX = minX;
            MinZ = minZ;
            Cols = (int)Math.Ceiling(width / cellSize);
            Rows = (int)Math.Ceiling(depth / cellSize);
            int cells = Cols * Rows;
            cellStart = new int[cells + 1];
            cursor = new int[cells + 1];
            items = new int[capacity];
            cellOf = new int[capacity];
            inv = 1 / cellSize;
        }

        int CellIndex(double x, double z)
        {
            int cx = (int)Math.Floor((x - MinX) * inv);
            int cz = (int)Math.Floor((z - MinZ) * inv);
            if (cx < 0) cx = 0;
            else if (cx >= Cols) cx = Cols - 1;
            if (cz < 0) cz = 0;
            else if (cz >= Rows) cz = Rows - 1;
            return cz * Cols + cx;
        }

        public void Build(int count, float[] xs, float[] zs, byte[] alive)
        {
            Array.Clear(cellStart, 0, cellStart.Length);
            for (int i = 0; i < count; i++)
            {
                if (alive[i] == 0)
                {
                    cellOf[i] = -1;
                    continue;
                }
                int c = CellIndex(xs[i], zs[i]);
                cellOf[i] = c;
                cellStart[c + 1]++;
            }
            for (int c = 1; c < cellStart.Length; c++) cellStart[c] += cellStart[c - 1];
            Array.Copy(cellStart, cursor, cellStart.Length);
            for (int i = 0; i < count; i++)
            {
                int c = cellOf[i];
                if (c < 0) continue;
                items[cursor[c]++] = i;
            }
        }

        /// <summary>Preenche <paramref name="output"/> com índices nas células que tocam o círculo; retorna a quantidade.</summary>
        public int Query(double x, double z, double r, int[] output)
        {
            int x0 = Math.Max(0, (int)Math.Floor((x - r - MinX) * inv));
            int x1 = Math.Min(Cols - 1, (int)Math.Floor((x + r - MinX) * inv));
            int z0 = Math.Max(0, (int)Math.Floor((z - r - MinZ) * inv));
            int z1 = Math.Min(Rows - 1, (int)Math.Floor((z + r - MinZ) * inv));
            int n = 0;
            for (int cz = z0; cz <= z1; cz++)
            {
                for (int cx = x0; cx <= x1; cx++)
                {
                    int c = cz * Cols + cx;
                    int end = cellStart[c + 1];
                    for (int k = cellStart[c]; k < end; k++)
                    {
                        if (n >= output.Length) return n;
                        output[n++] = items[k];
                    }
                }
            }
            return n;
        }
    }
}
