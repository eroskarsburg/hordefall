class_name Stats
extends RefCounted
## Ficha de atributos (src/core/stats.ts). final = (base + Σflat) × max(0, 1 + Σpct) × Πmult
## Um modificador é um Dictionary { stat, flat?, pct?, mult? }.

const STAT_IDS: Array[String] = [
	"maxHp", "regen", "armor", "moveSpeed", "damage", "attackSpeed", "area", "amount",
	"duration", "projSpeed", "critChance", "critDamage", "lifesteal", "magnet", "luck",
	"xpGain", "goldGain", "knockback",
]

const BASE_STATS := {
	"maxHp": 100.0, "regen": 0.0, "armor": 0.0, "moveSpeed": 10.6, "damage": 1.0, "attackSpeed": 1.0,
	"area": 1.0, "amount": 0.0, "duration": 1.0, "projSpeed": 1.0, "critChance": 0.05, "critDamage": 1.5,
	"lifesteal": 0.0, "magnet": 4.0, "luck": 0.0, "xpGain": 1.0, "goldGain": 1.0, "knockback": 1.0,
}

## Soft caps globais (preenchidos por Content a partir de balance.SOFT_CAPS): stat → [joelho, máximo].
static var soft_caps: Dictionary = {}

static func compute_stat(base: float, mods: Array, stat: String) -> float:
	var flat := 0.0
	var pct := 0.0
	var mult := 1.0
	for m in mods:
		if m.stat != stat: continue
		if m.get("flat", 0.0): flat += m.flat
		if m.get("pct", 0.0): pct += m.pct
		if m.has("mult"): mult *= m.mult
	return (base + flat) * maxf(0.0, 1.0 + pct) * mult

static func scale_modifier(m: Dictionary, k: float) -> Dictionary:
	var out := { "stat": m.stat }
	if m.has("flat"): out.flat = m.flat * k
	if m.has("pct"): out.pct = m.pct * k
	if m.has("mult"): out.mult = 1.0 + (m.mult - 1.0) * k
	return out

## Retorno decrescente acima do joelho: aproxima-se do máximo sem passar.
static func soft_cap(v: float, knee: float, mx: float) -> float:
	if v <= knee: return v
	var span := mx - knee
	return knee + span * (1.0 - exp(-(v - knee) / span))

var base: Dictionary
var mods: Array = []
var cache: Dictionary
var dirty := true
var version := 0

func _init(b: Dictionary = BASE_STATS) -> void:
	base = b.duplicate()
	cache = base.duplicate()

func add(m) -> void:
	if m is Array: mods.append_array(m)
	else: mods.append(m)
	dirty = true
	version += 1

## Tira um modificador adicionado antes (mesma referência). Para efeitos temporários.
func remove(m) -> void:
	var ms: Array = m if m is Array else [m]
	for x in ms:
		var k := mods.find(x)
		if k >= 0: mods.remove_at(k)
	dirty = true
	version += 1

func get_stat(id: String) -> float:
	if dirty: _recompute()
	return cache[id]

func all() -> Dictionary:
	if dirty: _recompute()
	return cache

func _recompute() -> void:
	for id in STAT_IDS: cache[id] = compute_stat(base[id], mods, id)
	cache.critChance = maxf(0.0, cache.critChance)
	cache.attackSpeed = maxf(0.1, cache.attackSpeed)
	cache.moveSpeed = maxf(2.0, cache.moveSpeed)
	# piso: tomos malditos + Pacto de Sangue não podem zerar a vida
	cache.maxHp = maxf(20.0, cache.maxHp)
	for id in soft_caps:
		var c: Array = soft_caps[id]
		cache[id] = soft_cap(cache[id], c[0], c[1])
	dirty = false
