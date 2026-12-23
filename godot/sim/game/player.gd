class_name Player
extends RefCounted
## Jogador e sua física (src/game/player.ts).

const PLAYER_RADIUS := 0.6

## Entrada de um tick.
class InputFrame:
	## Direção desejada no mundo (comprimento <= 1).
	var mx := 0.0
	var mz := 0.0
	var jump := false
	var jump_held := false
	var dash := false
	var dash_held := false
	## Tecla de deslizar segurada (segurar o dash também desliza).
	var slide_held := false
	var interact := false
	## Habilidade ativa do herói.
	var ability := false
	## Direção para onde a câmera olha (mira manual).
	var aim_x := 0.0
	var aim_z := 1.0

static var EMPTY_INPUT := InputFrame.new()

var x := 0.0
var y := 0.0
var z := 0.0
var px := 0.0
var py := 0.0
var pz := 0.0
var vx := 0.0
var vy := 0.0
var vz := 0.0
var on_ground := true
var sliding := false
## Tecla de deslizar segurada no chão: agachado (deslizando ou andando devagar).
var crouched := false
var facing := 0.0
var hp: float
var level := 1
var xp := 0.0
var xp_next: float
var gold := 0.0
var kills := 0
var dash_cd := 0.0
var dash_t := 0.0
var iframes := 0.0
var jump_buffer := 0.0
var coyote := 0.0
## Tempo no chão desde o último pouso (s). Começa alto: o primeiro pulo não espera a trava.
var ground_t := 99.0
## Pulos encadeados seguidos (pouso → pulo dentro de PLAYER.chainWindow).
var chain := 0
## Velocidade vertical no último pouso (para a câmera).
var land_vy := 0.0
var jump_cut_armed := false
## Pulos extras no ar (Megabonk: stat "Extra Jumps", base 0) e quantos restam até pousar.
var extra_jumps := 0
var air_jumps := 0
## Multiplicador da altura do pulo (Megabonk: "Jump Height"); a velocidade sobe com a raiz.
var jump_mult := 1.0
## Velocidade vertical do chão sob os pés no último passo (m/s): vira impulso na crista.
var rise_vy := 0.0
var slide_armed := true
var hurt_flash := 0.0
var weapons: Array = []  ## Weapons.WeaponInst
## Passivas: { id, level, maxLevel }
var passives: Array = []
var rerolls := 0
var banishes := 0
var skips := 0
var revives := 0
var char: Dictionary
var stats: Stats

## Pulo extra: força relativa ao pulo do chão e altura mínima do chão para valer (abaixo disso, buffer).
const AIR_JUMP_MULT := 0.9
const AIR_JUMP_GROUND_GAP := 0.8

func _init(c: Dictionary, st: Stats, xpn: float) -> void:
	char = c
	stats = st
	hp = st.get_stat("maxHp")
	xp_next = xpn

func speed2d() -> float:
	return Js.hypot(vx, vz)

## 'chão' | 'ar' | 'deslize' | 'agachado'
func move_state() -> String:
	if not on_ground: return "ar"
	return "deslize" if sliding else ("agachado" if crouched else "chão")

## Aproxima a velocidade horizontal de (tx, tz) com aceleração linear máxima `a`·dt.
func _approach(tx: float, tz: float, a: float) -> void:
	var dx := tx - vx
	var dz := tz - vz
	var d := Js.hypot(dx, dz)
	if d <= a:
		vx = tx
		vz = tz
	else:
		vx += (dx / d) * a
		vz += (dz / d) * a

