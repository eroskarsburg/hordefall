// Funções matemáticas idênticas às do JavaScript (V8 12.x, src/base/ieee754.cc — adaptado do fdlibm,
// e MathHypot de src/builtins/math.tq). O System.Math do .NET/IL2CPP chama a libm da plataforma, que
// difere da V8 no último bit em 3–35% dos casos; com estas funções a simulação C# reproduz a do
// TypeScript bit a bit (e fica igual em todas as plataformas, inclusive WebGL).
//
// Fora do alcance: Sin/Cos com |x| > ~8,2e5 usam a redução grande do fdlibm (__kernel_rem_pio2),
// que não foi portada; nesse caso cai no System.Math (nunca acontece no jogo: ângulos são pequenos).
//
// fdlibm: Copyright (C) 1993-2004 by Sun Microsystems, Inc. All rights reserved.
// Permission to use, copy, modify, and distribute this software is freely granted, provided that
// this notice is preserved.
using System;

namespace Hordefall.Sim.Core
{
    public static class JsMath
    {
        public const double PI = Math.PI;

        static int Hi(double d) => (int)(BitConverter.DoubleToInt64Bits(d) >> 32);
        static uint Lo(double d) => (uint)BitConverter.DoubleToInt64Bits(d);
        static double Make(int hi, uint lo) => BitConverter.Int64BitsToDouble(((long)hi << 32) | lo);
        static double WithHi(double d, int hi) => Make(hi, Lo(d));
        static double WithLo(double d, uint lo) => Make(Hi(d), lo);

        /// <summary>Math.round do JS (meio arredonda para +infinito).</summary>
        public static double Round(double x)
        {
            if (double.IsNaN(x) || double.IsInfinity(x)) return x;
            double r = Math.Floor(x);
            return x - r >= 0.5 ? r + 1 : r;
        }

        /// <summary>Math.sign do JS.</summary>
        public static double Sign(double x) => double.IsNaN(x) ? double.NaN : x > 0 ? 1 : x < 0 ? -1 : x;

        /// <summary>Math.imul do JS.</summary>
        public static int Imul(int a, int b) => unchecked(a * b);

        // ------------------------------------------------------------------ hypot

        public static double Hypot(double a, double b)
        {
            if (double.IsInfinity(a) || double.IsInfinity(b)) return double.PositiveInfinity;
            if (double.IsNaN(a) || double.IsNaN(b)) return double.NaN;
            a = Math.Abs(a);
            b = Math.Abs(b);
            double max = a > b ? a : b;
            if (max == 0) return 0;
            double sum = 0, comp = 0;
            double n = a / max;
            double summand = n * n - comp;
            double pre = sum + summand;
            comp = (pre - sum) - summand;
            sum = pre;
            n = b / max;
            summand = n * n - comp;
            pre = sum + summand;
            sum = pre;
            return Math.Sqrt(sum) * max;
        }

        public static double Hypot(double a, double b, double c)
        {
            if (double.IsInfinity(a) || double.IsInfinity(b) || double.IsInfinity(c)) return double.PositiveInfinity;
            if (double.IsNaN(a) || double.IsNaN(b) || double.IsNaN(c)) return double.NaN;
            a = Math.Abs(a); b = Math.Abs(b); c = Math.Abs(c);
            double max = a;
            if (b > max) max = b;
            if (c > max) max = c;
            if (max == 0) return 0;
            double sum = 0, comp = 0;
            for (int i = 0; i < 3; i++)
            {
                double n = (i == 0 ? a : i == 1 ? b : c) / max;
                double summand = n * n - comp;
                double pre = sum + summand;
                comp = (pre - sum) - summand;
                sum = pre;
            }
            return Math.Sqrt(sum) * max;
        }

        // ------------------------------------------------------------------ sin / cos

