import '@fontsource/jersey-10/latin-400.css';
import './ui/estilo.css';
import { AJUSTES } from './config/ajustes';
import { ARMAS } from './config/armas';
import { cartaPorId, forcaDa, RARIDADES, SORTE } from './config/cartas';
import { PERSONAGENS, type IdPersonagem } from './config/personagens';
import { gastarCoracoes, ler, salvar } from './dados/progresso';
import { ouvirTeclado, type Comando } from './input/teclado';
import { ouvirToque, type Giro } from './input/toque';
import { Cena, type Estilo } from './render/cena';
import { carregarModelos } from './render/modelos';
import { agir, DT, type Acao, type Evento } from './sim/corrida';
import { Partida, type Efeito, type Ordem } from './sim/partida';
import { velocidadeEm } from './sim/velocidade';
import { icone } from './ui/icones';
import { Loja, type Aba } from './ui/loja';
import { lerPreferencias, salvarPreferencias, type Posicao } from './ui/preferencias';
import type { Clima } from './audio/musica';
import { Som } from './audio/som';

type Tela = 'menu' | 'abertura' | 'loja' | 'correndo' | 'caindo' | 'pausa' | 'cartas' | 'reviver' | 'fim';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const todos = <T extends HTMLElement = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];
const num = (v: number) => Math.floor(v).toLocaleString('pt-BR');

const jogo = el('jogo');
const celular = matchMedia('(pointer: coarse)').matches;
const prefs = lerPreferencias();
const progresso = ler();
await carregarModelos();
const cena = new Cena(el<HTMLCanvasElement>('tela'), celular);
const som = new Som();

let tela: Tela = 'menu';
let partida = novaPartida(1);
let acumulado = 0;
let antes = { x: 0, y: 0, d: 0 };
let ritmo = 1;
let naTela = 0;
let depositado = 0;
let fimDaAbertura = 0;
let giro: Giro = 0;
let voltarPara: Tela = 'menu';
const eventos: Evento[] = [];
const efeitos: Efeito[] = [];
const mouse = { x: 0, y: 0, apertado: false };
/** Joga no lugar da pessoa. Só os testes ligam. */
let robo: ((p: Partida) => void) | null = null;

function novaPartida(seed = crypto.getRandomValues(new Uint32Array(1))[0]!): Partida {
  return new Partida(seed, { arma: progresso.arma, nivelDaArma: progresso.armas[progresso.arma], nivelDasCartas: { ...progresso.cartas }, nivelDaMoto: progresso.moto });
}

// ---------- Telas ----------

function mostrar(nova: Tela): void {
  tela = nova;
  naTela = 0;
  jogo.dataset.tela = nova;
  mouse.apertado = false;
  (document.activeElement as HTMLElement | null)?.blur();
  if (nova !== 'correndo' && nova !== 'caindo' && nova !== 'abertura') { depositar(); mostrarSaldo(); }
}

/** Moedas da corrida vão para a carteira aos poucos: fechar a aba não perde quase nada. */
function depositar(): void {
  progresso.moedas += partida.moedas - depositado;
  depositado = partida.moedas;
  salvar(progresso);
}
function mostrarSaldo(): void {
  todos('[data-saldo]').forEach((b) => { b.textContent = num(progresso[b.dataset.saldo as 'moedas' | 'coracoes']); });
}

function trocarPartida(p: Partida): void {
  cena.base += partida.estado.distancia;
  partida = p;
  depositado = 0;
  acumulado = 0;
  antes = { x: 0, y: 0, d: 0 };
  ritmo = 1;
  cena.reiniciar();
}

/** Do menu, a corrida começa com a gosma pegando o amigo. Nas outras vezes, na hora. */
function correr(): void {
  const daEsquina = tela === 'menu';
  depositar();
  trocarPartida(novaPartida());
  cena.vestir(progresso.personagem, progresso.arma);
  som.acordar();
  ultimoTexto.clear();
  if (daEsquina) {
    fimDaAbertura = cena.comecarAbertura();
    som.pegar();
    mostrar('abertura');
  } else {
    cena.semAbertura();
    mostrar('correndo');
  }
}

