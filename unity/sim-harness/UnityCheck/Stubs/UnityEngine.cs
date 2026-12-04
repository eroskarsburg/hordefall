// Stubs mínimos da API do Unity (só assinaturas) para checar a compilação fora do editor.
#pragma warning disable
using System;
using System.Collections;
using System.Collections.Generic;

namespace UnityEngine
{
    /// <summary>Existe no UnityEngine real: pega ambiguidade com Hordefall.Sim.Game.Terrain.</summary>
    public class Terrain { }
    public class Object
    {
        public string name { get; set; }
        public static void Destroy(Object o) { }
        public static T Instantiate<T>(T original) where T : Object => original;
        public static T Instantiate<T>(T original, Transform parent, bool worldPositionStays) where T : Object => original;
        public static T FindAnyObjectByType<T>() where T : Object => null;
        public static implicit operator bool(Object o) => o != null;
    }
    public class Component : Object
    {
        public GameObject gameObject => null;
        public Transform transform => null;
        public string tag { get; set; }
        public T GetComponent<T>() => default;
        public T GetComponentInChildren<T>() => default;
        public T[] GetComponentsInChildren<T>(bool includeInactive = false) => null;
    }
    public class Behaviour : Component { public bool enabled { get; set; } public bool isActiveAndEnabled => true; }
    public class MonoBehaviour : Behaviour { }
    public sealed class GameObject : Object
    {
        public GameObject() { }
        public GameObject(string name) { }
        public GameObject(string name, params Type[] components) { }
        public Transform transform => null;
        public string tag { get; set; }
        public bool activeInHierarchy => true;
        public bool activeSelf => true;
        public void SetActive(bool v) { }
        public T AddComponent<T>() where T : Component => default;
        public T GetComponent<T>() => default;
        public T GetComponentInChildren<T>() => default;
        public T[] GetComponentsInChildren<T>(bool includeInactive = false) => null;
    }
    public class Transform : Component, IEnumerable
    {
        public Vector3 position { get; set; }
        public Vector3 localPosition { get; set; }
        public Quaternion rotation { get; set; }
        public Quaternion localRotation { get; set; }
        public Vector3 localScale { get; set; }
        public Transform parent { get; set; }
        public Matrix4x4 localToWorldMatrix => default;
        public Vector3 forward => default;
        public Vector3 right => default;
        public void SetParent(Transform p, bool worldPositionStays) { }
        public void SetParent(Transform p) { }
        public void SetAsFirstSibling() { }
        public void LookAt(Vector3 p) { }
        public IEnumerator GetEnumerator() => null;
        public int childCount => 0;
    }
    public sealed class RectTransform : Transform
    {
        public Vector2 anchorMin { get; set; }
        public Vector2 anchorMax { get; set; }
        public Vector2 offsetMin { get; set; }
        public Vector2 offsetMax { get; set; }
        public Vector2 pivot { get; set; }
        public Vector2 anchoredPosition { get; set; }
        public Vector2 sizeDelta { get; set; }
    }
    public struct Vector2
    {
        public float x, y;
        public Vector2(float x, float y) { this.x = x; this.y = y; }
        public static Vector2 zero => default; public static Vector2 one => new Vector2(1, 1);
        public static Vector2 up => new Vector2(0, 1); public static Vector2 right => new Vector2(1, 0);
        public float magnitude => 0; public Vector2 normalized => this;
        public static float Distance(Vector2 a, Vector2 b) => 0;
        public static Vector2 operator +(Vector2 a, Vector2 b) => a; public static Vector2 operator -(Vector2 a, Vector2 b) => a;
        public static Vector2 operator *(Vector2 a, float b) => a; public static Vector2 operator /(Vector2 a, float b) => a;
        public static implicit operator Vector3(Vector2 v) => default; public static implicit operator Vector2(Vector3 v) => default;
    }
    public struct Vector3
    {
        public float x, y, z;
        public Vector3(float x, float y, float z) { this.x = x; this.y = y; this.z = z; }
        public static Vector3 zero => default; public static Vector3 one => default; public static Vector3 up => default; public static Vector3 down => default;
        public static Vector3 right => default; public static Vector3 left => default; public static Vector3 forward => default; public static Vector3 back => default;
        public float magnitude => 0; public float sqrMagnitude => 0; public Vector3 normalized => this;
        public static Vector3 Cross(Vector3 a, Vector3 b) => a; public static float Dot(Vector3 a, Vector3 b) => 0;
        public static Vector3 Lerp(Vector3 a, Vector3 b, float t) => a; public static float Distance(Vector3 a, Vector3 b) => 0;
        public static Vector3 operator +(Vector3 a, Vector3 b) => a; public static Vector3 operator -(Vector3 a, Vector3 b) => a;
        public static Vector3 operator -(Vector3 a) => a; public static Vector3 operator *(Vector3 a, float b) => a;
        public static Vector3 operator *(float b, Vector3 a) => a; public static Vector3 operator /(Vector3 a, float b) => a;
    }
    public struct Vector4
    {
        public float x, y, z, w;
        public Vector4(float x, float y, float z, float w) { this.x = x; this.y = y; this.z = z; this.w = w; }
        public static Vector4 zero => default; public static Vector4 one => default; public Vector4 normalized => this;
        public static implicit operator Vector4(Color c) => default;
    }
    public struct Quaternion
    {
        public static Quaternion identity => default;
        public static Quaternion Euler(float x, float y, float z) => default;
        public static Quaternion LookRotation(Vector3 f) => default;
        public static Quaternion operator *(Quaternion a, Quaternion b) => a;
    }
    public struct Matrix4x4
    {
        public static Matrix4x4 identity => default;
        public static Matrix4x4 TRS(Vector3 p, Quaternion q, Vector3 s) => default;
        public static Matrix4x4 Translate(Vector3 p) => default;
        public Vector3 MultiplyPoint3x4(Vector3 p) => p;
        public static Matrix4x4 operator *(Matrix4x4 a, Matrix4x4 b) => a;
    }
    public struct Color : IEquatable<Color>
    {
        public float r, g, b, a;
        public Color(float r, float g, float b, float a = 1) { this.r = r; this.g = g; this.b = b; this.a = a; }
        public static Color white => default; public static Color black => default; public static Color clear => default;
        public float maxColorComponent => 0;
        public static Color Lerp(Color a, Color b, float t) => a;
        public static Color operator *(Color a, float b) => a; public static Color operator *(Color a, Color b) => a;
        public static Color operator +(Color a, Color b) => a;
        public static bool operator ==(Color a, Color b) => true; public static bool operator !=(Color a, Color b) => false;
        public bool Equals(Color o) => true; public override bool Equals(object o) => true; public override int GetHashCode() => 0;
        public static implicit operator Color(Color32 c) => default;
    }
    public struct Color32
    {
        public byte r, g, b, a;
        public Color32(byte r, byte g, byte b, byte a) { this.r = r; this.g = g; this.b = b; this.a = a; }
        public static implicit operator Color32(Color c) => default;
    }
    public struct Bounds
    {
        public Bounds(Vector3 c, Vector3 s) { }
        public Vector3 center => default; public Vector3 size => default; public Vector3 min => default; public Vector3 max => default;
        public void Encapsulate(Bounds b) { }
    }
    public struct Rect { }
    public class RectOffset { public RectOffset(int l, int r, int t, int b) { } }
    public static class Mathf
    {
        public const float PI = 3.14159265f, Rad2Deg = 57.29578f, Deg2Rad = 0.0174532924f;
        public static float Sin(float f) => 0; public static float Cos(float f) => 0; public static float Sqrt(float f) => 0;
        public static float Abs(float f) => 0; public static int Abs(int f) => 0; public static float Pow(float a, float b) => 0; public static float Exp(float f) => 0;
        public static float Floor(float f) => 0; public static int CeilToInt(float f) => 0; public static int RoundToInt(float f) => 0;
        public static float Min(float a, float b) => 0; public static int Min(int a, int b) => 0; public static float Max(float a, float b) => 0;
        public static int Max(int a, int b) => 0; public static float Max(params float[] v) => 0;
        public static float Clamp(float v, float a, float b) => 0; public static int Clamp(int v, int a, int b) => 0; public static float Clamp01(float v) => 0;
        public static float Lerp(float a, float b, float t) => 0; public static float Repeat(float t, float l) => 0;
    }
    public static class Random
    {
        public static float value => 0; public static float Range(float a, float b) => 0; public static int Range(int a, int b) => 0;
        public static Vector3 onUnitSphere => default; public static Vector3 insideUnitSphere => default;
    }
    public static class Time { public static float deltaTime => 0; public static float unscaledDeltaTime => 0; public static float unscaledTime => 0; }
    public static class Screen { public static bool fullScreen { get; set; } public static int width => 0; public static int height => 0; }
    public static class Application { public static int targetFrameRate { get; set; } public static void Quit() { } public static bool isBatchMode => false; }
    public static class QualitySettings
    {
        public static int vSyncCount { get; set; } public static string[] names => null;
        public static void SetQualityLevel(int i, bool expensive) { } public static UnityEngine.Rendering.RenderPipelineAsset renderPipeline { get; set; }
    }
    public static class ScalableBufferManager { public static void ResizeBuffers(float w, float h) { } }
    public static class Debug { public static void Log(object o) { } public static void LogWarning(object o) { } }
    public static class PlayerPrefs { public static string GetString(string k, string d) => d; public static void SetString(string k, string v) { } public static void Save() { } }
    public static class JsonUtility { public static T FromJson<T>(string s) => default; public static string ToJson(object o) => ""; }
    public static class ColorUtility { public static bool TryParseHtmlString(string s, out Color c) { c = default; return true; } public static string ToHtmlStringRGB(Color c) => ""; }
    public enum CursorLockMode { None, Locked, Confined }
    public static class Cursor { public static CursorLockMode lockState { get; set; } public static bool visible { get; set; } }
    public static class Resources
    {
        public static T Load<T>(string p) where T : Object => null;
        public static T[] LoadAll<T>(string p) where T : Object => null;
        public static T GetBuiltinResource<T>(string p) where T : Object => null;
        public static T[] FindObjectsOfTypeAll<T>() where T : Object => null;
    }
    public enum RuntimeInitializeLoadType { AfterSceneLoad, BeforeSceneLoad }
    [AttributeUsage(AttributeTargets.Method)] public sealed class RuntimeInitializeOnLoadMethodAttribute : Attribute { public RuntimeInitializeOnLoadMethodAttribute(RuntimeInitializeLoadType t) { } }
    [AttributeUsage(AttributeTargets.Class)] public sealed class DisallowMultipleComponent : Attribute { }
    [AttributeUsage(AttributeTargets.Class, AllowMultiple = true)] public sealed class RequireComponent : Attribute { public RequireComponent(Type t) { } }
    [AttributeUsage(AttributeTargets.Field)] public sealed class TooltipAttribute : Attribute { public TooltipAttribute(string s) { } }
    [AttributeUsage(AttributeTargets.Field)] public sealed class RangeAttribute : Attribute { public RangeAttribute(float a, float b) { } }
    [AttributeUsage(AttributeTargets.Field)] public sealed class HeaderAttribute : Attribute { public HeaderAttribute(string s) { } }
    [AttributeUsage(AttributeTargets.Field)] public sealed class SerializeField : Attribute { }

