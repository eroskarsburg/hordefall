class_name UiKit
## Peças da interface (src/ui/style.css + theme.ts): tema gótico (Cinzel nos títulos, Crimson Pro
## no texto, Nosifer no logo), painéis escuros com borda dourada, botões, cartas e ícones.

const BLOOD := Color("#c4001a")
const BLOOD_DARK := Color("#5c000e")
const GOLD := Color("#ffc94a")
const ESSENCE := Color("#b388ff")
const BONE := Color("#ece2cc")
const LINE := Color("#6b4a2e")
const GOLD_LINE := Color("#c9a227")
const PANEL_BG := Color(0.05, 0.03, 0.05, 0.94)
const RARITY_COLORS := [Color("#cfd8dc"), Color("#69f0ae"), Color("#4fc3f7"), Color("#ce93d8"), Color("#ffca28")]

static var title_font: Font
static var body_font: Font
static var logo_font: Font
static var theme: Theme
static var _icons := {}

static func ensure() -> void:
	if theme: return
	title_font = load("res://assets/fonts/Cinzel.ttf")
	body_font = load("res://assets/fonts/CrimsonPro.ttf")
	logo_font = load("res://assets/fonts/Nosifer.ttf")
	# símbolos (✦ ☠ ● ◆ ★ ⚷ …): a web não tem fontes do sistema como reserva
	var symbols: Font = load("res://assets/fonts/DejaVuSans-symbols.ttf")
	for f: FontFile in [title_font, body_font, logo_font]: f.fallbacks = [symbols]
	# controles sob CanvasLayer não herdam o tema da janela: a fonte padrão global também é a do jogo
	ThemeDB.fallback_font = body_font
	ThemeDB.get_default_theme().default_font = body_font
	theme = Theme.new()
	theme.default_font = body_font
	theme.default_font_size = 18
	var bstyle := _box(Color(0.12, 0.07, 0.09, 0.95), LINE, 1, 4)
	var bhover := _box(Color(0.22, 0.1, 0.12, 0.98), GOLD_LINE, 1, 4)
	var bpress := _box(Color(0.3, 0.08, 0.1, 1.0), GOLD, 1, 4)
	var bdis := _box(Color(0.08, 0.06, 0.07, 0.7), Color(0.25, 0.2, 0.2), 1, 4)
	for t in ["Button", "OptionButton", "CheckBox"]:
		theme.set_stylebox("normal", t, bstyle)
		theme.set_stylebox("hover", t, bhover)
		theme.set_stylebox("pressed", t, bpress)
		theme.set_stylebox("disabled", t, bdis)
		theme.set_stylebox("focus", t, _box(Color(0, 0, 0, 0), GOLD, 2, 4))
		theme.set_color("font_color", t, BONE)
		theme.set_color("font_hover_color", t, Color("#fff3c4"))
		theme.set_color("font_disabled_color", t, Color(0.45, 0.4, 0.38))
		theme.set_font("font", t, title_font)
		theme.set_font_size("font_size", t, 17)
	theme.set_color("font_color", "Label", BONE)
	theme.set_stylebox("panel", "PanelContainer", _box(PANEL_BG, LINE, 1, 6))
	theme.set_stylebox("panel", "Panel", _box(PANEL_BG, LINE, 1, 6))
	theme.set_stylebox("slider", "HSlider", _box(Color(0.15, 0.1, 0.12), LINE, 1, 3))
	theme.set_stylebox("grabber_area", "HSlider", _box(BLOOD, BLOOD, 0, 3))
	theme.set_stylebox("grabber_area_highlight", "HSlider", _box(Color("#ff3d50"), BLOOD, 0, 3))
	theme.set_constant("separation", "VBoxContainer", 8)
	theme.set_constant("separation", "HBoxContainer", 8)

static func _box(bg: Color, border: Color, bw: int, radius: int) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = border
	s.set_border_width_all(bw)
	s.set_corner_radius_all(radius)
	s.content_margin_left = 12
	s.content_margin_right = 12
	s.content_margin_top = 6
	s.content_margin_bottom = 6
	return s

