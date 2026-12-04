"""
Corpo-base humano (manequim) em proporções reais, sobre o esqueleto KayKit:

    python tools/blender/bodybase.py -- <saida_prefixo> [--glb saida.glb]

Medidas em "cabeças" (H = altura / 7,5), homem adulto robusto:
- virilha na metade da altura; joelho a 0,285·altura; tornozelo a 0,04·altura;
- ombros (deltoides) com 2 H de largura; quadril com 1,5 H;
- cotovelo na altura da cintura, pulso na altura da virilha, ponta dos dedos no meio da coxa.
Gera o esqueleto ajustado, o corpo em metaballs (facetado: ~10 lados por membro) e renderiza
frente, perfil e costas com as linhas de cabeça ao fundo.
"""
import math
import sys

import bpy
from mathutils import Vector, Matrix

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import heroforge as hf  # noqa: E402

HEIGHT = 2.3
H = HEIGHT / 7.5  # uma cabeça

# alvos das juntas (Blender: +Z cima, −Y frente, +X esquerda do personagem)
J = {
    'hips': 1.07,          # junta do quadril (pelve)
    'hipjoint': 1.17,      # cabeça do fêmur
    'hip_x': 0.095,
    'knee': HEIGHT * 0.285,
    'ankle': HEIGHT * 0.04,
    'spine': 1.27,
    'chest': 1.52,
    'neck': 1.9,           # base do pescoço (osso head)
    'shoulder': 1.84,      # junta do ombro
    'shoulder_x': 0.185,
    'humerus': HEIGHT * 0.186,
    'forearm': HEIGHT * 0.146,
    'hand': HEIGHT * 0.108,
}


def rig_to_human(arm):
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones

    def put(name, head, tail):
        b = eb[name]
        b.head = Vector(head)
        b.tail = Vector(tail)

    put('hips', (0, 0, J['hips']), (0, 0, J['spine']))
    put('spine', (0, 0, J['spine']), (0, 0, J['chest']))
    put('chest', (0, 0, J['chest']), (0, 0, J['neck'] - 0.02))
    put('head', (0, 0.005, J['neck']), (0, 0.005, J['neck'] + 0.3))
    for s, sx in (('l', 1), ('r', -1)):
        x0 = sx * J['shoulder_x']
        e = x0 + sx * J['humerus']
        w = e + sx * J['forearm']
        put(f'upperarm.{s}', (x0, 0, J['shoulder']), (e, 0.01, J['shoulder']))
        put(f'lowerarm.{s}', (e, 0.01, J['shoulder']), (w, 0, J['shoulder']))
        put(f'wrist.{s}', (w, 0, J['shoulder']), (w + sx * 0.05, 0, J['shoulder']))
        put(f'hand.{s}', (w + sx * 0.05, 0, J['shoulder']), (w + sx * J['hand'], 0, J['shoulder']))
        hs = eb[f'handslot.{s}']
        d = hs.tail - hs.head
        hs.head = Vector((w + sx * 0.09, 0, J['shoulder'] - 0.035))
        hs.tail = hs.head + d
        hx = sx * J['hip_x']
        put(f'upperleg.{s}', (hx, 0, J['hipjoint']), (hx * 0.97, -0.012, J['knee']))
        put(f'lowerleg.{s}', (hx * 0.97, -0.012, J['knee']), (hx * 0.95, 0.0, J['ankle']))
        put(f'foot.{s}', (hx * 0.95, 0.0, J['ankle']), (hx * 0.95, -0.12, 0.025))
        put(f'toes.{s}', (hx * 0.95, -0.12, 0.025), (hx * 0.95, -0.23, 0.025))
    bpy.ops.object.mode_set(mode='OBJECT')
    for b in arm.data.bones:
        b.use_deform = b.name.split('.')[0] in ('hips', 'spine', 'chest', 'head', 'upperarm', 'lowerarm', 'wrist', 'hand', 'upperleg', 'lowerleg', 'foot', 'toes')


# medidas de um homem de 1,80 m (antropometria média) convertidas para a altura do personagem
M = HEIGHT / 1.80


