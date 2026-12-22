extends SceneTree
## Mecânicas do modo Megabonk (Bonk): cada uma num cenário pequeno e com verificação objetiva.
## Uso: godot --headless --path . --script res://tests/bonk.gd

var fails := 0
var checks := 0

func _init() -> void:
	C.ensure()
	GodotTuning.apply()
	_charge_resets()
	_extra_jumps()
	_jump_height()
	_jump_buff_offer()
	_magnet_shrine()
	_tiered_merchant()
	_powerups()
	_items()
	print("%d verificações do modo Megabonk, %d falhas" % [checks, fails])
	quit(1 if fails else 0)

func _ok(cond: bool, what: String) -> void:
	checks += 1
	if not cond:
		fails += 1
		print("FALHA  ", what)

func _world(movetest := true, megabonk := true, seed := 11) -> World:
	var w := World.new({ "seed": seed, "character": C.CHARACTER_BY_ID["kael"], "megabonk": megabonk, "movetest": movetest })
	w.god_mode = true
	return w

func _inp(o: Dictionary = {}) -> Player.InputFrame:
	var f := Player.InputFrame.new()
	for k in o: f.set(k, o[k])
	return f

func _steps(w: World, n: int, o: Dictionary = {}) -> void:
	for i in n: w.step(_inp(o))

# ------------------------------------------------------------------ santuário de carga

func _charge_resets() -> void:
	for mb in [true, false]:
		var w := _world(false, mb)
		var s: Dictionary = w.terrain.shrines[0]
		s.kind = "power"
		var p := w.player
		p.x = s.x
		p.z = s.z
		p.y = w.terrain.height(p.x, p.z)
		_steps(w, 60)
		var mid: float = s.charge
		p.x = s.x + s.r + 3.0
		p.z = s.z
		p.y = w.terrain.height(p.x, p.z)
		_steps(w, 2)
		if mb: _ok(s.charge == 0.0 and mid > 0.9, "Megabonk: sair da bolha zera a carga (%.2f → %.2f)" % [mid, s.charge])
		else: _ok(s.charge > 0.9, "clássico: fora da bolha a carga só decai (%.2f → %.2f)" % [mid, s.charge])

# ------------------------------------------------------------------ pulos

## Altura máxima de um pulo parado, com `extra` pulos extras apertados no ápice de cada pulo.
func _jump_peak(extra: int, mult := 1.0, presses := -1) -> Dictionary:
	var w := _world()
	var p := w.player
	p.extra_jumps = extra
	p.air_jumps = extra
	p.jump_mult = mult
	var h0 := p.y
	var peak := 0.0
	var used := 0
	var want := extra if presses < 0 else presses
	w.step(_inp({ "jump": true, "jump_held": true }))
	for i in 600:
		var press := false
		if used < want and p.vy <= 0.0 and not p.on_ground:
			press = true
			used += 1
		w.step(_inp({ "jump": press, "jump_held": true }))
		peak = maxf(peak, p.y - h0)
		if p.on_ground and i > 5: break
	return { "peak": peak, "air_left": p.air_jumps, "landed": p.on_ground }

func _extra_jumps() -> void:
	var one := _jump_peak(0)
	var two := _jump_peak(1)
	var three := _jump_peak(2)
	_ok(absf(one.peak - C.B.PLAYER.jumpHeight) < 0.35, "pulo normal ≈ %.2f m (medido %.2f)" % [C.B.PLAYER.jumpHeight, one.peak])
	_ok(two.peak > one.peak * 1.6, "1 pulo extra sobe bem mais (%.2f → %.2f m)" % [one.peak, two.peak])
	_ok(three.peak > two.peak * 1.3, "2 pulos extras sobem mais ainda (%.2f → %.2f m)" % [two.peak, three.peak])
	_ok(two.landed and two.air_left == 1, "ao pousar, os pulos extras voltam (%d)" % two.air_left)
	# sem pulo extra, apertar no ar não faz nada
	var none := _jump_peak(0, 1.0, 1)
	_ok(absf(none.peak - one.peak) < 0.01, "sem pulo extra, apertar no ar não pula")
	# perto do chão, caindo, o aperto vira buffer do pulo normal e não gasta o pulo extra
	var w := _world()
	var p := w.player
	p.extra_jumps = 1
	p.air_jumps = 1
	w.step(_inp({ "jump": true, "jump_held": true }))
	var pressed := false
	for i in 400:
		var near: bool = p.vy < 0.0 and not p.on_ground and p.y - w.terrain.height(p.x, p.z) < 0.4
		var press := near and not pressed
		if press: pressed = true
		w.step(_inp({ "jump": press, "jump_held": press }))
		if pressed and p.on_ground: break
	_ok(pressed and p.on_ground and p.air_jumps == 1, "aperto perto do chão não gasta o pulo extra (restam %d)" % p.air_jumps)

