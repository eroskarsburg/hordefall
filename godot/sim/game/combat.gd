class_name Combat
## Spawns, dano e morte (src/game/combat.ts).

# ---------------- Spawns ----------------

## Cria um inimigo. elite: 0 comum · 1 elite (de evento: deixa baú) · 2 campeão · 3 elite errante.
static func spawn_enemy(w, def_idx: int, x: float, z: float, elite: int = 0) -> int:
	var e: Stores.EnemyStore = w.enemies
	var i := e.s.alloc()
	if i < 0: return -1
	var B: Dictionary = C.B
	var def: Dictionary = C.ENEMIES[def_idx]
	var sc := C.enemy_scaling(w.scaling_ctx())
	var is_boss := C.is_boss_like(def)
	# Camada A: elites também surgem sozinhos com o tempo (chance × multiplicador adaptativo)
	var lvl := elite
	if not lvl and not is_boss and def.behavior != "summoner" and w.rng.next() < Scaling.elite_chance(w): lvl = 3
	var elite_hp: float = B.ELITE.hp if lvl else 1.0
	e.type[i] = def_idx
	e.x[i] = x; e.px[i] = x
	e.z[i] = z; e.pz[i] = z
	var gy: float = w.terrain.height(x, z)
	e.y[i] = gy; e.py[i] = gy
	e.kbx[i] = 0; e.kbz[i] = 0
	e.dvx[i] = 0; e.dvz[i] = 0; e.dashT[i] = 0
	var hp: float = def.hp * ((1.0 + (sc.hp / Scaling.adaptive_for(w, "hp") - 1.0) * B.BOSS_SCALE_SHARE) if is_boss else sc.hp / Scaling.adaptive_for(w, "hp")) * elite_hp
	if is_boss:
		var kind := "boss" if def.behavior == "boss" else "mini"
		var pm: float = w.power_minutes()
		hp = B.TTK_TARGET[kind] * C.expected_dps(pm) * B.TTK_TARGET.focusShare[kind] * (1.0 + w.nightmare * B.NIGHTMARE.hp + w.difficulty) * Scaling.boss_power_mult(w)
	elif lvl: hp *= Scaling.boss_power_mult(w) * (B.CHAMPION.hpMult if lvl == 2 else 1.0)
	else: hp *= Scaling.adaptive_for(w, "hp")
	e.maxHp[i] = hp; e.hp[i] = hp
	# Chefes/vilões: o dano sobe com o tempo (rampa) e metade do escalonamento comum.
	var boss_ramp := minf(B.BOSS_DMG_RAMP.max, B.BOSS_DMG_RAMP.base + B.BOSS_DMG_RAMP.perMin * w.power_minutes())
	e.dmg[i] = def.damage * (boss_ramp * (1.0 + (sc.dmg - 1.0) * B.BOSS_SCALE_SHARE) if is_boss else sc.dmg) * (B.ELITE.dmg if lvl else 1.0) * (B.CHAMPION.dmgMult if lvl == 2 else 1.0)
	# velocidade cresce pouco com o tempo e tem teto
	var sp_t := minf(B.ENEMY_SPEED.cap, 1.0 + B.ENEMY_SPEED.perMin * w.power_minutes())
	e.speed[i] = def.speed * (B.ELITE.speed if lvl else 1.0) * (1.0 if is_boss else sp_t) * w.rng.range_f(0.92, 1.08)
	e.radius[i] = def.radius * (B.ELITE.radius if lvl else 1.0) * (B.CHAMPION.scale if lvl == 2 else 1.0)
	e.scale[i] = def.scale * (B.ELITE.scale if lvl else 1.0) * (B.CHAMPION.scale if lvl == 2 else 1.0)
	e.armor[i] = Scaling.enemy_armor(w, def, lvl, def.hp * sc.hp)
	e.affix[i] = 0
	e.shield[i] = 0; e.shieldMax[i] = 0; e.shieldT[i] = 0; e.immuneT[i] = 0; e.buffT[i] = 0
	e.wardT[i] = 3
	e.summonT[i] = 3
	e.flash[i] = 0
	e.burnT[i] = 0; e.burnDps[i] = 0; e.burnTick[i] = 0
	e.burnSlot[i] = -1
	e.slowT[i] = 0; e.slowAmt[i] = 0
	e.atkT[i] = 0.5
	e.stateT[i] = w.rng.range_f(1, 3)
	e.state[i] = 0
	e.facing[i] = 0
	e.phase[i] = w.rng.range_f(0, TAU)
	e.elite[i] = lvl
	e.hit0[i] = -1
	if lvl: Scaling.roll_affixes(w, i, 2 if (lvl == 2 or w.time / 60.0 >= B.ELITE_SPAWN.twoAffixesFromMin) else 1)
	var base := i * Stores.HIT_SLOTS
	for k in Stores.HIT_SLOTS: e.hitCd[base + k] = 0
	return i

