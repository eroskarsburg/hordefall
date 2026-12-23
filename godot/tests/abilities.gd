extends SceneTree
## Validação de TODAS as habilidades: passivas, itens, melhorias do santuário, armas (cada nível),
## habilidades, relíquias e passivas de herói. Cada uma roda num cenário fixo (mesma semente, alvos
## que reaparecem, herói andando em círculo e pulando) contra o mesmo cenário sem ela, e o teste
## compara o que mudou. Falha se algo não tiver efeito ou se o efeito for pequeno demais para se notar.
## Escreve a tabela em user://abilities.md (ou --out=arquivo).
## Uso: godot --headless --path . --script res://tests/abilities.gd [-- --out=/tmp/abilities.md]

const SECS := 20.0
const MIN_STAT := 0.05     # um atributo percentual precisa mudar ao menos 5% no nível 1
var rows: Array = []
var fails := 0
var out_path := "user://abilities.md"
var _terrain: Terrain = null

func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="): out_path = a.substr(6)
	C.ensure()
	GodotTuning.apply()
	_passives()
	_items()
	_shop()
	_weapons()
	_heroes()
	_write()
	print("%d habilidades verificadas, %d com problema" % [rows.size(), fails])
	quit(1 if fails else 0)

func _row(group: String, name: String, expect: String, measured: String, ok: bool, note: String = "") -> void:
	rows.append([group, name, expect, measured, "ok" if ok else "PROBLEMA", note])
	if not ok:
		fails += 1
		print("PROBLEMA  %s · %s · esperado %s · medido %s %s" % [group, name, expect, measured, note])

# ------------------------------------------------------------------ cenário

func _world(char_id: String = "kael", weapons: Array = ["arcane_bolt"], megabonk: bool = false) -> World:
	var cfg := { "seed": 11, "character": C.CHARACTER_BY_ID[char_id], "megabonk": megabonk }
	if _terrain: cfg.terrain = _terrain
	var w := World.new(cfg)
	_terrain = w.terrain
	w.spawner.disabled = true
	w.player.weapons.clear()
	for k in weapons.size(): w.player.weapons.append(Weapons.make_weapon(C.WEAPON_BY_ID[weapons[k]], k))
	return w

## Roda o cenário e devolve métricas. `setup` é chamado depois de criar o mundo.
func _run(w: World, secs: float = SECS, opts: Dictionary = {}) -> Dictionary:
	var p := w.player
	var inp := Player.InputFrame.new()
	var m := { "dmg": 0.0, "items_dmg": 0.0, "kills": 0, "dist": 0.0, "heal": 0.0, "taken": 0.0, "proj": 0, "crit_hits": 0, "max_hp": 0.0, "xp": 0.0, "gold": 0.0, "slowed": 0 }
	var ticks := int(secs / World.TICK)
	var lx := p.x
	var lz := p.z
	var hurt: float = opts.get("hurt", 0.0)
	for n in ticks:
		# alvos: mantém 10 inimigos comuns por perto (reaparecem ao morrer)
		var alive := 0
		for i in w.enemies.s.count:
			if w.enemies.s.alive[i]: alive += 1
		var k := 0
		while alive < opts.get("targets", 10) and k < 3:
			var a := float(n * 3 + k) * 2.399
			var ei := Combat.spawn_enemy_by_id(w, opts.get("enemy", "ghoul"), p.x + sin(a) * 7.0, p.z + cos(a) * 7.0, opts.get("elite", 0))
			# alvos "tanque": não morrem, então o dano medido não fica limitado pela vida do alvo
			if ei >= 0 and opts.get("tanky", false):
				w.enemies.hp[ei] = 1e9
				w.enemies.maxHp[ei] = 1e9
			alive += 1
			k += 1
		# herói: anda em círculo; pula a cada segundo; usa a habilidade a cada 4 s
		var ang := n * World.TICK * 0.8
		var still: bool = opts.get("still", false)
		inp.mx = 0.0 if still else cos(ang)
		inp.mz = 0.0 if still else -sin(ang)
		inp.jump = n % 60 == 0 and not opts.get("slide", false)
		# deslize: corre 0,5 s e desliza 1 s (agachar parado não desliza)
		inp.slide_held = opts.get("slide", false) and n % 90 >= 30
		inp.ability = opts.get("ability", false) and n % 240 == 30
		inp.aim_x = cos(ang)
		inp.aim_z = -sin(ang)
		# vida a 60% no começo do tick: o saldo mede cura (e dano sofrido)
		var mx := p.stats.get_stat("maxHp")
		p.hp = mx * 0.6
		if hurt > 0 and n % 30 == 0: Combat.damage_player(w, hurt, "teste", false)
		var hp0 := p.hp
		# aspirador: puxa todas as gemas (mede ganho de XP sem depender do ímã)
		if opts.get("vacuum", false):
			for g in w.pickups.s.count:
				if w.pickups.s.alive[g]: w.pickups.attract[g] = 1
		for i in w.enemies.s.count:
			if w.enemies.s.alive[i] and w.enemies.slowT[i] > 0: m.slowed += 1
		w.step(inp)
		if w.state != "playing" and w.state != "dead": w.choose(0)
		if w.state == "dead":
			w.state = "playing"
			p.hp = mx
		var d := p.hp - hp0
		if d > 0: m.heal += d
		m.dist += Js.hypot(p.x - lx, p.z - lz)
		lx = p.x
		lz = p.z
		m.proj += w.proj.s.alive_count
	for kk in w.damage_by: m.dmg += w.damage_by[kk]
	m.items_dmg = w.damage_by.get("itens", 0.0)
	m.kills = p.kills
	m.max_hp = p.stats.get_stat("maxHp")
	m.xp = w.xp_total
	m.gold = p.gold
	return m

