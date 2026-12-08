class_name Toon
## Visual cartunesco (só Godot): troca o sombreamento dos materiais padrão por "toon" (luz em
## faixas, sem brilho especular nem emissão) e desenha o contorno escuro das silhuetas com a
## técnica do casco invertido (uma segunda passada da malha, inflada pela normal e com as faces da
## frente descartadas). Vale para tudo que entra na árvore: heróis, inimigos (MultiMesh), adereços.
## Materiais já convertidos ficam marcados; materiais de shader próprio (terreno, VFX) ficam fora.

static var enabled := true
static var outlines := true
static var _done := {}
static var _outline: ShaderMaterial
static var _tree: SceneTree

const OUTLINE_CODE := """
shader_type spatial;
render_mode unshaded, cull_front, depth_draw_opaque, specular_disabled, skip_vertex_transform;
uniform vec4 line_color : source_color = vec4(0.07, 0.05, 0.09, 1.0);
uniform float width = 0.0045;
void vertex() {
	vec4 v = MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	vec3 n = normalize(mat3(MODELVIEW_MATRIX) * NORMAL);
	// largura quase constante na tela: cresce com a distância (com teto, para não engordar ao longe)
	float d = clamp(-v.z, 2.0, 30.0);
	v.xyz += n * width * d;
	VERTEX = v.xyz;
	NORMAL = n;
}
void fragment() {
	ALBEDO = line_color.rgb;
}
"""

static func outline_material() -> ShaderMaterial:
	if _outline == null:
		var sh := Shader.new()
		sh.code = OUTLINE_CODE
		_outline = ShaderMaterial.new()
		_outline.shader = sh
	return _outline

## Liga o conversor: todo nó 3D que entrar na árvore passa por aqui (no fim do quadro, quando a
## malha e os materiais já foram atribuídos).
static func install(tree: SceneTree) -> void:
	_tree = tree
	if not tree.node_added.is_connected(_on_node_added): tree.node_added.connect(_on_node_added)

static func _on_node_added(n: Node) -> void:
	if not enabled: return
	if n is GeometryInstance3D: _convert_node.call_deferred(n)

static func _convert_node(n) -> void:
	if not is_instance_valid(n) or not (n as Node).is_inside_tree(): return
	if n.has_meta("no_toon"): return
	var gi := n as GeometryInstance3D
	if gi.material_override: _convert(gi.material_override)
	var mesh: Mesh = null
	if gi is MeshInstance3D:
		mesh = (gi as MeshInstance3D).mesh
		for s in (gi as MeshInstance3D).get_surface_override_material_count():
			var m := (gi as MeshInstance3D).get_surface_override_material(s)
			if m: _convert(m)
	elif gi is MultiMeshInstance3D and (gi as MultiMeshInstance3D).multimesh:
		mesh = (gi as MultiMeshInstance3D).multimesh.mesh
	if mesh and gi.material_override == null:
		for s in mesh.get_surface_count():
			var m := mesh.surface_get_material(s)
			if m: _convert(m)

## Converte um material (no lugar; materiais compartilhados mudam para todos).
static func _convert(m: Material) -> void:
	if not (m is BaseMaterial3D): return
	var id := m.get_instance_id()
	if _done.has(id): return
	_done[id] = true
	var b := m as BaseMaterial3D
	b.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
	b.rim_enabled = false
	b.clearcoat_enabled = false
	b.metallic = 0.0
	var transparent := b.transparency != BaseMaterial3D.TRANSPARENCY_DISABLED
	if transparent:
		# feixes e halos aditivos viram cor chapada translúcida (sem somar luz)
		if b.blend_mode == BaseMaterial3D.BLEND_MODE_ADD:
			b.blend_mode = BaseMaterial3D.BLEND_MODE_MIX
			var c := b.albedo_color
			b.albedo_color = Color(c.r, c.g, c.b, minf(0.6, c.a * 0.7))
		return
	if b.shading_mode == BaseMaterial3D.SHADING_MODE_UNSHADED and not b.emission_enabled: return
	if b.emission_enabled:
		# o que brilhava (lava, cristais, moedas) vira cor plana e saturada, sem bloom
		var strong := b.emission_energy_multiplier >= 1.0 or b.emission.get_luminance() > 0.3
		b.emission_enabled = false
		if strong and b.shading_mode != BaseMaterial3D.SHADING_MODE_UNSHADED:
			b.albedo_color = b.albedo_color.lerp(b.emission, 0.5) if b.albedo_texture == null else b.albedo_color
			b.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	b.diffuse_mode = BaseMaterial3D.DIFFUSE_TOON
	b.roughness = 0.35
	if outlines and b.next_pass == null and not b.has_meta("no_outline"):
		b.next_pass = outline_material()

## Liga/desliga os contornos (qualidade "Baixa" desliga: dobram as chamadas de desenho).
static func set_outlines(on: bool) -> void:
	outlines = on
	for id in _done:
		var m = instance_from_id(id)
		if m is BaseMaterial3D:
			var b := m as BaseMaterial3D
			if on and b.next_pass == null and b.diffuse_mode == BaseMaterial3D.DIFFUSE_TOON and not b.has_meta("no_outline"): b.next_pass = outline_material()
			elif not on and b.next_pass == _outline: b.next_pass = null
