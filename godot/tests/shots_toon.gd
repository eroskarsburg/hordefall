extends SceneTree
## Capturas do visual cartunesco: menu e uma cena de jogo em cada ato, sem interface.
## Uso: xvfb-run -s "-screen 0 1280x720x24" godot --path . --rendering-driver opengl3 --script res://tests/shots_toon.gd -- --out=/tmp/toon
var m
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
	root.get_texture().get_image().save_png(out.path_join(name + ".png"))
	print("captura ", name, "  fps=", Engine.get_frames_per_second())

func _hide_ui(on: bool) -> void:
	for c in m.find_children("*", "CanvasLayer", true, false):
		if c.layer > 0: c.visible = not on

func _process(_dt: float) -> bool:
	if not m.assets_ready: return false
	if m.world and m.world.state != "playing" and m.world.state != "dead": m._choose(0)
	if wait > 0:
		wait -= 1
		return false
	match step:
		0: m.nav("menu"); wait = 60
		1:
			_shot("toon_menu")
			m.params["god"] = ""
			m.params["weapons"] = "arcane_bolt,sun_halo,ember_breath,chain_spark"
			m.start_run("kael")
			m.skip_to(m.world, 180.0)
			wait = 200
		2: _hide_ui(true); wait = 2
		3:
			_shot("toon_act1"); _hide_ui(false); m.world.ability_cd = 0; wait = 4
		4:
			_hide_ui(true)
			m.world.portal_state = "open"
			m.world.advance_stage()
			m.skip_to(m.world, 150.0)
			wait = 200
		5: _shot("toon_act2"); wait = 2
		6:
			m.world.portal_state = "open"
			m.world.advance_stage()
			m.skip_to(m.world, 150.0)
			wait = 200
		7: _shot("toon_act3"); quit(0)
	step += 1
	return false
