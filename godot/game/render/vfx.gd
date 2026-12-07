class_name Vfx
extends RefCounted
## Arte de efeitos (src/render/vfxAtlas.ts, vfxStyles.ts, sprites.ts): um atlas procedural em tons
## de branco (a cor vem por instância), sprites instanciados (billboard, chapados no chão ou
## esticados num eixo), partículas, raios, cones, ondas e as artes das armas e habilidades.

const CELL_DOT := 0
const CELL_RING := 1
const CELL_SPARK := 2
const CELL_RUNE := 3
const CELL_STAR := 4
const CELL_SMOKE := 5
const CELL_SHARD := 6
const CELL_CRESCENT := 7
const CELL_HEART := 8
const CELL_FLAME := 9
const CELL_DISC := 10
const CELL_RAYS := 11
const CELL_SKULL := 12
const CELL_FEATHER := 13
const CELL_THORN := 14
const CELL_HAND := 15
const ATLAS_PX := 64

const MAX_PARTICLES := 2200

## Sprite batch: quad instanciado com célula do atlas (custom.x) e brilho (custom.y).
class SpriteBatch:
	var mm := MultiMesh.new()
	var node := MultiMeshInstance3D.new()
	var buf := PackedFloat32Array()
	var n := 0
	var cap := 0
	func _init(capacity: int, mat: Material) -> void:
		cap = capacity
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.use_custom_data = true
		var q := QuadMesh.new()
		q.size = Vector2(1, 1)
		mm.mesh = q
		mm.instance_count = capacity
		mm.visible_instance_count = 0
		buf.resize(capacity * 20)
		node.multimesh = mm
		node.material_override = mat
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		node.custom_aabb = AABB(Vector3(-1e5, -1e5, -1e5), Vector3(2e5, 2e5, 2e5))
	func begin() -> void:
		n = 0
	func push(bs: Basis, x: float, y: float, z: float, cell: int, col: Color, glow: float) -> void:
		if n >= cap: return
		var o := n * 20
		buf[o] = bs.x.x; buf[o + 1] = bs.y.x; buf[o + 2] = bs.z.x; buf[o + 3] = x
		buf[o + 4] = bs.x.y; buf[o + 5] = bs.y.y; buf[o + 6] = bs.z.y; buf[o + 7] = y
		buf[o + 8] = bs.x.z; buf[o + 9] = bs.y.z; buf[o + 10] = bs.z.z; buf[o + 11] = z
		buf[o + 12] = col.r; buf[o + 13] = col.g; buf[o + 14] = col.b; buf[o + 15] = col.a
		buf[o + 16] = cell; buf[o + 17] = glow; buf[o + 18] = 0; buf[o + 19] = 0
		n += 1
	func end() -> void:
		mm.visible_instance_count = n
		if n > 0: RenderingServer.multimesh_set_buffer(mm.get_rid(), buf)

var root := Node3D.new()
var add: SpriteBatch
var mix: SpriteBatch
var atlas: ImageTexture
## Densidade de partículas (opção do jogador).
var density := 1.0
var time := 0.0
var cam_basis := Basis()

# partículas (SoA)
var px := PackedFloat32Array()
var py := PackedFloat32Array()
var pz := PackedFloat32Array()
var pvx := PackedFloat32Array()
var pvy := PackedFloat32Array()
var pvz := PackedFloat32Array()
var plife := PackedFloat32Array()
var pmax := PackedFloat32Array()
var psize := PackedFloat32Array()
var pcol := PackedColorArray()
var pcell := PackedInt32Array()
var pgrav := PackedFloat32Array()
var pcount := 0
var active := 0
var _rng := RandomNumberGenerator.new()

# raios: [x0,y0,z0,x1,y1,z1,color,t]
var bolts: Array = []
# ondas/efeitos temporários: { kind, x, y, z, r, color, t, dur }
var fxs: Array = []

