class_name Screens
extends Control
## Telas (src/ui/ui.ts): título, escolha de herói (e galeria), progressão (santuário, conquistas,
## bestiário), créditos, sair, configurações em abas, pausa, mapa com névoa, subida de nível,
## santuário, mercador, vitória e resultado da run.

var h: Dictionary  ## callbacks: play, buy_shop, buy_char, set_option, resume, open_map, quit_run, choose, reroll, banish, skip, continue_endless, set_nightmare, end_victory, hover, click, rebind, reset_keys, nav
var screen := ""
var sel_char := "kael"
var focus := 0
var progress_tab := "shop"
var bestiary_cat := "all"
var options_back := "menu"
var portraits: Portraits
var _content: Control
var _dim: ColorRect

func _init() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	UiKit.ensure()
	theme = UiKit.theme
	# texels dos painéis nítidos com a janela escalada
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_dim = ColorRect.new()
	_dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	_dim.color = Color(0.02, 0.0, 0.02, 0.72)
	_dim.visible = false
	add_child(_dim)

func _show(name: String, node: Control, light: bool = false) -> void:
	hide_screens()
	screen = name
	_dim.visible = light or name != "menu"
	_dim.color = Color(0.02, 0.0, 0.02, 0.55 if light else 0.72)
	_content = node
	add_child(node)
	mouse_filter = Control.MOUSE_FILTER_STOP
	_hook_hover(node)
	var b := node.find_children("*", "Button", true, false)
	if b.size() > 0: (b[0] as Button).call_deferred("grab_focus")

func hide_screens() -> void:
	screen = ""
	if _content:
		_content.queue_free()
		_content = null
	_dim.visible = false
	mouse_filter = Control.MOUSE_FILTER_IGNORE

func _hook_hover(n: Node) -> void:
	for b in n.find_children("*", "BaseButton", true, false):
		(b as BaseButton).mouse_entered.connect(func(): if h.has("hover"): h.hover.call())
		(b as BaseButton).pressed.connect(func(): if h.has("click"): h.click.call())

func _nav(v: String) -> Callable:
	return func(): h.nav.call(v)

# ---------------------------------------------------------------- menus

func menu(save: Dictionary) -> void:
	var tip: Dictionary = C.TIPS[randi() % C.TIPS.size()]
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	var left := UiKit.vbox(10)
	left.position = Vector2(70, 90)
	root.add_child(left)
	var logo := UiKit.label("HORDEFALL", 64, Color("#d4001a"), UiKit.logo_font)
	logo.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.9))
	logo.add_theme_constant_override("shadow_offset_y", 5)
	left.add_child(logo)
	var tag := UiKit.text("A lua foi engolida. Os mortos acordaram. Sobreviva até o amanhecer.", 20, Color(0.85, 0.78, 0.7))
	tag.custom_minimum_size.x = 460
	left.add_child(tag)
	var nav := UiKit.vbox(8)
	nav.custom_minimum_size.x = 300
	for it in [["Jogar", "chars", true], ["Personagens", "gallery", false], ["Progressão", "progress", false], ["Configurações", "options", false], ["Créditos", "credits", false], ["Sair", "quitgame", false]]:
		nav.add_child(UiKit.button(it[0], _nav(it[1]), it[2]))
	left.add_child(nav)
	left.add_child(UiKit.label("✦ %d de essência" % int(save.essence), 20, UiKit.ESSENCE, UiKit.title_font))
	left.add_child(UiKit.text("Recorde: %s · %d abates · nível %d" % [UiKit.fmt_time(save.best.seconds), int(save.best.kills), int(save.best.level)], 15))
	var tipbox := PanelContainer.new()
	tipbox.add_theme_stylebox_override("panel", UiKit.box(Color(0.05, 0.03, 0.05, 0.8), UiKit.LINE, 1, 4, 12))
	var tl := UiKit.text("%s  %s" % ["DICA" if tip.kind == "dica" else "FRAGMENTO", tip.text], 15)
	tl.custom_minimum_size.x = 380
	tipbox.add_child(tl)
	tipbox.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	tipbox.position = Vector2(-440, -140)
	root.add_child(tipbox)
	_show("menu", root)

func farewell() -> void:
	var p := UiKit.panel(520)
	var v := UiKit.vbox(12)
	v.add_child(UiKit.label("A NOITE ESPERA", 40, Color("#d4001a"), UiKit.logo_font, HORIZONTAL_ALIGNMENT_CENTER))
	v.add_child(UiKit.text("Os mortos não têm pressa. Volte quando quiser.", 18))
	var row := UiKit.hbox(10, true)
	row.add_child(UiKit.button("Fechar o jogo", func(): h.close_game.call()))
	row.add_child(UiKit.button("Voltar", _nav("menu"), true))
	v.add_child(row)
	p.add_child(v)
	_show("farewell", UiKit.center(p))

func credits() -> void:
	var p := UiKit.panel(720)
	var v := UiKit.vbox(10)
	v.add_child(UiKit.title("Créditos"))
	v.add_child(UiKit.text("Jogo por Eros Karsburg. Assets de artistas que liberam seu trabalho para todos:", 16))
	var g := GridContainer.new()
	g.columns = 3
	g.add_theme_constant_override("h_separation", 18)
	for r in [["Heróis, esqueletos, masmorra e cemitério", "Kay Lousberg (KayKit)", "CC0"], ["Monstros e criaturas", "Quaternius", "CC0 · Bruxa: CC BY 3.0"],
			["Texturas de terreno", "Poly Haven", "CC0"], ["Ícones", "Lorc, Delapouite, sbed e Heavenly Dog (game-icons.net)", "CC BY 3.0"],
			["Fontes", "Nosifer, Cinzel, Crimson Pro (Google Fonts)", "OFL"], ["Motor", "Godot Engine", "MIT"]]:
		for c in r:
			var l := UiKit.text(c, 15)
			l.custom_minimum_size.x = 200
			g.add_child(l)
	v.add_child(g)
	v.add_child(UiKit.button("Voltar", _nav("menu"), false, true))
	p.add_child(v)
	_show("credits", UiKit.center(p))

