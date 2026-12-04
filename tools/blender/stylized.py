"""
Heróis estilizados de ~5,5 cabeças (a estatura do mago-raposa de referência): cabeça grande e
redonda de olhos grandes, tronco curto, pernas longas (virilha a ~42% da altura), mãos e pés
generosos. Mesma técnica facetada por anéis de lowpoly.py (Renato) e o mesmo esqueleto KayKit.

    python tools/blender/stylized.py -- <heroi> <saida.glb> [--render prefixo]

Heróis: kael, mira, brann, lys, ezra, duda, morgana.
"""
import math
import sys

import bpy
from mathutils import Vector, Matrix

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import heroforge as hf  # noqa: E402
import bodybase as bb  # noqa: E402
import lowpoly as lp  # noqa: E402
from lowpoly import ring, loft, limb, torso, shoe, hand, slab, box_mesh  # noqa: E402

J = bb.J
KK = f'{hf.ROOT}/public/assets/models/kk'

# Corpo-base: 2,3 de altura até o alto da cabeça, cabeça de 0,42 (1/5,5), virilha a ~0,95.
STYL_J = {
    'hips': 0.98, 'hipjoint': 1.02, 'hip_x': 0.105, 'knee': 0.54, 'ankle': 0.1,
    'spine': 1.18, 'chest': 1.42, 'neck': 1.8, 'shoulder': 1.7, 'shoulder_x': 0.2,
    'humerus': 0.31, 'forearm': 0.27, 'hand': 0.16,
}
HEAD_H = 2.3 / 5.5


def C(name, color, rough=0.75, emit=0.0):
    return hf.mat(name, color, rough, emit)


# ---------------------------------------------------------------- peças

def shell(name, secs, color, thick=0.02, sides=12, off=None):
    """Saia/manto com espessura: anéis de fora de cima para baixo e de dentro de baixo para cima."""
    outer = [ring((0, dy, z), (0, 0, 1), rx, ry, sides, off=off) for z, rx, ry, dy in secs]
    inner = [ring((0, dy, z), (0, 0, 1), rx - thick, ry - thick, sides, off=off) for z, rx, ry, dy in secs[::-1]]
    return loft(name, outer + inner, color)