        static readonly int[] NPio2Hw =
        {
            0x3FF921FB, 0x400921FB, 0x4012D97C, 0x401921FB, 0x401F6A7A, 0x4022D97C,
            0x4025FDBB, 0x402921FB, 0x402C463A, 0x402F6A7A, 0x4031475C, 0x4032D97C,
            0x40346B9C, 0x4035FDBB, 0x40378FDB, 0x403921FB, 0x403AB41B, 0x403C463A,
            0x403DD85A, 0x403F6A7A, 0x40407E4C, 0x4041475C, 0x4042106C, 0x4042D97C,
            0x4043A28C, 0x40446B9C, 0x404534AC, 0x4045FDBB, 0x4046C6CB, 0x40478FDB,
            0x404858EB, 0x404921FB,
        };

        /// <summary>__ieee754_rem_pio2 (só os casos pequeno e médio). Retorna false se precisar da redução grande.</summary>
        static bool RemPio2(double x, out int n, out double y0, out double y1)
        {
            const double invpio2 = 6.36619772367581382433e-01,
                pio2_1 = 1.57079632673412561417e+00, pio2_1t = 6.07710050650619224932e-11,
                pio2_2 = 6.07710050630396597660e-11, pio2_2t = 2.02226624879595063154e-21,
                pio2_3 = 2.02226624871116645580e-21, pio2_3t = 8.47842766036889956997e-32;
            double z, w, t, r, fn;
            int hx = Hi(x);
            int ix = hx & 0x7FFFFFFF;
            if (ix <= 0x3FE921FB) { y0 = x; y1 = 0; n = 0; return true; }
            if (ix < 0x4002D97C)
            {
                if (hx > 0)
                {
                    z = x - pio2_1;
                    if (ix != 0x3FF921FB) { y0 = z - pio2_1t; y1 = (z - y0) - pio2_1t; }
                    else { z -= pio2_2; y0 = z - pio2_2t; y1 = (z - y0) - pio2_2t; }
                    n = 1;
                    return true;
                }
                z = x + pio2_1;
                if (ix != 0x3FF921FB) { y0 = z + pio2_1t; y1 = (z - y0) + pio2_1t; }
                else { z += pio2_2; y0 = z + pio2_2t; y1 = (z - y0) + pio2_2t; }
                n = -1;
                return true;
            }
            if (ix <= 0x413921FB)
            {
                t = Math.Abs(x);
                n = (int)(t * invpio2 + 0.5);
                fn = n;
                r = t - fn * pio2_1;
                w = fn * pio2_1t;
                if (n < 32 && ix != NPio2Hw[n - 1])
                {
                    y0 = r - w;
                }
                else
                {
                    int j = ix >> 20;
                    y0 = r - w;
                    int i = j - ((int)((uint)Hi(y0) >> 20) & 0x7FF);
                    if (i > 16)
                    {
                        t = r;
                        w = fn * pio2_2;
                        r = t - w;
                        w = fn * pio2_2t - ((t - r) - w);
                        y0 = r - w;
                        i = j - ((int)((uint)Hi(y0) >> 20) & 0x7FF);
                        if (i > 49)
                        {
                            t = r;
                            w = fn * pio2_3;
                            r = t - w;
                            w = fn * pio2_3t - ((t - r) - w);
                            y0 = r - w;
                        }
                    }
                }
                y1 = (r - y0) - w;
                if (hx < 0) { y0 = -y0; y1 = -y1; n = -n; }
                return true;
            }
            n = 0; y0 = y1 = 0;
            return false;
        }

        static double KernelCos(double x, double y)
        {
            const double C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03,
                C3 = 2.48015872894767294178e-05, C4 = -2.75573143513906633035e-07,
                C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
            int ix = Hi(x) & 0x7FFFFFFF;
            if (ix < 0x3E400000)
            {
                if ((int)x == 0) return 1.0;
            }
            double z = x * x;
            double r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
            if (ix < 0x3FD33333) return 1.0 - (0.5 * z - (z * r - x * y));
            double qx = ix > 0x3FE90000 ? 0.28125 : Make(ix - 0x00200000, 0);
            double iz = 0.5 * z - qx;
            double a = 1.0 - qx;
            return a - (iz - (z * r - x * y));
        }

