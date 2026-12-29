"""As três armas. O cano aponta para -Y (frente do personagem) e a mão segura na origem."""
from mathutils import Vector
from malha import Malha, cor, misto

X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
W = {'root': 1}
FERRO, ESCURO, CREME, LARANJA, AMARELO, VERDE = (cor(c) for c in ('#4b4a55', '#24212a', '#f2e6cd', '#ff5a1f', '#ffb81f', '#2fa58e'))


def cano(m, y0, y1, r, z, k, seg=14, boca=True):
    m.tubo([((0, y, z), X, Z, rr, rr, k, W) for y, rr in ((y0, r * .8), (y0 - .01, r), (y1 + .01, r), (y1, r * .88))], seg)
    if boca: m.tubo([((0, y1 - .001, z), X, Z, r * .6, r * .6, ESCURO, W), ((0, y1 - .004, z), X, Z, r * .55, r * .55, ESCURO, W)], seg, contorno=0)


def punho(m, k, alt=.17):
    e = (X, Vector((0, 1, -.28)).normalized(), Vector((0, .28, 1)).normalized())
    m.caixa((0, .012, -.045), (.052, .075, alt), k, W, e)


def pistola():
    m = Malha(); punho(m, ESCURO)
    m.caixa((0, -.09, .068), (.07, .33, .085), CREME, W)
    m.caixa((0, -.1, .118), (.05, .26, .03), LARANJA, W)
    m.caixa((0, -.05, .022), (.054, .2, .03), FERRO, W)
    cano(m, -.24, -.31, .034, .072, FERRO)
    m.caminho([(0, -.03, .01), (0, -.075, -.03), (0, -.11, .008)], [.008] * 3, FERRO, W, 6)
    for i in range(3): m.caixa((0, .03 - i * .024, .072), (.076, .009, .06), FERRO, W)
    return m


def rajada():
    m = Malha(); punho(m, ESCURO)
    m.caixa((0, -.12, .075), (.09, .46, .11), FERRO, W)
    m.caixa((0, .16, .06), (.05, .2, .06), CREME, W); m.caixa((0, .25, .04), (.06, .035, .13), CREME, W)
    m.caixa((0, -.2, -.05), (.05, .085, .2), LARANJA, W, (X, Vector((0, 1, .22)).normalized(), Vector((0, -.22, 1)).normalized()))
    for x in (-.026, .026):
        m.tubo([((x, y, .085), X, Z, .02, .02, ESCURO, W) for y in (-.3, -.5)], 10)
    m.tubo([((0, y, .085), X, Z, .056, .04, CREME, W) for y in (-.3, -.31, -.42, -.43)], 14)
    m.caixa((0, -.07, .148), (.03, .2, .035), AMARELO, W)
    return m


def canhao():
    m = Malha(); punho(m, ESCURO)
    m.tubo([((0, y, .1), X, Z, r, r, k, W) for y, r, k in ((.2, .05, FERRO), (.19, .075, FERRO), (.05, .085, FERRO), (.04, .1, VERDE), (-.16, .11, VERDE), (-.17, .09, FERRO), (-.27, .09, FERRO), (-.28, .115, CREME), (-.4, .145, CREME), (-.42, .14, CREME), (-.42, .11, ESCURO), (-.33, .08, LARANJA))], 18)
    for y in (0, -.06, -.12): m.tubo([((0, yy, .1), X, Z, .118, .118, AMARELO, W) for yy in (y + .008, y - .008)], 18)
    m.caminho([(.05, .15, .15), (.1, .06, .23), (.08, -.12, .24), (.05, -.24, .17)], [.014] * 4, LARANJA, W, 7)
    return m


ARMAS = {'pistola': pistola, 'rajada': rajada, 'canhao': canhao}
