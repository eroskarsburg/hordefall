// Port de src/save/save.ts — progresso salvo em PlayerPrefs (no WebGL vira IndexedDB do navegador).
// JsonUtility não serializa dicionários: mapas viram listas chave/valor.
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Hordefall.Core
{
    [Serializable]
    public sealed class KV
    {
        public string k;
        public double v;
    }

    [Serializable]
    public sealed class KS
    {
        public string k;
        public string v;
    }

    [Serializable]
    public sealed class Options
    {
        public float masterVolume = 0.7f, sfxVolume = 0.8f, musicVolume = 0.5f, uiVolume = 0.7f;
        public float sensitivity = 1;
        public bool invertY;
        public float shake = 1;
        /// <summary>low · medium · high</summary>
        public string quality = "medium";
        public bool damageNumbers = true;
        public bool manualAim;
        /// <summary>Escala de resolução interna (0,5–1).</summary>
        public float renderScale = 1;
        public bool fullscreen;
        /// <summary>Limite de FPS (0 = sem limite).</summary>
        public int fpsCap;
        public float particles = 1;
        public bool showFps;
        public float uiScale = 1;
        public bool reduceFlashes;
        /// <summary>Quadros por segundo da pose do herói (12 = retrô; 0 = suave).</summary>
        public int poseFps = 12;
        /// <summary>Teclas remapeadas: ação → código de tecla (formato da versão web, ex.: KeyW).</summary>
        public List<KS> keys = new List<KS>();
    }

    [Serializable]
    public sealed class Best
    {
        public double seconds, kills, level;
    }

    [Serializable]
    public sealed class Totals
    {
        public double runs, kills, wins;
    }

    [Serializable]
    public sealed class RunLogEntry
    {
        public string at, @char, cause;
        public double seconds, level, stage, acts, kills, nightmare;
    }

    [Serializable]
    public sealed class SaveData
    {
        public int version = SaveSystem.Version;
        public double essence;
        public List<KV> shop = new List<KV>();
        public List<string> unlocked = new List<string>(SaveSystem.FreeHeroes);
        public List<string> achievements = new List<string>();
        public Options options = new Options();
        public Best best = new Best();
        public Totals totals = new Totals();
        /// <summary>Abates acumulados por inimigo (bestiário).</summary>
        public List<KV> bestiary = new List<KV>();
        public int nightmare;
        public int nightmareSel;
        public List<RunLogEntry> runLog = new List<RunLogEntry>();

        public static double Get(List<KV> list, string k)
        {
            foreach (var e in list) if (e.k == k) return e.v;
            return 0;
        }

        public static void Set(List<KV> list, string k, double v)
        {
            foreach (var e in list)
                if (e.k == k)
                {
                    e.v = v;
                    return;
                }
            list.Add(new KV { k = k, v = v });
        }

        public string Key(string action)
        {
            foreach (var e in options.keys) if (e.k == action) return e.v;
            return null;
        }

        public void SetKey(string action, string code)
        {
            options.keys.RemoveAll(e => e.k == action);
            if (code != null) options.keys.Add(new KS { k = action, v = code });
        }
    }

    public static class SaveSystem
    {
        public const int Version = 1;
        /// <summary>Heróis liberados desde o início.</summary>
        public static readonly string[] FreeHeroes = { "kael", "duda", "renato" };
        const string Key = "hordefall.save";

        /// <summary>Preenche campos ausentes de saves antigos.</summary>
        public static SaveData Migrate(SaveData d)
        {
            if (d == null) return new SaveData();
            d.version = Version;
            d.shop = d.shop ?? new List<KV>();
            d.unlocked = d.unlocked ?? new List<string>();
            foreach (var h in FreeHeroes) if (!d.unlocked.Contains(h)) d.unlocked.Add(h);
            d.achievements = d.achievements ?? new List<string>();
            d.options = d.options ?? new Options();
            d.options.keys = d.options.keys ?? new List<KS>();
            d.best = d.best ?? new Best();
            d.totals = d.totals ?? new Totals();
            d.bestiary = d.bestiary ?? new List<KV>();
            d.nightmareSel = Mathf.Min(d.nightmareSel, d.nightmare);
            d.runLog = d.runLog ?? new List<RunLogEntry>();
            if (d.runLog.Count > 30) d.runLog.RemoveRange(0, d.runLog.Count - 30);
            return d;
        }

        public static SaveData Load()
        {
            try
            {
                string s = PlayerPrefs.GetString(Key, "");
                return Migrate(string.IsNullOrEmpty(s) ? null : JsonUtility.FromJson<SaveData>(s));
            }
            catch (Exception e)
            {
                Debug.LogWarning("[hordefall] save inválido, começando do zero: " + e.Message);
                return new SaveData();
            }
        }

        public static void Write(SaveData d)
        {
            try
            {
                PlayerPrefs.SetString(Key, JsonUtility.ToJson(d));
                PlayerPrefs.Save();
            }
            catch (Exception e)
            {
                Debug.LogWarning("[hordefall] não foi possível salvar: " + e.Message);
            }
        }
    }
}
