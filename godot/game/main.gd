extends Node
## Orquestrador (src/main.ts): carrega os modelos, liga simulação ↔ render ↔ áudio ↔ UI, roda o
## passo fixo de 60 Hz com interpolação, câmera lenta do level up, hitstop, pausa, modais,
## resolução dinâmica, painel de desenvolvedor (F4) e depuração (F3).
##
## Parâmetros (na web: ?play=kael&seed=1; no desktop: `-- --play=kael --seed=1`):
## play, seed, god, stress, time, weapons, act2, act3, arena, nightmare, movetest, debug, dev.

const CB_MATRICES := {
	"protanopia": [Vector3(1, 0, 0), Vector3(-0.2549, 1.2549, 0), Vector3(0.3031, -0.5451, 1.242)],
	"deuteranopia": [Vector3(1, 0, 0), Vector3(-0.4375, 1.4375, 0), Vector3(0.2625, -0.5625, 1.3)],
	"tritanopia": [Vector3(1.05, -0.3825, 0.3325), Vector3(0, 1.2345, -0.2345), Vector3(0, 0, 1)],
}
const LEVELUP_SLOWMO_SEC := 0.6
const LEVELUP_SLOWMO := 0.25

## Ponte simulação → apresentação.
class Sink extends FxSink:
	var m
	func _init(main) -> void: m = main
	func damage(x: float, y: float, z: float, a: float, kind: int, e: int) -> void: m.overlay.add_float(x, y, z, a, kind, e)
	func burst(x: float, y: float, z: float, color: int, n: int, speed: float = 6.0) -> void:
		m.renderer.vfx.spawn(x, y, z, color, int(ceil(n / 2.0)) if m.save.options.quality == "low" else n, speed)
	func lightning(x0: float, y0: float, z0: float, x1: float, y1: float, z1: float, c: int) -> void: m.renderer.vfx.lightning(x0, y0, z0, x1, y1, z1, c)
	func cone(x: float, y: float, z: float, a: float, r: float, c: int) -> void: m.renderer.vfx.cone(x, y, z, a, r, c, 0.6)
	func spell(id: String, x: float, y: float, z: float, r: float, c: int) -> void: m.renderer.vfx.spell(id, x, y, z, r, c)
	func area_fired(kind: int, art: int, slot: int, x: float, y: float, z: float, r: float, c: int) -> void: m.renderer.area_fired(kind, art, slot, x, y, z, r, c)
	func sfx(n: String, combo: int = 0) -> void: m.audio.play(n, combo)
	func shake(a: float) -> void: m.renderer.shake(a)
	func hitstop(s: float) -> void: m.hitstop = maxf(m.hitstop, s)
	func toast(t: String, k: String = "info") -> void: m.hud.toast(t, k)
	func level_up() -> void:
		m.slow_mo = LEVELUP_SLOWMO_SEC
		m.audio.play("levelup")
		m.hud.level_up_fx()
		if m.world: m.renderer.vfx.shockwave(m.world.player.x, m.world.player.y, m.world.player.z, 0xffd54f)
	func item_get(id: String) -> void:
		m.hud.item_banner(id)
		m.audio.play("itemGet", int(C.ITEM_BY_ID.get(id, {}).get("rarity", 0)))
	func player_hit(amount: float) -> void:
		m.hud.player_hit()
		if m.world: m.overlay.add_float(m.world.player.x, m.world.player.y + 2.4, m.world.player.z, amount, 4)

## Efeitos do pré-aquecimento: só o que desenha (sem som, avisos nem câmera lenta).
class WarmSink extends Sink:
	func sfx(_n: String, _combo: int = 0) -> void: pass
	func hitstop(_s: float) -> void: pass
	func toast(_t: String, _k: String = "info") -> void: pass
	func level_up() -> void: pass
	func item_get(_id: String) -> void: pass
	func player_hit(_amount: float) -> void: pass

var params := {}
## Passo fixo por quadro (s), só para as capturas de teste; 0 = tempo real.
var fixed_dt := 0.0
var save: Dictionary
var renderer: GameRenderer
var menu_scene: MenuScene
var portraits: Portraits
var overlay: Overlay
var hud: Hud
var screens: Screens
var audio: GameAudio
var input: Controls
var post: ColorRect
var loading: Control
var loading_bar: ColorRect
var loading_pct: Label
var loading_tip: Label
var dev_panel: PanelContainer
var dev_text: Label
var fx: Sink

var mode := "menu"  # menu | run | paused
var world: World = null
var acc := 0.0
var hitstop := 0.0
var slow_mo := 0.0
var shown_state := ""
var shown_stage := 0
var debug_on := false
var dev_on := false
var fps_acc := 0.0
var fps_frames := 0
var fps := 0
var ticks_this_second := 0
var tps := 0
var heart_t := 0.0
var assets_ready := false
var pending_play := ""
var auto_res := { "ema": 1.0 / 60.0, "t": 0.0, "calm": 0 }
var dyn_scale := 1.0
var _fps_label_t := 0.0
var _tip_t := 0.0
var _last_us := 0
var _dead_t := -1.0
var _was_locked := false
var frame_input := Player.InputFrame.new()
## Deslizar/agachar no modo "alternar": a tecla liga e desliga em vez de ser segurada.
var _crouch_raw := false
var _crouch_on := false

