class_name Bonk
## Mecânicas no estilo Megabonk (só com `w.megabonk`; as runs de paridade com a versão Three.js
## ficam sem elas): urnas quebráveis, Anjo de Pedra (item grátis), Caldeirão da Bruxa (copia um
## item por ouro), Sino do Desafio (onda de elites → baú dourado), Lápide Maldita (vilão extra,
## +dificuldade, essência), Santuário do Ímã (puxa todo XP e ouro do mapa), pulos extras e altura
## do pulo nas bênçãos do santuário e Dificuldade como atributo (inimigos mais fortes e numerosos).

const URN_R := 1.4

## Gera urnas e locais novos no mapa (rng próprio, depois do resto: não mexe no mapa clássico).
static func setup_map(w) -> void:
	var t: Terrain = w.terrain
	w.urns = []
	if t.layout != "run": return
	var rng := Rng.new((w._seed ^ 0x0b0a7) + t.stage * 7919)
	var ph := float(Terrain.PLAY_HALF)
	var tries := 0
	while w.urns.size() < Terrain.by_area(220) and tries < 3000:
		tries += 1
		var x := rng.range_f(-ph + 10, ph - 10)
		var z := rng.range_f(-ph + 10, ph - 10)
		if t.slope_at(x, z) > 0.5 or t.is_lava(x, z) or t.height(x, z) < Terrain.LIQUID_Y + 0.2: continue
		if t.push_out(x, z, 0.8): continue
		# urnas aparecem em grupos de 2 a 4
		var n := rng.int_in(2, 4)
		for k in n:
			var ux := clampf(x + rng.range_f(-2.5, 2.5), -ph, ph)
			var uz := clampf(z + rng.range_f(-2.5, 2.5), -ph, ph)
			if not t.push_out(ux, uz, 0.6): w.urns.append({ "x": ux, "z": uz, "broken": false, "rot": rng.range_f(0, TAU), "kind": rng.int_in(0, 2) })
	for sh in t.shrines:
		if sh.kind == "power" and rng.next() < 0.22: sh.kind = "golden"
	# Lanterna-Farol: +2 santuários de carga por cópia nas fases seguintes à que ela foi pega
	var extra := Items.item_count(w, "grave_beacon") * int(Items.n("grave_beacon", "shrines")) if t.stage > 1 else 0
	for k in extra:
		for att in 40:
			var x := rng.range_f(-ph + 12, ph - 12)
			var z := rng.range_f(-ph + 12, ph - 12)
			if t.slope_at(x, z) > 0.35 or t.is_lava(x, z) or t.height(x, z) < Terrain.LIQUID_Y + 0.3: continue
			if t.push_out(x, z, 4.0): continue
			t.shrines.append({ "x": x, "z": z, "r": 3.5, "kind": "power", "charge": 0.0, "used": false, "beacon": true })
			break
	# Mercador com raridade (Megabonk: a cor do chapéu do Shady Guy diz a raridade do que ele vende)
	for s in t.sites:
		if s.kind == "merchant": s.tier = roll_tier(rng)
	for spec in [["angel", 4], ["cauldron", 3], ["bell", 4], ["tomb", 3], ["magnet", 3]]:
		for i in Terrain.by_area(spec[1]):
			for k in 40:
				var x := rng.range_f(-ph + 12, ph - 12)
				var z := rng.range_f(-ph + 12, ph - 12)
				if Js.hypot(x, z) < 30: continue
				if t.slope_at(x, z) > 0.35 or t.is_lava(x, z) or t.height(x, z) < Terrain.LIQUID_Y + 0.3: continue
				if t.push_out(x, z, 4.0): continue
				var ok := true
				for s in t.sites:
					if Js.hypot(s.x - x, s.z - z) < 14: ok = false
				if not ok: continue
				t.sites.append({ "x": x, "z": z, "kind": spec[0], "used": false, "charge": 0.0, "uses": 3 if spec[0] == "cauldron" else 1 })
				break