def human_body(j, b: hf.Body, bulk=1.0, region='skin'):
    """Anatomia em metaballs (T-pose). Números em metros reais × M; 0,9 compensa a fusão das bolhas."""
    R = region
    m = M * 0.92 * bulk
    hx = J['hip_x']
    # ---- tronco: largura/profundidade reais (peito 32×24 cm, cintura 30×20, quadril 35×24)
    b.blob((0, 0.0, 1.16), (0.158 * m, 0.115 * m, 0.09 * M), R)                 # quadril
    for s in (-1, 1):
        b.blob((s * 0.06 * M, 0.05 * M, 1.11), (0.07 * m, 0.065 * m, 0.08 * M), R)  # glúteos
    b.blob((0, 0.0, 1.32), (0.13 * m, 0.095 * m, 0.1 * M), R)                   # cintura
    b.blob((0, 0.0, 1.47), (0.148 * m, 0.105 * m, 0.09 * M), R)                # costelas baixas
    b.blob((0, 0.0, 1.62), (0.172 * m, 0.118 * m, 0.1 * M), R)                 # peito
    b.blob((0, 0.02, 1.68), (0.19 * m, 0.09 * m, 0.08 * M), R)                  # dorsais (V)
    b.blob((0, -0.03 * M, 1.66), (0.14 * m, 0.08 * m, 0.065 * M), R)           # peitoral
    b.blob((0, 0.03 * M, 1.74), (0.15 * m, 0.08 * m, 0.07 * M), R)             # trapézio/costas
    b.capsule((0, 0.012, 1.86), (0, 0.012, 1.98), 0.047 * M, R)               # pescoço
    for s in (-1, 1):
        b.capsule((s * 0.03, 0.02, 1.87), (s * 0.15 * M, 0.01, 1.83), 0.035 * M, R)  # trapézio
        b.blob((s * 0.195 * M, 0.0, 1.81), (0.06 * m, 0.062 * m, 0.068 * M), R)    # deltoide
    # ---- braços (T-pose: ao longo de X)
    sh, hu, fo = J['shoulder'], J['humerus'], J['forearm']
    for s in (-1, 1):
        x0 = s * J['shoulder_x']
        e = x0 + s * hu
        w = e + s * fo
        b.capsule((x0, 0, sh), (e, 0.008, sh), 0.045 * m, R)                       # braço Ø 10 cm
        b.blob(((x0 + e) / 2, -0.01, sh), (0.1 * M, 0.04 * m, 0.04 * m), R)       # bíceps/tríceps
        b.capsule((e, 0.008, sh), (e + s * fo * 0.5, 0, sh), 0.043 * m, R)         # antebraço Ø 9 cm
        b.capsule((e + s * fo * 0.5, 0, sh), (w, 0, sh), 0.03 * m, R)              # pulso Ø 6 cm
        b.blob((w + s * 0.075 * M, 0, sh - 0.005), (0.07 * M, 0.016 * M, 0.042 * M), R)  # mão 19×8,5 cm
        b.capsule((w + s * 0.02 * M, -0.025 * M, sh - 0.01), (w + s * 0.06 * M, -0.05 * M, sh - 0.02), 0.012 * M, R)
    # ---- pernas (coxa Ø 17 cm, joelho 10, panturrilha 12, tornozelo 7; pé 27×10)
    for s in (-1, 1):
        x = s * hx
        b.capsule((x * 1.05, 0, J['hipjoint'] - 0.06), (x, -0.012, J['knee']), 0.058 * m, R)
        b.blob((x * 1.15, -0.012, 0.99), (0.06 * m, 0.07 * m, 0.17 * M), R)        # coxa
        b.capsule((x * 0.97, -0.012, J['knee']), (x * 0.95, 0.0, J['ankle'] + 0.03), 0.042 * m, R)
        b.blob((x * 0.97, 0.022, 0.5), (0.05 * m, 0.052 * m, 0.11 * M), R)        # panturrilha
        b.blob((x * 0.95, -0.075, 0.035), (0.045 * M, 0.125 * M, 0.03 * M), R)    # pé
        b.blob((x * 0.95, 0.02, 0.05), (0.032 * M, 0.035 * M, 0.04 * M), R)       # calcanhar
    # ---- cabeça (23,5 × 15,5 × 20 cm; queixo em 2,0, topo em 2,3)
    b.blob((0, 0.012, 2.17), (0.08 * M, 0.098 * M, 0.1 * M), R)              # crânio
    b.blob((0, -0.022, 2.065), (0.062 * M, 0.072 * M, 0.055 * M), R)          # mandíbula
    b.blob((0, -0.1 * M, 2.13), (0.011 * M, 0.02 * M, 0.025 * M), R)           # nariz
    for s in (-1, 1):
        b.blob((s * 0.075 * M, 0.01, 2.15), (0.012 * M, 0.02 * M, 0.03 * M), R)  # orelhas


