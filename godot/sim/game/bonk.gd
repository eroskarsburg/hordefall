class_name Bonk
## Mecânicas no estilo Megabonk (só com `w.megabonk`; as runs de paridade com a versão Three.js
## ficam sem elas): urnas quebráveis, Anjo de Pedra (item grátis), Caldeirão da Bruxa (copia um
## item por ouro), Sino do Desafio (onda de elites → baú dourado), Lápide Maldita (vilão extra,
## +dificuldade, essência) e Dificuldade como atributo (inimigos mais fortes e numerosos).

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
	for spec in [["angel", 4], ["cauldron", 3], ["bell", 4], ["tomb", 3]]:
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

## Por tick: urnas, sino ativo e vilão da lápide.
static func update(w, dt: float) -> void:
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
