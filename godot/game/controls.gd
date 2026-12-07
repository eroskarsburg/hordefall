class_name Controls
extends Node
## Entrada (src/core/input.ts): teclado (com remapeamento), mouse e controle. As teclas usam os
## mesmos nomes da versão web ("KeyW", "Space", "ShiftLeft"), então o save é compatível.

const BINDABLE := {
	"up": { "label": "Mover para frente", "key": "KeyW" },
	"down": { "label": "Mover para trás", "key": "KeyS" },
	"left": { "label": "Mover para a esquerda", "key": "KeyA" },
	"right": { "label": "Mover para a direita", "key": "KeyD" },
	"jump": { "label": "Pular", "key": "Space" },
	"dash": { "label": "Dash / deslizar", "key": "ShiftLeft" },
	"slide": { "label": "Deslizar", "key": "KeyC" },
	"ability": { "label": "Habilidade", "key": "KeyF" },
	"interact": { "label": "Interagir", "key": "KeyE" },
	"toggleAim": { "label": "Alternar mira", "key": "KeyQ" },
	"pause": { "label": "Pausar", "key": "KeyP" },
}

const KEY_ACTIONS := {
	"Space": "jump", "ShiftLeft": "dash", "ShiftRight": "dash", "KeyE": "interact", "KeyF": "ability", "KeyP": "pause", "Escape": "pause",
	"KeyQ": "toggleAim", "KeyM": "map", "F3": "debug", "F4": "dev", "Digit1": "pick1", "Digit2": "pick2", "Digit3": "pick3", "KeyR": "reroll", "KeyX": "skip",
	"ArrowLeft": "left", "ArrowRight": "right", "Enter": "confirm",
}

## Botões do controle (layout padrão do navegador) → ação. 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 9 Start, 14/15 D-pad.
const PAD_BUTTONS := [[JOY_BUTTON_A, "jump"], [JOY_BUTTON_B, "dash"], [JOY_BUTTON_RIGHT_SHOULDER, "dash"], [JOY_BUTTON_X, "interact"],
	[JOY_BUTTON_LEFT_SHOULDER, "ability"], [JOY_BUTTON_START, "pause"], [JOY_BUTTON_Y, "reroll"], [JOY_BUTTON_DPAD_LEFT, "left"], [JOY_BUTTON_DPAD_RIGHT, "right"]]

var down := {}
var edges := {}
var mouse_dx := 0.0
var mouse_dy := 0.0
var wheel := 0.0
var pad_look_x := 0.0
var pad_look_y := 0.0
var pad_move_x := 0.0
var pad_move_y := 0.0
var using_pad := false
var bind := {}
var key_map := {}
## Esperando uma tecla para remapear (id da ação) e quem avisar.
var rebinding := ""
var on_rebind: Callable

func _init() -> void:
	for id in BINDABLE: bind[id] = BINDABLE[id].key
	key_map = KEY_ACTIONS.duplicate()
	process_mode = Node.PROCESS_MODE_ALWAYS

func set_bindings(keys: Dictionary) -> void:
	for id in BINDABLE: bind[id] = keys.get(id, BINDABLE[id].key)
	var m := KEY_ACTIONS.duplicate()
	# remove as teclas padrão das ações remapeadas e aplica as novas
	for id in ["jump", "dash", "ability", "interact", "toggleAim", "pause"]:
		if bind[id] != BINDABLE[id].key: m.erase(BINDABLE[id].key)
		m[bind[id]] = id
	key_map = m

## Nome da tecla no formato do navegador (KeyboardEvent.code).
static func code_of(e: InputEventKey) -> String:
	var k := e.physical_keycode if e.physical_keycode != KEY_NONE else e.keycode
	if k >= KEY_A and k <= KEY_Z: return "Key" + char(k)
	if k >= KEY_0 and k <= KEY_9: return "Digit" + char(k)
	if k >= KEY_F1 and k <= KEY_F12: return "F%d" % (k - KEY_F1 + 1)
	match k:
		KEY_SPACE: return "Space"
		KEY_SHIFT: return "ShiftRight" if e.location == KEY_LOCATION_RIGHT else "ShiftLeft"
		KEY_CTRL: return "ControlRight" if e.location == KEY_LOCATION_RIGHT else "ControlLeft"
		KEY_ALT: return "AltRight" if e.location == KEY_LOCATION_RIGHT else "AltLeft"
		KEY_ESCAPE: return "Escape"
		KEY_ENTER, KEY_KP_ENTER: return "Enter"
		KEY_TAB: return "Tab"
		KEY_UP: return "ArrowUp"
		KEY_DOWN: return "ArrowDown"
		KEY_LEFT: return "ArrowLeft"
		KEY_RIGHT: return "ArrowRight"
		KEY_BACKSPACE: return "Backspace"
	return OS.get_keycode_string(k)

