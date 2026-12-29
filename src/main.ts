import '@fontsource/jersey-10/latin-400.css';
import './ui/estilo.css';
import { Cena } from './render/cena';
import { agir, avancar, DT, estadoInicial, type Acao, type Evento } from './sim/corrida';
import { Pista } from './sim/pista';
import { velocidadeEm } from './sim/velocidade';
import { ouvirTeclado, type Comando } from './input/teclado';
import { ouvirToque } from './input/toque';
import { lerPreferencias, salvarPreferencias, type Posicao } from './ui/preferencias';

type Tela = 'menu' | 'correndo' | 'pausa' | 'fim';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const jogo = el('jogo');
const celular = matchMedia('(pointer: coarse)').matches;
const prefs = lerPreferencias();
const cena = new Cena(el<HTMLCanvasElement>('tela'), celular);

let tela: Tela = 'menu';
let pista = new Pista(0);
let estado = estadoInicial();
let acumulado = 0;
let antes = { x: 0, y: 0, d: 0 };
let ritmo = 1;
let desdeOFim = 0;
let giro: 0 | 90 | -90 = 0;
const eventos: Evento[] = [];
/** Ações marcadas por tempo. Só os testes usam. */
let roteiro: { tempo: number; acao: Acao }[] = [];
const registro: Acao[] = [];

function mostrar(nova: Tela): void {
  tela = nova;
  jogo.dataset.tela = nova;
}

function correr(): void {
  cena.base += estado.distancia;
  estado = estadoInicial();
  pista = new Pista(crypto.getRandomValues(new Uint32Array(1))[0]!);
  roteiro = [];
  acumulado = 0;
  antes = { x: 0, y: 0, d: 0 };
  ritmo = 1;
  cena.reiniciar();
  (document.activeElement as HTMLElement | null)?.blur();
  mostrar('correndo');
}

function pausar(): void { if (tela === 'correndo') mostrar('pausa'); }
function continuar(): void {
  ritmo = 0; // volta aos poucos, para dar tempo de achar o ritmo
  (document.activeElement as HTMLElement | null)?.blur();
  mostrar('correndo');
}

function acao(a: Acao): void {
  if (tela !== 'correndo') return;
  agir(estado, a, pista, eventos);
  if (import.meta.env.MODE === 'teste') registro.push(a);
}

function comando(c: Comando): boolean {
  if (c === 'painel') { el('painel').hidden = !el('painel').hidden; return true; }
  if (c === 'pausar') {
    if (tela === 'correndo') pausar(); else if (tela === 'pausa') continuar(); else return false;
    return true;
  }
  // Um botão em foco responde sozinho ao Espaço e ao Enter.
  if (document.activeElement instanceof HTMLButtonElement || document.activeElement instanceof HTMLInputElement) return false;
  if (tela === 'menu') correr();
  else if (tela === 'fim' && desdeOFim > 0.35) correr();
  else if (tela === 'pausa') continuar();
  return true;
}

/** No celular, a pessoa escolhe a posição. Se o aparelho não acompanhar, giramos o jogo. */
function ajustarTela(): void {
  const l = innerWidth, a = innerHeight;
  const deitado = l > a;
  giro = !celular || deitado === (prefs.posicao === 'deitado') ? 0 : deitado ? -90 : 90;
  const [largura, altura] = giro ? [a, l] : [l, a];
  jogo.style.width = `${largura}px`;
  jogo.style.height = `${altura}px`;
  jogo.style.transform = giro === 90 ? `translateX(${l}px) rotate(90deg)` : giro === -90 ? `translateY(${a}px) rotate(-90deg)` : '';
  jogo.classList.toggle('estreito', largura < 620);
  jogo.classList.toggle('baixo', altura < 480);
  cena.redimensionar(largura, altura);
}

