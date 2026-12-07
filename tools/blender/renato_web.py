"""
Exporta o Renato detalhado (fonte: tools/blender/source/renato/Renato.fbx, com as ações
Correr/Pular/Deslizar) para o GLB da versão web, com os nomes de clipe que o heroAnimator.ts procura:

    Run_Real  = Correr            Walk_Real = Correr
    Idle_Real = Pular 1–5 (em pé, antes de agachar)
    Jump_Real = Pular 19–27 (subida)      Fall_Real = Pular 28–34 (descida)
    Slide_Real = Deslizar

No pulo e na queda a translação do quadril sai do clipe: quem sobe e desce é a física do jogo.
A textura é tools/blender/source/renato/renato_basecolor.png (256 px), com filtro "pixel" (Closest).

    python tools/blender/renato_web.py -- <Renato.fbx> <textura.png> <saida.glb>
"""
import sys

import bpy

args = sys.argv[sys.argv.index('--') + 1:]
FBX, TEX, OUT = args[:3]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=FBX)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
src = {a.name.split('|')[-1]: a for a in bpy.data.actions}


def fcurves(action):
    if hasattr(action, 'fcurves') and not hasattr(action, 'layers'):
        return list(action.fcurves)
    out = []
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                out += list(bag.fcurves)
    return out


def clip(name, base, f0, f1, drop_hips_loc=False):
    a = src[base].copy()
    a.name = name
    for fc in list(fcurves(a)):
        if drop_hips_loc and fc.data_path == 'pose.bones["Hips"].location':
            fc.keyframe_points.clear()
            continue
        # amostra a curva no intervalo e regrava a partir do quadro 1
        vals = [(f - f0 + 1, fc.evaluate(f)) for f in range(f0, f1 + 1)]
        fc.keyframe_points.clear()
        fc.keyframe_points.add(len(vals))
        for kp, (f, v) in zip(fc.keyframe_points, vals):
            kp.co = (f, v)
            kp.interpolation = 'LINEAR'
        fc.update()
    if drop_hips_loc:
        # curvas esvaziadas: tira do canal (o exportador ignora curvas sem chave)
        for layer in getattr(a, 'layers', []):
            for strip in layer.strips:
                for bag in strip.channelbags:
                    for fc in list(bag.fcurves):
                        if len(fc.keyframe_points) == 0:
                            bag.fcurves.remove(fc)
    a.use_fake_user = True
    a.frame_range = (1, f1 - f0 + 1)
    return a


n_run = int(src['Correr'].frame_range[1])
n_slide = int(src['Deslizar'].frame_range[1])
clip('Run_Real', 'Correr', 1, n_run)
clip('Walk_Real', 'Correr', 1, n_run)
clip('Idle_Real', 'Pular', 1, 5)
clip('Jump_Real', 'Pular', 19, 27, drop_hips_loc=True)
clip('Fall_Real', 'Pular', 28, 34, drop_hips_loc=True)
clip('Slide_Real', 'Deslizar', 1, n_slide)
for k in ('Correr', 'Pular', 'Deslizar'):
    bpy.data.actions.remove(src[k])

# textura de 256 px, filtro pixel
img = bpy.data.images.load(TEX)
img.name = 'renato_basecolor'
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    for n in m.node_tree.nodes:
        if n.type == 'TEX_IMAGE':
            n.image = img
            n.interpolation = 'Closest'

ad = arm.animation_data or arm.animation_data_create()
ad.action = bpy.data.actions['Run_Real']
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', use_selection=False, export_animation_mode='ACTIONS',
    export_force_sampling=True, export_frame_step=1, export_image_format='AUTO', export_yup=True,
)
print('OK', OUT, sorted(a.name for a in bpy.data.actions))
