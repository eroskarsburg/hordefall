extends SceneTree
## Capturas dos efeitos das armas (todas no máximo). Uso: xvfb-run godot --path . --rendering-driver opengl3 --script res://tests/shots_vfx.gd -- --out=/tmp/vfx
var m
var f := 0
var step := 0
var wait := 0
var out := "user://shots"
var sets := [["arcane_bolt", "ricochet_disc", "orbit_blades", "sun_halo", "chain_spark", "acid_pool"], ["ember_breath", "blast_seed", "shard_rain", "prism_beam", "reaper_moon", "soul_swamp"]]
func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="): out = a.substr(6)
	DirAccess.make_dir_recursive_absolute(out)
	m = load("res://scenes/main.tscn").instantiate()
	root.add_child(m)
func _shot(name: String) -> void:
	root.get_texture().get_image().save_png(out.path_join(name + ".png"))
	print("captura ", name)
func _process(_dt: float) -> bool:
	f += 1
	if not m.assets_ready: return false
	if m.world and m.world.state != "playing": m._choose(0)
	if wait > 0:
		wait -= 1
		return false
	if step < sets.size() * 2:
		var k := step / 2
		if step % 2 == 0:
			m.params["god"] = ""
			m.params["weapons"] = ",".join(sets[k])
			m.start_run("duda" if k == 0 else "mira")
			m.skip_to(m.world, 200.0)
			wait = 200
		else:
			_shot("vfx_%d" % k)
		step += 1
		return false
	quit(0)
	return false
