import '@fontsource/jersey-10/latin-400.css';
import './ui/estilo.css';
import { AJUSTES } from './config/ajustes';
import { ARMAS } from './config/armas';
import { cartaPorId, forcaDa, RARIDADES, SORTE } from './config/cartas';
import { avaliarAparelho, descer, NOME_DA_QUALIDADE, type Qualidade } from './config/graficos';
import { personagemPorId, PERSONAGENS, precoDoResgate, type IdPersonagem } from './config/personagens';
import { escolherPrimeiro, gastarCoracoes, gastarMoto, jaEscolheu, ler, resgatar, salvar } from './dados/progresso';
import { ehAdm } from './config/adm';
import { FIREBASE } from './config/conta';
import type { IdNaPista } from './config/itens';
import { Conta, temConta } from './dados/conta';
import { pegarVez } from './dados/vez';
import { encher, lerTeste, salvarTeste } from './dados/teste';
import { ouvirTeclado, type Comando } from './input/teclado';
import { ouvirToque, type Giro } from './input/toque';
import { Cena } from './render/cena';
import { carregarModelos } from './render/modelos';
import { agir, DT, type Acao, type Evento } from './sim/corrida';
import { Partida, type Efeito, type Ordem } from './sim/partida';
import { Treino } from './sim/treino';
import { velocidadeEm } from './sim/velocidade';
import { Configuracoes, type Secao } from './ui/configuracoes';
import type { Nuvem, Placar } from './nuvem/tipos';
import { TelaDaConta } from './ui/conta';
import { coroa, icone } from './ui/icones';
import { aoMudarInstalacao, blocoDeInstalar, conferirVersao, guardarNoAparelho, instalar } from './ui/instalar';
import { TelaDaLicao } from './ui/licao';
import { Loja, type Aba } from './ui/loja';
import { lerPreferencias, salvarPreferencias, type Preferencias } from './ui/preferencias';
import { TelaDoRanking } from './ui/ranking';
import type { Clima } from './audio/musica';
import { Som } from './audio/som';

type Tela = 'escolha' | 'config' | 'conta' | 'ranking' | 'menu' | 'abertura' | 'loja' | 'personagens' | 'correndo' | 'caindo' | 'pausa' | 'cartas' | 'reviver' | 'fim' | 'formado';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const todos = <T extends HTMLElement = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];
const num = (v: number) => Math.floor(v).toLocaleString('pt-BR');

const jogo = el('jogo');
const celular = matchMedia('(pointer: coarse)').matches;
const prefs = lerPreferencias();
/** O jogo terminou de montar. */
let pronto = false;
/** Aviso por cima de tudo, com um botão. */
function avisoDeAba(titulo: string, texto: string): Promise<void> {
  const s = document.createElement('section');
  s.className = 'painel centro falha outra-aba';
  s.setAttribute('role', 'alert');
  s.innerHTML = `<h2>${titulo}</h2><p>${texto}</p><button type="button" class="principal">Jogar aqui</button>`;
  jogo.append(s);
  // Antes de o jogo montar, a área dele ainda não tem tamanho.
  if (!pronto) jogo.style.inset = '0';
  return new Promise((ok) => { s.querySelector('button')!.addEventListener('click', () => { s.remove(); jogo.style.removeProperty('inset'); ok(); }); });
}
await pegarVez({
  ocupada: () => pronto && (['abertura', 'correndo', 'caindo', 'pausa', 'cartas', 'reviver'].includes(tela) || (tela === 'config' && voltarDaConfig === 'pausa')),
  ceder: () => {
    if (pronto) {
      encerrar();
      salvar(real);
      conta.parar();
      cena.renderer.setAnimationLoop(null);
      som.dormir(true);
    }
    void avisoDeAba('O jogo continuou em outra aba', 'Seu progresso está salvo. Só uma aba joga por vez, para nada se misturar.').then(() => location.reload());
  },
  perguntar: () => avisoDeAba('Tem uma corrida em outra aba', 'Só uma aba joga por vez. Se continuar aqui, a corrida de lá termina e as moedas dela são salvas.'),
});
/** O progresso de verdade. O jogo usa `progresso`, que no modo teste do ADM aponta para outro. */
const real = ler();
let progresso = real;
/** Sem 3D ou sem os modelos não há jogo: melhor dizer por quê do que deixar a tela vazia. */
function naoAbriu(titulo: string, texto: string): never {
  jogo.style.inset = '0';
  jogo.innerHTML = `<section class="painel centro falha" role="alert"><h2>${titulo}</h2><p>${texto}</p><button type="button" class="principal">Tentar de novo</button></section>`;
  jogo.querySelector('button')!.addEventListener('click', () => location.reload());
  throw new Error(titulo);
}
if (!document.createElement('canvas').getContext('webgl2')) naoAbriu('Sem 3D neste navegador', 'O jogo precisa de WebGL 2. Atualize o navegador ou ligue a aceleração de hardware nas configurações dele.');
await carregarModelos().catch(() => naoAbriu('O jogo não carregou', 'Confira a conexão e tente de novo.'));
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
/** Tutorial em andamento. */
let treino: Treino | null = null;
/** Tutorial ou modo teste: moedas, recordes e ranking ficam de fora. */
let semValor = false;
/** Joga no lugar da pessoa. Só os testes ligam. */
let robo: ((p: Partida) => void) | null = null;

