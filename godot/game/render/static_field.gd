class_name StaticField
extends RefCounted
## Obstáculos e decoração do mapa. As instâncias ficam agrupadas por célula de uma grade; só as
## células dentro da visão e antes do fim da névoa vão para a placa, com a malha simplificada longe.
## A lista é refeita quando a câmera anda ou gira um pouco (a folga cobre o meio-tempo).

const CELL := 16.0
const NEAR := 26.0
const MID := 52.0
const MOVE_EPS := 2.0
const TURN_EPS := 0.06

class Model:
	var batches: Array[InstBatch] = []
	## célula → PackedFloat32Array (16 floats por instância)
	var cells := {}

var models: Array[Model] = []
var _used := {}
var _last := Vector3(1e9, 0, 0)
var _last_fwd := Vector2.ZERO
var _last_far := 0.0

## `list`: [x, y, z, rotação, escala] por instância.
func add(root: Node3D, vm: VatModel, list: Array, shadows: bool) -> void:
	var md := Model.new()
	for l in vm.lods.size():
		var b := InstBatch.new(vm.lods[l], maxi(1, list.size()), null, shadows and l == 0)
		root.add_child(b.node)
		md.batches.append(b)
	for d in list:
		var c := Vector2i(floori(d[0] / CELL), floori(d[2] / CELL))
		_used[c] = true
		var acc: PackedFloat32Array = md.cells.get(c, PackedFloat32Array())
		var cs := cos(d[3])
		var sn := sin(d[3])
		var s: float = d[4]
		acc.append_array([cs * s, 0.0, sn * s, d[0], 0.0, s, 0.0, d[1], -sn * s, 0.0, cs * s, d[2], 1.0, 1.0, 1.0, 0.0])
		md.cells[c] = acc
	models.append(md)

func clear() -> void:
	models.clear()
	_used.clear()
	_last = Vector3(1e9, 0, 0)

func update(cam: Camera3D, far: float) -> void:
	var p := cam.global_position
	var f3 := -cam.global_basis.z
	var fwd := Vector2(f3.x, f3.z).normalized()
	if p.distance_squared_to(_last) < MOVE_EPS * MOVE_EPS and fwd.distance_squared_to(_last_fwd) < TURN_EPS * TURN_EPS and absf(far - _last_far) < 4.0: return
	_last = p
	_last_fwd = fwd
	_last_far = far
	# meia abertura horizontal, com folga para o giro até a próxima atualização
	var vp := cam.get_viewport().get_visible_rect().size
	var half := atan(tan(deg_to_rad(cam.fov) * 0.5) * vp.x / maxf(1.0, vp.y)) + TURN_EPS * 1.5
	# câmera inclinada para baixo enxerga também embaixo dela: perto, tudo entra
	var cos_h := cos(minf(half, PI * 0.95))
	var sin_h := sin(minf(half, PI * 0.95))
	var rad := CELL * 0.75 + MOVE_EPS + 6.0
	var lists: Array = [[], [], []]
	for c: Vector2i in _used:
		var dx := (c.x + 0.5) * CELL - p.x
		var dz := (c.y + 0.5) * CELL - p.z
		var d := sqrt(dx * dx + dz * dz)
		if d > far + rad: continue
		if d > rad + 8.0:
			# distância da célula até as duas laterais do campo de visão
			var along := dx * fwd.x + dz * fwd.y
			var side := absf(dx * fwd.y - dz * fwd.x)
			if along * sin_h - side * cos_h < -rad: continue
		(lists[0 if d < NEAR else (1 if d < MID else 2)] as Array).append(c)
	for md in models:
		var nl := md.batches.size()
		for l in nl:
			var buf := PackedFloat32Array()
			for k in 3:
				if mini(k, nl - 1) != l: continue
				for c in lists[k]:
					if md.cells.has(c): buf.append_array(md.cells[c])
			md.batches[l].set_all(buf)
