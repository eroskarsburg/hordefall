class_name GodotTuning
## Ajustes de balanceamento e textos que valem só na versão Godot (o conteúdo vem de
## data/content.json, exportado da versão Three.js; os testes de paridade não chamam isto).

static var _applied := false

static func apply() -> void:
	if _applied: return
	_applied = true
	# Velocidade: com +7% por nível a diferença quase não se sentia (validação de 8 dez. 2026)
	_set_mod(C.PASSIVE_BY_ID.get("moveSpeed", {}), "perLevel", "moveSpeed", "pct", 0.12, "+12% de velocidade")
	_set_mod(C.ITEM_BY_ID.get("digger_boots", {}), "mods", "moveSpeed", "pct", 0.10, "+10% de velocidade.")
	for s in C.SHOP:
		if s.id == "spd": _set_mod(s, "mods", "moveSpeed", "pct", 0.05, "+5% de velocidade")
	# Ímpeto e Amplitude quase não mudavam o dano (validação): ganham um extra que se sente
	var imp: Dictionary = C.PASSIVE_BY_ID.get("projSpeed", {})
	if not imp.is_empty() and imp.perLevel.size() == 1:
		imp.perLevel[0].pct = 0.15
		imp.perLevel.append({ "stat": "damage", "pct": 0.04 })
		imp.desc = "+15% de velocidade de projétil e +4% de dano"
	_set_mod(C.PASSIVE_BY_ID.get("area", {}), "perLevel", "area", "pct", 0.15, "+15% de área")
	# sem dash nesta versão: a Adaga de Prata da Lys corta no deslize
	var lys: Dictionary = C.CHARACTER_BY_ID.get("lys", {})
	if not lys.is_empty():
		lys.desc = String(lys.desc).replace("dash curto", "deslize ágil")
		lys.passiveDesc = String(lys.passiveDesc).replace(", dash mais rápido", "")
		lys.relic.desc = "O deslize corta quem estiver no caminho."

	# visual cartunesco de dia: céu azul, luz do sol e névoa clara (cores do céu: topo/horizonte)
	var day := [
		{ "sky": 0x3f8fe0, "horizon": 0xbfe3f7, "skyEvent": 0x8a2a3a, "hemiSky": 0xb4c8e8, "hemiGround": 0x5a4a3a, "moon": 0xfff2d8, "moonDisc": 0xfffbe8, "fogNear": 45, "fogFar": 140 },
		{ "sky": 0x4a86d0, "horizon": 0xf3d2a8, "skyEvent": 0x9a3010, "hemiSky": 0xd8b8a0, "hemiGround": 0x5a3020, "moon": 0xffe0b8, "moonDisc": 0xfff0d0, "fogNear": 40, "fogFar": 125 },
		{ "sky": 0x3a7cd8, "horizon": 0xc8e8f4, "skyEvent": 0x4a2a8a, "hemiSky": 0xb0c8e8, "hemiGround": 0x3a4a5a, "moon": 0xf0f6ff, "moonDisc": 0xffffff, "fogNear": 42, "fogFar": 130 },
	]
	for k in day.size():
		var st: Dictionary = C.stage_def(k + 1)
		if not st.is_empty(): st.palette.merge(day[k], true)

static func _set_mod(d: Dictionary, key: String, stat: String, kind: String, v: float, desc: String) -> void:
	if d.is_empty(): return
	for m in d[key]:
		if m.stat == stat: m[kind] = v
	d.desc = desc
