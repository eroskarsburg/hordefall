class_name GameRenderer
extends Node3D
## Renderização (src/render/renderer.ts): céu, névoa e luz por ato, terreno em blocos, obstáculos e
## decoração instanciados, pontos do mapa (baús, santuários, fogueiras, altares, mercadores, covis,
## portal), inimigos (quadros assados + MultiMesh), coletáveis, projéteis, áreas, armas, herói
## animado e câmera orbital. A simulação é interpolada entre ticks (alpha).

const TERRAIN_SEG := {"low": 160, "medium": 240, "high": 320}
const TERRAIN_TILES := 8
const ENEMY_LOD_DIST := {"low": 40.0, "medium": 60.0, "high": 90.0}
const SHRINE_COLORS := { "power": 0x40c4ff, "greed": 0xffd740, "curse": 0xff1744, "golden": 0xffab00 }
const LAIR_COLORS := { "butcher": 0xff5252, "bride": 0xe1f5fe, "witch": 0x76ff03, "flayed_lord": 0xff3d00, "cinder_witch": 0xff9100, "reaper": 0xb388ff }

var cam := Camera3D.new()
var env := Environment.new()
var world_env := WorldEnvironment.new()
var moon := DirectionalLight3D.new()
var lantern := OmniLight3D.new()
var sky_root := Node3D.new()
var sky_mat := ProceduralSkyMaterial.new()
var static_root := Node3D.new()
var assets := GameAssets.new()
var vfx: Vfx
var world: World = null
var quality := "medium"
var shake_scale := 1.0
var yaw := 0.0
var pitch := 0.42
var dist: float
var cam_target := Vector3.ZERO
var _shake_t := 0.0
var time := 0.0
var pal: Dictionary
var fog_far := 135.0

var enemy_vis: Array = []  # por tipo: { frames, cycle, rate, batches: Array[InstBatch], bound }
var elite_rings: InstBatch
var gems: InstBatch
var coins: InstBatch
const PROJ_MODELS := { "BREAD": "lote1/pao.glb", "BALL": "lote1/bola.glb", "SHEEP": "lote1/ovelha.glb" }
var proj_models := {}
var hero: Node3D = null
var hero_view: HeroView = null
## Quanto a câmera desce com o herói agachado / deslizando (m).
const CROUCH_CAM_DROP := 0.55
const SLIDE_CAM_DROP := 0.8
var _dust_acc := 0.0
## Tecla de deslizar segurada neste quadro (main.gd): no ar o herói se encolhe.
var crouch_held := false
var ball: MeshInstance3D = null
var ball_v := Vector3.ZERO
var blob: MeshInstance3D
var chests: Array = []
var shrines: Array = []
var sites: Array = []
var lairs: Array = []
var portal_view: Dictionary = {}
var altar_views: Array = []
var _altar_src = null
var _terrain_tiles: Array = []
var _rng := RandomNumberGenerator.new()
var on_build_progress: Callable
var ravens := Ravens.new()

func _ready() -> void:
	dist = C.B.CAMERA.distance
	cam.fov = C.B.CAMERA.fovBase
	cam.near = 0.1
	cam.far = 900.0
	add_child(cam)
	cam.current = true
	# céu azul de dia (gradiente procedural; a névoa usa a cor do horizonte)
	sky_mat.sky_top_color = Vfx.rgb(0x3f8fe0)
	sky_mat.sky_horizon_color = Vfx.rgb(0xbfe3f7)
	sky_mat.ground_horizon_color = Vfx.rgb(0xbfe3f7)
	sky_mat.ground_bottom_color = Vfx.rgb(0x8aa8c0)
	sky_mat.sky_curve = 0.12
	sky_mat.sun_angle_max = 6.0
	sky_mat.sky_energy_multiplier = 1.0
	var sky := Sky.new()
	sky.sky_material = sky_mat
	sky.radiance_size = Sky.RADIANCE_SIZE_32
	env.sky = sky
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Vfx.rgb(0xb4c8e8)
	env.ambient_light_energy = 0.9
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_sky_affect = 0.0
	env.fog_light_color = Vfx.rgb(0xbfe3f7)
	env.fog_density = 1.0
	env.fog_depth_begin = 30.0
	env.fog_depth_end = 135.0
	env.fog_depth_curve = 1.0
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.glow_enabled = true
	env.glow_intensity = 0.6
	env.glow_bloom = 0.0
	env.glow_hdr_threshold = 1.0
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	world_env.environment = env
	add_child(world_env)
	moon.light_color = Vfx.rgb(0xfff2d8)
	moon.light_energy = 1.25
	moon.shadow_enabled = false
	moon.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	moon.directional_shadow_max_distance = 60.0
	add_child(moon)
	lantern.light_color = Vfx.rgb(0xffb36b)
	lantern.light_energy = 2.6
	lantern.omni_range = 24.0
	lantern.omni_attenuation = 1.7
	add_child(lantern)
	add_child(static_root)
	_build_sky()
	add_child(sky_root)
	vfx = Vfx.new(self)
	var ring_mesh := Props.disc(1.0, 0.8)
	elite_rings = InstBatch.new(ring_mesh, 32, Props.glow_mat(0xffffff, 0.9), false, 256)
	add_child(elite_rings.node)
	var gm := StandardMaterial3D.new()
	gm.vertex_color_use_as_albedo = true
	gm.emission_enabled = true
	gm.emission = Color(0.35, 0.35, 0.35)
	gm.roughness = 0.2
	var gem := Props.sphere(0.32, 4)
	gems = InstBatch.new(gem, 64, gm, false, Stores.PICKUP_CAP)
	add_child(gems.node)
	var cm := StandardMaterial3D.new()
	cm.vertex_color_use_as_albedo = true
	cm.emission_enabled = true
	cm.emission = Color(0.23, 0.13, 0.0)
	cm.metallic = 0.6
	cm.roughness = 0.3
	var coin := Props.cyl(0.32, 0.32, 0.08, 12)
	coins = InstBatch.new(coin, 64, cm, false, Stores.PICKUP_CAP * 2)
	coins.node.rotation = Vector3.ZERO
	add_child(coins.node)
	# projéteis em 3D dos heróis do lote 1: pão, bola e ovelha
	for k in PROJ_MODELS:
		var bk := assets.bake(PROJ_MODELS[k], { "scale": 1.0, "center": true }, self)
		proj_models[k] = InstBatch.new(bk.frames[0], 32, null, false, 256)
		add_child(proj_models[k].node)
	blob = MeshInstance3D.new()
	blob.mesh = Props.disc(0.75)
	var bm := StandardMaterial3D.new()
	bm.albedo_color = Color(0, 0, 0, 0.45)
	bm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	bm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	blob.material_override = bm
	add_child(blob)
	add_child(ravens)
	set_quality(quality)

func _build_sky() -> void:
	var moon_disc := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(76, 76)
	moon_disc.mesh = q
	var mm := StandardMaterial3D.new()
	mm.albedo_color = Vfx.rgb(0xf3ecd6)
	mm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mm.disable_fog = true
	mm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mm.albedo_texture = _circle_texture()
	mm.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	moon_disc.material_override = mm
	moon_disc.position = Vector3(-250, 300, -600)
	moon_disc.name = "Moon"
	sky_root.add_child(moon_disc)
	# estrelas
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_POINTS)
	var r := RandomNumberGenerator.new()
	r.seed = 7
	for i in 900:
		var a := r.randf() * TAU
		var e := 0.12 + r.randf() * 1.3
		st.add_vertex(Vector3(cos(a) * cos(e) * 700, sin(e) * 700, sin(a) * cos(e) * 700))
	var stars := MeshInstance3D.new()
	stars.mesh = st.commit()
	var sm := StandardMaterial3D.new()
	sm.albedo_color = Vfx.rgb(0xd0d8ff)
	sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	sm.disable_fog = true
	sm.use_point_size = true
	sm.point_size = 1.6
	stars.material_override = sm
	stars.name = "Stars"
	stars.visible = false
	sky_root.add_child(stars)