    public class Shader : Object
    {
        public static Shader Find(string n) => null;
        public static void SetGlobalColor(string n, Color c) { }
        public static void SetGlobalVector(string n, Vector4 v) { }
        public static void SetGlobalFloat(string n, float v) { }
    }
    public class Texture : Object { public FilterMode filterMode { get; set; } public TextureWrapMode wrapMode { get; set; } }
    public enum TextureFormat { RGBA32, ARGB32 }
    public enum FilterMode { Point, Bilinear, Trilinear }
    public enum TextureWrapMode { Repeat, Clamp }
    public sealed class Texture2D : Texture
    {
        public Texture2D(int w, int h, TextureFormat f, bool mip) { }
        public void SetPixels(Color[] c) { } public void SetPixels32(Color32[] c) { } public void Apply() { }
    }
    public class Material : Object
    {
        public Material(Shader s) { }
        public bool enableInstancing { get; set; }
        public int renderQueue { get; set; }
        public Texture mainTexture { get; set; }
        public void SetColor(string n, Color c) { } public Color GetColor(string n) => default;
        public void SetTexture(string n, Texture t) { } public Texture GetTexture(string n) => null;
        public void SetFloat(string n, float v) { } public bool HasProperty(string n) => false;
    }
    public sealed class MaterialPropertyBlock
    {
        public void SetVectorArray(string n, Vector4[] v) { } public void SetFloatArray(string n, float[] v) { }
        public void SetColor(string n, Color c) { } public void SetFloat(string n, float f) { }
    }
    public sealed class Mesh : Object
    {
        public Rendering.IndexFormat indexFormat { get; set; }
        public int subMeshCount => 1;
        public Vector3[] vertices { get; set; } public Color[] colors { get; set; } public int[] triangles { get; set; }
        public void SetVertices(List<Vector3> v) { } public void SetNormals(List<Vector3> v) { } public void SetColors(List<Color> v) { }
        public void SetUVs(int ch, List<Vector2> v) { } public void SetTriangles(List<int> t, int sub) { }
        public void RecalculateBounds() { } public void RecalculateNormals() { }
    }
    public sealed class MeshFilter : Component { public Mesh sharedMesh { get; set; } }
    public class Renderer : Component
    {
        public bool enabled { get; set; } public Material sharedMaterial { get; set; } public Material[] sharedMaterials { get; set; }
        public Bounds bounds => default; public bool isVisible => true;
        public Rendering.ShadowCastingMode shadowCastingMode { get; set; }
    }
    public sealed class MeshRenderer : Renderer { }
    public enum SkinQuality { Auto, Bone1, Bone2, Bone4 }
    public sealed class SkinnedMeshRenderer : Renderer
    {
        public bool updateWhenOffscreen { get; set; } public SkinQuality quality { get; set; }
        public void BakeMesh(Mesh m, bool useScale) { }
    }
    public struct RenderParams
    {
        public RenderParams(Material m) { matProps = null; shadowCastingMode = default; receiveShadows = false; }
        public MaterialPropertyBlock matProps; public Rendering.ShadowCastingMode shadowCastingMode; public bool receiveShadows;
    }
    public static class Graphics
    {
        public static void RenderMesh(in RenderParams rp, Mesh m, int sub, Matrix4x4 obj, Matrix4x4? prev = null) { }
        public static void RenderMeshInstanced<T>(in RenderParams rp, Mesh m, int sub, T[] data, int count = -1, int start = 0) where T : unmanaged { }
    }
    public enum CameraClearFlags { Skybox, SolidColor, Depth, Nothing }
    public sealed class Camera : Behaviour
    {
        public float nearClipPlane { get; set; } public float farClipPlane { get; set; } public float fieldOfView { get; set; }
        public CameraClearFlags clearFlags { get; set; } public Color backgroundColor { get; set; }
        public Vector3 WorldToScreenPoint(Vector3 p) => p;
    }
    public sealed class AudioListener : Behaviour { }
    public sealed class AudioClip : Object
    {
        public static AudioClip Create(string n, int len, int ch, int freq, bool stream) => null;
        public bool SetData(float[] d, int off) => true; public float length => 0;
    }
    public sealed class AudioSource : Behaviour
    {
        public bool playOnAwake { get; set; } public bool loop { get; set; } public float spatialBlend { get; set; }
        public float volume { get; set; } public AudioClip clip { get; set; }
        public void Play() { } public void PlayOneShot(AudioClip c) { }
    }
    public sealed class AnimationClip : Object { public float length => 0; public void SampleAnimation(GameObject go, float t) { } }
    public sealed class AnimationState { public AnimationClip clip => null; }
    public sealed class Animation : Behaviour, IEnumerable { public IEnumerator GetEnumerator() => null; }
    public enum AnimatorCullingMode { AlwaysAnimate, CullUpdateTransforms, CullCompletely }
    public enum AnimatorControllerParameterType { Float = 1, Int = 3, Bool = 4, Trigger = 9 }
    public sealed class AnimatorControllerParameter { public int nameHash => 0; public AnimatorControllerParameterType type => default; public string name => ""; }
    public sealed class Animator : Behaviour
    {
        public bool applyRootMotion { get; set; } public AnimatorCullingMode cullingMode { get; set; }
        public AnimatorControllerParameter[] parameters => null;
        public static int StringToHash(string s) => 0;
        public void Rebind() { } public void Update(float dt) { }
        public void SetFloat(int h, float v) { } public void SetBool(int h, bool v) { } public void SetTrigger(int h) { }
    }
    public sealed class AnimationCurve { public static AnimationCurve Linear(float a, float b, float c, float d) => null; }
    public struct GradientColorKey { public GradientColorKey(Color c, float t) { } }
    public struct GradientAlphaKey { public GradientAlphaKey(float a, float t) { } }
    public sealed class Gradient { public void SetKeys(GradientColorKey[] c, GradientAlphaKey[] a) { } }
    public enum ParticleSystemSimulationSpace { Local, World }
    public enum ParticleSystemStopBehavior { StopEmittingAndClear, StopEmitting }
    public enum ParticleSystemRenderMode { Billboard }
    public sealed class ParticleSystem : Component
    {
        public struct MinMaxCurve
        {
            public MinMaxCurve(float c) { } public MinMaxCurve(float m, AnimationCurve c) { }
            public static implicit operator MinMaxCurve(float f) => default;
        }
        public struct MinMaxGradient { public static implicit operator MinMaxGradient(Gradient g) => default; public static implicit operator MinMaxGradient(Color c) => default; }
        public struct MainModule
        {
            public bool loop { get; set; } public bool playOnAwake { get; set; } public int maxParticles { get; set; }
            public ParticleSystemSimulationSpace simulationSpace { get; set; } public MinMaxCurve gravityModifier { get; set; } public MinMaxCurve startLifetime { get; set; }
        }
        public struct EmissionModule { public bool enabled { get; set; } }
        public struct ShapeModule { public bool enabled { get; set; } }
        public struct ColorOverLifetimeModule { public bool enabled { get; set; } public MinMaxGradient color { get; set; } }
        public struct SizeOverLifetimeModule { public bool enabled { get; set; } public MinMaxCurve size { get; set; } }
        public struct EmitParams
        {
            public Vector3 position { get; set; } public Vector3 velocity { get; set; } public Color32 startColor { get; set; }
            public float startSize { get; set; } public float startLifetime { get; set; }
        }
        public MainModule main => default; public EmissionModule emission => default; public ShapeModule shape => default;
        public ColorOverLifetimeModule colorOverLifetime => default; public SizeOverLifetimeModule sizeOverLifetime => default;
        public int particleCount => 0;
        public void Stop(bool children, ParticleSystemStopBehavior b) { } public void Play() { } public void Clear() { }
        public void Emit(EmitParams p, int count) { }
    }
    public sealed class ParticleSystemRenderer : Renderer { public ParticleSystemRenderMode renderMode { get; set; } }
    public sealed class LineRenderer : Renderer
    {
        public float widthMultiplier { get; set; } public int positionCount { get; set; } public bool useWorldSpace { get; set; }
        public Color startColor { get; set; } public Color endColor { get; set; }
        public void SetPosition(int i, Vector3 p) { }
    }
    public enum RenderMode { ScreenSpaceOverlay, ScreenSpaceCamera, WorldSpace }
    public sealed class Canvas : Behaviour { public RenderMode renderMode { get; set; } public int sortingOrder { get; set; } }
    public sealed class Font : Object { }
    public enum FontStyle { Normal, Bold, Italic, BoldAndItalic }
    public enum TextAnchor { UpperLeft, UpperCenter, UpperRight, MiddleLeft, MiddleCenter, MiddleRight, LowerLeft, LowerCenter, LowerRight }
    public enum HorizontalWrapMode { Wrap, Overflow }
    public enum VerticalWrapMode { Truncate, Overflow }
}