func _init(parent: Node3D) -> void:
	parent.add_child(root)
	atlas = _build_atlas()
	var sh_add: Shader = load("res://game/shaders/sprite.gdshader")
	var sh_mix: Shader = load("res://game/shaders/sprite_mix.gdshader")
	var m1 := ShaderMaterial.new()
	m1.shader = sh_add
	m1.set_shader_parameter("atlas", atlas)
	var m2 := ShaderMaterial.new()
	m2.shader = sh_mix
	m2.set_shader_parameter("atlas", atlas)
	add = SpriteBatch.new(6000, m1)
	mix = SpriteBatch.new(1200, m2)
	root.add_child(mix.node)
	root.add_child(add.node)
	for arr in [px, py, pz, pvx, pvy, pvz, plife, pmax, psize, pgrav]: arr.resize(MAX_PARTICLES)
	pcol.resize(MAX_PARTICLES)
	pcell.resize(MAX_PARTICLES)

static func rgb(hex: int, a: float = 1.0) -> Color:
	return Color8((hex >> 16) & 255, (hex >> 8) & 255, hex & 255, int(a * 255))

# ---------------------------------------------------------------- atlas procedural

func _build_atlas() -> ImageTexture:
	var S := ATLAS_PX
	var img := Image.create(S * 4, S * 4, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	for cell in 16:
		var ox := (cell % 4) * S
		var oy := (cell / 4) * S
		for y in S:
			for x in S:
				var u := (x + 0.5) / S * 2.0 - 1.0
				var v := (y + 0.5) / S * 2.0 - 1.0
				var a := _cell_alpha(cell, u, v)
				if a > 0.003: img.set_pixel(ox + x, oy + y, Color(1, 1, 1, clampf(a, 0, 1)))
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)

