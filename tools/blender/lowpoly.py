"""
Heróis low-poly por anéis (estilo "box modeling" facetado): cada parte do corpo é uma sequência de
seções de poucos lados (8 por padrão) ligadas entre si. Roupas são volumes próprios por cima
(camisa, calça com barra, sapato), como nas referências de personagens low-poly.

    python tools/blender/lowpoly.py -- <heroi> <saida.glb> [--render prefixo]

Usa o esqueleto em proporções reais de bodybase.py (7,5 cabeças, 2,3 de altura).
Eixos do Blender: +Z cima, −Y frente, +X esquerda do personagem. Pose de repouso em T.
"""
import math
import sys

import bpy
import bmesh
from mathutils import Vector, Matrix

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import heroforge as hf  # noqa: E402
import bodybase as bb  # noqa: E402

J = bb.J
SIDES = 8


# ---------------------------------------------------------------- anéis e loft

def frame(axis):
    """Base (u, v) perpendicular ao eixo; u fica o mais perto possível de +X ou −Y."""
    n = Vector(axis).normalized()
    ref = Vector((0, -1, 0)) if abs(n.z) > 0.7 else Vector((0, 0, 1))
    u = n.cross(ref).normalized()
    v = n.cross(u).normalized()
    return u, v


def ring(c, axis, rx, ry, sides=SIDES, off=None, twist=None):
    """Seção elíptica: rx no eixo u, ry no eixo v. `off(i, ang)` desloca vértices (forma)."""
    u, v = frame(axis)
    t = math.pi / sides if twist is None else twist
    pts = []
    for i in range(sides):
        a = t + 2 * math.pi * i / sides
        p = Vector(c) + u * (math.cos(a) * rx) + v * (math.sin(a) * ry)
        if off:
            p += off(i, a, u, v)
        pts.append(p)
    return pts


def loft(name, rings, color, cap0=True, cap1=True, point0=None, point1=None):
    """Liga os anéis em faixas de quads; tampa as pontas (ou fecha num ponto)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(rings[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    for ring_v, cap, point, rev in ((vs[0], cap0, point0, True), (vs[-1], cap1, point1, False)):
        if point is not None:
            pv = bm.verts.new(Vector(point))
            for i in range(n):
                f = (ring_v[i], ring_v[(i + 1) % n], pv)
                bm.faces.new(f[::-1] if not rev else f)
        elif cap:
            f = bm.faces.new(ring_v[::-1] if rev else ring_v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(color)
    for p in me.polygons:
        p.use_smooth = True  # normais suaves no arquivo (contorno sem fendas); o jogo desenha chapado
    return ob


def box_mesh(name, verts_fn, color):
    """Malha a partir de uma lista de faces (cada face = lista de pontos)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    cache = {}

    def v(p):
        k = tuple(round(x, 5) for x in p)
        if k not in cache:
            cache[k] = bm.verts.new(p)
        return cache[k]
    for face in verts_fn():
        bm.faces.new([v(p) for p in face])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(color)
    return ob


def slab(name, face, inward, color):
    """Placa fechada (prisma fino): `face` é a face da frente, `inward` empurra o verso para dentro.
    Peças fechadas têm normais coerentes, então o contorno não vira borrão preto."""
    face = [Vector(p) for p in face]
    back = [p + Vector(inward) for p in face]
    n = len(face)

    def faces():
        out = [tuple(face), tuple(back[::-1])]
        for i in range(n):
            j = (i + 1) % n
            out.append((face[j], face[i], back[i], back[j]))
        return out
    return box_mesh(name, faces, color)


# ---------------------------------------------------------------- partes

def limb(name, pts, radii, color, sides=SIDES, cap0=True, cap1=True, flat=1.0):
    """Membro: anéis em cada ponto (pts) com raio (r ou (rx, ry)); eixo pela direção local."""
    rings = []
    for i, (p, r) in enumerate(zip(pts, radii)):
        a = Vector(pts[min(i + 1, len(pts) - 1)]) - Vector(pts[max(i - 1, 0)])
        rx, ry = (r, r * flat) if not isinstance(r, tuple) else r
        rings.append(ring(p, a, rx, ry, sides))
    return loft(name, rings, color, cap0, cap1)


def torso(name, sections, color, cap0=True, cap1=True, point1=None, sides=SIDES):
    """Tronco vertical: (z, rx, ry, dy) por seção; dy empurra a seção para frente/trás."""
    rings = [ring((0, dy, z), (0, 0, 1), rx, ry, sides) for z, rx, ry, dy in sections]
    return loft(name, rings, color, cap0, cap1, point1=point1)


def shoe(name, ankle, color, length=0.3, width=0.12, height=0.1, sole=None, k=1.0):
    """Sapato: anéis do calcanhar à ponta (eixo −Y), bico arredondado e sola mais escura."""
    x, y, z = ankle
    secs = [  # (y relativo, meia-largura, altura de cima, altura de baixo)
        (0.08, 0.05, 0.08, 0.0),
        (0.045, 0.06, 0.11, 0.0),
        (-0.05, 0.066, 0.09, 0.0),
        (-0.16, 0.068, 0.07, 0.0),
        (-0.25, 0.058, 0.05, 0.0),
        (-0.29, 0.035, 0.03, 0.0),
    ]
    rings = []
    for dy, hw, top, bot in secs:
        pts = []
        for i in range(SIDES):
            a = math.pi / SIDES + 2 * math.pi * i / SIDES
            cx, cz = math.cos(a), math.sin(a)
            zz = (bot + (top - bot) * (cz * 0.5 + 0.5)) * k
            pts.append(Vector((x + cx * hw * k, y + dy * k, zz)))
        rings.append(pts)
    return loft(name, rings, color)


