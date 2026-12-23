class_name Vfx
extends RefCounted
## Arte de efeitos — porte fiel de src/render/sprites.ts e src/render/vfxStyles.ts.
## O atlas é o mesmo da versão web (exportado por tools/godot/export-atlas.mjs). Tudo sai de quatro
## lotes de sprites (aditivo/alfa × no ar/no chão), partículas de sprite e raios.

const TAU_ := TAU
const M_BILL := 0
const M_FLAT := 1
const M_AXIS := 2

## Células do atlas (src/render/vfxAtlas.ts → CELL).
const GLOW := 0
const STAR := 1
const FLAME := 2
const SMOKE := 3
const RUNE := 4
const SKULL := 5
const SLASH := 6
const SHARD := 7
const RING := 8
const BUBBLES := 9
const DANGER := 10
const HAND := 11
const FEATHER := 12
const PETAL := 13
const SUNBURST := 14
const ORB := 15
const SPARK := 16
const CRACK := 17
const EYE := 18
const HEART := 19
const WISP := 20
const MAGNET := 21
const SWIRL := 22
const BLADE := 23
const SEED := 24
const HEX := 25
const SCORCH := 26
const BEAM := 27
const CROSS := 28
const MOON := 29
const DOTS := 30
const CLAW := 31

## Flags das partículas.
const P_ADD := 1
const P_GROUND := 2
const P_STRETCH := 4
const P_FLAT := 8
const P_UP := 16

## Tipos de área (src/game/stores.ts).
const AR_POOL := Stores.AR_POOL
const AR_STRIKE := Stores.AR_STRIKE
const AR_MINE := Stores.AR_MINE
const AR_TELEGRAPH := Stores.AR_TELEGRAPH
const AR_BLAST := Stores.AR_BLAST

static var _shaders := {}

static func rgb(hex: int, a: float = 1.0) -> Color:
	return Color(((hex >> 16) & 255) / 255.0, ((hex >> 8) & 255) / 255.0, (hex & 255) / 255.0, a)

static func lighten(hex: int, k: float) -> int:
	var r := (hex >> 16) & 255
	var g := (hex >> 8) & 255
	var b := hex & 255
	return (roundi(r + (255 - r) * k) << 16) | (roundi(g + (255 - g) * k) << 8) | roundi(b + (255 - b) * k)

static func darken(hex: int, k: float) -> int:
	var r := (hex >> 16) & 255
	var g := (hex >> 8) & 255
	var b := hex & 255
	return (roundi(r * k) << 16) | (roundi(g * k) << 8) | roundi(b * k)

static var _mats: Array = []

## Liga/desliga os efeitos em texels (opção "visual pintado em pixels").
static func set_pixel(on: bool) -> void:
	for m in _mats: (m as ShaderMaterial).set_shader_parameter("pixel_vfx", 1.0 if on else 0.0)

## Material do lote: variante do shader com o modo de mistura e o teste de profundidade.
static func _material(additive: bool, ground: bool, atlas: Texture2D, cols: int, rows: int) -> ShaderMaterial:
	var key := "%s%s" % [additive, ground]
	if not _shaders.has(key):
		var base: Shader = load("res://game/shaders/vfx_sprite.gdshader")
		var code := base.code
		# no visual cartunesco nada soma luz: tudo é mistura normal (sem brilho)
		if not additive or Toon.enabled: code = code.replace("blend_add;", "blend_mix;")
		if ground: code = code.replace("skip_vertex_transform,", "skip_vertex_transform, depth_test_disabled,")
		var sh := Shader.new()
		sh.code = code
		_shaders[key] = sh
	var m := ShaderMaterial.new()
	m.shader = _shaders[key]
	m.set_shader_parameter("atlas", atlas)
	m.set_shader_parameter("pixel_vfx", 1.0 if Toon.pixel else 0.0)
	_mats.append(m)
	m.set_shader_parameter("grid", Vector2(cols, rows))
	# decalques no chão (anéis, runas, halos) ficam translúcidos para não taparem a cena
	if ground: m.set_shader_parameter("toon_alpha", 0.4)
	return m

## Lote de sprites instanciados (1 draw call). 16 floats por instância: 12 da "transformação"
## (dados empacotados, ver o shader) + 4 da cor.
class SpriteBatch:
	var mm := MultiMesh.new()
	var node := MultiMeshInstance3D.new()
	var mat: ShaderMaterial
	var buf := PackedFloat32Array()
	var n := 0
	var cap: int
	var max_cap: int

	## A placa recebe o buffer inteiro a cada quadro: começa pequeno e dobra só quando precisa.
	func _init(capacity: int, material: ShaderMaterial, priority: int) -> void:
		max_cap = capacity
		capacity = mini(capacity, 256)
		cap = capacity
		mat = material
		mat.render_priority = priority
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		var q := QuadMesh.new()
		q.size = Vector2(1, 1)
		mm.mesh = q
		mm.instance_count = capacity
		mm.visible_instance_count = 0
		buf.resize(capacity * 16)
		node.multimesh = mm
		node.material_override = mat
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		node.custom_aabb = AABB(Vector3(-1e5, -1e5, -1e5), Vector3(2e5, 2e5, 2e5))

	func set_fog(near: float, far: float) -> void:
		mat.set_shader_parameter("fog_near", near)
		mat.set_shader_parameter("fog_far", far)

	func begin() -> void:
		n = 0

	## Sprite genérico. Cor em 0..1 (pode passar de 1 no aditivo = mais brilho).
	func push(mode: int, cell: int, x: float, y: float, z: float, sx: float, sy: float, rot: float, r: float, g: float, b: float, a: float, dx: float = 0.0, dy: float = 1.0, dz: float = 0.0) -> void:
		if a <= 0.003: return
		if n >= cap:
			if cap >= max_cap: return
			cap = mini(max_cap, cap * 2)
			buf.resize(cap * 16)
			mm.instance_count = cap
		var o := n * 16
		buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = rot
		buf[o + 4] = sx; buf[o + 5] = sy; buf[o + 6] = cell; buf[o + 7] = mode
		buf[o + 8] = dx; buf[o + 9] = dy; buf[o + 10] = dz; buf[o + 11] = 0.0
		buf[o + 12] = r; buf[o + 13] = g; buf[o + 14] = b; buf[o + 15] = a
		n += 1

	func bill(cell: int, x: float, y: float, z: float, size: float, rot: float, hex: int, a: float, bright: float = 1.0) -> void:
		push(M_BILL, cell, x, y, z, size, size, rot, ((hex >> 16) & 255) / 255.0 * bright, ((hex >> 8) & 255) / 255.0 * bright, (hex & 255) / 255.0 * bright, a)

	func flat(cell: int, x: float, y: float, z: float, size: float, rot: float, hex: int, a: float, bright: float = 1.0) -> void:
		push(M_FLAT, cell, x, y, z, size, size, rot, ((hex >> 16) & 255) / 255.0 * bright, ((hex >> 8) & 255) / 255.0 * bright, (hex & 255) / 255.0 * bright, a)

	func axis(cell: int, x: float, y: float, z: float, w: float, len: float, dx: float, dy: float, dz: float, hex: int, a: float, bright: float = 1.0) -> void:
		push(M_AXIS, cell, x, y, z, w, len, 0.0, ((hex >> 16) & 255) / 255.0 * bright, ((hex >> 8) & 255) / 255.0 * bright, (hex & 255) / 255.0 * bright, a, dx, dy, dz)

	func end() -> void:
		mm.visible_instance_count = n
		node.visible = n > 0
		if n > 0: RenderingServer.multimesh_set_buffer(mm.get_rid(), buf)

