class_name Hud
extends Control
## HUD da run (src/ui/ui.ts → hud): XP e nível, cronômetro do ato, orbe de vida (com barra
## atrasada, cura e escudo), ouro e abates, armas com recarga, tomos, itens, habilidade com recarga,
## medidores de dash e embalo, clima/avisos, barra do chefe, prompt de interação, minimapa, mira,
## toasts, cartaz de item e o efeito de LEVEL UP.

const RUNES := " ✦ · · · ✦ · · · ✦ · · · ✦ · · · ✦ · · · ✦ · · · ✦ · · · ✦ · · · ✦ · · ·"

var xp_fill: ColorRect
var xp_back: ColorRect
var lvl: Label
var timer: Label
var act: Label
var hp_orb: Control
var hp_text: Label
var kills: Label
var gold: Label
var loadout: HBoxContainer
var passives: HBoxContainer
var items_box: HFlowContainer
var ability: Control
var ability_icon: TextureRect
var ability_txt: Label
var mom_fill: ColorRect
var status: Label
var warn: Label
var boss_box: VBoxContainer
var boss_name: Label
var boss_phase: Label
var boss_fill: ColorRect
var boss_ghost_r: ColorRect
var prompt: Label
var crosshair: Label
var toasts: VBoxContainer
var banners: VBoxContainer
var levelup_lbl: Label
var flash: ColorRect
var minimap: Minimap
var debug_lbl: Label
var fps_lbl: Label

var _ghost := 1.0
var _ghost_hold := 0.0
var _last_hp := -1.0
var _heal_acc := 0.0
var _heal_t := 0.0
var _gold_shown := 0.0
var _last_level := 0
var _boss_ghost := 1.0
var _loadout_sig := ""
var _item_sig := -1
var _ability_sig := ""
var _was_ready := true
var _hp_frac := 1.0
var _shield := 0.0
var _hp_shake := 0.0
var _heal_glow := 0.0
var _cds: Array = []
var _frame := 0
var on_heal: Callable

## Barras e orbe em texels (UiKit.pixel): texturas refeitas só quando o valor muda de texel.
var _xp_frac := 0.0
var _xp_tex := PixelDraw.Cached.new()
var _boss_tex := PixelDraw.Cached.new()
var _mom_tex := PixelDraw.Cached.new()
var _orb_tex := PixelDraw.Cached.new()
var _xp_bar: Control
var _boss_bar: Control
var _mom_bar: Control
## Modo com que as barras foram montadas (trocar a opção no meio da partida não as apaga).
var _pix := true