def hand(name, wrist, side, skin, k=1.0, thick=1.0):
    """Mão relaxada (pose em T, palma para baixo): palma, dedos juntos levemente curvados para
    baixo e polegar rente ao lado da palma, sem apontar para fora."""
    sx = side
    x, y, z = wrist
    secs = [  # distância do pulso, meia-largura (Y), meia-espessura (Z), queda (Z)
        (0.0, 0.036, 0.026, 0.0),
        (0.035, 0.046, 0.024, 0.0),
        (0.08, 0.048, 0.02, -0.004),   # nós dos dedos
        (0.12, 0.045, 0.016, -0.014),
        (0.155, 0.04, 0.012, -0.03),   # pontas dos dedos, curvadas para baixo
    ]
    rings = [ring((x + sx * d * k, y, z + dz * k), (sx, 0.0, dz * 2.5 if i else 0.0), ry * k, rz * k * thick, 6) for i, (d, ry, rz, dz) in enumerate(secs)]
    ob = loft(name, rings, skin)
    th = limb(name + '_thumb', [(x + sx * 0.025 * k, y - 0.032 * k, z - 0.004), (x + sx * 0.055 * k, y - 0.046 * k, z - 0.012 * k), (x + sx * 0.08 * k, y - 0.046 * k, z - 0.02 * k)], [0.016 * k, 0.014 * k, 0.011 * k], skin, 6)
    return [ob, th]


def head(skin, brows, eyes, mouth, hair=None, jaw=1.0):
    """Cabeça low-poly por anéis (queixo → topo), nariz em cunha, orelhas, olhos e boca chapados.
    `jaw` alarga queixo e mandíbula (rosto mais quadrado)."""
    hz = J['neck']
    secs = [  # z relativo, rx, ry, dy
        (0.085, 0.034 * jaw, 0.03, -0.058),  # ponta do queixo
        (0.115, 0.06 * jaw, 0.058, -0.042),  # queixo
        (0.15, 0.072 * jaw, 0.078, -0.022),  # boca
        (0.195, 0.078, 0.09, -0.01),         # maçãs
        (0.235, 0.08, 0.094, 0.0),           # olhos
        (0.285, 0.079, 0.094, 0.006),        # testa
        (0.325, 0.066, 0.08, 0.01),          # alto da cabeça
    ]
    rings = [ring((0, dy, hz + z), (0, 0, 1), rx, ry, 10) for z, rx, ry, dy in secs]
    parts = [loft('Head', rings, skin, point1=(0, 0.012, hz + 0.35))]
    parts.append(limb('Neck', [(0, 0.012, hz - 0.08), (0, 0.014, hz + 0.02), (0, 0.004, hz + 0.13)], [0.066, 0.062, 0.058], skin))
    nz, ny = hz + 0.21, -0.1

    def nose():
        tip, top = Vector((0, ny - 0.036, nz - 0.018)), Vector((0, ny + 0.002, nz + 0.04))
        l, r = Vector((0.021, ny + 0.0, nz - 0.026)), Vector((-0.021, ny + 0.0, nz - 0.026))
        return [(top, l, tip), (top, tip, r), (l, r, tip)]
    parts.append(box_mesh('Nose', nose, skin))
    for s in (-1, 1):
        parts.append(limb('Ear', [(s * 0.075, 0.012, hz + 0.2), (s * 0.09, 0.018, hz + 0.21)], [(0.02, 0.034), (0.016, 0.03)], skin, 6))

    def plate(name, cx, cy, cz, w, h, tilt, m):
        c, d = Vector((cx, cy - 0.004, cz)), Vector((0, 0.012, 0))
        dx = Vector((w * math.cos(tilt), 0, w * math.sin(tilt)))
        dz = Vector((0, 0, h))
        return slab(name, [c - dx - dz, c + dx - dz, c + dx + dz, c - dx + dz], d, m)
    for s in (-1, 1):
        parts.append(plate('Eye', s * 0.035, -0.093, hz + 0.232, 0.013, 0.007, -s * 0.08, eyes))
        parts.append(plate('Brow', s * 0.038, -0.096, hz + 0.255, 0.026, 0.009, -s * 0.12, brows))
    parts.append(plate('Mouth', 0, -0.088, hz + 0.152, 0.024, 0.0045, 0, mouth))
    return parts


HEAD_SCALE = 1.12


def scale_head(obs):
    """Escala cabeça/cabelo em torno da base do pescoço (proporção real com o resto)."""
    P = Vector((0, 0, J['neck']))
    # escala e desce um pouco (pescoço mais curto: o queixo fica perto da gola)
    M = Matrix.Translation(P + Vector((0, 0, -0.035))) @ Matrix.Scale(HEAD_SCALE, 4) @ Matrix.Translation(-P)
    for o in obs:
        if o.name.startswith('Neck'):
            continue
        o.data.transform(M)


