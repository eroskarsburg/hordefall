class_name Entities
## Projéteis, áreas e coletáveis (src/game/entities.ts).

static var pbuf := _ibuf(96)
static var _two := _ibuf(2)

static func _ibuf(n: int) -> PackedInt32Array:
	var b := PackedInt32Array()
	b.resize(n)
	return b

static func update_projectiles(w, dt: float) -> void:
	var pr: Stores.ProjStore = w.proj
	var e: Stores.EnemyStore = w.enemies
	var pl: Player = w.player
	var t: Terrain = w.terrain
	var lim := Terrain.PLAY_HALF + 6.0
	var px := pr.x
	var py := pr.y
	var pz := pr.z
	var vx := pr.vx
	var vz := pr.vz
	var life := pr.life
	var pt := pr.t
	var kind_a := pr.kind
	var owner := pr.owner
	var palive := pr.s.alive
	var ealive := e.s.alive
	var ex := e.x
	var ey := e.y
	var ez := e.z
	var er := e.radius
	var hash: SpatialHash = w.hash
	var i := -1
	while true:
		i += 1
		if i >= pr.s.count: break
		if not palive[i]: continue
		pr.px[i] = px[i]
		pr.py[i] = py[i]
		pr.pz[i] = pz[i]
		life[i] -= dt
		pt[i] += dt
		if life[i] <= 0:
			pr.s.release(i)
			continue

		var kind := kind_a[i]
		if kind == Stores.PK_HOMING or kind == Stores.PK_BOUNCE or kind == Stores.PK_BUBBLE:
			var tg := pr.target[i]
			if tg >= 0 and ealive[tg]:
				var dx := ex[tg] - px[i]
				var dz := ez[tg] - pz[i]
				var l := sqrt(dx * dx + dz * dz)
				if l == 0.0: l = 1.0
				dx = (dx / l) * pr.speed[i]
				dz = (dz / l) * pr.speed[i]
				var k := minf(1.0, (22.0 if kind == Stores.PK_BOUNCE else (5.0 if kind == Stores.PK_BUBBLE else 9.0)) * dt)
				vx[i] += (dx - vx[i]) * k
				vz[i] += (dz - vz[i]) * k
			else: pr.target[i] = -1
		elif kind == Stores.PK_BOOMERANG:
			if pt[i] > pr.aux[i]:
				var dx := pl.x - px[i]
				var dz := pl.z - pz[i]
				var l := sqrt(dx * dx + dz * dz)
				if l == 0.0: l = 1.0
				if l < 1.3:
					pr.s.release(i)
					continue
				var sp := pr.speed[i] * 1.25
				dx = (dx / l) * sp
				dz = (dz / l) * sp
				var k := minf(1.0, 6.0 * dt)
				vx[i] += (dx - vx[i]) * k
				vz[i] += (dz - vz[i]) * k

		px[i] += vx[i] * dt
		pz[i] += vz[i] * dt
		if absf(px[i]) > lim or absf(pz[i]) > lim:
			pr.s.release(i)
			continue
		var gh := t.height(px[i], pz[i])
		var target_y := gh + (1.1 if owner[i] == 0 else 1.0)
		py[i] += (target_y - py[i]) * minf(1.0, 10.0 * dt)

		if owner[i] == 1:
			var dx := pl.x - px[i]
			var dz := pl.z - pz[i]
			var rr := pr.radius[i] + Player.PLAYER_RADIUS
			if dx * dx + dz * dz < rr * rr and absf(pl.y + 1.0 - py[i]) < 1.8:
				Combat.damage_player(w, pr.dmg[i], "projétil inimigo")
				pr.s.release(i)
			continue

		var rad := pr.radius[i]
		var n := hash.query(px[i], pz[i], rad + 3.4, pbuf)
		for k in n:
			var j := pbuf[k]
			if not ealive[j] or j == pr.last0[i] or j == pr.last1[i]: continue
			var dx := ex[j] - px[i]
			var dz := ez[j] - pz[i]
			var rr := rad + er[j]
			if dx * dx + dz * dz > rr * rr: continue
			if absf(ey[j] + 0.6 - py[i]) > 1.6 + er[j]: continue
			if kind == Stores.PK_BOOMERANG:
				if not Combat.hit_ready(w, j, pr.slot[i], 0.35): continue
			else:
				pr.last1[i] = pr.last0[i]
				pr.last0[i] = j
			if kind == Stores.PK_BUBBLE:
				# a bolha estoura no primeiro que encosta (visual = quantos sonhos saem)
				var bx := px[i]
				var by := py[i]
				var bz := pz[i]
				var b_area := pr.aux[i]
				var b_slot := pr.slot[i]
				var b_times := pr.visual[i]
				var b_dmg := pr.dmg[i]
				var b_crit := pr.crit[i]
				var b_kb := pr.kb[i]
				pr.s.release(i)
				Signature.dream_burst(w, bx, by, bz, b_dmg, b_area, b_slot, b_crit, b_kb, b_times)
				break
			Combat.hit_enemy(w, j, pr.dmg[i], pr.slot[i], pr.kb[i], px[i] - vx[i], pz[i] - vz[i], pr.crit[i])
			if kind != Stores.PK_BOOMERANG:
				pr.pierce[i] -= 1
				if pr.pierce[i] < 0:
					pr.s.release(i)
					break
				if kind == Stores.PK_HOMING: pr.target[i] = w.nearest_excluding_one(px[i], pz[i], 14, j)
				elif kind == Stores.PK_BOUNCE:
					# quica: sai na hora na direção do próximo (o seguinte da fila só vale no próximo tick)
					_two[0] = pr.last0[i]
					_two[1] = pr.last1[i]
					var nt: int = w.nearest_excluding(px[i], pz[i], 14, _two, 2)
					pr.target[i] = nt
					if nt >= 0:
						var bl := Js.hypot(ex[nt] - px[i], ez[nt] - pz[i])
						if bl == 0.0: bl = 1.0
						vx[i] = ((ex[nt] - px[i]) / bl) * pr.speed[i]
						vz[i] = ((ez[nt] - pz[i]) / bl) * pr.speed[i]
					break

