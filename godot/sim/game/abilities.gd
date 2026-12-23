class_name Abilities
## Habilidades ativas dos heróis e a relíquia da Lys (src/game/abilities.ts).

## Slot de cooldown de acerto reservado para a relíquia/habilidades (as armas usam 0..5).
const ABILITY_SLOT := 7

## Habilidade ativa do herói (tecla F). Retorna true se foi usada.
static func use_ability(w) -> bool:
	var p: Player = w.player
	if w.ability_cd > 0 or w.state != "playing": return false
	var ab: Dictionary = p.char.ability
	var D := p.stats.get_stat("damage")
	w.ability_cd = ab.cooldown * Items.ability_cd_mult(w)
	w.ability_cd_max = w.ability_cd
	w.ability_flash = 0.6
	w.fx.sfx("ability")
	w.cast_seq += 1
	# habilidades com preparação: o efeito sai junto com o quadro de impacto (Signature)
	if Signature.CAST_WINDUP.has(ab.id):
		w.cast_t = Signature.CAST_WINDUP[ab.id]
		return true
	match ab.id:
		"void_rune":
			Combat.blast_around(w, p.x, p.z, 9, 45.0 * D, 14, -1, 0, 0x7c4dff)
			w.fx.spell("void_rune", p.x, p.y, p.z, 9, 0x7c4dff)
			w.fx.burst(p.x, p.y + 1, p.z, 0xb388ff, 50, 12)
			w.fx.shake(0.7)
		"funeral_pyre":
			var R := 13.0 * p.stats.get_stat("area")
			var n: int = w.query_enemies(p.x, p.z, R + 3.5)
			var e: Stores.EnemyStore = w.enemies
			var qb: PackedInt32Array = w.qbuf
			for k in n:
				var i := qb[k]
				if not e.s.alive[i] or Js.hypot(e.x[i] - p.x, e.z[i] - p.z) > R + e.radius[i]: continue
				Combat.hit_enemy(w, i, 20.0 * D, ABILITY_SLOT, 4, p.x, p.z, 0, 18.0 * D)
			Combat.spawn_area(w, Stores.AR_BLAST, p.x, p.z, R, 0.5, 0, 0, -1, 0xff6d00)
			w.fx.spell("funeral_pyre", p.x, p.y, p.z, R, 0xff6d00)
			w.fx.burst(p.x, p.y + 1, p.z, 0xff9100, 60, 14)
			w.fx.shake(0.6)
		"iron_wall":
			p.iframes = maxf(p.iframes, 3)
			w.wall_t = 3
			Combat.blast_around(w, p.x, p.z, 7, 20.0 * D, 25, -1, 0, 0xffcc80)
			w.fx.spell("iron_wall", p.x, p.y, p.z, 7, 0xffcc80)
			w.fx.shake(0.8)
		"shadow_step":
			var dx := p.vx
			var dz := p.vz
			if Js.hypot(dx, dz) < 0.5:
				dx = sin(p.facing)
				dz = cos(p.facing)
			var l := Js.hypot(dx, dz)
			if l == 0.0: l = 1.0
			Combat.blast_around(w, p.x, p.z, 5, 35.0 * D, 8, -1, 0, 0x26c6da)
			w.fx.spell("shadow_step", p.x, p.y, p.z, 5, 0x26c6da)
			var ph := float(Terrain.PLAY_HALF)
			var nx := maxf(-ph, minf(ph, p.x + (dx / l) * 12.0))
			var nz := maxf(-ph, minf(ph, p.z + (dz / l) * 12.0))
			var t: Terrain = w.terrain
			t.push_out(nx, nz, 0.6)
			p.x = t.out_x; p.px = t.out_x
			p.z = t.out_z; p.pz = t.out_z
			var hy := t.height(t.out_x, t.out_z)
			p.y = hy; p.py = hy
			p.iframes = maxf(p.iframes, 0.8)
			w.fx.spell("shadow_step_end", p.x, p.y, p.z, 5, 0x26c6da)
		"consecrate":
			var mx := p.stats.get_stat("maxHp")
			p.hp = minf(mx, p.hp + mx * 0.3)
			Combat.spawn_area(w, Stores.AR_POOL, p.x, p.z, 8.0 * p.stats.get_stat("area"), 6, 0, 14.0 * D, -1, 0xffe082, { "slow": 0.4, "art": int(C.VFX.HOLY) })
			w.fx.spell("consecrate", p.x, p.y, p.z, 8.0 * p.stats.get_stat("area"), 0xffe082)
			w.fx.sfx("heal")
		"soul_harvest":
			var g: Stores.PickupStore = w.pickups
			for k in g.s.count:
				if g.s.alive[k] and g.type[k] == Stores.PU_XP: g.attract[k] = 1
			var R := 10.0
			var n: int = w.query_enemies(p.x, p.z, R + 3.5)
			var e: Stores.EnemyStore = w.enemies
			var qb: PackedInt32Array = w.qbuf
			var healed := 0.0
			var mx := p.stats.get_stat("maxHp")
			for k in n:
				var i := qb[k]
				if not e.s.alive[i] or Js.hypot(e.x[i] - p.x, e.z[i] - p.z) > R + e.radius[i]: continue
				w.fx.lightning(e.x[i], e.y[i] + 1, e.z[i], p.x, p.y + 1.2, p.z, 0x9575cd)
				Combat.hit_enemy(w, i, 30.0 * D, ABILITY_SLOT, 0, p.x, p.z)
				healed += 1.5
			p.hp = minf(mx, p.hp + minf(healed, mx * 0.25))
			w.fx.spell("soul_harvest", p.x, p.y, p.z, R, 0x9575cd)
		"thorn_waltz":
			# duas coroas de 16 espinhos, a segunda defasada meio passo
			for ring in 2:
				for k in 16:
					var a := ((k + ring * 0.5) / 16.0) * TAU + p.facing
					var pi := Combat.spawn_proj(w, 0, Stores.PK_STRAIGHT, p.x, p.y + 1.1, p.z, sin(a), cos(a), 20 - ring * 6, 22.0 * D, 1.1, 0.5, 3, ABILITY_SLOT, 0xff4fa3, 0, 0.1, 3)
					if pi >= 0: w.proj.art[pi] = int(C.VFX.THORN)
			p.iframes = maxf(p.iframes, 0.6)
			w.fx.spell("thorn_waltz", p.x, p.y, p.z, 8, 0xff4fa3)
			w.fx.shake(0.4)
	return true

## Relíquia da Lys: o dash corta quem estiver no caminho.
static func silver_dagger(w) -> void:
	var p: Player = w.player
	var e: Stores.EnemyStore = w.enemies
	var n: int = w.query_enemies(p.x, p.z, 1.8 + 3.5)
	var D := p.stats.get_stat("damage")
	var qb: PackedInt32Array = w.qbuf
	for k in n:
		var i := qb[k]
		if not e.s.alive[i] or Js.hypot(e.x[i] - p.x, e.z[i] - p.z) > 1.8 + e.radius[i]: continue
		if not Combat.hit_ready(w, i, ABILITY_SLOT, 0.4): continue
		Combat.hit_enemy(w, i, 18.0 * D, ABILITY_SLOT, 3, p.x, p.z, 0.15)
		w.fx.spell("silver_dagger", e.x[i], e.y[i], e.z[i], 1, 0xe0e0e0)