static func _circle_texture() -> ImageTexture:
	var img := Image.create(64, 64, false, Image.FORMAT_RGBA8)
	for y in 64:
		for x in 64:
			var d := Vector2(x - 31.5, y - 31.5).length() / 31.5
			var a := clampf((0.5 - d) * 40.0 + 0.5, 0.0, 1.0)  # disco chapado, sem halo
			img.set_pixel(x, y, Color(1, 1, 1, a))
	return ImageTexture.create_from_image(img)

func set_quality(q: String) -> void:
	quality = q
	moon.shadow_enabled = q == "high"
	# na Web o MSAA pesa (WebGL2 resolve a cada quadro): só no "Alta"
	var msaa := q == "high" if OS.has_feature("web") else q != "low"
	get_viewport().msaa_3d = Viewport.MSAA_2X if msaa else Viewport.MSAA_DISABLED

func set_bloom(amount: float) -> void:
	env.glow_enabled = amount > 0.0 and quality != "low"
	env.glow_intensity = amount

func set_brightness(b: float) -> void:
	env.adjustment_enabled = b != 1.0
	env.adjustment_brightness = b

func shake(amount: float) -> void:
	_shake_t = maxf(_shake_t, amount)

func forward() -> Vector2:
	return Vector2(-sin(yaw), -cos(yaw))

func rotate_cam(dx: float, dy: float) -> void:
	yaw -= dx
	pitch = clampf(pitch + dy, 0.05, 1.3)

func zoom(delta: float) -> void:
	dist = clampf(dist * (1.0 + delta), 4.0, 18.0)

## Posição de tela de um ponto do mundo (para a sobreposição 2D).
func project(p: Vector3) -> Vector3:
	if cam.is_position_behind(p): return Vector3(0, 0, -1)
	var s := cam.unproject_position(p)
	return Vector3(s.x, s.y, 1)

# ---------------------------------------------------------------- construção do mapa

## Prepara um tipo de inimigo (main.gd chama um por quadro, para a barra de progresso andar).
func prepare_enemy(t: int) -> void:
	var def: Dictionary = C.ENEMIES[t]
	var art: Dictionary = GameAssets.ENEMY_ART.get(def.id, GameAssets.ENEMY_ART.ghoul)
	var opts := { "height": art.height }
	if art.has("clip"): opts.clip = art.clip
	if art.has("tint"): opts.tint = art.tint
	if art.get("center", false): opts.center = true
	var baked := assets.bake(art.model, opts, self)
	# um lote por nível de detalhe; as poses ficam na textura (VAT)
	var vm := VatModel.build(baked)
	var batches: Array = []
	for l in vm.lods.size():
		var b := InstBatch.new(vm.lods[l], 16, null, quality == "high" and l == 0, Stores.ENEMY_CAP)
		add_child(b.node)
		batches.append(b)
	enemy_vis.append({ "frames": vm.frames, "cycle": maxf(0.3, baked.cycle), "rate": art.get("animRate", 1.0), "batches": batches, "bound": baked.height })

func prepare_enemies() -> void:
	for t in range(enemy_vis.size(), C.ENEMIES.size()): prepare_enemy(t)

func attach(w: World) -> void:
	world = w
	visible = true
	cam.current = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.ambient_light_energy = 0.9
	for c in static_root.get_children(): c.queue_free()
	statics.clear()
	chests.clear()
	shrines.clear()
	sites.clear()
	lairs.clear()
	altar_views.clear()
	_altar_src = null
	portal_view = {}
	_terrain_tiles.clear()
	pal = w.stage_def.palette
	_build_terrain(w.terrain)
	if hero: hero.queue_free()
	hero = assets.make_hero(w.player.char.id)
	add_child(hero)
	hero_view = ClipHeroView.new(hero) if hero.get_meta("look").get("clips", false) else HeroView.new(hero)
	if ball: ball.queue_free()
	ball = null
	if hero.get_meta("look").get("dribble", false):
		ball = MeshInstance3D.new()
		ball.mesh = Props.sphere(0.22, 10)
		ball.material_override = Props.mat(0xf2f2f2)
		add_child(ball)
	cam_target = Vector3(w.player.x, w.player.y + 1.6, w.player.z)
	yaw = 0.0

var _terrain_mat: ShaderMaterial
## Obstáculos e decoração: só o que está na visão é desenhado.
var statics := StaticField.new()
## ?perf: detalha o tempo de cada parte do render.
var perf: Perf = null

## Visual pintado em pixels (opção de vídeo): textura nos modelos e transições pontilhadas no terreno.
func set_pixel(on: bool) -> void:
	Toon.set_pixel(on)
	Vfx.set_pixel(on)
	if _terrain_mat: _terrain_mat.set_shader_parameter("pixel_blend", 1.0 if on else 0.0)

