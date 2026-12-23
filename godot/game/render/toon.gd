class_name Toon
## Visual cartunesco (só Godot): troca o sombreamento dos materiais padrão por "toon" (luz em
## faixas, sem brilho especular nem emissão) e desenha o contorno escuro das silhuetas com a
## técnica do casco invertido (uma segunda passada da malha, inflada pela normal e com as faces da
## frente descartadas). Vale para tudo que entra na árvore: heróis, inimigos (MultiMesh), adereços.
## Materiais já convertidos ficam marcados; materiais de shader próprio (terreno, VFX) ficam fora.

static var enabled := true
static var outlines := true
## Textura pintada em pixels (estilo da múmia): ruído em texels grandes, com pinceladas e emendas,
## projetado em triplanar no espaço do objeto e multiplicado pela cor. Não troca o tipo do material.
static var pixel := true
## Tamanho de um texel no mundo (m) e lado da textura de ruído (texels).
const TEXEL := 0.04
const GRAIN_SIZE := 32
static var _grain: ImageTexture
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
	# escala do objeto no mundo: o texel do ruído fica com o mesmo tamanho em tudo
	var ws := maxf(0.001, gi.global_transform.basis.get_scale().x)
	if gi.material_override: _convert(gi.material_override, ws)
	var mesh: Mesh = null
	if gi is MeshInstance3D:
		mesh = (gi as MeshInstance3D).mesh
		for s in (gi as MeshInstance3D).get_surface_override_material_count():
			var m := (gi as MeshInstance3D).get_surface_override_material(s)
			if m: _convert(m, ws)
	elif gi is MultiMeshInstance3D and (gi as MultiMeshInstance3D).multimesh:
		mesh = (gi as MultiMeshInstance3D).multimesh.mesh
	if mesh and gi.material_override == null:
		for s in mesh.get_surface_count():
			var m := mesh.surface_get_material(s)
			if m: _convert(m, ws)

## Converte um material (no lugar; materiais compartilhados mudam para todos).
static func _convert(m: Material, ws := 1.0) -> void:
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
	if b.emission_enabled and not b.has_meta("keep_emission"):
		# o que brilhava (lava, cristais, moedas) vira cor plana e saturada, sem bloom
		var strong := b.emission_energy_multiplier >= 1.0 or b.emission.get_luminance() > 0.3
		b.emission_enabled = false
		if strong and b.shading_mode != BaseMaterial3D.SHADING_MODE_UNSHADED:
			b.albedo_color = b.albedo_color.lerp(b.emission, 0.5) if b.albedo_texture == null else b.albedo_color
			b.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	b.diffuse_mode = BaseMaterial3D.DIFFUSE_TOON
	b.roughness = 0.35
	if pixel and not b.has_meta("no_pixel"): _apply_grain(b, ws)
	if outlines and b.next_pass == null and not b.has_meta("no_outline"):
		b.next_pass = outline_material()

## Liga/desliga os contornos (qualidade "Baixa" desliga: dobram as chamadas de desenho).
static func set_outlines(on: bool) -> void:
	outlines = on
	VatModel.set_outlines(on)
	for id in _done:
		var m = instance_from_id(id)
		if m is BaseMaterial3D:
			var b := m as BaseMaterial3D
			if on and b.next_pass == null and b.diffuse_mode == BaseMaterial3D.DIFFUSE_TOON and not b.has_meta("no_outline"): b.next_pass = outline_material()
			elif not on and b.next_pass == _outline: b.next_pass = null

## Textura de ruído pintado (gerada uma vez): texels de 0,68 a 1,0, pinceladas horizontais de 2 a 5
## texels com o mesmo tom (como faixas pintadas à mão) e emendas escuras de vez em quando.
static func grain_texture() -> ImageTexture:
	if _grain: return _grain
	var n := GRAIN_SIZE
	var img := Image.create(n, n, false, Image.FORMAT_RGB8)
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	for y in n:
		var x := 0
		# a cada linha, um tom de "faixa" levemente diferente
		var band := rng.randf_range(-0.05, 0.05)
		while x < n:
			var run := rng.randi_range(2, 5)
			var v := clampf(0.86 + band + rng.randf_range(-0.13, 0.13), 0.68, 1.0)
			# emenda escura: um traço curto mais fundo
			if rng.randf() < 0.08: v = rng.randf_range(0.5, 0.62)
			for k in run:
				if x + k >= n: break
				# variação mínima dentro da pincelada, para não ficar listrado demais
				var vv := clampf(v + rng.randf_range(-0.02, 0.02), 0.6, 1.0)
				img.set_pixel(x + k, y, Color(vv, vv, vv))
			x += run
	_grain = ImageTexture.create_from_image(img)
	return _grain

static func _apply_grain(b: BaseMaterial3D, ws: float) -> void:
	b.detail_enabled = true
	b.detail_albedo = grain_texture()
	b.detail_blend_mode = BaseMaterial3D.BLEND_MODE_MUL
	b.detail_uv_layer = BaseMaterial3D.DETAIL_UV_2
	b.uv2_triplanar = true
	b.uv2_triplanar_sharpness = 12.0
	# a textura repete a cada GRAIN_SIZE texels: escala em unidades do objeto
	b.uv2_scale = Vector3.ONE * (ws / (GRAIN_SIZE * TEXEL))
	b.texture_filter = BaseMaterial3D.TEXTURE_FILTER_NEAREST_WITH_MIPMAPS
	# o ruído escurece em média ~15%: compensa na cor
	var c := b.albedo_color
	b.albedo_color = Color(minf(c.r * 1.15, 1.0), minf(c.g * 1.15, 1.0), minf(c.b * 1.15, 1.0), c.a)

## Liga/desliga a textura pixelada nos materiais já convertidos.
static func set_pixel(on: bool) -> void:
	pixel = on
	VatModel.set_pixel(on)
	for id in _done:
		var m = instance_from_id(id)
		if m is BaseMaterial3D and (m as BaseMaterial3D).diffuse_mode == BaseMaterial3D.DIFFUSE_TOON:
			(m as BaseMaterial3D).detail_enabled = on and not m.has_meta("no_pixel")

