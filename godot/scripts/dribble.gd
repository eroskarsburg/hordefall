## Condução de bola: a bola tem posição e velocidade próprias no chão (não fica presa ao pé).
## O pé direito toca quando a ponta do pé (osso toes.r do esqueleto) chega na bola vindo para a
## frente. Cada toque é dosado para que, com o atrito, a bola volte para a frente do pé duas
## passadas depois:  u − v = (touch_at − d + f·T²/2) / T.  Em curva a bola segue reta até o
## próximo toque; parado, o pé a domina a meio passo; numa arrancada ela volta para a frente.
class_name Dribble
extends Node3D

@export var radius := 0.18               ## u (1 m ≈ 1,6 u: bola de 22 cm)
@export var friction := 3.4              ## u/s² de desaceleração rolando
@export var kick_max := 4.5              ## velocidade extra máxima do toque (u/s)
@export var cycles := 2.0                ## passadas entre um toque e o próximo
@export var touch_at := 0.8              ## distância à frente em que o próximo toque encontra a bola
@export var side := 0.16                 ## alvo lateral (+ = direita do herói)
@export var rest := 0.95                 ## distância de repouso, parado
@export var leash := 4.5                 ## acima disso a bola volta para os pés

var hero: HeroPlayer
var visual: RenatoVisual
var vel := Vector3.ZERO
var touches := 0
var _h := 0.0                            ## altura do pulinho do toque
var _vh := 0.0
var _cooldown := 0.0
var _recovering := false
var _prev_toe := Vector3.ZERO
var _mesh: MeshInstance3D


func setup(h: HeroPlayer, v: RenatoVisual) -> void:
	hero = h
	visual = v
	_mesh = MeshInstance3D.new()
	_mesh.mesh = _football_mesh(radius)
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.roughness = 0.6
	var outline := ShaderMaterial.new()
	outline.shader = RenatoVisual.OUTLINE
	outline.set_shader_parameter("width", 0.012)
	mat.next_pass = outline
	_mesh.material_override = mat
	add_child(_mesh)
	var f := _fwd()
	global_position = hero.global_position + f * rest + _right() * side + Vector3.UP * radius
	_prev_toe = visual.right_toe()


func _fwd() -> Vector3:
	return Vector3(sin(hero.facing), 0, cos(hero.facing))


func _right() -> Vector3:
	return Vector3(-cos(hero.facing), 0, sin(hero.facing))