## Partículas de sprite (SpriteFx): célula, cor inicial→final, tamanho inicial→final, gravidade,
## arrasto e giro. Pool fixo.
class SpriteFx:
	const PCAP := 5000
	var n := 0
	var x := PackedFloat32Array()
	var y := PackedFloat32Array()
	var z := PackedFloat32Array()
	var vx := PackedFloat32Array()
	var vy := PackedFloat32Array()
	var vz := PackedFloat32Array()
	var life := PackedFloat32Array()
	var mx := PackedFloat32Array()
	var s0 := PackedFloat32Array()
	var s1 := PackedFloat32Array()
	var rot := PackedFloat32Array()
	var spin := PackedFloat32Array()
	var grav := PackedFloat32Array()
	var drag := PackedFloat32Array()
	var cell := PackedByteArray()
	var flags := PackedByteArray()
	var c0 := PackedFloat32Array()
	var c1 := PackedFloat32Array()
	var a0 := PackedFloat32Array()
	var density := 1.0

	func _init() -> void:
		for arr in [x, y, z, vx, vy, vz, life, mx, s0, s1, rot, spin, grav, drag, a0]: arr.resize(PCAP)
		cell.resize(PCAP)
		flags.resize(PCAP)
		c0.resize(PCAP * 3)
		c1.resize(PCAP * 3)

	func emit(cl: int, fl: int, px: float, py: float, pz: float, pvx: float, pvy: float, pvz: float, lf: float, sz0: float, sz1: float, color: int, color2: int, alpha: float, g: float = 0.0, dr: float = 0.0, sp: float = 0.0, r0: float = NAN) -> void:
		var i: int
		if n < PCAP:
			i = n
			n += 1
		else: i = randi() % PCAP
		x[i] = px; y[i] = py; z[i] = pz
		vx[i] = pvx; vy[i] = pvy; vz[i] = pvz
		life[i] = lf; mx[i] = lf
		s0[i] = sz0; s1[i] = sz1
		rot[i] = randf() * 6.283 if is_nan(r0) else r0
		spin[i] = sp
		grav[i] = g; drag[i] = dr
		cell[i] = cl; flags[i] = fl
		var k := i * 3
		c0[k] = ((color >> 16) & 255) / 255.0; c0[k + 1] = ((color >> 8) & 255) / 255.0; c0[k + 2] = (color & 255) / 255.0
		c1[k] = ((color2 >> 16) & 255) / 255.0; c1[k + 1] = ((color2 >> 8) & 255) / 255.0; c1[k + 2] = (color2 & 255) / 255.0
		a0[i] = alpha

	## Explosão genérica: faíscas alongadas + brilhos + fumaça.
	func spawn(px: float, py: float, pz: float, color: int, count: int, speed: float = 6.0) -> void:
		var cnt := maxi(1, roundi(count * density))
		for k in cnt:
			var a := randf() * 6.283
			var up := randf()
			var s := speed * (0.4 + randf() * 0.8)
			var pvx := cos(a) * s * (1.0 - up * 0.5)
			var pvz := sin(a) * s * (1.0 - up * 0.5)
			var pvy := up * s * 1.1 + 2.0
			var r := randf()
			if r < 0.55: emit(SPARK, P_ADD | P_STRETCH, px, py, pz, pvx, pvy, pvz, 0.3 + randf() * 0.35, 0.22, 0.05, 0xffffff, color, 1, 18, 1.5)
			elif r < 0.85: emit(GLOW, P_ADD, px, py, pz, pvx * 0.6, pvy * 0.6, pvz * 0.6, 0.35 + randf() * 0.3, 0.7, 0.1, color, color, 0.9, 10, 2)
			else: emit(SMOKE, 0, px, py, pz, pvx * 0.2, 1.0 + randf(), pvz * 0.2, 0.7 + randf() * 0.5, 0.8, 2.4, 0x2a2228, 0x0e0a0c, 0.45, -1, 1.5, (randf() - 0.5) * 2.0)

	func update(dt: float, v) -> void:
		var i := 0
		while i < n:
			life[i] -= dt
			if life[i] <= 0.0:
				n -= 1
				if i != n: _move(n, i)
				continue
			var d := exp(-drag[i] * dt) if drag[i] > 0.0 else 1.0
			vx[i] *= d
			vz[i] *= d
			vy[i] = vy[i] * d - grav[i] * dt
			x[i] += vx[i] * dt
			y[i] += vy[i] * dt
			z[i] += vz[i] * dt
			rot[i] += spin[i] * dt
			var t := 1.0 - life[i] / mx[i]
			var e := 1.0 - (1.0 - t) * (1.0 - t)
			var size := s0[i] + (s1[i] - s0[i]) * e
			var fade := minf(1.0, t * 12.0) * (1.0 - t)
			var k := i * 3
			var r := c0[k] + (c1[k] - c0[k]) * t
			var g := c0[k + 1] + (c1[k + 1] - c0[k + 1]) * t
			var b := c0[k + 2] + (c1[k + 2] - c0[k + 2]) * t
			var f := flags[i]
			var batch: SpriteBatch
			if f & P_GROUND: batch = v.g_add if f & P_ADD else v.g_alpha
			else: batch = v.add if f & P_ADD else v.alpha
			var a := a0[i] * fade
			if f & P_UP:
				batch.push(M_AXIS, cell[i], x[i], y[i], z[i], size, size * 3.5, 0.0, r, g, b, a, 0.0, 1.0, 0.0)
			elif f & P_STRETCH:
				var sp := sqrt(vx[i] * vx[i] + vy[i] * vy[i] + vz[i] * vz[i])
				batch.push(M_AXIS, cell[i], x[i], y[i], z[i], size, maxf(size, sp * 0.06 + size), 0.0, r, g, b, a, vx[i], vy[i], vz[i])
			else:
				batch.push(M_FLAT if f & P_FLAT else M_BILL, cell[i], x[i], y[i], z[i], size, size, rot[i], r, g, b, a)
			i += 1

	func _move(from: int, to: int) -> void:
		x[to] = x[from]; y[to] = y[from]; z[to] = z[from]
		vx[to] = vx[from]; vy[to] = vy[from]; vz[to] = vz[from]
		life[to] = life[from]; mx[to] = mx[from]
		s0[to] = s0[from]; s1[to] = s1[from]
		rot[to] = rot[from]; spin[to] = spin[from]
		grav[to] = grav[from]; drag[to] = drag[from]
		cell[to] = cell[from]; flags[to] = flags[from]
		a0[to] = a0[from]
		for q in 3:
			c0[to * 3 + q] = c0[from * 3 + q]
			c1[to * 3 + q] = c1[from * 3 + q]

## Raios: cadeia de segmentos com brilho colorido + núcleo branco e clarões nas pontas.
class Bolts:
	const BCAP := 160
	const BSEG := 8
	var pts := PackedFloat32Array()
	var life := PackedFloat32Array()
	var col := PackedInt32Array()
	var width := PackedFloat32Array()
	var n := 0

	func _init() -> void:
		pts.resize(BCAP * (BSEG + 1) * 3)
		life.resize(BCAP)
		col.resize(BCAP)
		width.resize(BCAP)

	func add(x0: float, y0: float, z0: float, x1: float, y1: float, z1: float, color: int, w: float = 1.0) -> void:
		var i: int
		if n < BCAP:
			i = n
			n += 1
		else: i = randi() % BCAP
		var len := Vector3(x1 - x0, y1 - y0, z1 - z0).length()
		var o := i * (BSEG + 1) * 3
		for k in BSEG + 1:
			var t := float(k) / BSEG
			var j := 0.0 if k == 0 or k == BSEG else len * 0.09
			pts[o + k * 3] = x0 + (x1 - x0) * t + (randf() - 0.5) * j
			pts[o + k * 3 + 1] = y0 + (y1 - y0) * t + (randf() - 0.5) * j
			pts[o + k * 3 + 2] = z0 + (z1 - z0) * t + (randf() - 0.5) * j
		life[i] = 0.22
		col[i] = color
		width[i] = w

	func update(dt: float, add_b: SpriteBatch) -> void:
		var i := 0
		var stride := (BSEG + 1) * 3
		while i < n:
			life[i] -= dt
			if life[i] <= 0.0:
				n -= 1
				if i != n:
					life[i] = life[n]
					col[i] = col[n]
					width[i] = width[n]
					for q in stride: pts[i * stride + q] = pts[n * stride + q]
				continue
			var k := minf(1.0, life[i] / 0.14)
			var flick := 0.75 + randf() * 0.25
			var o := i * stride
			var w := width[i]
			var c := col[i]
			for s in BSEG:
				var ax := pts[o + s * 3]
				var ay := pts[o + s * 3 + 1]
				var az := pts[o + s * 3 + 2]
				var bx := pts[o + s * 3 + 3]
				var by := pts[o + s * 3 + 4]
				var bz := pts[o + s * 3 + 5]
				var dx := bx - ax
				var dy := by - ay
				var dz := bz - az
				var len := sqrt(dx * dx + dy * dy + dz * dz) * 1.15
				var mx := (ax + bx) / 2.0
				var my := (ay + by) / 2.0
				var mz := (az + bz) / 2.0
				add_b.axis(BEAM, mx, my, mz, 0.9 * w, len, dx, dy, dz, c, k * flick * 0.8, 1.2)
				add_b.axis(BEAM, mx, my, mz, 0.28 * w, len, dx, dy, dz, 0xffffff, k * flick, 1)
			add_b.bill(STAR, pts[o + BSEG * 3], pts[o + BSEG * 3 + 1], pts[o + BSEG * 3 + 2], 2.2 * w, life[i] * 20.0, c, k, 1.4)
			add_b.bill(GLOW, pts[o], pts[o + 1], pts[o + 2], 1.6 * w, 0.0, c, k * 0.7, 1.2)
			i += 1

