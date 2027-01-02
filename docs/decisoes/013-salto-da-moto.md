# 013 · Salto da moto, e a moto na pista

**Pedido.** O pulo da moto precisa passar por cima de qualquer obstáculo ou ataque, e ela precisa aparecer no caminho.

## O salto

- Sobe a 6,2 metros. O obstáculo mais alto tem 3,1 e o maior golpe do boss vai até 4. Acima de 4,6 nada acerta.
- Na descida, se embaixo houver obstáculo ou golpe, ela **plana** até abrir um vão e então mergulha. Assim dá para passar por uma fila de caminhões de 24 metros. No comum são 0,3 s planando; no pior caso medido, 2,3 s.
- Apertar para baixo no ar cancela o salto e cai na hora.
- Se a bateria acabar no meio do salto, ela ainda leva a pessoa até o chão.
- De moto, o aviso de golpe é sempre "Pule".

O escudo continua: batendo no chão, a moto quebra no lugar da pessoa.

**Justiça.** Os ataques continuam exigindo uma saída a pé, sem contar com a moto.

**Prova.** Um jogador que nunca troca de faixa e só pula atravessou 144 km de obstáculos, hordas e bosses. Dos golpes, 2.753 passaram pela faixa dele, e nenhum acertou. O teste fica em `tests/partida.test.ts`.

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
