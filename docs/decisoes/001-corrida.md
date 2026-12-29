# 001. Regras da corrida

**Data:** 29/12/2026

## Decidido pelo Luis

- **Uma vida por corrida.** Bateu, acabou.
- **Corações funcionam como as chaves do Subway Surfers.** São comprados com moedas do jogo, acumulam sem limite e servem para continuar depois de uma batida. Não se renovam a cada corrida.
- **Preço justo, sem dinheiro real.**
- **Celular em pé ou deitado**, à escolha de quem joga.
- **Ritmo parecido com o do Subway Surfers.**

## Valores provisórios

A velocidade do Subway Surfers não é publicada. Os números foram escolhidos para dar uma sensação parecida e ficam em `src/config/ajustes.ts`.

| O quê | Valor |
|---|---|
| Velocidade | de 14 a 30 m/s |
| Troca de faixa | 0,15 s |
| Pulo | 1,75 m, de 0,62 a 0,52 s |
| Tempo entre linhas de obstáculos | de 1,25 a 0,72 s |

## Tropeço (em avaliação)

Bater de lado não mata na hora: o boneco volta para a faixa e tropeça. Tropeçar de novo em menos de 4 s encerra a corrida. O tempo fica em `tropeco.recuperacao`.

## Corações (proposta para a Etapa 2)

- Continuar custa 1 coração, depois 2, 4, 8, dobrando dentro da mesma corrida. Na corrida seguinte volta a 1.
- Ao continuar, os obstáculos próximos somem e o jogador fica protegido por um instante.
- O preço em moedas sai de medição: quanto uma corrida comum rende de verdade.
- O ranking mostra quando a corrida usou corações.