func _jump_height() -> void:
	var base := _jump_peak(0)
	var hi := _jump_peak(0, 1.21)
	_ok(absf(hi.peak / base.peak - 1.21) < 0.06, "altura do pulo ×1,21 → %.2f× medido" % (hi.peak / base.peak))
	# modo clássico: valores padrão não mexem no pulo
	var w := _world(true, false)
	_ok(w.player.extra_jumps == 0 and w.player.jump_mult == 1.0, "padrão: 0 pulos extras e altura 1×")

func _jump_buff_offer() -> void:
	var w := _world(false)
	var seen := { "extraJump": 0, "jumpHeight": 0 }
	for i in 200:
		w.options = Upgrades.roll_shrine_buffs(w.rng, 0.0)
		Bonk.add_jump_buff(w, false)
		for o in w.options:
			if o.type == "jumpBuff": seen[o.id] += 1
	_ok(seen.extraJump > 10 and seen.jumpHeight > 10, "santuário oferece bênçãos de pulo (%s em 200)" % str(seen))
	var gold := 0
	for i in 50:
		w.options = Upgrades.roll_shrine_buffs(w.rng, 4.0)
		Bonk.add_jump_buff(w, true)
		for o in w.options: if o.type == "jumpBuff": gold += 1
	_ok(gold == 50, "santuário dourado sempre traz uma (%d/50)" % gold)
	# aplicar: +1 pulo extra (até o máximo) e altura
	var p := w.player
	for i in 5: w.apply_option({ "type": "jumpBuff", "id": "extraJump", "rarity": 0 })
	_ok(p.extra_jumps == Bonk.MAX_EXTRA_JUMPS, "pulos extras param em %d (tem %d)" % [Bonk.MAX_EXTRA_JUMPS, p.extra_jumps])
	w.apply_option({ "type": "jumpBuff", "id": "jumpHeight", "rarity": 0 })
	_ok(absf(p.jump_mult - 1.1) < 1e-6, "altura +10%% na comum (%.3f)" % p.jump_mult)
	var t := Upgrades.describe_option({ "type": "jumpBuff", "id": "jumpHeight", "rarity": 3 }, 0)
	_ok(String(t.lines[0]).find("altura") >= 0, "cartão descreve a bênção: %s" % t.lines[0])

# ------------------------------------------------------------------ santuário do ímã

func _site(w: World, kind: String) -> int:
	for i in w.terrain.sites.size():
		if w.terrain.sites[i].kind == kind: return i
	return -1

func _magnet_shrine() -> void:
	var w := _world(false)
	var mi := _site(w, "magnet")
	_ok(mi >= 0, "o mapa do modo Megabonk tem Santuário do Ímã")
	var classic := _world(false, false)
	_ok(_site(classic, "magnet") < 0, "o clássico não tem")
	if mi < 0: return
	var p := w.player
	# espalha XP e ouro longe do herói
	for k in 12:
		var a := k * 0.5
		Combat.spawn_pickup(w, Stores.PU_XP if k % 2 == 0 else Stores.PU_GOLD, p.x + sin(a) * 60.0, p.z + cos(a) * 60.0, 3)
	var xp0 := w.xp_total
	var gold0 := p.gold
	_steps(w, 30)
	_ok(w.xp_total == xp0 and p.gold == gold0, "longe, nada é coletado sozinho")
	var s: Dictionary = w.terrain.sites[mi]
	p.x = s.x + 1.5
	p.z = s.z
	p.y = w.terrain.height(p.x, p.z)
	_steps(w, 2)
	_ok(w.near_site == mi, "perto do santuário dá para interagir")
	w.step(_inp({ "interact": true }))
	_ok(s.used, "o santuário se gasta ao usar")
	_steps(w, 60 * 6)
	_ok(w.xp_total > xp0 and p.gold > gold0, "XP e ouro do mapa voam até o herói (XP %.0f → %.0f, ouro %.0f → %.0f)" % [xp0, w.xp_total, gold0, p.gold])