static func _cell_alpha(cell: int, u: float, v: float) -> float:
	var r := sqrt(u * u + v * v)
	var ang := atan2(v, u)
	match cell:
		CELL_DOT: return pow(maxf(0.0, 1.0 - r), 2.0)
		CELL_RING: return maxf(0.0, 1.0 - absf(r - 0.85) / 0.12) * (1.0 if r < 1.0 else 0.0)
		CELL_SPARK: return pow(maxf(0.0, 1.0 - sqrt(u * u * 9.0 + v * v)), 1.5)
		CELL_RUNE:
			var ring := maxf(0.0, 1.0 - absf(r - 0.86) / 0.06) + maxf(0.0, 1.0 - absf(r - 0.62) / 0.04)
			var spokes := 0.0
			if r > 0.62 and r < 0.86: spokes = maxf(0.0, 1.0 - absf(sin(ang * 6.0)) / 0.12) * 0.9
			var tri := 0.0
			for k in 3:
				var a0 := k * TAU / 3.0 + PI / 2.0
				var d := absf(u * cos(a0) + v * sin(a0) + 0.31)
				if r < 0.62: tri = maxf(tri, maxf(0.0, 1.0 - d / 0.035))
			return clampf(ring + spokes + tri, 0.0, 1.0)
		CELL_STAR:
			var s := maxf(0.0, 1.0 - absf(u) * 8.0) * maxf(0.0, 1.0 - absf(v)) + maxf(0.0, 1.0 - absf(v) * 8.0) * maxf(0.0, 1.0 - absf(u))
			return clampf(s + pow(maxf(0.0, 1.0 - r * 2.0), 2.0), 0.0, 1.0)
		CELL_SMOKE:
			var n := 0.75 + 0.25 * sin(u * 7.0 + v * 3.0) * sin(v * 6.0 - u * 2.0)
			return pow(maxf(0.0, 1.0 - r), 1.4) * n * 0.8
		CELL_SHARD:
			return maxf(0.0, 1.0 - (absf(u) * 2.4 + absf(v))) * 1.4
		CELL_CRESCENT:
			var outer := 1.0 - smoothstep(0.86, 0.96, r)
			var inner := smoothstep(0.62, 0.72, sqrt(u * u + (v + 0.25) * (v + 0.25)))
			return outer * inner * (1.0 if v < 0.3 else 0.0)
		CELL_HEART:
			var x := u * 1.15
			var y := -v * 1.15 + 0.25
			var h := pow(x * x + y * y - 0.5, 3.0) - x * x * y * y * y
			return 1.0 if h < 0.0 else 0.0
		CELL_FLAME:
			var w := 1.0 - absf(u) / maxf(0.05, (1.0 - (v + 1.0) * 0.5) * 0.9)
			return clampf(w, 0.0, 1.0) * clampf((v + 1.0) * 0.9, 0.0, 1.0)
		CELL_DISC: return 1.0 - smoothstep(0.9, 1.0, r)
		CELL_RAYS: return pow(maxf(0.0, cos(ang * 8.0)), 6.0) * maxf(0.0, 1.0 - r) + pow(maxf(0.0, 1.0 - r * 2.5), 2.0)
		CELL_SKULL:
			var head := 1.0 - smoothstep(0.55, 0.62, sqrt(u * u + (v + 0.12) * (v + 0.12) * 1.1))
			var jaw := 1.0 if (absf(u) < 0.32 and v > 0.25 and v < 0.62) else 0.0
			var eyes := 1.0 if (sqrt((absf(u) - 0.23) * (absf(u) - 0.23) + (v + 0.05) * (v + 0.05)) < 0.14) else 0.0
			return clampf(head + jaw - eyes, 0.0, 1.0)
		CELL_FEATHER:
			var spine := maxf(0.0, 1.0 - absf(u - v * 0.15) * 30.0) * (1.0 if absf(v) < 0.95 else 0.0)
			var vane := maxf(0.0, 1.0 - absf(u) / maxf(0.01, 0.35 * (1.0 - v * v))) * 0.7
			return clampf(spine + vane, 0.0, 1.0)
		CELL_THORN:
			return maxf(0.0, 1.0 - (absf(u) * 5.0 / maxf(0.05, (1.0 - v) * 0.6) + 0.0)) * (1.0 if absf(v) < 1.0 else 0.0)
		CELL_HAND:
			var palm := 1.0 - smoothstep(0.35, 0.42, sqrt(u * u + (v - 0.35) * (v - 0.35)))
			var fingers := 0.0
			for k in 4:
				var fx := -0.3 + k * 0.2
				if absf(u - fx) < 0.07 and v < 0.2 and v > -0.75 + absf(fx) * 0.5: fingers = 1.0
			return clampf(palm + fingers, 0.0, 1.0)
	return 0.0

# ---------------------------------------------------------------- primitivas

func begin(t: float, camb: Basis) -> void:
	time = t
	cam_basis = camb
	add.begin()
	mix.begin()

func end(dt: float) -> void:
	_update_particles(dt)
	_draw_bolts(dt)
	_draw_fx(dt)
	add.end()
	mix.end()

## Sprite de frente para a câmera.
func bill(cell: int, x: float, y: float, z: float, size: float, rot: float, col: Color, glow: float = 1.0, additive: bool = true) -> void:
	var b := cam_basis * Basis(Vector3(0, 0, 1), rot)
	b = b.scaled_local(Vector3(size, size, size))
	(add if additive else mix).push(b, x, y, z, cell, col, glow)

## Sprite deitado no chão (decalque).
func flat(cell: int, x: float, y: float, z: float, size: float, rot: float, col: Color, glow: float = 1.0, additive: bool = true) -> void:
	var b := Basis(Vector3.UP, rot) * Basis(Vector3.RIGHT, -PI / 2)
	b = b.scaled_local(Vector3(size, size, size))
	(add if additive else mix).push(b, x, y, z, cell, col, glow)