func _nightmare_row(save: Dictionary) -> Control:
	var row := UiKit.hbox(6, true)
	row.add_child(UiKit.label("Dificuldade", 14, UiKit.GOLD, UiKit.title_font))
	var N: Dictionary = C.B.NIGHTMARE
	for n in int(N.max) + 1:
		var b := UiKit.button("Normal" if n == 0 else "☠".repeat(n), (func(k): return func(): h.set_nightmare.call(k)).call(n), n == int(save.nightmareSel), true)
		b.disabled = n > int(save.nightmare)
		b.tooltip_text = "Normal" if n == 0 else "Pesadelo %d: inimigos +%d%% vida, +%d%% dano · essência +%d%%" % [n, roundi(n * N.hp * 100), roundi(n * N.dmg * 100), roundi(n * N.essence * 100)]
		row.add_child(b)
	if int(save.nightmare) < int(N.max):
		var hint := UiKit.text("Vença o Ato I para liberar o próximo Pesadelo.", 13)
		hint.custom_minimum_size.x = 320
		row.add_child(hint)
	return row

func _challenge_row(save: Dictionary) -> Control:
	var row := UiKit.hbox(6, true)
	row.add_child(UiKit.label("Desafio", 14, UiKit.GOLD, UiKit.title_font))
	for c in Quests.CHALLENGES:
		var b := UiKit.button(c.name, (func(k): return func(): h.set_challenge.call(k)).call(c.id), String(save.get("challengeSel", "")) == c.id, true)
		b.tooltip_text = c.desc
		row.add_child(b)
	return row

func chars(save: Dictionary, gallery: bool = false) -> void:
	if not C.CHARACTER_BY_ID.has(sel_char): sel_char = "kael"
	var p := UiKit.panel(1100)
	var v := UiKit.vbox(10)
	v.add_child(UiKit.title("Personagens" if gallery else "Escolha seu herói"))
	v.add_child(UiKit.label("✦ %d" % int(save.essence), 18, UiKit.ESSENCE, UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER))
	var tabs := UiKit.hbox(6, true)
	# as abas encolhem para caber na tela conforme entram heróis
	var tab_w := minf(112.0, floorf(1130.0 / C.CHARACTERS.size()))
	for c in C.CHARACTERS:
		var unlocked: bool = c.id in save.unlocked
		var b := Button.new()
		b.custom_minimum_size = Vector2(tab_w, 112)
		b.toggle_mode = true
		b.button_pressed = c.id == sel_char
		var bv := UiKit.vbox(2)
		bv.mouse_filter = Control.MOUSE_FILTER_IGNORE
		bv.set_anchors_preset(Control.PRESET_FULL_RECT)
		var img := TextureRect.new()
		img.custom_minimum_size = Vector2(84, 84)
		img.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		img.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		img.mouse_filter = Control.MOUSE_FILTER_IGNORE
		if portraits: portraits.hero(c.id, img, true)
		if not unlocked: img.modulate = Color(0.15, 0.15, 0.18)
		bv.add_child(img)
		var nl := UiKit.label(("⚷ " if not unlocked else "") + String(c.name).get_slice(" ", 0), 14, UiKit.hex(c.color), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER)
		nl.clip_text = true
		nl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		nl.custom_minimum_size.x = tab_w - 8.0
		bv.add_child(nl)
		b.add_child(bv)
		b.pressed.connect((func(id): return func():
			sel_char = id
			h.nav.call("gallery" if screen == "gallery" else "chars")).call(c.id))
		tabs.add_child(b)
	v.add_child(tabs)
	var c: Dictionary = C.CHARACTER_BY_ID[sel_char]
	var unlocked: bool = c.id in save.unlocked
	var w: Dictionary = C.WEAPON_BY_ID[c.weapon]
	var sheet := UiKit.hbox(18)
	var art := TextureRect.new()
	art.custom_minimum_size = Vector2(240, 290)
	art.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	if portraits: portraits.hero(c.id, art, false)
	if not unlocked: art.modulate = Color(0.15, 0.15, 0.18)
	sheet.add_child(art)
	var info := UiKit.vbox(8)
	info.custom_minimum_size.x = 700
	var nm := UiKit.hbox(10)
	nm.add_child(UiKit.label(c.name, 34, UiKit.hex(c.color), UiKit.title_font))
	nm.add_child(UiKit.label(c.title, 16, Color(0.8, 0.75, 0.7), UiKit.title_font))
	info.add_child(nm)
	for t in [UiKit.text("“%s”" % c.lore, 16, Color(0.75, 0.7, 0.65)), UiKit.text(c.desc, 16)]:
		t.custom_minimum_size.x = 700
		info.add_child(t)
	var rt := UiKit.hbox(18)
	for r in [["Vida", c.rating.vida], ["Dano", c.rating.dano], ["Velocidade", c.rating.velocidade], ["Controle", c.rating.controle]]:
		rt.add_child(UiKit.label("%s %s" % [r[0], "●".repeat(int(r[1])) + "○".repeat(5 - int(r[1]))], 15, UiKit.GOLD))
	info.add_child(rt)
	info.add_child(_kit_row(UiKit.icon("w", w.id, 52), "Arma inicial", w.name, w.desc))
	info.add_child(_kit_row(UiKit.icon("r", c.relic.id, 52), "Objeto especial", c.relic.name, c.relic.desc))
	info.add_child(_kit_row(UiKit.icon("a", c.ability.id, 52), "Habilidade [F] · %ds" % int(c.ability.cooldown), c.ability.name, c.ability.desc))
	info.add_child(UiKit.text("Passiva: " + c.passiveDesc, 15, Color(0.8, 0.85, 0.7)))
	if not unlocked:
		var how := "⚷ "
		if c.unlock.has("achievement"):
			for a in C.ACHIEVEMENTS:
				if a.id == c.unlock.achievement: how += "Conquista %s" % a.name
		if c.unlock.has("achievement") and c.unlock.has("cost"): how += " ou "
		if c.unlock.has("cost"): how += "✦ %d de essência" % int(c.unlock.cost)
		info.add_child(UiKit.label(how, 16, Color("#ff8a80"), UiKit.title_font))
	sheet.add_child(info)
	v.add_child(sheet)
	v.add_child(_nightmare_row(save))
	v.add_child(_challenge_row(save))
	var row := UiKit.hbox(10, true)
	if unlocked: row.add_child(UiKit.button("Jogar com %s" % c.name, func(): h.play.call(c.id), true))
	elif c.unlock.has("cost"):
		var b := UiKit.button("Desbloquear ✦%d" % int(c.unlock.cost), func(): h.buy_char.call(c.id))
		b.disabled = save.essence < c.unlock.cost
		row.add_child(b)
	row.add_child(UiKit.button("Voltar", _nav("menu"), false, true))
	v.add_child(row)
	p.add_child(v)
	_show("gallery" if gallery else "chars", UiKit.center(p))

