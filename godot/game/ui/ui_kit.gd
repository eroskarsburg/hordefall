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

## Visual pintado em pixels (estilo da múmia): painéis com textura de texels grandes, borda em
## anéis de pixel, cantos chanfrados e brilho/sombra de relevo. Desligado, volta ao painel liso.
static var pixel := true
## Tamanho de um texel da interface, em pixels de tela (na resolução base 1280×720).
const PX := 3
const PIX_N := 16
static var _pix_cache := {}

static func _box(bg: Color, border: Color, bw: int, radius: int) -> StyleBox:
	if pixel and bg.a > 0.01: return _pix_box(bg, border, bw)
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

static func box(bg: Color, border: Color, bw: int = 1, radius: int = 6, pad: int = 12) -> StyleBox:
	var s := _box(bg, border, bw, radius)
	s.content_margin_left = pad
	s.content_margin_right = pad
	s.content_margin_top = pad
	s.content_margin_bottom = pad
	return s

## Painel pixelado: textura de PIX_N×PIX_N texels (cada um PX×PX), fatiada em 9 partes com o
## miolo e as bordas repetidos em mosaico, para o texel nunca esticar.
static func _pix_box(bg: Color, border: Color, bw: int) -> StyleBoxTexture:
	var s := StyleBoxTexture.new()
	s.texture = _pix_texture(bg, border, bw)
	var m := 3 * PX
	s.texture_margin_left = m
	s.texture_margin_right = m
	s.texture_margin_top = m
	s.texture_margin_bottom = m
	s.axis_stretch_horizontal = StyleBoxTexture.AXIS_STRETCH_MODE_TILE_FIT
	s.axis_stretch_vertical = StyleBoxTexture.AXIS_STRETCH_MODE_TILE_FIT
	s.content_margin_left = 12
	s.content_margin_right = 12
	s.content_margin_top = 6
	s.content_margin_bottom = 6
	return s

static func _pix_texture(bg: Color, border: Color, bw: int) -> ImageTexture:
	var key := "%s|%s|%d" % [bg.to_html(), border.to_html(), bw]
	if _pix_cache.has(key): return _pix_cache[key]
	var n := PIX_N
	var img := Image.create(n * PX, n * PX, false, Image.FORMAT_RGBA8)
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(key)
	var outline := Color(0.03, 0.02, 0.03, maxf(bg.a, 0.85))
	var edge := border if bw > 0 else bg.lightened(0.12)
	for j in n:
		var run_v := 0.0
		var run_left := 0
		for i in n:
			var c := bg
			var ring := mini(mini(i, j), mini(n - 1 - i, n - 1 - j))
			var corner := (i == 0 or i == n - 1) and (j == 0 or j == n - 1)
			if corner: c = Color(0, 0, 0, 0)
			elif ring == 0: c = outline
			elif ring == 1:
				# borda de metal: um texel mais escuro a cada três, como rebites e desgaste
				c = edge.darkened(0.25) if (i + j) % 3 == 0 else edge
				if (i == 1 or i == n - 2) and (j == 1 or j == n - 2): c = outline
			else:
				# miolo: pinceladas horizontais de 2 a 4 texels com o mesmo tom
				if run_left <= 0:
					run_left = rng.randi_range(2, 4)
					run_v = rng.randf_range(-1.0, 1.0)
				run_left -= 1
				c = Color(clampf(bg.r * (1.0 + 0.14 * run_v) + 0.03 * run_v, 0, 1), clampf(bg.g * (1.0 + 0.14 * run_v) + 0.03 * run_v, 0, 1), clampf(bg.b * (1.0 + 0.14 * run_v) + 0.03 * run_v, 0, 1), bg.a)
				# relevo: brilho em cima/esquerda, sombra embaixo/direita
				if ring == 2:
					if i == 2 or j == 2: c = c.lightened(0.1)
					else: c = c.darkened(0.3)
					# rebites nos cantos internos
					if bw > 0 and (i == 2 or i == n - 3) and (j == 2 or j == n - 3): c = edge.lightened(0.25)
			img.fill_rect(Rect2i(i * PX, j * PX, PX, PX), c)
	var t := ImageTexture.create_from_image(img)
	_pix_cache[key] = t
	return t

## Liga/desliga o visual pixelado (os painéis já criados mudam na próxima vez que a tela abrir).
static func set_pixel(on: bool) -> void:
	pixel = on
	theme = null
	ensure()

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
	if tex and pixel: tex = _pixelate_icon(tex)
	_icons[key] = tex
	return tex

## Ícone em pixel art: reduzido a ICON_TEXELS texels, com recorte duro no alfa e paleta limitada
## (a TextureRect amplia sem filtro, porque a HUD e as telas usam filtro "nearest").
const ICON_TEXELS := 24
static func _pixelate_icon(tex: Texture2D) -> Texture2D:
	var img := tex.get_image()
	if img == null: return tex
	img = img.duplicate()
	if img.is_compressed(): img.decompress()
	img.convert(Image.FORMAT_RGBA8)
	img.resize(ICON_TEXELS, ICON_TEXELS, Image.INTERPOLATE_LANCZOS)
	var k := 10.0
	for y in ICON_TEXELS:
		for x in ICON_TEXELS:
			var c := img.get_pixel(x, y)
			if c.a < 0.45:
				img.set_pixel(x, y, Color(0, 0, 0, 0))
				continue
			img.set_pixel(x, y, Color(roundf(c.r * k) / k, roundf(c.g * k) / k, roundf(c.b * k) / k, 1.0))
	return ImageTexture.create_from_image(img)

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
