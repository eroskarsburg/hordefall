class_name Terrain
extends RefCounted
## Terreno procedural (src/game/terrain.ts): heightmap, biomas, obstáculos, baús, santuários,
## locais, covis e o portal do chefe.

const MAP_AREA_SCALE := 0.5
static var MAP_HALF: int = int(Js.round(345.0 * sqrt(MAP_AREA_SCALE)))
static var PLAY_HALF: int = MAP_HALF - 10

const OB_ROCK := 0
const OB_TREE := 1
const OB_PILLAR := 2
const OB_GRAVE := 3
const OB_CRYPT := 4
const OB_STATUE := 5
const OB_CAIRN := 6
const OBSTACLE_KINDS := 7

## Vilões que guardam covis, por ato.
const LAIR_VILLAINS := { 1: ["butcher", "bride", "witch"], 2: ["flayed_lord", "cinder_witch", "reaper"], 3: ["butcher", "witch", "reaper"] }
## Altura da superfície da água/lava.
const LIQUID_Y := -3.4

const MOVETEST := {
	"ramps": [{ "x": -64.0, "grade": 0.15 }, { "x": -32.0, "grade": 0.3 }, { "x": 0.0, "grade": 0.45 }, { "x": 32.0, "grade": 0.7 }, { "x": 64.0, "grade": 1.0 }],
	"rampStartZ": -40.0, "rampHeight": 8.0, "rampHalfWidth": 9.0, "plateauLen": 24.0,
	"slopes": [{ "x": -40.0, "grade": 0.2 }, { "x": 40.0, "grade": 0.35 }],
	"slopeStartZ": 30.0, "slopeHeight": 30.0, "slopeHalfWidth": 14.0,
}

static func by_area(n: float) -> int:
	return maxi(1, int(Js.round(n * MAP_AREA_SCALE)))

static func smooth(t: float) -> float:
	return t * t * (3.0 - 2.0 * t)

static func smoothstep(a: float, b: float, x: float) -> float:
	return smooth(minf(1.0, maxf(0.0, (x - a) / (b - a))))

class Obstacle:
	var x: float
	var z: float
	var r: float
	var h: float
	var kind: int
	var rot: float

## Ruído de valor 2D com reticulado aleatório.
class ValueNoise:
	const N := 256
	var v := PackedFloat32Array()
	func _init(rng: Rng) -> void:
		v.resize(N * N)
		for i in v.size(): v[i] = rng.next() * 2.0 - 1.0
	func sample(x: float, z: float) -> float:
		var ix := int(floor(x))
		var iz := int(floor(z))
		var fx := Terrain.smooth(x - ix)
		var fz := Terrain.smooth(z - iz)
		var x0 := posmod(ix, N)
		var x1 := posmod(ix + 1, N)
		var z0 := posmod(iz, N) * N
		var z1 := posmod(iz + 1, N) * N
		var a := v[z0 + x0]
		var b := v[z0 + x1]
		var c := v[z1 + x0]
		var d := v[z1 + x1]
		return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz

var n: int = MAP_HALF * 2 + 1
var heights := PackedFloat32Array()
var obstacles: Array[Obstacle] = []
## Baús: { x, z, cost, opened, free, kind }
var chests: Array = []
## Santuários: { x, z, r, kind, charge, used }
var shrines: Array = []
## Locais: { x, z, kind: campfire|altar|merchant, offers?, used, charge }
var sites: Array = []
## Covis: { x, z, villain, state }
var lairs: Array = []
var plateaus: Array = []
var grid: Array = []
var grid_cell := 10
var grid_cols: int
var biome_noise: ValueNoise
var stage: int
var abyss: bool
var layout: String
## Portal do chefe ({x, z}; null na pista e na arena).
var portal = null
## Saída de push_out.
var out_x := 0.0
var out_z := 0.0

var _taken: Array = []
var _rng: Rng