static func update(w, input: InputFrame, dt: float) -> void:
	var p: Player = w.player
	var t: Terrain = w.terrain
	var P: Dictionary = C.B.PLAYER
	var GRAVITY: float = C.B.JUMP_GRAVITY
	var JUMP_V: float = C.B.JUMP_VELOCITY
	var CLIFF_GRADE: float = P.cliffGrade
	var UPHILL_SLOW_FROM: float = P.uphillSlowFrom
	var spd := p.stats.get_stat("moveSpeed")
	p.px = p.x
	p.py = p.y
	p.pz = p.z
	p.dash_cd -= dt
	p.dash_t -= dt
	p.iframes -= dt
	p.jump_buffer -= dt
	p.coyote -= dt
	p.hurt_flash -= dt

	var mx := input.mx
	var mz := input.mz
	var ml := Js.hypot(mx, mz)
	if ml > 1.0:
		mx /= ml
		mz /= ml

	if input.jump: p.jump_buffer = P.jumpBuffer
	if p.on_ground: p.ground_t += dt

	if input.dash and p.dash_cd <= 0.0:
		var dx := mx
		var dz := mz
		if Js.hypot(dx, dz) < 0.1:
			dx = sin(p.facing)
			dz = cos(p.facing)
		var l := Js.hypot(dx, dz)
		if l == 0.0: l = 1.0
		var dash_speed := maxf(spd * P.dashSpeedMult, p.speed2d())
		p.vx = (dx / l) * dash_speed
		p.vz = (dz / l) * dash_speed
		p.dash_t = P.dashTime
		p.dash_cd = p.char.dashCooldown
		p.iframes = maxf(p.iframes, P.dashIframes)
		w.fx.sfx("dash")

	# Pulo: só depois da trava pós-pouso (no chão) ou dentro do coyote time (saiu da borda).
	var can_jump: bool = (p.on_ground and p.ground_t >= P.jumpLockout) or (not p.on_ground and p.coyote > 0.0)
	if p.jump_buffer > 0.0 and can_jump:
		p.chain = p.chain + 1 if (p.on_ground and p.ground_t <= P.chainWindow and p.chain > 0) else 1
		# impulso perpendicular ao terreno: na descida o pulo lança para frente
		if p.on_ground:
			var gx := t.grad_x(p.x, p.z)
			var gz := t.grad_z(p.x, p.z)
			var nl := sqrt(gx * gx + gz * gz + 1.0)
			p.vx -= (gx / nl) * JUMP_V * P.slopeJump
			p.vz -= (gz / nl) * JUMP_V * P.slopeJump
		if not p.sliding:
			p.vx *= 1.0 + P.jumpBoost
			p.vz *= 1.0 + P.jumpBoost
		p.vy = JUMP_V if p.jump_mult == 1.0 else JUMP_V * sqrt(p.jump_mult)
		p.on_ground = false
		p.crouched = false
		p.coyote = 0.0
		p.jump_buffer = 0.0
		p.jump_cut_armed = true
		w.fx.sfx("jump")
		Items.on_item_jump(w)
	# Pulo extra no ar: aperto novo, sem coyote, e longe do chão (perto dele vale o buffer do
	# pulo normal, para não gastar o pulo extra no bunny hop). Mantém a velocidade horizontal.
	elif input.jump and not p.on_ground and p.coyote <= 0.0 and p.air_jumps > 0 \
			and not (p.vy < 0.0 and p.y - t.height(p.x, p.z) < AIR_JUMP_GROUND_GAP):
		p.air_jumps -= 1
		p.vy = maxf(p.vy, JUMP_V * sqrt(p.jump_mult) * AIR_JUMP_MULT)
		p.jump_buffer = 0.0
		p.jump_cut_armed = true
		w.fx.sfx("jump")
		w.fx.burst(p.x, p.y + 0.2, p.z, 0xe0f7fa, 10, 4)
		Items.on_item_jump(w)
	if p.on_ground and p.ground_t > P.chainWindow: p.chain = 0

	var slide_key := input.slide_held or input.dash_held
	if not slide_key: p.slide_armed = true
	var was_sliding := p.sliding
	# Agachado = tecla segurada no chão. Rápido, desliza; devagar (ou ao fim do deslize), anda
	# agachado. O deslize só começa acima de slideEnterSpeed, então o fim dele não oscila com a corrida.
	p.crouched = p.on_ground and slide_key and p.dash_t <= 0.0
	p.sliding = p.crouched and p.speed2d() > spd * (P.slideMinSpeed if was_sliding else P.slideEnterSpeed)
	# agachar devagar gasta o impulso: ganhar velocidade depois (encosta) não dá o impulso de entrada
	if p.crouched and not p.sliding: p.slide_armed = false
	if p.sliding and p.slide_armed:
		# impulso de entrada: só uma vez por aperto
		p.slide_armed = false
		var s := p.speed2d()
		var target: float = spd * P.slideBoost
		if s < target:
			p.vx *= target / s
			p.vz *= target / s

	if p.dash_t > 0.0:
		pass # mantém a velocidade do dash
	elif p.on_ground:
		if p.sliding:
			# perda linear no plano até a velocidade agachado; o declive acelera (ou freia na subida)
			var s := p.speed2d()
			var ux := p.vx / s
			var uz := p.vz / s
			s = maxf(minf(s, spd * P.crouchSpeed), s - spd * P.slideDecay * dt)
			var along := -(t.grad_x(p.x, p.z) * ux + t.grad_z(p.x, p.z) * uz)
			s = maxf(0.0, s + along * P.slideSlopeAccel * dt)
			# virar deslizando: gira devagar e perde velocidade
			if mx * mx + mz * mz > 0.01:
				var da := atan2(ux * mz - uz * mx, ux * mx + uz * mz)
				var turn := Js.sign(da) * minf(absf(da), P.slideTurnRate * dt)
				var c := cos(turn)
				var sn := sin(turn)
				var nx := ux * c - uz * sn
				uz = ux * sn + uz * c
				ux = nx
				s *= 1.0 - P.slideTurnLoss * absf(turn)
			p.vx = ux * s
			p.vz = uz * s
		elif p.crouched:
			# agachado: anda devagar, com pouca aceleração
			var cs: float = spd * P.crouchSpeed
			var moving := mx * mx + mz * mz > 0.01
			p._approach(mx * cs, mz * cs, (P.crouchAccel if moving else P.slideDecay) * spd * dt)
			# encosta íngreme: escorrega morro abaixo (passando de slideEnterSpeed, vira deslize)
			var gx := t.grad_x(p.x, p.z)
			var gz := t.grad_z(p.x, p.z)
			var gl := Js.hypot(gx, gz)
			if gl > P.crouchSlopeGrade:
				var a: float = gl * P.slideSlopeAccel * dt
				p.vx -= (gx / gl) * a
				p.vz -= (gz / gl) * a
		else:
			# aceleração linear até a corrida; acima dela o atrito tira o excedente
			var s := p.speed2d()
			var acc: float = P.groundDecel if s > spd else (P.groundAccel if mx * mx + mz * mz > 0.01 else P.groundDecel)
			p._approach(mx * spd, mz * spd, acc * spd * dt)
	elif mx * mx + mz * mz > 0.01:
		var wl := Js.hypot(mx, mz)
		var wx := mx / wl
		var wz := mz / wl
		var wish := spd * minf(1.0, wl)
		var s := p.speed2d()
		# Ar 1: perto da direção desejada, a trajetória acompanha o giro e cada radiano soma velocidade.
		if s > 0.1:
			var ux := p.vx / s
			var uz := p.vz / s
			var da := atan2(ux * wz - uz * wx, ux * wx + uz * wz)
			if absf(da) <= P.airSteerMaxAngle:
				var turn := Js.sign(da) * minf(absf(da), P.airTurnRate * dt)
				var c := cos(turn)
				var sn := sin(turn)
				s += P.airTurnGain * spd * absf(turn)
				# o arrasto só age enquanto a trajetória gira
				var over := s / spd
				var rate := absf(turn) / dt
				var turning := minf(minf(1.0, rate / P.airDragFullAt), P.airDragFadeFrom / maxf(rate, 1e-6))
				if over > 1.0: s = maxf(spd, s - P.airDrag * pow(over - 1.0, P.airDragPow) * turning * spd * dt)
				p.vx = (ux * c - uz * sn) * s
				p.vz = (ux * sn + uz * c) * s
		# Ar 2: aceleração na direção desejada só até a projeção chegar à corrida.
		var add := wish - (p.vx * wx + p.vz * wz)
		if add > 0.0:
			var a := minf(add, P.airAccel * (P.crouchAirAccel if slide_key else 1.0) * wish * dt)
			p.vx += wx * a
			p.vz += wz * a
	else:
		# sem input no ar: freia
		var s := p.speed2d()
		if s > 0.0:
			var k := maxf(0.0, s - P.airIdleDecel * spd * dt) / s
			p.vx *= k
			p.vz *= k

	var cap: float = spd * P.speedCapMult
	var s2 := p.speed2d()
	if s2 > cap:
		p.vx *= cap / s2
		p.vz *= cap / s2

	# Encostas: subida forte desacelera; penhasco bloqueia a caminhada.
	var mvx := p.vx * dt
	var mvz := p.vz * dt
	var step_len := Js.hypot(mvx, mvz)
	if step_len > 1e-5:
		var h0 := t.height(p.x, p.z)
		var h1 := t.height(p.x + mvx, p.z + mvz)
		var grade := (h1 - h0) / step_len
		var blocked := grade > CLIFF_GRADE if p.on_ground else h1 > p.y + 0.25
		if blocked:
			# remove a componente morro acima e mantém o deslize lateral ao longo da parede
			var gx := t.grad_x(p.x, p.z)
			var gz := t.grad_z(p.x, p.z)
			var gl := Js.hypot(gx, gz)
			if gl == 0.0: gl = 1.0
			gx /= gl
			gz /= gl
			var vn := p.vx * gx + p.vz * gz
			if vn > 0.0:
				p.vx -= vn * gx
				p.vz -= vn * gz
			mvx = p.vx * dt
			mvz = p.vz * dt
			var ml2 := Js.hypot(mvx, mvz)
			if ml2 == 0.0: ml2 = 1.0
			if (t.height(p.x + mvx, p.z + mvz) - h0) / ml2 > CLIFF_GRADE:
				mvx = 0.0
				mvz = 0.0
		elif p.on_ground and grade > UPHILL_SLOW_FROM:
			var k := maxf(0.5, 1.0 - (grade - UPHILL_SLOW_FROM) * 0.6)
			mvx *= k
			mvz *= k
	var nx := p.x + mvx
	var nz := p.z + mvz
	if t.push_out(nx, nz, PLAYER_RADIUS, p.y + P.stepUp):
		var cx := t.out_x - nx
		var cz := t.out_z - nz
		var cl := Js.hypot(cx, cz)
		if cl > 1e-5:
			var ux := cx / cl
			var uz := cz / cl
			var vn := p.vx * ux + p.vz * uz
			if vn < 0.0:
				p.vx -= vn * ux
				p.vz -= vn * uz
	var ph := float(Terrain.PLAY_HALF)
	p.x = maxf(-ph, minf(ph, t.out_x))
	p.z = maxf(-ph, minf(ph, t.out_z))

	# Vertical.
	var h := t.floor_at(p.x, p.z, p.y + P.stepUp)
	var rise := p.rise_vy
	p.rise_vy = 0.0
	if p.on_ground:
		# crista da subida: rápido, o chão "foge" dos pés e o herói decola com a velocidade da rampa
		var flies: bool = rise > P.launchVy and p.speed2d() > spd * P.launchSpeed and h < p.y + (rise * 0.5 - GRAVITY * dt) * dt
		if flies:
			p.vy = minf(rise, JUMP_V * P.launchMax)
			p.on_ground = false
			p.crouched = false
		elif p.y - h < 0.7 and p.vy <= 0.0:
			p.rise_vy = (h - p.y) / dt if h - p.y < 0.4 else 0.0
			p.y = h
			p.vy = 0.0
		else:
			p.on_ground = false
			p.crouched = false
			p.coyote = P.coyoteTime
	if not p.on_ground:
		# pulo variável: soltar a tecla na subida corta o impulso (uma vez por pulo)
		if p.jump_cut_armed and not input.jump_held and p.vy > 0.0:
			p.vy *= P.jumpCut
			p.jump_cut_armed = false
		var g := GRAVITY
		if p.vy < 0.0: g *= P.fallGravity
		if absf(p.vy) < P.apexBand * JUMP_V: g *= P.apexGravity
		p.vy -= g * dt
		p.y += p.vy * dt
		if p.y <= h:
			p.y = h
			p.land_vy = p.vy
			p.vy = 0.0
			p.jump_cut_armed = false
			p.on_ground = true
			p.ground_t = 0.0
			p.crouched = slide_key
			p.air_jumps = p.extra_jumps

	if p.speed2d() > 0.5: p.facing = atan2(p.vx, p.vz)

	# Adaga de Prata: no dash (versão clássica) ou, na versão sem dash, no deslize
	if (p.dash_t > 0.0 or (w.megabonk and p.sliding)) and w.relic == "silver_dagger": Abilities.silver_dagger(w)
	if input.ability: Abilities.use_ability(w)

	var regen := p.stats.get_stat("regen")
	if regen > 0.0 and w.challenge != "no_heal": p.hp = minf(p.stats.get_stat("maxHp"), p.hp + regen * dt)