def build_body(P):
    """Tronco, braços, pernas e botas a partir das medidas/cores em P."""
    b = P.get('build', 1.0)        # largura geral
    fem = P.get('fem', False)
    obs = []
    sw = 0.205 * b if not fem else 0.18 * b
    secs = [
        (0.96, 0.165 * b, 0.115, 0.0),
        (1.1, (0.15 if fem else 0.16) * b, 0.11, -0.004),
        (1.26, (0.15 if fem else 0.168) * b, 0.115, -0.008),
        (1.42, (0.168 if fem else 0.19) * b, 0.13 if fem else 0.125, -0.016 if fem else -0.01),
        (1.56, sw, 0.125, -0.012),
        (1.66, sw * 0.97, 0.112, -0.004),
        (1.73, sw * 0.6, 0.09, 0.004),
        (1.79, 0.07, 0.065, 0.008),
    ]
    obs.append(torso('Shirt', secs, P['top'], sides=10))
    # quadril / calção
    hip_rx = (0.175 if fem else 0.165) * b
    obs.append(torso('Hips', [(1.0, 0.162 * b, 0.115, 0.0), (0.94, hip_rx, 0.118, 0.004), (0.88, hip_rx * 0.9, 0.1, 0.006)], P['pants'], sides=10))
    if P.get('belt'):
        obs.append(torso('Belt', [(0.97, 0.168 * b, 0.12, 0.0), (1.02, 0.166 * b, 0.12, 0.0)], P['belt'], cap0=False, cap1=False, sides=10))
        if P.get('buckle'):
            obs.append(limb('Buckle', [(0, -0.115, 0.995), (0, -0.13, 0.995)], [(0.03, 0.025), (0.03, 0.025)], P['buckle'], 4))
    # braços: manga até o pulso (ou curta com pele à mostra), mãos/luvas grandes
    sh = J['shoulder']
    arm_r = 0.058 * P.get('arms', 1.0)
    for sx in (-1, 1):
        x0 = sx * J['shoulder_x']
        e = x0 + sx * J['humerus']
        w = e + sx * J['forearm']
        sleeve = P.get('sleeve', 'long')
        if sleeve == 'long':
            flare = P.get('flare', 1.0)
            obs.append(limb('Sleeve', [(x0 - sx * 0.06, 0, sh - 0.02), (x0 + sx * 0.05, 0, sh), (e, 0.005, sh), (w - sx * 0.04, 0, sh)],
                            [(arm_r * 1.6, arm_r * 1.5), arm_r * 1.25, arm_r * 1.05, arm_r * 1.0 * flare], P.get('sleeve_c', P['top']), sides=8))
            if P.get('cuff'):
                obs.append(limb('Cuff', [(w - sx * 0.07, 0, sh), (w - sx * 0.025, 0, sh)], [arm_r * flare * 1.08, arm_r * flare * 1.08], P['cuff'], 8))
        else:
            obs.append(limb('Sleeve', [(x0 - sx * 0.06, 0, sh - 0.02), (x0 + sx * 0.05, 0, sh), (x0 + sx * 0.14, 0, sh)],
                            [(arm_r * 1.6, arm_r * 1.5), arm_r * 1.3, arm_r * 1.25], P.get('sleeve_c', P['top']), sides=8))
            arm_c = P.get('arm_c', P['skin'])
            obs.append(limb('Arm', [(x0 + sx * 0.1, 0, sh), (e, 0.005, sh), (w - sx * 0.02, 0, sh)], [arm_r * 0.9, arm_r * 0.8, arm_r * 0.7], arm_c, 8))
            if P.get('bracer'):
                obs.append(limb('Bracer', [(e + sx * 0.08, 0.004, sh), (w - sx * 0.02, 0, sh)], [arm_r * 0.95, arm_r * 0.85], P['bracer'], 8))
        obs += hand('Hand', (w - sx * 0.025, 0, sh - 0.004), sx, P.get('gloves', P['skin']), k=1.25, thick=2.2)
    # pernas: calça (ou meia) e botas de cano
    leg_r = P.get('legs', 1.0)
    boot_top = P.get('boot_top', 0.34)
    for sx in (-1, 1):
        x = sx * J['hip_x']
        obs.append(limb('Leg', [(x, 0.0, 1.0), (x * 1.02, -0.006, 0.8), (x * 1.0, -0.01, J['knee']), (x * 0.98, -0.004, 0.3), (x * 0.97, 0.0, 0.1)],
                        [0.092 * leg_r, 0.08 * leg_r, 0.064 * leg_r, 0.06 * leg_r, 0.05 * leg_r], P.get('legs_c', P['pants']), sides=8))
        obs.append(limb('Boot', [(x * 0.97, 0.0, 0.08), (x * 0.97, -0.002, boot_top * 0.6), (x * 0.98, -0.006, boot_top)],
                        [0.064 * leg_r, 0.068 * leg_r, 0.074 * leg_r], P['boots'], sides=8))
        if P.get('boot_cuff'):
            obs.append(limb('BootCuff', [(x * 0.98, -0.006, boot_top - 0.02), (x * 0.98, -0.006, boot_top + 0.03)], [0.082 * leg_r, 0.084 * leg_r], P['boot_cuff'], 8))
        s = shoe('Shoe', (x * 0.97, 0.0, 0.0), P['boots'], k=1.2 * P.get('feet', 1.0))
        s.data.transform(Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(math.radians(-5 * sx), 4, 'Z') @ Matrix.Translation((-x, 0, 0)))
        obs.append(s)
    return obs


def build_head(P):
    """Cabeça estilizada grande (0,42 de altura), olhos grandes com brilho, nariz pequeno."""
    hz = J['neck']
    skin = P['skin']
    obs = [limb('Neck', [(0, 0.01, hz - 0.08), (0, 0.012, hz + 0.02), (0, 0.006, hz + 0.1)], [0.052, 0.05, 0.05], skin)]
    jaw = P.get('jaw', 1.0)
    secs = [
        (0.05, 0.05 * jaw, 0.045, -0.062),
        (0.09, 0.11 * jaw, 0.1, -0.036),
        (0.15, 0.148 * jaw, 0.138, -0.016),
        (0.22, 0.168, 0.162, -0.004),
        (0.29, 0.174, 0.17, 0.004),
        (0.36, 0.164, 0.163, 0.01),
        (0.415, 0.118, 0.125, 0.014),
    ]
    obs.append(loft('Head', [ring((0, dy, hz + z), (0, 0, 1), rx, ry, 12) for z, rx, ry, dy in secs], skin, point1=(0, 0.016, hz + 0.44)))

    def plate(name, cx, cz, w, h, tilt, m, y, depth=0.012):
        c = Vector((cx, y, hz + cz))
        dx = Vector((w * math.cos(tilt), 0, w * math.sin(tilt)))
        dz = Vector((0, 0, h))
        return slab(name, [c - dx - dz, c + dx - dz, c + dx + dz, c - dx + dz], (0, depth, 0), m)
    pupil = P.get('iris', C('eye_p', 0x16121a, 0.4))
    shine = C('eye_s', 0xffffff, 0.3)
    dark = C('eye_d', 0x120e14, 0.4)
    ey, ez = -0.168, 0.24

    def oval(name, cx, cz, rx, rz, m, y, depth=0.012, n=6):
        pts = [(cx + rx * math.sin(2 * math.pi * k / n), y, hz + cz + rz * math.cos(2 * math.pi * k / n)) for k in range(n)]
        return slab(name, pts, (0, depth, 0), m)
    for sx in (-1, 1):
        # olhos de desenho: oval escuro alto, íris colorida embaixo e um brilho
        obs.append(oval('EyeW', sx * 0.064, ez, 0.024, 0.036, dark, ey + 0.002))
        obs.append(oval('Iris', sx * 0.064, ez - 0.014, 0.016, 0.016, pupil, ey - 0.002, 0.004))
        obs.append(oval('EyeS', sx * 0.057, ez + 0.014, 0.008, 0.009, shine, ey - 0.004, 0.004))
        obs.append(plate('Brow', sx * 0.068, ez + 0.07, 0.04, 0.009, -sx * P.get('brow_tilt', 0.1), P['brow'], ey - 0.004))
        if P.get('lashes'):
            obs.append(plate('Lash', sx * 0.07, ez + 0.042, 0.042, 0.006, -sx * 0.18, P['lashes'], ey - 0.006))
        obs.append(limb('Ear', [(sx * 0.165, 0.016, hz + 0.24), (sx * (0.19 + P.get('elf', 0) * 0.08), 0.03, hz + 0.26 + P.get('elf', 0) * 0.05)], [(0.022, 0.04), (0.012, 0.024)], skin, 6))
        if P.get('blush'):
            obs.append(plate('Blush', sx * 0.1, ez - 0.07, 0.03, 0.012, 0, P['blush'], -0.15, 0.01))
    nz, ny = hz + 0.185, -0.17
    obs.append(box_mesh('Nose', lambda: [
        (Vector((0, ny + 0.01, nz + 0.04)), Vector((0.018, ny + 0.008, nz - 0.012)), Vector((0, ny - 0.022, nz - 0.01))),
        (Vector((0, ny + 0.01, nz + 0.04)), Vector((0, ny - 0.022, nz - 0.01)), Vector((-0.018, ny + 0.008, nz - 0.012))),
        (Vector((0.018, ny + 0.008, nz - 0.012)), Vector((-0.018, ny + 0.008, nz - 0.012)), Vector((0, ny - 0.022, nz - 0.01))),
    ], skin))
    obs.append(plate('Mouth', 0, 0.125, 0.026, 0.006, 0, P.get('mouth', C('mouth', 0x7a3a34, 0.6)), -0.152, 0.012))
    return obs