func _init(rng: Rng, stg: int = 1, lay: String = "run") -> void:
	stage = stg
	layout = lay
	abyss = stage == 2 and layout == "run"
	_rng = rng
	var noise := ValueNoise.new(rng)
	biome_noise = ValueNoise.new(rng)
	var ridge := ValueNoise.new(rng)
	grid_cols = int(ceil(float(MAP_HALF * 2) / grid_cell))
	for i in grid_cols * grid_cols: grid.append(PackedInt32Array())
	heights.resize(n * n)

	if layout != "run":
		for iz in n:
			for ix in n:
				heights[iz * n + ix] = arena_height(ix - MAP_HALF, iz - MAP_HALF) if layout == "arena" else move_test_height(ix - MAP_HALF, iz - MAP_HALF)
		return

	# Platôs: topo plano, penhasco em volta e UMA rampa de acesso (o resto só no pulo).
	for i in by_area(22 if abyss else 16):
		var a := rng.range_f(0, TAU)
		var d := rng.range_f(70, PLAY_HALF - 45)
		plateaus.append({ "x": cos(a) * d, "z": sin(a) * d, "r": rng.range_f(13, 26), "h": rng.range_f(6.5, 12), "ramp": rng.range_f(0, TAU) })

	var mount_k := 40.0 if abyss else 30.0
	if HordeCore.available(): heights = HordeCore.make_heights(self, noise.v, ridge.v, mount_k)
	else: _shape(noise, ridge, mount_k)
	var hh := heights

	# Ato II: a lava preenche as bacias (anda-se na superfície, com os pés no magma)
	if abyss:
		for i in hh.size():
			if hh[i] < LIQUID_Y - 0.12: hh[i] = LIQUID_Y - 0.12
		heights = hh

	# Recompensas no topo dos platôs: quem sobe (pela rampa ou no pulo) é recompensado.
	for k in plateaus.size():
		var m: Dictionary = plateaus[k]
		if k % 2 == 0:
			chests.append({ "x": m.x, "z": m.z, "cost": 0.0, "opened": false, "free": false, "kind": "gold" if k % 4 == 0 else "blood" })
			_taken.append([m.x, m.z, 3.0])
		elif k % 4 == 1:
			shrines.append({ "x": m.x, "z": m.z, "r": 3.5, "kind": "power", "charge": 0.0, "used": false })
			_taken.append([m.x, m.z, 5.0])

	# Covis de vilões: longe do centro e entre si.
	var lair_angle := rng.range_f(0, TAU)
	var lv: Array = LAIR_VILLAINS[mini(3, stage)]
	for k in lv.size():
		var a := lair_angle + (float(k) / lv.size()) * TAU + rng.range_f(-0.3, 0.3)
		var d := rng.range_f(PLAY_HALF * 0.55, PLAY_HALF - 40)
		var x := cos(a) * d
		var z := sin(a) * d
		_taken.append([x, z, 12.0])
		lairs.append({ "x": x, "z": z, "villain": lv[k], "state": 0 })

	# Portal do chefe: num ponto plano, longe do início, em direção aleatória.
	var pd: Array = C.B.RUN.portalDist
	for k in 60:
		if portal != null: break
		var a := rng.range_f(0, TAU)
		var d := rng.range_f(pd[0], pd[1])
		var x := cos(a) * d
		var z := sin(a) * d
		if _free(x, z, 7) and slope_at(x, z) < 0.3:
			_taken.append([x, z, 9.0])
			portal = { "x": x, "z": z }
	if portal == null: portal = { "x": float(pd[0]), "z": 0.0 }

	var shrine_kinds := []
	for i in by_area(9): shrine_kinds.append("power")
	for i in by_area(5): shrine_kinds.append("greed")
	for i in by_area(6): shrine_kinds.append("curse")
	for kind in shrine_kinds:
		var p = _place(5)
		if p: shrines.append({ "x": p[0], "z": p[1], "r": 3.5, "kind": kind, "charge": 0.0, "used": false })
	for i in by_area(10):
		var p = _place(3, 30, 30)
		if p: sites.append({ "x": p[0], "z": p[1], "kind": "campfire", "used": false, "charge": float(C.B.SITES.campfireCharge) })
	for i in by_area(8):
		var p = _place(3, 30, 40)
		if p: sites.append({ "x": p[0], "z": p[1], "kind": "altar", "used": false, "charge": 0.0 })
	for i in by_area(C.B.MERCHANT.count):
		var p = _place(3, 30, 35)
		if p: sites.append({ "x": p[0], "z": p[1], "kind": "merchant", "used": false, "charge": 0.0 })

	for i in by_area(48):
		var p = _place(2)
		if p: chests.append({ "x": p[0], "z": p[1], "cost": 0.0, "opened": false, "free": false, "kind": "wood" if i < 4 else _chest_roll() })

	for i in by_area(1300):
		var x := rng.range_f(-PLAY_HALF + 8, PLAY_HALF - 8)
		var z := rng.range_f(-PLAY_HALF + 8, PLAY_HALF - 8)
		var biome := biome_at(x, z)
		var u := rng.next()
		var kind: int
		if biome == "cemetery":
			kind = OB_GRAVE if u < 0.55 else (OB_CRYPT if u < 0.63 else (OB_STATUE if u < 0.72 else (OB_TREE if u < 0.87 else OB_ROCK)))
		elif biome == "forest":
			kind = OB_TREE if u < 0.72 else (OB_ROCK if u < 0.9 else OB_CAIRN)
		elif biome == "swamp":
			if rng.next() < 0.5: continue
			kind = OB_TREE if u < 0.55 else (OB_ROCK if u < 0.75 else OB_CAIRN)
		else:
			kind = OB_PILLAR if u < 0.4 else (OB_STATUE if u < 0.58 else (OB_ROCK if u < 0.88 else OB_CRYPT))
		var r := _ob_size(kind)
		if not _free(x, z, r): continue
		_taken.append([x, z, r])
		var o := Obstacle.new()
		o.x = x
		o.z = z
		o.r = r
		o.h = _ob_height(kind, r)
		o.kind = kind
		o.rot = rng.range_f(0, TAU)
		obstacles.append(o)
		_insert_grid(obstacles.size() - 1, o)
	_taken.clear()

