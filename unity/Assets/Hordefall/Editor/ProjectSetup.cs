// Configuração automática do projeto na primeira abertura (e no build do CI):
//  - cena Assets/Hordefall/Scenes/Main.unity (vazia: o GameManager nasce sozinho) nas Build Settings;
//  - Input System ativo (os dois backends, para o uGUI e o código novo);
//  - URP: cria o asset do pipeline e o renderer, se ainda não houver (os shaders do jogo funcionam
//    tanto no URP quanto no Built-in, então uma falha aqui não deixa o jogo rosa);
//  - WebGL: compressão Gzip com fallback de descompressão, espaço de cor Gamma (as cores do conteúdo
//    são sRGB, como na versão web), nome do produto.
// Menu: Hordefall → Configurar projeto. Build: Hordefall → Build WebGL (ou BuildScript.BuildWebGL no CI).
using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Hordefall.EditorTools
{
    [InitializeOnLoad]
    public static class ProjectSetup
    {
        public const string ScenePath = "Assets/Hordefall/Scenes/Main.unity";
        const string UrpDir = "Assets/Hordefall/Settings";
        const string Marker = "Hordefall.SetupDone.v1";

        static ProjectSetup()
        {
            EditorApplication.delayCall += () =>
            {
                if (!SessionState.GetBool(Marker, false) && (!File.Exists(ScenePath) || GraphicsSettings.defaultRenderPipeline == null))
                    Run();
                SessionState.SetBool(Marker, true);
            };
        }

        [MenuItem("Hordefall/Configurar projeto")]
        public static void Run()
        {
            try { EnsureScene(); } catch (Exception e) { Debug.LogWarning("[Hordefall] cena: " + e.Message); }
            try { EnableInputSystem(); } catch (Exception e) { Debug.LogWarning("[Hordefall] Input System: " + e.Message); }
            try { EnsureUrp(); } catch (Exception e) { Debug.LogWarning("[Hordefall] URP não configurado (o jogo usa o pipeline Built-in): " + e.Message); }
            try { PlayerSetup(); } catch (Exception e) { Debug.LogWarning("[Hordefall] Player Settings: " + e.Message); }
            AssetDatabase.SaveAssets();
            Debug.Log("[Hordefall] projeto configurado. Aperte Play em " + ScenePath);
        }

        static void EnsureScene()
        {
            if (!File.Exists(ScenePath))
            {
                Directory.CreateDirectory(Path.GetDirectoryName(ScenePath));
                var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                EditorSceneManager.SaveScene(scene, ScenePath);
            }
            var scenes = EditorBuildSettings.scenes.ToList();
            if (!scenes.Any(s => s.path == ScenePath))
            {
                scenes.Insert(0, new EditorBuildSettingsScene(ScenePath, true));
                EditorBuildSettings.scenes = scenes.ToArray();
            }
        }

        /// <summary>activeInputHandler: 0 antigo, 1 Input System, 2 ambos (não há API pública; edita o asset).</summary>
        static void EnableInputSystem()
        {
            var ps = Resources.FindObjectsOfTypeAll<PlayerSettings>().FirstOrDefault();
            if (ps == null) return;
            var so = new SerializedObject(ps);
            var prop = so.FindProperty("activeInputHandler");
            if (prop != null && prop.intValue != 2)
            {
                prop.intValue = 2;
                so.ApplyModifiedProperties();
                Debug.Log("[Hordefall] Input System ativado (reinicie o editor se o Unity pedir).");
            }
        }

        static void EnsureUrp()
        {
            if (GraphicsSettings.defaultRenderPipeline != null) return;
            Directory.CreateDirectory(UrpDir);
            var rendererPath = UrpDir + "/Hordefall_Renderer.asset";
            var assetPath = UrpDir + "/Hordefall_URP.asset";
            var data = AssetDatabase.LoadAssetAtPath<UniversalRendererData>(rendererPath);
            if (data == null)
            {
                data = ScriptableObject.CreateInstance<UniversalRendererData>();
                AssetDatabase.CreateAsset(data, rendererPath);
            }
            var urp = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(assetPath);
            if (urp == null)
            {
                urp = UniversalRenderPipelineAsset.Create(data);
                urp.renderScale = 1;
                urp.supportsHDR = false;
                urp.msaaSampleCount = 1;
                urp.shadowDistance = 0;
                AssetDatabase.CreateAsset(urp, assetPath);
            }
            GraphicsSettings.defaultRenderPipeline = urp;
            for (int i = 0; i < QualitySettings.names.Length; i++)
            {
                QualitySettings.SetQualityLevel(i, false);
                QualitySettings.renderPipeline = urp;
            }
            Debug.Log("[Hordefall] URP configurado: " + assetPath);
        }

        static void PlayerSetup()
        {
            PlayerSettings.productName = "Hordefall";
            PlayerSettings.companyName = "Hordefall";
            PlayerSettings.colorSpace = ColorSpace.Gamma;
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Gzip;
            PlayerSettings.WebGL.decompressionFallback = true;
            PlayerSettings.WebGL.dataCaching = true;
            PlayerSettings.runInBackground = false;
        }
    }

    public static class BuildScript
    {
        [MenuItem("Hordefall/Build WebGL")]
        public static void BuildWebGL()
        {
            ProjectSetup.Run();
            var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
            {
                scenes = new[] { ProjectSetup.ScenePath },
                locationPathName = "build/WebGL",
                target = BuildTarget.WebGL,
                options = BuildOptions.None,
            });
            Debug.Log($"[Hordefall] build WebGL: {report.summary.result}, {report.summary.totalSize / (1024 * 1024)} MB");
            if (report.summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded && Application.isBatchMode) EditorApplication.Exit(1);
        }
    }
}
