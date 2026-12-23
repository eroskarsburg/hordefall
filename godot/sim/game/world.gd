class_name World
extends RefCounted
## O mundo da simulação: loop de 60 Hz, progressão, baús, santuários, mercador, chefes e atos
## (src/game/world.ts).

const TICK := 1.0 / 60.0
const CHEST_NAMES := {
	"wood": "Caixote Podre", "iron": "Baú de Ferro", "gold": "Relicário Dourado", "blood": "Baú de Sangue", "mimic": "Baú de Ferro", "elite": "Baú do Elite",
}

var rng: Rng
var fx: FxSink
var terrain: Terrain
var enemies := Stores.EnemyStore.new()
var proj := Stores.ProjStore.new()
var pickups := Stores.PickupStore.new()
var areas := Stores.AreaStore.new()
var hash: SpatialHash
var qbuf := PackedInt32Array()
var player: Player
var spawner := Spawner.new()
var bosses: Array = []  ## Bosses.BossState
var _seed: int

## Segundos desde o início da fase atual (o cronômetro mostra `duration − time`).
var time := 0.0
## Segundos de atos anteriores (para o resumo).
var total_time := 0.0
var stage := 1
var stage_def: Dictionary
## Muda quando o ato muda (o render reconstrói o mapa).
var stage_version := 0
var acts_cleared := 0
var nightmare := 0

## playing | levelup | shrine | merchant | dead | victory
var state := "playing"
var pending_levels := 0
## XP total ganho na run (só leitura, para testes e resumo)
var xp_total := 0.0
var _level_hold := -1.0
var options: Array = []
var banished := {}
## Enxame Final (o cronômetro da fase zerou): a horda cresce sem fim.
var endless := false
var _endless_start := 0.0
## Portal do chefe: idle | boss | open
var portal_state := "idle"
var near_portal := false
## Na arena do chefe final.
var arena := false
## Altares da arena: [{ x, z, charge, done }]
var altars: Array = []
var boss_warded := false
## Névoa do mapa: 1 = célula já vista (FOG.cells × FOG.cells). Zera a cada fase.
var explored := PackedByteArray()
var _explore_t := 0.0
var horde_t := 0.0
var _swarm_warned := false
var won := false
var miniboss_killed := false
var evolutions := 0
var curse := 0
var chests_opened := 0
var max_gold := 0.0
## Mecânicas no estilo Megabonk (Bonk): desligadas nas runs de paridade com a versão Three.js.
var megabonk := false
## Powerups ativos (modo Megabonk): tipo → segundos restantes; e os modificadores da Fúria.
var power := {}
var power_mods: Array = []
var challenge := ""
var locked := {}
var difficulty := 0.0
var run_essence := 0.0
var urns: Array = []
var urns_broken := 0
var chests_opened_total := 0
var bell_active := false
var bell_site := -1
var bell_enemies: Array = []
var bell_left := 0
var bells_done := 0
var tomb_boss := -1
var tombs_done := 0
var angels_used := 0
var cauldrons_used := 0
var damage_taken := 0.0
var near_chest := -1
var near_site := -1
var active_shrine := -1
var merchant_site := -1
var relic: String
## Explosões em cadeia restantes neste tick (evita reação infinita).
var ember_budget := 25
var glass_eye_budget := 12
var martyr_t := 0.0
var ability_cd := 0.0
var ability_cd_max := 1.0
var ability_flash := 0.0
var wall_t := 0.0
## Heróis do lote 1 (Signature): contadores que a animação observa e cronômetros.
var attack_seq := 0
var attack_ang := 0.0
var attack_cd := 1.0
var block_seq := 0
## Habilidades usadas (dispara a animação da especial).
var cast_seq := 0
## Preparação da habilidade em andamento (s).
var cast_t := 0.0
## Preleção ativa (s).
var pep_t := 0.0
## Relógio da relíquia do herói (entrega, bloqueio, bocejo).
var relic_t := 0.0
var deliveries := 0
var blood_moon := 0.0
var fog_t := 0.0
var boss_warning := 0.0
var villains_killed := 0
var reaper_killed := false
var kills_by_enemy := {}

# itens
var item_counts := PackedInt32Array()
var item_version := 0
var momentum_bonus := 0.0
var trail_t := 0.0
var lantern_t := 2.0
var doll_t := 2.0
var clock_t := 10.0
var heart_kills := 0
var heart_bonus := 0
var rose_t := 0.0

# diretor: DPS recente
var recent_dmg := 0.0
var dps_ema := 0.0
var director_hp := 1.0
var power_index := 1.0
var pi := { "dps": 1.0, "ehp": 1.0, "level": 1.0, "items": 1.0 }
var pi_t := 1.0
var adaptive := 1.0
var adaptive_target := 1.0
var adaptive_off := false
var champion_t: float
## TTK por categoria [comum, elite, minichefe/vilão, chefe].
var ttk_sum := PackedFloat64Array([0, 0, 0, 0])
var ttk_n := PackedFloat64Array([0, 0, 0, 0])
var ttk_ema := PackedFloat32Array([0, 0, 0, 0])
var _dps_t := 0.0

# Mãos da Cova
var still_t := 0.0
var hands_warned := false
var _trail := PackedFloat32Array()
var _trail_n := 0
var _trail_tick := 0.0
var _lava_t := 0.0

# efeitos adiados: [kind, x, y, z, r, dmg, kb, slot, color, from]
var _deferred: Array = []
var _deferred_spare: Array = []
var _deferred_n := 0

var merge_t := 1.5
var gem_combo := 0
var gem_combo_t := 0.0
var god_mode := false
var movetest := false
var manual_aim := false
var aim_x := 0.0
var aim_z := 1.0
var kills_by := {}
var damage_from := {}
var last_hit_by := ""
var damage_by := {}
## Tempo médio por sistema (ms) — só medido com `profile = true`.
var timings := {}
var profile := false

var _nearest_dist := PackedFloat32Array()
var _single := PackedInt32Array([0])

