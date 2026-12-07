class_name Scaling
## Escala da horda: camada de tempo, camada adaptativa (Índice de Poder), afixos, armadura e
## resistências (src/game/scaling.ts).

const AF_SHIELDED := 1
const AF_VOLATILE := 2
const AF_AURA := 4
const AF_SUMMONER := 8
const AF_WARDED := 16
const AFFIX_LIST := [AF_SHIELDED, AF_VOLATILE, AF_AURA, AF_SUMMONER, AF_WARDED]
const AFFIX_NAMES := { AF_SHIELDED: "Escudado", AF_VOLATILE: "Volátil", AF_AURA: "Profanador", AF_SUMMONER: "Invocador", AF_WARDED: "Protegido" }
## Cor da aura do afixo (render).
const AFFIX_COLORS := { AF_SHIELDED: 0x4fc3f7, AF_VOLATILE: 0xff6d00, AF_AURA: 0xb388ff, AF_SUMMONER: 0x76ff03, AF_WARDED: 0xffd54f }

## Soft caps do balanceamento → ficha de atributos (como na carga do módulo TS).
static func install_soft_caps() -> void:
	C.ensure()
	Stats.soft_caps = C.B.SOFT_CAPS.duplicate()

## Nomes dos afixos de uma máscara, ex.: `(Escudado, Volátil)`.
static func affix_label(mask: int) -> String:
	var names := []
	for a in AFFIX_LIST:
		if mask & a: names.append(AFFIX_NAMES[a])
	return "(%s)" % ", ".join(names) if names.size() else ""

## Valor da curva no minuto `m` (interpolação log-linear; extrapola pelo último trecho).
static func curve_at(c: Array, m: float) -> float:
	if m <= c[0][0]: return c[0][1]
	for i in range(1, c.size()):
		if m <= c[i][0] or i == c.size() - 1:
			var m0: float = c[i - 1][0]
			var v0: float = c[i - 1][1]
			var m1: float = c[i][0]
			var v1: float = c[i][1]
			var k := (m - m0) / (m1 - m0)
			return exp(log(v0) + k * (log(v1) - log(v0)))
	return c[c.size() - 1][1]

## Vida efetiva do jogador (sobrevivência).
static func player_ehp(w) -> float:
	var s: Stats = w.player.stats
	var mx := s.get_stat("maxHp")
	return mx * (1.0 + maxf(0.0, s.get_stat("armor")) / C.B.COMBAT.armorK) * (1.0 + (20.0 * s.get_stat("regen")) / mx + 4.0 * s.get_stat("lifesteal"))

## Pontuação de itens: Σ cópias · (raridade + 1).
static func item_score(w) -> float:
	var s := 0.0
	var ic: PackedInt32Array = w.item_counts
	for k in C.ITEMS.size(): s += ic[k] * (C.ITEMS[k].rarity + 1)
	return s

## Recalcula o Índice de Poder (1×/s) e interpola o multiplicador adaptativo.
static func update_power_index(w, dt: float) -> void:
	w.pi_t -= dt
	if w.pi_t > 0: return
	var step: float = 1.0 - w.pi_t
	w.pi_t = 1.0
	var m: float = w.power_minutes()
	var PI_: Dictionary = C.B.POWER_INDEX
	var pi: Dictionary = w.pi
	pi.dps = maxf(0.01, w.dps_ema / curve_at(PI_.expectedDps, m))
	pi.ehp = maxf(0.05, player_ehp(w) / curve_at(PI_.expectedEhp, m))
	pi.level = maxf(0.05, w.player.level / curve_at(PI_.expectedLevel, m))
	pi.items = (1.0 + item_score(w)) / (1.0 + curve_at(PI_.expectedItems, m))
	var wt: Dictionary = PI_.weights
	w.power_index = pow(pi.dps, wt.dps) * pow(pi.ehp, wt.ehp) * pow(pi.level, wt.level) * pow(pi.items, wt.items)
	var target := 1.0
	var A: Dictionary = C.B.ADAPTIVE
	if not w.adaptive_off and (w.time / 60.0 >= PI_.activeFromMin or w.stage > 1):
		if w.power_index > A.deadHi: target = 1.0 + (w.power_index - A.deadHi) * A.gainUp
		elif w.power_index < A.deadLo: target = 1.0 - (A.deadLo - w.power_index) * A.gainDown
		target = minf(A.max, maxf(A.min, target))
	w.adaptive_target = target
	var rate: float = A.lerpUpPerSec if target > w.adaptive else A.lerpDownPerSec
	w.adaptive += (target - w.adaptive) * minf(1.0, rate * step)

## Multiplicador de um canal (hp, dmg, rate, elite).
static func adaptive_for(w, ch: String) -> float:
	return 1.0 + (w.adaptive - 1.0) * C.B.ADAPTIVE.shares[ch]

## Multiplicador de chefes/vilões/elites: o IP direto, limitado (mira o TTK alvo).
static func boss_power_mult(w) -> float:
	return minf(C.B.ADAPTIVE.bossMax, maxf(C.B.ADAPTIVE.bossMin, w.power_index))

## Chance de um spawn comum vir como elite.
static func elite_chance(w) -> float:
	var m: float = w.time / 60.0
	var E: Dictionary = C.B.ELITE_SPAWN
	if m < E.fromMin and w.stage == 1: return 0.0
	return minf(E.cap, E.base + E.perMin * m) * adaptive_for(w, "elite")

