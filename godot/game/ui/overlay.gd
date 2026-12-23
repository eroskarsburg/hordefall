class_name Overlay
extends Control
## Números de dano agregados por inimigo e setas para alvos fora da tela (src/render/overlay.ts).

const CAP := 220
const LIFE := 0.85
const COLORS := [Color.WHITE, Color("#ffb300"), Color("#ff3d00"), Color("#4cff8f"), Color("#ff1744")]
const MULT := [1.0, 1.45, 1.85, 1.0, 1.25]

var enabled := true
var renderer: GameRenderer
var world: World
var items: Array = []  # { p: Vector3, v, age, kind, jx, enemy }
var by_enemy := {}

func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)

func clear() -> void:
	items.clear()
	by_enemy.clear()

## kind: 0 normal · 1 crítico · 2 supercrítico · 3 cura · 4 dano recebido
func add_float(x: float, y: float, z: float, amount: float, kind: int, enemy: int = -1) -> void:
	if not enabled and kind < 3: return
	if enemy >= 0 and by_enemy.has(enemy):
		var it: Dictionary = by_enemy[enemy]
		if it.age < 0.35:
			it.v += amount
			it.kind = maxi(it.kind, kind)
			it.p = Vector3(x, y, z)
			it.age = minf(it.age, 0.12)
			return
	if items.size() >= CAP:
		var old: Dictionary = items.pop_front()
		if old.enemy >= 0 and by_enemy.get(old.enemy) == old: by_enemy.erase(old.enemy)
	var it := { "p": Vector3(x, y, z), "v": amount, "age": 0.0, "kind": kind, "jx": randf_range(-17, 17), "enemy": enemy }
	items.append(it)
	if enemy >= 0: by_enemy[enemy] = it

func step(dt: float) -> void:
	var keep := []
	for it in items:
		it.age += dt
		if it.age < LIFE: keep.append(it)
		elif it.enemy >= 0 and by_enemy.get(it.enemy) == it: by_enemy.erase(it.enemy)
	items = keep
	queue_redraw()

static func _back_out(t: float) -> float:
	return 1.0 + 2.7 * pow(t - 1.0, 3.0) + 1.7 * pow(t - 1.0, 2.0)

## Tamanho único da fonte: o "pop" e o tamanho por dano são escala. Um tamanho novo por quadro
## obrigava o motor a desenhar os algarismos de novo, e isso dava soluços.
const FONT_PX := 28

func _draw() -> void:
	if renderer == null or world == null: return
	var font := UiKit.title_font
	# contornos de todos primeiro, depois os números: dois desenhos na placa, em vez de dois por número
	var todo := []
	for it in items:
		var t: float = it.age / LIFE
		var kind: int = it.kind
		var rise := 1.2 * sin(t * PI) if kind == 4 else 1.6 * (1.0 - (1.0 - t) * (1.0 - t))
		var p: Vector3 = it.p
		var s := renderer.project(Vector3(p.x, p.y + rise, p.z))
		if s.z < 0: continue
		var v: float = it.v
		var pop := 0.6 + 0.4 * _back_out(t / 0.15) if t < 0.15 else 1.0
		var size: float = (15.0 + minf(14.0, log(maxf(1.0, v)) / log(10.0) * 4.0)) * MULT[kind] * pop
		var txt := ("+" if kind == 3 else ("−" if kind == 4 else "")) + UiKit.format_num(v) + ("!" if kind == 1 else ("!!" if kind == 2 else ""))
		var alpha := (1.0 - t) / 0.28 if t > 0.72 else 1.0
		var col: Color = COLORS[kind]
		col.a = alpha
		var pos := Vector2(s.x + it.jx * (0.4 + t), s.y)
		var sc: float = size / FONT_PX
		if it.get("txt", "") != txt:
			it.txt = txt
			it.w = font.get_string_size(txt, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_PX).x
		pos.x -= it.w * sc * 0.5
		draw_set_transform(pos, 0.0, Vector2(sc, sc))
		draw_string_outline(font, Vector2.ZERO, txt, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_PX, 7, Color(0.06, 0.02, 0.05, 0.9 * alpha))
		todo.append([pos, sc, txt, col])
	for d in todo:
		draw_set_transform(d[0], 0.0, Vector2(d[1], d[1]))
		draw_string(font, Vector2.ZERO, d[2], HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_PX, d[3])
	draw_set_transform(Vector2.ZERO)
	_draw_arrows()

## Setas na borda da tela para chefes, covis acordados e o portal aberto quando fora da visão.
func _draw_arrows() -> void:
	var w := world
	var targets := []
	for b in w.bosses:
		if w.enemies.s.alive[b.idx]: targets.append([Vector3(w.enemies.x[b.idx], w.enemies.y[b.idx] + 2, w.enemies.z[b.idx]), Color("#ff1744")])
	if w.terrain.portal != null and w.portal_state == "open":
		var pt = w.terrain.portal
		targets.append([Vector3(pt.x, w.terrain.height(pt.x, pt.z) + 3, pt.z), Color("#69f0ae")])
	var vs := get_viewport_rect().size
	var c := vs * 0.5
	for tg in targets:
		var p: Vector3 = tg[0]
		var s := renderer.project(p)
		var on := s.z > 0 and s.x > 20 and s.y > 20 and s.x < vs.x - 20 and s.y < vs.y - 20
		if on: continue
		var cam := renderer.cam
		var local := cam.global_transform.affine_inverse() * p
		var dir := Vector2(local.x, -local.y)
		if dir.length() < 0.001: continue
		dir = dir.normalized()
		var r := minf(vs.x, vs.y) * 0.42
		var at := c + dir * r
		var col: Color = tg[1]
		var ang := dir.angle()
		var pts := PackedVector2Array([at + Vector2(14, 0).rotated(ang), at + Vector2(-8, 9).rotated(ang), at + Vector2(-8, -9).rotated(ang)])
		draw_colored_polygon(pts, col)
		draw_polyline(PackedVector2Array([pts[0], pts[1], pts[2], pts[0]]), Color(0, 0, 0, 0.8), 2.0)
