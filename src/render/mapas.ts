import * as THREE from 'three';
import type { Grafico } from '../config/graficos';
import type { Pista } from '../sim/pista';
import { Cidade } from './cidade';
import { CORES } from './cores';
import { Estrada } from './estrada';
import { Obstaculos } from './obstaculos';
import type { IdMapa } from './roteiro';
import { CidadePaulistana, EstradaPaulistana, ObstaculosPaulistanos } from './saopaulo';

/** Luz, céu e névoa de um mapa. */
export interface Luz { nevoa: number; ceuAlto: number; ceuMeio: number; ceuBaixo: number; nuvens: number; sol: number; solForca: number; solDe: readonly [number, number, number]; ceu: number; chao: number; ambiente: number; /** Terreno entre os prédios, já com a luz do mapa. */ terreno: number }

export const LUZES: Record<IdMapa, Luz> = {
  // Fim de tarde com o céu meio encoberto da cidade
  saopaulo: { nevoa: 0xe3bfae, ceuAlto: 0x5f86a8, ceuMeio: 0xa9bfc6, ceuBaixo: 0xf5cfa8, nuvens: 1, sol: 0xffdcb8, solForca: 2.9, solDe: [-8, 11, 10], ceu: 0xdbe6f5, chao: 0xa98d80, ambiente: 1.95, terreno: 0x8a7f78 },
  neon: { nevoa: CORES.nevoa, ceuAlto: CORES.ceuAlto, ceuMeio: CORES.ceuMeio, ceuBaixo: CORES.ceuBaixo, nuvens: 0, sol: 0xffe2d2, solForca: 2.3, solDe: [-7, 15, 6], ceu: 0xb9b4ff, chao: 0x4a3570, ambiente: 2.1, terreno: 0x1d1846 },
};

/** O que todo mapa precisa saber fazer. Para criar outro: implemente isto, dê uma luz a ele e ponha o nome na lista do roteiro. */
export interface Mapa {
  readonly grupo: THREE.Group;
  /** meu: só os lotes deste mapa são desenhados; dois mapas dividem a rua perto do portal. */
  atualizar(distancia: number, tempo: number, calma: number, meu: (lote: number) => boolean, presenca: number): void;
  desviar(pista: Pista, indice: number, distancia: number, meu: (metro: number) => boolean, visivel: boolean): void;
}

function juntar(partes: { grupo: THREE.Object3D }[]): THREE.Group { const g = new THREE.Group(); partes.forEach((p) => g.add(p.grupo)); return g; }

export function criarMapa(id: IdMapa, grafico: Grafico, nevoa: THREE.Color, faixaNevoa: THREE.Vector2): Mapa {
  if (id === 'saopaulo') {
    const cidade = new CidadePaulistana(grafico, nevoa), rua = new EstradaPaulistana(grafico), obstaculos = new ObstaculosPaulistanos(grafico.leve);
    return {
      grupo: juntar([cidade, rua, obstaculos]),
      atualizar(d, tempo, calma, meu, presenca) { cidade.atualizar(d, tempo, calma, meu, presenca); rua.atualizar(d, meu, tempo); },
      desviar(pista, i, d, meu, visivel) { obstaculos.grupo.visible = visivel; obstaculos.atualizar(pista, i, d, meu); },
    };
  }
  const cidade = new Cidade(nevoa, faixaNevoa, grafico), rua = new Estrada(grafico.frente), obstaculos = new Obstaculos();
  return {
    grupo: juntar([cidade, rua, obstaculos]),
    atualizar(d, tempo, calma, meu) { cidade.atualizar(d, tempo, calma, meu); rua.atualizar(d, meu); },
    desviar(pista, i, d, meu, visivel) { obstaculos.grupo.visible = visivel; obstaculos.atualizar(pista, i, d, meu); },
  };
}
