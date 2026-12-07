class_name Bosses
## Padrões de ataque telegrafados dos chefes e vilões (src/game/bosses.ts).

class BossState:
	var idx := 0
	## 'miniboss' | 'boss' | 'villain'
	var kind := "villain"
	var atk_t := 0.0
	var pattern := 0
	var windup := 0.0
	var phase := 0

# Padrões: 0 pancada · 1 nova radial · 2 investida · 3 invocação · 4 teleporte · 5 espiral dupla · 6 chuva de pancadas
const P_SLAM := 0
const P_NOVA := 1
const P_CHARGE := 2
const P_SUMMON := 3
const P_BLINK := 4
const P_SPIRAL := 5
const P_SCATTER := 6

const KITS := {
	"gravedigger": { "patterns": [P_SLAM, P_CHARGE, P_SUMMON, P_NOVA], "summon": ["skeleton", "ghoul"], "cooldown": 3.0, "chargeSpeed": 24.0 },
	"devourer": { "patterns": [P_SLAM, P_NOVA, P_CHARGE, P_SUMMON, P_SPIRAL], "summon": ["ghoul", "skeleton", "shade"], "cooldown": 2.4, "chargeSpeed": 30.0 },
	"butcher": { "patterns": [P_CHARGE, P_SLAM, P_CHARGE, P_NOVA], "summon": ["ghoul"], "cooldown": 2.6, "chargeSpeed": 28.0 },
	"bride": { "patterns": [P_BLINK, P_NOVA, P_SUMMON, P_SPIRAL], "summon": ["wraith"], "cooldown": 2.6, "chargeSpeed": 22.0 },
	"witch": { "patterns": [P_SCATTER, P_SUMMON, P_NOVA, P_SCATTER], "summon": ["rat", "spider"], "cooldown": 2.8, "chargeSpeed": 20.0 },
	"reaper": { "patterns": [P_BLINK, P_SLAM, P_CHARGE, P_SPIRAL, P_SCATTER], "summon": ["shade"], "cooldown": 2.2, "chargeSpeed": 32.0 },
	"crowned_reaper": { "patterns": [P_BLINK, P_SLAM, P_SPIRAL, P_SUMMON, P_CHARGE, P_NOVA, P_SCATTER], "summon": ["shade", "wraith", "ember_wraith"], "cooldown": 2.0, "chargeSpeed": 34.0 },
	# Ato II
	"ash_knight": { "patterns": [P_CHARGE, P_SLAM, P_SCATTER, P_CHARGE, P_SUMMON], "summon": ["husk", "magma_hound"], "cooldown": 2.6, "chargeSpeed": 30.0 },
	"flayed_lord": { "patterns": [P_CHARGE, P_CHARGE, P_SLAM, P_NOVA], "summon": ["flayed"], "cooldown": 2.4, "chargeSpeed": 30.0 },
	"cinder_witch": { "patterns": [P_SCATTER, P_SPIRAL, P_SUMMON, P_BLINK], "summon": ["ember_wraith", "ash_spider"], "cooldown": 2.5, "chargeSpeed": 22.0 },
	"ash_mother": { "patterns": [P_SCATTER, P_SUMMON, P_SPIRAL, P_BLINK, P_SLAM, P_NOVA], "summon": ["husk", "ember_wraith", "horned_demon"], "cooldown": 2.1, "chargeSpeed": 30.0 },
}

static func kit_for(id: String) -> Dictionary:
	return KITS.get(id, KITS.gravedigger)