var root := Node3D.new()
var add: SpriteBatch
var alpha: SpriteBatch
var g_add: SpriteBatch
var g_alpha: SpriteBatch
var fx := SpriteFx.new()
var bolts := Bolts.new()
var t := 0.0
var _last_life := PackedFloat32Array()
var _amb := [0.0, 0.0, 0.0]
var _waves: Array = []  # ondas de choque { x, y, z, c, t }

var density: float:
	get: return fx.density
	set(v): fx.density = v
var active: int:
	get: return fx.n

func _init(parent: Node3D) -> void:
	var tex: Texture2D = load("res://assets/vfx/atlas.png")
	var info: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://assets/vfx/atlas.json"))
	var cols := int(info.cols)
	var rows := int(info.rows)
	g_alpha = SpriteBatch.new(1200, Vfx._material(false, true, tex, cols, rows), -3)
	g_add = SpriteBatch.new(1500, Vfx._material(true, true, tex, cols, rows), -2)
	alpha = SpriteBatch.new(3000, Vfx._material(false, false, tex, cols, rows), 1)
	add = SpriteBatch.new(9000, Vfx._material(true, false, tex, cols, rows), 2)
	for b in [g_alpha, g_add, alpha, add]: root.add_child(b.node)
	_last_life.resize(Stores.AREA_CAP)
	parent.add_child(root)

static func _rnd(a: float, b: float) -> float:
	return a + randf() * (b - a)

func begin(time: float, fog_near: float = 60.0, fog_far: float = 160.0) -> void:
	t = time
	for b in [add, alpha, g_add, g_alpha]:
		b.set_fog(fog_near, fog_far)
		b.begin()

func end(dt: float) -> void:
	_draw_waves(dt)
	fx.update(dt, self)
	bolts.update(dt, add)
	add.end()
	alpha.end()
	g_add.end()
	g_alpha.end()

## Atalhos usados pela simulação (FxSink) e pelo renderizador.
func spawn(x: float, y: float, z: float, color: int, count: int, speed: float = 6.0) -> void:
	fx.spawn(x, y, z, color, count, speed)

## Poeira levantada pelo deslize: nuvem baixa que fica para trás e se abre.
func dust(x: float, y: float, z: float, back_x: float, back_z: float) -> void:
	if randf() > density: return
	var s := 0.6 + randf() * 0.9
	fx.emit(SMOKE, 0, x + (randf() - 0.5) * 0.5, y, z + (randf() - 0.5) * 0.5, back_x * s + (randf() - 0.5), 0.6 + randf() * 0.8, back_z * s + (randf() - 0.5),
		0.45 + randf() * 0.35, 0.35, 1.3, 0xc8b493, 0x8a7a60, 0.55, -0.6, 2.5, (randf() - 0.5) * 2.0)

func lightning(x0: float, y0: float, z0: float, x1: float, y1: float, z1: float, color: int, w: float = 1.0) -> void:
	bolts.add(x0, y0, z0, x1, y1, z1, color, w)

## Onda de choque (level up e afins): anel de luz + círculo rúnico (renderer.ts → drawWaves).
func shockwave(x: float, y: float, z: float, color: int) -> void:
	_waves.append({ "x": x, "y": y, "z": z, "c": color, "t": 0.0 })

func _draw_waves(dt: float) -> void:
	var keep := []
	for wv in _waves:
		wv.t += dt
		if wv.t >= 0.7: continue
		keep.append(wv)
		var k: float = wv.t / 0.7
		var R := 1.0 + (1.0 - pow(1.0 - k, 3.0)) * 16.0
		var fade := 1.0 - k
		g_add.flat(RING, wv.x, wv.y + 0.2, wv.z, R * 2.1, 0.0, wv.c, fade, 1.4)
		g_add.flat(RUNE, wv.x, wv.y + 0.22, wv.z, R * 1.7, wv.t * 3.0, wv.c, fade * 0.8, 1.3)
		if wv.t < dt * 1.5: fx.spawn(wv.x, wv.y + 1.0, wv.z, wv.c, 30, 10)
	_waves = keep

# ------------------------------------------------------------ projéteis

func projectile(art: int, i: int, x: float, y: float, z: float, vx: float, vz: float, s: float, color: int, owner: int) -> void:
	var T := t
	var sp := sqrt(vx * vx + vz * vz)
	if sp == 0.0: sp = 1.0
	var dx := vx / sp
	var dz := vz / sp
	var V: Dictionary = C.VFX
	if art == V.ARCANE or art == V.STORM:
		var k := 1.45 if art == V.STORM else 1.0
		add.bill(GLOW, x, y, z, s * 6.5 * k, 0, color, 0.8, 1.2)
		add.axis(SPARK, x - dx * s * 2.6 * k, y, z - dz * s * 2.6 * k, s * 2 * k, s * 8 * k, dx, 0, dz, color, 0.75, 1.3)
		add.bill(ORB, x, y, z, s * 2.6 * k, -T * 4, color, 1, 1.4)
		add.bill(STAR, x, y, z, s * 4.4 * k, T * 5 + i, 0xffffff, 0.9)
		if art == V.STORM: add.bill(RUNE, x, y, z, s * 5.5, T * 4 + i, color, 0.65, 1.4)
		if randf() < 0.4: fx.emit(GLOW, P_ADD, x, y, z, _rnd(-1, 1), _rnd(0, 1.5), _rnd(-1, 1), 0.4, s * 1.4, 0, 0xffffff, color, 0.9, 0, 1)
	elif art == V.DISC:
		add.bill(GLOW, x, y, z, s * 4.5, 0, color, 0.45, 1.2)
		add.bill(SLASH, x, y, z, s * 3.6, T * 22 + i, color, 1, 1.4)
		add.bill(SLASH, x, y, z, s * 3.0, T * 22 + i + 3.14, 0xffffff, 0.6)
	elif art == V.MOON:
		add.bill(GLOW, x, y, z, s * 4.5, 0, color, 0.3, 1.1)
		for k in [3, 2, 1, 0]:
			add.bill(MOON, x - vx * 0.022 * k, y, z - vz * 0.022 * k, s * 3, -(T * 16 + i) + k * 0.5, color if k else 0xffffff, 0.28 / k if k else 0.95, 1.1)
	elif art == V.SOUL:
		add.bill(GLOW, x, y, z, s * 5, 0, color, 0.55, 1.2)
		add.axis(WISP, x, y, z, s * 3.4, s * 4.4, dx, 0, dz, color, 0.95, 1.3)
	elif art == V.LANTERN:
		add.bill(GLOW, x, y, z, s * 5, 0, color, 0.6, 1.2)
		add.axis(WISP, x, y, z, s * 3, s * 4, dx, 0, dz, lighten(color, 0.3), 1, 1.3)
		if randf() < 0.3: fx.emit(GLOW, P_ADD, x, y, z, 0, 0.6, 0, 0.5, s * 1.2, 0, color, color, 0.7)
	elif art == V.FEATHER:
		alpha.axis(FEATHER, x, y, z, s * 2.6, s * 6, dx, 0, dz, 0x263238, 1)
		add.axis(SPARK, x - dx * s * 3, y, z - dz * s * 3, s * 1.2, s * 6, dx, 0, dz, color, 0.5)
	elif art == V.THORN:
		add.bill(GLOW, x, y, z, s * 4, 0, color, 0.45, 1.3)
		alpha.bill(PETAL, x, y, z, s * 3.2, T * 12 + i, lighten(color, 0.1), 1, 1.1)
	elif art == V.BREAD:
		# o pão em si é 3D (game_renderer): aqui só migalhas
		if randf() < 0.35: fx.emit(DOTS, 0, x, y, z, _rnd(-1, 1), _rnd(0, 1), _rnd(-1, 1), 0.4, 0.4, 0.15, 0xe0a050, 0x9a6430, 0.9, 6)
	elif art == V.BALL:
		add.axis(SPARK, x - dx * s * 2.2, y, z - dz * s * 2.2, s * 1.6, s * 6.5, dx, 0, dz, 0xffffff, 0.45)
		if color != 0xe3f2fd and randf() < 0.6: fx.emit(FLAME, P_ADD, x, y, z, _rnd(-1, 1), _rnd(0, 2), _rnd(-1, 1), 0.35, s * 2, 0.1, 0xffe0a0, 0xff6d00, 0.9, -2, 1, 0, 0)
	elif art == V.SHEEP:
		if randf() < 0.3: fx.emit(SMOKE, 0, x, y, z, _rnd(-1, 1), 0.6, _rnd(-1, 1), 0.5, 0.4, 0.8, 0xffffff, 0xd8d8e8, 0.7, 0, 1)
	elif art == V.BUBBLE:
		var wob := 1.0 + sin(T * 7 + i) * 0.08
		alpha.bill(ORB, x, y, z, s * 2.5 * wob, 0, color, 0.35)
		add.bill(RING, x, y, z, s * 2.7 * wob, 0, lighten(color, 0.45), 0.95, 1.2)
		add.bill(GLOW, x - s * 0.5, y + s * 0.6, z, s * 0.9, 0, 0xffffff, 0.95)
		alpha.bill(SWIRL, x, y, z, s * 1.7, -T * 3 + i, 0xb388ff, 0.8)
		if randf() < 0.12: fx.emit(RING, P_ADD, x, y, z, _rnd(-0.5, 0.5), 1, _rnd(-0.5, 0.5), 0.6, 0.15, 0.4, 0xffffff, color, 0.9, -1)
	elif art == V.HOSTILE or art == V.BOSS_SHOT:
		# ameaça: caveira em chamas com rastro de fogo — SEMPRE na cor de alerta (legibilidade)
		var k := 1.55 if art == V.BOSS_SHOT else 1.05
		var al: int = C.PALETTE.alert
		var hot: int = C.PALETTE.alertHot
		add.bill(GLOW, x, y, z, s * 6 * k, 0, al, 0.9, 1.3)
		add.axis(FLAME, x - dx * s * 1.6 * k, y, z - dz * s * 1.6 * k, s * 3.2 * k, s * 6.5 * k, -dx, 0, -dz, hot, 0.9, 1.5)
		alpha.bill(SKULL, x, y + s * 0.1, z, s * 2.6 * k, sin(T * 9 + i) * 0.25, lighten(hot, 0.55), 1)
		if randf() < 0.3: fx.emit(GLOW, P_ADD, x, y, z, _rnd(-1, 1), _rnd(0.5, 2), _rnd(-1, 1), 0.35, s * 1.3, 0, lighten(al, 0.4), al, 0.8)
	else:
		add.bill(GLOW, x, y, z, s * 5, 0, color, 0.7, 1.2)
		add.bill(ORB, x, y, z, s * 2.4, T * 3, color, 1, 1.3)
		if owner == 0: add.axis(SPARK, x - dx * s * 2, y, z - dz * s * 2, s * 1.5, s * 6, dx, 0, dz, color, 0.6)