def a_pose(arm, deg=48):
    """Abaixa os braços (A-pose) só para o render."""
    if arm.animation_data:
        arm.animation_data_clear()
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix()
    bpy.context.view_layer.update()
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE')
    for s, sx in (('l', 1), ('r', -1)):
        pb = arm.pose.bones[f'upperarm.{s}']
        head = pb.head.copy()
        R = Matrix.Translation(head) @ Matrix.Rotation(math.radians(deg * sx), 4, 'Y') @ Matrix.Translation(-head)
        pb.matrix = R @ pb.matrix
    bpy.ops.object.mode_set(mode='OBJECT')


def render_views(prefix, color='MATERIAL'):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    # textura com a luz já assada: mostra sem luz extra
    sc.display.shading.light = 'FLAT' if color == 'TEXTURE' else 'STUDIO'
    sc.display.shading.color_type = color
    sc.display.shading.show_cavity = True
    sc.display.shading.show_object_outline = True
    sc.display.shading.object_outline_color = (0.02, 0.02, 0.03)
    sc.render.resolution_x, sc.render.resolution_y = 700, 1100
    sc.render.film_transparent = False
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.display.shading.background_type = 'VIEWPORT'
    sc.display.shading.background_color = (0.11, 0.1, 0.13)
    # linhas de cabeça ao fundo (0 a 7,5 H)
    line = hf.mat('guide', 0x4a4458, 1.0)
    for i in range(9):
        z = min(HEIGHT, i * H)
        bpy.ops.mesh.primitive_torus_add(major_radius=1.4, minor_radius=0.004, major_segments=64, minor_segments=3, location=(0, 0, z))
        o = bpy.context.active_object
        o.data.materials.append(line)
    # três cópias do personagem lado a lado: frente, perfil, costas
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 2.7
    cam.location = (0, -10, HEIGHT / 2)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.camera = cam
    for name, rz in (('frente', 0), ('perfil', math.pi / 2), ('costas', math.pi), ('tres_quartos', -0.6)):
        # a câmera gira em volta do personagem (frente = olhando para +Y a partir de −Y)
        cam.location = (10 * math.sin(rz), -10 * math.cos(rz), HEIGHT / 2)
        cam.rotation_euler = (math.pi / 2, 0, rz)
        bpy.context.view_layer.update()
        sc.render.filepath = f'{prefix}_{name}.png'
        bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    prefix = argv[0]
    glb = argv[argv.index('--glb') + 1] if '--glb' in argv else None
    hf.reset()
    arm = hf.import_rig()
    for o in list(bpy.data.objects):
        if o.type == 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)
    rig_to_human(arm)
    bpy.context.view_layer.update()
    j = hf.joints(arm)
    b = hf.Body()
    human_body(j, b)
    body = b.build('Body', {'skin': hf.mat('clay', 0xb9b1a8, 0.8)}, res=0.016, target_tris=2400)
    hf.skin_to(body, arm)
    if glb:
        bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_animations=True, export_skins=True, export_animation_mode='ACTIONS')
    a_pose(arm)
    render_views(prefix)
    tris = sum(len(p.vertices) - 2 for p in body.data.polygons)
    print('OK', prefix, 'tris', tris)


if __name__ == '__main__':
    main()
