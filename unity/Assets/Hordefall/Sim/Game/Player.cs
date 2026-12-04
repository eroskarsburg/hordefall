// Port de src/game/player.ts — estado e física do jogador (corrida, pulo, dash, deslize, encostas).
using System;
using System.Collections.Generic;
using Hordefall.Sim.Content;
using Hordefall.Sim.Core;
using B = Hordefall.Sim.Content.BalanceData;
using M = Hordefall.Sim.Core.JsMath;

namespace Hordefall.Sim.Game
{
    public struct InputFrame
    {
        /// <summary>Direção desejada no mundo (comprimento &lt;= 1).</summary>
        public double Mx, Mz;
        public bool Jump, JumpHeld, Dash, DashHeld;
        /// <summary>Tecla de deslizar segurada (segurar o dash também desliza).</summary>
        public bool SlideHeld;
        public bool Interact;
        /// <summary>Habilidade ativa do herói.</summary>
        public bool Ability;
        /// <summary>Direção para onde a câmera olha (mira manual).</summary>
        public double AimX, AimZ;

        public static InputFrame Empty => new InputFrame { AimX = 0, AimZ = 1 };
    }

    public sealed class OwnedPassive
    {
        public string Id;
        public double Level, MaxLevel;
    }

    public sealed class Player
    {
        public const double Radius = 0.6;
        public static double CliffGrade => B.Player.CliffGrade;

        public double X, Y, Z, Px, Py, Pz, Vx, Vy, Vz;
        public bool OnGround = true;
        public bool Sliding;
        public double Facing;
        public double Hp;
        public double Level = 1;
        public double Xp;
        public double XpNext;
        public double Gold;
        public double Kills;
        public double DashCd, DashT, Iframes, JumpBuffer, Coyote;
        /// <summary>Tempo no chão desde o último pouso (s).</summary>
        public double GroundT = 99;
        /// <summary>Pulos encadeados seguidos.</summary>
        public double Chain;
        /// <summary>Velocidade vertical no último pouso (para a câmera).</summary>
        public double LandVy;
        public bool JumpCutArmed;
        public bool SlideArmed = true;
        public double HurtFlash;
        public readonly List<WeaponInst> Weapons = new List<WeaponInst>();
        public readonly List<OwnedPassive> Passives = new List<OwnedPassive>();
        public double Rerolls, Banishes, Skips, Revives;
        public readonly CharacterDef Char;
        public readonly StatSheet Stats;

        public Player(CharacterDef ch, StatSheet stats, double xpNext)
        {
            Char = ch;
            Stats = stats;
            Hp = stats.Get(StatId.MaxHp);
            XpNext = xpNext;
        }

        public double Speed2d => M.Hypot(Vx, Vz);

        /// <summary>chão · ar · deslize</summary>
        public string MoveState => !OnGround ? "ar" : Sliding ? "deslize" : "chão";

        static void Approach(Player p, double tx, double tz, double a)
        {
            double dx = tx - p.Vx;
            double dz = tz - p.Vz;
            double d = M.Hypot(dx, dz);
            if (d <= a)
            {
                p.Vx = tx;
                p.Vz = tz;
            }
            else
            {
                p.Vx += (dx / d) * a;
                p.Vz += (dz / d) * a;
            }
        }

        static double Or1(double v) => v == 0 || double.IsNaN(v) ? 1 : v;

