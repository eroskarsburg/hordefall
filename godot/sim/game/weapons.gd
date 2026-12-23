class_name Weapons
## Armas do jogador (src/game/weapons.ts + weaponStats.ts).

const WEAPON_STAT_KEYS: Array[String] = ["damage", "cooldown", "amount", "area", "duration", "speed", "pierce", "knockback", "crit", "burn", "slow"]
const CONE_HALF := 0.55

class WeaponInst:
	var def: Dictionary
	var level := 1
	var bonus: Dictionary
	## Stats efetivos (cache).
	var st: Dictionary
	var ver := -1
	var timer := 0.3
	var angle := 0.0
	## Tempo restante ativo (laser).
	var active := 0.0
	var slot := 0

static func empty_weapon_stats() -> Dictionary:
	return { "damage": 0.0, "cooldown": 0.0, "amount": 0.0, "area": 0.0, "duration": 0.0, "speed": 0.0, "pierce": 0.0, "knockback": 0.0, "crit": 0.0, "burn": 0.0, "slow": 0.0 }

static func add_scaled(into: Dictionary, add: Dictionary, k: float) -> void:
	for key in WEAPON_STAT_KEYS:
		var v: float = add.get(key, 0.0)
		if v: into[key] += v * k

## Stats efetivos de uma arma = (base + bônus de nível) combinados com os stats do jogador.
static func compute_weapon_stats(def: Dictionary, bonus: Dictionary, s: Dictionary, out: Dictionary) -> Dictionary:
	var b: Dictionary = def.base
	out.damage = maxf(0.0, b.damage + bonus.damage) * s.damage
	out.cooldown = maxf(b.cooldown * C.B.COMBAT.minCooldownFrac, b.cooldown + bonus.cooldown) / s.attackSpeed
	out.amount = maxf(0.0, floor(b.amount + bonus.amount + s.amount + 1e-6))
	out.area = maxf(0.2, b.area + bonus.area) * s.area
	out.duration = maxf(0.1, b.duration + bonus.duration) * s.duration
	out.speed = maxf(0.0, b.speed + bonus.speed) * (1.0 if (def.kind == "orbit" or def.kind == "laser") else s.projSpeed)
	out.pierce = maxf(0.0, floor(b.pierce + bonus.pierce + 1e-6))
	out.knockback = maxf(0.0, b.knockback + bonus.knockback) * s.knockback
	out.crit = b.crit + bonus.crit
	out.burn = maxf(0.0, b.burn + bonus.burn) * s.damage
	out.slow = minf(C.B.COMBAT.maxSlow, maxf(0.0, b.slow + bonus.slow))
	return out

static func make_weapon(def: Dictionary, slot: int) -> WeaponInst:
	var w := WeaponInst.new()
	w.def = def
	w.bonus = empty_weapon_stats()
	w.st = empty_weapon_stats()
	w.slot = slot
	return w

static var tbuf := _ibuf(64)
static var visited := _ibuf(64)

static func _ibuf(n: int) -> PackedInt32Array:
	var b := PackedInt32Array()
	b.resize(n)
	return b

static func refresh(w, inst: WeaponInst) -> Dictionary:
	var v: int = w.player.stats.version * 64 + inst.level
	if inst.ver != v:
		compute_weapon_stats(inst.def, inst.bonus, w.player.stats.all(), inst.st)
		inst.ver = v
	return inst.st

static func mark_weapon_dirty(inst: WeaponInst) -> void:
	inst.ver = -1

static func update_weapons(w, dt: float) -> void:
	for inst in w.player.weapons:
		var st := refresh(w, inst)
		match inst.def.kind:
			"bolt": _bolt(w, inst, st, dt)
			"orbit": _orbit(w, inst, st, dt)
			"aura": _aura(w, inst, st, dt)
			"chain": _chain(w, inst, st, dt)
			"pool": _pool(w, inst, st, dt)
			"boomerang": _boomerang(w, inst, st, dt)
			"cone": _cone(w, inst, st, dt)
			"mine": _mine(w, inst, st, dt)
			"rain": _rain(w, inst, st, dt)
			"laser": _laser(w, inst, st, dt)
			"swing": Signature.swing(w, inst, st, dt)
			"bread": Signature.bread(w, inst, st, dt)
			"bubble": Signature.bubble(w, inst, st, dt)
			"kick": Signature.kick(w, inst, st, dt)

