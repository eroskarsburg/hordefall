class_name Spawner
extends RefCounted
## Ondas por tempo, eventos programados do ato, diretor de dificuldade e Mãos da Cova
## (src/game/spawner.ts).

var acc := 0.0
var event_idx := 0
var director := 1.0
var _director_t := 0.0
var meteors := 0
var _meteor_t := 0.0
var _haunt_acc := 0.0
var _haunt_tier := 0
var _warned_idx := -1
var _hands_t := 0.0
var _clear_t := 0.0
## Para testes/performance: força N inimigos simultâneos.
var stress_target := 0
## Saída de ring_pos.
var rx := 0.0
var rz := 0.0

## Desliga o spawner (testes de habilidades com alvos fixos).
var disabled := false

func update(w, dt: float) -> void:
	if disabled: return
	var B: Dictionary = C.B
	var t: float = w.time
	# a arena final não tem eventos: é só o chefe (e uma horda rala)
	var events: Array = [] if w.arena else w.stage_def.events
	while event_idx < events.size() and t >= events[event_idx].at:
		event_idx += 1
		run_event(w, events[event_idx - 1])

	# Aviso antecipado dos grandes inimigos: sino + mensagem alguns segundos antes.
	for k in range(event_idx, events.size()):
		var ev: Dictionary = events[k]
		if ev.at - t > B.BOSS_WARNING_SEC: break
		if k <= _warned_idx: continue
		if ev.type == "villain" or ev.type == "miniboss" or ev.type == "boss":
			_warned_idx = k
			w.boss_warning = B.BOSS_WARNING_SEC
			w.fx.toast("O chão treme. Algo enorme se aproxima…" if ev.type == "boss" else "Um sino distante toca. Algo vem atrás de você…", "warn")
			w.fx.sfx("bell")
		elif ev.type == "horde":
			_warned_idx = k
			w.fx.toast("O chão vibra… um enxame se aproxima.", "warn")
			w.fx.sfx("bell")

	# Enxame Final: assombrações em marcos (+1, +6, +12 min), cada marco mais forte.
	if w.endless:
		var es: float = w.endless_sec()
		var haunt_at: Array = B.RUN.hauntAtSec
		var tier := 0
		while tier < haunt_at.size() and es >= haunt_at[tier]: tier += 1
		if tier > _haunt_tier:
			_haunt_tier = tier
			w.fx.toast("As assombrações chegaram." if tier == 1 else ("As assombrações ficam mais fortes!" if tier == 2 else "ASSOMBRAÇÕES RUBRAS!"), "boss")
			w.fx.sfx("bell")
		if tier > 0:
			_haunt_acc += B.RUN.hauntRate[tier - 1] * dt
			var ghost: int = C.ENEMY_INDEX["ember_wraith" if w.stage == 2 else "shade"]
			while _haunt_acc >= 1:
				_haunt_acc -= 1
				ring_pos(w, B.SPAWN.ringMin * 0.8, B.SPAWN.ringMax * 0.8)
				Combat.spawn_enemy(w, ghost, rx, rz, 1 if w.rng.next() < B.RUN.hauntElite[tier - 1] else 0)

	# Diretor: alivia quando o jogador está mal; aperta quando o DPS passa da linha de poder.
	_director_t -= dt
	if _director_t <= 0:
		_director_t = 1
		var D: Dictionary = B.DIRECTOR
		var p: Player = w.player
		var ratio := p.hp / p.stats.get_stat("maxHp")
		var sat: float = w.enemies.s.alive_count / maxf(1.0, C.segment_at(t / 60.0, w.stage_def.waves).maxAlive)
		var target := 1.0
		if ratio < D.lowHp: target = D.rateMin
		_clear_t = _clear_t + 1 if sat < D.clearFrac else 0.0
		if ratio < D.lowHp: target = D.rateMin
		elif t / 60.0 >= D.activeFromMin and _clear_t >= D.clearHoldSec and ratio > D.highHp and w.bosses.size() == 0:
			target = D.rateMax
		director += (target - director) * D.lerpPerSec

	_update_meteors(w, dt)
	_update_hands(w, dt)

	var seg := C.segment_at(t / 60.0, w.stage_def.waves)
	# Campeões (minichefes) periódicos: elite de 2 afixos com vida de minichefe
	var CH: Dictionary = B.CHAMPION
	if CH.enabled and t >= w.champion_t and w.bosses.size() == 0:
		w.champion_t = t + CH.everySec
		var heavy: Dictionary = seg.mix[0]
		for m in seg.mix:
			if C.ENEMY_BY_ID[m.id].hp > C.ENEMY_BY_ID[heavy.id].hp: heavy = m
		ring_pos(w, 24, 30)
		var ci := Combat.spawn_enemy(w, C.ENEMY_INDEX[heavy.id], rx, rz, 2)
		if ci >= 0:
			w.fx.toast("Um CAMPEÃO surgiu: %s %s" % [C.ENEMY_BY_ID[heavy.id].name, Scaling.affix_label(w.enemies.affix[ci])], "boss")
			w.fx.sfx("bell")

	var rate: float = seg.rate * director * Scaling.adaptive_for(w, "rate") * (1.0 + w.curse * B.SPAWN.cursePerStack.rate) * (1.4 if w.blood_moon > 0 else 1.0) * (1.0 + w.nightmare * B.NIGHTMARE.rate + w.difficulty * 0.5)
	if w.endless: rate *= 1.0 + w.endless_sec() / B.ENDLESS.rateRampSec
	if w.bosses.size() > 0: rate *= B.SPAWN.bossAliveRate
	if w.horde_t > 0: rate *= B.RUN.horde.rateMult
	if w.arena and not w.endless: rate *= B.SPAWN.arenaRate
	var max_alive := mini(Stores.ENEMY_CAP - 80, int(floor(seg.maxAlive * (1.0 + w.curse * B.SPAWN.cursePerStack.maxAlive))))
	if stress_target > 0:
		max_alive = mini(Stores.ENEMY_CAP - 80, stress_target)
		rate = 400
	acc += rate * dt
	var weights := []
	for m in seg.mix: weights.append(m.w)
	while acc >= 1:
		acc -= 1
		if w.enemies.s.alive_count >= max_alive:
			acc = 0
			break
		var m: Dictionary = seg.mix[Rng.weighted_index(weights, w.rng.next())]
		ring_pos(w, B.SPAWN.ringMin, B.SPAWN.ringMax)
		Combat.spawn_enemy(w, C.ENEMY_INDEX[m.id], rx, rz)

