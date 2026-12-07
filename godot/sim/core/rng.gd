class_name Rng
extends RefCounted
## RNG determinístico (mulberry32), igual a src/core/rng.ts. Mesma seed => mesma sequência.

const U32 := 0xFFFFFFFF

var s: int = 0

func _init(seed: float = 0.0) -> void:
	s = Js.u32(seed)

var state: int:
	get: return s
	set(v): s = Js.u32(v)

## Math.imul(a, b) com resultado em [0, 2^32).
static func imul(a: int, b: int) -> int:
	a &= U32
	b &= U32
	return ((a * (b & 0xFFFF)) + (((a * (b >> 16)) & 0xFFFF) << 16)) & U32

func next() -> float:
	s = (s + 0x6d2b79f5) & U32
	var t: int = s
	t = imul(t ^ (t >> 15), t | 1)
	t = (t ^ ((t + imul(t ^ (t >> 7), t | 61)) & U32)) & U32
	return float((t ^ (t >> 14)) & U32) / 4294967296.0

func range_f(a: float, b: float) -> float:
	return a + (b - a) * next()

## Inteiro em [a, b] (inclusivo).
func int_in(a: int, b: int) -> int:
	return a + int(floor(next() * (b - a + 1)))

func chance(p: float) -> bool:
	return next() < p

func pick(arr: Array) -> Variant:
	return arr[int(floor(next() * arr.size()))]

## Embaralha in-place (Fisher-Yates).
func shuffle(arr: Array) -> Array:
	var i := arr.size() - 1
	while i > 0:
		var j := int(floor(next() * (i + 1)))
		var t = arr[i]
		arr[i] = arr[j]
		arr[j] = t
		i -= 1
	return arr

## Índice sorteado proporcional aos pesos; -1 se todos forem <= 0. `r` em [0,1).
static func weighted_index(weights: Array, r: float) -> int:
	var total := 0.0
	for w in weights:
		if w > 0: total += w
	if total <= 0: return -1
	var acc := r * total
	for i in weights.size():
		var w: float = weights[i]
		if w <= 0: continue
		acc -= w
		if acc < 0: return i
	var k := weights.size() - 1
	while k >= 0:
		if weights[k] > 0: return k
		k -= 1
	return -1

## FNV-1a sobre as unidades UTF-16 (como String.charCodeAt).
static func hash_string(str: String) -> int:
	var h := 2166136261
	var u := str.to_utf16_buffer()
	for i in range(0, u.size(), 2):
		h ^= u[i] | (u[i + 1] << 8)
		h = imul(h, 16777619)
	return h & U32