## Por tick: urnas, sino ativo, vilão da lápide, powerups e zonas de cura do Farol.
static func update(w, dt: float) -> void:
	update_powers(w, dt)
	_heal_zones(w, dt)
	var p: Player = w.player
	for u in w.urns:
		if u.broken: continue
		var dx: float = u.x - p.x
		var dz: float = u.z - p.z
		if dx * dx + dz * dz < URN_R * URN_R and absf(p.y - w.terrain.height(u.x, u.z)) < 2.5:
			_break_urn(w, u)
	if w.bell_active:
		var left := 0
		for i in w.bell_enemies:
			if w.enemies.s.alive[i] and w.enemies.elite[i]: left += 1
		w.bell_left = left
		if left == 0:
			w.bell_active = false
			w.bells_done += 1
			var s: Dictionary = w.terrain.sites[w.bell_site]
			w.add_chest(s.x, s.z, true, "gold")
			w.run_essence += 8
			w.fx.toast("O sino se cala. Um relicário dourado surge. +✦8", "good")
			w.fx.sfx("chest")
	if w.tomb_boss >= 0 and not w.enemies.s.alive[w.tomb_boss]:
		w.tomb_boss = -1
		w.tombs_done += 1
		w.run_essence += 20
		w.fx.toast("O profanado volta para a cova. +✦20", "good")

static func _break_urn(w, u: Dictionary) -> void:
	u.broken = true
	w.urns_broken += 1
	var gy: float = w.terrain.height(u.x, u.z)
	w.fx.burst(u.x, gy + 0.6, u.z, 0x8d6e63, 10, 4)
	w.fx.sfx("crack")
	var r: float = w.rng.next()
	if r < 0.5:
		for k in w.rng.int_in(1, 3): Combat.spawn_pickup(w, Stores.PU_GOLD, u.x, u.z, 1)
	elif r < 0.8: Combat.spawn_pickup(w, Stores.PU_XP, u.x, u.z, w.rng.int_in(2, 6))
	elif r < 0.93:
		w.run_essence += 1
		w.fx.damage(u.x, gy + 1.5, u.z, 1, 3, -1)
	elif r < 0.97 or w.challenge == "no_heal": Combat.spawn_pickup(w, Stores.PU_POWER, u.x, u.z, roll_power(w))
	elif w.challenge != "no_heal": Combat.spawn_pickup(w, Stores.PU_HEART, u.x, u.z, 1)
	else: Combat.spawn_pickup(w, Stores.PU_GOLD, u.x, u.z, 5)

## Interação com os locais novos. Devolve true se tratou.
static func interact(w, idx: int) -> bool:
	var s: Dictionary = w.terrain.sites[idx]
	match s.kind:
		"angel":
			if not s.has("offers"):
				var offers: Array = w._roll_merchant_offers()
				for o in offers: o.price = 0.0
				s.offers = offers
			if w.challenge == "no_items":
				w.fx.toast("O anjo não tem nada para quem escolheu as mãos vazias.", "warn")
				return true
			w.merchant_site = idx
			w.options = s.offers
			w.state = "merchant"
			w.fx.sfx("shrine")
			return true
		"cauldron":
			var owned := []
			for d in C.ITEMS:
				var n: int = w.item_counts[C.ITEM_INDEX[d.id]]
				if n > 0 and n < Items.item_max(d): owned.append({ "type": "item", "id": d.id, "rarity": int(d.rarity), "price": cauldron_price(w, int(d.rarity)) })
			if owned.is_empty():
				w.fx.toast("O caldeirão borbulha, mas você não tem nada que ele possa copiar.", "info")
				return true
			owned.sort_custom(func(a, b): return a.rarity > b.rarity)
			s.offers = owned.slice(0, 6)
			w.merchant_site = idx
			w.options = s.offers
			w.state = "merchant"
			w.fx.sfx("chest")
			return true
		"bell":
			if w.bell_active: return true
			s.used = true
			w.bell_active = true
			w.bell_site = idx
			w.bell_enemies = []
			var waves: Array = w.stage_def.waves
			var mix: Array = waves[mini(waves.size() - 1, int(w.time / 120.0))].mix
			var n := 5 + int(w.time / 120.0)
			for k in n:
				var a := float(k) / n * TAU
				var i := Combat.spawn_enemy_by_id(w, mix[k % mix.size()].id, s.x + sin(a) * 12.0, s.z + cos(a) * 12.0, 1)
				if i >= 0: w.bell_enemies.append(i)
			w.fx.toast("O Sino do Desafio dobra: derrote os elites!", "boss")
			w.fx.sfx("boss")
			w.fx.shake(0.6)
			return true
		"magnet":
			s.used = true
			var n := magnet_map(w)
			w.fx.sfx("shrine")
			w.fx.burst(s.x, w.terrain.height(s.x, s.z) + 2.0, s.z, 0x00e5ff, 50, 12)
			w.fx.toast("Santuário do Ímã: %d tesouros voam até você." % n, "good")
			return true
		"tomb":
			s.used = true
			var vs := []
			for d in C.ENEMIES:
				if d.behavior == "villain" and d.category == "villain": vs.append(C.ENEMIES.find(d))
			var vi: int = vs[w.rng.int_in(0, vs.size() - 1)]
			w.tomb_boss = w.spawner.spawn_villain(w, vi, s.x + 6.0, s.z)
			w.difficulty += 0.1
			w.fx.toast("Você profanou a lápide: %s desperta. Dificuldade +10%%." % C.ENEMIES[vi].name, "boss")
			return true
	return false

