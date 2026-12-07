class_name Js
## Semântica de JavaScript que a simulação usa: ToUint32, Math.round, Float32Array.

## ToUint32 (x >>> 0).
static func u32(x: float) -> int:
	if is_nan(x) or is_inf(x): return 0
	var t: float = floor(x) if x >= 0.0 else -floor(-x)
	return int(fposmod(t, 4294967296.0))

## Math.round: meio vai para +∞.
static func round(x: float) -> float:
	return floor(x + 0.5)

## Arredonda para float32 (como gravar num Float32Array e ler de volta).
static func f32(x: float) -> float:
	var a := PackedFloat32Array([x])
	return a[0]

## Math.sign
static func sign(x: float) -> float:
	return 1.0 if x > 0.0 else (-1.0 if x < 0.0 else 0.0)

## Math.hypot (2D)
static func hypot(x: float, z: float) -> float:
	return sqrt(x * x + z * z)

static func clamp(v: float, a: float, b: float) -> float:
	return a if v < a else (b if v > b else v)

## Decodifica os números exportados pelo TypeScript como "f:<16 hex>" (bits do double), em
## dicionários e listas, recursivamente. Ver tests/godot-content.parity.ts (encNum).
static func decode_tree(v: Variant) -> Variant:
	if v is String:
		if v.begins_with("f:"): return decode_num(v)
		return v
	if v is Array:
		for i in v.size(): v[i] = decode_tree(v[i])
		return v
	if v is Dictionary:
		for k in v.keys(): v[k] = decode_tree(v[k])
		return v
	return v

static func decode_num(s: String) -> float:
	var b := PackedByteArray()
	b.resize(8)
	b.encode_u32(4, s.substr(2, 8).hex_to_int())
	b.encode_u32(0, s.substr(10, 8).hex_to_int())
	return b.decode_double(0)
