class_name Upgrades
## Opções de subida de nível, santuários e textos (src/game/upgrades.ts).
## Opção: { type, id, rarity, mod?, price?, sold? }

const STAT_LABELS := {
	"maxHp": "vida máxima", "regen": "vida/s", "armor": "armadura", "moveSpeed": "velocidade", "damage": "dano",
	"attackSpeed": "vel. de ataque", "area": "área", "amount": "projéteis", "duration": "duração", "projSpeed": "vel. de projétil",
	"critChance": "chance de crítico", "critDamage": "dano crítico", "lifesteal": "roubo de vida", "magnet": "coleta",
	"luck": "sorte", "xpGain": "XP", "goldGain": "ouro", "knockback": "empurrão",
}
const PERCENT_FLAT := ["critChance", "critDamage", "lifesteal", "luck"]

const SHRINE_BUFFS := [
	{ "stat": "damage", "pct": 0.08 },
	{ "stat": "attackSpeed", "pct": 0.07 },
	{ "stat": "area", "pct": 0.08 },
	{ "stat": "moveSpeed", "pct": 0.06 },
	{ "stat": "maxHp", "flat": 15.0 },
	{ "stat": "armor", "flat": 4.0 },
	{ "stat": "critChance", "flat": 0.04 },
	{ "stat": "critDamage", "flat": 0.15 },
	{ "stat": "xpGain", "pct": 0.1 },
	{ "stat": "luck", "flat": 0.06 },
	{ "stat": "regen", "flat": 0.4 },
	{ "stat": "duration", "pct": 0.08 },
	{ "stat": "projSpeed", "pct": 0.1 },
	{ "stat": "magnet", "pct": 0.2 },
]

static var _evolved_from: Dictionary = {}

## Arma base de cada evolução.
static func evolved_from() -> Dictionary:
	if _evolved_from.is_empty():
		for w in C.WEAPONS:
			if w.has("evolution"): _evolved_from[w.evolution.into] = w.id
	return _evolved_from

static func rarity_mult(r: int) -> float:
	return C.B.RARITY.mult[r]

## Pesos de raridade: a sorte multiplica as raridades altas exponencialmente.
static func rarity_weights(luck: float) -> Array:
	var l := maxf(0.0, luck)
	var out := []
	var bw: Array = C.B.RARITY.baseWeights
	for i in bw.size(): out.append(bw[i] * pow(1.0 + l * C.B.RARITY.luckGain, i))
	return out

static func roll_rarity(rng: Rng, luck: float) -> int:
	return maxi(0, Rng.weighted_index(rarity_weights(luck), rng.next()))

## Sorteia um item (raridade pela sorte; se não houver item daquela raridade, desce).
static func roll_item(rng: Rng, luck: float, available: Array, min_rarity: int = 0):
	if available.is_empty(): return null
	var r := maxi(min_rarity, roll_rarity(rng, luck))
	while r >= 0:
		var pool := []
		for i in available:
			if int(i.rarity) == r: pool.append(i)
		if pool.size(): return rng.pick(pool)
		r -= 1
	return rng.pick(available)

## l: { weapons: [{id, level, maxLevel}], passives: [...] }; banished: Dictionary usado como conjunto.
static func candidates(l: Dictionary, banished: Dictionary) -> Array:
	var out := []
	var W: Dictionary = C.B.UPGRADE_POOL.weights
	var owned_base := {}
	var ef := evolved_from()
	for w in l.weapons:
		owned_base[w.id] = true
		if ef.has(w.id): owned_base[ef[w.id]] = true
	var owned_p := {}
	for p in l.passives: owned_p[p.id] = true
	for w in l.weapons:
		if w.level < w.maxLevel and not banished.has(w.id): out.append({ "type": "weaponUp", "id": w.id, "w": W.weaponUp })
	if l.weapons.size() < C.B.UPGRADE_POOL.maxWeapons:
		for d in C.BASE_WEAPONS:
			if not owned_base.has(d.id) and not banished.has(d.id): out.append({ "type": "newWeapon", "id": d.id, "w": W.newWeapon })
	for p in l.passives:
		if p.level < p.maxLevel and not banished.has(p.id): out.append({ "type": "passiveUp", "id": p.id, "w": W.passiveUp })
	if l.passives.size() < C.B.UPGRADE_POOL.maxPassives:
		for d in C.PASSIVES:
			if not owned_p.has(d.id) and not banished.has(d.id): out.append({ "type": "newPassive", "id": d.id, "w": W.cursedPassive if d.get("cursed", false) else W.newPassive })
	return out

## Sorteia até `count` opções distintas (sem reposição); completa com itens e depois ouro/cura.
static func roll_options(rng: Rng, l: Dictionary, banished: Dictionary, luck: float, count: int = 3, exclude: Dictionary = {}, items = null) -> Array:
	var pool := []
	for c in candidates(l, banished):
		if not exclude.has(c.id): pool.append(c)
	var out := []
	while out.size() < count and pool.size() > 0:
		var ws := []
		for c in pool: ws.append(c.w)
		var k := Rng.weighted_index(ws, rng.next())
		var c: Dictionary = pool.pop_at(k)
		var is_new: bool = c.type == "newWeapon" or c.type == "newPassive"
		out.append({ "type": c.type, "id": c.id, "rarity": 0 if is_new else roll_rarity(rng, luck) })
	if items != null:
		var avail := []
		for i in items:
			if not exclude.has(i.id): avail.append(i)
		var added := 0
		var tries := 0
		while out.size() < count and added < C.B.ITEMS_PER_FILLER_LEVELUP and tries < 12:
			tries += 1
			var it = roll_item(rng, luck, avail)
			if it == null: break
			var dup := false
			for o in out:
				if o.id == it.id: dup = true
			if dup: continue
			out.append({ "type": "item", "id": it.id, "rarity": int(it.rarity) })
			added += 1
	var fillers := ["heal", "gold"]
	while out.size() < count and fillers.size() > 0:
		var t: String = fillers.pop_front()
		if not exclude.has(t): out.append({ "type": t, "id": t, "rarity": 0 })
	return out

