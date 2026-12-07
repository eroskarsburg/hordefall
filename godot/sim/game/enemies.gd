class_name Enemies
## IA dos inimigos comuns: perseguição, comportamentos, separação, contato (src/game/enemies.ts).
## O laço é o mais quente da simulação: os dados por tipo ficam em arrays (sem dicionários no laço)
## e os arrays do store em variáveis locais (são referências).

const FLY_HEIGHT := 2.4
const B_CHASE := 0
const B_RANGED := 1
const B_BOMBER := 2
const B_FLYER := 3
const B_SUMMONER := 4
const B_SPLITTER := 5
const B_CHARGER := 6
const B_BLINKER := 7
const B_MINIBOSS := 8
const B_VILLAIN := 9
const B_BOSS := 10
const BEHAVIORS := ["chase", "ranged", "bomber", "flyer", "summoner", "splitter", "charger", "blinker", "miniboss", "villain", "boss"]

## Por tipo de inimigo (índice em C.ENEMIES).
static var beh := PackedInt32Array()
static var boss_like := PackedByteArray()
static var glow := PackedInt32Array()
static var summon_idx := PackedInt32Array()
static var _ready := false

const SEP_CAP := 24
## Velocidade desejada (comportamento) e quem anda neste tick, por índice de inimigo.
static var move_vx := PackedFloat64Array()
static var move_vz := PackedFloat64Array()
static var moving := PackedByteArray()

static func _ibuf(n: int) -> PackedInt32Array:
	var b := PackedInt32Array()
	b.resize(n)
	return b

static func ensure() -> void:
	if _ready: return
	C.ensure()
	var n := C.ENEMIES.size()
	beh.resize(n)
	boss_like.resize(n)
	glow.resize(n)
	summon_idx.resize(n)
	move_vx.resize(Stores.ENEMY_CAP)
	move_vz.resize(Stores.ENEMY_CAP)
	moving.resize(Stores.ENEMY_CAP)
	for i in n:
		var d: Dictionary = C.ENEMIES[i]
		beh[i] = BEHAVIORS.find(d.behavior)
		boss_like[i] = 1 if C.is_boss_like(d) else 0
		glow[i] = int(d.get("glow", -1))
		summon_idx[i] = int(C.ENEMY_INDEX[d.get("summons", "ghoul")])
	_ready = true

