// Port de src/core/input.ts com o Input System: teclado, mouse (cursor travado) e gamepad.
// Ações "pressionadas" acumulam até serem consumidas (Take), como na versão web.
using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;

namespace Hordefall.Core
{
    public sealed class InputReader
    {
        /// <summary>Ações remapeáveis (Configurações → Controles) e suas teclas padrão (códigos da versão web).</summary>
        public static readonly (string id, string label, string key)[] Bindable =
        {
            ("up", "Mover para frente", "KeyW"), ("down", "Mover para trás", "KeyS"), ("left", "Mover para a esquerda", "KeyA"),
            ("right", "Mover para a direita", "KeyD"), ("jump", "Pular", "Space"), ("dash", "Dash / deslizar", "ShiftLeft"),
            ("slide", "Deslizar", "KeyC"), ("ability", "Habilidade", "KeyF"), ("interact", "Interagir", "KeyE"),
            ("toggleAim", "Alternar mira", "KeyQ"), ("pause", "Pausar", "KeyP"),
        };

        static readonly Dictionary<string, string> FixedKeys = new Dictionary<string, string>
        {
            ["ShiftRight"] = "dash", ["Escape"] = "pause", ["KeyM"] = "map", ["F3"] = "debug", ["Digit1"] = "pick1", ["Digit2"] = "pick2", ["Digit3"] = "pick3",
            ["KeyR"] = "reroll", ["KeyX"] = "skip", ["ArrowLeft"] = "left", ["ArrowRight"] = "right", ["Enter"] = "confirm",
        };

        readonly Dictionary<string, string> bind = new Dictionary<string, string>();
        readonly Dictionary<string, List<Key>> actionKeys = new Dictionary<string, List<Key>>();
        readonly HashSet<string> edges = new HashSet<string>();
        public float MouseDX, MouseDY, Wheel, PadLookX, PadLookY;
        public bool UsingPad;
        public bool Locked { get; private set; }

        public InputReader() => SetBindings(new SaveData());

        /// <summary>Converte um código de tecla da web (KeyW, Digit1, ShiftLeft…) para o Key do Input System.</summary>
        public static Key ToKey(string code)
        {
            if (string.IsNullOrEmpty(code)) return Key.None;
            if (code.StartsWith("Key") && code.Length == 4 && Enum.TryParse(code.Substring(3), out Key k)) return k;
            if (code.StartsWith("Digit") && Enum.TryParse("Digit" + code.Substring(5), out k)) return k;
            switch (code)
            {
                case "ShiftLeft": return Key.LeftShift;
                case "ShiftRight": return Key.RightShift;
                case "ControlLeft": return Key.LeftCtrl;
                case "ControlRight": return Key.RightCtrl;
                case "AltLeft": return Key.LeftAlt;
                case "AltRight": return Key.RightAlt;
                case "ArrowLeft": return Key.LeftArrow;
                case "ArrowRight": return Key.RightArrow;
                case "ArrowUp": return Key.UpArrow;
                case "ArrowDown": return Key.DownArrow;
            }
            return Enum.TryParse(code, out k) ? k : Key.None;
        }

        /// <summary>Código web de uma tecla (para salvar o remapeamento).</summary>
        public static string FromKey(Key k)
        {
            if (k >= Key.A && k <= Key.Z) return "Key" + k;
            if (k >= Key.Digit1 && k <= Key.Digit0) return k.ToString();
            switch (k)
            {
                case Key.LeftShift: return "ShiftLeft";
                case Key.RightShift: return "ShiftRight";
                case Key.LeftCtrl: return "ControlLeft";
                case Key.RightCtrl: return "ControlRight";
                case Key.LeftAlt: return "AltLeft";
                case Key.RightAlt: return "AltRight";
                case Key.LeftArrow: return "ArrowLeft";
                case Key.RightArrow: return "ArrowRight";
                case Key.UpArrow: return "ArrowUp";
                case Key.DownArrow: return "ArrowDown";
            }
            return k.ToString();
        }

        public string Binding(string id) => bind.TryGetValue(id, out var v) ? v : "";

        public void SetBindings(SaveData save)
        {
            actionKeys.Clear();
            foreach (var (id, _, key) in Bindable)
            {
                string code = save.Key(id) ?? key;
                bind[id] = code;
                Add(id, ToKey(code));
            }
            foreach (var kv in FixedKeys) Add(kv.Value, ToKey(kv.Key));
            // as setas também movem (como na web)
            Add("up", Key.UpArrow);
            Add("down", Key.DownArrow);
        }

