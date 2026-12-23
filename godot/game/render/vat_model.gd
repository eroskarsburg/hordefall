class_name VatModel
extends RefCounted
## Modelo pronto para multidões: junta as superfícies num só desenho (cor por vértice), põe as poses
## em texturas (VAT) e gera versões simplificadas (LOD) que usam os mesmos vértices.

const WIDTH := 1024
## Teto de triângulos de cada nível: perto, médio, longe. Um inimigo comum tem ~1,8 m e ocupa poucos
## pixels a 20 m; os modelos originais chegam a 11 mil.
const LOD_BUDGET := [3000, 1000, 520]

## Cenário: poucas instâncias na tela, simplificação leve (a mais forte trocava cores do atlas).
const STATIC_BUDGET := [3000, 1500, 1500]

static var _mats: Array = []
static var _shared := {}
static var _sh_main: Shader
static var _sh_line: Shader

## Por nível: uma malha (pode ter mais de uma superfície, uma por textura).
var lods: Array[ArrayMesh] = []
var frames := 1

static func build(baked: Dictionary, levels: int = 3, line_levels: int = 2, budget: Array = LOD_BUDGET) -> VatModel:
	var out := VatModel.new()
	var src: Array = baked.frames
	out.frames = src.size()
	if _sh_main == null:
		_sh_main = load("res://game/shaders/horde.gdshader")
		_sh_line = load("res://game/shaders/horde_outline.gdshader")
	# partes agrupadas por textura
	var groups := {}
	var m0: ArrayMesh = src[0]
	for s in m0.get_surface_count():
		var mat := m0.surface_get_material(s) as BaseMaterial3D
		var key = mat.albedo_texture if mat else null
		if not groups.has(key): groups[key] = []
		groups[key].append(s)
	for l in levels: out.lods.append(ArrayMesh.new())
	for tex in groups:
		var surfs: Array = groups[tex]
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		var col := PackedColorArray()
		var uv := PackedVector2Array()
		var uv2 := PackedVector2Array()
		var idx := PackedInt32Array()
		var base := 0
		for s in surfs:
			var a := m0.surface_get_arrays(s)
			var nv: int = (a[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
			var mat := m0.surface_get_material(s) as BaseMaterial3D
			# o motor já trata a cor de vértice como sRGB: converter aqui escureceria tudo
			var c := mat.albedo_color if mat else Color.WHITE
			var part := PackedColorArray()
			if a[Mesh.ARRAY_COLOR] != null and (a[Mesh.ARRAY_COLOR] as PackedColorArray).size() == nv:
				part = a[Mesh.ARRAY_COLOR]
				for i in nv: part[i] = Color(part[i].r * c.r, part[i].g * c.g, part[i].b * c.b, 1.0)
			else:
				part.resize(nv)
				part.fill(Color(c.r, c.g, c.b, 1.0))
			col.append_array(part)
			var u := PackedVector2Array()
			if a[Mesh.ARRAY_TEX_UV] != null: u = a[Mesh.ARRAY_TEX_UV]
			u.resize(nv)
			uv.append_array(u)
			var g := PackedVector2Array()
			g.resize(nv)
			if mat and mat.shading_mode == BaseMaterial3D.SHADING_MODE_UNSHADED: g.fill(Vector2.ONE)
			uv2.append_array(g)
			if a[Mesh.ARRAY_INDEX] != null and (a[Mesh.ARRAY_INDEX] as PackedInt32Array).size() > 0:
				var ix: PackedInt32Array = a[Mesh.ARRAY_INDEX]
				if base > 0: for i in ix.size(): ix[i] += base
				idx.append_array(ix)
			else: idx.append_array(PackedInt32Array(range(base, base + nv)))
			base += nv
		# poses: as mesmas partes, na mesma ordem, quadro a quadro
		var rows := ceili(float(base) / WIDTH)
		var pos_all := PackedVector3Array()
		var nrm_all := PackedVector3Array()
		var ok := true
		for f in src.size():
			var p := PackedVector3Array()
			var n := PackedVector3Array()
			for s in surfs:
				var a := (src[f] as ArrayMesh).surface_get_arrays(s)
				p.append_array(a[Mesh.ARRAY_VERTEX])
				n.append_array(a[Mesh.ARRAY_NORMAL])
			if p.size() != base: ok = false
			if f == 0:
				arr[Mesh.ARRAY_VERTEX] = p.duplicate()
				arr[Mesh.ARRAY_NORMAL] = n.duplicate()
			p.resize(rows * WIDTH)
			n.resize(rows * WIDTH)
			pos_all.append_array(p)
			nrm_all.append_array(n)
		arr[Mesh.ARRAY_COLOR] = col
		arr[Mesh.ARRAY_TEX_UV] = uv
		arr[Mesh.ARRAY_TEX_UV2] = uv2
		arr[Mesh.ARRAY_INDEX] = idx
		var nf := src.size() if ok else 1
		out.frames = nf
		var tp: ImageTexture = null
		var tn: ImageTexture = null
		if nf > 1:
			tp = ImageTexture.create_from_image(Image.create_from_data(WIDTH, rows * nf, false, Image.FORMAT_RGBF, pos_all.to_byte_array()))
			var ni := Image.create_from_data(WIDTH, rows * nf, false, Image.FORMAT_RGBF, nrm_all.to_byte_array())
			ni.convert(Image.FORMAT_RGBH)
			tn = ImageTexture.create_from_image(ni)
		var idxs := _lod_indices(arr, levels, budget)
		for l in levels:
			var la := arr.duplicate()
			la[Mesh.ARRAY_INDEX] = idxs[l]
			out.lods[l].add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, la)
			# modelos parados dividem o mesmo material: menos trocas de estado na placa
			var ck := "%s|%d|%d" % [tex.get_instance_id() if tex else 0, 0 if l == 0 else 1, 1 if l < line_levels else 0]
			if nf == 1 and _shared.has(ck):
				out.lods[l].surface_set_material(out.lods[l].get_surface_count() - 1, _shared[ck])
				continue
			var m := ShaderMaterial.new()
			m.shader = _sh_main
			if nf == 1: _shared[ck] = m
			m.set_shader_parameter("grain", Toon.grain_texture())
			m.set_shader_parameter("grain_scale", 1.0 / (Toon.GRAIN_SIZE * Toon.TEXEL))
			m.set_shader_parameter("pixel", Toon.pixel)
			if tex:
				m.set_shader_parameter("tex", tex)
				m.set_shader_parameter("use_tex", true)
			_vat_params(m, tp, tn, nf, rows, l == 0)
			if l < line_levels:
				var o := ShaderMaterial.new()
				o.shader = _sh_line
				_vat_params(o, tp, tn, nf, rows, l == 0)
				m.set_meta("line", o)
				if Toon.outlines: m.next_pass = o
			_mats.append(m)
			out.lods[l].surface_set_material(out.lods[l].get_surface_count() - 1, m)
	return out

static func _vat_params(m: ShaderMaterial, tp: Texture2D, tn: Texture2D, nf: int, rows: int, blend: bool) -> void:
	m.set_shader_parameter("vat_frames", nf)
	m.set_shader_parameter("vat_width", WIDTH)
	m.set_shader_parameter("vat_rows", rows)
	m.set_shader_parameter("vat_blend", blend)
	if tp:
		m.set_shader_parameter("vat_pos", tp)
		m.set_shader_parameter("vat_nrm", tn)

## Índices de cada nível: a maior simplificação do meshoptimizer que cabe no teto. Só posição e
## normal entram na conta (cor e UV criam emendas que travam a simplificação).
static func _lod_indices(arr: Array, levels: int, budget: Array) -> Array:
	var full: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	var res := []
	var geo := []
	geo.resize(Mesh.ARRAY_MAX)
	geo[Mesh.ARRAY_VERTEX] = arr[Mesh.ARRAY_VERTEX]
	geo[Mesh.ARRAY_NORMAL] = arr[Mesh.ARRAY_NORMAL]
	geo[Mesh.ARRAY_INDEX] = full
	var im := ImporterMesh.new()
	im.add_surface(Mesh.PRIMITIVE_TRIANGLES, geo)
	im.generate_lods(60.0, 25.0, [])
	var opts := [full]
	for k in im.get_surface_lod_count(0): opts.append(im.get_surface_lod_indices(0, k))
	for l in levels:
		var want: int = budget[l] * 3
		var pick: PackedInt32Array = opts[opts.size() - 1]
		for c: PackedInt32Array in opts:
			if c.size() <= want:
				pick = c
				break
		# salto grande demais entre níveis: fica com um acima do teto a perder a silhueta
		if pick.size() < want * 0.45:
			for c: PackedInt32Array in opts: if c.size() > pick.size() and c.size() <= want * 2.2: pick = c
		res.append(pick)
	return res

static func set_outlines(on: bool) -> void:
	for m: ShaderMaterial in _mats: if m.has_meta("line"): m.next_pass = m.get_meta("line") if on else null

static func set_pixel(on: bool) -> void:
	for m: ShaderMaterial in _mats: m.set_shader_parameter("pixel", on)

## Junta as partes paradas de um adereço (várias malhas pequenas, cada uma com seu material) numa só.
## `keep`: nós que se mexem ou mudam de cor e continuam separados.
static func merge_parts(group: Node3D, keep: Array) -> void:
	var by_mat := {}
	var gone := []
	for mi: MeshInstance3D in group.find_children("*", "MeshInstance3D", true, false):
		var skip := mi.mesh == null or not mi.visible
		for k in keep: if k is Node and (k == mi or (k as Node).is_ancestor_of(mi)): skip = true
		if skip: continue
		var xf := mi.transform
		var par := mi.get_parent()
		while par != group and par is Node3D:
			xf = (par as Node3D).transform * xf
			par = par.get_parent()
		var ok := true
		for s in mi.mesh.get_surface_count():
			var m: Material = mi.material_override if mi.material_override else mi.get_active_material(s)
			if not (m is BaseMaterial3D) or (m as BaseMaterial3D).transparency != BaseMaterial3D.TRANSPARENCY_DISABLED: ok = false
		if not ok: continue
		for s in mi.mesh.get_surface_count():
			var m: Material = mi.material_override if mi.material_override else mi.get_active_material(s)
			if not by_mat.has(m):
				var st := SurfaceTool.new()
				st.begin(Mesh.PRIMITIVE_TRIANGLES)
				by_mat[m] = st
			(by_mat[m] as SurfaceTool).append_from(mi.mesh, s, xf)
		gone.append(mi)
	if gone.size() < 2: return
	var am := ArrayMesh.new()
	for m: BaseMaterial3D in by_mat:
		var c := m.duplicate() as BaseMaterial3D
		# mesma regra do Toon: o que brilha vira cor chapada
		if m.emission_enabled and (m.emission_energy_multiplier >= 1.0 or m.emission.get_luminance() > 0.3):
			if m.albedo_texture == null: c.albedo_color = m.albedo_color.lerp(m.emission, 0.5)
			c.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		var st: SurfaceTool = by_mat[m]
		st.commit(am)
		am.surface_set_material(am.get_surface_count() - 1, c)
	for mi in gone:
		mi.get_parent().remove_child(mi)
		mi.free()
	var one := MeshInstance3D.new()
	one.mesh = build({ "frames": [am] }, 1, 1).lods[0]
	group.add_child(one)