## cfg: { seed, character, metaMods?, rerolls?, banishes?, skips?, revives?, nightmare?, fx?, movetest? }
func _init(cfg: Dictionary) -> void:
	C.ensure()
	Scaling.install_soft_caps()
	Enemies.ensure()
	var B: Dictionary = C.B
	_seed = int(cfg.seed)
	rng = Rng.new(cfg.seed)
	fx = cfg.get("fx", null)
	if fx == null: fx = FxSink.new()
	nightmare = maxi(0, mini(int(B.NIGHTMARE.max), int(cfg.get("nightmare", 0))))
	movetest = cfg.get("movetest", false)
	stage_def = C.stage_def(1)
	champion_t = B.CHAMPION.firstAtSec
	explored.resize(int(B.FOG.cells * B.FOG.cells))
	item_counts.resize(64)
	_trail.resize(16)
	_nearest_dist.resize(64)
	qbuf.resize(2048)
	var mh := Terrain.MAP_HALF
	hash = SpatialHash.new(4, -mh, -mh, mh * 2, mh * 2, Stores.ENEMY_CAP)
	# cfg.terrain: reaproveita um terreno já gerado (testes que criam muitos mundos)
	terrain = cfg.terrain if cfg.has("terrain") else Terrain.new(Rng.new(_seed ^ 0x5bd1e995), 1, "movetest" if movetest else "run")
	var stats := Stats.new()
	var ch: Dictionary = cfg.character
	stats.add(ch.mods)
	if cfg.has("metaMods"): stats.add(cfg.metaMods)
	player = Player.new(ch, stats, C.xp_for_level(1))
	player.rerolls = cfg.get("rerolls", 2)
	player.banishes = cfg.get("banishes", 1)
	player.skips = cfg.get("skips", 1)
	player.revives = cfg.get("revives", 0)
	player.y = terrain.height(0, 0)
	player.py = player.y
	player.weapons.append(Weapons.make_weapon(C.WEAPON_BY_ID[ch.weapon], 0))
	relic = ch.relic.id
	if relic == "express_bag": relic_t = 30.0
	if relic == "cracked_grimoire": player.rerolls += 1
	if relic == "whispering_skull": stats.add({ "stat": "xpGain", "pct": 0.15 })
	ability_cd = 5
	ability_cd_max = 5
	megabonk = cfg.get("megabonk", false)
	challenge = cfg.get("challenge", "")
	locked = cfg.get("locked", {}).duplicate()
	if challenge == "one_weapon":
		for d in C.BASE_WEAPONS: locked[d.id] = true
	for id in locked:
		if C.WEAPON_BY_ID.has(id): banished[id] = true
	if megabonk: Bonk.setup_map(self)

# ---------------- Loop ----------------

func step(input: Player.InputFrame, dt: float = TICK) -> void:
	if state != "playing": return
	time += dt
	if not movetest:
		if not endless and time >= duration(): _start_final_swarm()
		elif not endless and not _swarm_warned and remaining() <= 30:
			_swarm_warned = true
			fx.toast("30 segundos para o Enxame Final.", "warn")
	horde_t -= dt
	aim_x = input.aim_x
	aim_z = input.aim_z
	gem_combo_t -= dt
	if gem_combo_t <= 0: gem_combo = 0
	ember_budget = 25
	glass_eye_budget = 12
	ability_cd -= dt
	ability_flash -= dt
	wall_t -= dt
	boss_warning -= dt
	if blood_moon > 0:
		blood_moon -= dt
		if blood_moon <= 0: fx.toast("O céu volta ao normal… por enquanto.", "info")
	if fog_t > 0: fog_t -= dt

	var t0 := _tic()
	Player.update(self, input, dt)
	t0 = _toc("player", t0)
	if movetest: return
	hash.build(enemies.s.count, enemies.x, enemies.z, enemies.s.alive)
	t0 = _toc("hash", t0)
	spawner.update(self, dt)
	t0 = _toc("spawn", t0)
	# Relógio (powerup do modo Megabonk): inimigos e chefes param no tempo
	if not power.has("clock"): Enemies.update_enemies(self, dt)
	t0 = _toc("enemies", t0)
	if not power.has("clock"): Bosses.update_bosses(self, dt)
	t0 = _toc("bosses", t0)
	Weapons.update_weapons(self, dt)
	t0 = _toc("weapons", t0)
	Items.update_items(self, dt)
	Signature.update(self, dt)
	t0 = _toc("items", t0)
	Entities.update_projectiles(self, dt)
	t0 = _toc("projectiles", t0)
	Entities.update_areas(self, dt)
	t0 = _toc("areas", t0)
	_flush_deferred()
	t0 = _toc("deferred", t0)
	Entities.update_pickups(self, dt)
	t0 = _toc("pickups", t0)
	_update_tracking(dt)
	t0 = _toc("tracking", t0)
	_update_interactables(input, dt)
	if megabonk: Bonk.update(self, dt)
	t0 = _toc("interact", t0)

	# Level up: um instante de 'câmera lenta' antes das cartas.
	if state == "playing" and pending_levels > 0:
		if _level_hold < 0:
			_level_hold = C.B.LEVELUP_HOLD_SEC
			fx.level_up()
		else:
			_level_hold -= dt
			if _level_hold <= 0:
				_level_hold = -1
				open_level_up()

func _tic() -> int:
	return Time.get_ticks_usec() if profile else 0

func _toc(name: String, t0: int) -> int:
	if not profile: return 0
	var now := Time.get_ticks_usec()
	var dtm := (now - t0) / 1000.0
	timings[name] = timings.get(name, dtm) * 0.95 + dtm * 0.05
	return now

## DPS recente (diretor), detecção de jogador parado (Mãos da Cova) e lava.
func _update_tracking(dt: float) -> void:
	var B: Dictionary = C.B
	var p := player
	_explore_t -= dt
	if _explore_t <= 0:
		_explore_t = B.FOG.everySec
		reveal(p.x, p.z)
	_dps_t += dt
	if _dps_t >= 1:
		dps_ema += (recent_dmg / _dps_t - dps_ema) / B.POWER_INDEX.dpsWindowSec
		recent_dmg = 0
		_dps_t = 0
	Scaling.update_power_index(self, dt)
	var S: Dictionary = B.STILLNESS
	_trail_tick -= dt
	if _trail_tick <= 0:
		_trail_tick = S.window / 8.0
		var k := (_trail_n % 8) * 2
		_trail_n += 1
		_trail[k] = p.x
		_trail[k + 1] = p.z
	var still: bool = _trail_n >= 8 and bosses.size() == 0 and time >= S.fromMin * 60.0
	if still:
		for k in range(0, 16, 2):
			if Js.hypot(_trail[k] - p.x, _trail[k + 1] - p.z) > S.radius:
				still = false
				break
	still_t = still_t + dt if still else maxf(0.0, still_t - dt * 2.0)

	if p.on_ground and terrain.is_lava(p.x, p.z):
		_lava_t -= dt
		if _lava_t <= 0:
			_lava_t = 0.25
			Combat.damage_player(self, p.stats.get_stat("maxHp") * B.LAVA.dmgPctPerSec * 0.25 * (1.0 + p.stats.get_stat("armor") / 50.0), "lava")
			fx.burst(p.x, p.y + 0.3, p.z, 0xff6d00, 6, 4)