# ------------------------------------------------------------------ mercador com raridade

func _tiered_merchant() -> void:
	var tiers := {}
	for seed in range(1, 30):
		var w := _world(false, true, seed)
		for s in w.terrain.sites:
			if s.kind == "merchant":
				_ok(s.has("tier"), "todo mercador do modo Megabonk tem raridade")
				tiers[int(s.tier)] = true
	_ok(tiers.size() >= 4, "as raridades variam entre mapas (%s)" % str(tiers.keys()))
	var w := _world(false)
	var mi := _site(w, "merchant")
	if mi < 0:
		_ok(false, "mapa sem mercador")
		return
	var s: Dictionary = w.terrain.sites[mi]
	s.tier = 2
	w.open_merchant(mi)
	_ok(w.state == "merchant" and w.options.size() == Bonk.TIER_OFFERS, "abre com %d ofertas (tem %d)" % [Bonk.TIER_OFFERS, w.options.size()])
	var same := true
	for o in w.options: same = same and int(o.rarity) == 2
	_ok(same, "todas as ofertas têm a raridade do chapéu")
	w.player.gold = 0
	w.choose(0)
	_ok(w.state == "merchant" and not s.used, "sem ouro não compra")
	w.player.gold = 1e6
	w.choose(1)
	_ok(s.used and w.state == "playing", "uma compra e ele some")
	var owned := 0
	for n in w.item_counts: owned += n
	_ok(owned == 1, "o item comprado entrou no inventário")
	var classic := _world(false, false)
	var ci := _site(classic, "merchant")
	_ok(ci >= 0 and not classic.terrain.sites[ci].has("tier"), "no clássico o mercador continua como era")

# ------------------------------------------------------------------ powerups

func _alive(w: World) -> int:
	var n := 0
	for i in w.enemies.s.count:
		if w.enemies.s.alive[i]: n += 1
	return n

func _grab(w: World, kind: String) -> void:
	var p := w.player
	Combat.spawn_pickup(w, Stores.PU_POWER, p.x + 0.3, p.z, Bonk.POWERS.find(kind))
	_steps(w, 3)

