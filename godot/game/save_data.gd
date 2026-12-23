class_name SaveData
## Save do jogo (src/save/save.ts): mesmo formato JSON da versão web, gravado em user://save.json
## (no navegador o Godot guarda o user:// no IndexedDB).

const SAVE_VERSION := 1
const FREE_HEROES := ["kael", "duda", "renato", "capivarao", "pombo", "mumia"]
const PATH := "user://save.json"

static func default_options() -> Dictionary:
	return {
		"masterVolume": 0.7, "sfxVolume": 0.8, "musicVolume": 0.5, "uiVolume": 0.7, "sensitivity": 1.0, "invertY": false, "shake": 1.0,
		"quality": "medium", "autoRes": true, "damageNumbers": true, "manualAim": false,
		"renderScale": 1.0, "fullscreen": false, "fpsCap": 0, "brightness": 1.0, "bloom": 0.0, "outlines": true, "pixelArt": true, "particles": 1.0,
		"showFps": false, "colorblind": "off", "uiScale": 1.0, "reduceFlashes": false, "crouchToggle": false, "keys": {},
	}

static func default_save() -> Dictionary:
	return {
		"version": SAVE_VERSION,
		"essence": 0.0,
		"shop": {},
		"unlocked": FREE_HEROES.duplicate(),
		"achievements": [],
		"options": default_options(),
		"best": { "seconds": 0.0, "kills": 0, "level": 0 },
		"totals": { "runs": 0, "kills": 0, "wins": 0 },
		"bestiary": {},
		"nightmare": 0,
		"nightmareSel": 0,
		"runLog": [],
		"unlocks": [],
		"questsDone": [],
		"counters": {},
		"questBest": {},
		"challengeSel": "",
	}

static func migrate(raw) -> Dictionary:
	var d := default_save()
	if not (raw is Dictionary): return d
	var r: Dictionary = raw
	var unlocked := FREE_HEROES.duplicate()
	for u in r.get("unlocked", []):
		if not (u in unlocked): unlocked.append(u)
	var opts: Dictionary = d.options.duplicate()
	opts.merge(r.get("options", {}), true)
	opts.keys = (r.get("options", {}) as Dictionary).get("keys", {}).duplicate()
	var best: Dictionary = d.best.duplicate()
	best.merge(r.get("best", {}), true)
	var totals: Dictionary = d.totals.duplicate()
	totals.merge(r.get("totals", {}), true)
	var nm := int(r.get("nightmare", 0))
	var log: Array = r.get("runLog", []) if r.get("runLog", []) is Array else []
	return {
		"version": SAVE_VERSION,
		"essence": float(r.get("essence", 0.0)),
		"shop": (r.get("shop", {}) as Dictionary).duplicate(),
		"unlocked": unlocked,
		"achievements": (r.get("achievements", []) as Array).duplicate(),
		"options": opts,
		"best": best,
		"totals": totals,
		"bestiary": (r.get("bestiary", {}) as Dictionary).duplicate(),
		"nightmare": nm,
		"nightmareSel": mini(int(r.get("nightmareSel", 0)), nm),
		"runLog": log.slice(-30),
		"unlocks": (r.get("unlocks", []) as Array).duplicate(),
		"questsDone": (r.get("questsDone", []) as Array).duplicate(),
		"counters": (r.get("counters", {}) as Dictionary).duplicate(),
		"questBest": (r.get("questBest", {}) as Dictionary).duplicate(),
		"challengeSel": str(r.get("challengeSel", "")),
	}

static func load_save() -> Dictionary:
	if not FileAccess.file_exists(PATH): return default_save()
	var txt := FileAccess.get_file_as_string(PATH)
	return migrate(JSON.parse_string(txt))

static func write_save(data: Dictionary) -> void:
	var f := FileAccess.open(PATH, FileAccess.WRITE)
	if f == null: return
	f.store_string(JSON.stringify(data))