# ---------------------------------------------------------------- Renato (folha de modelo)

# Proporções medidas na folha de modelo (575 px → 2,3 u): cabeça grande (~1/5,2), tronco largo,
# cinto a 50%, virilha a 43%, joelho a 23%, braços longos (pulso na altura da virilha em pose A),
# pernas grossas e retas, sapatos grandes.
RENATO_J = {
    'hips': 1.0, 'hipjoint': 1.06, 'hip_x': 0.165, 'knee': 0.54, 'ankle': 0.14,
    'spine': 1.2, 'chest': 1.45, 'neck': 1.8, 'shoulder': 1.72, 'shoulder_x': 0.31,
    'humerus': 0.35, 'forearm': 0.31, 'hand': 0.2,
}


def _jitter_colors(ob, amount=0.07, seed=7):
    """Cor por face levemente variada: o sombreado "pintado" das faces chapadas da referência."""
    import random
    rnd = random.Random(seed)
    me = ob.data
    attr = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    me.color_attributes.active_color = attr
    for poly in me.polygons:
        k = 1 - amount + rnd.random() * amount * 1.6
        for li in poly.loop_indices:
            attr.data[li].color = (k, k, k, 1)


def _curl(name, c, r, mat, seed):
    """Cacho: icosfera baixa com vértices sacudidos (volume crespo facetado)."""
    import random
    rnd = random.Random(seed)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=r, location=c)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (1.2, 1.25, 0.72)  # ondas achatadas, não espetadas
    for v in ob.data.vertices:
        v.co *= 0.94 + rnd.random() * 0.12
    ob.data.materials.append(mat)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return ob


