class_name C
## Conteúdo do jogo (src/content), lido de data/content.json — gerado por `npm run parity` na raiz.
## Os dados ficam em dicionários com os mesmos nomes de campo do TypeScript; as funções do conteúdo
## (curvas, escala, loja, conquistas) estão portadas aqui.

const DATA_PATH := "res://data/content.json"

static var loaded := false
static var B: Dictionary  ## balance.ts
static var CHARACTERS: Array
static var ENEMIES: Array
static var CATEGORY_INFO: Dictionary
static var LAIR_VILLAINS: Array
static var ITEMS: Array
static var SHOP: Array
static var STAGES: Array
static var PASSIVES: Array
static var TIPS: Array
static var WAVES: Array
static var WAVES_ACT2: Array
static var WAVES_ACT3: Array
static var WEAPONS: Array
static var BASE_WEAPONS: Array
static var WEAPON_STAT_LABELS: Dictionary
static var VFX: Dictionary
static var WEAPON_VFX: Dictionary
static var PALETTE: Dictionary
static var AMBIENT: Dictionary
static var ACHIEVEMENTS: Array
static var META: Dictionary

static var CHARACTER_BY_ID: Dictionary
static var ENEMY_BY_ID: Dictionary
static var ENEMY_INDEX: Dictionary
static var ITEM_BY_ID: Dictionary
static var ITEM_INDEX: Dictionary
static var WEAPON_BY_ID: Dictionary
static var PASSIVE_BY_ID: Dictionary
static var SHOP_BY_ID: Dictionary
static var LAST_STAGE: int

static func ensure() -> void:
	if loaded: return
	var f := FileAccess.open(DATA_PATH, FileAccess.READ)
	assert(f != null, "data/content.json ausente: rode `npm run parity` na raiz")
	var d: Dictionary = Js.decode_tree(JSON.parse_string(f.get_as_text()))
	B = d.balance
	CHARACTERS = d.characters.CHARACTERS
	ENEMIES = d.enemies.ENEMIES
	CATEGORY_INFO = d.enemies.CATEGORY_INFO
	LAIR_VILLAINS = d.enemies.LAIR_VILLAINS
	ITEMS = d.items.ITEMS
	SHOP = d.meta.SHOP
	META = d.meta
	STAGES = d.stages.STAGES
	LAST_STAGE = int(d.stages.LAST_STAGE)
	PASSIVES = d.passives.PASSIVES
	TIPS = d.tips.TIPS
	WAVES = d.waves.WAVES
	WAVES_ACT2 = d.waves.WAVES_ACT2
	WAVES_ACT3 = d.waves.WAVES_ACT3
	WEAPONS = d.weapons.WEAPONS
	BASE_WEAPONS = d.weapons.BASE_WEAPONS
	WEAPON_STAT_LABELS = d.weapons.WEAPON_STAT_LABELS
	VFX = d.vfx.VFX
	WEAPON_VFX = d.vfx.WEAPON_VFX
	PALETTE = d.palette.PALETTE
	AMBIENT = d.palette.AMBIENT
	ACHIEVEMENTS = d.achievements.ACHIEVEMENTS
	# As fases referenciam as mesmas tabelas de ondas (no TS são o mesmo objeto).
	var tables := [WAVES, WAVES_ACT2, WAVES_ACT3]
	for i in STAGES.size(): STAGES[i].waves = tables[i]
	# Armas base: mesmos objetos da lista completa.
	BASE_WEAPONS = []
	for w in WEAPONS:
		WEAPON_BY_ID[w.id] = w
		if not w.get("evolved", false) and not w.has("hero"): BASE_WEAPONS.append(w)
	for i in ENEMIES.size():
		ENEMY_BY_ID[ENEMIES[i].id] = ENEMIES[i]
		ENEMY_INDEX[ENEMIES[i].id] = i
	for i in ITEMS.size():
		ITEM_BY_ID[ITEMS[i].id] = ITEMS[i]
		ITEM_INDEX[ITEMS[i].id] = i
	for c in CHARACTERS: CHARACTER_BY_ID[c.id] = c
	for p in PASSIVES: PASSIVE_BY_ID[p.id] = p
	for s in SHOP: SHOP_BY_ID[s.id] = s
	loaded = true

# ---------------------------------------------------------------- balance.ts

static func expected_dps(m: float) -> float:
	return B.POWER_LINE.P0 * pow(1.0 + maxf(0.0, m), B.POWER_LINE.K)

static func power_offset_for_stage(n: int) -> float:
	var s := 0.0
	var sec: Array = B.RUN.stageSec
	for i in mini(maxi(0, n - 1), sec.size()): s += sec[i]
	return s

