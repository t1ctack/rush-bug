import { AJUSTES } from '../config/ajustes';
import { armaNoNivel, ARMAS, NIVEL_MAXIMO, precoDaArma, type IdArma } from '../config/armas';
import { CARTAS, forcaDa, NIVEL_MAXIMO_CARTA, precoDaCarta, RARIDADES, type IdCarta, type Raridade } from '../config/cartas';
import { CORACOES, MOTOS } from '../config/loja';
import { forcaDoItem, ITENS, NIVEL_MAXIMO_ITEM, precoDoItem, type IdItem } from '../config/itens';
import { duracaoDaMoto, NIVEL_MAXIMO_MOTO, precoDaMoto } from '../config/moto';
import { PERSONAGENS, RESGATE, type IdPersonagem } from '../config/personagens';
import { comprarArma, comprarCoracoes, comprarMotos, melhorarCarta, melhorarItem, melhorarMoto, resgatar, type Progresso } from '../dados/progresso';
import { ajustar, tudoDoZero, tudoNoMaximo } from '../dados/teste';
import { icone } from './icones';

export type Aba = 'personagens' | 'armas' | 'moto' | 'itens' | 'cartas' | 'coracoes';
const n = (v: number, casas = 1) => v.toLocaleString('pt-BR', { maximumFractionDigits: casas });
/** Uma linha de "agora ▸ depois da compra". Sem diferença, mostra só o valor. */
const antesDepois = (agora: string, depois?: string) => `${agora}${depois !== undefined && depois !== agora ? ` <em>${depois}</em>` : ''}`;
const niveis = (nivel: number, max: number) => `<span class="niveis" role="img" aria-label="Nível ${nivel} de ${max}">${Array.from({ length: max }, (_, i) => `<i${i < nivel ? ' class="cheio"' : ''}></i>`).join('')}</span>`;

/** A loja lê os preços da configuração e só mexe no progresso pelas funções de compra. */
export class Loja {
  aba: Aba = 'armas';
  private get progresso(): Progresso { return this.dono(); }