static func _pct(a: float, b: float) -> String:
	if absf(b) < 1e-9: return "—" if absf(a) < 1e-9 else "+∞"
	return "%+.0f%%" % ((a / b - 1.0) * 100.0)

# ------------------------------------------------------------------ passivas e bênçãos

func _apply_passive(w: World, id: String, levels: int) -> void:
	for k in levels:
		w.options = [{ "type": "newPassive" if k == 0 else "passiveUp", "id": id, "rarity": 0 }]
		w.state = "levelup"
		w.pending_levels = 1
		w.choose(0)

## Efeito em jogo de cada atributo: o que medir no cenário.
const STAT_EFFECT := {
	"moveSpeed": "dist", "damage": "dmg", "attackSpeed": "dmg", "area": "dmg", "amount": "dmg", "critChance": "dmg",
	"critDamage": "dmg", "projSpeed": "dmg", "duration": "dmg", "knockback": "dist_targets", "regen": "heal", "lifesteal": "heal",
	"maxHp": "max_hp", "magnet": "xp", "xpGain": "xp", "goldGain": "gold", "luck": "", "armor": "", }

func _passives() -> void:
	for d in C.PASSIVES:
		var w0 := _world()
		var w1 := _world()
		var stat: String = d.perLevel[0].stat
		var before := w1.player.stats.get_stat(stat)
		_apply_passive(w1, d.id, 1)
		var after1 := w1.player.stats.get_stat(stat)
		var rel := (after1 - before) / maxf(absf(before), 1e-6) if before != 0.0 else after1
		var sign := 1.0 if float(d.perLevel[0].get("pct", d.perLevel[0].get("flat", 0.0))) > 0 else -1.0
		var ok_stat := (after1 - before) * sign > 0 and (absf(rel) >= MIN_STAT or before == 0.0)
		_row("Passiva", d.name, d.desc, "%s: %.2f → %.2f (%s)" % [stat, before, after1, _pct(after1, before) if before != 0 else "%+.2f" % (after1 - before)], ok_stat,
			"" if ok_stat else ("muda menos de %d%% no nível 1" % roundi(MIN_STAT * 100) if (after1 - before) * sign > 0 else "sem efeito no atributo"))
		# efeito real em jogo (nível máximo)
		var metric: String = STAT_EFFECT.get(stat, "")
		if metric in ["", "dist_targets"]: continue
		var wp: Array = { "duration": ["acid_pool"], "area": ["sun_halo"] }.get(stat, ["arcane_bolt"])
		w0 = _world("kael", wp)
		var w2 := _world("kael", wp)
		_apply_passive(w2, d.id, int(d.maxLevel))
		var o: Dictionary = { "tanky": metric == "dmg", "still": metric == "dmg" and stat != "projSpeed", "vacuum": stat in ["xpGain", "goldGain"] }
		var m0 := _run(w0, 12.0, o)
		var m2 := _run(w2, 12.0, o)
		var ok: bool = (m2[metric] - m0[metric]) * sign > 0
		_row("Passiva (em jogo)", d.name + " nv %d" % int(d.maxLevel), "%s %s" % [metric, "sobe" if sign > 0 else "desce"], "%s: %.1f → %.1f (%s)" % [metric, m0[metric], m2[metric], _pct(m2[metric], m0[metric])], ok)

