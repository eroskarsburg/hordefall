class_name Items
## Gatilhos dos itens (src/game/items.ts). Os números ficam em content (ITEMS[].n).

## Slot de cooldown/atribuição de dano dos itens (armas usam 0..5, habilidades 7).
const ITEM_SLOT := 6

static func n(id: String, key: String) -> float:
	return C.ITEM_BY_ID[id].n[key]

static func item_count(w, id: String) -> int:
	return w.item_counts[C.ITEM_INDEX[id]]

## Máximo de cópias: o do item ou o padrão da raridade.
static func item_max(d: Dictionary) -> int:
	return int(d.get("max", C.B.ITEM_MAX_BY_RARITY[int(d.rarity)]))

## Adiciona uma cópia do item (aplica os modificadores passivos).
static func add_item(w, id: String) -> void:
	var def: Dictionary = C.ITEM_BY_ID[id]
	var k: int = C.ITEM_INDEX[id]
	if w.item_counts[k] >= item_max(def): return
	w.item_counts[k] += 1
	if def.has("mods"):
		var mods := []
		for m in def.mods: mods.append(Stats.scale_modifier(m, 1))
		w.add_stats(mods)
	w.item_version += 1
	if def.get("bonk", false): Bonk.on_item_added(w, id)

## Itens que ainda podem ser obtidos (respeitando `max`).
static func available_items(w) -> Array:
	var out := []
	if w.challenge == "no_items": return out
	for d in C.ITEMS:
		# itens do modo Megabonk só aparecem nele
		if d.get("bonk", false) and not w.megabonk: continue
		if w.item_counts[C.ITEM_INDEX[d.id]] < item_max(d) and not w.locked.has(d.id): out.append(d)
	return out

## Multiplicador de dano de itens + embalo contra o inimigo `i`.
static func item_damage_mult(w, i: int, def: Dictionary) -> float:
	var e: Stores.EnemyStore = w.enemies
	var m: float = 1.0 + w.momentum_bonus
	var crown := item_count(w, "bone_crown")
	if crown and (e.elite[i] or C.is_boss_like(def)): m *= 1.0 + crown * n("bone_crown", "pct")
	# Cachecol do Enforcado (modo Megabonk): dano extra no ar
	var scarf := item_count(w, "hanged_scarf")
	if scarf and not w.player.on_ground: m *= 1.0 + scarf * n("hanged_scarf", "pct")
	var sh := item_count(w, "reaper_shackles")
	if sh and (e.slowT[i] > 0 or e.burnT[i] > 0): m *= 1.0 + sh * n("reaper_shackles", "pct")
	return m

## Chamado em cada acerto com dano (não em DoT).
static func on_item_hit(w, i: int, dmg: float, crit: bool) -> void:
	var e: Stores.EnemyStore = w.enemies
	var nail := item_count(w, "rusty_nail")
	if nail and w.rng.next() < nail * n("rusty_nail", "chance"):
		e.burnT[i] = 3
		var d: float = n("rusty_nail", "dps") * w.player.stats.get_stat("damage")
		if d > e.burnDps[i]: e.burnDps[i] = d
		e.burnSlot[i] = ITEM_SLOT
	if not crit: return
	if item_count(w, "blood_pact"):
		var p: Player = w.player
		var mx := p.stats.get_stat("maxHp")
		p.hp = minf(mx, p.hp + mx * n("blood_pact", "heal"))
	var eye := item_count(w, "glass_eye")
	if eye and w.glass_eye_budget > 0:
		w.glass_eye_budget -= 1
		# adiado: buscar vizinhos aqui corromperia o buffer de consulta de quem chamou
		w.defer_chain(e.x[i], e.y[i] + 1, e.z[i], i, dmg * eye * n("glass_eye", "frac"), n("glass_eye", "range"))