func _build_terrain(t: Terrain) -> void:
	var tex_dir := "res://assets/game/textures/"
	var shader: Shader = load("res://game/shaders/terrain.gdshader")
	var mat := ShaderMaterial.new()
	mat.shader = shader
	mat.set_shader_parameter("pixel_blend", 1.0 if Toon.pixel else 0.0)
	_terrain_mat = mat
	var ground := _pixel_tex(tex_dir + "forrest_ground_01_diff.jpg")
	var rock := _pixel_tex(tex_dir + "rock_face_diff.jpg")
	var mud := _pixel_tex(tex_dir + "brown_mud_leaves_01_diff.jpg")
	var ash := _pixel_tex(tex_dir + "burned_ground_01_diff.jpg")
	mat.set_shader_parameter("t_ground", ash if t.abyss else ground)
	mat.set_shader_parameter("t_rock", rock)
	mat.set_shader_parameter("t_mud", mud)
	mat.set_shader_parameter("t_ash", rock if t.abyss else ash)
	var abyss := t.abyss
	var BIOME := {
		"cemetery": Color(0.75, 0.55, 0.5) if abyss else Color(0.78, 0.82, 0.72),
		"forest": Color(0.6, 0.42, 0.36) if abyss else Color(0.8, 0.72, 0.6),
		"swamp": Color(0.55, 0.3, 0.22) if abyss else Color(0.62, 0.78, 0.62),
		"ruins": Color(0.62, 0.5, 0.5) if abyss else Color(0.82, 0.78, 0.8),
	}
	var edge := Color(0.35, 0.22, 0.24)
	var mh := float(Terrain.MAP_HALF)
	var ph := float(Terrain.PLAY_HALF)
	var seg: int = TERRAIN_SEG[quality]
	var tiles := TERRAIN_TILES
	var tile_seg := seg / tiles
	var step := mh * 2.0 / seg
	var native := HordeCore.available()
	var tile_pal := PackedColorArray([BIOME.cemetery, BIOME.forest, BIOME.swamp, BIOME.ruins, edge])
	# a mesma malha de índices serve para todos os blocos
	var idx := PackedInt32Array()
	for iz in tile_seg:
		for ix in tile_seg:
			var a := iz * (tile_seg + 1) + ix
			idx.append_array([a, a + 1, a + tile_seg + 1, a + 1, a + tile_seg + 2, a + tile_seg + 1])
	for tz in tiles:
		for tx in tiles:
			var verts := PackedVector3Array()
			var norms := PackedVector3Array()
			var cols := PackedColorArray()
			var custom := PackedFloat32Array()
			var n1 := tile_seg + 1
			if native:
				var tile: Array = HordeCore.terrain_tile(t, tile_pal, seg, tile_seg, tx, tz)
				verts = tile[0]
				norms = tile[1]
				cols = tile[2]
				custom = tile[3]
			for iz in (0 if native else n1):
				for ix in n1:
					var gx_i := tx * tile_seg + ix
					var gz_i := tz * tile_seg + iz
					var x := -mh + gx_i * step
					var z := -mh + gz_i * step
					var h := t.height(x, z)
					var gx := t.grad_x(x, z)
					var gz := t.grad_z(x, z)
					verts.append(Vector3(x, h, z))
					norms.append(Vector3(-gx, 1.0, -gz).normalized())
					var slope := sqrt(gx * gx + gz * gz)
					var biome := t.biome_at(x, z)
					var c: Color = BIOME[biome]
					var border := maxf(absf(x), absf(z))
					if border > ph - 10.0: c = c.lerp(edge, minf(1.0, (border - ph + 10.0) / 30.0))
					var gi := gz_i * (seg + 1) + gx_i
					var speck := 0.88 + float((gi * 2654435761) % 1000) / 1000.0 * 0.24
					cols.append(Color(c.r * speck, c.g * speck, c.b * speck))
					var rk := minf(1.0, maxf(0.0, (slope - 0.45) * 2.2) + maxf(0.0, (h - 18.0) / 10.0))
					var md := minf(1.0, t.swampness(x, z) * 1.3 + maxf(0.0, (-2.0 - h) / 3.0))
					var blotch := sin(x * 0.05 + 3.0) * sin(z * 0.06 - 1.0)
					var ah := 0.85 if abyss else minf(1.0, (0.7 if biome == "ruins" else 0.0) + maxf(0.0, (blotch - 0.6) * 2.5))
					custom.append_array([rk, md, ah, 0.0])
			var arr := []
			arr.resize(Mesh.ARRAY_MAX)
			arr[Mesh.ARRAY_VERTEX] = verts
			arr[Mesh.ARRAY_NORMAL] = norms
			arr[Mesh.ARRAY_COLOR] = cols
			arr[Mesh.ARRAY_CUSTOM0] = custom
			arr[Mesh.ARRAY_INDEX] = idx
			var am := ArrayMesh.new()
			am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
			am.surface_set_material(0, mat)
			var mi := MeshInstance3D.new()
			mi.mesh = am
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			static_root.add_child(mi)
			_terrain_tiles.append(mi)
		if on_build_progress.is_valid(): on_build_progress.call(float(tz + 1) / tiles * 0.6)

	# água parada (Ato I) ou lava (Ato II)
	var liquid := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(mh * 2, mh * 2)
	liquid.mesh = pm
	var lm := StandardMaterial3D.new()
	if abyss:
		lm.albedo_color = Vfx.rgb(0x3a0a00)
		lm.emission_enabled = true
		lm.emission = Vfx.rgb(0xff4a10)
		lm.emission_energy_multiplier = 1.6
	else:
		lm.albedo_color = Color(Vfx.rgb(0x0c1c14), 0.82)
		lm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		lm.metallic = 0.4
		lm.roughness = 0.15
	liquid.material_override = lm
	liquid.position.y = Terrain.LIQUID_Y
	static_root.add_child(liquid)

	_build_obstacles(t)
	_build_decor(t)
	var perches := []
	for o in t.obstacles:
		if o.kind == Terrain.OB_GRAVE and perches.size() < 90 and _rng.randf() < 0.12: perches.append(Vector3(o.x, t.height(o.x, o.z) + 1.25, o.z))
	ravens.set_perches(perches)
	if on_build_progress.is_valid(): on_build_progress.call(0.85)

	for sh in t.shrines:
		var m := Props.shrine(SHRINE_COLORS[sh.kind])
		m.group.position = Vector3(sh.x, t.height(sh.x, sh.z), sh.z)
		static_root.add_child(m.group)
		m.used = false
		_finish_prop(m.group, m.values())
		shrines.append(m)
	for st in t.sites:
		var g: Node3D
		var anim: Node3D
		if st.kind == "campfire":
			var m := Props.campfire()
			g = m.group
			anim = m.flame
		elif st.kind == "merchant":
			g = Node3D.new()
			# no modo Megabonk o capuz tem a cor da raridade do que ele vende
			var hood := 0x614370 if not st.has("tier") else Color(Bonk.TIER_COLORS[int(st.tier)]).to_rgba32() >> 8
			var fig := _prop_instance("kk/Rogue_Hooded.glb", 2.3, "height", hood)
			g.add_child(fig)
			var barrel := _prop_instance("dg/barrel_large.glb", 1.2, "height")
			barrel.position = Vector3(1.4, 0, 0.4)
			var banner := _prop_instance("dg/banner_patternA_red.glb", 3.2, "height")
			banner.position = Vector3(-1.3, 0, -0.6)
			var lamp := _prop_instance("hw/lantern_standing.gltf", 1.1, "height")
			lamp.position = Vector3(0.9, 0, 1.3)
			g.add_child(barrel)
			g.add_child(banner)
			g.add_child(lamp)
			var beam := 0xffc94a if not st.has("tier") else Color(Bonk.TIER_COLORS[int(st.tier)]).to_rgba32() >> 8
			anim = Props.part(g, Props.cyl(1.4, 1.4, 16.0, 12), Props.glow_mat(beam, 0.12), Vector3(0, 8, 0))
			g.rotation.y = atan2(-st.x, -st.z)
		elif st.kind == "angel":
			# Anjo de Pedra: estátua clara sobre pedestal, com auréola dourada
			g = Node3D.new()
			g.add_child(_prop_instance("hw/shrine.gltf", 3.2, "height", 0xe0dccf))
			anim = Props.part(g, Props.disc(0.9, 0.7), Props.glow_mat(0xffd54f, 0.85), Vector3(0, 3.9, 0), Vector3(PI / 2, 0, 0))
			Props.part(g, Props.cyl(1.2, 1.2, 12.0, 12), Props.glow_mat(0xffe082, 0.08), Vector3(0, 6, 0))
		elif st.kind == "cauldron":
			# Caldeirão da Bruxa: caldeirão escuro com caldo verde borbulhando
			g = Node3D.new()
			Props.part(g, Props.cyl(1.25, 0.9, 1.3, 14), Props.mat(0x23262b), Vector3(0, 0.65, 0))
			Props.part(g, Props.cyl(1.32, 1.32, 0.16, 14), Props.mat(0x3a3f46), Vector3(0, 1.3, 0))
			anim = Props.part(g, Props.cyl(1.12, 1.12, 0.06, 14), Props.mat(0x76ff03, 1.4), Vector3(0, 1.26, 0))
			var lamp := _prop_instance("hw/skull_candle.gltf", 0.8, "height")
			lamp.position = Vector3(1.6, 0, 0.3)
			g.add_child(lamp)
		elif st.kind == "bell":
			# Sino do Desafio: poste com sino de bronze e fogo-fátuo vermelho
			g = Node3D.new()
			g.add_child(_prop_instance("hw/post_skull.gltf", 3.6, "height"))
			anim = Props.part(g, Props.cyl(0.35, 0.75, 0.9, 12), Props.mat(0xb08d57, 0.15), Vector3(0.0, 2.6, 0.55))
			Props.part(g, Props.cyl(1.4, 1.4, 14.0, 12), Props.glow_mat(0xff1744, 0.1), Vector3(0, 7, 0))
		elif st.kind == "magnet":
			# Santuário do Ímã: obelisco escuro com um ímã ciano girando e um anel que puxa partículas
			g = Node3D.new()
			Props.part(g, Props.cyl(0.55, 0.85, 2.6, 6), Props.mat(0x37474f), Vector3(0, 1.3, 0))
			Props.part(g, Props.cyl(1.3, 1.5, 0.35, 8), Props.mat(0x263238), Vector3(0, 0.17, 0))
			anim = Node3D.new()
			anim.position = Vector3(0, 3.3, 0)
			g.add_child(anim)
			# ferradura: dois braços e a base, com pontas vermelhas
			Props.part(anim, Props.box(0.28, 1.0, 0.28), Props.mat(0x00e5ff, 1.2), Vector3(-0.38, 0.1, 0))
			Props.part(anim, Props.box(0.28, 1.0, 0.28), Props.mat(0x00e5ff, 1.2), Vector3(0.38, 0.1, 0))
			Props.part(anim, Props.box(1.04, 0.28, 0.28), Props.mat(0x00e5ff, 1.2), Vector3(0, -0.4, 0))
			Props.part(anim, Props.box(0.3, 0.25, 0.3), Props.mat(0xff1744, 1.0), Vector3(-0.38, 0.72, 0))
			Props.part(anim, Props.box(0.3, 0.25, 0.3), Props.mat(0xeceff1, 1.0), Vector3(0.38, 0.72, 0))
			Props.part(g, Props.cyl(1.4, 1.4, 12.0, 12), Props.glow_mat(0x00e5ff, 0.08), Vector3(0, 6, 0))
		elif st.kind == "tomb":
			# Lápide Maldita: túmulo rachado com chamas roxas
			g = Node3D.new()
			g.add_child(_prop_instance("hw/coffin_decorated.gltf", 1.2, "height", 0x6a5a78))
			var stone := _prop_instance("hw/gravestone.gltf", 2.2, "height", 0x8a7aa0)
			stone.position = Vector3(0, 0, -1.4)
			g.add_child(stone)
			anim = Props.part(g, Props.sphere(0.35, 8), Props.glow_mat(0xb388ff, 0.8), Vector3(0, 2.6, -1.4))
		else:
			var m := Props.altar()
			g = m.group
			anim = m.orb
			g.rotation.y = atan2(-st.x, -st.z)
		g.position = Vector3(st.x, t.height(st.x, st.z), st.z)
		static_root.add_child(g)
		_finish_prop(g, [anim])
		sites.append({ "group": g, "anim": anim, "kind": st.kind, "used": false })
	if t.portal != null:
		var g := Node3D.new()
		g.position = Vector3(t.portal.x, t.height(t.portal.x, t.portal.z), t.portal.z)
		g.rotation.y = atan2(-t.portal.x, -t.portal.z)
		g.add_child(_prop_instance("hw/arch.gltf", 6.5, "height"))
		var swirl_m := Props.glow_mat(0xb388ff, 0.55)
		var swirl := Props.part(g, Props.disc(2.4), swirl_m, Vector3(0, 2.7, 0), Vector3(PI / 2, 0, 0))
		var ring := Props.part(g, Props.disc(5.1, 4.6), Props.glow_mat(0xb388ff, 0.6), Vector3(0, 0.15, 0), Vector3.ZERO, Vector3(1, 0.05, 1))
		var beam := Props.part(g, Props.cyl(1.6, 1.6, 80.0, 16), Props.glow_mat(0xb388ff, 0.16), Vector3(0, 40, 0))
		static_root.add_child(g)
		_finish_prop(g, [])
		portal_view = { "swirl": swirl, "ring": ring, "beam": beam }
	for l in t.lairs:
		var m := Props.lair(LAIR_COLORS.get(l.villain, 0xff1744))
		m.group.position = Vector3(l.x, t.height(l.x, l.z), l.z)
		m.group.rotation.y = atan2(-l.x, -l.z)
		var arch := _prop_instance("hw/arch.gltf", 4.2, "height")
		arch.position = Vector3(0, 0, 9)
		m.group.add_child(arch)
		for k in 6:
			var p := _prop_instance("hw/post_skull.gltf", 3.4, "height")
			var ang := k * TAU / 6.0 + 0.3
			p.position = Vector3(sin(ang) * 11, 0, cos(ang) * 11)
			p.rotation.y = ang + PI
			m.group.add_child(p)
		static_root.add_child(m.group)
		m.state = 0
		_finish_prop(m.group, m.values())
		lairs.append(m)
	_sync_chests()
	if on_build_progress.is_valid(): on_build_progress.call(1.0)