        static double KernelSin(double x, double y, int iy)
        {
            const double S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03,
                S3 = -1.98412698298579493134e-04, S4 = 2.75573137070700676789e-06,
                S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
            int ix = Hi(x) & 0x7FFFFFFF;
            if (ix < 0x3E400000)
            {
                if ((int)x == 0) return x;
            }
            double z = x * x;
            double v = z * x;
            double r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
            if (iy == 0) return x + v * (S1 + z * r);
            return x - ((z * (0.5 * y - v * r) - y) - v * S1);
        }

        public static double Sin(double x)
        {
            int ix = Hi(x) & 0x7FFFFFFF;
            if (ix <= 0x3FE921FB) return KernelSin(x, 0.0, 0);
            if (ix >= 0x7FF00000) return x - x;
            if (!RemPio2(x, out int n, out double y0, out double y1)) return Math.Sin(x);
            switch (n & 3)
            {
                case 0: return KernelSin(y0, y1, 1);
                case 1: return KernelCos(y0, y1);
                case 2: return -KernelSin(y0, y1, 1);
                default: return -KernelCos(y0, y1);
            }
        }

        public static double Cos(double x)
        {
            int ix = Hi(x) & 0x7FFFFFFF;
            if (ix <= 0x3FE921FB) return KernelCos(x, 0.0);
            if (ix >= 0x7FF00000) return x - x;
            if (!RemPio2(x, out int n, out double y0, out double y1)) return Math.Cos(x);
            switch (n & 3)
            {
                case 0: return KernelCos(y0, y1);
                case 1: return -KernelSin(y0, y1, 1);
                case 2: return -KernelCos(y0, y1);
                default: return KernelSin(y0, y1, 1);
            }
        }

        // ------------------------------------------------------------------ atan / atan2

        static readonly double[] AtanHi = { 4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00 };
        static readonly double[] AtanLo = { 2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17 };
        static readonly double[] AT =
        {
            3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01,
            -1.11111104054623557880e-01, 9.09088713343650656196e-02, -7.69187620504482999495e-02,
            6.66107313738753120669e-02, -5.83357013379057348645e-02, 4.97687799461593236017e-02,
            -3.65315727442169155270e-02, 1.62858201153657823623e-02,
        };

        public static double Atan(double x)
        {
            int hx = Hi(x);
            int ix = hx & 0x7FFFFFFF;
            int id;
            if (ix >= 0x44100000)
            {
                uint low = Lo(x);
                if (ix > 0x7FF00000 || (ix == 0x7FF00000 && low != 0)) return x + x;
                return hx > 0 ? AtanHi[3] + AtanLo[3] : -AtanHi[3] - AtanLo[3];
            }
            if (ix < 0x3FDC0000)
            {
                if (ix < 0x3E400000)
                {
                    if (1.0e300 + x > 1.0) return x;
                }
                id = -1;
            }
            else
            {
                x = Math.Abs(x);
                if (ix < 0x3FF30000)
                {
                    if (ix < 0x3FE60000) { id = 0; x = (2.0 * x - 1.0) / (2.0 + x); }
                    else { id = 1; x = (x - 1.0) / (x + 1.0); }
                }
                else
                {
                    if (ix < 0x40038000) { id = 2; x = (x - 1.5) / (1.0 + 1.5 * x); }
                    else { id = 3; x = -1.0 / x; }
                }
            }
            double z = x * x;
            double w = z * z;
            double s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
            double s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
            if (id < 0) return x - x * (s1 + s2);
            z = AtanHi[id] - ((x * (s1 + s2) - AtanLo[id]) - x);
            return hx < 0 ? -z : z;
        }