# ------------------------------------------------------------ áreas

func area(kind: int, art: int, i: int, x: float, y: float, z: float, R: float, life: float, max_life: float, delay: float, max_delay: float, color: int) -> void:
	var T := t
	var V: Dictionary = C.VFX
	var fresh := life > _last_life[i] + 1e-4
	_last_life[i] = life
	var gy := y + 0.12
	if kind == AR_BLAST:
		if fresh: explosion(x, gy, z, R, color)
		return
	if kind == AR_POOL:
		var fade := minf(1.0, minf(life / 0.4, (max_life - life) / 0.15))
		var s := R * (0.3 + 0.7 * fade) * 2.0
		if art == V.HOLY:
			g_add.flat(GLOW, x, gy, z, s * 1.1, 0, color, 0.35 * fade)
			g_add.flat(RUNE, x, gy, z, s, T * 0.35, color, 0.9 * fade, 1.3)
			g_add.flat(RUNE, x, gy, z, s * 0.55, -T * 0.6, 0xffffff, 0.5 * fade)
			if randf() < 0.5: fx.emit(GLOW, P_ADD, x + _rnd(-1, 1) * R * 0.7, gy, z + _rnd(-1, 1) * R * 0.7, 0, _rnd(1.5, 3), 0, _rnd(0.8, 1.4), 0.35, 0.1, 0xffffff, color, 0.9)
		elif art == V.DREAM or art == V.NIGHTMARE:
			var dark: bool = art == V.NIGHTMARE
			g_alpha.flat(SMOKE, x, gy, z, s * 1.15, T * 0.3 + i, darken(color, 0.45 if dark else 0.9), (0.5 if dark else 0.35) * fade)
			g_add.flat(SWIRL, x, gy + 0.02, z, s * 0.95, -T * 1.6 + i, color, 0.4 * fade, 1.2)
			g_add.flat(RING, x, gy + 0.03, z, s, 0, lighten(color, 0.3), 0.6 * fade)
			if dark and randf() < 0.25: fx.emit(EYE, 0, x + _rnd(-1, 1) * R * 0.65, gy + 0.6, z + _rnd(-1, 1) * R * 0.65, 0, 0.8, 0, 0.9, 0.7, 1.0, 0xffffff, color, 1, 0, 0, 0, 0)
			if randf() < 0.06 * R: fx.emit(WISP if dark else RING, P_ADD, x + _rnd(-1, 1) * R * 0.6, gy + 0.3, z + _rnd(-1, 1) * R * 0.6, 0, _rnd(1, 2), 0, 0.9, 0.5, 0.9, 0xffffff, color, 0.8, 0, 0.5, 0, 0)
		elif art == V.FIRE_TRAIL:
			g_alpha.flat(SCORCH, x, gy, z, s * 1.2, i, 0x1a0904, 0.55 * fade)
			if randf() < 0.45: fx.emit(FLAME, P_ADD, x + _rnd(-0.5, 0.5), gy + 0.2, z + _rnd(-0.5, 0.5), 0, _rnd(2, 4), 0, 0.45, 0.9, 0.2, 0xffe0a0, color, 0.9, -2, 1, _rnd(-2, 2), 0)
		else:
			# poça ácida (e Pântano de Almas)
			var swamp: bool = art == V.SWAMP
			g_alpha.flat(BUBBLES, x, gy, z, s * 1.05, T * 0.12 + i, darken(color, 0.75), 0.8 * fade)
			g_add.flat(RING, x, gy + 0.02, z, s * 1.08, 0, color, 0.55 * fade, 1.2)
			g_add.flat(GLOW, x, gy, z, s, 0, color, 0.22 * fade)
			if randf() < 0.06 * R: fx.emit(RING, P_ADD, x + _rnd(-1, 1) * R * 0.6, gy + 0.1, z + _rnd(-1, 1) * R * 0.6, 0, _rnd(0.6, 1.4), 0, 0.5, 0.15, 0.5, lighten(color, 0.4), color, 0.9)
			if swamp and randf() < 0.03 * R: fx.emit(WISP, P_ADD, x + _rnd(-1, 1) * R * 0.5, gy + 0.4, z + _rnd(-1, 1) * R * 0.5, 0, _rnd(1.5, 2.5), 0, 1.4, 1.2, 1.6, lighten(color, 0.3), color, 0.85, 0, 0.5, 0, 0)
		return
	if kind == AR_MINE:
		var armed := delay <= 0.0
		var blink := 1.5 if armed and sin(T * 10 + i) > 0 else 0.8
		g_add.flat(GLOW, x, gy, z, 2.4, 0, color, 0.35 * blink if armed else 0.15)
		if art == V.GARDEN:
			alpha.bill(SEED, x, gy + 0.6, z, 1.5, T * 0.8 + i, 0x3e2723, 1)
			add.bill(GLOW, x, gy + 0.6, z, 2.2, 0, color, 0.5 * blink)
			add.bill(EYE, x, gy + 0.62, z, 1.15, 0, color, 1, 1.2 * blink)
		else:
			add.bill(GLOW, x, gy + 0.5, z, 1.9, 0, color, 0.55 * blink)
			alpha.bill(SEED, x, gy + 0.5, z, 1.2, T * 1.5 + i, lighten(color, 0.25), 1)
		return
	if kind == AR_STRIKE:
		if delay <= 0.0: return
		var prog := 1.0 - delay / max_delay
		g_add.flat(RUNE, x, gy, z, R * 2 * (0.6 + 0.4 * prog), T * 2 + i, color, 0.3 + 0.55 * prog, 1.2)
		var h := (1.0 - prog) * 18.0
		var cl := BLADE if art == V.BLADESKY else SHARD
		add.axis(SPARK, x, gy + 1 + h + R * 1.6, z, R * 0.45, R * 4, 0, -1, 0, color, 0.55)
		add.axis(cl, x, gy + 0.8 + h, z, R * 0.55, R * 1.9, 0, -1, 0, color, 1, 1.4)
		add.bill(GLOW, x, gy + 0.8 + h, z, R * 1.4, 0, color, 0.5)
		return
	if kind == AR_TELEGRAPH:
		if delay <= 0.0: return
		var prog := 1.0 - delay / max_delay
		var blink := 0.7 + sin(T * 25) * 0.3
		if art == V.HANDS:
			g_alpha.flat(CRACK, x, gy, z, R * 2.4 * minf(1.0, prog * 1.6), i, 0x120a06, 0.85)
			g_add.flat(DANGER, x, gy + 0.02, z, R * 2, T * 0.5, 0xff3d00, (0.35 + 0.35 * blink) * minf(1.0, prog * 3))
			var rise := clampf((prog - 0.3) / 0.7, 0.0, 1.0)
			for k in 3:
				var ang := k * 2.1 + i
				alpha.bill(HAND, x + cos(ang) * R * 0.45, gy - 1.4 + rise * 2.3, z + sin(ang) * R * 0.45, 2.4, sin(T * 7 + k) * 0.15, 0xd7ccc8, minf(1.0, rise * 2))
			if randf() < 0.4: fx.emit(SMOKE, 0, x + _rnd(-1, 1) * R * 0.5, gy, z + _rnd(-1, 1) * R * 0.5, 0, _rnd(0.5, 1.2), 0, 0.8, 0.6, 1.6, 0x3e2f25, 0x1a120c, 0.5, 0, 1, _rnd(-1, 1))
		elif art == V.METEOR:
			g_add.flat(DANGER, x, gy, z, R * 2 * (0.5 + 0.5 * prog), T * 1.5, C.PALETTE.alert, 0.35 + 0.45 * blink, 1.2)
			var h := (1.0 - prog) * 30.0
			var mx := x + h * 0.35
			var mz := z + h * 0.2
			var my := gy + h + 0.6
			add.bill(GLOW, mx, my, mz, 6, 0, 0xff6d00, 0.9, 1.3)
			add.axis(FLAME, mx + 1.2, my + 2.6, mz + 0.7, 3.4, 7.5, 0.35, 1, 0.2, 0xff9e40, 0.95, 1.4)
			alpha.bill(SEED, mx, my, mz, 2.4, T * 4 + i, 0x3a2418, 1)
			if randf() < 0.7: fx.emit(SMOKE, 0, mx, my + 0.5, mz, _rnd(-0.5, 0.5), _rnd(0, 1), _rnd(-0.5, 0.5), 0.9, 1.2, 3, 0x4e3a30, 0x1a1210, 0.45, 0, 1, _rnd(-1, 1))
			if randf() < 0.6: fx.emit(GLOW, P_ADD, mx, my, mz, _rnd(-2, 2), _rnd(-1, 2), _rnd(-2, 2), 0.4, 0.6, 0.05, 0xffd180, 0xff3d00, 1, 6)
		else:
			# pancadas (inimigos) e golpes de chefe
			var boss: bool = art == V.BOSS_SLAM
			g_add.flat(DANGER, x, gy, z, R * 2, T * 0.8 if boss else 0.0, C.PALETTE.alert, (0.3 + 0.35 * blink) * minf(1.0, prog * 4), 1.3)
			g_add.flat(RING, x, gy + 0.02, z, R * 2 * prog, 0, C.PALETTE.alertHot, 0.85, 1.2)
			if boss: g_add.flat(RUNE, x, gy + 0.03, z, R * 1.5, -T * 1.4 + i, color, 0.55 * prog, 1.2)