func _kit_row(ic: Control, tag: String, name: String, desc: String) -> Control:
	var row := UiKit.hbox(10)
	row.add_child(ic)
	var v := UiKit.vbox(0)
	v.add_child(UiKit.label(tag, 12, UiKit.GOLD, UiKit.title_font))
	v.add_child(UiKit.label(name, 17, UiKit.BONE, UiKit.title_font))
	var d := UiKit.text(desc, 14)
	d.custom_minimum_size.x = 600
	v.add_child(d)
	row.add_child(v)
	return row

## Progressão: melhorias permanentes, conquistas e bestiário em abas.
func progress(save: Dictionary) -> void:
	var p := UiKit.panel(1000)
	var v := UiKit.vbox(10)
	var tabs := UiKit.hbox(6, true)
	for t in [["shop", "Santuário"], ["quests", "Missões"], ["ach", "Conquistas"], ["bestiary", "Bestiário"]]:
		tabs.add_child(UiKit.button(t[1], (func(id): return func():
			progress_tab = id
			h.nav.call("progress")).call(t[0]), progress_tab == t[0], true))
	v.add_child(tabs)
	match progress_tab:
		"ach": _achievements(v, save)
		"quests": _quests(v, save)
		"bestiary": _bestiary(v, save)
		_: _shop(v, save)
	v.add_child(UiKit.button("Voltar", _nav("menu"), false, true))
	p.add_child(v)
	_show("progress", UiKit.center(p))

func _shop(v: VBoxContainer, save: Dictionary) -> void:
	v.add_child(UiKit.title("Santuário"))
	v.add_child(UiKit.label("✦ %d de essência" % int(save.essence), 18, UiKit.ESSENCE, UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER))
	var g := GridContainer.new()
	g.columns = 4
	g.add_theme_constant_override("h_separation", 10)
	g.add_theme_constant_override("v_separation", 10)
	for s in C.SHOP:
		var lvl := int(save.shop.get(s.id, 0))
		var mx := lvl >= int(s.maxLevel)
		var cost := C.shop_cost(s, lvl)
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel", UiKit.box(Color(0.08, 0.05, 0.07, 0.95), UiKit.LINE, 1, 6, 10))
		card.custom_minimum_size = Vector2(225, 190)
		var cv := UiKit.vbox(4)
		cv.add_child(UiKit.icon("s", s.id, 44))
		cv.add_child(UiKit.label(s.name, 16, UiKit.BONE, UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER))
		cv.add_child(UiKit.text(s.desc, 13))
		cv.add_child(UiKit.label("◆".repeat(lvl) + "◇".repeat(int(s.maxLevel) - lvl), 14, UiKit.ESSENCE, null, HORIZONTAL_ALIGNMENT_CENTER))
		var b := UiKit.button("Máximo" if mx else "✦ %d" % int(cost), (func(id): return func(): h.buy_shop.call(id)).call(s.id), false, true)
		b.disabled = mx or save.essence < cost
		cv.add_child(b)
		card.add_child(cv)
		g.add_child(card)
	v.add_child(UiKit.scroll(g, 520))

## Missões (estilo Megabonk): cada feito libera um item ou arma, comprado depois com essência.
func _quests(v: VBoxContainer, save: Dictionary) -> void:
	var done: Array = save.get("questsDone", [])
	v.add_child(UiKit.title("Missões"))
	v.add_child(UiKit.label("%d/%d completas · ✦ %d de essência" % [done.size(), Quests.LIST.size(), int(save.essence)], 16, UiKit.ESSENCE, null, HORIZONTAL_ALIGNMENT_CENTER))
	var list := UiKit.vbox(6)
	for q in Quests.LIST:
		var ok: bool = q.id in done
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel", UiKit.box(Color(0.1, 0.08, 0.04, 0.95) if ok else Color(0.06, 0.05, 0.06, 0.9), UiKit.GOLD if ok else UiKit.LINE, 1, 6, 8))
		var row := UiKit.hbox(12)
		var reward: Control
		if q.has("unlock"):
			var is_w: bool = C.WEAPON_BY_ID.has(q.unlock)
			reward = UiKit.icon("w" if is_w else "i", q.unlock, 44)
			reward.tooltip_text = (C.WEAPON_BY_ID[q.unlock].name if is_w else C.ITEM_BY_ID[q.unlock].name)
		else: reward = UiKit.label("✦", 30, UiKit.ESSENCE, null, HORIZONTAL_ALIGNMENT_CENTER)
		reward.custom_minimum_size = Vector2(48, 48)
		row.add_child(reward)
		var info := UiKit.vbox(2)
		info.custom_minimum_size.x = 520
		info.add_child(UiKit.label(("★ " if ok else "") + q.name, 17, UiKit.BONE, UiKit.title_font))
		info.add_child(UiKit.text(q.desc, 14))
		var prog := minf(Quests.progress(q, save), q.goal)
		var bar := ProgressBar.new()
		bar.max_value = q.goal
		bar.value = prog
		bar.show_percentage = false
		bar.custom_minimum_size = Vector2(320, 8)
		info.add_child(bar)
		var what := ""
		if q.has("unlock"): what = "Libera: " + (C.WEAPON_BY_ID[q.unlock].name + " (arma)" if C.WEAPON_BY_ID.has(q.unlock) else C.ITEM_BY_ID[q.unlock].name)
		else: what = "Recompensa: ✦%d" % int(q.reward)
		info.add_child(UiKit.label("%d/%d · %s" % [int(prog), int(q.goal), what], 13, Color(0.8, 0.75, 0.7)))
		row.add_child(info)
		if q.has("unlock"):
			if q.unlock in save.get("unlocks", []): row.add_child(UiKit.label("Liberado", 15, Color("#69f0ae"), UiKit.title_font))
			else:
				var b := UiKit.button("Desbloquear ✦%d" % int(q.cost), (func(id): return func(): h.buy_unlock.call(id)).call(q.id), false, true)
				b.disabled = not ok or save.essence < q.cost
				row.add_child(b)
		card.add_child(row)
		list.add_child(card)
	v.add_child(UiKit.scroll(list, 500))

