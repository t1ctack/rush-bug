# 004 · Personagens modelados no Blender

**Problema.** Os bonecos eram cápsulas e bolas montadas por código e animadas por senos: o jogo parecia genérico.

**Decisão.** Os dois personagens e as três armas agora são modelados no Blender, por scripts em `blender/`. As animações vêm do Mesh2Motion (CC0).

- **Por que por script?** Mudar uma cor, um cabelo ou uma roupa é mudar um número e exportar de novo. O histórico fica no Git.
- **Por que o esqueleto do Mesh2Motion?** São mais de 200 animações em domínio público prontas para ele. Os modelos foram desenhados em volta desse esqueleto, com cabeça, mãos e tênis maiores que o real para a silhueta ser lida de longe.
- **Sem texturas.** Cor e sombra dos cantos são pintadas nos vértices. O arquivo fica pequeno e nada demora a aparecer.
- **O jogo continua mandando.** As animações só desenham. Colisão, altura do pulo e tempo do deslize são os mesmos de antes; o clipe do pulo é que segue a altura real.
- **Mira separada das pernas.** O braço direito aponta enquanto o resto do corpo corre.
- **Cabelo com mola.** Dois ossos a mais seguram o cabelo comprido, que atrasa nas trocas de faixa e sobe na queda.

## Refazer os modelos

```
pip install bpy
npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
git clone https://github.com/Mesh2Motion/mesh2motion-app /tmp/m2m
node blender/abrir-clipes.mjs /tmp/m2m/static/assets/human/animations /tmp/clipes
python blender/exportar.py /tmp/m2m /tmp/clipes /tmp/cru.glb
node blender/otimizar.mjs /tmp/cru.glb src/modelos/personagens.glb.gz
```