## Disparo de uma área com atraso (golpe do céu ou telegrafia).
func fired(kind: int, art: int, x: float, gy: float, z: float, R: float, color: int) -> void:
	if kind == AR_STRIKE: _impact(x, gy, z, R, color, BLADE if art == C.VFX.BLADESKY else SHARD)
	elif kind == AR_TELEGRAPH: _telegraph_hit(art, x, gy, z, R, color)

## Explosão (AR_BLAST): clarão, onda de choque, chão rachado, faíscas e fumaça.
func explosion(x: float, gy: float, z: float, R: float, color: int) -> void:
	fx.emit(GLOW, P_ADD, x, gy + 1, z, 0, 0, 0, 0.22, R * 0.8, R * 1.6, lighten(color, 0.6), color, 0.55)
	fx.emit(STAR, P_ADD, x, gy + 1, z, 0, 0, 0, 0.18, R * 0.7, R * 1.3, 0xffffff, color, 0.7, 0, 0, 3)
	fx.emit(RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.4, R * 0.5, R * 2.2, lighten(color, 0.4), color, 0.75)
	fx.emit(CRACK, P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 1.0, R * 1.2, R * 1.35, 0x2a1c12, 0x2a1c12, 0.5, 0, 0, 0)
	fx.emit(SCORCH, P_GROUND | P_FLAT, x, gy - 0.01, z, 0, 0, 0, 1.2, R * 1.0, R * 1.2, 0x2a1c12, 0x2a1c12, 0.35, 0, 0, 0)
	var cnt := minf(26.0, 8.0 + R * 2.0) * fx.density
	var k := 0
	while k < cnt:
		var a := randf() * TAU
		var s := _rnd(6, 14) * sqrt(R / 3.0)
		fx.emit(SPARK, P_ADD | P_STRETCH, x, gy + 0.6, z, cos(a) * s, _rnd(3, 10), sin(a) * s, _rnd(0.3, 0.6), 0.25, 0.06, 0xffffff, color, 1, 20, 1.5)
		k += 1
	for q in 4:
		fx.emit(SMOKE, 0, x + _rnd(-1, 1) * R * 0.4, gy + 0.6, z + _rnd(-1, 1) * R * 0.4, _rnd(-1, 1), _rnd(1, 2.5), _rnd(-1, 1), _rnd(0.5, 0.9), R * 0.35, R * 0.8, 0xa89a88, 0x6a5e52, 0.45, -0.5, 1, _rnd(-1, 1))

## Cristais/lâminas que caem do céu cravam no chão.
func _impact(x: float, gy: float, z: float, R: float, color: int, cl: int) -> void:
	fx.emit(GLOW, P_ADD, x, gy + 0.6, z, 0, 0, 0, 0.22, R * 0.7, R * 1.5, lighten(color, 0.5), color, 0.6)
	fx.emit(RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.35, R * 0.5, R * 2.1, lighten(color, 0.5), color, 0.8)
	fx.emit(CRACK, P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 1.2, R * 1.2, R * 1.3, 0x120a10, 0x120a10, 0.6, 0, 0, 0)
	for k in 7:
		var a := randf() * TAU
		var s := _rnd(4, 9)
		fx.emit(cl, P_ADD | P_STRETCH, x, gy + 0.4, z, cos(a) * s, _rnd(4, 9), sin(a) * s, _rnd(0.35, 0.55), 0.35, 0.15, lighten(color, 0.4), color, 1, 22, 1)

