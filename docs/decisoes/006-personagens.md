# 006 · Escolha, resgate e corpo dos personagens

**Escolha e resgate.** No primeiro acesso a pessoa escolhe um dos dois. O outro fica bloqueado e custa moedas **e** corações, na loja. O preço vem da raridade (`src/config/personagens.ts`):

| Raridade | Moedas | Corações |
|---|---|---|
| Comum | 3.000 | 5 |
| Raro | 8.000 | 15 |
| Épico | 18.000 | 30 |
| Lendário | 40.000 | 60 |

Valores provisórios. Com 230 a 380 moedas por volta depois da primeira, um comum sai em umas dez voltas. Quem já jogava mantém moedas e corações e passa pela escolha uma vez.

**Nada atravessando nada.**
- A barra da camiseta acompanha as coxas com os mesmos pesos da bermuda que está por baixo, então uma não fura a outra.
- O cabelo comprido pende das costas, não da cabeça, só balança para fora e abre sozinho quando a cabeça avança. As mechas da frente seguem o peito.
- Poses em que as mãos encostam no corpo (braços cruzados) foram trocadas.

**Tecido.** Trama, canelado, sarja e camuflagem são desenhados no shader, na posição original da roupa: não borram e não escorregam quando o corpo mexe.

**Rosto.** Cada parte dos olhos e da boca traz a altura para onde vai ao fechar. Piscar, falar e arregalar são quatro números, sem ossos nem arquivos a mais. Só funciona de frente, no menu e na abertura.

**Luis e Gabi.** Nomes e vantagens definidos pelo autor. São personagens comuns, então cada um tem uma coisa só, fácil de entender:

- **Luis, pente maior:** 50% mais balas em qualquer arma. A espera depois de esvaziar é a mesma.
- **Gabi, duas vidas a mais:** as duas primeiras batidas não derrubam. Na corrida aparecem dois corações verdes, que se apagam conforme são gastos. Não consome corações da carteira.

Com o robô, em duas voltas, a diferença de moedas entre os dois fica em torno de 5%: um não torna o outro inútil.