static func update_enemies(w, dt: float) -> void:
	ensure()
	var e: Stores.EnemyStore = w.enemies
	var p: Player = w.player
	var t: Terrain = w.terrain
	var B: Dictionary = C.B
	var kb_decay := exp(-7.0 * dt)
	var STILL: Dictionary = B.STILLNESS
	# lua de sangue, Coroa do Eclipse e frenesi das Mãos da Cova aceleram a horda
	var global_speed: float = (1.2 if w.blood_moon > 0 else 1.0) * Items.enemy_speed_mult(w) * (STILL.frenzySpeed if w.still_t >= STILL.graceSec else 1.0)
	var leash: float = B.SPAWN.leashDist
	var aura_speed: float = B.AFFIXES.aura.speed
	var climb: float = B.PLAYER.enemyClimb
	var ph := float(Terrain.PLAY_HALF)
	var hash: SpatialHash = w.hash
	var rng: Rng = w.rng
	var wtime: float = w.time
	var px := p.x
	var pz := p.z
	var pr := Player.PLAYER_RADIUS

	var alive := e.s.alive
	var typ := e.type
	var ex := e.x
	var ey := e.y
	var ez := e.z
	var epx := e.px
	var epy := e.py
	var epz := e.pz
	var flash := e.flash
	var atk := e.atkT
	var stt := e.stateT
	var est := e.state
	var buff := e.buffT
	var affix := e.affix
	var slow_t := e.slowT
	var slow_a := e.slowAmt
	var burn_t := e.burnT
	var burn_tick := e.burnTick
	var burn_dps := e.burnDps
	var burn_slot := e.burnSlot
	var phase := e.phase
	var elite := e.elite
	var speed := e.speed
	var radius := e.radius
	var kbx := e.kbx
	var kbz := e.kbz
	var dash_t := e.dashT
	var dvx := e.dvx
	var dvz := e.dvz
	var facing := e.facing
	var dmg := e.dmg

	var slots := e.s
	# o laço relê `count` a cada passo (como no TS): invocados neste tick também andam
	var i := -1
	while true:
		i += 1
		if i >= slots.count: break
		if not alive[i]: continue
		var ti := typ[i]
		var b := beh[ti]
		epx[i] = ex[i]
		epy[i] = ey[i]
		epz[i] = ez[i]
		flash[i] -= dt
		atk[i] -= dt
		stt[i] -= dt
		if buff[i] > 0: buff[i] -= dt
		if affix[i]:
			Scaling.update_affixes(w, i, dt)
			if not alive[i]: continue
		if slow_t[i] > 0:
			slow_t[i] -= dt
			if slow_t[i] <= 0: slow_a[i] = 0

		# Queimadura (dano a cada 0,5s, sem crítico).
		if burn_t[i] > 0:
			burn_t[i] -= dt
			burn_tick[i] -= dt
			if burn_tick[i] <= 0:
				burn_tick[i] = 0.5
				Combat.hit_enemy(w, i, burn_dps[i] * 0.5, burn_slot[i], 0, ex[i], ez[i], 0, 0, 0, false)
				if not alive[i]: continue
			if burn_t[i] <= 0: burn_dps[i] = 0

		var dx := px - ex[i]
		var dz := pz - ez[i]
		var dist := sqrt(dx * dx + dz * dz)
		if dist == 0.0: dist = 0.001
		dx /= dist
		dz /= dist

		# Inimigo muito para trás: reposiciona à frente do jogador.
		if dist > leash and not boss_like[ti]:
			var a := atan2(p.vx, p.vz) + rng.range_f(-0.8, 0.8)
			var d := rng.range_f(36, 44)
			var nx0 := clampf(px + sin(a) * d, -ph, ph)
			var nz0 := clampf(pz + cos(a) * d, -ph, ph)
			ex[i] = nx0; epx[i] = nx0
			ez[i] = nz0; epz[i] = nz0
			continue

		var mvx := dx
		var mvz := dz
		var speed_mul := 1.0

		if b == B_RANGED:
			var side := 1.0 if phase[i] > PI else -1.0
			if dist < 11:
				mvx = -dx
				mvz = -dz
			elif dist < 18:
				mvx = -dz * side
				mvz = dx * side
				speed_mul = 0.6
			if stt[i] <= 0 and dist < 22:
				stt[i] = 1.6 if elite[i] else 3.4
				var shots := 5 if elite[i] else 1
				var col := glow[ti] if glow[ti] >= 0 else 0xff4fa0
				for k in shots:
					var a := atan2(dx, dz) + (k - (shots - 1) / 2.0) * 0.22
					Combat.spawn_enemy_shot(w, ex[i], ey[i] + 1, ez[i], sin(a), cos(a), 10, dmg[i] * 0.6, col)
		elif b == B_CHARGER:
			if est[i] == 0 and stt[i] <= 0 and dist < 16 and dist > 3:
				est[i] = 1
				stt[i] = 0.45 if elite[i] else 0.65
				w.fx.sfx("growl")
			if est[i] == 1:
				speed_mul = 0.0
				flash[i] = 0.04 if sin(stt[i] * 40.0) > 0 else 0.0
				if stt[i] <= 0:
					var sp := speed[i] * 3.4
					dvx[i] = dx * sp
					dvz[i] = dz * sp
					dash_t[i] = 0.5
					est[i] = 0
					stt[i] = rng.range_f(3.2, 4.8)
		elif b == B_BLINKER:
			if stt[i] <= 0 and dist > 7 and dist < 45:
				stt[i] = 2.5 if elite[i] else rng.range_f(4, 6)
				var col := glow[ti] if glow[ti] >= 0 else 0xff2a6d
				w.fx.burst(ex[i], ey[i] + 1, ez[i], col, 10, 5)
				var a := rng.range_f(0, TAU)
				t.push_out(clampf(px + sin(a) * 4.5, -ph, ph), clampf(pz + cos(a) * 4.5, -ph, ph), radius[i])
				ex[i] = t.out_x; epx[i] = t.out_x
				ez[i] = t.out_z; epz[i] = t.out_z
				var hy := t.height(t.out_x, t.out_z)
				ey[i] = hy; epy[i] = hy
				atk[i] = 0.35
				w.fx.burst(t.out_x, ey[i] + 1, t.out_z, col, 14, 6)
				w.fx.sfx("blink")
				continue
		elif b == B_BOMBER:
			if est[i] == 0 and dist < 3.4:
				est[i] = 1
				stt[i] = 0.85
				Combat.spawn_area(w, Stores.AR_TELEGRAPH, ex[i], ez[i], 3.6, 0.2, 0.85, 0, -1, 0xff5722, { "art": int(C.VFX.SLAM) })
				w.fx.sfx("warn")
			if est[i] == 1:
				speed_mul = 0.0
				flash[i] = 0.05 if sin(stt[i] * 40.0) > 0 else 0.0
				if stt[i] <= 0:
					_explode_bomber(w, i)
					continue
		elif b == B_FLYER:
			var s := sin(wtime * 3.0 + phase[i])
			mvx = dx + -dz * s * 0.6
			mvz = dz + dx * s * 0.6
		elif b == B_SUMMONER:
			if dist < 15:
				mvx = -dx
				mvz = -dz
				speed_mul = 0.8
			elif dist < 22: speed_mul = 0.0
			if stt[i] <= 0:
				stt[i] = 3.0 if elite[i] else 6.0
				var cnt := 6 if elite[i] else 3
				var sid := summon_idx[ti]
				for k in cnt:
					var a := rng.range_f(0, TAU)
					Combat.spawn_enemy(w, sid, ex[i] + sin(a) * 2.0, ez[i] + cos(a) * 2.0)
				w.fx.burst(ex[i], ey[i] + 1.5, ez[i], int(C.ENEMIES[ti].color), 10, 5)

		var vx: float
		var vz: float
		if dash_t[i] > 0:
			dash_t[i] -= dt
			vx = dvx[i]
			vz = dvz[i]
		else:
			var ml := sqrt(mvx * mvx + mvz * mvz)
			if ml == 0.0: ml = 1.0
			var sp := speed[i] * speed_mul * (1.0 - slow_a[i]) * global_speed * (aura_speed if buff[i] > 0 else 1.0)
			vx = (mvx / ml) * sp
			vz = (mvz / ml) * sp

		move_vx[i] = vx
		move_vz[i] = vz
		moving[i] = 1

	if HordeCore.available():
		HordeCore.move_enemies(w, dt, kb_decay, climb, wtime)
	else:
		_move_enemies(w, dt, kb_decay, climb, wtime)

	# Dano de contato (depois de todos andarem).
	var radius2 := e.radius
	i = -1
	while true:
		i += 1
		if i >= e.s.count: break
		if not moving[i]: continue
		moving[i] = 0
		if not e.s.alive[i] or e.atkT[i] > 0: continue
		var ti := e.type[i]
		var pdx := px - e.x[i]
		var pdz := pz - e.z[i]
		var r := radius2[i]
		var rr := r + pr
		if pdx * pdx + pdz * pdz < rr * rr and absf(p.y - e.y[i]) < 2.0 + r:
			e.atkT[i] = 1
			if beh[ti] == B_BOMBER:
				_explode_bomber(w, i)
				continue
			Combat.damage_player(w, e.dmg[i], C.ENEMIES[ti].name, e.elite[i] >= 1 or boss_like[ti] == 1)

