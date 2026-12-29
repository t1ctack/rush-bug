import { ACORDES, ACORDES_DO_BOSS, COMPASSOS, MELODIA, PASSO, PASSOS_POR_COMPASSO, RIFF_DO_BOSS, TCHA, TUM, VIRADA } from './partitura';

/** O arranjo acompanha o jogo; a música é sempre a mesma e nunca para. */
export type Clima = 'menu' | 'corrida' | 'horda' | 'boss' | 'ceu' | 'abafada';
type Canal = 'tum' | 'tcha' | 'prato' | 'baixo' | 'voz' | 'arpejo' | 'cama';

const VOLUMES: Record<Clima, Record<Canal, number> & { filtro: number }> = {
  menu: { tum: 0, tcha: 0.28, prato: 0.3, baixo: 0.5, voz: 0.5, arpejo: 0.25, cama: 0.8, filtro: 2600 },
  corrida: { tum: 1, tcha: 0.85, prato: 0.6, baixo: 1, voz: 1, arpejo: 0.25, cama: 0.3, filtro: 18000 },
  horda: { tum: 1, tcha: 1, prato: 1, baixo: 1, voz: 1, arpejo: 0.9, cama: 0.3, filtro: 18000 },
  boss: { tum: 1, tcha: 1, prato: 0.9, baixo: 1, voz: 0.95, arpejo: 0.6, cama: 0.5, filtro: 18000 },
  ceu: { tum: 0.75, tcha: 0.4, prato: 0.9, baixo: 0.55, voz: 0.9, arpejo: 1, cama: 1, filtro: 18000 },
  abafada: { tum: 0.7, tcha: 0.25, prato: 0, baixo: 0.8, voz: 0.35, arpejo: 0, cama: 0.4, filtro: 480 },
};
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/**
 * Toca a partitura com sintetizadores do próprio navegador: nenhum arquivo para baixar
 * e nenhuma emenda no looping, porque cada nota é marcada no relógio do áudio.
 */
export class Musica {
  private readonly canais = {} as Record<Canal, GainNode>;
  private readonly filtro: BiquadFilterNode;
  private readonly bombeio: GainNode;
  private readonly mestre: GainNode;
  private readonly pulso: PeriodicWave;
  private readonly fino: PeriodicWave;
  private passo = 0;
  private proximo = 0;
  private relogio: ReturnType<typeof setInterval> | null = null;
  private clima: Clima = 'menu';
  /** O riff do boss só entra e sai na virada do compasso. */
  private noBoss = false;

  constructor(private readonly ctx: BaseAudioContext, destino: AudioNode, private readonly ruido: AudioBuffer) {
    this.mestre = ctx.createGain();
    this.mestre.gain.value = 1.15;
    this.filtro = ctx.createBiquadFilter();
    this.filtro.type = 'lowpass';
    this.filtro.frequency.value = VOLUMES.menu.filtro;
    this.filtro.Q.value = 0.6;
    this.filtro.connect(this.mestre).connect(destino);
    // Tudo que é melodia abaixa um pouco a cada "tum": é o que faz a batida respirar.
    this.bombeio = ctx.createGain();
    this.bombeio.connect(this.filtro);
    for (const c of ['tum', 'tcha', 'prato', 'baixo', 'voz', 'arpejo', 'cama'] as const) {
      const g = ctx.createGain();
      g.gain.value = VOLUMES.menu[c];
      g.connect(c === 'tum' || c === 'tcha' || c === 'prato' ? this.filtro : this.bombeio);
      this.canais[c] = g;
    }
    const eco = ctx.createDelay(1), volta = ctx.createGain(), nivel = ctx.createGain();
    eco.delayTime.value = PASSO * 3;
    volta.gain.value = 0.32;
    nivel.gain.value = 0.24;
    this.canais.voz.connect(eco);
    eco.connect(volta).connect(eco);
    eco.connect(nivel).connect(this.bombeio);
    this.pulso = this.onda(0.25);
    this.fino = this.onda(0.125);
  }

  /** Onda de pulso, o timbre dos videogames antigos. */
  private onda(largura: number): PeriodicWave {
    const n = 32, re = new Float32Array(n), im = new Float32Array(n);
    for (let k = 1; k < n; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * largura);
    return this.ctx.createPeriodicWave(re, im);
  }

  tocar(): void {
    if (this.relogio !== null) return;
    this.proximo = this.ctx.currentTime + 0.06;
    this.relogio = setInterval(() => this.adiantar(this.ctx.currentTime + 0.22), 60);
  }
  parar(): void {
    if (this.relogio !== null) clearInterval(this.relogio);
    this.relogio = null;
  }

