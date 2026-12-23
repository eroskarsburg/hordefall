class_name GameAssets
extends RefCounted
## Carregamento e "assamento" dos modelos (src/render/assets.ts + art.ts).
## - Inimigos: a animação de andar/voar é amostrada em N quadros; cada quadro vira uma malha
##   estática (pose do esqueleto assada) desenhada com MultiMesh, como na versão web.
## - Adereços: pose de repouso, normalizados por altura ou raio.
## - Texturas reduzidas a 128 px e filtradas por "nearest" (visual pixel art da web).

const BASE := "res://assets/game/models/"
const FRAMES := 8
const MODEL_MAX_TEXELS := 128
const WALK := ["Walk", "Walking_A"]
const FLY := ["Fast_Flying", "Flying_Idle", "Bat_Flying"]

## Arte de cada inimigo (src/render/art.ts → ENEMY_ART).
const ENEMY_ART := {
	"ghoul": { "model": "q/zombie_a.glb", "clip": WALK, "height": 1.75, "tint": 0x9aa58a },
	"skeleton": { "model": "kk/Skeleton_Minion.glb", "clip": ["Running_A"], "height": 1.85, "animRate": 1.2 },
	"abomination": { "model": "q/yeti_a.glb", "clip": WALK, "height": 1.9, "tint": 0xc08a84 },
	"bone_archer": { "model": "kk/Skeleton_Rogue.glb", "clip": ["Walking_A"], "height": 1.9 },
	"bloated": { "model": "q/blob.glb", "clip": WALK, "height": 1.5, "tint": 0xb8c070 },
	"wraith": { "model": "q/ghost.glb", "clip": FLY, "height": 1.9, "center": true, "tint": 0xb8d8ff },
	"shade": { "model": "q/ghost_skull.glb", "clip": FLY, "height": 2.0, "center": true, "tint": 0x6a5070 },
	"rat": { "model": "q/rat.glb", "clip": ["Rat_Run"], "height": 0.75, "animRate": 1.4 },
	"bat": { "model": "q/bat.glb", "clip": FLY, "height": 1.1, "center": true, "tint": 0x9a7a8a },
	"werewolf": { "model": "q/wolf_a.glb", "clip": ["Gallop"], "height": 1.5, "tint": 0x6a5a50 },
	"eye": { "model": "q/alien.glb", "clip": WALK, "height": 1.7, "tint": 0xd090b0 },
	"crawler": { "model": "q/spiky_blob.glb", "clip": WALK, "height": 1.4, "tint": 0xd08aa0 },
	"larva": { "model": "q/enemy_small.glb", "clip": FLY, "height": 1.0, "tint": 0xe8dcc0 },
	"spider": { "model": "q/spider.glb", "clip": ["Spider_Walk"], "height": 0.9, "tint": 0x8a8a90 },
	"cultist": { "model": "kk/Skeleton_Mage.glb", "clip": ["Walking_A"], "height": 1.9, "tint": 0xd07080 },
	"mimic": { "model": "q/mimic.glb", "height": 1.6 },
	"imp": { "model": "q/demon_a.glb", "clip": WALK, "height": 1.3 },
	"hellhound": { "model": "q/wolf_a.glb", "clip": ["Gallop"], "height": 1.4, "tint": 0xa04030 },
	"gravedigger": { "model": "kk/Skeleton_Warrior.glb", "clip": ["Walking_A"], "height": 1.9, "tint": 0xd09090 },
	"butcher": { "model": "q/orc.glb", "clip": WALK, "height": 1.9, "tint": 0xe0a8a0 },
	"bride": { "model": "q/witch.glb", "clip": WALK, "height": 1.9, "tint": 0xf0f0ff },
	"witch": { "model": "q/witch.glb", "clip": WALK, "height": 1.9, "tint": 0xa0d090 },
	"reaper": { "model": "kk/Skeleton_Mage.glb", "clip": ["Walking_A"], "height": 1.9, "tint": 0x504858 },
	"crowned_reaper": { "model": "kk/Skeleton_Mage.glb", "clip": ["Walking_A"], "height": 1.9, "tint": 0x8a70c0 },
	"devourer": { "model": "q/dragon_evolved.glb", "clip": FLY, "height": 1.6, "tint": 0x8060a0, "animRate": 0.6 },
	"husk": { "model": "q/zombie_a.glb", "clip": WALK, "height": 1.8, "tint": 0x6a4a3a },
	"ash_spider": { "model": "q/spider.glb", "clip": ["Spider_Walk"], "height": 0.95, "tint": 0xd06040 },
	"ember_wraith": { "model": "q/ghost.glb", "clip": FLY, "height": 1.9, "center": true, "tint": 0xffa060 },
	"gargoyle": { "model": "q/bat.glb", "clip": FLY, "height": 1.2, "center": true, "tint": 0x8a8480 },
	"magma_hound": { "model": "q/wolf_a.glb", "clip": ["Gallop"], "height": 1.45, "tint": 0xff7040 },
	"cinder_eye": { "model": "q/alien.glb", "clip": WALK, "height": 1.8, "tint": 0xffa050 },
	"bone_golem": { "model": "q/yeti_a.glb", "clip": WALK, "height": 1.9, "tint": 0xf0e0c0 },
	"flayed": { "model": "q/orc.glb", "clip": WALK, "height": 1.85, "tint": 0xff7a6a },
	"horned_demon": { "model": "q/demon_a.glb", "clip": WALK, "height": 1.5, "tint": 0xc04030 },
	"pyre_priest": { "model": "kk/Skeleton_Mage.glb", "clip": ["Walking_A"], "height": 1.9, "tint": 0xff9a50 },
	"ash_knight": { "model": "kk/Skeleton_Warrior.glb", "clip": ["Walking_A"], "height": 1.9, "tint": 0x806050 },
	"flayed_lord": { "model": "q/orc.glb", "clip": WALK, "height": 1.9, "tint": 0xff5040 },
	"cinder_witch": { "model": "q/witch.glb", "clip": WALK, "height": 1.9, "tint": 0xff8a50 },
	"ash_mother": { "model": "q/witch.glb", "clip": WALK, "height": 1.9, "tint": 0xd04020, "animRate": 0.7 },
}