## Mãos da Cova: quem fica parado é puxado pela terra.
func _update_hands(w, dt: float) -> void:
	var S: Dictionary = C.B.STILLNESS
	if w.still_t < S.graceSec:
		_hands_t = 0
		return
	_hands_t -= dt
	if _hands_t > 0: return
	_hands_t = S.interval
	var p: Player = w.player
	if not w.hands_warned:
		w.hands_warned = true
		w.fx.toast("A terra puxa quem fica parado! Mexa-se!", "boss")
	Combat.spawn_area(w, Stores.AR_TELEGRAPH, p.x, p.z, S.radiusHit, 0.2, S.telegraph, p.stats.get_stat("maxHp") * S.dmgPctMaxHp, -1, 0x8d6e63, { "src": Stores.AS_HANDS, "art": int(C.VFX.HANDS) })
	w.fx.sfx("growl")

## Ponto num anel em volta do jogador (resultado em rx/rz). `angle` NAN = sorteado.
func ring_pos(w, dmin: float, dmax: float, angle: float = NAN) -> void:
	var p: Player = w.player
	var a: float = w.rng.range_f(0, TAU) if is_nan(angle) else angle
	var d: float = w.rng.range_f(dmin, dmax)
	var ph := float(Terrain.PLAY_HALF)
	var x := clampf(p.x + sin(a) * d, -ph + 1, ph - 1)
	var z := clampf(p.z + cos(a) * d, -ph + 1, ph - 1)
	var t: Terrain = w.terrain
	t.push_out(x, z, 1.2)
	rx = t.out_x
	rz = t.out_z

