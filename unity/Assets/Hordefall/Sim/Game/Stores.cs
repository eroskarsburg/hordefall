// Port de src/game/stores.ts — armazenamento SoA (struct of arrays) das entidades.
using Hordefall.Sim.Core;

namespace Hordefall.Sim.Game
{
    public static class Caps
    {
        public const int ENEMY_CAP = 1400, PROJ_CAP = 2400, PICKUP_CAP = 1600, AREA_CAP = 400;
        /// <summary>Slots de cooldown de acerto por inimigo (um por arma equipada).</summary>
        public const int HIT_SLOTS = 8;

        public const int PK_STRAIGHT = 0, PK_HOMING = 1, PK_BOOMERANG = 2;
        public const int PU_XP = 0, PU_GOLD = 1, PU_HEART = 2, PU_MAGNET = 3;
        public const int AR_POOL = 0, AR_STRIKE = 1, AR_MINE = 2, AR_TELEGRAPH = 3, AR_BLAST = 4;
        /// <summary>Origem das áreas que ferem o jogador.</summary>
        public const int AS_BOSS = 0, AS_METEOR = 1, AS_HANDS = 2;
        public static readonly string[] AreaSourceNames = { "golpe de vilão", "brasa infernal", "Mãos da Cova" };
    }

    public sealed class EnemyStore
    {
        const int N = Caps.ENEMY_CAP;
        public readonly Slots S = new Slots(N);
        public readonly I16 Type = new I16(N);
        public readonly F32 X = new F32(N), Y = new F32(N), Z = new F32(N), Px = new F32(N), Py = new F32(N), Pz = new F32(N);
        public readonly F32 Kbx = new F32(N), Kbz = new F32(N);
        public readonly F32 Dvx = new F32(N), Dvz = new F32(N), DashT = new F32(N);
        public readonly F32 Hp = new F32(N), MaxHp = new F32(N), Dmg = new F32(N), Speed = new F32(N), Radius = new F32(N), Scale = new F32(N), Flash = new F32(N);
        public readonly F32 BurnT = new F32(N), BurnDps = new F32(N), BurnTick = new F32(N);
        public readonly I8 BurnSlot = new I8(N);
        public readonly F32 SlowT = new F32(N), SlowAmt = new F32(N);
        public readonly F32 AtkT = new F32(N), StateT = new F32(N);
        public readonly U8 State = new U8(N);
        public readonly F32 Facing = new F32(N), Phase = new F32(N);
        public readonly U8 Elite = new U8(N);
        public readonly F32 Hit0 = new F32(N), Armor = new F32(N);
        public readonly U8 Affix = new U8(N);
        public readonly F32 Shield = new F32(N), ShieldMax = new F32(N), ShieldT = new F32(N), ImmuneT = new F32(N), AffixT = new F32(N), WardT = new F32(N), SummonT = new F32(N), BuffT = new F32(N);
        public readonly F32 HitCd = new F32(N * Caps.HIT_SLOTS);
    }

    public sealed class ProjStore
    {
        const int N = Caps.PROJ_CAP;
        public readonly Slots S = new Slots(N);
        public readonly F32 X = new F32(N), Y = new F32(N), Z = new F32(N), Px = new F32(N), Py = new F32(N), Pz = new F32(N);
        public readonly F32 Vx = new F32(N), Vz = new F32(N), Speed = new F32(N), Dmg = new F32(N), Crit = new F32(N), Kb = new F32(N), Life = new F32(N), T = new F32(N);
        /// <summary>Parâmetro extra por tipo (bumerangue: tempo de ida).</summary>
        public readonly F32 Aux = new F32(N);
        public readonly F32 Radius = new F32(N);
        public readonly I16 Pierce = new I16(N);
        /// <summary>0 = jogador, 1 = inimigo</summary>
        public readonly U8 Owner = new U8(N);
        public readonly U8 Kind = new U8(N);
        public readonly I8 Slot = new I8(N);
        public readonly int[] Target = new int[N], Last0 = new int[N], Last1 = new int[N];
        public readonly int[] Color = new int[N];
        /// <summary>0 orbe, 1 disco</summary>
        public readonly U8 Visual = new U8(N);
        /// <summary>Arte (VFX.*); 0 = derivada da arma do slot.</summary>
        public readonly U8 Art = new U8(N);
    }

    public sealed class PickupStore
    {
        const int N = Caps.PICKUP_CAP;
        public readonly Slots S = new Slots(N);
        public readonly F32 X = new F32(N), Y = new F32(N), Z = new F32(N), Px = new F32(N), Py = new F32(N), Pz = new F32(N);
        public readonly F32 Value = new F32(N);
        public readonly U8 Type = new U8(N), Attract = new U8(N);
        public readonly F32 Vel = new F32(N), Age = new F32(N);
    }

    public sealed class AreaStore
    {
        const int N = Caps.AREA_CAP;
        public readonly Slots S = new Slots(N);
        public readonly F32 X = new F32(N), Z = new F32(N), Y = new F32(N), R = new F32(N);
        public readonly F32 Life = new F32(N), MaxLife = new F32(N), Delay = new F32(N), MaxDelay = new F32(N);
        public readonly F32 Dmg = new F32(N), Crit = new F32(N), Kb = new F32(N), TickT = new F32(N), Slow = new F32(N), Burn = new F32(N);
        public readonly U8 Kind = new U8(N);
        public readonly I8 Slot = new I8(N);
        public readonly int[] Color = new int[N];
        /// <summary>Telegrafia que também fere inimigos (meteoros).</summary>
        public readonly U8 HurtsEnemies = new U8(N);
        /// <summary>Origem (AS_*).</summary>
        public readonly U8 Src = new U8(N);
        public readonly U8 Art = new U8(N);
    }
}