## Variações de obstáculo por tipo (OB_* do terreno).
const OBSTACLE_ART := [
	[{ "model": "q/rock.glb", "fit": "radius", "k": 1.15, "tint": 0x8a8a90 }, { "model": "dg/rubble_large.glb", "fit": "radius", "k": 1.1, "tint": 0x9a9aa0 }],
	[{ "model": "hw/tree_dead_large.gltf", "fit": "height" }, { "model": "hw/tree_dead_medium.gltf", "fit": "height" }, { "model": "hw/tree_dead_large_decorated.gltf", "fit": "height" }, { "model": "hw/tree_dead_small.gltf", "fit": "height" }],
	[{ "model": "hw/pillar.gltf", "fit": "height" }, { "model": "dg/pillar_decorated.glb", "fit": "height", "tint": 0xb0b0b8 }],
	[{ "model": "hw/gravestone.gltf", "fit": "height" }, { "model": "hw/grave_A.gltf", "fit": "height" }, { "model": "hw/grave_B.gltf", "fit": "height" }, { "model": "hw/gravemarker_A.gltf", "fit": "height" }, { "model": "hw/gravemarker_B.gltf", "fit": "height" }, { "model": "hw/grave_A_destroyed.gltf", "fit": "height" }],
	[{ "model": "hw/crypt.gltf", "fit": "radius", "k": 1.05 }],
	[{ "model": "hw/shrine_candles.gltf", "fit": "height" }, { "model": "hw/arch.gltf", "fit": "height" }, { "model": "hw/shrine.gltf", "fit": "height" }],
	[{ "model": "hw/post_skull.gltf", "fit": "height" }, { "model": "hw/coffin_decorated.gltf", "fit": "radius", "k": 1.2 }, { "model": "hw/ribcage.gltf", "fit": "radius", "k": 1.2 }],
]

