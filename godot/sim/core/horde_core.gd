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

## Relevo do mapa inteiro (mesmo cálculo do laço de Terrain._init).
static func make_heights(t: Terrain, base: PackedFloat32Array, ridge: PackedFloat32Array, mount_k: float) -> PackedFloat32Array:
	var pl := PackedFloat64Array()
	for m in t.plateaus: pl.append_array([m.x, m.z, m.r, m.h, m.ramp])
	return _obj.make_heights(base, t.biome_noise.v, ridge, pl, t.n, float(Terrain.MAP_HALF), float(Terrain.PLAY_HALF), mount_k)

## Vértices de um bloco do terreno: [posições, normais, cores, mistura de texturas].
static func terrain_tile(t: Terrain, pal: PackedColorArray, seg: int, tile_seg: int, tx: int, tz: int) -> Array:
	return _obj.terrain_tile(t.heights, t.n, t.biome_noise.v, float(Terrain.MAP_HALF), float(Terrain.PLAY_HALF),
		0 if t.layout == "run" else (1 if t.layout == "arena" else 2), t.abyss, pal, seg, tile_seg, tx, tz)
