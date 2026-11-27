/**
 * Grade de hash espacial reconstruída a cada tick (counting sort, sem alocação).
 * Consultas devolvem candidatos; o chamador faz o teste fino de distância.
 */
export class SpatialHash {
  readonly cols: number;
  readonly rows: number;
  private readonly cellStart: Int32Array;
  private readonly cursor: Int32Array;
  private readonly items: Int32Array;
  private readonly cellOf: Int32Array;
  private readonly inv: number;

  constructor(
    readonly cellSize: number,
    readonly minX: number,
    readonly minZ: number,
    width: number,
    depth: number,
    capacity: number,
  ) {
    this.cols = Math.ceil(width / cellSize);
    this.rows = Math.ceil(depth / cellSize);
    const cells = this.cols * this.rows;
    this.cellStart = new Int32Array(cells + 1);
    this.cursor = new Int32Array(cells + 1);
    this.items = new Int32Array(capacity);
    this.cellOf = new Int32Array(capacity);
    this.inv = 1 / cellSize;
  }

  private cellIndex(x: number, z: number): number {
    let cx = Math.floor((x - this.minX) * this.inv);
    let cz = Math.floor((z - this.minZ) * this.inv);
    if (cx < 0) cx = 0;
    else if (cx >= this.cols) cx = this.cols - 1;
    if (cz < 0) cz = 0;
    else if (cz >= this.rows) cz = this.rows - 1;
    return cz * this.cols + cx;
  }

  build(count: number, xs: Float32Array, zs: Float32Array, alive: Uint8Array): void {
    const start = this.cellStart;
    start.fill(0);
    for (let i = 0; i < count; i++) {
      if (!alive[i]) {
        this.cellOf[i] = -1;
        continue;
      }
      const c = this.cellIndex(xs[i], zs[i]);
      this.cellOf[i] = c;
      start[c + 1]++;
    }
    for (let c = 1; c < start.length; c++) start[c] += start[c - 1];
    this.cursor.set(start);
    for (let i = 0; i < count; i++) {
      const c = this.cellOf[i];
      if (c < 0) continue;
      this.items[this.cursor[c]++] = i;
    }
  }

  /** Preenche `out` com índices nas células que tocam o círculo; retorna a quantidade. */
  query(x: number, z: number, r: number, out: Int32Array): number {
    const x0 = Math.max(0, Math.floor((x - r - this.minX) * this.inv));
    const x1 = Math.min(this.cols - 1, Math.floor((x + r - this.minX) * this.inv));
    const z0 = Math.max(0, Math.floor((z - r - this.minZ) * this.inv));
    const z1 = Math.min(this.rows - 1, Math.floor((z + r - this.minZ) * this.inv));
    let n = 0;
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const c = cz * this.cols + cx;
        const end = this.cellStart[c + 1];
        for (let k = this.cellStart[c]; k < end; k++) {
          if (n >= out.length) return n;
          out[n++] = this.items[k];
        }
      }
    }
    return n;
  }
}
