import { NOME_DA_QUALIDADE, type Qualidade } from '../config/graficos';
import { blocoDeInstalar } from './instalar';
import type { Preferencias } from './preferencias';

export type Secao = 'graficos' | 'som' | 'controles' | 'ajuda' | 'creditos';

const tecla = (...t: string[]) => t.map((x) => `<kbd>${x}</kbd>`).join('');
const linhas = (l: readonly (readonly [string, string])[]) => `<dl class="lista">${l.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;

const AJUDA: readonly (readonly [string, string])[] = [
  ['Corra sem parar', 'Ele corre sozinho. Você troca de faixa, pula e desliza. A corrida acelera com o tempo.'],
  ['Leia as cores', '<b class="c-pular">Amarelo</b> se pula, <b class="c-abaixar">ciano</b> se passa por baixo, <b class="c-desviar">vermelho</b> se desvia e <b class="c-subir">verde</b> dá para subir.'],
  ['Fique longe da gosma', 'Bater de lado faz tropeçar, e ela chega perto. Dois tropeços seguidos, ou uma batida de frente, e você cai.'],
  ['Atire e recarregue', 'Inimigos derrubados soltam moedas e mantêm o combo. Acabou o pente, a arma esfria antes de voltar.'],
  ['Cada volta tem três partes', 'Obstáculos, horda e boss. Depois do boss você escolhe uma carta. Quem derrota o boss tem mais chance de carta rara.'],
  ['Use a moto', 'O pulo dela passa por cima de qualquer obstáculo ou golpe, até no boss. Se bater, ela quebra no seu lugar, e as moedas valem o dobro. Chamar gasta uma do estoque; a que aparece na pista é de graça.'],
  ['Pegue o jetpack', 'Lá em cima tem muitas moedas, obstáculos e inimigos. Bater derruba você de volta na rua, com 3 segundos sem levar dano.'],
  ['Passe pelos itens', 'Ímã, munição infinita, câmera lenta e pulso aparecem de vez em quando. O coração perdido é o mais raro.'],
  ['Corações salvam a corrida', 'Um coração continua de onde você parou. Na mesma corrida, o preço dobra a cada vez.'],
  ['Cada um tem uma vantagem', 'Luis carrega mais balas. Gabi aguenta duas batidas a mais. Resgate quem falta na loja, com moedas e corações.'],
];

/** Tela de configurações. Só mostra e avisa: quem aplica é o main. */
export class Configuracoes {
  secao: Secao = 'graficos';

  constructor(private readonly alvo: HTMLElement, private readonly prefs: Preferencias, private readonly celular: boolean, private readonly nivel: () => Qualidade, private readonly podeTreinar: () => boolean, mudou: (chave: keyof Preferencias) => void) {
    alvo.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('button[data-pref]');
      if (!b) return;
      const chave = b.dataset.pref as 'grafico' | 'posicao', valor = b.dataset.valor!;
      Object.assign(prefs, { [chave]: valor });
      mudou(chave);
      this.desenhar();
      alvo.querySelector<HTMLElement>(`[data-pref="${chave}"][data-valor="${valor}"]`)?.focus({ preventScroll: true });
    });
    alvo.addEventListener('input', (ev) => {
      const i = ev.target as HTMLInputElement, chave = i.dataset.pref as keyof Preferencias | undefined;
      if (!chave) return;
      Object.assign(prefs, { [chave]: i.type === 'checkbox' ? i.checked : Number(i.value) });
      mudou(chave);
      if (i.type === 'range') i.nextElementSibling!.textContent = `${i.value}%`;
      else { const v = alvo.querySelector<HTMLInputElement>(`[data-pref="volume${chave === 'musica' ? 'Musica' : 'Efeitos'}"]`); if (v && (chave === 'musica' || chave === 'efeitos')) v.disabled = !i.checked; }
    });
  }

  desenhar(): void {
    this.alvo.innerHTML = { graficos: () => this.graficos(), som: () => this.som(), controles: () => this.controles(), ajuda: () => `${this.podeTreinar() ? '<div class="treinar"><button type="button" class="principal" data-treinar>Fazer o tutorial</button></div>' : ''}${blocoDeInstalar()}<div class="ajuda">${AJUDA.map(([t, d]) => `<div><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>`, creditos: () => this.creditos() }[this.secao]();
  }

  private opcoes(chave: 'grafico' | 'posicao', lista: readonly (readonly [string, string, string])[]): string {
    return `<div class="opcoes" role="group">${lista.map(([v, nome, texto]) => `<button type="button" data-pref="${chave}" data-valor="${v}" aria-pressed="${this.prefs[chave] === v}"><strong>${nome}</strong><span>${texto}</span></button>`).join('')}</div>`;
  }
  private chave(chave: 'calmo' | 'quadros' | 'musica' | 'efeitos', nome: string): string {
    return `<label class="chave"><span>${nome}</span><input type="checkbox" role="switch" data-pref="${chave}"${this.prefs[chave] ? ' checked' : ''}></label>`;
  }
  private volume(chave: 'volumeMusica' | 'volumeEfeitos', nome: string, ligado: boolean): string {
    return `<label class="volume"><span>${nome}</span><input type="range" min="0" max="100" step="5" data-pref="${chave}" value="${this.prefs[chave]}"${ligado ? '' : ' disabled'}><output>${this.prefs[chave]}%</output></label>`;
  }

  private graficos(): string {
    return `<h3>Qualidade</h3>${this.opcoes('grafico', [
      ['auto', 'Automático', `Seu aparelho está no ${NOME_DA_QUALIDADE[this.nivel()].toLowerCase()}`],
      ['baixo', 'Baixo', 'Mais leve, para aparelhos simples'],
      ['medio', 'Médio', 'Cidade mais cheia e contorno nos personagens'],
      ['alto', 'Alto', 'Sombras, mais detalhe e imagem mais nítida'],
    ])}${this.chave('calmo', 'Menos tremor e falhas na imagem')}${this.chave('quadros', 'Mostrar quadros por segundo')}`;
  }
  private som(): string {
    const p = this.prefs;
    return `${this.chave('musica', 'Música')}${this.volume('volumeMusica', 'Volume da música', p.musica)}${this.chave('efeitos', 'Efeitos')}${this.volume('volumeEfeitos', 'Volume dos efeitos', p.efeitos)}`;
  }
  private controles(): string {
    const pc = `<h3>No computador</h3>${linhas([[tecla('A', 'D'), 'trocar de faixa'], [tecla('W'), 'pular ou subir'], [tecla('S'), 'deslizar ou descer'], [tecla('Mouse'), 'mirar'], [tecla('Clique'), 'atirar'], [tecla('R'), 'recarregar'], [tecla('E'), 'chamar a moto'], [tecla('Esc'), 'pausar']])}`;
    const toque = `<h3>No celular</h3>${linhas([['Deslize o dedo para os lados', 'trocar de faixa'], ['Deslize para cima', 'pular ou subir'], ['Deslize para baixo', 'deslizar ou descer'], ['Toque no inimigo', 'atirar'], ['Toque no ícone da moto', 'chamar a moto']])}
      ${this.celular ? `<h3>Posição do celular</h3>${this.opcoes('posicao', [['em-pe', 'Em pé', 'Dá para jogar com uma mão'], ['deitado', 'Deitado', 'Rua mais larga na tela']])}` : ''}`;
    return this.celular ? toque + pc : pc + toque;
  }
  private creditos(): string {
    const links = [['Instagram', '@luhisfelipe', 'https://www.instagram.com/luhisfelipe/'], ['YouTube', '@t1ctack', 'https://www.youtube.com/@t1ctack'], ['GitHub', 't1ctack', 'https://github.com/t1ctack']] as const;
    return `<div class="autor"><h3>Rush Bug</h3><p>Um jogo criado por</p><strong>Luis Felipe</strong><div class="redes">${links.map(([rede, nome, url]) => `<a href="${url}" target="_blank" rel="noopener"><b>${rede}</b><span>${nome}</span></a>`).join('')}</div></div>`;
  }
}