## Sprite esticado ao longo de (dx,dy,dz), virado para a câmera (rastros, raios, lasers).
func axis(cell: int, x: float, y: float, z: float, width: float, length: float, dx: float, dy: float, dz: float, col: Color, glow: float = 1.0) -> void:
	var d := Vector3(dx, dy, dz)
	if d.length_squared() < 1e-8: return
	d = d.normalized()
	var to_cam := cam_basis.z
	var side := d.cross(to_cam)
	if side.length_squared() < 1e-6: side = d.cross(Vector3.UP)
	side = side.normalized()
	var nrm := side.cross(d)
	var b := Basis(side * width, d * length, nrm)
	add.push(b, x, y, z, cell, col, glow)

# ---------------------------------------------------------------- partículas

func spawn(x: float, y: float, z: float, color: int, count: int, speed: float = 6.0, cell: int = CELL_DOT, size: float = 0.35, grav: float = 9.0, life: float = 0.6) -> void:
	var n := int(ceil(count * density))
	var col := rgb(color)
	for k in n:
		var i := pcount
		if i >= MAX_PARTICLES:
			i = _rng.randi() % MAX_PARTICLES
		else: pcount += 1
		var a := _rng.randf() * TAU
		var e := _rng.randf_range(-0.2, 1.0)
		var s := speed * _rng.randf_range(0.35, 1.0)
		px[i] = x; py[i] = y; pz[i] = z
		pvx[i] = cos(a) * cos(e) * s
		pvy[i] = sin(e) * s + speed * 0.3
		pvz[i] = sin(a) * cos(e) * s
		var l := life * _rng.randf_range(0.6, 1.2)
		plife[i] = l
		pmax[i] = l
		psize[i] = size * _rng.randf_range(0.7, 1.3)
		pcol[i] = col
		pcell[i] = cell
		pgrav[i] = grav

func _update_particles(dt: float) -> void:
	var i := 0
	while i < pcount:
		plife[i] -= dt
		if plife[i] <= 0.0:
			pcount -= 1
			px[i] = px[pcount]; py[i] = py[pcount]; pz[i] = pz[pcount]
			pvx[i] = pvx[pcount]; pvy[i] = pvy[pcount]; pvz[i] = pvz[pcount]
			plife[i] = plife[pcount]; pmax[i] = pmax[pcount]; psize[i] = psize[pcount]
			pcol[i] = pcol[pcount]; pcell[i] = pcell[pcount]; pgrav[i] = pgrav[pcount]
			continue
		pvy[i] -= pgrav[i] * dt
		var drag := 1.0 - 2.0 * dt
		pvx[i] *= drag
		pvz[i] *= drag
		px[i] += pvx[i] * dt
		py[i] += pvy[i] * dt
		pz[i] += pvz[i] * dt
		var k := plife[i] / pmax[i]
		var c := pcol[i]
		c.a = k
		bill(pcell[i], px[i], py[i], pz[i], psize[i] * (0.5 + k * 0.5), 0.0, c, 1.6)
		i += 1
	active = pcount

# ---------------------------------------------------------------- raios, cones, ondas

func lightning(x0: float, y0: float, z0: float, x1: float, y1: float, z1: float, color: int) -> void:
	bolts.append([Vector3(x0, y0, z0), Vector3(x1, y1, z1), rgb(color), 0.0, _rng.randi()])

func _draw_bolts(dt: float) -> void:
	var keep := []
	for b in bolts:
		b[3] += dt
		if b[3] > 0.18: continue
		keep.append(b)
		var a: Vector3 = b[0]
		var e: Vector3 = b[1]
		var col: Color = b[2]
		col.a = 1.0 - b[3] / 0.18
		var r := RandomNumberGenerator.new()
		r.seed = b[4] + int(time * 30.0)
		var prev := a
		var segs := 6
		for s in range(1, segs + 1):
			var p := a.lerp(e, float(s) / segs)
			if s < segs: p += Vector3(r.randf_range(-0.5, 0.5), r.randf_range(-0.4, 0.4), r.randf_range(-0.5, 0.5))
			var d := p - prev
			var mid := (p + prev) * 0.5
			axis(CELL_SPARK, mid.x, mid.y, mid.z, 0.35, d.length() * 1.15, d.x, d.y, d.z, col, 2.2)
			axis(CELL_SPARK, mid.x, mid.y, mid.z, 0.12, d.length() * 1.1, d.x, d.y, d.z, Color(1, 1, 1, col.a), 2.0)
			prev = p
	bolts = keep