static func cauldron_price(w, rarity: int) -> float:
	return Js.round(w.item_price(rarity) * 1.2)

## Compra/escolha nos locais novos (o mercador comum continua em World._buy).
static func buy(w, index: int) -> bool:
	if w.merchant_site < 0: return false
	var s: Dictionary = w.terrain.sites[w.merchant_site]
	if s.kind == "merchant" and s.has("tier"):
		# uma compra só: depois ele some na névoa
		var o: Dictionary = w.options[index]
		if o.get("sold", false): return true
		if w.player.gold < o.price:
			w.fx.toast("Ouro insuficiente (precisa de %d)." % int(o.price), "warn")
			return true
		w.player.gold -= o.price
		o.sold = true
		Items.add_item(w, o.id)
		s.used = true
		w.fx.sfx("gold")
		w.fx.burst(s.x, w.terrain.height(s.x, s.z) + 1.2, s.z, 0x6a1b9a, 30, 6)
		w.fx.toast("Comprado: %s. O mercador some na névoa." % C.ITEM_BY_ID[o.id].name, "good")
		w.close_merchant()
		return true
	if s.kind == "angel":
		var o: Dictionary = w.options[index]
		Items.add_item(w, o.id)
		w.angels_used += 1
		s.used = true
		w.fx.sfx("evolve")
		w.fx.toast("O Anjo de Pedra concede: %s" % C.ITEM_BY_ID[o.id].name, "good")
		w.close_merchant()
		return true
	if s.kind == "cauldron":
		var o: Dictionary = w.options[index]
		if w.player.gold < o.price:
			w.fx.toast("Ouro insuficiente (precisa de %d)." % int(o.price), "warn")
			return true
		w.player.gold -= o.price
		Items.add_item(w, o.id)
		w.cauldrons_used += 1
		s.uses -= 1
		w.fx.sfx("gold")
		w.fx.toast("O caldeirão copia: %s (%d usos restantes)" % [C.ITEM_BY_ID[o.id].name, s.uses], "good")
		if s.uses <= 0:
			s.used = true
			w.close_merchant()
		else:
			w.terrain.sites[w.merchant_site].erase("offers")
			Bonk.interact(w, w.merchant_site)
		return true
	return false

# ---------------- Pulo (Megabonk: "Extra Jumps" e "Jump Height") ----------------

## Bênção de pulo: com JUMP_BUFF_CHANCE, troca uma das três bênçãos do santuário de carga por
## "+1 pulo extra" (até MAX_EXTRA_JUMPS) ou "altura do pulo". No dourado ela sempre aparece.
const JUMP_BUFF_CHANCE := 0.3
const MAX_EXTRA_JUMPS := 3
## Altura do pulo por bênção, antes do multiplicador de raridade (Megabonk: +10%).
const JUMP_HEIGHT_STEP := 0.1

static func add_jump_buff(w, golden: bool) -> void:
	if w.options.is_empty(): return
	if not golden and w.rng.next() >= JUMP_BUFF_CHANCE: return
	var p: Player = w.player
	var extra: bool = p.extra_jumps < MAX_EXTRA_JUMPS and w.rng.next() < 0.45
	var slot: int = w.rng.int_in(0, w.options.size() - 1)
	w.options[slot] = { "type": "jumpBuff", "id": "extraJump" if extra else "jumpHeight", "rarity": int(w.options[slot].rarity) }

static func apply_jump_buff(w, o: Dictionary) -> void:
	var p: Player = w.player
	if o.id == "extraJump":
		p.extra_jumps = mini(MAX_EXTRA_JUMPS, p.extra_jumps + 1)
		p.air_jumps = p.extra_jumps if p.on_ground else mini(p.extra_jumps, p.air_jumps + 1)
	else:
		p.jump_mult *= 1.0 + JUMP_HEIGHT_STEP * Upgrades.rarity_mult(int(o.rarity))

