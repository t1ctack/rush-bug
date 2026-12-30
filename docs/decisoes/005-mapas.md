# 005 · Mapas que mudam durante a corrida

**Pedido.** As duas cidades viram cenários da mesma corrida, sorteados. A cidade modelada deixa de parecer o Rio e passa a ser São Paulo.

- **Começo ao acaso.** O menu sorteia um mapa e a corrida segue nele. Recomeçar sorteia de novo.
- **Troca no meio da corrida.** De 5 a 9 quadras em cada mapa, uns 25 a 45 segundos. O próximo é qualquer um menos o atual; com dois mapas eles se alternam, com três ou mais vira sorteio de verdade.
- **Portal de gosma, aberto.** Os dois mapas usam a mesma medida de rua, então se encaixam num cruzamento. Dá para ver os obstáculos do outro lado antes de atravessar: trocar o cenário nunca pode esconder um perigo. Luz, céu e névoa mudam aos poucos em volta dele.
- **Criar outro mapa** é implementar `Mapa` (`src/render/mapas.ts`), dar uma luz a ele e pôr o nome na lista de `src/render/roteiro.ts`.

**São Paulo.** Prédio de pastilha com padaria, galeria de lajes curvas, empena com mural, torre espelhada, sobrados geminados, mercado de vitrais, obra com grua, viaduto grafitado com trem, ipê-amarelo, banca, pastel, fiação e um fundo de prédios com antenas e ponte estaiada. Saíram morro, pipas e bandeirinhas. Murais e letras de muro são desenhos próprios.

**Gráficos.** Baixo, médio e alto mudam nitidez, sombra, alcance da vista, prédios de fundo, contorno e a complexidade dos shaders (`src/config/graficos.ts`). No automático, o jogo dá um palpite pela placa de vídeo, memória e núcleos, mede os quadros no menu e desce se precisar. Ele nunca sobe sozinho, para não ficar indo e voltando.
