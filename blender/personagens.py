"""Os dois personagens, modelados sobre o esqueleto do Mesh2Motion (CC0). Quem exporta é exportar.py."""
import math, random
from mathutils import Vector
from malha import Malha, cor, misto, suave, ruido

X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
CABECA = Vector((0, -.035, 1.76))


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
    ini = len(m.f)
    rosto = Malha(); rosto.bola(CABECA, (.182, .19, .212), tom, W, 44, 30, forma=forma_cabeca(menina))
    alvo = rosto.arvore()
    m.bola(CABECA, (.182, .19, .212), tom, W, 44, 30, forma=forma_cabeca(menina))
    cz = CABECA.z
    for s in (-1, 1):
        # orelha
        m.bola((s * .178, .012, cz - .02), (.026, .042, .05), misto(pele, sombra, .15), W, 12, 8)
        m.bola((s * .192, .002, cz - .018), (.012, .024, .03), sombra, W, 8, 6, contorno=0)
        ex, ez = s * .076, cz + .004

        def amendoa(a, x, z, s=s):
            # canto de fora mais alto, pálpebra de cima reta: olhar decidido
            z = z * (.82 if z > 0 else .9) + (x * s) * .16
            return x, z
        m.desenho(elipse(ex, ez, .047, .043 if menina else .037, fn=amendoa), cor('#fff6ea'), W, alvo, -1, .0025)
        ix = ex - s * .006
        m.desenho(elipse(ix, ez - .002, .027, .031 if menina else .028), cor('#2a130d'), W, alvo, -1, .0038)
        m.desenho(elipse(ix, ez - .012, .018, .014), cor('#8a4520'), W, alvo, -1, .0046)
        m.desenho(elipse(ix, ez + .001, .011, .013), cor('#0b0504'), W, alvo, -1, .0052)
        m.desenho(elipse(ix + .011, ez + .013, .0075, .0085), cor('#ffffff'), W, alvo, -1, .006)
        # pálpebra
        lz = .036 if menina else .029
        arco = curva((ex - s * .05, ez - .008), (ex - s * .008, ez + lz * 2.05), (ex + s * .057, ez + .014))
        g = [.004, .008, .012, .014, .015, .015, .014, .011, .004]
        m.desenho(traco(arco, g), cor('#140907'), W, alvo, -1, .0056)
        if menina:
            for k, (dx, dz) in enumerate(((.066, .03), (.06, .043))):
                m.desenho(traco([(ex + s * .046, ez + .016 + k * .006), (ex + s * (dx + .002), ez + dz)], [.009, .002]), cor('#140907'), W, alvo, -1, .0058)
        # sobrancelha
        alto = .068 if menina else .059
        b = curva((ex - s * .046, ez + alto - (.004 if menina else .012)), (ex + s * .01, ez + alto + .02), (ex + s * .062, ez + alto - .004))
        gb = [.012, .016, .017, .016, .015, .013, .011, .008, .003] if not menina else [.008, .011, .012, .012, .011, .01, .008, .006, .002]
        m.desenho(traco(b, gb), cor('#1a0d0a'), W, alvo, -1, .005)
        # narina
        m.desenho(elipse(s * .0135, cz - .059, .006, .0035, s * .5), misto(sombra, cor('#30100c'), .5), W, alvo, -1, .002)
    # boca de canto: sorriso torto
    bz = cz - .104
    if menina:
        m.desenho(elipse(.002, bz - .008, .031, .011), cor('#a8473f'), W, alvo, -1, .002)
    b = curva((-.04, bz + .001), (.006, bz - .02), (.05, bz + .014))
    m.desenho(traco(b, [.003, .006, .008, .009, .009, .009, .008, .007, .004]), cor('#4a1512'), W, alvo, -1, .0036)
    m.desenho(traco([(.049, bz + .007), (.056, bz + .02)], [.005, .003]), cor('#4a1512'), W, alvo, -1, .0036)
    m.desenho(traco(curva((-.016, bz - .03), (0, bz - .035), (.016, bz - .03), 5), [.002, .005, .006, .005, .002]), sombra, W, alvo, -1, .002)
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


