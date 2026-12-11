extends SceneTree
## Capturas do movimento na pista (`movetest`): parado, agachado (de frente e de lado), andando agachado, correndo,
## deslizando e no ar com o deslize segurado. O herói anda para a direita da câmera, então aparece
## de perfil. Uso:
## xvfb-run -s "-screen 0 1280x720x24" godot --path . --rendering-driver opengl3 --script res://tests/shots_move.gd -- --out=/tmp/move [--hero=duda]
var m
var step := 0
var wait := 0
var out := "user://shots"
var hero := "kael"

func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="): out = a.substr(6)
		if a.begins_with("--hero="): hero = a.substr(7)
	DirAccess.make_dir_recursive_absolute(out)
	m = load("res://scenes/main.tscn").instantiate()
	root.add_child(m)

func _shot(name: String) -> void:
	var p: Player = m.world.player
	root.get_texture().get_image().save_png(out.path_join("%s_%s.png" % [hero, name]))
	print("captura %s_%s  estado=%s  vel=%.2f×  y=%.2f" % [hero, name, p.move_state(), p.speed2d() / p.stats.get_stat("moveSpeed"), p.y - m.world.terrain.height(p.x, p.z)])

func _key(code: String, on: bool) -> void:
	if on: m.input.down[code] = true
	else: m.input.down.erase(code)

func _process(_dt: float) -> bool:
	if not m.assets_ready: return false
	if m.world and m.world.state != "playing" and m.world.state != "dead": m._choose(0)
	if wait > 0:
		wait -= 1
		return false
	var alt: String = m.input.bind.slide
	var right: String = m.input.bind.right
	match step:
		0:
			m.params["god"] = ""
			m.params["movetest"] = ""
			m.start_run(hero)
			wait = 90
		1:
			for c in m.find_children("*", "CanvasLayer", true, false):
				if c.layer > 0: c.visible = false
			m.renderer.dist = 6.5
			m.renderer.pitch = 0.22
			wait = 30
		2: _shot("1_parado"); _key(alt, true); wait = 40
		3: _shot("2_agachado"); m.renderer.yaw += PI / 2; wait = 3
		4: _shot("2b_agachado_lado"); _key(alt, false); wait = 20
		5: _shot("2c_parado_lado"); _key(alt, true); m.renderer.yaw -= PI / 2; _key(right, true); wait = 40
		6: _shot("3_agachado_andando"); _key(alt, false); wait = 50
		7: _shot("4_correndo"); _key(alt, true); wait = 10
		8: _shot("5_deslize_inicio"); _key(right, false); wait = 35
		9: _shot("6_deslize_fim"); _key(alt, false); _key(right, true); wait = 40
		10: _key(alt, true); m.input.edges["jump"] = true; wait = 22
		11: _shot("7_ar_agachado"); wait = 60
		12: _shot("8_pouso_deslizando"); _key(alt, false); _key(right, false); quit(0)
	step += 1
	return false
