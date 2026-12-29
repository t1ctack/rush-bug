# Rush Bug

Corrida infinita 3D com tiro e elementos de roguelike, feita para o navegador.

O jogo se passa dentro de um videogame antigo que está deixando de existir. A cidade se desfaz atrás do jogador, e parar é ser apagado.

> Corra, evolua e sobreviva. Ou você será deletado!

**Situação:** Etapa 1 de 7, protótipo da corrida. O boneco e o cenário são provisórios.

## Como rodar

Precisa do Node 22 ou mais novo.

```bash
npm install
npm run dev        # abre o jogo em modo de desenvolvimento
npm test           # testes das regras e o robô que joga a pista
npm run build      # versão final em dist/
npm run build:unico  # o jogo inteiro num arquivo HTML só
```

## Controles

| Ação | Computador | Celular |
|---|---|---|
| Trocar de faixa | A e D, ou setas | deslizar para os lados |
| Pular | W, ou seta para cima | deslizar para cima |
| Deslizar | S, ou seta para baixo | deslizar para baixo |
| Pausar | Esc ou P | botão de pausa |
| Painel de desempenho | F | |

No celular, a pessoa escolhe jogar em pé ou deitado. Se o aparelho não girar, o jogo gira sozinho.

## Como o código se organiza

```
src/
  config/   todos os números de balanceamento
  sim/      regras puras da corrida, sem nada de 3D
  render/   three.js: só desenha o que a sim diz
  input/    teclado e toque viram as mesmas ações
  ui/       telas e preferências
tests/      regras, colisões e o robô
docs/       decisões do projeto
```

A `sim` roda em passos fixos de 1/120 s e não conhece o three.js. Por isso dá para testar uma corrida inteira sem abrir o jogo.

## Toda pista tem saída

A pista nasce de um número (seed). Ao criar cada linha de obstáculos, o gerador confere se há caminho a partir de **todas** as faixas em que o jogador pode estar. Depois, um robô joga pistas inteiras com a mesma simulação do jogo, apertando no máximo uma tecla a cada 0,2 s e sem poder tropeçar. Se ele não passa, o teste falha.

Para testar mais pistas: `SEEDS=300 METROS=4000 npm test`.

## Créditos

Veja [CREDITOS.md](CREDITOS.md).
