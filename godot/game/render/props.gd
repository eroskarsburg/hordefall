class_name Props
## Modelos procedurais dos pontos do mapa (src/render/models.ts): santuário, fogueira, altar de
## sangue, covil de vilão e baús. Cada função devolve { group, ... partes animadas }.

static func mat(color: int, emissive: float = 0.0, unshaded: bool = false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = Vfx.rgb(color)
	m.roughness = 1.0
	if emissive > 0.0:
		m.emission_enabled = true
		m.emission = Vfx.rgb(color)
		m.emission_energy_multiplier = emissive
	if unshaded: m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return m

static func glow_mat(color: int, alpha: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = Vfx.rgb(color, alpha)
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.no_depth_test = false
	m.disable_fog = true
	return m

static func part(parent: Node3D, mesh: Mesh, m: Material, pos: Vector3, rot: Vector3 = Vector3.ZERO, scl: Vector3 = Vector3.ONE) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = m
	mi.position = pos
	mi.rotation = rot
	mi.scale = scl
	parent.add_child(mi)
	return mi

static func box(x: float, y: float, z: float) -> BoxMesh:
	var b := BoxMesh.new()
	b.size = Vector3(x, y, z)
	return b

static func cyl(rt: float, rb: float, h: float, seg: int = 8) -> CylinderMesh:
	var c := CylinderMesh.new()
	c.top_radius = rt
	c.bottom_radius = rb
	c.height = h
	c.radial_segments = seg
	c.rings = 1
	return c

static func disc(r: float, inner: float = 0.0) -> Mesh:
	if inner <= 0.0:
		var c := CylinderMesh.new()
		c.top_radius = r
		c.bottom_radius = r
		c.height = 0.02
		c.radial_segments = 40
		c.rings = 1
		return c
	var t := TorusMesh.new()
	t.inner_radius = inner
	t.outer_radius = r
	t.rings = 40
	t.ring_segments = 4
	return t

static func sphere(r: float, seg: int = 8) -> SphereMesh:
	var s := SphereMesh.new()
	s.radius = r
	s.height = r * 2.0
	s.radial_segments = seg
	s.rings = maxi(3, seg / 2)
	return s

## Santuário: 4 pilares com chamas, anel no chão, preenchimento de progresso e cristal flutuante.
static func shrine(color: int) -> Dictionary:
	var g := Node3D.new()
	var stone := mat(0x4a4650)
	for k in 4:
		var a := k * TAU / 4.0 + PI / 4.0
		part(g, box(0.5, 2.2, 0.5), stone, Vector3(sin(a) * 3.3, 1.1, cos(a) * 3.3), Vector3(0, 0, (0.08 if k % 2 else -0.08)))
		part(g, cyl(0.0, 0.12, 0.35, 5), mat(color, 0.0, true), Vector3(sin(a) * 3.3, 2.4, cos(a) * 3.3))
	part(g, disc(3.5, 3.3), glow_mat(color, 0.8), Vector3(0, 0.12, 0), Vector3.ZERO, Vector3(1, 0.05, 1))
	var fill := part(g, disc(3.3), glow_mat(color, 0.25), Vector3(0, 0.1, 0))
	var crystal := part(g, sphere(0.7, 4), mat(color, 0.6), Vector3(0, 2.6, 0), Vector3.ZERO, Vector3(1, 1.6, 1))
	return { "group": g, "crystal": crystal, "fill": fill }

## Fogueira: troncos e pedras + chama animada.
static func campfire() -> Dictionary:
	var g := Node3D.new()
	var wood := mat(0x3e2723)
	for k in 4:
		part(g, cyl(0.12, 0.12, 1.4, 5), wood, Vector3(0, 0.15, 0), Vector3(PI / 2, k * PI / 4, 0.25))
	var stone := mat(0x4a4650)
	for k in 9:
		var a := k * TAU / 9.0
		part(g, sphere(0.22, 4), stone, Vector3(sin(a), 0.1, cos(a)))
	var flame := Node3D.new()
	g.add_child(flame)
	part(flame, cyl(0.0, 0.45, 1.2, 6), mat(0xff6d00, 0.0, true), Vector3(0, 0.75, 0))
	part(flame, cyl(0.0, 0.25, 0.8, 5), mat(0xffd54f, 0.0, true), Vector3(0.05, 0.65, 0.05))
	var light := OmniLight3D.new()
	light.light_color = Vfx.rgb(0xff9a40)
	light.light_energy = 1.4
	light.omni_range = 9.0
	light.position = Vector3(0, 1.2, 0)
	g.add_child(light)
	return { "group": g, "flame": flame }

## Altar de sangue: pedra, sangue escorrendo, ossos e orbe pulsante.
static func altar() -> Dictionary:
	var g := Node3D.new()
	part(g, box(2.2, 0.3, 1.4), mat(0x2f2b33), Vector3(0, 0.15, 0))
	part(g, box(1.8, 0.8, 1.0), mat(0x403a45), Vector3(0, 0.7, 0))
	part(g, box(2.0, 0.15, 1.2), mat(0x2f2b33), Vector3(0, 1.15, 0))
	part(g, box(1.4, 0.04, 0.8), mat(0x5c0000), Vector3(0, 1.24, 0))
	part(g, box(0.1, 0.6, 0.04), mat(0x5c0000), Vector3(0.5, 0.75, 0.52))
	for s in [-1, 1]:
		part(g, cyl(0.06, 0.06, 0.3, 5), mat(0xe0d6b0), Vector3(s * 0.85, 1.38, 0.4))
		part(g, sphere(0.2, 4), mat(0xd9cfb4), Vector3(s * 0.85, 1.35, -0.3))
	var orb := part(g, sphere(0.35, 10), mat(0xb71c1c, 1.5), Vector3(0, 2.1, 0))
	return { "group": g, "orb": orb }

## Covil: círculo de sangue, pedras e coluna de luz.
static func lair(color: int) -> Dictionary:
	var g := Node3D.new()
	var ring := part(g, disc(12.0, 11.4), glow_mat(color, 0.6), Vector3(0, 0.12, 0), Vector3.ZERO, Vector3(1, 0.05, 1))
	part(g, disc(3.0), glow_mat(color, 0.25), Vector3(0, 0.1, 0))
	for k in 8:
		var a := k * TAU / 8.0
		part(g, box(0.9, 1.4 + (k % 3) * 0.5, 0.7), mat(0x2f2b33), Vector3(sin(a) * 7.5, 0.6, cos(a) * 7.5), Vector3(0, a, 0.1))
	var beam := part(g, cyl(2.0, 2.0, 60.0, 16), glow_mat(color, 0.12), Vector3(0, 30, 0))
	return { "group": g, "beam": beam, "ring": ring }

const CHEST_COLORS := {
	"wood": [0x6d4c2f, 0x4e342e], "iron": [0x6a6e78, 0x3a3d44], "gold": [0xd4a530, 0x8a6a1c],
	"blood": [0x7a1010, 0x3a0808], "mimic": [0x6a6e78, 0x3a3d44], "elite": [0xb08a40, 0x5a4020],
}
const CHEST_GLOW := { "wood": 0xffd27a, "iron": 0xcfd8dc, "gold": 0xffd54f, "blood": 0xff1744, "mimic": 0xcfd8dc, "elite": 0x69f0ae }

## Baú: corpo, tampa articulada (pivô atrás) e brilho no chão.
static func chest(kind: String) -> Dictionary:
	var g := Node3D.new()
	var cols: Array = CHEST_COLORS.get(kind, CHEST_COLORS.iron)
	var body := mat(cols[0])
	var trim := mat(cols[1])
	var s := 1.25 if kind == "gold" else 1.0
	part(g, box(1.4 * s, 0.8 * s, 0.9 * s), body, Vector3(0, 0.4 * s, 0))
	part(g, box(1.46 * s, 0.12 * s, 0.96 * s), trim, Vector3(0, 0.1 * s, 0))
	var lid := Node3D.new()
	lid.position = Vector3(0, 0.8 * s, -0.45 * s)
	g.add_child(lid)
	part(lid, box(1.44 * s, 0.3 * s, 0.94 * s), body, Vector3(0, 0.15 * s, 0.45 * s))
	part(lid, box(0.22 * s, 0.32 * s, 0.98 * s), trim, Vector3(0, 0.15 * s, 0.45 * s))
	part(g, box(0.2 * s, 0.25 * s, 0.05), mat(0xffd54f, 0.4), Vector3(0, 0.7 * s, 0.47 * s))
	var glow := part(g, disc(1.6), glow_mat(CHEST_GLOW.get(kind, 0xffffff), 0.15), Vector3(0, 0.05, 0))
	return { "group": g, "lid": lid, "glow": glow }
