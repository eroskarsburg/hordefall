// Construção da interface em código (uGUI): sem prefabs nem assets, tudo nasce a partir daqui.
// Cores do tema em src/ui/theme.ts.
using System;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace Hordefall.UI
{
    public static class Theme
    {
        public static readonly Color Blood = Hex("#c4001a"), BloodDark = Hex("#5c000e"), HpGhost = Hex("#ffd0b0"), Heal = Hex("#4cff8f"),
            Shield = Hex("#ffd54f"), XpA = Hex("#1b5e7a"), XpB = Hex("#7fd4ff"), Gold = Hex("#ffc94a"), Essence = Hex("#b388ff"), Bone = Hex("#ece2cc"),
            DmgNormal = Color.white, DmgCrit = Hex("#ffb300"), DmgSuper = Hex("#ff3d00"), DmgHeal = Hex("#4cff8f"), DmgPlayer = Hex("#ff1744"),
            Panel = new Color(0.06f, 0.03f, 0.06f, 0.92f), PanelLight = new Color(0.14f, 0.09f, 0.13f, 0.95f), Dim = new Color(0, 0, 0, 0.55f),
            Text = Hex("#e8dcc0"), Muted = Hex("#9e9184"), Primary = Hex("#7a0f1c"), Button = Hex("#2a1a24"), ButtonHover = Hex("#43283a");

        public static Color Hex(string s)
        {
            ColorUtility.TryParseHtmlString(s, out var c);
            return c;
        }
    }

    /// <summary>Envia um callback quando o ponteiro entra (som de hover).</summary>
    public sealed class HoverSound : MonoBehaviour, IPointerEnterHandler
    {
        public Action OnHover;
        public void OnPointerEnter(PointerEventData e) => OnHover?.Invoke();
    }

    public static class UIKit
    {
        static Font font;
        public static Font Font => font != null ? font : font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
        public static Action HoverCb, ClickCb;

        public static RectTransform Rect(Transform parent, string name, Vector2 aMin, Vector2 aMax, Vector2 oMin = default, Vector2 oMax = default)
        {
            var go = new GameObject(name, typeof(RectTransform));
            var rt = (RectTransform)go.transform;
            rt.SetParent(parent, false);
            rt.anchorMin = aMin;
            rt.anchorMax = aMax;
            rt.offsetMin = oMin;
            rt.offsetMax = oMax;
            return rt;
        }

        public static RectTransform Fill(Transform parent, string name = "fill") => Rect(parent, name, Vector2.zero, Vector2.one);

        /// <summary>Retângulo de tamanho fixo ancorado num ponto (pivô no mesmo ponto).</summary>
        public static RectTransform Box(Transform parent, string name, Vector2 anchor, Vector2 pos, Vector2 size)
        {
            var rt = Rect(parent, name, anchor, anchor);
            rt.pivot = anchor;
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            return rt;
        }

        public static Image Panel(RectTransform rt, Color c)
        {
            var img = rt.gameObject.AddComponent<Image>();
            img.color = c;
            return img;
        }

        public static Text Label(Transform parent, string text, int size, Color color, TextAnchor align = TextAnchor.MiddleLeft, FontStyle style = FontStyle.Normal, string name = "label")
        {
            var rt = Fill(parent, name);
            var t = rt.gameObject.AddComponent<Text>();
            t.font = Font;
            t.text = text;
            t.fontSize = size;
            t.color = color;
            t.alignment = align;
            t.fontStyle = style;
            t.supportRichText = true;
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            t.verticalOverflow = VerticalWrapMode.Overflow;
            t.raycastTarget = false;
            var sh = rt.gameObject.AddComponent<Shadow>();
            sh.effectColor = new Color(0.06f, 0.02f, 0.05f, 0.9f);
            sh.effectDistance = new Vector2(1.5f, -1.5f);
            return t;
        }

        /// <summary>Texto num elemento de layout (altura preferida pelo conteúdo).</summary>
        public static Text Line(Transform parent, string text, int size, Color color, TextAnchor align = TextAnchor.MiddleLeft, FontStyle style = FontStyle.Normal, float minH = 0)
        {
            var go = new GameObject("line", typeof(RectTransform));
            go.transform.SetParent(parent, false);
            var t = go.AddComponent<Text>();
            t.font = Font;
            t.text = text;
            t.fontSize = size;
            t.color = color;
            t.alignment = align;
            t.fontStyle = style;
            t.supportRichText = true;
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            t.verticalOverflow = VerticalWrapMode.Overflow;
            t.raycastTarget = false;
            var le = go.AddComponent<LayoutElement>();
            if (minH > 0) le.minHeight = minH;
            return t;
        }

        public static Button Button(Transform parent, string text, Action onClick, bool primary = false, int size = 22, float h = 48, float w = -1, bool interactable = true)
        {
            var go = new GameObject("btn:" + text, typeof(RectTransform));
            go.transform.SetParent(parent, false);
            var img = go.AddComponent<Image>();
            img.color = primary ? Theme.Primary : Theme.Button;
            var b = go.AddComponent<Button>();
            var cb = b.colors;
            cb.normalColor = Color.white;
            cb.highlightedColor = new Color(1.35f, 1.25f, 1.3f);
            cb.pressedColor = new Color(0.8f, 0.7f, 0.75f);
            cb.disabledColor = new Color(0.5f, 0.5f, 0.5f, 0.6f);
            cb.colorMultiplier = 1.4f;
            b.colors = cb;
            b.targetGraphic = img;
            b.interactable = interactable;
            b.onClick.AddListener(() =>
            {
                ClickCb?.Invoke();
                onClick?.Invoke();
            });
            go.AddComponent<HoverSound>().OnHover = () => { if (b.interactable) HoverCb?.Invoke(); };
            var le = go.AddComponent<LayoutElement>();
            le.minHeight = h;
            le.preferredHeight = h;
            if (w > 0) { le.minWidth = w; le.preferredWidth = w; }
            var t = Label(go.transform, text, size, interactable ? Theme.Text : Theme.Muted, TextAnchor.MiddleCenter, FontStyle.Bold);
            t.rectTransform.offsetMin = new Vector2(10, 0);
            t.rectTransform.offsetMax = new Vector2(-10, 0);
            return b;
        }

        public static VerticalLayoutGroup VList(RectTransform rt, float spacing = 8, int pad = 0, TextAnchor align = TextAnchor.UpperCenter, bool expandW = true)
        {
            var v = rt.gameObject.AddComponent<VerticalLayoutGroup>();
            v.spacing = spacing;
            v.padding = new RectOffset(pad, pad, pad, pad);
            v.childAlignment = align;
            v.childControlWidth = true;
            v.childControlHeight = true;
            v.childForceExpandWidth = expandW;
            v.childForceExpandHeight = false;
            return v;
        }

        public static HorizontalLayoutGroup HList(RectTransform rt, float spacing = 8, int pad = 0, TextAnchor align = TextAnchor.MiddleCenter, bool expand = false)
        {
            var h = rt.gameObject.AddComponent<HorizontalLayoutGroup>();
            h.spacing = spacing;
            h.padding = new RectOffset(pad, pad, pad, pad);
            h.childAlignment = align;
            h.childControlWidth = true;
            h.childControlHeight = true;
            h.childForceExpandWidth = expand;
            h.childForceExpandHeight = false;
            return h;
        }

        /// <summary>Grupo de layout como filho (linha horizontal) com altura fixa.</summary>
        public static RectTransform Row(Transform parent, float h, float spacing = 10, TextAnchor align = TextAnchor.MiddleCenter, bool expand = false)
        {
            var go = new GameObject("row", typeof(RectTransform));
            go.transform.SetParent(parent, false);
            var rt = (RectTransform)go.transform;
            HList(rt, spacing, 0, align, expand);
            var le = go.AddComponent<LayoutElement>();
            le.minHeight = h;
            le.preferredHeight = h;
            return rt;
        }

        /// <summary>Área com rolagem vertical; retorna o conteúdo (com VerticalLayoutGroup).</summary>
        public static RectTransform Scroll(RectTransform area, float spacing = 6)
        {
            area.gameObject.AddComponent<RectMask2D>();
            var sr = area.gameObject.AddComponent<ScrollRect>();
            sr.horizontal = false;
            sr.scrollSensitivity = 30;
            sr.movementType = ScrollRect.MovementType.Clamped;
            var content = Rect(area, "content", new Vector2(0, 1), new Vector2(1, 1));
            content.pivot = new Vector2(0.5f, 1);
            VList(content, spacing, 4, TextAnchor.UpperLeft);
            var fit = content.gameObject.AddComponent<ContentSizeFitter>();
            fit.verticalFit = ContentSizeFitter.FitMode.PreferredSize;
            sr.content = content;
            sr.viewport = area;
            return content;
        }

        /// <summary>Barra horizontal: fundo + preenchimento (largura por âncora, sem sprite).</summary>
        public sealed class Bar
        {
            public readonly RectTransform Root, FillRt, GhostRt;
            public Bar(Transform parent, string name, Color bg, Color fill, Color ghost = default)
            {
                Root = Fill(parent, name);
                Panel(Root, bg);
                if (ghost.a > 0)
                {
                    GhostRt = Fill(Root, "ghost");
                    Panel(GhostRt, ghost);
                }
                FillRt = Fill(Root, "fill");
                Panel(FillRt, fill);
            }

            public void Set(float k, float ghost = -1)
            {
                FillRt.anchorMax = new Vector2(Mathf.Clamp01(k), 1);
                if (GhostRt != null && ghost >= 0) GhostRt.anchorMax = new Vector2(Mathf.Clamp01(ghost), 1);
            }
        }

        public static Slider Slider(Transform parent, float min, float max, float value, Action<float> onChange)
        {
            var go = new GameObject("slider", typeof(RectTransform));
            go.transform.SetParent(parent, false);
            var le = go.AddComponent<LayoutElement>();
            le.minWidth = 260;
            le.preferredWidth = 260;
            le.minHeight = 28;
            var bg = Rect(go.transform, "bg", new Vector2(0, 0.35f), new Vector2(1, 0.65f));
            Panel(bg, Theme.Button);
            var area = Rect(go.transform, "fillArea", Vector2.zero, Vector2.one, new Vector2(0, 0), new Vector2(0, 0));
            var fill = Rect(area, "fill", new Vector2(0, 0.35f), new Vector2(0, 0.65f));
            Panel(fill, Theme.Blood);
            var handleArea = Rect(go.transform, "handleArea", Vector2.zero, Vector2.one, new Vector2(8, 0), new Vector2(-8, 0));
            var handle = Rect(handleArea, "handle", new Vector2(0, 0), new Vector2(0, 1));
            handle.sizeDelta = new Vector2(16, 0);
            var himg = Panel(handle, Theme.Bone);
            var s = go.AddComponent<Slider>();
            s.fillRect = fill;
            s.handleRect = handle;
            s.targetGraphic = himg;
            s.minValue = min;
            s.maxValue = max;
            s.value = value;
            s.onValueChanged.AddListener(v => onChange(v));
            return s;
        }
    }
}