func _achievements(v: VBoxContainer, save: Dictionary) -> void:
	v.add_child(UiKit.title("Conquistas"))
	v.add_child(UiKit.label("%d/%d · %d runs · %d abates · %d vitórias" % [save.achievements.size(), C.ACHIEVEMENTS.size(), int(save.totals.runs), int(save.totals.kills), int(save.totals.wins)], 16, UiKit.BONE, null, HORIZONTAL_ALIGNMENT_CENTER))
	var g := GridContainer.new()
	g.columns = 4
	g.add_theme_constant_override("h_separation", 10)
	g.add_theme_constant_override("v_separation", 10)
	for a in C.ACHIEVEMENTS:
		var done: bool = a.id in save.achievements
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel", UiKit.box(Color(0.1, 0.08, 0.04, 0.95) if done else Color(0.06, 0.05, 0.06, 0.9), UiKit.GOLD if done else UiKit.LINE, 1, 6, 10))
		card.custom_minimum_size = Vector2(225, 130)
		var cv := UiKit.vbox(2)
		cv.add_child(UiKit.label("★" if done else "⚷", 22, Color.WHITE, null, HORIZONTAL_ALIGNMENT_CENTER))
		cv.add_child(UiKit.label(a.name, 15, UiKit.BONE, UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER))
		cv.add_child(UiKit.text(a.desc, 13))
		cv.add_child(UiKit.label("+✦ %d" % int(a.essence), 13, UiKit.ESSENCE, null, HORIZONTAL_ALIGNMENT_CENTER))
		card.add_child(cv)
		g.add_child(card)
	v.add_child(UiKit.scroll(g, 520))

func _bestiary(v: VBoxContainer, save: Dictionary) -> void:
	var found := 0
	for e in C.ENEMIES:
		if int(save.bestiary.get(e.id, 0)) > 0: found += 1
	v.add_child(UiKit.title("Bestiário"))
	v.add_child(UiKit.label("%d/%d criaturas registradas" % [found, C.ENEMIES.size()], 16, UiKit.BONE, null, HORIZONTAL_ALIGNMENT_CENTER))
	var tabs := UiKit.hbox(4, true)
	tabs.add_child(UiKit.button("Todos", (func(): bestiary_cat = "all"; h.nav.call("progress")), bestiary_cat == "all", true))
	for cat in C.CATEGORY_INFO:
		tabs.add_child(UiKit.button(C.CATEGORY_INFO[cat].name, (func(k): return func():
			bestiary_cat = k
			h.nav.call("progress")).call(cat), bestiary_cat == cat, true))
	v.add_child(tabs)
	if bestiary_cat != "all": v.add_child(UiKit.text(C.CATEGORY_INFO[bestiary_cat].desc, 14))
	var g := GridContainer.new()
	g.columns = 3
	g.add_theme_constant_override("h_separation", 10)
	g.add_theme_constant_override("v_separation", 10)
	for e in C.ENEMIES:
		if bestiary_cat != "all" and e.category != bestiary_cat: continue
		var seen := int(save.bestiary.get(e.id, 0)) > 0
		var cat: Dictionary = C.CATEGORY_INFO[e.category]
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel", UiKit.box(Color(0.07, 0.05, 0.07, 0.95), Color(cat.color) if cat.color is String else UiKit.LINE, 1, 6, 8))
		card.custom_minimum_size = Vector2(305, 150)
		var row := UiKit.hbox(8)
		var img := TextureRect.new()
		img.custom_minimum_size = Vector2(110, 110)
		img.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		img.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		if portraits: portraits.enemy(e.id, img)
		if not seen: img.modulate = Color(0, 0, 0, 0.9)
		row.add_child(img)
		var cv := UiKit.vbox(2)
		cv.add_child(UiKit.label(cat.name, 12, UiKit.GOLD, UiKit.title_font))
		cv.add_child(UiKit.label(e.name if seen else "???", 16, UiKit.BONE, UiKit.title_font))
		var lore := UiKit.text(e.lore if seen else "Derrote esta criatura para registrá-la.", 13)
		lore.custom_minimum_size.x = 170
		cv.add_child(lore)
		if seen: cv.add_child(UiKit.label("♥ %d  ⚔ %d  ➶ %s  ☠ %d" % [int(e.hp), int(e.damage), str(e.speed), int(save.bestiary[e.id])], 13, Color(0.9, 0.8, 0.7)))
		row.add_child(cv)
		card.add_child(row)
		g.add_child(card)
	v.add_child(UiKit.scroll(g, 470))

