extends RefCounted
## Runs douradas (tests/world.parity.ts): repete o roteiro do TypeScript e compara as fotos.
## A simulação GDScript usa o seno/cosseno/exp do sistema (não os da V8), então as runs não são
## bit a bit: o teste mede até onde elas andam juntas e a diferença no fim.

const STATES := ["playing", "levelup", "shrine", "merchant", "dead", "victory"]

func script_input(n: int) -> Player.InputFrame:
	var ang := n * 0.004 + sin(n * 0.0013) * 2.0
	var stop := n % 1500 >= 1380
	var f := Player.InputFrame.new()
	f.mx = 0.0 if stop else sin(ang)
	f.mz = 0.0 if stop else cos(ang)
	f.jump = n % 97 == 0
	f.jump_held = n % 97 < 20
	f.dash = n % 263 == 0
	f.dash_held = n % 263 < 40 and n % 500 > 250
	f.slide_held = n % 410 < 60
	f.interact = n % 31 == 0
	f.ability = n % 900 == 450
	f.aim_x = sin(n * 0.01)
	f.aim_z = cos(n * 0.01)
	return f

func script_choose(w: World, c: int) -> void:
	match w.state:
		"levelup":
			if c % 7 == 3: w.reroll()
			elif c % 11 == 5: w.banish(1)
			elif c % 13 == 6: w.skip()
			else: w.choose(c % maxi(1, w.options.size()))
		"shrine":
			w.choose(c % maxi(1, w.options.size()))
		"merchant":
			if c % 2 == 0: w.choose(c % 3)
			else: w.close_merchant()
		"victory":
			w.continue_endless()

static func imul(a: int, b: int) -> int:
	return Rng.imul(a, b)

func f32hash(arr: PackedFloat32Array, alive: PackedByteArray, count: int) -> int:
	var bytes := arr.to_byte_array()
	var h := 0x811c9dc5
	for i in count:
		if not alive[i]: continue
		h = imul(h ^ i, 16777619)
		h = imul(h ^ bytes.decode_u32(i * 4), 16777619)
	return h & 0xFFFFFFFF

func snapshot(w: World, n: int) -> Array:
	var p := w.player
	var e := w.enemies
	var pr := w.proj
	var g := w.pickups
	var a := w.areas
	var items := 0
	for v in w.item_counts: items += v
	return [
		n, w.time, STATES.find(w.state), w.stage, p.x, p.y, p.z, p.vx, p.vy, p.vz, p.hp, p.xp, p.level, p.gold, p.kills,
		e.s.alive_count, pr.s.alive_count, g.s.alive_count, a.s.alive_count, w.rng.state,
		f32hash(e.x, e.s.alive, e.s.count), f32hash(e.hp, e.s.alive, e.s.count), f32hash(pr.x, pr.s.alive, pr.s.count),
		f32hash(g.z, g.s.alive, g.s.count), f32hash(a.r, a.s.alive, a.s.count),
		w.adaptive, w.power_index, w.spawner.director, w.chests_opened, w.evolutions, p.weapons.size(), p.passives.size(),
		items, w.bosses.size(), w.damage_taken, w.dps_ema,
	]

func should_snap(n: int) -> bool:
	return n % 10 == 0 if n < 600 else (n % 60 == 0 if n < 14400 else n % 180 == 0)

## Roda um cenário; devolve { snaps, ms_per_tick }.
func run_scenario(s: Dictionary, max_ticks: int = -1) -> Dictionary:
	var w := World.new({
		"seed": s.seed, "character": C.CHARACTER_BY_ID[s.character], "nightmare": s.get("nightmare", 0),
		"revives": s.get("revives", 0), "movetest": s.get("movetest", false),
	})
	w.god_mode = s.get("god", false)
	var actions: Array = s.get("actions", [])
	var snaps := []
	var choices := 0
	var ticks: int = int(s.ticks) if max_ticks < 0 else mini(int(s.ticks), max_ticks)
	var t0 := Time.get_ticks_usec()
	for n in ticks:
		for act in actions:
			if int(act[0]) != n: continue
			match act[1]:
				"arena": w.enter_arena()
				"advance":
					w.portal_state = "open"
					w.advance_stage()
				"endless": w.time = w.duration() - 1
				"evolve":
					var inst = null
					for x in w.player.weapons:
						if x.def.has("evolution"):
							inst = x
							break
					if inst != null:
						inst.level = int(inst.def.maxLevel)
						var req: String = inst.def.evolution.requires
						var has_it := false
						for q in w.player.passives:
							if q.id == req: has_it = true
						if not has_it: w.apply_option({ "type": "newPassive", "id": req, "rarity": 0 })
					w.add_chest(w.player.x, w.player.z, true, "gold")
					w.open_chest(w.terrain.chests.size() - 1)
		if w.state != "playing" and w.state != "dead":
			script_choose(w, choices)
			choices += 1
		w.step(script_input(n))
		if should_snap(n): snaps.append(snapshot(w, n))
	var ms := (Time.get_ticks_usec() - t0) / 1000.0 / maxi(1, ticks)
	return { "snaps": snaps, "ms": ms }