        public static void Update(World w, in InputFrame input, double dt)
        {
            var p = w.Player;
            var t = w.Terrain;
            var P = B.Player;
            double gravity = B.JumpGravity, jumpV = B.JumpVelocity;
            double spd = p.Stats.Get(StatId.MoveSpeed);
            p.Px = p.X;
            p.Py = p.Y;
            p.Pz = p.Z;
            p.DashCd -= dt;
            p.DashT -= dt;
            p.Iframes -= dt;
            p.JumpBuffer -= dt;
            p.Coyote -= dt;
            p.HurtFlash -= dt;

            double mx = input.Mx;
            double mz = input.Mz;
            double ml = M.Hypot(mx, mz);
            if (ml > 1)
            {
                mx /= ml;
                mz /= ml;
            }

            if (input.Jump) p.JumpBuffer = P.JumpBuffer;
            if (p.OnGround) p.GroundT += dt;

            if (input.Dash && p.DashCd <= 0)
            {
                double dx = mx;
                double dz = mz;
                if (M.Hypot(dx, dz) < 0.1)
                {
                    dx = M.Sin(p.Facing);
                    dz = M.Cos(p.Facing);
                }
                double l = Or1(M.Hypot(dx, dz));
                double dashSpeed = Math.Max(spd * P.DashSpeedMult, p.Speed2d);
                p.Vx = (dx / l) * dashSpeed;
                p.Vz = (dz / l) * dashSpeed;
                p.DashT = P.DashTime;
                p.DashCd = p.Char.DashCooldown;
                p.Iframes = Math.Max(p.Iframes, P.DashIframes);
                w.Fx.Sfx("dash");
            }

            bool canJump = (p.OnGround && p.GroundT >= P.JumpLockout) || (!p.OnGround && p.Coyote > 0);
            if (p.JumpBuffer > 0 && canJump)
            {
                p.Chain = p.OnGround && p.GroundT <= P.ChainWindow && p.Chain > 0 ? p.Chain + 1 : 1;
                if (p.OnGround)
                {
                    double gx = t.GradX(p.X, p.Z);
                    double gz = t.GradZ(p.X, p.Z);
                    double nl = M.Hypot(gx, gz, 1);
                    p.Vx -= (gx / nl) * jumpV * P.SlopeJump;
                    p.Vz -= (gz / nl) * jumpV * P.SlopeJump;
                }
                if (!p.Sliding)
                {
                    p.Vx *= 1 + P.JumpBoost;
                    p.Vz *= 1 + P.JumpBoost;
                }
                p.Vy = jumpV;
                p.OnGround = false;
                p.Coyote = 0;
                p.JumpBuffer = 0;
                p.JumpCutArmed = true;
                w.Fx.Sfx("jump");
                Items.OnItemJump(w);
            }
            if (p.OnGround && p.GroundT > P.ChainWindow) p.Chain = 0;

            bool slideKey = input.SlideHeld || input.DashHeld;
            if (!slideKey) p.SlideArmed = true;
            bool wasSliding = p.Sliding;
            p.Sliding = p.OnGround && slideKey && p.DashT <= 0 && p.Speed2d > spd * (wasSliding ? P.SlideMinSpeed : 0.5);
            if (p.Sliding && p.SlideArmed)
            {
                p.SlideArmed = false;
                double s = p.Speed2d;
                double target = spd * P.SlideBoost;
                if (s < target)
                {
                    p.Vx *= target / s;
                    p.Vz *= target / s;
                }
            }

            if (p.DashT > 0)
            {
                // mantém a velocidade do dash
            }
            else if (p.OnGround)
            {
                if (p.Sliding)
                {
                    double s = p.Speed2d;
                    double ux = p.Vx / s;
                    double uz = p.Vz / s;
                    s = Math.Max(0, s - spd * P.SlideDecay * dt);
                    double along = -(t.GradX(p.X, p.Z) * ux + t.GradZ(p.X, p.Z) * uz);
                    s = Math.Max(0, s + along * P.SlideSlopeAccel * dt);
                    if (mx * mx + mz * mz > 0.01)
                    {
                        double da = M.Atan2(ux * mz - uz * mx, ux * mx + uz * mz);
                        double turn = M.Sign(da) * Math.Min(Math.Abs(da), P.SlideTurnRate * dt);
                        double c = M.Cos(turn);
                        double sn = M.Sin(turn);
                        double nx2 = ux * c - uz * sn;
                        uz = ux * sn + uz * c;
                        ux = nx2;
                        s *= 1 - P.SlideTurnLoss * Math.Abs(turn);
                    }
                    p.Vx = ux * s;
                    p.Vz = uz * s;
                }
                else
                {
                    double s = p.Speed2d;
                    double a = (s > spd ? P.GroundDecel : mx * mx + mz * mz > 0.01 ? P.GroundAccel : P.GroundDecel) * spd * dt;
                    Approach(p, mx * spd, mz * spd, a);
                }
            }
            else if (mx * mx + mz * mz > 0.01)
            {
                double wl = M.Hypot(mx, mz);
                double wx = mx / wl;
                double wz = mz / wl;
                double wish = spd * Math.Min(1, wl);
                double s = p.Speed2d;
                if (s > 0.1)
                {
                    double ux = p.Vx / s;
                    double uz = p.Vz / s;
                    double da = M.Atan2(ux * wz - uz * wx, ux * wx + uz * wz);
                    if (Math.Abs(da) <= P.AirSteerMaxAngle)
                    {
                        double turn = M.Sign(da) * Math.Min(Math.Abs(da), P.AirTurnRate * dt);
                        double c = M.Cos(turn);
                        double sn = M.Sin(turn);
                        s += P.AirTurnGain * spd * Math.Abs(turn);
                        double over = s / spd;
                        double rate = Math.Abs(turn) / dt;
                        double turning = Math.Min(Math.Min(1, rate / P.AirDragFullAt), P.AirDragFadeFrom / Math.Max(rate, 1e-6));
                        if (over > 1) s = Math.Max(spd, s - P.AirDrag * (over - 1) * turning * spd * dt);
                        p.Vx = (ux * c - uz * sn) * s;
                        p.Vz = (ux * sn + uz * c) * s;
                    }
                }
                double add = wish - (p.Vx * wx + p.Vz * wz);
                if (add > 0)
                {
                    double a = Math.Min(add, P.AirAccel * wish * dt);
                    p.Vx += wx * a;
                    p.Vz += wz * a;
                }
            }
            else
            {
                double s = p.Speed2d;
                if (s > 0)
                {
                    double k = Math.Max(0, s - P.AirIdleDecel * spd * dt) / s;
                    p.Vx *= k;
                    p.Vz *= k;
                }
            }

            double cap = spd * P.SpeedCapMult;
            double s2 = p.Speed2d;
            if (s2 > cap)
            {
                p.Vx *= cap / s2;
                p.Vz *= cap / s2;
            }

            double mvx = p.Vx * dt;
            double mvz = p.Vz * dt;
            double stepLen = M.Hypot(mvx, mvz);
            if (stepLen > 1e-5)
            {
                double h0 = t.Height(p.X, p.Z);
                double h1 = t.Height(p.X + mvx, p.Z + mvz);
                double grade = (h1 - h0) / stepLen;
                bool blocked = p.OnGround ? grade > P.CliffGrade : h1 > p.Y + 0.25;
                if (blocked)
                {
                    double gx = t.GradX(p.X, p.Z);
                    double gz = t.GradZ(p.X, p.Z);
                    double gl = Or1(M.Hypot(gx, gz));
                    gx /= gl;
                    gz /= gl;
                    double vn = p.Vx * gx + p.Vz * gz;
                    if (vn > 0)
                    {
                        p.Vx -= vn * gx;
                        p.Vz -= vn * gz;
                    }
                    mvx = p.Vx * dt;
                    mvz = p.Vz * dt;
                    if ((t.Height(p.X + mvx, p.Z + mvz) - h0) / Or1(M.Hypot(mvx, mvz)) > P.CliffGrade) mvx = mvz = 0;
                }
                else if (p.OnGround && grade > P.UphillSlowFrom)
                {
                    double k = Math.Max(0.5, 1 - (grade - P.UphillSlowFrom) * 0.6);
                    mvx *= k;
                    mvz *= k;
                }
            }
            double nx = p.X + mvx;
            double nz = p.Z + mvz;
            if (t.PushOut(nx, nz, Radius, out double tx, out double tz))
            {
                double cx = tx - nx;
                double cz = tz - nz;
                double cl = M.Hypot(cx, cz);
                if (cl > 1e-5)
                {
                    double ux = cx / cl;
                    double uz = cz / cl;
                    double vn = p.Vx * ux + p.Vz * uz;
                    if (vn < 0)
                    {
                        p.Vx -= vn * ux;
                        p.Vz -= vn * uz;
                    }
                }
            }
            p.X = Math.Max(-Terrain.PlayHalf, Math.Min(Terrain.PlayHalf, tx));
            p.Z = Math.Max(-Terrain.PlayHalf, Math.Min(Terrain.PlayHalf, tz));

            double h = t.Height(p.X, p.Z);
            if (p.OnGround)
            {
                if (p.Y - h < 0.7 && p.Vy <= 0)
                {
                    p.Y = h;
                    p.Vy = 0;
                }
                else
                {
                    p.OnGround = false;
                    p.Coyote = P.CoyoteTime;
                }
            }
            if (!p.OnGround)
            {
                if (p.JumpCutArmed && !input.JumpHeld && p.Vy > 0)
                {
                    p.Vy *= P.JumpCut;
                    p.JumpCutArmed = false;
                }
                double g = gravity;
                if (p.Vy < 0) g *= P.FallGravity;
                if (Math.Abs(p.Vy) < P.ApexBand * jumpV) g *= P.ApexGravity;
                p.Vy -= g * dt;
                p.Y += p.Vy * dt;
                if (p.Y <= h)
                {
                    p.Y = h;
                    p.LandVy = p.Vy;
                    p.Vy = 0;
                    p.JumpCutArmed = false;
                    p.OnGround = true;
                    p.GroundT = 0;
                }
            }

            if (p.Speed2d > 0.5) p.Facing = M.Atan2(p.Vx, p.Vz);

            if (p.DashT > 0 && w.Relic == "silver_dagger") Abilities.SilverDagger(w);
            if (input.Ability) Abilities.UseAbility(w);

            double regen = p.Stats.Get(StatId.Regen);
            if (regen > 0) p.Hp = Math.Min(p.Stats.Get(StatId.MaxHp), p.Hp + regen * dt);
        }
    }
}
