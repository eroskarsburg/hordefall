# Arte das habilidades e coletáveis

Toda a arte de efeitos é **original e procedural**: um atlas de 32 desenhos (2048×1024) gerado em
canvas na carga do jogo (`src/render/vfxAtlas.ts`). Os desenhos são brancos/cinza com alfa, e a cor
de cada habilidade vem do tingimento por instância. Não há downloads nem licenças de terceiros.

Renderização: `src/render/sprites.ts` (sprites instanciados com shader próprio: de frente para a
câmera, deitados no chão ou alongados numa direção 3D) + partículas de sprite sem alocação por
frame. Ao todo são **4 draw calls** para todos os efeitos do jogo.

O desenho de cada habilidade fica em `src/render/vfxStyles.ts`. O mapa "fonte → arte" fica em dados,
em `src/content/vfx.ts`.

## Atlas

GLOW · STAR · FLAME · SMOKE · RUNE (círculo mágico) · SKULL · SLASH · SHARD · RING · BUBBLES ·
DANGER (sigilo de perigo) · HAND (mão esquelética) · FEATHER · PETAL · SUNBURST · ORB · SPARK ·
CRACK · EYE · HEART · WISP (alma) · MAGNET · SWIRL · BLADE · SEED · HEX · SCORCH · BEAM · CROSS ·
MOON · DOTS · CLAW

## Mapeamento

| Fonte | Antes | Agora |
| --- | --- | --- |
| Seta Arcana / Tempestade Arcana | esfera | orbe com estrela giratória, rastro de faíscas (Tempestade: + runa) |
| Disco Ricochete | cilindro | crescente cortante girando |
| Lua Ceifadora | cilindro | lua crescente com 3 ecos |
| Lâminas Orbitais / Ciclone de Aço | cones | adagas de aço com rastro (Ciclone: + arco de corte) |
| Halo Ardente / Coroa Solar | círculo liso | raios solares girando, anel e brasas subindo (Coroa: + runa) |
| Faísca em Cadeia / Ira Celeste | linha de 1 px | raio com brilho colorido, núcleo branco e clarões |
| Poça Corrosiva | círculo liso | poça borbulhante com bolhas estourando |
| Pântano de Almas | círculo liso | poça + almas subindo |
| Sopro Ígneo / Inferno Vivo | setor plano | língua de chamas com fumaça |
| Semente Explosiva | icosaedro | semente espinhosa pulsando |
| Jardim de Cadáveres | icosaedro | olho maldito que pisca |
| Chuva de Estilhaços / Céu de Lâminas | círculo | runa-alvo + cristal/adaga caindo do céu + impacto com estilhaços |
| Feixe Giratório / Prisma Eterno | caixa | feixe com núcleo branco, clarão na ponta e faíscas |
| Explosões | anel liso | clarão, onda de choque, chão rachado, fuligem, faíscas e fumaça |
| Tomo dos Mortos | esfera | alma verde |
| Pena de Corvo | esfera | pena negra |
| Rosa Negra | esfera | pétalas girando |
| Lanterna Fantasma | esfera | espírito azul |
| Embalo Infernal | círculo | rastro de fogo com fuligem |
| Runa do Vazio (Kael) | partículas | círculo rúnico expandindo, vórtice, faíscas |
| Pira Funerária (Mira) | 8 setores | anel de chamas + coluna de fogo + chão queimado |
| Muralha de Ferro (Brann) | esfera translúcida | escudo hexagonal girando |
| Passo Sombrio (Lys) | partículas | fumaça, vórtice que implode/explode, espíritos |
| Consagrar (Ezra) | círculo | círculo sagrado, cruz flutuando, pilar de luz |
| Colheita de Almas (Morgana) | linhas | almas sugadas até o herói + vórtice |
| Adaga de Prata (Lys) | — | marcas de garra ao cortar |
| Tiro inimigo | esfera rosa | caveira em chamas com rastro de fogo |
| Tiro de chefe/vilão | esfera | caveira maior, mais brilho |
| Pancada telegrafada | círculo | sigilo de perigo + anel que fecha + rachaduras no impacto |
| Golpe de chefe | círculo | sigilo + runa giratória |
| Mãos da Cova | círculo | chão rachando, mãos esqueléticas saindo e agarrando |
| Brasa infernal | círculo | meteoro em chamas caindo com fumaça + explosão de fogo |
| Onda de level up | anel liso | anel de luz + círculo rúnico + faíscas |
| Partículas genéricas | cubinhos | faíscas alongadas, brilhos e fumaça |
| XP (almas) | octaedro liso | cristal facetado brilhante, cintilar; almas grandes com espírito |
| Vida | octaedro | coração sombreado que bate (tum-tum) + pilar vermelho |
| Ímã | octaedro | ímã ritual em ferradura + runa no chão + pilar roxo |
| Ouro | cilindro / modelo | moeda torneada com aro, girando; valores altos viram pilha; cintilar |
| Ímã puxando | caixas | rastros de luz |

## Testar

`?weapons=arcane_storm,soul_swamp,...` começa com até 6 armas no nível máximo (combine com `?god&dev`).
