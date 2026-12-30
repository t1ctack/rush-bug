"""Os dois personagens, modelados sobre o esqueleto do Mesh2Motion (CC0). Quem exporta é exportar.py."""
import math, random
from mathutils import Vector
from malha import Malha, casca, cor, misto, ruido, suave, vinco

X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
CABECA = Vector((0, -.035, 1.76))
# Cabeça maior que a real, crescida a partir da nuca.
PIVO, CRESCE = Vector((0, 0, 1.56)), 1.17
CABECAO = PIVO + (CABECA - PIVO) * CRESCE

# De que cada superfície é feita: o desenho do tecido nasce no jogo (src/render/pecas.ts).
PELE, MALHA, CAMUFLADO, BORRACHA, CABELO, SARJA, CANELADO = 1, 2, 3, 4, 5, 6, 7
OLHO, SOBRANCELHA, BOCA, SORRISO = 10, 11, 12, 13


def lado(n, s): return f'{n}_{"l" if s > 0 else "r"}'


def w_tronco(p):
    z = p.z
    if z < 1.0: return {'pelvis': 1}
    marcas = [(1.0, 'pelvis'), (1.09, 'spine_01'), (1.22, 'spine_02'), (1.37, 'spine_03'), (1.5, 'neck_01')]
    for (a, na), (b, nb) in zip(marcas, marcas[1:]):
        if z <= b:
            t = suave(a, b, z); return {na: 1 - t, nb: t}
    return {'neck_01': 1}


def w_braco(s):
    def f(p):
        x = abs(p.x)
        if x < .2: t = suave(.1, .2, x); return {'spine_03': (1 - t) * .5, lado('clavicle', s): .5, lado('upperarm', s): t}
        if x < .4: return {lado('upperarm', s): 1}
        if x < .54: t = suave(.4, .54, x); return {lado('upperarm', s): 1 - t, lado('lowerarm', s): t}
        if x < .7: return {lado('lowerarm', s): 1}
        t = suave(.7, .77, x); return {lado('lowerarm', s): 1 - t, lado('hand', s): t}
    return f


def w_perna(s):
    def f(p):
        z = p.z
        if z > .86: t = suave(.86, .99, z); return {'pelvis': t, lado('thigh', s): 1 - t}
        if z > .6: return {lado('thigh', s): 1}
        if z > .45: t = suave(.45, .6, z); return {lado('thigh', s): t, lado('calf', s): 1 - t}
        if z > .14: return {lado('calf', s): 1}
        t = suave(.05, .14, z); return {lado('calf', s): t, lado('foot', s): 1 - t}
    return f


def w_pe(s):
    def f(p):
        t = suave(-.1, -.17, p.y); t = suave(.1, .17, -p.y)
        return {lado('foot', s): 1 - t, lado('ball', s): t}
    return f


# ---------- Cabeça ----------

def forma_cabeca(menina):
    def f(p, n):
        x, y, z = p
        baixo = max(0, -n.z); cima = max(0, n.z)
        # queixo afinado, bochecha cheia, testa alta
        x *= 1 - .34 * baixo ** 1.7 * (1.12 if menina else .92)
        y = y * (1 - .16 * baixo ** 2) - .012 * baixo
        bochecha = math.exp(-((n.z + .28) ** 2) / .05) * max(0, -n.y) ** 1.2 * abs(n.x) ** .5
        x *= 1 + .07 * bochecha
        # rosto mais plano, nuca redonda
        if n.y < 0: y *= .93 - .05 * math.exp(-((n.z - .08) ** 2) / .06)
        else: y *= 1.07
        z *= 1 + .03 * cima
        # órbitas e nariz
        for s in (-1, 1): y += .014 * math.exp(-(((x - s * .075) / .045) ** 2) - (((z - .01) / .04) ** 2)) if n.y < 0 else 0
        if n.y < 0:
            y -= (.036 if menina else .04) * math.exp(-((x / .026) ** 2) - (((z + .043) / .026) ** 2))
            y -= .013 * math.exp(-((x / .017) ** 2) - (((z - .005) / .045) ** 2))
            y -= .012 * math.exp(-((x / .05) ** 2) - (((z + .1) / .022) ** 2))
        return Vector((x, y, z))
    return f


def elipse(cx, cz, rx, rz, giro=0, n=26, fn=None):
    r = []
    for i in range(n):
        a = 2 * math.pi * i / n
        x, z = math.cos(a) * rx, math.sin(a) * rz
        if fn: x, z = fn(a, x, z)
        c, s = math.cos(giro), math.sin(giro)
        r.append((cx + x * c - z * s, cz + x * s + z * c))
    return r


def traco(pontos, grossura):
    """Pincelada: lista de pontos com grossura em cada um."""
    cima, baixo = [], []
    for i, (x, z) in enumerate(pontos):
        a, b = pontos[max(0, i - 1)], pontos[min(len(pontos) - 1, i + 1)]
        dx, dz = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dz) or 1
        g = grossura[i] / 2
        cima.append((x - dz / l * g, z + dx / l * g)); baixo.append((x + dz / l * g, z - dx / l * g))
    return cima + baixo[::-1]


