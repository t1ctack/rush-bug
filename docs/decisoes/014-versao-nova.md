# 014 · Chegada de versão nova

**Problema.** Depois de uma publicação, quem já tinha aberto o jogo podia continuar na versão anterior. O endereço `/` saía com o cache padrão do Firebase, de 1 hora: a regra de "não guardar" valia só para `/index.html`.

**Agora.**

- O Firebase manda o navegador conferir `/`, `index.html`, `sw.js` e o manifesto a cada abertura.
- O service worker busca a página na rede sem passar pela cópia do navegador, e monta a caixa offline com arquivos frescos.
- Com a aba aberta, o jogo procura versão nova ao voltar para a aba e ao voltar para o menu. Se houver, recarrega sozinho, só no menu. Nunca no meio de uma corrida, da loja ou do tutorial.
- Sem internet nada muda: abre a última versão guardada.