## Texto do cartão da bênção de pulo.
static func describe_jump_buff(o: Dictionary) -> Dictionary:
	if o.id == "extraJump":
		return { "icon": "jumpBuff", "title": "Asas de Corvo", "tag": "Permanente", "lines": ["+1 pulo extra no ar"] }
	return { "icon": "jumpBuff", "title": "Salto Profano", "tag": "Permanente",
		"lines": ["+%s altura do pulo" % Upgrades.pct(JUMP_HEIGHT_STEP * Upgrades.rarity_mult(int(o.rarity)))] }

# ---------------- Santuário do Ímã (Megabonk: "Shrine of Succ") ----------------

## Puxa todo XP e ouro do mapa até o herói (os coletáveis voam como no ímã). Devolve quantos.
static func magnet_map(w) -> int:
	var g = w.pickups
	var n := 0
	for k in g.s.count:
		if g.s.alive[k] and (g.type[k] == Stores.PU_XP or g.type[k] == Stores.PU_GOLD):
			g.attract[k] = 1
			n += 1
	return n

# ---------------- Mercador com raridade (Megabonk: "Shady Guy") ----------------

## Chance de cada raridade de mercador (Comum → Lendário) e a cor do chapéu.
const TIER_WEIGHTS := [0.34, 0.28, 0.2, 0.12, 0.06]
const TIER_COLORS := ["#cfd8dc", "#69f0ae", "#40c4ff", "#e040fb", "#ffd740"]
## Ofertas por mercador (Megabonk: 2 a 3 itens).
const TIER_OFFERS := 3

static func roll_tier(rng: Rng) -> int:
	var r := rng.next()
	for i in TIER_WEIGHTS.size():
		r -= TIER_WEIGHTS[i]
		if r < 0.0: return i
	return 0

## Até TIER_OFFERS itens da raridade do mercador (completa com a raridade de baixo se faltar).
static func merchant_offers(w, tier: int) -> Array:
	var avail: Array = Items.available_items(w)
	var out := []
	var r := tier
	while out.size() < TIER_OFFERS and r >= 0:
		var pool := []
		for it in avail:
			if int(it.rarity) == r: pool.append(it)
		pool = w.rng.shuffle(pool)
		for it in pool:
			if out.size() >= TIER_OFFERS: break
			out.append({ "type": "item", "id": it.id, "rarity": int(it.rarity), "price": w.item_price(int(it.rarity)) })
		r -= 1
	return out

# ---------------- Powerups (Megabonk: caem de inimigos e urnas, efeito curto) ----------------

## Tipos, na ordem do valor do coletável: Fúria, Relógio, Escudo, Ouro, Bomba, Coração, Ímã.
const POWERS := ["rage", "clock", "shield", "gold", "nuke", "heart", "magnet"]
const POWER_NAMES := { "rage": "Fúria", "clock": "Relógio", "shield": "Escudo", "gold": "Febre do Ouro",
	"nuke": "Bomba de Ossos", "heart": "Coração", "magnet": "Ímã" }
const POWER_COLORS := { "rage": 0xff1744, "clock": 0xe0e0e0, "shield": 0x00e676, "gold": 0xffc400,
	"nuke": 0xff9100, "heart": 0xff4d6d, "magnet": 0x40c4ff }
## Peso de sorteio de cada tipo (o ímã e o coração comuns já caem pelas regras clássicas).
const POWER_WEIGHTS := [3.0, 2.0, 2.0, 2.0, 1.0, 2.0, 1.5]
## Duração (s) dos que duram (Megabonk: escudo 15 s, relógio ~10 s).
const POWER_SECS := { "rage": 10.0, "clock": 8.0, "shield": 15.0, "gold": 15.0 }
## Chance de cair por abate comum e por elite/chefe.
const POWER_CHANCE := 0.004
const POWER_CHANCE_ELITE := 0.35
## Fúria: +50% de dano e +50% de velocidade de ataque.
const RAGE_PCT := 0.5
const GOLD_RUSH_MULT := 2.0
## Bomba: raio (m); comuns morrem, chefes perdem uma fração da vida máxima.
const NUKE_RADIUS := 40.0
const NUKE_BOSS_PCT := 0.12
## Coração: cura 33% da vida máxima.
const HEART_PCT := 0.33

static func roll_power(w) -> int:
	var total := 0.0
	for x in POWER_WEIGHTS: total += x
	var r: float = w.rng.next() * total
	for i in POWER_WEIGHTS.size():
		r -= POWER_WEIGHTS[i]
		if r < 0.0: return i
	return 0

static func roll_power_drop(w, x: float, z: float, strong: bool) -> void:
	if w.rng.next() < (POWER_CHANCE_ELITE if strong else POWER_CHANCE):
		Combat.spawn_pickup(w, Stores.PU_POWER, x, z, roll_power(w))