def wave(seed, amp, lift=0.0):
    """Ondas no anel do cabelo; `lift` sobe a frente (testa à mostra)."""
    def f(i, a, u, v):
        front = max(0.0, -math.sin(a))
        lump = amp * (0.6 * math.sin(3 * a + seed) + 0.4 * math.sin(5 * a + 2 * seed))
        radial = (u * math.cos(a) + v * math.sin(a)).normalized()
        return radial * lump + Vector((0, 0, lift * front ** 2))
    return f


def hair_cap(m, low=0.22, lift=0.1, amp=0.012, puff=1.0):
    """Calota de cabelo: cobre o crânio da nuca ao topo, a frente sobe para mostrar a testa."""
    hz = J['neck']
    rs = [(low, 0.18, 0.178, 0.012), (0.3, 0.188 * puff, 0.186 * puff, 0.008), (0.37, 0.178 * puff, 0.176 * puff, 0.01), (0.425, 0.13 * puff, 0.14 * puff, 0.014)]
    rings = [ring((0, dy, hz + z), (0, 0, 1), rx, ry, 14, off=wave(1.3 * i, amp, lift if i == 0 else lift * 0.45 if i == 1 else 0)) for i, (z, rx, ry, dy) in enumerate(rs)]
    return loft('HairCap', rings, m, cap0=False, point1=(0, 0.02, hz + 0.465 * (1 + (puff - 1) * 0.6)))


def bangs(m, n=5, depth=0.07, width=0.15, z=0.33, seed=0):
    """Franja em mechas triangulares sobre a testa."""
    hz = J['neck']
    obs = []
    for i in range(n):
        t = (i / (n - 1) - 0.5) * 2 if n > 1 else 0
        x = t * width
        top_y = -0.168 + 0.04 * t * t
        tip = Vector((x * 1.05, top_y - 0.012, hz + z - depth * (1 - 0.35 * abs(t)) - 0.01 * ((i + seed) % 2)))
        a = Vector((x - 0.045, top_y + 0.01, hz + z + 0.05))
        b = Vector((x + 0.045, top_y + 0.01, hz + z + 0.05))
        obs.append(slab('HairBang', [a, b, tip], (0, 0.03, 0.01), m))
    return obs


def mane(m, bottom, width=0.17, back=0.1, name='HairMane'):
    """Cabelo comprido caindo pelas costas (da nuca até `bottom`)."""
    hz = J['neck']
    secs = [(hz + 0.3, width * 1.02, 0.12, back - 0.03), (hz + 0.18, width, 0.1, back), (hz + 0.02, width * 0.95, 0.07, back + 0.06),
            ((hz + bottom) / 2, width * 0.85, 0.055, back + 0.1), (bottom, width * 0.6, 0.035, back + 0.1)]
    return loft(name, [ring((0, dy, z), (0, 0, 1), rx, ry, 10, off=wave(i * 0.9, 0.01)) for i, (z, rx, ry, dy) in enumerate(secs)], m, point1=(0, back + 0.1, bottom - 0.05))