  /** Marca todas as notas até o instante pedido. */
  adiantar(ate: number): void {
    // Voltou de uma pausa longa do navegador? Segue daqui, sem despejar notas atrasadas.
    if (this.proximo < this.ctx.currentTime - 0.3) this.proximo = this.ctx.currentTime + 0.05;
    while (this.proximo < ate) {
      this.tocarPasso(this.passo, this.proximo);
      this.passo = (this.passo + 1) % (COMPASSOS * PASSOS_POR_COMPASSO);
      this.proximo += PASSO;
    }
  }

  mudarClima(c: Clima, demora = 0.35): void {
    if (c === this.clima) return;
    this.clima = c;
    const v = VOLUMES[c], t = this.ctx.currentTime;
    for (const [nome, g] of Object.entries(this.canais) as [Canal, GainNode][]) g.gain.setTargetAtTime(v[nome], t, demora / 3);
    this.filtro.frequency.setTargetAtTime(v.filtro, t, demora / 3);
  }
  volume(v: number): void { this.mestre.gain.setTargetAtTime(v, this.ctx.currentTime, 0.08); }

  // ---------- Um passo ----------

  private tocarPasso(passo: number, t: number): void {
    const s = passo % PASSOS_POR_COMPASSO, compasso = Math.floor(passo / PASSOS_POR_COMPASSO);
    if (s === 0) this.noBoss = this.clima === 'boss';
    const boss = this.noBoss, quatro = compasso % 4, ultimoDosOito = compasso % 8 === 7;
    const ponte = !boss && compasso >= 16 && compasso < 24;
    const acorde = boss ? ACORDES_DO_BOSS[quatro]! : ACORDES[compasso]!;

    // Bateria. Na ponte ela fica pela metade e cresce no fim, para o refrão voltar com força.
    const metade = ponte && compasso < 22;
    if (TUM.includes(s) && !(metade && s !== 0)) this.tum(t);
    if (TCHA.includes(s) && !(metade && s !== 12)) this.tcha(t, s === 12 ? 1 : 0.72);
    if (ultimoDosOito && VIRADA.includes(s)) this.tambor(t, 210 - (s - 13) * 45);
    if (compasso === 23 && s % 2 === 0) this.tcha(t, 0.3 + s * 0.035);
    if (s % 4 === 2) this.prato(t, 0.16, 0.5);
    else if (s % 2 === 0) this.prato(t, 0.035, 0.32);
    else if (this.clima === 'horda' || boss) this.prato(t, 0.025, 0.2);
    if (passo % 128 === 0 && !boss) this.prato(t, 0.9, 0.55);

    // Baixo colado na batida
    if ([0, 3, 6, 8, 10, 12].includes(s) && !(metade && s % 8 !== 0)) this.baixo(t, acorde.baixo + (s === 6 || s === 12 ? 12 : 0) - 12, s === 0 || s === 12 ? 2.6 : 1.7);

    // Melodia; na segunda parte ganha uma terça por cima, e no fim, a oitava
    const linha = boss ? RIFF_DO_BOSS[quatro]! : MELODIA[compasso]!;
    for (const [quando, nota, dura] of linha) {
      if (quando !== s) continue;
      this.voz(t, nota, dura * PASSO, boss ? 0.31 : 0.29);
      if (boss) this.voz(t, nota + 12, dura * PASSO, 0.13);
      else if (compasso >= 8 && compasso < 16) this.voz(t, tercaAcima(nota), dura * PASSO, 0.13);
      else if (compasso >= 24) this.voz(t, nota + 12, dura * PASSO, 0.1);
    }
    // Resposta curtinha no buraco que a melodia deixa
    if (!boss && !ponte && quatro % 2 === 1 && s === 15) this.grito(t);

    const n = acorde.notas, ordem = [0, 1, 2, 1, 0, 2, 1, 2];
    this.arpejo(t, n[ordem[s % 8]!]! + (s >= 8 ? 12 : 0) + (boss ? 12 : 0));
    if (s === 0) this.cama(t, n, PASSO * PASSOS_POR_COMPASSO);
  }

  // ---------- Instrumentos ----------

