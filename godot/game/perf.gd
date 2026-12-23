class_name Perf
extends RefCounted
## Medição de desempenho (?perf ou ?perf=N; combina com ?stress=N). Aquece a cena, mede SECS segundos
## e mostra: FPS, tempo de CPU por parte do quadro, 1% pior e o custo de desenho. As escolhas de
## nível são automáticas durante a medição. Mesmo formato de src/perf.ts, para comparar as versões.

const WARM := 4.0
const SECS := 12.0

var t := 0.0
var frames := PackedFloat32Array()
var cpu := PackedFloat32Array()
var parts := {}
var calls := 0.0
var tris := 0.0
var done := false
var text := ""

func _init() -> void:
	# tools/perf.mjs conta os shaders compilados a partir daqui
	if OS.has_feature("web"): JavaScriptBridge.eval("window.__runAt = performance.now()", true)

func add(part: String, usec: int) -> void:
	if t >= WARM and not done: parts[part] = parts.get(part, 0.0) + usec / 1000.0

func lap(part: String, since: int) -> int:
	var now := Time.get_ticks_usec()
	add(part, now - since)
	return now

## Fim do quadro: `interval` = tempo real desde o quadro anterior (s); `cpu_ms` = tempo do _process.
func frame(interval: float, cpu_ms: float, st: Dictionary) -> bool:
	if done: return false
	t += interval
	if t < WARM: return false
	frames.append(interval * 1000.0)
	cpu.append(cpu_ms)
	calls += st.calls
	tris += st.tris
	if t < WARM + SECS: return false
	done = true
	return true

static func _pct(a: PackedFloat32Array, q: float) -> float:
	var s := a.duplicate()
	s.sort()
	return s[clampi(int(s.size() * q), 0, s.size() - 1)] if s.size() else 0.0

static func _avg(a: PackedFloat32Array) -> float:
	var x := 0.0
	for v in a: x += v
	return x / maxf(1.0, a.size())

func report(w, title: String) -> String:
	var n := float(maxi(1, frames.size()))
	var ks := parts.keys()
	ks.sort_custom(func(a, b): return parts[a] > parts[b])
	var ps := ""
	for k in ks: ps += "  %s %.2f" % [k, parts[k] / n]
	var worst := _pct(frames, 0.99)
	var long := 0
	for f in frames: if f > 33.4: long += 1
	text = "[perf] %s · %d inimigos\nFPS médio %.0f · 1%% pior %.0f FPS · quadros acima de 33 ms: %d de %d\nCPU do jogo por quadro: %.2f ms (99%%: %.2f)\n %s\nchamadas de desenho %.0f · triângulos %.0fk" % [
		title, w.enemies.s.alive_count, 1000.0 / maxf(0.01, _avg(frames)), 1000.0 / maxf(0.01, worst), long, frames.size(),
		_avg(cpu), _pct(cpu, 0.99), ps, calls / n, tris / n / 1000.0]
	return text
