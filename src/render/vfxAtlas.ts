import * as THREE from 'three';

/**
 * Atlas de arte de efeitos (VFX), desenhado proceduralmente em canvas na carga do jogo.
 * Tudo é arte original em tons de branco/cinza com alfa: a cor vem do tingimento por instância,
 * então um mesmo desenho serve a várias habilidades (runa roxa do Kael, runa dourada da Ezra...).
 */
export const CELL = {
  GLOW: 0, STAR: 1, FLAME: 2, SMOKE: 3, RUNE: 4, SKULL: 5, SLASH: 6, SHARD: 7,
  RING: 8, BUBBLES: 9, DANGER: 10, HAND: 11, FEATHER: 12, PETAL: 13, SUNBURST: 14, ORB: 15,
  SPARK: 16, CRACK: 17, EYE: 18, HEART: 19, WISP: 20, MAGNET: 21, SWIRL: 22, BLADE: 23,
  SEED: 24, HEX: 25, SCORCH: 26, BEAM: 27, CROSS: 28, MOON: 29, DOTS: 30, CLAW: 31,
} as const;

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 4;
const S = 256;
const C = S / 2;
const R = S / 2 - 12;

type Ctx = CanvasRenderingContext2D;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const W = (a: number) => `rgba(255,255,255,${a})`;
const G = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;

/** Desenha duas vezes: uma borrada (brilho) e uma nítida por cima. */
function glowPass(ctx: Ctx, blur: number, alpha: number, draw: () => void): void {
  ctx.save();
  ctx.filter = `blur(${blur}px)`;
  ctx.globalAlpha = alpha;
  draw();
  ctx.restore();
  draw();
}

function radial(ctx: Ctx, x: number, y: number, r: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function poly(ctx: Ctx, pts: number[], fill: string | CanvasGradient): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fill();
}

function cutout(ctx: Ctx, draw: () => void): void {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  draw();
  ctx.restore();
}

// ---------------------------------------------------------------- desenhos

const DRAW: ((ctx: Ctx) => void)[] = [];

// GLOW
DRAW[CELL.GLOW] = (ctx) => disc(ctx, C, C, R, radial(ctx, C, C, R, [[0, W(1)], [0.18, W(0.7)], [0.45, W(0.22)], [0.75, W(0.05)], [1, W(0)]]));

// STAR — clarão de 4 pontas + diagonais
DRAW[CELL.STAR] = (ctx) => {
  disc(ctx, C, C, R * 0.5, radial(ctx, C, C, R * 0.5, [[0, W(1)], [0.3, W(0.5)], [1, W(0)]]));
  const spike = (a: number, len: number, w: number) => {
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(a);
    const g = ctx.createLinearGradient(0, 0, 0, -len);
    g.addColorStop(0, W(1));
    g.addColorStop(1, W(0));
    poly(ctx, [0, -len, w, 0, 0, w * 2, -w, 0], g);
    ctx.restore();
  };
  ctx.save();
  ctx.filter = 'blur(1.5px)';
  for (let k = 0; k < 4; k++) spike((k * Math.PI) / 2, R, 9);
  for (let k = 0; k < 4; k++) spike((k * Math.PI) / 2 + Math.PI / 4, R * 0.5, 5);
  ctx.restore();
  disc(ctx, C, C, 10, W(1));
};

// FLAME — gota de fogo com línguas
DRAW[CELL.FLAME] = (ctx) => {
  const tongue = (dx: number, top: number, w: number, a: number) => {
    ctx.beginPath();
    ctx.moveTo(C + dx, C - top);
    ctx.bezierCurveTo(C + dx + w * 0.4, C - top * 0.4, C + dx + w, C + R * 0.25, C + dx, C + R * 0.85);
    ctx.bezierCurveTo(C + dx - w, C + R * 0.25, C + dx - w * 0.4, C - top * 0.4, C + dx, C - top);
    ctx.fillStyle = radial(ctx, C + dx, C + R * 0.4, R * 1.1, [[0, W(a)], [0.45, W(a * 0.75)], [1, W(0)]]);
    ctx.fill();
  };
  ctx.save();
  ctx.filter = 'blur(4px)';
  tongue(-R * 0.25, R * 0.45, R * 0.4, 0.55);
  tongue(R * 0.28, R * 0.55, R * 0.38, 0.55);
  tongue(0, R * 0.98, R * 0.62, 0.9);
  ctx.restore();
  ctx.save();
  ctx.filter = 'blur(2px)';
  tongue(0, R * 0.35, R * 0.3, 1);
  ctx.restore();
};