func _ready() -> void:
	C.ensure()
	GodotTuning.apply()
	Toon.install(get_tree())
	_read_params()
	debug_on = params.has("debug")
	dev_on = params.has("dev")
	save = SaveData.load_save()
	fx = Sink.new(self)
	get_window().min_size = Vector2i(960, 540)
	# visual pintado em pixels: decidido antes de montar a interface e os materiais
	UiKit.pixel = bool(save.options.get("pixelArt", true))
	Toon.pixel = UiKit.pixel
	UiKit.ensure()
	get_window().theme = UiKit.theme

	renderer = GameRenderer.new()
	add_child(renderer)
	renderer.visible = false
	audio = GameAudio.new()
	add_child(audio)
	input = Controls.new()
	add_child(input)
	input.on_rebind = _on_rebind

	# camadas 2D: pós (daltonismo) → números/setas → HUD → telas → carregamento
	var post_layer := CanvasLayer.new()
	post_layer.layer = 0
	add_child(post_layer)
	post = ColorRect.new()
	post.set_anchors_preset(Control.PRESET_FULL_RECT)
	post.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var sm := ShaderMaterial.new()
	sm.shader = load("res://game/shaders/post.gdshader")
	post.material = sm
	post.visible = false
	post_layer.add_child(post)
	var l1 := CanvasLayer.new()
	l1.layer = 1
	add_child(l1)
	overlay = Overlay.new()
	overlay.renderer = renderer
	l1.add_child(overlay)
	hud = Hud.new()
	hud.theme = UiKit.theme
	hud.visible = false
	hud.on_heal = _on_heal
	l1.add_child(hud)
	var l2 := CanvasLayer.new()
	l2.layer = 2
	add_child(l2)
	screens = Screens.new()
	screens.h = {
		"play": start_run, "buy_shop": _buy_shop, "buy_char": _buy_char, "set_option": set_option,
		"resume": resume, "open_map": _open_map, "quit_run": end_run, "choose": _choose, "reroll": _reroll,
		"banish": _banish, "skip": _skip, "continue_endless": _continue_endless, "set_nightmare": _set_nightmare,
		"end_victory": end_run, "hover": func(): audio.play("uiHover"), "click": func(): audio.play("uiConfirm"),
		"rebind": func(id): input.rebinding = id, "buy_unlock": _buy_unlock, "set_challenge": _set_challenge, "reset_keys": _reset_keys, "nav": nav, "close_game": _close_game,
	}
	l2.add_child(screens)
	_build_dev()
	l2.add_child(dev_panel)
	var l3 := CanvasLayer.new()
	l3.layer = 3
	add_child(l3)
	_build_loading()
	l3.add_child(loading)

	apply_options()
	audio.set_music("menu")
	_last_us = Time.get_ticks_usec()
	if params.has("bench"):
		for n in [150, 300, 600]: print(bench_sim(n))
	_load_assets.call_deferred()

# ---------------------------------------------------------------- parâmetros

func _read_params() -> void:
	var q := ""
	if OS.has_feature("web"):
		var s = JavaScriptBridge.eval("location.search", true)
		if s is String: q = (s as String).trim_prefix("?")
		for kv in q.split("&", false):
			var p := kv.split("=")
			params[p[0].uri_decode()] = p[1].uri_decode() if p.size() > 1 else ""
	else:
		for a in OS.get_cmdline_user_args():
			var p := a.trim_prefix("--").split("=")
			params[p[0]] = p[1] if p.size() > 1 else ""

# ---------------------------------------------------------------- carregamento

func _build_loading() -> void:
	loading = ColorRect.new()
	(loading as ColorRect).color = Color("#07060a")
	loading.set_anchors_preset(Control.PRESET_FULL_RECT)
	var v := UiKit.vbox(14)
	v.custom_minimum_size.x = 520
	v.add_child(UiKit.label("HORDEFALL", 64, Color("#d4001a"), UiKit.logo_font, HORIZONTAL_ALIGNMENT_CENTER))
	v.add_child(UiKit.label("Despertando os mortos…", 18, UiKit.BONE, UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER))
	var bar := ColorRect.new()
	bar.color = Color(0.15, 0.05, 0.06)
	bar.custom_minimum_size = Vector2(520, 8)
	loading_bar = ColorRect.new()
	loading_bar.color = UiKit.BLOOD
	loading_bar.size = Vector2(0, 8)
	bar.add_child(loading_bar)
	v.add_child(bar)
	loading_pct = UiKit.label("0%", 15, UiKit.GOLD, null, HORIZONTAL_ALIGNMENT_CENTER)
	v.add_child(loading_pct)
	loading_tip = UiKit.text("", 15)
	loading_tip.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(loading_tip)
	loading.add_child(UiKit.center(v))
	_show_tip()

func _show_tip() -> void:
	var t: Dictionary = C.TIPS[randi() % C.TIPS.size()]
	loading_tip.text = ("DICA  " if t.kind == "dica" else "LORE  ") + t.text

func _progress(p: float) -> void:
	loading_bar.size.x = 520.0 * clampf(p, 0.0, 1.0)
	loading_pct.text = "%d%%" % roundi(p * 100)