# ------------------------------------------------------------------ itens

## Itens com gatilho: o que muda e em que cenário.
const ITEM_CHECK := {
	"rusty_nail": ["items_dmg", { "tanky": true }], "death_bell": ["items_dmg", { "targets": 14 }], "crow_feather": ["items_dmg", {}],
	"blood_vial": ["heal", { "elite": 1, "enemy": "ghoul", "targets": 4 }], "glass_eye": ["items_dmg", {}], "ghost_lantern": ["items_dmg", {}],
	"black_rose": ["items_dmg", { "hurt": 5.0 }], "beating_heart": ["max_hp", { "targets": 14 }], "bone_crown": ["dmg", { "elite": 1, "targets": 4, "tanky": true }],
	"reaper_shackles": ["dmg", { "tanky": true }], "hell_momentum": ["dmg", { "tanky": true }], "blood_pact": ["heal", {}], "stopped_clock": ["slowed", { "tanky": true }],
	"abyss_eye": ["dmg", { "tanky": true }], "eclipse_crown": ["xp", { "vacuum": true }], "necro_tome": ["dmg", { "targets": 14 }],
}

func _items() -> void:
	for d in C.ITEMS:
		# itens do modo Megabonk: verificados em tests/bonk.gd
		if d.get("bonk", false): continue
		var w0 := _world("kael", ["arcane_bolt", "ember_breath"])
		var w1 := _world("kael", ["arcane_bolt", "ember_breath"])
		# cenário dos itens de crítico: chance alta para o gatilho aparecer
		for w in [w0, w1]:
			if d.id in ["glass_eye", "abyss_eye", "blood_pact"]: w.player.stats.add([{ "stat": "critChance", "flat": 0.5 }])
			if d.id == "reaper_shackles": w.player.weapons[1].level = 1
		var n := int(Items.item_max(d))
		Items.add_item(w1, d.id)
		if d.has("mods") and d.trigger == "passive":
			for m in d.mods:
				var b := w0.player.stats.get_stat(m.stat)
				var a := w1.player.stats.get_stat(m.stat)
				var sign := 1.0 if float(m.get("pct", m.get("flat", 0.0))) > 0 else -1.0
				var ok := (a - b) * sign > 0 and (b == 0.0 or absf(a / b - 1.0) >= MIN_STAT * 0.9)
				_row("Item", d.name, d.desc, "%s: %.2f → %.2f" % [m.stat, b, a], ok, "" if ok else "efeito pequeno")
			continue
		var chk: Array = ITEM_CHECK.get(d.id, ["dmg", {}])
		var m0 := _run(w0, SECS, chk[1])
		var m1 := _run(w1, SECS, chk[1])
		var key: String = chk[0]
		var sign := 1.0
		var ok: bool = (m1[key] - m0[key]) * sign > 0.0
		# mods passivos que acompanham itens de gatilho (ex.: Pacto de Sangue −30% de vida)
		var extra := ""
		if d.has("mods"):
			for mm in d.mods: extra += " · %s %.2f→%.2f" % [mm.stat, w0.player.stats.get_stat(mm.stat), w1.player.stats.get_stat(mm.stat)]
		_row("Item", d.name, d.desc, "%s: %.1f → %.1f (%s)%s" % [key, m0[key], m1[key], _pct(m1[key], m0[key]), extra], ok)

# ------------------------------------------------------------------ santuário

func _shop() -> void:
	for s in C.SHOP:
		if not s.has("mods"):
			var cfgk := { "reroll": "rerolls", "banish": "banishes", "skip": "skips", "revive": "revives" }
			if cfgk.has(s.id):
				var w := World.new({ "seed": 1, "character": C.CHARACTER_BY_ID.kael, cfgk[s.id]: 1 })
				var v: int = w.player.get(cfgk[s.id])
				_row("Santuário", s.name, s.desc, "%s no início: %d" % [cfgk[s.id], v], v >= 1)
			continue
		var mods: Array = []
		for m in s.mods: mods.append(Stats.scale_modifier(m, 1))
		var w0 := World.new({ "seed": 1, "character": C.CHARACTER_BY_ID.kael })
		var w1 := World.new({ "seed": 1, "character": C.CHARACTER_BY_ID.kael, "metaMods": mods })
		var stat: String = s.mods[0].stat
		var b := w0.player.stats.get_stat(stat)
		var a := w1.player.stats.get_stat(stat)
		var ok := a > b and (b == 0.0 or a / b - 1.0 >= 0.03)
		_row("Santuário", s.name + " nv 1", s.desc, "%s: %.2f → %.2f (%s)" % [stat, b, a, _pct(a, b) if b != 0 else "+%.2f" % (a - b)], ok, "" if ok else "efeito pequeno")

