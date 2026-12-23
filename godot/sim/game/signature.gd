class_name Signature
## Armas de assinatura, habilidades e relíquias dos heróis do lote 1 (src/game/signature.ts):
## Capivarão, Pombo Express, Múmia Sonâmbula e Renato. Os golpes têm preparação: a simulação avisa
## o começo do ataque (`attack_seq`, para a animação) e só acerta depois de ATTACK_WINDUP.

const ATTACK_WINDUP := 0.13
const CAST_WINDUP := { "sign_quake": 0.34, "bread_batch": 0.3, "nightmare": 0.34, "pep_talk": 0.24 }
const SWING_RANGE := 5.2
const SWING_HALF := 1.25
const SLOT := 7
static var PEP := [
	{ "stat": "damage", "pct": 0.4 }, { "stat": "attackSpeed", "pct": 0.25 }, { "stat": "moveSpeed", "pct": 0.2 },
]
static var tbuf := Weapons._ibuf(16)
static var visited := Weapons._ibuf(8)

## Ângulo do alvo mais próximo, da mira manual, ou NAN se não há ninguém no alcance.
static func _aim(w, range_: float) -> float:
	if w.manual_aim: return atan2(w.aim_x, w.aim_z)
	var p: Player = w.player
	var t: int = w.nearest_excluding_one(p.x, p.z, range_, -1)
	return atan2(w.enemies.x[t] - p.x, w.enemies.z[t] - p.z) if t >= 0 else NAN

## Recarga + preparação. Devolve o ângulo do golpe no tick em que ele acerta, senão NAN.
static func _strike(w, inst: Weapons.WeaponInst, st: Dictionary, dt: float, range_: float) -> float:
	if inst.active > 0.0:
		inst.active -= dt
		if inst.active > 0.0: return NAN
		inst.timer = maxf(0.05, st.cooldown - ATTACK_WINDUP)
		# o alvo pode ter andado durante a preparação
		var a2 := _aim(w, range_ + 2.0)
		return w.attack_ang if is_nan(a2) else a2
	if inst.timer > 0.0:
		inst.timer -= dt
		return NAN
	var a := _aim(w, range_)
	if is_nan(a): return NAN
	inst.active = ATTACK_WINDUP
	w.attack_seq += 1
	w.attack_ang = a
	w.attack_cd = st.cooldown
	return NAN

## Placa de Pare: arco largo à frente; com mais de um golpe, os outros se distribuem em volta.
static func swing(w, inst: Weapons.WeaponInst, st: Dictionary, dt: float) -> void:
	var range_: float = SWING_RANGE * st.area
	var base := _strike(w, inst, st, dt, range_ + 0.6)
	if is_nan(base): return
	var p: Player = w.player
	var e: Stores.EnemyStore = w.enemies
	var n := mini(4, maxi(1, int(st.amount)))
	var cos_h := cos(SWING_HALF)
	for c in n:
		var a := base + (c * TAU) / n
		var sx := sin(a)
		var sz := cos(a)
		w.fx.spell("swing", p.x + sx * range_ * 0.55, p.y, p.z + sz * range_ * 0.55, range_, int(inst.def.color))
		var q: int = w.query_enemies(p.x, p.z, range_ + 3.5)
		var buf: PackedInt32Array = w.qbuf
		for k in q:
			var i := buf[k]
			if not e.s.alive[i]: continue
			var dx := e.x[i] - p.x
			var dz := e.z[i] - p.z
			var d := Js.hypot(dx, dz)
			if d > range_ + e.radius[i]: continue
			if absf(e.y[i] - p.y) > 4.0: continue
			if d > e.radius[i] + 0.8 and (dx * sx + dz * sz) / d < cos_h: continue
			Combat.hit_enemy(w, i, st.damage, inst.slot, st.knockback, p.x, p.z, st.crit)
	w.fx.sfx("explode")
	w.fx.shake(0.12)

## Pão Francês: bumerangue de alcance curto.
static func bread(w, inst: Weapons.WeaponInst, st: Dictionary, dt: float) -> void:
	var base := _strike(w, inst, st, dt, 20.0)
	if is_nan(base): return
	var p: Player = w.player
	var n := maxi(1, int(st.amount))
	var out_t: float = 0.42 * st.duration
	for k in n:
		var a := base + (k - (n - 1) / 2.0) * 0.16
		Combat.spawn_proj(w, 0, Stores.PK_BOOMERANG, p.x, p.y + 1.3, p.z, sin(a), cos(a), st.speed, st.damage, out_t * 4.0 + 2.0, 0.65 * st.area, 9999, inst.slot, int(inst.def.color), 1, st.crit, st.knockback, -1, out_t)
	w.fx.sfx("shoot")

