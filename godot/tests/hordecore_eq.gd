extends SceneTree
## O núcleo em C++ (HordeMove) precisa dar exatamente o mesmo resultado da versão GDScript.
## Roda duas runs lado a lado (uma com C++, outra sem) e compara posições a cada 300 ticks.
func _init() -> void:
	C.ensure()
	if not HordeCore.available():
		print("HordeMove indisponível nesta plataforma: nada a comparar")
		quit(0)
		return
	var wp = load("res://tests/world_parity.gd").new()
	var bad := 0
	for seed in [3, 17]:
		var a := World.new({ "seed": seed, "character": C.CHARACTER_BY_ID.kael })
		var b := World.new({ "seed": seed, "character": C.CHARACTER_BY_ID.kael })
		a.god_mode = true
		b.god_mode = true
		a.spawner.stress_target = 400
		b.spawner.stress_target = 400
		var ca := 0
		var cb := 0
		var ta := 0
		var tb := 0
		for n in 6000:
			if a.state != "playing" and a.state != "dead":
				wp.script_choose(a, ca)
				ca += 1
			if b.state != "playing" and b.state != "dead":
				wp.script_choose(b, cb)
				cb += 1
			HordeCore.disabled = false
			var t0 := Time.get_ticks_usec()
			a.step(wp.script_input(n))
			ta += Time.get_ticks_usec() - t0
			HordeCore.disabled = true
			t0 = Time.get_ticks_usec()
			b.step(wp.script_input(n))
			tb += Time.get_ticks_usec() - t0
			if n % 300 == 299:
				var same := a.enemies.x == b.enemies.x and a.enemies.z == b.enemies.z and a.enemies.y == b.enemies.y and a.player.kills == b.player.kills and a.rng.state == b.rng.state
				if not same:
					print("DIVERGIU seed %d tick %d" % [seed, n])
					bad += 1
					break
		print("seed %d: C++ %.2f ms/tick · GDScript %.2f ms/tick · vivos %d" % [seed, ta / 6000.0 / 1000.0, tb / 6000.0 / 1000.0, a.enemies.s.alive_count])
	# relevo: os dois caminhos dão o mesmo mapa nos três atos
	for stg in [1, 2, 3]:
		HordeCore.disabled = false
		var t0 := Time.get_ticks_usec()
		var ta := Terrain.new(Rng.new(stg * 11), stg)
		var ua := Time.get_ticks_usec() - t0
		HordeCore.disabled = true
		t0 = Time.get_ticks_usec()
		var tb := Terrain.new(Rng.new(stg * 11), stg)
		var ub := Time.get_ticks_usec() - t0
		var same := ta.heights == tb.heights and ta.obstacles.size() == tb.obstacles.size()
		if not same: bad += 1
		print("relevo ato %d: %s · C++ %d ms · GDScript %d ms" % [stg, "igual" if same else "DIVERGIU", ua / 1000, ub / 1000])
	HordeCore.disabled = false
	quit(1 if bad else 0)