def side_locks(m, bottom, x=0.16, y=-0.07):
    hz = J['neck']
    return [limb('HairLock', [(sx * x, y, hz + 0.3), (sx * (x + 0.01), y + 0.005, hz + 0.15), (sx * (x - 0.005), y + 0.01, bottom)], [0.05, 0.045, 0.02], m, 6) for sx in (-1, 1)]


def wizard_hat(m, band, droop=0.12, tall=0.5, brim=0.34):
    hz = J['neck']
    z0 = hz + 0.33
    obs = [loft('HatBrim', [ring((0, 0.01, z0), (0, 0, 1), brim, brim * 0.98, 16, off=wave(0.5, 0.01)), ring((0, 0.01, z0 + 0.03), (0, 0, 1), brim * 0.94, brim * 0.92, 16)], m)]
    cone = [(0.02, 0.2, 0.0), (0.06, 0.196, 0.0), (0.18, 0.15, 0.02), (0.3, 0.1, droop * 0.4), (0.4, 0.06, droop)]
    obs.append(loft('HatCone', [ring((0, dy + 0.01, z0 + z), (0, 0, 1), r, r, 10) for z, r, dy in cone], m, cap0=True, point1=(0, 0.01 + droop * 2.2, z0 + tall * 0.86)))
    obs.append(loft('HatBand', [ring((0, 0.01, z0 + 0.025), (0, 0, 1), 0.203, 0.203, 10), ring((0, 0.01, z0 + 0.075), (0, 0, 1), 0.192, 0.192, 10)], band))
    return obs


def hood(m, inner, peak=0.08, open_y=-0.09):
    """Capuz: casca maior que a cabeça; a frente é puxada para trás do rosto (a abertura)."""
    hz = J['neck']

    def off_for(z, ry, dy):
        def f(i, a, u, v):
            front = max(0.0, -math.sin(a))
            y = dy + ry * math.sin(a)
            if front > 0.55 and z < 0.4 and y < open_y:
                return Vector((0, open_y - y, 0))
            return Vector()
        return f
    secs = [(0.0, 0.2, 0.17, 0.03), (0.14, 0.215, 0.2, 0.02), (0.28, 0.215, 0.21, 0.012), (0.4, 0.19, 0.19, 0.02), (0.48, 0.12, 0.13, 0.04)]
    rings = [ring((0, dy, hz + z), (0, 0, 1), rx, ry, 14, off=off_for(z, ry, dy)) for z, rx, ry, dy in secs]
    obs = [loft('Hood', rings, m, cap0=False, point1=(0, 0.06 + peak, hz + 0.55))]
    # sombra dentro do capuz, atrás do rosto
    obs.append(loft('HoodIn', [ring((0, 0.03, hz + 0.08), (0, 0, 1), 0.19, 0.16, 12), ring((0, 0.03, hz + 0.36), (0, 0, 1), 0.17, 0.16, 12)], inner))
    return obs


def mantle(m, r=0.3, z=1.62, length=0.22, name='Mantle'):
    """Capa curta sobre os ombros (pelerine)."""
    secs = [(z + 0.14, 0.09, 0.08, 0.01), (z + 0.08, r * 0.75, 0.15, 0.0), (z, r, 0.17, 0.0), (z - length, r * 1.05, 0.18, 0.0)]
    return shell(name, secs, m, 0.02, sides=12)


def cape(m, top=1.7, bottom=0.45, w=0.22):
    """Capa pelas costas (placa grossa, mais larga embaixo)."""
    y0 = 0.12
    return slab('Cape', [(-w, y0, top), (w, y0, top), (w * 1.5, y0 + 0.12, bottom), (-w * 1.5, y0 + 0.12, bottom)], (0, -0.025, 0), m)


def robe(m, bottom, flare=1.5, top=1.0, name='Robe', front_gap=False, rx=0.18):
    secs = [(top + 0.02, rx, 0.125, 0.0), (top - 0.12, rx * 1.08, 0.14, 0.01), ((top + bottom) / 2, rx * (1 + flare) / 2 * 1.1, 0.16 * (1 + flare) / 2, 0.02), (bottom, rx * flare, 0.17 * flare * 0.9, 0.03)]
    return shell(name, secs, m, 0.022, sides=12, off=wave(0.7, 0.008))


def pauldron(m, side):
    sx = 1 if side == 'l' else -1
    c = (sx * (J['shoulder_x'] + 0.04), 0, J['shoulder'] + 0.02)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=4, radius=0.11, location=c)
    o = bpy.context.active_object
    o.name = f'Pauld.{side}'
    o.scale = (1.15, 1.05, 0.75)
    o.data.materials.append(m)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


