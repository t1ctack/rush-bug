"""O cenário "Quebrada": casas, rua, postes, objetos e obstáculos, peça por peça.

No Blender: x é a distância da rua (a fachada olha para +x), y corre ao longo da rua, z é a altura.
O canal alfa da cor diz de que a superfície é feita; o desenho do tijolo e da chapa ondulada nasce no shader do jogo.

Uso: python cenario.py <fonte.ttf> <saída.glb>
"""
import math, os, random, sys
import bpy
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from malha import Malha, cor, misto, material_cor

LISO, TIJOLO, ONDA, VIDRO, LUZ, CACO = 1.0, .8, .6, .4, .2, .0
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
LOTE = 11
C = {n: cor(h) for n, h in dict(tijolo='#c8683f', tijolo2='#b4583a', concreto='#b3a596', cimento='#94887f', reboco='#dccbb0', creme='#fff0d2', branco='#fff8ea', turquesa='#2fb5ab', verde='#5fa84e', folha='#3f8f45', folha2='#6fb544',
    amarelo='#ffc02e', laranja='#ff7a2b', vermelho='#e2422f', rosa='#f27fa0', azul='#2f6fd6', agua='#2c86e0', agua2='#1f66b8', anil='#33427f', ferro='#5d5560', escuro='#2b2230', madeira='#b9804c', madeira2='#8f5c36', vidro='#39566b', luz='#ffd98a', ciano='#35e0e6',
    pular='#ffc53d', abaixar='#19cfe0', desviar='#ff3040', subir='#3fe07a', barro='#a9713f', asfalto='#5b5564', faixa='#ffeccb', guia='#cdbfae', calcada='#a99c92', gelo='#dfeaf0', roxo='#7b4bb0', caramelo='#c98743').items()}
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


# ---------- Lotes ----------

def lote_bar():
    m = Malha(); random.seed(1)
    corpo(m, 0, 10.9, 0, 3.4, C['turquesa'], LISO); m.cubo((.03, 0, .45), (.08, 10.9, .9), C['anil'])
    porta_aco(m, 0, -2.4, 4.2, C['vermelho'], aberta=.86); porta_aco(m, 0, 2.55, 2.7, C['anil'], 1); porta(m, 0, 4.75, C['amarelo'])
    placa(m, .02, -2.4, 3.05, 4.6, .75, 'LANCHES', C['amarelo'], C['vermelho'])
    toldo(m, .1, 2.55, 3.35, 3.2, C['vermelho'], C['creme'])
    corpo(m, -1.2, 8.4, 3.6, 3.0, C['tijolo'], TIJOLO, -.15)
    for y, a in ((-3.8, 0), (-1.2, 1), (1.4, 0)): janela(m, -.15, y, 5.2, acesa=bool(a), grade=not a)
    ar(m, -.15, 2.6, 6.1)
    m.cubo((.45, -1.2, 3.72), (1.2, 8.2, .16), C['concreto']); guarda(m, 1.0, -5.2, 2.8, 3.78, C['azul'])
    planta(m, .7, -4.6, 3.8, 1, semente=3); planta(m, .7, 2.2, 3.8, .8, C['turquesa'], 4)
    roupa(m, .75, -3.6, 1.5, 5.75, 2)
    corpo(m, -3.2, 4.4, 6.8, 2.7, C['rosa'], LISO, -.6, 5); janela(m, -.6, -3.2, 8.2, 1.5, 1.1, C['branco'], True)
    m.cubo((-1.2, 1.2, 7.15), (.14, 3.6, .7), C['tijolo2'], mat=TIJOLO)
    for y in (3.6, 5.2): vergalhao(m, -.5, y, 3.6)
    vergalhao(m, -1, 2.8, 6.8); caixa_dagua(m, -2, 1.6, 6.8); antena(m, -1.4, .2, 6.8); caixa_dagua(m, -2.4, -3.2, 9.7, .55); escada(m, -.05, 5.3, 3.3, 3.6, 6.7, .8)
    return m