func _powerups() -> void:
	# caem de inimigos (raro) e de elites (comum), só no modo Megabonk
	for mb in [true, false]:
		var w := _world(false, mb)
		var drops := 0
		for k in 400:
			Bonk.roll_power_drop(w, 0, 0, true) if mb else null
		for i in w.pickups.s.count:
			if w.pickups.s.alive[i] and w.pickups.type[i] == Stores.PU_POWER: drops += 1
		if mb: _ok(drops > 100 and drops < 200, "elites soltam powerup ~35%% das vezes (%d/400)" % drops)
	var seen := {}
	var w0 := _world(false)
	for k in 700: seen[Bonk.POWERS[Bonk.roll_power(w0)]] = true
	_ok(seen.size() == Bonk.POWERS.size(), "os %d tipos aparecem no sorteio" % Bonk.POWERS.size())

	# Fúria: +50% dano e ataque por 10 s, depois volta
	var w := _world(false)
	var st := w.player.stats
	var d0 := st.get_stat("damage")
	var a0 := st.get_stat("attackSpeed")
	_grab(w, "rage")
	_ok(absf(st.get_stat("damage") / d0 - 1.5) < 0.01 and st.get_stat("attackSpeed") > a0 * 1.3, "Fúria aumenta dano e velocidade de ataque")
	_grab(w, "rage")
	_ok(absf(st.get_stat("damage") / d0 - 1.5) < 0.01, "pegar outra Fúria renova o tempo sem acumular")
	_steps(w, int(Bonk.POWER_SECS.rage * 60) + 5)
	_ok(absf(st.get_stat("damage") - d0) < 1e-6 and not w.power.has("rage"), "ao acabar, o dano volta (%.3f)" % st.get_stat("damage"))

	# Relógio: inimigos param
	w = _world(false)
	var p := w.player
	var ei := Combat.spawn_enemy_by_id(w, "ghoul", p.x + 15.0, p.z, 0)
	w.enemies.hp[ei] = 1e9
	w.enemies.maxHp[ei] = 1e9
	_grab(w, "clock")
	var ex: float = w.enemies.x[ei]
	var ez: float = w.enemies.z[ei]
	_steps(w, 120)
	_ok(w.enemies.s.alive[ei] and Js.hypot(w.enemies.x[ei] - ex, w.enemies.z[ei] - ez) < 0.01, "Relógio congela os inimigos")
	_steps(w, int(Bonk.POWER_SECS.clock * 60))
	var ex2: float = w.enemies.x[ei]
	_steps(w, 60)
	_ok(not w.power.has("clock") and absf(w.enemies.x[ei] - ex2) > 0.1, "ao acabar, voltam a andar")

	# Escudo: invulnerável por 15 s
	w = _world(false)
	w.god_mode = false
	p = w.player
	_grab(w, "shield")
	var hp := p.hp
	Combat.damage_player(w, 50.0)
	_ok(p.hp == hp and p.iframes > 14.0, "Escudo: dano não entra")

	# Ouro: todo abate solta ouro, em dobro
	w = _world(false)
	p = w.player
	_grab(w, "gold")
	var coins := 0
	for k in 20:
		var i := Combat.spawn_enemy_by_id(w, "ghoul", p.x + 30.0 + k, p.z + 30.0, 0)
		Combat.hit_enemy(w, i, 1e6, -1, 0.0, p.x, p.z, 0.0, 0.0, 0.0, false)
	for i in w.pickups.s.count:
		if w.pickups.s.alive[i] and w.pickups.type[i] == Stores.PU_GOLD: coins += 1
	_ok(coins >= 20, "Febre do Ouro: cada abate solta ouro (%d moedas em 20)" % coins)

	# Bomba: mata os comuns no raio, não os de fora; chefe perde 12%
	w = _world(false)
	p = w.player
	for k in 12: Combat.spawn_enemy_by_id(w, "ghoul", p.x + 10.0 + k, p.z, 0)
	var far := Combat.spawn_enemy_by_id(w, "ghoul", p.x + Bonk.NUKE_RADIUS + 20.0, p.z, 0)
	var n0 := _alive(w)
	_grab(w, "nuke")
	_ok(_alive(w) <= n0 - 12 and w.enemies.s.alive[far], "Bomba mata quem está no raio e poupa quem está longe (%d → %d)" % [n0, _alive(w)])

	# Coração: cura 33%
	w = _world(false)
	p = w.player
	var mx := p.stats.get_stat("maxHp")
	p.hp = mx * 0.2
	_grab(w, "heart")
	_ok(absf(p.hp - mx * 0.53) < mx * 0.02, "Coração cura 33%% (%.0f de %.0f)" % [p.hp, mx])

# ------------------------------------------------------------------ itens do modo Megabonk

func _bonk_ids() -> Array:
	var out := []
	for d in C.ITEMS:
		if d.get("bonk", false): out.append(d.id)
	return out