static func box(bg: Color, border: Color, bw: int = 1, radius: int = 6, pad: int = 12) -> StyleBoxFlat:
	var s := _box(bg, border, bw, radius)
	s.content_margin_left = pad
	s.content_margin_right = pad
	s.content_margin_top = pad
	s.content_margin_bottom = pad
	return s

static func hex(c: int) -> Color:
	return Vfx.rgb(c)

static func label(text: String, size: int = 18, color: Color = BONE, font: Font = null, align: int = HORIZONTAL_ALIGNMENT_LEFT) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.add_theme_color_override("font_outline_color", Color(0.06, 0.02, 0.05, 0.95))
	l.add_theme_constant_override("outline_size", 4 if size >= 18 else 2)
	if font: l.add_theme_font_override("font", font)
	l.horizontal_alignment = align
	return l

static func title(text: String, size: int = 30, color: Color = BONE) -> Label:
	var l := label(text, size, color, title_font, HORIZONTAL_ALIGNMENT_CENTER)
	l.add_theme_color_override("font_shadow_color", Color(0.6, 0.0, 0.05, 0.6))
	l.add_theme_constant_override("shadow_offset_y", 3)
	return l

static func text(t: String, size: int = 16, color: Color = Color(0.85, 0.8, 0.72)) -> Label:
	var l := label(t, size, color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_constant_override("outline_size", 0)
	return l

static func button(text: String, cb: Callable, primary: bool = false, small: bool = false) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_ALL
	if small: b.add_theme_font_size_override("font_size", 14)
	if primary:
		b.add_theme_stylebox_override("normal", _box(Color(0.42, 0.02, 0.08, 0.95), GOLD_LINE, 1, 4))
		b.add_theme_stylebox_override("hover", _box(Color(0.6, 0.05, 0.1, 1.0), GOLD, 2, 4))
	b.pressed.connect(cb)
	b.custom_minimum_size = Vector2(0, 34 if small else 42)
	return b

static func panel(min_w: int = 0) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", box(PANEL_BG, LINE, 1, 6, 22))
	if min_w > 0: p.custom_minimum_size.x = min_w
	return p

static func vbox(sep: int = 8) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", sep)
	return v

static func hbox(sep: int = 8, center: bool = false) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", sep)
	if center: h.alignment = BoxContainer.ALIGNMENT_CENTER
	return h

## Ícone exportado de src/ui/icons.ts (tests/godot-icons.parity.ts). variant: w, wevo, p, i, r, a, s, o.
static func icon(variant: String, id: String, size: int = 48) -> TextureRect:
	var t := TextureRect.new()
	t.texture = icon_tex(variant, id)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.custom_minimum_size = Vector2(size, size)
	return t

static func icon_tex(variant: String, id: String) -> Texture2D:
	var key := variant + "__" + id
	if _icons.has(key): return _icons[key]
	var path := "res://assets/game/icons/%s.svg" % key
	var tex: Texture2D = load(path) if ResourceLoader.exists(path) else null
	_icons[key] = tex
	return tex

static func fmt_time(s: float) -> String:
	var t := int(maxf(0.0, s))
	return "%d:%02d" % [t / 60, t % 60]

static func format_num(v: float) -> String:
	if v >= 1e6: return ("%.1f" % (v / 1e6)).replace(".0", "") + "M"
	if v >= 1e4: return "%dk" % int(roundf(v / 1e3))
	if v >= 1e3: return ("%.1f" % (v / 1e3)).replace(".0", "") + "k"
	return str(int(roundf(v)))

## Centraliza um nó na tela inteira.
static func center(child: Control) -> CenterContainer:
	var c := CenterContainer.new()
	c.set_anchors_preset(Control.PRESET_FULL_RECT)
	c.add_child(child)
	return c

static func scroll(child: Control, h: int) -> ScrollContainer:
	var s := ScrollContainer.new()
	s.custom_minimum_size = Vector2(0, h)
	s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	child.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.add_child(child)
	return s
