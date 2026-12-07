extends SceneTree
## Testes da simulação GDScript contra os valores do TypeScript (godot/tests/fixtures, gerados por
## `npm run parity` na raiz). Rodar: godot --headless --path godot --script res://tests/run_tests.gd
## Opcional: `-- world` roda também as runs completas (lento).

var fails := 0
var checks := 0
var current := ""
## Tolerância relativa padrão: pow/exp/sin do Godot (libm) diferem da V8 (fdlibm) no último bit.
var default_tol := 0.0

func _init() -> void:
	C.ensure()
	var args := OS.get_cmdline_user_args()
	var fx: Dictionary = _json("res://tests/fixtures/content.json")
	_section("rng"); _test_rng(fx)
	default_tol = 1e-12
	_section("stats"); _test_stats(fx)
	_section("spatial/slots"); _test_spatial(fx)
	_section("conteúdo"); _test_content(fx)
	if "world" in args or "all" in args:
		var WT = load("res://tests/world_parity.gd")
		WT.new().run(self, "quick" not in args)
	print("\n%d verificações, %d falhas" % [checks, fails])
	quit(1 if fails > 0 else 0)

func _json(path: String) -> Variant:
	var f := FileAccess.open(path, FileAccess.READ)
	assert(f != null, "fixture ausente: " + path)
	return Js.decode_tree(JSON.parse_string(f.get_as_text()))

func _section(name: String) -> void:
	current = name
	print("— ", name)

func eq(got: Variant, want: Variant, what: String, tol := -1.0) -> bool:
	checks += 1
	if tol < 0.0: tol = default_tol
	var ok: bool
	if (got is float or got is int) and (want is float or want is int):
		ok = abs(float(got) - float(want)) <= tol * maxf(1.0, abs(float(want))) if tol > 0.0 else float(got) == float(want)
	else:
		ok = got == want
	if not ok:
		fails += 1
		if fails <= 40: printerr("  FALHA [%s] %s: obtido %s, esperado %s" % [current, what, str(got), str(want)])
	return ok

# ---------------------------------------------------------------------------

func _test_rng(fx: Dictionary) -> void:
	var seeds: Array = fx.rngSeeds
	for i in seeds.size():
		var r := Rng.new(seeds[i])
		var seq: Array = fx.rngSeqs[i]
		for k in seq.size(): eq(r.next(), seq[k], "seed %s #%d" % [seeds[i], k])
	var r := Rng.new(2024)
	var out := []
	for i in 40:
		out.append(r.range_f(-3.5, 9.25))
		out.append(r.int_in(-5, 17))
		out.append(1 if r.chance(0.3) else 0)
		out.append(r.pick([10, 20, 30, 40, 50, 60, 70]))
	var arr := []
	for i in 25: arr.append(i)
	r.shuffle(arr)
	out.append_array(arr)
	out.append(r.state)
	var want: Array = fx.rngMixed
	eq(out.size(), want.size(), "rngMixed tamanho")
	for i in mini(out.size(), want.size()): eq(out[i], want[i], "rngMixed #%d" % i)
	for c in fx.weightedIndex: eq(Rng.weighted_index(c[0], c[1]), c[2], "weightedIndex %s %s" % [c[0], c[1]])
	for c in fx.hashString: eq(Rng.hash_string(c[0]), c[1], "hashString '%s'" % c[0])

func _test_stats(fx: Dictionary) -> void:
	Stats.soft_caps = {}
	var mods: Array = fx.mods
	var sheet := Stats.new()
	var snaps: Array = fx.sheetSnaps
	var k := 0
	for i in range(0, mods.size(), 6):
		sheet.add(mods.slice(i, i + 6))
		for j in Stats.STAT_IDS.size():
			eq(sheet.get_stat(Stats.STAT_IDS[j]), snaps[k][j], "sheet #%d %s" % [k, Stats.STAT_IDS[j]])
		k += 1
	for j in Stats.STAT_IDS.size():
		var id: String = Stats.STAT_IDS[j]
		eq(Stats.compute_stat(Stats.BASE_STATS[id], mods, id), fx.computeStat[j], "computeStat " + id)
	for i in 12:
		var got := Stats.scale_modifier(mods[i], 0.37)
		var want: Dictionary = fx.scaleModifier[i]
		for key in want: eq(got.get(key), want[key], "scaleModifier #%d.%s" % [i, key])
		eq(got.size(), want.size(), "scaleModifier #%d campos" % i)
	for c in fx.softCap: eq(Stats.soft_cap(c[0], c[1], c[2]), c[3], "softCap %s" % [c])

