class_name SpatialHash
extends RefCounted
## Grade de hash espacial reconstruída a cada tick (src/core/spatial.ts).
## Listas encadeadas por célula (head/next) e só as células ocupadas são limpas: o mapa tem ~30 mil
## células e varrê-las inteiras a cada tick custava ~0,5 ms em GDScript. A ordem dos resultados é a
## mesma da versão TS (células linha a linha; dentro da célula, índices crescentes).

var cell_size: float
var min_x: float
var min_z: float
var cols: int
var rows: int
var head: PackedInt32Array
var next: PackedInt32Array
var used: PackedInt32Array
var used_n := 0
var inv: float

func _init(cs: float, mx: float, mz: float, width: float, depth: float, capacity: int) -> void:
	cell_size = cs
	min_x = mx
	min_z = mz
	cols = int(ceil(width / cs))
	rows = int(ceil(depth / cs))
	head.resize(cols * rows)
	head.fill(-1)
	next.resize(capacity)
	used.resize(capacity)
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
	var hd := head
	var nx := next
	var us := used
	for k in used_n: hd[us[k]] = -1
	var un := 0
	var mx := min_x
	var mz := min_z
	var iv := inv
	var cl := cols
	var rw := rows
	# de trás para a frente: cada célula fica com os índices em ordem crescente
	var i := count - 1
	while i >= 0:
		if alive[i]:
			var cx := int(floor((xs[i] - mx) * iv))
			var cz := int(floor((zs[i] - mz) * iv))
			if cx < 0: cx = 0
			elif cx >= cl: cx = cl - 1
			if cz < 0: cz = 0
			elif cz >= rw: cz = rw - 1
			var c := cz * cl + cx
			var h := hd[c]
			if h < 0:
				us[un] = c
				un += 1
			nx[i] = h
			hd[c] = i
		i -= 1
	used_n = un

## Preenche `out` com índices nas células que tocam o círculo; retorna a quantidade.
func query(x: float, z: float, r: float, out: PackedInt32Array) -> int:
	var x0 := maxi(0, int(floor((x - r - min_x) * inv)))
	var x1 := mini(cols - 1, int(floor((x + r - min_x) * inv)))
	var z0 := maxi(0, int(floor((z - r - min_z) * inv)))
	var z1 := mini(rows - 1, int(floor((z + r - min_z) * inv)))
	var n := 0
	var cap := out.size()
	var hd := head
	var nx := next
	var cz := z0
	while cz <= z1:
		var c := cz * cols + x0
		var ce := cz * cols + x1
		while c <= ce:
			var j := hd[c]
			while j >= 0:
				if n >= cap: return n
				out[n] = j
				n += 1
				j = nx[j]
			c += 1
		cz += 1
	return n
