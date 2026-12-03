export type Action =
  | 'jump' | 'dash' | 'interact' | 'ability' | 'pause' | 'toggleAim' | 'debug' | 'map'
  | 'pick1' | 'pick2' | 'pick3' | 'reroll' | 'skip' | 'left' | 'right' | 'confirm';

/** Ações remapeáveis (menu Configurações → Controles) e suas teclas padrão. */
export const BINDABLE = {
  up: { label: 'Mover para frente', key: 'KeyW' },
  down: { label: 'Mover para trás', key: 'KeyS' },
  left: { label: 'Mover para a esquerda', key: 'KeyA' },
  right: { label: 'Mover para a direita', key: 'KeyD' },
  jump: { label: 'Pular', key: 'Space' },
  dash: { label: 'Dash / deslizar', key: 'ShiftLeft' },
  // C e não Ctrl: no navegador, Ctrl+W fecha a aba.
  slide: { label: 'Deslizar', key: 'KeyC' },
  ability: { label: 'Habilidade', key: 'KeyF' },
  interact: { label: 'Interagir', key: 'KeyE' },
  toggleAim: { label: 'Alternar mira', key: 'KeyQ' },
  pause: { label: 'Pausar', key: 'KeyP' },
} as const;
export type BindId = keyof typeof BINDABLE;

const KEY_ACTIONS: Record<string, Action> = {
  Space: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyE: 'interact', KeyF: 'ability', KeyP: 'pause', Escape: 'pause',
  KeyQ: 'toggleAim', KeyM: 'map', F3: 'debug', Digit1: 'pick1', Digit2: 'pick2', Digit3: 'pick3', KeyR: 'reroll', KeyX: 'skip',
  ArrowLeft: 'left', ArrowRight: 'right', Enter: 'confirm',
};

const PAD_BUTTONS: [number, Action][] = [
  [0, 'jump'], [1, 'dash'], [5, 'dash'], [2, 'interact'], [4, 'ability'], [9, 'pause'], [3, 'reroll'],
  [14, 'left'], [15, 'right'],
];

/** Teclado, mouse (pointer lock) e gamepad. Ações "pressionadas" acumulam até serem consumidas. */
export class Input {
  private readonly down = new Set<string>();
  private readonly edges = new Set<Action>();
  private padPrev: boolean[] = [];
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  padLookX = 0;
  padLookY = 0;
  padMoveX = 0;
  padMoveY = 0;
  padConfirm = false;
  usingPad = false;

  /** Teclas atuais por ação remapeável. */
  readonly bind: Record<BindId, string> = Object.fromEntries(Object.entries(BINDABLE).map(([k, v]) => [k, v.key])) as Record<BindId, string>;
  private keyMap: Record<string, Action> = { ...KEY_ACTIONS };

  /** Aplica remapeamento (ação → código de tecla) e reconstrói o mapa de ações. */
  setBindings(keys: Record<string, string>): void {
    for (const id of Object.keys(BINDABLE) as BindId[]) this.bind[id] = keys[id] ?? BINDABLE[id].key;
    const map: Record<string, Action> = { ...KEY_ACTIONS };
    // remove as teclas padrão das ações remapeadas e aplica as novas
    for (const id of ['jump', 'dash', 'ability', 'interact', 'toggleAim', 'pause'] as const) {
      if (this.bind[id] !== BINDABLE[id].key) delete map[BINDABLE[id].key];
      map[this.bind[id]] = id;
    }
    this.keyMap = map;
  }

  constructor(private readonly target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.down.add(e.code);
      const a = this.keyMap[e.code];
      if (a) {
        this.edges.add(a);
        if (e.code === 'Space' || e.code === 'F3' || e.code === 'Tab') e.preventDefault();
      }
      this.usingPad = false;
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === this.target) {
        this.mouseDX += e.movementX;
        this.mouseDY += e.movementY;
      }
    });
    window.addEventListener('wheel', (e) => {
      this.wheel += Math.sign(e.deltaY);
    }, { passive: true });
  }

  get locked(): boolean {
    return document.pointerLockElement === this.target;
  }

  lock(): void {
    if (this.locked) return;
    try {
      const r = this.target.requestPointerLock() as unknown as Promise<void> | undefined;
      if (r && typeof r.catch === 'function') r.catch(() => {});
    } catch {
      /* sem pointer lock */
    }
  }

  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }

  held(code: string): boolean {
    return this.down.has(code);
  }

  /** Consome uma ação pressionada. */
  take(a: Action): boolean {
    if (!this.edges.has(a)) return false;
    this.edges.delete(a);
    return true;
  }

  peek(a: Action): boolean {
    return this.edges.has(a);
  }

  clearEdges(): void {
    this.edges.clear();
  }

  /** Eixo de movimento local (x: direita, y: frente). */
  moveAxis(): [number, number] {
    let x = 0;
    let y = 0;
    const b = this.bind;
    if (this.down.has(b.up) || this.down.has('ArrowUp')) y += 1;
    if (this.down.has(b.down) || this.down.has('ArrowDown')) y -= 1;
    if (this.down.has(b.right)) x += 1;
    if (this.down.has(b.left)) x -= 1;
    if (Math.abs(this.padMoveX) > 0.18 || Math.abs(this.padMoveY) > 0.18) {
      x = this.padMoveX;
      y = -this.padMoveY;
    }
    const l = Math.hypot(x, y);
    return l > 1 ? [x / l, y / l] : [x, y];
  }

  dashHeld(): boolean {
    return this.down.has(this.bind.dash) || this.down.has('ShiftRight') || this.padHeld(1) || this.padHeld(5);
  }

  slideHeld(): boolean {
    return this.down.has(this.bind.slide) || this.padHeld(6);
  }

  jumpHeld(): boolean {
    return this.down.has(this.bind.jump) || this.padHeld(0);
  }

  private padHeld(b: number): boolean {
    return this.padPrev[b] ?? false;
  }

  pollGamepad(): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && Array.from(pads).find((p) => p && p.connected);
    if (!gp) {
      this.padMoveX = this.padMoveY = this.padLookX = this.padLookY = 0;
      return;
    }
    const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : v);
    this.padMoveX = dz(gp.axes[0] ?? 0);
    this.padMoveY = dz(gp.axes[1] ?? 0);
    this.padLookX = dz(gp.axes[2] ?? 0);
    this.padLookY = dz(gp.axes[3] ?? 0);
    const now = gp.buttons.map((b) => b.pressed);
    for (const [idx, a] of PAD_BUTTONS) {
      if (now[idx] && !this.padPrev[idx]) {
        this.edges.add(a);
        if (idx === 0) this.edges.add('confirm');
        this.usingPad = true;
      }
    }
    this.padPrev = now;
    if (this.padMoveX || this.padMoveY || this.padLookX || this.padLookY) this.usingPad = true;
  }

  consumeMouse(): [number, number, number] {
    const r: [number, number, number] = [this.mouseDX, this.mouseDY, this.wheel];
    this.mouseDX = this.mouseDY = this.wheel = 0;
    return r;
  }
}
