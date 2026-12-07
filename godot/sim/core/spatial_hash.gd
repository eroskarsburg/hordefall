class_name SpatialHash
extends RefCounted
## Grade de hash espacial reconstruída a cada tick (src/core/spatial.ts).

var cell_size: float
var min_x: float
var min_z: float
var cols: int
var rows: int
var cell_start: PackedInt32Array
var cursor: PackedInt32Array
var items: PackedInt32Array
var cell_of: PackedInt32Array
var inv: float

func _init(cs: float, mx: float, mz: float, width: float, depth: float, capacity: int) -> void:
	cell_size = cs
	min_x = mx
	min_z = mz
	cols = int(ceil(width / cs))
	rows = int(ceil(depth / cs))
	var cells := cols * rows
	cell_start.resize(cells + 1)
	cursor.resize(cells + 1)
	items.resize(capacity)
	cell_of.resize(capacity)
	inv = 1.0 / cs

func _cell_index(x: float, z: float) -> int:
	var cx := int(floor((x - min_x) * inv))
	var cz := int(floor((z - min_z) * inv))
	if cx < 0: cx = 0
	elif cx >= cols: cx = cols - 1
	if cz < 0: cz = 0
	elif cz >= rows: cz = rows - 1
	return cz * cols + cx

func build(count: int, xs: PackedFloat32Array, zs: PackedFloat32Array, alive: PackedByteArray) -> void:
	cell_start.fill(0)
	for i in count:
		if not alive[i]:
			cell_of[i] = -1
			continue
		var c := _cell_index(xs[i], zs[i])
		cell_of[i] = c
		cell_start[c + 1] += 1
	for c in range(1, cell_start.size()): cell_start[c] += cell_start[c - 1]
	cursor = cell_start.duplicate()
	for i in count:
		var c := cell_of[i]
		if c < 0: continue
		items[cursor[c]] = i
		cursor[c] += 1

## Preenche `out` com índices nas células que tocam o círculo; retorna a quantidade.
func query(x: float, z: float, r: float, out: PackedInt32Array) -> int:
	var x0 := maxi(0, int(floor((x - r - min_x) * inv)))
	var x1 := mini(cols - 1, int(floor((x + r - min_x) * inv)))
	var z0 := maxi(0, int(floor((z - r - min_z) * inv)))
	var z1 := mini(rows - 1, int(floor((z + r - min_z) * inv)))
	var n := 0
	var cap := out.size()
	for cz in range(z0, z1 + 1):
		for cx in range(x0, x1 + 1):
			var c := cz * cols + cx
			var e := cell_start[c + 1]
			for k in range(cell_start[c], e):
				if n >= cap: return n
				out[n] = items[k]
				n += 1
	return n