def beads(m, cross, z=1.66, r=0.13):
    """Rosário: contas em volta do pescoço e uma cruz no peito."""
    obs = []
    for k in range(12):
        a = math.pi * (k / 11)  # meio círculo pela frente
        x = math.cos(a) * r
        y = -math.sin(a) * 0.12 - 0.02
        zz = z - math.sin(a) * 0.16
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.016, location=(x, y - 0.01, zz))
        o = bpy.context.active_object
        o.name = f'Rosary{k}'
        o.data.materials.append(m)
        obs.append(o)
    cz = z - 0.2
    obs.append(slab('RosaryX', [(-0.012, -0.152, cz + 0.02), (0.012, -0.152, cz + 0.02), (0.012, -0.15, cz - 0.08), (-0.012, -0.15, cz - 0.08)], (0, 0.012, 0), cross))
    obs.append(slab('RosaryY', [(-0.035, -0.156, cz - 0.0), (0.035, -0.156, cz - 0.0), (0.035, -0.156, cz - 0.022), (-0.035, -0.156, cz - 0.022)], (0, 0.012, 0), cross))
    return obs


def plate(name, pts, m, depth=0.02):
    return slab(name, pts, (0, depth, 0), m)


# ---------------------------------------------------------------- heróis

def kael():
    """Sentinela Arcano: mago de túnica e chapéu pontudo azuis com barra dourada, cajado."""
    P = dict(skin=C('skin', 0xe8b48a), top=C('robe', 0x2f5fa8), pants=C('pants', 0x24283a), boots=C('boots', 0x4a3020, 0.6),
             belt=C('belt', 0x5a3a20), buckle=C('gold', 0xe8c860, 0.35), cuff=C('trim', 0xe8c860, 0.4), flare=1.35,
             brow=C('brow', 0x4a2e1c), iris=C('iris', 0x3fb6e8, 0.3, 0.6), boot_cuff=C('boots_c', 0x6b4a2e))
    obs = build_body(P) + build_head(P)
    obs.append(robe(P['top'], 0.42, flare=1.55))
    obs.append(robe(P['cuff'], 0.42, flare=1.56, top=0.47, name='RobeHem'))
    obs.append(mantle(C('mantle', 0x23447a), r=0.27, length=0.16))
    hair = C('hair', 0x5a3a24, 0.85)
    obs.append(hair_cap(hair, lift=0.08))
    obs += bangs(hair, 4, 0.06, 0.12)
    obs += side_locks(hair, J['neck'] + 0.14, x=0.165)
    obs += wizard_hat(C('hat', 0x2a4f94), C('hatband', 0xe8c860, 0.4))
    return obs, None


def mira():
    """Piromante: vestido laranja-fogo com corpete escuro, cabelo ruivo comprido, varinha e livro."""
    P = dict(fem=True, skin=C('skin', 0xf0c09a), top=C('dress', 0xd95a2b), pants=C('tights', 0x2b1d1a), legs_c=C('tights', 0x2b1d1a),
             boots=C('boots', 0x3a2418, 0.6), sleeve='short', belt=C('corset', 0x5a2318), buckle=C('gold', 0xf0b040, 0.35),
             brow=C('brow', 0x8a2414), iris=C('iris', 0xffa030, 0.3, 0.8), lashes=C('lash', 0x2a1410), blush=C('blush', 0xe89a86),
             bracer=C('bracer', 0x5a2318), boot_top=0.4)
    obs = build_body(P) + build_head(P)
    obs.append(torso('Corset', [(1.0, 0.158, 0.118, 0.0), (1.18, 0.152, 0.116, -0.006), (1.36, 0.162, 0.13, -0.014)], P['belt'], sides=10))
    obs.append(robe(P['top'], 0.55, flare=1.7, top=1.0, name='Skirt'))
    obs.append(robe(C('flame', 0xffb040), 0.55, flare=1.72, top=0.6, name='SkirtHem'))
    hair = C('hair', 0xc8341e, 0.85)
    hair2 = C('hair2', 0x9c2414, 0.85)
    obs.append(hair_cap(hair, lift=0.06, puff=1.06))
    obs += bangs(hair, 6, 0.09, 0.14)
    obs.append(mane(hair2, 1.2, width=0.19))
    obs += side_locks(hair, 1.45, x=0.17)
    return obs, None


