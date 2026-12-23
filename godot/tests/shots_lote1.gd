extends SceneTree
## Heróis do lote 1 (Capivarão, Pombo, Renato, Múmia): sequências de quadros do jogo de verdade
## (parado, corrida, pulo, deslize, golpe parado e correndo, especial, dano, bloqueio, morte, vitória).
## xvfb-run -s "-screen 0 640x360x24" godot --path . --rendering-driver opengl3 --fixed-fps 30 --resolution 640x360 \
##   --script res://tests/shots_lote1.gd -- --out=/tmp/lote1 --hero=capivarao [--only=golpe] [--full]
var m
var out := "/tmp/lote1"
var hero := "capivarao"
var only := ""
var full := false
var step := -1
var f := 0
var wait := 0
var cur := {}
var plan: Array

func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="): out = a.substr(6)
		if a.begins_with("--hero="): hero = a.substr(7)
		if a.begins_with("--only="): only = a.substr(7)
		if a == "--full": full = true
	DirAccess.make_dir_recursive_absolute(out)
	seed(1)
	m = load("res://scenes/main.tscn").instantiate()
	root.add_child(m)
	# n quadros a cada `every`; `side` = câmera de lado
	plan = [
		{ "id": "parado", "n": 8, "every": 6 },
		{ "id": "corrida", "n": 10, "every": 2, "run": true, "side": true, "pre": 40 },
		{ "id": "pulo", "n": 12, "every": 3, "run": true, "side": true, "pre": 30, "jump": true },
		{ "id": "deslize", "n": 12, "every": 3, "run": true, "side": true, "pre": 40, "slide": 24 },
		{ "id": "agachado", "n": 6, "every": 5, "side": true, "slide": 99, "pre": 10 },
		{ "id": "golpe", "n": 14, "every": 2, "enemies": 5, "pre": 20 },
		{ "id": "golpe_correndo", "n": 14, "every": 2, "enemies": 6, "run": true, "side": true, "pre": 30 },
		{ "id": "especial", "n": 14, "every": 2, "enemies": 14, "ability": true, "pre": 2, "far": true },
		{ "id": "especial_correndo", "n": 14, "every": 2, "enemies": 8, "ability": true, "run": true, "pre": 20, "side": true, "far": true },
		{ "id": "dano", "n": 8, "every": 2, "hurt": true, "pre": 5 },
		{ "id": "dano2", "n": 8, "every": 2, "hurt": true, "pre": 5 },
		{ "id": "vitoria", "n": 8, "every": 6, "state": "victory", "front": true },
		{ "id": "morte", "n": 13, "every": 4, "state": "dead", "front": true },
	]
	if only != "": plan = plan.filter(func(q): return q.id in only.split(","))

func _key(code: String, on: bool) -> void:
	if on: m.input.down[code] = true
	else: m.input.down.erase(code)

func _begin(q: Dictionary) -> void:
	var w: World = m.world
	var p := w.player
	w.god_mode = true
	w.state = "playing"
	m.shown_state = "playing"
	for i in w.enemies.s.count:
		if w.enemies.s.alive[i]: w.enemies.s.release(i)
	for i in w.pickups.s.count:
		if w.pickups.s.alive[i]: w.pickups.s.release(i)
	w.spawner.stress_target = 0
	w.time = 1.0
	p.vx = 0; p.vz = 0
	w.ability_cd = 0.0
	m.renderer.yaw = PI * 0.5 if q.get("side", false) else 0.0
	m.renderer.pitch = 0.42 if q.get("far", false) else 0.25
	m.renderer.dist = 13.0 if q.get("far", false) else 7.0
	for c in ["up", "down", "left", "right", "slide"]: _key(m.input.bind[c], false)
	# de lado: anda para a direita da câmera
	if q.get("run", false): _key(m.input.bind.right if q.get("side", false) else m.input.bind.down, true)
	if int(q.get("slide", 0)) == 99: _key(m.input.bind.slide, true)
	cur = { "q": q, "t": 0, "shot": 0 }

func _process(_dt: float) -> bool:
	if not m.assets_ready: return false
	if step == -1:
		m.params["god"] = ""
		m.fixed_dt = 1.0 / 30.0
		m.save.options.autoRes = false
		m.start_run(hero)
		for c in m.find_children("*", "CanvasLayer", true, false):
			if c.layer > 0: c.visible = false
		step = 0
		wait = 20
		return false
	if m.world == null: return false
	var w: World = m.world
	if w.state in ["levelup", "shrine", "merchant"]: m._choose(0)
	if wait > 0:
		wait -= 1
		return false
	if cur.is_empty():
		if step >= plan.size():
			quit(0)
			return false
		_begin(plan[step])
		return false
	var q: Dictionary = cur.q
	var pre: int = q.get("pre", 0)
	var t: int = cur.t
	w.time = 1.0 + t / 30.0  # segura o diretor de ondas
	if t == maxi(0, pre - 6) and q.has("enemies"):
		for k in q.enemies:
			var a: float = TAU * k / q.enemies + 0.3
			var i := Combat.spawn_enemy_by_id(w, "ghoul", w.player.x + sin(a) * 4.0 + w.player.vx * 0.3, w.player.z + cos(a) * 4.0 + w.player.vz * 0.3)
			if i >= 0: w.enemies.hp[i] = 60.0
	if t == pre:
		if q.get("jump", false): m.input.edges["jump"] = true
		if int(q.get("slide", 0)) in range(1, 99): _key(m.input.bind.slide, true)
		if q.get("ability", false): Abilities.use_ability(w)
		if q.get("hurt", false):
			w.god_mode = false
			w.player.iframes = 0
			Combat.damage_player(w, 5.0)
			w.god_mode = true
		if q.has("state"):
			w.player.facing = m.renderer.yaw
			w.state = q.state
	if q.has("slide") and t == pre + int(q.slide): _key(m.input.bind.slide, false)
	if t >= pre and (t - pre) % int(q.every) == 0:
		var img := root.get_texture().get_image()
		var s := img.get_size()
		if not full:
			var side := int(s.y * 0.8)
			img = img.get_region(Rect2i((s.x - side) / 2, int(s.y * 0.12), side, side))
			img.resize(240, 240, Image.INTERPOLATE_BILINEAR)
		if m.renderer.hero: print(q.id, " ", cur.shot, " base=", m.renderer.hero_view._cur, " sy=%.2f" % m.renderer.hero_view.squash.x)
		img.save_png(out.path_join("%s_%s_%02d.png" % [hero, q.id, cur.shot]))
		cur.shot += 1
		if cur.shot >= q.n:
			step += 1
			cur = {}
			return false
	cur.t = t + 1
	# só desenha os quadros capturados (o renderizador por software é lento)
	var nx: int = cur.t - pre
	RenderingServer.render_loop_enabled = nx >= -1 and (nx % int(q.every) == 0 or nx <= 0)
	return false
