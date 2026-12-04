## Visual do Renato: modelo, AnimationTree (máquina de estados) e camada procedural.
##
##   Move (BlendSpace1D: Idle_Real 0 · Walk_Real 0,35 · Run_Real 1, pela velocidade)
##     │ pulo                         │ saiu da borda (após LEDGE_GRACE)
##     ▼                              ▼
##   Jump ──ápice──▶ Fall ──chão──▶ Land ──fim──▶ Move
##
## Os clipes são os adultos feitos no Blender (tools/blender/lowpoly.py), com os braços retos.
## Por cima, molas: antecipação/esticada na decolagem, amassada no pouso, inclinação na corrida e
## nas curvas. Como cada clipe é gravado sem deslocamento, a passada acompanha a velocidade real
## pelo TimeScale do estado Move.
class_name RenatoVisual
extends Node3D

const MODEL := preload("res://assets/models/renato.glb")
const OUTLINE := preload("res://shaders/outline.gdshader")
const LEDGE_GRACE := 0.12
const APEX_BLEND := 0.2
const LOOPS := ["Idle_Real", "Walk_Real", "Run_Real", "Jump_Real", "Fall_Real"]
## Duração de um ciclo de Run_Real (22 quadros a 30 fps): 2 passos.
const RUN_CYCLE := 22.0 / 30.0

@export var height := 2.9                ## altura final do modelo (u)
@export var outline_width := 0.0          ## 0 = sem contorno (folha do Renato é chapada)

var player: HeroPlayer
var model: Node3D
var skeleton: Skeleton3D
var anim: AnimationPlayer
var tree: AnimationTree
var playback: AnimationNodeStateMachinePlayback
var state := "Move"
var state_t := 0.0
var time_scale := 1.0                    ## velocidade de reprodução do Move (para a bola)

var _jumped := false
var _air_t := 0.0
var _prev_speed := 0.0
var _prev_facing := 0.0
var _land_for := 0.0
# molas: valor e velocidade
var _sq := 1.0
var _sq_v := 0.0
var _lean := 0.0
var _lean_v := 0.0
var _bank := 0.0
var _bank_v := 0.0


func setup(p: HeroPlayer) -> void:
	player = p
	model = MODEL.instantiate()
	add_child(model)
	skeleton = model.find_child("Skeleton3D", true, false) as Skeleton3D
	anim = model.find_child("AnimationPlayer", true, false) as AnimationPlayer
	_fit_height()
	_add_outline(model)
	for n in LOOPS:
		if anim.has_animation(n):
			anim.get_animation(n).loop_mode = Animation.LOOP_LINEAR
	_build_tree()
	p.took_off.connect(_on_took_off)
	p.landed.connect(_on_landed)


func _fit_height() -> void:
	# mede o corpo na pose de repouso e escala para `height`
	var aabb := AABB()
	var first := true
	for mi in model.find_children("*", "MeshInstance3D", true, false):
		var m := mi as MeshInstance3D
		if not m.visible:
			continue
		var b: AABB = m.global_transform * m.get_aabb()
		aabb = b if first else aabb.merge(b)
		first = false
	var s := height / maxf(0.001, aabb.size.y)
	model.scale = Vector3.ONE * s
	model.position.y = -aabb.position.y * s


func _add_outline(root: Node) -> void:
	var mat: ShaderMaterial = null
	if outline_width > 0.0:
		mat = ShaderMaterial.new()
		mat.shader = OUTLINE
		mat.set_shader_parameter("width", outline_width / model.scale.x)
	for mi in root.find_children("*", "MeshInstance3D", true, false):
		var m := mi as MeshInstance3D
		# armas do KayKit que vieram no arquivo ficam escondidas
		if m.name.begins_with("1H_") or m.name.begins_with("2H_") or m.name.ends_with("Shield"):
			m.visible = false
			continue
		if mat == null:
			continue
		for i in m.get_surface_override_material_count():
			var base := m.get_active_material(i)
			if base == null:
				continue
			var own := base.duplicate() as Material
			own.next_pass = mat
			m.set_surface_override_material(i, own)


