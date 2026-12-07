class_name HeroView
extends RefCounted
## Animação do herói (src/render/heroAnimator.ts): estados locomoção/pulo/queda/pouso/dash/
## habilidade/morte/vitória com tempos de mistura por transição, cadência da passada pela
## velocidade real e camada procedural (antecipação, esticada, amassada no pouso, inclinação).

const TRANSITIONS := {
	"*>jump": 0.06, "locomotion>fall": 0.2, "jump>fall": 0.28, "jump>land": 0.05, "fall>land": 0.05,
	"land>locomotion": 0.14, "*>dash": 0.05, "dash>locomotion": 0.16, "*>cast": 0.1, "cast>locomotion": 0.2,
	"*>dead": 0.12, "*>victory": 0.25, "*>*": 0.18,
}
const LEDGE_GRACE := 0.12
const APEX_BLEND := 0.2

class Spring:
	var x: float
	var v := 0.0
	var k: float
	var zeta: float
	func _init(x0: float, k_: float, z: float) -> void:
		x = x0
		k = k_
		zeta = z
	func step(target: float, dt: float) -> float:
		var c := 2.0 * zeta * sqrt(k)
		v += (-(x - target) * k - v * c) * dt
		x += v * dt
		return x

var holder: Node3D
var model: Node3D
var ap: AnimationPlayer
var state := "locomotion"
var state_t := 0.0
var _cur := ""
var _air_t := 0.0
var _jumped := false
var _prev_on_ground := true
var _prev_vy := 0.0
var _prev_speed := 0.0
var _prev_facing := 0.0
var _land_for := 0.0
var squash := Spring.new(1.0, 260.0, 0.42)
var lean := Spring.new(0.0, 90.0, 0.9)
var bank := Spring.new(0.0, 70.0, 0.9)
var idle := "Idle"
var walk := "Walking_A"
var run := "Running_A"
var rise := "Jump_Idle"
var fall := "Jump_Idle"
var slide := ""
## Fase da passada (0..1) — usada pela bola do Renato.
var stride := 0.0

func _init(h: Node3D) -> void:
	holder = h
	model = h.get_child(0)
	var aps := model.find_children("*", "AnimationPlayer", true, false)
	if aps.size(): ap = aps[0]
	if ap:
		var has := func(n: String) -> bool: return ap.has_animation(n)
		run = "Run_Real" if has.call("Run_Real") else "Running_A"
		idle = "Idle_Real" if has.call("Idle_Real") else "Idle"
		walk = "Walk_Real" if has.call("Walk_Real") else "Walking_A"
		rise = "Jump_Real" if has.call("Jump_Real") else "Jump_Idle"
		fall = "Fall_Real" if has.call("Fall_Real") else "Jump_Idle"
		slide = "Slide_Real" if has.call("Slide_Real") else ""
		for n in [run, idle, walk, fall]:
			if ap.has_animation(n): ap.get_animation(n).loop_mode = Animation.LOOP_LINEAR
		_play(idle, 0.0)

func _play(name: String, fade: float, speed: float = 1.0) -> void:
	if ap == null or not ap.has_animation(name): return
	if _cur == name:
		ap.speed_scale = speed
		return
	_cur = name
	ap.play(name, fade)
	ap.speed_scale = speed

func _enter(next: String) -> void:
	if next == state: return
	var fade: float = TRANSITIONS.get("%s>%s" % [state, next], TRANSITIONS.get("*>" + next, TRANSITIONS["*>*"]))
	state = next
	state_t = 0.0
	match next:
		"jump": _cur = ""; _play(rise, fade)
		"fall": _play(fall, fade)
		"dash": _cur = ""; _play("Dodge_Forward" if ap and ap.has_animation("Dodge_Forward") else run, fade, 1.4)
		"cast": _play("Spellcast_Shoot" if ap and ap.has_animation("Spellcast_Shoot") else idle, fade)
		"dead": _play("Death_A" if ap and ap.has_animation("Death_A") else fall, fade)
		"victory": _play("Cheer" if ap and ap.has_animation("Cheer") else idle, fade)
		"land": _play(idle if _prev_speed < 1.0 else run, fade)

## s: { on_ground, vy, speed, run_speed, jump_v, facing, dashing, sliding, casting, dead, victory }
func update(dt: float, s: Dictionary) -> void:
	var r: float = s.speed / s.run_speed if s.run_speed > 0 else 0.0
	var took_off: bool = _prev_on_ground and not s.on_ground
	var landed: bool = not _prev_on_ground and s.on_ground
	if took_off:
		_air_t = 0.0
		_jumped = s.vy > 0.3 * s.jump_v
		if _jumped: squash.x = 0.84
	if not took_off and not s.on_ground and s.vy - _prev_vy > 0.5 * s.jump_v:
		_jumped = true
		squash.x = 0.84
		_cur = ""
		_play(rise, 0.06)
	if not s.on_ground: _air_t += dt
	if landed:
		var impact := minf(1.5, maxf(0.0, -_prev_vy / s.jump_v))
		squash.x = minf(squash.x, 1.0 - 0.2 * impact)
		_land_for = 0.06 if r > 0.5 else 0.08 + 0.14 * impact

	if s.dead: _enter("dead")
	elif s.victory: _enter("victory")
	elif s.dashing: _enter("dash")
	elif not s.on_ground:
		if _jumped: _enter("jump" if s.vy > APEX_BLEND * s.jump_v else "fall")
		elif _air_t > LEDGE_GRACE: _enter("fall")
	elif landed and (state == "jump" or state == "fall"): _enter("land")
	elif state == "land" and state_t >= _land_for: _enter("locomotion")
	elif s.casting and state != "cast": _enter("cast")
	elif state == "cast" and not s.casting: _enter("locomotion")
	elif state in ["dash", "jump", "fall"]: _enter("locomotion")
	state_t += dt

	if state == "locomotion":
		# cadência pela velocidade real; parado → idle; devagar → andar; rápido → correr
		if s.sliding and slide != "": _play(slide, 0.12)
		elif r < 0.08: _play(idle, 0.18)
		elif r < 0.55: _play(walk, 0.18, clampf(r / 0.45, 0.6, 1.6))
		else: _play(run, 0.18, clampf(r, 0.7, 2.2))
		if ap and ap.current_animation != "" and ap.current_animation_length > 0.0:
			stride = fmod(ap.current_animation_position / ap.current_animation_length, 1.0)

	# camada procedural
	var accel: float = (s.speed - _prev_speed) / maxf(dt, 1e-4)
	var turn := wrapf(s.facing - _prev_facing, -PI, PI) / maxf(dt, 1e-4)
	var sy := squash.step(1.0 if s.on_ground else (1.0 + clampf(absf(s.vy) / s.jump_v, 0.0, 1.0) * 0.08), dt)
	var pitch := lean.step(clampf(accel * 0.006, -0.12, 0.18) + (0.08 * minf(1.0, r) if s.on_ground else 0.0), dt)
	var roll := bank.step(clampf(-turn * minf(1.0, r) * 0.05, -0.2, 0.2), dt)
	var k: float = model.get_meta("k", 1.0)
	var xz := 1.0 / sqrt(maxf(0.5, sy))
	model.scale = Vector3(k * xz, k * sy, k * xz)
	holder.rotation = Vector3(pitch, s.facing, roll)
	_prev_on_ground = s.on_ground
	_prev_vy = s.vy
	_prev_speed = s.speed
	_prev_facing = s.facing