## Sopro em cone (chamas).
func cone(x: float, y: float, z: float, a: float, r: float, color: int, half: float) -> void:
	for k in int(18 * density):
		var t := _rng.randf()
		var ang := a + _rng.randf_range(-half, half) * 0.9
		var sp := r * (0.6 + t * 0.9) / 0.35
		var i := pcount
		if i >= MAX_PARTICLES: return
		pcount += 1
		px[i] = x; py[i] = y; pz[i] = z
		pvx[i] = sin(ang) * sp
		pvy[i] = _rng.randf_range(-0.5, 1.5)
		pvz[i] = cos(ang) * sp
		plife[i] = 0.35
		pmax[i] = 0.35
		psize[i] = 0.9 + t * 0.6
		pcol[i] = rgb(color)
		pcell[i] = CELL_FLAME if k % 2 == 0 else CELL_SMOKE
		pgrav[i] = -2.0

## Efeito temporário (anel, runa, impacto).
func pulse(kind: String, x: float, y: float, z: float, r: float, color: int, dur: float) -> void:
	fxs.append({ "kind": kind, "x": x, "y": y, "z": z, "r": r, "c": rgb(color), "t": 0.0, "dur": dur })

func _draw_fx(dt: float) -> void:
	var keep := []
	for f in fxs:
		f.t += dt
		if f.t >= f.dur: continue
		keep.append(f)
		var k: float = f.t / f.dur
		var fade := 1.0 - k
		var c: Color = f.c
		c.a = fade
		match f.kind:
			"wave":
				var R: float = 1.0 + (1.0 - pow(1.0 - k, 3.0)) * f.r
				flat(CELL_RING, f.x, f.y + 0.2, f.z, R * 2.1, 0.0, c, 1.4)
				flat(CELL_RUNE, f.x, f.y + 0.22, f.z, R * 1.7, f.t * 3.0, Color(c, fade * 0.8), 1.3)
			"impact":
				var R2: float = f.r * (0.4 + 0.8 * (1.0 - pow(1.0 - k, 2.0)))
				flat(CELL_RING, f.x, f.y + 0.15, f.z, R2 * 2.0, 0.0, c, 1.8)
				flat(CELL_DOT, f.x, f.y + 0.12, f.z, R2 * 2.2, 0.0, Color(c, fade * 0.6), 1.2)
			"rune":
				flat(CELL_RUNE, f.x, f.y + 0.2, f.z, f.r * 2.0 * (0.8 + k * 0.3), f.t * 2.0, c, 1.6)
				flat(CELL_RING, f.x, f.y + 0.18, f.z, f.r * 2.1, 0.0, c, 1.2)
			"pillar":
				axis(CELL_SPARK, f.x, f.y + 4.0, f.z, f.r * (1.0 - k), 9.0, 0, 1, 0, c, 2.0)
			"slash":
				bill(CELL_CRESCENT, f.x, f.y, f.z, f.r * (1.0 + k), f.t * 8.0, c, 2.0)
	fxs = keep

# ---------------------------------------------------------------- artes de jogo