## Joga alguns quadros de uma partida de mentira atrás da tela de carregamento. O navegador só
## compila um shader quando ele é desenhado pela primeira vez, e isso congelava o começo da partida
## e cada efeito novo; aqui a espera fica no carregamento.
var _warm_mats := {}
func _warm_up() -> void:
	var w := World.new({ "seed": 7, "character": C.CHARACTERS[0], "metaMods": [], "fx": WarmSink.new(self), "megabonk": true })
	w.god_mode = true
	w.spawner.stress_target = 40
	menu_scene.visible = false
	hud.visible = true
	renderer.attach(w)
	overlay.world = w
	var p := w.player
	for t in 4: Combat.spawn_pickup(w, t, p.x + 2.0 + t, p.z - 3.0, 5.0)
	var inp := Player.InputFrame.new()
	var groups := ceili(C.WEAPONS.size() / 6.0)
	for g in groups:
		p.weapons.clear()
		for k in 6:
			if g * 6 + k < C.WEAPONS.size(): p.weapons.append(Weapons.make_weapon(C.WEAPONS[g * 6 + k], k))
		for f in 3:
			for s in 12:
				if w.state == "playing": w.step(inp, World.TICK)
				else: w.choose(0)
			renderer.render_frame(1.0, 0.2)
			hud.update_hud(w, false, 0.05)
			overlay.step(0.05)
			await get_tree().process_frame
		_progress(0.95 + 0.05 * (g + 1) / groups)
	overlay.world = null
	overlay.clear()
	hud.reset()
	hud.visible = false
	# o Godot descarta o shader junto com o último material que o usa: estes ficam guardados
	for n in renderer.find_children("*", "GeometryInstance3D", true, false):
		if n.material_override: _warm_mats[n.material_override] = true
		if n is MeshInstance3D and n.mesh:
			for i in n.mesh.get_surface_count(): _warm_mats[n.get_active_material(i)] = true
	renderer.visible = false

func _load_assets() -> void:
	await get_tree().process_frame
	renderer.on_build_progress = func(p: float): _progress(p * 0.8)
	# um tipo de inimigo por quadro, para a barra andar
	for t in C.ENEMIES.size():
		if renderer.enemy_vis.size() > t: continue
		var saved := renderer.enemy_vis.size()
		renderer.prepare_enemy(t)
		_progress(0.8 * float(t + 1) / C.ENEMIES.size())
		if renderer.enemy_vis.size() == saved: break
		await get_tree().process_frame
	menu_scene = MenuScene.new(renderer.assets)
	menu_scene.on_thunder = func(): audio.play("thunder")
	add_child(menu_scene)
	menu_scene.set_hero(screens.sel_char)
	menu_scene.enter(renderer.env)
	_progress(0.95)
	await get_tree().process_frame
	portraits = Portraits.new(renderer.assets)
	add_child(portraits)
	screens.portraits = portraits
	renderer.ravens.on_takeoff = func(): audio.play("caw")
	renderer.on_build_progress = Callable()
	renderer.vfx.density = save.options.particles
	if not params.has("nowarm") and DisplayServer.get_name() != "headless": await _warm_up()
	menu_scene.enter(renderer.env)
	_progress(1.0)
	assets_ready = true
	loading.queue_free()
	loading = null
	if pending_play != "": start_run(pending_play)
	elif params.has("perf") or params.has("play") or params.has("movetest"): start_run(params.get("play", "kael") if params.get("play", "") != "" else "kael")
	else: nav(screens.screen if screens.screen != "" else "menu")

# ---------------------------------------------------------------- ações da UI

func nav(v: String) -> void:
	if v != screens.screen: audio.play("uiOpen")
	match v:
		"menu": screens.menu(save)
		"chars": screens.chars(save)
		"gallery": screens.chars(save, true)
		"progress": screens.progress(save)
		"quitgame": screens.farewell()
		"credits": screens.credits()
		"options": screens.options(save.options, "menu")
		"pause-options": screens.options(save.options, "pause")
		"pause":
			if world: screens.pause(world)

func _close_game() -> void:
	if OS.has_feature("web"): screens.menu(save)
	else: get_tree().quit()

func _buy_shop(id: String) -> void:
	var def: Dictionary = C.SHOP_BY_ID[id]
	var lvl := int(save.shop.get(id, 0))
	var cost := C.shop_cost(def, lvl)
	if lvl >= int(def.maxLevel) or save.essence < cost: return
	save.essence -= cost
	save.shop[id] = lvl + 1
	SaveData.write_save(save)
	audio.play("chest")
	screens.progress(save)

func _buy_char(id: String) -> void:
	var c: Dictionary = C.CHARACTER_BY_ID[id]
	if not c.unlock.has("cost") or save.essence < c.unlock.cost or id in save.unlocked: return
	save.essence -= c.unlock.cost
	save.unlocked.append(id)
	SaveData.write_save(save)
	audio.play("evolve")
	screens.chars(save, screens.screen == "gallery")

func _buy_unlock(qid: String) -> void:
	var q := Quests.by_id(qid)
	if q.is_empty() or not q.has("unlock") or not (qid in save.questsDone) or q.unlock in save.unlocks: return
	if save.essence < q.cost: return
	save.essence -= q.cost
	save.unlocks.append(q.unlock)
	SaveData.write_save(save)
	audio.play("evolve")
	screens.progress(save)

func _set_challenge(id: String) -> void:
	save.challengeSel = id
	SaveData.write_save(save)
	screens.chars(save, screens.screen == "gallery")

func _set_nightmare(n: int) -> void:
	if n > int(save.nightmare): return
	save.nightmareSel = n
	SaveData.write_save(save)
	screens.chars(save, screens.screen == "gallery")

func _on_rebind(id: String, code: String) -> void:
	save.options.keys[id] = code
	SaveData.write_save(save)
	apply_options()
	screens.options(save.options, screens.options_back, "controls")

func _reset_keys() -> void:
	save.options.keys = {}
	SaveData.write_save(save)
	apply_options()
	screens.options(save.options, screens.options_back, "controls")

func _open_map() -> void:
	if world == null: return
	if mode == "run": pause()
	if mode == "paused": screens.map_view(world)

func _choose(i: int) -> void:
	if world: world.choose(i)
	after_modal()

func _reroll() -> void:
	if world:
		world.reroll()
		refresh_modal(world)

func _banish(i: int) -> void:
	if world:
		world.banish(i)
		screens.level_up(world)

func _skip() -> void:
	if world: world.skip()
	after_modal()

