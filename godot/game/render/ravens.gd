class_name Ravens
extends Node3D
## Corvos (src/render/ravens.ts): pousados em lápides; levantam voo grasnando quando o jogador
## chega perto, sobem e voltam ao poleiro depois de 18 s. Corpo + duas asas em MultiMesh.

const N := 90
var hx := PackedFloat32Array()
var hy := PackedFloat32Array()
var hz := PackedFloat32Array()
var x := PackedFloat32Array()
var y := PackedFloat32Array()
var z := PackedFloat32Array()
var vx := PackedFloat32Array()
var vy := PackedFloat32Array()
var vz := PackedFloat32Array()
var yaw := PackedFloat32Array()
var st := PackedByteArray()
var t := PackedFloat32Array()
var n := 0
var body: MultiMeshInstance3D
var wing_l: MultiMeshInstance3D
var wing_r: MultiMeshInstance3D
var on_takeoff: Callable

func _init() -> void:
	for a in [hx, hy, hz, x, y, z, vx, vy, vz, yaw, t]: a.resize(N)
	st.resize(N)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#14121a")
	mat.rim_enabled = true
	mat.rim = 0.6
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	var sf := SurfaceTool.new()
	sf.begin(Mesh.PRIMITIVE_TRIANGLES)
	var parts := [
		[_cone(0.16, 0.6, 5), Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3.ZERO)],
		[_sphere(0.12), Transform3D(Basis(), Vector3(0, 0.1, 0.3))],
		[_cone(0.04, 0.16, 4), Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3(0, 0.08, 0.46))],
		[_cone(0.1, 0.3, 4), Transform3D(Basis(Vector3.RIGHT, -PI / 2), Vector3(0, 0, -0.38))],
	]
	for p in parts: sf.append_from(p[0], 0, p[1])
	sf.generate_normals()
	body = _mm(sf.commit(), mat)
	wing_l = _mm(_wing(-1.0), mat)
	wing_r = _mm(_wing(1.0), mat)

static func _cone(r: float, h: float, seg: int) -> Mesh:
	var c := CylinderMesh.new()
	c.top_radius = 0.0
	c.bottom_radius = r
	c.height = h
	c.radial_segments = seg
	c.rings = 1
	return c

static func _sphere(r: float) -> Mesh:
	var s := SphereMesh.new()
	s.radius = r
	s.height = r * 2
	s.radial_segments = 6
	s.rings = 4
	return s

static func _wing(s: float) -> Mesh:
	var sf := SurfaceTool.new()
	sf.begin(Mesh.PRIMITIVE_TRIANGLES)
	for v in [Vector3(0, 0, 0.18), Vector3(s * 0.55, 0, 0.02), Vector3(0, 0, -0.2), Vector3(s * 0.55, 0, 0.02), Vector3(s * 0.5, 0, -0.18), Vector3(0, 0, -0.2)]:
		sf.set_normal(Vector3.UP)
		sf.add_vertex(v)
	return sf.commit()

func _mm(mesh: Mesh, mat: Material) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = N
	mm.visible_instance_count = 0
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = mat
	mi.custom_aabb = AABB(Vector3(-1e4, -1e3, -1e4), Vector3(2e4, 2e3, 2e4))
	add_child(mi)
	return mi

func set_perches(perches: Array) -> void:
	n = mini(N, perches.size())
	for i in n:
		var p: Vector3 = perches[i]
		hx[i] = p.x; x[i] = p.x
		hy[i] = p.y; y[i] = p.y
		hz[i] = p.z; z[i] = p.z
		yaw[i] = randf() * TAU
		st[i] = 0
		t[i] = randf() * 10.0
	for m in [body, wing_l, wing_r]: m.multimesh.visible_instance_count = n

func update(dt: float, time: float, px: float, pz: float) -> void:
	var took := false
	for i in n:
		t[i] += dt
		var flap := 0.0
		if st[i] == 0:
			var dx := x[i] - px
			var dz := z[i] - pz
			if dx * dx + dz * dz < 49.0:
				var l := maxf(1e-3, sqrt(dx * dx + dz * dz))
				st[i] = 1
				t[i] = 0.0
				vx[i] = dx / l * 6.0 + (randf() - 0.5) * 3.0
				vz[i] = dz / l * 6.0 + (randf() - 0.5) * 3.0
				vy[i] = 4.0 + randf() * 2.0
				took = true
			else:
				if sin(t[i] * 0.7 + i) > 0.995: yaw[i] += (randf() - 0.5) * 1.5
				flap = 0.5 if sin(t[i] * 2.0 + i) > 0.97 else 0.05
		else:
			x[i] += vx[i] * dt
			y[i] += vy[i] * dt
			z[i] += vz[i] * dt
			vy[i] = maxf(1.2, vy[i] - 1.5 * dt)
			yaw[i] = atan2(vx[i], vz[i])
			flap = sin(time * 18.0 + i) * 0.9
			if t[i] > 18.0:
				st[i] = 0
				x[i] = hx[i]; y[i] = hy[i]; z[i] = hz[i]
		var pitch := -0.25 if st[i] else 0.15
		var o := Vector3(x[i], y[i], z[i])
		body.multimesh.set_instance_transform(i, Transform3D(Basis.from_euler(Vector3(pitch, yaw[i], 0), EULER_ORDER_YXZ), o))
		wing_l.multimesh.set_instance_transform(i, Transform3D(Basis.from_euler(Vector3(pitch, yaw[i], -flap), EULER_ORDER_YXZ), o))
		wing_r.multimesh.set_instance_transform(i, Transform3D(Basis.from_euler(Vector3(pitch, yaw[i], flap), EULER_ORDER_YXZ), o))
	if took and on_takeoff.is_valid(): on_takeoff.call()
