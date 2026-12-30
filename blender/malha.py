"""Ferramentas de modelagem por código: tubos, folhas e desenhos projetados, com cor e peso por vértice."""
import math, random
import bpy
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree


def cor(h):
    """#rrggbb para linear."""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple((x / 12.92) if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def misto(a, b, t):
    t = max(0, min(1, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def suave(a, b, x):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Malha:
    """Acumula peças num corpo só. Cada vértice guarda cor e pesos de osso."""

    def __init__(self):
        self.v, self.f, self.c, self.w, self.contorno = [], [], [], [], []

    def ponto(self, p, c, w, contorno=1.0):
        self.v.append(Vector(p)); self.c.append(c); self.w.append(w); self.contorno.append(contorno)
        return len(self.v) - 1

    def tubo(self, aneis, seg=14, tampa0=True, tampa1=True, contorno=1.0, quadrado=1.0):
        """aneis: (centro, U, V, ru, rv, cor, pesos). cor e pesos podem ser função do ponto."""
        # Descobre para que lado o tubo anda, para as faces sempre olharem para fora.
        anda = 0
        for a, b in zip(aneis, aneis[1:]):
            anda += (Vector(b[0]) - Vector(a[0])).dot(Vector(a[1]).cross(Vector(a[2]))) * (a[3] + b[3])
        if anda < 0: aneis = [(c, u, -Vector(v), ru, rv, k, w) for c, u, v, ru, rv, k, w in aneis]
        base = []
        for c, u, v, ru, rv, k, w in aneis:
            c, u, v = Vector(c), Vector(u), Vector(v)
            linha = []
            for i in range(seg):
                a = 2 * math.pi * i / seg
                x, y = math.cos(a), math.sin(a)
                if quadrado != 1:
                    x = math.copysign(abs(x) ** quadrado, x); y = math.copysign(abs(y) ** quadrado, y)
                p = c + u * (x * ru) + v * (y * rv)
                linha.append(self.ponto(p, k(p) if callable(k) else k, w(p) if callable(w) else w, contorno))
            base.append(linha)
        for a, b in zip(base, base[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                self.f.append((a[i], a[j], b[j], b[i]))
        for tem, anel, dados, inverte in ((tampa0, base[0], aneis[0], True), (tampa1, base[-1], aneis[-1], False)):
            if tem:
                p = Vector(dados[0])
                k, w = dados[5], dados[6]
                m = self.ponto(p, k(p) if callable(k) else k, w(p) if callable(w) else w, contorno)
                for i in range(seg):
                    j = (i + 1) % seg
                    self.f.append((anel[j], anel[i], m) if inverte else (anel[i], anel[j], m))
        return base

    def caminho(self, pontos, raios, k, w, seg=6, contorno=1.0, achata=1.0, tampa=True):
        """Tubo que segue uma curva. raios: número por ponto."""
        aneis, u = [], None
        for i, p in enumerate(pontos):
            p = Vector(p)
            t = (Vector(pontos[min(i + 1, len(pontos) - 1)]) - Vector(pontos[max(i - 1, 0)])).normalized()
            if u is None:
                u = t.orthogonal().normalized()
            u = (u - t * u.dot(t)).normalized()
            v = t.cross(u)
            r = raios[i]
            aneis.append((p, u, v, r, r * achata, k(i / (len(pontos) - 1)) if callable(k) else k, w(p) if callable(w) else w))
        return self.tubo(aneis, seg, tampa, tampa, contorno)

    def bola(self, c, r, k, w, seg=16, voltas=10, contorno=1.0, forma=None):
        c = Vector(c)
        linhas = []
        for j in range(1, voltas):
            fi = math.pi * j / voltas
            linha = []
            for i in range(seg):
                a = 2 * math.pi * i / seg
                n = Vector((math.sin(fi) * math.cos(a), math.sin(fi) * math.sin(a), math.cos(fi)))
                p = Vector((n.x * r[0], n.y * r[1], n.z * r[2]))
                p = c + (forma(p, n) if forma else p)
                linha.append(self.ponto(p, k(p) if callable(k) else k, w(p) if callable(w) else w, contorno))
            linhas.append(linha)
        for a, b in zip(linhas, linhas[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                self.f.append((a[i], b[i], b[j], a[j]))
        for s, linha in ((1, linhas[0]), (-1, linhas[-1])):
            p = Vector((0, 0, s * r[2]))
            p = c + (forma(p, Vector((0, 0, s))) if forma else p)
            m = self.ponto(p, k(p) if callable(k) else k, w(p) if callable(w) else w, contorno)
            for i in range(seg):
                j = (i + 1) % seg
                self.f.append((m, linha[i], linha[j]) if s > 0 else (m, linha[j], linha[i]))

    def caixa(self, c, d, k, w, eixo=None, contorno=1.0, chanfro=.25):
        """Caixa de cantos macios."""
        m = eixo or (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
        h = [x / 2 for x in d]
        q = min(h) * chanfro
        zs = [(-h[2], q), (-h[2] + q, 0), (h[2] - q, 0), (h[2], q)]
        aneis = [(Vector(c) + m[2] * z, m[0], m[1], (h[0] - e) * 1.19, (h[1] - e) * 1.19, k, w) for z, e in zs]
        self.tubo(aneis, 16, contorno=contorno, quadrado=.42)

    def cubo(self, c, d, k, w=None, mat=1.0, giro=0.0, topo=None):
        """Caixa de quina viva. topo: cor da face de cima."""
        c, h = Vector(c), [x / 2 for x in d]
        cs, sn = math.cos(giro), math.sin(giro)
        def p(x, y, z): return c + Vector(((x * cs - y * sn), (x * sn + y * cs), z))
        X, Y, Z = h
        faces = (((-X, -Y, -Z), (-X, Y, -Z), (X, Y, -Z), (X, -Y, -Z)), ((-X, -Y, Z), (X, -Y, Z), (X, Y, Z), (-X, Y, Z)), ((-X, -Y, -Z), (X, -Y, -Z), (X, -Y, Z), (-X, -Y, Z)),
                 ((X, -Y, -Z), (X, Y, -Z), (X, Y, Z), (X, -Y, Z)), ((X, Y, -Z), (-X, Y, -Z), (-X, Y, Z), (X, Y, Z)), ((-X, Y, -Z), (-X, -Y, -Z), (-X, -Y, Z), (-X, Y, Z)))
        for i, f in enumerate(faces):
            if i == 0 and c.z - Z < .02: continue
            self.f.append(tuple(self.ponto(p(*q), topo if topo and i == 1 else k, w or {}, mat) for q in f))

    def painel(self, c, u, v, larg, alt, k, mat=1.0, nu=1, nv=1):
        """Parede dividida em quadros, para a sombra pintada ter onde aparecer."""
        c, u, v = Vector(c), Vector(u), Vector(v)
        g = [[self.ponto(c + u * (larg * (i / nu - .5)) + v * (alt * (j / nv - .5)), k, {}, mat) for i in range(nu + 1)] for j in range(nv + 1)]
        for j in range(nv):
            for i in range(nu): self.f.append((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))

    def chapa(self, pontos, k, mat=1.0, olha=None):
        """Polígono convexo solto, no espaço. olha: direção para onde a face tem de estar virada."""
        if olha:
            a, b, c = (Vector(p) for p in pontos[:3])
            if (b - a).cross(c - a).dot(Vector(olha)) < 0: pontos = list(pontos)[::-1]
        self.f.append(tuple(self.ponto(p, k, {}, mat) for p in pontos))

    def desenho(self, poligono, k, w, alvo, frente, afasta=.003, contorno=0.0):
        """Projeta um polígono 2D (x, z) na superfície, como um traço pintado."""
        n = len(poligono)
        cx, cz = sum(p[0] for p in poligono) / n, sum(p[1] for p in poligono) / n
        voltas = []
        for t in (1, .6, .25):
            linha = []
            for x, z in poligono:
                linha.append(self._cola(cx + (x - cx) * t, cz + (z - cz) * t, k, w, alvo, frente, afasta, contorno))
            voltas.append(linha)
        m = self._cola(cx, cz, k, w, alvo, frente, afasta, contorno)
        for a, b in zip(voltas, voltas[1:]):
            for i in range(n):
                j = (i + 1) % n
                self.f.append((a[i], a[j], b[j], b[i]))
        for i in range(n):
            self.f.append((voltas[-1][i], voltas[-1][(i + 1) % n], m))

    def _cola(self, x, z, k, w, alvo, frente, afasta, contorno):
        achou = alvo.ray_cast(Vector((x, frente, z)), Vector((0, 1, 0)))
        p = achou[0] if achou[0] else Vector((x, 0, z))
        nor = achou[1] if achou[1] else Vector((0, -1, 0))
        if nor.y > 0: nor = -nor
        return self.ponto(p + nor * afasta, k, w, contorno)

    def estampa(self, triangulos, k, w, alvo, origem, direcao, afasta=.004, niveis=3):
        """Cola uma forma feita de triângulos (x, z) numa superfície curva."""
        for _ in range(niveis):
            novos = []
            for a, b, c in triangulos:
                m = lambda p, q: ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
                ab, bc, ca = m(a, b), m(b, c), m(c, a)
                novos += [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)]
            triangulos = novos
        ids = {}
        for t in triangulos:
            f = []
            for x, z in t:
                q = (round(x, 5), round(z, 5))
                if q not in ids:
                    h = alvo.ray_cast(Vector((x, origem, z)), Vector((0, direcao, 0)))
                    p = h[0] if h[0] else Vector((x, 0, z))
                    ids[q] = self.ponto(p + Vector((0, -direcao * afasta, 0)), k, w(p) if callable(w) else w, 0)
                f.append(ids[q])
            self.f.append(tuple(f if direcao < 0 else f[::-1]))

    def esticar(self, de, centro, escala, pesos=None):
        """Aumenta uma parte já pronta a partir de um ponto: cabeça e tênis maiores que o real."""
        c = Vector(centro)
        for i in range(de, len(self.v)):
            if pesos and not pesos(self.w[i]): continue
            d = self.v[i] - c
            self.v[i] = c + Vector((d.x * escala[0], d.y * escala[1], d.z * escala[2]))

    def arvore(self):
        return BVHTree.FromPolygons(self.v, self.f)

    def sombrear(self, forca=.46, raios=28, alcance=.35, tinta=(.42, .3, .45)):
        """Pinta a sombra dos cantos nos vértices: dá volume sem textura."""
        me = bpy.data.meshes.new('t'); me.from_pydata([v[:] for v in self.v], [], self.f); me.update()
        t = BVHTree.FromPolygons(self.v, self.f)
        random.seed(4)
        dirs = []
        while len(dirs) < raios:
            d = Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1)))
            if .1 < d.length < 1: dirs.append(d.normalized())
        for i, v in enumerate(me.vertices):
            n = v.normal
            livre = tot = 0
            for d in dirs:
                k = d.dot(n)
                if k < .05: d = -d; k = -k
                if k < .05: continue
                h = t.ray_cast(self.v[i] + n * .006, d, alcance)
                tot += k; livre += k if h[0] is None else k * min(1, h[3] / alcance) * .8
            s = 1 - (livre / tot if tot else 1)
            s = min(1, s * forca * 1.6)
            self.c[i] = tuple(c * (1 - s + s * q) for c, q in zip(self.c[i], tinta))
        bpy.data.meshes.remove(me)

    def objeto(self, nome, armadura=None, liso=True, quina=None):
        me = bpy.data.meshes.new(nome)
        me.from_pydata([v[:] for v in self.v], [], self.f)
        me.validate(); me.update()
        at = me.color_attributes.new('Cor', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(self.c): at.data[i].color = (*c, self.contorno[i])
        me.color_attributes.active_color = at
        if liso:
            me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        if quina: me.set_sharp_from_angle(angle=quina)
        o = bpy.data.objects.new(nome, me)
        bpy.context.collection.objects.link(o)
        if armadura:
            grupos = {}
            for i, w in enumerate(self.w):
                t = sum(w.values()) or 1
                for b, x in w.items():
                    if x <= .001: continue
                    if b not in grupos: grupos[b] = o.vertex_groups.new(name=b)
                    grupos[b].add([i], x / t, 'REPLACE')
            o.parent = armadura
            o.modifiers.new('Armadura', 'ARMATURE').object = armadura
        return o


def material_cor(nome='Pintura', rugosidade=.75):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    n = m.node_tree
    b = n.nodes['Principled BSDF']
    a = n.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Cor'
    n.links.new(a.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rugosidade
    return m


def ruido(p, s=1.0):
    return noise.noise(Vector(p) * s)
