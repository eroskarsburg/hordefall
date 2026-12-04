"""
Forja de heróis adultos (Blender ≥ 4.2, roda sem interface):

    blender -b -P tools/blender/heroforge.py -- <heroi> <saida.glb>
    # ou, com o módulo bpy do PyPI:  python tools/blender/heroforge.py -- <heroi> <saida.glb>

1. Importa o esqueleto e as animações do KayKit (Knight.glb) e alonga os ossos no modo de edição
   para proporções de adulto (~7,5 cabeças). As animações guardam só rotações e deslocamentos
   relativos ao repouso, então continuam valendo no esqueleto novo.
2. Modela o corpo com metaballs (superfície orgânica e lisa), converte em malha, pinta por região
   e liga ao esqueleto com pesos automáticos.
3. Acrescenta peças rígidas lisas (armadura, cabelo, gola…) presas a um osso cada.
4. Exporta GLB com as animações e as armas KayKit (reduzidas para a mão adulta).

Eixos do Blender: +Z para cima, −Y é a frente do personagem, +X é a esquerda dele.
"""
import math
import sys

import bpy
import bmesh
from mathutils import Vector, Quaternion, Matrix

ROOT = __file__.rsplit('/tools/', 1)[0]
KNIGHT = f'{ROOT}/public/assets/models/kk/Knight.glb'

# alongamento (comprimento novo / antigo) de cada osso
STRETCH = {'upperleg': 2.4, 'lowerleg': 3.3, 'upperarm': 1.35, 'lowerarm': 1.25}
WEAPON_SCALE = 0.62
# estilo facetado: curvas com ~10 lados (um círculo vira decágono) e faces chapadas no jogo
SIDES = 10
# triângulos do corpo em metaballs depois da simplificação
BODY_TRIS = 1100
# escala da cabeça (rosto, cabelo e elmo acompanham): um pouco maior que a real, lê melhor de cima
HS = 1.14