func _physics_process(dt: float) -> void:
	if hero == null:
		return
	var f := _fwd()
	var rt := _right()
	var flat := global_position - hero.global_position
	flat.y = 0
	var ahead := flat.dot(f)
	var lateral := flat.dot(rt)
	var dist := flat.length()
	var on_floor := hero.is_on_floor()
	_cooldown -= dt

	# ---- toque: a ponta do pé direito chegou na bola vindo para a frente
	var toe := visual.right_toe()
	var toe_v := (toe - _prev_toe) / maxf(dt, 1e-4)
	_prev_toe = toe
	var to_ball := global_position - toe
	to_ball.y = 0
	var toe_h := toe.y - hero.global_position.y
	var reach := to_ball.length() < radius + 0.32 and toe_h < 0.45
	var swinging := toe_v.dot(f) > hero.speed * 0.8
	var overrun := ahead < 0.25 and ahead > -0.2  # prestes a pisar na bola: toca de qualquer jeito
	var moving := visual.state == "Move" or visual.state == "Land"
	if on_floor and moving and hero.speed > 1.0 and _cooldown <= 0.0 and vel.dot(f) < hero.speed + 0.2 \
			and absf(lateral) < 0.8 and ((reach and swinging) or overrun):
		var period := cycles * RenatoVisual.RUN_CYCLE / maxf(0.3, visual.time_scale)
		var rel := (touch_at - ahead + friction * period * period * 0.5) / period
		var v := hero.speed + clampf(rel, 0.8, kick_max)
		vel = f * v + rt * (side - lateral) * 2.2
		_vh = 1.1
		_cooldown = 0.3
		touches += 1

	# ---- atrito de rolamento
	var hs := Vector2(vel.x, vel.z).length()
	if hs > 0.0:
		var ns := maxf(0.0, hs - friction * dt)
		vel.x *= ns / hs
		vel.z *= ns / hs

	# ---- recuperação (arrancada, dash) e domínio parado: velocidade amortecida rumo ao alvo
	var target := hero.global_position + f * rest + rt * side
	var off := target - global_position
	off.y = 0
	if dist > leash or (ahead < 0.0 and hero.speed > 1.0):
		_recovering = true
	if _recovering and (ahead > touch_at or hero.speed < 0.8):
		_recovering = false
	if _recovering:
		var k := 1.0 - exp(-dt * 6.0)
		vel.x += (f.x * hero.speed + off.x * 3.0 - vel.x) * k
		vel.z += (f.z * hero.speed + off.z * 3.0 - vel.z) * k
	elif hero.speed < 0.8 and on_floor:
		var k2 := 1.0 - exp(-dt * 4.0)
		vel.x += (off.x * 2.2 - vel.x) * k2
		vel.z += (off.z * 2.2 - vel.z) * k2
	var vmax := hero.speed + kick_max + 2.0
	hs = Vector2(vel.x, vel.z).length()
	if hs > vmax:
		vel.x *= vmax / hs
		vel.z *= vmax / hs

	# ---- integra, quica de leve e gira rolando
	var p := global_position + Vector3(vel.x, 0, vel.z) * dt
	_vh -= 22.0 * dt
	_h += _vh * dt
	if _h <= 0.0:
		_h = 0.0
		_vh = -_vh * 0.35 if _vh < -1.0 else 0.0
	p.y = hero.global_position.y * 0.0 + radius + _h  # chão plano no protótipo
	global_position = p
	hs = Vector2(vel.x, vel.z).length()
	if hs > 1e-3:
		var axis := Vector3(vel.z, 0, -vel.x).normalized()
		_mesh.rotate(axis, hs * dt / radius)


## Bola de futebol low-poly: icosaedro subdividido 2×, gomos pretos em volta dos 12 vértices.
static func _football_mesh(r: float) -> ArrayMesh:
	var t := (1.0 + sqrt(5.0)) / 2.0
	var corners: Array[Vector3] = []
	for v in [Vector3(-1, t, 0), Vector3(1, t, 0), Vector3(-1, -t, 0), Vector3(1, -t, 0),
			Vector3(0, -1, t), Vector3(0, 1, t), Vector3(0, -1, -t), Vector3(0, 1, -t),
			Vector3(t, 0, -1), Vector3(t, 0, 1), Vector3(-t, 0, -1), Vector3(-t, 0, 1)]:
		corners.append(v.normalized())
	var faces := [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4],
		[11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
		[4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
	var tris: Array = []
	for fc in faces:
		tris.append([corners[fc[0]], corners[fc[1]], corners[fc[2]]])
	for _i in 2:
		var nxt: Array = []
		for tri in tris:
			var a: Vector3 = tri[0]
			var b: Vector3 = tri[1]
			var c: Vector3 = tri[2]
			var ab := ((a + b) * 0.5).normalized()
			var bc := ((b + c) * 0.5).normalized()
			var ca := ((c + a) * 0.5).normalized()
			nxt.append_array([[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]])
		tris = nxt
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for tri in tris:
		var n: Vector3 = ((tri[0] + tri[1] + tri[2]) / 3.0).normalized()
		var dark := false
		for k in corners:
			if k.dot(n) > 0.975:
				dark = true
				break
		var col := Color(0.06, 0.06, 0.06) if dark else Color(0.93, 0.93, 0.93)
		# faces chapadas (normal da face) e ordem anti-horária vista de fora
		for v in [tri[0], tri[2], tri[1]]:
			st.set_color(col)
			st.set_normal(n)
			st.add_vertex(v * r)
	return st.commit()