def renato():
    """Renato Clark Gaucho, como na folha de modelo: low-poly facetado, sem contorno; camisa social
    azul-clara folgada de manga comprida com punho, gola grande aberta em V, corrente de ouro, cinto
    preto com fivela prateada, calça azul-marinho larga e reta, sapatos pretos grandes, cabelo
    grisalho crespo e volumoso, rosto marcado (sobrancelhas grossas, nariz forte, vincos)."""
    import random
    SKIN = hf.mat('skin', 0xc89070, 0.75)
    SKIN_D = hf.mat('skin_d', 0xa06c50, 0.8)
    SHIRT = hf.mat('shirt', 0xa9c3ea, 0.75)
    SHIRT_L = hf.mat('shirt_l', 0xc4d6f2, 0.75)
    SHIRT_D = hf.mat('shirt_d', 0x8daad6, 0.75)
    PANTS = hf.mat('pants', 0x27324f, 0.85)
    SHOES = hf.mat('shoes', 0x1a1a1c, 0.35)
    BELT = hf.mat('belt', 0x141312, 0.5)
    METAL = hf.mat('metal', 0xcfd2d8, 0.3)
    GOLD = hf.mat('gold', 0xd9a83a, 0.3)
    HAIRS = [hf.mat(f'hair{i}', c, 0.85) for i, c in enumerate((0xbfc0c3, 0x9a9b9f, 0xdedfe2, 0x85868a))]
    BROW = hf.mat('brow', 0x4a4644, 0.9)
    EYE = hf.mat('eye', 0x1c1412, 0.4)
    obs = []
    # ---- camisa folgada (pendente sobre o cinto)
    obs.append(torso('Shirt', [
        (1.1, 0.24, 0.175, 0.0), (1.25, 0.248, 0.18, -0.006), (1.4, 0.275, 0.19, -0.012),
        (1.55, 0.31, 0.198, -0.014), (1.66, 0.335, 0.196, -0.01), (1.745, 0.32, 0.178, 0.0),
        (1.81, 0.22, 0.14, 0.006), (1.86, 0.11, 0.105, 0.012),
    ], SHIRT, sides=10))
    # placa da camisa (botões escondidos)
    obs.append(slab('Placket', [(-0.022, -0.2, 1.62), (0.022, -0.2, 1.62), (0.022, -0.186, 1.13), (-0.022, -0.186, 1.13)], (0, 0.016, 0), SHIRT_D))
    # gola grande aberta e decote em V com a corrente
    for sx in (-1, 1):
        obs.append(slab('Collar', [(sx * 0.08, -0.04, 1.92), (sx * 0.21, -0.07, 1.79), (sx * 0.16, -0.2, 1.68), (sx * 0.04, -0.205, 1.6)], (0, 0.022, -0.01), SHIRT_L))
    obs.append(slab('Vneck', [(-0.085, -0.19, 1.79), (0.085, -0.19, 1.79), (0, -0.205, 1.6)], (0, 0.03, 0), SKIN))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.085, minor_radius=0.007, major_segments=14, minor_segments=3, location=(0, -0.13, 1.79), rotation=(math.radians(55), 0, 0))
    ch = bpy.context.active_object
    ch.name = 'Chain'
    ch.scale = (1, 1.35, 1)
    ch.data.materials.append(GOLD)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obs.append(ch)
    # ---- mangas compridas folgadas com punho, mãos grandes
    sh = J['shoulder']
    for sx in (-1, 1):
        x0 = sx * J['shoulder_x']
        e = x0 + sx * J['humerus']
        w = e + sx * J['forearm']
        obs.append(limb('Sleeve', [
            (x0 - sx * 0.07, 0, sh - 0.03), (x0 + sx * 0.06, 0, sh - 0.01), (x0 + sx * 0.2, 0, sh), (e, 0.006, sh),
            (e + sx * 0.18, 0.003, sh), (w - sx * 0.05, 0, sh),
        ], [(0.14, 0.13), (0.145, 0.135), 0.13, 0.115, 0.108, 0.1], SHIRT, sides=8))
        obs.append(limb('Cuff', [(w - sx * 0.07, 0, sh), (w - sx * 0.01, 0, sh)], [0.102, 0.102], SHIRT_L, 8))
        obs += hand('Hand', (w - sx * 0.01, 0, sh - 0.005), sx, SKIN, k=1.5, thick=2.5)
    # ---- calça larga e reta, cinto com fivela
    obs.append(torso('Hips', [(1.18, 0.24, 0.174, 0.0), (1.08, 0.27, 0.186, 0.006), (0.98, 0.31, 0.18, 0.012), (0.9, 0.27, 0.15, 0.012)], PANTS, sides=10))
    obs.append(torso('Belt', [(1.12, 0.246, 0.18, 0.0), (1.185, 0.246, 0.18, 0.0)], BELT, cap0=False, cap1=False, sides=10))
    obs.append(limb('Buckle', [(0, -0.178, 1.152), (0, -0.196, 1.152)], [(0.05, 0.032), (0.05, 0.032)], METAL, 4))
    for sx in (-1, 1):
        x = sx * J['hip_x']
        obs.append(limb('Leg', [
            (x * 1.0, 0.0, 1.06), (x * 1.04, -0.006, 0.82), (x * 1.02, -0.012, J['knee']), (x * 1.04, -0.006, 0.32), (x * 1.06, 0.0, 0.17),
        ], [(0.172, 0.165), (0.168, 0.16), (0.155, 0.15), (0.15, 0.148), (0.152, 0.15)], PANTS, sides=8))
        sh_ob = shoe('Shoe', (x * 1.08, 0.0, 0.0), SHOES, k=1.6)
        # bicos levemente para fora, como na folha
        sh_ob.data.transform(Matrix.Translation((x * 1.08, 0, 0)) @ Matrix.Rotation(math.radians(-7 * sx), 4, 'Z') @ Matrix.Translation((-x * 1.08, 0, 0)))
        obs.append(sh_ob)
    # ---- pescoço grosso e cabeça grande de rosto marcado
    hz = J['neck']
    obs.append(limb('Neck', [(0, 0.015, hz - 0.08), (0, 0.016, hz + 0.04), (0, 0.006, hz + 0.14)], [0.092, 0.088, 0.085], SKIN))
    secs = [  # z relativo, rx, ry, dy — rosto largo e queixo forte
        (0.06, 0.072, 0.058, -0.095), (0.095, 0.13, 0.108, -0.058), (0.15, 0.142, 0.134, -0.034),
        (0.205, 0.147, 0.148, -0.02), (0.26, 0.146, 0.152, -0.01), (0.32, 0.138, 0.147, 0.0), (0.37, 0.112, 0.124, 0.01),
    ]
    hh = hz - 0.075  # cabeça mais baixa: pescoço curto, quase escondido pela gola
    obs.append(loft('Head', [ring((0, dy, hh + z), (0, 0, 1), rx, ry, 12) for z, rx, ry, dy in secs], SKIN, point1=(0, 0.015, hh + 0.4)))
    fy = -0.162  # plano do rosto

    def face_slab(name, pts, m, depth=0.018):
        return slab(name, [(x, y, hh + z) for x, y, z in pts], (0, depth, 0), m)
    nz = 0.215
    obs.append(box_mesh('Nose', lambda: [
        (Vector((0, fy + 0.005, hh + 0.29)), Vector((0.034, fy + 0.012, hh + nz - 0.02)), Vector((0, fy - 0.052, hh + nz - 0.01))),
        (Vector((0, fy + 0.005, hh + 0.29)), Vector((0, fy - 0.052, hh + nz - 0.01)), Vector((-0.034, fy + 0.012, hh + nz - 0.02))),
        (Vector((0.034, fy + 0.012, hh + nz - 0.02)), Vector((-0.034, fy + 0.012, hh + nz - 0.02)), Vector((0, fy - 0.052, hh + nz - 0.01))),
    ], SKIN))
    for sx in (-1, 1):
        # sobrancelhas grossas, caídas para fora; olhos fundos; vincos e olheiras
        obs.append(face_slab('Brow', [(sx * 0.02, fy - 0.004, 0.292), (sx * 0.1, fy + 0.014, 0.282), (sx * 0.098, fy + 0.014, 0.264), (sx * 0.022, fy - 0.004, 0.276)], BROW))
        obs.append(face_slab('Socket', [(sx * 0.025, fy + 0.002, 0.27), (sx * 0.09, fy + 0.014, 0.265), (sx * 0.085, fy + 0.012, 0.24), (sx * 0.03, fy + 0.002, 0.243)], SKIN_D, 0.01))
        obs.append(face_slab('Eye', [(sx * 0.038, fy - 0.002, 0.258), (sx * 0.074, fy + 0.006, 0.256), (sx * 0.072, fy + 0.006, 0.247), (sx * 0.04, fy - 0.002, 0.248)], EYE, 0.01))
        obs.append(face_slab('Crease', [(sx * 0.038, fy + 0.006, 0.2), (sx * 0.046, fy + 0.012, 0.2), (sx * 0.06, fy + 0.026, 0.14), (sx * 0.052, fy + 0.022, 0.14)], SKIN_D, 0.01))
        obs.append(limb('Ear', [(sx * 0.14, 0.02, hh + 0.21), (sx * 0.16, 0.026, hh + 0.22)], [(0.026, 0.05), (0.02, 0.042)], SKIN, 6))
    obs.append(face_slab('Mouth', [(-0.04, fy + 0.03, 0.152), (0.04, fy + 0.03, 0.152), (0.036, fy + 0.03, 0.143), (-0.036, fy + 0.03, 0.143)], SKIN_D, 0.012))
    # ---- cabelo grisalho: touca em anéis com ondas (facetada como na folha), topete para cima
    def wave(seed, amp):
        def f(i, a, u, v):
            front = max(0.0, -math.sin(a))
            lump = amp * (0.6 * math.sin(3 * a + seed) + 0.4 * math.sin(5 * a + 2 * seed))
            radial = (u * math.cos(a) + v * math.sin(a)).normalized()
            return radial * lump + Vector((0, -0.01 * front, 0.03 * front))
        return f
    obs.append(loft('Hair', [
        ring((0, 0.03, hh + 0.27), (0, 0, 1), 0.152, 0.158, 14, off=wave(0.3, 0.008)),
        ring((0, 0.012, hh + 0.33), (0, 0, 1), 0.162, 0.172, 14, off=wave(1.1, 0.016)),
        ring((0, 0.008, hh + 0.385), (0, 0, 1), 0.15, 0.165, 14, off=wave(2.0, 0.02)),
        ring((0, 0.012, hh + 0.425), (0, 0, 1), 0.112, 0.13, 14, off=wave(2.7, 0.016)),
        ring((0, 0.02, hh + 0.45), (0, 0, 1), 0.05, 0.065, 14, off=wave(3.5, 0.008)),
    ], HAIRS[0], cap0=False, point1=(0, 0.025, hh + 0.458)))
    # mechas mais claras e mais escuras por cima (o grisalho "manchado" da folha)
    rnd = random.Random(3)
    i = 0
    for k in range(9):
        a = 2 * math.pi * k / 9 + 0.3
        r = 0.1 + 0.03 * (k % 2)
        c = (math.cos(a) * r, 0.01 + math.sin(a) * r * 1.1, hh + 0.41 + 0.02 * max(0.0, -math.sin(a)))
        obs.append(_curl(f'Curl{i}', c, 0.055, HAIRS[(2, 1, 3)[k % 3]], i))
        i += 1
    # costeletas curtas e nuca
    for sx in (-1, 1):
        obs.append(_curl(f'Curl{i}', (sx * 0.145, 0.03, hh + 0.255), 0.038, HAIRS[1], i))
        i += 1
    obs.append(loft('Nape', [ring((0, 0.06, hh + 0.16), (0, 0, 1), 0.1, 0.09, 8), ring((0, 0.05, hh + 0.3), (0, 0, 1), 0.14, 0.13, 8)], HAIRS[1]))
    return obs, None