## Nome legível de uma tecla para a tela de controles.
static func key_label(code: String) -> String:
	if code.begins_with("Key"): return code.substr(3)
	if code.begins_with("Digit"): return code.substr(5)
	match code:
		"Space": return "Espaço"
		"ShiftLeft": return "Shift"
		"ShiftRight": return "Shift dir."
		"ControlLeft": return "Ctrl"
		"Escape": return "Esc"
		"ArrowUp": return "↑"
		"ArrowDown": return "↓"
		"ArrowLeft": return "←"
		"ArrowRight": return "→"
	return code

func _input(ev: InputEvent) -> void:
	if ev is InputEventKey:
		var code := code_of(ev)
		if ev.pressed and not ev.echo:
			if rebinding != "":
				if code != "Escape" and on_rebind.is_valid(): on_rebind.call(rebinding, code)
				rebinding = ""
				get_viewport().set_input_as_handled()
				return
			down[code] = true
			var a = key_map.get(code)
			if a != null: edges[a] = true
			using_pad = false
		elif not ev.pressed:
			down.erase(code)
	elif ev is InputEventMouseMotion:
		if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
			mouse_dx += ev.relative.x
			mouse_dy += ev.relative.y
	elif ev is InputEventMouseButton and ev.pressed:
		if ev.button_index == MOUSE_BUTTON_WHEEL_UP: wheel -= 1
		elif ev.button_index == MOUSE_BUTTON_WHEEL_DOWN: wheel += 1
	elif ev is InputEventJoypadButton and ev.pressed:
		using_pad = true
		for pb in PAD_BUTTONS:
			if pb[0] == ev.button_index: edges[pb[1]] = true
		if ev.button_index == JOY_BUTTON_A: edges["confirm"] = true
		if ev.button_index == JOY_BUTTON_BACK: edges["map"] = true

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT: down.clear()

func poll_gamepad() -> void:
	var pads := Input.get_connected_joypads()
	if pads.is_empty():
		pad_move_x = 0; pad_move_y = 0; pad_look_x = 0; pad_look_y = 0
		return
	var d: int = pads[0]
	pad_move_x = Input.get_joy_axis(d, JOY_AXIS_LEFT_X)
	pad_move_y = Input.get_joy_axis(d, JOY_AXIS_LEFT_Y)
	var lx := Input.get_joy_axis(d, JOY_AXIS_RIGHT_X)
	var ly := Input.get_joy_axis(d, JOY_AXIS_RIGHT_Y)
	pad_look_x = lx if absf(lx) > 0.15 else 0.0
	pad_look_y = ly if absf(ly) > 0.15 else 0.0
	if absf(pad_move_x) > 0.3 or absf(pad_move_y) > 0.3: using_pad = true

func held(code: String) -> bool:
	return down.has(code)

func take(a: String) -> bool:
	if not edges.has(a): return false
	edges.erase(a)
	return true

func clear_edges() -> void:
	edges.clear()

func move_axis() -> Vector2:
	var x := 0.0
	var y := 0.0
	if down.has(bind.up) or down.has("ArrowUp"): y += 1
	if down.has(bind.down) or down.has("ArrowDown"): y -= 1
	if down.has(bind.right): x += 1
	if down.has(bind.left): x -= 1
	if absf(pad_move_x) > 0.18 or absf(pad_move_y) > 0.18:
		x = pad_move_x
		y = -pad_move_y
	var v := Vector2(x, y)
	return v / v.length() if v.length() > 1.0 else v

func _pad_held(b: int) -> bool:
	for d in Input.get_connected_joypads():
		if Input.is_joy_button_pressed(d, b): return true
	return false

func dash_held() -> bool:
	return down.has(bind.dash) or down.has("ShiftRight") or _pad_held(JOY_BUTTON_B) or _pad_held(JOY_BUTTON_RIGHT_SHOULDER)

func slide_held() -> bool:
	if down.has(bind.slide): return true
	for d in Input.get_connected_joypads():
		if Input.get_joy_axis(d, JOY_AXIS_TRIGGER_LEFT) > 0.5: return true
	return false

func jump_held() -> bool:
	return down.has(bind.jump) or _pad_held(JOY_BUTTON_A)

func consume_mouse() -> Vector3:
	var r := Vector3(mouse_dx, mouse_dy, wheel)
	mouse_dx = 0
	mouse_dy = 0
	wheel = 0
	return r

func lock() -> void:
	if DisplayServer.get_name() != "headless": Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func unlock() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE

func locked() -> bool:
	return Input.mouse_mode == Input.MOUSE_MODE_CAPTURED