func _test_spatial(fx: Dictionary) -> void:
	var sp: Dictionary = fx.spatial
	var xs := PackedFloat32Array(sp.xs)
	var zs := PackedFloat32Array(sp.zs)
	var alive := PackedByteArray(sp.alive)
	var h := SpatialHash.new(4, -64, -64, 128, 128, xs.size())
	h.build(xs.size(), xs, zs, alive)
	var buf := PackedInt32Array()
	buf.resize(64)
	for qi in sp.queries.size():
		var q: Array = sp.queries[qi]
		var n := h.query(q[0], q[1], q[2], buf)
		var got := []
		for i in n: got.append(buf[i])
		var want: Array = sp.results[qi]
		eq(got.size(), want.size(), "query %s tamanho" % [q])
		for i in mini(got.size(), want.size()): eq(got[i], want[i], "query %s #%d" % [q, i])
	var slots := Slots.new(16)
	var log := []
	var sl := Rng.new(5)
	for i in 80:
		if sl.chance(0.6): log.append(slots.alloc())
		else:
			var j := sl.int_in(0, 15)
			slots.release(j)
			log.append(-100 - j)
	log.append(slots.count)
	log.append(slots.alive_count)
	var want: Array = fx.slots
	for i in want.size(): eq(log[i], want[i], "slots #%d" % i)

func _test_content(fx: Dictionary) -> void:
	var ms: Array = fx.minutes
	for i in ms.size():
		eq(C.expected_dps(ms[i]), fx.expectedDps[i], "expectedDps(%s)" % ms[i])
		eq(C.pressure_at(ms[i]), fx.pressureAt[i], "pressureAt(%s)" % ms[i])
	for n in 6: eq(C.power_offset_for_stage(n), fx.powerOffsetForStage[n], "powerOffsetForStage(%d)" % n)
	for l in 90:
		eq(C.xp_for_level_formula(l), fx.xpForLevelFormula[l], "xpForLevelFormula(%d)" % l)
		eq(C.xp_for_level(l), fx.xpForLevel[l], "xpForLevel(%d)" % l)
	var fr: Array = fx.fracs
	for s in 3:
		for i in fr.size(): eq(C.mark_sec(s + 1, fr[i]), fx.markSec[s][i], "markSec(%d, %s)" % [s + 1, fr[i]])
	for c in fx.stageDefIndex: eq(C.STAGES.find(C.stage_def(int(c[0]))), c[1], "stageDef(%d)" % c[0])
	var tables := [C.WAVES, C.WAVES_ACT2, C.WAVES_ACT3]
	var mins: Array = fx.segMinutes
	for t in 3:
		for i in mins.size(): eq(tables[t].find(C.segment_at(mins[i], tables[t])), fx.segmentAt[t][i], "segmentAt t%d m%s" % [t, mins[i]])
		for i in tables[t].size(): eq(C.segment_avg_hp(tables[t][i]), fx.segmentAvgHp[t][i], "segmentAvgHp t%d #%d" % [t, i])
	for row in fx.enemyScaling:
		var ctx := { "t": row[1], "playerLevel": row[2], "endlessSec": row[3], "waves": tables[int(row[0])], "hpMult": row[4], "dmgMult": row[5] }
		if row[6] >= 0: ctx.powerOffsetSec = row[6]
		var o := C.enemy_scaling(ctx)
		eq(o.hp, row[7], "enemyScaling.hp %s" % [row])
		eq(o.dmg, row[8], "enemyScaling.dmg %s" % [row])
	for i in C.ENEMIES.size(): eq(C.is_boss_like(C.ENEMIES[i]), fx.isBossLike[i], "isBossLike " + C.ENEMIES[i].id)
	for i in C.SHOP.size():
		for l in fx.shopCost[i].size(): eq(C.shop_cost(C.SHOP[i], l), fx.shopCost[i][l], "shopCost %s %d" % [C.SHOP[i].id, l])
	for e in fx.essenceFromRun: eq(C.essence_from_run(e[0], e[1], e[2], e[3] == 1), e[4], "essenceFromRun %s" % [e])
	var ids: Array = fx.achievementIds
	eq(ids.size(), C.ACHIEVEMENTS.size(), "nº de conquistas")
	for run in fx.achievements:
		for i in ids.size(): eq(C.achievement_check(ids[i], run[0]), run[1][i], "conquista %s" % ids[i])