static func update_bosses(w, dt: float) -> void:
	var e: Stores.EnemyStore = w.enemies
	var p: Player = w.player
	var ph := float(Terrain.PLAY_HALF)
	for b: BossState in w.bosses:
		var i := b.idx
		if not e.s.alive[i]: continue
		var def: Dictionary = C.ENEMIES[e.type[i]]
		var kit := kit_for(def.id)
		var glow: int = int(def.get("glow", -1))
		var ratio := e.hp[i] / e.maxHp[i]
		var phase := 2 if ratio < 0.33 else (1 if ratio < 0.66 else 0)
		if phase > b.phase:
			b.phase = phase
			w.fx.toast("%s enfurece!" % def.name, "boss")
			w.fx.sfx("boss")
			e.speed[i] *= 1.12
			# chefe final: a cada fase, fica protegido até o jogador tomar os altares da arena
			if b.kind == "boss" and w.arena: w.ward_boss(i)

		if b.windup > 0:
			b.windup -= dt
			e.flash[i] = 0.05 if sin(b.windup * 30.0) > 0 else 0.0
			e.slowT[i] = 0.1
			e.slowAmt[i] = 0.9
			if b.windup <= 0:
				var dx := p.x - e.x[i]
				var dz := p.z - e.z[i]
				var l := Js.hypot(dx, dz)
				if l == 0.0: l = 1.0
				var sp: float = kit.chargeSpeed
				e.dvx[i] = (dx / l) * sp
				e.dvz[i] = (dz / l) * sp
				e.dashT[i] = minf(1.1, l / sp + 0.25)
				e.slowAmt[i] = 0
			continue

		# Vilões só atacam quando o jogador está por perto.
		var dist := Js.hypot(p.x - e.x[i], p.z - e.z[i])
		if dist > 60: continue

		b.atk_t -= dt * (1.0 + phase * 0.4)
		if b.atk_t > 0: continue
		b.atk_t = kit.cooldown
		var pats: Array = kit.patterns
		var pat: int = pats[b.pattern % pats.size()]
		b.pattern += 1
		var dmg := e.dmg[i]

		match pat:
			P_SLAM:
				var n := 1 + phase * 3
				var r := 6.0 if def.id == "reaper" else 4.5
				for k in n:
					var a := (float(k) / maxi(1, n - 1)) * TAU
					var d := 0.0 if k == 0 else 6.0
					Combat.spawn_area(w, Stores.AR_TELEGRAPH, p.x + sin(a) * d + p.vx * 0.4, p.z + cos(a) * d + p.vz * 0.4, r, 0.2, 1.1, dmg * 1.2, -1, glow if glow >= 0 else 0xff1744, { "art": int(C.VFX.BOSS_SLAM) })
				w.fx.sfx("warn")
			P_NOVA:
				var n := 14 + phase * 8
				var off: float = w.rng.range_f(0, TAU)
				for k in n:
					var a := off + (float(k) / n) * TAU
					Combat.spawn_enemy_shot(w, e.x[i], e.y[i] + 1.5, e.z[i], sin(a), cos(a), 11 + phase * 2, dmg * 0.6, glow if glow >= 0 else 0xff4fa0, int(C.VFX.BOSS_SHOT))
				w.fx.sfx("shoot")
			P_CHARGE:
				b.windup = 0.7
				w.fx.sfx("growl")
			P_SUMMON:
				var n := 6 + phase * 4
				var sm: Array = kit.summon
				for k in n:
					var a := (float(k) / n) * TAU
					Combat.spawn_enemy(w, C.ENEMY_INDEX[sm[k % sm.size()]], e.x[i] + sin(a) * 5.0, e.z[i] + cos(a) * 5.0)
				w.fx.burst(e.x[i], e.y[i] + 2, e.z[i], glow if glow >= 0 else 0x7c4dff, 30, 8)
				w.fx.sfx("bell")
			P_BLINK:
				w.fx.burst(e.x[i], e.y[i] + 2, e.z[i], glow if glow >= 0 else 0xffffff, 24, 7)
				var a: float = atan2(-p.vx, -p.vz) + w.rng.range_f(-0.6, 0.6)
				var nx := clampf(p.x + sin(a) * 7.0, -ph, ph)
				var nz := clampf(p.z + cos(a) * 7.0, -ph, ph)
				e.x[i] = nx; e.px[i] = nx
				e.z[i] = nz; e.pz[i] = nz
				var hy: float = w.terrain.height(nx, nz)
				e.y[i] = hy; e.py[i] = hy
				w.fx.burst(nx, e.y[i] + 2, nz, glow if glow >= 0 else 0xffffff, 24, 7)
				w.fx.sfx("blink")
				b.atk_t = 0.9 # emenda logo outro ataque
			P_SPIRAL:
				var n := 10 + phase * 4
				var off: float = w.rng.range_f(0, TAU)
				for ring in 3:
					for k in n:
						var a := off + (float(k) / n) * TAU + ring * 0.2
						Combat.spawn_enemy_shot(w, e.x[i], e.y[i] + 1.5, e.z[i], sin(a), cos(a), 6 + ring * 3, dmg * 0.5, glow if glow >= 0 else 0xff4fa0, int(C.VFX.BOSS_SHOT))
				w.fx.sfx("shoot")
			P_SCATTER:
				var n := 6 + phase * 3
				for k in n:
					var a: float = w.rng.range_f(0, TAU)
					var d: float = 0.0 if k == 0 else w.rng.range_f(3, 11)
					Combat.spawn_area(w, Stores.AR_TELEGRAPH, p.x + sin(a) * d, p.z + cos(a) * d, 3.2, 0.2, 1.0 + k * 0.08, dmg, -1, glow if glow >= 0 else 0x76ff03, { "art": int(C.VFX.BOSS_SLAM) })
				w.fx.sfx("warn")
