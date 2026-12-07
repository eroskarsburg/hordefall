extends SceneTree
## Teste de fumaça da apresentação (headless): carrega o jogo, passa por todas as telas, joga uma
## run com god mode e acelera o tempo, abre modais, pausa, mapa, troca de ato, arena e resultado.
## Uso: godot --headless --path . --script res://tests/smoke.gd

var m
var f := 0
var step := 0
var t0 := 0

func _init() -> void:
	var sc: PackedScene = load("res://scenes/main.tscn")
	m = sc.instantiate()
	root.add_child(m)
	t0 = Time.get_ticks_msec()

func _log(s: String) -> void:
	print("[smoke %5.1fs] %s" % [(Time.get_ticks_msec() - t0) / 1000.0, s])

func _process(_dt: float) -> bool:
	f += 1
	if not m.assets_ready:
		if f > 3000:
			_log("FALHA: modelos não carregaram")
			quit(1)
		return false
	match step:
		0:
			_log("modelos prontos em %d quadros; tela: %s" % [f, m.screens.screen])
			for v in ["chars", "gallery", "progress", "options", "credits", "quitgame", "menu"]:
				m.nav(v)
			m.screens.progress_tab = "ach"; m.nav("progress")
			m.screens.progress_tab = "bestiary"; m.nav("progress")
			for tab in ["video", "audio", "controls", "gameplay", "access"]: m.screens.options(m.save.options, "menu", tab)
			m.set_option("colorblind", "deuteranopia")
			m.set_option("colorblind", "off")
			_log("telas do menu ok")
			m.params["god"] = ""
			m.start_run("kael")
			m.skip_to(m.world, 18.0)
			step = 1
		1:
			if f % 60 == 0: _log("run t=%.1fs estado=%s inimigos=%d nv=%d" % [m.world.time, m.world.state, m.world.enemies.s.alive_count, m.world.player.level])
			var w = m.world
			if w.state in ["levelup", "shrine", "merchant"]:
				m._choose(0)
			if w.time > 20.0:
				m.pause()
				m.screens.map_view(w)
				m.resume()
				m.pause()
				m.nav("pause-options")
				m.resume()
				_log("pausa/mapa ok")
				for a in m._dev_actions(): a[1].call(w)
				_log("ações do dev ok")
				# mecânicas no estilo Megabonk: urnas e locais novos
				var kinds := {}
				for i in w.terrain.sites.size():
					var st: Dictionary = w.terrain.sites[i]
					if st.kind in ["angel", "cauldron", "bell", "tomb"] and not kinds.has(st.kind):
						kinds[st.kind] = true
						w.player.gold = 5000
						Items.add_item(w, "sharp_bone")
						Bonk.interact(w, i)
						if w.state == "merchant":
							m.refresh_modal(w)
							m._choose(0)
							if w.state == "merchant": w.close_merchant()
				var u: Dictionary = w.urns[0]
				w.player.x = u.x; w.player.z = u.z
				w.step(Player.InputFrame.new())
				_log("bonk: urnas %d (quebradas %d), locais %s, dificuldade %.2f, sino %s" % [w.urns.size(), w.urns_broken, kinds.keys(), w.difficulty, w.bell_active])
				step = 2
		2:
			var w = m.world
			if w.state in ["levelup", "shrine", "merchant"]:
				w.player.gold = 999
				m.refresh_modal(w)
				m._choose(0)
			if f % 40 == 0:
				_log("t=%.1fs ato %d estado=%s inimigos=%d" % [w.time, w.stage, w.state, w.enemies.s.alive_count])
				if w.has_next_stage():
					w.portal_state = "open"
					w.advance_stage()
				elif not w.arena:
					w.enter_arena()
					_log("arena")
				else:
					step = 3
		3:
			m.end_run()
			_log("resultado: tela=%s" % m.screens.screen)
			step = 4
		4:
			if f % 30 == 0:
				_log("FIM ok")
				quit(0)
	return false