function novaPartida(seed = crypto.getRandomValues(new Uint32Array(1))[0]!): Partida {
  return new Partida(seed, { arma: progresso.arma, nivelDaArma: progresso.armas[progresso.arma], nivelDasCartas: { ...progresso.cartas }, nivelDaMoto: progresso.moto, nivelDosItens: { ...progresso.itens }, vantagem: personagemPorId(progresso.personagem).vantagem });
}

// ---------- Conta ----------

/** Uma vez só, e só quando precisa: quem joga sem conta nunca baixa o serviço de contas. */
let nuvem: Promise<Nuvem> | null = null;
async function criarNuvem(): Promise<Nuvem> {
  if (import.meta.env.MODE === 'teste') { const { NuvemDeMentira } = await import('./nuvem/memoria'); return new NuvemDeMentira(); }
  const { NuvemFirebase } = await import('./nuvem/firebase');
  return new NuvemFirebase(FIREBASE!);
}
function ligarNuvem(): Promise<Nuvem> {
  nuvem ??= criarNuvem().then((n) => { conta.ligar(n); return n; }).catch((e: unknown) => { nuvem = null; throw e; });
  return nuvem;
}
// Na prévia de arquivo único a rede é bloqueada: nem oferece.
const comNuvem = import.meta.env.MODE === 'teste' || (import.meta.env.MODE !== 'unico' && FIREBASE !== null) ? ligarNuvem : null;

const conta = new Conta(real, () => salvar(real), (trocou) => {
  conferirAdm();
  if (trocou) { mostrarSaldo(); desenharPersonagens(); if (tela !== 'correndo' && tela !== 'caindo') cena.vestir(progresso.personagem, progresso.arma); if (tela === 'loja') loja.desenhar(); }
  ranking.esquecer();
  desenharAtalho();
  if (tela === 'conta') { if (conta.estado === 'fora' && !jaEscolheu(progresso)) voltarAoMenu(); else telaDaConta.desenhar(); }
});
/** Salva no aparelho e avisa a conta, que manda para o servidor quando puder. */
function guardar(): void {
  if (testando()) { encher(progresso); salvarTeste(teste); } else { salvar(real); conta.mexeu(); }
}

// ---------- Modo teste do ADM ----------

const teste = lerTeste();
const testando = () => progresso !== real;
function usarProgresso(ligar: boolean): void {
  progresso = ligar ? teste.progresso : real;
  semValor = ligar;
  mostrarSaldo();
  desenharPersonagens();
  if (jaEscolheu(progresso)) cena.vestir(progresso.personagem, progresso.arma);
  if (tela === 'loja') loja.desenhar();
}
/** Só liga com a conta do dono aberta de verdade, e nunca no meio de uma corrida. */
function conferirAdm(): void {
  if (!['menu', 'conta', 'ranking', 'loja', 'personagens', 'escolha'].includes(tela)) return;
  const deve = teste.ligado && conta.estado === 'dentro' && ehAdm(conta.uid);
  if (deve === testando()) return;
  usarProgresso(deve);
  if (tela === 'escolha' && jaEscolheu(progresso)) mostrar('menu');
}
function trocarTeste(): void {
  teste.ligado = !teste.ligado;
  salvarTeste(teste);
  conferirAdm();
}