func _continue_endless() -> void:
	if world == null: return
	world.continue_endless()
	shown_state = ""
	screens.hide_screens()
	input.lock()

func _on_heal(amount: float) -> void:
	if world == null: return
	overlay.add_float(world.player.x, world.player.y + 2.6, world.player.z, amount, 3)
	renderer.vfx.spawn(world.player.x, world.player.y + 1.0, world.player.z, 0x4cff8f, 10, 3.0)

# ---------------------------------------------------------------- opções

func set_option(key: String, value) -> void:
	save.options[key] = value
	SaveData.write_save(save)
	apply_options()

func apply_options() -> void:
	var o: Dictionary = save.options
	audio.set_volume(o.masterVolume, o.sfxVolume, o.musicVolume, o.uiVolume)
	renderer.shake_scale = minf(o.shake, 0.4) if o.reduceFlashes else float(o.shake)
	overlay.enabled = o.damageNumbers
	renderer.set_quality(o.quality)
	# visual cartunesco: sem bloom; contornos opcionais (desligados no "Baixa")
	renderer.set_bloom(0.0)
	Toon.set_outlines(bool(o.get("outlines", true)) and o.quality != "low")
	renderer.set_pixel(bool(o.get("pixelArt", true)))
	if UiKit.pixel != bool(o.get("pixelArt", true)):
		# a interface pixelada vale para as telas abertas depois desta
		UiKit.set_pixel(bool(o.get("pixelArt", true)))
		get_window().theme = UiKit.theme
		hud.theme = UiKit.theme
		screens.theme = UiKit.theme
	renderer.set_brightness(o.brightness)
	if renderer.vfx: renderer.vfx.density = o.particles
	_apply_scale()
	input.set_bindings(o.keys)
	get_window().content_scale_factor = o.uiScale
	var cb: String = o.colorblind
	post.visible = CB_MATRICES.has(cb)
	if post.visible:
		var m: Array = CB_MATRICES[cb]
		(post.material as ShaderMaterial).set_shader_parameter("r0", m[0])
		(post.material as ShaderMaterial).set_shader_parameter("r1", m[1])
		(post.material as ShaderMaterial).set_shader_parameter("r2", m[2])
	hud.fps_lbl.visible = o.showFps
	var fs := get_window().mode == Window.MODE_FULLSCREEN or get_window().mode == Window.MODE_EXCLUSIVE_FULLSCREEN
	if o.fullscreen != fs: get_window().mode = Window.MODE_FULLSCREEN if o.fullscreen else Window.MODE_WINDOWED
	var cap := int(o.fpsCap)
	Engine.max_fps = cap
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_ENABLED if cap == 0 else DisplayServer.VSYNC_DISABLED)
	if world: world.manual_aim = o.manualAim

func _apply_scale() -> void:
	var vp := get_viewport()
	vp.scaling_3d_mode = Viewport.SCALING_3D_MODE_BILINEAR
	vp.scaling_3d_scale = clampf(float(save.options.renderScale) * dyn_scale, 0.25, 1.0)

## Resolução dinâmica: quadro médio acima do orçamento (~45 FPS ou o limite) baixa 10% (até 55%);
## 4 s seguidos de folga sobem 5%.
func _update_auto_res(dt: float) -> void:
	var playing := world != null and mode == "run" and world.state == "playing"
	if perf or not save.options.autoRes or not playing:
		if (perf or not save.options.autoRes) and dyn_scale != 1.0:
			dyn_scale = 1.0
			_apply_scale()
		auto_res.t = 0.0
		return
	auto_res.ema += (dt - auto_res.ema) * 0.1
	auto_res.t += dt
	if auto_res.t < 1.0: return
	auto_res.t = 0.0
	var cap := int(save.options.fpsCap)
	var budget := 1.15 / cap if cap > 0 else 1.0 / 45.0
	if auto_res.ema > budget:
		auto_res.calm = 0
		dyn_scale = maxf(0.55, dyn_scale - 0.1)
		_apply_scale()
	elif auto_res.ema < budget * 0.75 and dyn_scale < 1.0:
		auto_res.calm += 1
		if auto_res.calm >= 4:
			auto_res.calm = 0
			dyn_scale = minf(1.0, dyn_scale + 0.05)
			_apply_scale()
	else: auto_res.calm = 0

# ---------------------------------------------------------------- fluxo da run

func meta_mods() -> Array:
	var mods: Array = []
	for s in C.SHOP:
		var lvl := int(save.shop.get(s.id, 0))
		if lvl > 0 and s.has("mods"):
			for m in s.mods: mods.append(Stats.scale_modifier(m, lvl))
	return mods