HEROES = {'renato': renato}
# juntas por herói (sobrepõem J) e ganchos chamados logo após importar o esqueleto (armas etc.)
HERO_J = {'renato': RENATO_J}
PRE = {}


# ---------------------------------------------------------------- pesos, pintura e exportação

RIGID = {'Nape': 'head', 'Curl': 'head', 'Socket': 'head', 'Placket': 'chest', 'Head': 'head', 'Nose': 'head', 'Ear': 'head', 'Eye': 'head', 'Brow': 'head', 'Crease': 'head', 'Mouth': 'head',
         'Hair': 'head', 'Nape': 'head', 'Streak': 'head', 'Ball': 'handslot.l', 'Buckle': 'hips', 'BackPocket': 'hips',
         'Button': 'chest', 'Collar': 'chest', 'Vneck': 'chest', 'Pocket': 'chest', 'WatchFace': 'wrist.l', 'Watch': 'wrist.l'}


def bind(obs, arm, rigid=None):
    """Pesos automáticos (calor) por peça; `rigid` = {nome_prefixo: osso} para peças rígidas."""
    rigid = rigid or {}
    later = []
    for ob in obs:
        bone = next((b for p, b in sorted(rigid.items(), key=lambda kv: -len(kv[0])) if ob.name.startswith(p)), None)
        if bone:
            later.append((ob, bone))
        else:
            hf.skin_to(ob, arm)
    for b in arm.data.bones:
        if b.name.startswith('handslot'):
            b.use_deform = True
    for ob, bone in later:
        vg = ob.vertex_groups.new(name=bone)
        vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')
        m = ob.modifiers.new('arm', 'ARMATURE')
        m.object = arm
        ob.parent = arm