## Chamado ao matar.
static func on_item_kill(w, x: float, z: float, elite: bool) -> void:
	var p: Player = w.player
	var D := p.stats.get_stat("damage")
	var bell := item_count(w, "death_bell")
	if bell and w.ember_budget > 0 and w.rng.next() < bell * n("death_bell", "chance"):
		w.ember_budget -= 1
		w.defer_blast(x, z, n("death_bell", "r"), n("death_bell", "dmg") * D, 4, ITEM_SLOT, 0xb0bec5)
	if elite and item_count(w, "blood_vial"):
		var mx := p.stats.get_stat("maxHp")
		p.hp = minf(mx, p.hp + mx * n("blood_vial", "heal") * item_count(w, "blood_vial"))
		w.fx.sfx("heal")
	var heart := item_count(w, "beating_heart")
	if heart:
		w.heart_kills += heart
		var per := n("beating_heart", "per")
		if w.heart_kills >= per and w.heart_bonus < n("beating_heart", "cap"):
			w.heart_kills -= per
			w.heart_bonus += 1
			w.add_stats({ "stat": "maxHp", "flat": 1.0 })
	if item_count(w, "necro_tome") and w.rng.next() < n("necro_tome", "chance"):
		# alma aliada: projétil teleguiado de vida longa que atravessa a horda
		var a: float = w.rng.range_f(0, TAU)
		var pi := Combat.spawn_proj(w, 0, Stores.PK_HOMING, x, w.terrain.height(x, z) + 1.2, z, sin(a), cos(a), 14, n("necro_tome", "dmg") * D,
			n("necro_tome", "life"), 0.5, 12, ITEM_SLOT, 0x76ff03, 0, 0, 1, -1)
		if pi >= 0: w.proj.art[pi] = int(C.VFX.SOUL)

## Ao pular.
static func on_item_jump(w) -> void:
	var c := item_count(w, "crow_feather")
	if not c: return
	var p: Player = w.player
	var cnt := int(n("crow_feather", "count") * c)
	for k in cnt:
		var a := p.facing + (k - (cnt - 1) / 2.0) * 0.28
		var pi := Combat.spawn_proj(w, 0, Stores.PK_STRAIGHT, p.x, p.y + 1.2, p.z, sin(a), cos(a), 24, n("crow_feather", "dmg") * p.stats.get_stat("damage"), 1.2, 0.35, 2, ITEM_SLOT, 0x90a4ae, 0, 0, 2)
		if pi >= 0: w.proj.art[pi] = int(C.VFX.FEATHER)

## Ao sofrer dano. Retorna o multiplicador de dano recebido.
static func on_item_hurt(w, strong: bool) -> float:
	var p: Player = w.player
	var rose := item_count(w, "black_rose")
	if rose and w.time >= w.rose_t:
		w.rose_t = w.time + 0.5
		var cnt := int(n("black_rose", "count") * rose)
		for k in cnt:
			var a := (float(k) / cnt) * TAU
			var pi := Combat.spawn_proj(w, 0, Stores.PK_STRAIGHT, p.x, p.y + 1, p.z, sin(a), cos(a), 20, n("black_rose", "dmg") * p.stats.get_stat("damage"), 0.8, 0.35, 3, ITEM_SLOT, 0xad1457, 0, 0, 3)
			if pi >= 0: w.proj.art[pi] = int(C.VFX.THORN)
	var crown := item_count(w, "bone_crown")
	return maxf(0.3, 1.0 - crown * n("bone_crown", "pct")) if (strong and crown) else 1.0

