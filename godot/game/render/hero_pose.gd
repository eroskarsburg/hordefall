class_name HeroPose
extends SkeletonModifier3D
## Camada de pose por cima da animação (estilo Megabonk): agachar dobra quadril e joelhos e baixa o
## corpo; deslizar deita o tronco para trás com a perna da frente esticada e a de trás dobrada.
## `crouch` e `slide` vão de 0 a 1 e chegam suavizados pelo HeroView.

var crouch := 0.0
var slide := 0.0
## Ângulos em radianos em torno do eixo X local do osso (flexão), [agachado, deslize].
const POSE := {
	"hips": [0.0, -0.55],
	"spine": [0.3, -0.2],
	"chest": [0.12, -0.1],
	"head": [-0.25, 0.45],
	"ul.l": [-1.15, -1.0],
	"ll.l": [1.9, 0.1],
	"ft.l": [-0.75, 0.35],
	"ul.r": [-1.15, -0.45],
	"ll.r": [1.9, 2.0],
	"ft.r": [-0.75, -0.6],
}
## No ar (herói encolhido), o quadril não desce: as pernas só sobem.
var grounded := true
## Deslizando, o quadril desce além do apoio dos pés (fração da altura do quadril): senta no chão.
const SLIDE_SIT := 0.18
const NAMES := {
	"hips": ["hips", "Hips"], "spine": ["spine", "Spine"], "chest": ["chest", "Chest"], "head": ["head", "Head"],
	"ul.l": ["upperleg.l", "UpperLeg.L"], "ll.l": ["lowerleg.l", "LowerLeg.L"], "ft.l": ["foot.l", "Foot.L"],
	"ul.r": ["upperleg.r", "UpperLeg.R"], "ll.r": ["lowerleg.r", "LowerLeg.R"], "ft.r": ["foot.r", "Foot.R"],
	"toe.l": ["toes.l", "Toes.L"], "toe.r": ["toes.r", "Toes.R"],
}
## Ossos que tocam o chão (apoio).
const FEET := ["ft.l", "ft.r", "toe.l", "toe.r"]

## Tabela de ângulos em uso (POSE por padrão; dá para trocar por herói).
var table: Dictionary = POSE
var _bone := {}
var _hips_h := 1.0
var _foot_rest := 0.0

## Liga a pose ao esqueleto do herói. Devolve false se o rig não tem os ossos esperados.
static func attach(model: Node3D) -> HeroPose:
	var sks := model.find_children("*", "Skeleton3D", true, false)
	if sks.is_empty(): return null
	var sk: Skeleton3D = sks[0]
	var p := HeroPose.new()
	for k in NAMES:
		for n in NAMES[k]:
			var i := sk.find_bone(n)
			if i >= 0:
				p._bone[k] = i
				break
	if not p._bone.has("hips") or not p._bone.has("ul.l") or not p._bone.has("ll.l"): return null
	p._hips_h = maxf(0.1, sk.get_bone_global_rest(p._bone.hips).origin.y)
	p._foot_rest = INF
	for k in FEET:
		if p._bone.has(k): p._foot_rest = minf(p._foot_rest, sk.get_bone_global_rest(p._bone[k]).origin.y)
	if p._foot_rest == INF: p._foot_rest = 0.0
	sk.add_child(p)
	return p

func _process_modification() -> void:
	var sk := get_skeleton()
	if sk == null or (crouch < 0.001 and slide < 0.001): return
	var c := crouch * (1.0 - slide)
	for k in _bone:
		if not table.has(k): continue
		var a: float = table[k][0] * c + table[k][1] * slide
		if absf(a) < 1e-4: continue
		var i: int = _bone[k]
		sk.set_bone_pose_rotation(i, sk.get_bone_pose_rotation(i) * Quaternion(Vector3.RIGHT, a))
	# baixa o quadril até o pé mais baixo voltar à altura de repouso (apoio no chão, qualquer rig
	# e animação); deslizando, desce mais um pouco para sentar no chão
	var h: int = _bone.hips
	if not grounded: return
	var low := INF
	for k in FEET:
		if _bone.has(k): low = minf(low, sk.get_bone_global_pose(_bone[k]).origin.y)
	if low == INF: return
	var drop := maxf(0.0, low - _foot_rest) + SLIDE_SIT * slide * _hips_h
	var par := sk.get_bone_parent(h)
	var down := Vector3(0, -drop, 0)
	if par >= 0: down = sk.get_bone_global_pose(par).basis.inverse() * down
	sk.set_bone_pose_position(h, sk.get_bone_pose_position(h) + down)