# ------------------------------------------------------------------ armas

func _weapons() -> void:
	for d in C.WEAPONS:
		if d.get("evolved", false): continue
		var prev := -1.0
		var line := ""
		var ok := true
		for lvl in range(1, int(d.maxLevel) + 1):
			var w := _world("kael", [d.id])
			var inst = w.player.weapons[0]
			while inst.level < lvl:
				for key in d.perLevel: inst.bonus[key] = inst.bonus.get(key, 0.0) + d.perLevel[key]
				inst.level += 1
			var m := _run(w, 10.0, { "tanky": true, "still": true })
			line += ("%.0f" % m.dmg) + (" → " if lvl < int(d.maxLevel) else "")
			if m.dmg <= 0.0 or m.dmg < prev * 1.02: ok = false
			prev = m.dmg
		_row("Arma", d.name, "dano sobe a cada nível", "dano em 10 s por nível: " + line, ok, "" if ok else "algum nível não aumenta o dano")
		if d.has("evolution"):
			var ev: Dictionary = C.WEAPON_BY_ID[d.evolution.into]
			var w := _world("kael", [ev.id])
			var m := _run(w, 10.0)
			_row("Evolução", ev.name, "causa dano", "dano em 10 s: %.0f" % m.dmg, m.dmg > 0.0)

# ------------------------------------------------------------------ heróis

func _heroes() -> void:
	for c in C.CHARACTERS:
		# habilidade: com e sem usar
		var w0 := _world(c.id, [c.weapon])
		var w1 := _world(c.id, [c.weapon])
		var m0 := _run(w0, 12.0, { "hurt": 4.0 })
		var m1 := _run(w1, 12.0, { "hurt": 4.0, "ability": true })
		var ab: Dictionary = c.ability
		var changed := []
		for k in ["dmg", "kills", "heal", "dist", "xp"]:
			if absf(m1[k] - m0[k]) > 1e-3: changed.append("%s %s" % [k, _pct(m1[k], m0[k])])
		_row("Habilidade", "%s — %s" % [c.name, ab.name], ab.desc, ", ".join(changed) if changed.size() else "nada mudou", changed.size() > 0)
		# relíquia: o herói com e sem ela
		# a Adaga de Prata age no deslize (modo Godot): mundo megabonk + Alt segurado
		var dagger: bool = c.relic.id == "silver_dagger"
		var w2 := _world(c.id, [c.weapon], dagger)
		var w3 := _world(c.id, [c.weapon], dagger)
		w3.relic = ""
		if c.relic.id == "express_bag": w2.relic_t = 1.0  # a 1ª entrega só viria aos 30 s
		if c.relic.id == "whispering_skull": w3.player.stats.add({ "stat": "xpGain", "pct": -0.15 })
		var ro := { "hurt": 6.0, "elite": 1 if c.relic.id == "holy_rosary" else 0, "slide": dagger, "still": not dagger, "vacuum": true }
		var m2 := _run(w2, 15.0, ro)
		var m3 := _run(w3, 15.0, ro)
		var ch2 := []
		for k in ["dmg", "items_dmg", "kills", "heal", "xp", "dist"]:
			if absf(m2[k] - m3[k]) > 1e-3: ch2.append("%s %s" % [k, _pct(m2[k], m3[k])])
		var meta_relic: bool = c.relic.id == "cracked_grimoire"
		_row("Relíquia", "%s — %s" % [c.name, c.relic.name], c.relic.desc, ", ".join(ch2) if ch2.size() else "nada mudou em jogo", ch2.size() > 0 or meta_relic)

# ------------------------------------------------------------------ saída

func _write() -> void:
	var t := "| Grupo | Habilidade | Esperado | Medido | Resultado | Nota |\n| --- | --- | --- | --- | --- | --- |\n"
	for r in rows:
		var cells := []
		for c in r: cells.append(String(c).replace("|", "/").replace("\n", " "))
		t += "| " + " | ".join(cells) + " |\n"
	var f := FileAccess.open(out_path, FileAccess.WRITE)
	f.store_string(t)
	f.close()