def brann():
    """Bastião: cavaleiro largo de cota marrom, peitoral e ombreiras de aço, capa vinho, barba."""
    P = dict(build=1.22, arms=1.25, legs=1.15, feet=1.1, jaw=1.12, skin=C('skin', 0xd4a07a), top=C('tunic', 0x8a6a4a),
             pants=C('pants', 0x4a3a2c), boots=C('boots', 0x3a2a1e, 0.6), belt=C('belt', 0x2a2018), buckle=C('steel', 0xaab0b8, 0.3),
             gloves=C('gloves', 0x4a3424, 0.6), cuff=C('steel', 0xaab0b8, 0.3), brow=C('brow', 0x5a3a24), brow_tilt=-0.05,
             iris=C('iris', 0x6a4a2a), boot_cuff=C('steel', 0xaab0b8, 0.3))
    obs = build_body(P) + build_head(P)
    steel = P['cuff']
    obs.append(torso('Plate', [(1.12, 0.2, 0.14, -0.008), (1.3, 0.212, 0.15, -0.014), (1.48, 0.235, 0.152, -0.016), (1.62, 0.24, 0.14, -0.01)], steel, sides=10))
    obs.append(robe(P['top'], 0.66, flare=1.25, top=1.04, name='Tasset', rx=0.2))
    obs += [pauldron(steel, 'l'), pauldron(steel, 'r')]
    obs.append(cape(C('cape', 0x7a2a22), top=1.68, bottom=0.42, w=0.24))
    hair = C('hair', 0x6b4a30, 0.85)
    obs.append(hair_cap(hair, lift=0.1, amp=0.008))
    hz = J['neck']
    # barba cheia: do queixo às costeletas
    obs.append(loft('Beard', [
        ring((0, -0.02, hz + 0.2), (0, 0, 1), 0.176, 0.168, 12, off=wave(0.2, 0.006)),
        ring((0, -0.04, hz + 0.12), (0, 0, 1), 0.16, 0.15, 12, off=wave(0.9, 0.01)),
        ring((0, -0.07, hz + 0.03), (0, 0, 1), 0.11, 0.1, 12, off=wave(1.6, 0.012)),
    ], hair, cap0=False, point1=(0, -0.11, hz - 0.03)))
    obs.append(slab('Mustache', [(-0.07, -0.168, hz + 0.16), (0.07, -0.168, hz + 0.16), (0.04, -0.17, hz + 0.135), (-0.04, -0.17, hz + 0.135)], (0, 0.02, 0), hair))
    return obs, None


def lys():
    """Caçadora Noturna: couro azul-petróleo, gola-capuz, rabo de cavalo prateado, facas gêmeas."""
    P = dict(fem=True, build=0.96, skin=C('skin', 0xe6b08a), top=C('leather', 0x1f4f5a), pants=C('pants', 0x1e2a33),
             boots=C('boots', 0x2a1e18, 0.6), belt=C('belt', 0x3a2a20), buckle=C('silver', 0xc8d0d8, 0.3), cuff=C('trim', 0x4dd0e1, 0.4),
             gloves=C('gloves', 0x2a1e18, 0.6), brow=C('brow', 0x8a9098), iris=C('iris', 0x4dd0e1, 0.3, 0.6), lashes=C('lash', 0x1c1c22),
             boot_top=0.46, boot_cuff=C('boots_c', 0x3a2a20), elf=0.6)
    obs = build_body(P) + build_head(P)
    obs.append(robe(P['top'], 0.78, flare=1.2, top=1.02, name='Tasset', rx=0.165))
    obs.append(mantle(C('cowl', 0x2d6b78), r=0.24, length=0.12, z=1.64, name='Mantle'))
    hair = C('hair', 0xd8dde3, 0.8)
    obs.append(hair_cap(hair, lift=0.05))
    obs += bangs(hair, 5, 0.1, 0.13, seed=1)
    hz = J['neck']
    # rabo de cavalo alto
    obs.append(limb('HairPony', [(0, 0.17, hz + 0.36), (0, 0.24, hz + 0.3), (0, 0.27, hz + 0.12), (0, 0.25, hz - 0.08), (0, 0.22, hz - 0.22)],
                    [0.05, 0.065, 0.06, 0.045, 0.015], hair, 8))
    obs.append(limb('HairTie', [(0, 0.165, hz + 0.37), (0, 0.19, hz + 0.355)], [0.045, 0.045], P['cuff'], 8))
    # bandoleira com bolsas
    obs.append(slab('Strap', [(0.2, -0.14, 1.62), (0.24, -0.12, 1.6), (-0.14, -0.13, 1.04), (-0.18, -0.12, 1.06)], (0, 0.02, 0), P['belt']))
    return obs, None


def ezra():
    """Exorcista: sobretudo creme até os joelhos com barra dourada, gola de padre, rosário, cabelo preto."""
    P = dict(skin=C('skin', 0xc99a76), top=C('coat', 0xe8dcc0), pants=C('pants', 0x22222a), boots=C('boots', 0x18181c, 0.5),
             belt=C('belt', 0x22222a), buckle=C('gold', 0xd4a640, 0.35), cuff=C('gold', 0xd4a640, 0.35), gloves=C('gloves', 0x22222a, 0.6),
             brow=C('brow', 0x1f1a1a), brow_tilt=0.0, iris=C('iris', 0xd4a640, 0.3, 0.6), jaw=1.04)
    obs = build_body(P) + build_head(P)
    obs.append(robe(P['top'], 0.5, flare=1.45, top=1.04, name='Robe'))
    obs.append(robe(P['cuff'], 0.5, flare=1.46, top=0.55, name='RobeHem'))
    obs.append(mantle(P['top'], r=0.25, length=0.14))
    hz = J['neck']
    obs.append(torso('Collar2', [(hz - 0.04, 0.075, 0.07, 0.006), (hz + 0.03, 0.068, 0.064, 0.006)], C('cleric', 0x18181c), cap0=False, cap1=False))
    obs.append(slab('CollarTab', [(-0.018, -0.07, hz + 0.02), (0.018, -0.07, hz + 0.02), (0.018, -0.074, hz - 0.03), (-0.018, -0.074, hz - 0.03)], (0, 0.01, 0), C('white', 0xf4f0ea)))
    obs += beads(C('bead', 0x4a2e1c, 0.5), P['cuff'])
    hair = C('hair', 0x1f1a1a, 0.7)
    obs.append(hair_cap(hair, lift=0.04, amp=0.006))
    obs += bangs(hair, 3, 0.05, 0.1)
    return obs, None