  constructor(private readonly alvo: HTMLElement, private readonly dono: () => Progresso, private readonly testando: () => boolean, private readonly mudou: (comprou: boolean) => void) {
    alvo.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-acao]');
      if (!b || b.getAttribute('aria-disabled') === 'true') return;
      const { acao, id = '' } = b.dataset, progresso = this.progresso;
      let comprou = false;
      if (acao === 'equipar') progresso.arma = id as IdArma;
      else if (acao === 'correr-com') progresso.personagem = id as IdPersonagem;
      else if (acao === 'resgatar') comprou = resgatar(progresso, id as IdPersonagem);
      else if (acao === 'arma') comprou = comprarArma(progresso, id as IdArma);
      else if (acao === 'carta') comprou = melhorarCarta(progresso, id as IdCarta);
      else if (acao === 'moto') comprou = melhorarMoto(progresso);
      else if (acao === 'item') comprou = melhorarItem(progresso, id as IdItem);
      else if (acao === 'motos') comprou = comprarMotos(progresso, Number(id));
      else if (acao === 'coracoes') comprou = comprarCoracoes(progresso, Number(id));
      else if (acao === 'ajustar' && this.testando()) ajustar(progresso, id, b.dataset.passo === '1' ? 1 : -1);
      else if (acao === 'tudo' && this.testando()) Object.assign(progresso, id === 'maximo' ? tudoNoMaximo() : tudoDoZero(progresso.personagem));
      const foco = `[data-acao="${acao}"][data-id="${id}"]${b.dataset.passo ? `[data-passo="${b.dataset.passo}"]` : ''}`;
      this.desenhar();
      const botao = alvo.querySelector<HTMLElement>(foco);
      botao?.focus({ preventScroll: true });
      // Pisca os valores que acabaram de subir.
      if (comprou) (botao?.closest('article') ?? alvo.querySelector(`article[data-id="${id}"]`))?.classList.add('subiu');
      this.mudou(comprou);
    });
  }

  private preco(acao: string, id: string | number, texto: string, preco: number): string {
    const falta = preco - this.progresso.moedas;
    return `<button type="button" class="comprar" data-acao="${acao}" data-id="${id}" aria-disabled="${falta > 0}"><span>${texto}</span><b>${icone('moeda')}${n(preco)}</b></button>${falta > 0 ? `<small>Faltam ${n(falta)}</small>` : ''}`;
  }

  /** Modo teste do ADM: sobe e desce sem pagar. */
  private passos(alvo: string, valor: string): string {
    if (!this.testando()) return '';
    return `<div class="passos"><button type="button" data-acao="ajustar" data-id="${alvo}" data-passo="-1" aria-label="Diminuir">−</button><span>${valor}</span><button type="button" data-acao="ajustar" data-id="${alvo}" data-passo="1" aria-label="Aumentar">+</button></div>`;
  }
  private topoDoTeste(): string {
    return this.testando() ? `<div class="teste"><span>${icone('coroa')}Modo teste</span><button type="button" class="segundo" data-acao="tudo" data-id="maximo">Tudo no máximo</button><button type="button" class="segundo" data-acao="tudo" data-id="zero">Tudo do zero</button></div>` : '';
  }

  desenhar(): void {
    const topo = this.alvo.scrollTop;
    this.alvo.innerHTML = this.topoDoTeste() + (this.aba === 'personagens' ? this.personagens() : this.aba === 'armas' ? this.armas() : this.aba === 'moto' ? this.moto() : this.aba === 'itens' ? this.itens() : this.aba === 'cartas' ? this.cartas() : this.coracoes());
    this.alvo.scrollTop = topo;
  }

  private personagens(): string {
    const p = this.progresso;
    return `<p class="explica">A gosma prendeu quem ficou para trás. Junte moedas e corações para resgatar. Quanto mais raro, mais caro.</p>${PERSONAGENS.map((c) => {
      const livre = p.personagens[c.id], r = RESGATE[c.raridade], fm = r.moedas - p.moedas, fc = r.coracoes - p.coracoes;
      const falta = [fm > 0 ? `${n(fm)} ${fm === 1 ? 'moeda' : 'moedas'}` : '', fc > 0 ? `${n(fc)} ${fc === 1 ? 'coração' : 'corações'}` : ''].filter(Boolean).join(' e ');
      return `<article class="pessoa ${livre ? '' : 'presa'} ${p.personagem === c.id && livre ? 'equipada' : ''}"><div class="desenho">${icone(c.id)}</div><div class="texto"><h3>${c.nome}</h3><span class="selo ${c.raridade}">${r.nome}</span><p><b>${c.vantagem.nome}.</b> ${c.vantagem.texto}.</p></div>
        <div class="acao">${livre ? (p.personagem === c.id ? '<span class="emuso">Correndo com você</span>' : `<button type="button" class="segundo" data-acao="correr-com" data-id="${c.id}">Usar</button>`)
        : `<button type="button" class="comprar" data-acao="resgatar" data-id="${c.id}" aria-disabled="${!!falta}"><span>Resgatar</span><b>${icone('moeda')}${n(r.moedas)}</b><b class="vidas">${icone('coracao')}${n(r.coracoes)}</b></button>${falta ? `<small>Faltam ${falta}</small>` : ''}`}${this.passos(`personagem:${c.id}`, livre ? 'Livre' : 'Preso')}</div></article>`;
    }).join('')}`;
  }

  private armas(): string {
    const p = this.progresso;
    return ARMAS.map((a) => {
      const nivel = p.armas[a.id], tem = nivel > 0, maximo = nivel >= NIVEL_MAXIMO;
      const agora = armaNoNivel(a.id, Math.max(1, nivel)), depois = tem && !maximo ? armaNoNivel(a.id, nivel + 1) : null;
      const linha = (nome: string, x: number, y: number | undefined, un = '') => `<div><dt>${nome}</dt><dd>${antesDepois(`${n(x, 2)}${un}`, y === undefined ? undefined : `${n(y, 2)}${un}`)}</dd></div>`;
      return `<article data-id="${a.id}" class="${p.arma === a.id ? 'equipada' : ''}"><div class="desenho">${icone(a.id)}</div><div class="texto"><h3>${a.nome}</h3>${tem ? niveis(nivel, NIVEL_MAXIMO) : ''}<p>${a.descricao}</p><ul class="lados"><li class="bom"><b>Vantagem</b> ${a.vantagem}</li><li class="ruim"><b>Desvantagem</b> ${a.desvantagem}</li></ul>
        <dl>${linha('Dano', agora.dano, depois?.dano)}${linha('Pente', agora.pente, depois?.pente)}${linha('Cooldown', agora.resfriamento, depois?.resfriamento, ' s')}${agora.atordoa ? linha('Trava por', agora.atordoa, depois?.atordoa, ' s') : ''}</dl></div>
        <div class="acao">${!tem ? this.preco('arma', a.id, 'Comprar', a.preco) : `${maximo ? '<small>Nível máximo</small>' : this.preco('arma', a.id, 'Melhorar', precoDaArma(a.id, nivel))}${p.arma === a.id ? '<span class="emuso">Em uso</span>' : `<button type="button" class="segundo" data-acao="equipar" data-id="${a.id}">Usar</button>`}`}${this.passos(`arma:${a.id}`, tem ? `Nível ${nivel}` : 'Sem ela')}</div></article>`;
    }).join('');
  }

  private moto(): string {
    const nivel = this.progresso.moto, maximo = nivel >= NIVEL_MAXIMO_MOTO;
    return `<p class="explica">O pulo dela passa por cima de qualquer obstáculo ou golpe, até no boss. Se bater, quem quebra é a moto, e você fica 3 segundos sem levar dano. As moedas da pista valem o dobro. De vez em quando aparece uma de graça no caminho.</p>${MOTOS.pacotes.map((k, i) => `<article class="vida garagem"><div class="desenho">${icone('moto')}</div><div class="texto"><h3>${k.quantos === 1 ? '1 moto' : `${k.quantos} motos`}</h3></div><div class="acao">${this.preco('motos', i, 'Comprar', k.preco)}</div></article>`).join('')}
      <article data-id="bateria" class="garagem"><div class="desenho">${icone('moto')}</div><div class="texto"><h3>Bateria</h3>${niveis(nivel, NIVEL_MAXIMO_MOTO)}<p>Melhoria permanente: toda moto passa a durar mais.</p>
      <dl><div><dt>Duração</dt><dd>${antesDepois(`${duracaoDaMoto(nivel)} s`, maximo ? undefined : `${duracaoDaMoto(nivel + 1)} s`)}</dd></div></dl></div>
      <div class="acao">${maximo ? '<small>Nível máximo</small>' : this.preco('moto', 'bateria', 'Melhorar', precoDaMoto(nivel))}${this.passos('moto:', `Nível ${nivel}`)}</div></article>`;
  }

  private itens(): string {
    const p = this.progresso;
    return `<p class="explica">Estes itens aparecem na pista de vez em quando: é só passar por cima. Melhorar aqui vale para sempre.</p>${ITENS.map((i) => {
      const nivel = p.itens[i.id], maximo = nivel >= NIVEL_MAXIMO_ITEM;
      return `<article data-id="${i.id}" class="garagem"><div class="desenho">${icone(i.id)}</div><div class="texto"><h3>${i.nome}</h3>${niveis(nivel, NIVEL_MAXIMO_ITEM)}<p>${i.descricao}</p>
        <dl><div><dt>${i.medida}</dt><dd>${antesDepois(`${n(forcaDoItem(i.id, nivel))}${i.unidade}`, maximo ? undefined : `${n(forcaDoItem(i.id, nivel + 1))}${i.unidade}`)}</dd></div></dl></div>
        <div class="acao">${maximo ? '<small>Nível máximo</small>' : this.preco('item', i.id, 'Melhorar', precoDoItem(i.id, nivel))}${this.passos(`item:${i.id}`, `Nível ${nivel}`)}</div></article>`;
    }).join('')}<article class="vida"><div class="desenho">${icone('coracao')}</div><div class="texto"><h3>Coração perdido</h3><p>Vale um coração de verdade. É o mais raro: só aparece depois de ${n(AJUSTES.itens.coracaoDesde)} metros, e no máximo um por corrida.</p></div></article>`;
  }

  private cartas(): string {
    const p = this.progresso;
    return `<p class="explica">Estas cartas aparecem depois de cada boss e valem só naquela corrida. Melhorar aqui deixa a carta mais forte para sempre. Em verde, como ela fica depois da compra.</p>${CARTAS.map((c) => {
      const nivel = p.cartas[c.id], maximo = nivel >= NIVEL_MAXIMO_CARTA;
      return `<article data-id="${c.id}"><div class="desenho">${icone(c.id)}</div><div class="texto"><h3>${c.nome}</h3>${niveis(nivel, NIVEL_MAXIMO_CARTA)}<p>${c.resumo}</p>
        ${c.medidas.map((m) => `<dl class="medida"><dt>${m.nome}</dt>${(Object.keys(RARIDADES) as Raridade[]).map((r) => `<dd class="${r}"><b>${RARIDADES[r]}</b> ${antesDepois(m.valor(forcaDa(c.id, r, nivel), nivel, r), maximo ? undefined : m.valor(forcaDa(c.id, r, nivel + 1), nivel + 1, r))}</dd>`).join('')}</dl>`).join('')}</div>
        <div class="acao">${maximo ? '<small>Nível máximo</small>' : this.preco('carta', c.id, 'Melhorar', precoDaCarta(nivel))}${this.passos(`carta:${c.id}`, `Nível ${nivel}`)}</div></article>`;
    }).join('')}`;
  }

  private coracoes(): string {
    return `<p class="explica">Bateu? Um coração continua a corrida de onde parou. Na mesma corrida, a segunda vez custa 2, a terceira custa 4, e assim por diante. Eles acumulam sem limite.</p>${CORACOES.pacotes.map((k, i) => `<article class="vida"><div class="desenho">${icone('coracao')}</div><div class="texto"><h3>${k.quantos === 1 ? '1 coração' : `${k.quantos} corações`}</h3></div><div class="acao">${this.preco('coracoes', i, 'Comprar', k.preco)}</div></article>`).join('')}`;
  }
}