static func spawn_enemy_by_id(w, id: String, x: float, z: float, elite: int = 0) -> int:
	return spawn_enemy(w, C.ENEMY_INDEX[id], x, z, elite)

static func spawn_proj(w, owner: int, kind: int, x: float, y: float, z: float, dir_x: float, dir_z: float,
		speed: float, dmg: float, life: float, radius: float, pierce: float, slot: int, color: int,
		visual: int = 0, crit: float = 0.0, kb: float = 0.0, target: int = -1, aux: float = 0.0) -> int:
	var p: Stores.ProjStore = w.proj
	var i := p.s.alloc()
	if i < 0: return -1
	var l := Js.hypot(dir_x, dir_z)
	if l == 0.0: l = 1.0
	p.x[i] = x; p.px[i] = x
	p.y[i] = y; p.py[i] = y
	p.z[i] = z; p.pz[i] = z
	p.vx[i] = (dir_x / l) * speed
	p.vz[i] = (dir_z / l) * speed
	p.speed[i] = speed
	p.dmg[i] = dmg
	p.life[i] = life
	p.t[i] = 0
	p.aux[i] = aux
	p.radius[i] = radius
	p.pierce[i] = _i16(int(pierce))
	p.owner[i] = owner
	p.kind[i] = kind
	p.slot[i] = slot
	p.target[i] = target
	p.last0[i] = -1; p.last1[i] = -1
	p.color[i] = color
	p.visual[i] = visual
	p.art[i] = 0
	p.crit[i] = crit
	p.kb[i] = kb
	return i

## Semântica do Int16Array (o bumerangue usa 9999, que cabe).
static func _i16(v: int) -> int:
	v = v & 0xFFFF
	return v - 0x10000 if v >= 0x8000 else v

static func spawn_enemy_shot(w, x: float, y: float, z: float, dx: float, dz: float, speed: float, dmg: float, color: int = 0xff4fa0, art: int = -1) -> void:
	if art < 0: art = int(C.VFX.HOSTILE)
	var i := spawn_proj(w, 1, Stores.PK_STRAIGHT, x, y, z, dx, dz, speed, dmg, 4, 0.45, 0, -1, color)
	if i >= 0: w.proj.art[i] = art

static func spawn_pickup(w, type: int, x: float, z: float, value: float) -> int:
	var g: Stores.PickupStore = w.pickups
	var i := g.s.alloc()
	if i < 0: return -1
	g.type[i] = type
	var gx: float = x + w.rng.range_f(-0.4, 0.4)
	g.x[i] = gx; g.px[i] = gx
	var gz: float = z + w.rng.range_f(-0.4, 0.4)
	g.z[i] = gz; g.pz[i] = gz
	var gy: float = w.terrain.height(g.x[i], g.z[i]) + 0.6
	g.y[i] = gy; g.py[i] = gy
	g.value[i] = value
	g.attract[i] = 0
	g.vel[i] = 0
	g.age[i] = 0
	return i

## opts: { slow?, burn?, crit?, kb?, hurtsEnemies?, src?, art? }
static func spawn_area(w, kind: int, x: float, z: float, r: float, life: float, delay: float, dmg: float,
		slot: int, color: int, opts: Dictionary = {}) -> int:
	var a: Stores.AreaStore = w.areas
	var i := a.s.alloc()
	if i < 0: return -1
	a.kind[i] = kind
	a.x[i] = x
	a.z[i] = z
	a.y[i] = w.terrain.height(x, z)
	a.r[i] = r
	a.life[i] = life; a.maxLife[i] = life
	a.delay[i] = delay; a.maxDelay[i] = delay
	a.dmg[i] = dmg
	a.slot[i] = slot
	a.color[i] = color
	a.tickT[i] = 0
	a.slow[i] = opts.get("slow", 0.0)
	a.burn[i] = opts.get("burn", 0.0)
	a.crit[i] = opts.get("crit", 0.0)
	a.kb[i] = opts.get("kb", 0.0)
	a.hurtsEnemies[i] = 1 if opts.get("hurtsEnemies", false) else 0
	a.src[i] = opts.get("src", 0)
	a.art[i] = opts.get("art", 0)
	return i