func _unused_outline(root: Node) -> void:
	var mat := ShaderMaterial.new()
	mat.shader = OUTLINE
	mat.set_shader_parameter("width", outline_width / model.scale.x)
	for mi in root.find_children("*", "MeshInstance3D", true, false):
		var m := mi as MeshInstance3D
		# armas do KayKit que vieram no arquivo ficam escondidas
		if m.name.begins_with("1H_") or m.name.begins_with("2H_") or m.name.ends_with("Shield"):
			m.visible = false
			continue
		for i in m.get_surface_override_material_count():
			var base := m.get_active_material(i)
			if base == null:
				continue
			var own := base.duplicate() as Material
			own.next_pass = mat
			m.set_surface_override_material(i, own)


func _build_tree() -> void:
	var sm := AnimationNodeStateMachine.new()

	# Move: blend 1D pela velocidade normalizada + escala de tempo (cadência)
	var move := AnimationNodeBlendTree.new()
	var blend := AnimationNodeBlendSpace1D.new()
	blend.min_space = 0.0
	blend.max_space = 1.2
	blend.sync = true
	for pair in [["Idle_Real", 0.0], ["Walk_Real", 0.35], ["Run_Real", 1.0]]:
		var a := AnimationNodeAnimation.new()
		a.animation = pair[0]
		blend.add_blend_point(a, pair[1], -1, StringName(pair[0]))
	var ts := AnimationNodeTimeScale.new()
	move.add_node("blend", blend, Vector2(0, 0))
	move.add_node("speed", ts, Vector2(200, 0))
	move.connect_node("speed", 0, "blend")
	move.connect_node("output", 0, "speed")
	sm.add_node("Move", move, Vector2(0, 0))

	for pair in [["Jump", "Jump_Real"], ["Fall", "Fall_Real"], ["Land", "Land_Real"]]:
		var a := AnimationNodeAnimation.new()
		a.animation = pair[1]
		sm.add_node(pair[0], a)

	# transições com tempos de mistura próprios (decolagem seca, ápice suave, pouso rápido)
	_tr(sm, "Start", "Move", 0.0, true)
	_tr(sm, "Move", "Jump", 0.06)
	_tr(sm, "Move", "Fall", 0.2)
	_tr(sm, "Jump", "Fall", 0.28)
	_tr(sm, "Fall", "Jump", 0.06)   # pulo no coyote time
	_tr(sm, "Jump", "Land", 0.05)
	_tr(sm, "Fall", "Land", 0.05)
	_tr(sm, "Land", "Jump", 0.06)
	# pouso volta sozinho para o Move ao terminar o clipe
	_tr(sm, "Land", "Move", 0.14, true, true)

	tree = AnimationTree.new()
	tree.tree_root = sm
	model.add_child(tree)
	tree.anim_player = tree.get_path_to(anim)
	tree.active = true
	playback = tree.get("parameters/playback")
	playback.start("Move")


func _tr(sm: AnimationNodeStateMachine, a: String, b: String, xfade: float, auto := false, at_end := false) -> void:
	var t := AnimationNodeStateMachineTransition.new()
	t.xfade_time = xfade
	t.xfade_curve = _ease_curve()
	if auto:
		t.advance_mode = AnimationNodeStateMachineTransition.ADVANCE_MODE_AUTO
	if at_end:
		t.switch_mode = AnimationNodeStateMachineTransition.SWITCH_MODE_AT_END
	sm.add_transition(a, b, t)


static var _curve: Curve
static func _ease_curve() -> Curve:
	# mistura que sai rápido e assenta suave
	if _curve == null:
		_curve = Curve.new()
		_curve.add_point(Vector2(0, 0), 0, 2.2)
		_curve.add_point(Vector2(1, 1), 0, 0)
	return _curve


func _go(next: String) -> void:
	if next == state:
		return
	state = next
	state_t = 0.0
	playback.travel(next)