# ---------------- Efeitos adiados ----------------

func _push_deferred() -> Array:
	if _deferred_n >= _deferred.size(): _deferred.append([0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, -1, 0, -1])
	_deferred_n += 1
	return _deferred[_deferred_n - 1]

## Explosão no fim do tick (não dentro de laços que usam o buffer de consulta).
func defer_blast(x: float, z: float, r: float, dmg: float, kb: float, slot: int, color: int) -> void:
	if _deferred_n > 256: return
	var d := _push_deferred()
	d[0] = 0; d[1] = x; d[3] = z; d[4] = r; d[5] = dmg; d[6] = kb; d[7] = slot; d[8] = color

## Raio para o inimigo mais próximo de (x,z), excluindo `from`.
func defer_chain(x: float, y: float, z: float, from: int, dmg: float, range_: float) -> void:
	if _deferred_n > 256: return
	var d := _push_deferred()
	d[0] = 1; d[1] = x; d[2] = y; d[3] = z; d[9] = from; d[5] = dmg; d[4] = range_

func _flush_deferred() -> void:
	# efeitos podem gerar novos efeitos: processa em ondas (máx. 4), alternando as filas
	var pass_ := 0
	while pass_ < 4 and _deferred_n > 0:
		pass_ += 1
		var n := _deferred_n
		var batch := _deferred
		_deferred = _deferred_spare
		_deferred_spare = batch
		_deferred_n = 0
		for q in n:
			var d: Array = batch[q]
			if d[0] == 0: Combat.blast_around(self, d[1], d[3], d[4], d[5], d[6], d[7], 0, d[8])
			else:
				var j := nearest_excluding_one(d[1], d[3], d[4], d[9])
				if j >= 0:
					fx.lightning(d[1], d[2], d[3], enemies.x[j], enemies.y[j] + 1, enemies.z[j], 0x80deea)
					Combat.hit_enemy(self, j, d[5], Items.ITEM_SLOT, 0, d[1], d[3], -1)
	_deferred_n = 0

# ---------------- Consultas ----------------

func query_enemies(x: float, z: float, r: float) -> int:
	return hash.query(x, z, r, qbuf)

## Os `n` inimigos vivos mais próximos dentro de `range`, ordenados.
func nearest_n(x: float, z: float, range_: float, n: int, out: PackedInt32Array) -> int:
	var e := enemies
	var q := hash.query(x, z, range_, qbuf)
	var r2 := range_ * range_
	var best := _nearest_dist
	var cnt := 0
	var lim := mini(n, out.size())
	var ex := e.x
	var ez := e.z
	var alive := e.s.alive
	for k in q:
		var i := qbuf[k]
		if not alive[i]: continue
		var dx := ex[i] - x
		var dz := ez[i] - z
		var d := dx * dx + dz * dz
		if d > r2: continue
		if cnt < lim:
			var j := cnt
			cnt += 1
			while j > 0 and best[j - 1] > d:
				best[j] = best[j - 1]
				out[j] = out[j - 1]
				j -= 1
			best[j] = d
			out[j] = i
		elif d < best[lim - 1]:
			var j := lim - 1
			while j > 0 and best[j - 1] > d:
				best[j] = best[j - 1]
				out[j] = out[j - 1]
				j -= 1
			best[j] = d
			out[j] = i
	return cnt

func nearest_excluding(x: float, z: float, range_: float, excl: PackedInt32Array, n_excl: int) -> int:
	var e := enemies
	var q := hash.query(x, z, range_, qbuf)
	var best := -1
	var bd := range_ * range_
	var ex := e.x
	var ez := e.z
	var alive := e.s.alive
	for k in q:
		var i := qbuf[k]
		if not alive[i]: continue
		var dx := ex[i] - x
		var dz := ez[i] - z
		var d := dx * dx + dz * dz
		if d >= bd: continue
		var skip := false
		for m in n_excl:
			if excl[m] == i:
				skip = true
				break
		if skip: continue
		bd = d
		best = i
	return best

## Invoca n inimigos em volta de (x, z) (afixo Invocador).
func defer_summon(def_idx: int, x: float, z: float, n: int) -> void:
	for k in n:
		var a := rng.range_f(0, TAU)
		Combat.spawn_enemy(self, def_idx, x + sin(a) * 2.0, z + cos(a) * 2.0)
	fx.burst(x, terrain.height(x, z) + 1.2, z, 0x76ff03, 10, 5)

func nearest_excluding_one(x: float, z: float, range_: float, excl: int) -> int:
	_single[0] = excl
	return nearest_excluding(x, z, range_, _single, 1)

## Contexto do escalonamento dos inimigos (ato, pesadelo, infinito).
func scaling_ctx() -> Dictionary:
	var N: Dictionary = C.B.NIGHTMARE
	return {
		"t": time,
		"playerLevel": player.level,
		"endlessSec": endless_sec(),
		"waves": stage_def.waves,
		"hpMult": stage_def.hpMult * (1.0 + nightmare * N.hp + difficulty) * Scaling.adaptive_for(self, "hp"),
		"powerOffsetSec": power_offset_sec(),
		"dmgMult": stage_def.dmgMult * (1.0 + nightmare * N.dmg + difficulty * 0.6) * Scaling.adaptive_for(self, "dmg"),
	}

## Segundos de linha de poder vividos antes desta fase (a arena vem depois da última).
func power_offset_sec() -> float:
	return C.power_offset_for_stage(stage + 1) if arena else stage_def.powerOffsetSec