## Armadura plana do inimigo.
static func enemy_armor(w, def: Dictionary, elite: int, common_hp: float) -> float:
	var A: Dictionary = C.B.ARMOR
	var m: float = w.power_minutes()
	var ramp := maxf(0.0, minf(1.0, (m - A.fromMin) / (A.fullAtMin - A.fromMin)))
	if ramp <= 0: return 0.0
	var cat: float = A.byCategory.get(def.category, 1.0)
	var kind: float = A.boss if def.behavior == "boss" else (A.elite if elite else 1.0)
	return ramp * A.pctOfCommonHp * common_hp * cat * kind

## Elemento do dano que vem do slot (armas); itens e habilidades = 'none'.
static func element_of_slot(w, slot: int) -> String:
	if slot < 0 or slot >= w.player.weapons.size(): return "none"
	return C.B.WEAPON_ELEMENT.get(w.player.weapons[slot].def.kind, "none")

static func resist_of(def: Dictionary, el: String) -> float:
	var r: Dictionary = C.B.RESIST.get(def.category, {})
	return r.get(el, 0.0)

## Sorteia `n` afixos distintos para o elite `i`.
static func roll_affixes(w, i: int, n: int) -> void:
	var e: Stores.EnemyStore = w.enemies
	var mask := 0
	for k in n:
		var a: int = AFFIX_LIST[int(floor(w.rng.next() * AFFIX_LIST.size()))]
		var tries := 0
		while tries < 6 and (mask & a):
			a = AFFIX_LIST[int(floor(w.rng.next() * AFFIX_LIST.size()))]
			tries += 1
		mask |= a
	e.affix[i] = mask
	e.affixT[i] = 2
	if mask & AF_SHIELDED:
		var sh: float = e.maxHp[i] * C.B.AFFIXES.shielded.shieldPct
		e.shield[i] = sh
		e.shieldMax[i] = sh

## Comportamento dos afixos (chamado no loop dos inimigos).
static func update_affixes(w, i: int, dt: float) -> void:
	var e: Stores.EnemyStore = w.enemies
	var AF: Dictionary = C.B.AFFIXES
	var mask := e.affix[i]
	if mask & AF_SHIELDED:
		e.shieldT[i] += dt
		if e.shieldT[i] > AF.shielded.regenDelay and e.shield[i] < e.shieldMax[i]:
			e.shield[i] = minf(e.shieldMax[i], e.shield[i] + e.shieldMax[i] * AF.shielded.regenPerSec * dt)
	if e.immuneT[i] > 0: e.immuneT[i] -= dt
	e.affixT[i] -= dt
	if e.affixT[i] > 0: return
	e.affixT[i] = 0.5
	if mask & AF_AURA:
		var n: int = w.query_enemies(e.x[i], e.z[i], AF.aura.radius)
		var qb: PackedInt32Array = w.qbuf
		for k in n: e.buffT[qb[k]] = 0.8
	if mask & AF_WARDED:
		e.wardT[i] -= 0.5
		if e.wardT[i] <= 0:
			e.wardT[i] = AF.warded.every
			e.immuneT[i] = AF.warded.duration
			w.fx.burst(e.x[i], e.y[i] + 1.5, e.z[i], 0xffd54f, 12, 5)
	if mask & AF_SUMMONER:
		e.summonT[i] -= 0.5
		if e.summonT[i] <= 0:
			e.summonT[i] = AF.summoner.every
			var def: Dictionary = C.ENEMIES[e.type[i]]
			var sid: int = C.ENEMY_INDEX.get(def.get("summons", "ghoul"), C.ENEMY_INDEX.ghoul)
			w.defer_summon(sid, e.x[i], e.z[i], AF.summoner.count)

## Afixo Volátil: explosão telegrafada onde o elite morreu.
static func on_affix_death(w, i: int) -> void:
	var e: Stores.EnemyStore = w.enemies
	if e.affix[i] & AF_VOLATILE:
		var V: Dictionary = C.B.AFFIXES.volatile
		Combat.spawn_area(w, Stores.AR_TELEGRAPH, e.x[i], e.z[i], V.radius, 0.2, V.delay, e.dmg[i] * V.dmgMult, -1, 0xff6d00, { "art": int(C.VFX.SLAM) })

## Dano depois das defesas do inimigo. Retorna o dano na vida.
static func mitigate(w, i: int, dmg: float, slot: int, direct: bool) -> float:
	var e: Stores.EnemyStore = w.enemies
	if e.immuneT[i] > 0: return 0.0
	var def: Dictionary = C.ENEMIES[e.type[i]]
	var res := resist_of(def, element_of_slot(w, slot))
	if res: dmg *= 1.0 - res
	if direct and e.armor[i] > 0: dmg = maxf(dmg * C.B.ARMOR.minFrac, dmg - e.armor[i])
	if e.buffT[i] > 0: dmg *= C.B.AFFIXES.aura.dmgTaken
	if e.shield[i] > 0:
		var a := minf(e.shield[i], dmg)
		e.shield[i] -= a
		e.shieldT[i] = 0
		w.recent_dmg += a
		dmg -= a
	return dmg