func _telegraph_hit(art: int, x: float, gy: float, z: float, R: float, color: int) -> void:
	if art == C.VFX.HANDS:
		# as mãos agarram: sobem num tranco e afundam
		for k in 4:
			var a := k * 1.57 + randf()
			fx.emit(HAND, 0, x + cos(a) * R * 0.4, gy + 0.6, z + sin(a) * R * 0.4, 0, 3, 0, 0.5, 2.6, 2.9, 0xe0d4cc, 0x8d7f78, 1, 9, 0, 0, _rnd(-0.3, 0.3))
		for k in 8: fx.emit(SMOKE, 0, x + _rnd(-1, 1) * R * 0.6, gy + 0.3, z + _rnd(-1, 1) * R * 0.6, _rnd(-1, 1), _rnd(1, 2), _rnd(-1, 1), _rnd(0.8, 1.2), 1, 2.6, 0x4a3a2e, 0x1a120c, 0.6, 0, 1.5, _rnd(-1, 1))
		fx.emit(CRACK, P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 1.4, R * 2.2, R * 2.3, 0x120a06, 0x120a06, 0.85, 0, 0, 0)
		return
	var meteor: bool = art == C.VFX.METEOR
	explosion(x, gy, z, R * (1.1 if meteor else 0.9), 0xff6d00 if meteor else color)
	if meteor:
		for k in 10: fx.emit(FLAME, P_ADD, x + _rnd(-1, 1) * R * 0.5, gy + 0.3, z + _rnd(-1, 1) * R * 0.5, 0, _rnd(2, 5), 0, _rnd(0.5, 0.9), 1.4, 0.3, 0xffe0a0, 0xff3d00, 0.95, -2, 1, _rnd(-2, 2), 0)

# ------------------------------------------------------------ armas contínuas

func orbit_blade(bx: float, by: float, bz: float, ang: float, s: float, color: int, evolved: bool) -> void:
	var tx := cos(ang)
	var tz := -sin(ang)
	var steel := 0xffffff if evolved else lighten(color, 0.2)
	add.bill(GLOW, bx, by, bz, 1.8 * s, 0, color, 0.35)
	for k in [4, 3, 2, 1]:
		add.axis(BLADE, bx - tx * k * 0.32 * s, by, bz - tz * k * 0.32 * s, 0.75 * s, 2.1 * s, tx, 0, tz, color, 0.28 / k, 1.2)
	alpha.axis(BLADE, bx, by, bz, 0.8 * s, 2.2 * s, tx, 0, tz, steel, 1)
	if evolved: add.bill(SLASH, bx, by, bz, 2.6 * s, -ang - 1.2, color, 0.45, 1.3)

func aura(x: float, gy: float, z: float, R: float, color: int, evolved: bool) -> void:
	var T := t
	var pulse := 1.0 + sin(T * 4) * 0.03
	g_add.flat(GLOW, x, gy, z, R * 2.2, 0, color, 0.22)
	g_add.flat(SUNBURST, x, gy + 0.01, z, R * 2 * pulse, T * 0.25, color, 0.5, 1.1)
	g_add.flat(RING, x, gy + 0.02, z, R * 2.1, 0, color, 0.65, 1.2)
	if evolved: g_add.flat(RUNE, x, gy + 0.03, z, R * 1.5, -T * 0.4, lighten(color, 0.3), 0.55, 1.2)
	if randf() < 0.7 * fx.density:
		var a := randf() * TAU
		var d := R * sqrt(randf())
		fx.emit(FLAME, P_ADD, x + cos(a) * d, gy + 0.2, z + sin(a) * d, 0, _rnd(1.5, 3), 0, _rnd(0.4, 0.7), 0.5, 0.1, 0xffe9b0, color, 0.8, -1, 1, 0, 0)

func laser(px: float, py: float, pz: float, ang: float, len: float, wid: float, color: int) -> void:
	var dx := sin(ang)
	var dz := cos(ang)
	var cx := px + dx * len * 0.5
	var cz := pz + dz * len * 0.5
	add.axis(BEAM, cx, py, cz, wid * 3.4, len, dx, 0, dz, color, 0.75, 1.3)
	add.axis(BEAM, cx, py, cz, wid * 1.1, len, dx, 0, dz, 0xffffff, 0.95)
	add.bill(STAR, px + dx * len, py, pz + dz * len, wid * 6, t * 9, color, 1, 1.4)
	add.bill(GLOW, px + dx * 0.6, py, pz + dz * 0.6, wid * 5, 0, color, 0.8, 1.3)
	if randf() < 0.6:
		var d := randf() * len
		fx.emit(GLOW, P_ADD, px + dx * d, py, pz + dz * d, _rnd(-1, 1), _rnd(0.5, 2), _rnd(-1, 1), 0.35, wid * 1.5, 0, 0xffffff, color, 0.9)

func wall(x: float, y: float, z: float, gy: float, wt: float) -> void:
	var c := 0xffcc80
	add.bill(HEX, x, y + 1, z, 4.4 + sin(t * 10) * 0.12, t * 0.6, c, 0.55 * minf(1.0, wt * 3), 1.2)
	add.bill(GLOW, x, y + 1, z, 4.6, 0, c, 0.25)
	g_add.flat(RING, x, gy, z, 4.6, 0, c, 0.6)

## Sopro ígneo: língua de chamas em leque.
func cone(x: float, y: float, z: float, a: float, r: float, color: int, half: float) -> void:
	var cnt := roundi(9 * fx.density) + 2
	for k in cnt:
		var ang := a + (randf() - 0.5) * 2.0 * half * 0.85
		var sp := (r / 0.4) * _rnd(0.7, 1.1)
		fx.emit(FLAME, P_ADD, x + sin(ang) * 0.6, y, z + cos(ang) * 0.6, sin(ang) * sp, _rnd(0, 1.5), cos(ang) * sp, _rnd(0.3, 0.42), 0.6, r * 0.32, 0xfff3c4, color, 0.9, -3, 1.5, _rnd(-3, 3))
	fx.emit(SMOKE, 0, x + sin(a) * r * 0.7, y + 0.5, z + cos(a) * r * 0.7, sin(a) * 2, 1.5, cos(a) * 2, 0.7, 1, 2.6, 0x2e2420, 0x0c0808, 0.35, -1, 1, _rnd(-1, 1))

## Preleção (Renato): aura dourada no chão enquanto o bônus dura.
func pep(x: float, y: float, z: float, gy: float, left: float) -> void:
	var k := minf(1.0, left * 2.0)
	g_add.flat(SUNBURST, x, gy, z, 5.2 + sin(t * 8) * 0.2, t * 0.8, 0xffc94a, 0.7 * k, 1.1)
	g_add.flat(RING, x, gy + 0.02, z, 5.4, 0, 0xfff0b0, 0.8 * k)
	if randf() < 0.5: fx.emit(STAR, P_ADD, x + _rnd(-1.4, 1.4), y + _rnd(0, 1), z + _rnd(-1.4, 1.4), 0, _rnd(2, 4), 0, 0.6, 0.45, 0.1, 0xffffff, 0xffc94a, 0.95)

## Boneca Amaldiçoada da Duda: flutua no ombro (corpo de vestido preto + cabeça de porcelana).
func doll(px: float, py: float, pz: float) -> void:
	var T := t
	var x := px + cos(T * 1.3) * 1.1
	var z := pz + sin(T * 1.3) * 1.1
	var y := py + 2.1 + sin(T * 2.4) * 0.15
	add.bill(GLOW, x, y, z, 1.8, 0, 0xff4fa3, 0.45, 1.2)
	alpha.axis(WISP, x, y - 0.35, z, 0.75, 1.0, sin(T * 3) * 0.2, 1, 0, 0x1a0a14, 0.95)
	alpha.bill(SKULL, x, y + 0.05, z, 0.55, sin(T * 2) * 0.2, 0xffe0ee, 1)
	add.bill(STAR, x + 0.2, y + 0.3, z, 0.45, T * 3, 0xff4fa3, 0.8, 1.3)
	if randf() < 0.15: fx.emit(HEART, P_ADD, x, y - 0.4, z, _rnd(-0.3, 0.3), -0.6, _rnd(-0.3, 0.3), 0.7, 0.25, 0.1, 0xff4fa3, 0xff4fa3, 0.8)

