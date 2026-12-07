class_name GameAudio
extends Node
## Efeitos sonoros e trilha (src/audio/sfx.ts). Os sons são sintetizados offline com as mesmas
## receitas da versão web (tools/godot/render-audio.mjs) e tocados aqui em 3 canais: efeitos,
## interface e música.

const THROTTLE := {
	"hit": 0.035, "crit": 0.06, "kill": 0.04, "gem": 0.025, "gold": 0.05, "shoot": 0.07, "explode": 0.07, "zap": 0.08, "warn": 0.15, "hurt": 0.1,
	"growl": 0.25, "blink": 0.12, "bell": 1.5, "heartbeat": 0.3, "caw": 2.0, "uiHover": 0.05, "thunder": 1.0,
}
const UI_SOUNDS := ["uiHover", "uiConfirm", "uiOpen", "click"]
## Sons com variação de tom a cada toque (como o `j` da web).
const JITTER := ["uiHover", "hit", "crit", "kill", "explode", "shoot", "zap", "growl", "blink", "gold"]
const VOICES := 24

var streams := {}
var last := {}
var players: Array[AudioStreamPlayer] = []
var next_voice := 0
var music: AudioStreamPlayer
var music_mode := "menu"
var vol := { "master": 0.7, "sfx": 0.8, "music": 0.5, "ui": 0.7 }
var _rng := RandomNumberGenerator.new()

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for bus in ["SFX", "UI", "Music"]:
		if AudioServer.get_bus_index(bus) < 0:
			AudioServer.add_bus()
			AudioServer.set_bus_name(AudioServer.bus_count - 1, bus)
			AudioServer.set_bus_send(AudioServer.bus_count - 1, "Master")
	var dir := "res://assets/game/audio/"
	for f in DirAccess.get_files_at(dir):
		var name := f.trim_suffix(".import")
		if not name.ends_with(".wav"): continue
		var s = load(dir + name)
		if s: streams[name.get_basename()] = s
	for i in VOICES:
		var p := AudioStreamPlayer.new()
		add_child(p)
		players.append(p)
	music = AudioStreamPlayer.new()
	music.bus = "Music"
	add_child(music)
	var m: AudioStreamWAV = streams.get("music")
	if m:
		m.loop_mode = AudioStreamWAV.LOOP_FORWARD
		m.loop_end = m.data.size() / 2
		music.stream = m
		music.volume_db = linear_to_db(0.9)
		music.play()
	_apply()

func set_volume(master: float, sfx: float, mus: float, ui: float) -> void:
	vol = { "master": master, "sfx": sfx, "music": mus, "ui": ui }
	_apply()

func _apply() -> void:
	AudioServer.set_bus_volume_db(0, linear_to_db(maxf(0.0001, vol.master)))
	AudioServer.set_bus_volume_db(AudioServer.get_bus_index("SFX"), linear_to_db(maxf(0.0001, vol.sfx)))
	AudioServer.set_bus_volume_db(AudioServer.get_bus_index("UI"), linear_to_db(maxf(0.0001, vol.ui)))
	AudioServer.set_bus_volume_db(AudioServer.get_bus_index("Music"), linear_to_db(maxf(0.0001, vol.music)))

## Trilha ambiente: 'menu' (mais presente) ou 'run' (mais baixa, tensa).
func set_music(mode: String) -> void:
	music_mode = mode
	if music == null: return
	var tw := create_tween()
	tw.tween_property(music, "volume_db", linear_to_db(0.9 if mode == "menu" else 0.45), 1.5)

func play(name: String, combo: int = 0) -> void:
	var key := name
	if name == "itemGet": key = "itemGet%d" % clampi(combo, 0, 4)
	var s = streams.get(key)
	if s == null: return
	var now := Time.get_ticks_msec() / 1000.0
	if THROTTLE.has(name):
		if last.get(name, -10.0) + THROTTLE[name] > now: return
		last[name] = now
	var p := players[next_voice]
	next_voice = (next_voice + 1) % VOICES
	p.stream = s
	p.bus = "UI" if name in UI_SOUNDS else "SFX"
	var pitch := 1.0
	if name in JITTER: pitch = 1.0 + _rng.randf_range(-0.04, 0.04)
	# gema: o tom sobe com o combo (620 + combo·45 Hz)
	if name == "gem": pitch = (620.0 + combo * 45.0) / 620.0
	p.pitch_scale = pitch
	p.volume_db = 0.0
	p.play()