def lote_mercado():
    m = Malha(); random.seed(2)
    corpo(m, -2.7, 5.4, 0, 3.5, C['amarelo'], LISO); corpo(m, 2.75, 5.4, 0, 3.1, C['tijolo'], TIJOLO)
    porta_aco(m, 0, -2.7, 4.4, C['verde'], aberta=.8); placa(m, .02, -2.7, 3.15, 5.0, .72, 'MERCADINHO', C['branco'], C['verde'], C['vermelho'])
    porta(m, 0, 1.0, C['azul']); janela(m, 0, 3.3, 1.65, 1.8, 1.15, C['azul'], True)
    for i in range(0 if LONGE else 4):
        y = -4.5 + i * .8
        m.cubo((.75, y, .32), (.6, .68, .5), C['madeira'], giro=.05 * i); 
        for j in range(8): m.bola((.6 + (j % 3) * .15, y - .2 + (j // 3) * .19, .62), (.1, .1, .1), [C['laranja'], C['vermelho'], C['folha2'], C['amarelo']][i], {}, 6, 4)
    corpo(m, -1.6, 7.6, 3.7, 2.9, C['reboco'], LISO, -.1)
    for y in (-4.3, -1.9, .7): janela(m, -.1, y, 5.2, 1.2, 1.2, C['verde'])
    corpo(m, 3.95, 3.0, 3.3, 2.8, C['tijolo2'], TIJOLO, -1.2, 5); janela(m, -1.2, 3.95, 4.8, 1.1, 1.0, C['branco'], acesa=True)
    guarda(m, .1, 2.4, 5.4, 3.3); planta(m, -.3, 4.8, 3.3, 1.1, C['rosa'], 8); planta(m, -.3, 3.2, 3.3, .8, semente=9)
    corpo(m, -3.0, 4.6, 6.8, 2.8, C['tijolo'], TIJOLO, -.9, 5); janela(m, -.9, -3.0, 8.2, 1.7, 1.15, C['cimento'])
    roupa(m, -.3, -.4, 2.0, 8.4, 5); cil(m, (-.3, -.4, 6.8), (-.3, -.4, 8.45), .03, C['ferro'], seg=6); cil(m, (-.3, 2.0, 6.8), (-.3, 2.0, 8.45), .03, C['ferro'], seg=6)
    caixa_dagua(m, -2.2, 1.0, 6.8, .7); antena(m, -1.5, -4.6, 9.8, -1); caixa_dagua(m, -2.6, -2.4, 9.8, .6, C['agua2'])
    for y in (-5.0, -1.0): vergalhao(m, -1.2, y, 9.8)
    vergalhao(m, -1.5, 5.1, 6.3); ar(m, -.1, -.6, 6.1)
    return m


def lote_mural():
    """Empena com pintura grande: pipa, sol e onda, desenho deste jogo."""
    m = Malha(); random.seed(3)
    corpo(m, 0, 10.9, 0, 3.3, C['concreto'], LISO); corpo(m, 0, 10.9, 3.5, 6.2, C['creme'], LISO, 0)
    for i, (y, k, a) in enumerate(((-3.9, 'amarelo', 2), (-1.2, 'anil', 3), (1.5, 'turquesa', 4))): porta_aco(m, 0, y, 2.35, C[k], a)
    porta(m, 0, 4.2, C['vermelho']); planta(m, .5, 3.2, 0, 1.3, C['turquesa'], 21); planta(m, .5, 5.1, 0, 1.0, C['amarelo'], 22)
    q = .02
    def f(pts, c, e): m.chapa([(q + e, a, b) for a, b in pts], c, olha=X)
    f([(-5.4, 3.6), (5.4, 3.6), (5.4, 9.65), (-5.4, 9.65)], C['turquesa'], 0)
    for i in range(16):
        a, b = 2 * math.pi * i / 16, 2 * math.pi * (i + .5) / 16
        f([(2.6, 7.4), (2.6 + 2.15 * math.cos(a), 7.4 + 2.15 * math.sin(a)), (2.6 + 2.15 * math.cos(b), 7.4 + 2.15 * math.sin(b))], C['amarelo'], .006)
    f([(2.6 + 1.35 * math.cos(i * math.pi / 12), 7.4 + 1.35 * math.sin(i * math.pi / 12)) for i in range(24)], C['laranja'], .012)
    for i, c in enumerate(('anil', 'rosa', 'vermelho')):
        for j in range(18):
            g = lambda t: 5.9 - i * .75 + .42 * math.sin(t * 1.15 + i * 1.3)
            a0, a1 = -5.4 + 10.8 * j / 18, -5.4 + 10.8 * (j + 1) / 18
            f([(a0, 3.6), (a1, 3.6), (a1, g(a1)), (a0, g(a0))], C[c], .018 + i * .006)
    # pipa com rabiola
    cx, cz = -2.3, 7.9
    f([(cx, cz - 1.35), (cx + 1.05, cz + .25), (cx, cz)], C['vermelho'], .04); f([(cx, cz), (cx + 1.05, cz + .25), (cx, cz + 1.15)], C['creme'], .04)
    f([(cx, cz + 1.15), (cx - 1.05, cz + .25), (cx, cz)], C['vermelho'], .04); f([(cx, cz), (cx - 1.05, cz + .25), (cx, cz - 1.35)], C['creme'], .04)
    for i in range(5):
        a, b = cx + .35 * math.sin(i * 1.5) + i * .25, cz - 1.6 - i * .42
        f([(a - .25, b + .1), (a, b), (a - .25, b - .12)], C['amarelo'], .044); f([(a, b), (a + .25, b + .1), (a + .25, b - .12)], C['amarelo'], .044)
    m.cubo((-2.9, 0, 10.2), (.18, 10.9, .8), C['tijolo'], mat=TIJOLO)
    caixa_dagua(m, -1.8, -3.4, 9.9, .75); caixa_dagua(m, -1.8, -1.6, 9.9, .75); antena(m, -1.0, 2.2, 9.9); antena(m, -1.4, 4.1, 9.9, -1)
    guarda(m, -.1, 0.4, 5.4, 9.9, C['ferro']); planta(m, -.6, 1.4, 9.9, 1.2, semente=31)
    return m


def lote_vila():
    """Casinhas subindo, com escada e puxadinho."""
    m = Malha(); random.seed(4)
    corpo(m, -3.6, 3.7, 0, 3.0, C['rosa'], LISO, 0, 6); porta(m, 0, -4.6, C['branco']); janela(m, 0, -2.9, 1.7, 1.2, 1.1, C['branco'], True)
    corpo(m, -3.6, 3.7, 3.2, 2.8, C['tijolo'], TIJOLO, -.2, 6); janela(m, -.2, -3.6, 4.7, 1.5, 1.1, C['azul'], acesa=True)
    corpo(m, 2.0, 7.0, 0, 3.2, C['tijolo'], TIJOLO, -1.6, 5)
    escada(m, -1.55, -1.3, 1.6, 0, 3.3, 1.2); porta(m, -1.6, 2.6, C['verde']); janela(m, -1.6, 4.4, 1.7, 1.3, 1.1, C['branco'], True)
    m.cubo((-.75, 4.0, .5), (.16, 3.0, 1.0), C['reboco'], topo=C['cimento'])
    for i, k in enumerate(('laranja', 'turquesa', 'amarelo')): planta(m, -.75, 3.0 + i * .9, 1.0, .9, C[k], 40 + i)
    corpo(m, 2.6, 5.8, 3.4, 2.9, C['amarelo'], LISO, -1.9, 5); porta_y = 1.0
    janela(m, -1.9, 1.3, 4.9, 1.2, 1.2, C['vermelho']); janela(m, -1.9, 3.9, 4.9, 1.6, 1.2, C['vermelho'], acesa=True)
    corpo(m, 3.6, 3.7, 6.5, 2.7, C['tijolo2'], TIJOLO, -2.4, 4); janela(m, -2.4, 3.6, 7.9, 1.5, 1.1, C['cimento'])
    corpo(m, -3.9, 3.1, 6.2, 2.6, C['azul'], LISO, -1.0, 4.5); janela(m, -1.0, -3.9, 7.6, 1.1, 1.0, C['branco'], True)
    m.cubo((-2.6, -3.8, 9.3), (4.2, 3.8, .08), C['ferro'], mat=ONDA)
    caixa_dagua(m, -3.2, .6, 6.5, .66); antena(m, -2.3, 1.5, 6.5); roupa(m, -2.0, -1.6, 1.4, 7.9, 9); caixa_dagua(m, -3.6, 3.6, 9.4, .6); antena(m, -2.8, 4.9, 9.4, -1)
    guarda(m, -.25, -5.4, -1.8, 6.2, C['branco']); planta(m, -.6, -5.0, 6.2, .9, semente=44)
    for y in (0, 1.6): vergalhao(m, -2.3, y, 6.5)
    return m


def lote_barbearia():
    m = Malha(); random.seed(5)
    corpo(m, -2.75, 5.4, 0, 3.3, C['anil'], LISO); corpo(m, 2.75, 5.4, 0, 3.3, C['laranja'], LISO)
    m.cubo((.02, -3.4, 1.55), (.06, 3.0, 1.9), C['luz'], mat=LUZ)
    for y in (-4.9, -3.4, -1.9): m.cubo((.06, y, 1.55), (.1, .09, 2.0), C['branco'])
    for z in (.55, 2.55): m.cubo((.06, -3.4, z), (.1, 3.1, .1), C['branco'])
    porta(m, 0, -1.0, C['branco']); placa(m, .02, -2.9, 2.98, 4.6, .66, 'BARBEARIA', C['creme'], C['vermelho'], C['azul'])
    for i in range(0 if LONGE else 6): m.tubo([((.42, -.28, 1.5 + (i + j) * .16), X, Y, .11, .11, [C['vermelho'], C['branco'], C['azul']][i % 3], {}) for j in (0, 1)], 10)
    porta_aco(m, 0, 2.4, 3.6, C['roxo'], 2); placa(m, .02, 2.6, 3.02, 4.6, .7, 'LAN HOUSE', C['escuro'], C['ciano'], C['ciano'])
    corpo(m, 0, 10.7, 3.5, 2.9, C['tijolo'], TIJOLO, -.1)
    for i, y in enumerate((-4, -1.4, 1.4, 4)): janela(m, -.1, y, 5.1, 1.35, 1.15, [C['branco'], C['cimento']][i % 2], i == 2, i == 0)
    ar(m, -.1, -2.7, 6.0); ar(m, -.1, 2.7, 5.9)
    corpo(m, 2.4, 5.6, 6.6, 2.8, C['turquesa'], LISO, -.7, 5); janela(m, -.7, 1.1, 8.0, 1.2, 1.1, C['branco'], True); janela(m, -.7, 3.7, 8.0, 1.2, 1.1, C['branco'], acesa=True)
    corpo(m, 3.4, 3.4, 9.6, 2.5, C['tijolo2'], TIJOLO, -1.4, 4); janela(m, -1.4, 3.4, 10.8, 1.2, 1.0, C['cimento'])
    # laje com churrasco: cadeiras e guarda-sol
    guarda(m, -.1, -5.3, -.5, 6.6); cil(m, (-1.4, -2.8, 6.6), (-1.4, -2.8, 8.7), .04, C['branco'], seg=6)
    for i in range(8):
        a, b = math.pi * i / 4, math.pi * (i + 1) / 4
        for p in ([(-1.4, -2.8, 8.95), (-1.4 + 1.3 * math.cos(a), -2.8 + 1.3 * math.sin(a), 8.4), (-1.4 + 1.3 * math.cos(b), -2.8 + 1.3 * math.sin(b), 8.4)],): m.chapa(p, C['vermelho'] if i % 2 else C['amarelo']); m.chapa(p[::-1], C['madeira2'])
    cadeira(m, -.8, -3.7, 6.7, .4); cadeira(m, -.9, -1.9, 6.7, 2.4, C['branco']); caixa_dagua(m, -2.8, .2, 9.6, .6); antena(m, -1.0, 4.9, 9.6); caixa_dagua(m, -3.2, 3.2, 12.3, .55, C['agua2'])
    return m


def lote_obra():
    """Prédio em obra: laje batida, escoras e tela."""
    m = Malha(); random.seed(6)
    corpo(m, 0, 10.6, 0, 3.2, C['tijolo'], TIJOLO); porta_aco(m, 0, -3.0, 3.4, C['cimento'], 3); porta(m, 0, .2, C['verde']); janela(m, 0, 3.0, 1.7, 2.0, 1.2, C['cimento'], True)
    placa(m, .02, 3.0, 2.85, 3.4, .55, 'CONSERTO', C['laranja'], C['branco'])
    corpo(m, 0, 10.6, 3.4, 2.9, C['tijolo2'], TIJOLO, 0)
    for y in (-3.6, 0, 3.6): m.cubo((.0, y, 4.95), (.08, 1.5, 1.3), C['escuro']); m.cubo((.03, y, 4.25), (.18, 1.8, .12), C['concreto'])
    for z in (9.5,): m.cubo((-2.9, 0, z), (6.2, 10.7, .22), C['concreto'], topo=C['cimento'])
    for y in (-5.1, -1.7, 1.7, 5.1):
        for x in (-.2, -5.4): m.cubo((x, y, 7.95), (.3, .3, 3.1), C['concreto'])
    for i in range(9): cil(m, (-.9 - (i % 2) * 1.6, -4.4 + i * 1.1, 6.5), (-.9 - (i % 2) * 1.6, -4.4 + i * 1.1, 9.4), .04, C['madeira'], seg=5)
    m.painel((.12, 3.4, 8.0), Y, Z, 3.4, 2.6, C['folha'], ONDA, 4, 3); m.cubo((-4, -1, 7.2), (.18, 7.0, 1.4), C['tijolo'], mat=TIJOLO)
    for y in (-5.1, -1.7, 1.7, 5.1): vergalhao(m, -.3, y, 9.6, .9)
    caixa_dagua(m, -3, -2.5, 9.6, .8); m.cubo((-1.4, -3.6, 6.8), (1.3, 1.6, .6), C['tijolo'], mat=TIJOLO); antena(m, -1, 3.3, 9.6)
    return m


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


def bandeirinhas():
    """De um lado ao outro da rua."""
    m = Malha(); L = 8.6; n = 30
    f = lambda t: (t * L, 0, 6.6 + 1.5 * t * t)
    m.caminho([f(-1 + 2 * i / 14) for i in range(15)], [.014] * 15, C['branco'], {}, 4)
    ks = [C[k] for k in ('vermelho', 'amarelo', 'azul', 'rosa', 'verde', 'branco', 'laranja')]
    for i in range(n):
        x, _, z = f(-1 + 2 * (i + .5) / n); k = ks[i % 7]; w = .19
        p = [(x - w, 0, z), (x - w, .03, z - .56), (x, .02, z - .38), (x + w, .03, z - .56), (x + w, 0, z)]
        for t in ((0, 1, 2), (0, 2, 4), (4, 2, 3)):
            m.chapa([p[j] for j in t], k); m.chapa([p[j] for j in t[::-1]], k)
    return m


def passarela():
    m = Malha()
    m.cubo((0, 0, 7.5), (18.6, 2.3, .3), C['concreto'], topo=C['cimento'])
    for y in (-1.1, 1.1):
        for z in (7.8, 8.7): m.cubo((0, y, z), (18.6, .07, .07), C['azul'])
        for i in range(38): m.cubo((-9.2 + i * .5, y, 8.25), (.035, .035, .9), C['azul'])
    for x in (-5, 2.6): m.cubo((x, -1.22, 8.2), (2.6, .05, .85), C['amarelo'] if x < 0 else C['rosa'])
    for i, x in enumerate((-7.5, -2, 6.5)): planta(m, x, .6, 7.65, 1.2, C[['laranja', 'turquesa', 'vermelho'][i]], 60 + i)
    roupa(m, .3, -.9, .9, 9.2, 13)
    return m


def trecho():
    """Um lote de rua: asfalto gasto, guia pintada e calçada de caco de cerâmica."""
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
        m.painel((x + l * .55, -2.3, .197), X, Y, larg - 1.2, 5.6, C['vermelho'], CACO, 2, 3)
        m.painel((x + l * .55, 3.4, .197), X, Y, larg - 1.2, 3.4, C['cimento'], LISO, 2, 2)
        for y in (-5.1, .5, 1.7): m.painel((x, y, .201), X, Y, larg, .05, C['cimento'])
    return m


def cruzamento():
    m = Malha(); m.painel((0, 0, 0), X, Y, 90, LOTE, C['asfalto'], LISO, 14, 4)
    for s in (-1, 1):
        for x in range(-3, 4): m.painel((x * 1.02, s * (LOTE / 2 - 1.1), .012), X, Y, .62, 1.7, C['faixa'])
        for y in range(-2, 3): m.painel((s * 5.6, y * 1.05, .012), X, Y, 1.9, .62, C['faixa'])
        for k in range(6): m.painel((s * (10 + k * 5), 0, .012), X, Y, 2.4, .12, C['faixa'])
    return m


def morro():
    """Fundo: morro coberto de casinhas. Uma peça grande, vista só de longe."""
    m = Malha(); r = random.Random(12)
    alto = lambda x, y: 30 * math.exp(-((x + 20) / 34) ** 2 - (y / 22) ** 2) + 24 * math.exp(-((x - 34) / 26) ** 2 - ((y - 4) / 20) ** 2)
    n = 18; g = []
    for j in range(8):
        g.append([m.ponto((-90 + 180 * i / n, -22 + 44 * j / 7, alto(-90 + 180 * i / n, -22 + 44 * j / 7) - .5), C['folha'], {}, LISO) for i in range(n + 1)])
    for j in range(7):
        for i in range(n): m.f.append((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
    ks = [C[k] for k in ('tijolo', 'tijolo2', 'tijolo', 'reboco', 'rosa', 'amarelo', 'turquesa', 'azul', 'creme')]
    for i in range(420):
        x, y = r.uniform(-62, 72), r.uniform(-20, 4); h = alto(x, y)
        if h < 2.5: continue
        w, d, a = r.uniform(2.6, 4.6), r.uniform(2.6, 4), r.uniform(2.4, 5.5)
        m.cubo((x, y, h + a / 2 - .8), (w, d, a), r.choice(ks), giro=r.uniform(-.2, .2), topo=C['cimento'])
        fr = -d / 2 - .03
        for q in range(2): m.cubo((x + (q - .5) * w * .45, y + fr, h + a * .5), (w * .2, .05, .8), C['luz'] if r.random() < .4 else C['anil'], mat=LUZ if r.random() < .4 else LISO)
        if r.random() < .5: m.cubo((x, y, h + a - .3), (.9, .9, .9), C['agua'])
    return m


def pipa():
    m = Malha()
    for k, p in (('vermelho', [(0, 0, 1.2), (-.95, 0, .2), (0, 0, 0)]), ('amarelo', [(0, 0, 1.2), (0, 0, 0), (.95, 0, .2)]), ('amarelo', [(-.95, 0, .2), (0, 0, -1.3), (0, 0, 0)]), ('vermelho', [(0, 0, 0), (0, 0, -1.3), (.95, 0, .2)])):
        m.chapa(p, C[k]); m.chapa(p[::-1], C[k])
    pts = [(.3 * math.sin(i * .9), 0, -1.3 - i * .45) for i in range(9)]
    m.caminho(pts, [.02] * 9, C['branco'], {}, 4)
    for x, _, z in pts[1:]:
        for t in ([(x - .3, 0, z + .13), (x - .3, 0, z - .13), (x, 0, z)], [(x + .3, 0, z - .13), (x + .3, 0, z + .13), (x, 0, z)]): m.chapa(t, C['rosa']); m.chapa(t[::-1], C['rosa'])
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


PECAS = {'lote_bar': lote_bar, 'lote_mercado': lote_mercado, 'lote_mural': lote_mural, 'lote_vila': lote_vila, 'lote_barbearia': lote_barbearia, 'lote_obra': lote_obra,
         'mesa': mesa, 'caramelo': caramelo, 'caixotes': caixotes, 'pneus': pneus, 'poste': poste, 'fios': lambda: fios(LOTE), 'bandeirinhas': bandeirinhas, 'passarela': passarela, 'trecho': trecho, 'cruzamento': cruzamento, 'morro': morro, 'pipa': pipa,
         'obs_baixo': obs_baixo, 'obs_alto': obs_alto, 'obs_bloco': obs_bloco, 'obs_plataforma': obs_plataforma, 'obs_roda': obs_roda, 'obs_frente': obs_frente, 'obs_rampa': obs_rampa}
SEM_SOMBRA = {'fios', 'bandeirinhas', 'pipa', 'cruzamento', 'trecho', 'morro'}


def montar_tudo(fonte):
    global FONTE, LONGE
    bpy.ops.wm.read_factory_settings(use_empty=True)
    FONTE = bpy.data.fonts.load(fonte)
    mat, saida, tris = material_cor(), {}, 0
    for nome, fn in PECAS.items():
        m = fn()
        if nome not in SEM_SOMBRA: m.sombrear(forca=.62, raios=26, alcance=1.6 if nome.startswith('lote') else .5, tinta=(.36, .3, .46))
        o = m.objeto(nome, liso=True, quina=.6); o.data.materials.append(mat); saida[nome] = o
        t = sum(len(f) - 2 for f in m.f); tris += t
        print(f'{nome}: {t}', end='  ')
        if nome.startswith('lote'):
            LONGE = True
            m = fn(); m.sombrear(forca=.62, raios=26, alcance=1.6, tinta=(.36, .3, .46))
            m.objeto(nome + '_longe', liso=True, quina=.6).data.materials.append(mat)
            print(f'(longe {sum(len(f) - 2 for f in m.f)})', end='  ')
            LONGE = False
    print('\ntotal', tris)
    return saida


if __name__ == '__main__':
    fonte, saida = sys.argv[-2:]
    montar_tudo(fonte)
    bpy.ops.export_scene.gltf(filepath=saida, export_format='GLB', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_yup=True, export_texcoords=False, export_animations=False)
