import { LICOES, type Gesto, type IdLicao, type Treino } from '../sim/treino';
import { icone } from './icones';

/** [cor, título, no celular, no computador] */
const TEXTOS: Record<IdLicao, readonly [string, string, string, string]> = {
  lados: ['claro', 'Troque de faixa', 'Deslize o dedo para a esquerda e para a direita.', 'Aperte A para a esquerda e D para a direita.'],
  pular: ['pular', 'Amarelo: pule', 'Deslize para cima.', 'Aperte W.'],
  abaixar: ['abaixar', 'Ciano: passe por baixo', 'Deslize para baixo.', 'Aperte S.'],
  desviar: ['desviar', 'Vermelho: desvie', 'Deslize para um lado livre.', 'Vá para um lado livre com A ou D.'],
  subir: ['subir', 'Verde: pode subir', 'Siga reto pela rampa e pegue as moedas.', 'Siga reto pela rampa e pegue as moedas.'],
  atirar: ['claro', 'Derrube os inimigos', 'Toque neles para atirar. Sem balas, a arma esfria e recarrega sozinha.', 'Mire com o mouse e clique. Sem balas, a arma esfria e recarrega sozinha.'],
  moto: ['claro', 'Chame a moto', 'Toque no botão dela.', 'Aperte E.'],
  jetpack: ['claro', 'Pegue o jetpack', 'Passe por cima dele. No céu são três alturas: deslize para cima e para baixo.', 'Passe por cima dele. No céu são três alturas: W sobe e S desce.'],
};
const PULE: (typeof TEXTOS)[IdLicao] = ['subir', 'Agora pule', 'Deslize para cima: a moto passa por cima de tudo.', 'Aperte W: a moto passa por cima de tudo.'];
const TECLAS: Record<Gesto, string> = { esquerda: 'A', direita: 'D', pular: 'W', abaixar: 'S', atirar: 'Clique', moto: 'E' };
const GIRO: Partial<Record<Gesto, number>> = { esquerda: -90, direita: 90, pular: 0, abaixar: 180 };

/** Mostra a lição atual e o gesto que falta. Só mexe na página quando algo muda. */
export class TelaDaLicao {
  private ultimo = '';
  constructor(private readonly jogo: HTMLElement, private readonly caixa: HTMLElement, private readonly gesto: HTMLElement, private readonly celular: boolean) {}

  mostrar(t: Treino | null): void {
    const chave = t ? `${t.licao}|${[...t.feitos].join()}|${t.errou}|${t.congelado}|${t.naMoto}|${t.partida.estado.salto}|${t.pede.join()}` : '';
    if (chave === this.ultimo) return;
    this.ultimo = chave;
    if (!t) { delete this.jogo.dataset.licao; return; }
    this.jogo.dataset.licao = t.licao;
    const [cor, titulo, toque, teclado] = t.naMoto ? PULE : TEXTOS[t.licao];
    this.caixa.dataset.cor = cor;
    this.caixa.innerHTML = `<span class="pontos" role="img" aria-label="Lição ${t.indice + 1} de ${LICOES.length}">${LICOES.map((_, i) => `<i${i < t.indice ? ' class="feito"' : i === t.indice ? ' class="agora"' : ''}></i>`).join('')}</span><strong>${t.errou ? 'Quase! De novo' : titulo}</strong><p>${t.errou ? `${titulo}. ` : ''}${this.celular ? toque : teclado}</p>`;
    // No alto do salto, o aviso taparia a moto.
    this.caixa.classList.toggle('sai', t.naMoto && t.partida.estado.salto);
    this.gesto.classList.toggle('parado', t.congelado);
    this.gesto.innerHTML = t.pede.map((g) => `<span class="${t.feitos.has(g) ? 'feito ' : ''}${this.celular ? `dedo ${g}` : 'tecla'}">${this.celular ? (g in GIRO ? '<i></i>' : '') : `<kbd>${TECLAS[g]}</kbd>`}${g in GIRO ? `<b style="rotate:${GIRO[g]}deg">${icone('seta')}</b>` : ''}</span>`).join('');
  }
}
