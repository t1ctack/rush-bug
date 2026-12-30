"""Monta personagens, armas e animações e grava um GLB cru, que otimizar.mjs deixa leve.

Uso: python exportar.py <pasta do mesh2motion-app> <pasta dos clipes descomprimidos> <saída.glb>
"""
import os, sys
import bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from malha import material_cor
from personagens import menino, menina
from armas import ARMAS

# nome no jogo: (arquivo do Mesh2Motion, começo e fim aproveitados, de 0 a 1)
CLIPES = {
    'correr': ('sprint', 0, 1), 'pular': ('jump-running', 0, 1), 'mortal': ('tumbling', 0, 1),
    'deslizar': ('slide', 0, .5), 'levar': ('hit-chest', 0, 1), 'mirar': ('pistol-aim-neutral', 0, 1), 'atirar': ('pistol-shoot', 0, 1),
    'pilotar': ('driving', 0, 1), 'encostar': ('idle-listening', 0, 1), 'falar': ('idle-talking', 0, 1),
    'susto': ('jump-start', .25, .9), 'recuar': ('reject', .18, .62), 'socorro': ('help-two-arms', 0, 1), 'cair': ('death-b', 0, 1), 'festa': ('cheer-two-arms', 0, 1),
}


def preparar(m2m):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(m2m, 'static/assets/human/skeleton.glb'))
    aro = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    for o in list(bpy.data.objects):
        if o != aro: bpy.data.objects.remove(o)
    aro.name = 'Esqueleto'
    # Dois ossos a mais, para o cabelo comprido balançar.
    bpy.context.view_layer.objects.active = aro
    bpy.ops.object.mode_set(mode='EDIT')
    ossos, pai = aro.data.edit_bones, aro.data.edit_bones['head']
    for nome, z0, z1 in (('cabelo_1', 1.68, 1.45), ('cabelo_2', 1.45, 1.2)):
        o = ossos.new(nome); o.head, o.tail, o.parent = (0, .1, z0), (0, .1, z1), pai
        pai = o
    bpy.ops.object.mode_set(mode='OBJECT')
    return aro


def construir(aro):
    mat, saida = material_cor(), []
    for nome, fn in (('menino', menino), ('menina', menina)):
        m = fn(aro); m.sombrear()
        o = m.objeto(nome, aro); o.data.materials.append(mat); saida.append(o)
        print(nome, len(m.v), 'vértices', sum(len(f) - 2 for f in m.f), 'triângulos')
    return saida


def armas():
    mat = bpy.data.materials['Pintura']
    for nome, fn in ARMAS.items():
        m = fn(); m.sombrear(alcance=.12)
        o = m.objeto(nome, liso=False); o.data.materials.append(mat)
        o.data.set_sharp_from_angle(angle=.7) if hasattr(o.data, 'set_sharp_from_angle') else None
        o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))


def animar(aro, pasta):
    aro.animation_data_create()
    for nome, (arquivo, a, b) in CLIPES.items():
        tinha, objs = set(bpy.data.actions), set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(pasta, arquivo + '.glb'))
        acao = next(x for x in bpy.data.actions if x not in tinha)
        for o in set(bpy.data.objects) - objs: bpy.data.objects.remove(o)
        f0, f1 = acao.frame_range
        t = aro.animation_data.nla_tracks.new(); t.name = nome
        s = t.strips.new(nome, 1, acao)
        if acao.slots: s.action_slot = acao.slots[0]
        s.action_frame_start, s.action_frame_end = f0 + (f1 - f0) * a, f0 + (f1 - f0) * b
        t.mute = True


if __name__ == '__main__':
    m2m, clipes, saida = sys.argv[-3:]
    aro = preparar(m2m); construir(aro); armas(); animar(aro, clipes)
    for t in aro.animation_data.nla_tracks: t.mute = False
    bpy.ops.export_scene.gltf(filepath=saida, export_format='GLB', export_animation_mode='NLA_TRACKS', export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_yup=True, export_skins=True, export_morph=False, export_def_bones=False, export_optimize_animation_size=True, export_texcoords=False, export_attributes=True)