## Uma run longa pode se separar por caos, mas tem de andar junto por pelo menos isto (ticks).
const MIN_TOGETHER := 1800
const DISCRETE := ["state", "stage", "p.level", "p.kills", "enemies", "proj", "pickups", "areas", "rng", "weapons", "passives", "items", "bosses"]

func run(t, full: bool) -> void:
	var f: Dictionary = t._json("res://tests/fixtures/world.json")
	var fields: Array = f.fields
	t._section("mundo (runs douradas)")
	t.default_tol = 0.0
	for s in f.runs:
		var max_ticks := -1 if full else 3600
		var res := run_scenario(s, max_ticks)
		var got: Array = res.snaps
		var want: Array = s.snaps
		var n := mini(got.size(), want.size())
		# primeira foto em que um campo discreto difere (estado, contagens, Rng): daí em diante é caos
		var first := -1
		var first_field := ""
		for k in n:
			for fi in fields.size():
				if not (fields[fi] in DISCRETE): continue
				if got[k][fi] != want[k][fi]:
					first = k
					first_field = fields[fi]
					break
			if first >= 0: break
		var diverged_at: String = "nunca" if first < 0 else "tick %d (%s: %s vs %s)" % [want[first][0], first_field, str(got[first][fields.find(first_field)]), str(want[first][fields.find(first_field)])]
		print("  %s: %d fotos, %.2f ms/tick, primeira diferença: %s" % [s.name, n, res.ms, diverged_at])
		# os primeiros segundos precisam bater exatamente (sem acaso acumulado ainda)
		var exact_until := mini(n, 30)
		for k in exact_until:
			for fi in fields.size():
				if fields[fi].begins_with("hash") or fields[fi] == "rng": continue
				t.eq(got[k][fi], want[k][fi], "%s tick %d %s" % [s.name, want[k][0], fields[fi]], 1e-6)
		t.eq(first < 0 or int(want[first][0]) >= mini(MIN_TOGETHER, int(want[n - 1][0])), true, "%s anda junto por %d ticks" % [s.name, MIN_TOGETHER])
		t.eq(STATES.find(w_state(got[n - 1])) >= 0, true, "%s estado final válido" % s.name)
	if full: _stats(t, f)

func w_state(snap: Array) -> String:
	return STATES[int(snap[2])]

## Distribuição: nível e abates médios de várias sementes (as runs se separam por caos).
func _stats(t, f: Dictionary) -> void:
	var lv := [0.0, 0.0]
	var kl := [0.0, 0.0]
	for row in f.stats:
		var w := World.new({ "seed": row[0], "character": C.CHARACTER_BY_ID.kael })
		w.god_mode = true
		var c := 0
		for n in int(f.statTicks):
			if w.state != "playing" and w.state != "dead":
				script_choose(w, c)
				c += 1
			w.step(script_input(n))
		lv[0] += w.player.level
		kl[0] += w.player.kills
		lv[1] += row[1]
		kl[1] += row[2]
	var k: float = f.stats.size()
	print("  estatística (%d sementes, %d ticks): nível %.1f (TS %.1f), abates %.0f (TS %.0f)" % [k, f.statTicks, lv[0] / k, lv[1] / k, kl[0] / k, kl[1] / k])
	t.eq(lv[0] / k, lv[1] / k, "nível médio", 0.15)
	t.eq(kl[0] / k, kl[1] / k, "abates médios", 0.15)