static func collect_power(w, kind_i: int) -> void:
	var kind: String = POWERS[clampi(kind_i, 0, POWERS.size() - 1)]
	var p: Player = w.player
	var label: String = POWER_NAMES[kind]
	match kind:
		"rage":
			if not w.power.has("rage"):
				w.power_mods = [{ "stat": "damage", "pct": RAGE_PCT }, { "stat": "attackSpeed", "pct": RAGE_PCT }]
				p.stats.add(w.power_mods)
		"shield":
			p.iframes = maxf(p.iframes, POWER_SECS.shield)
		"nuke":
			var n := nuke(w, p.x, p.z)
			label += " (%d)" % n
		"heart":
			if w.challenge != "no_heal": p.hp = minf(p.stats.get_stat("maxHp"), p.hp + p.stats.get_stat("maxHp") * HEART_PCT)
		"magnet":
			magnet_map(w)
	if POWER_SECS.has(kind): w.power[kind] = POWER_SECS[kind]
	w.fx.toast("%s!" % label, "good")
	w.fx.sfx("levelup")
	w.fx.burst(p.x, p.y + 1.2, p.z, POWER_COLORS[kind], 40, 8)

static func update_powers(w, dt: float) -> void:
	if w.power.is_empty(): return
	for k in w.power.keys():
		w.power[k] -= dt
		if w.power[k] > 0.0: continue
		w.power.erase(k)
		if k == "rage" and not w.power_mods.is_empty():
			w.player.stats.remove(w.power_mods)
			w.power_mods = []

## Bomba: mata os comuns no raio e tira NUKE_BOSS_PCT da vida dos chefes. Devolve quantos acertou.
static func nuke(w, x: float, z: float) -> int:
	var e = w.enemies
	var n := 0
	for i in e.s.count:
		if not e.s.alive[i]: continue
		if Js.hypot(e.x[i] - x, e.z[i] - z) > NUKE_RADIUS: continue
		var def: Dictionary = C.ENEMIES[e.type[i]]
		var dmg: float = e.maxHp[i] * NUKE_BOSS_PCT if C.is_boss_like(def) else (e.hp[i] + 1.0) * 3.0
		Combat.hit_enemy(w, i, dmg, -1, 0.0, x, z, 0.0, 0.0, 0.0, false)
		n += 1
	w.fx.shake(1.0)
	w.fx.burst(x, w.terrain.height(x, z) + 1.0, z, 0xff9100, 120, 30)
	return n

# ---------------- Itens do modo Megabonk (content: bonk = true) ----------------

static func on_item_added(w, id: String) -> void:
	var p: Player = w.player
	match id:
		"owl_quills": p.jump_mult *= 1.0 + Items.n("owl_quills", "pct")
		"bat_wings":
			p.extra_jumps += int(Items.n("bat_wings", "jumps"))
			p.air_jumps = p.extra_jumps if p.on_ground else p.air_jumps + int(Items.n("bat_wings", "jumps"))

## Chave do Coveiro: chance (por cópia, até 50%) de o baú sair de graça.
static func key_free(w) -> bool:
	var k := Items.item_count(w, "grave_key")
	return k > 0 and w.rng.next() < minf(0.5, k * Items.n("grave_key", "pct"))

## Torquês Enferrujada: velocidade de carga e sorte extra nas bênçãos.
static func charge_speed(w) -> float:
	return 1.0 + Items.item_count(w, "rusty_pliers") * Items.n("rusty_pliers", "speed")

static func shrine_luck(w) -> float:
	return Items.item_count(w, "rusty_pliers") * Items.n("rusty_pliers", "luck")

## Lanterna-Farol: o santuário de carga completado vira zona de cura.
static func on_shrine_charged(w, s: Dictionary) -> void:
	if (s.kind == "power" or s.kind == "golden") and Items.item_count(w, "grave_beacon") > 0:
		s.heal_zone = true
		w.fx.toast("A Lanterna-Farol acende o santuário: zona de cura.", "good")

static func _heal_zones(w, dt: float) -> void:
	var b := Items.item_count(w, "grave_beacon")
	if b == 0 or w.challenge == "no_heal": return
	var p: Player = w.player
	for s in w.terrain.shrines:
		if not s.get("heal_zone", false): continue
		if Js.hypot(s.x - p.x, s.z - p.z) < s.r:
			var mx := p.stats.get_stat("maxHp")
			p.hp = minf(mx, p.hp + mx * b * Items.n("grave_beacon", "heal") * dt)