function pularAbertura(): void { if (naTela > 0.25) mostrar('correndo'); }

function irParaMenu(): void {
  depositar();
  trocarPartida(novaPartida(1));
  cena.irParaEsquina();
  mostrar('menu');
}

function abrirLoja(aba: Aba = loja.aba): void {
  voltarPara = tela === 'fim' ? 'fim' : 'menu';
  loja.aba = aba;
  mostrar('loja');
  desenharLoja();
  el('prateleira').scrollTop = 0;
}
function desenharLoja(): void {
  todos('[data-aba]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.aba === loja.aba)));
  loja.desenhar();
}
function fecharLoja(): void { if (voltarPara === 'menu') irParaMenu(); else mostrar(voltarPara); }

function pausar(): void { if (tela === 'correndo') mostrar('pausa'); }
function continuar(): void {
  ritmo = 0; // volta aos poucos, para dar tempo de achar o ritmo
  mostrar('correndo');
}

const loja = new Loja(el('prateleira'), progresso, (comprou) => {
  salvar(progresso);
  mostrarSaldo();
  cena.vestir(progresso.personagem, progresso.arma);
  if (comprou) som.comprar();
});

// ---------- Cartas ----------

function oferecerCartas(): void {
  const p = partida;
  el('cartas-titulo').textContent = p.bossMorto ? 'Boss destruído!' : 'O boss fugiu';
  el('cartas-texto').textContent = p.bossMorto ? `Escolha uma carta. A chance de sair uma melhor subiu ${SORTE.bonusPorMatar * 100}%.` : 'Você sobreviveu. Escolha uma carta.';
  el('oferta').innerHTML = p.oferta.map((c, i) => {
    const carta = cartaPorId(c.id), ja = p.quantas(c.id);
    return `<button type="button" class="${c.raridade}" data-carta="${i}" style="--i:${i}"><span class="raridade">${RARIDADES[c.raridade]}</span>${icone(c.id)}<strong>${carta.nome}</strong><span>${carta.efeito(forcaDa(c.id, c.raridade, progresso.cartas[c.id]))}</span>${ja ? `<small>Você já tem ${ja}: os efeitos somam.</small>` : `<small>${carta.historia}</small>`}</button>`;
  }).join('');
  mostrar('cartas');
}
function escolherCarta(i: number): void {
  // Pequena espera: quem estava atirando não escolhe sem querer.
  if (tela !== 'cartas' || naTela < 0.6 || !partida.oferta[i]) return;
  partida.escolherCarta(i);
  som.carta();
  continuar();
}

// ---------- Reviver e fim ----------

function cair(): void { mostrar('caindo'); }

function perguntar(): void {
  const preco = partida.precoParaReviver;
  if (progresso.coracoes < preco) { terminar(); return; }
  el('reviver').innerHTML = `Reviver ${icone('coracao')} ${preco}`;
  el('reviver-texto').textContent = `Você tem ${num(progresso.coracoes)} ${progresso.coracoes === 1 ? 'coração' : 'corações'}.`;
  mostrar('reviver');
}
function reviver(): void {
  if (tela !== 'reviver' || naTela < 0.35 || !gastarCoracoes(progresso, partida.precoParaReviver)) return;
  partida.reviver();
  antes = { x: partida.estado.x, y: 0, d: partida.estado.distancia };
  som.reviver();
  salvar(progresso);
  continuar();
}

const CAUSAS = { batida: 'Batida de frente.', alcancado: 'Dois tropeços seguidos: a corrupção te alcançou.', ataque: 'Um ataque te acertou.' };

function terminar(): void {
  const e = partida.estado, r = progresso.recorde;
  const recorde = Math.floor(e.distancia) > r.distancia;
  r.distancia = Math.max(r.distancia, Math.floor(e.distancia));
  r.mortes = Math.max(r.mortes, partida.mortes);
  r.bosses = Math.max(r.bosses, partida.bossesMortos);
  el('fim-distancia').textContent = `${num(e.distancia)} m`;
  el('fim-causa').textContent = recorde ? 'Novo recorde!' : `${CAUSAS[e.causa ?? 'batida']} Seu recorde é ${num(r.distancia)} m.`;
  el('fim-numeros').innerHTML = ([['Inimigos', partida.mortes], ['Bosses', partida.bossesMortos], ['Moedas', partida.moedas]] as const).map(([k, v]) => `<div><dt>${k}</dt><dd>${num(v)}</dd></div>`).join('');
  mostrar('fim');
}

// ---------- Controles ----------

function acao(a: Acao): void {
  if (tela !== 'correndo') return;
  agir(partida.estado, a, partida.pista, eventos);
  if (import.meta.env.MODE === 'teste') registro.push(a);
}
const registro: string[] = [];

/** Ponto da tela do aparelho para ponto dentro do jogo. */
function noJogo(x: number, y: number): [number, number] {
  if (giro === 90) return [y, innerWidth - x];
  if (giro === -90) return [innerHeight - y, x];
  return [x, y];
}
function atirarEm(x: number, y: number, folga: number, soComAlvo = false): boolean {
  if (tela !== 'correndo') return false;
  const m = cena.mirar(...noJogo(x, y), folga, partida);
  if (soComAlvo && m.alvo === null) return false;
  partida.atirar(m.alvo, m.direcao, efeitos);
  return true;
}

function comando(c: Comando): boolean {
  if (c === 'painel') { el('painel').hidden = !el('painel').hidden; return true; }
  if (c === 'voar') { voar(); return tela === 'correndo'; }
  if (c === 'recarregar') { if (tela === 'correndo') partida.recarregar(efeitos); return tela === 'correndo'; }
  if (c.startsWith('carta')) { escolherCarta(Number(c.slice(5)) - 1); return tela === 'cartas'; }
  if (c === 'pausar') {
    if (tela === 'correndo') pausar(); else if (tela === 'pausa') continuar(); else if (tela === 'loja') fecharLoja(); else return false;
    return true;
  }
  // Um botão em foco responde sozinho ao Espaço e ao Enter.
  if (document.activeElement instanceof HTMLButtonElement || document.activeElement instanceof HTMLInputElement) return false;
  if (tela === 'menu') correr();
  else if (tela === 'abertura') pularAbertura();
  else if (tela === 'fim' && naTela > 0.4) correr();
  else if (tela === 'pausa') continuar();
  else if (tela === 'reviver') reviver();
  return true;
}

function voar(): void {
  if (tela === 'correndo' && !partida.decolar(efeitos) && !partida.estado.voando) som.vazio();
}

// ---------- Tela e preferências ----------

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
  todos('[data-posicao]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.posicao === p)));
  ajustarTela();
}
function escolherPersonagem(id: IdPersonagem): void {
  progresso.personagem = id;
  salvar(progresso);
  todos('[data-personagem]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.personagem === id)));
  cena.vestir(id, progresso.arma);
}
function escolherEstilo(e: Estilo): void {
  prefs.estilo = e;
  salvarPreferencias(prefs);
  cena.mudarEstilo(e);
  jogo.dataset.estilo = e;
  todos('[data-estilo]').forEach((b) => { if (b !== jogo) b.setAttribute('aria-pressed', String(b.dataset.estilo === e)); });
}

function preferir(chave: 'calmo' | 'mudo' | 'semMusica', v: boolean): void {
  prefs[chave] = v;
  cena.calmo = prefs.calmo;
  som.mudo = prefs.mudo;
  som.semMusica = prefs.semMusica;
  if (prefs.mudo) som.ajustarMusica(); else if (navigator.userActivation?.hasBeenActive) som.acordar();
  el<HTMLInputElement>(chave).checked = v;
  salvarPreferencias(prefs);
}

// ---------- Placar ----------

const ultimoTexto = new Map<string, string>();
/** Só mexe na página quando o texto muda de verdade. */
function escrever(id: string, texto: string, html = false): void {
  if (ultimoTexto.get(id) === texto) return;
  ultimoTexto.set(id, texto);
  if (html) el(id).innerHTML = texto; else el(id).textContent = texto;
}
const barraDaFase = document.querySelector<HTMLElement>('#fase-barra i')!;
const barraDaRecarga = document.querySelector<HTMLElement>('#municao .barra i')!;
const NOMES = { obstaculos: 'Obstáculos', horda: 'Horda', boss: 'Boss' } as const;

function placar(d: number): void {
  const p = partida, e = p.estado;
  escrever('distancia', `${num(d)} m`);
  escrever('moedas', num(p.moedas));
  const boss = p.fase === 'boss' && p.boss;
  escrever('fase-nome', e.voando ? 'No céu' : p.fase === 'comemorar' || p.fase === 'cartas' ? '' : `${NOMES[p.fase]}${p.volta ? ` ${p.volta + 1}` : ''}`);
  el('fase-barra').classList.toggle('vida', !!boss);
  el('fase-barra').classList.toggle('bateria', e.voando);
  barraDaFase.style.transform = `scaleX(${e.voando ? Math.max(0, p.bateria) : boss ? Math.max(0, p.boss!.vida / p.boss!.vidaMaxima) : p.andamento})`;
  const a = p.arma;
  escrever('balas', a.pente > 14 ? `<b>${p.balas}</b> / ${a.pente}` : `${'<i class="cheia"></i>'.repeat(p.balas)}${'<i></i>'.repeat(a.pente - p.balas)}`, true);
  el('municao').classList.toggle('recarregando', p.recarga > 0);
  barraDaRecarga.style.transform = `scaleX(${p.recarga > 0 ? 1 - p.recarga / p.recargaTotal : 1})`;
  const v = e.voando, pronta = p.podeVoar;
  const botao = el('veiculo').classList;
  botao.toggle('pronta', pronta);
  botao.toggle('voando', v);
  botao.toggle('fraca', v && p.bateria < 0.22);
  el('veiculo-carga').style.transform = `scaleY(${Math.max(0, p.bateria)})`;
  jogo.classList.toggle('no-ceu', v);
  mostrarOrdem(p.ordem());
  escrever('mao', p.mao.map((c) => `<span class="${c.raridade}${c.id === 'escudo' && e.escudos === 0 || c.id === 'coracao-extra' && e.extras === 0 ? ' gasta' : ''}">${icone(c.id)}</span>`).join(''), true);
  escrever('combo', p.combo > 1 ? `<b>${p.combo}×</b> moedas +${Math.round((p.bonus - 1) * 100)}%` : '', true);
}

const ORDENS = {
  pule: ['Pule', 0, 'W', 'pular'], abaixe: ['Abaixe', 180, 'S', 'abaixar'], suba: ['Suba', 0, 'W', 'desviar'], desca: ['Desça', 180, 'S', 'desviar'],
  esquerda: ['Desvie', -90, 'A', 'desviar'], direita: ['Desvie', 90, 'D', 'desviar'], desvie: ['Desvie', 90, 'A D', 'desviar'],
} as const;
/** Diz o que fazer, com a cor do golpe, e pisca na hora de agir. */
function mostrarOrdem(o: Ordem | null): void {
  const caixa = el('ordem');
  caixa.classList.toggle('ativa', !!o);
  if (!o) return;
  const [texto, giroDaSeta, tecla, cor] = ORDENS[o.fazer];
  if (ultimoTexto.get('ordem') !== o.fazer) {
    ultimoTexto.set('ordem', o.fazer);
    caixa.dataset.cor = cor;
    el('ordem-texto').textContent = texto;
    el('ordem-tecla').textContent = tecla;
    el('ordem-seta').innerHTML = o.fazer === 'desvie' ? `<span style="rotate:-90deg">${icone('seta')}</span><span style="rotate:90deg">${icone('seta')}</span>` : `<span style="rotate:${giroDaSeta}deg">${icone('seta')}</span>`;
  }
  caixa.classList.toggle('ja', o.falta < 0.36);
  el('ordem-tempo').style.transform = `scaleX(${Math.min(1, o.falta / o.aviso)})`;
}

let somDoAnuncio = 0;
/** A música nunca recomeça: só muda de arranjo conforme a cena. */
function climaDaMusica(): Clima {
  if (tela === 'menu' || tela === 'loja') return 'menu';
  if (tela !== 'correndo' && tela !== 'abertura') return 'abafada';
  if (partida.estado.voando) return 'ceu';
  return partida.fase === 'horda' ? 'horda' : partida.fase === 'boss' ? 'boss' : 'corrida';
}
function anunciar(titulo: string, texto: string): void {
  const a = el('anuncio');
  a.innerHTML = `<strong>${titulo}</strong><span>${texto}</span>`;
  a.classList.remove('entra');
  void a.offsetWidth;
  a.classList.add('entra');
  somDoAnuncio++;
}

function reagir(): void {
  for (const ev of eventos) {
    cena.evento(ev, partida.estado);
    if (ev === 'pulou') som.pular(); else if (ev === 'pousou') som.pousar(); else if (ev === 'deslizou') som.deslizar(); else if (ev === 'trocou') som.trocar();
    else if (ev === 'tropecou') som.tropecar(); else if (ev === 'subiu' || ev === 'desceu') som.mudarAltura(ev === 'subiu'); else if (ev === 'escudo' || ev === 'renasceu') som.escudo(); else if (ev === 'morreu') som.morrer();
  }
  for (const f of efeitos) {
    cena.efeito(f);
    switch (f.tipo) {
      case 'fase':
        som.fase(f.fase === 'boss');
        if (f.fase === 'obstaculos') anunciar(partida.volta ? `Volta ${partida.volta + 1}` : 'Corra!', partida.volta ? 'Mais rápido, com mais inimigos' : 'Desvie e suba nas plataformas');
        else if (f.fase === 'horda') anunciar('Horda', 'Atire antes que eles ataquem');
        else anunciar('Boss', 'Derrote-o para ter cartas melhores');
        break;
      case 'decolou': som.decolar(); anunciar('Voando!', celular ? 'Deslize para os quatro lados' : 'W sobe, S desce'); break;
      case 'caiu': som.cair(); anunciar('Moto perdida', 'Continue correndo'); break;
      case 'bateria-acabou': som.semBateria(); anunciar('Sem bateria', 'De volta à rua'); break;
      case 'veiculo-pronto': som.veiculoPronto(); break;
      case 'aviso': som.avisar(f.ataque); break;
      case 'disparo': som.atirar(partida.arma.area > 0); break;
      case 'vazio': if (mouseNovo) som.vazio(); break;
      case 'recarregou': som.recarregou(); break;
      case 'moeda': som.pegarMoeda(); break;
      case 'acerto': som.acertar(); break;
      case 'explosao': som.explodir(); break;
      case 'morte': som.matar(); break;
      case 'boss-morreu': som.bossMorreu(); ritmo = 0.2; break;
      case 'boss-fugiu': anunciar('Ele fugiu', 'Você sobreviveu'); break;
      default:
    }
  }
  if (eventos.includes('morreu')) cair();
  eventos.length = efeitos.length = 0;
  mouseNovo = false;
}
let mouseNovo = false;

// ---------- Quadro a quadro ----------

let ultimo = performance.now();
let quadros = 0, relogio = 0;

function quadro(agora: number): void {
  const dt = Math.min(0.1, Math.max(0, (agora - ultimo) / 1000));
  ultimo = agora;
  naTela += dt;
  cena.medir(dt);
  const e = partida.estado;

  if (tela === 'correndo') {
    if (partida.arma.automatica) {
      const dedo = toques.mirando();
      if (mouse.apertado) atirarEm(mouse.x, mouse.y, 30);
      else if (dedo) atirarEm(dedo.x, dedo.y, 70);
    }
    ritmo = Math.min(1, ritmo + dt / 0.9);
    acumulado += dt * ritmo;
    while (acumulado >= DT) {
      antes = { x: e.x, y: e.y, d: e.distancia };
      robo?.(partida);
      partida.avancar(eventos, efeitos);
      acumulado -= DT;
    }
  }
  if (eventos.length || efeitos.length) reagir();
  if (tela === 'correndo' && partida.fase === 'cartas') oferecerCartas();
  if (tela === 'abertura' && naTela >= fimDaAbertura) mostrar('correndo');
  if (tela === 'caindo' && naTela > 0.85) perguntar();
  if (tela === 'reviver') {
    const k = Math.min(1, naTela / AJUSTES.reviver.segundosParaDecidir);
    el('reviver-barra').style.transform = `scaleX(${k})`;
    escrever('reviver-porcento', `Deletando ${Math.floor(k * 100)}%`);
    if (k >= 1) terminar();
  }

  const parado = tela === 'pausa' || tela === 'cartas' || tela === 'reviver';
  const vitrine = tela === 'menu' || tela === 'abertura' || (tela === 'loja' && voltarPara === 'menu');
  const k = e.vivo ? Math.min(1, acumulado / DT) : 1;
  const x = antes.x + (e.x - antes.x) * k, y = antes.y + (e.y - antes.y) * k, d = antes.d + (e.distancia - antes.d) * k;
  cena.desenhar(partida, x, y, d, parado ? 0 : dt, e.vivo && tela === 'correndo', vitrine);

  if (tela === 'correndo') {
    placar(d);
    if (!celular) {
      const m = cena.mirar(mouse.x, mouse.y, 30, partida);
      el('mira').style.transform = `translate(${mouse.x}px, ${mouse.y}px)`;
      el('mira').classList.toggle('no-alvo', m.dentro);
    }
  }

  som.mudarClima(climaDaMusica(), tela === 'caindo' ? 0.15 : 0.5);

  quadros++; relogio += dt;
  if (relogio >= 0.5) {
    if (!el('painel').hidden) {
      const { calls, triangles } = cena.renderer.info.render;
      el('painel').textContent = `${Math.round(quadros / relogio)} fps · ${velocidadeEm(d).toFixed(1)} m/s · ${calls} desenhos · ${Math.round(triangles / 1000)} mil triângulos · escala ${cena.escalaAtual} · partida ${partida.seed}`;
    }
    quadros = relogio = 0;
  }
}

// ---------- Ligações ----------

ouvirTeclado(acao, comando);
const toques = ouvirToque(jogo, {
  girado: () => giro,
  agir: acao,
  encostar: (x, y) => { mouseNovo = true; return atirarEm(x, y, 46, true); },
  tocar: (x, y) => { mouseNovo = true; atirarEm(x, y, 46); },
});
window.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse') { mouse.x = ev.clientX; mouse.y = ev.clientY; } });
jogo.addEventListener('pointerdown', (ev) => {
  som.acordar();
  if (tela === 'abertura') { pularAbertura(); return; }
  if (ev.pointerType !== 'mouse' || ev.button !== 0 || tela !== 'correndo' || (ev.target as HTMLElement).closest('button')) return;
  ev.preventDefault();
  mouse.x = ev.clientX; mouse.y = ev.clientY;
  mouse.apertado = mouseNovo = true;
  atirarEm(mouse.x, mouse.y, 30);
});
window.addEventListener('pointerup', () => { mouse.apertado = false; });

const clicar = (id: string, fn: () => void) => el(id).addEventListener('click', fn);
clicar('correr', correr);
clicar('de-novo', () => { if (naTela > 0.4) correr(); });
clicar('continuar', continuar);
clicar('recomecar', correr);
clicar('pausar', pausar);
clicar('veiculo', voar);
el('veiculo-icone').innerHTML = icone('moto');
el('veiculo').setAttribute('aria-label', 'Chamar a moto voadora');
clicar('reviver', reviver);
clicar('desistir', terminar);
clicar('abrir-loja', () => abrirLoja());
clicar('fechar-loja', fecharLoja);
todos('[data-loja]').forEach((b) => b.addEventListener('click', () => abrirLoja()));
todos('[data-menu]').forEach((b) => b.addEventListener('click', irParaMenu));
todos('[data-aba]').forEach((b) => b.addEventListener('click', () => { loja.aba = b.dataset.aba as Aba; el('prateleira').scrollTop = 0; desenharLoja(); }));
todos('[data-posicao]').forEach((b) => b.addEventListener('click', () => escolherPosicao(b.dataset.posicao as Posicao)));
el('oferta').addEventListener('click', (ev) => { const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-carta]'); if (b) escolherCarta(Number(b.dataset.carta)); });
el('personagens').innerHTML = PERSONAGENS.map((p) => `<button type="button" data-personagem="${p.id}">${p.nome}</button>`).join('');
todos('[data-personagem]').forEach((b) => b.addEventListener('click', () => escolherPersonagem(b.dataset.personagem as IdPersonagem)));
todos('button[data-estilo]').forEach((b) => b.addEventListener('click', () => escolherEstilo(b.dataset.estilo as Estilo)));
for (const k of ['calmo', 'mudo', 'semMusica'] as const) el(k).addEventListener('change', () => preferir(k, el<HTMLInputElement>(k).checked));
todos('[data-icone]').forEach((s) => { s.outerHTML = icone(s.dataset.icone as 'moeda'); });

document.addEventListener('visibilitychange', () => { if (document.hidden) { pausar(); depositar(); } som.dormir(document.hidden); });
window.addEventListener('blur', pausar);
window.addEventListener('resize', ajustarTela);
window.addEventListener('contextmenu', (ev) => { if (celular || tela === 'correndo') ev.preventDefault(); });

jogo.classList.toggle('celular', celular);
preferir('calmo', prefs.calmo);
preferir('mudo', prefs.mudo);
preferir('semMusica', prefs.semMusica);
escolherPersonagem(progresso.personagem);
escolherPosicao(prefs.posicao);
escolherEstilo(prefs.estilo);
mostrar('menu');
cena.renderer.setAnimationLoop(quadro);

// Só para os testes automáticos: fica fora da versão publicada.
if (import.meta.env.MODE === 'teste') {
  const { JogadorRobo } = await import('./sim/jogador-robo');
  Object.assign(window, { __jogo: {
    get tela() { return tela; }, get giro() { return giro; }, get partida() { return partida; }, get anuncios() { return somDoAnuncio; },
    progresso, registro, ARMAS, renderer: cena.renderer,
    desenharLoja, mostrarSaldo, mirar: (x: number, y: number, f: number) => cena.mirar(x, y, f, partida),
    /** Começa uma partida escolhida; o robô joga até `parar` devolver true, num instante. */
    ate(seed: number, parar: (p: Partida) => boolean, pontaria = 0.7, continuarSozinho = true) {
      correr();
      cena.semAbertura();
      mostrar('correndo');
      partida = novaPartida(seed);
      const r = new JogadorRobo(pontaria);
      const ev: Evento[] = [], ef: Efeito[] = [];
      while (partida.estado.vivo && !parar(partida)) { r.jogar(partida, ev, ef); partida.avancar(ev, ef); ev.length = ef.length = 0; }
      antes = { x: partida.estado.x, y: partida.estado.y, d: partida.estado.distancia };
      robo = continuarSozinho ? (p) => { if (p.fase !== 'cartas') r.jogar(p, eventos, efeitos); } : null;
      return partida.estado.tempo;
    },
    soltarRobo() { robo = null; },
  } });
}