def tenis(m, s, principal, sola, detalhe, cano):
    ini = len(m.v)
    """Tênis robusto, desenho próprio: sola em cunha, biqueira, reforço em degrau no calcanhar."""
    W = w_pe(s)
    cx = s * .092
    # y negativo é a frente
    corte = [(.115, .046, .05, .062), (.1, .06, .05, .1), (.06, .067, .05, .128), (.01, .068, .05, .124), (-.05, .07, .05, .104), (-.11, .076, .05, .08), (-.17, .079, .05, .066), (-.215, .07, .05, .054), (-.243, .045, .05, .036)]
    aneis = []
    for y, l, z, a in corte:
        def k(p, y=y):
            h = p.z
            if y < -.165 and h < .1: return detalhe
            if y > .085: return detalhe
            if y > .02 and h > .09 and h < .13: return misto(principal, detalhe, .15)
            return principal
        aneis.append(((cx, y, .04 + a * .5), X, Z, l, a * .5 + .012, k, W))
    m.tubo(aneis, 20, quadrado=.82)
    # sola em dois andares
    for z, folga, alt, c in ((.024, .012, .048, sola), (.052, .007, .014, misto(sola, detalhe, .5))):
        m.tubo([((cx, y, z + (.012 if y < -.19 else 0) * (1 if z < .03 else .6)), X, Z, l + folga, alt / 2, c, W) for y, l, _, _ in [(.128, .04, 0, 0)] + corte + [(-.262, .028, 0, 0)]], 14, quadrado=.5)
    # língua, cano e cadarço
    m.tubo([((cx, .018 - (z - .1) * .15, z), X, Y, rx, ry, c, W) for z, rx, ry, c in ((.095, .056, .066, principal), (.13, .052, .062, principal), (.158, .056, .066, cano), (.17, .05, .06, cano), (.162, .042, .05, misto(cano, (0, 0, 0), .6)))], 16, False, True)
    m.caixa((cx, -.062, .142), (.06, .022, .085), detalhe, W, (X, Vector((0, .8, .6)).normalized(), Vector((0, .6, .8)).normalized()))
    for k in range(4):
        y, z = -.052 - k * .027, .126 - k * .0135
        m.caminho([(cx - .042, y + .01, z - .016), (cx - .02, y, z + .004), (cx + .02, y, z + .004), (cx + .042, y + .01, z - .016)], [.0058] * 4, sola, W, 6, contorno=.4)
    m.esticar(ini, (cx, .045, 0), (1.2, 1.2, 1.16))


def perna(m, s, pele, z0=.62):
    W = w_perna(s); cx = s * .089
    eixo = lambda z: -.001 - .018 * suave(.93, .52, .93 + .52 - z) if False else (-.019 * suave(.93, .526, z) if z > .526 else -.019 + .067 * suave(.526, .098, z)) * 1.0
    esc = misto(pele, cor('#7a2f2a'), .2)
    m.tubo([((cx, eixo(z) + (.012 if .2 < z < .42 else 0), z), X, Y, r, r * 1.05, esc if abs(z - .52) < .02 else pele, W) for z, r in ((z0, .068), (.56, .06), (.52, .056), (.47, .055), (.4, .061), (.33, .059), (.24, .046), (.15, .037), (.09, .036))], 14, False, False)


def braco(m, s, pele, x0=.2):
    W = w_braco(s)
    esc = misto(pele, cor('#7a2f2a'), .2)
    m.tubo([((s * x, .066 + .006 * suave(.2, .47, x), 1.4445 - .005 * suave(.4, .75, x)), Y, Z, r, r, esc if abs(x - .47) < .02 else pele, W) for x, r in ((x0, .05), (.28, .049), (.36, .045), (.43, .04), (.47, .038), (.52, .043), (.59, .041), (.67, .033), (.74, .029), (.775, .031))], 14, False, False)


# ---------- Menino ----------