func _init() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	UiKit.ensure()
	# texels nítidos mesmo com a janela escalada (stretch canvas_items)
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_pix = UiKit.pixel
	# flash de tela (dano / level up)
	flash = ColorRect.new()
	flash.set_anchors_preset(Control.PRESET_FULL_RECT)
	flash.color = Color(1, 0, 0, 0)
	flash.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(flash)

	# topo: barra de XP com nível
	var top := Control.new()
	top.set_anchors_preset(Control.PRESET_TOP_WIDE)
	top.custom_minimum_size = Vector2(0, 26)
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(top)
	xp_back = ColorRect.new()
	xp_back.color = Color(0.04, 0.06, 0.09, 0.85)
	xp_back.set_anchors_preset(Control.PRESET_TOP_WIDE)
	xp_back.offset_bottom = 14
	top.add_child(xp_back)
	xp_fill = ColorRect.new()
	xp_fill.color = Color("#7fd4ff")
	xp_fill.position = Vector2(0, 0)
	xp_fill.size = Vector2(0, 14)
	top.add_child(xp_fill)
	_xp_bar = top
	top.draw.connect(_draw_xp)
	if UiKit.pixel:
		xp_back.visible = false
		xp_fill.visible = false
	var runes := UiKit.label(RUNES + RUNES, 11, Color(0.6, 0.85, 1.0, 0.35), null, HORIZONTAL_ALIGNMENT_CENTER)
	runes.set_anchors_preset(Control.PRESET_TOP_WIDE)
	runes.offset_top = -3
	top.add_child(runes)
	lvl = UiKit.label("1", 18, Color("#e8f7ff"), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER)
	var lvl_bg := PanelContainer.new()
	lvl_bg.add_theme_stylebox_override("panel", UiKit.box(Color("#0a1820"), Color("#7fd4ff"), 1, 14, 4))
	lvl_bg.add_child(lvl)
	lvl_bg.position = Vector2(8, 18)
	lvl_bg.custom_minimum_size = Vector2(40, 32)
	add_child(lvl_bg)

	# cronômetro e ato (centro, em cima)
	var tc := UiKit.vbox(0)
	tc.set_anchors_preset(Control.PRESET_CENTER_TOP)
	tc.position.y = 18
	tc.grow_horizontal = Control.GROW_DIRECTION_BOTH
	tc.alignment = BoxContainer.ALIGNMENT_CENTER
	add_child(tc)
	act = UiKit.label("", 14, Color(0.85, 0.78, 0.7), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER)
	tc.add_child(act)
	timer = UiKit.label("8:00", 40, BONE_COL, UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER)
	tc.add_child(timer)
	status = UiKit.label("", 16, Color("#ff5252"), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER)
	tc.add_child(status)
	warn = UiKit.label("⚠ ALGO SE APROXIMA ⚠", 18, Color("#ffca28"), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER)
	tc.add_child(warn)
	boss_box = UiKit.vbox(2)
	boss_box.custom_minimum_size = Vector2(560, 0)
	tc.add_child(boss_box)
	var bh := UiKit.hbox(8, true)
	boss_name = UiKit.label("", 18, Color("#ffcdd2"), UiKit.title_font)
	boss_phase = UiKit.label("", 14, Color("#ff5252"), UiKit.title_font)
	bh.add_child(boss_name)
	bh.add_child(boss_phase)
	boss_box.add_child(bh)
	var bb := Control.new()
	bb.custom_minimum_size = Vector2(560, 16)
	var bbg := ColorRect.new()
	bbg.color = Color(0.08, 0.02, 0.04, 0.9)
	bbg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bb.add_child(bbg)
	boss_ghost_r = ColorRect.new()
	boss_ghost_r.color = Color("#ffd0b0")
	boss_ghost_r.size = Vector2(560, 16)
	bb.add_child(boss_ghost_r)
	boss_fill = ColorRect.new()
	boss_fill.color = Color("#c4001a")
	boss_fill.size = Vector2(560, 16)
	bb.add_child(boss_fill)
	boss_box.add_child(bb)
	_boss_bar = bb
	bb.draw.connect(_draw_boss)
	if UiKit.pixel:
		bbg.visible = false
		boss_ghost_r.visible = false
		boss_fill.visible = false

	# canto superior esquerdo: armas, tomos, itens
	var tl := UiKit.vbox(6)
	tl.position = Vector2(56, 22)
	add_child(tl)
	loadout = UiKit.hbox(6)
	tl.add_child(loadout)
	passives = UiKit.hbox(5)
	tl.add_child(passives)
	items_box = HFlowContainer.new()
	items_box.custom_minimum_size = Vector2(380, 0)
	tl.add_child(items_box)
	var cnt := UiKit.hbox(16)
	kills = UiKit.label("0", 22, BONE_COL, UiKit.title_font)
	gold = UiKit.label("0", 22, UiKit.GOLD, UiKit.title_font)
	cnt.add_child(UiKit.label("☠", 22, BONE_COL))
	cnt.add_child(kills)
	cnt.add_child(UiKit.label("●", 20, UiKit.GOLD))
	cnt.add_child(gold)
	tl.add_child(cnt)

	# orbe de vida (canto inferior esquerdo)
	hp_orb = Control.new()
	hp_orb.custom_minimum_size = Vector2(150, 150)
	hp_orb.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	hp_orb.position = Vector2(14, -162)
	hp_orb.draw.connect(_draw_orb)
	add_child(hp_orb)
	hp_text = UiKit.label("100 / 100", 18, Color.WHITE, UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER)
	hp_text.position = Vector2(0, 62)
	hp_text.size = Vector2(150, 26)
	hp_orb.add_child(hp_text)

	# habilidade e medidores (centro, embaixo)
	var bc := UiKit.vbox(4)
	bc.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	bc.grow_horizontal = Control.GROW_DIRECTION_BOTH
	bc.grow_vertical = Control.GROW_DIRECTION_BEGIN
	bc.position.y = -20
	bc.alignment = BoxContainer.ALIGNMENT_CENTER
	add_child(bc)
	prompt = UiKit.label("", 17, Color("#fff3c4"), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER)
	var pp := PanelContainer.new()
	pp.add_theme_stylebox_override("panel", UiKit.box(Color(0.06, 0.03, 0.05, 0.9), UiKit.GOLD_LINE, 1, 4, 8))
	pp.add_child(prompt)
	pp.name = "PromptBox"
	bc.add_child(pp)
	var arow := UiKit.hbox(10, true)
	bc.add_child(arow)
	ability = Control.new()
	ability.custom_minimum_size = Vector2(64, 64)
	ability_icon = UiKit.icon("a", "void_rune", 64)
	ability.add_child(ability_icon)
	ability.draw.connect(_draw_ability)
	ability_txt = UiKit.label("", 26, Color.WHITE, UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER)
	ability_txt.size = Vector2(64, 64)
	ability_txt.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	ability.add_child(ability_txt)
	var key := UiKit.label("F", 13, BONE_COL, UiKit.title_font)
	key.position = Vector2(50, 46)
	ability.add_child(key)
	arow.add_child(ability)
	var meters := UiKit.vbox(6)
	mom_fill = _meter(meters, "EMBALO", Color("#ff9100"))
	_mom_bar = mom_fill.get_parent()
	_mom_bar.draw.connect(_draw_mom)
	if UiKit.pixel:
		_mom_bar.self_modulate.a = 0.0
		mom_fill.visible = false
	arow.add_child(meters)

	# minimapa (canto superior direito)
	minimap = Minimap.new()
	minimap.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	minimap.position = Vector2(-186, 16)
	add_child(minimap)

	crosshair = UiKit.label("✛", 26, Color(1, 1, 1, 0.8), null, HORIZONTAL_ALIGNMENT_CENTER)
	crosshair.set_anchors_preset(Control.PRESET_CENTER)
	crosshair.position -= Vector2(13, 16)
	add_child(crosshair)

	toasts = UiKit.vbox(4)
	toasts.set_anchors_preset(Control.PRESET_CENTER_TOP)
	toasts.position.y = 190
	toasts.grow_horizontal = Control.GROW_DIRECTION_BOTH
	toasts.alignment = BoxContainer.ALIGNMENT_CENTER
	toasts.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(toasts)

	banners = UiKit.vbox(6)
	banners.set_anchors_preset(Control.PRESET_CENTER_RIGHT)
	banners.position.x = -360
	add_child(banners)

	levelup_lbl = UiKit.label("LEVEL UP!", 84, Color("#fff3c4"), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER)
	levelup_lbl.add_theme_color_override("font_shadow_color", Color("#ff6d00"))
	levelup_lbl.add_theme_constant_override("shadow_outline_size", 18)
	levelup_lbl.set_anchors_preset(Control.PRESET_CENTER)
	levelup_lbl.grow_horizontal = Control.GROW_DIRECTION_BOTH
	levelup_lbl.grow_vertical = Control.GROW_DIRECTION_BOTH
	levelup_lbl.modulate.a = 0
	add_child(levelup_lbl)

	debug_lbl = UiKit.label("", 13, Color(0.8, 1, 0.8), null)
	debug_lbl.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	debug_lbl.position = Vector2(-330, -260)
	debug_lbl.add_theme_font_override("font", ThemeDB.fallback_font)
	add_child(debug_lbl)
	fps_lbl = UiKit.label("", 14, Color(0.7, 1, 0.7))
	fps_lbl.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	fps_lbl.position = Vector2(-90, -26)
	add_child(fps_lbl)