def bake_shading(ob):
    """Sombreado "pintado" estilo PS1/PS2: oclusão de ambiente assada nas cores dos vértices
    (escurece axilas, gola, entre as pernas, sob o cabelo), com um leve degradê de cima para baixo."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 64
    me = ob.data
    attr = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    me.color_attributes.active_color = attr
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    sc.render.bake.target = 'VERTEX_COLORS'
    sc.world = sc.world or bpy.data.worlds.new('w')
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    zs = [v.co.z for v in me.vertices]
    z0, z1 = min(zs), max(zs)
    for li, loop in enumerate(me.loops):
        c = attr.data[li].color
        ao = c[0]
        z = me.vertices[loop.vertex_index].co.z
        grad = 0.9 + 0.1 * (z - z0) / max(1e-4, z1 - z0)
        # piso alto: a cor é gravada em sRGB e vira linear no arquivo (escurece bastante)
        k = (0.72 + 0.28 * ao) * grad
        attr.data[li].color = (k, k, k, 1)


def bake_texture(ob, out_png, size=512):
    """Textura "pintada" estilo PS2: desdobra UV e assa no Cycles a cor de cada material sob uma
    luz suave de cima/frente (sem sombras duras, que não acompanhariam a animação) e luz de ambiente
    (que escurece vincos, axilas, gola e entre as pernas). Troca tudo por um material só."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 48
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.01)
    bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new('renato_paint', size, size)
    for m in ob.data.materials:
        nodes = m.node_tree.nodes
        n = nodes.new('ShaderNodeTexImage')
        n.image = img
        nodes.active = n
    # luz: sol de cima e um pouco da frente, sem sombra; céu cinza-azulado como ambiente
    sun = bpy.data.objects.new('bake_sun', bpy.data.lights.new('bake_sun', 'SUN'))
    sun.data.energy = 2.2
    sun.data.use_shadow = False
    sun.rotation_euler = (math.radians(35), 0, math.radians(-20))
    sc.collection.objects.link(sun)
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.75, 0.78, 0.85, 1)
    bg.inputs['Strength'].default_value = 0.9
    sc.render.bake.use_pass_direct = True
    sc.render.bake.use_pass_indirect = True
    sc.render.bake.use_pass_color = True
    sc.render.bake.margin = 6
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT', 'COLOR'})
    bpy.data.objects.remove(sun, do_unlink=True)
    img.filepath_raw = out_png
    img.file_format = 'PNG'
    img.save()
    paint = bpy.data.materials.new('renato_paint')
    paint.use_nodes = True
    nt = paint.node_tree
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    pr = nt.nodes['Principled BSDF']
    pr.inputs['Roughness'].default_value = 0.8
    nt.links.new(tex.outputs['Color'], pr.inputs['Base Color'])
    ob.data.materials.clear()
    ob.data.materials.append(paint)
    for p in ob.data.polygons:
        p.material_index = 0
    return img


# ---------------------------------------------------------------- corrida realista

RUN_FRAMES = 22  # ciclo de 2 passos a 30 fps (~0,73 s, cadência ~164 passos/min)


def _interp(pts, t):
    """Interpolação linear periódica de pontos (t, valor), t em [0, 1)."""
    t %= 1.0
    pts = sorted(pts)
    ext = [(pts[-1][0] - 1, pts[-1][1])] + pts + [(pts[0][0] + 1, pts[0][1])]
    for (a, va), (b, vb) in zip(ext, ext[1:]):
        if a <= t <= b:
            u = (t - a) / (b - a) if b > a else 0
            u = u * u * (3 - 2 * u)  # suaviza entre os pontos
            return va + (vb - va) * u
    return pts[0][1]


# Curvas da passada da perna DIREITA (fase 0 = contato do pé direito); a esquerda é meio ciclo depois.
# Ângulos em graus. Fontes: ciclos clássicos de corrida (contato → apoio → impulsão → voo → balanço).
KNEE = [(0.0, 18), (0.1, 40), (0.28, 16), (0.45, 75), (0.6, 120), (0.75, 88), (0.9, 26)]
ANKLE = [(0.0, -12), (0.12, 4), (0.3, 28), (0.5, 12), (0.75, -6), (0.92, -14)]  # + = ponta para baixo