        void Add(string action, Key k)
        {
            if (k == Key.None) return;
            if (!actionKeys.TryGetValue(action, out var l)) actionKeys[action] = l = new List<Key>();
            if (!l.Contains(k)) l.Add(k);
        }

        bool Held(string action)
        {
            var kb = Keyboard.current;
            if (kb == null || !actionKeys.TryGetValue(action, out var l)) return false;
            foreach (var k in l) if (kb[k].isPressed) return true;
            return false;
        }

        public void Lock()
        {
            Locked = true;
            Cursor.lockState = CursorLockMode.Locked;
            Cursor.visible = false;
        }

        public void Unlock()
        {
            Locked = false;
            Cursor.lockState = CursorLockMode.None;
            Cursor.visible = true;
        }

        /// <summary>Lê o quadro: bordas de teclas/botões viram ações pendentes; mouse e sticks acumulam.</summary>
        public void Poll()
        {
            var kb = Keyboard.current;
            if (kb != null)
                foreach (var kv in actionKeys)
                    foreach (var k in kv.Value)
                        if (kb[k].wasPressedThisFrame)
                        {
                            edges.Add(kv.Key);
                            UsingPad = false;
                        }
            var mouse = Mouse.current;
            if (mouse != null)
            {
                if (Locked)
                {
                    var d = mouse.delta.ReadValue();
                    MouseDX += d.x;
                    MouseDY += -d.y;
                }
                Wheel += -mouse.scroll.ReadValue().y / 120f;
            }
            var pad = Gamepad.current;
            PadLookX = PadLookY = 0;
            if (pad != null)
            {
                void E(UnityEngine.InputSystem.Controls.ButtonControl b, string a)
                {
                    if (b.wasPressedThisFrame) { edges.Add(a); UsingPad = true; }
                }
                E(pad.buttonSouth, "jump"); E(pad.buttonEast, "dash"); E(pad.rightShoulder, "dash"); E(pad.buttonWest, "interact");
                E(pad.leftShoulder, "ability"); E(pad.startButton, "pause"); E(pad.buttonNorth, "reroll"); E(pad.dpad.left, "left");
                E(pad.dpad.right, "right"); E(pad.selectButton, "map");
                var rs = pad.rightStick.ReadValue();
                if (rs.magnitude > 0.15f) { PadLookX = rs.x; PadLookY = -rs.y; UsingPad = true; }
                if (pad.buttonSouth.wasPressedThisFrame) edges.Add("confirm");
            }
        }

        public bool Take(string a) => edges.Remove(a);
        public bool Peek(string a) => edges.Contains(a);
        public void ClearEdges() => edges.Clear();

        public Vector2 MoveAxis()
        {
            float x = (Held("right") ? 1 : 0) - (Held("left") ? 1 : 0);
            float y = (Held("up") ? 1 : 0) - (Held("down") ? 1 : 0);
            var pad = Gamepad.current;
            if (pad != null)
            {
                var ls = pad.leftStick.ReadValue();
                if (ls.magnitude > 0.15f) { x = ls.x; y = ls.y; UsingPad = true; }
            }
            var v = new Vector2(x, y);
            return v.magnitude > 1 ? v.normalized : v;
        }

        public bool JumpHeld() => Held("jump") || (Gamepad.current?.buttonSouth.isPressed ?? false);
        public bool DashHeld() => Held("dash") || (Gamepad.current?.buttonEast.isPressed ?? false) || (Gamepad.current?.rightShoulder.isPressed ?? false);
        public bool SlideHeld() => Held("slide") || (Gamepad.current?.rightTrigger.isPressed ?? false);

        public (float dx, float dy, float wheel) ConsumeMouse()
        {
            var r = (MouseDX, MouseDY, Wheel);
            MouseDX = MouseDY = Wheel = 0;
            return r;
        }

        /// <summary>Primeira tecla pressionada neste quadro (para o remapeamento).</summary>
        public static Key AnyKeyDown()
        {
            var kb = Keyboard.current;
            if (kb == null) return Key.None;
            foreach (var k in kb.allKeys) if (k.wasPressedThisFrame) return k.keyCode;
            return Key.None;
        }
    }
}