## Movimento (src/game/enemies.ts → moveEnemies): separação contra as posições do começo do tick
## (px/pz), empurrão, escalada, obstáculos e altura. Versão GDScript; HordeCore faz o mesmo em C++.
static func _move_enemies(w, dt: float, kb_decay: float, climb: float, wtime: float) -> void:
	var e: Stores.EnemyStore = w.enemies
	var t: Terrain = w.terrain
	var hash: SpatialHash = w.hash
	var alive := e.s.alive
	var typ := e.type
	var ex := e.x
	var ey := e.y
	var ez := e.z
	var epx := e.px
	var epz := e.pz
	var radius := e.radius
	var kbx := e.kbx
	var kbz := e.kbz
	var facing := e.facing
	var phase := e.phase
	var ph := float(Terrain.PLAY_HALF)
	var hts := t.heights
	var hn := t.n
	var hmax := hn - 1.001
	var mhalf := float(Terrain.MAP_HALF)
	var grid := t.grid
	var gcell := float(t.grid_cell)
	var gcols := t.grid_cols
	var h_head := hash.head
	var h_next := hash.next
	var h_minx := hash.min_x
	var h_minz := hash.min_z
	var h_inv := hash.inv
	var h_cols := hash.cols
	var h_rows := hash.rows
	var mv := moving
	var wvx := move_vx
	var wvz := move_vz
	for i in e.s.count:
		if not mv[i] or not alive[i]: continue
		var flyer := beh[typ[i]] == B_FLYER
		var vx := wvx[i]
		var vz := wvz[i]
		var r := radius[i]
		var xi := ex[i]
		var zi := ez[i]
		# SpatialHash.query(xi, zi, r * 2 + 0.6) com limite de 24, fundido com a separação
		var sx := 0.0
		var sz := 0.0
		var qr := r * 2.0 + 0.6
		var qx0 := maxi(0, int(floor((xi - qr - h_minx) * h_inv)))
		var qx1 := mini(h_cols - 1, int(floor((xi + qr - h_minx) * h_inv)))
		var qz := maxi(0, int(floor((zi - qr - h_minz) * h_inv)))
		var qz1 := mini(h_rows - 1, int(floor((zi + qr - h_minz) * h_inv)))
		var seen := 0
		while qz <= qz1 and seen < SEP_CAP:
			var qc := qz * h_cols + qx0
			var qce := qz * h_cols + qx1
			while qc <= qce and seen < SEP_CAP:
				var j := h_head[qc]
				while j >= 0:
					if seen >= SEP_CAP: break
					seen += 1
					if j != i and alive[j]:
						var ox := xi - epx[j]
						var oz := zi - epz[j]
						var mn := r + radius[j]
						var d2 := ox * ox + oz * oz
						if d2 < mn * mn and d2 >= 1e-6:
							var d := sqrt(d2)
							var push := (mn - d) / mn
							sx += (ox / d) * push
							sz += (oz / d) * push
					j = h_next[j]
				qc += 1
			qz += 1
		vx += sx * 6.0 + kbx[i]
		vz += sz * 6.0 + kbz[i]
		kbx[i] *= kb_decay
		kbz[i] *= kb_decay

		var nx := xi + vx * dt
		var nz := zi + vz * dt
		# Inimigos escalam penhascos, mas devagar.
		if not flyer:
			var sl := sqrt((nx - xi) * (nx - xi) + (nz - zi) * (nz - zi))
			if sl > 1e-5:
				var h1 := _h(hts, hn, hmax, mhalf, nx, nz)
				var h0 := _h(hts, hn, hmax, mhalf, xi, zi)
				if (h1 - h0) / sl > 1.0:
					nx = xi + (nx - xi) * climb
					nz = zi + (nz - zi) * climb
			# Terrain.push_out só quando a célula da grade tem obstáculos
			var gx := int(floor((nx + mhalf) / gcell))
			var gz := int(floor((nz + mhalf) / gcell))
			if gx >= 0 and gz >= 0 and gx < gcols and gz < gcols and (grid[gz * gcols + gx] as PackedInt32Array).size() > 0:
				if t.push_out(nx, nz, r):
					nx = t.out_x
					nz = t.out_z
		ex[i] = clampf(nx, -ph, ph)
		ez[i] = clampf(nz, -ph, ph)
		var gh := _h(hts, hn, hmax, mhalf, ex[i], ez[i])
		ey[i] = gh + FLY_HEIGHT + sin(wtime * 2.0 + phase[i]) * 0.4 if flyer else gh
		if vx * vx + vz * vz > 0.05: facing[i] = atan2(vx, vz)

