extends SceneTree
## Custo da simulação por passo (60 Hz) com a horda forçada a N inimigos, por sistema.
## Uso: godot --headless --path . --script res://tests/bench.gd [-- --max=3.0]
func _init() -> void:
	C.ensure()
	var limit := 0.0
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--max="): limit = float(a.substr(6))
	var worst := 0.0
	for n in [150, 300, 600]:
		var r: Dictionary = load("res://game/main.gd").bench_sim(n, true)
		print(r.text)
		print("   ", r.parts)
		if n == 600: worst = r.ms
	if limit > 0 and worst > limit:
		printerr("FALHA: %.2f ms por passo com 600 inimigos (limite %.2f)" % [worst, limit])
		quit(1)
		return
	quit(0)