const BONE_COL := Color("#ece2cc")

func _meter(parent: Control, name: String, col: Color) -> ColorRect:
	var h := UiKit.hbox(6)
	var l := UiKit.label(name, 11, BONE_COL, UiKit.title_font)
	l.custom_minimum_size.x = 58
	h.add_child(l)
	var back := ColorRect.new()
	back.color = Color(0.05, 0.04, 0.06, 0.85)
	back.custom_minimum_size = Vector2(120, 9 if UiKit.pixel else 8)
	var fill := ColorRect.new()
	fill.color = col
	fill.size = Vector2(0, 8)
	back.add_child(fill)
	h.add_child(back)
	parent.add_child(h)
	return fill

func reset() -> void:
	_loadout_sig = ""
	_item_sig = -1
	_ability_sig = ""
	_last_level = 0
	_last_hp = -1
	_ghost = 1.0
	for c in toasts.get_children(): c.queue_free()
	for c in banners.get_children(): c.queue_free()

# ---------------------------------------------------------------- eventos

func player_hit() -> void:
	_hp_shake = 0.28
	_ghost_hold = 0.45
	flash.color = Color(1, 0.05, 0.1, 0.28)

func level_up_fx() -> void:
	levelup_lbl.modulate.a = 1.0
	levelup_lbl.scale = Vector2(0.6, 0.6)
	levelup_lbl.pivot_offset = levelup_lbl.size * 0.5
	var tw := create_tween()
	tw.tween_property(levelup_lbl, "scale", Vector2.ONE, 0.25).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_interval(0.3)
	tw.tween_property(levelup_lbl, "modulate:a", 0.0, 0.25)
	flash.color = Color(1.0, 0.85, 0.4, 0.25)