# ---------------------------------------------------------------- cena e esqueleto

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_rig():
    bpy.ops.import_scene.gltf(filepath=KNIGHT)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    keep = {'1H_Sword', '1H_Sword_Offhand', '2H_Sword', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield'}
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o.name not in keep:
            bpy.data.objects.remove(o, do_unlink=True)
    for o in bpy.data.objects:
        if o.type == 'MESH':
            o.scale = o.scale * WEAPON_SCALE
    return arm


def stretch_rig(arm):
    """Alonga pernas e braços; o tronco sobe o mesmo tanto que as pernas cresceram."""
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones
    ul, ll = eb['upperleg.l'], eb['lowerleg.l']
    lift = (ul.length * (STRETCH['upperleg'] - 1)) + (ll.length * (STRETCH['lowerleg'] - 1))
    lift *= 0.985  # as pernas KayKit não são perfeitamente verticais

    legs = {n for b in eb if (n := b.name).split('.')[0] in ('upperleg', 'lowerleg', 'foot', 'toes')}
    upper = [b for b in eb if b.name not in legs and b.name != 'root' and not b.name.startswith(('kneeIK', 'control', 'heelIK', 'IK-'))]
    for b in upper:
        b.head.z += lift
        b.tail.z += lift
    for s in ('l', 'r'):
        up, lo, ft = (eb[f'{n}.{s}'] for n in ('upperleg', 'lowerleg', 'foot'))
        up.head.z += lift
        # coxa e canela quase retas, joelho um tico à frente; o tornozelo fica onde estava
        ankle = ft.head.copy()
        total = up.head.z - ankle.z
        thigh = total * 0.527
        knee = Vector((up.head.x, (up.head.y + ankle.y) / 2 - 0.012, up.head.z - thigh))
        up.tail = knee
        lo.head = knee
        lo.tail = ankle
        # braços: alonga e empurra mão/pulso para fora
        ua, la, wr, hd, hs = (eb[f'{n}.{s}'] for n in ('upperarm', 'lowerarm', 'wrist', 'hand', 'handslot'))
        old_wrist = la.tail.copy()
        ua.tail = ua.head + (ua.tail - ua.head) * STRETCH['upperarm']
        la.head = ua.tail.copy()
        la.tail = la.head + (old_wrist - Vector(la.head)).normalized() * (0.259 * STRETCH['lowerarm'])
        shift = la.tail - old_wrist
        for b in (wr, hd, hs):
            b.head += shift
            b.tail += shift
    bpy.ops.object.mode_set(mode='OBJECT')
    # só os ossos do corpo deformam (controles de IK e encaixes de arma não)
    for b in arm.data.bones:
        b.use_deform = b.name.split('.')[0] in ('hips', 'spine', 'chest', 'head', 'upperarm', 'lowerarm', 'wrist', 'hand', 'upperleg', 'lowerleg', 'foot', 'toes')


def joints(arm):
    """Posições (repouso) das juntas no espaço do mundo."""
    j = {}
    for b in arm.data.bones:
        j[b.name] = arm.matrix_world @ b.head_local
        j[b.name + ':tail'] = arm.matrix_world @ b.tail_local
    return j


# ---------------------------------------------------------------- materiais

def mat(name, color, rough=0.62, emit=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    c = tuple(((color >> s) & 255) / 255 for s in (16, 8, 0))
    lin = tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)
    p.inputs['Base Color'].default_value = (*lin, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = 0.0
    m.diffuse_color = (*lin, 1)  # cor no modo Workbench (renders de prévia)
    if emit:
        p.inputs['Emission Color'].default_value = (*lin, 1)
        p.inputs['Emission Strength'].default_value = emit
    return m


# ---------------------------------------------------------------- corpo em metaballs

class Body:
    """Lista de elementos (cápsulas/elipsoides) com uma região de cor cada."""

    def __init__(self):
        self.els = []  # (tipo, centro, rot, dims, raio, região)

    def capsule(self, a, b, r, region, r_stiff=2.0):
        a, b = Vector(a), Vector(b)
        d = b - a
        q = Vector((1, 0, 0)).rotation_difference(d.normalized())
        self.els.append(('CAPSULE', (a + b) / 2, q, (d.length / 2, 0, 0), r, region, r_stiff))

    def blob(self, c, size, region, r=1.0, rot=Quaternion(), stiff=2.0):
        self.els.append(('ELLIPSOID', Vector(c), rot, size, r, region, stiff))

    def build(self, name, regions, res=0.022, target_tris=None):
        mb = bpy.data.metaballs.new(name)
        mb.resolution = res
        mb.render_resolution = res
        mb.threshold = 0.6
        # com limiar 0,6 e rigidez 2 a superfície fica em 0,575 × raio: compensa para que os
        # números acima sejam as medidas reais (raio da cápsula, semieixos do elipsoide)
        K = 1 / 0.575
        for kind, c, q, dims, r, _reg, stiff in self.els:
            e = mb.elements.new(type=kind)
            e.co = c
            e.rotation = q
            e.stiffness = stiff
            if kind == 'CAPSULE':
                e.radius = r * K
                e.size_x = dims[0]
            else:
                e.radius = K
                e.size_x, e.size_y, e.size_z = dims
        ob = bpy.data.objects.new(name + '_mb', mb)
        bpy.context.collection.objects.link(ob)
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob, do_unlink=True)
        mesh_ob = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(mesh_ob)
        # reduz e alisa
        dec = mesh_ob.modifiers.new('dec', 'DECIMATE')
        tris = sum(len(p.vertices) - 2 for p in me.polygons)
        dec.ratio = min(1.0, (target_tris or BODY_TRIS) / max(1, tris))
        bpy.context.view_layer.objects.active = mesh_ob
        bpy.ops.object.modifier_apply(modifier='dec')
        # pinta cada face pela região do elemento mais próximo
        names = list(regions)
        for n in names:
            me.materials.append(regions[n])
        for poly in me.polygons:
            p = poly.center
            best, bd = 0, 1e9
            for kind, c, q, dims, r, reg, _s in self.els:
                if kind == 'CAPSULE':
                    ax = q @ Vector((1, 0, 0))
                    t = max(-dims[0], min(dims[0], (p - c).dot(ax)))
                    d = (p - (c + ax * t)).length - r * 0.5
                else:
                    loc = q.inverted() @ (p - c)
                    d = Vector((loc.x / max(dims[0], 1e-3), loc.y / max(dims[1], 1e-3), loc.z / max(dims[2], 1e-3))).length * min(dims) - min(dims)
                if d < bd:
                    best, bd = names.index(reg), d
            poly.material_index = best
            poly.use_smooth = True
        return mesh_ob


def skin_to(ob, arm):
    """Pesos automáticos (calor) no esqueleto."""
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')


# ---------------------------------------------------------------- peças rígidas lisas

def piece(name, arm, bone, prim, loc, scale=(1, 1, 1), rot=(0, 0, 0), material=None, subsurf=1, bevel=0.0, smooth=True):
    """Cria uma primitiva no mundo e a prende rigidamente ao osso (peso 1)."""
    if prim == 'sphere':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=SIDES, ring_count=6, radius=1, location=loc)
    elif prim == 'ico':
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=loc)
    elif prim == 'cyl':
        bpy.ops.mesh.primitive_cylinder_add(vertices=SIDES, radius=1, depth=2, location=loc)
    elif prim == 'cube':
        bpy.ops.mesh.primitive_cube_add(size=2, location=loc)
    elif prim == 'cone':
        bpy.ops.mesh.primitive_cone_add(vertices=SIDES, radius1=1, radius2=0, depth=2, location=loc)
    elif prim == 'torus':
        bpy.ops.mesh.primitive_torus_add(major_radius=1, minor_radius=0.08, major_segments=14, minor_segments=4, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = scale
    ob.rotation_euler = rot
    subsurf = 0  # facetado: nada de subdivisão
    if bevel:
        m = ob.modifiers.new('bev', 'BEVEL')
        m.width = bevel
        m.segments = 1
    if subsurf:
        m = ob.modifiers.new('sub', 'SUBSURF')
        m.levels = subsurf
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for p in ob.data.polygons:
        p.use_smooth = smooth
    if material:
        ob.data.materials.append(material)
    vg = ob.vertex_groups.new(name=bone)
    vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')
    mod = ob.modifiers.new('arm', 'ARMATURE')
    mod.object = arm
    ob.parent = arm
    ob.matrix_parent_inverse = arm.matrix_world.inverted()
    return ob


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


# ---------------------------------------------------------------- base humana

def humanoid(j, b: Body, *, skin='skin', top='top', sleeve='sleeve', legs='legs', boots='boots', hands='hands', bulk=1.0, neck='skin', head=True):
    """Corpo em metaballs: tronco, membros, mãos e pés, cabeça opcional."""
    hips, chest, headj = j['hips'], j['chest'], j['head']
    spine = j['spine']
    # tronco: quadril, cintura e peito (as metaballs se somam: medidas um pouco abaixo do real)
    # tronco em V: cintura enxuta, peito e costas largos
    b.blob(hips + Vector((0, 0, 0.08)), (0.155 * bulk, 0.1, 0.11), legs)
    # pilha de elipsoides do quadril ao peito (sem "cintura de vespa" entre dois blocos)
    z0, z1 = hips.z + 0.2, chest.z + 0.2
    n = 6
    for i in range(n):
        t = i / (n - 1)
        w = 0.15 + (0.205 - 0.15) * (t ** 1.4)
        d = 0.095 + 0.02 * t
        b.blob(Vector((0, 0.005 * t, z0 + (z1 - z0) * t)), (w * bulk * 0.85, d * 0.85, 0.09), top, stiff=1.2)
    for s in ('l', 'r'):
        sh = j[f'upperarm.{s}']
        b.blob(sh + Vector((0, 0, -0.01)), (0.075, 0.075, 0.07), sleeve)
    b.capsule(headj + Vector((0, 0, -0.02)), headj + Vector((0, 0, 0.1)), 0.06, neck)
    for s in ('l', 'r'):
        ua, la, wr = j[f'upperarm.{s}'], j[f'lowerarm.{s}'], j[f'wrist.{s}']
        b.capsule(ua, la, 0.064 * bulk, sleeve)
        b.capsule(la, wr, 0.054 * bulk, sleeve)
        b.blob((wr + j[f'hand.{s}:tail']) / 2, (0.065, 0.038, 0.03), hands)
        ul, ll, ft = j[f'upperleg.{s}'], j[f'lowerleg.{s}'], j[f'foot.{s}']
        b.capsule(ul + Vector((0, 0, -0.03)), ll, 0.085, legs)
        b.capsule(ll, ft + Vector((0, 0, 0.05)), 0.063, legs)
        b.capsule(ft + Vector((0, 0, 0.08)), ft + Vector((0, 0, -0.02)), 0.068, boots)
        b.capsule(ft + Vector((0, 0.02, -0.07)), j[f'toes.{s}:tail'] + Vector((0, 0.03, 0.01)), 0.052, boots)
    if head:
        h = head_center(j)
        b.blob(h, (0.118 * HS, 0.13 * HS, 0.15 * HS), skin)
        b.blob(h + Vector((0, -0.035, -0.085)) * HS, (0.085 * HS, 0.09 * HS, 0.07 * HS), skin)  # mandíbula
        b.blob(h + Vector((0, -0.13, -0.01)) * HS, (0.018 * HS, 0.025 * HS, 0.03 * HS), skin)  # nariz
        for s in (-1, 1):
            b.blob(h + Vector((s * 0.115, 0.0, 0.0)) * HS, (0.02 * HS, 0.035 * HS, 0.045 * HS), skin)  # orelhas


def hs(t):
    return tuple(v * HS for v in t)


def head_center(j):
    return j['head'] + Vector((0, 0, 0.17 + 0.03 * HS))


def hv(h, x, y, z):
    """Ponto na cabeça (offset na escala HS)."""
    return h + Vector((x, y, z)) * HS


def face_details(arm, j, eyes=0x1a1414, brows=0x3a2a20, mouth=0x7a3c30):
    h = head_center(j)
    out = []
    for s in (-1, 1):
        out.append(piece('eye', arm, 'head', 'sphere', hv(h, s * 0.045, -0.118, 0.02), hs((0.013, 0.01, 0.017)), material=mat('eyes', eyes, 0.3), subsurf=0))
        out.append(piece('brow', arm, 'head', 'cube', hv(h, s * 0.048, -0.122, 0.064), hs((0.034, 0.014, 0.01)), (0, 0, s * -0.15), material=mat('brows', brows), subsurf=1, bevel=0.004))
    out.append(piece('mouth', arm, 'head', 'cube', hv(h, 0, -0.112, -0.075), hs((0.028, 0.008, 0.006)), material=mat('mouth', mouth), subsurf=0))
    return out


# ---------------------------------------------------------------- heróis

def hero_renato(arm, j):
    SKIN = 0xb97b55
    regions = {
        'skin': mat('skin', SKIN, 0.7), 'top': mat('shirt', 0x9cc2ee), 'sleeve': mat('shirt', 0x9cc2ee),
        'legs': mat('trousers', 0x283149), 'boots': mat('shoes', 0x2a1c16, 0.4), 'hands': mat('skin', SKIN, 0.7),
    }
    b = Body()
    humanoid(j, b, bulk=1.12)
    body = b.build('Renato_Body', regions)
    skin_to(body, arm)
    parts = []
    h = head_center(j)
    SILVER = [mat('hair_a', 0xe6e8ec, 0.8), mat('hair_b', 0xcdd0d6, 0.8)]
    # topete grisalho: volume alto penteado para trás
    for i, (x, y, z, sx, sy, sz, rx) in enumerate([
        (0, 0.0, 0.13, 0.13, 0.14, 0.06, 0.0),
        (0, 0.06, 0.1, 0.13, 0.1, 0.08, 0.3),
        (0, -0.07, 0.15, 0.115, 0.07, 0.06, -0.4),
        (0, 0.11, 0.02, 0.12, 0.06, 0.1, 0.0),
        (-0.115, 0.01, 0.06, 0.03, 0.1, 0.07, 0.0),
        (0.115, 0.01, 0.06, 0.03, 0.1, 0.07, 0.0),
    ]):
        parts.append(piece(f'hair{i}', arm, 'head', 'sphere', hv(h, x, y, z), hs((sx, sy, sz)), (rx, 0, 0), material=SILVER[i % 2], subsurf=1))
    parts += face_details(arm, j, brows=0xa8a49e)
    # gola aberta, corrente de ouro, botões e cinto
    c = j['chest'] + Vector((0, 0, 0.2))
    for s in (-1, 1):
        parts.append(piece('collar', arm, 'chest', 'cube', c + Vector((s * 0.075, -0.095, 0.02)), (0.05, 0.008, 0.035), (0.35, 0, s * 0.45), material=mat('collar', 0xd8e6f6), subsurf=1, bevel=0.005))
    parts.append(piece('chain', arm, 'chest', 'torus', c + Vector((0, -0.05, -0.01)), (0.08, 0.09, 0.08), (math.radians(65), 0, 0), material=mat('gold', 0xe2b443, 0.25), subsurf=0))
    for z in (-0.08, -0.17, -0.26):
        parts.append(piece('button', arm, 'chest', 'sphere', c + Vector((0, -0.125, z)), (0.01, 0.006, 0.01), material=mat('button', 0xeef3fa), subsurf=0))
    parts.append(piece('belt', arm, 'hips', 'cyl', j['hips'] + Vector((0, 0, 0.17)), (0.19, 0.125, 0.025), material=mat('belt', 0x1d1a18, 0.4), subsurf=1))
    parts.append(piece('buckle', arm, 'hips', 'cube', j['hips'] + Vector((0, -0.128, 0.17)), (0.025, 0.006, 0.018), material=mat('gold', 0xe2b443, 0.25), subsurf=0))
    # bola de futebol na mão esquerda
    slot = j['handslot.l']
    ball = piece('ball', arm, 'handslot.l', 'ico', slot + Vector((0, -0.06, -0.02)), (0.11, 0.11, 0.11), material=mat('ball_w', 0xf2f2f2, 0.5), subsurf=0)
    ball_patches(ball, arm, 'handslot.l', slot + Vector((0, -0.06, -0.02)), 0.11)
    detail = join(parts, 'Renato_Detail')
    return [body, detail]


def ball_patches(ball, arm, bone, center, r):
    """Gomos pretos: as faces em volta dos 12 vértices de valência 5 (os cantos do icosaedro)."""
    me = ball.data
    deg = [0] * len(me.vertices)
    for e in me.edges:
        for v in e.vertices:
            deg[v] += 1
    black = mat('ball_b', 0x141414, 0.5)
    me.materials.append(black)
    corners = {i for i, d in enumerate(deg) if d == 5}
    for p in me.polygons:
        if corners & set(p.vertices):
            p.material_index = 1


STEEL, STEEL_D, STEEL_L, GOLD = 0x9aa0a8, 0x5e636b, 0xc4cad2, 0xe2b443


def hero_ezra(arm, j):
    regions = {
        'skin': mat('skin_e', 0xd8a27c), 'top': mat('mail', STEEL_D, 0.5), 'sleeve': mat('mail', STEEL_D, 0.5),
        'legs': mat('mail', STEEL_D, 0.5), 'boots': mat('steel', STEEL, 0.35), 'hands': mat('steel_d', STEEL_D, 0.4),
    }
    b = Body()
    humanoid(j, b, bulk=1.08, head=False, neck='top')
    body = b.build('Ezra_Body', regions)
    skin_to(body, arm)
    st, sd, sl, gd = mat('steel', STEEL, 0.35), mat('steel_d', STEEL_D, 0.4), mat('steel_l', STEEL_L, 0.3), mat('gold', GOLD, 0.3)
    parts = []
    h = head_center(j)
    # elmo fechado (grande elmo arredondado) com fenda e respiros
    parts.append(piece('helm', arm, 'head', 'cyl', hv(h, 0, 0, 0.01), hs((0.135, 0.145, 0.17)), material=st, subsurf=1, bevel=0.03))
    parts.append(piece('helm_top', arm, 'head', 'sphere', hv(h, 0, 0, 0.17), hs((0.135, 0.145, 0.05)), material=st, subsurf=0))
    parts.append(piece('visor', arm, 'head', 'cube', hv(h, 0, -0.14, 0.04), hs((0.1, 0.012, 0.012)), material=mat('slit', 0x101014, 0.9), subsurf=0))
    parts.append(piece('ridge', arm, 'head', 'cube', hv(h, 0, -0.145, -0.05), hs((0.01, 0.01, 0.07)), material=sl, subsurf=1, bevel=0.004))
    parts.append(piece('gorget', arm, 'head', 'cyl', j['head'] + Vector((0, 0, 0.05)), (0.12, 0.12, 0.05), material=sd, subsurf=1, bevel=0.02))
    # peitoral, cruz e saiote
    c = j['chest']
    parts.append(piece('breast', arm, 'chest', 'sphere', c + Vector((0, -0.02, 0.1)), (0.26, 0.17, 0.2), material=st, subsurf=0))
    parts.append(piece('cross_v', arm, 'chest', 'cube', c + Vector((0, -0.19, 0.1)), (0.018, 0.01, 0.09), material=gd, subsurf=1, bevel=0.004))
    parts.append(piece('cross_h', arm, 'chest', 'cube', c + Vector((0, -0.19, 0.13)), (0.055, 0.01, 0.016), material=gd, subsurf=1, bevel=0.004))
    parts.append(piece('belt', arm, 'hips', 'cyl', j['hips'] + Vector((0, 0, 0.17)), (0.23, 0.165, 0.03), material=gd, subsurf=1))
    parts.append(piece('tabard', arm, 'hips', 'cube', j['hips'] + Vector((0, -0.16, -0.05)), (0.09, 0.01, 0.2), material=mat('tabard', 0xe8d9a8), subsurf=1, bevel=0.01))
    parts.append(piece('fauld', arm, 'hips', 'cyl', j['hips'] + Vector((0, 0, 0.05)), (0.24, 0.17, 0.09), material=st, subsurf=1, bevel=0.02))
    for s, bone in ((1, 'l'), (-1, 'r')):
        sh = j[f'upperarm.{bone}']
        parts.append(piece('pauldron', arm, f'upperarm.{bone}', 'sphere', sh + Vector((s * 0.03, 0, 0.03)), (0.14, 0.13, 0.11), material=sl, subsurf=0))
        parts.append(piece('couter', arm, f'lowerarm.{bone}', 'sphere', j[f'lowerarm.{bone}'], (0.075, 0.075, 0.075), material=sl, subsurf=0))
        parts.append(piece('vambrace', arm, f'lowerarm.{bone}', 'cyl', (j[f'lowerarm.{bone}'] * 0.4 + j[f'wrist.{bone}'] * 0.6), (0.068, 0.068, 0.1), (0, math.pi / 2, 0), material=st, subsurf=1))
        parts.append(piece('cuisse', arm, f'upperleg.{bone}', 'cyl', (j[f'upperleg.{bone}'] + j[f'lowerleg.{bone}']) / 2 + Vector((0, 0, 0.02)), (0.125, 0.125, 0.2), material=st, subsurf=1, bevel=0.02))
        parts.append(piece('poleyn', arm, f'lowerleg.{bone}', 'sphere', j[f'lowerleg.{bone}'] + Vector((0, -0.05, 0)), (0.085, 0.07, 0.085), material=sl, subsurf=0))
        parts.append(piece('greave', arm, f'lowerleg.{bone}', 'cyl', (j[f'lowerleg.{bone}'] + j[f'foot.{bone}']) / 2 + Vector((0, 0, 0.03)), (0.095, 0.095, 0.19), material=st, subsurf=1, bevel=0.02))
    # capa dourada nas costas
    parts.append(piece('cape', arm, 'chest', 'cube', c + Vector((0, 0.17, -0.28)), (0.2, 0.015, 0.5), (-0.1, 0, 0), material=mat('cape', 0xd9a632, 0.8), subsurf=1, bevel=0.01))
    detail = join(parts, 'Ezra_Armor')
    # auréola (brilha sozinha)
    halo = piece('halo', arm, 'head', 'torus', h + Vector((0, 0.02, 0.3)), (0.16, 0.16, 0.16), (0.2, 0, 0), material=mat('halo', 0xffe9a0, 0.5, emit=2.0), subsurf=0)
    halo.name = 'Halo_Glow'
    return [body, detail, halo]


HEROES = {'renato': hero_renato, 'ezra': hero_ezra}


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    hero, out = argv[0], argv[1]
    reset()
    arm = import_rig()
    stretch_rig(arm)
    bpy.context.view_layer.update()
    j = joints(arm)
    HEROES[hero](arm, j)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_skins=True,
                              export_yup=True, export_apply=False, export_animation_mode='ACTIONS')
    print('OK', out)


if __name__ == '__main__':
    main()
