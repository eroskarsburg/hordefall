# Desempenho: técnica por técnica

Cena fixa do `?perf`: semente 7, 600 inimigos, seis armas no máximo, câmera girando. Medido em 23/12/2026 com `node tools/perf.mjs <build> 600`, no Chrome, num servidor de 2 núcleos **sem placa de vídeo**: desenhos, triângulos e envios são contagens exatas; o tempo de CPU varia ~20% entre execuções; o FPS desse servidor não representa um PC com placa.

Para medir no seu PC: abra o jogo com `?perf` (ou `?perf=300`), espere ~20 s e leia o quadro na tela.

## Resultado

| Por quadro, 600 inimigos | Godot antes | Godot depois | Three.js antes | Three.js depois |
|---|---|---|---|---|
| Triângulos | 13,6 milhões | 0,88 milhão | 0,95 milhão | 0,52 milhão |
| Desenhos | ~1.300 | ~400 | 233 | 228 |
| Trocas de textura | ~2.770 | ~900 | 90 | 96 |
| Ajustes de shader (uniforms) | ~6.070 | ~1.830 | 384 | 412 |
| Dados enviados à placa | 1,23 MB | 0,46 MB | 0,20 MB | 0,22 MB |
| Shaders compilados com a partida em andamento | 83 | 0 | 36 | 0 |
| Pior congelamento no início (CPU, neste servidor) | 1,8 s só para criar o mundo (GDScript) | 0,13 s (C++) | 0,36 s | 0,05 s |

A câmera nova (mais perto, campo mais aberto) já está nas colunas "depois".

## Técnicas

| Técnica | Situação | Número que decide |
|---|---|---|
| GPU Instancing | já existia nas duas; ampliada no Godot (adereços juntados, números e minimapa em lote) | desenhos 1.300 → 400 |
| LOD | três malhas por distância (3.000 / 1.000 / 520 triângulos) para inimigos nas duas; cenário no Godot | triângulos 13,6 M → 0,88 M no Godot |
| Frustum Culling | horda, cenário por blocos e agora itens no chão | incluído acima |
| VAT | implementada nas duas: poses em textura | Three.js: 16 desenhos a menos (antes, um por pose); no Godot entrou junto com o LOD |
| Animação procedural via shader | escolha e mistura de poses na placa (parte do VAT) | — |
| Billboards | já usados em partículas e brilhos | — |
| Impostors (inimigos longe) | **fora** | só 11 de 600 inimigos passam de 38 m: economia máxima de 6 mil triângulos |
| Texture Atlas | já usado nos efeitos; **atlas único dos modelos fora** | Three.js só faz 96 trocas de textura por quadro; no Godot elas caíram de 2.770 para 900 com lotes |
| Object Pooling | já existia nas duas | — |
| TypedArrays / DOD | já existiam nas duas | 2,5 µs contra 2,3 µs com objetos comuns em 600 itens: o ganho é não gerar lixo, não a conta |
| Spatial Hashing | já existia nas duas | montar e consultar: 0,32 ms |
| Quadtree / Octree | **fora** | 0,59 ms para o mesmo resultado, quase o dobro do hash |
| Flow Fields | **fora** | 1,1 ms por recálculo para resolver 0,2% de inimigos presos |
| WebAssembly | Godot: movimento da horda e agora a geração do mapa em C++. Three.js: **fora** | mapa 1,8 s → 0,13 s; no Three.js a simulação inteira custa 0,28 ms |
| Web Workers + SharedArrayBuffer | **fora** | economizaria no máximo os 0,28 ms da simulação, com um quadro de atraso, e o GitHub Pages não envia os cabeçalhos que o recurso exige |

Fora da lista, mas importantes no Godot: desligar a passada de profundidade (desenhava tudo duas vezes), buffers de partículas que crescem sob demanda (um deles mandava 576 KB por quadro quase vazio) e compilar os shaders na tela de carregamento.

Bancos das técnicas avaliadas: `npx tsx tools/bench-tecnicas.ts`.