## Minutos na linha de poder (fases seguintes continuam a curva).
func power_minutes() -> float:
	return (time + power_offset_sec()) / 60.0

func endless_sec() -> float:
	return maxf(0.0, time - _endless_start) if endless else 0.0

## Duração do cronômetro da fase atual (ou da arena final).
func duration() -> float:
	return C.B.RUN.arenaSec if arena else stage_def.duration

## Segundos restantes no cronômetro (negativo durante o Enxame Final).
func remaining() -> float:
	return duration() - time

func _start_final_swarm() -> void:
	endless = true
	_endless_start = duration()
	fx.toast("O ENXAME FINAL COMEÇOU. Ele não para.", "boss")
	fx.sfx("boss")
	fx.shake(1.2)

## Marca como vistas as células da névoa num raio em volta de (x, z).
func reveal(x: float, z: float) -> void:
	var F: Dictionary = C.B.FOG
	var n := int(F.cells)
	var mh := float(Terrain.MAP_HALF)
	var cell := (mh * 2.0) / n
	var r: float = F.revealRadius
	var c0 := maxi(0, int(floor((x - r + mh) / cell)))
	var c1 := mini(n - 1, int(floor((x + r + mh) / cell)))
	var r0 := maxi(0, int(floor((z - r + mh) / cell)))
	var r1 := mini(n - 1, int(floor((z + r + mh) / cell)))
	for rz in range(r0, r1 + 1):
		for cx in range(c0, c1 + 1):
			var px := -mh + (cx + 0.5) * cell
			var pz := -mh + (rz + 0.5) * cell
			if (px - x) * (px - x) + (pz - z) * (pz - z) <= r * r: explored[rz * n + cx] = 1

## A célula da névoa que contém (x, z) já foi vista?
func is_explored(x: float, z: float) -> bool:
	var n := int(C.B.FOG.cells)
	var mh := float(Terrain.MAP_HALF)
	var cell := (mh * 2.0) / n
	var cx := int(floor((x + mh) / cell))
	var cz := int(floor((z + mh) / cell))
	return cx >= 0 and cz >= 0 and cx < n and cz < n and explored[cz * n + cx] == 1

## Toda a XP do chão vem até o jogador (chefe derrotado).
func magnet_all() -> void:
	var g := pickups
	for k in g.s.count:
		if g.s.alive[k] and g.type[k] == Stores.PU_XP: g.attract[k] = 1

# ---------------- Progressão ----------------

func add_xp(v: float) -> void:
	var p := player
	xp_total += v
	p.xp += v
	while p.xp >= p.xp_next:
		p.xp -= p.xp_next
		p.level += 1
		p.xp_next = C.xp_for_level(p.level)
		pending_levels += 1
		if p.char.perLevel.size(): add_stats(p.char.perLevel)

func loadout() -> Dictionary:
	var ws := []
	for w in player.weapons: ws.append({ "id": w.def.id, "level": w.level, "maxLevel": w.def.maxLevel })
	var ps := []
	for p in player.passives: ps.append(p.duplicate())
	return { "weapons": ws, "passives": ps }

## Adiciona modificadores preservando a vida perdida quando a vida máxima muda.
func add_stats(mods) -> void:
	var p := player
	var before := p.stats.get_stat("maxHp")
	p.stats.add(mods)
	var after := p.stats.get_stat("maxHp")
	if after > before: p.hp += after - before
	p.hp = minf(p.hp, after)

func _roll(luck: float, count: int = 3, exclude: Dictionary = {}) -> Array:
	return Upgrades.roll_options(rng, loadout(), banished, luck, count, exclude, Items.available_items(self))

func open_level_up() -> void:
	options = _roll(player.stats.get_stat("luck"))
	state = "levelup"

func _find_weapon(id: String) -> Weapons.WeaponInst:
	for w in player.weapons:
		if w.def.id == id: return w
	return null

func _find_passive(id: String):
	for p in player.passives:
		if p.id == id: return p
	return null

func level_of(o: Dictionary) -> int:
	if o.type == "weaponUp":
		var w := _find_weapon(o.id)
		return w.level if w else 0
	if o.type == "passiveUp":
		var p = _find_passive(o.id)
		return p.level if p else 0
	if o.type == "item": return item_counts[C.ITEM_INDEX[o.id]]
	return 0

func apply_option(o: Dictionary) -> void:
	var p := player
	var k := Upgrades.rarity_mult(int(o.rarity))
	var UP: Dictionary = C.B.UPGRADE_POOL
	match o.type:
		"newWeapon":
			if p.weapons.size() < UP.maxWeapons: p.weapons.append(Weapons.make_weapon(C.WEAPON_BY_ID[o.id], p.weapons.size()))
		"weaponUp":
			var inst := _find_weapon(o.id)
			if inst:
				inst.level += 1
				Weapons.add_scaled(inst.bonus, inst.def.perLevel, k)
				Weapons.mark_weapon_dirty(inst)
		"newPassive":
			var def: Dictionary = C.PASSIVE_BY_ID[o.id]
			if p.passives.size() < UP.maxPassives:
				p.passives.append({ "id": def.id, "level": 1, "maxLevel": def.maxLevel })
				add_stats(def.perLevel)
		"passiveUp":
			var own = _find_passive(o.id)
			if own:
				own.level += 1
				var mods := []
				for m in C.PASSIVE_BY_ID[o.id].perLevel: mods.append(Stats.scale_modifier(m, k))
				add_stats(mods)
		"item":
			Items.add_item(self, o.id)
		"statBuff":
			if o.has("mod"): add_stats(o.mod)
		"jumpBuff":
			Bonk.apply_jump_buff(self, o)
		"gold":
			p.gold += UP.fillerGold
			max_gold = maxf(max_gold, p.gold)
		"heal":
			p.hp = minf(p.stats.get_stat("maxHp"), p.hp + p.stats.get_stat("maxHp") * UP.fillerHealPct)

static func _fmt(v: float, d: int = 0) -> String:
	var m := pow(10.0, d)
	var r := Js.round(v * m) / m
	var s := str(int(r)) if r == floor(r) else String.num(r, d)
	return s.replace(".", ",")