static func roll_shrine_buffs(rng: Rng, luck: float, count: int = 3) -> Array:
	var pool := rng.shuffle(SHRINE_BUFFS.duplicate()).slice(0, count)
	var out := []
	for m in pool:
		var rarity := roll_rarity(rng, luck + 0.3)
		out.append({ "type": "statBuff", "id": m.stat, "rarity": rarity, "mod": Stats.scale_modifier(m, rarity_mult(rarity)) })
	return out

# ---------- Texto ----------

## Número no formato do jogo: até 2 casas, vírgula decimal.
static func num(v: float) -> String:
	var r := Js.round(v * 100.0) / 100.0
	var s: String
	if r == floor(r): s = str(int(r))
	elif r * 10.0 == Js.round(r * 10.0): s = "%.1f" % r
	else: s = "%.2f" % r
	return s.replace(".", ",")

static func pct(v: float) -> String:
	return num(v * 100.0) + "%"

static func sign_(v: float) -> String:
	return "+" if v >= 0 else ""

static func describe_modifier(m: Dictionary) -> String:
	var label: String = STAT_LABELS[m.stat]
	if m.get("pct", 0.0): return "%s%s %s" % [sign_(m.pct), pct(m.pct), label]
	if m.get("flat", 0.0):
		return ("%s%s %s" % [sign_(m.flat), pct(m.flat), label]) if m.stat in PERCENT_FLAT else ("%s%s %s" % [sign_(m.flat), num(m.flat), label])
	if m.get("mult", 0.0): return "×%s %s" % [num(m.mult), label]
	return label

static func describe_weapon_gain(per: Dictionary, k: float) -> Array:
	var lines := []
	var f := func(key: String) -> float: return per.get(key, 0.0) * k
	if f.call("damage"): lines.append("+%s dano" % num(f.call("damage")))
	if f.call("cooldown"): lines.append("%ss recarga" % num(f.call("cooldown")))
	if f.call("amount"): lines.append("+%s quantidade" % num(f.call("amount")))
	if f.call("area"): lines.append("+%s área" % pct(f.call("area")))
	if f.call("duration"): lines.append("+%s duração" % pct(f.call("duration")))
	if f.call("speed"): lines.append("+%s velocidade" % num(f.call("speed")))
	if f.call("pierce"): lines.append("+%s perfuração" % num(f.call("pierce")))
	if f.call("burn"): lines.append("+%s queimadura/s" % num(f.call("burn")))
	if f.call("crit"): lines.append("+%s crítico" % pct(f.call("crit")))
	if f.call("slow"): lines.append("+%s lentidão" % pct(f.call("slow")))
	if f.call("knockback"): lines.append("+%s empurrão" % num(f.call("knockback")))
	return lines

## { icon, title, tag, lines }
static func describe_option(o: Dictionary, current_level: int = 0) -> Dictionary:
	var k := rarity_mult(int(o.rarity))
	match o.type:
		"newWeapon":
			var d: Dictionary = C.WEAPON_BY_ID[o.id]
			return { "icon": d.icon, "title": d.name, "tag": "Nova arma", "lines": [d.desc] }
		"weaponUp":
			var d: Dictionary = C.WEAPON_BY_ID[o.id]
			return { "icon": d.icon, "title": d.name, "tag": "Nível %d" % (current_level + 1), "lines": describe_weapon_gain(d.perLevel, k) }
		"newPassive":
			var d: Dictionary = C.PASSIVE_BY_ID[o.id]
			var lines := []
			for m in d.perLevel: lines.append(describe_modifier(m))
			return { "icon": d.icon, "title": d.name, "tag": "Tomo maldito" if d.get("cursed", false) else "Novo tomo", "lines": lines }
		"passiveUp":
			var d: Dictionary = C.PASSIVE_BY_ID[o.id]
			var lines := []
			for m in d.perLevel: lines.append(describe_modifier(Stats.scale_modifier(m, k)))
			return { "icon": d.icon, "title": d.name, "tag": "Nível %d" % (current_level + 1), "lines": lines }
		"statBuff":
			return { "icon": "statBuff", "title": "Bênção do Santuário", "tag": "Permanente", "lines": [describe_modifier(o.mod)] }
		"jumpBuff":
			return Bonk.describe_jump_buff(o)
		"item":
			var d: Dictionary = C.ITEM_BY_ID[o.id]
			return { "icon": d.icon, "title": d.name, "tag": "Item ", "lines": [d.desc] }
		"gold":
			return { "icon": "goldGain", "title": "Bolsa de Ouro", "tag": "Recompensa", "lines": ["+%d de ouro" % int(C.B.UPGRADE_POOL.fillerGold)] }
		_:
			return { "icon": "heal", "title": "Poção Vital", "tag": "Recompensa", "lines": ["Recupera %d%% da vida" % int(Js.round(C.B.UPGRADE_POOL.fillerHealPct * 100.0))] }
