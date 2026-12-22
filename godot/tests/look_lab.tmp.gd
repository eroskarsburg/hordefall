extends SceneTree
## temporário: herói, inimigos e adereços de perto, com o toon do jogo (pixel ligado/desligado)
var f := 0
func _init() -> void:
	var on := OS.get_cmdline_user_args().has("--pixel")
	Toon.pixel = on
	Toon.install(self)
	var env := WorldEnvironment.new(); env.environment = Environment.new(); env.environment.background_mode = Environment.BG_COLOR
	env.environment.background_color = Color(0.55, 0.62, 0.7); env.environment.ambient_light_color = Color(0.75, 0.75, 0.8); env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	root.add_child(env)
	var sun := DirectionalLight3D.new(); sun.rotation = Vector3(-0.9, 0.7, 0); root.add_child(sun)
	var cam := Camera3D.new(); cam.fov = 35; root.add_child(cam); cam.look_at_from_position(Vector3(-1.6, 1.3, 3.6), Vector3(-1.6, 0.9, 0))
	var paths := ["res://assets/game/models/adult/kael.glb", "res://assets/game/models/q/%s" % OS.get_cmdline_user_args()[1], "res://assets/game/models/kk/%s" % OS.get_cmdline_user_args()[2], "res://assets/game/models/adult/duda.glb"]
	for i in paths.size():
		var scn: PackedScene = load(paths[i])
		if scn == null: continue
		var mdl: Node3D = scn.instantiate()
		root.add_child(mdl)
		var ab := AABB()
		for mi in mdl.find_children("*", "MeshInstance3D", true, false): ab = ab.merge(mi.get_aabb()) if ab.size != Vector3.ZERO else mi.get_aabb()
		var k := 1.7 / maxf(0.01, ab.size.y)
		mdl.scale = Vector3.ONE * k
		mdl.position = Vector3(-2.4 + i * 1.6, 0, 0)
		mdl.rotation.y = 0.5
func _process(_d: float) -> bool:
	f += 1
	if f == 10:
		root.get_texture().get_image().save_png("/tmp/look_%s.png" % ("on" if Toon.pixel else "off"))
		quit()
	return false