# ---------------- Dano ----------------

## Pronto para acertar o inimigo `ei` pelo slot `slot`? Registra o próximo instante permitido.
static func hit_ready(w, ei: int, slot: int, cd: float) -> bool:
	if slot < 0: return true
	var k := ei * Stores.HIT_SLOTS + slot
	var hc: PackedFloat32Array = w.enemies.hitCd
	if hc[k] > w.time: return false
	hc[k] = w.time + cd
	return true

static func weapon_id_for_slot(w, slot: int) -> String:
	if slot == Items.ITEM_SLOT: return "itens"
	if slot == 7: return "habilidade"
	return w.player.weapons[slot].def.id if (slot >= 0 and slot < w.player.weapons.size()) else "ambiente"

## Aplica dano a um inimigo. Retorna o dano causado.
static func hit_enemy(w, i: int, base: float, slot: int, kb: float, from_x: float, from_z: float,
		crit_bonus: float = 0.0, burn: float = 0.0, slow: float = 0.0, can_crit: bool = true) -> float:
	var e: Stores.EnemyStore = w.enemies
	if not e.s.alive[i]: return 0.0
	var B: Dictionary = C.B
	var st: Stats = w.player.stats
	if e.hit0[i] < 0: e.hit0[i] = w.time
	var dmg := base
	var crit := false
	var super_crit := false
	if can_crit and w.rng.next() < st.get_stat("critChance") + crit_bonus:
		crit = true
		dmg *= st.get_stat("critDamage")
		# Olho do Abismo: supercrítico
		var sc := Items.super_crit_chance(w)
		if sc > 0 and w.rng.next() < sc:
			dmg *= 2
			super_crit = true
	dmg *= w.rng.range_f(1.0 - B.COMBAT.damageJitter, 1.0 + B.COMBAT.damageJitter)
	var def: Dictionary = C.ENEMIES[e.type[i]]
	if w.relic == "holy_rosary" and (e.elite[i] or C.is_boss_like(def)): dmg *= 1.3
	dmg *= Items.item_damage_mult(w, i, def)
	# defesas: imunidade, resistência por elemento, armadura plana (só golpe direto), aura e escudo
	dmg = Scaling.mitigate(w, i, dmg, slot, can_crit)
	if dmg <= 0 and e.immuneT[i] > 0: return 0.0
	w.recent_dmg += dmg
	e.hp[i] -= dmg
	e.flash[i] = 0.09

	if kb > 0:
		var res: float = maxf(def.kbResist, B.ELITE.kbResistMin) if e.elite[i] else def.kbResist
		var k := kb * (1.0 - res)
		if k > 0:
			var dx := e.x[i] - from_x
			var dz := e.z[i] - from_z
			var l := Js.hypot(dx, dz)
			if l == 0.0: l = 1.0
			dx /= l
			dz /= l
			e.kbx[i] += dx * k * B.COMBAT.knockbackGain
			e.kbz[i] += dz * k * B.COMBAT.knockbackGain
	if burn > 0:
		e.burnT[i] = B.COMBAT.burnDuration
		if burn > e.burnDps[i]: e.burnDps[i] = burn
		e.burnSlot[i] = slot
	if slow > 0:
		e.slowT[i] = B.COMBAT.slowDuration
		if slow > e.slowAmt[i]: e.slowAmt[i] = slow
	var ls := st.get_stat("lifesteal")
	if ls > 0 and w.rng.next() < ls:
		var p: Player = w.player
		var mx := st.get_stat("maxHp")
		p.hp = minf(mx, p.hp + B.COMBAT.lifesteal.flat + mx * B.COMBAT.lifesteal.pctMaxHp)
	if can_crit: Items.on_item_hit(w, i, dmg, crit)

	var wid := weapon_id_for_slot(w, slot)
	w.damage_by[wid] = w.damage_by.get(wid, 0.0) + dmg
	w.fx.damage(e.x[i], e.y[i] + def.radius * e.scale[i] + 0.8, e.z[i], dmg, 2 if super_crit else (1 if crit else 0), i)
	if crit: w.fx.sfx("crit")
	else: w.fx.sfx("hit")
	if e.hp[i] <= 0: kill_enemy(w, i, slot)
	return dmg

