import { describe, expect, it } from 'vitest';
import { CORACOES, MOTOS } from '../src/config/loja';
import { precoDoResgate, RESGATE } from '../src/config/personagens';
import { comprarArma, comprarCoracoes, comprarMotos, escolherPrimeiro, gastarCoracoes, gastarMoto, interpretar, jaEscolheu, resgatar, melhorarCarta, melhorarMoto, progressoInicial } from '../src/dados/progresso';

describe('progresso', () => {
  it('quem começa tem 10 corações e a pistola', () => {
    const p = progressoInicial();
    expect(p.coracoes).toBe(10);
    expect(p.armas).toEqual({ pistola: 1, rajada: 0, canhao: 0 });
  });

  it('sem saldo, nada muda', () => {
    const p = progressoInicial();
    p.moedas = 50;
    const antes = structuredClone(p);
    expect(comprarArma(p, 'rajada') || comprarCoracoes(p, 0) || melhorarCarta(p, 'ima') || gastarCoracoes(p, 11)).toBe(false);
    expect(p).toEqual(antes);
  });

  it('comprar desconta uma vez só e equipa a arma nova', () => {
    const p = progressoInicial();
    p.moedas = 3000;
    expect(comprarArma(p, 'rajada')).toBe(true);
    expect(p.moedas).toBe(200);
    expect(p.arma).toBe('rajada');
    p.moedas = 1000;
    expect(comprarArma(p, 'rajada')).toBe(true);
    expect(p.armas.rajada).toBe(2);
    expect(p.moedas).toBe(100);
  });

  it('nunca passa do nível máximo nem fica negativo', () => {
    const p = progressoInicial();
    p.moedas = 1e6;
    for (let i = 0; i < 20; i++) { comprarArma(p, 'pistola'); melhorarCarta(p, 'escudo'); melhorarMoto(p); }
    expect(p.moto).toBe(5);
    expect(p.armas.pistola).toBe(5);
    expect(p.cartas.escudo).toBe(5);
    expect(p.moedas).toBeGreaterThan(0);
  });

  it('no primeiro acesso escolhe um, e só um, de graça', () => {
    const p = progressoInicial();
    expect(jaEscolheu(p)).toBe(false);
    expect(escolherPrimeiro(p, 'menina')).toBe(true);
    expect(p.personagem).toBe('menina');
    expect(p.personagens).toEqual({ menino: false, menina: true });
    expect(escolherPrimeiro(p, 'menino')).toBe(false);
  });

  it('o resgate cobra moedas e corações juntos, ou nada', () => {
    const p = progressoInicial(), preco = precoDoResgate('menino');
    escolherPrimeiro(p, 'menina');
    p.moedas = preco.moedas; p.coracoes = preco.coracoes - 1;
    const antes = structuredClone(p);
    expect(resgatar(p, 'menino')).toBe(false);
    expect(p).toEqual(antes);
    p.coracoes = preco.coracoes + 2;
    expect(resgatar(p, 'menino')).toBe(true);
    expect([p.moedas, p.coracoes, p.personagens.menino]).toEqual([0, 2, true]);
    p.moedas = 1e6; p.coracoes = 1e3;
    expect(resgatar(p, 'menino')).toBe(false);
  });

  it('moto é estoque: compra soma, voo gasta uma, sem moto não voa', () => {
    const p = progressoInicial();
    expect(p.motos).toBe(3);
    p.moedas = 2450;
    expect([comprarMotos(p, 0), comprarMotos(p, 1), comprarMotos(p, 0)]).toEqual([true, true, false]);
    expect([p.motos, p.moedas]).toEqual([9, 0]);
    for (let i = 0; i < 9; i++) expect(gastarMoto(p)).toBe(true);
    expect(gastarMoto(p)).toBe(false);
    expect(p.motos).toBe(0);
    expect(MOTOS.pacotes[0].preco).toBeGreaterThan(CORACOES.pacotes[0].preco);
  });

  it('quanto mais raro, mais caro', () => {
    const r = [RESGATE.comum, RESGATE.raro, RESGATE.epico, RESGATE.lendario];
    for (let i = 1; i < r.length; i++) { expect(r[i]!.moedas).toBeGreaterThan(r[i - 1]!.moedas); expect(r[i]!.coracoes).toBeGreaterThan(r[i - 1]!.coracoes); }
  });

  it('salvamento antigo guarda as moedas e volta para a escolha', () => {
    const p = interpretar(JSON.stringify({ moedas: 812, coracoes: 7, personagem: 'menina' }));
    expect([p.moedas, p.coracoes, jaEscolheu(p)]).toEqual([812, 7, false]);
  });

  it('não corre com quem está preso', () => {
    expect(interpretar(JSON.stringify({ personagem: 'menino', personagens: { menina: true } })).personagem).toBe('menina');
  });

  it('conserta um salvamento estragado', () => {
    expect(interpretar('isto não é json')).toEqual(progressoInicial());
    const p = interpretar(JSON.stringify({ moedas: -5, coracoes: 'x', arma: 'canhao', armas: { pistola: 0, rajada: 99 }, personagem: 'outro' }));
    expect(p.moedas).toBe(0);
    expect(p.coracoes).toBe(10);
    expect(p.arma).toBe('pistola');
    expect(p.armas.rajada).toBe(5);
    expect(p.personagem).toBe('menino');
  });
});