func item_banner(id: String) -> void:
	var d: Dictionary = C.ITEM_BY_ID.get(id, {})
	if d.is_empty(): return
	var rc: Color = UiKit.RARITY_COLORS[int(d.rarity)]
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", UiKit.box(Color(0.06, 0.03, 0.05, 0.95), rc, 1, 4, 8))
	var h := UiKit.hbox(10)
	h.add_child(UiKit.icon("i", id, 46))
	var v := UiKit.vbox(0)
	v.add_child(UiKit.label("%s · item" % C.B.RARITY.names[int(d.rarity)], 12, rc, UiKit.title_font))
	v.add_child(UiKit.label(d.name, 17, BONE_COL, UiKit.title_font))
	var desc := UiKit.text(d.desc, 13)
	desc.custom_minimum_size.x = 250
	v.add_child(desc)
	h.add_child(v)
	p.add_child(h)
	banners.add_child(p)
	while banners.get_child_count() > 3:
		var old := banners.get_child(0)
		banners.remove_child(old)
		old.queue_free()
	var tw := p.create_tween()
	tw.tween_interval(2.2)
	tw.tween_property(p, "modulate:a", 0.0, 0.4)
	tw.tween_callback(p.queue_free)

const TOAST_COLORS := { "info": Color("#ece2cc"), "warn": Color("#ffca28"), "good": Color("#69f0ae"), "boss": Color("#ff5252") }

func toast(text: String, kind: String = "info") -> void:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", UiKit.box(Color(0.05, 0.03, 0.05, 0.85), TOAST_COLORS.get(kind, Color.WHITE) * Color(1, 1, 1, 0.6), 1, 4, 6))
	var l := UiKit.label(text, 19 if kind == "boss" else 16, TOAST_COLORS.get(kind, Color.WHITE), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER)
	p.add_child(l)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	toasts.add_child(p)
	while toasts.get_child_count() > 4:
		var old := toasts.get_child(0)
		toasts.remove_child(old)
		old.queue_free()
	var tw := p.create_tween()
	tw.tween_interval(2.6)
	tw.tween_property(p, "modulate:a", 0.0, 0.5)
	tw.tween_callback(p.queue_free)

# ---------------------------------------------------------------- quadro