func _pixel_tex(path: String) -> Texture2D:
	var t: Texture2D = load(path)
	var img := t.get_image()
	if img.is_compressed(): img.decompress()
	# como pixelate.ts: cada texel é a média da região (reduções sucessivas pela metade) e a cor é
	# posterizada em 12 níveis por canal; mipmaps para não cintilar ao longe
	img.convert(Image.FORMAT_RGBA8)
	while img.get_width() > 32: img.resize(maxi(32, img.get_width() / 2), maxi(32, img.get_height() / 2), Image.INTERPOLATE_BILINEAR)
	var k := 11.0
	for y in 32:
		for x in 32:
			var c := img.get_pixel(x, y)
			img.set_pixel(x, y, Color(roundf(c.r * k) / k, roundf(c.g * k) / k, roundf(c.b * k) / k, 1.0))
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)

## Cópia simples de um modelo (peças únicas): MeshInstance com a malha assada.
func _prop_instance(path: String, size: float, fit: String, tint: int = -1) -> Node3D:
	var opts := {}
	if tint >= 0: opts.tint = tint
	var baked := assets.bake(path, opts, self)
	var s: float = size / maxf(1e-3, baked.height if fit == "height" else baked.radius)
	var mi := MeshInstance3D.new()
	mi.mesh = baked.frames[0]
	mi.scale = Vector3(s, s, s)
	var g := Node3D.new()
	g.add_child(mi)
	return g

## Obstáculos: um lote instanciado por modelo (variação sorteada por obstáculo).
func _build_obstacles(t: Terrain) -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 99 + t.stage
	var groups := {}
	for o in t.obstacles:
		var arts: Array = GameAssets.OBSTACLE_ART[o.kind]
		var art: Dictionary = arts[r.randi() % arts.size()]
		var key: String = art.model
		if not groups.has(key): groups[key] = { "art": art, "list": [] }
		groups[key].list.append(o)
	for key in groups:
		var art: Dictionary = groups[key].art
		var opts := {}
		if art.has("tint"): opts.tint = art.tint
		var baked := assets.bake(art.model, opts, self)
		var list: Array = groups[key].list
		var insts := []
		for o in list:
			var s: float
			if art.fit == "height": s = o.h / maxf(1e-3, baked.height)
			else: s = o.r * art.get("k", 1.0) / maxf(1e-3, baked.radius)
			insts.append([o.x, t.height(o.x, o.z) - 0.05, o.z, o.rot, s])
		statics.add(static_root, VatModel.build({ "frames": [baked.frames[0]] }, 3, 2, VatModel.STATIC_BUDGET), insts, quality == "high")

## Decoração sem colisão: abóboras, ossos, velas, lanternas, cercas e ruínas pelo bioma.
func _build_decor(t: Terrain) -> void:
	if t.layout != "run": return
	var r := RandomNumberGenerator.new()
	r.seed = 1234 + t.stage
	var ph := float(Terrain.PLAY_HALF)
	var count := Terrain.by_area(900 if quality != "low" else 500)
	var groups := {}
	for i in count:
		var x := r.randf_range(-ph + 8, ph - 8)
		var z := r.randf_range(-ph + 8, ph - 8)
		if t.slope_at(x, z) > 0.6 or t.is_lava(x, z) or t.height(x, z) < Terrain.LIQUID_Y + 0.2: continue
		var biome := t.biome_at(x, z)
		var cat: String
		var u := r.randf()
		match biome:
			"cemetery": cat = "bones" if u < 0.35 else ("candles" if u < 0.55 else ("pumpkins" if u < 0.75 else ("fences" if u < 0.9 else "lanterns")))
			"forest": cat = "pumpkins" if u < 0.4 else ("bones" if u < 0.75 else "lanterns")
			"swamp": cat = "bones" if u < 0.6 else "candles"
			_: cat = "ruins" if u < 0.6 else ("fences" if u < 0.8 else "candles")
		var list: Array = GameAssets.DECOR_ART[cat]
		var model: String = list[r.randi() % list.size()]
		if not groups.has(model): groups[model] = []
		groups[model].append([x, z, r.randf() * TAU, r.randf_range(0.8, 1.2)])
	var SIZE := { "pumpkins": 0.8, "bones": 0.6, "candles": 0.7, "lanterns": 1.8, "fences": 1.4, "ruins": 1.4 }
	for model in groups:
		var baked := assets.bake(model, {}, self)
		var cat_size := 1.0
		for cat in GameAssets.DECOR_ART:
			if model in GameAssets.DECOR_ART[cat]: cat_size = SIZE[cat]
		var list: Array = groups[model]
		var insts := []
		for d in list:
			var s: float = cat_size * d[3] / maxf(1e-3, baked.height)
			insts.append([d[0], t.height(d[0], d[1]), d[1], d[2], s])
		statics.add(static_root, VatModel.build({ "frames": [baked.frames[0]] }, 3, 2, VatModel.STATIC_BUDGET), insts, false)