## Relevo em GDScript (referência; HordeCore.make_heights faz o mesmo em C++).
func _shape(noise: ValueNoise, ridge: ValueNoise, mount_k: float) -> void:
	var hh := PackedFloat32Array()
	hh.resize(n * n)
	var pl := plateaus
	for iz in n:
		var z := float(iz - MAP_HALF)
		for ix in n:
			var x := float(ix - MAP_HALF)
			# relevo base (colinas largas + ondulação + detalhe)
			var h := noise.sample(x / 95.0, z / 95.0) * 13.0 + noise.sample(x / 34.0 + 50.0, z / 34.0 + 50.0) * 4.5 + noise.sample(x / 11.0 + 100.0, z / 11.0 + 100.0) * 0.8
			# cordilheiras: ruído "ridged" (1-|n|)^3 só onde a máscara de montanha permite
			var mount_mask := smoothstep(0.05, 0.4, ridge.sample(x / 170.0 + 9.0, z / 170.0 - 4.0))
			if mount_mask > 0.0:
				var rn := 1.0 - absf(ridge.sample(x / 62.0, z / 62.0))
				h += rn * rn * rn * mount_k * mount_mask
			# ravinas: vales estreitos e fundos
			var rv := 1.0 - absf(noise.sample(x / 58.0 + 200.0, z / 58.0 - 70.0))
			var rav_mask := smoothstep(-0.1, 0.3, ridge.sample(x / 140.0 - 30.0, z / 140.0 + 60.0))
			h -= smoothstep(0.9, 0.985, rv) * 9.0 * rav_mask
			# platôs com penhascos
			for m in pl:
				var dx: float = x - m.x
				var dz: float = z - m.z
				var mr: float = m.r
				if absf(dx) > mr * 2.0 or absf(dz) > mr * 2.0: continue
				var d := Js.hypot(dx, dz)
				var da := fmod(absf(atan2(dz, dx) - m.ramp), TAU)
				if da > PI: da = TAU - da
				# na rampa o declive se estende até 2x o raio; fora dela cai em poucos metros
				var ramp_w := smoothstep(0.42, 0.18, da)
				var outer := mr * (1.0 + ramp_w * 1.1)
				var inner := mr * 0.86
				var top: float = m.h + noise.sample(x / 9.0 + 300.0, z / 9.0) * 0.35
				var k := 1.0 - smoothstep(inner, outer, d)
				if k > 0.0: h = maxf(h, h * (1.0 - k) + (h * 0.3 + top) * k)
			# pântano afunda o terreno
			var sw := swampness(x, z)
			if sw > 0.0: h = h * (1.0 - sw * 0.75) - sw * 3.2
			# clareira do início, plana
			h *= smoothstep(12, 55, Js.hypot(x, z))
			# borda: cordilheira alta que fecha o vale
			h += smoothstep(PLAY_HALF - 45, MAP_HALF, maxf(absf(x), absf(z))) * 38.0
			hh[iz * n + ix] = h
	heights = hh

func _chest_roll() -> String:
	var r := _rng.next()
	return "wood" if r < 0.34 else ("iron" if r < 0.68 else ("gold" if r < 0.8 else ("blood" if r < 0.9 else "mimic")))