## Linhas "antes → depois" para a carta de upgrade (ex.: "Dano: 13 → 17").
func preview_lines(o: Dictionary) -> Array:
	var p := player
	if o.type == "weaponUp":
		var inst := _find_weapon(o.id)
		if not inst: return []
		var nxt := Weapons.empty_weapon_stats()
		nxt.merge(inst.bonus, true)
		Weapons.add_scaled(nxt, inst.def.perLevel, Upgrades.rarity_mult(int(o.rarity)))
		var a := Weapons.compute_weapon_stats(inst.def, inst.bonus, p.stats.all(), Weapons.empty_weapon_stats())
		var b := Weapons.compute_weapon_stats(inst.def, nxt, p.stats.all(), Weapons.empty_weapon_stats())
		var out := []
		for row in [["Dano", "damage", 0, "", 1.0], ["Recarga", "cooldown", 2, "s", 1.0], ["Quantidade", "amount", 0, "", 1.0],
				["Área", "area", 0, "%", 100.0], ["Duração", "duration", 0, "%", 100.0], ["Perfuração", "pierce", 0, "", 1.0],
				["Queimadura", "burn", 0, "/s", 1.0], ["Velocidade", "speed", 1, "", 1.0]]:
			var key: String = row[1]
			if absf(a[key] - b[key]) > 1e-4:
				out.append("%s: %s%s → %s%s" % [row[0], _fmt(a[key] * row[4], row[2]), row[3], _fmt(b[key] * row[4], row[2]), row[3]])
		return out
	if o.type == "passiveUp" or o.type == "newPassive" or o.type == "statBuff":
		var mods := []
		if o.type == "statBuff": mods = [o.mod]
		else:
			for m in C.PASSIVE_BY_ID[o.id].perLevel: mods.append(Stats.scale_modifier(m, 1.0 if o.type == "newPassive" else Upgrades.rarity_mult(int(o.rarity))))
		var out := []
		for m in mods:
			var st: String = m.stat
			var before := p.stats.get_stat(st)
			var all_mods := p.stats.mods.duplicate()
			all_mods.append(m)
			var after := Stats.compute_stat(p.stats.base[st], all_mods, st)
			var pct_stat: bool = st in ["damage", "attackSpeed", "area", "duration", "projSpeed", "xpGain", "goldGain", "knockback", "critChance", "critDamage", "lifesteal", "luck"]
			var lbl: String = Upgrades.STAT_LABELS[st]
			lbl = lbl.substr(0, 1).to_upper() + lbl.substr(1)
			out.append(("%s: %s%% → %s%%" % [lbl, _fmt(before * 100), _fmt(after * 100)]) if pct_stat else ("%s: %s → %s" % [lbl, _fmt(before, 1), _fmt(after, 1)]))
		return out
	return []

func choose(index: int) -> void:
	if state == "merchant":
		_buy(index)
		return
	if index < 0 or index >= options.size() or (state != "levelup" and state != "shrine"): return
	apply_option(options[index])
	fx.sfx("click")
	_finish_choice()

func _finish_choice() -> void:
	if state == "levelup":
		pending_levels = maxi(0, pending_levels - 1)
		if pending_levels > 0:
			open_level_up()
			return
	options = []
	state = "playing"

func reroll() -> void:
	if state == "merchant":
		_reroll_merchant()
		return
	if state != "levelup" or player.rerolls <= 0: return
	player.rerolls -= 1
	options = _roll(player.stats.get_stat("luck"))

func banish(index: int) -> void:
	if index < 0 or index >= options.size(): return
	var o: Dictionary = options[index]
	if state != "levelup" or player.banishes <= 0 or o.type == "gold" or o.type == "heal": return
	player.banishes -= 1
	banished[o.id] = true
	var keep := {}
	for x in options: keep[x.id] = true
	var repl := _roll(player.stats.get_stat("luck"), 1, keep)
	options.remove_at(index)
	if repl.size(): options.insert(index, repl[0])

func skip() -> void:
	if state == "merchant":
		close_merchant()
		return
	if state != "levelup" or player.skips <= 0: return
	player.skips -= 1
	player.gold += C.B.UPGRADE_POOL.skipGold
	_finish_choice()

# ---------------- Mercador ----------------

func item_price(rarity: int) -> float:
	var M: Dictionary = C.B.MERCHANT
	return Js.round(M.price[rarity] * (1.0 + (total_time + time) / M.doubleEverySec))

func _roll_merchant_offers() -> Array:
	var avail := Items.available_items(self)
	var out := []
	var t := 0
	while t < 20 and out.size() < C.B.MERCHANT.offers:
		t += 1
		var it = Upgrades.roll_item(rng, player.stats.get_stat("luck") + 0.5, avail, 1)
		if it == null: continue
		var dup := false
		for o in out:
			if o.id == it.id: dup = true
		if dup: continue
		out.append({ "type": "item", "id": it.id, "rarity": int(it.rarity), "price": item_price(int(it.rarity)) })
	return out

func open_merchant(idx: int) -> void:
	if idx < 0 or idx >= terrain.sites.size(): return
	var s: Dictionary = terrain.sites[idx]
	if s.kind != "merchant": return
	if not s.has("offers"): s.offers = Bonk.merchant_offers(self, int(s.tier)) if s.has("tier") else _roll_merchant_offers()
	merchant_site = idx
	options = s.offers
	state = "merchant"
	fx.sfx("chest")

func _buy(index: int) -> void:
	if index < 0 or index >= options.size(): return
	if megabonk and Bonk.buy(self, index): return
	var o: Dictionary = options[index]
	if o.get("sold", false) or not o.has("price"): return
	if player.gold < o.price:
		fx.toast("Ouro insuficiente (precisa de %d)." % int(o.price), "warn")
		return
	player.gold -= o.price
	o.sold = true
	Items.add_item(self, o.id)
	fx.sfx("gold")
	fx.toast("Comprado: %s" % C.ITEM_BY_ID[o.id].name, "good")

func _reroll_merchant() -> void:
	if merchant_site < 0 or merchant_site >= terrain.sites.size(): return
	var s: Dictionary = terrain.sites[merchant_site]
	if s.kind != "merchant": return
	if player.gold < C.B.MERCHANT.rerollCost: return
	player.gold -= C.B.MERCHANT.rerollCost
	s.offers = Bonk.merchant_offers(self, int(s.tier)) if s.has("tier") else _roll_merchant_offers()
	options = s.offers