def duda():
    """Princesa do Luto: vestido gótico preto com babados rosa, laço rosa, maria-chiquinhas pretas."""
    pink = C('pink', 0xff4fa3, 0.55)
    P = dict(fem=True, build=0.94, skin=C('skin', 0xf2d6cf), top=C('dress', 0x1c1820), pants=C('tights', 0x141218), legs_c=C('tights', 0x141218),
             boots=C('boots', 0x101014, 0.4), belt=pink, cuff=pink, flare=1.6, brow=C('brow', 0x1a1520), iris=C('iris', 0xff4fa3, 0.3, 0.7),
             lashes=C('lash', 0x0c0a10), blush=C('blush', 0xf0a0b8), mouth=C('lips', 0x9a2a5a, 0.5), boot_top=0.44, boot_cuff=pink)
    obs = build_body(P) + build_head(P)
    obs.append(robe(P['top'], 0.6, flare=1.85, top=1.0, name='Skirt'))
    obs.append(robe(pink, 0.56, flare=1.95, top=0.66, name='SkirtFrill'))
    obs.append(mantle(P['top'], r=0.22, length=0.1, z=1.66, name='Mantle'))
    hz = J['neck']
    hair = C('hair', 0x1a1520, 0.7)
    obs.append(hair_cap(hair, lift=0.02, puff=1.04))
    obs += bangs(hair, 7, 0.1, 0.15)
    obs += side_locks(hair, hz + 0.02, x=0.17)
    for sx in (-1, 1):  # maria-chiquinhas
        obs.append(limb('HairPony', [(sx * 0.17, 0.06, hz + 0.36), (sx * 0.25, 0.08, hz + 0.32), (sx * 0.29, 0.09, hz + 0.16), (sx * 0.28, 0.08, hz - 0.04), (sx * 0.25, 0.07, hz - 0.18)],
                        [0.05, 0.07, 0.07, 0.055, 0.015], hair, 8))
        obs.append(limb('HairTie', [(sx * 0.165, 0.06, hz + 0.37), (sx * 0.2, 0.065, hz + 0.355)], [0.05, 0.05], pink, 8))
    # laço rosa no alto da cabeça
    for sx in (-1, 1):
        obs.append(slab('Bow', [(0, -0.02, hz + 0.45), (sx * 0.13, -0.03, hz + 0.52), (sx * 0.13, -0.03, hz + 0.4)], (0, 0.04, 0), pink))
    obs.append(limb('BowKnot', [(0, -0.04, hz + 0.45), (0, 0.0, hz + 0.45)], [0.03, 0.03], pink, 6))
    return obs, None


def morgana():
    """Necromante: capuz e manto roxos até os pés, pele pálida, olhos violeta brilhantes, crânio no cinto."""
    purple = C('robe', 0x5b3a8a)
    P = dict(fem=True, skin=C('skin', 0xd8c8d0), top=C('robe_d', 0x3a2460), sleeve_c=purple, pants=C('pants', 0x1c1424), boots=C('boots', 0x141018, 0.5),
             belt=C('sash', 0x9575cd, 0.6), cuff=C('trim', 0x9575cd, 0.5), flare=1.7, brow=C('brow', 0x1a1420), iris=C('iris', 0xb388ff, 0.3, 1.2),
             lashes=C('lash', 0x0c0a10), mouth=C('lips', 0x4a2a5a, 0.5), gloves=C('gloves', 0x1c1424, 0.6))
    obs = build_body(P) + build_head(P)
    obs.append(robe(purple, 0.16, flare=1.75, top=1.02, name='Robe'))
    obs.append(robe(P['cuff'], 0.16, flare=1.76, top=0.22, name='RobeHem'))
    obs += hood(purple, C('hood_in', 0x140c1c, 0.9))
    obs.append(mantle(purple, r=0.27, length=0.2, z=1.6))
    hz = J['neck']
    hair = C('hair', 0x120e16, 0.7)
    obs += bangs(hair, 4, 0.08, 0.1)
    obs += side_locks(hair, hz - 0.05, x=0.15, y=-0.1)
    # crânio pendurado na faixa
    bone = C('bone', 0xe8e0cc, 0.6)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=0.05, location=(0.12, -0.15, 0.94))
    sk = bpy.context.active_object
    sk.name = 'Skull'
    sk.data.materials.append(bone)
    obs.append(sk)
    for sx in (-1, 1):
        obs.append(slab('SkullEye', [(0.12 + sx * 0.018 - 0.01, -0.196, 0.95), (0.12 + sx * 0.018 + 0.01, -0.196, 0.95), (0.12 + sx * 0.018 + 0.008, -0.196, 0.935), (0.12 + sx * 0.018 - 0.008, -0.196, 0.935)], (0, 0.01, 0), C('eye_p', 0x16121a, 0.4)))
    return obs, None