def menino(aro):
    m = Malha(); pele = cor('#8f5230')
    alvo = cabeca(m, pele, False)
    W = {'head': 1}
    preto, preto2 = cor('#1d1719'), cor('#3a2a26')

    def linha(p):  # onde nasce o cabelo
        if p.y < -.06: return p.z > .108 + .02 * math.cos(p.x * 22)
        return p.z > -.03 - .05 * suave(.0, .15, p.y)
    # degradê raspado dos lados
    casquete(m, lambda p: misto(misto(pele, preto, .45), preto, suave(-.02, .1, (p - CABECA).z)), W, linha, .006)
    random.seed(11)
    for i, (p, d) in enumerate(pontos_na_cabeca(330, lambda p: p.z > .088 + max(0, p.y) * .12 and (p.y > -.12 or p.z > .1), .004)):
        q = p - CABECA
        dire = d * .8 + Vector((0, -.42, .42)) + Vector((random.uniform(-.35, .35), random.uniform(-.3, .3), random.uniform(-.1, .3)))
        cacho(m, p, dire, random.uniform(.075, .115) * (1.12 if q.y < 0 else 1), .019, .0145, preto, preto2 if i % 3 else cor('#54382e'), W, 1.5, .5, 9, 5, i * 1.3)
    m.bola((-.196, -.012, CABECA.z - .062), (.009, .009, .009), cor('#f4e9d2'), W, 8, 6)
    m.esticar(0, (0, .0, 1.56), (1.13, 1.13, 1.13), lambda w: 'head' in w)
    # camiseta larga, com barra e gola
    pano, dobra, gola = cor('#26232b'), cor('#17151b'), cor('#3b3642')

    def torso(z, rx, ry, k, dy=0): return ((0, .035 + dy, z), X, Y, rx, ry, k, w_tronco)
    ond = lambda p, k=1: k * .008 * math.sin(math.atan2(p.y, p.x) * 5 + p.z * 9)
    ini = len(m.v)
    m.tubo([torso(.9, .2, .15, dobra), torso(.872, .232, .178, dobra), torso(.862, .245, .188, gola), torso(.885, .247, .19, gola), torso(.9, .243, .186, pano), torso(.98, .226, .172, pano), torso(1.08, .222, .166, pano), torso(1.2, .232, .17, pano), torso(1.31, .238, .172, pano), torso(1.385, .225, .158, pano), torso(1.44, .175, .128, pano), torso(1.475, .118, .1, pano), torso(1.487, .098, .09, gola), torso(1.497, .088, .083, gola), torso(1.485, .075, .072, dobra)], 28, True, True)
    for i in range(ini, len(m.v)):
        p = m.v[i]; a = math.atan2(p.y - .035, p.x)
        f = suave(1.3, .95, p.z) * .011 * math.sin(a * 6 + p.z * 14) + .006 * math.sin(a * 3 + p.z * 30) * suave(.9, 1.05, p.z) * suave(1.4, 1.25, p.z)
        n = Vector((math.cos(a), math.sin(a), 0)); m.v[i] = p + n * f
    # estampa nas costas: um raio, desenhado à mão
    costas = m.arvore()
    raio = [(.02, 1.36), (-.075, 1.2), (-.012, 1.2), (-.05, 1.05), (.075, 1.235), (.012, 1.235), (.062, 1.36)]
    a, b, c, d, e, f, g = raio
    tri = [(a, g, f), (a, f, b), (b, f, c), (c, f, e), (c, e, d)]
    for esc, k, af in ((1.22, cor('#f3e6cf'), .004), (1.0, cor('#ff5a1f'), .008)):
        m.estampa([tuple((x * esc, 1.205 + (z - 1.205) * esc) for x, z in t) for t in tri], k, w_tronco, costas, 1, -1, af)
    for s in (1, -1):
        W2 = w_braco(s)
        m.tubo([((s * x, .062, z), Y, Vector((-s * .12, 0, 1)).normalized(), ry, rz, k, W2) for x, z, ry, rz, k in ((.12, 1.405, .1, .1, pano), (.18, 1.422, .108, .098, pano), (.25, 1.43, .104, .092, pano), (.33, 1.428, .108, .094, pano), (.4, 1.424, .114, .098, pano), (.408, 1.424, .117, .1, gola), (.43, 1.424, .118, .101, gola), (.428, 1.424, .108, .092, dobra), (.36, 1.43, .07, .06, dobra))], 18, False, False)
        braco(m, s, pele, .3)
        mao(m, s, pele, aro)
        # bermuda
        Wp = w_perna(s); c, c2, c3 = cor('#3d4a5c'), cor('#2b3544'), cor('#56657a')
        m.tubo([((s * x, y, z), X, Y, rx, ry, k, Wp) for x, y, z, rx, ry, k in ((.06, .02, .99, .1, .13, c), (.082, .012, .9, .125, .145, c), (.1, .0, .78, .13, .142, c), (.11, -.008, .66, .136, .142, c), (.114, -.012, .565, .142, .146, c), (.114, -.012, .555, .145, .149, c3), (.114, -.012, .53, .146, .15, c3), (.114, -.012, .532, .134, .138, c2), (.105, -.01, .62, .09, .095, c2))], 20, True, False)
        m.caixa((s * .246, -.01, .7), (.03, .12, .13), c3, Wp); m.caixa((s * .255, -.01, .755), (.03, .13, .035), c, Wp)
        perna(m, s, pele)
        meia = cor('#efe6d6')
        m.tubo([((s * .089, .033 + .001 * k, z), X, Y, r, r * 1.05, kk, w_perna(s)) for k, (z, r, kk) in enumerate(((.33, .062, cor('#ff5a1f')), (.315, .0655, cor('#ff5a1f')), (.295, .064, meia), (.25, .056, meia), (.215, .053, meia), (.19, .055, meia), (.165, .05, meia), (.12, .046, meia)))], 14, True, False)
        tenis(m, s, cor('#f2ead9'), cor('#fffaf0'), cor('#ff5a1f'), cor('#26232b'))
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
    casquete(m, raiz, W, linha, .012)
    random.seed(5)

    def w_cabelo(p):
        # os dois ossos do cabelo balançam no jogo; a raiz fica presa na cabeça
        a, b = suave(1.66, 1.5, p.z), suave(1.46, 1.24, p.z)
        return {'head': 1 - a, 'cabelo_1': a * (1 - b), 'cabelo_2': a * b}

    def mecha(phi, inicio, camada, fim, grossa, fase):
        """Uma mecha: sai da risca, desce rente à cabeça e cai reta, ondulando mais perto da ponta."""
        s = 1 if phi > 0 else -1
        f = abs(phi)
        d0 = Vector((s * .045, inicio, 1)).normalized()
        el = -.12 if f > 1.3 else .02
        d1 = Vector((math.sin(phi) * math.cos(el), -math.cos(phi) * math.cos(el), math.sin(el))).normalized()
        folga = .012 + camada
        rx, ry, rz = .182 + folga, .197 + folga, .212 + folga
        pts, n1, n2 = [], 6, 17
        for i in range(n1):
            t = i / (n1 - 1)
            d = d0.slerp(d1, t)
            pts.append(CABECA + Vector((d.x * rx, d.y * ry, d.z * rz)))
        p = pts[-1]
        # na frente do ombro ou atrás dele, nunca por dentro
        if f < 1.42: ax, ay = s * (.165 + .02 * math.sin(fase)), -.1 - camada * .6
        else: ax, ay = math.sin(phi) * .2, .185 + camada * .8 - .02 * abs(math.sin(phi))
        for i in range(1, n2 + 1):
            t = i / n2
            z = p.z + (fim - p.z) * t
            q = suave(0, .5, t)
            onda = .02 * suave(.0, .55, t)
            a = fase + t * 2 * math.pi * 2.3
            pts.append(Vector((p.x + (ax - p.x) * q + math.cos(a) * onda, p.y + (ay - p.y) * q + math.sin(a) * onda * .7, z)))
        n = len(pts)
        rs = [grossa * (.55 + .45 * suave(0, .3, i / (n - 1))) * (1 - .3 * suave(.45, .8, i / (n - 1))) * (1 - .75 * suave(.78, 1, i / (n - 1))) for i in range(n)]
        claro = misto(ponta, cor('#b96f2c'), random.random())

        def tom(t):
            fio = .5 + .5 * math.sin(fase * 5)
            return misto(misto(raiz, meio, suave(.3, .62, t) * (.75 + .25 * fio)), claro, suave(.6, .98, t) * (.7 + .3 * fio))
        m.caminho(pts, rs, tom, w_cabelo, 6, achata=.78)
    for camada, quantas, grossa in ((.0, 15, .037), (.02, 13, .035), (.036, 8, .031)):
        for s in (-1, 1):
            for i in range(quantas):
                t = (i + .5 * (camada > 0)) / (quantas - 1)
                phi = s * (1.02 + (math.pi - 1.02) * min(1, t))
                atras = suave(1.3, 2.4, abs(phi))
                fim = 1.3 - .1 * atras + random.uniform(-.045, .03) + camada * 1.2
                mecha(phi, -.62 + 1.05 * min(1, t) + random.uniform(-.04, .04), camada + random.uniform(0, .006), fim, grossa, i * 1.9 + s + camada * 90)
    # argolas e óculos
    dourado = cor('#f2b632')
    for s in (-1, 1):
        c = Vector((s * .2, -.004, CABECA.z - .108))
        m.caminho([c + Vector((s * .008, math.sin(a) * .045, math.cos(a) * .045)) for a in [i / 18 * 2 * math.pi for i in range(19)]], [.0062] * 19, dourado, W, 7, contorno=.4)
        ex, ez = s * .078, CABECA.z + .002
        pts = []
        for i in range(25):
            a = i / 24 * 2 * math.pi
            x = math.copysign(abs(math.cos(a)) ** .75, math.cos(a)) * .064; z = math.copysign(abs(math.sin(a)) ** .75, math.sin(a)) * .054
            h = alvo.ray_cast(Vector((ex + x, -1, ez + z)), Vector((0, 1, 0)))
            y = (h[0].y if h[0] else -.12) - .02
            pts.append(Vector((ex + x, min(y, -.13 if abs(x * s) < .05 else y), ez + z)))
        m.caminho(pts, [.0072] * 25, cor('#1c1417'), W, 7, contorno=.35)
        m.caminho([(s * .142, -.15, ez + .012), (s * .178, -.09, ez + .012), (s * .196, .0, ez + .006)], [.0065] * 3, cor('#1c1417'), W, 6, contorno=.3)
    m.caminho([(-.016, -.226, CABECA.z + .01), (0, -.233, CABECA.z + .017), (.016, -.226, CABECA.z + .01)], [.0065] * 3, cor('#1c1417'), W, 6, contorno=.3)
    m.esticar(0, (0, .0, 1.56), (1.13, 1.13, 1.13), lambda w: 'head' in w)
    # regata curta
    pano, gola = cor('#fff3df'), cor('#e2452f')

    def torso(z, rx, ry, k, dy=0): return ((0, .032 + dy, z), X, Y, rx, ry, k, w_tronco)
    m.tubo([torso(.9, .15, .118, pele), torso(1.0, .138, .106, pele), torso(1.07, .13, .1, pele), torso(1.14, .136, .102, pele), torso(1.17, .14, .105, pele)], 24, False, False)
    m.tubo([torso(1.135, .13, .1, cor('#c9b79c')), torso(1.122, .153, .118, gola), torso(1.145, .155, .12, gola), torso(1.155, .152, .118, pano), torso(1.23, .163, .126, pano, -.004), torso(1.3, .175, .136, pano, -.008), torso(1.36, .168, .124, pano, -.002), torso(1.405, .132, .1, pano), torso(1.425, .118, .092, gola), torso(1.415, .1, .08, pele)], 26, False, True)
    m.tubo([torso(1.38, .15, .105, pele), torso(1.42, .15, .095, pele), torso(1.455, .11, .08, pele), torso(1.48, .07, .066, pele)], 22, False, True)
    for s in (1, -1):
        W2 = w_braco(s)
        m.caminho([(s * .098, -.082, 1.36), (s * .108, -.05, 1.44), (s * .112, .03, 1.474), (s * .108, .1, 1.44), (s * .095, .125, 1.36)], [.021, .02, .019, .02, .021], pano, w_tronco, 8, achata=.55)
        m.bola((s * .165, .06, 1.436), (.066, .06, .06), pele, W2, 14, 9)
        braco(m, s, pele, .16)
        mao(m, s, pele, aro)
        # calça cargo larga, camuflagem pintada
        Wp = w_perna(s); base, a, b2 = cor('#c9a468'), cor('#8d6f3c'), cor('#e6cd98')

        def camu(p):
            n = ruido(p + Vector((s * 3, 0, 0)), 7.5); q = ruido(p + Vector((9, s, 4)), 9)
            return a if n > .16 else (b2 if q > .2 else base)
        aneis = []
        for i in range(27):
            z = .985 - i * .034
            t = i / 26
            r = .112 + .036 * suave(.1, .55, t) - .012 * suave(.6, .85, t)
            r += .0055 * math.sin(i * 1.9) * suave(.3, .5, t) + .011 * math.sin(i * 2.5) * suave(.72, .9, t)
            y = -.019 * suave(.0, .5, t) + .062 * suave(.55, 1, t)
            aneis.append(((s * (.066 + .036 * suave(0, .3, t)), y + .008, z), X, Y, r, r * 1.08, camu, Wp))
        aneis += [((s * .1, .05, .093), X, Y, .075, .08, a, Wp), ((s * .1, .05, .11), X, Y, .055, .06, cor('#4a3a20'), Wp)]
        m.tubo(aneis, 22, True, False)
        for z, d in ((.6, .13), (.535, .04)):
            m.caixa((s * (.232 if d > .1 else .24), -.005, z + (.02 if d > .1 else .125)), (.034, .13, d), b2 if d < .1 else base, Wp)
        tenis(m, s, cor('#23201f'), cor('#fff3df'), cor('#e2452f'), cor('#3a3432'))
    m.tubo([torso(.955, .152, .122, cor('#2b2323')), torso(.955, .165, .132, cor('#2b2323')), torso(1.0, .16, .128, cor('#2b2323')), torso(1.0, .15, .12, cor('#2b2323'))], 24, False, False)
    m.caixa((0, -.098, .978), (.06, .024, .046), dourado, {'pelvis': 1})
    # casaco amarrado na cintura: movimento e cor vistos de costas
    ver = cor('#e2452f'); ver2 = cor('#b5301f')
    m.tubo([torso(1.035, .15, .118, ver2), torso(1.03, .172, .14, ver), torso(.985, .182, .15, ver), torso(.955, .176, .145, ver2)], 24, False, False)
    def onda(z, larg, y):
        aba = suave(1.0, .6, z)
        return ((0, y, z), X, Y, larg, .02, lambda p: misto(ver, ver2, .5 + .5 * math.sin(p.x * 60 + z * 5)), lambda p: {'pelvis': 1 - .45 * aba, 'thigh_l': .45 * aba * suave(-.1, .1, p.x), 'thigh_r': .45 * aba * (1 - suave(-.1, .1, p.x))})
    ini = len(m.v)
    m.tubo([onda(z, l, y) for z, l, y in ((1.0, .13, .15), (.94, .15, .172), (.86, .165, .19), (.77, .17, .2), (.68, .168, .207), (.6, .155, .21), (.575, .14, .21))], 30, quadrado=.6)
    for i in range(ini, len(m.v)):
        p = m.v[i]; q = suave(1.0, .78, p.z)
        m.v[i] = p + Vector((0, q * .016 * math.sin(p.x * 60 + p.z * 5) - p.x * p.x * 1.9, .028 * q * math.cos(p.x * 24)))
    for s in (-1, 1):
        m.caminho([(s * .02, -.13, 1.0), (s * .045, -.165, .93), (s * .06, -.17, .82)], [.024, .03, .034], ver, {'pelvis': 1}, 9, achata=.5)
    m.bola((0, -.138, 1.0), (.034, .026, .03), ver2, {'pelvis': 1}, 10, 7)
    return m