## Adereço pronto: partes paradas viram um desenho só e tudo que a névoa esconde deixa de ser
## desenhado. Fachos de luz (sem névoa) continuam visíveis de longe, para orientar o jogador.
func _finish_prop(g: Node3D, vals: Array) -> void:
	VatModel.merge_parts(g, vals.filter(func(v): return v is Node and v != g))
	for gi: GeometryInstance3D in g.find_children("*", "GeometryInstance3D", true, false):
		var bm := gi.material_override as BaseMaterial3D
		if bm and bm.disable_fog: continue
		gi.visibility_range_end = float(pal.fogFar) + 12.0

func _sync_chests() -> void:
	var t := world.terrain
	while chests.size() < t.chests.size():
		var c: Dictionary = t.chests[chests.size()]
		var m := Props.chest("iron" if c.kind == "mimic" else c.kind)
		m.group.position = Vector3(c.x, t.height(c.x, c.z), c.z)
		m.group.rotation.y = atan2(world.player.x - c.x, world.player.z - c.z) if c.free else _rng.randf() * TAU
		static_root.add_child(m.group)
		m.opened = false
		m.lid_t = 0.0
		_finish_prop(m.group, m.values())
		chests.append(m)

# ---------------------------------------------------------------- quadro

func render_frame(alpha: float, dt: float) -> void:
	var w := world
	time += dt
	_atmosphere(w, dt)
	var p := w.player
	var px := lerpf(p.px, p.x, alpha)
	var py := lerpf(p.py, p.y, alpha)
	var pz := lerpf(p.pz, p.z, alpha)
	var CAM: Dictionary = C.B.CAMERA

	# Câmera orbital suave + tremor; o vertical segue mais devagar e afunda no pouso.
	var k := 1.0 - exp(-CAM.followXZ * dt)
	var ky := 1.0 - exp(-CAM.followY * dt)
	var dip := 0.0
	if p.on_ground and p.ground_t < CAM.landDipTime:
		dip = sin(PI * p.ground_t / CAM.landDipTime) * minf(CAM.landDipMax, -p.land_vy * CAM.landDip)
	cam_target.x += (px - cam_target.x) * k
	# agachado/deslizando a câmera desce junto (a mola da pose já suaviza)
	var low: float = hero_view.crouch_amt * CROUCH_CAM_DROP + hero_view.slide_amt * SLIDE_CAM_DROP if hero_view else 0.0
	cam_target.y += (py + 1.6 - dip - low - cam_target.y) * ky
	cam_target.z += (pz - cam_target.z) * k
	var over := p.speed2d() / p.stats.get_stat("moveSpeed") - 1.0
	var fov: float = CAM.fovBase + minf(CAM.fovMaxExtra, maxf(0.0, over) * CAM.fovPerSpeed)
	cam.fov += (fov - cam.fov) * (1.0 - exp(-CAM.fovLerp * dt))
	var cp := cos(pitch)
	var cx := cam_target.x + sin(yaw) * cp * dist
	var cy := cam_target.y + sin(pitch) * dist
	var cz := cam_target.z + cos(yaw) * cp * dist
	var ground := w.terrain.height(cx, cz) + 1.0
	if cy < ground: cy = ground
	_shake_t = maxf(0.0, _shake_t - dt * 2.5)
	var sh := _shake_t * _shake_t * shake_scale * 0.6
	if sh > 0.0:
		cx += (randf() - 0.5) * sh
		cy += (randf() - 0.5) * sh
		cz += (randf() - 0.5) * sh
	cam.position = Vector3(cx, cy, cz)
	if not cam.position.is_equal_approx(cam_target): cam.look_at(cam_target)
	sky_root.position = Vector3(cx, 0, cz)
	moon.rotation = Vector3(-0.95, -0.6, 0)
	var flick := 1.0 + sin(time * 13.0) * 0.04 + sin(time * 7.3) * 0.05
	lantern.position = Vector3(px, py + 2.2, pz)
	lantern.light_energy = 2.6 * flick * (1.0 + w.ability_flash * 3.0 if w.ability_flash > 0 else 1.0)
	for tile: MeshInstance3D in _terrain_tiles:
		var c := tile.mesh.get_aabb().get_center()
		tile.visible = Vector2(c.x - cx, c.z - cz).length() < fog_far + 70.0

	statics.update(cam, fog_far)

	# herói
	hero.position = Vector3(px, py, pz)
	hero_view.update(dt, {
		"on_ground": p.on_ground, "vy": p.vy, "speed": p.speed2d(), "run_speed": p.stats.get_stat("moveSpeed"),
		"jump_v": C.B.JUMP_VELOCITY, "facing": p.facing, "sliding": p.sliding,
		"crouched": p.crouched, "crouch_held": crouch_held,
		"attack_seq": w.attack_seq, "attack_ang": w.attack_ang, "attack_cd": w.attack_cd, "cast_seq": w.cast_seq,
		"block_seq": w.block_seq, "hurt": p.hurt_flash, "ability": p.char.ability.id,
		"casting": w.ability_flash > 0.3, "dead": w.state == "dead", "victory": w.state == "victory",
	})
	hero.visible = not (p.iframes > 0 and p.hurt_flash > 0 and int(time * 30.0) % 2 == 0)
	blob.position = Vector3(px, w.terrain.height(px, pz) + 0.06, pz)
	_update_ball(dt, px, py, pz, p)

	vfx.begin(time, env.fog_depth_begin, fog_far)
	var tp := Time.get_ticks_usec()
	_draw_enemies(w, alpha)
	if perf: tp = perf.lap("· inimigos", tp)
	_draw_projectiles(w, alpha)
	_draw_pickups(w, alpha)
	if perf: tp = perf.lap("· projéteis e itens", tp)
	_draw_areas(w)
	_draw_weapons(w, px, py, pz)
	_draw_props(w)
	if perf: tp = perf.lap("· armas e cenário", tp)
	vfx.ambient(w.stage, px, py, pz, dt, w.terrain)
	if p.dash_t > 0: vfx.spawn(px, py + 1.0, pz, int(p.char.color), 3, 1.5)
	# poeira do deslize, mais densa quanto mais rápido
	if p.sliding and p.on_ground:
		_dust_acc += dt * (8.0 + p.speed2d() * 1.5)
		while _dust_acc >= 1.0:
			_dust_acc -= 1.0
			vfx.dust(px - sin(p.facing) * 0.4, py + 0.15, pz - cos(p.facing) * 0.4, -sin(p.facing) * 2.0, -cos(p.facing) * 2.0)
	ravens.update(dt, time, px, pz)
	vfx.end(dt)
	if perf: perf.lap("· partículas", tp)

## Bola do Renato: rola à frente e é tocada de novo quando a passada passa pelo pé.
func _update_ball(dt: float, px: float, py: float, pz: float, p: Player) -> void:
	if ball == null: return
	var fwd := Vector3(sin(p.facing), 0, cos(p.facing))
	var target := Vector3(px, 0, pz) + fwd * (0.9 + minf(1.2, p.speed2d() * 0.08))
	var bp := ball.position
	if not p.on_ground or p.speed2d() < 0.5:
		ball_v = ball_v.lerp((target - Vector3(bp.x, 0, bp.z)) * 6.0, minf(1.0, dt * 8.0))
	else:
		var to := target - Vector3(bp.x, 0, bp.z)
		if to.length() > 0.5 and hero_view.stride < 0.15: ball_v = fwd * (p.speed2d() + 2.5)
		ball_v *= 1.0 - minf(1.0, dt * 1.2)
	bp += ball_v * dt
	if Vector2(bp.x - px, bp.z - pz).length() > 3.0: bp = Vector3(target.x, bp.y, target.z)
	bp.y = world.terrain.height(bp.x, bp.z) + 0.22
	ball.position = bp
	ball.rotate(ball_v.cross(Vector3.UP).normalized() if ball_v.length() > 0.01 else Vector3.RIGHT, -ball_v.length() * dt / 0.22)

