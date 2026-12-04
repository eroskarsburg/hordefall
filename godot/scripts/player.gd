## Controle do herói (CharacterBody3D): corrida com aceleração/frenagem lineares, pulo com
## gravidade derivada de altura e tempo no ar, coyote time, buffer de pulo e trava pós-pouso.
## Mesmos números do Hordefall web (src/content/balance.ts → PLAYER).
class_name HeroPlayer
extends CharacterBody3D

signal took_off(jumped: bool)
signal landed(impact_vy: float)

@export var run_speed := 6.65           ## u/s (Renato: corrida 7 × 0,95)
@export var accel_time := 0.3           ## 0 → corrida (s)
@export var decel_time := 0.3           ## corrida → 0 (s)
@export var air_control := 0.6          ## fração da aceleração no ar
@export var jump_height := 1.9          ## u
@export var air_time := 1.08            ## s no ar num pulo no plano
@export var coyote_time := 0.1          ## s depois de sair da borda em que ainda pula
@export var jump_buffer := 0.08         ## s que um aperto de pulo fica guardado
@export var jump_lockout := 0.15        ## s travado depois do pouso
## Game feel opcional (1 = desligado, igual à referência medida do jogo web):
@export var jump_cut := 1.0             ## soltar o pulo na subida multiplica vy (0,5 = pulo variável)
@export var fall_gravity := 1.0         ## gravidade na queda ÷ subida (1,6 = cai mais rápido)
@export var turn_speed := 12.0          ## suavização do giro do corpo (1/s)

var gravity := 0.0
var jump_velocity := 0.0
var facing := 0.0                        ## direção do corpo (rad; 0 = +Z)
var cam_yaw := 0.0                       ## entrada relativa à câmera
## Piloto automático para gravações: func(t: float) -> Dictionary {move: Vector2, jump: bool, held: bool}
var autopilot: Callable
var time := 0.0
var speed := 0.0                         ## velocidade horizontal atual (u/s)

var _coyote := 0.0
var _buffer := 0.0
var _ground_t := 99.0
var _cut_armed := false


func _ready() -> void:
	gravity = 8.0 * jump_height / (air_time * air_time)
	jump_velocity = 4.0 * jump_height / air_time
	var shape := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.4
	cap.height = 2.7
	shape.shape = cap
	shape.position.y = 1.35
	add_child(shape)
	floor_snap_length = 0.3


func _read_input() -> Dictionary:
	if autopilot.is_valid():
		return autopilot.call(time)
	return {
		"move": Input.get_vector("move_left", "move_right", "move_up", "move_down"),
		"jump": Input.is_action_just_pressed("jump"),
		"held": Input.is_action_pressed("jump"),
	}


func _physics_process(dt: float) -> void:
	time += dt
	var inp := _read_input()
	var mv: Vector2 = inp["move"]
	var dir := Vector3(mv.x, 0.0, mv.y).rotated(Vector3.UP, cam_yaw)
	if dir.length() > 1.0:
		dir = dir.normalized()

	var on_floor := is_on_floor()
	if on_floor:
		_ground_t += dt
		_coyote = coyote_time
	else:
		_coyote -= dt
	_buffer -= dt
	if inp["jump"]:
		_buffer = jump_buffer

	# horizontal: aproxima a velocidade-alvo com aceleração linear
	var hv := Vector2(velocity.x, velocity.z)
	var target := Vector2(dir.x, dir.z) * run_speed
	var rate := run_speed / (accel_time if target.length() > 0.01 else decel_time)
	if not on_floor:
		rate *= air_control
	hv = hv.move_toward(target, rate * dt)
	velocity.x = hv.x
	velocity.z = hv.y

	# pulo: no chão depois da trava, ou no ar dentro do coyote time
	var can_jump := (on_floor and _ground_t >= jump_lockout) or (not on_floor and _coyote > 0.0)
	if _buffer > 0.0 and can_jump:
		velocity.y = jump_velocity
		_buffer = 0.0
		_coyote = 0.0
		_cut_armed = true
		took_off.emit(true)
		on_floor = false

	if not on_floor:
		if _cut_armed and not inp["held"] and velocity.y > 0.0:
			velocity.y *= jump_cut
			_cut_armed = false
		velocity.y -= gravity * (fall_gravity if velocity.y < 0.0 else 1.0) * dt

	var was_on_floor := is_on_floor()
	var vy_before := velocity.y
	move_and_slide()
	var now_on_floor := is_on_floor()
	if now_on_floor and not was_on_floor:
		_ground_t = 0.0
		_cut_armed = false
		landed.emit(vy_before)
	elif was_on_floor and not now_on_floor and vy_before <= 0.0:
		took_off.emit(false)  # saiu de uma borda

	speed = Vector2(velocity.x, velocity.z).length()
	if speed > 0.5:
		var want := atan2(velocity.x, velocity.z)
		facing = lerp_angle(facing, want, 1.0 - exp(-turn_speed * dt))