func _ob_size(kind: int) -> float:
	match kind:
		OB_ROCK: return _rng.range_f(1.2, 3.2)
		OB_TREE: return _rng.range_f(0.5, 0.9)
		OB_PILLAR: return _rng.range_f(1.0, 1.6)
		OB_GRAVE: return _rng.range_f(0.45, 0.6)
		OB_CRYPT: return _rng.range_f(2.6, 3.4)
		OB_STATUE: return _rng.range_f(0.9, 1.2)
		_: return _rng.range_f(0.8, 1.1)

func _ob_height(kind: int, r: float) -> float:
	match kind:
		OB_ROCK: return r * _rng.range_f(0.7, 1.3)
		OB_TREE: return _rng.range_f(5, 9)
		OB_PILLAR: return _rng.range_f(3, 10)
		OB_GRAVE: return _rng.range_f(1.1, 1.6)
		OB_CRYPT: return _rng.range_f(4.5, 6)
		OB_STATUE: return _rng.range_f(3.6, 4.6)
		_: return _rng.range_f(1, 1.5)

func _free(x: float, z: float, r: float) -> bool:
	if Js.hypot(x, z) < 14.0 + r: return false
	# nada em encosta íngreme (nem no meio do penhasco), nem dentro da lava (Ato II)
	if slope_at(x, z) > 0.75: return false
	if abyss and swampness(x, z) > 0.25: return false
	for t in _taken:
		if absf(t[0] - x) < t[2] + r + 1.5 and Js.hypot(t[0] - x, t[1] - z) < t[2] + r + 1.5: return false
	return true

func _place(r: float, tries: int = 30, min_d: float = 0.0):
	for k in tries:
		var x := _rng.range_f(-PLAY_HALF + 8, PLAY_HALF - 8)
		var z := _rng.range_f(-PLAY_HALF + 8, PLAY_HALF - 8)
		if min_d and Js.hypot(x, z) < min_d: continue
		if _free(x, z, r):
			_taken.append([x, z, r])
			return [x, z]
	return null

## Lava (Ato II): baixadas do 'pântano' viram rios de magma.
func is_lava(x: float, z: float) -> bool:
	return abyss and height(x, z) < LIQUID_Y - 0.05

## 0..1: quanto o ponto é pântano.
func swampness(x: float, z: float) -> float:
	return smoothstep(-0.18, -0.4, biome_noise.sample(x / 110.0 + 7.0, z / 110.0 + 3.0))

func biome_at(x: float, z: float) -> String:
	if layout != "run": return "ruins" if layout == "arena" else "cemetery"
	if Js.hypot(x, z) < 45.0: return "cemetery"
	var a := biome_noise.sample(x / 110.0 + 7.0, z / 110.0 + 3.0)
	if a < -0.25: return "swamp"
	if a > 0.18: return "forest"
	return "cemetery" if biome_noise.sample(x / 80.0 + 40.0, z / 80.0 + 11.0) > -0.05 else "ruins"

## Versão da grade de obstáculos (o núcleo em C++ recebe uma cópia achatada quando muda).
var obs_version := 0
var obs_sent := -1

func _insert_grid(idx: int, o: Obstacle) -> void:
	obs_version += 1
	var c := float(grid_cell)
	var x0 := int(floor((o.x - o.r + MAP_HALF) / c))
	var x1 := int(floor((o.x + o.r + MAP_HALF) / c))
	var z0 := int(floor((o.z - o.r + MAP_HALF) / c))
	var z1 := int(floor((o.z + o.r + MAP_HALF) / c))
	for z in range(z0, z1 + 1):
		for x in range(x0, x1 + 1):
			if x >= 0 and z >= 0 and x < grid_cols and z < grid_cols:
				var cell: PackedInt32Array = grid[z * grid_cols + x]
				cell.append(idx)

func height(x: float, z: float) -> float:
	var fx := x + MAP_HALF
	var fz := z + MAP_HALF
	if fx < 0.0: fx = 0.0
	elif fx > n - 1.001: fx = n - 1.001
	if fz < 0.0: fz = 0.0
	elif fz > n - 1.001: fz = n - 1.001
	var ix := int(fx)
	var iz := int(fz)
	var tx := fx - ix
	var tz := fz - iz
	var i := iz * n + ix
	var a := heights[i]
	var b := heights[i + 1]
	var c := heights[i + n]
	var d := heights[i + n + 1]
	return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz

## Inclinação (subida por unidade horizontal). >1,2 é penhasco.
func slope_at(x: float, z: float) -> float:
	return Js.hypot(grad_x(x, z), grad_z(x, z))

func grad_x(x: float, z: float) -> float:
	return height(x + 0.5, z) - height(x - 0.5, z)

func grad_z(x: float, z: float) -> float:
	return height(x, z + 0.5) - height(x, z - 0.5)

