# 013 · Salto da moto, e a moto na pista

**Pedido.** O pulo da moto precisa passar por cima de qualquer obstáculo ou ataque, e ela precisa aparecer no caminho.

## O salto

- Sobe a 6,2 metros. O obstáculo mais alto tem 3,1 e o maior golpe do boss vai até 4. Acima de 4,6 nada acerta.
- Na descida, se embaixo houver obstáculo ou golpe, ela **plana** até abrir um vão e então mergulha. Assim dá para passar por uma fila de caminhões de 24 metros.
- Ela procura meio segundo de chão livre depois do pouso, para dar tempo de reagir. A exigência cai enquanto plana, para ninguém ficar preso no ar: metade dos saltos plana menos de 0,15 s, e o pior em 31 mil durou 3 s.
- Apertar para baixo no ar mergulha. Se não houver onde pousar, ela plana do mesmo jeito.
- Trocou de faixa no meio da descida e caiu em cima de algo? Ela volta a subir.
- Na subida ela também não bate. Vale apertar em cima da hora.
- Se a bateria acabar no meio do salto, ela ainda leva a pessoa até o chão.
- De moto, o aviso de golpe é sempre "Pule".

O escudo continua: batendo no chão, a moto quebra no lugar da pessoa.

**Justiça.** Os ataques continuam exigindo uma saída a pé, sem contar com a moto.

**Prova.** Um jogador que nunca troca de faixa e só pula atravessou 144 km de obstáculos, hordas e bosses. Dos golpes, 2.753 passaram pela faixa dele, e nenhum acertou. Outro, que troca de faixa e mergulha ao acaso no meio do salto, também não bateu. Na lição do tutorial, 200 tentativas apertando de tudo passaram sem batida. Os testes ficam em `tests/partida.test.ts` e `tests/treino.test.ts`.

## Na pista

Passar por cima monta na hora, sem gastar o estoque. Quem já está em uma não a encontra no sorteio; se pegar outra que já estava na pista, a bateria volta a 100%.

Para os outros itens não ficarem raros demais, a chance de aparecer um item por fase subiu. Medido em 480 km:

| Item | Aparece a cada |
|---|---|
| Moto | 7 km |
| Jetpack | 7 km |
| Munição infinita | 8 km |
| Ímã forte | 9 km |
| Câmera lenta | 10 km |
| Pulso | 14 km |
| Coração perdido | 48 km |
| Qualquer um | 1,4 km |