def apply_pose(arm, P):
    """Pose genérica no espaço do mundo (do quadril para as pontas). P:
    bob (u), hips_twist, lean, chest_twist, head_pitch, head_twist (graus) e, por lado 'l'/'r',
    leg = (coxa + frente, joelho, tornozelo + ponta para baixo) e
    arm = (queda a partir da pose em T, balanço + frente, cotovelo, para dentro)."""
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix()
    bpy.context.view_layer.update()

    def rot(bone, axis, deg):
        if not deg:
            return
        pb = arm.pose.bones[bone]
        h = pb.head.copy()
        R = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-h)
        pb.matrix = R @ pb.matrix
        bpy.context.view_layer.update()
    X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
    hips = arm.pose.bones['hips']
    hips.matrix = Matrix.Translation((0, P.get('fwd', 0.0), P.get('bob', 0.0))) @ hips.matrix
    bpy.context.view_layer.update()
    rot('hips', Z, P.get('hips_twist', 0))
    rot('spine', X, P.get('lean', 0))
    rot('chest', Z, P.get('chest_twist', 0))
    rot('chest', X, P.get('chest_pitch', 0))
    rot('head', X, P.get('head_pitch', 0))
    rot('head', Z, P.get('head_twist', 0))
    for side in ('l', 'r'):
        hip, knee, ankle = P['leg'][side]
        rot(f'upperleg.{side}', X, -hip)
        rot(f'lowerleg.{side}', X, knee)
        rot(f'foot.{side}', X, ankle)
        sx = 1 if side == 'l' else -1
        drop, swing, elbow, inward = P['arm'][side]
        rot(f'upperarm.{side}', Y, drop * sx)         # baixa o braço da pose em T
        rot(f'upperarm.{side}', X, -swing)
        rot(f'upperarm.{side}', Z, -inward * sx)
        rot(f'lowerarm.{side}', X, -elbow)


# braços RETOS: o balanço vem do ombro e o cotovelo quase não dobra
ARM_DROP = 84


def run_params(t):
    """Corrida na fase t (0 = contato do pé direito)."""
    tau = 2 * math.pi
    P = {'bob': -0.035 * math.cos(2 * tau * (t - 0.1)), 'hips_twist': 7 * math.cos(tau * (t - 0.88)),
         'lean': 9 + 1.5 * math.cos(2 * tau * t), 'chest_twist': -14 * math.cos(tau * (t - 0.88)),
         'head_pitch': -8, 'head_twist': 8 * math.cos(tau * (t - 0.88)), 'leg': {}, 'arm': {}}
    for side, ph in (('r', 0.0), ('l', 0.5)):
        tt = t + ph
        P['leg'][side] = (9 + 31 * math.cos(tau * (tt - 0.88)), _interp(KNEE, tt), _interp(ANKLE, tt))
        P['arm'][side] = (ARM_DROP - 4, 2 + 30 * math.cos(tau * (tt - 0.38)), 12 + 6 * math.cos(tau * (tt - 0.38)), 4)
    return P


WALK_KNEE = [(0.0, 4), (0.12, 16), (0.35, 6), (0.55, 38), (0.7, 62), (0.85, 24)]
WALK_ANKLE = [(0.0, -10), (0.12, 4), (0.45, 18), (0.6, 10), (0.85, -6)]


def walk_params(t):
    tau = 2 * math.pi
    P = {'bob': -0.018 * math.cos(2 * tau * (t - 0.25)), 'hips_twist': 4 * math.cos(tau * (t - 0.9)),
         'lean': 3, 'chest_twist': -6 * math.cos(tau * (t - 0.9)), 'head_pitch': -2, 'head_twist': 3 * math.cos(tau * (t - 0.9)),
         'leg': {}, 'arm': {}}
    for side, ph in (('r', 0.0), ('l', 0.5)):
        tt = t + ph
        P['leg'][side] = (4 + 20 * math.cos(tau * (tt - 0.9)), _interp(WALK_KNEE, tt), _interp(WALK_ANKLE, tt))
        P['arm'][side] = (ARM_DROP, 16 * math.cos(tau * (tt - 0.4)), 6 + 3 * math.cos(tau * (tt - 0.4)), 2)
    return P


def idle_params(t):
    """Parado: braços caídos ao lado do corpo, respiração e leve troca de peso."""
    tau = 2 * math.pi
    br = math.sin(tau * t)
    return {'bob': -0.006 + 0.004 * br, 'lean': 1, 'chest_pitch': -1.2 * br, 'hips_twist': 1.5 * math.sin(tau * t),
            'head_pitch': 0.8 * br,
            'leg': {'l': (2, 4, -2), 'r': (-1, 3, -1)},
            'arm': {'l': (ARM_DROP + 1 * br, 3, 7, 1), 'r': (ARM_DROP + 1 * br, 3, 7, 1)}}


def jump_params(t):
    """Subida: um joelho sobe, a outra perna estica para trás, braços retos à frente/acima."""
    return {'lean': 4, 'head_pitch': -4, 'leg': {'r': (58, 85, 10), 'l': (-8, 40, 25)},
            'arm': {'l': (ARM_DROP - 32, 30, 8, 2), 'r': (ARM_DROP - 32, 30, 8, 2)}}


def fall_params(t):
    """Queda: pernas descem para receber o chão, braços abertos para equilibrar."""
    s = math.sin(2 * math.pi * t)
    return {'lean': 6, 'head_pitch': -6, 'leg': {'r': (26, 34, 4), 'l': (14, 24, 2)},
            'arm': {'l': (ARM_DROP - 42 + 3 * s, 12, 8, 0), 'r': (ARM_DROP - 42 - 3 * s, 12, 8, 0)}}


