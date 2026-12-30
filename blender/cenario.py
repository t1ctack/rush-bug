"""O mapa São Paulo: prédios, rua, viaduto, objetos e obstáculos, peça por peça.

No Blender: x é a distância da rua (a fachada olha para +x), y corre ao longo da rua, z é a altura.
O canal alfa da cor diz de que a superfície é feita; o desenho do tijolo e da chapa ondulada nasce no shader do jogo.

Uso: python cenario.py <fonte.ttf> <saída.glb>
"""
import math, os, random, sys
import bpy
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from malha import Malha, cor, misto, material_cor
import criaturas

# Cada código vira um desenho no shader (src/render/saopaulo.ts).
LISO, PASTILHA, TIJOLO, ONDA, FACHADA, VIDRO, LUZ, ESPELHO, PEDRA = 1.0, .875, .75, .625, .5, .375, .25, .125, .0
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
LOTE = 11
C = {n: cor(h) for n, h in dict(tijolo='#c8683f', tijolo2='#b4583a', concreto='#b3a596', cimento='#94887f', reboco='#dccbb0', creme='#fff0d2', branco='#fff8ea', turquesa='#2fb5ab', verde='#5fa84e', folha='#3f8f45', folha2='#6fb544',
    amarelo='#ffc02e', laranja='#ff7a2b', vermelho='#e2422f', rosa='#f27fa0', azul='#2f6fd6', agua='#2c86e0', agua2='#1f66b8', anil='#33427f', ferro='#5d5560', escuro='#2b2230', madeira='#b9804c', madeira2='#8f5c36', vidro='#39566b', luz='#ffd98a', ciano='#35e0e6',
    pular='#ffc53d', abaixar='#19cfe0', desviar='#ff3040', subir='#3fe07a', barro='#a9713f', asfalto='#5b5564', faixa='#ffeccb', guia='#cdbfae', calcada='#a99c92', gelo='#dfeaf0', roxo='#7b4bb0', bege='#cbb79a', cinza='#9a9aa0', grafite='#4d4f59', gelo2='#b9c4cc', vinho='#7c2f36', oliva='#7d8465', salmao='#d99a7e', ipe='#ffcf2a', ipe2='#ffb300', telha='#b5563a', placa='#1f55b5',  caramelo='#c98743').items()}
FONTE = None
# De longe ninguém vê vaso nem vergalhão: a versão distante das casas pula os enfeites.
LONGE = False


def enfeite(fn):
    return lambda *a, **k: None if LONGE else fn(*a, **k)


def cil(m, c0, c1, r, k, mat=LISO, seg=10, tampa=True):
    c0, c1 = Vector(c0), Vector(c1)
    t = (c1 - c0).normalized(); u = t.orthogonal().normalized(); v = t.cross(u)
    r0, r1 = r if isinstance(r, tuple) else (r, r)
    m.tubo([(c0, u, v, r0, r0, k, {}), (c1, u, v, r1, r1, k, {})], seg, tampa, tampa, mat)