## Bola de Capotão: vai no alvo e quica em `pierce` outros.
static func kick(w, inst: Weapons.WeaponInst, st: Dictionary, dt: float) -> void:
	var base := _strike(w, inst, st, dt, 26.0)
	if is_nan(base): return
	var p: Player = w.player
	var e: Stores.EnemyStore = w.enemies
	var n := maxi(1, int(st.amount))
	var cnt: int = 0 if w.manual_aim else w.nearest_n(p.x, p.z, 28, mini(n, tbuf.size()), tbuf)
	for k in n:
		var t := tbuf[k % cnt] if cnt > 0 else -1
		var a := atan2(e.x[t] - p.x, e.z[t] - p.z) if t >= 0 else base + (k - (n - 1) / 2.0) * 0.2
		Combat.spawn_proj(w, 0, Stores.PK_BOUNCE, p.x + sin(a) * 0.8, p.y + 0.6, p.z + cos(a) * 0.8, sin(a), cos(a), st.speed, st.damage, st.duration, 0.55 * st.area, st.pierce, inst.slot, int(inst.def.color), 0, st.crit, st.knockback, t)
	w.fx.sfx("shoot")

## Bolha de Sonho: devagar e teleguiada; o efeito é sorteado no estouro (dream_burst).
static func bubble(w, inst: Weapons.WeaponInst, st: Dictionary, dt: float) -> void:
	var base := _strike(w, inst, st, dt, 24.0)
	if is_nan(base): return
	var p: Player = w.player
	var e: Stores.EnemyStore = w.enemies
	var n := maxi(1, int(st.amount))
	var cnt: int = 0 if w.manual_aim else w.nearest_n(p.x, p.z, 26, mini(n, tbuf.size()), tbuf)
	for k in n:
		var t := tbuf[k % cnt] if cnt > 0 else -1
		var a := atan2(e.x[t] - p.x, e.z[t] - p.z) if t >= 0 else base
		a += (k - (n - 1) / 2.0) * 0.35
		Combat.spawn_proj(w, 0, Stores.PK_BUBBLE, p.x, p.y + 1.4, p.z, sin(a), cos(a), st.speed, st.damage, st.duration, 0.6 * st.area, 0, inst.slot, int(inst.def.color), 2 if inst.def.get("evolved", false) else 1, st.crit, st.knockback, t, st.area)
	w.fx.sfx("blink")

## Estouro de sonho em (x, z): explosão, sono (lentidão), ovelha que quica ou raio em cadeia.
static func dream_burst(w, x: float, y: float, z: float, dmg: float, area: float, slot: int, crit: float, kb: float, times: int = 1) -> void:
	var e: Stores.EnemyStore = w.enemies
	var last := -1
	for c in times:
		var kind: int = w.rng.int_in(0, 3)
		if kind == last: kind = (kind + 1) % 4
		last = kind
		w.fx.spell("dream", x, y, z, 2.0 * area, 0x80deea)
		match kind:
			0: Combat.blast_around(w, x, z, 3.4 * area, dmg * 1.1, kb + 3.0, slot, crit, 0xff80ab)
			1:
				Combat.blast_around(w, x, z, 2.2 * area, dmg * 0.6, 0, slot, crit, 0x9fa8da)
				Combat.spawn_area(w, Stores.AR_POOL, x, z, 3.2 * area, 2.6, 0, dmg * 0.14, slot, 0x9fa8da, { "slow": 0.6, "art": int(C.VFX.DREAM) })
			2:
				Combat.blast_around(w, x, z, 1.8 * area, dmg * 0.7, kb, slot, crit, 0xffffff)
				var t: int = w.nearest_excluding_one(x, z, 14, -1)
				var a: float = atan2(e.x[t] - x, e.z[t] - z) if t >= 0 else w.rng.range_f(0, TAU)
				var pi := Combat.spawn_proj(w, 0, Stores.PK_BOUNCE, x, y, z, sin(a), cos(a), 15, dmg * 0.6, 2.4, 0.7 * sqrt(area), 4, slot, 0xffffff, 0, crit, 6, t)
				if pi >= 0: w.proj.art[pi] = int(C.VFX.SHEEP)
			_:
				var fx := x
				var fy := y
				var fz := z
				var nv := 0
				var cur: int = w.nearest_excluding(x, z, 8, visited, 0)
				for j in 4:
					if cur < 0: break
					visited[nv] = cur
					nv += 1
					var tx := e.x[cur]
					var ty := e.y[cur] + 0.8
					var tz := e.z[cur]
					w.fx.lightning(fx, fy, fz, tx, ty, tz, 0xb388ff)
					Combat.hit_enemy(w, cur, dmg * 0.85, slot, 1, fx, fz, crit)
					fx = tx
					fy = ty
					fz = tz
					cur = w.nearest_excluding(tx, tz, 8, visited, nv)