## Decoração sem colisão.
const DECOR_ART := {
	"pumpkins": ["hw/pumpkin_orange_jackolantern.gltf", "hw/pumpkin_yellow_jackolantern.gltf", "hw/pumpkin_orange.gltf"],
	"bones": ["hw/bone_A.gltf", "hw/bone_B.gltf", "hw/skull.gltf", "hw/ribcage.gltf"],
	"candles": ["hw/candle_triple.gltf", "hw/skull_candle.gltf"],
	"lanterns": ["hw/lantern_standing.gltf", "hw/post_lantern.gltf"],
	"fences": ["hw/fence.gltf", "hw/fence_broken.gltf", "hw/fence_pillar.gltf"],
	"ruins": ["dg/barrel_large.glb", "dg/sword_shield_broken.glb", "dg/banner_patternA_red.glb", "hw/bench_decorated.gltf", "hw/coffin.gltf"],
}

## Heróis (src/render/assets.ts → HERO_LOOKS).
const HERO_LOOKS := {
	"kael": { "model": "adult/kael.glb", "show": ["2H_Staff"], "height": 2.85 },
	"mira": { "model": "adult/mira.glb", "show": ["1H_Wand", "Spellbook_open"], "height": 2.52 },
	"brann": { "model": "adult/brann.glb", "show": ["1H_Axe", "Barbarian_Round_Shield"], "height": 2.6 },
	"lys": { "model": "adult/lys.glb", "show": ["Knife", "Knife_Offhand"], "height": 2.48 },
	"ezra": { "model": "adult/ezra.glb", "show": ["2H_Sword"], "height": 2.52 },
	"duda": { "model": "adult/duda.glb", "show": ["Knife", "Throwable"], "height": 2.45 },
	"morgana": { "model": "adult/morgana.glb", "show": ["Knife"], "height": 2.6 },
	# Lote 1: clipes próprios (ClipHeroView), textura pintada (sem reduzir nem somar ruído).
	# `stride` = velocidade (m/s do modelo) em que a corrida não escorrega; `hit`/`cast` = segundo do
	# impacto no golpe básico e na especial; `full` = o golpe usa o corpo todo (chute).
	"renato": { "model": "lote1/renato.glb", "show": [], "clips": true, "scale": 1.6, "stride": 3.3, "hit": 0.2, "cast": 0.4, "full": true },
	"capivarao": { "model": "lote1/capivarao.glb", "show": [], "clips": true, "scale": 1.7, "stride": 1.27, "hit": 0.2, "cast": 0.533 },
	"pombo": { "model": "lote1/pombo.glb", "show": [], "clips": true, "scale": 1.6, "stride": 2.4, "hit": 0.267, "cast": 0.667 },
	"mumia": { "model": "lote1/mumia.glb", "show": [], "clips": true, "scale": 1.6, "stride": 1.62, "hit": 0.267, "cast": 0.667 },
}
## Peças opcionais dos modelos KayKit (o que não estiver em `show` some).
const OPTIONAL_PARTS := ["Spellbook", "Spellbook_open", "1H_Wand", "2H_Staff", "Knife_Offhand", "1H_Crossbow", "2H_Crossbow", "Knife", "Throwable",
	"1H_Sword_Offhand", "Badge_Shield", "Rectangle_Shield", "Round_Shield", "Spike_Shield", "1H_Sword", "2H_Sword",
	"1H_Axe_Offhand", "Barbarian_Round_Shield", "1H_Axe", "2H_Axe", "Mug"]

## Modelo assado: { frames: Array[ArrayMesh], height, radius, cycle }
var _baked := {}
var _scenes := {}
var _tex_cache := {}

func scene(path: String) -> PackedScene:
	if not _scenes.has(path): _scenes[path] = load(BASE + path)
	return _scenes[path]

static func _rgb(hex: int) -> Color:
	return Color8((hex >> 16) & 255, (hex >> 8) & 255, hex & 255)

## Reduz a textura (visual pixel art) e a amostra sem filtro.
func _pixel_texture(t: Texture2D) -> Texture2D:
	if t == null: return null
	if _tex_cache.has(t): return _tex_cache[t]
	var out: Texture2D = t
	var img := t.get_image()
	if img:
		if img.is_compressed(): img.decompress()
		var s := maxi(img.get_width(), img.get_height())
		if s > MODEL_MAX_TEXELS:
			var k := float(MODEL_MAX_TEXELS) / s
			img.resize(maxi(1, int(img.get_width() * k)), maxi(1, int(img.get_height() * k)), Image.INTERPOLATE_BILINEAR)
		out = ImageTexture.create_from_image(img)
	_tex_cache[t] = out
	return out

