// Tradução de src/core/slots.ts.
using System;

namespace Hordefall.Sim.Core
{
    /// <summary>Alocador de slots para stores SoA (object pool sem alocação no loop).</summary>
    public sealed class Slots
    {
        public readonly int Cap;
        public readonly byte[] Alive;
        readonly int[] free;
        int freeTop;

        /// <summary>Maior índice já usado + 1 — limite de iteração.</summary>
        public int Count;
        public int AliveCount;

        public Slots(int cap)
        {
            Cap = cap;
            Alive = new byte[cap];
            free = new int[cap];
        }

        public int Alloc()
        {
            int i;
            if (freeTop > 0) i = free[--freeTop];
            else if (Count < Cap) i = Count++;
            else return -1;
            Alive[i] = 1;
            AliveCount++;
            return i;
        }

        public void Release(int i)
        {
            if (Alive[i] == 0) return;
            Alive[i] = 0;
            AliveCount--;
            free[freeTop++] = i;
        }

        public void Clear()
        {
            Array.Clear(Alive, 0, Alive.Length);
            freeTop = 0;
            Count = 0;
            AliveCount = 0;
        }
    }
}