// SMOKE — nuvem
DRAW[CELL.SMOKE] = (ctx) => {
  const r = rng(3);
  ctx.save();
  ctx.filter = 'blur(6px)';
  for (let k = 0; k < 9; k++) {
    const a = r() * Math.PI * 2;
    const d = r() * R * 0.4;
    const rr = R * (0.3 + r() * 0.3);
    disc(ctx, C + Math.cos(a) * d, C + Math.sin(a) * d, rr, radial(ctx, C + Math.cos(a) * d, C + Math.sin(a) * d, rr, [[0, W(0.5)], [0.6, W(0.25)], [1, W(0)]]));
  }
  ctx.restore();
};

// RUNE — círculo mágico
DRAW[CELL.RUNE] = (ctx) => {
  const r = rng(11);
  const glyphs: number[][] = [];
  for (let k = 0; k < 18; k++) {
    const segs: number[] = [];
    const n = 2 + Math.floor(r() * 3);
    for (let s = 0; s < n; s++) segs.push(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
    glyphs.push(segs);
  }
  const draw = () => {
    ctx.strokeStyle = W(1);
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(C, C, R * 0.97, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(C, C, R * 0.8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(C, C, R * 0.42, 0, Math.PI * 2); ctx.stroke();
    // glifos entre os anéis
    ctx.lineWidth = 2.6;
    glyphs.forEach((segs, k) => {
      const a = (k / glyphs.length) * Math.PI * 2;
      const gx = C + Math.cos(a) * R * 0.885;
      const gy = C + Math.sin(a) * R * 0.885;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      for (let s = 0; s < segs.length; s += 4) {
        ctx.moveTo(segs[s] * 7, segs[s + 1] * 7);
        ctx.lineTo(segs[s + 2] * 7, segs[s + 3] * 7);
      }
      ctx.stroke();
      ctx.restore();
    });
    // hexagrama
    ctx.lineWidth = 3;
    for (let t = 0; t < 2; t++) {
      ctx.beginPath();
      for (let k = 0; k <= 3; k++) {
        const a = -Math.PI / 2 + t * Math.PI + (k * Math.PI * 2) / 3;
        const x = C + Math.cos(a) * R * 0.8;
        const y = C + Math.sin(a) * R * 0.8;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 3;
      ctx.beginPath(); ctx.arc(C + Math.cos(a) * R * 0.8, C + Math.sin(a) * R * 0.8, 9, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(C, C, R * 0.14, 0, Math.PI * 2); ctx.stroke();
  };
  glowPass(ctx, 7, 0.8, draw);
};

// SKULL — caveira (olhos vazados)
DRAW[CELL.SKULL] = (ctx) => {
  ctx.save();
  ctx.filter = 'blur(8px)';
  disc(ctx, C, C, R * 0.72, W(0.35));
  ctx.restore();
  const shade = radial(ctx, C - R * 0.2, C - R * 0.35, R * 1.2, [[0, G(255)], [0.6, G(215)], [1, G(160)]]);
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.ellipse(C, C - R * 0.12, R * 0.6, R * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(C - R * 0.36, C + R * 0.18, R * 0.72, R * 0.42, 14);
  ctx.fill();
  cutout(ctx, () => {
    ctx.fillStyle = '#000';
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(C + sx * R * 0.23, C + R * 0.02, R * 0.16, R * 0.19, sx * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    poly(ctx, [C, C + R * 0.2, C - R * 0.07, C + R * 0.34, C + R * 0.07, C + R * 0.34], '#000');
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000';
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(C + k * R * 0.12, C + R * 0.44);
      ctx.lineTo(C + k * R * 0.12, C + R * 0.6);
      ctx.stroke();
    }
  });
};

// SLASH — crescente de corte
DRAW[CELL.SLASH] = (ctx) => {
  const draw = () => {
    ctx.save();
    const g = ctx.createLinearGradient(C - R, C, C + R, C);
    g.addColorStop(0, W(1));
    g.addColorStop(1, W(0.2));
    disc(ctx, C, C, R * 0.92, g);
    cutout(ctx, () => disc(ctx, C + R * 0.3, C, R * 0.86, '#000'));
    ctx.restore();
  };
  ctx.save();
  ctx.filter = 'blur(6px)';
  ctx.globalAlpha = 0.7;
  draw();
  ctx.restore();
  draw();
};

// SHARD — cristal facetado apontando para cima
DRAW[CELL.SHARD] = (ctx) => {
  const draw = () => {
    poly(ctx, [C, C - R, C - R * 0.2, C - R * 0.2, C, C + R * 0.95], W(1));
    poly(ctx, [C, C - R, C + R * 0.2, C - R * 0.2, C, C + R * 0.95], G(190, 0.95));
    poly(ctx, [C, C - R, C - R * 0.08, C - R * 0.2, C, C + R * 0.2], W(1));
  };
  glowPass(ctx, 8, 0.7, draw);
};

// RING
DRAW[CELL.RING] = (ctx) => disc(ctx, C, C, R, radial(ctx, C, C, R, [[0, W(0)], [0.68, W(0)], [0.86, W(1)], [0.93, W(0.5)], [1, W(0)]]));

// BUBBLES — poça ácida
DRAW[CELL.BUBBLES] = (ctx) => {
  const r = rng(9);
  ctx.save();
  ctx.filter = 'blur(5px)';
  for (let k = 0; k < 14; k++) {
    const a = r() * Math.PI * 2;
    const d = r() * R * 0.55;
    const rr = R * (0.25 + r() * 0.25);
    const x = C + Math.cos(a) * d;
    const y = C + Math.sin(a) * d;
    disc(ctx, x, y, rr, radial(ctx, x, y, rr, [[0, W(0.55)], [0.7, W(0.4)], [1, W(0)]]));
  }
  ctx.restore();
  for (let k = 0; k < 30; k++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * R * 0.8;
    const x = C + Math.cos(a) * d;
    const y = C + Math.sin(a) * d;
    const rr = 4 + r() * 14;
    ctx.strokeStyle = W(0.95);
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.stroke();
    disc(ctx, x - rr * 0.35, y - rr * 0.35, rr * 0.25, W(1));
  }
};

// DANGER — sigilo de perigo (telegrafia)
DRAW[CELL.DANGER] = (ctx) => {
  disc(ctx, C, C, R, radial(ctx, C, C, R, [[0, W(0.08)], [0.7, W(0.22)], [0.95, W(0.5)], [1, W(0)]]));
  const draw = () => {
    ctx.strokeStyle = W(1);
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(C, C, R * 0.92, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 10]);
    ctx.beginPath(); ctx.arc(C, C, R * 0.6, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    for (let k = 0; k < 12; k++) {
      ctx.save();
      ctx.translate(C, C);
      ctx.rotate((k / 12) * Math.PI * 2);
      poly(ctx, [-10, -R * 0.88, 10, -R * 0.88, 0, -R * 0.66], W(1));
      ctx.restore();
    }
  };
  glowPass(ctx, 6, 0.8, draw);
};

// HAND — mão esquelética que sai da terra
DRAW[CELL.HAND] = (ctx) => {
  // desenhada em escala maior a partir da base
  ctx.translate(C, S);
  ctx.scale(1.45, 1.45);
  ctx.translate(-C, -S);
  ctx.lineCap = 'round';
  ctx.strokeStyle = G(225);
  ctx.fillStyle = G(225);
  // antebraço
  ctx.lineWidth = 26;
  ctx.beginPath(); ctx.moveTo(C - 8, S - 6); ctx.lineTo(C - 2, C + R * 0.45); ctx.stroke();
  ctx.lineWidth = 16;
  ctx.beginPath(); ctx.moveTo(C + 16, S - 6); ctx.lineTo(C + 10, C + R * 0.45); ctx.stroke();
  // palma
  ctx.beginPath(); ctx.ellipse(C, C + R * 0.3, R * 0.27, R * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  // dedos (3 falanges, garra na ponta)
  const finger = (ang: number, len: number, curl: number) => {
    let x = C + Math.sin(ang) * R * 0.2;
    let y = C + R * 0.2;
    let a = ang;
    for (let s = 0; s < 3; s++) {
      const l = len * (1 - s * 0.22);
      const nx = x + Math.sin(a) * l;
      const ny = y - Math.cos(a) * l;
      ctx.lineWidth = 13 - s * 3;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      disc(ctx, nx, ny, 8 - s * 1.5, G(245));
      x = nx; y = ny; a += curl;
    }
    poly(ctx, [x - 4, y, x + 4, y, x + Math.sin(a + curl) * 18, y - Math.cos(a + curl) * 18], G(255));
  };
  finger(-0.55, R * 0.26, 0.22);
  finger(-0.2, R * 0.31, 0.18);
  finger(0.12, R * 0.32, 0.15);
  finger(0.42, R * 0.27, 0.1);
  ctx.save();
  ctx.translate(-R * 0.05, R * 0.15);
  finger(-1.25, R * 0.2, 0.35);
  ctx.restore();
  // sombras nas juntas
  cutout(ctx, () => {
    ctx.globalAlpha = 0.35;
    disc(ctx, C - R * 0.08, C + R * 0.3, R * 0.07, '#000');
    disc(ctx, C + R * 0.1, C + R * 0.33, R * 0.06, '#000');
  });
};

// FEATHER — pena de corvo apontando para cima
DRAW[CELL.FEATHER] = (ctx) => {
  ctx.fillStyle = radial(ctx, C, C, R, [[0, W(1)], [1, W(0.7)]]);
  ctx.beginPath();
  ctx.moveTo(C, C - R);
  ctx.bezierCurveTo(C + R * 0.42, C - R * 0.5, C + R * 0.3, C + R * 0.4, C + 3, C + R * 0.7);
  ctx.lineTo(C - 3, C + R * 0.7);
  ctx.bezierCurveTo(C - R * 0.3, C + R * 0.4, C - R * 0.42, C - R * 0.5, C, C - R);
  ctx.fill();
  cutout(ctx, () => {
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    for (let k = 0; k < 14; k++) {
      const y = C - R * 0.7 + k * R * 0.1;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(C, y); ctx.lineTo(C + s * R * 0.4, y - R * 0.22); ctx.stroke();
      }
    }
  });
  ctx.strokeStyle = W(1);
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(C, C - R * 0.95); ctx.lineTo(C, S - 8); ctx.stroke();
};

// PETAL — pétala/espinho de rosa negra
DRAW[CELL.PETAL] = (ctx) => {
  const draw = () => {
    ctx.fillStyle = radial(ctx, C - R * 0.2, C - R * 0.1, R, [[0, W(1)], [1, W(0.65)]]);
    ctx.beginPath();
    ctx.moveTo(C, C - R * 0.95);
    ctx.bezierCurveTo(C + R * 0.8, C - R * 0.6, C + R * 0.6, C + R * 0.7, C, C + R * 0.9);
    ctx.bezierCurveTo(C - R * 0.3, C + R * 0.4, C - R * 0.45, C - R * 0.3, C, C - R * 0.95);
    ctx.fill();
  };
  glowPass(ctx, 5, 0.6, draw);
  cutout(ctx, () => {
    ctx.strokeStyle = '#000';
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(C, C - R * 0.8); ctx.quadraticCurveTo(C + R * 0.2, C, C, C + R * 0.8); ctx.stroke();
  });
};

// SUNBURST — raios solares (aura)
DRAW[CELL.SUNBURST] = (ctx) => {
  ctx.save();
  ctx.filter = 'blur(2px)';
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2;
    const len = R * (k % 2 ? 0.72 : 0.98);
    const w = k % 2 ? 0.05 : 0.07;
    poly(ctx, [C + Math.cos(a - w) * R * 0.2, C + Math.sin(a - w) * R * 0.2, C + Math.cos(a) * len, C + Math.sin(a) * len, C + Math.cos(a + w) * R * 0.2, C + Math.sin(a + w) * R * 0.2], W(0.85));
  }
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  disc(ctx, C, C, R, radial(ctx, C, C, R, [[0, W(1)], [0.6, W(0.7)], [1, W(0.1)]]));
  ctx.restore();
  disc(ctx, C, C, R * 0.35, radial(ctx, C, C, R * 0.35, [[0, W(0.7)], [1, W(0)]]));
  ctx.strokeStyle = W(0.9);
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(C, C, R * 0.97, 0, Math.PI * 2); ctx.stroke();
};

// ORB — núcleo de energia
DRAW[CELL.ORB] = (ctx) => {
  disc(ctx, C, C, R, radial(ctx, C, C, R, [[0, W(1)], [0.3, W(0.95)], [0.42, W(0.6)], [0.55, W(0.85)], [0.62, W(0.3)], [1, W(0)]]));
  ctx.strokeStyle = W(0.8);
  ctx.lineWidth = 4;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.arc(C, C, R * 0.45, (k * Math.PI * 2) / 3, (k * Math.PI * 2) / 3 + 1.2);
    ctx.stroke();
  }
};

// SPARK — traço fino (rastros, faíscas, raios)
DRAW[CELL.SPARK] = (ctx) => {
  ctx.save();
  ctx.translate(C, C);
  ctx.scale(0.12, 1);
  disc(ctx, 0, 0, R, radial(ctx, 0, 0, R, [[0, W(1)], [0.35, W(0.75)], [1, W(0)]]));
  ctx.restore();
};

// CRACK — rachaduras no chão
DRAW[CELL.CRACK] = (ctx) => {
  const r = rng(17);
  ctx.strokeStyle = W(1);
  ctx.lineCap = 'round';
  const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    let cx = x, cy = y;
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      a += (r() - 0.5) * 0.7;
      const nx = cx + Math.cos(a) * (len / steps);
      const ny = cy + Math.sin(a) * (len / steps);
      ctx.lineWidth = w * (1 - s / steps) + 1;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(nx, ny); ctx.stroke();
      if (depth > 0 && r() < 0.3) branch(nx, ny, a + (r() < 0.5 ? 0.8 : -0.8), len * 0.4, w * 0.5, depth - 1);
      cx = nx; cy = ny;
    }
  };
  for (let k = 0; k < 8; k++) branch(C, C, (k / 8) * Math.PI * 2 + r() * 0.4, R * (0.65 + r() * 0.3), 8, 2);
  disc(ctx, C, C, R * 0.2, radial(ctx, C, C, R * 0.2, [[0, W(1)], [1, W(0)]]));
};

// EYE — olho (semente maldita / Olho)
DRAW[CELL.EYE] = (ctx) => {
  const draw = () => {
    ctx.fillStyle = W(0.95);
    ctx.beginPath();
    ctx.moveTo(C - R * 0.95, C);
    ctx.quadraticCurveTo(C, C - R * 0.85, C + R * 0.95, C);
    ctx.quadraticCurveTo(C, C + R * 0.85, C - R * 0.95, C);
    ctx.fill();
  };
  glowPass(ctx, 8, 0.7, draw);
  cutout(ctx, () => disc(ctx, C, C, R * 0.36, '#000'));
  ctx.fillStyle = W(1);
  ctx.beginPath(); ctx.ellipse(C, C, R * 0.07, R * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = W(0.6);
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(C, C, R * 0.36, 0, Math.PI * 2); ctx.stroke();
};

// HEART — coração sombreado
DRAW[CELL.HEART] = (ctx) => {
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(C, C + R * 0.85);
    ctx.bezierCurveTo(C - R * 1.05, C + R * 0.1, C - R * 0.8, C - R * 0.85, C, C - R * 0.4);
    ctx.bezierCurveTo(C + R * 0.8, C - R * 0.85, C + R * 1.05, C + R * 0.1, C, C + R * 0.85);
  };
  ctx.save();
  ctx.filter = 'blur(10px)';
  path();
  ctx.fillStyle = W(0.5);
  ctx.fill();
  ctx.restore();
  path();
  ctx.fillStyle = radial(ctx, C - R * 0.35, C - R * 0.35, R * 1.4, [[0, G(255)], [0.35, G(220)], [0.8, G(150)], [1, G(110)]]);
  ctx.fill();
  // veias
  ctx.strokeStyle = G(120, 0.7);
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(C + R * 0.1, C - R * 0.3); ctx.quadraticCurveTo(C + R * 0.35, C, C + R * 0.15, C + R * 0.45); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(C + R * 0.25, C); ctx.lineTo(C + R * 0.45, C + R * 0.1); ctx.stroke();
  // brilho
  ctx.fillStyle = W(0.9);
  ctx.beginPath(); ctx.ellipse(C - R * 0.42, C - R * 0.32, R * 0.14, R * 0.08, -0.6, 0, Math.PI * 2); ctx.fill();
};

// WISP — alma fantasma (cabeça em cima, cauda embaixo)
DRAW[CELL.WISP] = (ctx) => {
  const draw = () => {
    const g = ctx.createLinearGradient(0, C - R * 0.7, 0, C + R);
    g.addColorStop(0, W(1));
    g.addColorStop(0.5, W(0.8));
    g.addColorStop(1, W(0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(C, C - R * 0.32, R * 0.4, Math.PI, 0);
    ctx.bezierCurveTo(C + R * 0.42, C + R * 0.2, C + R * 0.1, C + R * 0.4, C + R * 0.22, C + R * 0.95);
    ctx.bezierCurveTo(C - R * 0.05, C + R * 0.55, C - R * 0.3, C + R * 0.6, C - R * 0.15, C + R * 0.9);
    ctx.bezierCurveTo(C - R * 0.45, C + R * 0.3, C - R * 0.42, C, C - R * 0.4, C - R * 0.32);
    ctx.fill();
  };
  glowPass(ctx, 8, 0.8, draw);
  cutout(ctx, () => {
    ctx.fillStyle = '#000';
    for (const sx of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(C + sx * R * 0.15, C - R * 0.36, R * 0.075, R * 0.13, sx * -0.45, 0, Math.PI * 2); ctx.fill();
    }
    // boca de grito
    ctx.beginPath(); ctx.ellipse(C, C - R * 0.08, R * 0.07, R * 0.15, 0, 0, Math.PI * 2); ctx.fill();
  });
};

// MAGNET — ímã ritual em ferradura
DRAW[CELL.MAGNET] = (ctx) => {
  const draw = () => {
    ctx.lineWidth = R * 0.3;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = G(200);
    ctx.beginPath();
    ctx.moveTo(C - R * 0.48, C + R * 0.55);
    ctx.lineTo(C - R * 0.48, C - R * 0.05);
    ctx.arc(C, C - R * 0.05, R * 0.48, Math.PI, 0);
    ctx.lineTo(C + R * 0.48, C + R * 0.55);
    ctx.stroke();
    ctx.fillStyle = W(1);
    ctx.fillRect(C - R * 0.63, C + R * 0.5, R * 0.3, R * 0.3);
    ctx.fillRect(C + R * 0.33, C + R * 0.5, R * 0.3, R * 0.3);
  };
  glowPass(ctx, 7, 0.7, draw);
  cutout(ctx, () => {
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    for (let k = 0; k < 7; k++) {
      const a = Math.PI + (k + 0.5) * (Math.PI / 7);
      const x = C + Math.cos(a) * R * 0.48;
      const y = C - R * 0.05 + Math.sin(a) * R * 0.48;
      ctx.beginPath(); ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x, y); ctx.stroke();
    }
  });
};

// SWIRL — vórtice
DRAW[CELL.SWIRL] = (ctx) => {
  const draw = () => {
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 4; arm++) {
      for (let s = 0; s < 40; s++) {
        const t = s / 40;
        const a = arm * (Math.PI / 2) + t * Math.PI * 2.2;
        const rr = R * (0.08 + t * 0.9);
        const t2 = (s + 1) / 40;
        const a2 = arm * (Math.PI / 2) + t2 * Math.PI * 2.2;
        const rr2 = R * (0.08 + t2 * 0.9);
        ctx.strokeStyle = W(1 - t * 0.9);
        ctx.lineWidth = 12 * (1 - t) + 2;
        ctx.beginPath();
        ctx.moveTo(C + Math.cos(a) * rr, C + Math.sin(a) * rr);
        ctx.lineTo(C + Math.cos(a2) * rr2, C + Math.sin(a2) * rr2);
        ctx.stroke();
      }
    }
  };
  glowPass(ctx, 6, 0.8, draw);
  disc(ctx, C, C, R * 0.2, radial(ctx, C, C, R * 0.2, [[0, W(1)], [1, W(0)]]));
};

// BLADE — adaga apontando para cima
DRAW[CELL.BLADE] = (ctx) => {
  ctx.save();
  ctx.filter = 'blur(6px)';
  poly(ctx, [C, C - R, C + R * 0.16, C + R * 0.36, C - R * 0.16, C + R * 0.36], W(0.5));
  ctx.restore();
  poly(ctx, [C, C - R, C, C + R * 0.36, C - R * 0.13, C + R * 0.36, C - R * 0.12, C - R * 0.45], G(255));
  poly(ctx, [C, C - R, C + R * 0.12, C - R * 0.45, C + R * 0.13, C + R * 0.36, C, C + R * 0.36], G(185));
  cutout(ctx, () => {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#000';
    ctx.fillRect(C - 2.5, C - R * 0.6, 5, R * 0.9);
  });
  ctx.fillStyle = G(150);
  ctx.beginPath(); ctx.roundRect(C - R * 0.3, C + R * 0.36, R * 0.6, R * 0.09, 5); ctx.fill();
  ctx.fillStyle = G(110);
  ctx.fillRect(C - R * 0.06, C + R * 0.45, R * 0.12, R * 0.38);
  disc(ctx, C, C + R * 0.88, R * 0.09, G(170));
};

// SEED — semente espinhosa
DRAW[CELL.SEED] = (ctx) => {
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    poly(ctx, [C + Math.cos(a - 0.18) * R * 0.4, C + Math.sin(a - 0.18) * R * 0.4, C + Math.cos(a) * R * 0.9, C + Math.sin(a) * R * 0.9, C + Math.cos(a + 0.18) * R * 0.4, C + Math.sin(a + 0.18) * R * 0.4], G(170));
  }
  disc(ctx, C, C, R * 0.48, radial(ctx, C - R * 0.15, C - R * 0.15, R * 0.6, [[0, G(255)], [0.7, G(190)], [1, G(120)]]));
  ctx.strokeStyle = W(1);
  ctx.lineWidth = 4;
  ctx.save();
  ctx.filter = 'blur(2px)';
  ctx.beginPath(); ctx.moveTo(C - R * 0.3, C - R * 0.1); ctx.lineTo(C - R * 0.05, C + R * 0.05); ctx.lineTo(C + R * 0.1, C - R * 0.2); ctx.lineTo(C + R * 0.32, C + R * 0.1); ctx.stroke();
  ctx.restore();
};

// HEX — escudo hexagonal
DRAW[CELL.HEX] = (ctx) => {
  const hs = 26;
  ctx.strokeStyle = W(1);
  ctx.lineWidth = 3;
  for (let q = -6; q <= 6; q++) {
    for (let rr = -6; rr <= 6; rr++) {
      const x = C + hs * 1.5 * q;
      const y = C + hs * Math.sqrt(3) * (rr + q / 2);
      if (Math.hypot(x - C, y - C) > R * 0.95) continue;
      ctx.beginPath();
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const px = x + Math.cos(a) * hs * 0.92;
        const py = y + Math.sin(a) * hs * 0.92;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.fillStyle = W(0.08);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  disc(ctx, C, C, R, radial(ctx, C, C, R, [[0, W(0.25)], [0.75, W(0.6)], [0.95, W(1)], [1, W(0)]]));
  ctx.restore();
};

// SCORCH — mancha queimada / sangue no chão
DRAW[CELL.SCORCH] = (ctx) => {
  const r = rng(26);
  ctx.save();
  ctx.filter = 'blur(3px)';
  for (let k = 0; k < 22; k++) {
    const a = r() * Math.PI * 2;
    const d = Math.pow(r(), 0.7) * R * 0.75;
    const rr = R * (0.08 + r() * 0.22) * (1 - d / R);
    disc(ctx, C + Math.cos(a) * d, C + Math.sin(a) * d, rr + 4, W(0.85));
  }
  ctx.restore();
  disc(ctx, C, C, R * 0.5, radial(ctx, C, C, R * 0.5, [[0, W(0.9)], [1, W(0)]]));
};

// BEAM — feixe (comprimento no eixo vertical)
DRAW[CELL.BEAM] = (ctx) => {
  const g = ctx.createLinearGradient(C - R, 0, C + R, 0);
  g.addColorStop(0, W(0));
  g.addColorStop(0.3, W(0.25));
  g.addColorStop(0.45, W(0.85));
  g.addColorStop(0.5, W(1));
  g.addColorStop(0.55, W(0.85));
  g.addColorStop(0.7, W(0.25));
  g.addColorStop(1, W(0));
  ctx.fillStyle = g;
  ctx.fillRect(C - R, 6, R * 2, S - 12);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const v = ctx.createLinearGradient(0, 6, 0, S - 6);
  v.addColorStop(0, W(0));
  v.addColorStop(0.06, W(1));
  v.addColorStop(0.94, W(1));
  v.addColorStop(1, W(0));
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();
};

// CROSS — cruz sagrada com halo
DRAW[CELL.CROSS] = (ctx) => {
  ctx.strokeStyle = W(0.6);
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(C, C - R * 0.25, R * 0.42, 0, Math.PI * 2); ctx.stroke();
  const draw = () => {
    poly(ctx, [C - R * 0.09, C - R * 0.95, C + R * 0.09, C - R * 0.95, C + R * 0.06, C + R * 0.95, C - R * 0.06, C + R * 0.95], W(1));
    poly(ctx, [C - R * 0.6, C - R * 0.34, C + R * 0.6, C - R * 0.34, C + R * 0.55, C - R * 0.18, C - R * 0.55, C - R * 0.18], W(1));
  };
  glowPass(ctx, 8, 0.9, draw);
};

// MOON — lua crescente
DRAW[CELL.MOON] = (ctx) => {
  ctx.save();
  const layer = document.createElement('canvas');
  layer.width = layer.height = S;
  const l = layer.getContext('2d')!;
  disc(l, C, C, R * 0.85, radial(l, C - R * 0.3, C, R * 1.2, [[0, W(1)], [1, W(0.75)]]));
  l.globalCompositeOperation = 'destination-out';
  disc(l, C + R * 0.38, C - R * 0.12, R * 0.78, '#000');
  ctx.save();
  ctx.filter = 'blur(10px)';
  ctx.globalAlpha = 0.8;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
};

// DOTS — poeira brilhante
DRAW[CELL.DOTS] = (ctx) => {
  const r = rng(30);
  for (let k = 0; k < 26; k++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * R * 0.85;
    const rr = 3 + r() * 9;
    const x = C + Math.cos(a) * d;
    const y = C + Math.sin(a) * d;
    disc(ctx, x, y, rr * 2, radial(ctx, x, y, rr * 2, [[0, W(1)], [0.3, W(0.7)], [1, W(0)]]));
  }
};

// CLAW — três garras
DRAW[CELL.CLAW] = (ctx) => {
  const draw = () => {
    for (let k = -1; k <= 1; k++) {
      ctx.save();
      ctx.translate(C + k * R * 0.32, C);
      ctx.rotate(0.25);
      ctx.fillStyle = W(1);
      ctx.beginPath();
      ctx.moveTo(0, -R * 0.9);
      ctx.quadraticCurveTo(R * 0.16, 0, 0, R * 0.9);
      ctx.quadraticCurveTo(R * 0.05, 0, 0, -R * 0.9);
      ctx.fill();
      ctx.restore();
    }
  };
  glowPass(ctx, 6, 0.8, draw);
};

let cached: { tex: THREE.CanvasTexture; canvas: HTMLCanvasElement } | null = null;

/** Gera (uma vez) o atlas de VFX. */
export function vfxAtlas(): { tex: THREE.CanvasTexture; canvas: HTMLCanvasElement } {
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = S * ATLAS_COLS;
  canvas.height = S * ATLAS_ROWS;
  const ctx = canvas.getContext('2d')!;
  DRAW.forEach((fn, i) => {
    if (!fn) return;
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    ctx.save();
    ctx.translate(col * S, row * S);
    ctx.beginPath();
    ctx.rect(0, 0, S, S);
    ctx.clip();
    fn(ctx);
    ctx.restore();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  cached = { tex, canvas };
  return cached;
}