func close_merchant() -> void:
	if state != "merchant": return
	merchant_site = -1
	options = []
	state = "playing"

# ---------------- Baús e santuários ----------------

func add_chest(x: float, z: float, free: bool, kind: String = "") -> void:
	if kind == "": kind = "elite" if free else "iron"
	terrain.chests.append({ "x": x, "z": z, "cost": 0.0, "opened": false, "free": free, "kind": kind })

## Custo em ouro (0 para baús grátis e de sangue).
func chest_cost(kind: String = "iron") -> float:
	var CH: Dictionary = C.B.CHEST
	var k: float = CH.kindMult[kind]
	if not k: return 0.0
	var n := chests_opened
	var base: float = CH.base + n * CH.perOpen + n * n * CH.perOpenSq
	return Js.round(base * k)

## Custo em vida do baú de sangue.
func blood_cost() -> float:
	return Js.round(player.stats.get_stat("maxHp") * C.B.CHEST.bloodHpPct)

func cost_of(c: Dictionary) -> float:
	return 0.0 if c.free else chest_cost(c.kind)

## Arma pronta para evoluir (nível máximo + tomo exigido).
func evolution_candidate() -> Weapons.WeaponInst:
	for w in player.weapons:
		if not w.def.has("evolution"): continue
		if w.level < w.def.maxLevel: continue
		if _find_passive(w.def.evolution.requires) != null: return w
	return null

func open_chest(idx: int) -> void:
	if idx < 0 or idx >= terrain.chests.size(): return
	var c: Dictionary = terrain.chests[idx]
	if c.opened: return
	var CH: Dictionary = C.B.CHEST
	var cost := cost_of(c)
	var p := player
	if p.gold < cost:
		fx.toast("Ouro insuficiente (precisa de %d)." % int(cost), "warn")
		return
	# Chave do Coveiro (modo Megabonk): chance de abrir de graça
	if cost > 0 and megabonk and Bonk.key_free(self):
		cost = 0.0
		fx.toast("A Chave do Coveiro gira sozinha: baú de graça!", "good")
	if c.kind == "blood":
		var hp_cost := blood_cost()
		if p.hp <= hp_cost + 1:
			fx.toast("O baú pede %d de vida. Você não aguentaria." % int(hp_cost), "warn")
			return
		p.hp -= hp_cost
		p.hurt_flash = 0.3
		fx.sfx("hurt")
		fx.burst(c.x, terrain.height(c.x, c.z) + 1, c.z, 0x8b0000, 30, 6)
	c.opened = true
	var y := terrain.height(c.x, c.z)

	if c.kind == "mimic":
		# Não cobra: o "baú" acorda.
		var i := Combat.spawn_enemy(self, C.ENEMY_INDEX.mimic, c.x, c.z)
		if i >= 0: enemies.atkT[i] = 0.8
		fx.toast("É UM MÍMICO!", "boss")
		fx.sfx("growl")
		fx.shake(0.8)
		fx.burst(c.x, y + 1, c.z, 0x8b0000, 30, 8)
		return

	p.gold -= cost
	# só baús pagos com ouro encarecem os próximos
	if cost > 0:
		chests_opened += 1
		chests_opened_total += 1
	fx.sfx("chest")
	fx.burst(c.x, y + 1, c.z, 0xffd54f if c.kind == "gold" else (0xff1744 if c.kind == "blood" else 0xd7ccc8), 30, 8)

	var evo := evolution_candidate()
	if evo != null:
		var from: String = evo.def.name
		evo.def = C.WEAPON_BY_ID[evo.def.evolution.into]
		Weapons.mark_weapon_dirty(evo)
		evolutions += 1
		fx.toast("EVOLUÇÃO! %s → %s" % [from, evo.def.name], "boss")
		fx.sfx("evolve")
		fx.shake(0.6)
		if c.kind != "gold": return
	var luck: float = p.stats.get_stat("luck") + CH.luck[c.kind]
	var rolls := 2 if (c.kind == "gold" and evo == null) else 1
	var rn: Array = C.B.RARITY.names
	for r in rolls:
		# Baús dão principalmente ITENS (estilo survivors); o resto é upgrade.
		if rng.next() < CH.itemChance[c.kind]:
			var it = Upgrades.roll_item(rng, luck, Items.available_items(self), 2 if c.kind == "gold" else 0)
			if it != null:
				Items.add_item(self, it.id)
				fx.item_get(it.id)
				fx.toast("%s: %s (%s)" % [CHEST_NAMES[c.kind], it.name, rn[int(it.rarity)]], "boss" if it.rarity >= 3 else "good")
				continue
		var opts := Upgrades.roll_options(rng, loadout(), banished, luck, 1)
		if opts.is_empty(): return
		var opt: Dictionary = opts[0]
		var lvl := level_of(opt)
		apply_option(opt)
		var t := Upgrades.describe_option(opt, lvl)
		var rarity := (" (%s)" % rn[int(opt.rarity)]) if (opt.type == "weaponUp" or opt.type == "passiveUp") else ""
		fx.toast("%s: %s — %s%s" % [CHEST_NAMES[c.kind], t.title, t.tag, rarity], "good")

## Altar de sangue: troca vida máxima por uma bênção forte.
func use_altar(idx: int) -> void:
	if idx < 0 or idx >= terrain.sites.size(): return
	var s: Dictionary = terrain.sites[idx]
	var p := player
	if s.used or s.kind != "altar": return
	var cost := Js.round(p.stats.get_stat("maxHp") * C.B.SITES.altarHpPct)
	if p.hp <= cost + 1:
		fx.toast("O altar exige %d de vida." % int(cost), "warn")
		return
	s.used = true
	p.hp -= cost
	p.hurt_flash = 0.3
	fx.sfx("altar")
	fx.burst(s.x, terrain.height(s.x, s.z) + 1.5, s.z, 0xb71c1c, 50, 9)
	options = Upgrades.roll_shrine_buffs(rng, p.stats.get_stat("luck") + C.B.SITES.altarLuck)
	state = "shrine"