func update_hud(w: World, manual_aim: bool, dt: float) -> void:
	var p := w.player
	var max_hp := p.stats.get_stat("maxHp")
	var hp_frac := maxf(0.0, p.hp / max_hp)
	_frame += 1
	# XP + nível
	var xp_frac := minf(1.0, p.xp / p.xp_next)
	xp_fill.size.x = get_viewport_rect().size.x * xp_frac
	_xp_frac = xp_frac
	_xp_bar.queue_redraw()
	if p.level != _last_level:
		_last_level = p.level
		lvl.text = str(p.level)
	# cronômetro: regressivo; no Enxame Final, o tempo extra em vermelho
	var rem := w.remaining()
	timer.text = UiKit.fmt_time(ceil(rem)) if rem >= 0 else "+" + UiKit.fmt_time(-rem)
	timer.add_theme_color_override("font_color", Color("#ff1744") if rem < 0 else (Color("#ffca28") if rem <= 30 else BONE_COL))
	act.text = "Arena do Ceifador Coroado" if w.arena else ("ENXAME FINAL" if w.endless else w.stage_def.name)

	# vida: barra atrasada, cura, escudo
	if _last_hp >= 0 and p.hp > _last_hp + 0.01:
		_heal_acc += p.hp - _last_hp
		_heal_t = 0.35
	_last_hp = p.hp
	if _heal_t > 0:
		_heal_t -= dt
		if _heal_t <= 0 and _heal_acc >= 1:
			_heal_glow = 0.45
			if on_heal.is_valid(): on_heal.call(_heal_acc)
			_heal_acc = 0
	if hp_frac >= _ghost: _ghost = hp_frac
	elif _ghost_hold > 0: _ghost_hold -= dt
	else: _ghost = maxf(hp_frac, _ghost - 0.9 * dt)
	_hp_frac = hp_frac
	_shield = 1.0 if w.wall_t > 0 else (minf(1.0, p.iframes / 2.0) if p.iframes > 0.4 else 0.0)
	_hp_shake = maxf(0.0, _hp_shake - dt)
	_heal_glow = maxf(0.0, _heal_glow - dt)
	hp_text.text = "%d / %d" % [ceili(maxf(0.0, p.hp)), roundi(max_hp)]
	hp_orb.position.x = 14 + (sin(_hp_shake * 80.0) * 5.0 if _hp_shake > 0 else 0.0)
	hp_orb.queue_redraw()
	flash.color.a = maxf(0.0, flash.color.a - dt * 1.2)
	if hp_frac < 0.3 and flash.color.a < 0.08: flash.color = Color(0.6, 0, 0.05, 0.08 + sin(Time.get_ticks_msec() * 0.006) * 0.05)

	kills.text = str(p.kills)
	var g := floorf(p.gold)
	if g > _gold_shown + 0.5:
		_gold_shown += maxf(1.0, (g - _gold_shown) * minf(1.0, 9.0 * dt))
		_gold_shown = minf(_gold_shown, g)
	else: _gold_shown = g
	gold.text = str(int(_gold_shown))

	mom_fill.size.x = 120.0 * minf(1.0, w.momentum_bonus / 0.55)
	_mom_bar.queue_redraw()
	crosshair.visible = manual_aim

	if _ability_sig != p.char.id:
		_ability_sig = p.char.id
		ability_icon.texture = UiKit.icon_tex("a", p.char.ability.id)
		ability.tooltip_text = "%s: %s" % [p.char.ability.name, p.char.ability.desc]
	var ready: bool = w.ability_cd <= 0
	ability.set_meta("cd", maxf(0.0, w.ability_cd) / maxf(0.01, w.ability_cd_max))
	ability_txt.text = "" if ready else str(ceili(w.ability_cd))
	if ready and not _was_ready:
		var tw := ability.create_tween()
		ability.pivot_offset = Vector2(32, 32)
		tw.tween_property(ability, "scale", Vector2(1.2, 1.2), 0.12)
		tw.tween_property(ability, "scale", Vector2.ONE, 0.2)
	_was_ready = ready
	ability.queue_redraw()

	var st := ""
	if w.blood_moon > 0: st = "%s %ds" % ["ECLIPSE DE SANGUE" if w.stage > 1 else "LUA DE SANGUE", ceili(w.blood_moon)]
	elif w.fog_t > 0: st = "NÉVOA %ds" % ceili(w.fog_t)
	elif w.still_t >= 3: st = "A TERRA PUXA QUEM FICA PARADO"
	elif w.bell_active: st = "SINO DO DESAFIO: %d ELITES" % w.bell_left
	# powerups ativos (modo Megabonk)
	if not w.power.is_empty():
		var pw := []
		for k in w.power: pw.append("%s %ds" % [String(Bonk.POWER_NAMES[k]).to_upper(), ceili(w.power[k])])
		st = (st + "\n" if st != "" else "") + "  ·  ".join(pw)
	if w.megabonk and (w.difficulty > 0 or w.challenge != ""):
		var extra := ""
		if w.difficulty > 0: extra = "Dificuldade +%d%%" % roundi(w.difficulty * 100.0)
		if w.challenge != "": extra += ("  ·  " if extra != "" else "") + "Desafio: " + Quests.challenge(w.challenge).name
		st = (st + "\n" if st != "" else "") + extra
	status.visible = st != ""
	status.text = st
	warn.visible = w.boss_warning > 0

	# chefe por perto
	var boss = null
	for b in w.bosses:
		if w.enemies.s.alive[b.idx] and Js.hypot(w.enemies.x[b.idx] - p.x, w.enemies.z[b.idx] - p.z) < 70:
			boss = b
			break
	boss_box.visible = boss != null
	if boss != null:
		var e := w.enemies
		var frac := maxf(0.0, e.hp[boss.idx] / e.maxHp[boss.idx])
		boss_name.text = C.ENEMIES[e.type[boss.idx]].name
		boss_phase.text = ["", "FASE II", "FASE III"][mini(2, boss.phase)]
		boss_fill.size.x = 560.0 * frac
		_boss_ghost = frac if frac > _boss_ghost else maxf(frac, _boss_ghost - 0.25 * dt)
		boss_ghost_r.size.x = 560.0 * _boss_ghost
		_boss_bar.queue_redraw()
	else: _boss_ghost = 1.0

	prompt.text = _prompt(w)
	(prompt.get_parent() as Control).visible = prompt.text != ""

	var sig := ""
	for x in p.weapons: sig += x.def.id + str(x.level) + ","
	sig += "|"
	for x in p.passives: sig += x.id + str(x.level) + ","
	if sig != _loadout_sig:
		_loadout_sig = sig
		for c in loadout.get_children(): c.queue_free()
		_cds.clear()
		for x in p.weapons:
			var slot := Control.new()
			slot.custom_minimum_size = Vector2(46, 56)
			var evo: bool = x.def.get("evolved", false)
			slot.add_child(UiKit.icon("wevo" if evo else "w", x.def.id, 46))
			var lv := UiKit.label("★" if evo else "•".repeat(x.level), 12, UiKit.GOLD if evo else Color("#7fd4ff"), null, HORIZONTAL_ALIGNMENT_CENTER)
			lv.position = Vector2(0, 42)
			lv.size = Vector2(46, 14)
			slot.add_child(lv)
			slot.tooltip_text = x.def.name
			slot.draw.connect(_draw_cd.bind(slot))
			loadout.add_child(slot)
			_cds.append(slot)
		for c in passives.get_children(): c.queue_free()
		for x in p.passives:
			var s2 := Control.new()
			s2.custom_minimum_size = Vector2(32, 32)
			s2.add_child(UiKit.icon("p", x.id, 32))
			var l := UiKit.label(str(x.level), 12, Color.WHITE, UiKit.title_font)
			l.position = Vector2(22, 18)
			s2.add_child(l)
			s2.tooltip_text = C.PASSIVE_BY_ID[x.id].name
			passives.add_child(s2)
	if _frame % 2 == 0:
		for i in mini(_cds.size(), p.weapons.size()):
			var x = p.weapons[i]
			var cd := 0.0
			if x.st.cooldown > 0 and x.def.kind != "orbit" and x.def.kind != "aura":
				cd = clampf((0.0 if (x.def.kind == "laser" and x.active > 0) else x.timer) / x.st.cooldown, 0.0, 1.0)
			_cds[i].set_meta("cd", cd)
			_cds[i].queue_redraw()
	if w.item_version != _item_sig:
		_item_sig = w.item_version
		for c in items_box.get_children(): c.queue_free()
		for d in C.ITEMS:
			var n: int = w.item_counts[C.ITEM_INDEX[d.id]]
			if n <= 0: continue
			var s3 := Control.new()
			s3.custom_minimum_size = Vector2(28, 28)
			s3.add_child(UiKit.icon("i", d.id, 28))
			if n > 1:
				var l := UiKit.label(str(n), 11, Color.WHITE, UiKit.title_font)
				l.position = Vector2(18, 14)
				s3.add_child(l)
			s3.tooltip_text = "%s: %s" % [d.name, d.desc]
			items_box.add_child(s3)
	if _frame % 3 == 0:
		minimap.world = w
		minimap.queue_redraw()

