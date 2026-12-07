class_name Slots
extends RefCounted
## Alocador de slots para stores SoA (src/core/slots.ts).

var cap: int
var alive: PackedByteArray
var free: PackedInt32Array
var free_top := 0
## Maior índice já usado + 1 — limite de iteração.
var count := 0
var alive_count := 0

func _init(c: int) -> void:
	cap = c
	alive.resize(c)
	free.resize(c)

func alloc() -> int:
	var i: int
	if free_top > 0:
		free_top -= 1
		i = free[free_top]
	elif count < cap:
		i = count
		count += 1
	else:
		return -1
	alive[i] = 1
	alive_count += 1
	return i

func release(i: int) -> void:
	if not alive[i]: return
	alive[i] = 0
	alive_count -= 1
	free[free_top] = i
	free_top += 1

func clear() -> void:
	alive.fill(0)
	free_top = 0
	count = 0
	alive_count = 0