func _update_interactables(input: Player.InputFrame, dt: float) -> void:
	var p := player
	var SI: Dictionary = C.B.SITES
	var RUN: Dictionary = C.B.RUN
	near_chest = -1
	var chests: Array = terrain.chests
	for i in chests.size():
		var c: Dictionary = chests[i]
		if c.opened: continue
		var dx: float = c.x - p.x
		var dz: float = c.z - p.z
		if dx * dx + dz * dz < 2.8 * 2.8:
			near_chest = i
			break
	near_site = -1
	var sites: Array = terrain.sites
	for i in sites.size():
		var s: Dictionary = sites[i]
		if s.used: continue
		var d := Js.hypot(s.x - p.x, s.z - p.z)
		if s.kind == "campfire":
			if d < 4.5:
				near_site = i
				var mx := p.stats.get_stat("maxHp")
				if p.hp < mx and challenge != "no_heal":
					var heal := minf(minf(mx * SI.campfireHealPerSec * dt, mx - p.hp), s.charge * mx)
					p.hp += heal
					s.charge -= heal / mx
					if s.charge <= 0.001:
						s.used = true
						fx.toast("A fogueira se apaga.", "info")
		elif d < 3.4 and near_chest < 0: near_site = i

	var portal = terrain.portal
	near_portal = portal != null and portal_state != "boss" and Js.hypot(portal.x - p.x, portal.z - p.z) < RUN.portalRadius

	if input.interact:
		if near_chest >= 0: open_chest(near_chest)
		elif near_site >= 0:
			var kind: String = sites[near_site].kind
			if kind == "altar": use_altar(near_site)
			elif kind == "merchant": open_merchant(near_site)
			elif megabonk: Bonk.interact(self, near_site)
		elif near_portal: use_portal()

	# Arena: altares que quebram a proteção do chefe final (ficar dentro carrega).
	if boss_warded:
		var left := 0
		for a in altars:
			if a.done: continue
			if Js.hypot(a.x - p.x, a.z - p.z) < RUN.altarRadius:
				a.charge += dt
				if a.charge >= RUN.altarSec:
					a.done = true
					fx.sfx("shrine")
					fx.burst(a.x, terrain.height(a.x, a.z) + 1, a.z, 0xb388ff, 40, 9)
			else: a.charge = maxf(0.0, a.charge - dt * 0.5)
			if not a.done: left += 1
		if left == 0: _unward_boss()

	# Covis: o vilão acorda quando você chega perto.
	for l in terrain.lairs:
		if l.state != 0: continue
		if Js.hypot(l.x - p.x, l.z - p.z) < SI.lairWakeDist:
			l.state = 1
			var idx: int = C.ENEMY_INDEX[l.villain]
			spawner.spawn_villain(self, idx, l.x, l.z)
			fx.toast("Você invadiu o covil de %s!" % C.ENEMIES[idx].name, "boss")

	active_shrine = -1
	var shrines: Array = terrain.shrines
	for i in shrines.size():
		var s: Dictionary = shrines[i]
		if s.used: continue
		var inside: bool = Js.hypot(s.x - p.x, s.z - p.z) < s.r
		if not inside:
			# Megabonk: sair da bolha zera a carga; no clássico ela só decai
			s.charge = 0.0 if megabonk else maxf(0.0, s.charge - dt * 0.5)
			continue
		active_shrine = i
		s.charge += dt * Bonk.charge_speed(self) if megabonk else dt
		if s.charge >= SI.shrineTime.get(s.kind, SI.shrineTime.power * 1.5):
			s.used = true
			_activate_shrine(s.kind, s.x, s.z)
			if megabonk: Bonk.on_shrine_charged(self, s)

func shrine_progress(i: int) -> float:
	if i < 0 or i >= terrain.shrines.size(): return 0.0
	var s: Dictionary = terrain.shrines[i]
	return minf(1.0, s.charge / C.B.SITES.shrineTime.get(s.kind, C.B.SITES.shrineTime.power * 1.5))

func _activate_shrine(kind: String, x: float, z: float) -> void:
	var SI: Dictionary = C.B.SITES
	fx.sfx("shrine")
	fx.burst(x, terrain.height(x, z) + 1, z, 0xb71c1c if kind == "curse" else 0x80d8ff, 40, 9)
	if kind == "power" or kind == "golden":
		# Santuário Dourado (Bonk): as três bênçãos vêm com sorte altíssima (quase sempre lendárias)
		options = Upgrades.roll_shrine_buffs(rng, player.stats.get_stat("luck") + (4.0 if kind == "golden" else 0.0) + (Bonk.shrine_luck(self) if megabonk else 0.0))
		if megabonk: Bonk.add_jump_buff(self, kind == "golden")
		state = "shrine"
	elif kind == "greed":
		var g := Js.round((SI.greedGold.base + time * SI.greedGold.perSec) * player.stats.get_stat("goldGain"))
		player.gold += g
		max_gold = maxf(max_gold, player.gold)
		fx.toast("Santuário da Ganância: +%d de ouro… e eles ouviram." % int(g), "warn")
		if megabonk:
			difficulty += 0.05
			run_essence += 3
			fx.toast("Dificuldade +5% · +✦3", "warn")
		var ring: String = stage_def.waves[0].mix[0].id
		spawner.run_event(self, { "at": time, "type": "ring", "enemy": ring, "count": 20, "message": "" })
	else:
		curse += 1
		add_stats({ "stat": "xpGain", "pct": SI.curseXp })
		fx.toast("Maldição aceita: mais inimigos, +%d%% de XP." % int(Js.round(SI.curseXp * 100)), "warn")

# ---------------- Chefes e atos ----------------

func add_boss(idx: int, kind: String) -> void:
	var b := Bosses.BossState.new()
	b.idx = idx
	b.kind = kind
	b.atk_t = 2.5
	bosses.append(b)

func remove_boss(idx: int) -> void:
	for k in bosses.size():
		if bosses[k].idx == idx:
			bosses.remove_at(k)
			return