static func kill_enemy(w, i: int, slot: int, drop_loot: bool = true) -> void:
	var e: Stores.EnemyStore = w.enemies
	if not e.s.alive[i]: return
	var B: Dictionary = C.B
	var def: Dictionary = C.ENEMIES[e.type[i]]
	var x := e.x[i]
	var z := e.z[i]
	var elite := e.elite[i] >= 1
	var champion := e.elite[i] == 2
	var wanderer := e.elite[i] == 3
	var burning := e.burnT[i] > 0
	var boss_like := C.is_boss_like(def)
	if e.hit0[i] >= 0:
		var c := 3 if def.behavior == "boss" else (2 if (def.behavior == "miniboss" or def.behavior == "villain" or champion) else (1 if elite else 0))
		var tk: float = w.time - e.hit0[i]
		w.ttk_sum[c] += tk
		w.ttk_n[c] += 1
		w.ttk_ema[c] = tk if w.ttk_n[c] == 1 else w.ttk_ema[c] + (tk - w.ttk_ema[c]) * (0.05 if c == 0 else 0.3)
	if e.affix[i]: Scaling.on_affix_death(w, i)
	e.s.release(i)
	w.player.kills += 1
	var wid := weapon_id_for_slot(w, slot)
	w.kills_by[wid] = w.kills_by.get(wid, 0) + 1
	w.kills_by_enemy[def.id] = w.kills_by_enemy.get(def.id, 0) + 1
	# sangue escuro + a cor da criatura
	w.fx.burst(x, e.y[i] + 0.6, z, 0x5a0008, 30 if (elite or boss_like) else 4, 5)
	w.fx.burst(x, e.y[i] + 0.6, z, int(def.color), 40 if (elite or boss_like) else 5, 9 if elite else 6)
	w.fx.sfx("kill")

	# Relíquia da Mira: quem morre queimando explode.
	if burning and w.relic == "ember_heart" and w.ember_budget > 0:
		w.ember_budget -= 1
		w.defer_blast(x, z, 3.2, 10.0 * w.player.stats.get_stat("damage"), 3, -1, 0xff6d00)
	Items.on_item_kill(w, x, z, elite or boss_like)

	if drop_loot:
		# inimigos extras (diretor e camada adaptativa) valem menos XP: sem bola de neve
		var damp: float = 1.0 / maxf(1.0, w.spawner.director * Scaling.adaptive_for(w, "rate")) if B.DIRECTOR_XP_DAMPING else 1.0
		var xp: float = def.xp * (B.ELITE_SPAWN.xpMult if wanderer else (B.ELITE.xp if elite else 1.0)) * (1.5 if w.blood_moon > 0 else 1.0) * damp
		if xp >= B.DROPS.bigXpSplit:
			for k in 10: spawn_pickup(w, Stores.PU_XP, x + w.rng.range_f(-3, 3), z + w.rng.range_f(-3, 3), xp / 10.0)
		else: spawn_pickup(w, Stores.PU_XP, x, z, xp)
		var gg: float = w.player.stats.get_stat("goldGain")
		# powerup Ouro (modo Megabonk): todo abate solta ouro, em dobro
		var rush: bool = w.power.has("gold")
		if rush or w.rng.next() < B.DROPS.goldChance: spawn_pickup(w, Stores.PU_GOLD, x, z, maxf(1.0, Js.round(w.rng.int_in(B.DROPS.goldMin, B.DROPS.goldMax) * gg * (Bonk.GOLD_RUSH_MULT if rush else 1.0))))
		if w.rng.next() < B.DROPS.heartChance: spawn_pickup(w, Stores.PU_HEART, x, z, 20)
		if w.rng.next() < B.DROPS.magnetChance: spawn_pickup(w, Stores.PU_MAGNET, x, z, 0)
		if w.megabonk: Bonk.roll_power_drop(w, x, z, elite or boss_like)
		if elite:
			var piles: int = B.ELITE_SPAWN.goldPiles if wanderer else B.DROPS.eliteGoldPiles
			for k in piles: spawn_pickup(w, Stores.PU_GOLD, x + w.rng.range_f(-2, 2), z + w.rng.range_f(-2, 2), Js.round(B.DROPS.eliteGoldValue * gg))

	if def.has("splitInto"):
		for k in 2:
			var a: float = w.rng.range_f(0, TAU)
			spawn_enemy_by_id(w, def.splitInto, x + sin(a) * 1.2, z + cos(a) * 1.2)

	if def.id == "mimic":
		w.add_chest(x, z, true, "gold")
		w.fx.toast("O Mímico deixou o tesouro de verdade para trás.", "good")
	if elite and not wanderer and not boss_like:
		w.add_chest(x, z, true, "gold" if champion else "elite")
		w.fx.toast(("Campeão %s derrotado! Um relicário apareceu." if champion else "%s de elite derrotado! Um baú gratuito apareceu.") % def.name, "good")
		if champion: w.miniboss_killed = true
		w.fx.hitstop(0.06)

	if def.behavior == "miniboss" or def.behavior == "villain":
		if def.behavior == "miniboss": w.miniboss_killed = true
		if def.id == "reaper": w.reaper_killed = true
		w.villains_killed += 1
		for l in w.terrain.lairs:
			if l.state == 1 and l.villain == def.id: l.state = 2
		w.add_chest(x, z, true, "gold")
		w.fx.toast("%s caiu! Um relicário apareceu." % def.name, "good")
		w.fx.sfx("villainDown")
		w.fx.shake(1.2)
		w.fx.hitstop(0.12)
		w.remove_boss(i)
	elif def.behavior == "boss":
		w.remove_boss(i)
		w.add_chest(x + 3, z, true, "gold")
		w.add_chest(x - 3, z, true, "gold")
		w.fx.shake(2)
		w.fx.hitstop(0.25)
		w.on_boss_defeated()