func _prompt(w: World) -> String:
	var p := w.player
	if w.near_chest >= 0:
		var c: Dictionary = w.terrain.chests[w.near_chest]
		var name: String = World.CHEST_NAMES[c.kind]
		if c.kind == "blood": return "[E] %s — pague %d de vida" % [name, int(w.blood_cost())]
		var cost := w.cost_of(c)
		return ("[E] Abrir %s (grátis)" % name) if cost == 0 else ("[E] Abrir %s — %d de ouro%s" % [name, int(cost), " (sem ouro)" if p.gold < cost else ""])
	if w.near_site >= 0:
		var s: Dictionary = w.terrain.sites[w.near_site]
		if s.kind == "campfire": return "Fogueira: recuperando vida… (%d%%)" % roundi(s.charge / 0.6 * 100.0)
		if s.kind == "merchant" and s.has("tier"): return "[E] Mercador Encapuzado (%s) — vende uma coisa só; escolha bem" % C.B.RARITY.names[int(s.tier)]
		if s.kind == "merchant": return "[E] Mercador Encapuzado — trocar ouro por itens"
		if s.kind == "angel": return "[E] Anjo de Pedra — escolha um item, de graça"
		if s.kind == "cauldron": return "[E] Caldeirão da Bruxa — copie um item seu por ouro (%d usos)" % int(s.get("uses", 3))
		if s.kind == "bell": return "[E] Sino do Desafio — chama uma onda de elites; vença e ganhe um relicário dourado"
		if s.kind == "magnet": return "[E] Santuário do Ímã — puxa todo o XP e o ouro do mapa"
		if s.kind == "tomb": return "[E] Lápide Maldita — desperta um vilão (+10% de dificuldade, +✦20 ao vencer)"
		return "[E] Altar de Sangue — sacrifique %d de vida por uma bênção" % roundi(p.stats.get_stat("maxHp") * 0.25)
	if w.near_portal:
		if w.portal_state == "open": return "[E] Atravessar o portal — %s" % ("próxima fase" if w.has_next_stage() else "fim")
		return "[E] Portal — descer à arena do chefe final" if w.stage_def.finalArena else "[E] Portal — invocar o chefe da fase"
	if w.boss_warded:
		var left := 0
		var near = null
		for a in w.altars:
			if a.done: continue
			left += 1
			if Js.hypot(a.x - p.x, a.z - p.z) < 3.5: near = a
		return ("Tomando o altar… %d%%" % roundi(near.charge / 3.0 * 100.0)) if near != null else "O chefe está protegido: tome os altares (%d restantes)" % left
	if w.active_shrine >= 0:
		var s: Dictionary = w.terrain.shrines[w.active_shrine]
		var nm: String = { "power": "Santuário do Poder", "greed": "Santuário da Ganância", "curse": "Santuário Maldito", "golden": "Santuário Dourado" }[s.kind]
		return "%s… %d%%" % [nm, roundi(w.shrine_progress(w.active_shrine) * 100.0)]
	return ""