func start_run(char_id: String) -> void:
	if not assets_ready:
		pending_play = char_id
		hud.toast("Ainda carregando os modelos…", "info")
		return
	pending_play = ""
	var character: Dictionary = C.CHARACTER_BY_ID.get(char_id, C.CHARACTERS[0])
	# ?perf mede sempre a mesma partida
	if params.has("perf") and not params.has("seed"): params["seed"] = "7"
	var seed := int(params.seed) if params.has("seed") else randi()
	var movetest := params.has("movetest")
	_crouch_on = false
	world = World.new({
		"seed": seed, "character": character, "fx": fx, "metaMods": meta_mods(),
		"rerolls": int(C.META.BASE_REROLLS) + int(save.shop.get("reroll", 0)),
		"banishes": int(C.META.BASE_BANISHES) + int(save.shop.get("banish", 0)),
		"skips": int(C.META.BASE_SKIPS) + int(save.shop.get("skip", 0)),
		"revives": int(save.shop.get("revive", 0)),
		"nightmare": int(params.nightmare) if params.has("nightmare") else int(save.nightmareSel),
		"movetest": movetest,
		"megabonk": not params.has("classic"),
		"challenge": "" if params.has("classic") else String(save.challengeSel),
		"locked": {} if params.has("classic") else Quests.locked_for(save),
	})
	world.manual_aim = save.options.manualAim
	if params.has("god") or movetest: world.god_mode = true
	if params.has("perf"):
		perf = Perf.new()
		renderer.perf = perf
		world.god_mode = true
		if not params.has("stress"): params["stress"] = params.perf if String(params.perf) != "" else "600"
		if not params.has("weapons"): params["weapons"] = "arcane_bolt,orbit_blades,sun_halo,chain_spark,ricochet_disc,ember_breath"
	if params.has("stress"):
		world.spawner.stress_target = int(params.stress) if params.stress != "" else 600
		world.god_mode = true
	if params.has("time"): skip_to(world, float(params.time))
	if params.has("weapons"):
		var ids := []
		for id in String(params.weapons).split(","):
			if C.WEAPON_BY_ID.has(id) and ids.size() < 6: ids.append(id)
		if ids.size():
			world.player.weapons.clear()
			for k in ids.size():
				var def: Dictionary = C.WEAPON_BY_ID[ids[k]]
				var inst := Weapons.make_weapon(def, k)
				while inst.level < int(def.maxLevel):
					for key in def.perLevel: inst.bonus[key] = inst.bonus.get(key, 0.0) + def.perLevel[key]
					inst.level += 1
				world.player.weapons.append(inst)
	var jump := 4 if params.has("arena") else (3 if params.has("act3") else (2 if params.has("act2") else 1))
	while world.stage < mini(3, jump):
		world.portal_state = "open"
		world.advance_stage()
	if jump == 4: world.enter_arena()
	if menu_scene: menu_scene.visible = false
	renderer.attach(world)
	shown_stage = world.stage_version
	overlay.world = world
	overlay.clear()
	hud.reset()
	screens.hide_screens()
	hud.visible = true
	mode = "run"
	audio.set_music("run")
	shown_state = ""
	acc = 0.0
	hitstop = 0.0
	_dead_t = -1.0
	input.clear_edges()
	input.lock()
	hud.toast("%s acende a lanterna. Sobreviva até o amanhecer." % character.name, "info")
	if world.nightmare > 0: hud.toast("Pesadelo %d" % world.nightmare, "boss")

## Pula o tempo do ato (eventos anteriores são ignorados).
func skip_to(w: World, t: float) -> void:
	w.time = t
	var evs: Array = w.stage_def.events
	while w.spawner.event_idx < evs.size() and evs[w.spawner.event_idx].at < t: w.spawner.event_idx += 1

func pause() -> void:
	if mode != "run" or world == null or world.state != "playing": return
	mode = "paused"
	input.unlock()
	screens.pause(world)

func resume() -> void:
	if world == null: return
	mode = "run"
	audio.set_music("run")
	screens.hide_screens()
	input.clear_edges()
	input.lock()

func refresh_modal(w: World) -> void:
	if w.state == "merchant": screens.merchant(w)
	else: screens.level_up(w)

func after_modal() -> void:
	if world == null: return
	if world.state == "playing":
		shown_state = ""
		screens.hide_screens()
		input.clear_edges()
		input.lock()
	elif world.state in ["levelup", "shrine", "merchant"]:
		refresh_modal(world)

func end_run() -> void:
	if world == null: return
	var s := world.summary()
	var E: Dictionary = C.B.ESSENCE
	var R: Dictionary = C.B.RUN
	var raw: float = minf(s.gold, E.goldCap) * E.perGold + s.kills / E.killsPer + (s.seconds / 60.0) * E.perMinute
	var overtime: float = minf(R.overtimeEssenceCap, 1.0 + (s.overtimeSec / 60.0) * R.overtimeEssencePerMin)
	var essence := floorf(raw * overtime * (E.winMult if s.won else 1.0) * (1.0 + maxf(0.0, s.acts - 1) * E.perAct) * (1.0 + s.nightmare * C.B.NIGHTMARE.essence))
	# Bonk: essência achada na run (urnas, sinos, lápides) e bônus de desafio
	essence = floorf((essence + float(s.get("essenceBonus", 0.0))) * (Quests.CHALLENGE_ESSENCE if s.get("challenge", "") != "" else 1.0))
	var bonus := 0.0
	var new_ach: Array = []
	for a in C.ACHIEVEMENTS:
		if not (a.id in save.achievements) and C.achievement_check(a.id, s):
			save.achievements.append(a.id)
			new_ach.append(a.id)
			bonus += a.essence
	var unlocked_chars: Array = []
	for c in C.CHARACTERS:
		if not (c.id in save.unlocked) and c.unlock.has("achievement") and c.unlock.achievement in save.achievements:
			save.unlocked.append(c.id)
			unlocked_chars.append(c.id)
	if s.won and s.nightmare >= save.nightmare and save.nightmare < C.B.NIGHTMARE.max: save.nightmare = s.nightmare + 1
	save.essence += essence + bonus
	var new_quests := Quests.apply_run(save, s)
	for id in s.killsByEnemy: save.bestiary[id] = save.bestiary.get(id, 0) + s.killsByEnemy[id]
	save.totals.runs += 1
	save.totals.kills += s.kills
	if s.won: save.totals.wins += 1
	save.best.seconds = maxf(save.best.seconds, s.seconds)
	save.best.kills = maxf(save.best.kills, s.kills)
	save.best.level = maxf(save.best.level, s.level)
	var cause := world.last_hit_by if world.state == "dead" else ""
	var dmg := {}
	for k in s.damageByWeapon: dmg[k] = roundi(s.damageByWeapon[k])
	var entry := { "at": Time.get_unix_time_from_system() * 1000.0, "char": s.character, "seconds": roundi(s.seconds), "level": s.level, "stage": s.stage, "acts": s.acts, "kills": s.kills, "cause": cause, "nightmare": s.nightmare, "dmg": dmg }
	save.runLog.append(entry)
	save.runLog = save.runLog.slice(-30)
	print("[hordefall] run ", JSON.stringify(entry))
	SaveData.write_save(save)
	mode = "menu"
	audio.set_music("menu")
	input.unlock()
	hud.visible = false
	renderer.visible = false
	if menu_scene: menu_scene.enter(renderer.env)
	screens.results({ "summary": s, "essence": essence + bonus, "new_achievements": new_ach, "unlocked_chars": unlocked_chars, "killed_by": cause, "new_quests": new_quests })
	world = null
	overlay.world = null