## Projétil: orbe com halo e rastro (cores por instância); disco gira chapado.
func projectile(art: int, i: int, x: float, y: float, z: float, vx: float, vz: float, radius: float, color: int, owner: int) -> void:
	var c := rgb(color)
	var V: Dictionary = C.VFX
	if owner == 1 or art == V.get("HOSTILE", -1):
		bill(CELL_DOT, x, y, z, 1.1, 0.0, Color(1.0, 0.25, 0.45, 0.9), 1.6)
		bill(CELL_SKULL if art == V.get("BOSS_SHOT", -2) else CELL_STAR, x, y, z, 0.6, time * 4.0 + i, c, 1.4)
		return
	var sp := sqrt(vx * vx + vz * vz)
	if art == V.get("DISC", -1) or art == V.get("MOON", -2):
		flat(CELL_CRESCENT, x, y, z, radius * 3.0, time * 18.0 + i, c, 1.8)
		flat(CELL_DISC, x, y, z, radius * 1.6, 0.0, Color(c, 0.6), 1.2)
		return
	if art == V.get("FEATHER", -1):
		axis(CELL_FEATHER, x, y, z, 0.35, 0.9, vx, 0, vz, c, 1.4)
		return
	if art == V.get("THORN", -1):
		axis(CELL_THORN, x, y, z, 0.3, 0.8, vx, 0, vz, c, 1.6)
		return
	if art == V.get("SOUL", -1) or art == V.get("LANTERN", -1):
		bill(CELL_SKULL if art == V.get("SOUL", -1) else CELL_DOT, x, y, z, 0.7, 0.0, c, 1.6)
		if sp > 0.1: axis(CELL_SPARK, x - vx / sp * 0.6, y, z - vz / sp * 0.6, 0.4, 1.4, vx, 0, vz, Color(c, 0.6), 1.2)
		return
	var s := maxf(0.5, radius * 2.6)
	bill(CELL_DOT, x, y, z, s * 1.6, 0.0, Color(c, 0.7), 1.4)
	bill(CELL_STAR, x, y, z, s, time * 6.0 + i, Color(1, 1, 1, 0.9), 1.2)
	if sp > 0.1: axis(CELL_SPARK, x - vx / sp * s * 0.8, y, z - vz / sp * s * 0.8, s * 0.6, s * 2.2, vx, 0, vz, Color(c, 0.7), 1.4)

## Áreas: telegrafias (anel + preenchimento crescente), poças, minas, explosões.
func area(kind: int, art: int, i: int, x: float, y: float, z: float, r: float, life: float, max_life: float, delay: float, max_delay: float, color: int) -> void:
	var c := rgb(color)
	var gy := y + 0.15
	if kind == Stores.AR_TELEGRAPH or (kind == Stores.AR_STRIKE and delay > 0):
		var k := 1.0 - delay / maxf(0.01, max_delay) if max_delay > 0 else 1.0
		var hostile := kind == Stores.AR_TELEGRAPH
		var col := Color(c, 0.85)
		flat(CELL_RING, x, gy, z, r * 2.1, 0.0, col, 1.8 if hostile else 1.4)
		flat(CELL_DISC, x, gy - 0.01, z, r * 2.0 * k, 0.0, Color(c, 0.35), 1.0)
		if art == C.VFX.get("HANDS", -1):
			flat(CELL_HAND, x, gy + 0.02, z, r * 1.2, time, Color(0.55, 0.4, 0.35, 0.8 * k), 1.0, false)
		elif art == C.VFX.get("METEOR", -1):
			var h := (1.0 - k) * 26.0
			bill(CELL_FLAME, x, y + h + 1.0, z, 2.2, PI, Color(1.0, 0.45, 0.1, 1), 2.2)
			axis(CELL_SPARK, x, y + h + 4.0, z, 1.0, 6.0, 0, 1, 0, Color(1.0, 0.5, 0.2, 0.7), 1.6)
		return
	if kind == Stores.AR_POOL:
		var fade := minf(1.0, life / 0.6) * minf(1.0, (max_life - life) / 0.25)
		flat(CELL_DISC, x, gy, z, r * 2.0, 0.0, Color(c, 0.35 * fade), 1.0)
		flat(CELL_RUNE if art == C.VFX.get("HOLY", -1) else CELL_RING, x, gy + 0.01, z, r * 2.05, time * 0.5 + i, Color(c, 0.7 * fade), 1.3)
		if (int(time * 20.0) + i) % 6 == 0: spawn(x + _rng.randf_range(-r, r) * 0.7, gy, z + _rng.randf_range(-r, r) * 0.7, color, 1, 1.5, CELL_DOT, 0.4, -1.0, 0.8)
		return
	if kind == Stores.AR_MINE:
		var pulse_ := 0.7 + 0.3 * sin(time * 8.0 + i)
		flat(CELL_RUNE, x, gy, z, 1.4, time * 2.0, Color(c, 0.9), 1.6 * pulse_)
		bill(CELL_DOT, x, y + 0.4, z, 0.9 * pulse_, 0.0, c, 1.6)
		return
	if kind == Stores.AR_BLAST:
		var k2 := 1.0 - life / maxf(0.01, max_life)
		flat(CELL_RING, x, gy, z, r * 2.0 * (0.3 + 0.7 * k2), 0.0, Color(c, 1.0 - k2), 2.0)
		flat(CELL_DOT, x, gy, z, r * 2.0 * (0.5 + 0.5 * k2), 0.0, Color(c, 0.5 * (1.0 - k2)), 1.4)

