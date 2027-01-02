# 011 · Dificuldade, armas, moto, jetpack e personagens

## Dificuldade

**Problema.** A velocidade para de subir perto dos 7 mil metros, e dali em diante o jogador continuava melhorando com as cartas. A corrida ficava mais fácil com o tempo.

**Agora.** A velocidade segue com o mesmo teto. Quem aperta depois dele são os inimigos: mais vida, mais gente, menos pausa entre golpes e, às vezes, dois atacando juntos. As linhas de obstáculos também chegam um pouco mais perto. O aviso antes de cada golpe não encolhe mais.

Batidas por minuto de um robô que erra 3% das decisões, em 30 corridas, do primeiro ao último trecho de 4 km (até 32 km):

| Arma | Antes | Agora |
|---|---|---|
| Canhão, nível 3 | 0,8 → 0,5 | 0,9 → 1,1 |
| Pistola, nível 1 | não medido | 0,9 → 1,6 |
| Rajada, nível 1 | não medido | 1,0 → 2,0 |

**Sempre existe saída.** O jogo já simulava uma fuga antes de aceitar cada golpe. Duas coisas ficaram mais exigentes:

- A fuga precisa continuar segura por quase 2 segundos depois do golpe, para não levar a um beco.
- Ela precisa funcionar em instantes diferentes. Antes, um golpe raro podia ter uma saída de poucos milésimos de segundo, que nenhuma pessoa acharia.

Com isso, o robô que não erra fez 60 corridas de 32 km com a pistola inicial sem bater nenhuma vez.

## Armas

Cada uma tem um motivo para ser melhorada, mesmo por quem já tem as outras.

| Arma | Vantagem | Desvantagem |
|---|---|---|
| Pistola | Trava o inimigo e cancela o golpe que ele preparava | Acerta um por vez |
| Rajada | Dobro do dano no boss | Demora a esfriar e não trava ninguém |
| Canhão | A explosão pega quem está perto | Três tiros e metade do dano no boss |

## O que cada melhoria muda

A loja mostra o valor de agora e, em verde, o de depois da compra. Cada carta declara as próprias medidas em `src/config/cartas.ts`, e um teste falha se algum nível não mudar nada.

O teste nasceu de um erro: o Coração Extra somava 0,2 batida por nível e arredondava para baixo, então nenhum nível fazia efeito. Agora cada nível dá mais segundos sem levar dano depois da batida, e a raridade define quanto (valores provisórios):

| Raridade | Batidas | Nível 1 | Por nível | Nível 5 |
|---|---|---|---|---|
| Comum | 1 | 3 s | +1 s | 7 s |
| Rara | 1 | 4 s | +1,5 s | 10 s |
| Lendária | 2 | 5 s | +2 s | 13 s |

Antes a rara era idêntica à comum nessa carta. Um teste garante que nenhuma carta tenha duas raridades iguais.

## Moto

> Ela ganhou o salto e passou a aparecer na pista na [decisão 013](013-salto-da-moto.md).

Voar não combinava com o resto: tirava a pessoa da corrida e não podia ser usada no boss. Agora ela é um **escudo na rua**, em qualquer fase.

- Dura de 15 a 30 segundos, conforme a bateria.
- Ao bater, quebra no lugar do jogador. Ao bater ou descarregar, sobram 3 segundos de proteção.
- Em cima dela, cada moeda da pista vale 2. Valor provisório.

## Jetpack

Voa de 500 a 1.500 metros, conforme o nível. O relógio da fase para durante o voo, e a rua está livre no pouso.

> A primeira versão não tinha perigo nenhum no céu e ficou fácil demais. Veja a [decisão 012](012-itens-da-pista-e-ceu.md).

Melhorar custa 800, 2.000, 4.200 e 8.000 moedas. Valores provisórios. Contas antigas não têm esse campo no banco e valem nível 1.

## Personagens

Ganharam uma tela própria, aberta pelo menu, com nome, raridade e vantagem de cada um. A lista sai de `src/config/personagens.ts`, então um personagem novo aparece ali sozinho. A aba na loja continua.
