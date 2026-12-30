# 005 · Cidade nova, em comparação com a antiga

**Problema.** Prédios roxos com neon e janelas em grade são o cenário que todo mundo já viu. Não diziam nada sobre este jogo.

**Proposta.** Uma quebrada no fim de tarde: tijolo aparente, laje com caixa-d'água, vergalhão, varal, fiação embolada, letreiro pintado, piso de caco e pipa no céu. A gosma preta aparece muito mais num lugar claro e colorido.

**Estado: em teste.** As duas cidades estão no jogo e o menu troca entre elas. Depois da escolha, a outra sai do código.

- **Kit de peças.** Seis lotes de casas, rua, poste, fios e objetos em `blender/cenario.py`. O jogo repete as peças sem que duas iguais fiquem lado a lado.
- **Sem texturas.** O alfa da cor diz de que a superfície é feita; tijolo, chapa e caco são desenhados no shader (`src/render/quebrada.ts`).
- **Regras iguais.** Os obstáculos novos têm as mesmas medidas, cores e setas dos antigos: amarelo pula, ciano desliza, vermelho desvia, verde sobe.
- **Celular.** Sem a segunda fileira de casas, sem sombra projetada e com a vista um pouco mais curta.

## Refazer as peças

```
python blender/cenario.py LilitaOne.ttf /tmp/cenario.glb
node blender/otimizar.mjs /tmp/cenario.glb src/modelos/cenario.glb.gz
```