## Atmosfera: cinzas caindo, vagalumes espectrais e névoa rasteira em volta do jogador.
func ambient(stage: int, px: float, py: float, pz: float, dt: float, terrain: Terrain) -> void:
	var A: Dictionary = C.AMBIENT.get(str(stage), C.AMBIENT.get(stage, C.AMBIENT.get("1", {})))
	if A.is_empty(): return
	var d := fx.density
	_amb[0] += A.ashRate * d * dt
	_amb[1] += A.fireflyRate * d * dt
	_amb[2] += 1.2 * d * dt
	while _amb[0] >= 1.0:
		_amb[0] -= 1.0
		fx.emit(GLOW, P_ADD if stage >= 2 else 0, px + _rnd(-28, 28), py + _rnd(8, 16), pz + _rnd(-28, 28), _rnd(-0.6, 0.6), _rnd(-1.6, -0.8), _rnd(-0.6, 0.6), _rnd(5, 8), 0.18, 0.12, int(A.ash), int(A.ash), 0.9 if stage >= 2 else 0.55, 0, 0, 0)
	while _amb[1] >= 1.0:
		_amb[1] -= 1.0
		var x := px + _rnd(-22, 22)
		var z := pz + _rnd(-22, 22)
		fx.emit(GLOW, P_ADD, x, terrain.height(x, z) + _rnd(0.6, 2.4), z, _rnd(-0.6, 0.6), _rnd(-0.2, 0.4), _rnd(-0.6, 0.6), _rnd(3, 5), 0.32, 0.18, int(A.firefly), int(A.firefly), 0.9, 0, 0, 0)
	while _amb[2] >= 1.0:
		_amb[2] -= 1.0
		var x := px + _rnd(-26, 26)
		var z := pz + _rnd(-26, 26)
		fx.emit(SMOKE, 0, x, terrain.height(x, z) + 0.7, z, _rnd(-0.4, 0.4), 0.05, _rnd(-0.4, 0.4), _rnd(7, 10), 6, 10, int(A.mist), int(A.mist), A.mistAlpha, 0, 0, _rnd(-0.1, 0.1))

# ------------------------------------------------------------ coletáveis

func xp_gem(x: float, y: float, z: float, s: float, color: int, big: bool, i: int) -> void:
	add.bill(GLOW, x, y, z, 1.5 * s, 0, color, 0.6, 1.2)
	if big: add.axis(WISP, x, y + 0.55 * s, z, 0.6 * s, 0.85 * s, sin(t * 3 + i) * 0.25, 1, 0, color, 0.5, 1.1)
	if fposmod(t * 0.9 + i * 0.37, 1.0) < 0.07: add.bill(STAR, x, y + 0.2 * s, z, 1.1 * s, t, 0xffffff, 1)

func heart(x: float, y: float, z: float, gy: float, i: int) -> void:
	var bt := fposmod(t * 1.4 + i * 0.13, 1.0)
	var pulse := 1.0 + 0.22 * exp(-bt * 14) + (0.13 * exp(-(bt - 0.2) * 14) if bt > 0.2 else 0.0)
	add.axis(BEAM, x, gy + 3, z, 0.9, 6, 0, 1, 0, 0xff1744, 0.22)
	g_add.flat(GLOW, x, gy + 0.05, z, 2.6, 0, 0xff1744, 0.35)
	add.bill(GLOW, x, y + 0.2, z, 2.6 * pulse, 0, 0xff1744, 0.55, 1.2)
	alpha.bill(HEART, x, y + 0.2, z, 1.25 * pulse, 0, 0xe8203a, 1, 1.15)

func magnet(x: float, y: float, z: float, gy: float) -> void:
	var T := t
	add.axis(BEAM, x, gy + 3, z, 0.9, 6, 0, 1, 0, 0x7c4dff, 0.25)
	g_add.flat(RUNE, x, gy + 0.05, z, 2.8, T, 0x9575ff, 0.6, 1.2)
	add.bill(GLOW, x, y + 0.3, z, 2.6, 0, 0x7c4dff, 0.55, 1.2)
	alpha.bill(MAGNET, x, y + 0.3, z, 1.5, sin(T * 2) * 0.3, 0xc5b3ff, 1, 1.1)

func gold_glint(x: float, y: float, z: float, i: int) -> void:
	add.bill(GLOW, x, y, z, 1.0, 0, 0xffc94a, 0.32)
	if fposmod(t * 0.8 + i * 0.29, 1.0) < 0.06: add.bill(STAR, x, y + 0.15, z, 1.1, t, 0xfff3c4, 1)

# ------------------------------------------------------------ magias dos heróis