namespace UnityEngine.Rendering
{
    public enum ShadowCastingMode { Off, On, TwoSided, ShadowsOnly }
    public enum BlendMode { Zero = 0, One = 1, DstColor = 2, SrcColor = 3, OneMinusDstColor = 4, SrcAlpha = 5, OneMinusSrcColor = 6, DstAlpha = 7, OneMinusDstAlpha = 8, SrcAlphaSaturate = 9, OneMinusSrcAlpha = 10 }
    public enum IndexFormat { UInt16, UInt32 }
}

namespace UnityEngine.Events
{
    public class UnityEvent { public void AddListener(Action a) { } }
    public class UnityEvent<T> { public void AddListener(Action<T> a) { } }
}

namespace UnityEngine.EventSystems
{
    public class UIBehaviour : MonoBehaviour { }
    public sealed class EventSystem : UIBehaviour { }
    public class BaseInputModule : UIBehaviour { }
    public sealed class PointerEventData { }
    public interface IPointerEnterHandler { void OnPointerEnter(PointerEventData e); }
}

namespace UnityEngine.UI
{
    using UnityEngine.EventSystems;
    public sealed class CanvasScaler : UIBehaviour
    {
        public enum ScaleMode { ConstantPixelSize, ScaleWithScreenSize, ConstantPhysicalSize }
        public ScaleMode uiScaleMode { get; set; } public Vector2 referenceResolution { get; set; } public float matchWidthOrHeight { get; set; }
    }
    public sealed class GraphicRaycaster : UIBehaviour { }
    public abstract class Graphic : UIBehaviour
    {
        public Color color { get; set; } public bool raycastTarget { get; set; }
        public RectTransform rectTransform => null;
    }
    public abstract class MaskableGraphic : Graphic { }
    public sealed class Image : MaskableGraphic { }
    public sealed class RawImage : MaskableGraphic { public Texture texture { get; set; } }
    public sealed class Text : MaskableGraphic
    {
        public Font font { get; set; } public string text { get; set; } public int fontSize { get; set; } public TextAnchor alignment { get; set; }
        public FontStyle fontStyle { get; set; } public bool supportRichText { get; set; }
        public HorizontalWrapMode horizontalOverflow { get; set; } public VerticalWrapMode verticalOverflow { get; set; }
    }
    public sealed class Shadow : UIBehaviour { public Color effectColor { get; set; } public Vector2 effectDistance { get; set; } }
    public struct ColorBlock
    {
        public Color normalColor { get; set; } public Color highlightedColor { get; set; } public Color pressedColor { get; set; }
        public Color disabledColor { get; set; } public float colorMultiplier { get; set; }
    }
    public class Selectable : UIBehaviour { public ColorBlock colors { get; set; } public Graphic targetGraphic { get; set; } public bool interactable { get; set; } }
    public sealed class Button : Selectable
    {
        public sealed class ButtonClickedEvent : UnityEngine.Events.UnityEvent { }
        public ButtonClickedEvent onClick { get; } = new ButtonClickedEvent();
    }
    public sealed class Slider : Selectable
    {
        public sealed class SliderEvent : UnityEngine.Events.UnityEvent<float> { }
        public RectTransform fillRect { get; set; } public RectTransform handleRect { get; set; }
        public float minValue { get; set; } public float maxValue { get; set; } public float value { get; set; }
        public SliderEvent onValueChanged { get; } = new SliderEvent();
    }
    public sealed class LayoutElement : UIBehaviour
    {
        public float minWidth { get; set; } public float minHeight { get; set; } public float preferredWidth { get; set; }
        public float preferredHeight { get; set; } public float flexibleHeight { get; set; } public float flexibleWidth { get; set; }
    }
    public abstract class HorizontalOrVerticalLayoutGroup : UIBehaviour
    {
        public float spacing { get; set; } public RectOffset padding { get; set; } public TextAnchor childAlignment { get; set; }
        public bool childControlWidth { get; set; } public bool childControlHeight { get; set; }
        public bool childForceExpandWidth { get; set; } public bool childForceExpandHeight { get; set; }
    }
    public sealed class VerticalLayoutGroup : HorizontalOrVerticalLayoutGroup { }
    public sealed class HorizontalLayoutGroup : HorizontalOrVerticalLayoutGroup { }
    public sealed class ContentSizeFitter : UIBehaviour
    {
        public enum FitMode { Unconstrained, MinSize, PreferredSize }
        public FitMode verticalFit { get; set; }
    }
    public sealed class ScrollRect : UIBehaviour
    {
        public enum MovementType { Unrestricted, Elastic, Clamped }
        public bool horizontal { get; set; } public float scrollSensitivity { get; set; } public MovementType movementType { get; set; }
        public RectTransform content { get; set; } public RectTransform viewport { get; set; }
    }
    public sealed class RectMask2D : UIBehaviour { }
}