static func _ready(inst: WeaponInst, st: Dictionary, dt: float) -> bool:
	inst.timer -= dt
	if inst.timer > 0.0: return false
	inst.timer += st.cooldown
	if inst.timer < 0.0: inst.timer = st.cooldown * 0.5
	return true

## Decrementa a recarga; true enquanto ainda está recarregando.
static func _cooling(inst: WeaponInst, dt: float) -> bool:
	if inst.timer > 0.0:
		inst.timer -= dt
		return true
	return false

static func _bolt(w, inst: WeaponInst, st: Dictionary, dt: float) -> void:
	if _cooling(inst, dt): return
	var p: Player = w.player
	var n := maxi(1, int(st.amount))
	var radius := 0.35 * sqrt(st.area)
	var color: int = inst.def.color
	if w.manual_aim:
		var base := atan2(w.aim_x, w.aim_z)
		for k in n:
			var a := base + (k - (n - 1) / 2.0) * 0.12
			Combat.spawn_proj(w, 0, Stores.PK_STRAIGHT, p.x, p.y + 1.2, p.z, sin(a), cos(a), st.speed, st.damage, st.duration, radius, st.pierce, inst.slot, color, 0, st.crit, st.knockback)
	else:
		var cnt: int = w.nearest_n(p.x, p.z, 34, n, tbuf)
		if cnt == 0: return
		var e: Stores.EnemyStore = w.enemies
		for k in n:
			var t := tbuf[k % cnt]
			var a := atan2(e.x[t] - p.x, e.z[t] - p.z)
			if k >= cnt: a += (k - (n - 1) / 2.0) * 0.15
			Combat.spawn_proj(w, 0, Stores.PK_HOMING, p.x, p.y + 1.2, p.z, sin(a), cos(a), st.speed, st.damage, st.duration, radius, st.pierce, inst.slot, color, 0, st.crit, st.knockback, t)
	inst.timer = st.cooldown
	w.fx.sfx("shoot")

static func _count_pools(w, slot: int) -> int:
	var a: Stores.AreaStore = w.areas
	var n := 0
	for i in a.s.count:
		if a.s.alive[i] and a.kind[i] == Stores.AR_POOL and a.slot[i] == slot: n += 1
	return n

static func orbit_radius(st: Dictionary) -> float:
	return 3.2 * st.area

static func _orbit(w, inst: WeaponInst, st: Dictionary, dt: float) -> void:
	var p: Player = w.player
	inst.angle = fmod(inst.angle + st.speed * dt, TAU)
	var n := maxi(1, int(st.amount))
	var R := orbit_radius(st)
	var br: float = 0.8 * st.area
	var e: Stores.EnemyStore = w.enemies
	var ex := e.x
	var ez := e.z
	var alive := e.s.alive
	var hit_cd: float = C.B.WEAPON_GEOMETRY.orbitHitCd
	for b in n:
		var a := inst.angle + (b * TAU) / n
		var bx := p.x + sin(a) * R
		var bz := p.z + cos(a) * R
		var q: int = w.query_enemies(bx, bz, br + 3.5)
		var buf: PackedInt32Array = w.qbuf
		for k in q:
			var i := buf[k]
			if not alive[i]: continue
			var dx := ex[i] - bx
			var dz := ez[i] - bz
			var rr := br + e.radius[i]
			if dx * dx + dz * dz > rr * rr: continue
			if absf(e.y[i] - p.y) > 4.0: continue
			if not Combat.hit_ready(w, i, inst.slot, hit_cd): continue
			Combat.hit_enemy(w, i, st.damage, inst.slot, st.knockback, p.x, p.z, st.crit)

static func aura_radius(st: Dictionary) -> float:
	return 3.6 * st.area

static func _aura(w, inst: WeaponInst, st: Dictionary, dt: float) -> void:
	if not _ready(inst, st, dt): return
	var p: Player = w.player
	var R := aura_radius(st)
	var e: Stores.EnemyStore = w.enemies
	var q: int = w.query_enemies(p.x, p.z, R + 3.5)
	var buf: PackedInt32Array = w.qbuf
	for k in q:
		var i := buf[k]
		if not e.s.alive[i]: continue
		var dx := e.x[i] - p.x
		var dz := e.z[i] - p.z
		var rr := R + e.radius[i]
		if dx * dx + dz * dz > rr * rr: continue
		Combat.hit_enemy(w, i, st.damage, inst.slot, st.knockback, p.x, p.z, st.crit, st.burn)

