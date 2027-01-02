import { agir, type Evento } from './corrida';
import type { Efeito, Partida } from './partida';
import { procurarSaida } from './saida';

/** Joga uma partida inteira olhando 3,2 s à frente. Serve para testar e para medir a economia. */
export class JogadorRobo {
  /** Conta passos, não segundos: assim o plano e a execução ficam alinhados. */
  private passos = 0;
  private espera = 0;
  private aflito = 0;
  /** Vezes em que passou 0,1 s inteiro sem achar saída em nenhum instante. */
  semSaida = 0;
  /** Motos que ele pode gastar. */
  motos = 0;
  usadas = 0;
  /** Desvia também no céu. Desligado, voa reto até bater ou pousar. */
  pilota = true;

  /** `pontaria`: chance de cada tiro mirar em alguém. `cadencia`: segundos entre cliques. */
  constructor(private readonly pontaria = 0.7, private readonly cadencia = 0.3, private proximoTiro = 0) {}

  jogar(p: Partida, eventos: Evento[], efeitos: Efeito[]): void {
    const e = p.estado;
    if (p.fase === 'cartas') { p.escolherCarta(0); return; }
    if (this.motos > 0 && p.montar(efeitos)) { this.motos--; this.usadas++; }
    if (e.voando && !this.pilota) return;
    if (this.passos++ % 12 === 0) {
      this.espera = Math.max(0, this.espera - 0.1);
      const saida = procurarSaida(e, p.pista, p.ataques, { reacao: this.espera, intervalo: 0.2, horizonte: 3.2, passo: 1 / 120, limite: 30000, comMoto: true });
      // Sem saída neste instante, olha de novo no passo seguinte, como uma pessoa faria.
      if (saida) this.aflito = 0;
      else { this.passos = 0; this.espera = Math.max(0, this.espera - 1 / 120 + 0.1); if (++this.aflito === 12) this.semSaida++; }
      const acao = saida?.[0];
      if (acao) { agir(e, acao, p.pista, eventos); this.espera = 0.2; }
    }
    if (e.tempo >= this.proximoTiro) {
      this.proximoTiro = e.tempo + this.cadencia;
      const alvos = p.alvos();
      if (alvos.length) {
        // Sorteio fixo pelo tempo: a mesma partida se repete igual.
        const sorte = Math.abs(Math.sin(e.tempo * 999)) % 1;
        p.atirar(sorte < this.pontaria ? alvos[0]!.id : null, { x: 0.4, y: 0.5, z: 1 }, efeitos);
      }
    }
  }
}