namespace UnityEngine.InputSystem
{
    using UnityEngine.InputSystem.Controls;
    public enum Key
    {
        None, Space, Enter, Tab, Backquote, Quote, Semicolon, Comma, Period, Slash, Backslash, LeftBracket, RightBracket, Minus, Equals,
        A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, W, X, Y, Z,
        Digit1, Digit2, Digit3, Digit4, Digit5, Digit6, Digit7, Digit8, Digit9, Digit0,
        LeftShift, RightShift, LeftAlt, RightAlt, LeftCtrl, RightCtrl, LeftMeta, RightMeta, ContextMenu, Escape,
        LeftArrow, RightArrow, UpArrow, DownArrow, Backspace, PageDown, PageUp, Home, End, Insert, Delete, CapsLock, NumLock, PrintScreen, ScrollLock, Pause,
        NumpadEnter, NumpadDivide, NumpadMultiply, NumpadPlus, NumpadMinus, NumpadPeriod, NumpadEquals, Numpad0, Numpad1, Numpad2, Numpad3, Numpad4, Numpad5, Numpad6, Numpad7, Numpad8, Numpad9,
        F1, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F12,
    }
    public class InputDevice { }
    public sealed class Keyboard : InputDevice
    {
        public static Keyboard current => null;
        public KeyControl this[Key k] => null;
        public IReadOnlyList<KeyControl> allKeys => null;
    }
    public sealed class Mouse : InputDevice
    {
        public static Mouse current => null;
        public Vector2Control delta => null; public Vector2Control scroll => null; public ButtonControl leftButton => null;
    }
    public sealed class Gamepad : InputDevice
    {
        public static Gamepad current => null;
        public ButtonControl buttonSouth => null; public ButtonControl buttonEast => null; public ButtonControl buttonWest => null; public ButtonControl buttonNorth => null;
        public ButtonControl leftShoulder => null; public ButtonControl rightShoulder => null; public ButtonControl startButton => null; public ButtonControl selectButton => null;
        public ButtonControl rightTrigger => null;
        public StickControl leftStick => null; public StickControl rightStick => null;
        public DpadControl dpad => null;
    }
}

namespace UnityEngine.InputSystem.Controls
{
    public class ButtonControl { public bool isPressed => false; public bool wasPressedThisFrame => false; }
    public sealed class KeyControl : ButtonControl { public UnityEngine.InputSystem.Key keyCode => default; }
    public class Vector2Control { public Vector2 ReadValue() => default; }
    public sealed class StickControl : Vector2Control { }
    public sealed class DpadControl : Vector2Control { public ButtonControl left => null; public ButtonControl right => null; public ButtonControl up => null; public ButtonControl down => null; }
}

namespace UnityEngine.InputSystem.UI
{
    public sealed class InputSystemUIInputModule : UnityEngine.EventSystems.BaseInputModule { }
}
