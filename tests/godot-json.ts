/** Codificação de números para os JSON lidos pela versão Godot. */
/**
 * O parser de JSON do Godot não arredonda decimais corretamente (erra o último bit em ~40% dos
 * casos), então números não inteiros vão como o padrão de bits em hexadecimal ("f:3fb999999999999a")
 * e o Godot decodifica exatamente (Js.decode_tree).
 */
const bits = new DataView(new ArrayBuffer(8));
export function encNum(v: number): number | string {
  if (!Number.isFinite(v)) throw new Error(`não finito: ${v}`);
  if (Number.isInteger(v) && Math.abs(v) <= 2 ** 53 && !Object.is(v, -0)) return v;
  bits.setFloat64(0, v);
  return 'f:' + bits.getUint32(0).toString(16).padStart(8, '0') + bits.getUint32(4).toString(16).padStart(8, '0');
}