def curva(p0, p1, p2, n=9):
    return [((1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * p1[1] + t * t * p2[1]) for t in [i / (n - 1) for i in range(n)]]


def cabeca(m, pele, menina):
    W = {'head': 1}
    sombra = misto(pele, cor('#7a2f2a'), .28)
    luz = misto(pele, cor('#ffb27a'), .22)

    def tom(p):
        q = p - CABECA
        t = misto(pele, luz, suave(.02, .16, q.z) * .7)
        # rosado de bochecha e nariz
        r = max(math.exp(-(((abs(q.x) - .105) / .04) ** 2) - (((q.z + .055) / .032) ** 2)), .8 * math.exp(-((q.x / .03) ** 2) - (((q.z + .05) / .025) ** 2)))
        return misto(t, cor('#d2593f'), r * .34) if q.y < 0 else t
    m.feito = PELE
    rosto = Malha(); rosto.bola(CABECA, (.182, .19, .212), tom, W, 44, 30, forma=forma_cabeca(menina))
    alvo = rosto.arvore()
    m.bola(CABECA, (.182, .19, .212), tom, W, 44, 30, forma=forma_cabeca(menina))
    cz = CABECA.z
    for s in (-1, 1):
        # orelha
        m.bola((s * .178, .012, cz - .02), (.026, .042, .05), misto(pele, sombra, .15), W, 12, 8)
        m.bola((s * .192, .002, cz - .018), (.012, .024, .03), sombra, W, 8, 6, contorno=0)
        ex, ez = s * .076, cz + .004

        fecha = lambda x, ex=ex, ez=ez: ez - .014 + ((x - ex) / .05) ** 2 * .007
        m.feito, m.alvo = OLHO, lambda p, fecha=fecha: fecha(p[0])

        def amendoa(a, x, z, s=s):
            # canto de fora mais alto, pálpebra de cima reta: olhar decidido
            z = z * (.82 if z > 0 else .9) + (x * s) * .16
            return x, z
        m.desenho(elipse(ex, ez, .049, .046 if menina else .039, fn=amendoa), cor('#fffaf2'), W, alvo, -1, .0025)
        ix = ex - s * .006
        m.desenho(elipse(ix, ez - .002, .029, .034 if menina else .03), cor('#2a130d'), W, alvo, -1, .0038)
        m.desenho(elipse(ix, ez - .012, .02, .016), cor('#8a4520'), W, alvo, -1, .0046)
        m.desenho(elipse(ix, ez + .001, .0125, .0145), cor('#0b0504'), W, alvo, -1, .0052)
        m.desenho(elipse(ix + .012, ez + .014, .0085, .0095), cor('#ffffff'), W, alvo, -1, .006)
        m.desenho(elipse(ix - .011, ez - .016, .004, .0045), cor('#f6e3d4'), W, alvo, -1, .006)
        # pálpebra: ao piscar, desce inteira e vira o risco do olho fechado
        lz = .039 if menina else .031
        arco = curva((ex - s * .052, ez - .008), (ex - s * .008, ez + lz * 2.05), (ex + s * .059, ez + .014))
        g = [.004, .008, .012, .014, .015, .015, .014, .011, .004]
        def alto(x, arco=arco):
            o = sorted(arco)
            for (x0, z0), (x1, z1) in zip(o, o[1:]):
                if x <= x1: return z0 + (z1 - z0) * max(0, (x - x0) / max(1e-5, x1 - x0))
            return o[-1][1]
        m.alvo = lambda p, fecha=fecha, alto=alto: fecha(p[0]) + (p[2] - alto(p[0])) * .8
        m.desenho(traco(arco, g), cor('#140907'), W, alvo, -1, .0056)
        if menina:
            for k, (dx, dz) in enumerate(((.068, .032), (.062, .046))):
                m.desenho(traco([(ex + s * .048, ez + .016 + k * .006), (ex + s * (dx + .002), ez + dz)], [.009, .002]), cor('#140907'), W, alvo, -1, .0058)
        # sobrancelha
        m.feito, m.alvo = SOBRANCELHA, None
        alto_s = .072 if menina else .062
        b = curva((ex - s * .046, ez + alto_s - (.004 if menina else .012)), (ex + s * .01, ez + alto_s + .02), (ex + s * .062, ez + alto_s - .004))
        gb = [.012, .016, .017, .016, .015, .013, .011, .008, .003] if not menina else [.008, .011, .012, .012, .011, .01, .008, .006, .002]
        m.desenho(traco(b, gb), cor('#1a0d0a'), W, alvo, -1, .005)
        # narina
        m.feito = PELE
        m.desenho(elipse(s * .0135, cz - .059, .006, .0035, s * .5), misto(sombra, cor('#30100c'), .5), W, alvo, -1, .002)
    # boca: o sorriso é o lábio de cima; a boca aberta fica recolhida atrás dele até alguém falar
    bz = cz - .104
    sorriso = curva((-.04, bz + .001), (.006, bz - .02), (.05, bz + .014), 13)
    labio = lambda t: Vector((sorriso[min(12, int(t * 12))][0], sorriso[min(12, int(t * 12))][1])).lerp(Vector(sorriso[min(12, int(t * 12) + 1)]), t * 12 - int(t * 12))
    fundo = lambda t: .058 * math.sin(math.pi * t) ** .75
    m.feito = BOCA
    faixas = ((0, 1, cor('#33101a'), .0032), (.02, .27, cor('#fffaf2'), .0042), (.62, .98, cor('#cf5a5c'), .0042))
    for a, b, k, af in faixas:
        t0, t1 = (0, 1) if k == faixas[0][2] else (.14, .86) if b < .5 else (.25, .75)
        for i in range(12):
            q = []
            for ti, tj in ((i, a), (i + 1, a), (i + 1, b), (i, b)):
                t = t0 + (t1 - t0) * ti / 12; p = labio(t)
                m.alvo = lambda _, z=p.y: z
                q.append(m._cola(p.x, p.y - tj * fundo(t), k, W, alvo, -1, af, 0))
            m.f.append(tuple(q[::-1]))
    m.feito = SORRISO; m.alvo = lambda p: bz
    if menina:
        m.desenho(elipse(.002, bz - .008, .031, .011), cor('#a8473f'), W, alvo, -1, .002)
    m.desenho(traco(sorriso, [.003, .005, .006, .007, .008, .009, .009, .009, .009, .008, .007, .006, .004]), cor('#4a1512'), W, alvo, -1, .005)
    m.desenho(traco([(.049, bz + .007), (.056, bz + .02)], [.005, .003]), cor('#4a1512'), W, alvo, -1, .005)
    m.feito, m.alvo = PELE, None
    # pescoço
    m.tubo([((0, .03 - (z - 1.42) * .2, z), X, Y, r, r * .95, misto(sombra, pele, suave(1.6, 1.46, z) if z > 1.46 else 1), {'neck_01': 1} if z < 1.58 else W) for z, r in ((1.40, .085), (1.46, .066), (1.52, .058), (1.58, .057), (1.64, .06))], 14, False, False)
    return alvo


def cacho(m, p, d, comp, raio, fio, cor0, cor1, w, voltas=2.0, queda=0.0, passos=13, seg=5, fase=0.0, volume=0.0):
    """Um cacho de verdade: fio enrolado em mola, que pode cair com o peso."""
    d = Vector(d).normalized()
    u = d.orthogonal().normalized(); v = d.cross(u)
    centro, dire, pts, rs = Vector(p), d.copy(), [], []
    passo = comp / (passos - 1)
    for i in range(passos):
        t = i / (passos - 1)
        a = fase + t * voltas * 2 * math.pi
        abre = raio * (.35 + .65 * min(1, t * 3)) * (1 - .25 * t)
        pts.append(centro + u * math.cos(a) * abre + v * math.sin(a) * abre)
        rs.append(fio * (.75 + .5 * math.sin(math.pi * min(1, t * 1.05 + .08))) * (1 - .55 * t ** 3))
        dire = (dire + Vector((0, 0, -queda)) * passo * 10).normalized()
        centro = centro + dire * passo
        u = (u - dire * u.dot(dire)).normalized(); v = dire.cross(u)
    m.caminho(pts, rs, lambda t: misto(cor0, cor1, t), w, seg)


def casquete(m, k, w, regra, folga=.012):
    """Base do cabelo rente à cabeça, só onde a regra deixa."""
    base = Malha(); base.bola(CABECA, (.182 + folga, .19 + folga, .212 + folga), (0, 0, 0), w, 40, 28, forma=forma_cabeca(False))
    # a borda encosta na pele, para não marcar um degrau
    centro = CABECA
    for i, p in enumerate(base.v):
        q = p - centro
        if q.y > -.02:
            t = suave(-.09, .03, q.z)
            base.v[i] = centro + q * (1 - (1 - t) * (folga - .002) / max(.1, q.length))
    novo = {}
    for f in base.f:
        if all(regra(base.v[i] - CABECA) for i in f):
            m.f.append(tuple(novo.setdefault(i, None) if novo.get(i) is not None else novo.__setitem__(i, m.ponto(base.v[i], k(base.v[i]) if callable(k) else k, w, 0)) or novo[i] for i in f))


def pontos_na_cabeca(n, regra, folga=.0):
    r = []
    for i in range(n):
        z = 1 - 2 * (i + .5) / n
        a = i * 2.399963
        rr = math.sqrt(1 - z * z)
        d = Vector((rr * math.cos(a), rr * math.sin(a), z))
        p = Vector((d.x * (.182 + folga), d.y * (.195 + folga), d.z * (.212 + folga)))
        if regra(p): r.append((CABECA + p, d))
    return r


# ---------- Mãos e pés ----------

def mao(m, s, pele, aro):
    m.feito = PELE
    W = {lado('hand', s): 1}
    esc = 1.32
    base = Vector((s * .765, .068, 1.439))
    escuro = misto(pele, cor('#7a2f2a'), .22)
    m.tubo([(base + X * s * x * esc, Y, Z, ry * esc, rz * esc, k, W) for x, ry, rz, k in ((-.015, .026, .024, pele), (.012, .036, .024, pele), (.045, .044, .024, pele), (.078, .042, .021, pele), (.092, .034, .016, escuro))], 12, True, True)
    arm = aro.data.bones
    for nome, y, comp, r in (('index', -.032, .078, .0125), ('middle', -.011, .086, .013), ('ring', .011, .08, .0125), ('pinky', .031, .062, .0112)):
        ossos = [f'{nome}_0{k}_{"l" if s > 0 else "r"}' for k in (1, 2, 3)]
        ossos = [b if b in arm else lado('hand', s) for b in ossos]
        p0 = base + Vector((s * .085 * esc, y * esc, 0))
        n = 7
        pts = [p0 + X * s * comp * esc * i / (n - 1) for i in range(n)]
        rs = [r * esc * (1.02 if i < n - 2 else .92 if i == n - 2 else .55) for i in range(n)]
        m.caminho(pts, rs, lambda t: misto(pele, escuro, t * .4), lambda p, p0=p0, comp=comp, ossos=ossos: {ossos[min(2, int(abs(p.x - p0.x) / (comp * esc) * 2.99))]: 1}, 8)
    ossos = [f'thumb_0{k}_{"l" if s > 0 else "r"}' for k in (1, 2, 3)]
    ossos = [b if b in arm else lado('hand', s) for b in ossos]
    p0 = base + Vector((s * .02 * esc, -.03 * esc, -.004))
    d = Vector((s * .72, -.7, 0))
    pts = [p0 + d * .078 * esc * i / 5 for i in range(6)]
    m.caminho(pts, [r * esc for r in (.016, .0165, .0155, .0145, .0135, .008)], pele, lambda p: {ossos[min(2, int((p - p0).length / (.078 * esc) * 2.99))]: 1}, 8)


def tenis(m, s, p):
    """Tênis baixo de quadra, sem marca: biqueira furada, reforços costurados, cadarço e sola em dois andares.

    p: cores (corpo, reforço, sombra, sola, risco, cadarço).
    """
    corpo, reforco, sombra, sola, risco, cadarco = p
    W, cx = w_pe(s), s * .092
    ini = len(m.v)
    # y negativo é a frente. (y, meia largura, altura do peito)
    corte = [(.118, .04, .098), (.106, .055, .128), (.08, .063, .142), (.045, .066, .142), (.0, .067, .136), (-.045, .07, .121), (-.09, .075, .101), (-.13, .0785, .086), (-.17, .079, .075), (-.205, .073, .064), (-.232, .06, .052), (-.252, .036, .034)]

    def em(t):
        x = max(0, min(1, t)) * (len(corte) - 1); i = min(len(corte) - 2, int(x)); f = x - i
        a, b, c, d = corte[max(0, i - 1)], corte[i], corte[i + 1], corte[min(len(corte) - 1, i + 2)]
        return [.5 * ((2 * b[k]) + (-a[k] + c[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * f ** 3) for k in range(3)]

    def peito(a, t):
        y, l, h = em(t)
        x, z = math.cos(a), math.sin(a)
        # lateral reta embaixo, dorso que afina em cima
        z01 = .5 + .5 * math.copysign(abs(z) ** .8, z)
        aperta = 1 - (.42 if t < .55 else .3) * z01 ** 2.2
        return Vector((cx + math.copysign(abs(x) ** .72, x) * l * aperta, y, .04 + h * z01))
    T = 2 * math.pi
    m.feito = MALHA
    m.veste(peito, (T, 0, 24), (0, 1, 20), lambda a, t, q: misto(corpo, sombra, .5 * suave(.075, .045, q.z)), W, fecha=True)
    for t, v in ((0, 1), (1, -1)): m.f.append(tuple(m.ponto(peito(T * i / 24, t), reforco, W(peito(0, t))) for i in range(24))[::v])
    m.feito = BORRACHA
    # reforços: a borda levantada faz a costura
    R = math.radians
    m.veste(peito, (R(182), R(-2), 14), (.76, .97, 4), reforco, W, esp=.0045)
    m.veste(peito, (R(208), R(-28), 16), (.86, 1.0, 3), corpo, W, esp=.008)
    for l in (0, 1):
        lado = (lambda a: math.pi - a) if l else (lambda a: a)
        ordem = (lambda a, b: (lado(b), lado(a))) if not l else (lambda a, b: (lado(a), lado(b)))
        def faixa(a, b, n, v, k, esp): u = ordem(R(a), R(b)); m.veste(peito, (u[0], u[1], n), v, k, W, esp=esp)
        faixa(38, 72, 3, (.2, .7, 6), reforco, .006)       # trilho do cadarço
        faixa(-24, 14, 3, (.02, .3, 4), reforco, .006)      # calcanhar
        faixa(-26, 4, 3, (.36, .8, 5), reforco, .005)       # lateral
        faixa(8, 34, 2, (.38, .52, 2), sombra, .0052)       # três degraus: o desenho deste tênis
        faixa(2, 24, 2, (.55, .66, 2), sombra, .0052)
        faixa(-2, 14, 2, (.69, .77, 1), sombra, .0052)
    m.veste(peito, (R(118), R(62), 6), (.0, .1, 3), sombra, W, esp=.007)
    for i in range(3):
        for j in range(4):
            q = peito(R(66 + j * 16), .8 + i * .05); n = Vector((0, -.35, 1)).normalized()
            m.f.append(tuple(m.ponto(q + n * .0062 + Vector((math.cos(-b) * .0034, math.sin(-b) * .0034, math.sin(b) * .0012)), risco, W(q), 0) for b in [T * k / 6 for k in range(6)][::-1]))
    # língua acolchoada e gola
    m.feito = MALHA
    lingua = lambda u, v: Vector((cx + (u - .5) * .062 * (1 - .12 * v), -.112 + .128 * v + .012 * (2 * u - 1) ** 2, .112 + .082 * v - .016 * (2 * u - 1) ** 2 + .008 * math.sin(math.pi * v)))
    m.veste(lingua, (0, 1, 5), (0, 1, 5), reforco, W, esp=.009, centro=(cx, -.05, 0))
    gola = [(cx + math.cos(a) * .046, .05 + math.sin(a) * .052, .15 + .016 * max(0, math.sin(a)) ** 2 - .004 * max(0, -math.sin(a))) for a in [T * i / 18 for i in range(19)]]
    m.caminho(gola, [.0135] * 19, reforco, W, 7, tampa=False)
    m.tubo([((cx, .05, .158), X, Y, .043, .05, tuple(c * .3 for c in sombra), W), ((cx, .05, .156), X, Y, .02, .025, tuple(c * .3 for c in sombra), W)], 14, False, True, 0)
    # cadarço: seis passadas e o laço
    m.feito = CANELADO
    for i in range(6):
        t = .28 + i * .072
        a, b = peito(R(116), t), peito(R(64), t); c = peito(R(90), t) + Vector((0, 0, .016 - i * .0012))
        m.caminho([a + Vector((0, 0, -.002)), a.lerp(c, .6) + Vector((0, 0, .006)), c, b.lerp(c, .6) + Vector((0, 0, .006)), b + Vector((0, 0, -.002))], [.0052, .0066, .0068, .0066, .0052], cadarco, W, 5, contorno=.35, achata=.62)
    no = peito(R(90), .27) + Vector((0, -.004, .024))
    for l in (-1, 1):
        m.caminho([no, no + Vector((l * .022, -.004, .012)), no + Vector((l * .044, .004, .004)), no + Vector((l * .036, .012, -.006)), no], [.0045, .0055, .0055, .005, .004], cadarco, W, 5, contorno=.3, achata=.6)
        m.caminho([no, no + Vector((l * .014, -.024, -.004)), no + Vector((l * .026, -.044, -.018))], [.0045, .005, .0045], cadarco, W, 5, contorno=.3, achata=.6)
    m.bola(no, (.009, .008, .007), cadarco, W, 8, 6, .3)
    # sola: parede com friso, bico levantado e pisada
    m.feito = BORRACHA
    def parede(a, v):
        # contorno da planta, por ângulo
        t = .5 - .5 * math.cos(a) if a <= math.pi else .5 + .5 * math.cos(a - math.pi)
        y, l, _ = em(t); l = max(l, .02)
        x = (1 if a <= math.pi else -1) * (l + .011) * min(1, math.sin(min(a, T - a) if a > math.pi else a) * 1.9) ** .5 if 0 < t < 1 else 0
        y2 = .131 if t <= .001 else -.262 if t >= .999 else y + (.012 if t < .1 else -.011 if t > .93 else 0)
        sobe = .02 * suave(-.17, -.262, -(-y2)) if y2 < -.17 else 0
        return Vector((cx + x, y2, sobe * (1 - v) + v * .058))
    aneis = []
    for v, folga, k in ((0, -.012, risco), (.03, -.002, sola), (.3, .0, sola), (.34, -.004, risco), (.4, -.004, risco), (.44, .001, sola), (.9, .0, sola), (1.0, -.006, sola)):
        linha = []
        for i in range(34):
            q = parede(T * i / 34 + 1e-4, v); d = Vector((q.x - cx, q.y + .065, 0)); q = q + d.normalized() * folga
            linha.append(m.ponto(q, k, W(q)))
        aneis.append(linha)
    for a, b in zip(aneis, aneis[1:]):
        for i in range(34): j = (i + 1) % 34; m.f.append((a[i], b[i], b[j], a[j]))
    for linha, vira in ((aneis[0], 1), (aneis[-1], -1)):
        for i in range(17):
            j = 33 - i
            if i in (16,): continue
            f = (linha[i], linha[i + 1], linha[(j - 0) % 34], linha[(j + 1) % 34]) if i else (linha[0], linha[1], linha[33])
            m.f.append(f[::vira])
    for i in range(9):
        y = .1 - i * .036; _, l, _ = em((.118 - y) / .368)
        m.cubo((cx, y, .004 + (.02 * suave(-.17, -.25, y) if y < -.17 else 0)), (l * 1.7, .018, .008), risco, W((cx, y, 0) if False else Vector((cx, y, 0))))
    m.esticar(ini, (cx, .045, 0), (1.22, 1.22, 1.2))


def perna(m, s, pele, z0=.62):
    m.feito = PELE
    W = w_perna(s); cx = s * .089
    eixo = lambda z: -.019 * suave(.93, .526, z) if z > .526 else -.019 + .067 * suave(.526, .098, z)
    esc = misto(pele, cor('#7a2f2a'), .2)
    m.tubo([((cx, eixo(z) + (.012 if .2 < z < .42 else 0), z), X, Y, r, r * 1.05, esc if abs(z - .52) < .02 else pele, W) for z, r in ((z0, .068), (.56, .06), (.52, .056), (.47, .055), (.4, .061), (.33, .059), (.24, .046), (.15, .037), (.09, .036))], 16, False, False)


def braco(m, s, pele, x0=.2):
    m.feito = PELE
    W = w_braco(s)
    esc = misto(pele, cor('#7a2f2a'), .2)
    m.tubo([((s * x, .066 + .006 * suave(.2, .47, x), 1.4445 - .005 * suave(.4, .75, x)), Y, Z, r, r, esc if abs(x - .47) < .02 else pele, W) for x, r in ((x0, .056), (.21, .052), (.28, .049), (.36, .045), (.43, .04), (.47, .038), (.52, .043), (.59, .041), (.67, .033), (.74, .029), (.775, .031))], 16, False, False)


def w_barra(p):
    """Barra solta da camiseta: acompanha as coxas igual à bermuda, para uma nunca furar a outra."""
    if p.z > .99: return w_tronco(p)
    t, l = suave(.86, .99, p.z), suave(-.085, .085, p.x)
    return {'pelvis': t, 'thigh_l': (1 - t) * l, 'thigh_r': (1 - t) * (1 - l)}


def sombreado(k, k2, dobra, ganho):
    """Cor do tecido mais escura no fundo de cada dobra."""
    return lambda a, z, q: misto(k2, k, .5 + dobra(a, z) * ganho)


# ---------- Menino ----------

def menino(aro):
    m = Malha(); pele = cor('#8f5230')
    cabeca(m, pele, False)
    W = {'head': 1}
    preto, preto2 = cor('#1d1719'), cor('#3a2a26')

    def linha(p):  # onde nasce o cabelo
        if p.y < -.06: return p.z > .108 + .02 * math.cos(p.x * 22)
        return p.z > -.03 - .05 * suave(.0, .15, p.y)
    m.feito = PELE
    casquete(m, lambda p: misto(pele, preto, .92 * suave(-.075, .085, (p - CABECA).z)), W, linha, .006)
    m.feito = CABELO
    random.seed(11)
    for i, (p, d) in enumerate(pontos_na_cabeca(230, lambda p: p.z > .088 + max(0, p.y) * .12 and (p.y > -.12 or p.z > .1), .004)):
        q = p - CABECA
        dire = d * .8 + Vector((0, -.42, .38)) + Vector((random.uniform(-.35, .35), random.uniform(-.3, .3), random.uniform(-.1, .3)))
        cacho(m, p, dire, random.uniform(.08, .115) * (1.12 if q.y < 0 else 1), .021, .0205, preto, preto2 if i % 3 else cor('#4a322a'), W, 1.35, .5, 9, 5, i * 1.3)
    m.esticar(0, PIVO, (CRESCE,) * 3, lambda w: 'head' in w)

    # Camiseta preta lisa, larga
    pano, fundo, gola = cor('#34333b'), cor('#16151b'), cor('#42414b')

    def dob(a, z):
        x, y = math.cos(a), math.sin(a)
        n = ruido((x * 1.4, y * 1.4, z * 2.2)) * 1.6
        # puxada do ombro, amassado da cintura e ondas da barra
        d = .0085 * vinco(z * 13 + x * 3.2 + n) * suave(1.0, 1.12, z) * suave(1.42, 1.28, z)
        d += .011 * vinco(z * 19 - x * 2.4 + n * 1.3 + 1) * suave(.86, .95, z) * suave(1.16, 1.02, z)
        return d + .012 * math.sin(a * 5 + n * 1.5) * suave(1.05, .84, z)
    corpo = casca([(.826, 0, .024, .25, .2), (.9, 0, .026, .243, .195), (1.0, 0, .03, .228, .177), (1.1, 0, .033, .22, .166), (1.2, 0, .035, .226, .166), (1.31, 0, .035, .234, .168), (1.385, 0, .036, .222, .155), (1.44, 0, .036, .175, .127), (1.475, 0, .034, .124, .103), (1.49, 0, .032, .1, .092)], 1, dob)
    m.feito = MALHA
    T = 2 * math.pi
    m.veste(corpo, (0, T, 44), (.848, 1.49, 32), sombreado(pano, fundo, dob, 48), w_barra, fecha=True)
    m.veste(corpo, (0, T, 44), (.826, .852, 1), gola, w_barra, esp=.009, fecha=True)
    m.tubo([((0, .024, z), X, Y, r, r * .8, fundo, w_barra) for z, r in ((.832, .246), (.95, .2))], 40, False, False, 0)
    m.feito = CANELADO
    m.caminho([(math.cos(T * i / 28) * .094, .03 + math.sin(T * i / 28) * .087 , 1.489 + .008 * math.sin(T * i / 28)) for i in range(29)], [.0125] * 29, gola, w_tronco, 8, tampa=False)
    for s in (1, -1):
        W2 = w_braco(s)
        # manga: nasce dentro do ombro e cai um pouco
        def dm(a, x): return .007 * vinco(x * 24 + math.cos(a) * 1.6 + ruido((x * 6, a, s))) * suave(.16, .24, x)
        g = casca([(.1, .062, 1.405, .098, .1), (.18, .062, 1.422, .106, .101), (.25, .064, 1.43, .102, .094), (.33, .066, 1.429, .106, .094), (.4, .067, 1.425, .113, .098), (.43, .067, 1.424, .116, .1)], 1, dm)
        manga = lambda a, x, s=s, g=g: Vector((s * g(a, x).z, g(a, x).x, g(a, x).y))
        m.feito = MALHA
        m.veste(manga, (0, T * s, 22), (.1, .41, 11), lambda a, x, q, dm=dm: misto(fundo, pano, .5 + dm(a, x) * 60), W2, fecha=True)
        m.veste(manga, (0, T * s, 22), (.405, .432, 1), gola, W2, esp=.004, fecha=True)
        m.tubo([((s * x, .066, 1.427), Y, Z, r, r * .86, fundo, W2) for x, r in ((.426, .11), (.34, .06))], 22, False, False, 0)
        braco(m, s, pele, .3); mao(m, s, pele, aro)
        # bermuda preta de sarja, na altura do joelho
        Wp = w_perna(s); c, c2, c3 = cor('#3a3a44'), cor('#1b1b22'), cor('#494955')
        def db(a, z, s=s):
            n = ruido((math.cos(a) * 1.5 + s * 4, math.sin(a) * 1.5, z * 3)) * 1.5
            return .011 * vinco(z * 17 + math.cos(a) * 2.2 * s + n) * suave(.82, .74, z) + .009 * math.sin(a * 4 + n * 2) * suave(.7, .53, z)
        per = casca([(.505, s * .114, -.012, .148, .154), (.57, s * .114, -.012, .144, .15), (.66, s * .111, -.008, .138, .146), (.76, s * .104, -.002, .131, .141), (.835, s * .098, .004, .12, .132), (.92, s * .088, .012, .108, .125), (1.0, s * .07, .02, .095, .12)], .96, db)
        m.feito = SARJA
        m.veste(per, (0, T, 28), (.53, 1.0, 24), sombreado(c, c2, db, 40), Wp, fecha=True)
        m.veste(per, (0, T, 28), (.505, .537, 1), c3, Wp, esp=.005, fecha=True)
        fora = 0 if s > 0 else math.pi
        m.veste(per, (fora - .52, fora + .52, 8), (.6, .755, 7), c, Wp, esp=.014)
        m.veste(per, (fora - .56, fora + .56, 8), (.728, .775, 3), c3, Wp, esp=.02)
        m.veste(per, (fora - .025, fora + .025, 1), (.775, .85, 4), c2, Wp, esp=.003)
        m.tubo([((s * .113, -.012, z), X, Y, r, r * 1.03, c2, Wp) for z, r in ((.508, .144), (.64, .085))], 28, False, False, 0)
        perna(m, s, pele)
        # meia e tênis só brancos
        m.feito = CANELADO
        b, b2 = cor('#f7f6f3'), cor('#dcdad6')
        m.tubo([((s * .089, .033 + .012 * suave(.32, .12, z), z), X, Y, r, r * 1.05, k, w_perna(s)) for z, r, k in ((.318, .0615, b2), (.322, .0645, b), (.29, .0655, b), (.285, .0635, b2), (.25, .0585, b), (.215, .0555, b), (.19, .0575, b2), (.165, .054, b), (.12, .05, b))], 18, True, False)
        tenis(m, s, [cor(h) for h in ('#ffffff', '#f3f2ef', '#dfdeda', '#fbfaf7', '#c7c5c0', '#ffffff')])
    return m


# ---------- Menina ----------

def menina(aro):
    m = Malha(); pele = cor('#c08457')
    alvo = cabeca(m, pele, True)
    W = {'head': 1}
    raiz, meio, ponta = cor('#241512'), cor('#6e3a1c'), cor('#e09a45')

    def linha(p):
        if p.y < -.03: return p.z > .16 - 2.4 * p.x * p.x
        return p.z > -.09
    m.feito = CABELO
    casquete(m, raiz, W, linha, .012)
    # óculos
    m.feito = BORRACHA
    for s in (-1, 1):
        ex, ez = s * .078, CABECA.z + .002
        pts = []
        for i in range(29):
            a = i / 28 * 2 * math.pi
            x = math.copysign(abs(math.cos(a)) ** .75, math.cos(a)) * .067; z = math.copysign(abs(math.sin(a)) ** .75, math.sin(a)) * .057
            h = alvo.ray_cast(Vector((ex + x, -1, ez + z)), Vector((0, 1, 0)))
            y = (h[0].y if h[0] else -.12) - .024
            pts.append(Vector((ex + x, min(y, -.13 if abs(x * s) < .05 else y), ez + z)))
        m.caminho(pts, [.0072] * 29, cor('#1c1417'), W, 7, contorno=.35)
        m.caminho([(s * .145, -.15, ez + .012), (s * .182, -.09, ez + .012), (s * .198, .0, ez + .006)], [.0065] * 3, cor('#1c1417'), W, 6, contorno=.3)
    m.caminho([(-.014, -.23, CABECA.z + .01), (0, -.238, CABECA.z + .017), (.014, -.23, CABECA.z + .01)], [.0065] * 3, cor('#1c1417'), W, 6, contorno=.3)
    m.esticar(0, PIVO, (CRESCE,) * 3, lambda w: 'head' in w)

    # Cabelo comprido, já no tamanho final. As mechas da frente assentam no peito e as de trás nas costas:
    # cada grupo segue o seu osso, então nenhuma passa por dentro do corpo.
    m.feito = CABELO
    random.seed(5)

    def w_frente(p):
        a = suave(1.66, 1.5, p.z)
        return {'head': 1 - a, 'spine_03': a}

    def w_tras(p):
        a, b = suave(1.68, 1.52, p.z), suave(1.46, 1.22, p.z)
        return {'head': 1 - a, 'cabelo_1': a * (1 - b), 'cabelo_2': a * b}

    def mecha(phi, inicio, camada, fim, grossa, fase, voltas):
        """Um cacho em espiral: sai da risca já ondulado, ganha volume na altura do rosto e cai em mola."""
        s = 1 if phi > 0 else -1
        f = abs(phi)
        d0 = Vector((s * .05, inicio, 1)).normalized()
        d1 = Vector((math.sin(phi) * .995, -math.cos(phi) * .995, -.1 if f > 1.3 else -.02)).normalized()
        folga = .018 + camada
        r = Vector((.182 * CRESCE + folga * 1.25, .197 * CRESCE + folga, .212 * CRESCE + folga))
        centro, n1, n2 = [], 8, 23
        larg, sx, sy = random.uniform(.021, .038), random.uniform(0, 6.28), random.uniform(0, 6.28)
        for i in range(n1):
            d = d0.slerp(d1, i / (n1 - 1))
            centro.append(CABECAO + Vector((d.x * r.x, d.y * r.y, d.z * r.z)))
        p = centro[-1]
        frente = f < 1.3
        # O eixo do cacho fica longe do corpo o bastante para a espiral inteira passar por fora dele.
        if frente: ax, ay = s * (.108 + .018 * math.sin(fase)), -.182 - camada * .5
        else: ax, ay = math.sin(phi) * (.17 + .05 * math.sin(fase * 1.7) ** 2), .222 + camada * .8
        for i in range(1, n2 + 1):
            t = i / n2
            q = suave(.04, .5 if frente else .4, t)
            cheio = math.sin(math.pi * min(1, t * 1.45 + .08)) * (.082 if f > 1.15 else .038)
            centro.append(Vector((p.x + (ax - p.x) * q + math.sin(phi) * cheio, p.y + (ay - p.y) * q - math.cos(phi) * cheio * (.8 if not frente else .3), p.z + (fim - p.z) * t)))
            # nenhum cacho cai em linha reta
            centro[-1] += Vector((math.sin(t * 5.5 + sx) * .016, abs(math.sin(t * 4.3 + sy)) * (.014 if not frente else -.012), 0)) * suave(0, .3, t)
        n = len(centro); pts, rs = [], []
        for i, c in enumerate(centro):
            t = i / (n - 1)
            a = fase + voltas * 2 * math.pi * t ** 1.15
            R = larg * (.42 * suave(.03, .14, t) + .58 * suave(.16, .45, t)) * (1 + .22 * math.sin(t * 9 + sx))
            # No alto a mola deita sobre a cabeça; embaixo, gira em volta da vertical.
            pe = suave(.12, .3, t); fora = Vector((c.x - CABECAO.x, c.y - CABECAO.y, (c.z - CABECAO.z) * (1 - pe))).normalized()
            lado = Vector((-fora.y, fora.x, 0)); lado = lado.normalized() if lado.length > .01 else X
            pts.append(c + lado * (math.cos(a) * R) + fora * (math.sin(a) * R))
            rs.append(grossa * (.62 + .38 * suave(0, .2, t)) * (1 - .8 * suave(.86, 1, t)))
        claro = misto(ponta, cor('#b96f2c'), random.random())

        def tom(t):
            fio = .5 + .5 * math.sin(fase * 5)
            return misto(misto(raiz, meio, suave(.16, .66, t) * (.7 + .3 * fio)), claro, suave(.55, 1.04, t) * (.55 + .45 * fio))
        m.caminho(pts, rs, tom, w_frente if frente else w_tras, 4 if camada else 5, contorno=.6)
    for camada, quantas, grossa in ((.0, 14, .026), (.02, 14, .0215), (.042, 13, .0195)):
        for s in (-1, 1):
            for i in range(quantas):
                t = min(1, (i + .5 * (camada > 0)) / (quantas - 1))
                phi = s * (1.0 + (math.pi - 1.0) * t)
                atras = suave(1.3, 2.4, abs(phi))
                fim = 1.285 - .165 * atras + random.uniform(-.07, .06) + camada * 1.3
                mecha(phi, -.62 + 1.05 * t + random.uniform(-.05, .05), camada + random.uniform(0, .01), fim, grossa, random.uniform(0, 6.28), random.uniform(4.2, 6.6) * random.choice((1, 1, -1)))
    # cachinhos soltos por cima: tiram o ar de cabelo esticado e dão volume à copa
    for i, (p, d) in enumerate(pontos_na_cabeca(170, lambda q: q.z > -.02 and abs(q.x) > .035 and (q.y > -.02 or (q.z > .1 and abs(q.x) > .07)), .0)):
        o = CABECAO + (p - CABECA) * CRESCE + d * random.uniform(.03, .055)
        desce = Vector((d.x * .9 + random.uniform(-.25, .25), d.y * .9 + random.uniform(-.2, .25), -.75 + .35 * d.z))
        cacho(m, o, desce, random.uniform(.13, .2), random.uniform(.018, .027), .0165, raiz, misto(raiz, meio, min(1, random.uniform(.2, .6) + .75 * suave(.1, -.05, (p - CABECA).z))), W, random.uniform(1.6, 2.6), .35, 11, 4, random.uniform(0, 6.28))

    # Corpo por baixo da regata: ombros e colo
    m.feito = PELE

    def torso(z, rx, ry, k, dy=0): return ((0, .032 + dy, z), X, Y, rx, ry, k, w_tronco)
    colo = Malha()
    for alvo_m in (colo, m):
        alvo_m.feito = PELE
        alvo_m.tubo([torso(1.24, .148, .112, pele), torso(1.3, .16, .116, pele), torso(1.36, .158, .11, pele), torso(1.41, .15, .098, pele), torso(1.45, .112, .082, pele), torso(1.48, .07, .066, pele)], 30, False, True)
        for s in (1, -1): alvo_m.bola((s * .162, .06, 1.436), (.064, .058, .058), pele, w_braco(s), 16, 10)
    ARO_COLO = colo
    # Regata branca canelada, por dentro da calça
    branco, dobra_b = cor('#fbfaf6'), cor('#cfcbd2')
    T = 2 * math.pi

    def dr(a, z):
        n = ruido((math.cos(a) * 1.5, math.sin(a) * 1.5, z * 3)) * 1.4
        return .0065 * vinco(z * 22 + math.cos(a) * 2 + n) * suave(1.2, 1.06, z) + .003 * vinco(z * 15 - math.cos(a) * 3 + n) * suave(1.3, 1.2, z) * suave(1.06, 1.16, z)
    reg = casca([(.955, 0, .03, .146, .116), (.985, 0, .03, .15, .12), (1.01, 0, .03, .155, .124), (1.05, 0, .031, .148, .118), (1.11, 0, .032, .144, .112), (1.18, 0, .03, .151, .118), (1.25, 0, .026, .162, .13), (1.31, 0, .025, .168, .132), (1.345, 0, .03, .162, .115)], 1, dr)
    m.feito = CANELADO
    m.veste(reg, (0, T, 40), (.955, 1.345, 24), sombreado(branco, dobra_b, dr, 75), w_tronco, fecha=True)

    for i in range(40):
        for j in range(8):
            q = [reg(T * (i + a) / 40, .955 + .39 * (j + b) / 8) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]
            colo.f.append(tuple(colo.ponto(p, branco, {}) for p in q))
    sup = colo.arvore()

    def alca(s):
        """Do peito às costas por cima do ombro, colada na pele: decote e cava saem da largura."""
        def fn(u, v):
            fi = math.radians(-14 + 208 * v)
            decote, cava = suave(.03, .2, v) * suave(.97, .8, v), suave(.0, .32, v) * suave(1.0, .68, v)
            x0, x1 = .001 + .068 * decote, .152 - .032 * cava
            x = x0 + (x1 - x0) * u
            d = Vector((0, -math.cos(fi), math.sin(fi))); o = Vector((s * x, .03, 1.345))
            h = sup.ray_cast(o + d * .5, -d)
            return (h[0] if h[0] else o + d * .1) + d * (.0095 * suave(0, .09, v) * suave(1, .91, v) - .0035)
        return fn
    for s in (1, -1):
        u = (0, 1, 7) if s > 0 else (1, 0, 7)
        m.veste(alca(s), u, (0, 1, 24), lambda a, v, q: branco if .12 < a < .88 else misto(branco, dobra_b, .45), w_tronco, esp=.004, centro=(0, .03, 1.3))
    for s in (1, -1):
        braco(m, s, pele, .17); mao(m, s, pele, aro)
        # calça cargo camuflada, presa no tornozelo
        Wp = w_perna(s); base, escura, clara = cor('#c9a878'), cor('#8f7048'), cor('#dcc49a')

        def dc(a, z, s=s):
            n = ruido((math.cos(a) * 1.4 + s * 5, math.sin(a) * 1.4, z * 2.6)) * 1.7
            d = .012 * vinco(z * 15 + math.cos(a) * 1.8 * s + n) * suave(.95, .8, z) * suave(.42, .55, z)
            d += .017 * vinco(z * 24 + math.sin(a) * 1.5 + n * 1.2) * suave(.44, .32, z) * suave(.12, .17, z)
            return d + .006 * math.sin(a * 3 + n * 2) * suave(.7, .4, z)
        per = casca([(.128, s * .096, .05, .068, .074), (.165, s * .1, .046, .098, .104), (.22, s * .103, .036, .118, .125), (.34, s * .104, .018, .126, .134), (.48, s * .104, -.008, .129, .138), (.62, s * .102, -.008, .132, .139), (.76, s * .097, .0, .132, .138), (.87, s * .086, .012, .124, .132), (.95, s * .07, .024, .096, .112), (.995, s * .058, .029, .086, .1)], .97, dc)
        m.feito = CAMUFLADO
        m.veste(per, (0, T, 30), (.128, .995, 44), sombreado(base, escura, dc, 34), Wp, fecha=True)
        fora = 0 if s > 0 else math.pi
        m.veste(per, (fora - .07 * s, fora + .62 * s, 9) if s > 0 else (fora - .62, fora + .07, 9), (.5, .69, 9), base, Wp, esp=.02)
        m.veste(per, (fora - .12 * s, fora + .67 * s, 9) if s > 0 else (fora - .67, fora + .12, 9), (.655, .715, 3), clara, Wp, esp=.028)
        frente = -math.pi / 2
        for z in (.545, .415): m.veste(per, (frente - 1.0, frente + 1.0, 12), (z - .006, z + .006, 1), escura, Wp, esp=.003, contorno=.3)
        m.veste(per, (fora - .018, fora + .018, 1), (.17, .5, 14), escura, Wp, esp=.003, contorno=.3); m.veste(per, (fora - .018, fora + .018, 1), (.72, .95, 10), escura, Wp, esp=.003, contorno=.3)
        # bolso da frente, em diagonal
        m.veste(per, (lambda t, s=s, frente=frente: frente + s * (.35 + 1.0 * (.93 - t) / .13) - .05, lambda t, s=s, frente=frente: frente + s * (.35 + 1.0 * (.93 - t) / .13) + .05, 1), (.83, .93, 6), escura, Wp, esp=.004, contorno=.3)
        m.feito = BORRACHA
        for d in (.1, .45):
            q = per(fora + s * d if s > 0 else fora - d, .672); n = Vector((s, -.25, 0)).normalized(); u = n.orthogonal().normalized(); v = n.cross(u)
            m.tubo([(q + n * h, u, v, r, r, cor('#5a452c'), Wp) for h, r in ((.024, .011), (.033, .011), (.034, .007))], 10, False, True, .3)
        m.feito = CANELADO
        m.tubo([((s * .094, .052, z), X, Y, r, r * 1.08, k, Wp) for z, r, k in ((.168, .07, escura), (.15, .074, base), (.128, .074, base), (.108, .07, base), (.104, .062, escura))], 24, False, False)
        m.tubo([((s * .089, .046, z), X, Y, r, r * 1.05, cor('#232327'), Wp) for z, r in ((.2, .05), (.1, .05))], 14, False, False)
        tenis(m, s, [cor(h) for h in ('#2b2b30', '#232327', '#3a3a41', '#222226', '#111113', '#37373d')])
    # cós, passadores e cinto preto de fivela retangular
    m.feito = CAMUFLADO
    cos = casca([(.94, 0, .03, .176, .142), (.965, 0, .03, .17, .138), (1.0, 0, .03, .163, .132)])
    m.veste(cos, (0, T, 40), (.94, 1.0, 3), cor('#c9a878'), w_tronco, esp=.002, fecha=True)
    m.feito = BORRACHA
    m.veste(cos, (0, T, 40), (.956, .99, 1), cor('#1d1c20'), w_tronco, esp=.009, fecha=True)
    m.feito = CAMUFLADO
    for a in (-2.35, -.8, .35, math.pi / 2, math.pi - .35): m.veste(cos, (a - .045, a + .045, 2), (.948, .998, 3), cor('#a88a5c'), w_tronco, esp=.016)
    m.feito = BORRACHA
    f = -math.pi / 2
    for a0, a1, z0, z1 in ((-.2, .2, .986, .995), (-.2, .2, .95, .959), (-.2, -.15, .95, .995), (.15, .2, .95, .995), (-.02, .02, .955, .99)): m.veste(cos, (f + a0, f + a1, 3), (z0, z1, 1), cor('#8d8f98'), w_tronco, esp=.0175, contorno=.4)
    return m
