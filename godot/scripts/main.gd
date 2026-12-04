## Cena de teste do Renato no Godot 4: chão, luz da lua, lanterna, névoa, câmera em terceira
## pessoa (como no Hordefall web) e controles WASD + Espaço.
##
## Gravação (piloto automático), por argumento depois de "--":
##   --demo=side   corre, pula com a bola e para (câmera de lado)
##   --demo=curve  conduz a bola em curva (câmera do jogo)
##   --demo=game   corre, vira, para e pula (câmera do jogo)
##   --demo=turn   parado girando, luz clara (folha de modelo)
extends Node3D

const GROUND := preload("res://shaders/ground.gdshader")

var player: HeroPlayer
var visual: RenatoVisual
var ball: Dribble
var cam: Camera3D
var lantern: OmniLight3D
var demo := ""


func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--demo="):
			demo = a.substr(7)
	_inputs()
	_world()
	player = HeroPlayer.new()
	add_child(player)
	visual = RenatoVisual.new()
	player.add_child(visual)
	visual.setup(player)
	ball = Dribble.new()
	add_child(ball)
	ball.setup(player, visual)
	cam = Camera3D.new()
	cam.fov = 45.0
	add_child(cam)
	cam.current = true
	if demo == "turn":
		# folha de modelo: fundo claro e luz frontal suave
		var we := get_node("WorldEnvironment") as WorldEnvironment
		we.environment.background_color = Color(0.36, 0.35, 0.41)
		we.environment.ambient_light_color = Color(0.8, 0.8, 0.86)
		we.environment.ambient_light_energy = 0.15
		we.environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
		we.environment.fog_enabled = false
		ball.visible = false
		ball.set_physics_process(false)
		lantern.visible = false
		var key := get_node("Moon") as DirectionalLight3D
		key.light_color = Color(1, 0.98, 0.95)
		key.light_energy = 0.25
		key.rotation_degrees = Vector3(-28, -28, 0)
	if demo != "":
		player.autopilot = Callable(self, "_auto_" + demo)
		player.facing = PI / 2.0 if demo == "side" else 0.0


func _inputs() -> void:
	var keys := {
		"move_left": [KEY_A, KEY_LEFT], "move_right": [KEY_D, KEY_RIGHT],
		"move_up": [KEY_W, KEY_UP], "move_down": [KEY_S, KEY_DOWN], "jump": [KEY_SPACE],
	}
	for action in keys:
		if not InputMap.has_action(action):
			InputMap.add_action(action)
		for k in keys[action]:
			var ev := InputEventKey.new()
			ev.physical_keycode = k
			InputMap.action_add_event(action, ev)


func _world() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.07, 0.065, 0.09)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.42, 0.45, 0.62)
	env.ambient_light_energy = 0.22
	env.fog_enabled = true
	env.fog_light_color = Color(0.1, 0.1, 0.15)
	env.fog_density = 0.012
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	var we := WorldEnvironment.new()
	we.name = "WorldEnvironment"
	we.environment = env
	add_child(we)

	var moon := DirectionalLight3D.new()
	moon.name = "Moon"
	moon.light_color = Color(0.75, 0.8, 1.0)
	moon.light_energy = 0.38
	moon.shadow_enabled = true
	moon.rotation_degrees = Vector3(-55, -35, 0)
	add_child(moon)
	lantern = OmniLight3D.new()
	lantern.light_color = Color(1.0, 0.78, 0.5)
	lantern.light_energy = 1.1
	lantern.omni_range = 9.0
	add_child(lantern)

	var floor_body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	shape.shape = WorldBoundaryShape3D.new()
	floor_body.add_child(shape)
	var mesh := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(600, 600)
	mesh.mesh = plane
	var gm := ShaderMaterial.new()
	gm.shader = GROUND
	mesh.material_override = gm
	floor_body.add_child(mesh)
	add_child(floor_body)


func _process(_dt: float) -> void:
	var p := player.global_position
	lantern.global_position = p + Vector3(0, 2.4, 0)
	# a câmera segue no plano e só acompanha uma parte da altura (o pulo aparece na tela)
	var g := Vector3(p.x, p.y * 0.3, p.z)
	if demo == "turn":
		player.facing += _dt * 0.9
		cam.global_position = Vector3(0, 1.5, 4.9)
		cam.look_at(Vector3(0, 1.42, 0))
	elif demo == "side":
		cam.global_position = g + Vector3(1.2, 2.0, 7.0)
		cam.look_at(g + Vector3(1.2, 1.5, 0))
	else:
		# terceira pessoa do Hordefall: alta, atrás e de leve para o lado
		cam.global_position = g + Vector3(3.0, 5.6, 5.8)
		cam.look_at(g + Vector3(0, 1.2, 0))


# ---- roteiros de gravação: t (s) → entrada
func _auto_turn(_t: float) -> Dictionary:
	return {"move": Vector2.ZERO, "jump": false, "held": false}


func _auto_side(t: float) -> Dictionary:
	var run := t > 0.6 and t < 5.0
	return {"move": Vector2(1, 0) if run else Vector2.ZERO, "jump": absf(t - 2.6) < 0.01, "held": t > 2.6 and t < 3.2}


func _auto_curve(t: float) -> Dictionary:
	if t < 0.5 or t > 8.0:
		return {"move": Vector2.ZERO, "jump": false, "held": false}
	var a := 0.0 if t < 1.6 else (t - 1.6) * 0.8  # curva aberta para a esquerda
	return {"move": Vector2(sin(a), -cos(a)), "jump": false, "held": false}


func _auto_game(t: float) -> Dictionary:
	var mv := Vector2.ZERO
	if t > 0.5 and t < 2.6:
		mv = Vector2(0, -1)
	elif t >= 2.6 and t < 4.4:
		mv = Vector2(1, 0)   # vira 90° com a bola
	elif t >= 4.9 and t < 6.6:
		mv = Vector2(0, 1)
	return {"move": mv, "jump": absf(t - 5.9) < 0.01, "held": t > 5.9 and t < 6.4}
