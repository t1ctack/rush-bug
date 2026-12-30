import { describe, expect, it } from 'vitest';
import { ehAdm } from '../src/config/adm';
import { progressoInicial } from '../src/dados/progresso';
import { ajustar, tudoDoZero, tudoNoMaximo } from '../src/dados/teste';

describe('modo teste do ADM', () => {
  it('só o identificador da conta do dono vale', () => {
    expect([null, undefined, '', 't1ctack', 'ana', 'dono'].some(ehAdm)).toBe(false);
  });
  it('sobe e desce dentro dos limites, sem gastar', () => {
    const p = tudoNoMaximo(), moedas = p.moedas;
    ajustar(p, 'arma:canhao', 1); expect(p.armas.canhao).toBe(tudoNoMaximo().armas.canhao);
    p.arma = 'canhao';
    for (let k = 0; k < 20; k++) { ajustar(p, 'arma:canhao', -1); ajustar(p, 'arma:pistola', -1); ajustar(p, 'carta:ima', -1); ajustar(p, 'moto:', -1); }
    expect(p).toMatchObject({ arma: 'pistola', moto: 1, moedas });
    expect([p.armas.canhao, p.armas.pistola, p.cartas.ima]).toEqual([0, 1, 1]);
  });
  it('sempre sobra um personagem para correr', () => {
    const p = tudoNoMaximo();
    ajustar(p, 'personagem:menino', -1);
    expect(p.personagem).toBe('menina');
    ajustar(p, 'personagem:menina', -1);
    expect(p.personagens).toMatchObject({ menino: false, menina: true });
  });
  it('do zero é igual a quem acabou de chegar, menos o dinheiro', () => {
    const p = tudoDoZero('menina'), novo = progressoInicial();
    expect([p.armas, p.cartas, p.moto]).toEqual([novo.armas, novo.cartas, novo.moto]);
    expect(p.moedas).toBeGreaterThan(1e6);
  });
});