def texto(m, frase, centro, alt, k, larg=None, giro=0.0, prof=.03):
    """Letreiro de verdade, com as letras em malha. A frase olha para +x."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = frase; cu.font = FONTE; cu.size = 1; cu.resolution_u = 2
    cu.align_x, cu.align_y = 'CENTER', 'CENTER'
    o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]
    x0, y0, w, h = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, max(xs) - min(xs), max(ys) - min(ys)
    e = alt / h
    ex = min(e, larg / w) if larg else e
    base = len(m.v)
    for v in me.vertices:
        a, b = (v.co.x - x0) * ex, (v.co.y - y0) * e
        a, b = a * math.cos(giro) - b * math.sin(giro), a * math.sin(giro) + b * math.cos(giro)
        m.ponto((centro[0] + prof, centro[1] + a, centro[2] + b), k, {}, LISO)
    for f in me.polygons: m.f.append(tuple(base + i for i in f.vertices))
    bpy.data.objects.remove(o); bpy.data.meshes.remove(me)


# ---------- Peças de casa ----------

def janela(m, x, y, z, w=1.3, h=1.1, moldura=None, grade=False, acesa=False):
    k = moldura or C['branco']
    if LONGE:
        m.painel((x + .05, y, z), Y, Z, w + .16, h + .16, k); m.painel((x + .08, y, z), Y, Z, w - .08, h - .08, C['luz'] if acesa else C['vidro'], LUZ if acesa else VIDRO)
        return
    m.cubo((x + .012, y, z), (.05, w, h), C['luz'] if acesa else C['vidro'], mat=LUZ if acesa else VIDRO)
    for yy, zz, ww, hh in ((0, h / 2, w + .16, .1), (0, -h / 2, w + .16, .1), (-w / 2, 0, .09, h), (w / 2, 0, .09, h), (0, 0, .06, h)):
        m.cubo((x + .05, y + yy, z + zz), (.11, ww, hh), k)
    m.cubo((x + .1, y, z - h / 2 - .09), (.26, w + .3, .08), C['cimento'])
    if grade:
        for i in range(5): m.cubo((x + .15, y + (i - 2) * w / 4.6, z), (.025, .025, h + .1), C['ferro'])
        for q in (-.3, .3): m.cubo((x + .15, y, z + q * h), (.025, w + .1, .025), C['ferro'])


def porta(m, x, y, k, w=.95, h=2.15):
    m.cubo((x + .02, y, h / 2), (.08, w, h), k)
    m.cubo((x + .045, y, h + .05), (.14, w + .2, .12), C['cimento'])
    for s in (-1, 1): m.cubo((x + .045, y + s * (w / 2 + .05), h / 2), (.12, .09, h), C['cimento'])
    for q in (.55, 1.45): m.cubo((x + .07, y, q), (.03, w * .66, .62), misto(k, C['escuro'], .22))
    m.cubo((x + .1, y + w * .36, 1.05), (.06, .05, .14), C['amarelo'])


def porta_aco(m, x, y, w, k, arte=0, h=2.7, aberta=0.0):
    """Porta de enrolar pintada. Aberta, mostra o balcão aceso."""
    if aberta:
        m.cubo((x - .28, y, h / 2), (.05, w, h), misto(C['luz'], C['laranja'], .25), mat=LUZ)
        for i in range(0 if LONGE else 3):
            m.cubo((x - .15, y, .95 + i * .5), (.22, w * .9, .05), C['madeira'])
            for j in range(int(w * 2.2)): m.cubo((x - .12, y - w * .42 + j * .42, 1.1 + i * .5), (.16, .22, .25), random.choice([C['vermelho'], C['verde'], C['amarelo'], C['azul'], C['branco'], C['rosa']]))
        m.cubo((x + .02, y, .5), (.55, w * .94, 1.0), C['turquesa']); m.cubo((x + .05, y, 1.03), (.68, w * .98, .07), C['branco'])
    base = h * aberta
    m.cubo((x + .02, y, (h + base) / 2), (.08, w, h - base), k, mat=ONDA)
    m.cubo((x + .08, y, h + .17), (.34, w + .2, .36), C['ferro'])
    for s in (-1, 1): m.cubo((x + .05, y + s * (w / 2 + .05), h / 2), (.14, .1, h), C['ferro'])
    if aberta or LONGE: return
    q = x + .066
    # Pinturas próprias, feitas de formas: sol, onda, raio, planta
    def forma(pts, c, e=.004): m.chapa([(q + e, y + a, b) for a, b in pts], c, olha=X)
    if arte == 1:
        for i in range(12):
            a = 2 * math.pi * i / 12; b = a + .3
            forma([(0, 1.45), (math.cos(a) * 1.05, 1.45 + math.sin(a) * 1.05), (math.cos(b) * 1.05, 1.45 + math.sin(b) * 1.05)], C['laranja'])
        forma([(math.cos(i * math.pi / 9) * .56, 1.45 + math.sin(i * math.pi / 9) * .56) for i in range(18)], C['amarelo'], .008)
        forma([(math.cos(i * math.pi / 9) * .3, 1.45 + math.sin(i * math.pi / 9) * .3) for i in range(18)], C['vermelho'], .012)
    elif arte == 2:
        for i, c in enumerate((C['rosa'], C['creme'], C['anil'], C['amarelo'])):
            z = .3 + i * .5
            for j in range(14):
                a0, a1 = -w / 2 + w * j / 14, -w / 2 + w * (j + 1) / 14
                f = lambda t: z + .18 * math.sin(t * 3 + i)
                forma([(a0, f(a0)), (a1, f(a1)), (a1, f(a1) + .28), (a0, f(a0) + .28)], c, .004 + i * .002)
    elif arte == 3:
        forma([(-.15, 2.4), (.55, 2.4), (.2, 1.6), (-.45, 1.45)], C['amarelo']); forma([(-.45, 1.45), (.65, 1.6), (.62, 1.35), (.0, 1.25)], C['amarelo'], .006); forma([(.05, 1.3), (.63, 1.4), (-.5, .3)], C['amarelo'])
        for i in range(5): forma([(-w / 2, .2 + i * .1), (w / 2, .2 + i * .1), (w / 2, .25 + i * .1), (-w / 2, .25 + i * .1)], C['rosa'])
    elif arte == 5:
        for i in range(4):
            for j in range(5):
                a, b = -w / 2 + w * i / 4, .15 + j * .5; e = w / 4; k = [C['ipe'], C['turquesa'], C['vermelho'], C['creme']][(i + j) % 4]
                forma([(a, b), (a + e, b), (a, b + .5)] if (i * 3 + j) % 2 else [(a + e, b), (a + e, b + .5), (a, b + .5)], k)
    elif arte == 4:
        for i in range(7):
            a = math.pi * (.08 + .84 * i / 6)
            d, n = Vector((math.cos(a), math.sin(a))), Vector((-math.sin(a), math.cos(a)))
            o = Vector((0, .55)); L = 1.5 if i % 2 else 1.75
            pts = [o, o + d * L * .5 + n * .2, o + d * L, o + d * L * .5 - n * .2]
            forma([(p.x, p.y) for p in pts][::-1], C['verde'] if i % 2 else C['folha2'], .004 + i * .001)
        forma([(-.4, .1), (.4, .1), (.5, .62), (-.5, .62)], C['laranja'], .012)


def placa(m, x, y, z, w, h, frase, fundo, letra, borda=None):
    m.cubo((x + .06, y, z), (.12, w, h), borda or misto(fundo, C['escuro'], .35)); m.cubo((x + .1, y, z), (.08, w - .14, h - .14), fundo)
    if LONGE: m.painel((x + .15, y, z), Y, Z, w * .7, h * .3, letra)
    else: texto(m, frase, (x + .145, y, z), h * .46, letra, w * .84, prof=.004)


def caixa_dagua(m, x, y, z, r=.62, k=None):
    k = k or C['agua']; k2 = misto(k, C['anil'], .3)
    if LONGE: m.tubo([((x, y, z + h), X, Y, rr, rr, c, {}) for h, rr, c in ((0, r * .82, k2), (.75, r, k), (.98, r * .55, k))], 7); return
    m.tubo([((x, y, z + h), X, Y, rr, rr, c, {}) for h, rr, c in ((0, r * .8, k2), (.06, r * .84, k), (.72, r, k), (.74, r * 1.07, k2), (.8, r * 1.07, k2), (.82, r * 1.0, k), (.98, r * .6, k), (1.02, r * .22, k2), (1.06, r * .2, k2))], 16)


@enfeite
def antena(m, x, y, z, vira=1):
    cil(m, (x, y, z), (x, y, z + .55), .025, C['ferro'], seg=6)
    n = Vector((.5, .6 * vira, .62)).normalized(); u = n.orthogonal().normalized(); v = n.cross(u); c = Vector((x, y, z + .62))
    m.tubo([(c + n * a, u, v, r, r, k, {}) for a, r, k in ((0, .06, C['cimento']), (.03, .22, C['gelo']), (.12, .4, C['gelo']), (.125, .4, C['branco']), (.05, .22, C['branco']), (.03, .02, C['branco']))], 14)
    cil(m, c, c + n * .36, .012, C['ferro'], seg=5); m.cubo(c + n * .38, (.07, .07, .07), C['vermelho'])


@enfeite
def ar(m, x, y, z):
    m.cubo((x + .2, y, z), (.36, .8, .5), C['branco']); m.cubo((x + .385, y - .1, z), (.02, .46, .4), C['ferro'], mat=ONDA); m.cubo((x + .16, y, z - .29), (.32, .6, .05), C['ferro'])


@enfeite
def planta(m, x, y, z, e=1.0, vaso=None, semente=0):
    r = random.Random(semente)
    m.tubo([((x, y, z + h * e), X, Y, a * e, a * e, vaso or C['laranja'], {}) for h, a in ((0, .15), (.3, .22), (.34, .24), (.34, .19))], 10)
    for i in range(9):
        a = i * 2.4 + r.random(); d = Vector((math.cos(a), math.sin(a), 0)); L = e * r.uniform(.35, .6); alto = r.uniform(.35, .75) * e
        o = Vector((x, y, z + .3 * e)); n = Vector((-d.y, d.x, 0)) * .09 * e
        a1, a2 = o + d * L * .5 + Z * alto, o + d * L + Z * alto * .6
        k = C['folha'] if i % 2 else C['folha2']
        m.f += [tuple(m.ponto(p, k, {}, LISO) for p in t) for t in ((o, a1 - n, a2), (o, a2, a1 + n), (o, a2, a1 - n), (o, a1 + n, a2))]


@enfeite
def roupa(m, x, y0, y1, z, semente=0):
    r = random.Random(semente)
    n = 8
    pts = [(x, y0 + (y1 - y0) * i / n, z - .22 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    m.caminho(pts, [.012] * (n + 1), C['branco'], {}, 4)
    cores = [C[c] for c in ('vermelho', 'branco', 'turquesa', 'amarelo', 'rosa', 'azul', 'creme')]; r.shuffle(cores)
    y = y0 + .35
    for k in cores:
        w, h = r.uniform(.4, .62), r.uniform(.5, .85)
        if y + w > y1 - .2: break
        t = (y + w / 2 - y0) / (y1 - y0); zz = z - .22 * math.sin(math.pi * t)
        if r.random() < .5:  # camiseta
            m.cubo((x, y + w / 2, zz - h / 2), (.05, w * .66, h), k); m.cubo((x, y + w / 2, zz - .12), (.05, w, .22), k)
        else: m.cubo((x, y + w / 2, zz - h / 2), (.04, w, h), k)
        y += w + r.uniform(.12, .3)


@enfeite
def vergalhao(m, x, y, z, h=.75):
    m.cubo((x, y, z + h * .3), (.24, .24, h * .6), C['cimento'])
    for a in (-1, 1):
        for b in (-1, 1): cil(m, (x + a * .07, y + b * .07, z + h * .5), (x + a * .08, y + b * .09, z + h * 1.35), .012, C['tijolo2'], seg=4, tampa=False)


@enfeite
def escada(m, x, y0, y1, z0, z1, larg=.85):
    n = 9
    for i in range(n):
        t = (i + .5) / n; h = (z1 - z0) / n
        m.cubo((x + larg / 2, y0 + (y1 - y0) * t, z0 + h * (i + .5) - h * .3), (larg, abs(y1 - y0) / n + .02, h * 1.6), C['cimento'], topo=C['concreto'])
    for i in range(0, n + 1, 3):
        t = i / n; cil(m, (x + larg - .04, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t), (x + larg - .04, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t + .9), .02, C['ferro'], seg=5)
    cil(m, (x + larg - .04, y0, z0 + .9), (x + larg - .04, y1, z1 + .9), .025, C['ferro'], seg=5)


@enfeite
def guarda(m, x, y0, y1, z, k=None):
    k = k or C['ferro']; n = max(2, int(abs(y1 - y0) / .16))
    for h in (.12, .95): m.cubo((x, (y0 + y1) / 2, z + h), (.05, abs(y1 - y0), .05), k)
    for i in range(n + 1): m.cubo((x, y0 + (y1 - y0) * i / n, z + .53), (.022, .022, .85), k)


def toldo(m, x, y, z, w, k1, k2, prof=1.15):
    n = max(4, round(w / .42))
    for i in range(n):
        a, b = y - w / 2 + w * i / n, y - w / 2 + w * (i + 1) / n; k = k2 if i % 2 else k1
        p = [(x, a, z), (x + prof, a, z - .42), (x + prof, b, z - .42), (x, b, z)]
        m.chapa(p, k); m.chapa([(q[0], q[1], q[2] - .02) for q in p][::-1], misto(k, C['escuro'], .35))
        m.cubo((x + prof, (a + b) / 2, z - .52), (.02, b - a, .22), k)


def corpo(m, y, w, z, h, k, mat, x=0.0, fundo=6.0, laje=True, pilares=True):
    """Um andar: paredes, pilares de concreto e a laje em cima."""
    m.painel((x, y, z + h / 2), Y, Z, w, h, k, mat, max(2, int(w)), 3)
    for s in (-1, 1): m.painel((x - fundo / 2, y + s * w / 2, z + h / 2), (-s, 0, 0), Z, fundo, h, k, mat, 4, 3)
    if pilares and mat == TIJOLO:
        for s in (-1, 1): m.cubo((x - .1, y + s * (w / 2 - .11), z + h / 2), (.28, .26, h), C['concreto'])
    if laje: m.cubo((x - fundo / 2 + .1, y, z + h + .09), (fundo + .36, w + .1, .2), C['concreto'], topo=C['cimento'])


def pixo(m, x, y, z, larg, alt, k=None, semente=0):
    """Letras de pixo inventadas: hastes altas e pontudas, sem dizer nada."""
    r = random.Random(semente); k = k or C['escuro']; a = y - larg / 2
    while a < y + larg / 2 - .3:
        w = r.uniform(.28, .5); t = .07
        tr = [((a, z), (a + w * .15, z + alt))]
        if r.random() < .7: tr.append(((a + w * .15, z + alt), (a + w, z + alt * r.uniform(.45, .7))))
        if r.random() < .7: tr.append(((a + w * .1, z + alt * .45), (a + w, z + alt * r.uniform(0, .2))))
        if r.random() < .5: tr.append(((a + w, z), (a + w * .8, z + alt)))
        for (y0, z0), (y1, z1) in tr:
            d = Vector((0, y1 - y0, z1 - z0)); L = d.length; d /= L; n = Vector((0, -d.z, d.y)) * t / 2; p, q = Vector((x, y0, z0)), Vector((x, y1, z1))
            m.chapa([p - n, p + n, q + n * .5, q - n * .5], k, olha=X)
        a += w + r.uniform(.1, .22)


def cobertura(m, x, y, z, larg, k, prof=1.3):
    """Marquise de concreto com luz embaixo."""
    m.cubo((x + prof / 2, y, z), (prof, larg, .22), k, topo=misto(k, C['escuro'], .25)); m.cubo((x + prof - .02, y, z), (.08, larg + .04, .3), misto(k, C['branco'], .3))
    for i in range(0 if LONGE else 3): m.cubo((x + prof * .5, y + (i - 1) * larg * .3, z - .13), (.5, .16, .05), C['luz'], mat=LUZ)


def telhado(m, x, y, z, larg, fundo, alto, k):
    """Duas águas de telha, com beiral."""
    a, b = y - larg / 2 - .15, y + larg / 2 + .15
    for x0, z0, x1, z1 in ((x + .45, z - .12, x - fundo / 2, z + alto), (x - fundo - .3, z - .1, x - fundo / 2, z + alto)):
        m.chapa([(x0, a, z0), (x0, b, z0), (x1, b, z1), (x1, a, z1)], k, ONDA, Z)
        m.chapa([(x0, a, z0 - .1), (x0, b, z0 - .1), (x0, b, z0), (x0, a, z0)], misto(k, C['escuro'], .3), olha=(x0 - x1, 0, .01))
    for e, s in ((a + .15, -1), (b - .15, 1)): m.chapa([(x, e, z - .1), (x - fundo, e, z - .1), (x - fundo / 2, e, z + alto - .05)], C['reboco'], olha=(0, s, 0))


# ---------- Lotes ----------

def lote_padaria():
    """Prédio antigo de pastilha, padaria embaixo."""
    m = Malha(); random.seed(1); A = 19.6
    corpo(m, 0, 10.8, 0, 3.7, C['branco'], PASTILHA)
    porta_aco(m, 0, -2.2, 5.4, C['vermelho'], h=2.8, aberta=.9); porta(m, 0, 2.2, C['vinho'], 1.3, 2.4); porta_aco(m, 0, 4.2, 2.1, C['grafite'], 5)
    cobertura(m, 0, 0, 3.62, 10.8, C['concreto'], 1.5); placa(m, 1.42, -2.2, 4.15, 5.0, .85, 'PADARIA', C['vermelho'], C['amarelo'], C['branco'])
    m.painel((0, 0, (A + 3.7) / 2), Y, Z, 10.8, A - 3.7, C['bege'], PASTILHA, 6, 8)
    for s in (-1, 1): m.painel((-3.5, s * 5.4, A / 2), (-s, 0, 0), Z, 7, A, C['reboco'], FACHADA, 3, 6)
    for f in range(5):
        z = 5.4 + f * 3.0
        for y in (-4.1, -1.35, 1.35, 4.1): janela(m, 0, y, z, 1.7, 1.35, C['branco'] if y * f % 2 else C['cimento'], acesa=random.random() < .3)
        m.cubo((.08, 0, z + 1.4), (.2, 10.9, .16), C['salmao'])
        if f % 2: ar(m, 0, -2.7, z - .3)
        else: ar(m, 0, 2.75, z - .2)
    m.cubo((-3.4, 0, A + .1), (7.2, 11, .3), C['concreto'], topo=C['cimento']); m.cubo((.02, 0, A + .7), (.2, 10.9, 1.0), C['reboco']); pixo(m, .13, 0, A + .3, 9.6, .8, semente=3)
    caixa_dagua(m, -3, -2.5, A + .2, .9, C['cimento']); antena(m, -1.4, 3.6, A + .2); m.cubo((-3.4, 2, A + 1.3), (2.6, 3, 2.4), C['reboco'])
    return m


def lote_galeria():
    """Galeria de lajes curvas, uma sobre a outra."""
    m = Malha(); random.seed(2); n = 6 if LONGE else 14
    corpo(m, 0, 10.8, 0, 3.6, C['grafite'], LISO, -1.2)
    for y, k in ((-3.7, 'ciano'), (0, 'rosa'), (3.7, 'amarelo')): m.cubo((-1.15, y, 1.5), (.1, 3.1, 2.6), misto(C['luz'], C[k], .3), mat=LUZ); m.cubo((-1.05, y, 3.0), (.12, 2.6, .42), C[k], mat=LUZ)
    if not LONGE: m.cubo((1.0, 0, 3.05), (.1, 5.2, .8), C['escuro']); texto(m, 'GALERIA', (1.06, 0, 3.05), .5, C['ipe'], 4.6, prof=.01)
    for y in (-5.2, -1.85, 1.85, 5.2): cil(m, (-.25, y, 0), (-.25, y, 3.6), .2, C['concreto'], seg=10)
    f = lambda t: .1 + .75 * math.sin(t * math.pi * 1.5 + .6)
    for i in range(6):
        z = 3.6 + i * 2.7
        for j in range(n):
            a, b = -1 + 2 * j / n, -1 + 2 * (j + 1) / n
            p = [(f(a), a * 5.4, z), (f(b), b * 5.4, z)]
            for h0, h1, k in ((0, .55, 'creme'),): m.chapa([p[0], p[1], (p[1][0], p[1][1], z + h1), (p[0][0], p[0][1], z + h1)], C[k], olha=X)
            m.chapa([(-3, a * 5.4, z + .55), p[0][:2] + (z + .55,), p[1][:2] + (z + .55,), (-3, b * 5.4, z + .55)], C['cimento'], olha=Z); m.chapa([(-3, a * 5.4, z), p[0], p[1], (-3, b * 5.4, z)], C['concreto'], olha=-Z)
        if i < 5: m.painel((-1.5, 0, z + 1.65), Y, Z, 10.8, 2.2, C['vidro'], FACHADA, 4, 1)
    for s in (-1, 1): m.painel((-4, s * 5.4, 10), (-s, 0, 0), Z, 6.2, 20, C['creme'], FACHADA, 3, 6)
    m.painel((-4, 0, 17.65), X, Y, 7, 10.8, C['cimento']); m.cubo((-3.5, -2, 18.6), (3, 4, 2.2), C['creme']); antena(m, -2, 3, 17.7); caixa_dagua(m, -3.5, 3, 17.7, .9, C['cimento'])
    return m


def lote_empena():
    """Comércio baixo e, atrás, a parede cega do prédio com um mural de pássaro na garoa."""
    m = Malha(); random.seed(3); A = 23
    corpo(m, -2.75, 5.4, 0, 3.6, C['anil'], LISO); corpo(m, 2.75, 5.4, 0, 3.3, C['tijolo'], TIJOLO)
    porta_aco(m, 0, -2.75, 4.2, C['roxo'], 2); placa(m, .02, -2.75, 3.15, 4.7, .75, 'LAN HOUSE', C['escuro'], C['ciano'], C['ciano'])
    porta_aco(m, 0, 2.0, 2.9, C['amarelo'], 3); porta(m, 0, 4.4, C['verde']); toldo(m, .1, 2.0, 3.1, 3.1, C['verde'], C['branco']); pixo(m, .03, 2.7, 2.62, 4.6, .55, C['branco'], 9)
    vergalhao(m, -.5, 5.0, 3.4); planta(m, -.6, .6, 3.4, 1.2, C['cimento'], 5); ar(m, -.1, -4.9, 4.4)
    x = -2.2
    m.painel((x, 0, A / 2 + 1.8), Y, Z, 10.8, A - 3.6, C['turquesa'], LISO, 6, 8)
    for s in (-1, 1): m.painel((x - 3, s * 5.4, A / 2), (-s, 0, 0), Z, 6, A, C['bege'], FACHADA, 2, 4)
    m.cubo((x - 3, 0, A + .1), (6.3, 11, .4), C['concreto'], topo=C['cimento']); caixa_dagua(m, x - 3, 1, A + .3, 1, C['cimento'])
    def f(pts, c, e): m.chapa([(x + e, a, b) for a, b in pts], c, olha=X)
    def disco(cy, cz, r, c, e, n=20, a0=0, a1=2 * math.pi, rz=None): f([(cy + math.cos(a0 + (a1 - a0) * i / n) * r, cz + math.sin(a0 + (a1 - a0) * i / n) * (rz or r)) for i in range(n + (a1 - a0 < 6.2))], c, e)
    disco(1.6, 17.5, 3.1, C['laranja'], .02, 28); disco(1.6, 17.5, 2.3, C['ipe'], .03, 24)
    for i in range(15):
        a, b = -5.2 + (i * 2.71) % 10.4, 6.2 + (i * 4.37) % 15
        f([(a, b), (a + .09, b), (a - .35, b + 1.7), (a - .44, b + 1.7)], C['branco'], .035)
    # cidade no rodapé do mural
    for i, (y, h, c) in enumerate(((-4.7, 3.2, 'anil'), (-3.1, 5.0, 'roxo'), (-1.6, 3.9, 'anil'), (.1, 5.6, 'roxo'), (1.8, 4.2, 'anil'), (3.3, 6.1, 'roxo'), (4.7, 3.6, 'anil'))): f([(y - .75, 3.6), (y + .75, 3.6), (y + .75, 3.6 + h), (y - .75, 3.6 + h)], C[c], .04 + .002 * i)
    # o bem-te-vi
    corpo_p = [(-3.6, 11.2), (-1.2, 10.0), (1.1, 10.3), (2.4, 12.0), (2.5, 14.2), (1.4, 15.6), (-.2, 15.2), (-1.6, 13.4)]
    f(corpo_p, C['ipe'], .06); f([(-5.3, 9.0), (-1.6, 10.6), (.2, 12.6), (-.6, 14.3), (-2.4, 12.8)], C['madeira2'], .075); f([(-4.6, 9.8), (-1.4, 11.4), (-.6, 12.8), (-2.0, 12.2)], C['madeira'], .085)
    disco(1.7, 15.3, 1.55, C['escuro'], .09); f([(.3, 15.9), (3.1, 15.9), (3.0, 16.5), (.5, 16.5)], C['branco'], .1); f([(.25, 14.9), (3.1, 14.7), (2.6, 13.7), (.9, 13.7)], C['branco'], .1)
    f([(3.1, 15.7), (4.9, 15.2), (3.1, 14.9)], C['escuro'], .11); disco(2.25, 15.45, .26, C['branco'], .12, 12); disco(2.3, 15.45, .13, C['escuro'], .13, 10); f([(.9, 16.8), (2.5, 16.8), (1.7, 17.4)], C['ipe'], .1)
    for y in (-.2, .7): f([(y, 10.4), (y + .14, 10.4), (y + .3, 9.3), (y + .16, 9.3)], C['escuro'], .055)
    f([(-5.4, 9.2), (5.4, 9.0), (5.4, 9.12), (-5.4, 9.32)], C['escuro'], .06)
    return m


def lote_vidro():
    """Torre espelhada de escritório, com praça na entrada."""
    m = Malha(); random.seed(4); A = 34
    for z, w, x in ((0, 9.6, -1.4),):
        m.painel((x, 0, 2.4), Y, Z, w, 4.8, C['luz'], LUZ, 1, 1)
        for i in range(8): m.cubo((x + .06, -w / 2 + w * i / 7, 2.4), (.12, .1, 4.8), C['ferro'])
    m.cubo((-.4, 0, 4.9), (3.2, 7, .24), C['branco'], topo=C['cimento'])
    for y in (-3.2, 3.2): cil(m, (.9, y, 0), (.9, y, 4.8), .11, C['branco'], seg=8)
    m.painel((-.6, 0, (A + 4.8) / 2), Y, Z, 9.9, A - 4.8, C['azul'], ESPELHO, 3, 6)
    for s in (-1, 1): m.painel((-4.6, s * 4.95, A / 2), (-s, 0, 0), Z, 8, A, C['azul'], ESPELHO, 2, 6)
    for y in (-4.95, 0, 4.95): m.cubo((-.5, y, (A + 4.8) / 2), (.24, .2, A - 4.8), C['gelo'])
    for z in range(5): m.cubo((-.52, 0, 9 + z * 5.4), (.2, 10, .3), C['gelo'])
    m.cubo((-4.4, 0, A), (8, 10.2, .5), C['gelo'], topo=C['cimento'])
    if not LONGE: m.tubo([((-4.4, 0, A + z), X, Y, r, r, k, {}) for z, r, k in ((.3, 2.6, C['cimento']), (.9, 2.6, C['cimento']), (.9, 2.2, C['laranja']), (.92, 1.6, C['cimento']))], 18)
    for y in (-4.3, 4.3): m.cubo((.7, y, .3), (1.6, 1.5, .6), C['concreto'], topo=C['folha']); planta(m, .7, y, .5, 1.5, semente=int(y))
    return m


def lote_sobrado():
    """Dois sobrados geminados de bairro, portão, garagem e muro grafitado."""
    m = Malha(); random.seed(5)
    for y, k, j in ((-2.75, 'salmao', 'branco'), (2.75, 'oliva', 'creme')):
        corpo(m, y, 5.4, 0, 6.1, C[k], LISO, -2.0, 6, laje=False); telhado(m, -2.0, y, 6.2, 5.4, 6, 1.7, C['telha'])
        janela(m, -2.0, y - 1.1, 4.7, 1.5, 1.2, C[j], True); janela(m, -2.0, y + 1.3, 4.7, 1.1, 1.2, C[j], acesa=y > 0); porta(m, -2.0, y + 1.6, C['madeira2']); janela(m, -2.0, y - .9, 1.7, 1.7, 1.2, C[j], True)
        m.cubo((-1.95, y, 3.2), (.24, 5.4, .2), C[j]); ar(m, -2.0, y + .2, 3.7)
    # muro e portões na calçada
    m.cubo((-.1, -4.6, 1.1), (.2, 1.7, 2.2), C['reboco'], topo=C['cimento']); m.cubo((-.1, .5, 1.1), (.2, 1.5, 2.2), C['reboco'], topo=C['cimento']); m.cubo((-.1, 4.9, 1.1), (.2, 1.1, 2.2), C['tijolo'], mat=TIJOLO, topo=C['cimento'])
    for y0, y1, k in ((-3.75, -.25, 'ferro'), (1.25, 4.35, 'anil')):
        n = 2 if LONGE else 12
        for i in range(n + 1): m.cubo((-.1, y0 + (y1 - y0) * i / n, 1.1), (.05, .06, 2.1), C[k])
        for z in (.15, 1.1, 2.1): m.cubo((-.1, (y0 + y1) / 2, z), (.06, y1 - y0, .07), C[k])
    pixo(m, .02, -4.6, .5, 1.4, 1.3, C['azul'], 12); planta(m, -1.2, -4.8, 0, 1.6, C['laranja'], 14); planta(m, -1.1, .6, 0, 1.9, C['cimento'], 15)
    m.cubo((-.6, .5, 2.9), (.8, .9, .7), C['branco'])
    # atrás, um prédio de fundo
    m.painel((-8.2, 0, 11), Y, Z, 10.6, 16, C['gelo2'], FACHADA, 3, 4)
    antena(m, -4.5, -1, 7.6); antena(m, -4.8, 4, 7.5, -1); caixa_dagua(m, -6.4, 1.4, 6.6, .6, C['agua2'])
    return m


def lote_obra():
    """Esqueleto de concreto subindo atrás do tapume."""
    m = Malha(); random.seed(6)
    for i in range(1 if LONGE else 9): m.cubo((0, 0 if LONGE else -4.8 + i * 1.2, 1.25), (.08, 10.8 if LONGE else 1.18, 2.5), C['folha'] if i % 2 else misto(C['folha'], C['escuro'], .12))
    m.cubo((.03, 0, 2.55), (.16, 10.9, .14), C['madeira2']); pixo(m, .05, -2.2, .7, 5.4, 1.2, C['branco'], 21)
    for i, k in enumerate(('amarelo', 'rosa', 'creme', 'ciano')): m.cubo((.06, 1.6 + i * .95, 1.45), (.02, .84, 1.2), C[k]); m.cubo((.075, 1.6 + i * .95, 1.6), (.02, .5, .5), C[('vermelho', 'anil', 'laranja', 'escuro')[i]])
    for f in range(6):
        z = 3.4 + f * 3.1
        m.cubo((-4, 0, z), (6.6, 10.8, .26), C['concreto'], topo=C['cimento'])
        if f < 5:
            for y in (-5, -1.7, 1.7, 5):
                for x in ((-.9,) if LONGE else (-.9, -7)): m.cubo((x, y, z + 1.55), (.34, .34, 3.1), C['concreto'])
            if f < 3: m.painel((-1.4, [-3.3, 0, 3.3][f], z + 1.5), Y, Z, 3.1, 2.8, C['tijolo'], TIJOLO, 2, 2); m.painel((-1.4, [0, 3.3, -3.3][f], z + 1.5), Y, Z, 3.1, 2.8, C['tijolo2'], TIJOLO, 2, 2)
            for i in range(0 if LONGE else 5): cil(m, (-2.4, -4 + i * 2, z), (-2.4, -4 + i * 2, z + 3), .05, C['madeira'], seg=5, tampa=False)
    m.painel((-.6, -3.3, 11.4), Y, Z, 3.8, 8.6, C['laranja'], ONDA, 2, 4)
    for y in (-5, -1.7, 1.7, 5): vergalhao(m, -1, y, 19, 1.3)
    # grua
    if not LONGE:
        for a in (-.5, .5):
            for b in (-.5, .5): m.cubo((-6 + a, 2 + b, 14), (.1, .1, 28), C['amarelo'])
        for i in range(14):
            for s in (-1, 1): m.caminho([(-5.5, 2 - .5 * s, 1 + i * 1.9), (-5.5, 2 + .5 * s, 2.9 + i * 1.9)], [.04, .04], C['amarelo'], {}, 4)
        m.cubo((-6, -3, 28.2), (.7, 17, .7), C['amarelo']); m.cubo((-6, 6.6, 27.2), (1, 1.6, 1.4), C['concreto']); cil(m, (-6, -8, 27.8), (-6, -8, 21), .03, C['escuro'], seg=4)
    return m


def lote_mercado():
    """Mercado antigo de arcos altos e vitrais."""
    m = Malha(); random.seed(7); n = 5 if LONGE else 12
    corpo(m, 0, 10.8, 0, 9.2, C['reboco'], LISO, 0, 7)
    vit = ['vermelho', 'amarelo', 'verde', 'azul', 'laranja', 'turquesa']
    for q, y in enumerate((-3.6, 0, 3.6)):
        w = 1.25
        m.cubo((.02, y, 1.6), (.1, w * 2, 3.2), C['escuro']); porta_aco(m, .02, y, w * 2 - .1, C[('verde', 'vinho', 'verde')[q]], 1 if q == 1 else 4, 2.6, 0 if q != 1 else .9)
        for i in range(6):
            for j in range(4):
                a, b = y - w + w * 2 * i / 6, y - w + w * 2 * (i + 1) / 6; z0 = 3.6 + j * .75; topo = lambda t: 6.6 + math.sqrt(max(0, w * w - (t - y) ** 2)) - .02
                z1a, z1b = (z0 + .7, z0 + .7) if j < 3 else (topo(a), topo(b))
                m.chapa([(.04, a + .03, z0), (.04, b - .03, z0), (.04, b - .03, z1b), (.04, a + .03, z1a)], C[vit[(i * 2 + j * 3 + q) % 6]], LUZ if (i + j) % 3 else VIDRO, X)
        arco = [(.12, y + math.cos(math.pi * i / n) * (w + .1), 6.6 + math.sin(math.pi * i / n) * (w + .1)) for i in range(n + 1)]
        m.caminho([(.12, y + w + .1, 3.4)] + arco + [(.12, y - w - .1, 3.4)], [.13] * (n + 3), C['creme'], {}, 4 if LONGE else 6)
    for y in (-5.3, -1.8, 1.8, 5.3): m.cubo((.12, y, 4.6), (.35, .5, 9.2), C['creme']); m.cubo((.16, y, .5), (.5, .7, 1.0), C['concreto'])
    for s in (-1, 1):
        for i in range(3):
            x = -1.4 - i * 2.1; m.cubo((x, s * 5.43, 5.9), (1.3, .06, 4.2), C['creme']); m.cubo((x, s * 5.45, 5.9), (1.0, .06, 3.9), C['vidro'], mat=VIDRO); m.cubo((x, s * 5.47, 5.9), (.08, .06, 3.9), C['creme'])
        m.cubo((-3.5, s * 5.45, .6), (7, .1, 1.2), C['concreto']); m.cubo((-3.5, s * 5.45, 9.0), (7, .3, .4), C['creme'])
    m.cubo((.2, 0, 9.3), (.8, 11, .4), C['creme']); m.cubo((.1, 0, 3.35), (.3, 10.8, .22), C['creme'])
    m.chapa([(.1, -3, 9.5), (.1, 3, 9.5), (.1, 0, 11.4)], C['reboco'], olha=X); m.cubo((.0, 0, 9.9), (.3, 6.2, .3), C['creme'])
    if not LONGE: texto(m, 'MERCADO', (.16, 0, 10.15), .62, C['vinho'], 3.6)
    m.painel((-3.5, 0, 9.5), X, Y, 7, 10.8, C['telha'], ONDA, 2, 2)
    for i in range(0 if LONGE else 4):
        y = -4.6 + i * 1.0; m.cubo((.85, y, .32), (.7, .8, .5), C['madeira'])
        for j in range(8): m.bola((.65 + (j % 3) * .17, y - .24 + (j // 3) * .22, .63), (.12, .12, .12), [C['laranja'], C['vermelho'], C['folha2'], C['amarelo']][i], {}, 6, 4)
    return m


def torre(k, mat, faixa, coroa):
    """Prédio do segundo plano: 10 m de base e 30 de altura, esticado no jogo."""
    def fn():
        m = Malha(); A = 30
        m.painel((0, 0, A / 2), Y, Z, 9, A, C[k], mat, 2, 4)
        for s in (-1, 1): m.painel((-4.5, s * 4.5, A / 2), (-s, 0, 0), Z, 9, A, C[k], mat, 2, 4)
        m.cubo((-4.5, 0, A + .15), (9.3, 9.3, .4), C[faixa], topo=C['cimento'])
        for y in (-4.5, 4.5): m.cubo((.05, y, A / 2), (.3, .5, A), C[faixa])
        if coroa: m.cubo((-4.5, 0, A + 1.4), (4, 5, 2.4), C[faixa]); cil(m, (-4.5, 1, A + 2), (-4.5, 1, A + 7), (.1, .04), C['vermelho'], seg=5)
        else: m.cubo((-3, -1.5, A + 1), (3, 3, 1.6), C['concreto'])
        return m
    return fn


# ---------- Rua ----------

@enfeite
def cadeira(m, x, y, z, giro=0.0, k=None):
    """Cadeira de plástico de boteco."""
    k = k or C['amarelo']; cs, sn = math.cos(giro), math.sin(giro)
    def b(px, py, pz, d): m.cubo((x + px * cs - py * sn, y + px * sn + py * cs, z + pz), d, k, giro=giro)
    b(0, 0, .44, (.46, .46, .05)); b(-.21, 0, .74, (.05, .46, .55))
    for a in (-1, 1):
        b(0, a * .23, .62, (.42, .05, .04))
        for c in (-1, 1): b(c * .19, a * .2, .22, (.05, .05, .44))


def mesa():
    m = Malha()
    m.cubo((0, 0, .72), (.75, .75, .05), C['vermelho']); m.cubo((0, 0, .36), (.09, .09, .7), C['vermelho']); m.cubo((0, 0, .03), (.5, .5, .06), C['vermelho'])
    cadeira(m, -.1, -.85, 0, 1.5); cadeira(m, .1, .85, 0, -1.6); cadeira(m, -.8, .05, 0, .1, C['vermelho'])
    for y, k in ((-.15, 'verde'), (.18, 'barro')): cil(m, (.1, y, .745), (.1, y, 1.0), (.045, .02), C[k], seg=8)
    return m


def caramelo():
    """Vira-lata sentado na calçada."""
    m = Malha(); k, k2 = C['caramelo'], misto(C['caramelo'], C['creme'], .6)
    m.tubo([((x, 0, z), Vector((.6, 0, -.8)), Y, a, b, k, {}) for x, z, a, b in ((-.26, .12, .1, .1), (-.2, .2, .18, .17), (-.05, .4, .17, .15), (.06, .58, .13, .12), (.1, .7, .09, .09))], 12)
    m.bola((.16, 0, .82), (.14, .12, .12), k, {}, 12, 8); m.bola((.3, 0, .78), (.1, .065, .06), k2, {}, 10, 7); m.bola((.4, 0, .8), (.03, .035, .028), C['escuro'], {}, 8, 5)
    for s in (-1, 1):
        cil(m, (.1, s * .09, .5), (.14, s * .1, .02), (.055, .04), k, seg=8); m.bola((.18, s * .1, .03), (.08, .05, .035), k2, {}, 8, 5); m.bola((-.02, s * .15, .06), (.17, .06, .06), k, {}, 8, 5)
        m.bola((.27, s * .075, .86), (.022, .02, .024), C['escuro'], {}, 6, 4)
        m.chapa([(.1, s * .06, .9), (.12, s * .15, .88), (.1, s * .14, 1.06)][::s], misto(k, C['madeira2'], .5)); m.chapa([(.1, s * .06, .9), (.12, s * .15, .88), (.1, s * .14, 1.06)][::-s], C['madeira2'])
    m.caminho([(-.3, 0, .08), (-.45, .1, .08), (-.52, .25, .14), (-.46, .36, .22)], [.04, .035, .03, .018], k, {}, 7); m.tubo([((.115, 0, .68), Vector((1, 0, -.3)).normalized(), Y, .105, .105, C['vermelho'], {}), ((.125, 0, .72), Vector((1, 0, -.3)).normalized(), Y, .105, .105, C['vermelho'], {})], 12)
    return m


def caixotes():
    m = Malha()
    for x, y, z, g in ((0, -.4, 0, .1), (0, .45, 0, -.12), (.03, 0, .5, .3)):
        for i in range(3): m.cubo((x, y, z + .1 + i * .15), (.56, .74, .1), C['madeira'] if i % 2 else misto(C['madeira'], C['creme'], .25), giro=g)
        m.cubo((x, y, z + .05), (.5, .68, .06), C['madeira2'], giro=g)
    for i in range(6): m.bola((.03 + (i % 2) * .2 - .1, -.22 + (i // 2) * .2, .98), (.11, .11, .11), C['laranja'] if i % 3 else C['folha2'], {}, 7, 5)
    return m


def pneus():
    """Pneus pintados viram canteiro."""
    m = Malha()
    for y, k in ((-.62, 'rosa'), (.62, 'azul')):
        m.tubo([((0, y, z), X, Y, r, r, C[k], {}) for z, r in ((0, .42), (.06, .52), (.24, .52), (.3, .42), (.3, .3), (.18, .28))], 16)
        planta(m, 0, y, 0, 1.15, C['barro'], 50 + int(y * 2)); m.tubo([((0, y, .2), X, Y, .3, .3, C['barro'], {}), ((0, y, .22), X, Y, .28, .28, C['barro'], {})], 12)
    return m


def poste():
    """Poste de concreto com transformador, medidores e gato de luz."""
    m = Malha()
    m.tubo([((0, 0, z), X, Y, r, r, C['concreto'], {}) for z, r in ((0, .19), (4, .16), (8.2, .12))], 10)
    for z, w in ((7.7, 2.1), (7.0, 1.7)):
        m.cubo((0, 0, z), (w, .12, .14), C['madeira2'])
        for i in (-1, -.5, .5, 1): cil(m, (i * w * .46, 0, z + .07), (i * w * .46, 0, z + .24), .045, C['turquesa'], seg=8)
    m.tubo([((.34, 0, z), X, Y, r, r, k, {}) for z, r, k in ((5.6, .2, C['cimento']), (5.65, .27, C['gelo']), (6.4, .27, C['gelo']), (6.45, .2, C['cimento']))], 12)
    cil(m, (0, 0, 5.1), (1.5, 0, 5.5), .05, C['ferro'], seg=7); m.cubo((1.65, 0, 5.48), (.6, .24, .1), C['ferro']); m.cubo((1.68, 0, 5.42), (.46, .2, .04), C['luz'], mat=LUZ)
    for i in range(3): m.cubo((0, .2, 1.3 + i * .42), (.26, .12, .34), C['ferro'] if i % 2 else C['cimento'])
    m.caminho([(.05, .19, 1.0 + i * .5 + .1 * math.sin(i * 3)) for i in range(11)], [.02] * 11, C['escuro'], {}, 5)
    for i, k in enumerate(('amarelo', 'rosa', 'creme')): m.cubo((0, -.18, 1.35 + i * .33), (.3, .012, .29), C[k], giro=.06 * (i - 1))
    return m


def fios(vao):
    """Fios de um poste ao outro, com barriga, e o emaranhado de sempre."""
    m = Malha(); r = random.Random(7)
    linhas = [(i * .97, 7.95, .55, .022) for i in (-1, -.5, .5, 1)] + [(i * .78, 7.24, .75, .022) for i in (-1, 1)] + [(r.uniform(-.2, .3), 6.2 - .25 * i, r.uniform(.5, 1.5), r.uniform(.018, .035)) for i in range(6)]
    for x, z, b, g in linhas:
        n = 7
        m.caminho([(x + .12 * math.sin(i * 1.1 + z * 9) * math.sin(math.pi * i / n), -vao / 2 + vao * i / n, z - b * 4 * (i / n) * (1 - i / n)) for i in range(n + 1)], [g] * (n + 1), C['escuro'], {}, 4, tampa=False)
    a = [(.1 + .22 * math.cos(i * 1.2), -vao / 2 + .4 + .1 * math.sin(i * 2.3), 5.0 + .22 * math.sin(i * 1.2)) for i in range(16)]
    m.caminho(a, [.02] * 16, C['escuro'], {}, 4, tampa=False)
    # Tênis pendurado no fio
    z = 5.95 - 1.2
    for s, k in ((-.12, 'vermelho'), (.12, 'branco')):
        m.caminho([(.05, 1.5, z + .75), (.05, 1.5 + s, z + .1)], [.01, .01], C['branco'], {}, 4); m.cubo((.05, 1.5 + s, z - .02), (.12, .13, .16), C[k]); m.cubo((.1, 1.5 + s, z - .14), (.28, .13, .11), C[k]); m.cubo((.1, 1.5 + s, z - .21), (.3, .14, .04), C['branco'])
    return m


def viaduto():
    """Viaduto de concreto cruzando por cima, com lateral grafitada."""
    m = Malha(); P_ = 7.6
    m.cubo((0, 0, 7.75), (46, P_, .9), C['concreto'], topo=C['asfalto']); m.cubo((0, 0, 7.05), (46, P_ * .5, .7), C['cimento'])
    for y in (-P_ / 2, P_ / 2): m.cubo((0, y, 8.55), (46, .25, .8), C['reboco'])
    for s in (-1, 1):
        m.tubo([((s * 6.1, 0, z), X, Y, a, b, C['concreto'], {}) for z, a, b in ((0, .55, 1.0), (5.6, .5, .95), (6.8, 1.1, 2.4))], 12)
        for k, z in (('amarelo', .5), ('escuro', .9), ('amarelo', 1.3)): m.tubo([((s * 6.1, 0, zz), X, Y, .58, 1.03, C[k], {}) for zz in (z, z + .38)], 12, contorno=1)
    # grafite na face que se vê ao chegar
    f = -P_ / 2 - .02
    def p(pts, k, e=0): m.chapa([(a, f - .12 - e, b) for a, b in pts], C[k], olha=-Y)
    r = random.Random(5); x = -8.2
    for k, k2 in (('rosa', 'anil'), ('ciano', 'roxo'), ('ipe', 'vermelho'), ('verde', 'creme'), ('laranja', 'anil'), ('turquesa', 'vinho')):
        w = 2.5; z0, z1 = 7.42, 8.86
        borda = [(x + r.uniform(-.1, .1), z0), (x + w * .5, z0 - .05), (x + w, z0 + r.uniform(0, .2)), (x + w + .2, z1 - .3), (x + w * .6, z1), (x + .1, z1 - r.uniform(0, .3))]
        p(borda, k2); c = (x + w * .52, 8.14); p([(c[0] + (a - c[0]) * .84, c[1] + (b - c[1]) * .8) for a, b in borda], k, .01)
        for i in range(3): a = x + .5 + i * .62; p([(a, 7.7), (a + .22, 7.7), (a + .42, 8.55), (a + .16, 8.55)], k2, .02)
        x += w + .28
    for x in (-3.4, 0, 3.4): m.cubo((x, 0, 6.66), (1.2, .3, .08), C['luz'], mat=LUZ)
    for x in (-14, 14):
        cil(m, (x, P_ / 2, 8.9), (x, P_ / 2, 12.4), .07, C['ferro'], seg=6); m.cubo((x, P_ / 2 - .7, 12.4), (.2, 1.5, .1), C['ferro']); m.cubo((x, P_ / 2 - 1.2, 12.33), (.18, .5, .05), C['luz'], mat=LUZ)
    return m


def trem():
    """Trem de três carros que passa por cima do viaduto."""
    m = Malha()
    for i in range(3):
        x = (i - 1) * 9.4
        m.cubo((x, 0, 1.55), (9.0, 2.7, 2.5), C['gelo'], topo=C['cimento']); m.cubo((x, 0, .3), (8.4, 2.2, .5), C['escuro'])
        for s in (-1, 1):
            m.cubo((x, s * 1.36, .75), (9.02, .04, .5), C['vermelho'])
            m.cubo((x, s * 1.37, 1.95), (8.2, .05, .95), C['vidro'], mat=VIDRO)
            for q in (-2.6, 0, 2.6): m.cubo((x + q, s * 1.39, 1.6), (1.1, .05, 2.1), C['branco']); m.cubo((x + q, s * 1.41, 1.95), (.8, .05, .9), C['luz'], mat=LUZ)
        if i: m.cubo((x - 4.7, 0, 1.4), (.5, 2.0, 2.0), C['escuro'])
    for s in (-1, 1): m.cubo((s * 13.95, 0, 1.9), (.1, 2.2, 1.1), C['vidro'], mat=VIDRO); m.cubo((s * 13.96, 0, .8), (.1, 1.8, .2), C['luz'], mat=LUZ)
    return m


def ipe():
    """Ipê-amarelo no canteiro da calçada."""
    m = Malha(); r = random.Random(8)
    m.cubo((0, 0, .06), (1.2, 1.2, .14), C['concreto'], topo=C['barro'])
    m.caminho([(0, 0, 0), (.05, .02, .9), (-.05, .05, 1.8), (.1, 0, 2.6)], [.13, .11, .1, .07], C['madeira2'], {}, 7)
    for a, b, c in ((.7, .5, 3.3), (-.7, -.3, 3.4), (.1, -.8, 3.2)): m.caminho([(0, 0, 2.0), (a * .5, b * .5, 2.7), (a, b, c)], [.07, .05, .03], C['madeira2'], {}, 5)
    for i, (x, y, z, q) in enumerate(((.1, 0, 3.9, 1.0), (.8, .55, 3.5, .7), (-.75, -.35, 3.6, .75), (.1, -.9, 3.4, .66), (-.3, .85, 3.5, .66))):
        def forma(p, n): return p * (1 + .2 * ruido3(n * 3 + Vector((i, 0, 0))))
        m.bola((x, y, z), (q, q, q * .78), lambda p, k=i: misto(C['ipe2'], C['ipe'], .5 + .8 * ruido3(p * 4)), {}, 12, 8, forma=forma)
    for i in range(14): a = r.uniform(0, 6.28); d = r.uniform(.4, 1.5); m.chapa([(math.cos(a) * d + u, math.sin(a) * d + v, .15) for u, v in ((-.05, -.04), (.05, -.05), (.06, .05), (-.04, .05))], C['ipe'], olha=Z)
    return m


def ruido3(p):
    from mathutils import noise
    return noise.noise(Vector(p))


def ponto():
    """Ponto de ônibus coberto, com banco e painel."""
    m = Malha()
    for y in (-1.6, 1.6): cil(m, (-.5, y, 0), (-.5, y, 2.6), .06, C['ferro'], seg=7)
    m.cubo((.0, 0, 2.66), (1.7, 4.0, .12), C['grafite'], topo=C['ferro']); m.cubo((.84, 0, 2.62), (.05, 4.0, .2), C['vermelho'])
    m.cubo((-.55, 0, 1.45), (.05, 3.1, 1.7), C['vidro'], mat=VIDRO); m.cubo((-.2, -.4, .5), (.42, 2.2, .08), C['madeira']); m.cubo((-.2, -.4, .25), (.1, 1.8, .45), C['ferro'])
    m.cubo((.1, 1.75, 1.35), (1.1, .16, 1.9), C['ferro']); m.cubo((.1, 1.66, 1.35), (.96, .03, 1.7), C['ciano'], mat=LUZ); m.cubo((.1, 1.64, 1.2), (.6, .03, .7), C['roxo']); m.cubo((.1, 1.63, 1.7), (.6, .03, .16), C['branco'])
    cil(m, (.75, -2.3, 0), (.75, -2.3, 2.9), .045, C['ferro'], seg=6); m.cubo((.75, -2.3, 2.7), (.08, .55, .55), C['placa']); m.cubo((.8, -2.3, 2.72), (.02, .34, .22), C['branco'])
    return m


def banca():
    """Banca de jornal aberta."""
    m = Malha(); r = random.Random(4)
    m.cubo((-.35, 0, 1.25), (1.5, 3.4, 2.5), C['folha'], mat=ONDA, topo=C['cimento']); m.cubo((.42, 0, 1.35), (.06, 2.9, 1.9), C['luz'], mat=LUZ); m.cubo((.4, 0, 2.62), (1.9, 3.6, .12), C['branco']); m.cubo((1.33, 0, 2.55), (.06, 3.6, .3), C['folha'])
    texto(m, 'BANCA', (1.36, 0, 2.55), .2, C['branco'], 1.6, prof=.01)
    ks = [C[k] for k in ('vermelho', 'amarelo', 'azul', 'rosa', 'turquesa', 'branco', 'laranja', 'roxo')]
    for i in range(9):
        for j in range(4): m.cubo((.48 + j * .03, -1.28 + i * .32, 2.0 - j * .4), (.03, .26, .34), r.choice(ks)); m.cubo((.5 + j * .03, -1.28 + i * .32, 2.08 - j * .4), (.02, .18, .06), r.choice(ks))
    m.cubo((.75, 0, .42), (.6, 3.0, .1), C['madeira'])
    for i in range(6): m.cubo((.78, -1.2 + i * .48, .52), (.42, .36, .1), r.choice(ks))
    return m


def barraca():
    """Barraca de pastel da feira."""
    m = Malha()
    for x in (-.7, .7):
        for y in (-1.3, 1.3): cil(m, (x, y, 0), (x, y, 2.3), .035, C['gelo'], seg=6)
    m.cubo((.2, 0, .55), (1.0, 2.6, 1.05), C['amarelo']); m.cubo((.72, 0, .62), (.03, 2.5, .6), C['vermelho']); texto(m, 'PASTEL', (.74, 0, .62), .36, C['branco'], 2.1, prof=.01); m.cubo((.25, 0, 1.1), (1.2, 2.7, .06), C['gelo'])
    n = 8
    for i in range(n):
        a, b = -1.5 + 3 * i / n, -1.5 + 3 * (i + 1) / n; k = C['vermelho'] if i % 2 else C['branco']
        for s in (-1, 1): m.chapa([(0, a, 2.85), (0, b, 2.85), (s * 1.05, b, 2.3), (s * 1.05, a, 2.3)], k, olha=Z); m.chapa([(s * 1.05, a, 2.3), (s * 1.05, b, 2.3), (s * 1.05, b, 2.06), (s * 1.05, a, 2.06)], k, olha=(s, 0, 0)); m.chapa([(0, a, 2.83), (0, b, 2.83), (s * 1.05, b, 2.28), (s * 1.05, a, 2.28)], misto(k, C['escuro'], .4), olha=-Z)
    for i in range(6): m.caixa((.3, -1.0 + i * .3, 1.17), (.3, .2, .09), C['caramelo'], {}, giro_caixa(i * .3))
    for i, k in enumerate(('vermelho', 'amarelo')): cil(m, (.5, .85 + i * .16, 1.12), (.5, .85 + i * .16, 1.38), (.05, .03), C[k], seg=8)
    return m


def giro_caixa(a): return (Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0)), Z)


def semaforo():
    m = Malha()
    cil(m, (0, 0, 0), (0, 0, 5.4), (.1, .07), C['grafite'], seg=8); cil(m, (0, 0, 5.2), (3.0, 0, 5.5), .06, C['grafite'], seg=7)
    for x, z in ((2.7, 5.0), (0, 3.0)):
        m.cubo((x, 0, z), (.42, .3, 1.15), C['escuro'])
        for k, q in ((C['desviar'], .36), (misto(C['amarelo'], C['escuro'], .6), 0), (misto(C['verde'], C['escuro'], .6), -.36)): m.tubo([((x, y, z + q), X, Z, .13, .13, k, {}) for y in (-.15, -.2)], 10, contorno=LUZ if q > .3 else LISO)
    m.cubo((.0, -.02, 2.25), (.06, .06, .1), C['ferro']); m.cubo((.45, 0, 4.1), (.9, .04, .3), C['placa']); m.cubo((.45, -.025, 4.1), (.7, .01, .07), C['branco'])
    return m


def museu():
    """Bloco suspenso por dois pórticos vermelhos, visto no fim da travessa."""
    m = Malha()
    for x in (-1.4, -9.4):
        m.cubo((x, 0, 13.2), (1.5, 27, 1.7), C['vermelho'])
        for y in (-12.8, 12.8): m.cubo((x, y, 6.5), (1.4, 1.4, 13), C['vermelho'])
    m.painel((-.5, 0, 8.6), Y, Z, 23, 5.4, C['vidro'], FACHADA, 4, 2); m.cubo((-5.4, 0, 5.7), (9.6, 23.4, .5), C['concreto']); m.cubo((-5.4, 0, 11.5), (9.6, 23.4, .5), C['concreto'], topo=C['cimento'])
    for s in (-1, 1): m.painel((-5.4, s * 11.6, 8.6), (-s, 0, 0), Z, 9.6, 5.4, C['concreto'], LISO, 2, 2)
    return m


def trecho():
    """Um lote de rua: asfalto gasto, guia pintada e calçada de pedra preta e branca."""
    m = Malha(); M, L = 3.45, 2.3; r = random.Random(3)
    m.painel((0, 0, 0), X, Y, M * 2 + .3, LOTE, C['asfalto'], LISO, 6, 6)
    for x in (-.5, .5):
        for k in range(3): m.painel((x * L, (k - 1) * LOTE / 3, .012), X, Y, .13, 1.9, C['faixa'])
    for l in (-1, 1): m.painel((l * (M - .04), 0, .012), X, Y, .1, LOTE, misto(C['faixa'], C['asfalto'], .25))
    for x, y, w, h, k in ((-2.2, 2.3, 1.7, 2.2, 'escuro'), (2.0, -2.8, 1.3, 1.7, 'cimento'), (.2, 4.2, .9, 1.1, 'cimento')): m.painel((x, y, .006), X, Y, w, h, misto(C['asfalto'], C[k], .22))
    m.tubo([((-.1, -1.2, z), X, Y, .42, .42, C['ferro'], {}) for z in (0, .014)], 16)
    for l in (-1, 1):
        for i in range(6): m.cubo((l * (M + .3), -LOTE / 2 + LOTE * (i + .5) / 6, .1), (.3, LOTE / 6, .2), C['branco'] if i % 2 else C['guia'])
        larg = 8.9 - (M + .44)
        x = l * (M + .44 + larg / 2)
        m.painel((x, 0, .19), X, Y, larg, LOTE, C['calcada'], LISO, 4, 6)
        m.painel((x + l * .55, 0, .197), X, Y, larg - 1.2, LOTE, C['calcada'], PEDRA, 2, 3)
        for y in (-5.45,): m.painel((x, y, .201), X, Y, larg, .05, C['cimento'])
    return m


def cruzamento():
    m = Malha(); m.painel((0, 0, 0), X, Y, 90, LOTE, C['asfalto'], LISO, 14, 4)
    for s in (-1, 1):
        for x in range(-3, 4): m.painel((x * 1.02, s * (LOTE / 2 - 1.1), .012), X, Y, .62, 1.7, C['faixa'])
        for y in range(-2, 3): m.painel((s * 5.6, y * 1.05, .012), X, Y, 1.9, .62, C['faixa'])
        for k in range(6): m.painel((s * (10 + k * 5), 0, .012), X, Y, 2.4, .12, C['faixa'])
    return m


def horizonte():
    """O fundo: muito prédio, torres de antena e a ponte estaiada. Visto só de longe."""
    m = Malha(); r = random.Random(12)
    ks = ['bege', 'gelo2', 'reboco', 'cinza', 'salmao', 'creme', 'concreto', 'gelo2', 'bege', 'vinho']
    for i in range(150):
        x = r.uniform(-120, 120); y = r.uniform(0, 34)
        if abs(x) < 9: x += 14 * (1 if x > 0 else -1)
        alto = r.uniform(14, 30) + 30 * math.exp(-((x - 22) / 34) ** 2) * r.uniform(.3, 1) + 22 * math.exp(-((x + 40) / 30) ** 2) * r.uniform(.3, 1)
        w, d = r.uniform(5, 10), r.uniform(5, 9); k = C[r.choice(ks)]
        m.cubo((x, y, alto / 2 - 3), (w, d, alto), k, mat=FACHADA, topo=C['cimento'])
        if r.random() < .5: m.cubo((x, y, alto - 2.2), (w * .5, d * .5, 1.8), C['cimento'])
        if r.random() < .16: m.cubo((x, y, alto - 2.6), (w * .8, d * .8, .3), C['grafite'])
    # torres de antena das avenidas altas
    for x, y, h, e in ((24, 14, 78, 1.0), (35, 20, 66, .8), (13, 24, 60, .75), (-34, 18, 62, .8)):
        for i in range(9):
            t0, t1 = i / 9, (i + 1) / 9; w0, w1 = 2.6 * e * (1 - t0) + .25, 2.6 * e * (1 - t1) + .25; z0, z1 = h * (.45 + .55 * t0), h * (.45 + .55 * t1); k = C['vermelho'] if i % 2 else C['branco']
            for a in (-1, 1):
                for b in (-1, 1): m.caminho([(x + a * w0, y + b * w0, z0), (x + a * w1, y + b * w1, z1)], [.22 * e, .2 * e], k, {}, 4, tampa=False)
                m.caminho([(x + a * w0, y - w0, z0), (x - a * w1, y - w1, z1)], [.14, .14], k, {}, 4, tampa=False)
        m.bola((x, y, h + .5), (.8, .8, .8), C['desviar'], {}, 8, 6, contorno=LUZ)
        m.cubo((x, y, h * .22), (11 * e, 9, h * .46), C['gelo2'], mat=FACHADA, topo=C['cimento'])
    # ponte estaiada
    bx, by = -72, -4
    for s in (-1, 1): m.caminho([(bx - s * 9, by, 0), (bx, by, 26), (bx + s * 6, by, 44)], [1.5, 1.3, 1.0], C['concreto'], {}, 6)
    m.cubo((bx, by - 2, 12), (70, 4, 1.2), C['concreto'], topo=C['asfalto'])
    for i in range(12):
        for s in (-1, 1): m.caminho([(bx + s * 5.4, by, 42 - i * 1.5), (bx + s * (32 - i * 2.2), by - 2, 12.6)], [.13, .13], C['ipe'], {}, 3, tampa=False)
    return m


# ---------- Obstáculos: a cor e a seta continuam dizendo o que fazer ----------

def obs_baixo():
    """Cavalete de obra com caixote: pule (amarelo)."""
    m = Malha()
    for s in (-1, 1):
        for a in (-1, 1): cil(m, (s * .8, a * .22, 0), (s * .8, 0, .92), .05, C['madeira2'], seg=6)
    for z in (.38, .74):
        for i in range(6): m.cubo((-.79 + i * .316, -.03, z), (.318, .1, .26), C['pular'] if i % 2 else C['escuro'], mat=LUZ if i % 2 else LISO)
    m.cubo((0, -.03, .91), (1.94, .14, .07), C['pular'], mat=LUZ)
    m.cubo((.35, .3, .25), (.7, .45, .5), C['madeira']); m.cubo((-.45, .28, .18), (.5, .4, .36), C['tijolo'], mat=TIJOLO)
    return m


def obs_alto():
    """Faixa de pano pendurada em duas estacas, com setas: deslize (ciano)."""
    m = Malha()
    for s in (-1, 1): cil(m, (s * .98, .1, 0), (s * .98, .1, 3.1), .055, C['madeira2'], seg=7)
    cil(m, (-1.05, .1, 2.98), (1.05, .1, 2.98), .045, C['madeira2'], seg=7)
    n = 8
    f = lambda i: (-.93 + 1.86 * i / n, .06 * math.sin(i * 1.7))
    for i in range(n):
        (a, da), (b, db) = f(i), f(i + 1)
        for z0, z1, k, mt in ((1.32, 2.94, 'anil', LISO), (1.1, 1.32, 'abaixar', LUZ)):
            p = [(a, da, z0), (b, db, z0), (b, db, z1), (a, da, z1)]; m.chapa(p, C[k], mt); m.chapa(p[::-1], C[k], mt)
    for x in (-.55, 0, .55):
        for z in (1.55, 2.05, 2.52):
            for s in (-1, 1):
                p = [(x, -.09, z), (x + s * .22, -.09, z + .2), (x + s * .22, -.09, z + .33), (x, -.09, z + .13)]
                m.chapa(p, C['abaixar'], LUZ, -Y)
    return m


def obs_bloco():
    """Baú de caminhão atravessado, um X vermelho na porta: troque de faixa."""
    m = Malha(); L = 2.4
    m.cubo((0, 0, 1.62), (1.86, L - .04, 2.4), C['anil'], mat=ONDA, topo=C['cimento']); m.cubo((0, 0, .32), (1.6, L - .1, .2), C['escuro'])
    for s in (-1, 1):
        for y in (-.62, .62): cil(m, (s * .6, y, .36), (s * .9, y, .36), .36, C['escuro'], seg=12); cil(m, (s * .9, y, .36), (s * .92, y, .36), .17, C['gelo'], seg=10)
    f = -L / 2
    m.cubo((0, f + .01, 1.62), (1.86, .06, 2.4), C['branco'])
    for z in (.45, 2.8): m.cubo((0, f - .02, z), (1.92, .1, .1), C['desviar'], mat=LUZ)
    for s in (-1, 1):
        m.cubo((s * .92, f - .02, 1.62), (.1, .1, 2.4), C['desviar'], mat=LUZ)
        a = s * .92; d = Vector((math.cos(a), 0, math.sin(a))); q = Vector((-d.z, 0, d.x)); c = Vector((0, f - .035 - .004 * s, 1.62))
        m.chapa([c - d * 1.0 - q * .13, c + d * 1.0 - q * .13, c + d * 1.0 + q * .13, c - d * 1.0 + q * .13], C['desviar'], LUZ, -Y)
    return m


def obs_plataforma():
    """Carroceria de tábuas: dá para correr em cima. Um metro, repetido."""
    m = Malha(); h = 1.35
    for i in range(6): m.cubo((-.85 + i * .34, 0, h - .05), (.32, 1.0, .1), C['madeira'] if i % 2 else misto(C['madeira'], C['creme'], .2))
    m.cubo((0, 0, h - .2), (1.9, 1.0, .2), C['madeira2']); m.cubo((0, 0, .72), (1.3, 1.0, .5), C['escuro'])
    for s in (-1, 1): m.cubo((s * 1.02, 0, h - .05), (.09, 1.0, .16), C['subir'], mat=LUZ); m.cubo((s * .96, 0, h - .34), (.08, 1.0, .34), C['turquesa'])
    return m


def obs_roda():
    m = Malha()
    for s in (-1, 1): cil(m, (s * .62, 0, .4), (s * .96, 0, .4), .4, C['escuro'], seg=14); cil(m, (s * .96, 0, .4), (s * .98, 0, .4), .2, C['amarelo'], seg=10)
    return m


def obs_frente():
    m = Malha(); h = 1.35
    m.cubo((0, .05, .82), (2.0, .1, .9), C['turquesa']); m.cubo((0, -.02, h - .05), (2.12, .1, .16), C['subir'], mat=LUZ)
    for z in (.5, .85):
        for s in (-1, 1): m.chapa([(0, -.01, z + .2), (s * .3, -.01, z), (s * .3, -.01, z + .13), (0, -.01, z + .33)], C['subir'], LUZ, -Y)
    for s in (-1, 1): m.cubo((s * .8, -.02, .5), (.22, .06, .14), C['desviar'], mat=LUZ)
    return m


def obs_rampa():
    m = Malha(); h, c = 1.35, 4.5; a = math.atan2(h, c); L = math.hypot(h, c)
    d, n = Vector((0, math.cos(a), math.sin(a))), Vector((0, -math.sin(a), math.cos(a)))
    def tab(x, w, y0, y1, k, e=0.0, mat=LISO, g=.1):
        o = Vector((x, -c / 2, 0)); p = lambda t, up, s: o + d * t + n * up + X * (s * w / 2)
        A = [p(y0, e, -1), p(y0, e, 1), p(y1, e, 1), p(y1, e, -1)]; m.chapa(A, k, mat)
        B = [q - n * g for q in A]; m.chapa([B[0], B[1], A[1], A[0]], k, mat); m.chapa([A[1], B[1], B[2], A[2]], k, mat); m.chapa([B[0], A[0], A[3], B[3]], k, mat)
    for i in range(6): tab(-.85 + i * .34, .32, 0, L, C['madeira'] if i % 2 else misto(C['madeira'], C['creme'], .2))
    for s in (-1, 1): tab(s * 1.02, .09, 0, L, C['subir'], .03, LUZ, .16)
    for t in (.9, 2.2, 3.5):
        for s in (-1, 1):
            o = Vector((0, -c / 2, 0)) + d * t + n * .012
            m.chapa([o + d * .35, o + X * (s * .5), o + X * (s * .5) - d * .22, o + d * .13], C['subir'], LUZ, Z)
    for s in (-1, 1): m.chapa([(s * .9, c / 2 - .05, 0), (s * .9, c / 2 - .05, h - .15), (s * .9, -c / 2 + 1, .12)], C['madeira2'], olha=(s, 0, 0))
    return m


LOTES = {'lote_padaria': lote_padaria, 'lote_galeria': lote_galeria, 'lote_empena': lote_empena, 'lote_vidro': lote_vidro, 'lote_sobrado': lote_sobrado, 'lote_obra': lote_obra, 'lote_mercado': lote_mercado}
PECAS = {**LOTES, 'torre_1': torre('bege', FACHADA, 'creme', True), 'torre_2': torre('gelo2', FACHADA, 'cinza', False), 'torre_3': torre('azul', ESPELHO, 'gelo', True), 'torre_4': torre('salmao', PASTILHA, 'vinho', False),
         'mesa': mesa, 'caramelo': caramelo, 'caixotes': caixotes, 'ipe': ipe, 'ponto': ponto, 'banca': banca, 'barraca': barraca, 'semaforo_sp': semaforo, 'poste': poste, 'fios': lambda: fios(LOTE), 'viaduto': viaduto, 'trem': trem, 'museu': museu, 'trecho': trecho, 'cruzamento': cruzamento, 'horizonte': horizonte,
         'obs_baixo': obs_baixo, 'obs_alto': obs_alto, 'obs_bloco': obs_bloco, 'obs_plataforma': obs_plataforma, 'obs_roda': obs_roda, 'obs_frente': obs_frente, 'obs_rampa': obs_rampa, **criaturas.PECAS}
SEM_SOMBRA = {'fios', 'cruzamento', 'trecho', 'horizonte', 'torre_1', 'torre_2', 'torre_3', 'torre_4'}


def montar_tudo(fonte):
    global FONTE, LONGE
    bpy.ops.wm.read_factory_settings(use_empty=True)
    FONTE = bpy.data.fonts.load(fonte)
    mat, saida, tris = material_cor(), {}, 0
    for nome, fn in PECAS.items():
        m = fn()
        if nome not in SEM_SOMBRA: m.sombrear(forca=.62, raios=26, alcance=1.6 if nome.startswith('lote') else .5, tinta=(.42, .38, .5))
        o = m.objeto(nome, liso=True, quina=.6); o.data.materials.append(mat); saida[nome] = o
        t = sum(len(f) - 2 for f in m.f); tris += t
        print(f'{nome}: {t}', end='  ')
        if nome.startswith('lote'):
            LONGE = True
            m = fn(); m.sombrear(forca=.62, raios=26, alcance=1.6, tinta=(.42, .38, .5))
            m.objeto(nome + '_longe', liso=True, quina=.6).data.materials.append(mat)
            print(f'(longe {sum(len(f) - 2 for f in m.f)})', end='  ')
            LONGE = False
    print('\ntotal', tris)
    return saida


if __name__ == '__main__':
    fonte, saida = sys.argv[-2:]
    montar_tudo(fonte)
    bpy.ops.export_scene.gltf(filepath=saida, export_format='GLB', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_yup=True, export_texcoords=False, export_animations=False)