        public static double Atan2(double y, double x)
        {
            const double tiny = 1.0e-300, pi_o_4 = 7.8539816339744827900E-01, pi_o_2 = 1.5707963267948965580E+00,
                pi = 3.1415926535897931160E+00, pi_lo = 1.2246467991473531772E-16;
            int hx = Hi(x); uint lx = Lo(x);
            int ix = hx & 0x7FFFFFFF;
            int hy = Hi(y); uint ly = Lo(y);
            int iy = hy & 0x7FFFFFFF;
            if ((ix | (int)((lx | unchecked((uint)(-(int)lx))) >> 31)) > 0x7FF00000 ||
                (iy | (int)((ly | unchecked((uint)(-(int)ly))) >> 31)) > 0x7FF00000)
                return x + y;
            if ((unchecked(hx - 0x3FF00000) | (int)lx) == 0) return Atan(y);
            int m = ((hy >> 31) & 1) | ((hx >> 30) & 2);
            if ((iy | (int)ly) == 0)
            {
                switch (m)
                {
                    case 0:
                    case 1: return y;
                    case 2: return pi + tiny;
                    default: return -pi - tiny;
                }
            }
            if ((ix | (int)lx) == 0) return hy < 0 ? -pi_o_2 - tiny : pi_o_2 + tiny;
            if (ix == 0x7FF00000)
            {
                if (iy == 0x7FF00000)
                {
                    switch (m)
                    {
                        case 0: return pi_o_4 + tiny;
                        case 1: return -pi_o_4 - tiny;
                        case 2: return 3.0 * pi_o_4 + tiny;
                        default: return -3.0 * pi_o_4 - tiny;
                    }
                }
                switch (m)
                {
                    case 0: return 0.0;
                    case 1: return -0.0;
                    case 2: return pi + tiny;
                    default: return -pi - tiny;
                }
            }
            if (iy == 0x7FF00000) return hy < 0 ? -pi_o_2 - tiny : pi_o_2 + tiny;
            int k = (iy - ix) >> 20;
            double z;
            if (k > 60) { z = pi_o_2 + 0.5 * pi_lo; m &= 1; }
            else if (hx < 0 && k < -60) z = 0.0;
            else z = Atan(Math.Abs(y / x));
            switch (m)
            {
                case 0: return z;
                case 1: return -z;
                case 2: return pi - (z - pi_lo);
                default: return (z - pi_lo) - pi;
            }
        }

        // ------------------------------------------------------------------ exp / log

        public static double Exp(double x)
        {
            const double o_threshold = 7.09782712893383973096e+02, u_threshold = -7.45133219101941108420e+02,
                ln2HI0 = 6.93147180369123816490e-01, ln2LO0 = 1.90821492927058770002e-10,
                invln2 = 1.44269504088896338700e+00,
                P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05,
                P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08, E = 2.718281828459045,
                huge = 1.0e+300, twom1000 = 9.33263618503218878990e-302, two1023 = 8.988465674311579539e307;
            double y, hi = 0.0, lo = 0.0, c, t, twopk;
            int k = 0;
            uint hx = (uint)Hi(x);
            int xsb = (int)((hx >> 31) & 1);
            hx &= 0x7FFFFFFF;
            if (hx >= 0x40862E42)
            {
                if (hx >= 0x7FF00000)
                {
                    uint lx = Lo(x);
                    if (((hx & 0xFFFFF) | lx) != 0) return x + x;
                    return xsb == 0 ? x : 0.0;
                }
                if (x > o_threshold) return huge * huge;
                if (x < u_threshold) return twom1000 * twom1000;
            }
            if (hx > 0x3FD62E42)
            {
                if (hx < 0x3FF0A2B2)
                {
                    if (x == 1.0) return E;
                    hi = x - (xsb == 0 ? ln2HI0 : -ln2HI0);
                    lo = xsb == 0 ? ln2LO0 : -ln2LO0;
                    k = 1 - xsb - xsb;
                }
                else
                {
                    k = (int)(invln2 * x + (xsb == 0 ? 0.5 : -0.5));
                    t = k;
                    hi = x - t * ln2HI0;
                    lo = t * ln2LO0;
                }
                x = hi - lo;
            }
            else if (hx < 0x3E300000)
            {
                if (huge + x > 1.0) return 1.0 + x;
            }
            else
            {
                k = 0;
            }
            t = x * x;
            if (k >= -1021) twopk = Make(0x3FF00000 + (int)((uint)k << 20), 0);
            else twopk = Make(0x3FF00000 + (int)((uint)(k + 1000) << 20), 0);
            c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
            if (k == 0) return 1.0 - ((x * c) / (c - 2.0) - x);
            y = 1.0 - ((lo - (x * c) / (2.0 - c)) - hi);
            if (k >= -1021)
            {
                if (k == 1024) return y * 2.0 * two1023;
                return y * twopk;
            }
            return y * twopk * twom1000;
        }