## Impacto de uma telegrafia ou golpe do céu.
func fired(kind: int, art: int, x: float, y: float, z: float, r: float, color: int) -> void:
	pulse("impact", x, y, z, r, color, 0.45)
	spawn(x, y + 0.4, z, color, 14, 9.0, CELL_DOT, 0.45)
	if kind == Stores.AR_STRIKE: pulse("pillar", x, y, z, 1.2, color, 0.25)

## Arte das habilidades dos heróis.
func spell(id: String, x: float, y: float, z: float, r: float, color: int) -> void:
	match id:
		"void_rune", "consecrate", "soul_harvest":
			pulse("rune", x, y, z, r, color, 0.9)
			pulse("wave", x, y, z, r, color, 0.6)
		"funeral_pyre":
			pulse("wave", x, y, z, r, color, 0.7)
			for k in 10:
				var a := k * TAU / 10.0
				spawn(x + sin(a) * r * 0.7, y + 0.5, z + cos(a) * r * 0.7, color, 3, 5.0, CELL_FLAME, 0.9, -3.0, 0.9)
		"iron_wall":
			pulse("rune", x, y, z, r, color, 1.2)
		"shadow_step", "shadow_step_end":
			pulse("impact", x, y, z, r, color, 0.4)
			spawn(x, y + 1.0, z, color, 20, 7.0, CELL_SMOKE, 0.9, 1.0, 0.7)
		"thorn_waltz":
			pulse("wave", x, y, z, r, color, 0.5)
		"silver_dagger":
			pulse("slash", x, y + 1.0, z, 1.6, color, 0.2)
		_:
			pulse("wave", x, y, z, r, color, 0.6)

func shockwave(x: float, y: float, z: float, color: int) -> void:
	pulse("wave", x, y, z, 16.0, color, 0.7)
	spawn(x, y + 1.0, z, color, 30, 10.0)

func orbit_blade(x: float, y: float, z: float, a: float, area: float, color: int, evolved: bool) -> void:
	var c := rgb(color)
	flat(CELL_CRESCENT, x, y, z, 1.6 * sqrt(area) * (1.3 if evolved else 1.0), -a * 3.0 - time * 10.0, c, 1.9)
	bill(CELL_DOT, x, y, z, 1.0 * sqrt(area), 0.0, Color(c, 0.5), 1.2)