static func update_areas(w, dt: float) -> void:
	var a: Stores.AreaStore = w.areas
	var e: Stores.EnemyStore = w.enemies
	var pl: Player = w.player
	var i := -1
	while true:
		i += 1
		if i >= a.s.count: break
		if not a.s.alive[i]: continue
		var kind := a.kind[i]
		if a.delay[i] > 0:
			a.delay[i] -= dt
			if a.delay[i] > 0: continue
			# fim do atraso
			if kind == Stores.AR_STRIKE or kind == Stores.AR_TELEGRAPH: w.fx.area_fired(kind, a.art[i], a.slot[i], a.x[i], a.y[i], a.z[i], a.r[i], a.color[i])
			if kind == Stores.AR_STRIKE:
				Weapons.detonate(w, a.x[i], a.z[i], a.r[i], a.dmg[i], a.slot[i], a.crit[i], a.kb[i], a.color[i])
				a.s.release(i)
				continue
			if kind == Stores.AR_TELEGRAPH:
				if a.dmg[i] > 0:
					var dx := pl.x - a.x[i]
					var dz := pl.z - a.z[i]
					var rr := a.r[i] + Player.PLAYER_RADIUS * 0.5
					var src := a.src[i]
					if dx * dx + dz * dz < rr * rr:
						Combat.damage_player(w, a.dmg[i], Stores.AREA_SOURCE_NAMES[src] if src < Stores.AREA_SOURCE_NAMES.size() else "golpe de vilão", src == 0)
					if a.hurtsEnemies[i]: Combat.blast_around(w, a.x[i], a.z[i], a.r[i], a.dmg[i] * 3, 4, -1, 0, a.color[i])
					else: w.fx.burst(a.x[i], a.y[i] + 0.3, a.z[i], a.color[i], 16, 9)
					w.fx.sfx("explode")
					w.fx.shake(0.35)
				a.s.release(i)
				continue

		a.life[i] -= dt
		if a.life[i] <= 0:
			a.s.release(i)
			continue

		if kind == Stores.AR_POOL:
			a.tickT[i] -= dt
			if a.tickT[i] > 0: continue
			a.tickT[i] = 0.4
			var n: int = w.query_enemies(a.x[i], a.z[i], a.r[i] + 3.5)
			var buf: PackedInt32Array = w.qbuf
			for k in n:
				var j := buf[k]
				if not e.s.alive[j]: continue
				if Enemies.beh[e.type[j]] == Enemies.B_FLYER: continue
				var dx := e.x[j] - a.x[i]
				var dz := e.z[j] - a.z[i]
				var rr := a.r[i] + e.radius[j]
				if dx * dx + dz * dz > rr * rr: continue
				Combat.hit_enemy(w, j, a.dmg[i], a.slot[i], 0, a.x[i], a.z[i], a.crit[i], 0, a.slow[i])
		elif kind == Stores.AR_MINE:
			var n: int = w.query_enemies(a.x[i], a.z[i], 1.6 + 3.5)
			var buf: PackedInt32Array = w.qbuf
			for k in n:
				var j := buf[k]
				if not e.s.alive[j]: continue
				var dx := e.x[j] - a.x[i]
				var dz := e.z[j] - a.z[i]
				var rr := 1.6 + e.radius[j]
				if dx * dx + dz * dz > rr * rr: continue
				Weapons.detonate(w, a.x[i], a.z[i], a.r[i], a.dmg[i], a.slot[i], a.crit[i], a.kb[i], a.color[i])
				a.s.release(i)
				break