# ---------------------------------------------------------------- armas do KayKit

def weapons_from(src, names):
    """Gancho: troca as armas do Knight pelas `names` do arquivo `src` (presas aos mesmos ossos)."""
    def pre(arm):
        for o in list(bpy.data.objects):
            if o.type == 'MESH':
                bpy.data.objects.remove(o, do_unlink=True)
        if not names:
            return
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=f'{KK}/{src}.glb')
        new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            base = o.name.split('.')[0] if o.name.split('.')[-1].isdigit() else o.name
            if o.type == 'MESH' and base in names and o.parent_type == 'BONE':
                bone = o.parent_bone
                mw = o.matrix_world.copy()
                o.parent = arm
                o.parent_type = 'BONE'
                o.parent_bone = bone
                o.matrix_world = mw
                o.scale = o.scale * hf.WEAPON_SCALE
                o.name = base
        for o in new:
            if o.name not in names or o.type != 'MESH':
                bpy.data.objects.remove(o, do_unlink=True)
        bpy.context.view_layer.update()
        got = sorted(o.name for o in bpy.data.objects if o.type == 'MESH')
        print('armas', src, got)
    return pre


WEAPONS = {
    'kael': ('Mage', ['2H_Staff', '1H_Wand', 'Spellbook', 'Spellbook_open']),
    'mira': ('Mage', ['2H_Staff', '1H_Wand', 'Spellbook', 'Spellbook_open']),
    'brann': ('Barbarian', ['1H_Axe', '1H_Axe_Offhand', '2H_Axe', 'Barbarian_Round_Shield', 'Mug']),
    'lys': ('Rogue', ['Knife', 'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Throwable']),
    'duda': ('Rogue', ['Knife', 'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Throwable']),
    'morgana': ('Rogue_Hooded', ['Knife', 'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Throwable']),
}

HEAD_SCALE = 1.08


def _scaled(fn):
    """Escala cabeça, cabelo e chapéu em torno da base do pescoço e desce um pouco (pescoço curto)."""
    def build():
        obs, extra = fn()
        hz = J['neck']
        M = Matrix.Translation((0, 0, hz - 0.03)) @ Matrix.Scale(HEAD_SCALE, 4) @ Matrix.Translation((0, 0, -hz))
        for o in obs:
            bone = next((b for p, b in sorted(lp.RIGID.items(), key=lambda kv: -len(kv[0])) if o.name.startswith(p)), None)
            if bone == 'head' and not o.name.startswith('Neck'):
                o.data.transform(M)
        return obs, extra
    build.__name__ = fn.__name__
    return build


STYL = {'kael': kael, 'mira': mira, 'brann': brann, 'lys': lys, 'ezra': ezra, 'duda': duda, 'morgana': morgana}

for _k, _f in STYL.items():
    lp.HEROES[_k] = _scaled(_f)
    lp.HERO_J[_k] = STYL_J
    if _k in WEAPONS:
        lp.PRE[_k] = weapons_from(*WEAPONS[_k])

# peças rígidas novas (o resto ganha pesos automáticos)
lp.RIGID.update({
    'EyeW': 'head', 'EyeP': 'head', 'EyeS': 'head', 'Iris': 'head', 'Lash': 'head', 'Blush': 'head', 'HairCap': 'head', 'HairBang': 'head',
    'HairMane': 'chest', 'HairLock': 'head', 'HairPony': 'head', 'HairTie': 'head', 'Hat': 'head', 'Hood': 'head', 'Beard': 'head',
    'Mustache': 'head', 'Bow': 'head', 'Mantle': 'chest', 'Cape': 'chest', 'Plate': 'chest', 'Corset': 'spine', 'Strap': 'chest',
    'Collar2': 'chest', 'CollarTab': 'chest', 'Rosary': 'chest', 'Robe': 'hips', 'Skirt': 'hips', 'Tasset': 'hips', 'Skull': 'hips',
    'Pauld.l': 'upperarm.l', 'Pauld.r': 'upperarm.r',
})

if __name__ == '__main__':
    bb.H = HEAD_H  # linhas de cabeça a cada 1/5,5 nos renders
    bb.HEIGHT = 2.75  # enquadra o chapéu
    lp.main()