# ---------------------------------------------------------------- configurações

func options(o: Dictionary, back: String = "menu", tab: String = "video") -> void:
	options_back = back
	var p := UiKit.panel(760)
	var v := UiKit.vbox(10)
	v.add_child(UiKit.title("Configurações"))
	var tabs := UiKit.hbox(6, true)
	for t in [["video", "Vídeo"], ["audio", "Áudio"], ["controls", "Controles"], ["gameplay", "Jogabilidade"], ["access", "Acessibilidade"]]:
		tabs.add_child(UiKit.button(t[1], (func(id): return func(): options(o, back, id)).call(t[0]), tab == t[0], true))
	v.add_child(tabs)
	var body := UiKit.vbox(8)
	match tab:
		"video":
			body.add_child(_select(o, "quality", "Qualidade gráfica", [["low", "Baixa (sem contornos)"], ["medium", "Média"], ["high", "Alta (sombras)"]]))
			body.add_child(_range(o, "renderScale", "Resolução interna", 0.5, 1.0, 0.05))
			body.add_child(_check(o, "autoRes", "Resolução automática (baixa quando o jogo pesa)"))
			body.add_child(_check(o, "fullscreen", "Tela cheia"))
			body.add_child(_select(o, "fpsCap", "Limite de FPS", [[0, "Sincronizado com a tela (V-Sync)"], [30, "30"], [60, "60"], [120, "120"], [144, "144"]]))
			body.add_child(_range(o, "brightness", "Brilho", 0.6, 1.6, 0.05))
			body.add_child(_check(o, "outlines", "Contorno das silhuetas (estilo cartum)"))
			body.add_child(_check(o, "pixelArt", "Visual pintado em pixels (modelos, chão e interface)"))
			body.add_child(_range(o, "particles", "Partículas", 0.25, 1.0, 0.05))
		"audio":
			body.add_child(_range(o, "masterVolume", "Volume geral", 0, 1, 0.05))
			body.add_child(_range(o, "musicVolume", "Música", 0, 1, 0.05))
			body.add_child(_range(o, "sfxVolume", "Efeitos", 0, 1, 0.05))
			body.add_child(_range(o, "uiVolume", "Interface", 0, 1, 0.05))
		"controls":
			for id in Controls.BINDABLE:
				var row := UiKit.hbox(10)
				var l := UiKit.label(Controls.BINDABLE[id].label, 16)
				l.custom_minimum_size.x = 380
				row.add_child(l)
				var code: String = o.keys.get(id, Controls.BINDABLE[id].key)
				var b := UiKit.button(Controls.key_label(code), func(): pass, false, true)
				b.custom_minimum_size.x = 140
				b.pressed.connect((func(bid, btn): return func():
					btn.text = "…"
					h.rebind.call(bid)).call(id, b))
				row.add_child(b)
				body.add_child(row)
			body.add_child(_range(o, "sensitivity", "Sensibilidade do mouse", 0.2, 3.0, 0.05))
			body.add_child(_check(o, "invertY", "Inverter eixo Y"))
			body.add_child(_check(o, "crouchToggle", "Deslizar/agachar alterna (aperte uma vez) em vez de segurar"))
			body.add_child(UiKit.button("Restaurar padrão", func(): h.reset_keys.call(), false, true))
			body.add_child(UiKit.text("Clique numa tecla e pressione a nova (Esc cancela). Controle: analógicos movem e giram a câmera; A pula, B ou RB desliza (parado, agacha), LB habilidade, X interage, Start pausa.", 14))
		"gameplay":
			body.add_child(_range(o, "shake", "Tremor de tela", 0, 1.5, 0.05))
			body.add_child(_check(o, "damageNumbers", "Números de dano"))
			body.add_child(_check(o, "showFps", "Mostrar FPS"))
			body.add_child(_check(o, "manualAim", "Mira manual (Q alterna em jogo)"))
		_:
			body.add_child(_select(o, "colorblind", "Modo daltônico", [["off", "Desligado"], ["protanopia", "Protanopia (vermelho)"], ["deuteranopia", "Deuteranopia (verde)"], ["tritanopia", "Tritanopia (azul)"]]))
			body.add_child(_range(o, "uiScale", "Tamanho da interface", 0.8, 1.4, 0.05))
			body.add_child(_check(o, "reduceFlashes", "Reduzir flashes (menos clarões e tremor)"))
	v.add_child(body)
	v.add_child(UiKit.button("Voltar", _nav(back), false, true))
	p.add_child(v)
	_show("pause-options" if back == "pause" else "options", UiKit.center(p), back == "pause")

func _opt_row(label: String) -> HBoxContainer:
	var row := UiKit.hbox(10)
	var l := UiKit.label(label, 16)
	l.custom_minimum_size.x = 380
	row.add_child(l)
	return row

func _range(o: Dictionary, key: String, label: String, mn: float, mx: float, step: float) -> Control:
	var row := _opt_row(label)
	var s := HSlider.new()
	s.min_value = mn
	s.max_value = mx
	s.step = step
	s.value = float(o[key])
	s.custom_minimum_size = Vector2(220, 24)
	var out := UiKit.label("%d%%" % roundi(float(o[key]) * 100), 15, UiKit.GOLD)
	s.value_changed.connect(func(val):
		out.text = "%d%%" % roundi(val * 100)
		h.set_option.call(key, val))
	row.add_child(s)
	row.add_child(out)
	return row

func _check(o: Dictionary, key: String, label: String) -> Control:
	var row := _opt_row(label)
	var c := CheckBox.new()
	c.button_pressed = bool(o[key])
	c.toggled.connect(func(on): h.set_option.call(key, on))
	row.add_child(c)
	return row

