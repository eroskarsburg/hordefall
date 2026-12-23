class_name ClipHeroView
extends HeroView
## Animação dos heróis com clipes próprios (lote 1: Capivarão, Pombo, Renato e Múmia). Cada GLB traz
## run, jump_*, slide_*, idle, idle_fidget, attack_*, hit, death, victory (e block no Capivarão), em
## poses "em degraus" (15 por segundo). Uma camada de base toca o corpo todo; uma segunda, só do
## tronco para cima, toca o golpe enquanto as pernas continuam correndo.

const LOOPS := ["run", "jump_air", "slide", "idle", "victory"]
## Ossos da camada de cima (e tudo que pende deles); o resto fica com a base.
const LOWER := ["Hips", "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase",
	"Belly", "LeftSole", "RightSole", "WrapHip"]
const FIDGET_EVERY := 7.0
## A passada acompanha a velocidade até este limite: acima disso as pernas virariam um borrão.
const RUN_MAX := 2.1

var look: Dictionary
var over: AnimationPlayer
var ball: Node3D
## Clipe da base tocando uma vez só (golpe, especial, dano, bloqueio): nome e segundos restantes.
var _once := ""
var _once_t := 0.0
## Até quando o clipe segura as pernas mesmo correndo (s restantes).
var _lock := 0.0
var _over_t := 0.0
var _seq := [-1, -1, -1]
var _hurt := 0.0
var _idle_t := 0.0
var _was_sliding := false
var _ball_t := 0.0
var _atk_ang := 0.0
var _atk_w := 0.0
var _atk_t := 0.0
var _yaw_off := 0.0

func _init(h: Node3D) -> void:
	super(h)
	look = h.get_meta("look")
	if ap == null: return
	ap.stop()
	_cur = ""
	ap.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	over = AnimationPlayer.new()
	over.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	ap.get_parent().add_child(over)
	over.root_node = ap.root_node  # irmãos: o mesmo caminho relativo
	var lib := AnimationLibrary.new()
	for n in ap.get_animation_list():
		var a := ap.get_animation(n)
		a.loop_mode = Animation.LOOP_LINEAR if n in LOOPS else Animation.LOOP_NONE
		for t in a.get_track_count():
			if a.track_get_type(t) != Animation.TYPE_METHOD: a.track_set_interpolation_type(t, Animation.INTERPOLATION_NEAREST)
		if n in ["attack_basic", "attack_special", "hit", "block"]:
			var up: Animation = a.duplicate(true)
			for t in range(up.get_track_count() - 1, -1, -1):
				var path := up.track_get_path(t)
				# nós soltos (a bola) e ossos de baixo ficam com a base
				if path.get_subname_count() == 0 or String(path.get_subname(0)) in LOWER: up.remove_track(t)
			lib.add_animation(n, up)
	over.add_animation_library("", lib)
	ball = model.find_child("Prop_Bola", true, false)
	_base("idle", 0.0)

func _base(name: String, fade: float, speed := 1.0, restart := false) -> void:
	if restart: _cur = ""
	if _cur == name:
		ap.speed_scale = speed
		return
	_cur = name
	if ap.current_animation == name: ap.stop(true)
	ap.play(name, fade)
	ap.speed_scale = speed

## Toca `name` uma vez: corpo todo se está parado (ou `full`), senão só do tronco para cima.
## `lock` = tempo em que o corpo todo fica no clipe mesmo correndo.
func _shot(name: String, speed: float, moving: bool, full: bool, lock := 0.0) -> void:
	if not ap.has_animation(name): return
	var dur := ap.get_animation(name).length / speed
	if moving and not full:
		_once = ""
		over.stop(true)
		over.play(name)
		over.speed_scale = speed
		_over_t = dur
		return
	_over_t = 0.0
	_once = name
	_once_t = dur
	_lock = maxf(lock, 0.0)
	_base(name, 0.04, speed, true)