        public static double Log(double x)
        {
            const double ln2_hi = 6.93147180369123816490e-01, ln2_lo = 1.90821492927058770002e-10,
                two54 = 1.80143985094819840000e+16,
                Lg1 = 6.666666666666735130e-01, Lg2 = 3.999999999940941908e-01, Lg3 = 2.857142874366239149e-01,
                Lg4 = 2.222219843214978396e-01, Lg5 = 1.818357216161805012e-01, Lg6 = 1.531383769920937332e-01,
                Lg7 = 1.479819860511658591e-01;
            double hfsq, f, s, z, R, w, t1, t2, dk;
            int hx = Hi(x);
            uint lx = Lo(x);
            int k = 0, i, j;
            if (hx < 0x00100000)
            {
                if (((hx & 0x7FFFFFFF) | (int)lx) == 0) return double.NegativeInfinity;
                if (hx < 0) return double.NaN;
                k -= 54;
                x *= two54;
                hx = Hi(x);
            }
            if (hx >= 0x7FF00000) return x + x;
            k += (hx >> 20) - 1023;
            hx &= 0x000FFFFF;
            i = (hx + 0x95F64) & 0x100000;
            x = WithHi(x, hx | (i ^ 0x3FF00000));
            k += i >> 20;
            f = x - 1.0;
            if ((0x000FFFFF & (2 + hx)) < 3)
            {
                if (f == 0.0)
                {
                    if (k == 0) return 0.0;
                    dk = k;
                    return dk * ln2_hi + dk * ln2_lo;
                }
                R = f * f * (0.5 - 0.33333333333333333 * f);
                if (k == 0) return f - R;
                dk = k;
                return dk * ln2_hi - ((R - dk * ln2_lo) - f);
            }
            s = f / (2.0 + f);
            dk = k;
            z = s * s;
            i = hx - 0x6147A;
            w = z * z;
            j = 0x6B851 - hx;
            t1 = w * (Lg2 + w * (Lg4 + w * Lg6));
            t2 = z * (Lg1 + w * (Lg3 + w * (Lg5 + w * Lg7)));
            i |= j;
            R = t2 + t1;
            if (i > 0)
            {
                hfsq = 0.5 * f * f;
                if (k == 0) return f - (hfsq - s * (hfsq + R));
                return dk * ln2_hi - ((hfsq - (s * (hfsq + R) + dk * ln2_lo)) - f);
            }
            if (k == 0) return f - s * (f - R);
            return dk * ln2_hi - ((s * (f - R) - dk * ln2_lo) - f);
        }

        // ------------------------------------------------------------------ pow

        static double Scalbn(double x, int n)
        {
            const double two54 = 1.80143985094819840000e+16, twom54 = 5.55111512312578270212e-17, huge = 1.0e+300, tiny = 1.0e-300;
            int hx = Hi(x);
            uint lx = Lo(x);
            int k = (hx & 0x7ff00000) >> 20;
            if (k == 0)
            {
                if ((lx | (uint)(hx & 0x7fffffff)) == 0) return x;
                x *= two54;
                hx = Hi(x);
                k = ((hx & 0x7ff00000) >> 20) - 54;
                if (n < -50000) return tiny * x;
            }
            if (k == 0x7ff) return x + x;
            k = k + n;
            if (k > 0x7fe) return huge * CopySign(huge, x);
            if (k > 0) return WithHi(x, (int)((uint)hx & 0x800fffff) | (k << 20));
            if (k <= -54)
            {
                if (n > 50000) return huge * CopySign(huge, x);
                return tiny * CopySign(tiny, x);
            }
            k += 54;
            x = WithHi(x, (int)((uint)hx & 0x800fffff) | (k << 20));
            return x * twom54;
        }

        static double CopySign(double x, double y) => (Hi(y) < 0) == (Hi(x) < 0) ? x : -x;