func _atmosphere(w: World, dt: float) -> void:
	var blood := 1.0 if w.blood_moon > 0 else 0.0
	var fogk := 1.0 if w.fog_t > 0 else 0.0
	var k := minf(1.0, dt * 2.0)
	var top := Vfx.rgb(pal.sky).lerp(Vfx.rgb(pal.skyEvent), blood * 0.8)
	var hor := Vfx.rgb(pal.get("horizon", pal.sky)).lerp(Vfx.rgb(pal.skyEvent).lightened(0.35), blood * 0.7)
	sky_mat.sky_top_color = sky_mat.sky_top_color.lerp(top, k)
	sky_mat.sky_horizon_color = sky_mat.sky_horizon_color.lerp(hor, k)
	sky_mat.ground_horizon_color = sky_mat.sky_horizon_color
	env.background_color = sky_mat.sky_horizon_color
	env.fog_light_color = sky_mat.sky_horizon_color
	env.ambient_light_color = Vfx.rgb(pal.hemiSky).lerp(Color(0.6, 0.15, 0.15), blood * 0.5)
	moon.light_color = Vfx.rgb(pal.moon).lerp(Color(1.0, 0.3, 0.25), blood)
	var far: float = pal.fogFar * (0.55 if fogk > 0 else 1.0)
	fog_far = lerpf(fog_far, far, minf(1.0, dt * 1.5))
	env.fog_depth_begin = pal.fogNear * (0.5 if fogk > 0 else 1.0)
	env.fog_depth_end = fog_far
	var md: MeshInstance3D = sky_root.get_node("Moon")
	(md.material_override as StandardMaterial3D).albedo_color = Vfx.rgb(pal.moonDisc).lerp(Color(0.9, 0.15, 0.1), blood)

## Atmosfera do menu (sem mundo): mantém o céu do Ato I.
func set_menu_palette() -> void:
	pal = C.stage_def(1).palette

## Níveis de detalhe da horda (distância até a câmera, ao quadrado).
const LOD_NEAR2 := 18.0 * 18.0
const LOD_MID2 := 38.0 * 38.0

func _draw_enemies(w: World, alpha: float) -> void:
	var e := w.enemies
	for v in enemy_vis:
		for b: InstBatch in v.batches: b.begin()
	elite_rings.begin()
	var cpos := cam.global_position
	var far2 := (fog_far + 10.0) * (fog_far + 10.0)
	# laterais do campo de visão (normais apontando para dentro)
	var bs := cam.global_transform.basis
	var vps := get_viewport().get_visible_rect().size
	var hh := atan(tan(deg_to_rad(cam.fov) * 0.5) * vps.x / maxf(1.0, vps.y))
	var fwd := -bs.z
	var pl := bs.x * cos(hh) + fwd * sin(hh)
	var pr := -bs.x * cos(hh) + fwd * sin(hh)
	var margin := 6.0 if quality == "high" else 0.5
	var alive := e.s.alive
	for i in e.s.count:
		if not alive[i]: continue
		var t := e.type[i]
		var x := lerpf(e.px[i], e.x[i], alpha)
		var y := lerpf(e.py[i], e.y[i], alpha)
		var z := lerpf(e.pz[i], e.z[i], alpha)
		var dx := x - cpos.x
		var dy := y - cpos.y
		var dz := z - cpos.z
		var d2 := dx * dx + dy * dy + dz * dz
		if d2 > far2: continue
		# atrás da câmera (com folga para os grandes)
		var s := e.scale[i]
		var vis: Dictionary = enemy_vis[t]
		var rad: float = vis.bound * s + margin
		if dx * pl.x + dy * pl.y + dz * pl.z < -rad or dx * pr.x + dy * pr.y + dz * pr.z < -rad: continue
		var r := 1.0
		var g := 1.0
		var bl := 1.0
		if e.flash[i] > 0:
			r = 3.2; g = 3.2; bl = 3.2
		else:
			if e.elite[i]:
				r = 1.5; g = 1.2; bl = 0.6
			if e.burnT[i] > 0:
				r *= 1.5; g *= 0.85; bl *= 0.6
			if e.slowT[i] > 0:
				r *= 0.7; g *= 0.95; bl *= 1.6
		var kk: float = (1.0 - e.slowAmt[i] * 0.7) * vis.rate
		var nf: int = vis.frames
		var ph := fposmod((time * kk) / vis.cycle + e.phase[i] / TAU, 1.0)
		var breathe := 1.0 + sin(time * 6.0 + e.phase[i]) * 0.04 if nf == 1 else 1.0
		var lod := 0 if d2 < LOD_NEAR2 else (1 if d2 < LOD_MID2 else 2)
		(vis.batches[lod] as InstBatch).push(x, y, z, e.facing[i], s, s * breathe, s, r, g, bl, ph)
		if e.elite[i]:
			var rr := e.radius[i] * 1.6
			elite_rings.push(x, w.terrain.height(x, z) + 0.1, z, time, rr, 1.0, rr, 1.0, 0.2, 0.15)
	for v in enemy_vis:
		for b: InstBatch in v.batches: b.end()
	elite_rings.end()

func _draw_projectiles(w: World, alpha: float) -> void:
	var pr := w.proj
	var weapons := w.player.weapons
	for k in proj_models: proj_models[k].begin()
	for i in pr.s.count:
		if not pr.s.alive[i]: continue
		var x := lerpf(pr.px[i], pr.x[i], alpha)
		var y := lerpf(pr.py[i], pr.y[i], alpha)
		var z := lerpf(pr.pz[i], pr.z[i], alpha)
		var art := pr.art[i]
		if art == 0:
			if pr.owner[i] == 1: art = C.VFX.HOSTILE
			else:
				var slot := pr.slot[i]
				if slot >= 0 and slot < weapons.size(): art = C.WEAPON_VFX.get(weapons[slot].def.id, 0)
				if art == 0 and pr.visual[i] == 1: art = C.VFX.DISC
		vfx.projectile(art, i, x, y, z, pr.vx[i], pr.vz[i], pr.radius[i], pr.color[i], pr.owner[i])
		var yaw_v := atan2(pr.vx[i], pr.vz[i])
		var rs := pr.radius[i]
		if art == C.VFX.BREAD:
			# pão: gira deitado como um bumerangue
			(proj_models.BREAD as InstBatch).push(x, y, z, time * 20.0 + i, rs * 2.3, rs * 2.3, rs * 2.3)
		elif art == C.VFX.BALL:
			(proj_models.BALL as InstBatch).push_basis((Basis(Vector3.UP, yaw_v) * Basis(Vector3.RIGHT, pr.t[i] * 26.0)).scaled(Vector3.ONE * rs * 1.2), x, y, z)
		elif art == C.VFX.SHEEP:
			# ovelha: quica virando cambalhota de leve
			var hop := absf(sin(pr.t[i] * 9.0))
			(proj_models.SHEEP as InstBatch).push_basis((Basis(Vector3.UP, yaw_v) * Basis(Vector3.RIGHT, sin(pr.t[i] * 9.0) * 0.4)).scaled(Vector3.ONE * rs * 1.7), x, y - 0.3 + hop * 0.8, z)
	for k in proj_models: proj_models[k].end()