  private envelope(canal: Canal, t: number, ataque: number, pico: number, dura: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(pico, t + ataque);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dura);
    g.connect(this.canais[canal]);
    return g;
  }
  private som(t: number, dura: number, freq: number, onda: OscillatorType | PeriodicWave, destino: AudioNode, desafina = 0): OscillatorNode {
    const o = this.ctx.createOscillator();
    if (onda instanceof PeriodicWave) o.setPeriodicWave(onda); else o.type = onda;
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = desafina;
    o.connect(destino);
    o.start(t);
    o.stop(t + dura + 0.02);
    return o;
  }
  private rufar(t: number, dura: number, tipo: BiquadFilterType, corte: number, q: number, destino: AudioNode): void {
    const f = this.ctx.createBiquadFilter(), n = this.ctx.createBufferSource();
    n.buffer = this.ruido;
    f.type = tipo; f.frequency.value = corte; f.Q.value = q;
    n.connect(f).connect(destino);
    n.start(t, ((t * 7.13) % 1) * 0.3, dura);
  }

  private tum(t: number): void {
    const o = this.som(t, 0.26, 180, 'sine', this.envelope('tum', t, 0.002, 0.62, 0.26));
    o.frequency.exponentialRampToValueAtTime(54, t + 0.1);
    this.rufar(t, 0.02, 'highpass', 2500, 0.5, this.envelope('tum', t, 0.001, 0.22, 0.02));
    const b = this.bombeio.gain;
    b.setTargetAtTime(0.5, t, 0.008);
    b.setTargetAtTime(1, t + 0.06, 0.06);
  }
  private tcha(t: number, forca: number): void {
    for (const [atraso, v] of [[0, 0.32], [0.011, 0.38], [0.024, 0.55]] as const) this.rufar(t + atraso, 0.16, 'bandpass', 1750, 0.9, this.envelope('tcha', t + atraso, 0.001, v * forca, atraso === 0.024 ? 0.16 : 0.03));
    const o = this.som(t, 0.09, 330, 'triangle', this.envelope('tcha', t, 0.001, 0.3 * forca, 0.09));
    o.frequency.exponentialRampToValueAtTime(190, t + 0.07);
  }
  private tambor(t: number, freq: number): void {
    const o = this.som(t, 0.2, freq * 1.5, 'sine', this.envelope('tcha', t, 0.002, 0.65, 0.2));
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.07);
  }
  private prato(t: number, dura: number, v: number): void { this.rufar(t, dura, 'highpass', 7600, 0.7, this.envelope('prato', t, 0.001, v * 0.36, dura)); }

  private baixo(t: number, midi: number, passos: number): void {
    const dura = passos * PASSO, f = this.ctx.createBiquadFilter(), g = this.envelope('baixo', t, 0.004, 0.3, dura + 0.05);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1900, t);
    f.frequency.exponentialRampToValueAtTime(480, t + dura);
    f.connect(g);
    const o = this.som(t, dura, hz(midi) * 1.35, 'sawtooth', f);
    o.frequency.exponentialRampToValueAtTime(hz(midi), t + 0.028);
    this.som(t, dura, hz(midi), 'triangle', g);
  }
  private voz(t: number, midi: number, dura: number, v: number): void {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(v * 0.62, t + 0.08);
    g.gain.setValueAtTime(v * 0.62, t + Math.max(0.08, dura - 0.03));
    g.gain.exponentialRampToValueAtTime(0.0008, t + dura + 0.05);
    g.connect(this.canais.voz);
    for (const d of [-7, 7]) {
      const o = this.som(t, dura + 0.05, hz(midi), this.pulso, g, d);
      if (dura > 0.35) for (let k = 0; k < 4; k++) o.detune.setTargetAtTime(d + (k % 2 ? -16 : 16), t + 0.22 + k * 0.08, 0.03);
    }
  }
  private arpejo(t: number, midi: number): void { this.som(t, 0.1, hz(midi + 12), this.fino, this.envelope('arpejo', t, 0.002, 0.13, 0.1)); }
  private cama(t: number, notas: readonly number[], dura: number): void {
    const f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(700, t);
    f.frequency.linearRampToValueAtTime(1500, t + dura * 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.12);
    g.gain.setValueAtTime(0.055, t + dura - 0.1);
    g.gain.linearRampToValueAtTime(0.0001, t + dura + 0.06);
    f.connect(g).connect(this.canais.cama);
    for (const n of notas) for (const d of [-9, 9]) this.som(t, dura + 0.06, hz(n - 12), 'sawtooth', f, d);
  }
  /** Um "ê!" sintético: dois formantes de vogal sobre uma serra. */
  private grito(t: number): void {
    const g = this.envelope('voz', t, 0.012, 0.5, 0.17);
    for (const [freq, q] of [[520, 9], [1950, 11]] as const) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      f.connect(g);
      const o = this.som(t, 0.17, 236, 'sawtooth', f);
      o.frequency.exponentialRampToValueAtTime(196, t + 0.16);
    }
  }
}

/** Terça acima dentro de lá menor. */
function tercaAcima(midi: number): number {
  const escala = [0, 2, 3, 5, 7, 8, 10];
  const grau = escala.indexOf((((midi - 69) % 12) + 12) % 12);
  if (grau < 0) return midi + 3;
  const alvo = grau + 2;
  return midi - escala[grau]! + escala[alvo % 7]! + (alvo >= 7 ? 12 : 0);
}