func run_event(w, ev: Dictionary) -> void:
	var loud: bool = ev.type == "boss" or ev.type == "miniboss" or ev.type == "villain" or ev.type == "bloodmoon"
	if ev.get("message", ""): w.fx.toast(ev.message, "boss" if loud else "warn")
	var count := int(ev.get("count", 1))
	var idx: int = C.ENEMY_INDEX[ev.enemy] if ev.has("enemy") else -1
	var p: Player = w.player
	match ev.type:
		"villain":
			ring_pos(w, 30, 36)
			spawn_villain(w, idx, rx, rz)
		"bloodmoon":
			w.blood_moon = maxf(w.blood_moon, ev.get("duration", 60.0))
			w.fx.sfx("bell")
		"fog":
			w.fog_t = maxf(w.fog_t, ev.get("duration", 45.0))
		"graves":
			var graves: Array = w.terrain.graves_near(p.x, p.z, 45, count)
			for g in graves:
				var a: float = w.rng.range_f(0, TAU)
				var x: float = g.x + sin(a) * (g.r + 1)
				var z: float = g.z + cos(a) * (g.r + 1)
				Combat.spawn_enemy(w, idx, x, z)
				w.fx.burst(x, w.terrain.height(x, z) + 0.3, z, 0x4e342e, 6, 4)
			for k in range(graves.size(), count):
				ring_pos(w, 18, 30)
				Combat.spawn_enemy(w, idx, rx, rz)
			w.fx.sfx("bell")
		"swarm":
			var a0: float = w.rng.range_f(0, TAU)
			for k in count:
				var a: float = a0 + (k % 2) * PI + w.rng.range_f(-0.5, 0.5)
				ring_pos(w, 32, 42, a)
				Combat.spawn_enemy(w, idx, rx, rz)
		"ring":
			var ph := float(Terrain.PLAY_HALF)
			for k in count:
				var a := (float(k) / count) * TAU
				Combat.spawn_enemy(w, idx, clampf(p.x + sin(a) * 26, -ph, ph), clampf(p.z + cos(a) * 26, -ph, ph))
		"rush":
			var a: float = w.rng.range_f(0, TAU)
			for k in count:
				ring_pos(w, 38, 46, a + w.rng.range_f(-0.35, 0.35))
				Combat.spawn_enemy(w, idx, rx, rz)
		"horde":
			# enxame: chega de todos os lados de uma vez e a taxa de spawn sobe por alguns segundos
			var a0: float = w.rng.range_f(0, TAU)
			for k in count:
				var a: float = a0 + (k % 4) * (PI / 2) + w.rng.range_f(-0.4, 0.4)
				ring_pos(w, 30, 42, a)
				Combat.spawn_enemy(w, idx, rx, rz)
			w.horde_t = C.B.RUN.horde.sec
			w.fx.sfx("growl")
			w.fx.shake(0.6)
		"elite":
			for k in count:
				ring_pos(w, 28, 34)
				Combat.spawn_enemy(w, idx, rx, rz, 1)
		"meteors":
			meteors += count
			_meteor_t = 0
		"miniboss", "boss":
			ring_pos(w, 26, 30)
			spawn_villain(w, idx, rx, rz)

func spawn_villain(w, idx: int, x: float, z: float) -> int:
	var i := Combat.spawn_enemy(w, idx, x, z)
	var b: String = C.ENEMIES[idx].behavior
	if i >= 0: w.add_boss(i, "boss" if b == "boss" else ("miniboss" if b == "miniboss" else "villain"))
	w.fx.sfx("boss")
	w.fx.shake(1)
	return i

func _update_meteors(w, dt: float) -> void:
	if meteors <= 0: return
	_meteor_t -= dt
	if _meteor_t > 0: return
	_meteor_t = 0.45
	meteors -= 1
	var p: Player = w.player
	var a: float = w.rng.range_f(0, TAU)
	var d: float = 0.0 if w.rng.next() < 0.35 else w.rng.range_f(3, 14)
	var x := p.x + sin(a) * d + p.vx * 0.6
	var z := p.z + cos(a) * d + p.vz * 0.6
	var dmg: float = 14.0 * (1.0 + w.time / 600.0) * w.stage_def.dmgMult
	Combat.spawn_area(w, Stores.AR_TELEGRAPH, x, z, 3.6, 0.2, 1.4, dmg, -1, 0xff3d00, { "hurtsEnemies": true, "src": Stores.AS_METEOR, "art": int(C.VFX.METEOR) })