## Efeito das habilidades com preparação (chamado quando `cast_t` zera).
static func fire_cast(w, id: String) -> void:
	var p: Player = w.player
	var D := p.stats.get_stat("damage")
	var A := p.stats.get_stat("area")
	var e: Stores.EnemyStore = w.enemies
	match id:
		"sign_quake":
			var R := 10.0 * A
			var n: int = w.query_enemies(p.x, p.z, R + 3.5)
			var qb: PackedInt32Array = w.qbuf
			for k in n:
				var i := qb[k]
				if not e.s.alive[i] or Js.hypot(e.x[i] - p.x, e.z[i] - p.z) > R + e.radius[i]: continue
				Combat.hit_enemy(w, i, 55.0 * D, SLOT, 16, p.x, p.z, 0, 0, 0.6)
			p.iframes = maxf(p.iframes, 0.6)
			w.fx.spell("sign_quake", p.x, p.y, p.z, R, 0xe53935)
			w.fx.sfx("explode")
			w.fx.shake(0.9)
		"bread_batch":
			var base := _aim(w, 26.0)
			if is_nan(base): base = p.facing
			for k in 13:
				var a := base + ((k - 6) / 6.0) * 1.3
				var pi := Combat.spawn_proj(w, 0, Stores.PK_BOOMERANG, p.x, p.y + 1.3, p.z, sin(a), cos(a), 25, 30.0 * D, 4, 0.7 * A, 9999, SLOT, 0xffb74d, 1, 0.1, 5, -1, 0.5)
				if pi >= 0: w.proj.art[pi] = int(C.VFX.BREAD)
			w.fx.spell("bread_batch", p.x, p.y, p.z, 6, 0xffb74d)
			w.fx.shake(0.3)
		"nightmare":
			Combat.spawn_area(w, Stores.AR_POOL, p.x, p.z, 8.5 * A, 5, 0, 10.0 * D, -1, 0x7e57c2, { "slow": 0.5, "art": int(C.VFX.NIGHTMARE) })
			w.fx.spell("nightmare", p.x, p.y, p.z, 8.5 * A, 0x7e57c2)
			var cnt: int = w.nearest_n(p.x, p.z, 18, 4, tbuf)
			# posições antes dos estouros: eles podem matar os outros alvos
			var pos: Array[Vector3] = []
			for k in cnt: pos.append(Vector3(e.x[tbuf[k]], e.y[tbuf[k]] + 1.0, e.z[tbuf[k]]))
			for v in pos: dream_burst(w, v.x, v.y, v.z, 32.0 * D, A, SLOT, 0, 4)
			w.fx.shake(0.4)
		"pep_talk":
			if w.pep_t <= 0.0: p.stats.add(PEP)
			w.pep_t = 6.0
			w.fx.spell("pep_talk", p.x, p.y, p.z, 6, 0xffd54f)

## Cronômetros dos heróis do lote 1 (a cada tick).
static func update(w, dt: float) -> void:
	var p: Player = w.player
	if w.cast_t > 0.0:
		w.cast_t -= dt
		if w.cast_t <= 0.0: fire_cast(w, p.char.ability.id)
	if w.pep_t > 0.0:
		w.pep_t -= dt
		if w.pep_t <= 0.0: p.stats.remove(PEP)
	if w.relic == "express_bag":
		w.relic_t -= dt
		if w.relic_t <= 0.0:
			w.relic_t = 30.0
			var k: int = w.deliveries % 3
			w.deliveries += 1
			var x := p.x + sin(p.facing) * 2.5
			var z := p.z + cos(p.facing) * 2.5
			if k == 0: Combat.spawn_pickup(w, Stores.PU_HEART, x, z, 20)
			elif k == 1:
				for q in 4: Combat.spawn_pickup(w, Stores.PU_GOLD, x, z, Js.round(5.0 * p.stats.get_stat("goldGain")))
			else: Combat.spawn_pickup(w, Stores.PU_MAGNET, x, z, 0)
			w.fx.toast("Entrega em 30 segundos! Chegou.", "good")
			w.fx.sfx("chest")

## Paz Interior (Capivarão): bloqueia o golpe inteiro. Devolve true se bloqueou.
static func try_block(w) -> bool:
	if w.relic != "inner_peace" or w.time < w.relic_t: return false
	var p: Player = w.player
	w.relic_t = w.time + 8.0
	w.block_seq += 1
	p.iframes = maxf(p.iframes, 0.5)
	w.defer_blast(p.x, p.z, 4, 12.0 * p.stats.get_stat("damage"), 12, SLOT, 0xffcc80)
	w.fx.spell("block", p.x, p.y, p.z, 3, 0xffcc80)
	w.fx.sfx("hit")
	return true

## Sono Pesado (Múmia): bocejo ao sofrer dano. Adiado: o dano chega de dentro de laços de inimigos.
static func yawn(w) -> void:
	if w.relic != "heavy_sleep" or w.time < w.relic_t: return
	var p: Player = w.player
	w.relic_t = w.time + 3.0
	w.defer_blast(p.x, p.z, 5, 14.0 * p.stats.get_stat("damage"), 3, SLOT, 0x9fa8da)
	Combat.spawn_area(w, Stores.AR_POOL, p.x, p.z, 5, 1.8, 0, 2.0 * p.stats.get_stat("damage"), -1, 0x9fa8da, { "slow": 0.7, "art": int(C.VFX.DREAM) })
	w.fx.spell("yawn", p.x, p.y, p.z, 5, 0x9fa8da)