func _items() -> void:
	var ids := _bonk_ids()
	_ok(ids.size() == 6, "6 itens do modo Megabonk no conteúdo (%d)" % ids.size())
	# só aparecem no modo Megabonk
	var ids_mb := []
	for d in Items.available_items(_world(false)): ids_mb.append(d.id)
	var ids_cl := []
	for d in Items.available_items(_world(false, false)): ids_cl.append(d.id)
	var in_mb := true
	var in_cl := false
	for id in ids:
		in_mb = in_mb and ids_mb.has(id)
		in_cl = in_cl or ids_cl.has(id)
	_ok(in_mb and not in_cl, "itens novos: oferecidos no Megabonk, nunca no clássico")

	# Chave do Coveiro: ~10% por cópia de baú grátis
	var w := _world(false)
	Items.add_item(w, "grave_key")
	var free := 0
	for k in 2000: if Bonk.key_free(w): free += 1
	_ok(free > 150 and free < 250, "Chave: ~10%% de baú grátis (%d/2000)" % free)
	for k in 4: Items.add_item(w, "grave_key")
	var nk := Items.item_count(w, "grave_key")
	var want := minf(0.5, nk * 0.1) * 2000.0
	free = 0
	for k in 2000: if Bonk.key_free(w): free += 1
	_ok(absf(free - want) < 110, "Chave ×%d: %.0f%% de baú grátis (%d/2000)" % [nk, want / 20.0, free])
	# e no baú de verdade: com 5 chaves e ouro, alguns saem de graça
	var p := w.player
	p.gold = 1e6
	var spent_free := 0
	for k in 20:
		w.add_chest(p.x + 200.0 + k, p.z, false, "iron")
		var g0 := p.gold
		w.open_chest(w.terrain.chests.size() - 1)
		if w.state != "playing": w._finish_choice() if w.state != "merchant" else w.close_merchant()
		if p.gold == g0: spent_free += 1
	_ok(spent_free >= 4 and spent_free <= 18, "baús abertos de graça com a Chave: %d/20" % spent_free)

	# Torquês: carga mais rápida
	w = _world(false)
	var s: Dictionary = w.terrain.shrines[0]
	s.kind = "power"
	p = w.player
	p.x = s.x
	p.z = s.z
	p.y = w.terrain.height(p.x, p.z)
	_steps(w, 60)
	var c0: float = s.charge
	var w2 := _world(false)
	Items.add_item(w2, "rusty_pliers")
	var s2: Dictionary = w2.terrain.shrines[0]
	s2.kind = "power"
	w2.player.x = s2.x
	w2.player.z = s2.z
	w2.player.y = w2.terrain.height(s2.x, s2.z)
	_steps(w2, 60)
	_ok(absf(s2.charge / c0 - 1.1) < 0.02, "Torquês: carga 10%% mais rápida (%.2f → %.2f)" % [c0, s2.charge])
	_ok(Bonk.shrine_luck(w2) > 0.07, "Torquês: sorte extra nas bênçãos")

	# Lanterna-Farol: zona de cura e +2 santuários na próxima fase
	w = _world(false)
	w.god_mode = false
	Items.add_item(w, "grave_beacon")
	s = w.terrain.shrines[0]
	s.kind = "power"
	p = w.player
	p.x = s.x
	p.z = s.z
	p.y = w.terrain.height(p.x, p.z)
	for k in 60 * 6:
		w.step(_inp())
		if w.state == "shrine": w.choose(0)
	_ok(s.used and s.get("heal_zone", false), "Farol: santuário completado vira zona de cura")
	var mx := p.stats.get_stat("maxHp")
	p.hp = mx * 0.3
	_steps(w, 60)
	_ok(p.hp > mx * 0.31, "Farol: dentro da zona o herói se cura (%.0f%% → %.0f%%)" % [30.0, p.hp / mx * 100.0])
	var n1: int = w.terrain.shrines.size()
	var wa := _world(false, true, 11)
	var wb := _world(false, true, 11)
	Items.add_item(wb, "grave_beacon")
	for x in [wa, wb]:
		x.stage = 2
		x.terrain = Terrain.new(Rng.new(77), 2)
		Bonk.setup_map(x)
	var diff: int = wb.terrain.shrines.size() - wa.terrain.shrines.size()
	_ok(diff == 2, "Farol: +2 santuários de carga na fase seguinte (diferença %d)" % diff)

	# Penas e Asas: pulo
	w = _world()
	Items.add_item(w, "owl_quills")
	_ok(absf(w.player.jump_mult - 1.12) < 1e-6, "Penas de Coruja: +12% de altura do pulo")
	Items.add_item(w, "bat_wings")
	_ok(w.player.extra_jumps == 1 and w.player.air_jumps == 1, "Asas de Morcego: +1 pulo extra")

	# Cachecol: +25% de dano no ar
	w = _world(false)
	Items.add_item(w, "hanged_scarf")
	var ei := Combat.spawn_enemy_by_id(w, "ghoul", w.player.x + 30.0, w.player.z, 0)
	var def: Dictionary = C.ENEMIES[w.enemies.type[ei]]
	var ground := Items.item_damage_mult(w, ei, def)
	w.player.on_ground = false
	var air := Items.item_damage_mult(w, ei, def)
	_ok(absf(air / ground - 1.25) < 1e-6, "Cachecol: ×1,25 de dano no ar (%.2f)" % (air / ground))

