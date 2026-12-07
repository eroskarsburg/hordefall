extends SceneTree
## Capturas de tela das telas principais (precisa de vídeo: xvfb-run no Linux).
## Uso: xvfb-run -s "-screen 0 1280x720x24" godot --path . --rendering-driver opengl3 --script res://tests/shots.gd -- --out=/tmp/shots

var m
var f := 0
var step := 0
var wait := 0
var out := "user://shots"

func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="): out = a.substr(6)
	DirAccess.make_dir_recursive_absolute(out)
	m = load("res://scenes/main.tscn").instantiate()
	root.add_child(m)

func _shot(name: String) -> void:
	var img := root.get_texture().get_image()
	img.save_png(out.path_join(name + ".png"))
	print("captura ", name, "  fps=", Engine.get_frames_per_second())

func _process(_dt: float) -> bool:
	f += 1
	if not m.assets_ready: return false
	if wait > 0:
		wait -= 1
		return false
	match step:
		0: m.nav("menu"); wait = 40
		1: _shot("01_menu"); m.nav("chars"); wait = 60
		2: _shot("02_chars"); m.screens.progress_tab = "bestiary"; m.nav("progress"); wait = 60
		3: _shot("03_bestiary"); m.nav("progress"); m.screens.progress_tab = "shop"; m.nav("progress"); wait = 10
		4: _shot("04_shop"); m.screens.options(m.save.options, "menu", "video"); wait = 10
		5:
			_shot("05_options")
			m.params["god"] = ""
			m.start_run("kael")
			m.skip_to(m.world, 150.0)
			wait = 240
		6:
			if m.world.state != "playing": m._choose(0)
			_shot("06_run")
			m.world.add_xp(m.world.player.xp_next - m.world.player.xp + 0.01)
			wait = 30
		7: _shot("07_levelup"); m._choose(0); m.pause(); wait = 10
		8: _shot("08_pause"); m.screens.map_view(m.world); wait = 10
		9: _shot("09_map"); m.resume(); m.renderer.rotate_cam(2.2, 0.0); wait = 120
		10:
			if m.world.state != "playing": m._choose(0)
			_shot("10_run2"); quit(0)
	step += 1
	return false
