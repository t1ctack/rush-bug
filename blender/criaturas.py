"""Inimigos, boss, moto voadora, itens da pista e o que atrapalha o voo.

Tudo é sucata de videogame antigo tomada pela gosma: plástico amarelado, painel turquesa, detalhe laranja.
Inimigos olham para -Y (de frente para o jogador). A moto anda para +Y.
O canal alfa da cor diz de que a superfície é feita, como em cenario.py; GOSMA é a corrupção viva.
"""
import math, random
from mathutils import Matrix, Vector
from malha import Malha, cor, misto, ruido

LISO, VIDRO, LUZ, GOSMA = 1.0, .375, .25, .047
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
C = {n: cor(h) for n, h in dict(plastico='#ecdcb4', plastico2='#cbb486', plastico3='#a08a63', turquesa='#2aa59c', turquesa2='#1c7571', laranja='#ff7426', laranja2='#d6521a', amarelo='#ffbe2e', ferro='#6a6472', grafite='#45404e', escuro='#231c2b', tela='#1a1d38',
    creme='#fff3dc', vermelho='#ff3040', claro='#ffd9d2', ciano='#19cfe0', pular='#ffc53d', erro='#f23bd8', verde='#3fe07a', bordo='#8c2734', azul='#2f5fc4', asfalto='#5b5564', luz='#ffe2a0').items()}
PRETO = (1, 1, 1)


