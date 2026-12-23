extends SceneTree
## Quem desenha o quê (?perf no computador): triângulos e lotes por grupo, na cena de medição.
## godot --headless --path . --script res://tests/tris.gd
var m
var f := 0
func _init() -> void:
	m = load("res://scenes/main.tscn").instantiate()
	root.add_child(m)
func _mesh_tris(me: Mesh) -> int:
	var t := 0
	for s in me.get_surface_count():
		var il: int = me.surface_get_array_index_len(s) if me is ArrayMesh else 0
		var vl: int = me.surface_get_array_len(s) if me is ArrayMesh else (me.surface_get_arrays(s)[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
		if me is PrimitiveMesh: il = (me.surface_get_arrays(s)[Mesh.ARRAY_INDEX] as PackedInt32Array).size()
		t += (il if il > 0 else vl) / 3
	return t
func _process(_d: float) -> bool:
	if not m.assets_ready: return false
	f += 1
	if f == 2:
		m.params["stress"] = "600"; m.params["god"] = ""; m.params["seed"] = "7"
		m.start_run("kael")
		for i in 420:
			m.world.step(m.build_input())
			if m.world.state != "playing": m.world.choose(0)
	if m.world and m.world.state != "playing": m.world.choose(0); m.after_modal()
	if f < 6: return false
	var rows := {}
	var top := []
	var r = m.renderer
	var owner := {}
	for v in r.enemy_vis: for b in v.batches: owner[b.node] = "inimigos"
	for n in r.find_children("*", "GeometryInstance3D", true, false):
		if not n.is_visible_in_tree(): continue
		var k: String = owner.get(n, "")
		if k == "": k = "mapa" if r.static_root.is_ancestor_of(n) else ("herói" if r.hero and r.hero.is_ancestor_of(n) else "resto (efeitos, itens, céu)")
		var me: Mesh = n.multimesh.mesh if n is MultiMeshInstance3D and n.multimesh else (n.mesh if n is MeshInstance3D else null)
		if me == null: continue
		var c: int = n.multimesh.visible_instance_count if n is MultiMeshInstance3D else 1
		if c < 0: c = n.multimesh.instance_count
		if c == 0: continue
		var t := _mesh_tris(me) * c
		top.append([t, k, c, "%s %s" % [n.get_parent().name if n.get_parent() else "", me.get_class()]])
		if not rows.has(k): rows[k] = [0, 0, 0]
		rows[k][0] += t; rows[k][1] += me.get_surface_count(); rows[k][2] += c
	top.sort_custom(func(a, b): return a[0] > b[0])
	for q in top.slice(0, 14): print("   %7.0fk  %s ×%d  %s" % [q[0] / 1000.0, q[1], q[2], q[3]])
	for k in rows: print("%-30s %8.0fk triângulos  %4d superfícies  %5d instâncias" % [k, rows[k][0] / 1000.0, rows[k][1], rows[k][2]])
	quit()
	return false