# ---------------------------------------------------------------- entrada

func _crouch_key() -> bool:
	var raw := input.slide_held()
	if not bool(save.options.get("crouchToggle", false)):
		_crouch_on = false
	elif raw and not _crouch_raw:
		_crouch_on = not _crouch_on
	_crouch_raw = raw
	return _crouch_on if save.options.get("crouchToggle", false) else raw

func build_input() -> Player.InputFrame:
	var ax := input.move_axis()
	var f := renderer.forward()
	# direita = (-fz, fx)
	var rx := -f.y
	var rz := f.x
	frame_input.mx = f.x * ax.y + rx * ax.x
	frame_input.mz = f.y * ax.y + rz * ax.x
	frame_input.jump = input.take("jump")
	frame_input.dash = false
	frame_input.interact = input.take("interact")
	frame_input.ability = input.take("ability")
	frame_input.jump_held = input.jump_held()
	frame_input.dash_held = input.dash_held()
	frame_input.slide_held = _crouch_key()
	renderer.crouch_held = frame_input.slide_held
	frame_input.aim_x = f.x
	frame_input.aim_z = f.y
	return frame_input

func handle_modal_keys(w: World) -> void:
	var n := w.options.size()
	for pk in [["pick1", 0], ["pick2", 1], ["pick3", 2]]:
		if input.take(pk[0]) and pk[1] < n:
			w.choose(pk[1])
			after_modal()
			return
	if n > 0 and input.take("left"):
		screens.focus = (screens.focus + n - 1) % n
		refresh_modal(w)
	if n > 0 and input.take("right"):
		screens.focus = (screens.focus + 1) % n
		refresh_modal(w)
	if input.take("confirm") and n > 0:
		w.choose(screens.focus)
		after_modal()
		return
	if w.state == "levelup" or w.state == "merchant":
		if input.take("reroll"):
			w.reroll()
			refresh_modal(w)
		if input.take("skip"):
			w.skip()
			after_modal()

func _unhandled_input(ev: InputEvent) -> void:
	if ev is InputEventMouseButton and ev.pressed and mode == "run" and world and world.state == "playing": input.lock()

# ---------------------------------------------------------------- quadro

## Medição (?perf): null fora dela.
var perf: Perf = null

