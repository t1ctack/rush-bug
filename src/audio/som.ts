import type { TipoAtaque } from '../sim/partida';
import { Musica, type Clima } from './musica';

type Onda = OscillatorType;

/** Efeitos e música feitos na hora pelo navegador, sem arquivos. */
export class Som {
  private ctx: AudioContext | null = null;
  private saida: GainNode | null = null;
  private ruido: AudioBuffer | null = null;
  private moeda = 0;
  private ultimaMoeda = 0;
  private saidaDaMusica: GainNode | null = null;
  comMusica = true;
  comEfeitos = true;
  /** De 0 a 1. */
  private volumes = { musica: 0.8, efeitos: 0.8 };
  private musica: Musica | null = null;
  private clima: Clima = 'menu';

  /** Só pode começar depois de um toque ou clique. */
  acordar(): void {
    if (!this.comMusica && !this.comEfeitos) return;
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        const limite = this.ctx.createDynamicsCompressor();
        this.saida = this.ctx.createGain();
        this.saidaDaMusica = this.ctx.createGain();
        this.saida.connect(limite);
        this.saidaDaMusica.connect(limite);
        limite.connect(this.ctx.destination);
        this.ajustarVolumes(this.volumes.musica, this.volumes.efeitos);
        this.ruido = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.5, this.ctx.sampleRate);
        const d = this.ruido.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      void this.ctx.resume();
      if (!this.musica && this.saidaDaMusica && this.ruido) {
        this.musica = new Musica(this.ctx, this.saidaDaMusica, this.ruido);
        this.musica.mudarClima(this.clima, 0.01);
      }
      this.ajustarMusica();
    } catch { this.ctx = null; }
  }
  /** Som e música seguem as preferências na hora em que elas mudam. */
  ajustarMusica(): void {
    if (this.comMusica) this.musica?.tocar(); else this.musica?.parar();
  }
  /** 0,8 é o volume em que tudo foi equilibrado. A curva ao quadrado acompanha o ouvido. */
  ajustarVolumes(musica: number, efeitos: number): void {
    this.volumes = { musica, efeitos };
    const ganho = (v: number) => 0.32 * (v / 0.8) ** 2;
    if (this.saida) this.saida.gain.value = ganho(efeitos);
    if (this.saidaDaMusica) this.saidaDaMusica.gain.value = ganho(musica);
  }
  mudarClima(c: Clima, demora?: number): void {
    this.clima = c;
    this.musica?.mudarClima(c, demora);
  }
  /** Aba escondida: silêncio, sem gastar bateria. */
  dormir(sim: boolean): void { if (sim) void this.ctx?.suspend(); else void this.ctx?.resume(); }

  private nota(onda: Onda, de: number, para: number, dura: number, volume = 0.5, atraso = 0): void {
    if (!this.comEfeitos || !this.ctx || !this.saida) return;
    const t = this.ctx.currentTime + atraso, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = onda;
    o.frequency.setValueAtTime(de, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, para), t + dura);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dura);
    o.connect(g).connect(this.saida);
    o.start(t);
    o.stop(t + dura);
  }
  private chiado(dura: number, corte: number, volume = 0.5, atraso = 0): void {
    if (!this.comEfeitos || !this.ctx || !this.saida || !this.ruido) return;
    const t = this.ctx.currentTime + atraso, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.ruido;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(corte, t);
    f.frequency.exponentialRampToValueAtTime(120, t + dura);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dura);
    s.connect(f).connect(g).connect(this.saida);
    s.start(t, Math.random() * 0.2, dura);
  }

  pular(): void { this.nota('square', 260, 520, 0.13, 0.13); }
  pousar(): void { this.chiado(0.09, 700, 0.3); }
  deslizar(): void { this.chiado(0.26, 2600, 0.22); }
  trocar(): void { this.nota('triangle', 420, 560, 0.06, 0.16); }
  tropecar(): void { this.nota('sawtooth', 200, 70, 0.24, 0.35); this.chiado(0.16, 1500, 0.35); }
  morrer(): void { this.nota('sawtooth', 420, 38, 0.75, 0.45); this.chiado(0.6, 3000, 0.5); [0, 0.09, 0.18].forEach((a) => this.nota('square', 900, 160, 0.06, 0.18, a)); }
  escudo(): void { this.nota('sine', 900, 240, 0.35, 0.5); this.chiado(0.2, 4000, 0.3); }
  atirar(pesado: boolean): void { if (pesado) { this.nota('square', 190, 45, 0.24, 0.4); this.chiado(0.2, 1800, 0.45); } else { this.nota('square', 880, 210, 0.08, 0.17); this.chiado(0.05, 5000, 0.15); } }
  /** Atravessou um portal: tudo afunda e volta. */
  portal(): void { this.nota('sawtooth', 640, 60, 0.4, 0.3); this.nota('sine', 80, 520, 0.5, 0.4, 0.12); this.chiado(0.7, 4200, 0.45); [0.05, 0.13, 0.2].forEach((a) => this.nota('square', 1200, 300, 0.05, 0.12, a)); }
  vazio(): void { this.nota('square', 130, 110, 0.04, 0.14); }
  recarregou(): void { this.nota('square', 500, 500, 0.04, 0.16); this.nota('square', 760, 760, 0.06, 0.16, 0.06); }
  acertar(): void { this.nota('square', 330, 190, 0.05, 0.14); }
  matar(): void { this.nota('square', 520, 60, 0.22, 0.28); this.chiado(0.22, 2600, 0.38); }
  explodir(): void { this.chiado(0.42, 1300, 0.6); }
  bossMorreu(): void { for (let i = 0; i < 6; i++) { this.chiado(0.45, 1800, 0.55, i * 0.13); this.nota('sawtooth', 300 - i * 34, 40, 0.3, 0.3, i * 0.13); } }
  /** Moedas em sequência sobem de tom. */
  pegarMoeda(): void {
    const agora = performance.now();
    this.moeda = agora - this.ultimaMoeda < 420 ? Math.min(12, this.moeda + 1) : 0;
    if (agora - this.ultimaMoeda < 28) return;
    this.ultimaMoeda = agora;
    const f = 880 * 2 ** (this.moeda / 12);
    this.nota('square', f, f, 0.05, 0.1);
    this.nota('square', f * 1.5, f * 1.5, 0.09, 0.1, 0.045);
  }
  /** Cada tipo de ataque tem o seu aviso: dá para reagir de ouvido. */
  avisar(a: TipoAtaque): void {
    if (a === 'baixo') { this.nota('square', 330, 330, 0.09, 0.26); this.nota('square', 660, 660, 0.13, 0.26, 0.1); }
    else if (a === 'alto') { this.nota('square', 660, 660, 0.09, 0.26); this.nota('square', 330, 330, 0.13, 0.26, 0.1); }
    else for (const t of [0, 0.11]) this.nota('square', 520, 500, 0.07, 0.24, t);
  }
  fase(boss: boolean): void { (boss ? [110, 104, 98, 82] : [262, 330, 392]).forEach((f, i) => this.nota(boss ? 'sawtooth' : 'square', f, f, boss ? 0.32 : 0.12, 0.28, i * (boss ? 0.2 : 0.09))); }
  pegar(): void { this.nota('sawtooth', 70, 210, 0.5, 0.4, 0.1); this.chiado(0.9, 900, 0.6, 0.12); [0.5, 0.62, 0.74, 0.88].forEach((a) => this.nota('sine', 260, 70, 0.14, 0.45, a)); this.nota('sawtooth', 320, 40, 0.6, 0.3, 1.0); }
  decolar(): void { this.nota('sawtooth', 90, 620, 0.7, 0.32); this.chiado(0.7, 5200, 0.4); }
  /** Uma onda que se abre e leva tudo. */
  pulso(): void { this.nota('sine', 60, 900, 0.35, 0.5); this.nota('sawtooth', 900, 40, 0.8, 0.3, 0.12); this.chiado(0.9, 6000, 0.6, 0.1); }
  lento(): void { this.nota('triangle', 760, 120, 0.9, 0.5); this.nota('sine', 380, 60, 1.1, 0.4, 0.05); }
  cair(): void { this.nota('sawtooth', 700, 60, 0.6, 0.35); this.chiado(0.5, 2600, 0.55); }
  semBateria(): void { [440, 330, 220].forEach((f, i) => this.nota('square', f, f, 0.12, 0.25, i * 0.13)); }
  mudarAltura(sobe: boolean): void { this.nota('triangle', sobe ? 300 : 460, sobe ? 460 : 300, 0.12, 0.25); }
  carta(): void { [392, 523, 659, 784].forEach((f, i) => this.nota('square', f, f, 0.14, 0.2, i * 0.07)); }
  comprar(): void { [659, 880].forEach((f, i) => this.nota('square', f, f, 0.1, 0.22, i * 0.08)); }
  reviver(): void { [220, 330, 440, 660, 880].forEach((f, i) => this.nota('triangle', f, f * 1.02, 0.16, 0.4, i * 0.07)); }
}