## Dano ao jogador, já com armadura e i-frames.
static func damage_player(w, amount: float, source: String = "contato", strong: bool = false) -> void:
	var p: Player = w.player
	if p.iframes > 0 or w.state == "dead" or w.god_mode: return
	if Signature.try_block(w): return
	var B: Dictionary = C.B
	var armor := p.stats.get_stat("armor")
	var dmg: float = amount * (B.COMBAT.armorK / (B.COMBAT.armorK + maxf(0.0, armor))) * Items.on_item_hurt(w, strong)
	p.hp -= dmg
	p.iframes = B.COMBAT.hurtIframes
	w.fx.player_hit(dmg)
	p.hurt_flash = 0.25
	w.damage_taken += dmg
	w.damage_from[source] = w.damage_from.get(source, 0.0) + dmg
	w.last_hit_by = source
	w.fx.sfx("hurt")
	w.fx.shake(minf(1.0, 0.25 + dmg / 30.0))
	# Relíquia do Brann: devolve uma onda de choque.
	if w.relic == "martyr_shield" and w.time >= w.martyr_t and p.hp > 0:
		w.martyr_t = w.time + 1
		w.defer_blast(p.x, p.z, 5, 12.0 * p.stats.get_stat("damage") + amount * 1.5, 10, -1, 0xffcc80)
	if p.hp > 0: Signature.yawn(w)
	if p.hp <= 0:
		if p.revives > 0:
			p.revives -= 1
			p.hp = p.stats.get_stat("maxHp") * 0.5
			p.iframes = 2.5
			w.fx.toast("Segunda Chance!", "good")
			w.fx.sfx("heal")
			blast_around(w, p.x, p.z, 14, 0, 30)
		else:
			p.hp = 0
			w.state = "dead"
			w.fx.hitstop(0.3)

## Explosão do jogador: dano em área + visual.
static func blast_around(w, x: float, z: float, r: float, dmg: float, kb: float, slot: int = -1, crit: float = 0.0, color: int = 0xffffff) -> void:
	var n: int = w.query_enemies(x, z, r + 3.5)
	var buf: PackedInt32Array = w.qbuf
	var e: Stores.EnemyStore = w.enemies
	for k in n:
		var i := buf[k]
		if not e.s.alive[i]: continue
		var dx := e.x[i] - x
		var dz := e.z[i] - z
		var rr := r + e.radius[i]
		if dx * dx + dz * dz > rr * rr: continue
		if dmg > 0: hit_enemy(w, i, dmg, slot, kb, x, z, crit)
		else:
			var l := Js.hypot(dx, dz)
			if l == 0.0: l = 1.0
			e.kbx[i] += (dx / l) * kb
			e.kbz[i] += (dz / l) * kb
	spawn_area(w, Stores.AR_BLAST, x, z, r, 0.35, 0, 0, -1, color)
	w.fx.burst(x, w.terrain.height(x, z) + 0.5, z, color, 14, 10)
