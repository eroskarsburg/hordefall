extends SceneTree
## Compila todos os scripts do projeto e falha se algum tiver erro (CI).
func _init() -> void:
	var bad := 0
	var files := []
	_walk("res://", files)
	for f in files:
		var s = load(f)
		if s == null or not s.can_instantiate():
			printerr("ERRO: ", f)
			bad += 1
	print("%d scripts, %d com erro" % [files.size(), bad])
	quit(1 if bad else 0)

func _walk(dir: String, out: Array) -> void:
	for d in DirAccess.get_directories_at(dir):
		if d.begins_with(".") or FileAccess.file_exists(dir.path_join(d).path_join(".gdignore")): continue
		_walk(dir.path_join(d), out)
	for f in DirAccess.get_files_at(dir):
		if f.ends_with(".gd"): out.append(dir.path_join(f))