        public static double Pow(double x, double y)
        {
            // Regras do JS que diferem do C (ES2015+): expoente NaN → NaN; (±1)^±Infinity → NaN.
            if (double.IsNaN(y)) return double.NaN;
            if (double.IsInfinity(y) && (x == 1 || x == -1)) return double.NaN;

            double[] bp = { 1.0, 1.5 }, dp_h = { 0.0, 5.84962487220764160156e-01 }, dp_l = { 0.0, 1.35003920212974897128e-08 };
            const double zero = 0.0, one = 1.0, two = 2.0, two53 = 9007199254740992.0, huge = 1.0e300, tiny = 1.0e-300,
                L1 = 5.99999999999994648725e-01, L2 = 4.28571428578550184252e-01, L3 = 3.33333329818377432918e-01,
                L4 = 2.72728123808534006489e-01, L5 = 2.30660745775561754067e-01, L6 = 2.06975017800338417784e-01,
                P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05,
                P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08,
                lg2 = 6.93147180559945286227e-01, lg2_h = 6.93147182464599609375e-01, lg2_l = -1.90465429995776804525e-09,
                ovt = 8.0085662595372944372e-0017, cp = 9.61796693925975554329e-01, cp_h = 9.61796700954437255859e-01,
                cp_l = -7.02846165095275826516e-09, ivln2 = 1.44269504088896338700e+00,
                ivln2_h = 1.44269502162933349609e+00, ivln2_l = 1.92596299112661746887e-08;
            double z, ax, z_h, z_l, p_h, p_l, y1, t1, t2, r, s, t, u, v, w;
            int i, j, k, yisint, n;
            int hx = Hi(x), hy = Hi(y);
            uint lx = Lo(x), ly = Lo(y);
            int ix = hx & 0x7fffffff, iy = hy & 0x7fffffff;
            if ((iy | (int)ly) == 0) return one;
            if (ix > 0x7ff00000 || (ix == 0x7ff00000 && lx != 0) || iy > 0x7ff00000 || (iy == 0x7ff00000 && ly != 0)) return x + y;
            yisint = 0;
            if (hx < 0)
            {
                if (iy >= 0x43400000) yisint = 2;
                else if (iy >= 0x3ff00000)
                {
                    k = (iy >> 20) - 0x3ff;
                    if (k > 20)
                    {
                        j = (int)(ly >> (52 - k));
                        if ((j << (52 - k)) == (int)ly) yisint = 2 - (j & 1);
                    }
                    else if (ly == 0)
                    {
                        j = iy >> (20 - k);
                        if ((j << (20 - k)) == iy) yisint = 2 - (j & 1);
                    }
                }
            }
            if (ly == 0)
            {
                if (iy == 0x7ff00000)
                {
                    if (((ix - 0x3ff00000) | (int)lx) == 0) return y - y;
                    if (ix >= 0x3ff00000) return hy >= 0 ? y : zero;
                    return hy < 0 ? -y : zero;
                }
                if (iy == 0x3ff00000) return hy < 0 ? one / x : x;
                if (hy == 0x40000000) return x * x;
                if (hy == 0x3fe00000 && hx >= 0) return Math.Sqrt(x);
            }
            ax = Math.Abs(x);
            if (lx == 0)
            {
                if (ix == 0x7ff00000 || ix == 0 || ix == 0x3ff00000)
                {
                    z = ax;
                    if (hy < 0) z = one / z;
                    if (hx < 0)
                    {
                        if (((ix - 0x3ff00000) | yisint) == 0) z = double.NaN;
                        else if (yisint == 1) z = -z;
                    }
                    return z;
                }
            }
            n = (hx >> 31) + 1;
            if ((n | yisint) == 0) return double.NaN;
            s = one;
            if ((n | (yisint - 1)) == 0) s = -one;
            if (iy > 0x41e00000)
            {
                if (iy > 0x43f00000)
                {
                    if (ix <= 0x3fefffff) return hy < 0 ? huge * huge : tiny * tiny;
                    if (ix >= 0x3ff00000) return hy > 0 ? huge * huge : tiny * tiny;
                }
                if (ix < 0x3fefffff) return hy < 0 ? s * huge * huge : s * tiny * tiny;
                if (ix > 0x3ff00000) return hy > 0 ? s * huge * huge : s * tiny * tiny;
                t = ax - one;
                w = (t * t) * (0.5 - t * (0.3333333333333333333333 - t * 0.25));
                u = ivln2_h * t;
                v = t * ivln2_l - w * ivln2;
                t1 = WithLo(u + v, 0);
                t2 = v - (t1 - u);
            }
            else
            {
                double ss, s2, s_h, s_l, t_h, t_l;
                n = 0;
                if (ix < 0x00100000)
                {
                    ax *= two53;
                    n -= 53;
                    ix = Hi(ax);
                }
                n += (ix >> 20) - 0x3ff;
                j = ix & 0x000fffff;
                ix = j | 0x3ff00000;
                if (j <= 0x3988E) k = 0;
                else if (j < 0xBB67A) k = 1;
                else { k = 0; n += 1; ix -= 0x00100000; }
                ax = WithHi(ax, ix);
                u = ax - bp[k];
                v = one / (ax + bp[k]);
                ss = u * v;
                s_h = WithLo(ss, 0);
                t_h = Make(((ix >> 1) | 0x20000000) + 0x00080000 + (k << 18), 0);
                t_l = ax - (t_h - bp[k]);
                s_l = v * ((u - s_h * t_h) - s_h * t_l);
                s2 = ss * ss;
                r = s2 * s2 * (L1 + s2 * (L2 + s2 * (L3 + s2 * (L4 + s2 * (L5 + s2 * L6)))));
                r += s_l * (s_h + ss);
                s2 = s_h * s_h;
                t_h = WithLo(3.0 + s2 + r, 0);
                t_l = r - ((t_h - 3.0) - s2);
                u = s_h * t_h;
                v = s_l * t_h + t_l * ss;
                p_h = WithLo(u + v, 0);
                p_l = v - (p_h - u);
                z_h = cp_h * p_h;
                z_l = cp_l * p_h + p_l * cp + dp_l[k];
                t = n;
                t1 = WithLo(((z_h + z_l) + dp_h[k]) + t, 0);
                t2 = z_l - (((t1 - t) - dp_h[k]) - z_h);
            }
            y1 = WithLo(y, 0);
            p_l = (y - y1) * t1 + y * t2;
            p_h = y1 * t1;
            z = p_l + p_h;
            j = Hi(z);
            i = (int)Lo(z);
            if (j >= 0x40900000)
            {
                if (((j - 0x40900000) | i) != 0) return s * huge * huge;
                if (p_l + ovt > z - p_h) return s * huge * huge;
            }
            else if ((j & 0x7fffffff) >= 0x4090cc00)
            {
                if ((unchecked((uint)j - 0xc090cc00u) | (uint)i) != 0) return s * tiny * tiny;
                if (p_l <= z - p_h) return s * tiny * tiny;
            }
            i = j & 0x7fffffff;
            k = (i >> 20) - 0x3ff;
            n = 0;
            if (i > 0x3fe00000)
            {
                n = j + (0x00100000 >> (k + 1));
                k = ((n & 0x7fffffff) >> 20) - 0x3ff;
                t = Make(n & ~(0x000fffff >> k), 0);
                n = ((n & 0x000fffff) | 0x00100000) >> (20 - k);
                if (j < 0) n = -n;
                p_h -= t;
            }
            t = WithLo(p_l + p_h, 0);
            u = t * lg2_h;
            v = (p_l - (t - p_h)) * lg2 + t * lg2_l;
            z = u + v;
            w = v - (z - u);
            t = z * z;
            t1 = z - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
            r = (z * t1) / ((t1 - two) - (w + z * w));
            z = one - (r - z);
            j = Hi(z);
            j += (int)((uint)n << 20);
            if ((j >> 20) <= 0) z = Scalbn(z, n);
            else z = WithHi(z, Hi(z) + (int)((uint)n << 20));
            return s * z;
        }
    }
}