func _draw_pickups(w: World, alpha: float) -> void:
	var gp := w.pickups
	gems.begin()
	coins.begin()
	# fora da visão ou depois da névoa não entra na fila (cada item custa malha, brilho e contas)
	var cpos := cam.global_position
	var bs := cam.global_transform.basis
	var vps := get_viewport().get_visible_rect().size
	var hh := atan(tan(deg_to_rad(cam.fov) * 0.5) * vps.x / maxf(1.0, vps.y))
	var fwd := -bs.z
	var pl := bs.x * cos(hh) + fwd * sin(hh)
	var pr := -bs.x * cos(hh) + fwd * sin(hh)
	var far2 := fog_far * fog_far
	for i in gp.s.count:
		if not gp.s.alive[i]: continue
		var x := lerpf(gp.px[i], gp.x[i], alpha)
		var cdx := x - cpos.x
		var cdy: float = gp.y[i] - cpos.y
		var cdz: float = gp.z[i] - cpos.z
		if cdx * cdx + cdz * cdz > far2: continue
		if cdx * pl.x + cdy * pl.y + cdz * pl.z < -3.0 or cdx * pr.x + cdy * pr.y + cdz * pr.z < -3.0: continue
		var y := lerpf(gp.py[i], gp.y[i], alpha) + sin(time * 4.0 + i) * 0.12
		var z := lerpf(gp.pz[i], gp.z[i], alpha)
		var rot := time * 2.5 + i
		var type := gp.type[i]
		if gp.attract[i] and gp.vel[i] > 6:
			var dx := gp.x[i] - gp.px[i]
			var dz := gp.z[i] - gp.pz[i]
			var len := minf(2.4, sqrt(dx * dx + dz * dz) * 4.0 + 0.3)
			var col := 0xffc94a if type == Stores.PU_GOLD else (0x5ff0ff if type == Stores.PU_XP else 0xff4d6d)
			vfx.add.axis(Vfx.SPARK, x - dx * len * 0.3, y, z - dz * len * 0.3, 0.3, len * 1.6, dx, 0, dz, col, 0.7, 1.2)
		if type == Stores.PU_GOLD:
			var bounce := absf(sin(gp.age[i] * 9.0)) * 0.7 * exp(-gp.age[i] * 2.5)
			var gv := gp.value[i]
			var cs := 1.35 if gv >= 25 else (1.15 if gv >= 5 else 0.95)
			var spin := time * 4.0 + i
			var cb := Basis(Vector3.UP, spin) * Basis(Vector3.RIGHT, PI / 2)
			coins.push_basis(cb.scaled_local(Vector3(cs, cs, cs)), x, y + bounce, z, 1.0, 0.78, 0.26)
			if gv >= 25:
				coins.push_basis((Basis(Vector3.UP, spin + 1.3) * Basis(Vector3.RIGHT, PI / 2)).scaled_local(Vector3.ONE * cs * 0.85), x + 0.25, y + bounce - 0.15, z + 0.1, 0.95, 0.72, 0.22)
				coins.push_basis((Basis(Vector3.UP, spin + 2.4) * Basis(Vector3.RIGHT, PI / 2)).scaled_local(Vector3.ONE * cs * 0.85), x - 0.22, y + bounce - 0.12, z - 0.12, 0.95, 0.72, 0.22)
			vfx.gold_glint(x, y + bounce, z, i)
			continue
		if type == Stores.PU_HEART:
			vfx.heart(x, y, z, w.terrain.height(x, z), i)
			continue
		if type == Stores.PU_MAGNET:
			vfx.magnet(x, y, z, w.terrain.height(x, z))
			continue
		if type == Stores.PU_POWER:
			# powerup (modo Megabonk): cristal grande da cor do efeito, girando, com brilho pulsante
			var kind: String = Bonk.POWERS[clampi(int(gp.value[i]), 0, Bonk.POWERS.size() - 1)]
			var pc := Vfx.rgb(Bonk.POWER_COLORS[kind])
			var py := y + 0.5
			gems.push(x, py, z, time * 3.0 + i, 1.5, 2.2, 1.5, pc.r, pc.g, pc.b)
			vfx.xp_gem(x, py, z, 1.8, Bonk.POWER_COLORS[kind], true, i)
			continue
		var col := 0x5ff0ff
		var s := 1.0
		var v := gp.value[i]
		if v >= 25:
			col = 0xff2a55
			s = 1.6
		elif v >= 5:
			col = 0x7dff6a
			s = 1.25
		if v >= 100: s = 2.2
		var c := Vfx.rgb(col)
		gems.push(x, y, z, rot, s * 0.8, s * 1.3, s * 0.8, c.r, c.g, c.b)
		vfx.xp_gem(x, y, z, s, col, v >= 25, i)
	gems.end()
	coins.end()

func _draw_areas(w: World) -> void:
	var a := w.areas
	var weapons := w.player.weapons
	for i in a.s.count:
		if not a.s.alive[i]: continue
		var art := a.art[i]
		if art == 0:
			var slot := a.slot[i]
			if slot >= 0 and slot < weapons.size(): art = C.WEAPON_VFX.get(weapons[slot].def.id, 0)
		vfx.area(a.kind[i], art, i, a.x[i], a.y[i], a.z[i], a.r[i], a.life[i], a.maxLife[i], a.delay[i], a.maxDelay[i], a.color[i])

func _draw_weapons(w: World, px: float, py: float, pz: float) -> void:
	var gy := w.terrain.height(px, pz) + 0.15
	if w.wall_t > 0: vfx.wall(px, py, pz, gy, w.wall_t)
	if w.relic == "cursed_doll": vfx.doll(px, py, pz)
	if w.pep_t > 0: vfx.pep(px, py, pz, gy, w.pep_t)
	for inst in w.player.weapons:
		var st: Dictionary = inst.st
		var evolved: bool = inst.def.get("evolved", false)
		var color: int = inst.def.color
		if inst.def.kind == "orbit":
			var n := maxi(1, int(st.amount))
			var R := Weapons.orbit_radius(st)
			for k in n:
				var a: float = inst.angle + k * TAU / n
				vfx.orbit_blade(px + sin(a) * R, py + 1.0, pz + cos(a) * R, a, st.area, color, evolved)
		elif inst.def.kind == "aura":
			vfx.aura(px, gy, pz, Weapons.aura_radius(st), color, evolved)
		elif inst.def.kind == "laser" and inst.active > 0:
			var n := maxi(1, int(st.amount))
			var len := Weapons.laser_length(st)
			var wid: float = 0.55 * sqrt(st.area) * (0.85 + sin(time * 30.0) * 0.15)
			for k in n: vfx.laser(px, py + 1.1, pz, inst.angle + k * TAU / n, len, wid, color)