const telaDaConta = new TelaDaConta(el('dados-da-conta'), conta, comNuvem, { ligado: testando, trocar: trocarTeste });
const ranking = new TelaDoRanking(el('classificacao'), conta, comNuvem);
function desenharAtalho(): void { el('abrir-conta').innerHTML = conta.perfil ? `${conta.perfil.apelido.replace(/\W/g, '')}${ehAdm(conta.uid) ? coroa() : ''}` : conta.estado === 'fora' ? 'Entrar' : 'Conta'; }
function abrirConta(): void { mostrar('conta'); void telaDaConta.abrir(); }
/** Quem entrou numa conta nova pode sair daqui sem ter escolhido personagem. */
function voltarAoMenu(): void {
  if (jaEscolheu(progresso)) { mostrar('menu'); return; }
  considerar('menino');
  mostrar('escolha');
}
function abrirRanking(p: Placar = ranking.placar): void {
  if (tela !== 'ranking') mostrar('ranking');
  todos('[data-placar]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.placar === p)));
  el('classificacao').scrollTop = 0;
  void ranking.abrir(p);
}

// ---------- Telas ----------

function mostrar(nova: Tela): void {
  tela = nova;
  naTela = 0;
  jogo.dataset.tela = nova;
  mouse.apertado = false;
  (document.activeElement as HTMLElement | null)?.blur();
  if (nova !== 'correndo' && nova !== 'caindo' && nova !== 'abertura') { depositar(); mostrarSaldo(); }
  if (nova === 'menu') { conferirAdm(); conferirVersao(); }
}

/** Moedas da corrida vão para a carteira aos poucos: fechar a aba não perde quase nada. */
function depositar(): void {
  if (semValor) { if (testando()) salvarTeste(teste); return; }
  progresso.moedas += partida.moedas - depositado;
  depositado = partida.moedas;
  salvar(progresso);
  if (partida.estado.tempo > 0 && !encerrada) conta.andamento(partida, progresso.personagem);
}
const quanto = (v: number) => (testando() ? '∞' : num(v));
function mostrarSaldo(): void {
  todos('[data-saldo]').forEach((b) => { b.textContent = quanto(progresso[b.dataset.saldo as 'moedas' | 'coracoes' | 'motos']); });
}

/** A corrida atual já foi para a conta. */
let encerrada = false;
function encerrar(): void {
  if (encerrada) return;
  depositar();
  encerrada = true;
  if (!semValor) conta.terminou();
}

function trocarPartida(p: Partida): void {
  encerrar();
  encerrada = false;
  treino = null;
  semValor = testando();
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
  // Do menu, segue no mapa que já estava na tela; recomeçando, sorteia outro.
  if (!daEsquina) cena.sortearMapa();
  cena.vestir(progresso.personagem, progresso.arma);
  som.acordar();
  ultimoTexto.clear();
  vidasNoAuge = 0;
  if (daEsquina) {
    fimDaAbertura = cena.comecarAbertura();
    som.pegar();
    mostrar('abertura');
  } else {
    cena.semAbertura();
    mostrar('correndo');
  }
}

/** Primeira vez de quem ainda não conhece o jogo, ou quando a pessoa pede. */
function comecarTutorial(): void {
  trocarPartida(new Partida(7, { arma: 'pistola', nivelDaArma: 1, nivelDasCartas: real.cartas, treino: true }));
  treino = new Treino(partida);
  semValor = true;
  cena.sortearMapa();
  cena.semAbertura();
  cena.vestir(progresso.personagem, progresso.arma);
  som.acordar();
  ultimoTexto.clear();
  vidasNoAuge = 0;
  mostrar('correndo');
}
function sairDoTutorial(formou: boolean): void {
  prefs.tutorial = true;
  salvarPreferencias(prefs);
  if (!formou) { irParaMenu(); return; }
  desenharConvite();
  som.carta();
  mostrar('formado');
}
function desenharConvite(): void { el('convite').innerHTML = blocoDeInstalar(); }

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
function fecharLoja(): void { if (voltarPara === 'menu') { desenharPersonagens(); mostrar('menu'); } else mostrar(voltarPara); }

function pausar(): void { if (tela === 'correndo') mostrar('pausa'); }
function continuar(): void {
  ritmo = 0; // volta aos poucos, para dar tempo de achar o ritmo
  mostrar('correndo');
}

const loja = new Loja(el('prateleira'), () => progresso, testando, (comprou) => {
  guardar();
  mostrarSaldo();
  desenharPersonagens();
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
    return `<button type="button" class="${c.raridade}" data-carta="${i}" style="--i:${i}"><span class="raridade">${RARIDADES[c.raridade]}</span>${icone(c.id)}<strong>${carta.nome}</strong><span>${carta.efeito(forcaDa(c.id, c.raridade, progresso.cartas[c.id]), progresso.cartas[c.id], c.raridade)}</span>${ja ? `<small>Você já tem ${ja}: os efeitos somam.</small>` : `<small>${carta.historia}</small>`}</button>`;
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
  el('reviver-texto').textContent = `Você tem ${quanto(progresso.coracoes)} ${progresso.coracoes === 1 ? 'coração' : 'corações'}.`;
  mostrar('reviver');
}
function reviver(): void {
  if (tela !== 'reviver' || naTela < 0.35 || !gastarCoracoes(progresso, partida.precoParaReviver)) return;
  partida.reviver();
  antes = { x: partida.estado.x, y: 0, d: partida.estado.distancia };
  som.reviver();
  guardar();
  continuar();
}

const CAUSAS = { batida: 'Batida de frente.', alcancado: 'Dois tropeços seguidos: a corrupção te alcançou.', ataque: 'Um ataque te acertou.' };

function terminar(): void {
  const e = partida.estado, r = progresso.recorde;
  const recorde = Math.floor(e.distancia) > r.distancia;
  if (!semValor) {
    r.distancia = Math.max(r.distancia, Math.floor(e.distancia));
    r.mortes = Math.max(r.mortes, partida.mortes);
    r.bosses = Math.max(r.bosses, partida.bossesMortos);
  }
  el('fim-distancia').textContent = `${num(e.distancia)} m`;
  el('fim-causa').textContent = semValor ? 'Modo teste: esta corrida não conta no ranking.' : recorde ? 'Novo recorde!' : `${CAUSAS[e.causa ?? 'batida']} Seu recorde é ${num(r.distancia)} m.`;
  el('fim-numeros').innerHTML = ([['Inimigos', partida.mortes], ['Bosses', partida.bossesMortos], ['Moedas', partida.moedas]] as const).map(([k, v]) => `<div><dt>${k}</dt><dd>${num(v)}</dd></div>`).join('');
  encerrar();
  mostrar('fim');
}

// ---------- Controles ----------

function acao(a: Acao): void {
  if (tela !== 'correndo' || (treino && !treino.aceita(a))) return;
  agir(partida.estado, a, partida.pista, eventos);
  treino?.soltar();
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
  if (treino && treino.licao !== 'atirar') return false;
  partida.atirar(m.alvo, m.direcao, efeitos);
  return true;
}

function comando(c: Comando): boolean {
  if (c === 'painel') { prefs.quadros = !prefs.quadros; aplicar('quadros'); return true; }
  if (c === 'moto') { chamarMoto(); return tela === 'correndo'; }
  if (c === 'recarregar') { if (tela === 'correndo') partida.recarregar(efeitos); return tela === 'correndo'; }
  if (c.startsWith('carta')) { escolherCarta(Number(c.slice(5)) - 1); return tela === 'cartas'; }
  if (c === 'pausar') {
    if (tela === 'correndo') pausar(); else if (tela === 'pausa') continuar(); else if (tela === 'loja') fecharLoja(); else if (tela === 'personagens') fecharPersonagens(); else if (tela === 'config') fecharConfig(); else if (tela === 'conta' || tela === 'ranking') voltarAoMenu(); else if (tela === 'formado') irParaMenu(); else return false;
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

function chamarMoto(): void {
  if (tela !== 'correndo' || partida.estado.voando || partida.estado.moto) return;
  if (treino) { if (treino.licao === 'moto') partida.montar(efeitos); return; }
  if (progresso.motos < 1) { som.vazio(); anunciar('Sem moto', 'Compre mais na loja'); return; }
  if (!partida.podeMontar) { som.vazio(); return; }
  gastarMoto(progresso);
  guardar();
  partida.montar(efeitos);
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
/** Quem está em destaque na tela de personagens. Pode ser alguém que ainda está preso. */
let emDestaque: IdPersonagem = 'menino';
function abrirPersonagens(): void {
  emDestaque = progresso.personagem;
  mostrar('personagens');
  desenharPersonagens();
}
function fecharPersonagens(): void { cena.vestir(progresso.personagem, progresso.arma); mostrar('menu'); }
/** Quem é seu já fica escolhido; quem está preso aparece com o preço do resgate. */
function escolherPersonagem(id: IdPersonagem): void {
  emDestaque = id;
  if (progresso.personagens[id] && progresso.personagem !== id) { progresso.personagem = id; guardar(); }
  cena.vestir(id, progresso.arma);
  desenharPersonagens();
  el('personagens').querySelector<HTMLElement>(`[data-personagem="${id}"]`)?.focus({ preventScroll: true });
}
function resgatarDestaque(): void {
  if (!resgatar(progresso, emDestaque)) return;
  som.comprar();
  mostrarSaldo();
  // Quem acabou de ser solto já sai correndo.
  escolherPersonagem(emDestaque);
  guardar();
}
function desenharPersonagens(): void {
  if (tela !== 'personagens') return;
  el('personagens').innerHTML = PERSONAGENS.map((p) => {
    const livre = progresso.personagens[p.id], usa = livre && progresso.personagem === p.id;
    return `<button type="button" data-personagem="${p.id}" class="${livre ? '' : 'preso'}" aria-pressed="${emDestaque === p.id}" aria-label="${p.nome}${livre ? '' : ', preso'}"><span class="rosto">${icone(p.id)}</span><strong>${p.nome}</strong>${usa ? '<i>Em uso</i>' : livre ? '' : icone('cadeado')}</button>`;
  }).join('');
  const p = personagemPorId(emDestaque), r = precoDoResgate(p.id), livre = progresso.personagens[p.id];
  const fm = r.moedas - progresso.moedas, fc = r.coracoes - progresso.coracoes;
  const falta = [fm > 0 ? `${num(fm)} ${fm === 1 ? 'moeda' : 'moedas'}` : '', fc > 0 ? `${num(fc)} ${fc === 1 ? 'coração' : 'corações'}` : ''].filter(Boolean).join(' e ');
  el('ficha').innerHTML = `<h3>${p.nome}</h3><span class="selo ${p.raridade}">${r.nome}</span><p><b>${p.vantagem.nome}.</b> ${p.vantagem.texto}.</p>${livre ? '' : `<button type="button" id="resgatar" class="comprar" aria-disabled="${!!falta}"><span>Resgatar</span><b>${icone('moeda')}${num(r.moedas)}</b><b class="vidas">${icone('coracao')}${num(r.coracoes)}</b></button>${falta ? `<small>Faltam ${falta}</small>` : ''}`}`;
}

/** Primeiro acesso: um personagem de graça, o outro fica para resgatar. */
let candidato: IdPersonagem = 'menino';
function considerar(id: IdPersonagem): void {
  candidato = id;
  cena.vestir(id, progresso.arma);
  todos('[data-primeiro]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.primeiro === id)));
  const p = personagemPorId(id);
  el('confirmar-escolha').textContent = `Começar com ${p.artigo} ${p.nome}`;
}
function confirmarEscolha(): void {
  if (tela !== 'escolha' || !escolherPrimeiro(progresso, candidato)) return;
  guardar();
  som.acordar();
  som.carta();
  desenharPersonagens();
  if (prefs.tutorial) mostrar('menu'); else comecarTutorial();
}

// ---------- Configurações ----------

const aparelho = { placa: cena.placa, memoria: (navigator as { deviceMemory?: number }).deviceMemory ?? 8, nucleos: navigator.hardwareConcurrency || 4, celular };
/** Nível em uso. No automático, parte do que já foi medido aqui ou de um palpite pelo aparelho. */
let nivel: Qualidade = prefs.grafico === 'auto' ? prefs.medido ?? avaliarAparelho(aparelho) : prefs.grafico;
function usarNivel(q: Qualidade): void {
  nivel = q;
  if (prefs.grafico === 'auto') { prefs.medido = q; salvarPreferencias(prefs); }
  cena.definirQualidade(q);
  medicao.quadros = medicao.tempo = 0;
}
/** No menu, com tudo parado, dá para medir sem atrapalhar ninguém. Só desce: subir sozinho causaria vai e volta. */
const medicao = { quadros: 0, tempo: 0, engasgou: false };
function medirAparelho(dt: number): void {
  if (prefs.grafico !== 'auto' || nivel === 'baixo' || document.hidden) return;
  if (cena.sufocado) medicao.engasgou = true;
  if (tela !== 'menu' && tela !== 'escolha') return;
  if (medicao.engasgou) { medicao.engasgou = false; usarNivel(descer(nivel)); return; }
  if (naTela < 1.2 || dt >= 0.1 && medicao.quadros < 3) return;
  medicao.quadros++; medicao.tempo += dt;
  if (medicao.quadros >= 50 || medicao.tempo > 2.5) {
    if (medicao.tempo / medicao.quadros > 1 / 38) usarNivel(descer(nivel));
    medicao.quadros = medicao.tempo = 0;
  }
}

function aplicar(chave?: keyof Preferencias): void {
  cena.calmo = prefs.calmo;
  el('painel').hidden = !prefs.quadros;
  som.comMusica = prefs.musica;
  som.comEfeitos = prefs.efeitos;
  som.ajustarVolumes(prefs.volumeMusica / 100, prefs.volumeEfeitos / 100);
  som.ajustarMusica();
  if (chave && navigator.userActivation?.hasBeenActive) som.acordar();
  if (chave === 'efeitos' || chave === 'volumeEfeitos') som.pegarMoeda();
  if (chave === 'posicao') ajustarTela();
  if (chave === 'grafico') usarNivel(prefs.grafico === 'auto' ? avaliarAparelho(aparelho) : prefs.grafico);
  if (chave) salvarPreferencias(prefs);
}
const configuracoes = new Configuracoes(el('ajustes'), prefs, celular, () => nivel, () => voltarDaConfig === 'menu', aplicar);
let voltarDaConfig: 'menu' | 'pausa' = 'menu';
function abrirConfig(): void {
  voltarDaConfig = tela === 'pausa' ? 'pausa' : 'menu';
  mostrar('config');
  mostrarSecao(configuracoes.secao);
}
function mostrarSecao(s: Secao): void {
  configuracoes.secao = s;
  todos('[data-secao]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.secao === s)));
  configuracoes.desenhar();
  el('ajustes').scrollTop = 0;
}
function fecharConfig(): void { mostrar(voltarDaConfig); }

// ---------- Placar ----------

let vidasNoAuge = 0;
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
  barraDaFase.style.transform = `scaleX(${e.voando ? p.restoDoVoo : boss ? Math.max(0, p.boss!.vida / p.boss!.vidaMaxima) : p.andamento})`;
  const a = p.arma;
  escrever('balas', p.ligado.municao > 0 ? icone('municao') : a.pente > 14 ? `<b>${p.balas}</b> / ${a.pente}` : `${'<i class="cheia"></i>'.repeat(p.balas)}${'<i></i>'.repeat(a.pente - p.balas)}`, true);
  el('municao').classList.toggle('recarregando', p.recarga > 0);
  barraDaRecarga.style.transform = `scaleX(${p.recarga > 0 ? 1 - p.recarga / p.recargaTotal : 1})`;
  const v = e.moto, pronta = p.podeMontar && (!!treino || progresso.motos > 0);
  escrever('veiculo-quantas', treino ? '' : quanto(progresso.motos));
  const botao = el('veiculo').classList;
  botao.toggle('pronta', pronta);
  botao.toggle('ligada', v);
  botao.toggle('fraca', v && p.bateria < 0.22);
  el('veiculo-carga').style.transform = `scaleY(${v ? Math.max(0, p.bateria) : pronta ? 1 : 0})`;
  mostrarOrdem(p.ordem());
  const ligados = ([['ima-forte', p.ligado['ima-forte']], ['municao', p.ligado.municao], ['lenta', e.lento]] as const).filter(([, resta]) => resta > 0);
  escrever('efeitos', ligados.map(([id, resta]) => `<span class="${resta < 1.5 ? 'fim' : ''}">${icone(id)}<i id="efeito-${id}"></i></span>`).join(''), true);
  for (const [id] of ligados) el(`efeito-${id}`).style.transform = `scaleX(${Math.min(1, p.restoDoEfeito(id))})`;
  jogo.classList.toggle('devagar', e.lento > 0);
  el('municao').classList.toggle('infinita', p.ligado.municao > 0);
  // Vidas extras do personagem e das cartas: some uma a cada batida.
  vidasNoAuge = Math.max(vidasNoAuge, e.extras);
  el('vidas').hidden = vidasNoAuge === 0;
  escrever('vidas', `<span class="sr">Vidas extras: ${e.extras}</span>${Array.from({ length: vidasNoAuge }, (_, i) => `<span${i < e.extras ? '' : ' class="gasta"'}>${icone('coracao-extra')}</span>`).join('')}`, true);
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
  if (tela === 'menu' || tela === 'loja' || tela === 'personagens' || tela === 'escolha' || tela === 'conta' || tela === 'ranking' || tela === 'formado' || (tela === 'config' && voltarDaConfig === 'menu')) return 'menu';
  if (tela !== 'correndo' && tela !== 'abertura') return 'abafada';
  if (partida.estado.voando) return 'ceu';
  return partida.fase === 'horda' ? 'horda' : partida.fase === 'boss' ? 'boss' : 'corrida';
}
function anunciar(titulo: string, texto: string): void {
  if (treino) return; // a lição já diz o que importa
  const a = el('anuncio');
  a.innerHTML = `<strong>${titulo}</strong><span>${texto}</span>`;
  a.classList.remove('entra');
  void a.offsetWidth;
  a.classList.add('entra');
  somDoAnuncio++;
}

const AO_PEGAR: Record<Exclude<IdNaPista, 'jetpack' | 'moto'>, readonly [string, string]> = {
  'ima-forte': ['Ímã forte', 'As moedas vêm até você'], municao: ['Munição infinita', 'Atire sem parar'], lenta: ['Câmera lenta', 'Tudo devagar, menos você'], pulso: ['Pulso!', 'Limpou a tela'], coracao: ['Coração perdido', 'Você ganhou 1 coração'],
};
function pegou(id: IdNaPista): void {
  if (id === 'jetpack' || id === 'moto') return;
  anunciar(...AO_PEGAR[id]);
  if (id === 'pulso') som.pulso(); else if (id === 'lenta') som.lento(); else if (id === 'coracao') som.reviver(); else som.carta();
  if (id !== 'coracao') return;
  // Guarda na hora, junto com a corrida que comprova: se a aba fechar, ele já é da pessoa.
  if (!semValor) progresso.coracoes++;
  depositar();
  guardar();
}

function reagir(): void {
  for (const ev of eventos) {
    cena.evento(ev, partida.estado);
    if (ev === 'pulou') som.pular(); else if (ev === 'pousou') som.pousar(); else if (ev === 'deslizou') som.deslizar(); else if (ev === 'trocou') som.trocar();
    else if (ev === 'tropecou') som.tropecar(); else if (ev === 'subiu' || ev === 'desceu') som.mudarAltura(ev === 'subiu'); else if (ev === 'escudo') som.escudo(); else if (ev === 'moto-quebrou') { som.cair(); anunciar('A moto quebrou', '3 segundos sem levar dano'); } else if (ev === 'caiu') { som.cair(); anunciar('Você caiu', '3 segundos sem levar dano'); } else if (ev === 'renasceu') { som.reviver(); anunciar('Vida extra!', partida.estado.extras === 0 ? 'Era a última' : partida.estado.extras === 1 ? 'Ainda tem mais uma' : `Ainda tem mais ${partida.estado.extras}`); } else if (ev === 'morreu') som.morrer();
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
      case 'pegou': pegou(f.item); break;
      case 'efeito-acabou': som.semBateria(); break;
      case 'decolou': som.decolar(); anunciar('Jetpack!', celular ? 'Deslize para os quatro lados' : 'W sobe, S desce'); break;
      case 'pousou-do-ceu': som.semBateria(); break;
      case 'montou': som.decolar(); anunciar('Na moto', 'Pule: ela passa por cima de tudo'); break;
      case 'bateria-acabou': som.semBateria(); anunciar('Moto sem bateria', '3 segundos sem levar dano'); break;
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
  medirAparelho(dt);
  const e = partida.estado;

  if (tela === 'correndo') {
    if (partida.arma.automatica) {
      const dedo = toques.mirando();
      if (mouse.apertado) atirarEm(mouse.x, mouse.y, 30);
      else if (dedo) atirarEm(dedo.x, dedo.y, 70);
    }
    ritmo = Math.min(1, ritmo + dt / 0.9);
    acumulado += dt * ritmo * (treino?.ritmo ?? 1);
    while (acumulado >= DT) {
      if (treino?.congelado) { acumulado = 0; break; }
      antes = { x: e.x, y: e.y, d: e.distancia };
      robo?.(partida);
      partida.avancar(eventos, efeitos);
      treino?.passo(eventos, DT);
      acumulado -= DT;
    }
  }
  if (eventos.length || efeitos.length) reagir();
  if (tela === 'correndo' && partida.fase === 'cartas') oferecerCartas();
  if (tela === 'correndo' && treino?.acabou && partida.estado.noChao) sairDoTutorial(true);
  licao.mostrar(tela === 'correndo' ? treino : null);
  if (tela === 'abertura' && naTela >= fimDaAbertura) mostrar('correndo');
  if (tela === 'caindo' && naTela > 0.85) perguntar();
  if (tela === 'reviver') {
    const k = Math.min(1, naTela / AJUSTES.reviver.segundosParaDecidir);
    el('reviver-barra').style.transform = `scaleX(${k})`;
    escrever('reviver-porcento', `Deletando ${Math.floor(k * 100)}%`);
    if (k >= 1) terminar();
  }

  const parado = tela === 'pausa' || tela === 'formado' || treino?.congelado || tela === 'cartas' || tela === 'reviver' || (tela === 'config' && voltarDaConfig === 'pausa');
  const vitrine = tela === 'menu' || tela === 'personagens' || tela === 'conta' || tela === 'ranking' || tela === 'escolha' || tela === 'abertura' || (tela === 'loja' && voltarPara === 'menu') || (tela === 'config' && voltarDaConfig === 'menu');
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
      el('painel').textContent = `${Math.round(quadros / relogio)} fps · ${velocidadeEm(d).toFixed(1)} m/s · ${calls} desenhos · ${Math.round(triangles / 1000)} mil triângulos · gráfico ${NOME_DA_QUALIDADE[nivel].toLowerCase()} · escala ${cena.escalaAtual} · partida ${partida.seed}`;
    }
    quadros = relogio = 0;
  }
}

// ---------- Ligações ----------

const licao = new TelaDaLicao(jogo, el('licao'), el('gesto'), celular);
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
clicar('recomecar', () => { if (treino) comecarTutorial(); else correr(); });
clicar('pular-tutorial', () => sairDoTutorial(false));
clicar('correr-agora', () => { irParaMenu(); correr(); });
clicar('formado-menu', irParaMenu);
jogo.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest('button');
  if (b?.hasAttribute('data-treinar')) comecarTutorial();
  else if (b?.hasAttribute('data-instalar')) void instalar();
});
aoMudarInstalacao(() => { if (tela === 'formado') desenharConvite(); else if (tela === 'config') configuracoes.desenhar(); });
clicar('pausar', pausar);
clicar('veiculo', chamarMoto);
el('veiculo-icone').innerHTML = icone('moto');
el('veiculo').setAttribute('aria-label', 'Chamar a moto voadora');
clicar('reviver', reviver);
clicar('desistir', terminar);
clicar('abrir-loja', () => abrirLoja());
clicar('fechar-loja', fecharLoja);
todos('[data-loja]').forEach((b) => b.addEventListener('click', () => abrirLoja()));
todos('[data-menu]').forEach((b) => b.addEventListener('click', irParaMenu));
todos('[data-aba]').forEach((b) => b.addEventListener('click', () => { loja.aba = b.dataset.aba as Aba; el('prateleira').scrollTop = 0; desenharLoja(); }));
clicar('abrir-config', abrirConfig);
clicar('fechar-config', fecharConfig);
todos('[data-config]').forEach((b) => b.addEventListener('click', abrirConfig));
todos('[data-secao]').forEach((b) => b.addEventListener('click', () => mostrarSecao(b.dataset.secao as Secao)));
clicar('confirmar-escolha', confirmarEscolha);
clicar('abrir-conta', abrirConta);
clicar('fechar-conta', voltarAoMenu);
clicar('abrir-ranking', () => abrirRanking());
clicar('fechar-ranking', voltarAoMenu);
todos('[data-placar]').forEach((b) => b.addEventListener('click', () => abrirRanking(b.dataset.placar as Placar)));
clicar('abrir-personagens', abrirPersonagens);
clicar('fechar-personagens', fecharPersonagens);
el('ficha').addEventListener('click', (ev) => { if ((ev.target as HTMLElement).closest('#resgatar')) resgatarDestaque(); });
el('oferta').addEventListener('click', (ev) => { const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-carta]'); if (b) escolherCarta(Number(b.dataset.carta)); });
el('personagens').addEventListener('click', (ev) => { const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-personagem]'); if (b) escolherPersonagem(b.dataset.personagem as IdPersonagem); });
el('primeiros').innerHTML = PERSONAGENS.filter((p) => p.inicial).map((p) => `<button type="button" data-primeiro="${p.id}">${icone(p.id)}<span><strong>${p.nome}</strong><small>${p.vantagem.nome}</small></span></button>`).join('');
todos('[data-primeiro]').forEach((b) => b.addEventListener('click', () => considerar(b.dataset.primeiro as IdPersonagem)));
todos('[data-icone]').forEach((s) => { s.outerHTML = icone(s.dataset.icone as 'moeda'); });

document.addEventListener('visibilitychange', () => { if (document.hidden) { pausar(); depositar(); } else if (tela === 'menu') void conta.conferir(); som.dormir(document.hidden); });
window.addEventListener('blur', pausar);
window.addEventListener('resize', ajustarTela);
window.addEventListener('contextmenu', (ev) => { if (celular || tela === 'correndo') ev.preventDefault(); });

jogo.classList.toggle('celular', celular);
cena.aoTrocarDeMapa = () => som.portal();
aplicar();
usarNivel(nivel);
desenharPersonagens();
ajustarTela();
cena.irParaEsquina();
// Quem já jogava antes de existir tutorial não precisa dele.
if (real.recorde.distancia > 0) prefs.tutorial = true;
if (jaEscolheu(progresso)) { cena.vestir(progresso.personagem, progresso.arma); mostrar('menu'); } else { considerar('menino'); mostrar('escolha'); }
cena.renderer.setAnimationLoop(quadro);
pronto = true;
guardarNoAparelho(() => tela === 'menu');
desenharAtalho();
// Só quem já entrou neste aparelho reconecta sozinho.
if (comNuvem && temConta()) comNuvem().catch(() => { conta.semConexao = true; });
window.addEventListener('online', () => { if (comNuvem && temConta()) comNuvem().then(() => (conta.estado === 'dentro' ? conta.enviar() : conta.abrir())).catch(() => {}); });

// Só para os testes automáticos: fica fora da versão publicada.
if (import.meta.env.MODE === 'teste') {
  const { JogadorRobo } = await import('./sim/jogador-robo');
  // Os outros testes vão direto ao jogo; o do tutorial abre com ?tutorial.
  if (!location.search.includes('tutorial')) prefs.tutorial = true;
  Object.assign(window, { __jogo: {
    get tela() { return tela; }, get giro() { return giro; }, get partida() { return partida; }, get anuncios() { return somDoAnuncio; },
    get progresso() { return progresso; }, get treino() { return treino; }, real, conta, ligarNuvem, registro, comecarTutorial, ARMAS, renderer: cena.renderer,
    desenharLoja, mostrarSaldo, mirar: (x: number, y: number, f: number) => cena.mirar(x, y, f, partida),
    /** Começa uma partida escolhida; o robô joga até `parar` devolver true, num instante. */
    ate(seed: number, parar: (p: Partida) => boolean, pontaria = 0.7, continuarSozinho = true, mapa?: 'saopaulo' | 'neon') {
      if (tela === 'escolha') confirmarEscolha();
      correr();
      if (mapa) cena.sortearMapa(mapa);
      cena.semAbertura();
      mostrar('correndo');
      partida = novaPartida(seed);
      const r = new JogadorRobo(pontaria);
      r.motos = 1;
      const ev: Evento[] = [], ef: Efeito[] = [];
      while (partida.estado.vivo && !parar(partida)) { r.jogar(partida, ev, ef); partida.avancar(ev, ef); ev.length = ef.length = 0; }
      antes = { x: partida.estado.x, y: partida.estado.y, d: partida.estado.distancia };
      robo = continuarSozinho ? (p) => { if (p.fase !== 'cartas') r.jogar(p, eventos, efeitos); } : null;
      return partida.estado.tempo;
    },
    soltarRobo() { robo = null; },
    mapa: (m: 'saopaulo' | 'neon') => cena.sortearMapa(m), nivel: usarNivel, get nivelAtual() { return nivel; }, cena,
  } });
}
