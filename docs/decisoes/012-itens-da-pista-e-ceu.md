# 012 · Itens da pista, perigo no céu e a cidade apagada

## Perigo no voo

- **Obstáculos:** passarela, ônibus flutuando, torre e outdoor, todos com borda e X vermelhos. De uma casa do céu sempre dá tempo de chegar a qualquer outra, e sobram pelo menos três casas livres de nove.
- **Inimigos:** drones e cursores atacam uma casa por vez. Como na rua, o golpe só acontece se houver saída. Dá para derrubá-los.
- **Moedas:** em três de cada quatro trechos, elas mostram o caminho livre. No resto é preciso olhar.
- **Bater não mata.** A pessoa cai na rua e fica 3 segundos sem levar dano. Não gasta escudo, vida extra nem moto.

Um robô que erra 3% das decisões cai em 18% dos voos no nível 1 e em 38% no nível 5: melhorar o jetpack também aumenta o desafio. O que não erra nunca caiu.

## Itens

| Item | O que faz | Nível 1 a 5 | Aparece a cada |
|---|---|---|---|
| Munição infinita | Não gasta balas nem esfria | 5 a 10 s | 7 km |
| Jetpack | Voa acima da rua | 500 a 1.500 m | 8 km |
| Ímã forte | Puxa moedas das três faixas | 8 a 18 s | 9 km |
| Câmera lenta | O mundo anda pela metade, a pessoa não | 4 a 8 s | 11 km |
| Pulso | Limpa a tela e fere o boss | 12 a 25% da vida dele | 11 km |
| Coração perdido | Vale um coração de verdade | não melhora | 67 km |

> Com a moto na lista, os números mudaram. Os atuais estão na [decisão 013](013-salto-da-moto.md).

Somando todos, é um item a cada 1,7 km, perto de um por minuto (medido em 600 km).

- Na primeira volta sempre vem um. Qual deles é sorteado.
- O mesmo nunca vem duas vezes seguidas.
- Cada fase tem seus pesos: munição e pulso saem mais na horda e no boss, ímã e jetpack na fase de obstáculos.
- O coração só aparece depois de 2 mil metros, no máximo um por corrida. O servidor confere isso e soma o valor dele ao que a conta já ganhou.

Preços das melhorias são provisórios.

## A cidade apagada

Do alto dava para ver terreno vazio atrás da primeira fileira de prédios. Em vez de encher de prédios, que pesaria nos celulares, essa parte já foi apagada: um mar de gosma com restos de prédios derretendo (`src/render/vazio.ts`). Vale para qualquer mapa. No menu, antes de a gosma atacar, a cidade ainda está inteira.