func spell(id: String, x: float, y: float, z: float, r: float, color: int) -> void:
	var gy := y + 0.15
	match id:
		"void_rune":
			fx.emit(RUNE, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 1.4, r * 0.6, r * 2.3, 0xe1d0ff, color, 1, 0, 0, 1.4)
			fx.emit(RUNE, P_ADD | P_GROUND | P_FLAT, x, gy + 0.02, z, 0, 0, 0, 1.1, r * 0.3, r * 1.2, 0xffffff, color, 0.8, 0, 0, -2)
			fx.emit(SWIRL, P_ADD, x, y + 1.3, z, 0, 0, 0, 0.8, 1, 7, 0xffffff, color, 1, 0, 0, 7)
			fx.emit(RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.6, 1, r * 2.6, 0xffffff, color, 1)
			fx.emit(STAR, P_ADD, x, y + 1.2, z, 0, 0, 0, 0.3, 4, 10, 0xffffff, color, 1, 0, 0, 2)
			for k in 36:
				var a := randf() * TAU
				var d := randf() * r
				fx.emit(SPARK, P_ADD | P_STRETCH, x + cos(a) * d, gy, z + sin(a) * d, 0, _rnd(8, 16), 0, _rnd(0.4, 0.8), 0.3, 0.08, 0xffffff, color, 1, 6, 1)
		"funeral_pyre":
			fx.emit(SCORCH, P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 3, r * 1.6, r * 2, 0x120604, 0x120604, 0.7, 0, 0, 0)
			fx.emit(RING, P_ADD | P_GROUND | P_FLAT, x, gy + 0.02, z, 0, 0, 0, 0.6, 1, r * 2.4, 0xffe0a0, color, 1)
			for k in 44:
				var a := float(k) / 44.0 * TAU
				var sp := r / 0.5
				fx.emit(FLAME, P_ADD, x + cos(a) * 1.5, gy + 0.6, z + sin(a) * 1.5, cos(a) * sp, _rnd(1, 3), sin(a) * sp, _rnd(0.5, 0.65), 1.4, 3.2, 0xfff0c0, color, 0.95, -2, 2.5, _rnd(-2, 2), 0)
			for k in 18: fx.emit(FLAME, P_ADD, x + _rnd(-0.8, 0.8), gy + 0.5, z + _rnd(-0.8, 0.8), 0, _rnd(8, 15), 0, _rnd(0.5, 0.8), 1.6, 0.4, 0xffffff, 0xff3d00, 1, 4, 1, _rnd(-2, 2), 0)
			for k in 6: fx.emit(SMOKE, 0, x + _rnd(-2, 2), gy + 2, z + _rnd(-2, 2), _rnd(-1, 1), _rnd(2, 4), _rnd(-1, 1), _rnd(1.2, 1.8), 2, 5, 0x3a2620, 0x0c0808, 0.5, -0.5, 1, _rnd(-1, 1))
		"iron_wall":
			fx.emit(HEX, P_ADD, x, y + 1, z, 0, 0, 0, 0.5, 2, 9, 0xffffff, color, 1, 0, 0, 1)
			fx.emit(RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.5, 1, r * 2.2, 0xffffff, color, 1)
			for k in 22:
				var a := randf() * TAU
				fx.emit(SPARK, P_ADD | P_STRETCH, x, y + 1, z, cos(a) * 12, _rnd(1, 5), sin(a) * 12, 0.4, 0.3, 0.06, 0xffffff, color, 1, 10, 2)
		"shadow_step", "shadow_step_end":
			var e := id == "shadow_step_end"
			fx.emit(SWIRL, P_ADD, x, y + 1.1, z, 0, 0, 0, 0.5, 0.5 if e else 4.0, 4.0 if e else 0.4, 0xffffff, color, 1, 0, 0, 8.0 if e else -8.0)
			if e: fx.emit(RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.45, 1, r * 2, 0xffffff, color, 1)
			for k in 12: fx.emit(SMOKE, 0, x + _rnd(-1, 1), y + _rnd(0.3, 1.8), z + _rnd(-1, 1), _rnd(-2, 2), _rnd(0.5, 2), _rnd(-2, 2), _rnd(0.7, 1.1), 1.2, 3, 0x1c2230, 0x07080c, 0.75, -0.5, 2, _rnd(-1, 1))
			for k in 10: fx.emit(WISP, P_ADD, x + _rnd(-1, 1), y + 1, z + _rnd(-1, 1), _rnd(-3, 3), _rnd(1, 4), _rnd(-3, 3), 0.6, 0.8, 0.3, 0xffffff, color, 0.8, 0, 2, 0, 0)
		"consecrate":
			fx.emit(BEAM, P_ADD | P_UP, x, y + 7, z, 0, 0, 0, 1.0, 5, 3.5, 0xffffff, color, 0.9)
			fx.emit(CROSS, P_ADD, x, y + 2.2, z, 0, 1.2, 0, 1.4, 2.4, 3.4, 0xffffff, color, 1, 0, 0, 0, 0)
			fx.emit(RUNE, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.7, r * 0.5, r * 2.4, 0xffffff, color, 1, 0, 0, 1)
			for k in 30:
				var a := randf() * TAU
				var d := randf() * r
				fx.emit(GLOW, P_ADD, x + cos(a) * d, gy, z + sin(a) * d, 0, _rnd(2, 5), 0, _rnd(0.8, 1.4), 0.5, 0.1, 0xffffff, color, 1)
		"soul_harvest":
			fx.emit(SWIRL, P_ADD, x, y + 1.2, z, 0, 0, 0, 0.9, 6, 1, 0xffffff, color, 1, 0, 0, -6)
			for k in 26:
				var a := randf() * TAU
				var d := _rnd(0.5, 1) * r
				var tt := _rnd(0.45, 0.7)
				fx.emit(WISP, P_ADD | P_STRETCH, x + cos(a) * d, y + _rnd(0.6, 2), z + sin(a) * d, -cos(a) * d / tt, 0.5, -sin(a) * d / tt, tt, 1.1, 0.6, 0xe8dcff, color, 0.95)
		"thorn_waltz":
			fx.emit(SWIRL, P_ADD, x, y + 1.1, z, 0, 0, 0, 0.7, 2, 9, 0xffffff, color, 1, 0, 0, 9)
			fx.emit(RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.6, 1, r * 2.6, 0xffd1e8, color, 1)
			fx.emit(RUNE, P_ADD | P_GROUND | P_FLAT, x, gy + 0.02, z, 0, 0, 0, 0.9, r * 0.4, r * 1.6, 0xffffff, color, 0.8, 0, 0, 3)
			for k in 8: fx.emit(HEART, 0, x + _rnd(-1.5, 1.5), y + _rnd(1, 2), z + _rnd(-1.5, 1.5), _rnd(-1, 1), _rnd(2, 4), _rnd(-1, 1), _rnd(0.8, 1.2), 0.6, 0.9, 0xff4fa3, 0x1a0a14, 1, -1, 1, _rnd(-1, 1), 0)
			for k in 30:
				var a := randf() * TAU
				var s := _rnd(6, 14)
				fx.emit(PETAL, 0 if k % 3 else P_ADD, x, y + 1.1, z, cos(a) * s, _rnd(1, 5), sin(a) * s, _rnd(0.5, 0.9), 0.5, 0.3, 0xff4fa3 if k % 2 else 0x1a0a14, color, 1, 6, 2, _rnd(-8, 8))
		"swing":
			# risco da placa: arco no chão + poeira (x, z já vêm no meio do golpe)
			fx.emit(RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.3, r * 0.5, r * 1.5, 0xffffff, color, 0.7)
			fx.emit(STAR, P_ADD, x, y + 1.2, z, 0, 0, 0, 0.18, 0.8, 2.2, 0xffffff, color, 0.9)
			for k in 5: fx.emit(SMOKE, 0, x + _rnd(-1.5, 1.5), gy + 0.3, z + _rnd(-1.5, 1.5), _rnd(-2, 2), _rnd(0.5, 1.5), _rnd(-2, 2), 0.5, 0.6, 1.6, 0xc8b493, 0x8a7a60, 0.55, 0, 2, _rnd(-1, 1))
		"sign_quake":
			explosion(x, gy, z, r * 0.55, color)
			for k in 3: fx.emit(RING, P_ADD | P_GROUND | P_FLAT, x, gy + 0.02 * k, z, 0, 0, 0, 0.45 + k * 0.18, 1, r * (2.4 - k * 0.3), 0xffffff, color, 1)
			fx.emit(CRACK, P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 2.2, r * 1.5, r * 1.6, 0x140a06, 0x140a06, 0.85, 0, 0, 0)
			for k in 28:
				var a := float(k) / 28.0 * TAU
				fx.emit(SMOKE, 0, x + cos(a) * 1.5, gy + 0.3, z + sin(a) * 1.5, cos(a) * r * 1.9, _rnd(1, 3), sin(a) * r * 1.9, _rnd(0.5, 0.8), 0.9, 2.4, 0xc8b493, 0x7a6a50, 0.8, 2, 3, _rnd(-1, 1))
		"bread_batch":
			fx.emit(STAR, P_ADD, x, y + 1.4, z, 0, 0, 0, 0.25, 2, 6, 0xffffff, color, 0.9, 0, 0, 3)
			for k in 16: fx.emit(DOTS, 0, x, y + 1.4, z, _rnd(-6, 6), _rnd(2, 6), _rnd(-6, 6), _rnd(0.4, 0.8), 0.7, 0.2, 0xe0a050, 0x9a6430, 1, 12, 1)
			for k in 10: fx.emit(FEATHER, 0, x + _rnd(-0.5, 0.5), y + 1.4, z + _rnd(-0.5, 0.5), _rnd(-3, 3), _rnd(1, 4), _rnd(-3, 3), _rnd(0.8, 1.3), 0.6, 0.6, 0xc8ccd8, 0x8a90a0, 1, 3, 2, _rnd(-4, 4))
		"nightmare":
			fx.emit(SWIRL, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.9, 1, r * 1.8, 0xffffff, color, 0.9, 0, 0, -5)
			fx.emit(RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.6, 1, r * 2.3, 0xffffff, color, 1)
			for k in 12: fx.emit(SMOKE, 0, x + _rnd(-1, 1) * r * 0.6, gy + 0.5, z + _rnd(-1, 1) * r * 0.6, _rnd(-1, 1), _rnd(1, 3), _rnd(-1, 1), _rnd(0.6, 1.0), 0.8, 1.8, 0x9a7ad0, 0x5a4090, 0.6, -0.5, 1, _rnd(-1, 1))
		"pep_talk":
			fx.emit(RING, P_ADD | P_GROUND | P_FLAT, x, gy, z, 0, 0, 0, 0.6, 1, r * 2.4, 0xffffff, color, 1)
			fx.emit(SUNBURST, P_ADD, x, y + 1.4, z, 0, 0, 0, 0.5, 2, 7, 0xffffff, color, 0.85, 0, 0, 2)
			for k in 16: fx.emit(STAR, P_ADD, x, y + 1.2, z, _rnd(-6, 6), _rnd(2, 8), _rnd(-6, 6), _rnd(0.5, 0.9), 0.7, 0.1, 0xffffff, color, 1, 8, 1)
		"block":
			fx.emit(HEX, P_ADD, x, y + 1.2, z, 0, 0, 0, 0.35, 2.5, 4.5, 0xffffff, color, 1, 0, 0, 0, 0)
			fx.emit(STAR, P_ADD, x, y + 1.4, z, 0, 0, 0, 0.2, 2, 5, 0xffffff, color, 1)
		"yawn":
			for k in 3: fx.emit(RING, P_ADD, x, y + 1.6, z, 0, 0.6, 0, 0.6 + k * 0.2, 0.4, r * (0.8 + k * 0.3), 0xffffff, color, 0.8)
		"dream":
			fx.emit(RING, P_ADD, x, y, z, 0, 0, 0, 0.25, r * 0.4, r * 1.3, 0xffffff, color, 1)
			for k in 8: fx.emit(RING, P_ADD, x, y, z, _rnd(-3, 3), _rnd(0, 4), _rnd(-3, 3), _rnd(0.3, 0.6), 0.35, 0.1, 0xffffff, color, 1, 5, 1)
		"silver_dagger":
			fx.emit(CLAW, P_ADD, x, y + 1, z, 0, 0, 0, 0.25, 1.6, 2.4, 0xffffff, color, 1, 0, 0, 0)
		"blast":
			explosion(x, gy, z, r, color)
