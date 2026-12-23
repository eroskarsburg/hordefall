class_name Minimap
extends Control
## Minimapa circular (src/ui/ui.ts → minimap): inimigos, coletáveis raros, baús, locais,
## santuários, covis e portal (presos à borda quando longe), altares, chefes e a seta do herói.

const S := 170.0
const R := 90.0
const CH := { "wood": Color("#a1887f"), "iron": Color("#cfd8dc"), "mimic": Color("#cfd8dc"), "gold": Color("#ffd740"), "blood": Color("#ff1744"), "elite": Color("#ffecb3") }
var world: World

func _init() -> void:
	custom_minimum_size = Vector2(S, S)
	size = Vector2(S, S)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	clip_contents = true

## Marcas do mapa (círculo e triângulo) numa textura: vão num desenho só, com a cor por marca.
static var _marks: ImageTexture
static func _marks_tex() -> ImageTexture:
	if _marks: return _marks
	var img := Image.create(64, 32, false, Image.FORMAT_RGBA8)
	for y in 32:
		for x in 32:
			var d := Vector2(x - 15.5, y - 15.5).length()
			img.set_pixel(x, y, Color(1, 1, 1, clampf(15.5 - d, 0.0, 1.0)))
			var half := (y + 1) * 0.5
			img.set_pixel(32 + x, y, Color(1, 1, 1, clampf(half - absf(x - 15.5) + 0.5, 0.0, 1.0)))
	_marks = ImageTexture.create_from_image(img)
	return _marks

func _mark(v: Vector2, r: float, col: Color, tri := false) -> void:
	draw_texture_rect_region(_marks_tex(), Rect2(v - Vector2(r, r), Vector2(r, r) * 2.0), Rect2(32 if tri else 0, 0, 32, 32), col)

func _draw() -> void:
	if world == null: return
	var w := world
	var p := w.player
	var k := (S / 2.0) / R
	var c := Vector2(S / 2.0, S / 2.0)
	draw_circle(c, S / 2.0, Color(0.24, 0.03, 0.05, 0.6) if w.blood_moon > 0 else Color(0.07, 0.05, 0.09, 0.6))
	var to := func(x: float, z: float) -> Vector2: return c + Vector2(x - p.x, z - p.z) * k
	var inside := func(v: Vector2) -> bool: return v.distance_to(c) < S / 2.0 - 1.0
	var e := w.enemies
	for i in e.s.count:
		if not e.s.alive[i]: continue
		var v: Vector2 = to.call(e.x[i], e.z[i])
		if not inside.call(v): continue
		var s := 4.0 if e.elite[i] else 2.0
		draw_rect(Rect2(v - Vector2(s, s) * 0.5, Vector2(s, s)), Color("#ff5252"))
	var g := w.pickups
	var dots := []
	for i in g.s.count:
		if not g.s.alive[i]: continue
		var t := g.type[i]
		if t == Stores.PU_POWER:
			var pv: Vector2 = to.call(g.x[i], g.z[i])
			if inside.call(pv): dots.append([pv, 2.5, Vfx.rgb(Bonk.POWER_COLORS[Bonk.POWERS[clampi(int(g.value[i]), 0, Bonk.POWERS.size() - 1)]])])
			continue
		if t != Stores.PU_HEART and t != Stores.PU_MAGNET and t != Stores.PU_GOLD: continue
		var v: Vector2 = to.call(g.x[i], g.z[i])
		if inside.call(v): draw_rect(Rect2(v - Vector2.ONE, Vector2(2, 2)), Color("#ff80ab") if t == Stores.PU_HEART else (Color("#b388ff") if t == Stores.PU_MAGNET else Color("#ffd54f")))
	for ch in w.terrain.chests:
		if ch.opened: continue
		var v: Vector2 = to.call(ch.x, ch.z)
		if inside.call(v): draw_rect(Rect2(v - Vector2(3, 3), Vector2(6, 6)), CH.get(ch.kind, Color.WHITE))
	for d in dots: _mark(d[0], d[1], d[2])
	for s in w.terrain.sites:  # cor por tipo: site_color
		if s.used: continue
		var v: Vector2 = to.call(s.x, s.z)
		if inside.call(v): _mark(v, 4.0, site_color(s), true)
	for s in w.terrain.shrines:
		if s.used: continue
		var v: Vector2 = to.call(s.x, s.z)
		if inside.call(v): _mark(v, 4.0, { "power": Color("#40c4ff"), "greed": Color("#ffd740"), "golden": Color("#ffab00") }.get(s.kind, Color("#ff1744")))
	var font := UiKit.title_font
	for l in w.terrain.lairs:
		if l.state == 2: continue
		draw_string(font, _edge(to.call(l.x, l.z), c) - Vector2(6, -5), "☠", HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color("#ff1744"))
	if w.terrain.portal != null:
		var pv := _edge(to.call(w.terrain.portal.x, w.terrain.portal.z), c)
		draw_string(font, pv - Vector2(6, -5), "Ω", HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color("#69f0ae") if w.portal_state == "open" else Color("#b388ff"))
	for a in w.altars:
		if not a.done: _mark(to.call(a.x, a.z), 5.0, Color("#b388ff"))
	for b in w.bosses:
		if e.s.alive[b.idx]: _mark(_edge(to.call(e.x[b.idx], e.z[b.idx]), c), 6.0, Color("#ff1744"))
	# herói: seta na direção em que se move
	var f := p.facing
	var tip := c + Vector2(sin(f), cos(f)) * 7.0
	var l1 := c + Vector2(sin(f + 2.5), cos(f + 2.5)) * 6.0
	var l2 := c + Vector2(sin(f - 2.5), cos(f - 2.5)) * 6.0
	draw_colored_polygon(PackedVector2Array([tip, l1, l2]), Color.WHITE)
	draw_arc(c, S / 2.0 - 1, 0, TAU, 64, UiKit.GOLD_LINE, 2.0, true)

func _edge(v: Vector2, c: Vector2) -> Vector2:
	var d := v - c
	var m := S / 2.0 - 10.0
	return c + d.normalized() * m if d.length() > m else v

## Cor de cada tipo de local no minimapa e no mapa grande.
const SITE_COLORS := {
	"campfire": "#ff9100", "merchant": "#b388ff", "angel": "#ffe082", "cauldron": "#b2ff59",
	"bell": "#ff1744", "tomb": "#7c4dff", "magnet": "#00e5ff",
}
static func site_color(s: Dictionary) -> Color:
	if s.kind == "merchant" and s.has("tier"): return Color(Bonk.TIER_COLORS[int(s.tier)])
	return Color(SITE_COLORS.get(s.kind, "#b71c1c"))

