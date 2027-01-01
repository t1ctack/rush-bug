# 009 · Contas, perfil e rankings

## Por que Firebase

| Opção | Por que sim | Por que não |
|---|---|---|
| **Firebase, plano Spark** (escolhido) | Não pede cartão, não para por falta de uso, login do Google pronto | Sem código próprio no servidor: a validação é feita em regras |
| Supabase | SQL de verdade | O plano gratuito pausa o projeto depois de uma semana parado, ruim para um portfólio |
| Cloudflare Workers + D1 | Servidor próprio | Exige montar o login do Google à mão e mais uma conta para cuidar |

Cota gratuita por dia: 50 mil leituras e 20 mil gravações. Uma corrida gasta 3 gravações. Se a cota acabar, o ranking para até o dia seguinte e o jogo continua. Não há cobrança possível sem cadastrar um cartão.

## O que é guardado

- `jogadores/{id}`: progresso. Só o dono lê.
- `jogadores/{id}/partidas/{id}`: personagem, distância, duração, inimigos, bosses derrotados e sobrevividos, moedas e data. Só o dono lê.
- `perfis/{id}`: apelido, personagem, recordes e totais. Público.
- `apelidos/{nome}`: garante que cada apelido tenha um dono só.

O e-mail fica só no serviço de login. Não é copiado para o banco e não aparece em lugar nenhum.

## Como o servidor se defende

As regras saem de `firebase/regras.ts`, que lê os mesmos preços e limites do jogo. `npm run regras` atualiza o arquivo, e um teste falha se alguém esquecer.

- **Dinheiro.** O servidor soma o valor de tudo que a pessoa tem (moedas mais o preço pago por cada item). Isso nunca pode passar do que ela já ganhou em corridas aceitas. Cobre saldo negativo, item sem pagar e moeda inventada numa conta só.
- **Corridas.** Distância, inimigos, bosses e moedas precisam caber no tempo da corrida, com folga sobre o que o robô perfeito consegue. O tempo total corrido não passa do tempo de vida da conta. A mesma corrida não entra duas vezes.
- **Tudo ou nada.** Corrida, progresso e recorde vão na mesma gravação.
- **Login.** O Google cuida da senha e do limite de tentativas. O jogo nunca vê a senha.

**O que isso não impede.** A corrida acontece no navegador, então alguém com conhecimento pode inventar uma corrida *plausível*. Impedir de vez exigiria refazer cada corrida no servidor, o que não cabe em plano gratuito.

## Escolhas provisórias

- O progresso do aparelho vai para a conta no primeiro login. Os recordes não: o ranking só conta corridas feitas com a conta aberta.
- Quem entra numa conta que já existe não perde o progresso de visitante, que volta ao sair.
- Jogando em dois aparelhos, vale o que está no servidor, mais as moedas das corridas que ainda não tinham subido.
- Apelido de 3 a 16 letras sem acento, números ou `_`.

## Uma aba por vez

Cada aba guarda o progresso na memória. Com duas abertas, a esquecida gravava o saldo velho por cima do novo.

- **Só a última aba aberta grava** (`src/dados/vez.ts`). A outra salva o que tem, para e mostra um aviso. No meio de uma corrida, a aba nova pergunta antes.
- **Sem nada para enviar, vale o servidor.** Ao abrir e ao voltar para a aba, o jogo busca a conta de novo. Assim um aparelho desatualizado se conserta sozinho.

## Apelido

- **Um dono por nome.** `Ana`, `ANA` e `ana` são o mesmo nome. Quem confere é o banco, então não dá para burlar pelo navegador.
- **Trocar custa 20.000 moedas** (`PRECO_DO_APELIDO`), a compra mais cara do jogo. O primeiro apelido é de graça, e até mudar só maiúsculas é cobrado.
- **Como cobra.** O preço sai do total que a conta já ganhou. Como o patrimônio não pode passar desse total, as moedas caem na mesma gravação em que o nome muda.
- **Exceção.** Só a conta do ADM troca sem pagar, e só em modo teste. Nem ela pega o nome de outra pessoa.
- **O que sobra.** Apagar a conta e criar outra dá um nome novo sem pagar, mas a pessoa perde tudo que tinha.

## Sem internet

O jogo salva primeiro no aparelho e manda depois. Quem joga sem conta nem chega a baixar o serviço de contas.

## Limite de contas por gravação

O Firestore recusa uma gravação cujas regras passem de 1.000 operações, e o erro é o mesmo de uma trapaça. Os itens da pista bateram nesse teto: os testes das regras acusaram antes de ir ao ar. Por isso a tabela de preços também confere os níveis (um nível que não existe faz a soma falhar), em vez de haver uma checagem para cada um. Ao criar arma, carta, item ou personagem, são esses testes que dizem se ainda cabe.