func _process(_delta: float) -> void:
	var now := Time.get_ticks_usec()
	var perf_dt := (now - _last_us) / 1e6
	var real_dt := fixed_dt if fixed_dt > 0.0 else minf(0.1, (now - _last_us) / 1e6)
	_last_us = now
	if loading:
		_tip_t += real_dt
		if _tip_t > 4.0:
			_tip_t = 0.0
			_show_tip()
		return
	_update_auto_res(real_dt)
	input.poll_gamepad()
	var mouse := input.consume_mouse()
	if input.take("debug"): debug_on = not debug_on
	if input.take("dev"): dev_on = not dev_on

	# perdeu a captura do mouse (Esc no navegador, alt-tab) durante o jogo → pausa
	var locked := input.locked()
	if _was_locked and not locked and mode == "run" and world and world.state == "playing" and DisplayServer.get_name() != "headless": pause()
	_was_locked = locked

	if world and mode == "run":
		var w := world
		if input.take("toggleAim"):
			set_option("manualAim", not save.options.manualAim)
			hud.toast("Mira manual" if save.options.manualAim else "Mira automática", "info")
		if w.state == "playing":
			var sens := 0.0026 * float(save.options.sensitivity)
			var inv := -1.0 if save.options.invertY else 1.0
			renderer.rotate_cam(mouse.x * sens + input.pad_look_x * real_dt * 2.6 * save.options.sensitivity, inv * (mouse.y * sens + input.pad_look_y * real_dt * 1.8 * save.options.sensitivity))
			if mouse.z != 0: renderer.zoom(mouse.z * 0.08)
			if input.take("pause"): pause()
			if input.take("map"):
				pause()
				screens.map_view(w)
		if w.state == "playing" and mode == "run":
			var dt := real_dt
			if hitstop > 0:
				hitstop -= real_dt
				dt *= 0.08
			if slow_mo > 0:
				slow_mo -= real_dt
				dt *= LEVELUP_SLOWMO
			acc += dt
			var steps := 0
			var ps := Time.get_ticks_usec()
			while acc >= World.TICK and steps < 5:
				w.step(build_input(), World.TICK)
				acc -= World.TICK
				steps += 1
				ticks_this_second += 1
				if w.state != "playing": break
			if acc > World.TICK * 5: acc = 0.0
			if perf: perf.add("simulação", Time.get_ticks_usec() - ps)
		# troca de ato: reconstrói o mapa e a atmosfera
		if w.stage_version != shown_stage:
			shown_stage = w.stage_version
			renderer.attach(w)
			overlay.clear()
		# batimento com vida baixa
		var hp_frac := w.player.hp / w.player.stats.get_stat("maxHp")
		if w.state == "playing" and hp_frac < 0.3 and hp_frac > 0:
			heart_t -= real_dt
			if heart_t <= 0:
				heart_t = 0.55 + hp_frac * 1.2
				audio.play("heartbeat")
		else: heart_t = 0.0
		if w.state != "playing" and shown_state != w.state:
			shown_state = w.state
			acc = 0.0
			input.unlock()
			input.clear_edges()
			if w.state in ["levelup", "shrine", "merchant"]:
				screens.focus = 0
				refresh_modal(w)
			elif w.state == "victory": screens.victory(w)
			elif w.state == "dead": _dead_t = 1.7  # tempo da animação de morte
		if w.state in ["levelup", "shrine", "merchant"]: handle_modal_keys(w)
		if perf and w.state in ["levelup", "shrine", "merchant"]:
			w.choose(0)
			after_modal()
		var ph := Time.get_ticks_usec()
		if mode == "run": hud.update_hud(w, save.options.manualAim, real_dt)
		if perf: perf.add("hud", Time.get_ticks_usec() - ph)
	elif mode == "paused":
		if screens.screen == "pause" or screens.screen == "map":
			if input.take("pause") or input.take("map") or input.take("confirm"): resume()
		else: input.clear_edges()
	else: input.clear_edges()

	if _dead_t >= 0.0:
		_dead_t -= real_dt
		if _dead_t < 0.0: end_run()

	var playing := world != null and mode == "run" and world.state == "playing"
	var alpha := acc / World.TICK if playing else 1.0
	if mode == "menu" or world == null:
		if menu_scene:
			menu_scene.set_hero(screens.sel_char)
			menu_scene.update(real_dt)
	else:
		# morte e vitória: a simulação parou, mas o herói termina a animação
		var ending := world != null and mode == "run" and world.state in ["dead", "victory"]
		var pr := Time.get_ticks_usec()
		renderer.render_frame(alpha, real_dt * (LEVELUP_SLOWMO if slow_mo > 0 else 1.0) if (playing or ending) else 0.0)
		if perf: perf.add("render", Time.get_ticks_usec() - pr)
	overlay.step(real_dt if mode == "run" else 0.0)
	if perf and world and not perf.done:
		renderer.rotate_cam(real_dt * 0.5, 0.0)
		if perf.frame(perf_dt, (Time.get_ticks_usec() - now) / 1000.0, renderer.stats()):
			print(perf.report(world, "Godot " + OS.get_name()))
			hud.debug_lbl.text = perf.text
	if perf and perf.done: hud.debug_lbl.visible = true
	_update_dev()

	fps_acc += real_dt
	fps_frames += 1
	if fps_acc >= 1.0:
		fps = roundi(fps_frames / fps_acc)
		tps = ticks_this_second
		fps_acc = 0.0
		fps_frames = 0
		ticks_this_second = 0
	_fps_label_t -= real_dt
	if save.options.showFps and _fps_label_t <= 0:
		_fps_label_t = 0.5
		hud.fps_lbl.text = "FPS %d" % fps
	if debug_on and world:
		var r := renderer.stats()
		var txt := "FPS %d  ticks/s %d  escala 3D %d%%\ninimigos %d  projéteis %d\ncoletáveis %d  áreas %d  partículas %d\ndraw calls %d  triângulos %dk\n" % [
			fps, tps, roundi(get_viewport().scaling_3d_scale * 100), world.enemies.s.alive_count, world.proj.s.alive_count,
			world.pickups.s.alive_count, world.areas.s.alive_count, r.particles, r.calls, r.tris / 1000]
		for k in world.timings: txt += "%-12s%.3fms\n" % [k, world.timings[k]]
		hud.debug_lbl.text = txt
		hud.debug_lbl.visible = true
	elif perf == null or not perf.done: hud.debug_lbl.visible = false

## Custo da simulação por passo com a horda forçada a `n` inimigos (?bench; tests/bench.gd).
## Com `detail`, devolve { text, ms, parts } (tempo médio por sistema).
static func bench_sim(n: int, detail: bool = false):
	var w := World.new({ "seed": 7, "character": C.CHARACTER_BY_ID.kael })
	w.god_mode = true
	w.spawner.stress_target = n
	var inp := Player.InputFrame.new()
	inp.mx = 0.6
	for i in 600:
		w.step(inp)
		if w.state != "playing": w.choose(0)
	w.profile = detail
	var sums := {}
	var t0 := Time.get_ticks_usec()
	for i in 600:
		inp.mx = sin(i * 0.01)
		inp.mz = cos(i * 0.013)
		w.step(inp)
		if w.state != "playing": w.choose(0)
		if detail:
			for k in w.timings: sums[k] = sums.get(k, 0.0) + w.timings[k]
	var ms := (Time.get_ticks_usec() - t0) / 1000.0 / 600.0
	var text := "[bench] %s%s · inimigos vivos %d · %.2f ms por passo (%.0f%% de um quadro de 16,7 ms)" % [OS.get_name(), " + C++" if HordeCore.available() else " (só GDScript)", w.enemies.s.alive_count, ms, ms / 16.67 * 100.0]
	if not detail: return text
	var parts := ""
	var keys := sums.keys()
	keys.sort_custom(func(a, b): return sums[a] > sums[b])
	for k in keys: parts += "%s %.2f  " % [k, sums[k] / 600.0]
	return { "text": text, "ms": ms, "parts": parts }