static func _chain(w, inst: WeaponInst, st: Dictionary, dt: float) -> void:
	if not _ready(inst, st, dt): return
	var p: Player = w.player
	var e: Stores.EnemyStore = w.enemies
	var nv := 0
	var chains := maxi(1, int(st.amount))
	var jumps := int(st.pierce)
	var jump_r := 8.0 * sqrt(st.area)
	var fired := false
	var vl := visited.size()
	for c in chains:
		var cur: int = w.nearest_excluding(p.x, p.z, 24, visited, nv)
		if cur < 0: break
		var fx := p.x
		var fy := p.y + 1.4
		var fz := p.z
		var j := 0
		while j <= jumps and cur >= 0:
			visited[nv % vl] = cur
			nv += 1
			var tx := e.x[cur]
			var ty := e.y[cur] + 0.8
			var tz := e.z[cur]
			w.fx.lightning(fx, fy, fz, tx, ty, tz, inst.def.color)
			Combat.hit_enemy(w, cur, st.damage, inst.slot, st.knockback, fx, fz, st.crit)
			fired = true
			fx = tx
			fy = ty
			fz = tz
			cur = w.nearest_excluding(tx, tz, jump_r, visited, mini(nv, vl))
			j += 1
	if fired: w.fx.sfx("zap")

static func _pool(w, inst: WeaponInst, st: Dictionary, dt: float) -> void:
	if _cooling(inst, dt): return
	var p: Player = w.player
	var n := maxi(1, int(st.amount))
	var cnt: int = w.nearest_n(p.x, p.z, 22, mini(64, n * 4), tbuf)
	if cnt == 0: return
	inst.timer = st.cooldown
	var e: Stores.EnemyStore = w.enemies
	# limite de poças ativas por arma
	if _count_pools(w, inst.slot) >= C.B.WEAPON_GEOMETRY.poolMaxActive + n: return
	for k in n:
		var t := tbuf[w.rng.int_in(0, cnt - 1)]
		Combat.spawn_area(w, Stores.AR_POOL, e.x[t], e.z[t], 2.6 * st.area, 3.0 * st.duration, 0, st.damage, inst.slot, inst.def.color, { "slow": st.slow, "crit": st.crit })

static func _boomerang(w, inst: WeaponInst, st: Dictionary, dt: float) -> void:
	if not _ready(inst, st, dt): return
	var p: Player = w.player
	var n := maxi(1, int(st.amount))
	var base: float
	if w.manual_aim: base = atan2(w.aim_x, w.aim_z)
	else:
		var t: int = tbuf[0] if w.nearest_n(p.x, p.z, 26, 1, tbuf) > 0 else -1
		base = atan2(w.enemies.x[t] - p.x, w.enemies.z[t] - p.z) if t >= 0 else p.facing
	var out_t: float = 0.55 * st.duration
	for k in n:
		# discos convergem no alvo
		var a: float = base + ((k - (n - 1) / 2.0) * C.B.WEAPON_GEOMETRY.discSpread if n > 1 else 0.0)
		Combat.spawn_proj(w, 0, Stores.PK_BOOMERANG, p.x, p.y + 1.1, p.z, sin(a), cos(a), st.speed, st.damage, out_t * 4.0 + 2.0, 0.7 * st.area, 9999, inst.slot, inst.def.color, 1, st.crit, st.knockback, -1, out_t)
	w.fx.sfx("shoot")