static func update_pickups(w, dt: float) -> void:
	var g: Stores.PickupStore = w.pickups
	var p: Player = w.player
	var magnet := p.stats.get_stat("magnet")
	var m2 := magnet * magnet
	var xp_gain := p.stats.get_stat("xpGain")
	var gx := g.x
	var gy := g.y
	var gz := g.z
	var att := g.attract
	var alive := g.s.alive
	var i := -1
	while true:
		i += 1
		if i >= g.s.count: break
		if not alive[i]: continue
		g.px[i] = gx[i]
		g.py[i] = gy[i]
		g.pz[i] = gz[i]
		g.age[i] += dt
		var dx := p.x - gx[i]
		var dz := p.z - gz[i]
		var dy := p.y + 0.8 - gy[i]
		var d2 := dx * dx + dz * dz
		if not att[i] and d2 < m2: att[i] = 1
		if not att[i]: continue
		var d := sqrt(d2 + dy * dy)
		if d == 0.0: d = 0.001
		if d < 1.1:
			_collect(w, i, xp_gain)
			continue
		g.vel[i] = minf(70.0, g.vel[i] + 55.0 * dt)
		var step := minf(d, (g.vel[i] + 4.0) * dt)
		gx[i] += (dx / d) * step
		gz[i] += (dz / d) * step
		gy[i] += (dy / d) * step

	# Fusão de gemas: muitas no chão viram uma grande longe do jogador.
	w.merge_t -= dt
	if w.merge_t <= 0:
		w.merge_t = 1.5
		if g.s.alive_count > 450: _merge_far_gems(w)

static func _collect(w, i: int, xp_gain: float) -> void:
	var g: Stores.PickupStore = w.pickups
	var p: Player = w.player
	var v := g.value[i]
	match g.type[i]:
		Stores.PU_XP:
			w.add_xp(v * xp_gain)
			w.gem_combo = mini(w.gem_combo + 1, 24)
			w.gem_combo_t = 0.6
			w.fx.sfx("gem", w.gem_combo)
		Stores.PU_GOLD:
			p.gold += v
			w.max_gold = maxf(w.max_gold, p.gold)
			w.fx.sfx("gold")
		Stores.PU_HEART:
			if w.challenge != "no_heal": p.hp = minf(p.stats.get_stat("maxHp"), p.hp + p.stats.get_stat("maxHp") * 0.2)
			w.fx.sfx("heal")
		Stores.PU_POWER:
			Bonk.collect_power(w, int(v))
		Stores.PU_MAGNET:
			for k in g.s.count:
				if g.s.alive[k] and g.type[k] == Stores.PU_XP: g.attract[k] = 1
			w.fx.toast("Ímã! Toda a XP vem até você.", "good")
			w.fx.sfx("levelup")
	g.s.release(i)

static func _merge_far_gems(w) -> void:
	var g: Stores.PickupStore = w.pickups
	var p: Player = w.player
	var total := 0.0
	var fx := 0.0
	var fz := 0.0
	var merged := 0
	for i in g.s.count:
		if not g.s.alive[i] or g.type[i] != Stores.PU_XP or g.attract[i]: continue
		var dx := g.x[i] - p.x
		var dz := g.z[i] - p.z
		if dx * dx + dz * dz < 45.0 * 45.0: continue
		if merged == 0:
			fx = g.x[i]
			fz = g.z[i]
		total += g.value[i]
		merged += 1
		g.s.release(i)
	if merged > 0: Combat.spawn_pickup(w, Stores.PU_XP, fx, fz, total)
