class_name InstBatch
extends RefCounted
## Lote instanciado (src/render/instancing.ts): uma MultiMesh com cor por instância, preenchida a
## cada quadro com begin()/push()/end(). O buffer é montado num PackedFloat32Array e enviado de uma
## vez (12 floats da transformação + 4 da cor por instância).

var mm := MultiMesh.new()
var node := MultiMeshInstance3D.new()
var buf := PackedFloat32Array()
var n := 0
var cap := 0
## Capacidade máxima (cresce dobrando até aqui).
var max_cap := 0

func _init(mesh: Mesh, capacity: int, material: Material = null, shadows: bool = false, max_capacity: int = 0) -> void:
	cap = capacity
	max_cap = maxi(capacity, max_capacity)
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = capacity
	mm.visible_instance_count = 0
	buf.resize(capacity * 16)
	node.multimesh = mm
	if material: node.material_override = material
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadows else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	# instâncias se espalham pelo mapa: sem descarte pelo AABB da malha
	node.custom_aabb = AABB(Vector3(-1e5, -1e5, -1e5), Vector3(2e5, 2e5, 2e5))

func begin() -> void:
	n = 0

func _grow() -> bool:
	if cap >= max_cap: return false
	cap = mini(max_cap, cap * 2)
	buf.resize(cap * 16)
	mm.instance_count = cap
	return true

## Instância com rotação em Y e escala não uniforme.
func push(x: float, y: float, z: float, yaw: float, sx: float, sy: float, sz: float, r: float = 1.0, g: float = 1.0, b: float = 1.0, a: float = 1.0) -> void:
	if n >= cap and not _grow(): return
	var c := cos(yaw)
	var s := sin(yaw)
	var o := n * 16
	buf[o] = c * sx; buf[o + 1] = 0.0; buf[o + 2] = s * sz; buf[o + 3] = x
	buf[o + 4] = 0.0; buf[o + 5] = sy; buf[o + 6] = 0.0; buf[o + 7] = y
	buf[o + 8] = -s * sx; buf[o + 9] = 0.0; buf[o + 10] = c * sz; buf[o + 11] = z
	buf[o + 12] = r; buf[o + 13] = g; buf[o + 14] = b; buf[o + 15] = a
	n += 1

## Instância com uma Basis qualquer.
func push_basis(bs: Basis, x: float, y: float, z: float, r: float = 1.0, g: float = 1.0, b: float = 1.0, a: float = 1.0) -> void:
	if n >= cap and not _grow(): return
	var o := n * 16
	buf[o] = bs.x.x; buf[o + 1] = bs.y.x; buf[o + 2] = bs.z.x; buf[o + 3] = x
	buf[o + 4] = bs.x.y; buf[o + 5] = bs.y.y; buf[o + 6] = bs.z.y; buf[o + 7] = y
	buf[o + 8] = bs.x.z; buf[o + 9] = bs.y.z; buf[o + 10] = bs.z.z; buf[o + 11] = z
	buf[o + 12] = r; buf[o + 13] = g; buf[o + 14] = b; buf[o + 15] = a
	n += 1

func end() -> void:
	# lote vazio sai da fila de desenho
	if node.visible != (n > 0): node.visible = n > 0
	mm.visible_instance_count = n
	if n > 0: RenderingServer.multimesh_set_buffer(mm.get_rid(), buf)

## Substitui todas as instâncias por um buffer pronto (16 floats por instância).
func set_all(b: PackedFloat32Array) -> void:
	n = b.size() / 16
	if n > 0:
		b.resize(cap * 16)
		buf = b
	end()