# ---------------------------------------------------------------- painel de desenvolvedor (F4 ou ?dev)

func _dev_actions() -> Array:
	return [
		["+1 nível", func(w: World): w.add_xp(w.player.xp_next - w.player.xp + 0.01)],
		["+500 ouro", func(w: World): w.player.gold += 500],
		["Item aleatório", func(w: World):
			var pool := Items.available_items(w)
			if pool.size():
				var it: Dictionary = pool[randi() % pool.size()]
				Items.add_item(w, it.id)
				fx.item_get(it.id)],
		["Item lendário", func(w: World):
			var pool := Items.available_items(w).filter(func(i): return int(i.rarity) == 4)
			if pool.size():
				var it: Dictionary = pool[randi() % pool.size()]
				Items.add_item(w, it.id)
				fx.item_get(it.id)],
		["Spawn 50", func(w: World):
			var waves: Array = w.stage_def.waves
			var mix: Array = waves[mini(waves.size() - 1, int(w.time / 120.0))].mix
			for k in 50:
				w.spawner.ring_pos(w, 14, 26)
				Combat.spawn_enemy_by_id(w, mix[k % mix.size()].id, w.spawner.rx, w.spawner.rz)],
		["Elite", func(w: World):
			w.spawner.ring_pos(w, 14, 20)
			Combat.spawn_enemy_by_id(w, w.stage_def.waves[3].mix[0].id, w.spawner.rx, w.spawner.rz, 1)],
		["Vilão", func(w: World):
			var vs := C.ENEMIES.filter(func(d): return d.behavior == "villain")
			var d: Dictionary = vs[randi() % vs.size()]
			w.spawner.ring_pos(w, 20, 26)
			w.spawner.spawn_villain(w, C.ENEMIES.find(d), w.spawner.rx, w.spawner.rz)],
		["+60 s", func(w: World): skip_to(w, w.time + 60)],
		["Ir ao portal", func(w: World):
			var pt = w.terrain.portal
			if pt != null:
				w.player.x = pt.x + 3; w.player.px = w.player.x
				w.player.z = pt.z; w.player.pz = w.player.z
				w.player.y = w.terrain.height(pt.x + 3, pt.z); w.player.py = w.player.y],
		["Enxame Final", func(w: World): skip_to(w, w.duration() - 3)],
		["God mode", func(w: World): w.god_mode = not w.god_mode],
		["Matar todos", func(w: World):
			var e := w.enemies
			for i in e.s.count:
				if e.s.alive[i]: e.hp[i] = 0.001],
		["Próxima fase", func(w: World):
			if w.has_next_stage():
				w.portal_state = "open"
				w.advance_stage()
			elif not w.arena: w.enter_arena()],
	]

func _build_dev() -> void:
	dev_panel = PanelContainer.new()
	dev_panel.add_theme_stylebox_override("panel", UiKit.box(Color(0, 0, 0, 0.82), UiKit.LINE, 1, 4, 8))
	dev_panel.position = Vector2(12, 150)
	dev_panel.visible = false
	var v := UiKit.vbox(6)
	v.add_child(UiKit.label("DEV (F4) — balanceamento", 14, UiKit.GOLD, UiKit.title_font))
	var g := GridContainer.new()
	g.columns = 2
	for a in _dev_actions():
		var cb: Callable = a[1]
		var b := UiKit.button(a[0], func(): if world: cb.call(world), false, true)
		b.focus_mode = Control.FOCUS_NONE
		g.add_child(b)
	v.add_child(g)
	dev_text = UiKit.label("", 12, Color(0.8, 1, 0.8))
	v.add_child(dev_text)
	dev_panel.add_child(v)

func _update_dev() -> void:
	var w := world if mode != "menu" else null
	dev_panel.visible = dev_on and w != null
	if not dev_panel.visible: return
	var p := w.player
	var t := "ato %d  t %.1fmin  nv %d\n" % [w.stage, w.time / 60.0, p.level]
	t += "DPS (ema 15s) %d  esperado %d\n" % [roundi(w.dps_ema), roundi(Scaling.curve_at(C.B.POWER_INDEX.expectedDps, w.power_minutes()))]
	t += "ÍNDICE DE PODER %.2f  (dps %.2f · ehp %.2f · nv %.2f · itens %.2f)\n" % [w.power_index, w.pi.dps, w.pi.ehp, w.pi.level, w.pi.items]
	t += "adaptativo ×%.2f → ×%.2f\n" % [w.adaptive, w.adaptive_target]
	t += "  vida ×%.2f  dano ×%.2f  spawn ×%.2f  elite %.1f%%\n" % [Scaling.adaptive_for(w, "hp"), Scaling.adaptive_for(w, "dmg"), Scaling.adaptive_for(w, "rate") * w.spawner.director, Scaling.elite_chance(w) * 100]
	t += "TTK comum %.2fs  elite %.1fs  mini %ds  chefe %ds\n" % [w.ttk_ema[0], w.ttk_ema[1], roundi(w.ttk_ema[2]), roundi(w.ttk_ema[3])]
	var items := 0
	for n in w.item_counts: items += n
	t += "vivos %d  parado %.1fs  embalo +%d%%\nitens %d  god %s  pesadelo %d\ndano por arma:\n" % [w.enemies.s.alive_count, w.still_t, roundi(w.momentum_bonus * 100), items, "sim" if w.god_mode else "não", w.nightmare]
	var dmg := []
	for k in w.damage_by: dmg.append([k, w.damage_by[k]])
	dmg.sort_custom(func(a, b): return a[1] > b[1])
	for it in dmg.slice(0, 7): t += "  %-16s%d\n" % [it[0], roundi(it[1])]
	dev_text.text = t
