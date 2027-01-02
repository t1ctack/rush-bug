<a href="https://rushbug-game.web.app"><img src="docs/imagens/capa.webp" width="100%" alt="Rush Bug: Luis e Gabi numa esquina de São Paulo, com o nome do jogo ao lado"></a>

# Rush Bug

Corrida infinita 3D com tiro e elementos de roguelike, feita para o navegador. O jogo se passa dentro de um videogame antigo que está deixando de existir: a cidade se desfaz atrás do jogador, e parar é ser apagado.

**[Jogar agora](https://rushbug-game.web.app)**, no computador ou no celular. Dá para instalar como app.

| | |
|---|---|
| ![Corrida em São Paulo, embaixo do viaduto](docs/imagens/saopaulo.webp) | ![Luta com o boss, um fliperama gigante](docs/imagens/boss.webp) |
| ![Voo de jetpack entre ônibus flutuantes e outdoors](docs/imagens/voo.webp) | ![Rampa para uma plataforma, na cidade neon](docs/imagens/plataforma.webp) |

## O que tem por baixo

- **Regras separadas do desenho.** A corrida inteira roda sem abrir o navegador, em passos fixos e com sorteio reproduzível.
- **Sempre dá para escapar.** Nenhum obstáculo ou ataque entra na pista sem o jogo provar que existe uma saída. Um robô joga centenas de corridas nos testes.
- **Mundo modelado por código.** Personagens, cidade, inimigos e boss nascem de scripts do Blender em Python.
- **Contas sem servidor próprio.** Regras do banco, geradas dos mesmos preços do jogo, recusam moeda inventada e corrida impossível. Elas são testadas a cada envio.
- **Entrega automática.** Cada envio que passa nos testes vai para o ar sozinho, sem senha guardada.

As escolhas estão explicadas em [docs/decisoes](docs/decisoes).

## O ciclo

Cada volta tem três fases, e a seguinte é sempre mais rápida e mais cheia:

1. **Obstáculos:** desviar, pular, deslizar e subir em plataformas, com poucos inimigos.
2. **Horda:** pista mais livre e muitos inimigos voando e atacando.
3. **Boss:** derrotar ou sobreviver até ele fugir. Depois, escolher 1 de 3 cartas. Matar o boss aumenta em 75% a chance de sair carta melhor.

A **moto** salta por cima de qualquer obstáculo ou golpe, até no boss, e quebra no lugar do jogador se bater. Dá para chamar uma do estoque ou pegar na pista. O **jetpack** leva para o céu, com muitas moedas, obstáculos e inimigos: bater lá em cima só derruba.

Outros itens aparecem de vez em quando: ímã forte, munição infinita, câmera lenta, pulso e, bem raramente, um coração.

Cada arma tem uma vantagem e uma desvantagem: a **Pistola** trava inimigos, a **Rajada** destrói bosses e o **Canhão** limpa a horda.

O cenário é sorteado e muda no meio da corrida: um portal de gosma leva de **São Paulo** à **cidade neon** e de volta.

Entre as corridas, as moedas compram motos e corações e melhoram armas, power-ups, os itens da pista e a bateria da moto.

**Luis** carrega 50% mais balas no pente. **Gabi** aguenta duas batidas a mais. Quem não foi escolhido no primeiro acesso fica preso, e o resgate custa moedas e corações.

Na primeira vez, um tutorial jogável ensina cada movimento. Dá para refazer nas configurações.

## Contas e ranking

Dá para jogar sem conta, com o progresso salvo no navegador. Quem entra com o Google leva o progresso para qualquer aparelho e aparece nos rankings de distância, inimigos e bosses. Os outros só veem apelido, personagem e recordes. As regras do banco conferem saldo e corridas (veja [docs/decisoes/009-contas.md](docs/decisoes/009-contas.md)).

## Como rodar

Precisa do Node 22 ou mais novo.

```bash
npm install
npm run dev        # abre o jogo em modo de desenvolvimento
npm test           # testes das regras e o robô que joga a pista
npm run build      # versão final em dist/
npm run build:unico  # o jogo inteiro num arquivo HTML só
npm run regras     # regera as regras do banco a partir da configuração
npm run test:regras  # testa as regras num Firebase local (precisa de Java 25)
```

## Controles

| Ação | Computador | Celular |
|---|---|---|
| Trocar de faixa | A e D, ou setas | deslizar para os lados |
| Pular | W, ou seta para cima | deslizar para cima |
| Deslizar | S, ou seta para baixo | deslizar para baixo |
| Atirar | mirar com o mouse e clicar | tocar no inimigo |
| Recarregar | R | sozinho, ao esvaziar |
| Chamar a moto | E | ícone da moto |
| Pausar | Esc ou P | botão de pausa |
| Painel de desempenho | F | |

Tudo isso também está em **Configurações**, dentro do jogo, junto com som, créditos e qualidade gráfica (automática, baixa, média ou alta). No celular, a pessoa escolhe jogar em pé ou deitado. Se o aparelho não girar, o jogo gira sozinho.

## Como o código se organiza

```
src/
  config/   todos os números de balanceamento
  sim/      regras puras: corrida, inimigos, boss, cartas, sem nada de 3D
  render/   three.js: só desenha o que a sim diz
  input/    teclado e toque viram as mesmas ações
  ui/       telas, loja e ícones
  audio/    música e efeitos, tudo sintetizado
  dados/    progresso salvo, compras e envio para a conta
  nuvem/    o serviço de contas, atrás de uma interface só
firebase/   regras do banco, geradas da configuração
blender/    modelos 3D, por código
tests/      regras, colisões, compras e o robô
docs/       decisões do projeto
```

A `sim` roda em passos fixos de 1/120 s e não conhece o three.js. Por isso dá para testar uma corrida inteira sem abrir o jogo.

## Sempre existe saída

**Na pista:** ao criar cada linha de obstáculos, o gerador confere se há caminho a partir de todas as faixas em que o jogador pode estar.

**Nos ataques:** antes de atacar, cada inimigo e cada boss simula os próximos segundos, com os obstáculos, os outros ataques e um tempo de reação humano. Sem saída, o ataque não acontece.

**Na prova:** um robô joga pistas e partidas inteiras com a mesma simulação do jogo. Se ele morre, o teste falha.

```bash
SEEDS=300 METROS=4000 PARTIDAS=100 npm test
```

## Créditos

Veja [CREDITOS.md](CREDITOS.md).

## Licença

Copyright (c) 2026 Luis Felipe. Todos os direitos reservados: dá para ler o código, mas não copiar nem reutilizar sem autorização (veja [LICENSE](LICENSE)). O material de terceiros segue as próprias licenças, em [CREDITOS.md](CREDITOS.md).
