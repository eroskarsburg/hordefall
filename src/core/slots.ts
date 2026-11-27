/** Alocador de slots para stores SoA (object pool sem alocação no loop). */
export class Slots {
  readonly alive: Uint8Array;
  private readonly free: Int32Array;
  private freeTop = 0;
  /** Maior índice já usado + 1 — limite de iteração. */
  count = 0;
  aliveCount = 0;

  constructor(readonly cap: number) {
    this.alive = new Uint8Array(cap);
    this.free = new Int32Array(cap);
  }

  alloc(): number {
    let i: number;
    if (this.freeTop > 0) i = this.free[--this.freeTop];
    else if (this.count < this.cap) i = this.count++;
    else return -1;
    this.alive[i] = 1;
    this.aliveCount++;
    return i;
  }

  release(i: number): void {
    if (!this.alive[i]) return;
    this.alive[i] = 0;
    this.aliveCount--;
    this.free[this.freeTop++] = i;
  }

  clear(): void {
    this.alive.fill(0);
    this.freeTop = 0;
    this.count = 0;
    this.aliveCount = 0;
  }
}