func _draw_xp() -> void:
	if not _pix: return
	var wpx := get_viewport_rect().size.x
	var w := int(wpx / UiKit.PX) + 1
	var ft := PixelDraw.bar_texels(wpx, _xp_frac)
	var t := _xp_tex.get_tex("%d|%d" % [w, ft], func(): return PixelDraw.bar_image(w, 5, ft, 0, Color("#7fd4ff"), Color(0, 0, 0, 0), Color(0.04, 0.06, 0.09, 0.9)))
	_xp_bar.draw_texture_rect(t, Rect2(0, 0, w * UiKit.PX, 5 * UiKit.PX), false)

func _draw_boss() -> void:
	if not _pix: return
	var w := int(560 / UiKit.PX)
	var ft := PixelDraw.bar_texels(560, boss_fill.size.x / 560.0)
	var gt := PixelDraw.bar_texels(560, _boss_ghost)
	var t := _boss_tex.get_tex("%d|%d" % [ft, gt], func(): return PixelDraw.bar_image(w, 6, ft, gt, Color("#c4001a"), Color("#ffd0b0"), Color(0.08, 0.02, 0.04, 0.9)))
	_boss_bar.draw_texture_rect(t, Rect2(0, 0, w * UiKit.PX, 6 * UiKit.PX), false)

func _draw_mom() -> void:
	if not _pix: return
	var w := int(120 / UiKit.PX)
	var ft := PixelDraw.bar_texels(120, mom_fill.size.x / 120.0)
	var t := _mom_tex.get_tex("%d" % ft, func(): return PixelDraw.bar_image(w, 3, ft, 0, Color("#ff9100"), Color(0, 0, 0, 0), Color(0.05, 0.04, 0.06, 0.85)))
	_mom_bar.draw_texture_rect(t, Rect2(0, 0, w * UiKit.PX, 3 * UiKit.PX), false)

