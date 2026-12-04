// Stubs mínimos da API de Editor (UnityEditor) e do URP usados pelos scripts de Editor.
#pragma warning disable
using System;
using UnityEngine;
using Object = UnityEngine.Object;

namespace UnityEngine
{
    public class ScriptableObject : Object { public static T CreateInstance<T>() where T : ScriptableObject => null; }
    public enum ColorSpace { Gamma, Linear }
}

namespace UnityEngine.Rendering
{
    public class RenderPipelineAsset : ScriptableObject { }
    public static class GraphicsSettings { public static RenderPipelineAsset defaultRenderPipeline { get; set; } }
}

namespace UnityEngine
{
    public static partial class QualitySettingsExt { }
}

namespace UnityEngine.Rendering.Universal
{
    public class ScriptableRendererData : ScriptableObject { }
    public sealed class UniversalRendererData : ScriptableRendererData { }
    public sealed class UniversalRenderPipelineAsset : RenderPipelineAsset
    {
        public static UniversalRenderPipelineAsset Create(ScriptableRendererData data = null) => null;
        public float renderScale { get; set; } public bool supportsHDR { get; set; } public int msaaSampleCount { get; set; } public float shadowDistance { get; set; }
    }
}

namespace UnityEditor
{
    [AttributeUsage(AttributeTargets.Class)] public sealed class InitializeOnLoadAttribute : Attribute { }
    [AttributeUsage(AttributeTargets.Method)] public sealed class MenuItem : Attribute { public MenuItem(string p) { } }
    public static class EditorApplication { public static Action delayCall; public static void Exit(int code) { } }
    public static class SessionState { public static bool GetBool(string k, bool d) => d; public static void SetBool(string k, bool v) { } }
    public static class AssetDatabase
    {
        public static T LoadAssetAtPath<T>(string p) where T : Object => null;
        public static void CreateAsset(Object o, string p) { }
        public static void SaveAssets() { }
    }
    public sealed class EditorBuildSettingsScene { public EditorBuildSettingsScene(string p, bool e) { } public string path => ""; }
    public static class EditorBuildSettings { public static EditorBuildSettingsScene[] scenes { get; set; } }
    public sealed class SerializedProperty { public int intValue { get; set; } }
    public sealed class SerializedObject { public SerializedObject(Object o) { } public SerializedProperty FindProperty(string p) => null; public bool ApplyModifiedProperties() => true; }
    public enum WebGLCompressionFormat { Brotli, Gzip, Disabled }
    public sealed class PlayerSettings : Object
    {
        public static string productName { get; set; } public static string companyName { get; set; }
        public static ColorSpace colorSpace { get; set; } public static bool runInBackground { get; set; }
        public static class WebGL
        {
            public static WebGLCompressionFormat compressionFormat { get; set; } public static bool decompressionFallback { get; set; } public static bool dataCaching { get; set; }
        }
    }
    public enum BuildTarget { WebGL }
    [Flags] public enum BuildOptions { None = 0 }
    public struct BuildPlayerOptions { public string[] scenes { get; set; } public string locationPathName { get; set; } public BuildTarget target { get; set; } public BuildOptions options { get; set; } }
    public static class BuildPipeline { public static Build.Reporting.BuildReport BuildPlayer(BuildPlayerOptions o) => null; }
    public class AssetPostprocessor { public string assetPath => ""; public AssetImporter assetImporter => null; }
    public class AssetImporter : Object { }
    public enum TextureImporterType { Default }
    public enum TextureImporterAlphaSource { FromInput }
    public enum TextureImporterNPOTScale { None }
    public enum TextureImporterCompression { Uncompressed }
    public enum TextureImporterFormat { RGBA32 }
    public sealed class TextureImporterPlatformSettings
    {
        public bool overridden { get; set; } public int maxTextureSize { get; set; } public TextureImporterFormat format { get; set; } public TextureImporterCompression textureCompression { get; set; }
    }
    public sealed class TextureImporter : AssetImporter
    {
        public TextureImporterType textureType { get; set; } public bool sRGBTexture { get; set; } public TextureImporterAlphaSource alphaSource { get; set; }
        public bool mipmapEnabled { get; set; } public FilterMode filterMode { get; set; } public int anisoLevel { get; set; } public TextureWrapMode wrapMode { get; set; }
        public TextureImporterNPOTScale npotScale { get; set; } public int maxTextureSize { get; set; } public TextureImporterCompression textureCompression { get; set; }
        public bool crunchedCompression { get; set; }
        public TextureImporterPlatformSettings GetPlatformTextureSettings(string p) => null; public void SetPlatformTextureSettings(TextureImporterPlatformSettings s) { }
    }
    public enum ModelImporterMeshCompression { Off }
    public enum ModelImporterNormals { Import }
    public enum ModelImporterTangents { None }
    public enum ModelImporterMaterialImportMode { None }
    public enum ModelImporterAnimationType { None, Legacy, Generic, Human }
    public enum ModelImporterAvatarSetup { CreateFromThisModel }
    public enum ModelImporterAnimationCompression { Optimal }
    public sealed class ModelImporterClipAnimation { public string name { get; set; } public bool loopTime { get; set; } public bool loopPose { get; set; } }
    public sealed class ModelImporter : AssetImporter
    {
        public float globalScale { get; set; } public bool useFileScale { get; set; } public bool importCameras { get; set; } public bool importLights { get; set; }
        public bool importVisibility { get; set; } public bool importBlendShapes { get; set; } public ModelImporterMeshCompression meshCompression { get; set; }
        public bool isReadable { get; set; } public bool optimizeMeshPolygons { get; set; } public bool optimizeMeshVertices { get; set; }
        public ModelImporterNormals importNormals { get; set; } public ModelImporterTangents importTangents { get; set; }
        public ModelImporterMaterialImportMode materialImportMode { get; set; } public ModelImporterAnimationType animationType { get; set; }
        public ModelImporterAvatarSetup avatarSetup { get; set; } public ModelImporterAnimationCompression animationCompression { get; set; } public bool resampleCurves { get; set; }
        public ModelImporterClipAnimation[] defaultClipAnimations => null; public ModelImporterClipAnimation[] clipAnimations { get; set; }
    }
}

namespace UnityEditor.Build.Reporting
{
    public enum BuildResult { Unknown, Succeeded, Failed, Cancelled }
    public sealed class BuildSummary { public BuildResult result => default; public ulong totalSize => 0; }
    public sealed class BuildReport { public BuildSummary summary => null; }
}

namespace UnityEditor.SceneManagement
{
    public enum NewSceneSetup { EmptyScene, DefaultGameObjects }
    public enum NewSceneMode { Single, Additive }
    public static class EditorSceneManager
    {
        public static UnityEngine.SceneManagement.Scene NewScene(NewSceneSetup s, NewSceneMode m) => default;
        public static bool SaveScene(UnityEngine.SceneManagement.Scene s, string p) => true;
    }
}

namespace UnityEngine.SceneManagement { public struct Scene { } }