## Lápides num raio (para o evento "os túmulos se abrem").
func graves_near(x: float, z: float, r: float, mx: int) -> Array[Obstacle]:
	var out: Array[Obstacle] = []
	for o in obstacles:
		if o.kind != OB_GRAVE and o.kind != OB_CRYPT: continue
		var d := Js.hypot(o.x - x, o.z - z)
		if d < r and d > 8.0: out.append(o)
		if out.size() >= mx: break
	return out

## Altura do topo de um obstáculo (árvores não têm topo: a copa não segura ninguém).
func ob_top(o: Obstacle) -> float:
	return INF if o.kind == OB_TREE else height(o.x, o.z) + o.h

## Chão sob um ponto contando o topo dos obstáculos até a altura `y`.
func floor_at(x: float, z: float, y: float) -> float:
	var h := height(x, z)
	var cx := int(floor((x + MAP_HALF) / grid_cell))
	var cz := int(floor((z + MAP_HALF) / grid_cell))
	if cx < 0 or cz < 0 or cx >= grid_cols or cz >= grid_cols: return h
	for k in grid[cz * grid_cols + cx]:
		var o := obstacles[k]
		var dx := x - o.x
		var dz := z - o.z
		if dx * dx + dz * dz > o.r * o.r: continue
		var top := ob_top(o)
		if top <= y and top > h: h = top
	return h

## Empurra um círculo para fora dos obstáculos; resultado em out_x/out_z. True se houve colisão.
## `y` (pés): obstáculos com o topo abaixo disso não empurram (o herói passa ou fica por cima).
func push_out(x: float, z: float, r: float, y: float = -INF) -> bool:
	out_x = x
	out_z = z
	var cx := int(floor((x + MAP_HALF) / grid_cell))
	var cz := int(floor((z + MAP_HALF) / grid_cell))
	if cx < 0 or cz < 0 or cx >= grid_cols or cz >= grid_cols: return false
	var list: PackedInt32Array = grid[cz * grid_cols + cx]
	var hit := false
	for k in list.size():
		var o := obstacles[list[k]]
		var dx := out_x - o.x
		var dz := out_z - o.z
		var mn := o.r + r
		var d2 := dx * dx + dz * dz
		if d2 >= mn * mn: continue
		if y > -1e9 and ob_top(o) <= y: continue
		var d := sqrt(d2)
		if d == 0.0: d = 0.0001
		out_x = o.x + (dx / d) * mn
		out_z = o.z + (dz / d) * mn
		hit = true
	return hit

static func move_test_height(x: float, z: float) -> float:
	var M := MOVETEST
	var h := 0.0
	for r in M.ramps:
		if absf(x - r.x) > M.rampHalfWidth: continue
		var d: float = M.rampStartZ - z
		var len: float = M.rampHeight / r.grade
		if d > 0 and d <= len: h = d * r.grade
		elif d > len and d <= len + M.plateauLen: h = M.rampHeight
	for sl in M.slopes:
		if absf(x - sl.x) > M.slopeHalfWidth: continue
		var d: float = z - M.slopeStartZ
		if d > 0: h = maxf(h, minf(M.slopeHeight, d * sl.grade))
	h += smoothstep(PLAY_HALF - 45, MAP_HALF, maxf(absf(x), absf(z))) * 38.0
	return h

static func arena_height(x: float, z: float) -> float:
	var d := Js.hypot(x, z)
	var ar: float = C.B.RUN.arenaRadius
	return smoothstep(ar, ar + 6, d) * 14.0 + smoothstep(ar + 6, ar + 40, d) * 24.0

## Grade de obstáculos achatada para o núcleo em C++: início de cada célula em `flat_grid_items`.
func flat_grid_start() -> PackedInt32Array:
	var out := PackedInt32Array()
	out.resize(grid.size() + 1)
	var acc := 0
	for k in grid.size():
		out[k] = acc
		acc += (grid[k] as PackedInt32Array).size()
	out[grid.size()] = acc
	return out

func flat_grid_items() -> PackedInt32Array:
	var out := PackedInt32Array()
	for c in grid: out.append_array(c)
	return out

## x, z, r de cada obstáculo (em double, como no GDScript).
func flat_obs() -> PackedFloat64Array:
	var out := PackedFloat64Array()
	out.resize(obstacles.size() * 3)
	for k in obstacles.size():
		var o := obstacles[k]
		out[k * 3] = o.x
		out[k * 3 + 1] = o.z
		out[k * 3 + 2] = o.r
	return out