func aura(x: float, gy: float, z: float, r: float, color: int, evolved: bool) -> void:
	var c := rgb(color)
	flat(CELL_RING, x, gy, z, r * 2.05, 0.0, Color(c, 0.8), 1.4)
	flat(CELL_RUNE if evolved else CELL_DOT, x, gy - 0.01, z, r * 2.0, time * 0.6, Color(c, 0.22), 1.0)
	if int(time * 30.0) % 3 == 0:
		var a := _rng.randf() * TAU
		spawn(x + sin(a) * r, gy, z + cos(a) * r, color, 1, 1.0, CELL_FLAME, 0.6, -2.0, 0.6)

func laser(x: float, y: float, z: float, a: float, len: float, wid: float, color: int) -> void:
	var dx := sin(a)
	var dz := cos(a)
	var c := rgb(color)
	axis(CELL_SPARK, x + dx * len * 0.5, y, z + dz * len * 0.5, wid * 2.2, len * 1.1, dx, 0, dz, Color(c, 0.9), 1.8)
	axis(CELL_SPARK, x + dx * len * 0.5, y, z + dz * len * 0.5, wid * 0.8, len, dx, 0, dz, Color(1, 1, 1, 0.9), 1.6)
	bill(CELL_STAR, x + dx * len, y, z + dz * len, wid * 3.0, time * 5.0, c, 1.6)

func wall(x: float, y: float, z: float, gy: float, t: float) -> void:
	var c := Color(1.0, 0.8, 0.5, minf(1.0, t))
	flat(CELL_RUNE, x, gy, z, 5.0, time, c, 1.5)
	bill(CELL_RING, x, y + 1.2, z, 3.4, 0.0, Color(c, 0.5 * minf(1.0, t)), 1.2)

func doll(x: float, y: float, z: float) -> void:
	bill(CELL_HEART, x + 0.9, y + 2.1, z, 0.45, sin(time * 3.0) * 0.3, Color(1.0, 0.31, 0.64, 0.9), 1.3)

func xp_gem(x: float, y: float, z: float, s: float, color: int, big: bool, i: int) -> void:
	bill(CELL_DOT, x, y, z, 0.9 * s, 0.0, rgb(color, 0.45), 1.2)
	if big: bill(CELL_RAYS, x, y, z, 1.6 * s, time + i, rgb(color, 0.5), 1.3)

func gold_glint(x: float, y: float, z: float, i: int) -> void:
	if (int(time * 3.0) + i) % 7 == 0: bill(CELL_STAR, x, y + 0.3, z, 0.6, time * 3.0, Color(1, 0.9, 0.5, 0.8), 1.6)

func heart(x: float, y: float, z: float, gy: float, i: int) -> void:
	var s := 0.9 + sin(time * 6.0 + i) * 0.1
	bill(CELL_HEART, x, y + 0.2, z, s, 0.0, Color(1.0, 0.25, 0.35, 1), 1.6)
	flat(CELL_DOT, x, gy + 0.08, z, 1.4, 0.0, Color(1.0, 0.2, 0.3, 0.4), 1.0)

func magnet(x: float, y: float, z: float, gy: float) -> void:
	bill(CELL_RING, x, y + 0.2, z, 1.0, 0.0, Color(0.4, 0.8, 1.0, 1), 1.6)
	bill(CELL_RAYS, x, y + 0.2, z, 1.6, time * 2.0, Color(0.4, 0.8, 1.0, 0.6), 1.3)
	flat(CELL_RING, x, gy + 0.08, z, 2.0 + sin(time * 4.0) * 0.3, 0.0, Color(0.4, 0.8, 1.0, 0.5), 1.0)

## Ambiente: brasas caindo no Ato II.
func ambient(stage: int, x: float, y: float, z: float, dt: float) -> void:
	if stage == 2 and _rng.randf() < 0.6:
		spawn(x + _rng.randf_range(-30, 30), y + _rng.randf_range(4, 14), z + _rng.randf_range(-30, 30), 0xff7a30, 1, 0.6, CELL_DOT, 0.22, 0.6, 3.0)
