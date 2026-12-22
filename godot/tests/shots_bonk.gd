extends SceneTree
## Capturas das mecânicas do modo Megabonk: Santuário do Ímã, mercador com raridade, powerups no
## chão, HUD com powerups ativos, cartões de bênção de pulo e itens novos no mercador.
## xvfb-run -s "-screen 0 1280x720x24" godot --path . --rendering-driver opengl3 --script res://tests/shots_bonk.gd -- --out=/tmp/bonk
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
	print("captura ", name)

func _site(kind: String) -> Dictionary:
	for s in m.world.terrain.sites:
		if s.kind == kind: return s
	return {}

## Põe o herói ao lado de (x, z), olhando para lá.
func _goto(x: float, z: float, back := 7.0) -> void:
	var p: Player = m.world.player
	p.x = x
	p.z = z - back
	p.px = p.x
	p.pz = p.z
	p.y = m.world.terrain.height(p.x, p.z)
	p.py = p.y
	p.vx = 0
	p.vz = 0
	m.renderer.yaw = PI

func _process(_dt: float) -> bool:
	if not m.assets_ready: return false
	if wait > 0:
		wait -= 1
		return false
	var w: World = m.world
	match step:
		0:
			m.params["god"] = ""
			m.start_run("kael")
			wait = 90
		1:
			w.god_mode = true
			var s := _site("magnet")
			_goto(s.x, s.z)
			m.renderer.dist = 9.0
			wait = 40
		2: _shot("1_santuario_ima"); wait = 1
		3:
			var s := _site("merchant")
			_goto(s.x, s.z, 6.0)
			wait = 40
		4: _shot("2_mercador_raridade_%s" % C.B.RARITY.names[int(_site("merchant").tier)]); wait = 1
		5:
			var p := w.player
			_goto(p.x, p.z - 40.0, 0.0)
			for k in Bonk.POWERS.size():
				Combat.spawn_pickup(w, Stores.PU_POWER, p.x - 6.0 + k * 2.0, p.z + 5.0, k)
			wait = 20
		6: _shot("3_powerups_no_chao"); wait = 1
		7:
			Bonk.collect_power(w, Bonk.POWERS.find("rage"))
			Bonk.collect_power(w, Bonk.POWERS.find("gold"))
			Bonk.collect_power(w, Bonk.POWERS.find("clock"))
			wait = 20
		8: _shot("4_hud_powerups"); wait = 1
		9:
			w.options = Upgrades.roll_shrine_buffs(w.rng, 0.0)
			w.options[0] = { "type": "jumpBuff", "id": "extraJump", "rarity": 2 }
			w.options[2] = { "type": "jumpBuff", "id": "jumpHeight", "rarity": 3 }
			w.state = "shrine"
			wait = 20
		10: _shot("5_bencaos_de_pulo"); w.choose(0); wait = 10
		11:
			var s := _site("merchant")
			var offers := []
			for id in ["grave_key", "grave_beacon", "bat_wings"]:
				var d: Dictionary = C.ITEM_BY_ID[id]
				offers.append({ "type": "item", "id": id, "rarity": int(d.rarity), "price": w.item_price(int(d.rarity)) })
			s.offers = offers
			w.player.gold = 999
			w.open_merchant(w.terrain.sites.find(s))
			wait = 20
		12: _shot("6_itens_novos"); w.close_merchant(); quit(0)
	step += 1
	return false