## Terrain.height com o array em mãos.
static func _h(hts: PackedFloat32Array, hn: int, hmax: float, mhalf: float, x: float, z: float) -> float:
	var fx := x + mhalf
	var fz := z + mhalf
	if fx < 0.0: fx = 0.0
	elif fx > hmax: fx = hmax
	if fz < 0.0: fz = 0.0
	elif fz > hmax: fz = hmax
	var ix := int(fx)
	var iz := int(fz)
	var tx := fx - ix
	var tz := fz - iz
	var hi := iz * hn + ix
	var a := hts[hi]
	var b := hts[hi + 1]
	var c := hts[hi + hn]
	return a + (b - a) * tx + (c - a) * tz + (a - b - c + hts[hi + hn + 1]) * tx * tz

static func _explode_bomber(w, i: int) -> void:
	var e: Stores.EnemyStore = w.enemies
	var p: Player = w.player
	var x := e.x[i]
	var z := e.z[i]
	var r := 6.0 if e.elite[i] else 3.6
	if Js.hypot(p.x - x, p.z - z) < r + Player.PLAYER_RADIUS: Combat.damage_player(w, e.dmg[i], "explosão de Cadáver Inchado")
	w.fx.burst(x, e.y[i] + 0.5, z, 0xa4c639, 28, 10)
	w.fx.sfx("explode")
	w.fx.shake(0.4)
	Combat.kill_enemy(w, i, -1, true)
