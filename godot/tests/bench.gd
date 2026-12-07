extends SceneTree
## Custo da simulação por passo (60 Hz) com a horda forçada a N inimigos. Na web: ?bench.
## Uso: godot --headless --path . --script res://tests/bench.gd
func _init() -> void:
	C.ensure()
	for n in [150, 300, 600]: print(load("res://game/main.gd").bench_sim(n))
	quit(0)
