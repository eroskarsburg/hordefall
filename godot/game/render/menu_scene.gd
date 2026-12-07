class_name MenuScene
extends Node3D
## Tela inicial (src/render/menuScene.ts): o herói diante de uma catedral em ruínas, sob chuva,
## névoa, cinzas e relâmpagos. Usa os mesmos modelos do jogo e o sistema de VFX.

var assets: GameAssets
var env: Environment
var cam := Camera3D.new()
var moon := DirectionalLight3D.new()
var torches: Array[OmniLight3D] = []
var hero_slot := Node3D.new()
var hero: Node3D = null
var hero_ap: AnimationPlayer = null
var hero_id := ""
var vfx: Vfx
var t := 0.0
var bolt_t := 3.0
var flash := 0.0
var on_thunder: Callable
var _rain: Array = []  # [x, y, z]
var _r := RandomNumberGenerator.new()

const CANDLES := [Vector2(0, -10), Vector2(5, -10), Vector2(1.2, -18), Vector2(3.8, -18), Vector2(5.2, -2.5)]

func _init(a: GameAssets) -> void:
	assets = a

func _ready() -> void:
	_r.seed = 31
	cam.fov = 40.0
	cam.near = 0.1
	cam.far = 400.0
	add_child(cam)
	var key := OmniLight3D.new()
	key.light_color = Color("#ffb070")
	key.light_energy = 3.0
	key.omni_range = 9.0
	key.position = Vector3(4, 3.5, 3)
	add_child(key)
	moon.light_color = Color("#9fb4ff")
	moon.light_energy = 0.9
	moon.rotation = Vector3(-0.9, -0.55, 0)
	add_child(moon)
	add_child(hero_slot)
	# chão com a textura do terreno
	var ground := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(160, 160)
	ground.mesh = pm
	var gm := StandardMaterial3D.new()
	gm.albedo_texture = load("res://assets/game/textures/forrest_ground_01_diff.jpg")
	gm.albedo_color = Color("#6a6a72")
	gm.uv1_scale = Vector3(36, 36, 1)
	gm.texture_filter = BaseMaterial3D.TEXTURE_FILTER_NEAREST_WITH_MIPMAPS
	ground.material_override = gm
	add_child(ground)
	# catedral em ruínas
	_place("hw/crypt.gltf", 1, -26, 2.4)
	_place("hw/arch.gltf", 2.5, -11, 2.1)
	for k in 6:
		var side := 1.0 if k % 2 else -1.0
		var z: float = -9.0 - floor(k / 2.0) * 5.0
		var broken := k == 3 or k == 4
		_place("dg/pillar_decorated.glb", 2.5 + side * 7, z, 1.5, _r.randf() * 3, side * 0.5 if broken else 0.0, 0.25 if broken else 0.0, 0x8a8490)
	_place("dg/rubble_large.glb", 10, -8, 1.3, 1)
	_place("dg/rubble_large.glb", -5, -11, 1.2, 2)
	var graves := ["hw/gravestone.gltf", "hw/grave_A.gltf", "hw/gravemarker_A.gltf", "hw/grave_B.gltf"]
	for k in 14:
		var x := (_r.randf() - 0.5) * 30.0
		var z := -2.0 - _r.randf() * 22.0
		if absf(x) < 4.0 and z > -12.0: continue
		_place(graves[k % 4], x, z, 1.2, (_r.randf() - 0.5) * 0.6, 0, (_r.randf() - 0.5) * 0.15)
	_place("hw/tree_dead_large.gltf", -11, -9, 1.6, 0.5)
	_place("hw/tree_dead_large_decorated.gltf", 12, -13, 1.7, 2)
	_place("hw/tree_dead_medium.gltf", 9, -3, 1.4, 1)
	for c in CANDLES.slice(0, 4): _place("hw/candle_triple.gltf", c.x, c.y, 1.3, _r.randf() * 3)
	_place("hw/skull_candle.gltf", 5.2, -2.5, 1.1, 0.4)
	for x in [-0.7, 5.7]:
		_place("dg/torch_lit.glb", x, -10.6, 2.2)
		var l := OmniLight3D.new()
		l.light_color = Color("#ff8a3a")
		l.omni_range = 20.0
		l.position = Vector3(x, 2.4, -10.2)
		torches.append(l)
		add_child(l)
	var md := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(8, 8)
	md.mesh = q
	var mm := StandardMaterial3D.new()
	mm.albedo_color = Color("#d6e0ff")
	mm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mm.disable_fog = true
	mm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mm.albedo_texture = GameRenderer._circle_texture()
	md.material_override = mm
	md.position = Vector3(-30, 34, -90)
	add_child(md)
	vfx = Vfx.new(self)
	for k in 220: _rain.append(Vector3((_r.randf() - 0.5) * 34.0, _r.randf() * 14.0, -12.0 + _r.randf() * 22.0))