func _select(o: Dictionary, key: String, label: String, opts: Array) -> Control:
	var row := _opt_row(label)
	var ob := OptionButton.new()
	for i in opts.size():
		ob.add_item(opts[i][1], i)
		if str(o[key]) == str(opts[i][0]): ob.select(i)
	ob.item_selected.connect(func(i): h.set_option.call(key, opts[i][0]))
	row.add_child(ob)
	return row

# ---------------------------------------------------------------- pausa e mapa

func pause(w: World) -> void:
	var p := w.player
	var s := p.stats.all()
	var pnl := UiKit.panel(1050)
	var v := UiKit.vbox(10)
	v.add_child(UiKit.title("Pausado — " + w.stage_def.name, 26))
	var cols := UiKit.hbox(24)
	var left := UiKit.vbox(6)
	left.add_child(_kit_row(UiKit.icon("r", p.char.relic.id, 40), "Objeto especial", p.char.relic.name, p.char.relic.desc))
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 24)
	var rows := [["Vida máxima", str(roundi(s.maxHp))], ["Regeneração", "%.1f/s" % s.regen], ["Armadura", str(roundi(s.armor))],
		["Dano", "%d%%" % roundi(s.damage * 100)], ["Vel. de ataque", "%d%%" % roundi(s.attackSpeed * 100)], ["Área", "%d%%" % roundi(s.area * 100)],
		["Projéteis extras", str(int(floor(s.amount)))], ["Crítico", "%d%% · ×%.2f" % [roundi(s.critChance * 100), s.critDamage]],
		["Velocidade", "%.1f" % s.moveSpeed], ["Sorte", "%d%%" % roundi(s.luck * 100)], ["Coleta", "%.1f" % s.magnet], ["XP", "%d%%" % roundi(s.xpGain * 100)],
		["Vilões derrotados", str(w.villains_killed)], ["DPS recente", UiKit.format_num(w.dps_ema)]]
	for r in rows:
		g.add_child(UiKit.label(r[0], 15, Color(0.8, 0.75, 0.7)))
		g.add_child(UiKit.label(r[1], 15, UiKit.BONE, UiKit.title_font))
	left.add_child(g)
	cols.add_child(left)
	var right := UiKit.vbox(6)
	right.add_child(UiKit.label("Armas", 20, UiKit.GOLD, UiKit.title_font))
	for x in p.weapons:
		var st: Dictionary = x.st
		var evo: bool = x.def.get("evolved", false)
		var d := "Dano %s · recarga %.2fs · qtd %d · área %d%%" % [UiKit.format_num(st.damage), st.cooldown, int(st.amount), roundi(st.area * 100)]
		if x.def.has("evolution") and not evo: d += "\nEvolui com %s + baú" % C.PASSIVE_BY_ID.get(x.def.evolution.requires, {}).get("name", "")
		right.add_child(_kit_row(UiKit.icon("wevo" if evo else "w", x.def.id, 40), "★ evoluída" if evo else "nível %d/5" % x.level, x.def.name, d))
	var items := HFlowContainer.new()
	items.custom_minimum_size.x = 520
	for d in C.ITEMS:
		var n: int = w.item_counts[C.ITEM_INDEX[d.id]]
		if n <= 0: continue
		var ic := UiKit.icon("i", d.id, 30)
		ic.tooltip_text = "%s ×%d: %s" % [d.name, n, d.desc]
		items.add_child(ic)
	if items.get_child_count():
		right.add_child(UiKit.label("Itens", 20, UiKit.GOLD, UiKit.title_font))
		right.add_child(items)
	cols.add_child(UiKit.scroll(right, 420))
	right.get_parent().custom_minimum_size.x = 560
	v.add_child(cols)
	var row := UiKit.hbox(10, true)
	row.add_child(UiKit.button("Continuar", func(): h.resume.call(), true))
	row.add_child(UiKit.button("Mapa [M]", func(): h.open_map.call()))
	row.add_child(UiKit.button("Opções", _nav("pause-options")))
	row.add_child(UiKit.button("Desistir", func(): h.quit_run.call()))
	v.add_child(row)
	pnl.add_child(v)
	_show("pause", UiKit.center(pnl), true)

func map_view(w: World) -> void:
	var pnl := UiKit.panel(700)
	var v := UiKit.vbox(8)
	v.add_child(UiKit.title("Mapa — " + ("Arena do Ceifador Coroado" if w.arena else w.stage_def.name), 24))
	var m := BigMap.new()
	m.world = w
	v.add_child(m)
	v.add_child(UiKit.text("■ baú   ◆ santuário   ● local   ☠ covil / portal   ◆ altar   ▲ você", 14))
	v.add_child(UiKit.button("Voltar [M]", func(): h.resume.call(), true))
	pnl.add_child(v)
	_show("map", UiKit.center(pnl), true)

# ---------------------------------------------------------------- escolhas

func _choice_card(i: int, rc: Color, rname: String, icon: Control, title: String, tag: String, lines: Array, extra: Control = null, disabled: bool = false) -> Button:
	var b := Button.new()
	b.custom_minimum_size = Vector2(250, 330)
	b.disabled = disabled
	var sb := UiKit.box(Color(0.07, 0.04, 0.06, 0.97), rc, 2, 8, 12)
	b.add_theme_stylebox_override("normal", sb)
	var sbh := UiKit.box(Color(0.14, 0.07, 0.09, 1.0), rc.lightened(0.3), 3, 8, 12)
	b.add_theme_stylebox_override("hover", sbh)
	b.add_theme_stylebox_override("focus", sbh)
	var v := UiKit.vbox(6)
	v.set_anchors_preset(Control.PRESET_FULL_RECT)
	v.offset_left = 12
	v.offset_right = -12
	v.offset_top = 10
	v.offset_bottom = -10
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var top := UiKit.hbox(6)
	top.add_child(UiKit.label(str(i + 1), 16, UiKit.GOLD, UiKit.title_font))
	var rl := UiKit.label(rname, 13, rc, UiKit.title_font, HORIZONTAL_ALIGNMENT_RIGHT)
	rl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(rl)
	v.add_child(top)
	icon.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	v.add_child(icon)
	v.add_child(UiKit.label(title, 19, UiKit.BONE, UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER))
	v.add_child(UiKit.label(tag, 13, Color(0.8, 0.72, 0.6), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER))
	for l in lines:
		var t := UiKit.text("• " + String(l), 14, Color(0.9, 0.86, 0.78))
		t.mouse_filter = Control.MOUSE_FILTER_IGNORE
		v.add_child(t)
	if extra: v.add_child(extra)
	for n in v.find_children("*", "Control", true, false): n.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(v)
	b.pressed.connect(func(): h.choose.call(i))
	return b