def land_params(t):
    """Pouso: agacha (absorve) e volta ao parado. t de 0 a 1."""
    k = math.sin(math.pi * min(1.0, t * 1.4)) if t < 0.72 else max(0.0, 1 - (t - 0.72) / 0.28) * 0.0
    k = math.sin(math.pi * t) ** 0.8
    return {'bob': -0.2 * k, 'lean': 4 + 18 * k, 'head_pitch': -4 - 12 * k,
            'leg': {'l': (8 + 44 * k, 8 + 80 * k, -2 - 34 * k), 'r': (8 + 44 * k, 8 + 80 * k, -2 - 34 * k)},
            'arm': {'l': (ARM_DROP - 12 * k, 18 * k, 8, 2), 'r': (ARM_DROP - 12 * k, 18 * k, 8, 2)}}


# nome, quadros (30 fps), função de pose, ciclo (loop)?
CLIPS = [
    ('Run_Real', 22, run_params, True),
    ('Walk_Real', 32, walk_params, True),
    ('Idle_Real', 90, idle_params, True),
    ('Jump_Real', 12, jump_params, True),
    ('Fall_Real', 24, fall_params, True),
    ('Land_Real', 12, land_params, False),
]


def run_pose(arm, t):
    apply_pose(arm, run_params(t))


def author_clips(arm):
    """Grava os clipes adultos como ações (exportadas no GLB junto com as do KayKit)."""
    bpy.context.view_layer.objects.active = arm
    ad = arm.animation_data or arm.animation_data_create()
    prev = ad.action
    bpy.context.scene.render.fps = 30
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    for name, frames, fn, loop in CLIPS:
        act = bpy.data.actions.new(name)
        ad.action = act
        last = frames if loop else frames - 1
        for f in range(last + 1):
            apply_pose(arm, fn(f / frames if loop else f / max(1, frames - 1)))
            for pb in arm.pose.bones:
                pb.keyframe_insert('rotation_quaternion', frame=f + 1)
                pb.keyframe_insert('location', frame=f + 1)
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix()
    ad.action = prev


def thumbs_up(arm):
    """Pose da foto: braços abertos, antebraços para cima e joinha (só para o render)."""
    if arm.animation_data:
        arm.animation_data_clear()
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix()
    bpy.context.view_layer.update()
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE')

    def rot(bone, axis, deg):
        pb = arm.pose.bones[bone]
        h = pb.head.copy()
        R = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-h)
        pb.matrix = R @ pb.matrix
        bpy.context.view_layer.update()
    for s, sx in (('l', 1), ('r', -1)):
        rot(f'upperarm.{s}', Vector((0, 1, 0)), 22 * sx)    # um pouco abaixo da horizontal
        rot(f'upperarm.{s}', Vector((0, 0, 1)), -12 * sx)   # leve para a frente
        rot(f'lowerarm.{s}', Vector((0, 1, 0)), -105 * sx)  # antebraço para cima
        rot(f'wrist.{s}', Vector((1, 0, 0)), -80)          # polegar para cima
    bpy.ops.object.mode_set(mode='OBJECT')


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    hero, out = argv[0], argv[1]
    prefix = argv[argv.index('--render') + 1] if '--render' in argv else None
    hf.reset()
    arm = hf.import_rig()
    weapons = [o for o in bpy.data.objects if o.type == 'MESH']
    bb.J.update(HERO_J.get(hero, {}))  # J (este módulo) é o mesmo dicionário
    if hero in PRE:
        PRE[hero](arm)
    bb.rig_to_human(arm)
    bpy.context.view_layer.update()
    obs, extra = HEROES[hero]()
    # sombreado assado peça por peça (a oclusão enxerga a cena toda), pesos peça por peça
    # (o cálculo automático falha numa malha com muitas ilhas) e só então junta tudo
    bind(obs, arm, RIGID)
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    main_ob = next(o for o in obs if o.name.startswith('Shirt'))
    bpy.context.view_layer.objects.active = main_ob
    bpy.ops.object.join()
    body = main_ob
    body.name = f'{hero.capitalize()}_Body'
    for o in bpy.data.objects:
        if o.type == 'MESH' and o is not body:
            o.hide_render = True  # armas não entram na luz assada
    # folha de modelo: faces chapadas (sem luz assada), cor por face levemente variada
    for p in body.data.polygons:
        p.use_smooth = False
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.object.mode_set(mode='OBJECT')
    _jitter_colors(body)
    tris = sum(len(p.vertices) - 2 for p in body.data.polygons)
    author_clips(arm)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_skins=True,
                              export_animation_mode='ACTIONS', export_vertex_color='ACTIVE')
    print('OK', out, 'tris', tris)
    if prefix:
        sc = bpy.context.scene
        bb.a_pose(arm, 68)
        bb.render_views(prefix, 'MATERIAL')
        # tira de quadros da corrida, de perfil
        cam = sc.camera
        cam.location = (10, 0, 1.2)
        cam.rotation_euler = (math.pi / 2, 0, math.pi / 2)
        cam.data.ortho_scale = 2.8
        sc.render.resolution_x, sc.render.resolution_y = 520, 700
        for i in range(6):
            run_pose(arm, i / 6)
            sc.render.filepath = f'{prefix}_run{i}.png'
            bpy.ops.render.render(write_still=True)
        for name, frames, fn, loop in CLIPS[1:]:
            apply_pose(arm, fn(0.5 if name == 'Land_Real' else 0.25))
            sc.render.filepath = f'{prefix}_{name}.png'
            bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()