func _on_took_off(jumped: bool) -> void:
	_jumped = jumped
	_air_t = 0.0
	if jumped:
		_sq = 0.84  # antecipação: amassa e a mola lança na esticada
		_go("Jump")


func _on_landed(impact_vy: float) -> void:
	var impact := clampf(-impact_vy / player.jump_velocity, 0.0, 1.5)
	_sq = minf(_sq, 1.0 - 0.2 * impact)
	var r := player.speed / player.run_speed
	_land_for = 0.06 if r > 0.5 else 0.1 + 0.15 * impact
	if state == "Jump" or state == "Fall":
		_go("Land")


func _spring(x: float, v: float, target: float, k: float, zeta: float, dt: float) -> Vector2:
	var c := 2.0 * zeta * sqrt(k)
	v += (-(x - target) * k - v * c) * dt
	x += v * dt
	return Vector2(x, v)


func _process(dt: float) -> void:
	if player == null:
		return
	var r := player.speed / player.run_speed
	var vy := player.velocity.y
	var on_floor := player.is_on_floor()
	state_t += dt

	# ---- estados (eventos de chão/ar vêm do HeroPlayer)
	if not on_floor:
		_air_t += dt
		if _jumped:
			_go("Jump" if vy > APEX_BLEND * player.jump_velocity else "Fall")
		elif _air_t > LEDGE_GRACE:
			_go("Fall")
	elif state == "Land" and (state_t >= _land_for and r > 0.5):
		_go("Move")  # correndo, o pouso quase não segura (não mata o embalo)
	elif state == "Land" and state_t > 0.45:
		_go("Move")
	elif state != "Land":
		_go("Move")

	# ---- Move: posição no blend e cadência
	tree.set("parameters/Move/blend/blend_position", clampf(r, 0.0, 1.2))
	var run_mix := smoothstep(0.35, 0.7, r)
	var walk_rate := clampf(r / 0.35, 0.6, 1.4)
	var run_rate := maxf(0.8, r / 0.9)
	time_scale = lerpf(walk_rate, run_rate, run_mix) if r > 0.02 else 1.0
	tree.set("parameters/Move/speed/scale", time_scale)

	# ---- camada procedural (pivô nos pés)
	var vyn := vy / player.jump_velocity
	var sq_t := 1.0
	if not on_floor:
		sq_t = 1.0 + 0.07 * minf(1.0, absf(vyn))
	var s := _spring(_sq, _sq_v, sq_t, 260.0, 0.42, dt)
	_sq = s.x
	_sq_v = s.y
	var xz := 1.0 / sqrt(maxf(0.3, _sq))
	scale = Vector3(xz, _sq, xz)

	var accel := (player.speed - _prev_speed) / maxf(dt, 1e-4)
	var lean_t := 0.04 * smoothstep(0.35, 0.9, r) + clampf(accel / player.run_speed * 0.05, -0.12, 0.12)
	if not on_floor:
		lean_t = -0.04 if vyn > 0.0 else 0.06
	s = _spring(_lean, _lean_v, lean_t, 90.0, 0.9, dt)
	_lean = s.x
	_lean_v = s.y

	var yaw_rate := wrapf(player.facing - _prev_facing, -PI, PI) / maxf(dt, 1e-4)
	var bank_t := clampf(-yaw_rate * 0.045 * minf(1.3, r), -0.18, 0.18) if on_floor else 0.0
	s = _spring(_bank, _bank_v, bank_t, 70.0, 0.9, dt)
	_bank = s.x
	_bank_v = s.y

	rotation = Vector3(_lean, player.facing, _bank)
	rotation_order = EULER_ORDER_YXZ
	_prev_speed = player.speed
	_prev_facing = player.facing


## Posição global da ponta do pé direito (para a condução de bola).
func right_toe() -> Vector3:
	var i := skeleton.find_bone("toes.r")
	if i < 0:
		i = skeleton.find_bone("toes_r")
	return skeleton.global_transform * skeleton.get_bone_global_pose(i).origin