static func _cone(w, inst: WeaponInst, st: Dictionary, dt: float) -> void:
	if _cooling(inst, dt): return
	var p: Player = w.player
	var range_: float = 8.0 * st.area
	var base: float
	if w.manual_aim: base = atan2(w.aim_x, w.aim_z)
	else:
		var cnt: int = w.nearest_n(p.x, p.z, range_ + 1.0, 1, tbuf)
		if cnt == 0: return
		base = atan2(w.enemies.x[tbuf[0]] - p.x, w.enemies.z[tbuf[0]] - p.z)
	inst.timer = st.cooldown
	var n := maxi(1, int(st.amount))
	var e: Stores.EnemyStore = w.enemies
	var q: int = w.query_enemies(p.x, p.z, range_ + 3.5)
	var buf: PackedInt32Array = w.qbuf
	var cos_half := cos(CONE_HALF)
	for c in n:
		var a := base + (c * TAU) / n
		w.fx.cone(p.x, p.y + 1.0, p.z, a, range_, inst.def.color)
		var ca := sin(a)
		var cz := cos(a)
		for k in q:
			var i := buf[k]
			if not e.s.alive[i]: continue
			var dx := e.x[i] - p.x
			var dz := e.z[i] - p.z
			var d := Js.hypot(dx, dz)
			if d > range_ + e.radius[i] or d < 0.01: continue
			var dot := (dx * ca + dz * cz) / d
			if dot < cos_half and d > e.radius[i] + 0.8: continue
			Combat.hit_enemy(w, i, st.damage, inst.slot, st.knockback, p.x, p.z, st.crit, st.burn)

static func _mine(w, inst: WeaponInst, st: Dictionary, dt: float) -> void:
	if not _ready(inst, st, dt): return
	var p: Player = w.player
	var n := maxi(1, int(st.amount))
	for k in n:
		var a: float = w.rng.range_f(0, TAU)
		var d: float = w.rng.range_f(0.5, 2.5) if n > 1 else 0.0
		Combat.spawn_area(w, Stores.AR_MINE, p.x + sin(a) * d, p.z + cos(a) * d, 3.8 * st.area, 12.0 * st.duration, 0.5, st.damage, inst.slot, inst.def.color, { "crit": st.crit, "kb": st.knockback })

static func _rain(w, inst: WeaponInst, st: Dictionary, dt: float) -> void:
	if _cooling(inst, dt): return
	var p: Player = w.player
	var n := maxi(1, int(st.amount))
	var cnt: int = w.nearest_n(p.x, p.z, 26, mini(64, n * 3), tbuf)
	if cnt == 0: return
	inst.timer = st.cooldown
	var e: Stores.EnemyStore = w.enemies
	for k in n:
		var t := tbuf[k if k < cnt else w.rng.int_in(0, cnt - 1)]
		var jx: float = w.rng.range_f(-1, 1)
		var jz: float = w.rng.range_f(-1, 1)
		Combat.spawn_area(w, Stores.AR_STRIKE, e.x[t] + jx, e.z[t] + jz, 2.6 * st.area, 0.25, 0.45 + k * 0.06, st.damage, inst.slot, inst.def.color, { "crit": st.crit, "kb": st.knockback })

static func laser_length(st: Dictionary) -> float:
	return 12.0 * st.area

static func _laser(w, inst: WeaponInst, st: Dictionary, dt: float) -> void:
	if inst.active <= 0.0:
		inst.timer -= dt
		if inst.timer <= 0.0:
			inst.active = 3.0 * st.duration
			inst.timer = st.cooldown
		return
	inst.active -= dt
	inst.angle = fmod(inst.angle + st.speed * dt, TAU)
	var p: Player = w.player
	var len := laser_length(st)
	var width := 0.55 * sqrt(st.area)
	var n := maxi(1, int(st.amount))
	var e: Stores.EnemyStore = w.enemies
	var q: int = w.query_enemies(p.x, p.z, len + 3.0)
	var buf: PackedInt32Array = w.qbuf
	for b in n:
		var a := inst.angle + (b * TAU) / n
		var ux := sin(a)
		var uz := cos(a)
		for k in q:
			var i := buf[k]
			if not e.s.alive[i]: continue
			var dx := e.x[i] - p.x
			var dz := e.z[i] - p.z
			var along := dx * ux + dz * uz
			if along < 0.0 or along > len + e.radius[i]: continue
			var perp := absf(dx * uz - dz * ux)
			if perp > width + e.radius[i]: continue
			if not Combat.hit_ready(w, i, inst.slot, 0.22): continue
			Combat.hit_enemy(w, i, st.damage, inst.slot, st.knockback, p.x, p.z, st.crit)

## Explode uma mina/estilhaço do jogador.
static func detonate(w, x: float, z: float, r: float, dmg: float, slot: int, crit: float, kb: float, color: int) -> void:
	Combat.blast_around(w, x, z, r, dmg, kb, slot, crit, color)
	w.fx.sfx("explode")