## Material dos heróis do lote 1: a textura já é pintada em pixels, então entra inteira (sem reduzir)
## e sem o ruído do Toon; o mapa de emissão (olhos da múmia) continua aceso.
func painted_material(src: Material) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	if src is BaseMaterial3D:
		m.albedo_color = src.albedo_color
		m.albedo_texture = src.albedo_texture
		m.cull_mode = src.cull_mode
		if src.emission_enabled and src.emission_texture:
			m.emission_enabled = true
			m.emission = Color.WHITE
			m.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY
			m.emission_texture = src.emission_texture
			m.set_meta("keep_emission", true)
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_NEAREST_WITH_MIPMAPS
	m.roughness = 1.0
	m.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
	m.set_meta("no_pixel", true)
	return m

## Material do jogo a partir do material do modelo: cor × tinta, textura pixelada, cor por instância.
func game_material(src: Material, tint: Color, unshaded: bool = false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	var base := Color.WHITE
	var tex: Texture2D = null
	if src is BaseMaterial3D:
		base = src.albedo_color
		tex = src.albedo_texture
		m.transparency = src.transparency
		if src.emission_enabled and src.emission.get_luminance() > 0.05: unshaded = true
	m.albedo_color = base * tint
	if tex: m.albedo_texture = _pixel_texture(tex)
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_NEAREST_WITH_MIPMAPS
	m.vertex_color_use_as_albedo = true
	m.roughness = 1.0
	m.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
	m.rim_enabled = true
	m.rim = 0.35
	m.rim_tint = 0.4
	if unshaded: m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return m

static func _find_anim(ap: AnimationPlayer, names: Array) -> String:
	if ap == null: return ""
	for a in ap.get_animation_list():
		var short: String = a.get_slice("|", a.get_slice_count("|") - 1)
		if short in names: return a
	return ""

static func _has_bones(m: Mesh) -> bool:
	for s in m.get_surface_count():
		if m.surface_get_format(s) & Mesh.ARRAY_FORMAT_BONES: return true
	return false

## Malha com dados de osso sem esqueleto válido: descarta ossos/pesos (pose de repouso).
static func _strip_bones(m: Mesh) -> ArrayMesh:
	var out := ArrayMesh.new()
	for s in m.get_surface_count():
		var arr := m.surface_get_arrays(s)
		arr[Mesh.ARRAY_BONES] = null
		arr[Mesh.ARRAY_WEIGHTS] = null
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		out.surface_set_material(s, m.surface_get_material(s))
	return out

## Visível dentro do próprio modelo (ignora a visibilidade do nó hospedeiro).
static func _visible_in_tree(n: Node, top: Node) -> bool:
	while n:
		if n is Node3D and not n.visible: return false
		if n == top: break
		n = n.get_parent()
	return true

## Assa um modelo: opts { clip?: Array, frames?, height?, scale?, center?, tint?, yaw?, radius? }.
## Precisa de um nó na árvore para posar o esqueleto (`host`).
func bake(path: String, opts: Dictionary, host: Node) -> Dictionary:
	var key := path + JSON.stringify(opts)
	if _baked.has(key): return _baked[key]
	var root: Node3D = scene(path).instantiate()
	host.add_child(root)
	var ap: AnimationPlayer = null
	var aps := root.find_children("*", "AnimationPlayer", true, false)
	if aps.size(): ap = aps[0]
	var clip := _find_anim(ap, opts.get("clip", []))
	var nframes: int = opts.get("frames", FRAMES) if clip != "" else 1
	var cycle := 1.0
	var tint := _rgb(opts.tint) if opts.has("tint") else Color.WHITE
	var meshes := root.find_children("*", "MeshInstance3D", true, false)
	var frames: Array[ArrayMesh] = []
	var mats := {}
	var inv_root := root.global_transform.affine_inverse()
	if clip != "":
		ap.play(clip)
		cycle = ap.get_animation(clip).length
	for f in nframes:
		if clip != "":
			ap.seek(cycle * f / nframes, true)
			for sk in root.find_children("*", "Skeleton3D", true, false): (sk as Skeleton3D).force_update_all_bone_transforms()
		var surfaces := {}
		for mi: MeshInstance3D in meshes:
			if mi.mesh == null or not _visible_in_tree(mi, root): continue
			var m: Mesh = mi.mesh
			if _has_bones(m):
				var sr := mi.get_skin_reference()
				var b: ArrayMesh = null
				if sr != null and sr.get_skeleton().is_valid() and mi.get_node_or_null(mi.skeleton) is Skeleton3D:
					b = mi.bake_mesh_from_current_skeleton_pose()
				m = b if b else _strip_bones(m)
			var xf := inv_root * mi.global_transform
			for s in m.get_surface_count():
				var src_mat: Material = mi.get_active_material(s)
				if src_mat == null: src_mat = m.surface_get_material(s)
				if not mats.has(src_mat): mats[src_mat] = game_material(src_mat, tint)
				var st: SurfaceTool = surfaces.get(src_mat)
				if st == null:
					st = SurfaceTool.new()
					st.begin(Mesh.PRIMITIVE_TRIANGLES)
					surfaces[src_mat] = st
				st.append_from(m, s, xf)
		var am := ArrayMesh.new()
		for src_mat in surfaces:
			var st: SurfaceTool = surfaces[src_mat]
			st.set_material(mats[src_mat])
			st.commit(am)
		frames.append(am)
	host.remove_child(root)
	root.free()
	# normalização: altura (ou escala), pés no chão (ou centro), yaw
	var aabb := frames[0].get_aabb()
	var raw_h: float = maxf(1e-3, aabb.size.y)
	var s: float = opts.get("scale", 1.0)
	if opts.has("height"): s = opts.height / raw_h
	var yoff := -(aabb.position.y + aabb.size.y * 0.5) if opts.get("center", false) else -aabb.position.y
	var basis := Basis(Vector3.UP, opts.get("yaw", 0.0)).scaled(Vector3(s, s, s))
	var xf2 := Transform3D(basis, basis * Vector3(-(aabb.position.x + aabb.size.x * 0.5), yoff, -(aabb.position.z + aabb.size.z * 0.5)))
	var out_frames: Array[ArrayMesh] = []
	for fm in frames:
		var am := ArrayMesh.new()
		for si in fm.get_surface_count():
			var st := SurfaceTool.new()
			st.append_from(fm, si, xf2)
			st.set_material(fm.surface_get_material(si))
			st.commit(am)
		out_frames.append(am)
	var a2 := out_frames[0].get_aabb()
	var res := { "frames": out_frames, "height": a2.size.y, "radius": maxf(a2.size.x, a2.size.z) * 0.5, "cycle": cycle }
	_baked[key] = res
	return res

## Herói: instância do GLB com as peças certas visíveis, normalizada pela altura.
func make_hero(char_id: String) -> Node3D:
	var look: Dictionary = HERO_LOOKS.get(char_id, HERO_LOOKS.kael)
	var root: Node3D = scene(look.model).instantiate()
	for n in root.find_children("*", "", true, false):
		if n.name in OPTIONAL_PARTS and not (n.name in look.show) and n is Node3D: n.visible = false
	for mi: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
		for s in mi.get_surface_override_material_count():
			var src := mi.get_active_material(s)
			var m := painted_material(src) if look.get("clips", false) else game_material(src, Color.WHITE)
			m.vertex_color_use_as_albedo = false
			mi.set_surface_override_material(s, m)
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	var holder := Node3D.new()
	holder.add_child(root)
	if look.get("clips", false):
		# escala fixa (metros do modelo → unidades do jogo): a placa e o pão não entram na altura
		root.scale = Vector3.ONE * float(look.scale)
		root.set_meta("k", look.scale)
		holder.set_meta("look", look)
		return holder
	# altura: AABB do conjunto na pose de repouso
	var aabb := AABB()
	var first := true
	for mi: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
		if not mi.visible or mi.mesh == null: continue
		var b: AABB = mi.transform * mi.mesh.get_aabb()
		aabb = b if first else aabb.merge(b)
		first = false
	var h: float = maxf(0.1, aabb.size.y)
	var k: float = look.height / h
	root.scale = Vector3(k, k, k)
	root.set_meta("k", k)
	root.position.y = -aabb.position.y * k
	holder.set_meta("look", look)
	return holder