## Efeitos periódicos (chamado a cada tick).
static func update_items(w, dt: float) -> void:
	var p: Player = w.player
	# Embalo: velocidade acima da base vira dano (e alimenta o Embalo Infernal).
	var base := p.stats.get_stat("moveSpeed")
	var fast := maxf(0.0, minf(1.0, (p.speed2d() / base - 1.0) / C.B.MOMENTUM.span))
	var hell := item_count(w, "hell_momentum")
	w.momentum_bonus = fast * C.B.MOMENTUM.maxBonus + (hell * n("hell_momentum", "dmg") if fast > 0.3 else 0.0)
	if hell and fast > 0.3:
		w.trail_t -= dt
		if w.trail_t <= 0:
			w.trail_t = 0.22
			Combat.spawn_area(w, Stores.AR_POOL, p.x, p.z, 1.6, 1.6, 0, n("hell_momentum", "trail") * p.stats.get_stat("damage"), ITEM_SLOT, 0xff6d00, { "burn": 4.0, "art": int(C.VFX.FIRE_TRAIL) })

	# Boneca Amaldiçoada (relíquia da Duda): espinhos rosa teleguiados a partir do ombro
	if w.relic == "cursed_doll":
		w.doll_t -= dt
		if w.doll_t <= 0:
			w.doll_t = 3
			var t: int = w.nearest_excluding_one(p.x, p.z, 26, -1)
			if t >= 0:
				var b := atan2(w.enemies.x[t] - p.x, w.enemies.z[t] - p.z)
				for k in range(-1, 2):
					var a := b + k * 0.45
					# slot 7 = habilidade/relíquia (estatística de dano)
					var pi := Combat.spawn_proj(w, 0, Stores.PK_HOMING, p.x + 0.9, p.y + 2.1, p.z, sin(a), cos(a), 17, 9.0 * p.stats.get_stat("damage"), 2.2, 0.45, 1, 7, 0xff4fa3, 0, 0.1, 1, t)
					if pi >= 0: w.proj.art[pi] = int(C.VFX.THORN)
				w.fx.sfx("blink")

	var lantern := item_count(w, "ghost_lantern")
	if lantern:
		w.lantern_t -= dt * lantern
		if w.lantern_t <= 0:
			w.lantern_t = n("ghost_lantern", "every")
			var t: int = w.nearest_excluding_one(p.x, p.z, 30, -1)
			if t >= 0:
				var a := atan2(w.enemies.x[t] - p.x, w.enemies.z[t] - p.z)
				var pi := Combat.spawn_proj(w, 0, Stores.PK_HOMING, p.x, p.y + 1.8, p.z, sin(a), cos(a), 18, n("ghost_lantern", "dmg") * p.stats.get_stat("damage"), 2.5, 0.5, 2, ITEM_SLOT, 0x80d8ff, 0, 0.1, 2, t)
				if pi >= 0: w.proj.art[pi] = int(C.VFX.LANTERN)

	if item_count(w, "stopped_clock"):
		w.clock_t -= dt
		if w.clock_t <= 0:
			w.clock_t = n("stopped_clock", "every")
			var e: Stores.EnemyStore = w.enemies
			var R := n("stopped_clock", "r")
			var q: int = w.query_enemies(p.x, p.z, R)
			var qb: PackedInt32Array = w.qbuf
			for k in q:
				var i := qb[k]
				if not e.s.alive[i]: continue
				e.slowT[i] = n("stopped_clock", "dur")
				e.slowAmt[i] = 0.95
			w.fx.toast("O tempo para.", "info")
			w.fx.sfx("bell")
			w.fx.burst(p.x, p.y + 1.5, p.z, 0xb0bec5, 40, 12)

## Velocidade extra dos inimigos (Coroa do Eclipse).
static func enemy_speed_mult(w) -> float:
	return (1.0 + item_count(w, "eclipse_crown") * n("eclipse_crown", "enemySpeed")) * (1.3 if w.challenge == "swift_horde" else 1.0)

## Redução de recarga da habilidade (Ampulheta Rachada).
static func ability_cd_mult(w) -> float:
	return maxf(0.5, 1.0 - item_count(w, "cracked_hourglass") * n("cracked_hourglass", "abilityCdr"))

## Chance de supercrítico (Olho do Abismo).
static func super_crit_chance(w) -> float:
	return item_count(w, "abyss_eye") * n("abyss_eye", "chance")