## Chefe derrotado. Na arena, é o fim da campanha (vitória); numa fase, abre o portal.
func on_boss_defeated() -> void:
	magnet_all()
	acts_cleared = maxi(acts_cleared, stage)
	if arena:
		won = true
		boss_warded = false
		altars = []
		state = "victory"
		fx.toast("O CEIFADOR COROADO CAIU! A NOITE ACABOU.", "boss")
		return
	portal_state = "open"
	if not endless and time < duration() - C.B.RUN.afterBossSec:
		# o tempo que sobrava se perde: os marcos que ficaram para trás não acontecem mais
		time = duration() - C.B.RUN.afterBossSec
		var evs: Array = stage_def.events
		while spawner.event_idx < evs.size() and evs[spawner.event_idx].at <= time: spawner.event_idx += 1
	fx.toast("%s CAIU!" % String(C.ENEMY_BY_ID[stage_def.bossId].name).to_upper(), "boss")
	fx.toast("O portal se abriu. Entre antes do Enxame Final!" if has_next_stage() else "O portal se abriu.", "warn")

## Há uma próxima fase?
func has_next_stage() -> bool:
	return stage < C.LAST_STAGE

## Portal: invoca o chefe da fase, leva à arena final ou atravessa para a próxima fase.
func use_portal() -> void:
	var portal = terrain.portal
	if portal == null or state != "playing": return
	if portal_state == "idle":
		if stage_def.finalArena:
			enter_arena()
			return
		portal_state = "boss"
		var idx: int = C.ENEMY_INDEX[stage_def.bossId]
		var a := rng.range_f(0, TAU)
		spawner.spawn_villain(self, idx, portal.x + sin(a) * 9.0, portal.z + cos(a) * 9.0)
		fx.toast("%s ATRAVESSA O PORTAL!" % String(C.ENEMIES[idx].name).to_upper(), "boss")
	elif portal_state == "open" and has_next_stage(): advance_stage()

## Arena do chefe final: mapa pequeno e fechado, cronômetro próprio, sem eventos.
func enter_arena() -> void:
	var RUN: Dictionary = C.B.RUN
	total_time += time
	time = 0
	arena = true
	endless = false
	_swarm_warned = false
	portal_state = "boss"
	stage_version += 1
	terrain = Terrain.new(Rng.new(_seed ^ 0xa5e1a), stage, "arena")
	_reset_map()
	var p := player
	p.x = 0; p.px = 0
	p.z = RUN.arenaRadius * 0.6; p.pz = p.z
	p.y = terrain.height(p.x, p.z); p.py = p.y
	var idx: int = C.ENEMY_INDEX[stage_def.bossId]
	spawner.spawn_villain(self, idx, 0, -RUN.arenaRadius * 0.4)
	fx.toast("A ARENA DO CEIFADOR COROADO", "boss")
	fx.toast("Derrote-o em %d minutos." % int(Js.round(RUN.arenaSec / 60.0)), "warn")

## O chefe final muda de fase: fica protegido e surgem altares na arena.
func ward_boss(i: int) -> void:
	if not arena or boss_warded: return
	var RUN: Dictionary = C.B.RUN
	boss_warded = true
	enemies.immuneT[i] = 1e9
	var a0 := rng.range_f(0, TAU)
	var r: float = RUN.arenaRadius * 0.65
	altars = []
	for k in int(RUN.altars):
		var a: float = a0 + (float(k) / RUN.altars) * TAU
		altars.append({ "x": sin(a) * r, "z": cos(a) * r, "charge": 0.0, "done": false })
	fx.toast("Ele se protege com a coroa! Tome os altares.", "boss")
	fx.sfx("bell")

func _unward_boss() -> void:
	boss_warded = false
	altars = []
	for b in bosses:
		if b.kind == "boss": enemies.immuneT[b.idx] = 0
	fx.toast("A proteção caiu! Ataque!", "good")
	fx.shake(1)

func continue_endless() -> void:
	if state == "victory":
		state = "playing"
		endless = true
		_endless_start = minf(time, duration())
		fx.toast("Noite eterna: a horda não para de crescer.", "warn")

## Desce para o próximo ato: novo mapa e novos inimigos; o jogador mantém a build.
func advance_stage() -> void:
	if portal_state != "open" or not has_next_stage(): return
	total_time += time
	time = 0
	stage += 1
	champion_t = C.B.CHAMPION.firstAtSec
	stage_def = C.stage_def(stage)
	stage_version += 1
	endless = false
	_swarm_warned = false
	portal_state = "idle"
	terrain = Terrain.new(Rng.new(_seed ^ ((0x9e3779b9 * stage) & 0xFFFFFFFF)), stage)
	if megabonk: Bonk.setup_map(self)
	_reset_map()
	var p := player
	p.x = 0; p.px = 0
	p.z = 0; p.pz = 0
	p.y = terrain.height(0, 0); p.py = p.y
	fx.toast(String(stage_def.name).to_upper(), "boss")
	fx.toast(stage_def.subtitle, "warn")
	fx.sfx("boss")

## Limpa o mapa para uma fase nova e cura o jogador.
func _reset_map() -> void:
	explored.fill(0)
	enemies.s.clear()
	proj.s.clear()
	pickups.s.clear()
	areas.s.clear()
	bosses.clear()
	spawner = Spawner.new()
	blood_moon = 0
	fog_t = 0
	still_t = 0
	_trail_n = 0
	chests_opened = chests_opened / 2
	horde_t = 0
	boss_warded = false
	altars = []
	var p := player
	p.vx = 0; p.vz = 0; p.vy = 0
	p.hp = p.stats.get_stat("maxHp")
	p.iframes = 2
	state = "playing"

# ---------------- Resultado ----------------

func summary() -> Dictionary:
	var items := 0
	for v in item_counts: items += v
	return {
		"character": player.char.id,
		"seconds": total_time + time,
		"overtimeSec": endless_sec(),
		"kills": player.kills,
		"level": player.level,
		"gold": player.gold,
		"maxGold": max_gold,
		"won": won,
		"minibossKilled": miniboss_killed,
		"evolutions": evolutions,
		"villains": villains_killed,
		"reaperKilled": reaper_killed,
		"acts": acts_cleared,
		"stage": stage,
		"nightmare": nightmare,
		"items": items,
		"killsByEnemy": kills_by_enemy.duplicate(),
		"killsByWeapon": kills_by.duplicate(),
		"damageByWeapon": damage_by.duplicate(),
		"urns": urns_broken,
		"chests": chests_opened_total,
		"bells": bells_done,
		"angels": angels_used,
		"cauldrons": cauldrons_used,
		"tombs": tombs_done,
		"difficultyPct": roundi(difficulty * 100.0),
		"challenge": challenge,
		"essenceBonus": run_essence,
	}
