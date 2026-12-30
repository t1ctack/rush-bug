import { describe, expect, it } from 'vitest';
import { regras } from '../firebase/regras';
import { CARTAS } from '../src/config/cartas';
import { apelidoValido, corridaPossivel, CUSTOS, patrimonio } from '../src/config/limites';
import { comprarArma, comprarCoracoes, comprarMotos, escolherPrimeiro, melhorarCarta, melhorarMoto, progressoInicial, resgatar } from '../src/dados/progresso';
import { JogadorRobo } from '../src/sim/jogador-robo';
import { Partida, type Efeito } from '../src/sim/partida';
import type { Evento } from '../src/sim/corrida';
import { corridaDe } from '../src/dados/conta';

describe('limites do servidor', () => {
  it('as regras do banco estão em dia com a configuração (npm run regras)', async () => {
    await expect(regras()).toMatchFileSnapshot('../firebase/firestore.rules');
  });

  it('comprar nunca aumenta o patrimônio', () => {
    const p = progressoInicial();
    escolherPrimeiro(p, 'menina');
    p.moedas = 60_000;
    let antes = patrimonio(p);
    expect(antes).toBe(60_000);
    const compras = [() => comprarArma(p, 'rajada'), () => comprarArma(p, 'rajada'), () => comprarArma(p, 'canhao'), () => comprarArma(p, 'pistola'), () => comprarCoracoes(p, 1), () => comprarMotos(p, 1), () => comprarCoracoes(p, 0),
      () => resgatar(p, 'menino'), () => melhorarMoto(p), ...CARTAS.map((c) => () => melhorarCarta(p, c.id))];
    for (const comprar of compras) {
      expect(comprar()).toBe(true);
      expect(patrimonio(p)).toBeLessThanOrEqual(antes);
      antes = patrimonio(p);
    }
  });

  it('nenhuma tabela de preço tem buraco', () => {
    for (const t of [...Object.values(CUSTOS.armas), CUSTOS.carta, CUSTOS.moto]) for (let i = 2; i < t.length; i++) expect(t[i]!).toBeGreaterThan(t[i - 1]!);
  });

  it('corridas de verdade passam, corridas inventadas não', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const p = new Partida(seed, { arma: 'rajada', nivelDaArma: 5, nivelDasCartas: { ...progressoInicial().cartas }, nivelDaMoto: 5, vantagem: { pente: 1.5, vidas: 2 } }), r = new JogadorRobo(1);
      r.motos = 3;
      const ev: Evento[] = [], ef: Efeito[] = [];
      while (p.estado.vivo && p.estado.tempo < 240) { r.jogar(p, ev, ef); p.avancar(ev, ef); ev.length = ef.length = 0; }
      expect(corridaPossivel(corridaDe(p, 'menino', 'x'))).toBe(true);
    }
    const boa = { id: 'x', personagem: 'menino', distancia: 1200, duracao: 60, mortes: 20, bosses: 1, bossesFugidos: 0, moedas: 150 };
    expect(corridaPossivel(boa)).toBe(true);
    for (const falsa of [{ distancia: 9000 }, { mortes: 400 }, { bosses: 3 }, { moedas: 5000 }, { duracao: -1 }, { distancia: 10.5 }]) expect(corridaPossivel({ ...boa, ...falsa })).toBe(false);
  });

  it('apelido', () => {
    expect(['Luis', 'gabi_2', 'A1_'].every(apelidoValido)).toBe(true);
    expect(['ab', 'nome com espaço', 'joão', '<b>oi</b>', 'x'.repeat(17), 'a@b.com'].some(apelidoValido)).toBe(false);
  });
});