func _option_icon(o: Dictionary, size: int) -> Control:
	match o.type:
		"newWeapon", "weaponUp": return UiKit.icon("w", o.id, size)
		"newPassive", "passiveUp": return UiKit.icon("p", o.id, size)
		"statBuff": return UiKit.icon("o", "statBuff", size)
		"jumpBuff": return UiKit.icon("o", "jumpBuff", size)
		"gold": return UiKit.icon("o", "goldGain", size)
		"heal": return UiKit.icon("o", "heal", size)
		"item": return UiKit.icon("i", o.id, size)
	return Control.new()

func level_up(w: World) -> void:
	var p := w.player
	var shrine := w.state == "shrine"
	focus = mini(focus, w.options.size() - 1)
	var v := UiKit.vbox(12)
	v.add_child(UiKit.title("Bênção Profana" if shrine else "Nível %d" % (p.level - w.pending_levels + 1), 40, Color("#fff3c4")))
	if not shrine and w.pending_levels > 1: v.add_child(UiKit.label("+%d escolhas na fila" % (w.pending_levels - 1), 15, UiKit.BONE, null, HORIZONTAL_ALIGNMENT_CENTER))
	var cards := UiKit.hbox(14, true)
	for i in w.options.size():
		var o: Dictionary = w.options[i]
		var t := Upgrades.describe_option(o, w.level_of(o))
		var is_up: bool = o.type in ["weaponUp", "passiveUp", "statBuff", "jumpBuff", "item"]
		var cursed: bool = (o.type == "newPassive" or o.type == "passiveUp") and C.PASSIVE_BY_ID.get(o.id, {}).get("cursed", false)
		var rc: Color = Color("#ff1744") if cursed else (UiKit.RARITY_COLORS[int(o.rarity)] if is_up else (Color("#e8dcc0") if String(o.type).begins_with("new") else Color("#9e9e9e")))
		var rname: String = "Maldito" if cursed else (C.B.RARITY.names[int(o.rarity)] if is_up else ("Novo" if String(o.type).begins_with("new") else ""))
		var preview := w.preview_lines(o)
		var extra: Control = null
		if not shrine and p.banishes > 0 and o.type != "gold" and o.type != "heal":
			extra = UiKit.button("⊘ Banir", (func(k): return func(): h.banish.call(k)).call(i), false, true)
		var card := _choice_card(i, rc, rname, _option_icon(o, 72), t.title, t.tag, preview if preview.size() else t.lines)
		if extra:
			var wrap := UiKit.vbox(4)
			wrap.add_child(card)
			wrap.add_child(extra)
			cards.add_child(wrap)
		else: cards.add_child(card)
	v.add_child(cards)
	if not shrine:
		var row := UiKit.hbox(10, true)
		var rr := UiKit.button("↻ Reroll (%d) [R]" % p.rerolls, func(): h.reroll.call(), false, true)
		rr.disabled = p.rerolls <= 0
		row.add_child(rr)
		var sk := UiKit.button("⇥ Pular +10 ouro (%d) [X]" % p.skips, func(): h.skip.call(), false, true)
		sk.disabled = p.skips <= 0
		row.add_child(sk)
		row.add_child(UiKit.label("Banimentos: %d" % p.banishes, 15))
		v.add_child(row)
	_show("levelup", UiKit.center(v), true)
	_focus_card(cards)

func _focus_card(cards: Control) -> void:
	var bs := cards.find_children("*", "Button", true, false)
	var real := []
	for b in bs:
		if (b as Button).custom_minimum_size.y >= 300: real.append(b)
	if focus < real.size(): (real[focus] as Button).call_deferred("grab_focus")

func merchant(w: World) -> void:
	focus = mini(focus, w.options.size() - 1)
	var v := UiKit.vbox(12)
	var kind: String = w.terrain.sites[w.merchant_site].kind if w.merchant_site >= 0 and w.merchant_site < w.terrain.sites.size() else "merchant"
	var titles := { "merchant": ["O Mercador Encapuzado", "“Ouro não serve para os mortos. Para você, ainda serve.”"],
		"angel": ["O Anjo de Pedra", "“Escolha uma dádiva. Só uma.”"],
		"cauldron": ["O Caldeirão da Bruxa", "“Jogue ouro no caldo e ele devolve uma cópia do que você já tem.”"] }
	var tt: Array = titles.get(kind, titles.merchant)
	v.add_child(UiKit.title(tt[0], 38, Color("#ffe082") if kind == "angel" else (Color("#b2ff59") if kind == "cauldron" else Color("#d1b3ff"))))
	v.add_child(UiKit.label("%s · Seu ouro: %d" % [tt[1], int(w.player.gold)], 16, UiKit.BONE, null, HORIZONTAL_ALIGNMENT_CENTER))
	var cards := UiKit.hbox(14, true)
	for i in w.options.size():
		var o: Dictionary = w.options[i]
		var d: Dictionary = C.ITEM_BY_ID[o.id]
		var rc: Color = UiKit.RARITY_COLORS[int(d.rarity)]
		var sold: bool = o.get("sold", false)
		var can: bool = not sold and w.player.gold >= o.get("price", 0)
		var price := UiKit.label("VENDIDO" if sold else ("GRÁTIS" if o.price == 0 else "● %d" % int(o.price)), 18, UiKit.GOLD if can else Color("#ff5252"), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER)
		cards.add_child(_choice_card(i, rc, C.B.RARITY.names[int(d.rarity)], UiKit.icon("i", d.id, 72), d.name, "", [d.desc], price, sold))
	v.add_child(cards)
	var row := UiKit.hbox(10, true)
	if kind == "merchant":
		var rr := UiKit.button("↻ Novas ofertas (%d ouro) [R]" % int(C.B.MERCHANT.rerollCost), func(): h.reroll.call(), false, true)
		rr.disabled = w.player.gold < C.B.MERCHANT.rerollCost
		row.add_child(rr)
	row.add_child(UiKit.button("Sair [X]", func(): h.skip.call(), false, true))
	v.add_child(row)
	_show("merchant", UiKit.center(v), true)
	_focus_card(cards)

