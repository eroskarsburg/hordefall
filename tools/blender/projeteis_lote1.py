"""Projéteis 3D do lote 1: pão (do Pombo) e bola (do Renato) tirados dos GLBs finais; ovelha low-poly.
Uso: python fazer_projeteis.py <pasta dos GLBs> <saída>"""
import bpy, sys, os, math, numpy as np
src,out=sys.argv[-2:]
from mathutils import Matrix, Vector
def limpa():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def exporta(ob,nome):
    for o in bpy.context.scene.objects: o.select_set(o is ob)
    bpy.context.view_layer.objects.active=ob
    bpy.ops.export_scene.gltf(filepath=os.path.join(out,nome),use_selection=True,export_animations=False,export_skins=False,export_yup=True)
def prop(glb,nome,saida,comp):
    limpa(); bpy.ops.import_scene.gltf(filepath=os.path.join(src,glb))
    ob=next(o for o in bpy.context.scene.objects if o.type=='MESH' and o.name.startswith(nome))
    if ob.animation_data: ob.animation_data_clear()
    me=ob.data.copy(); mw=ob.matrix_world.copy()
    novo=bpy.data.objects.new(nome,me); bpy.context.scene.collection.objects.link(novo)
    P=np.array([mw.to_3x3()@v.co for v in me.vertices]); c=(P.max(0)+P.min(0))/2; P-=c
    w,V=np.linalg.eigh(np.cov(P.T)); V=V[:,::-1]
    if np.linalg.det(V)<0: V[:,2]*=-1
    Q=P@V                                   # x = eixo mais longo
    Q=np.stack([-Q[:,1],Q[:,0],Q[:,2]],1)    # comprimento em Y do Blender (= Z do jogo)
    Q*=comp/np.ptp(Q[:,1])
    for v,q in zip(me.vertices,Q): v.co=q
    me.update()
    # recorta o atlas na área usada
    im=next(n.image for n in me.materials[0].node_tree.nodes if n.type=='TEX_IMAGE')
    W,H=im.size; px=np.array(im.pixels[:]).reshape(H,W,4)
    uv=me.uv_layers[0].data; U=np.array([u.uv[:] for u in uv])
    x0,y0=np.floor(U.min(0)*[W,H]).astype(int)-1; x1,y1=np.ceil(U.max(0)*[W,H]).astype(int)+1
    x0,y0=max(0,x0),max(0,y0); x1,y1=min(W,x1),min(H,y1)
    cr=px[y0:y1,x0:x1]; ni=bpy.data.images.new(nome+'_tex',x1-x0,y1-y0); ni.pixels=cr.ravel().tolist(); ni.pack()
    for u,k in zip(uv,U): u.uv=((k[0]*W-x0)/(x1-x0),(k[1]*H-y0)/(y1-y0))
    m=me.materials[0].copy(); me.materials[0]=m
    for n in m.node_tree.nodes:
        if n.type=='TEX_IMAGE': n.image=ni
    print(saida,'tris',len(me.polygons),'tex',x1-x0,y1-y0); exporta(novo,saida)
prop('pombo.glb','Prop_Pao','pao.glb',1.0)
prop('renato.glb','Prop_Bola','bola.glb',1.0)
# ovelha: corpo de lã, cabeça e patas
limpa()
def mat(n,c):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=1; b.inputs['Metallic'].default_value=0; return m
la,pele,olho=mat('La',(.9,.88,.8)),mat('Pele',(.05,.045,.06)),mat('Olho',(.95,.95,.9))
ps=[]
def ico(r,s,p,m,sub=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=r,location=p); o=bpy.context.object; o.scale=s; o.data.materials.append(m); ps.append(o)
ico(.42,(.85,1.1,.8),(0,0,.55),la,2)
for x,y,z in[(.2,.25,.75),(-.2,.2,.78),(.2,-.25,.72),(-.18,-.28,.75),(0,0,.85)]: ico(.2,(1,1,1),(x,y,z),la)
ico(.2,(.8,1.15,.95),(0,-.56,.68),pele); ico(.15,(1,1,.7),(0,-.48,.86),la)
for sx in(-1,1):
    ico(.09,(1.6,.6,.5),(sx*.2,-.5,.72),pele); ico(.045,(1,1,1),(sx*.1,-.73,.74),olho)
    for y in(-.24,.24):
        bpy.ops.mesh.primitive_cube_add(size=1,location=(sx*.17,y,.13)); o=bpy.context.object; o.scale=(.1,.1,.28); o.data.materials.append(pele); ps.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in ps: o.select_set(True)
bpy.context.view_layer.objects.active=ps[0]; bpy.ops.object.join(); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
exporta(bpy.context.object,'ovelha.glb'); print('ovelha',len(bpy.context.object.data.polygons))
sys.stdout.flush(); os._exit(0)