func _draw_props(w: World) -> void:
	_sync_chests()
	var t := w.terrain
	for i in chests.size():
		var c: Dictionary = t.chests[i]
		var m: Dictionary = chests[i]
		if c.opened and not m.opened:
			m.opened = true
			m.glow.visible = false
			if c.kind == "mimic": m.group.visible = false
		if m.opened and m.lid_t < 1.0:
			m.lid_t = minf(1.0, m.lid_t + 0.05)
			var k: float = m.lid_t
			m.lid.rotation.x = -1.75 * (1.0 - pow(1.0 - k, 3.0)) - sin(k * PI) * 0.25
		if not c.opened: (m.glow.material_override as StandardMaterial3D).albedo_color.a = 0.12 + sin(time * 3.0 + i) * 0.06
	for i in shrines.size():
		var s: Dictionary = t.shrines[i]
		var m: Dictionary = shrines[i]
		if s.used and not m.used:
			m.used = true
			var cm: StandardMaterial3D = m.crystal.material_override
			cm.emission_enabled = false
			cm.albedo_color = Vfx.rgb(0x424242)
			m.fill.visible = false
		# Lanterna-Farol (modo Megabonk): santuário aceso vira zona de cura, com brilho verde subindo
		if s.used and s.get("heal_zone", false) and randf() < 0.35:
			var ha := randf() * TAU
			var hr: float = randf() * s.r
			vfx.fx.emit(Vfx.GLOW, Vfx.P_ADD, s.x + sin(ha) * hr, t.height(s.x, s.z) + 0.2, s.z + cos(ha) * hr, 0, randf_range(1.0, 2.2), 0, 1.2, 0.35, 0.1, 0xb9f6ca, 0x00c853, 0.9)
		if not s.used:
			m.crystal.rotation.y = time * 1.2
			m.crystal.position.y = 2.6 + sin(time * 2.0 + i) * 0.2
			var prog := w.shrine_progress(i)
			var f := 0.05 + prog * 0.95
			m.fill.scale = Vector3(f, 1, f)
			(m.crystal.material_override as StandardMaterial3D).emission_energy_multiplier = 0.5 + prog * 1.5
	for i in sites.size():
		var s: Dictionary = t.sites[i]
		var m: Dictionary = sites[i]
		if s.used and not m.used:
			m.used = true
			m.anim.visible = m.kind == "altar"
			# o mercador do modo Megabonk some depois da compra
			if m.kind == "merchant": m.group.visible = false
			if m.kind == "campfire":
				for l in m.group.find_children("*", "OmniLight3D", true, false): l.visible = false
			if m.kind == "altar":
				var om: StandardMaterial3D = m.anim.material_override
				om.emission_enabled = false
				om.albedo_color = Vfx.rgb(0x311b1b)
		if s.used: continue
		if m.kind == "merchant":
			(m.anim.material_override as StandardMaterial3D).albedo_color.a = 0.1 + sin(time * 2.0 + i) * 0.04
		elif m.kind == "angel":
			m.anim.rotation.z = time * 0.8
			m.anim.position.y = 3.9 + sin(time * 1.5 + i) * 0.1
		elif m.kind == "cauldron":
			m.anim.position.y = 1.26 + sin(time * 4.0 + i) * 0.02
			if randf() < 0.15: vfx.fx.emit(Vfx.BUBBLES if randf() < 0.3 else Vfx.GLOW, Vfx.P_ADD, s.x + randf_range(-0.8, 0.8), t.height(s.x, s.z) + 1.4, s.z + randf_range(-0.8, 0.8), 0, randf_range(0.6, 1.4), 0, 0.8, 0.3, 0.6, 0xb2ff59, 0x33691e, 0.8)
		elif m.kind == "bell":
			m.anim.rotation.x = sin(time * (6.0 if w.bell_active and w.bell_site == i else 1.2)) * (0.35 if w.bell_active and w.bell_site == i else 0.08)
		elif m.kind == "magnet":
			m.anim.rotation.y = time * 1.6
			m.anim.position.y = 3.3 + sin(time * 2.0 + i) * 0.12
			if randf() < 0.3:
				var a := randf() * TAU
				vfx.fx.emit(Vfx.GLOW, Vfx.P_ADD, s.x + sin(a) * 3.0, t.height(s.x, s.z) + 0.5, s.z + cos(a) * 3.0, -sin(a) * 2.5, 1.6, -cos(a) * 2.5, 1.0, 0.25, 0.1, 0x84ffff, 0x00b8d4, 0.9)
		elif m.kind == "tomb":
			m.anim.position.y = 2.6 + sin(time * 2.0 + i) * 0.15
			if randf() < 0.2: vfx.fx.emit(Vfx.FLAME, Vfx.P_ADD, s.x + randf_range(-0.5, 0.5), t.height(s.x, s.z) + 0.3, s.z - 1.4 + randf_range(-0.4, 0.4), 0, randf_range(1, 2), 0, 0.7, 0.6, 0.1, 0xe1bee7, 0x7c4dff, 0.8, -1, 1)
		elif m.kind == "campfire":
			var f: float = 0.6 + s.charge / 0.6 * 0.4
			m.anim.scale = Vector3(f * (1.0 + sin(time * 17.0 + i) * 0.08), f * (1.0 + sin(time * 11.0 + i) * 0.15), f)
		else:
			m.anim.position.y = 2.1 + sin(time * 2.0 + i) * 0.15
			m.anim.scale = Vector3.ONE * (1.0 + sin(time * 5.0) * 0.1)
	if not portal_view.is_empty():
		var col := 0x69f0ae if w.portal_state == "open" else (0xff1744 if w.portal_state == "boss" else 0xb388ff)
		for key in ["swirl", "beam", "ring"]:
			var pm: StandardMaterial3D = portal_view[key].material_override
			var a := pm.albedo_color.a
			pm.albedo_color = Color(Vfx.rgb(col), a)
		portal_view.swirl.rotation.z = time * (4.0 if w.portal_state == "open" else 1.5)
		portal_view.swirl.scale = Vector3.ONE * (1.0 + sin(time * 3.0) * 0.06)
		(portal_view.beam.material_override as StandardMaterial3D).albedo_color.a = (0.3 if w.portal_state == "open" else 0.14) + sin(time * 2.0) * 0.04
	_sync_altars(w)
	_draw_urns(w)
	for i in lairs.size():
		var l: Dictionary = t.lairs[i]
		var m: Dictionary = lairs[i]
		if l.state != m.state:
			m.state = l.state
			if l.state == 2:
				m.beam.visible = false
				(m.ring.material_override as StandardMaterial3D).albedo_color = Color(Vfx.rgb(0x424242), 0.6)
		var bm: StandardMaterial3D = m.beam.material_override
		if l.state == 0: bm.albedo_color.a = 0.1 + sin(time * 1.5 + i) * 0.04
		elif l.state == 1: bm.albedo_color.a = 0.22 + sin(time * 8.0) * 0.08

## Urnas funerárias (Bonk): um lote instanciado; as quebradas somem.
var _urn_batch: InstBatch = null
var _urn_src = null
var _urns_broken := -1
func _draw_urns(w: World) -> void:
	if _urn_src != w.urns:
		_urn_src = w.urns
		_urns_broken = -1
		if _urn_batch: _urn_batch.node.queue_free()
		_urn_batch = null
		if w.urns.is_empty(): return
		var baked := assets.bake("dg/barrel_large.glb", { "tint": 0x9c7b5a, "height": 0.9 }, self)
		_urn_batch = InstBatch.new(baked.frames[0], w.urns.size(), null, false)
		static_root.add_child(_urn_batch.node)
	if _urn_batch == null or _urns_broken == w.urns_broken: return
	_urns_broken = w.urns_broken
	_urn_batch.begin()
	for u in w.urns:
		if u.broken: continue
		var k: float = 0.8 + u.kind * 0.12
		_urn_batch.push(u.x, w.terrain.height(u.x, u.z), u.z, u.rot, k, k, k)
	_urn_batch.end()

func _sync_altars(w: World) -> void:
	if _altar_src != w.altars:
		for a in altar_views: a.group.queue_free()
		altar_views = []
		for a in w.altars:
			var m := Props.shrine(0xb388ff)
			m.group.position = Vector3(a.x, w.terrain.height(a.x, a.z), a.z)
			static_root.add_child(m.group)
			altar_views.append(m)
		_altar_src = w.altars
	for k in w.altars.size():
		if k >= altar_views.size(): break
		var a: Dictionary = w.altars[k]
		var v: Dictionary = altar_views[k]
		v.group.visible = not a.done
		v.crystal.rotation.y = time * (1.0 + a.charge * 2.0)
		v.crystal.scale = Vector3(1, 1.6, 1) * (1.0 + a.charge * 0.25)

# ---------------------------------------------------------------- efeitos chamados pela simulação

func area_fired(kind: int, art: int, slot: int, x: float, y: float, z: float, r: float, color: int) -> void:
	if art == 0 and world and slot >= 0 and slot < world.player.weapons.size(): art = C.WEAPON_VFX.get(world.player.weapons[slot].def.id, 0)
	vfx.fired(kind, art, x, y + 0.12, z, r, color)

func stats() -> Dictionary:
	return {
		"calls": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME),
		"tris": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME),
		"particles": vfx.active,
	}
