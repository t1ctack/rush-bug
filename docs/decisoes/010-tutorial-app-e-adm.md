# 010 · Tutorial, app e conta ADM

## Tutorial

Começa sozinho na primeira vez, logo depois de escolher o personagem, e fica em Configurações, Como jogar.

- **É o jogo de verdade.** São oito lições na mesma rua, com a mesma física. Dá para testar sem abrir o navegador (`src/sim/treino.ts`).
- **O tempo espera.** Perto do obstáculo a cena desacelera e congela até a pessoa fazer o gesto. Quem bate mesmo assim repete a lição.
- **Não vale nada.** Moedas, recordes e ranking ficam de fora.
- **No fim,** explica a volta, os avisos e os corações, e recomenda instalar.

## Instalar como app

O jogo é um PWA: ganha ícone, abre em tela cheia e roda sem internet. É de graça e não passa por loja. No Android e no computador o próprio navegador oferece o botão. No iPhone só dá pelo menu Compartilhar, então explicamos o caminho. O ícone é o nome do jogo, na letra e nas cores do título.

`vite.config.ts` gera a lista de arquivos do `sw.js` a cada versão. A página vem sempre da rede quando há conexão, para a atualização chegar logo.

## Conta ADM

Só a conta do dono, presa pelo identificador que o Google dá (`src/config/adm.ts`). Copiar o apelido não adianta.

- **Coroa** do lado do nome, no menu, na conta e no ranking.
- **Modo teste:** tudo liberado, com moedas, corações e motos sem fim, e botões na loja para subir e descer cada nível.
- **O ranking continua justo.** O modo teste usa um progresso à parte, só no aparelho, e as corridas não sobem. Desligado, a conta joga e pontua como qualquer outra.
- **Uma exceção só no servidor.** Esta conta troca de apelido sem pagar (veja [009](009-contas.md)). Moedas, compras e corridas seguem as mesmas regras de todo mundo.