function escolherPosicao(p: Posicao): void {
  prefs.posicao = p;
  salvarPreferencias(prefs);
  document.querySelectorAll<HTMLButtonElement>('[data-posicao]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.posicao === p)));
  ajustarTela();
}

function definirCalmo(v: boolean): void {
  prefs.calmo = cena.calmo = v;
  salvarPreferencias(prefs);
  document.querySelectorAll<HTMLInputElement>('[data-calmo]').forEach((c) => { c.checked = v; });
}

function terminar(): void {
  desdeOFim = 0;
  el('fim-distancia').textContent = `${Math.floor(estado.distancia).toLocaleString('pt-BR')} m`;
  el('fim-causa').textContent = estado.causa === 'alcancado' ? 'Dois tropeços seguidos: a corrupção te alcançou.' : 'Batida de frente.';
  mostrar('fim');
}

let ultimo = performance.now();
let quadros = 0, relogio = 0;
function quadro(agora: number): void {
  const dt = Math.min(0.1, Math.max(0, (agora - ultimo) / 1000));
  ultimo = agora;
  desdeOFim += dt;
  cena.medir(dt);

  if (tela === 'correndo' || tela === 'menu') {
    ritmo = Math.min(1, ritmo + dt / 0.9);
    acumulado += dt * ritmo;
    if (tela === 'correndo') pista.garantirAte(estado.distancia + 220);
    while (acumulado >= DT) {
      antes = { x: estado.x, y: estado.y, d: estado.distancia };
      while (roteiro[0] && roteiro[0].tempo <= estado.tempo + 1e-9) agir(estado, roteiro.shift()!.acao, pista, eventos);
      avancar(estado, pista, eventos);
      acumulado -= DT;
    }
  }
  for (const ev of eventos) cena.evento(ev, estado);
  if (eventos.includes('morreu')) terminar();
  eventos.length = 0;

  const parado = tela === 'pausa';
  const k = estado.vivo ? acumulado / DT : 1;
  const d = antes.d + (estado.distancia - antes.d) * k;
  cena.desenhar(estado, pista, antes.x + (estado.x - antes.x) * k, antes.y + (estado.y - antes.y) * k, d, parado ? 0 : dt, estado.vivo && !parado, tela === 'menu');
  if (tela === 'correndo') el('distancia').textContent = `${Math.floor(d).toLocaleString('pt-BR')} m`;

  quadros++; relogio += dt;
  if (relogio >= 0.5) {
    if (!el('painel').hidden) {
      const { calls, triangles } = cena.renderer.info.render;
      el('painel').textContent = `${Math.round(quadros / relogio)} fps · ${velocidadeEm(d).toFixed(1)} m/s · ${calls} desenhos · ${Math.round(triangles / 1000)} mil triângulos · escala ${cena.escalaAtual} · pista ${pista.seed}`;
    }
    quadros = relogio = 0;
  }
}

ouvirTeclado(acao, comando);
ouvirToque(jogo, () => giro, acao);
el('correr').addEventListener('click', correr);
el('de-novo').addEventListener('click', () => { if (desdeOFim > 0.35) correr(); });
el('continuar').addEventListener('click', continuar);
el('recomecar').addEventListener('click', correr);
el('pausar').addEventListener('click', pausar);
document.querySelectorAll<HTMLButtonElement>('[data-posicao]').forEach((b) => b.addEventListener('click', () => escolherPosicao(b.dataset.posicao as Posicao)));
document.querySelectorAll<HTMLInputElement>('[data-calmo]').forEach((c) => c.addEventListener('change', () => definirCalmo(c.checked)));
document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(); });
window.addEventListener('blur', pausar);
window.addEventListener('resize', ajustarTela);
window.addEventListener('contextmenu', (ev) => { if (celular) ev.preventDefault(); });

jogo.classList.toggle('celular', celular);
definirCalmo(prefs.calmo);
escolherPosicao(prefs.posicao);
mostrar('menu');
cena.renderer.setAnimationLoop(quadro);

// Só para os testes automáticos: fica fora da versão publicada.
if (import.meta.env.MODE === 'teste') {
  const { atravessar } = await import('./sim/robo');
  Object.assign(window, { __jogo: {
    get estado() { return estado; }, get tela() { return tela; }, get pista() { return pista; }, get giro() { return giro; },
    renderer: cena.renderer, registro,
    correrCom(seed: number) { correr(); pista = new Pista(seed); },
    /** O robô joga até `ate`; a parte antes de `de` passa num instante. */
    robo(seed: number, de: number, ate: number) {
      const acoes = atravessar(new Pista(seed), ate).acoes;
      this.correrCom(seed);
      pista.garantirAte(de + 220);
      while (estado.vivo && estado.distancia < de) {
        while (acoes[0] && acoes[0].tempo <= estado.tempo + 1e-9) agir(estado, acoes.shift()!.acao, pista, []);
        avancar(estado, pista, []);
      }
      antes = { x: estado.x, y: estado.y, d: estado.distancia };
      roteiro = acoes;
    },
  } });
}
