// Efeitos sonoros e trilha sintetizados (sem arquivos), port de src/audio/sfx.ts: osciladores com
// rampa exponencial de frequência e envelope, ruído filtrado (biquad) e a trilha ambiente (drone grave,
// coro em acordes menores, sinos). Os sons são renderizados uma vez em AudioClips (algumas variações
// de afinação por som) e tocados por um conjunto de AudioSources.
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Hordefall.Audio
{
    public sealed class SynthAudio : MonoBehaviour
    {
        const int Rate = 44100;
        enum Wave { Sine, Square, Saw, Triangle }
        enum Filt { Low, High, Band }

        static readonly Dictionary<string, float> Throttle = new Dictionary<string, float>
        {
            ["hit"] = 0.035f, ["crit"] = 0.06f, ["kill"] = 0.04f, ["gem"] = 0.025f, ["gold"] = 0.05f, ["shoot"] = 0.07f, ["explode"] = 0.07f,
            ["zap"] = 0.08f, ["warn"] = 0.15f, ["hurt"] = 0.1f, ["growl"] = 0.25f, ["blink"] = 0.12f, ["bell"] = 1.5f, ["heartbeat"] = 0.3f,
            ["caw"] = 2f, ["uiHover"] = 0.05f, ["thunder"] = 1f,
        };
        static readonly HashSet<string> UiSounds = new HashSet<string> { "uiHover", "uiConfirm", "uiOpen", "click" };

        public float Master = 0.7f, Sfx = 0.8f, Music = 0.5f, Ui = 0.7f;
        readonly Dictionary<string, AudioClip[]> clips = new Dictionary<string, AudioClip[]>();
        readonly Dictionary<string, float> last = new Dictionary<string, float>();
        readonly List<AudioSource> voices = new List<AudioSource>();
        AudioSource musicSrc;
        float musicTarget = 0.9f;
        int next;
        readonly System.Random rnd = new System.Random(1);

        void Awake()
        {
            for (int i = 0; i < 24; i++)
            {
                var s = gameObject.AddComponent<AudioSource>();
                s.playOnAwake = false;
                s.spatialBlend = 0;
                voices.Add(s);
            }
            musicSrc = gameObject.AddComponent<AudioSource>();
            musicSrc.loop = true;
            musicSrc.playOnAwake = false;
            musicSrc.clip = RenderMusic();
            musicSrc.volume = 0;
            musicSrc.Play();
        }

        public void SetVolume(float master, float sfx, float music, float ui)
        {
            Master = master; Sfx = sfx; Music = music; Ui = ui;
        }

        /// <summary>Trilha ambiente: 'menu' (mais presente) ou 'run' (mais baixa, tensa).</summary>
        public void SetMusic(string mode) => musicTarget = mode == "menu" ? 0.9f : 0.45f;

        void Update()
        {
            float target = musicTarget * Music * Master * 0.6f;
            musicSrc.volume += (target - musicSrc.volume) * Mathf.Min(1, Time.unscaledDeltaTime / 1.5f);
        }

        public void Play(string name, double combo = double.NaN)
        {
            if (Throttle.TryGetValue(name, out var th))
            {
                float now = Time.unscaledTime;
                if (last.TryGetValue(name, out var t) && t + th > now) return;
                last[name] = now;
            }
            int c = double.IsNaN(combo) ? 0 : (int)combo;
            string key = name == "gem" || name == "itemGet" ? name + c : name;
            if (!clips.TryGetValue(key, out var set))
            {
                set = new AudioClip[name == "gem" || name == "itemGet" || name == "levelup" || name == "chest" || name == "shrine" || name == "bell" || name == "evolve" || name == "villainDown" ? 1 : 3];
                for (int v = 0; v < set.Length; v++) set[v] = Render(name, c, set.Length == 1 ? 1f : 1 + (v - 1) * 0.035f);
                clips[key] = set;
            }
            var clip = set[rnd.Next(set.Length)];
            if (clip == null) return;
            var src = voices[next];
            next = (next + 1) % voices.Count;
            src.volume = Master * (UiSounds.Contains(name) ? Ui : Sfx);
            src.PlayOneShot(clip);
        }

        // ---------------------------------------------------------------- síntese offline

        sealed class Buf
        {
            public readonly float[] D;
            public Buf(float seconds) { D = new float[Mathf.CeilToInt(seconds * Rate) + 1]; }
        }

        static float Osc(Wave w, double phase)
        {
            double p = phase - Math.Floor(phase);
            switch (w)
            {
                case Wave.Square: return p < 0.5 ? 1 : -1;
                case Wave.Saw: return (float)(2 * p - 1);
                case Wave.Triangle: return (float)(p < 0.5 ? 4 * p - 1 : 3 - 4 * p);
                default: return (float)Math.Sin(p * 2 * Math.PI);
            }
        }

        /// <summary>Tom com frequência exponencial de f0 a f1 e envelope 0,0001 → vol (5 ms) → 0,0001.</summary>
        static void Tone(Buf b, float f0, float f1, float dur, float vol, Wave w = Wave.Sine, float delay = 0, float detuneCents = 0)
        {
            f1 = Mathf.Max(20, f1);
            int s0 = (int)(delay * Rate), n = (int)(dur * Rate);
            double phase = 0;
            double det = Math.Pow(2, detuneCents / 1200.0);
            for (int i = 0; i < n && s0 + i < b.D.Length; i++)
            {
                double t = (double)i / Rate;
                double f = f0 * Math.Pow(f1 / f0, t / dur) * det;
                phase += f / Rate;
                double env = t < 0.005 ? 0.0001 * Math.Pow(vol / 0.0001, t / 0.005) : vol * Math.Pow(0.0001 / vol, (t - 0.005) / Math.Max(0.001, dur - 0.005));
                b.D[s0 + i] += (float)(Osc(w, phase) * env);
            }
        }

        /// <summary>Ruído filtrado (biquad RBJ) com frequência de corte exponencial e decaimento exponencial.</summary>
        void Noise(Buf b, float dur, float vol, Filt type, float f0, float f1 = -1, float delay = 0)
        {
            if (f1 < 0) f1 = f0;
            f1 = Mathf.Max(20, f1);
            int s0 = (int)(delay * Rate), n = (int)(dur * Rate);
            double x1 = 0, x2 = 0, y1 = 0, y2 = 0;
            const double q = 0.7071;
            for (int i = 0; i < n && s0 + i < b.D.Length; i++)
            {
                double t = (double)i / Rate;
                double f = Math.Min(Rate * 0.45, f0 * Math.Pow(f1 / f0, t / dur));
                double w0 = 2 * Math.PI * f / Rate, cs = Math.Cos(w0), al = Math.Sin(w0) / (2 * q);
                double b0, b1, b2, a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al;
                switch (type)
                {
                    case Filt.High: b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = (1 + cs) / 2; break;
                    case Filt.Band: b0 = al; b1 = 0; b2 = -al; break;
                    default: b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = (1 - cs) / 2; break;
                }
                double x = rnd.NextDouble() * 2 - 1;
                double y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
                x2 = x1; x1 = x; y2 = y1; y1 = y;
                double env = vol * Math.Pow(0.0001 / vol, t / dur);
                b.D[s0 + i] += (float)(y * env);
            }
        }

        AudioClip Render(string name, int combo, float j)
        {
            var b = new Buf(name == "thunder" ? 2.8f : name == "bell" ? 2.3f : name == "uiConfirm" ? 1.5f : 1.3f);
            switch (name)
            {
                case "uiHover": Noise(b, 0.06f, 0.05f, Filt.Band, 3800 * j, 2400); Tone(b, 1900 * j, 1700, 0.05f, 0.015f, Wave.Triangle); break;
                case "uiConfirm": { float[] fs = { 392, 588, 784 }; for (int k = 0; k < 3; k++) Tone(b, fs[k] * j, fs[k] * 0.995f, 1.4f - k * 0.3f, 0.07f / (k + 1), Wave.Sine, k * 0.004f); Tone(b, 98, 96, 1.2f, 0.05f); break; }
                case "uiOpen": Noise(b, 0.7f, 0.06f, Filt.Band, 900, 2600); Noise(b, 0.5f, 0.03f, Filt.High, 5000, 3000, 0.15f); break;
                case "thunder": Noise(b, 2.4f, 0.5f, Filt.Low, 900, 60); Noise(b, 1.6f, 0.35f, Filt.Low, 300, 40, 0.25f); break;
                case "hit": Noise(b, 0.05f, 0.08f, Filt.High, 2500 * j); break;
                case "crit": Tone(b, 950 * j, 500, 0.07f, 0.07f, Wave.Square); break;
                case "kill": Tone(b, 320 * j, 110, 0.06f, 0.06f, Wave.Triangle); break;
                case "gem": Tone(b, 620 + combo * 45, 900 + combo * 45, 0.05f, 0.08f); break;
                case "gold": Tone(b, 1250 * j, 1250 * j, 0.05f, 0.06f); Tone(b, 1650 * j, 1650 * j, 0.08f, 0.05f, Wave.Sine, 0.05f); break;
                case "levelup": { float[] fs = { 523, 659, 784, 1046 }; for (int k = 0; k < 4; k++) Tone(b, fs[k], fs[k], 0.18f, 0.12f, Wave.Triangle, k * 0.07f); break; }
                case "hurt": Tone(b, 220, 70, 0.18f, 0.18f, Wave.Saw); Noise(b, 0.12f, 0.15f, Filt.Low, 900); break;
                case "explode": Noise(b, 0.35f, 0.3f, Filt.Low, 1200 * j, 80); Tone(b, 110, 40, 0.3f, 0.2f); break;
                case "shoot": Tone(b, 520 * j, 300, 0.05f, 0.035f, Wave.Square); break;
                case "zap": Tone(b, 1500 * j, 180, 0.09f, 0.05f, Wave.Saw); Noise(b, 0.08f, 0.06f, Filt.Band, 3000); break;
                case "chest": { float[] fs = { 392, 523, 659, 784, 1046 }; for (int k = 0; k < 5; k++) Tone(b, fs[k], fs[k] * 1.01f, 0.25f, 0.1f, Wave.Triangle, k * 0.06f); break; }
                case "shrine": foreach (var f in new float[] { 261, 329, 392, 523 }) Tone(b, f, f, 0.9f, 0.06f); break;
                case "boss": Tone(b, 70, 45, 1.2f, 0.3f, Wave.Saw); Noise(b, 1, 0.2f, Filt.Low, 300, 60); break;
                case "dash": Noise(b, 0.18f, 0.12f, Filt.Band, 600, 2400); break;
                case "jump": Tone(b, 300, 520, 0.09f, 0.06f); break;
                case "heal": Tone(b, 500, 950, 0.25f, 0.1f); break;
                case "evolve": { float[] fs = { 261, 392, 523, 659, 784, 1046, 1318 }; for (int k = 0; k < fs.Length; k++) Tone(b, fs[k], fs[k], 0.3f, 0.1f, Wave.Triangle, k * 0.08f); break; }
                case "warn": Tone(b, 880, 880, 0.07f, 0.06f, Wave.Square); Tone(b, 880, 880, 0.07f, 0.06f, Wave.Square, 0.12f); break;
                case "click": Tone(b, 1200, 900, 0.04f, 0.06f, Wave.Square); break;
                case "growl": Tone(b, 95 * j, 55, 0.45f, 0.16f, Wave.Saw); Noise(b, 0.4f, 0.08f, Filt.Low, 400, 120); break;
                case "blink": Tone(b, 1800 * j, 200, 0.18f, 0.05f); Noise(b, 0.15f, 0.06f, Filt.High, 4000, 1500); break;
                case "bell": { float[][] fv = { new[] { 196f, 0.14f }, new[] { 392f, 0.07f }, new[] { 530f, 0.05f }, new[] { 740f, 0.03f } }; foreach (var x in fv) Tone(b, x[0], x[0] * 0.995f, 2.2f, x[1]); break; }
                case "ability": Tone(b, 140, 420, 0.3f, 0.14f, Wave.Triangle); Noise(b, 0.35f, 0.12f, Filt.Band, 300, 2500); break;
                case "altar": Tone(b, 110, 70, 1.2f, 0.15f, Wave.Saw); Tone(b, 220, 220, 1.2f, 0.05f); Tone(b, 233, 233, 1.2f, 0.05f); break;
                case "heartbeat": Tone(b, 62, 40, 0.16f, 0.32f); Tone(b, 58, 36, 0.14f, 0.22f, Wave.Sine, 0.16f); break;
                case "itemGet": { float[] fs = { 523, 659, 784, 1046, 1318, 1568 }; int cnt = Mathf.Min(fs.Length, 2 + combo); for (int k = 0; k < cnt; k++) Tone(b, fs[k], fs[k] * 1.01f, 0.28f, 0.09f, Wave.Triangle, k * 0.07f); break; }
                case "caw": Tone(b, 820, 520, 0.12f, 0.07f, Wave.Saw); Tone(b, 760, 480, 0.14f, 0.06f, Wave.Saw, 0.16f); break;
                case "villainDown": { float[] fs = { 392, 311, 261, 196 }; for (int k = 0; k < 4; k++) Tone(b, fs[k], fs[k] * 0.98f, 0.5f, 0.11f, Wave.Triangle, k * 0.14f); break; }
                default: return null;
            }
            return ToClip(name, b, true);
        }

        static AudioClip ToClip(string name, Buf b, bool trim)
        {
            int len = b.D.Length;
            if (trim)
            {
                while (len > Rate / 20 && Mathf.Abs(b.D[len - 1]) < 1e-4f) len--;
            }
            var data = new float[len];
            // compressor simples (a versão web passa tudo por um DynamicsCompressor)
            for (int i = 0; i < len; i++) data[i] = (float)Math.Tanh(b.D[i] * 1.6) / 1.2f;
            var clip = AudioClip.Create(name, len, 1, Rate, false);
            clip.SetData(data, 0);
            return clip;
        }

        /// <summary>Trilha ambiente em loop (4 acordes de 7,5 s): drone de serra filtrado, sub, coro e sinos.</summary>
        AudioClip RenderMusic()
        {
            float[][] chords = { new[] { 146.8f, 174.6f, 220f }, new[] { 116.5f, 146.8f, 174.6f }, new[] { 98f, 116.5f, 146.8f }, new[] { 110f, 130.8f, 164.8f } };
            const float seg = 7.5f;
            var b = new Buf(seg * chords.Length);
            int n = b.D.Length;
            // drone: duas serras desafinadas em 36,7 Hz num passa-baixa que respira (LFO 0,05 Hz) + sub
            double p1 = 0, p2 = 0, ps = 0, y = 0;
            double inc1 = 36.7 * Math.Pow(2, -7 / 1200.0) / Rate, inc2 = 36.7 * Math.Pow(2, 6 / 1200.0) / Rate;
            for (int i = 0; i < n; i++)
            {
                double t = (double)i / Rate;
                p1 += inc1;
                p2 += inc2;
                ps += 73.4 / Rate;
                double saw = (Osc(Wave.Saw, p1) + Osc(Wave.Saw, p2)) * 0.09;
                double cut = 220 + 120 * Math.Sin(2 * Math.PI * 0.05 * t);
                double a = 1 - Math.Exp(-2 * Math.PI * cut / Rate);
                y += (saw - y) * a;
                b.D[i] += (float)(y + Math.Sin(ps * 2 * Math.PI) * 0.06);
            }
            // coro: cada acorde sobe em 2,5 s e cai até o fim do trecho (com sobreposição para o próximo)
            for (int c = 0; c < chords.Length; c++)
            {
                foreach (var f in chords[c])
                    foreach (var det in new[] { -5f, 5f })
                    {
                        int s0 = (int)(c * seg * Rate);
                        int len = (int)(9 * Rate), rise = (int)(2.5 * Rate);
                        double ph = 0, inc = f * Math.Pow(2, det / 1200.0) / Rate, env = 0.0001;
                        double up = Math.Pow(0.025 / 0.0001, 1.0 / rise), down = Math.Pow(0.0001 / 0.025, 1.0 / (len - rise));
                        for (int i = 0; i < len; i++)
                        {
                            ph += inc;
                            env *= i < rise ? up : down;
                            b.D[(s0 + i) % n] += (float)(Osc(Wave.Triangle, ph) * env);
                        }
                    }
                // sino distante
                float bf = chords[c][c % 3] * 4;
                int bs = (int)((c * seg + 1.5f + c * 0.7f) * Rate);
                double bp = 0, benv = 0.0001;
                int bAtk = Rate / 100, bLen = 4 * Rate;
                double bUp = Math.Pow(0.03 / 0.0001, 1.0 / bAtk), bDown = Math.Pow(0.0001 / 0.03, 1.0 / (bLen - bAtk));
                for (int i = 0; i < bLen; i++)
                {
                    bp += bf / Rate;
                    benv *= i < bAtk ? bUp : bDown;
                    b.D[(bs + i) % n] += (float)(Math.Sin(bp * 2 * Math.PI) * benv);
                }
            }
            // passa-baixa geral em 1,4 kHz
            double z = 0, al = 1 - Math.Exp(-2 * Math.PI * 1400 / Rate);
            for (int i = 0; i < n; i++)
            {
                z += (b.D[i] - z) * al;
                b.D[i] = (float)z;
            }
            return ToClip("music", b, false);
        }
    }
}