func update(dt: float, s: Dictionary) -> void:
	if ap == null: return
	var sp: float = s.speed
	var r: float = sp / s.run_speed if s.run_speed > 0 else 0.0
	var moving: bool = r >= 0.08 or not s.on_ground
	var took_off: bool = _prev_on_ground and not s.on_ground
	var landed: bool = not _prev_on_ground and s.on_ground
	var air_again: bool = not took_off and not s.on_ground and s.vy - _prev_vy > 0.5 * s.jump_v
	if took_off: _air_t = 0.0
	if not s.on_ground: _air_t += dt
	if took_off: _jumped = s.vy > 0.3 * s.jump_v
	if air_again: _jumped = true
	var sliding: bool = s.sliding and s.on_ground
	_once_t -= dt
	_over_t -= dt
	_lock -= dt
	_ball_t -= dt
	_atk_t -= dt

	# ---- golpes avisados pela simulação
	var seq := [s.get("attack_seq", 0), s.get("cast_seq", 0), s.get("block_seq", 0)]
	if _seq[0] < 0: _seq = seq
	var alive: bool = not (s.dead or s.victory)
	var busy := _once in ["attack_special", "block"] and _once_t > 0.0
	if alive and seq[0] != _seq[0] and not busy:
		var full: bool = look.get("full", false) and not sliding
		# o impacto do clipe cai junto com o acerto; e o golpe cabe na recarga
		var k := maxf(look.hit / Signature.ATTACK_WINDUP, 0.5333 / maxf(0.2, s.get("attack_cd", 1.0)))
		_shot("attack_basic", k, moving, full, 0.36 / k if full else 0.0)
		_atk_ang = s.get("attack_ang", s.facing)
		_atk_t = 0.45 / k + 0.05
		if ball: _ball_t = 0.0 if sliding else 0.5333 / k
	if alive and seq[1] != _seq[1]:
		var wind: float = Signature.CAST_WINDUP.get(s.get("ability", ""), 0.3)
		var k: float = look.cast / wind
		_shot("attack_special", k, moving, true, wind + 0.12)
	if alive and seq[2] != _seq[2]: _shot("block", 1.2, moving, false)
	elif alive and s.get("hurt", 0.0) > _hurt + 0.05 and not busy and _over_t <= 0.0 and _once_t <= 0.0:
		_shot("hit", 1.2, moving, false)
	_seq = seq
	_hurt = s.get("hurt", 0.0)

	# ---- camada de base
	var hold: bool = _once != "" and _once_t > 0.0 and (not moving or _lock > 0.0)
	if _once != "" and not hold:
		# saiu correndo no meio do golpe: as pernas soltam e o tronco termina o movimento
		if _once_t > 0.05 and _once == "attack_basic" and not look.get("full", false) and over.has_animation(_once):
			var at := ap.current_animation_position if ap.current_animation == _once else 0.0
			over.stop(true)
			over.play(_once)
			over.seek(at)
			over.speed_scale = ap.speed_scale
			_over_t = _once_t
		_once = ""
	if s.dead: _base("death", 0.05)
	elif s.victory: _base("victory", 0.15)
	elif hold: pass
	elif not s.on_ground:
		if _jumped and (took_off or air_again): _base("jump_start", 0.03, 1.3, true)
		elif _cur == "jump_start" and ap.is_playing(): pass
		elif _jumped or _air_t > LEDGE_GRACE: _base("jump_air", 0.06)
	elif sliding:
		if not _was_sliding: _base("slide_start", 0.04, 1.8, true)
		elif _cur != "slide_start" or not ap.is_playing(): _base("slide", 0.05)
	else:
		var run_k := clampf(sp / (look.stride * look.scale), 0.55, RUN_MAX)
		if landed and r < 0.5: _base("jump_land", 0.03, 1.5, true)
		elif _cur == "jump_land" and ap.is_playing() and r < 0.5: pass
		elif _was_sliding and r >= 0.3: _base("slide_end", 0.04, 2.0, true)
		elif _cur == "slide_end" and ap.is_playing() and r >= 0.08: pass
		elif r >= 0.08: _base("run", 0.08, run_k)
		elif _cur == "idle_fidget" and ap.is_playing(): pass
		else:
			_base("idle", 0.12)
			_idle_t += dt
			if _idle_t > FIDGET_EVERY:
				_idle_t = 0.0
				_base("idle_fidget", 0.1)
	if moving or _once != "": _idle_t = 0.0
	_was_sliding = sliding
	state = "dead" if s.dead else ("victory" if s.victory else ("locomotion" if s.on_ground else "jump"))

	ap.advance(dt)
	if _over_t > 0.0 and alive: over.advance(dt)
	if ball: ball.visible = not (alive and _ball_t > 0.0 and _once == "attack_basic" and ap.current_animation_position >= 0.2)

	# ---- agachar e molas (as poses já trazem peso; aqui só um toque)
	var want := 1.0 if (alive and s.get("crouched", false) and not s.sliding) else 0.0
	crouch_amt += (want - crouch_amt) * (1.0 - exp(-(POSE_IN if want > crouch_amt else POSE_OUT) * dt))
	slide_amt += ((1.0 if sliding and alive else 0.0) - slide_amt) * (1.0 - exp(-POSE_OUT * dt))
	if took_off and _jumped: squash.x = 0.9
	if landed: squash.x = minf(squash.x, 1.0 - 0.1 * minf(1.5, maxf(0.0, -_prev_vy / s.jump_v)))
	var sy := squash.step(1.0 - 0.22 * crouch_amt, dt)
	var turn := wrapf(s.facing - _prev_facing, -PI, PI) / maxf(dt, 1e-4)
	var roll := bank.step(clampf(-turn * minf(1.0, r) * 0.035, -0.14, 0.14), dt)
	var k: float = model.get_meta("k", 1.0)
	var xz := 1.0 / sqrt(maxf(0.5, sy))
	model.scale = Vector3(k * xz, k * sy, k * xz)
	# o golpe vira o herói para o alvo (menos quando as pernas estão correndo)
	var lim := PI if (not moving or look.get("full", false)) else 0.9
	var goal := clampf(wrapf(_atk_ang - s.facing, -PI, PI), -lim, lim) if (_atk_t > 0.0 and alive) else 0.0
	_yaw_off += wrapf(goal - _yaw_off, -PI, PI) * (1.0 - exp(-(28.0 if _atk_t > 0.0 else 14.0) * dt))
	holder.rotation = Vector3(0, s.facing + _yaw_off, roll)
	_prev_on_ground = s.on_ground
	_prev_vy = s.vy
	_prev_speed = sp
	_prev_facing = s.facing