static func pressure_at(m: float) -> float:
	var c: Array = B.PRESSURE_CURVE
	if m <= c[0][0]: return c[0][1]
	for i in range(1, c.size()):
		if m <= c[i][0]:
			var m0: float = c[i - 1][0]
			var p0: float = c[i - 1][1]
			var m1: float = c[i][0]
			var p1: float = c[i][1]
			return p0 + ((m - m0) / (m1 - m0)) * (p1 - p0)
	return c[c.size() - 1][1]

static func xp_for_level_formula(n: float) -> float:
	var x: Dictionary = B.XP_CURVE
	return floor(x.a + x.b * n + x.d * pow(n, x.c))

static func xp_for_level(level: float) -> float:
	return xp_for_level_formula(level)

# ---------------------------------------------------------------- stages.ts

static func mark_sec(stage: int, frac: float) -> float:
	return Js.round(B.RUN.stageSec[stage - 1] * frac)

static func stage_def(n: int) -> Dictionary:
	return STAGES[maxi(0, mini(STAGES.size() - 1, n - 1))]

# ---------------------------------------------------------------- waves.ts

static func segment_at(minute: float, waves: Array = []) -> Dictionary:
	if waves.is_empty(): waves = WAVES
	for s in waves:
		if minute >= s.from and minute < s.to: return s
	return waves[waves.size() - 1]

static func segment_avg_hp(s: Dictionary) -> float:
	if s.has("_avgHp"): return s._avgHp
	var tw := 0.0
	for x in s.mix: tw += x.w
	var v := 0.0
	for x in s.mix: v += ENEMY_BY_ID[x.id].hp * x.w
	v /= tw
	s._avgHp = v
	return v

## ctx: { t, playerLevel, endlessSec, waves, hpMult, dmgMult, powerOffsetSec? } → { hp, dmg }
static func enemy_scaling(c: Dictionary) -> Dictionary:
	var m: float = c.t / 60.0
	var mp: float = (c.t + c.get("powerOffsetSec", 0.0)) / 60.0
	var seg := segment_at(m, c.waves)
	var target := expected_dps(mp) * pressure_at(mp)
	var hp := maxf(B.ENEMY_HP.floor, target / (seg.rate * segment_avg_hp(seg)))
	var dmg: float = 1.0 + B.ENEMY_DMG.slope * mp
	if c.endlessSec > 0:
		var extra: float = c.endlessSec / 60.0
		hp *= pow(B.ENDLESS.hpPerMin, extra)
		dmg *= pow(B.ENDLESS.dmgPerMin, extra)
	return { "hp": hp * c.hpMult, "dmg": dmg * c.dmgMult }

# ---------------------------------------------------------------- enemies.ts / meta.ts

static func is_boss_like(d: Dictionary) -> bool:
	return d.behavior == "boss" or d.behavior == "miniboss" or d.behavior == "villain"

static func shop_cost(def: Dictionary, level: int) -> float:
	return Js.round(def.baseCost * pow(level + 1, 1.4))

static func essence_from_run(gold: float, kills: float, seconds: float, won: bool) -> float:
	var raw := minf(gold, 1500.0) * 0.2 + kills / 30.0 + (seconds / 60.0) * 6.0
	return floor(raw * (1.5 if won else 1.0))

# ---------------------------------------------------------------- achievements.ts

static func _kw(r: Dictionary, field: String, key: String) -> float:
	return r[field].get(key, 0.0)

static func achievement_check(id: String, r: Dictionary) -> bool:
	match id:
		"first_run": return true
		"survive_5": return r.seconds >= 300
		"survive_10": return r.seconds >= 600
		"miniboss": return r.minibossKilled
		"villain": return r.villains - (1 if r.minibossKilled else 0) > 0
		"villains_3": return r.villains >= 3
		"win": return r.won
		"reaper": return r.reaperKilled
		"act2": return r.acts >= 2
		"abyss": return r.stage >= 2
		"nightmare1": return r.won and r.nightmare >= 1
		"hoarder": return r.items >= 12
		"mimic": return _kw(r, "killsByEnemy", "mimic") > 0
		"kills_1500": return r.kills >= 1500
		"level_30": return r.level >= 30
		"evolve": return r.evolutions > 0
		"halo_1000": return _kw(r, "killsByWeapon", "sun_halo") + _kw(r, "killsByWeapon", "solar_crown") >= 1000
		"rich": return r.maxGold >= 300
		"endless_20": return r.seconds >= 1200
	push_error("conquista desconhecida: " + id)
	return false