func victory(_w: World) -> void:
	var p := UiKit.panel(620)
	var v := UiKit.vbox(12)
	v.add_child(UiKit.label("A NOITE ACABOU", 46, Color("#d4001a"), UiKit.logo_font, HORIZONTAL_ALIGNMENT_CENTER))
	v.add_child(UiKit.text("O Ceifador Coroado caiu. Você atravessou os três reinos. A horda, porém, nunca dorme.", 18))
	var row := UiKit.hbox(10, true)
	row.add_child(UiKit.button("Noite eterna (Enxame Final)", func(): h.continue_endless.call()))
	row.add_child(UiKit.button("Encerrar run", func(): h.end_victory.call(), true))
	v.add_child(row)
	p.add_child(v)
	_show("victory", UiKit.center(p))

func results(d: Dictionary) -> void:
	var s: Dictionary = d.summary
	var p := UiKit.panel(860)
	var v := UiKit.vbox(10)
	var won: bool = s.won
	var acts := int(s.acts)
	var title := "VOCÊ ATRAVESSOU A NOITE" if acts >= 2 else ("A LUA RETORNA" if won else "VOCÊ CAIU")
	var sub := "Nem o abismo conseguiu segurar você." if acts >= 2 else ("A horda recua por enquanto." if won else "A terra fria do cemitério guarda mais um nome.")
	v.add_child(UiKit.label(title, 42, Color("#d4001a") if not won and acts < 1 else Color("#ffd54f"), UiKit.logo_font, HORIZONTAL_ALIGNMENT_CENTER))
	v.add_child(UiKit.label(sub, 18, UiKit.BONE, null, HORIZONTAL_ALIGNMENT_CENTER))
	if d.killed_by != "": v.add_child(UiKit.label("Morto por: %s no Ato %d" % [d.killed_by, int(s.stage)], 15, Color("#ff8a80"), null, HORIZONTAL_ALIGNMENT_CENTER))
	var big := UiKit.hbox(26, true)
	for it in [[UiKit.fmt_time(s.seconds), "tempo"], [str(int(s.kills)), "abates"], [str(int(s.level)), "nível"], [str(acts), "atos vencidos"], [str(int(s.villains)), "vilões"], [str(int(s.items)), "itens"], ["+%d" % int(d.essence), "essência"]]:
		var c := UiKit.vbox(0)
		c.add_child(UiKit.label(it[0], 30, UiKit.ESSENCE if it[1] == "essência" else UiKit.BONE, UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER))
		c.add_child(UiKit.label(it[1], 13, Color(0.75, 0.7, 0.65), null, HORIZONTAL_ALIGNMENT_CENTER))
		big.add_child(c)
	v.add_child(big)
	for id in d.new_achievements:
		for a in C.ACHIEVEMENTS:
			if a.id == id: v.add_child(UiKit.label("★ %s +✦%d" % [a.name, int(a.essence)], 17, Color("#69f0ae"), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER))
	for id in d.get("new_quests", []):
		var q := Quests.by_id(id)
		v.add_child(UiKit.label("✔ Missão: %s%s" % [q.name, (" — libera " + (C.WEAPON_BY_ID[q.unlock].name if C.WEAPON_BY_ID.has(q.unlock) else C.ITEM_BY_ID[q.unlock].name)) if q.has("unlock") else ""], 16, Color("#ffd54f"), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER))
	for id in d.unlocked_chars: v.add_child(UiKit.label("Novo herói: " + C.CHARACTER_BY_ID[id].name, 18, Color("#ff5252"), UiKit.title_font, HORIZONTAL_ALIGNMENT_CENTER))
	var dmg := []
	for k in s.damageByWeapon:
		if k != "ambiente": dmg.append([k, s.damageByWeapon[k]])
	dmg.sort_custom(func(a, b): return a[1] > b[1])
	var mx: float = dmg[0][1] if dmg.size() else 1.0
	for it in dmg:
		var row := UiKit.hbox(10)
		var id: String = it[0]
		var def: Dictionary = C.WEAPON_BY_ID.get(id, {})
		if def.size(): row.add_child(UiKit.icon("w", id, 26))
		var nm := UiKit.label(def.get("name", "Itens" if id == "itens" else ("Habilidade" if id == "habilidade" else id)), 15)
		nm.custom_minimum_size.x = 200
		row.add_child(nm)
		var bar := ColorRect.new()
		bar.color = UiKit.BLOOD
		bar.custom_minimum_size = Vector2(320.0 * it[1] / mx, 10)
		row.add_child(bar)
		row.add_child(UiKit.label("%s · %d☠" % [UiKit.format_num(it[1]), int(s.killsByWeapon.get(id, 0))], 14))
		v.add_child(row)
	var row2 := UiKit.hbox(10, true)
	row2.add_child(UiKit.button("Jogar de novo", func(): h.play.call(s.character), true))
	row2.add_child(UiKit.button("Menu", _nav("menu")))
	v.add_child(row2)
	p.add_child(v)
	_show("results", UiKit.center(p))
