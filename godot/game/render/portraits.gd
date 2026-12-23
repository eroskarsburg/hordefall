class_name Portraits
extends Node
## Retratos dos modelos 3D (src/render/portraitStudio.ts) para o bestiário e a escolha de heróis:
## fundo transparente, luz principal quente, contraluz na cor da categoria/herói e câmera um pouco
## de baixo. Renderiza num SubViewport próprio, um retrato por quadro, com cache.

var assets: GameAssets
var vp := SubViewport.new()
var stage := Node3D.new()
var cam := Camera3D.new()
var back := DirectionalLight3D.new()
var under := OmniLight3D.new()
var cache := {}
var waiting := {}  # chave → Array[TextureRect]
var queue: Array = []  # [chave, Callable que monta o objeto, cor, w, h, bust]
var _busy := false

func _init(a: GameAssets) -> void:
	assets = a

func _ready() -> void:
	vp.own_world_3d = true
	vp.transparent_bg = true
	vp.render_target_update_mode = SubViewport.UPDATE_DISABLED
	vp.msaa_3d = Viewport.MSAA_4X
	add_child(vp)
	var we := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_CLEAR_COLOR
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#8090c0")
	env.ambient_light_energy = 0.8
	we.environment = env
	vp.add_child(we)
	var key := DirectionalLight3D.new()
	key.light_color = Color("#ffd8b0")
	key.light_energy = 1.6
	key.look_at_from_position(Vector3(-2, 3, 4), Vector3.ZERO)
	vp.add_child(key)
	back.light_energy = 2.4
	back.look_at_from_position(Vector3(2.5, 2, -4), Vector3.ZERO)
	vp.add_child(back)
	under.light_energy = 2.0
	under.omni_range = 10.0
	vp.add_child(under)
	cam.fov = 30.0
	cam.near = 0.01
	vp.add_child(cam)
	vp.add_child(stage)

func _request(key: String, target: TextureRect, build: Callable, rim: Color, w: int, h: int, bust: bool) -> void:
	if cache.has(key):
		target.texture = cache[key]
		return
	if waiting.has(key):
		waiting[key].append(target)
		return
	waiting[key] = [target]
	queue.append([key, build, rim, w, h, bust])
	if not _busy: _pump()

func enemy(id: String, target: TextureRect) -> void:
	var def: Dictionary = C.ENEMY_BY_ID[id]
	var rim := Color(C.CATEGORY_INFO[def.category].color)
	_request("e:" + id, target, func() -> Node3D:
		var art: Dictionary = GameAssets.ENEMY_ART.get(id, GameAssets.ENEMY_ART.ghoul)
		var opts := art.duplicate()
		opts.frames = 8
		var baked := assets.bake(art.model, opts, self)
		var mi := MeshInstance3D.new()
		mi.mesh = baked.frames[mini(2, baked.frames.size() - 1)]
		var g := Node3D.new()
		g.add_child(mi)
		g.rotation.y = -0.35
		return g, rim, 220, 240, false)

func hero(id: String, target: TextureRect, bust: bool = true) -> void:
	var c: Dictionary = C.CHARACTER_BY_ID[id]
	_request("h:%s:%s" % [id, bust], target, func() -> Node3D:
		var h := assets.make_hero(id)
		h.rotation.y = -0.3
		var aps := h.find_children("*", "AnimationPlayer", true, false)
		if aps.size():
			var ap: AnimationPlayer = aps[0]
			var anim := ""
			for n in (["Idle_Real", "Idle", "idle"] if bust else ["Cheer", "victory", "Idle_Real", "Idle"]):
				if anim == "" and ap.has_animation(n): anim = n
			if anim != "":
				ap.play(anim)
				ap.seek(0.6 if bust else 0.9, true)
		return h, UiKit.hex(c.color), 300 if bust else 420, 330 if bust else 520, bust)

func _pump() -> void:
	_busy = true
	while queue.size():
		var job: Array = queue.pop_front()
		var obj: Node3D = job[1].call()
		var rim: Color = job[2]
		var bust: bool = job[5]
		vp.size = Vector2i(job[3], job[4])
		for c in stage.get_children(): c.queue_free()
		stage.add_child(obj)
		back.light_color = rim
		under.light_color = rim
		await get_tree().process_frame
		# caixa do conjunto (malhas visíveis) para enquadrar
		var box := AABB()
		var first := true
		for mi: MeshInstance3D in obj.find_children("*", "MeshInstance3D", true, false):
			if mi.mesh == null or not mi.is_visible_in_tree(): continue
			var b: AABB = mi.global_transform * mi.mesh.get_aabb()
			box = b if first else box.merge(b)
			first = false
		var sz := box.size
		var c := box.get_center()
		var target := Vector3(c.x, box.position.y + sz.y * 0.7, c.z) if bust else c
		var span := sz.y * 0.62 if bust else maxf(sz.y, maxf(sz.x * 0.9, sz.z * 0.7))
		var dist := (span / 2.0) / tan(deg_to_rad(cam.fov) / 2.0) * (1.15 if bust else 1.25)
		cam.position = Vector3(target.x + dist * 0.42, target.y - span * 0.08, target.z + dist * 0.9)
		cam.look_at(target)
		under.position = Vector3(c.x, box.position.y - 0.2, c.z + sz.z)
		vp.render_target_update_mode = SubViewport.UPDATE_ONCE
		await RenderingServer.frame_post_draw
		var img := vp.get_texture().get_image()
		var tex := ImageTexture.create_from_image(img)
		cache[job[0]] = tex
		for tr in waiting.get(job[0], []):
			if is_instance_valid(tr): tr.texture = tex
		waiting.erase(job[0])
	for c in stage.get_children(): c.queue_free()
	_busy = false