func _draw_orb() -> void:
	var c := Vector2(75, 75)
	var r := 70.0
	if UiKit.pixel:
		# orbe em texels: o líquido sobe de texel em texel
		var rt := int(58.0 / UiKit.PX)
		var ft := int(round(2.0 * rt * clampf(_hp_frac, 0.0, 1.0)))
		var gt := int(round(2.0 * rt * clampf(_ghost, 0.0, 1.0)))
		var col := Color("#c4001a").lerp(Color("#4cff8f"), _heal_glow)
		var sh := snappedf(_shield, 0.25)
		var t := _orb_tex.get_tex("%d|%d|%s|%.2f" % [ft, gt, col.to_html(), sh], func(): return PixelDraw.orb_image(rt, ft, gt, col, Color("#ffd0b0"), Color("#8a6a3a"), sh))
		var side := t.get_size() * UiKit.PX
		hp_orb.draw_texture_rect(t, Rect2(c - side * 0.5, side), false)
		return
	# moldura de ossos/espinhos (como o orbe da versão web)
	for k in 12:
		var a := TAU * k / 12.0 - PI / 2.0
		var d := Vector2(cos(a), sin(a))
		var side := Vector2(-d.y, d.x)
		var tip := 13.0 if k % 3 == 0 else 8.0
		hp_orb.draw_colored_polygon(PackedVector2Array([c + d * (r + 2) + side * 6.0, c + d * (r + 2 + tip), c + d * (r + 2) - side * 6.0]), Color("#d8c9a8"))
	hp_orb.draw_circle(c, r + 5, Color(0.05, 0.02, 0.04, 0.95))
	hp_orb.draw_arc(c, r + 4, 0, TAU, 64, Color("#8a6a3a"), 4.0, true)
	hp_orb.draw_arc(c, r + 1.5, 0, TAU, 64, UiKit.GOLD_LINE, 1.5, true)
	# líquido: preenchido de baixo para cima (fantasma atrasado por trás)
	_fill_circle(c, r, _ghost, Color("#ffd0b0"))
	_fill_circle(c, r, _hp_frac, Color("#c4001a").lerp(Color("#4cff8f"), _heal_glow))
	if _shield > 0: hp_orb.draw_arc(c, r - 2, 0, TAU, 48, Color("#ffd54f", 0.4 + _shield * 0.5), 5.0, true)
	hp_orb.draw_circle(c + Vector2(-22, -30), 14, Color(1, 1, 1, 0.12))
	# gema de sangue embaixo
	hp_orb.draw_colored_polygon(PackedVector2Array([c + Vector2(0, r - 4), c + Vector2(9, r + 6), c + Vector2(0, r + 16), c + Vector2(-9, r + 6)]), Color("#e8203a"))
	hp_orb.draw_polyline(PackedVector2Array([c + Vector2(0, r - 4), c + Vector2(9, r + 6), c + Vector2(0, r + 16), c + Vector2(-9, r + 6), c + Vector2(0, r - 4)]), UiKit.GOLD_LINE, 1.5, true)

func _fill_circle(c: Vector2, r: float, frac: float, col: Color) -> void:
	if frac <= 0.0: return
	var top := c.y + r - 2.0 * r * clampf(frac, 0.0, 1.0)
	# círculo inteiro recortado na altura `top`
	var full := PackedVector2Array()
	for i in 64:
		var a := TAU * i / 64.0
		var p := c + Vector2(cos(a), sin(a)) * r
		if p.y >= top: full.append(p)
		else:
			# projeta na linha do topo
			var dx := sqrt(maxf(0.0, r * r - (top - c.y) * (top - c.y)))
			full.append(Vector2(clampf(p.x, c.x - dx, c.x + dx), top))
	hp_orb.draw_colored_polygon(full, col)

func _draw_ability() -> void:
	var cd: float = ability.get_meta("cd", 0.0)
	if cd > 0.0:
		var c := Vector2(32, 32)
		var pts := PackedVector2Array([c])
		var steps := 32
		for i in steps + 1:
			var a := -PI / 2 + TAU * cd * float(i) / steps
			pts.append(c + Vector2(cos(a), sin(a)) * 40.0)
		if pts.size() >= 3: ability.draw_colored_polygon(pts, Color(0, 0, 0, 0.6))
	else:
		ability.draw_rect(Rect2(-2, -2, 68, 68), Color("#ff1744", 0.5 + sin(Time.get_ticks_msec() * 0.008) * 0.3), false, 2.0)

func _draw_cd(slot: Control) -> void:
	var cd: float = slot.get_meta("cd", 0.0)
	if cd > 0.02: slot.draw_rect(Rect2(0, 46 * (1.0 - cd), 46, 46 * cd), Color(0, 0, 0, 0.55))
