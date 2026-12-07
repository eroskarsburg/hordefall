class_name HordeCore
## Ponte para o núcleo em C++ (extensão GDExtension `hordecore`, em godot/native). Quando a
## biblioteca não existe para a plataforma, a simulação usa a versão GDScript do mesmo passo.

static var _checked := false
static var _has := false
static var _obj: Object = null
## Força a versão GDScript (testes de equivalência).
static var disabled := false

static func available() -> bool:
	if disabled: return false
	if not _checked:
		_checked = true
		_has = ClassDB.class_exists("HordeMove")
		if _has: _obj = ClassDB.instantiate("HordeMove")
	return _has

## Mesmo contrato de Enemies._move_enemies.
static func move_enemies(w, dt: float, kb_decay: float, climb: float, wtime: float) -> void:
	var e: Stores.EnemyStore = w.enemies
	var t: Terrain = w.terrain
	var h: SpatialHash = w.hash
	if t.obs_version != t.obs_sent:
		_obj.set_terrain(t.heights, t.n, float(Terrain.MAP_HALF), float(Terrain.PLAY_HALF), t.grid_cell, t.grid_cols, t.flat_grid_start(), t.flat_grid_items(), t.flat_obs())
		t.obs_sent = t.obs_version
	var out: Array = _obj.move(e.s.count, e.s.alive, e.type, Enemies.beh, Enemies.moving, Enemies.move_vx, Enemies.move_vz,
		e.x, e.y, e.z, e.px, e.pz, e.radius, e.kbx, e.kbz, e.facing, e.phase, h.head, h.next,
		PackedFloat64Array([h.min_x, h.min_z, h.inv, h.cols, h.rows, dt, kb_decay, climb, wtime]))
	e.x = out[0]
	e.y = out[1]
	e.z = out[2]
	e.kbx = out[3]
	e.kbz = out[4]
	e.facing = out[5]