class Peca(Malha):
    def caixa(self, c, d, k, w=None, eixo=None, contorno=LISO, chanfro=.25, cantos=2):
        """Caixa de lados retos e quina arredondada: o que for colado na frente dela aparece."""
        ex, h = eixo or (X, Y, Z), [x / 2 for x in d]
        c, q = Vector(c), min(h) * min(chanfro * 1.5, .9)
        base = []
        for z, e in ((-h[2], q), (-h[2] + q * .35, q * .3), (-h[2] + q, 0), (h[2] - q, 0), (h[2] - q * .35, q * .3), (h[2], q)) if cantos > 1 else ((-h[2], q), (-h[2] + q, 0), (h[2] - q, 0), (h[2], q)):
            linha, r = [], max(q - e, q * .12)
            for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
                for i in range(cantos + 1):
                    a = math.radians(a0 + 90 * i / cantos)
                    linha.append(self.ponto(c + ex[0] * (sx * (h[0] - q) + math.cos(a) * r) + ex[1] * (sy * (h[1] - q) + math.sin(a) * r) + ex[2] * z, k, {}, contorno))
            base.append(linha)
        n = len(base[0])
        for a, b in zip(base, base[1:]):
            for i in range(n): self.f.append((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        self.f.append(tuple(base[0][::-1])); self.f.append(tuple(base[-1]))


def nova(voa=True):
    m = Peca(); m.voa = voa
    return m


def cil(m, a, b, r, k, mat=LISO, seg=14, tampa=True):
    a, b = Vector(a), Vector(b); t = (b - a).normalized(); u = t.orthogonal().normalized(); v = t.cross(u)
    r0, r1 = r if isinstance(r, tuple) else (r, r)
    m.tubo([(a, u, v, r0, r0, k, {}), (b, u, v, r1, r1, k, {})], seg, tampa, tampa, mat)


def disco(m, c, raios, eixo, k, mat=LISO, seg=20, tampa=(False, True)):
    """Peça torneada: raios = [(avanço no eixo, raio[, cor])]."""
    c, t = Vector(c), Vector(eixo).normalized(); u = t.orthogonal().normalized(); v = t.cross(u)
    m.tubo([(c + t * q[0], u, v, q[1], q[1], q[2] if len(q) > 2 else k, {}) for q in raios], seg, tampa[0], tampa[1], mat)


def calota(m, c, r, a0, a1, k, n=6, seg=20, mat=LISO):
    """Pedaço de esfera achatada, medido a partir do topo (em graus)."""
    c = Vector(c); an = [math.radians(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    m.tubo([(c + Z * math.cos(a) * r[2], X, Y, max(.001, math.sin(a) * r[0]), max(.001, math.sin(a) * r[1]), k, {}) for a in an], seg, a0 > 1, a1 < 179, mat)


def gira(eixo, ang):
    r = Matrix.Rotation(ang, 3, eixo)
    return (r @ X, r @ Y, r @ Z)


def goma(m, c, r, semente=0, bolha=.28, seg=14, voltas=9):
    """Bolota de gosma."""
    s = Vector((semente * 3.1, semente * 1.7, 0))
    m.bola(c, r, PRETO, {}, seg, voltas, GOSMA, lambda p, n: p * (1 + bolha * ruido(n * 1.7 + s)))


def pingo(m, p, queda, r, curva=0.0):
    """Fio que escorre e engrossa na ponta."""
    p = Vector(p); ts = (0, .25, .5, .72, .88, 1)
    m.caminho([p + Vector((curva * t * t, 0, -queda * t)) for t in ts], [r * q for q in (1.25, .75, .5, .62, .8, .2)], PRETO, {}, 8, GOSMA)


def tentaculo(m, pontos, r0, r1=.02, seg=8):
    """Curva suave que afina."""
    ps = [Vector(p) for p in pontos]; saida, n = [], 4
    for i in range(len(ps) - 1):
        a, b, c, d = ps[max(0, i - 1)], ps[i], ps[i + 1], ps[min(len(ps) - 1, i + 2)]
        for j in range(n):
            t = j / n
            saida.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    saida.append(ps[-1]); q = len(saida) - 1
    m.caminho(saida, [r0 + (r1 - r0) * (i / q) ** .8 for i in range(q + 1)], PRETO, {}, seg, GOSMA)


def risco(m, a, b, larg, y, k, mat=LUZ):
    """Traço reto desenhado de frente, de a até b em (x, z)."""
    a, b = Vector((a[0], 0, a[1])), Vector((b[0], 0, b[1])); d = (b - a).normalized(); n = Vector((-d.z, 0, d.x)) * larg / 2
    m.chapa([p + Y * y for p in (a - n, b - n, b + n, a + n)], k, mat, -Y)


def xis(m, x, z, r, larg, y, k=None):
    for s in (-1, 1): risco(m, (x - r, z - r * s), (x + r, z + r * s), larg, y - .003 * s, k or C['vermelho'])


def moldura(m, x, z, w, h, y, g, k=None, prof=.1):
    k = k or C['vermelho']
    for s in (-1, 1): m.cubo((x, y, z + s * h / 2), (w + g, prof, g), k, mat=LUZ); m.cubo((x + s * w / 2, y, z), (g, prof, h), k, mat=LUZ)


def tubo_tv(m, c, r, k=None):
    """Vidro abaulado de TV antiga."""
    def forma(p, n): return Vector((math.copysign(abs(n.x) ** .5, n.x) * r[0], n.y * r[1], math.copysign(abs(n.z) ** .5, n.z) * r[2]))
    m.bola(c, r, k or C['tela'], {}, 28, 14, LISO, forma)


def antena(m, pontos, r, bola=.07):
    m.caminho(pontos, [r * (1.5 - .8 * i / (len(pontos) - 1)) for i in range(len(pontos))], C['ferro'], {}, 7, LISO)
    m.bola(pontos[-1], (bola,) * 3, C['vermelho'], {}, 10, 7, LUZ)


# ---------- Inimigos ----------

def drone():
    """Vigia de um olho só."""
    m = nova()
    calota(m, (0, 0, .03), (.62, .56, .5), 0, 78, C['laranja'], 6, 24)
    disco(m, (0, 0, .13), [(-.05, .6), (-.05, .635), (.03, .635), (.03, .6)], Z, C['escuro'], seg=24, tampa=(False, False))
    calota(m, (0, 0, .03), (.6, .54, .5), 78, 180, C['plastico'], 7, 24)
    # O olho: aro de plástico, vidro escuro e a lente acesa
    disco(m, (0, 0, 0), [(.3, .4), (.56, .43), (.64, .41), (.64, .34), (.55, .31)], -Y, C['plastico2'], seg=24, tampa=(False, False))
    m.bola((0, -.5, 0), (.33, .15, .33), C['escuro'], {}, 20, 12, LISO)
    m.bola((0, -.6, -.02), (.19, .075, .19), C['vermelho'], {}, 16, 10, LUZ); m.bola((.075, -.665, .07), (.042, .02, .042), C['creme'], {}, 8, 6, LUZ)
    for s in (-1, 1): m.caixa((s * .2, -.6, .25), (.44, .16, .2), C['laranja2'], {}, gira(Y, -s * .42), LISO, .3)
    for s in (-1, 1):
        cil(m, (s * .52, 0, .05), (s * .8, 0, .14), (.1, .07), C['ferro'], seg=10)
        disco(m, (s * 1.04, 0, .15), [(-.13, .33), (.09, .35), (.14, .34), (.14, .29), (-.13, .28), (-.13, .33)], Z, C['plastico'], tampa=(False, False))
        disco(m, (s * 1.04, 0, .15), [(-.02, .353), (.05, .358)], Z, C['laranja'], tampa=(False, False))
        cil(m, (s * 1.04, 0, .04), (s * 1.04, 0, .2), .07, C['grafite'], seg=10)
        for g in (0, math.pi / 2): m.cubo((s * 1.04, 0, .05), (.6, .04, .04), C['grafite'], giro=g)
    disco(m, (0, -.12, -.4), [(0, .16), (.1, .17), (.2, .12), (.34, .12), (.34, .085), (.26, .08)], (0, -.55, -.8), C['ferro'], seg=14)
    disco(m, (0, -.12, -.4), [(.3, .125, C['vermelho']), (.36, .13, C['vermelho']), (.36, .09, C['vermelho'])], (0, -.55, -.8), C['vermelho'], LUZ, 14, (False, False))
    antena(m, [(-.2, .1, .48), (-.24, .12, .7), (-.36, .14, .88)], .02, .06)
    goma(m, (.28, .08, .4), (.32, .3, .2), 1); goma(m, (.47, -.12, .2), (.17, .2, .2), 2)
    pingo(m, (.5, -.22, .16), .55, .075); pingo(m, (.3, .1, -.3), .5, .07, .05); pingo(m, (-.22, .12, -.36), .42, .06)
    return m


def helice():
    """Gira dentro do aro do drone."""
    m = nova()
    for i in range(3):
        d = Vector((math.cos(i * 2.094), math.sin(i * 2.094), 0)); q = Vector((-d.y, d.x, 0))
        m.chapa([d * .05 - q * .03, d * .26 - q * .08, d * .27 + q * .05 + Z * .04, d * .05 + q * .03 + Z * .02], C['escuro'], LISO, Z)
    return m


SETA = ('#......', '##.....', '###....', '####...', '#####..', '######.', '####...', '#..##..', '....#..')


def cursor():
    """A seta do mouse em pixels de plástico, comida pela gosma."""
    m = nova(); p = .192
    for j, linha in enumerate(SETA):
        for i, c in enumerate(linha):
            if c != '#': continue
            x, z = (i - 2.0) * p, (4.1 - j) * p
            m.cubo((x, .07, z), (p * 1.5, .12, p * 1.5), C['erro'], mat=LUZ)
            olho = j == 4 and i in (1, 3)
            m.caixa((x, -.07 - .02 * olho, z), (p * 1.01, .26 + .06 * olho, p * 1.01), C['vermelho'] if olho else misto(C['creme'], C['plastico'], .35 * ((i + j) % 2) + .08 * j), {}, None, LUZ if olho else LISO, .1, 1)
    goma(m, (.38, .0, -.72), (.2, .19, .2), 3); goma(m, (.18, .0, -.45), (.17, .2, .15), 4); goma(m, (-.4, .02, -.35), (.13, .17, .16), 6)
    for x, y, z, k in ((.66, -.05, -.62, 'erro'), (.62, .1, -.95, 'ciano'), (.2, .02, -.98, 'creme')): m.cubo((x, y, z), (.1, .1, .1), C[k], mat=LUZ if k != 'creme' else LISO)
    return m


def rosto_tela(m, y, e, x0=0.0, z0=0.0):
    """Olhos zangados e boca de serra, acesos no vidro."""
    k, c = C['vermelho'], C['claro']
    for s in (-1, 1):
        P = lambda *q: [Vector((x0 + s * a * e, y, z0 + b * e)) for a, b in q]
        m.chapa(P((.1, .08), (.44, .26), (.42, .02), (.16, -.03)), k, LUZ, -Y)
        m.chapa([p - Y * .006 for p in P((.2, .055), (.31, .11), (.3, .03), (.21, .015))], c, LUZ, -Y)
    d = [(-.36, -.2), (-.24, -.3), (-.12, -.2), (0, -.3), (.12, -.2), (.24, -.3), (.36, -.2)]
    for a, b in zip(d, d[1:]): risco(m, (x0 + a[0] * e, z0 + a[1] * e), (x0 + b[0] * e, z0 + b[1] * e), .055 * e, y, k)


def monitor():
    """TV de tubo que ficou ligada tempo demais."""
    m = nova()
    m.caixa((0, -.12, .03), (1.5, .46, 1.24), C['plastico'], {}, None, LISO, .3)
    m.caixa((0, -.31, .1), (1.22, .14, .92), C['plastico3'], {}, None, LISO, .4)
    tubo_tv(m, (0, -.34, .1), (.54, .12, .39))
    rosto_tela(m, -.475, 1.0, 0, .1)
    m.tubo([(Vector((0, y, z)), X, Z, a, b, k, {}) for y, z, a, b, k in ((.08, .03, .7, .56, C['plastico2']), (.3, .02, .62, .5, C['plastico2']), (.34, .0, .46, .36, C['plastico3']), (.66, -.02, .38, .3, C['plastico3']))], 20, quadrado=.5, contorno=LISO)
    for i, k in enumerate(('laranja', 'amarelo', 'turquesa')): cil(m, (.28 + i * .15, -.33, -.47), (.28 + i * .15, -.4, -.47), .05, C[k], seg=10)
    for i in range(4): m.cubo((-.5 + i * .09, -.355, -.47), (.045, .02, .1), C['escuro'])
    m.caixa((0, .05, .68), (.42, .3, .12), C['plastico3'], {}, None, LISO)
    antena(m, [(-.08, .05, .72), (-.26, .06, .95), (-.5, .08, 1.12)], .024); antena(m, [(.08, .05, .72), (.2, .06, 1.0), (.42, .08, 1.24)], .024)
    # Vidro trincado
    for a, b in (((.5, .42), (.3, .3)), ((.3, .3), (.36, .16)), ((.3, .3), (.14, .34))): risco(m, a, b, .018, -.466, C['ciano'])
    goma(m, (-.6, -.12, .56), (.32, .32, .22), 5); goma(m, (-.72, -.22, .3), (.14, .2, .26), 7); pingo(m, (-.66, -.4, .3), .6, .08); pingo(m, (-.42, -.4, .52), .28, .06)
    goma(m, (0, .05, -.62), (.52, .3, .16), 8)
    for x, y, a in ((-.42, -.05, -.3), (-.14, .1, -.12), (.16, -.08, .1), (.44, .08, .34)): tentaculo(m, [(x, y, -.6), (x + a * .5, y - .04, -.95), (x + a * 1.2, y + .1, -1.2), (x + a * .6, y - .05, -1.48)], .13)
    return m


# ---------- Boss: o fliperama inteiro se levantou ----------

def boss_tronco():
    m = nova()
    m.caixa((0, .05, .4), (3.5, 1.6, 2.2), C['plastico'], {}, None, LISO, .16)
    m.caixa((0, -.76, .42), (3.0, .22, 1.86), C['turquesa'], {}, None, LISO, .3)
    for s in (-1, 1):
        # Alto-falantes
        disco(m, (s * 1.08, -.84, .92), [(0, .4), (.1, .42), (.14, .38), (.14, .33), (.03, .3), (.0, .16)], -Y, C['grafite'], tampa=(False, True)); m.bola((s * 1.08, -.86, .92), (.15, .1, .15), C['laranja'], {}, 14, 8, LISO)
        disco(m, (s * 1.08, -.84, .92), [(.035, .31, C['escuro']), (.02, .24, C['ferro']), (.005, .16, C['escuro'])], -Y, C['escuro'], tampa=(False, False))
        m.caixa((s * 1.62, .02, 1.46), (1.0, 1.5, .5), C['laranja'], {}, gira(Y, s * .16), LISO, .3); m.caixa((s * 1.62, -.72, 1.42), (.62, .1, .2), C['amarelo'], {}, gira(Y, s * .16), LISO, .4)
        m.cubo((s * 1.42, -.885, .1), (.09, .06, 1.2), C['erro'], mat=LUZ)
        for i in range(4): m.cubo((s * 1.13, -.885, -.02 - i * .13), (.34, .04, .055), C['escuro'])
        m.caminho([(s * 1.2, .7, 1.2), (s * 1.9, 1.0, .7), (s * 1.75, .8, -.5), (s * .9, .5, -1.2)], [.13] * 4, C['escuro'], {}, 9, LISO); m.caminho([(s * .9, .75, 1.3), (s * 1.55, 1.05, .2), (s * 1.1, .7, -1.1)], [.09] * 3, C['bordo'], {}, 8, LISO)
    # Encaixe do núcleo
    disco(m, (0, -.8, .1), [(0, .84), (.12, .86), (.22, .8), (.22, .7), (.06, .64), (0, .3)], -Y, C['ferro'], seg=28); disco(m, (0, -.8, .1), [(.205, .74), (.235, .75), (.235, .71), (.205, .7)], -Y, C['laranja'], seg=28, tampa=(False, False))
    for i in range(6):
        a = i * math.pi / 3 + .5; m.bola((math.cos(a) * .8, -.99, .1 + math.sin(a) * .8), (.055, .04, .055), C['creme'], {}, 8, 6, LISO)
    # Painel de controle
    e = gira(X, .5)
    m.caixa((0, -.78, -.98), (2.7, .95, .26), C['escuro'], {}, e, LISO, .4); m.caixa((0, -.8, -.93), (2.5, .8, .24), C['plastico2'], {}, e, LISO, .4)
    topo = lambda x, y: Vector((x, -.8, -.93)) + e[1] * y + e[2] * .12
    m.caminho([topo(-.8, 0), topo(-.8, 0) + e[2] * .22, topo(-.74, 0) + e[2] * .42], [.045] * 3, C['ferro'], {}, 8, LISO); m.bola(topo(-.74, 0) + e[2] * .5, (.15,) * 3, C['vermelho'], {}, 14, 9, LISO)
    for i, k in enumerate(('amarelo', 'ciano', 'laranja', 'verde', 'erro', 'creme')): disco(m, topo(.05 + (i % 3) * .34, .15 - (i // 3) * .3 + (i % 3) * .04), [(0, .13), (.05, .13), (.075, .09)], e[2], C[k], seg=14)
    m.caixa((0, .1, -1.35), (2.3, 1.2, 1.0), C['plastico3'], {}, None, LISO, .2)
    for s in (-1, 1): m.caixa((s * .42, -.52, -1.5), (.6, .1, .5), C['grafite'], {}, None, LISO); m.cubo((s * .42, -.585, -1.42), (.09, .04, .2), C['vermelho'], mat=LUZ)
    # A gosma segura tudo junto
    goma(m, (1.35, -.2, 1.75), (.75, .7, .34), 9); goma(m, (1.72, -.5, 1.3), (.36, .42, .5), 10); pingo(m, (1.5, -.9, 1.45), 1.2, .15); pingo(m, (1.05, -.82, 1.62), .5, .12); pingo(m, (1.8, -.7, 1.0), 1.5, .13)
    goma(m, (-1.55, -.3, -.55), (.4, .65, .5), 11); pingo(m, (-1.5, -.8, -.6), .9, .13); goma(m, (-1.2, .1, 1.72), (.5, .5, .2), 12)
    goma(m, (0, .05, -1.95), (1.35, .95, .6), 13, .22, 20, 12)
    for x in (-.9, -.35, .3, .85): pingo(m, (x, -.75, -1.75), .8 + abs(x) * .3, .15)
    return m


def boss_nucleo():
    m = nova()
    m.bola((0, 0, 0), (.6, .34, .6), C['vermelho'], {}, 8, 5, LUZ); m.bola((0, -.16, 0), (.3, .24, .3), C['claro'], {}, 8, 5, LUZ)
    return m


def boss_cabeca():
    m = nova()
    cil(m, (0, .1, -.75), (0, .1, -.3), (.42, .36), C['grafite'], seg=16)
    for i in range(3): disco(m, (0, .1, -.7 + i * .13), [(0, .43), (.05, .43)], Z, C['escuro'], tampa=(True, True))
    m.caixa((0, -.1, .2), (2.1, .8, 1.5), C['plastico'], {}, None, LISO, .28)
    m.caixa((0, -.47, .22), (1.76, .16, 1.14), C['escuro'], {}, None, LISO, .4)
    tubo_tv(m, (0, -.5, .22), (.8, .17, .5)); rosto_tela(m, -.69, 1.45, 0, .3)
    m.tubo([(Vector((0, y, z)), X, Z, a, b, k, {}) for y, z, a, b, k in ((.25, .2, .98, .7, C['plastico2']), (.55, .18, .86, .6, C['plastico2']), (.6, .16, .62, .42, C['plastico3']), (1.0, .12, .5, .34, C['plastico3']))], 20, quadrado=.5, contorno=LISO)
    for s in (-1, 1):
        m.caixa((s * .52, -.64, .84), (1.16, .34, .26), C['laranja'], {}, gira(Y, -s * .3), LISO, .35)
        disco(m, (s * 1.05, 0, .1), [(0, .3), (.14, .3), (.18, .24)], X * s, C['turquesa'], seg=18); disco(m, (s * 1.23, 0, .1), [(0, .12), (.06, .11)], X * s, C['amarelo'], seg=12)
        # Antenas grossas, abertas feito chifre
        ps = [(s * .6, .1, .9), (s * .85, .12, 1.3), (s * 1.3, .1, 1.55), (s * 1.6, .0, 2.0)]
        m.caminho(ps, [.13, .1, .075, .04], C['ferro'], {}, 9, LISO); m.bola(ps[-1], (.13,) * 3, C['vermelho'], {}, 12, 8, LUZ); disco(m, ps[0], [(-.08, .2), (.06, .19), (.1, .13)], (s * .4, 0, 1), C['escuro'], seg=12)
    for a, b in (((-.76, .6), (-.5, .48)), ((-.5, .48), (-.56, .3)), ((-.5, .48), (-.3, .56)), ((-.56, .3), (-.7, .22))): risco(m, a, b, .028, -.665, C['ciano'])
    goma(m, (-.55, .05, .95), (.62, .55, .26), 14); goma(m, (-.98, -.25, .6), (.24, .36, .42), 15); pingo(m, (-1.0, -.5, .5), .9, .12); pingo(m, (-.62, -.62, .85), .42, .09); goma(m, (.5, .3, .95), (.4, .36, .18), 16)
    for x, a in ((-.7, -.35), (-.4, .1), (-.1, .3)): tentaculo(m, [(x, .1, 1.0), (x + a * .3, .15, 1.4), (x + a, .05, 1.7), (x + a * .7, .0, 2.0)], .13)
    return m


def boss_queixo():
    """Um teclado inteiro no lugar da mandíbula. Abre em volta do eixo de trás."""
    m = nova()
    m.caixa((0, -.42, -.14), (1.72, .95, .24), C['plastico2'], {}, None, LISO, .4); m.caixa((0, -.42, -.05), (1.56, .8, .12), C['bordo'], {}, None, LISO)
    for i in range(8):
        x = -.68 + i * .194; h = .3 if i % 3 else .2
        m.caixa((x, -.78, .02 + h / 2 - .05), (.17, .17, h), C['creme'] if i != 2 else C['laranja'], {}, None, LISO, .35)
    for j in range(2):
        for i in range(7): m.caixa((-.6 + i * .2, -.56 + j * .2, .04), (.16, .15, .12), C['plastico'], {}, None, LISO, .35)
    for s in (-1, 1): disco(m, (s * .84, 0, -.04), [(0, .16), (.1, .16), (.13, .1)], X * s, C['ferro'], seg=12)
    pingo(m, (.5, -.8, -.2), .55, .1); pingo(m, (-.2, -.75, -.22), .35, .08)
    return m


def boss_braco(l):
    """Ombro até o cotovelo, pendurado em cabos."""
    def fn():
        m = nova()
        m.bola((l * .1, 0, 0), (.62, .62, .62), C['ferro'], {}, 18, 12, LISO); disco(m, (l * .55, 0, 0), [(0, .4), (.16, .4), (.22, .3)], X * l, C['laranja'], seg=18); disco(m, (l * .77, 0, 0), [(0, .16), (.05, .14)], X * l, C['creme'], seg=12)
        cil(m, (l * .3, .05, -.4), (l * .5, 0, -1.4), .24, C['grafite'], seg=14); cil(m, (l * .32, .05, -.55), (l * .42, .02, -1.0), .31, C['plastico2'], seg=16)
        for x, y, k in ((-.18, -.3, 'escuro'), (.32, -.28, 'bordo'), (.1, .36, 'escuro'), (.45, .2, 'turquesa2')): m.caminho([(l * (.1 + x * .6), y * .8, -.3), (l * (.35 + x * 1.5), y * 1.35, -.8), (l * (.5 + x * .7), y, -1.5)], [.085] * 3, C[k], {}, 8, LISO)
        m.bola((l * .5, 0, -1.5), (.4, .4, .4), C['ferro'], {}, 16, 10, LISO)
        if l > 0: goma(m, (.25, -.1, .35), (.55, .55, .4), 17); pingo(m, (.6, -.42, .2), .9, .12)
        return m
    return fn


def boss_punho(l):
    """Cotovelo até os dedos: um cartucho gigante com um punho na ponta."""
    def fn():
        m = nova()
        m.caixa((0, 0, -.75), (1.2, 1.15, 1.35), C['turquesa'], {}, None, LISO, .2); m.caixa((0, -.56, -.7), (.86, .14, .84), C['creme'], {}, None, LISO, .4)
        m.caixa((0, -.61, -.56), (.7, .1, .4), C['laranja'], {}, None, LISO, .3); risco(m, (-.24, -1.0), (.24, -1.0), .07, -.64, C['turquesa2'], LISO); risco(m, (-.24, -.9), (.1, -.9), .07, -.64, C['turquesa2'], LISO)
        for z in (-.16, -1.34): m.caixa((0, 0, z), (1.32, 1.27, .16), C['plastico2'], {}, None, LISO, .4)
        for s in (-1, 1): m.cubo((s * .615, 0, -.75), (.04, .14, .9), C['vermelho'], mat=LUZ)
        m.caixa((0, .02, -1.95), (1.4, 1.2, 1.0), C['grafite'], {}, None, LISO, .3)
        for i in range(4): m.caixa((-.5 + i * .333, -.62, -1.78), (.3, .4, .46), C['plastico'], {}, None, LISO, .35); m.caixa((-.5 + i * .333, -.52, -2.25), (.29, .56, .4), C['plastico2'], {}, None, LISO, .35)
        m.caixa((-l * .74, -.4, -1.95), (.32, .62, .4), C['laranja'], {}, gira(Z, l * .3), LISO, .35)
        goma(m, (l * .5, .2, -1.45), (.42, .55, .3), 18 + l); pingo(m, (l * .66, -.2, -1.5), .8, .12); pingo(m, (-l * .3, .4, -2.3), .6, .12)
        return m
    return fn


# ---------- Moto voadora ----------

def moto():
    m = nova()
    # Carenagem em gota: anéis (y, z, meia largura, meia altura, cor)
    for aneis in (((-.82, .12, .1, .08, 'plastico'), (-.6, .1, .2, .15, 'plastico'), (-.1, .04, .25, .19, 'plastico'), (.3, .06, .27, .22, 'plastico'), (.4, .08, .28, .25, 'laranja'), (.7, .1, .25, .24, 'laranja'), (.95, .06, .17, .17, 'laranja'), (1.08, .02, .06, .07, 'laranja2')),):
        an = []
        for i, (y, z, a, b, k) in enumerate(aneis):
            if i and k != aneis[i - 1][4]: an.append((Vector((0, y - .005, z)), X, Z, a, b, C[aneis[i - 1][4]], {}))
            an.append((Vector((0, y, z)), X, Z, a, b, C[k], {}))
        m.tubo(an, 18, quadrado=.8, contorno=LISO)
    m.caixa((0, -.28, .235), (.33, .78, .13), C['escuro'], {}, None, LISO, .45); m.caixa((0, -.62, .3), (.3, .16, .14), C['escuro'], {}, gira(X, .3), LISO, .45)
    for s in (-1, 1):
        # Guidão e retrovisor
        m.caminho([(0, .62, .42), (s * .2, .58, .56), (s * .43, .5, .62)], [.032, .03, .03], C['ferro'], {}, 7, LISO); cil(m, (s * .3, .54, .595), (s * .46, .49, .625), .046, C['escuro'], seg=9)
        # Turbinas
        disco(m, (s * .76, -.98, -.05), [(0, .16), (.02, .22), (.16, .25), (.18, .27), (.3, .28), (.62, .27), (.86, .2), (.9, .14)], Y, C['plastico'], seg=20); disco(m, (s * .76, -.98, -.05), [(.17, .278), (.27, .288)], Y, C['laranja'], seg=20, tampa=(False, False))
        disco(m, (s * .76, -.98, -.05), [(.0, .19, C['escuro']), (-.03, .2, C['grafite']), (-.03, .16, C['escuro']), (.05, .02, C['escuro'])], Y, C['escuro'], seg=20, tampa=(False, False))
        disco(m, (s * .76, -.98, -.05), [(.88, .16, C['ferro']), (.93, .15, C['escuro']), (.93, .02, C['escuro'])], Y, C['escuro'], seg=16)
        m.caixa((s * .46, -.38, -.03), (.5, .36, .09), C['grafite'], {}, gira(Y, s * .08), LISO, .4); m.chapa([(s * .7, -.8, .2), (s * .78, -.8, .2), (s * .84, -1.02, .5), (s * .74, -1.02, .5)], C['laranja'], LISO, Vector((0, -1, .4))); m.chapa([(s * .7, -.8, .2), (s * .84, -.5, .2), (s * .84, -1.02, .5)], C['laranja'], LISO, X * s); m.chapa([(s * .7, -.8, .2), (s * .7, -.5, .2), (s * .74, -1.02, .5)], C['laranja2'], LISO, -X * s)
        # Apoio da frente e pedal
        m.caminho([(s * .15, .62, -.02), (s * .38, .64, -.08), (s * .5, .62, -.1)], [.05, .045, .05], C['grafite'], {}, 8, LISO); disco(m, (s * .52, .62, -.16), [(0, .15), (.05, .18), (.12, .17), (.15, .1)], Z, C['plastico'], seg=16); disco(m, (s * .52, .62, -.165), [(0, .15), (.012, .15)], Z, C['ciano'], LUZ, 16, (True, False))
        cil(m, (s * .2, .05, -.14), (s * .42, .05, -.16), .035, C['ferro'], seg=8)
    # Para-brisa, farol e lanterna
    m.chapa([(-.2, .68, .3), (.2, .68, .3), (.15, .5, .6), (-.15, .5, .6)], C['tela'], VIDRO, Vector((0, 1, .6))); m.chapa([(-.2, .675, .3), (.2, .675, .3), (.15, .495, .6), (-.15, .495, .6)], C['tela'], VIDRO, Vector((0, -1, -.4)))
    m.bola((0, 1.0, .06), (.12, .1, .07), C['luz'], {}, 12, 8, LUZ); m.cubo((0, -.84, .13), (.24, .05, .06), C['vermelho'], mat=LUZ)
    # Caixa da bateria: a barra de carga acende em cima dela (src/render/voo.ts)
    m.caixa((0, -.84, .29), (.32, .46, .1), C['grafite'], {}, gira(X, .35), LISO, .35)
    return m


# ---------- Jetpack ----------

def jetpack():
    """Dois cartuchos de gás e um console no meio. Olha para -Y, como quem veste; as costas ficam em +Y."""
    m = nova()
    m.caixa((0, .03, .02), (.2, .16, .44), C['grafite'], {}, None, LISO, .35)
    m.caixa((0, .125, .06), (.17, .06, .27), C['plastico'], {}, None, LISO, .3); m.cubo((0, .158, .11), (.11, .012, .08), C['ciano'], mat=LUZ)
    for i in range(2): m.cubo((-.03 + i * .06, .158, 0), (.032, .012, .032), C['vermelho' if i else 'luz'], mat=LUZ)
    for z in (-.1, .16): m.caixa((0, .04, z), (.5, .07, .05), C['escuro'], {}, None, LISO, .4)
    for s in (-1, 1):
        c = (s * .2, .06, 0)
        disco(m, c, [(-.3, .07), (-.27, .11), (-.22, .125), (.22, .125), (.24, .12)], Z, C['laranja'], seg=20)
        disco(m, c, [(-.02, .129), (.09, .129)], Z, C['luz'], seg=20, tampa=(False, False))
        m.bola((c[0], c[1], .24), (.12, .12, .11), C['plastico'], {}, 18, 9, LISO); cil(m, (c[0], c[1], .34), (c[0], c[1], .39), .025, C['ferro'], seg=9)
        disco(m, c, [(-.44, .1), (-.38, .085), (-.3, .05)], Z, C['ferro'], seg=18); disco(m, c, [(-.441, .088), (-.4, .02)], Z, C['escuro'], seg=16, tampa=(True, False))
        # Alças
        m.caminho([(s * .1, -.02, .2), (s * .13, -.14, .24), (s * .14, -.26, .12), (s * .13, -.24, -.08), (s * .1, -.04, -.16)], [.022] * 5, C['escuro'], {}, 7, LISO)
    return m


# ---------- Obstáculos do céu (uma casa: 2,0 x 1,3; vermelho = não passa) ----------

def ceu_ponte():
    """Passarela de ferro, de prédio a prédio."""
    m = nova(); W = 19.0; f = -1.25
    m.cubo((0, 0, -.5), (W, 2.5, .3), C['turquesa'], topo=C['asfalto']); m.cubo((0, 0, .62), (W, 2.6, .12), C['turquesa'], topo=C['turquesa2']); m.cubo((0, .2, .05), (W, 1.7, 1.0), C['grafite'])
    for i in range(20):
        x = -9.5 + i
        if i: m.cubo((x, f + .08, .04), (.09, .12, 1.05), C['turquesa'])
        a, b = ((x, -.42), (x + 1, .54)) if i % 2 else ((x, .54), (x + 1, -.42))
        if i < 19: risco(m, a, b, .09, f + .06, C['turquesa2'], LISO)
    for z in (-.62, .64): m.cubo((0, f - .02, z), (6.9, .1, .1), C['vermelho'], mat=LUZ)
    for x in (-2.3, 0, 2.3): m.cubo((x, f - .01, .02), (1.35, .06, .92), C['escuro']); xis(m, x, .02, .33, .13, f - .055)
    goma(m, (-5.4, -.6, -.55), (1.0, .8, .3), 21); pingo(m, (-5.8, -1.0, -.6), 1.8, .16); pingo(m, (-5.0, -1.1, -.6), 1.1, .13); goma(m, (6.2, -.4, .6), (1.2, 1.0, .25), 22); pingo(m, (6.0, -1.25, .5), 1.6, .15)
    return m


def ceu_onibus():
    """Um ônibus que a corrupção soltou no ar."""
    m = nova(); L = 7.0; f = -L / 2
    m.caixa((0, 0, -.18), (2.0, L, .98), C['plastico'], {}, None, LISO, .12); m.caixa((0, .05, .42), (1.94, L - .14, .56), C['tela'], {}, None, VIDRO, .2); m.caixa((0, .05, .68), (1.9, L - .1, .12), C['creme'], {}, None, LISO, .4)
    for s in (-1, 1):
        m.cubo((s * 1.0, 0, -.2), (.04, L - .5, .3), C['laranja'])
        for i in range(7): m.cubo((s * .975, -3.0 + i, .4), (.05, .1, .5), C['plastico'])
        for y in (-2.2, 2.2): cil(m, (s * .68, y, -.6), (s * 1.0, y, -.6), .36, C['escuro'], seg=16); cil(m, (s * 1.0, y, -.6), (s * 1.03, y, -.6), .2, C['ferro'], seg=12)
        m.cubo((s * .72, f - .03, -.42), (.34, .08, .18), C['vermelho'], mat=LUZ)
    m.cubo((0, f - .005, -.45), (1.0, .08, .2), C['grafite']); m.cubo((0, .6, .8), (1.1, 1.3, .16), C['plastico2'])
    m.cubo((0, f - .02, .36), (1.7, .06, .5), C['escuro']); xis(m, 0, .36, .2, .1, f - .06)
    moldura(m, 0, .02, 1.98, 1.32, f - .04, .1)
    goma(m, (.4, 1.4, -.75), (.6, 1.3, .25), 23); pingo(m, (.3, .6, -.8), 1.0, .14); pingo(m, (.6, 2.0, -.85), 1.4, .15); goma(m, (-.75, 2.4, .6), (.4, .8, .3), 24)
    return m


def ceu_torre():
    """Um andar da torre de sinal. Empilha."""
    m = nova(); h = 2.32
    for s in (-1, 1):
        for t in (-1, 1): m.cubo((s * .86, t * 1.04, 0), (.18, .18, h), C['laranja'])
        m.cubo((s * .86, 0, h / 2 - .08), (.12, 2.2, .12), C['creme']); m.cubo((s * .95, -1.15, 0), (.1, .1, h), C['vermelho'], mat=LUZ)
        for q in (-1, 1):
            a, b = Vector((s * .87, -1.0, -q * 1.0)), Vector((s * .87, 1.0, q * 1.0)); d = (b - a).normalized(); n = Vector((0, -d.z, d.y)) * .05; m.chapa([a - n, b - n, b + n, a + n], C['creme'], LISO, X * s)
    m.cubo((0, 0, 0), (1.5, 1.9, h), C['grafite']); m.cubo((0, -1.0, h / 2 - .08), (1.7, .14, .14), C['creme'])
    m.cubo((0, -1.0, 0), (1.42, .1, 1.5), C['escuro']); xis(m, 0, 0, .52, .17, -1.07)
    disco(m, (.72, -.9, .84), [(0, .1), (.1, .3), (.13, .3), (.05, .06)], (.6, -.8, .1), C['plastico'], seg=16)
    return m


def ceu_base():
    """O pé da torre, esticado até a rua."""
    m = nova(False)
    for s in (-1, 1):
        for t in (-1, 1): m.cubo((s * .86, t * 1.04, 0), (.2, .2, 1), C['laranja'])
    m.cubo((0, 0, 0), (1.3, 1.6, 1), C['grafite'])
    return m


def ceu_outdoor():
    m = nova(); f = -.2
    m.cubo((0, .02, 0), (2.16, .3, 2.06), C['plastico2']); m.cubo((0, f + .03, 0), (1.96, .06, 1.86), C['escuro']); xis(m, 0, 0, .5, .2, f - .012); moldura(m, 0, 0, 2.12, 2.02, f - .01, .1)
    for i in range(3): m.cubo((0, f - .003, -.72 + i * .72), (1.9, .01, .02), C['bordo'])
    for x in (-.6, .6):
        m.cubo((x, .3, 0), (.14, .3, 2.1), C['ferro']); m.caminho([(x, 0, 1.02), (x, -.2, 1.22), (x, -.5, 1.2)], [.03] * 3, C['ferro'], {}, 6, LISO); m.cubo((x, -.52, 1.15), (.34, .14, .09), C['luz'], mat=LUZ)
    goma(m, (.8, 0, 1.0), (.42, .3, .2), 25); pingo(m, (.9, -.24, .95), .8, .1); pingo(m, (.62, -.24, 1.0), .4, .08)
    return m


# ---------- Itens da pista (giram no ar; cerca de 0,6 de altura, olham para -Y) ----------

def item_ima():
    """Ferradura laranja de pontas claras, com um raio em cada ponta."""
    m = nova(); n = 14; r = .2
    arco = [Vector((math.cos(math.pi * i / n) * r, 0, -.06 - math.sin(math.pi * i / n) * r)) for i in range(n + 1)]
    m.caminho([Vector((r, 0, .1))] + arco + [Vector((-r, 0, .1))], [.085] * (n + 3), C['laranja'], {}, 14, LISO)
    for s in (-1, 1):
        cil(m, (s * r, 0, .08), (s * r, 0, .125), .092, C['escuro'], seg=16); cil(m, (s * r, 0, .125), (s * r, 0, .27), .088, C['creme'], seg=16)
        x = s * r
        for q in (-1, 1): risco(m, (x + q * .05, .33), (x + q * .09, .41), .025, -.02 * q, C['ciano'])
    return m


def item_municao():
    """Caixa de munição aberta, com as balas de ponta para cima."""
    m = nova()
    m.caixa((0, 0, -.13), (.56, .3, .28), C['turquesa'], {}, None, LISO, .25); m.caixa((0, 0, .0), (.6, .34, .05), C['escuro'], {}, None, LISO, .4)
    m.cubo((0, -.155, -.13), (.34, .02, .15), C['creme'])
    for k in (-1, 1): disco(m, (k * .07, -.166, -.13), [(0, .066), (.012, .066)], -Y, C['laranja'], seg=18); disco(m, (k * .07, -.18, -.13), [(0, .034), (.006, .034)], -Y, C['creme'], seg=14)
    for s in (-1, 1): m.caixa((s * .3, 0, -.08), (.04, .12, .06), C['ferro'], {}, None, LISO, .4)
    for i in range(4):
        x = -.195 + i * .13; h = .05 * (i % 2)
        cil(m, (x, 0, .0), (x, 0, .16 + h), .052, C['amarelo'], seg=14); disco(m, (x, 0, .16 + h), [(0, .05), (.06, .045), (.11, .028), (.135, .004)], Z, C['laranja2'], seg=14)
    return m


def item_lenta():
    """Cronômetro de bolso."""
    m = nova()
    disco(m, (0, .08, 0), [(0, .2), (.02, .25), (.06, .27), (.12, .27), (.155, .245)], -Y, C['turquesa'], seg=28, tampa=(True, True))
    disco(m, (0, -.07, 0), [(0, .215), (.012, .21)], -Y, C['creme'], seg=28)
    for i in range(12):
        a = math.radians(i * 30); g = .03 if i % 3 == 0 else .014; risco(m, (math.sin(a) * .155, math.cos(a) * .155), (math.sin(a) * .19, math.cos(a) * .19), g, -.088, C['escuro'], LISO)
    risco(m, (0, -.02), (0, .14), .034, -.092, C['escuro'], LISO); risco(m, (-.01, 0), (.1, -.06), .034, -.094, C['laranja']); disco(m, (0, -.08, 0), [(0, .03), (.02, .026)], -Y, C['laranja'], seg=12)
    cil(m, (0, 0, .26), (0, 0, .33), .035, C['ferro'], seg=12); disco(m, (0, 0, .32), [(0, .06), (.05, .06), (.065, .045)], Z, C['laranja'], seg=16)
    cil(m, (.18, 0, .2), (.23, 0, .255), .028, C['ferro'], seg=10)
    return m


def item_pulso():
    """Botão de fliperama: aperte e tudo vai pelos ares."""
    m = nova()
    m.caixa((0, 0, -.17), (.52, .52, .16), C['grafite'], {}, None, LISO, .35); m.caixa((0, 0, -.085), (.44, .44, .03), C['amarelo'], {}, None, LISO, .4)
    for s in (-1, 1):
        for t in (-1, 1): disco(m, (s * .18, t * .18, -.07), [(0, .025), (.014, .02)], Z, C['ferro'], seg=10)
    disco(m, (0, 0, -.07), [(0, .19), (.05, .18), (.06, .15)], Z, C['escuro'], seg=26)
    calota(m, (0, 0, -.01), (.155, .155, .17), 0, 92, C['vermelho'], 7, 26, LUZ)
    for k in range(4):
        a = math.radians(45 + 90 * k); m.cubo((math.cos(a) * .262 * 1.0, math.sin(a) * .262, -.17), (.05, .05, .1), C['laranja'])
    return m


def item_coracao():
    """Coração em blocos, como o do placar."""
    m = nova(); g = .062
    linhas = ['.##...##.', '####.####', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....']
    for j, l in enumerate(linhas):
        x = 0
        while x < len(l):
            if l[x] != '#': x += 1; continue
            x1 = x
            while x1 < len(l) and l[x1] == '#': x1 += 1
            m.cubo((((x + x1) / 2 - 4.5) * g, 0, (3.5 - j) * g), ((x1 - x) * g, .2, g), C['vermelho'], mat=LUZ); x = x1
    for x, z, w in ((-3, 2, 2), (-3.5, 1, 1)): m.cubo((x * g, -.104, z * g + .031), (w * g, .012, g), C['claro'], mat=LUZ)
    return m


# ---------- Golpes ----------

def golpe_baixo():
    """Teclado atravessado na rua, de tecla amarela: pule."""
    m = nova(False); a = 1.05; e = gira(X, a); o = Vector((0, .02, .46))
    m.caixa(o, (2.3, .92, .2), C['escuro'], {}, e, LISO, .3)
    topo = lambda x, y: o + X * x + e[1] * y + e[2] * .12
    for j in range(3):
        n = 9 - (j == 0) * 4
        for i in range(n):
            larg = 2.12 / n; k = 'pular' if (i + j) % 2 == 0 else 'creme'
            if j == 0 and i == 2: k = 'pular'
            m.caixa(topo(-1.06 + larg * (i + .5), -.27 + j * .25), (larg * .86, .2, .12), C[k], {}, e, LUZ if k == 'pular' else LISO, .3, 1)
    m.cubo((0, .16, .9), (2.32, .24, .09), C['pular'], mat=LUZ)
    for x, r in ((-.95, .3), (.2, .24), (1.0, .32)): goma(m, (x, .05, .06), (r, .4, .16), int(x * 9) + 30)
    return m


def golpe_alto():
    """Letreiro de fliperama pendurado, de seta ciano: deslize."""
    m = nova()
    m.caixa((0, 0, 2.05), (2.3, .5, 1.72), C['plastico2'], {}, None, LISO, .16); m.cubo((0, -.24, 2.08), (2.08, .08, 1.46), C['escuro']); m.cubo((0, 0, 1.19), (2.32, .56, .12), C['ciano'], mat=LUZ)
    for x in (-.68, 0, .68):
        for z in (1.72, 2.26):
            for s in (-1, 1): risco(m, (x, z), (x + s * .24, z + .22), .1, -.287, C['ciano'])
    for s in (-1, 1): m.caminho([(s * .8, .05, 2.85), (s * .82, .05, 3.6), (s * .8, .05, 4.6)], [.06] * 3, C['escuro'], {}, 7, LISO)
    goma(m, (-.6, 0, 2.95), (.55, .36, .2), 41); goma(m, (.8, 0, 2.92), (.4, .34, .18), 42); pingo(m, (-.95, -.3, 2.9), .7, .1); pingo(m, (.98, -.3, 2.9), .5, .09)
    return m


def sucata():
    """O que o boss derruba na faixa marcada."""
    m = nova(); random.seed(3)
    m.caixa((0, 0, 0), (2.0, 2.3, 1.5), C['grafite'], {}, None, LISO, .14); m.caixa((-.35, -.4, .62), (1.2, 1.3, .7), C['plastico'], {}, gira(Y, .22), LISO, .2); m.caixa((.5, .5, .6), (1.0, 1.1, .8), C['turquesa'], {}, gira(Y, -.3), LISO, .2)
    m.caixa((0, -1.12, -.05), (1.6, .14, 1.0), C['escuro'], {}, None, LISO); xis(m, 0, -.05, .36, .15, -1.2); moldura(m, 0, -.02, 1.92, 1.42, -1.14, .11)
    for s in (-1, 1): m.cubo((s * .98, 0, -.72), (.1, 2.3, .1), C['vermelho'], mat=LUZ)
    for i in range(4): m.caminho([(random.uniform(-.8, .8), random.uniform(-.8, .8), .8), (random.uniform(-.9, .9), random.uniform(-.8, .8), 1.3), (random.uniform(-1, 1), random.uniform(-1, 1), 1.5 + random.random() * .3)], [.05] * 3, C[random.choice(('escuro', 'bordo', 'laranja'))], {}, 6, LISO)
    goma(m, (.4, 0, 1.0), (.7, .8, .3), 43); goma(m, (0, .1, -.8), (.9, 1.0, .25), 44); pingo(m, (.85, -1.0, .9), .9, .13)
    return m


PECAS = {'drone': drone, 'helice': helice, 'cursor': cursor, 'monitor': monitor, 'boss_tronco': boss_tronco, 'boss_nucleo': boss_nucleo, 'boss_cabeca': boss_cabeca, 'boss_queixo': boss_queixo,
         'boss_braco_e': boss_braco(-1), 'boss_braco_d': boss_braco(1), 'boss_punho_e': boss_punho(-1), 'boss_punho_d': boss_punho(1), 'moto': moto,
         'jetpack': jetpack, 'item_ima': item_ima, 'item_municao': item_municao, 'item_lenta': item_lenta, 'item_pulso': item_pulso, 'item_coracao': item_coracao,
         'ceu_ponte': ceu_ponte, 'ceu_onibus': ceu_onibus, 'ceu_torre': ceu_torre, 'ceu_base': ceu_base, 'ceu_outdoor': ceu_outdoor, 'golpe_baixo': golpe_baixo, 'golpe_alto': golpe_alto, 'sucata': sucata}