## Peça estática na pose de repouso (escala absoluta como na web: altura do modelo × s).
func _place(path: String, x: float, z: float, s: float, ry: float = 0.0, rx: float = 0.0, rz: float = 0.0, tint: int = -1) -> void:
	var opts := {}
	if tint >= 0: opts.tint = tint
	var baked := assets.bake(path, opts, self)
	var mi := MeshInstance3D.new()
	mi.mesh = baked.frames[0]
	mi.position = Vector3(x, 0, z)
	mi.rotation = Vector3(rx, ry, rz)
	mi.scale = Vector3(s, s, s)
	add_child(mi)

## Ativa a cena (câmera e atmosfera do menu).
func enter(e: Environment) -> void:
	env = e
	visible = true
	cam.current = true
	env.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	env.fog_density = 0.032
	env.ambient_light_color = Color("#6a7aa0")
	env.ambient_light_energy = 0.7

func set_hero(id: String) -> void:
	if id == hero_id: return
	hero_id = id
	for c in hero_slot.get_children(): c.queue_free()
	hero = assets.make_hero(id)
	hero.position = Vector3(2.6, 0, 0)
	hero.rotation.y = -0.35
	hero_slot.add_child(hero)
	var aps := hero.find_children("*", "AnimationPlayer", true, false)
	hero_ap = aps[0] if aps.size() else null
	if hero_ap:
		var idle := "Idle_Real" if hero_ap.has_animation("Idle_Real") else "Idle"
		if hero_ap.has_animation(idle):
			hero_ap.get_animation(idle).loop_mode = Animation.LOOP_LINEAR
			hero_ap.play(idle)

func update(dt: float) -> void:
	t += dt
	var a := sin(t * 0.07) * 0.18
	cam.position = Vector3(-1.5 + sin(a) * 6.0, 2.8 + sin(t * 0.11) * 0.2, 10.5)
	cam.look_at(Vector3(1.2, 2.6, -6))
	for k in torches.size(): torches[k].light_energy = 2.6 + sin(t * 13.0 + k * 2) * 0.4 + sin(t * 7.7 + k) * 0.45
	bolt_t -= dt
	if bolt_t <= 0.0:
		bolt_t = 4.0 + randf() * 6.0
		flash = 1.0
		var x := (randf() - 0.5) * 60.0
		vfx.lightning(x, 40, -70, x + (randf() - 0.5) * 10.0, 0, -60, 0xc8d8ff)
		vfx.lightning(x, 40, -70, x + (randf() - 0.5) * 18.0, 12, -64, 0xc8d8ff)
		if on_thunder.is_valid(): get_tree().create_timer(0.3 + randf() * 0.6).timeout.connect(on_thunder)
	flash = maxf(0.0, flash - dt * 3.5)
	var f := flash * (0.6 + randf() * 0.4)
	if env:
		env.ambient_light_energy = 0.7 + f * 2.5
		env.background_color = Color(0.027 + f * 0.25, 0.031 + f * 0.27, 0.05 + f * 0.33)
		env.fog_light_color = env.background_color
	vfx.begin(t, cam.global_transform.basis)
	# chuva
	var rc := Color("#9fb4d8")
	rc.a = 0.35
	for i in _rain.size():
		var p: Vector3 = _rain[i]
		p.y -= 32.0 * dt
		p.x -= 2.0 * dt
		if p.y < 0.0: p = Vector3((randf() - 0.5) * 34.0, 14.0, -12.0 + randf() * 22.0)
		_rain[i] = p
		vfx.axis(Vfx.CELL_SPARK, p.x, p.y, p.z, 0.06, 0.6, -0.06, -1.0, 0.0, rc, 1.0)
	if randf() < 0.4: vfx.spawn((randf() - 0.5) * 20.0, 6.0, -10.0 + randf() * 14.0, 0x9a9aa8, 1, 0.4, Vfx.CELL_DOT, 0.1, -0.1, 6.0)
	for c in CANDLES:
		var gc := Color("#ffb74d")
		gc.a = 0.55
		vfx.bill(Vfx.CELL_DOT, c.x, 0.9, c.y, 1.2 + sin(t * 9.0 + c.x) * 0.1, 0.0, gc, 1.2)
	for x in [-0.7, 5.7]:
		var fc := Color("#ff9e40")
		fc.a = 0.9
		vfx.bill(Vfx.CELL_FLAME, x, 2.55, -10.55, 0.9 + sin(t * 11.0 + x) * 0.12, sin(t * 5.0 + x) * 0.15, fc, 1.4)
	vfx.end(dt)
