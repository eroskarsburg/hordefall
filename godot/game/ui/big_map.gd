class_name BigMap
extends Control
## Mapa grande da pausa (ui.ts → mapView): névoa por células, relevo das áreas vistas, baús,
## santuários, locais, covis, portal, altares e o herói (seta na direção do movimento).

const SIZE := 560.0
var world: World
var _fog_tex: ImageTexture

func _init() -> void:
	custom_minimum_size = Vector2(SIZE, SIZE)
	size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST

func _ready() -> void:
	var w := world
	var n := int(C.B.FOG.cells)
	var img := Image.create(n, n, false, Image.FORMAT_RGB8)
	var mh := float(Terrain.MAP_HALF)
	for r in n:
		for c in n:
			var wx := -mh + (c + 0.5) / n * mh * 2.0
			var wz := -mh + (r + 0.5) / n * mh * 2.0
			var col: Color
			if w.explored[r * n + c]:
				var hgt := clampf(w.terrain.height(wx, wz), -6.0, 30.0)
				var k := (hgt + 6.0) / 36.0
				col = Color8(0x5a, 0x1a, 0x0c) if w.terrain.is_lava(wx, wz) else Color8(roundi(26 + k * 40), roundi(30 + k * 42), roundi(44 + k * 46))
			else:
				var g := 8 + (((c * 73856093) ^ (r * 19349663)) & 0x7fffffff) % 14
				col = Color8(g, g, g)
			img.set_pixel(c, r, col)
	_fog_tex = ImageTexture.create_from_image(img)

func _px(v: float) -> float:
	return (v + Terrain.MAP_HALF) / (Terrain.MAP_HALF * 2.0) * SIZE

func _diamond(x: float, z: float, s: float, col: Color) -> void:
	var p := Vector2(_px(x), _px(z))
	draw_colored_polygon(PackedVector2Array([p + Vector2(0, -s), p + Vector2(s, 0), p + Vector2(0, s), p + Vector2(-s, 0)]), col)

func _draw() -> void:
	var w := world
	var t := w.terrain
	draw_texture_rect(_fog_tex, Rect2(Vector2.ZERO, Vector2(SIZE, SIZE)), false)
	draw_rect(Rect2(Vector2.ZERO, Vector2(SIZE, SIZE)), UiKit.GOLD_LINE, false, 2.0)
	var f := UiKit.title_font
	for d in [["N", Vector2(SIZE / 2 - 6, 18)], ["S", Vector2(SIZE / 2 - 5, SIZE - 6)], ["O", Vector2(6, SIZE / 2 + 6)], ["L", Vector2(SIZE - 16, SIZE / 2 + 6)]]:
		draw_string(f, d[1], d[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 16, UiKit.GOLD)
	for c in t.chests:
		if not c.opened and w.is_explored(c.x, c.z): draw_rect(Rect2(_px(c.x) - 4, _px(c.z) - 3, 8, 6), Color("#ffc94a"))
	for s in t.shrines:
		if not s.used and w.is_explored(s.x, s.z): _diamond(s.x, s.z, 6, Color("#b71c1c") if s.kind == "curse" else Color("#69f0ae"))
	for s in t.sites:
		if not s.used and w.is_explored(s.x, s.z): draw_circle(Vector2(_px(s.x), _px(s.z)), 4, Color("#b388ff") if s.kind == "merchant" else Color("#ff7043"))
	for l in t.lairs:
		if l.state != 2 and w.is_explored(l.x, l.z): draw_string(f, Vector2(_px(l.x) - 7, _px(l.z) + 6), "☠", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("#ff1744"))
	if t.portal != null and w.is_explored(t.portal.x, t.portal.z): _diamond(t.portal.x, t.portal.z, 9, Color("#69f0ae") if w.portal_state == "open" else Color("#ff1744"))
	for a in w.altars:
		if not a.done: _diamond(a.x, a.z, 7, Color("#b388ff"))
	var p := w.player
	var pp := Vector2(_px(p.x), _px(p.z))
	var fa := p.facing
	draw_colored_polygon(PackedVector2Array([pp + Vector2(sin(fa), cos(fa)) * 11, pp + Vector2(sin(fa + 2.5), cos(fa + 2.5)) * 8, pp + Vector2(sin(fa - 2.5), cos(fa - 2.5)) * 8]), Color("#40c4ff"))
