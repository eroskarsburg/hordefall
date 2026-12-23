# Hordefall

![CI](https://github.com/eroskarsburg/hordefall/actions/workflows/ci.yml/badge.svg) ![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)

Roguelite **survivors-like de terror em 3D** que roda no navegador. A lua foi engolida e os mortos acordaram: você atravessa um cemitério noturno com uma lanterna e sobrevive a ondas cada vez maiores. As armas atacam sozinhas; você cuida do movimento, da coleta de almas, da habilidade do herói e das escolhas de upgrade. A run tem **três fases com cronômetro regressivo (8, 7 e 6 min)**. Cada uma esconde um **portal**: ative-o quando quiser para invocar o chefe da fase. Derrotá-lo abre a passagem para a próxima. Se o cronômetro zerar, começa o **Enxame Final**, que não acaba nunca. O portal da última fase leva à arena do **Ceifador Coroado**.

Plano de melhorias e estado do balanceamento: [docs/PLANO-DE-MELHORIAS.md](docs/PLANO-DE-MELHORIAS.md).

Feito com TypeScript, Vite e Three.js. Modelos 3D, texturas e ícones de artistas que liberam o trabalho em licenças livres (veja os créditos abaixo); sons sintetizados com Web Audio.

**▶ Jogue agora: https://eroskarsburg.github.io/hordefall/**

## Pré-requisitos

Node.js LTS (20 ou mais recente) e um navegador com WebGL2.

## Como rodar

```bash
npm install
npm run dev        # servidor de desenvolvimento
npm run build      # typecheck + build estático em dist/
npm test           # testes unitários e de simulação (Vitest)
npm run sim        # simulação de balanceamento: 4 runs de 20 min com bot, saída em balance.log
```

## Deploy

Cada push em `main` publica o jogo no GitHub Pages pelo workflow `.github/workflows/pages.yml` (testes → build → deploy de `dist/`).

## Controles

| Ação | Teclado/mouse | Gamepad |
| --- | --- | --- |
| Mover | WASD | analógico esquerdo |
| Câmera / zoom | mouse (pointer lock) / roda | analógico direito |
| Pular (pule ao pousar para manter o embalo) | Espaço | A |
| Dash (segure para deslizar ladeira abaixo) | Shift | B / RB |
| Habilidade do herói | F | LB |
| Abrir baú / usar altar / falar com o mercador | E | X |
| Alternar mira manual/automática | Q | — |
| Pausar | Esc / P | Start |
| Level-up: escolher / reroll / pular | 1-3 / R / X | ←→ + A / Y |
| Overlay de debug | F3 | — |
| Painel de balanceamento (com `?dev`) | F4 | — |

## Conteúdo

- **11 heróis**, com quatro do lote 1 já liberados: **Capivarão** (tanque: placa de trânsito em arco, bloqueio e onda de choque), **Pombo Express** (velocista: pão-bumerangue, fornada em leque e entregas), **Múmia Sonâmbula** (maga caótica: bolhas de sonho com efeito sorteado e Pesadelo) e **Renato Clark Gaucho** (comandante: bola que ricocheteia e Preleção). Cada um tem arma de assinatura exclusiva, com evolução, e 14 ou 15 animações próprias. Os outros sete: Kael, Mira, Brann, Lys, Ezra, Morgana e **Duda** (Princesa do Luto, de preto e rosa, liberada desde o início: Boneca Amaldiçoada que atira espinhos e Valsa de Espinhos). Cada um tem arma inicial, passiva, **objeto especial** (efeito único) e **habilidade ativa** (tecla F).
- **10 armas** com 5 níveis cada e **5 evoluções**. A evolução acontece ao abrir um baú com a arma no nível máximo e o tomo exigido: Seta Arcana + Multiplicação, Lâminas + Amplitude, Halo + Renovação, Faísca + Precisão, Feixe + Persistência.
- **18 tomos passivos**, todos no mesmo sistema de modificadores. Ícones vetoriais próprios para tudo.
- **Raridades** (Comum, Raro, Épico, Lendário) multiplicam o ganho do upgrade. A sorte desloca as chances.
- **25 criaturas em 8 categorias** (Mortos-Vivos, Espectros, Bestas, Aberrações, Ocultistas, Demônios, Vilões e Chefe), com **Bestiário** ilustrado no menu. **Elites** dropam baús.
- **Ritmo das fases**: na fase 1, minichefes com 5:36 e 1:36 restantes e enxames com 4:48 e 2:24; as outras fases seguem as mesmas proporções do cronômetro. No Enxame Final, assombrações chegam a +1, +6 e +12 min e a essência é multiplicada até 8×. Valores em `RUN` (`src/content/balance.ts`).
- **Vilões** com kits de ataque próprios: O Carniceiro, A Noiva Pálida, A Bruxa do Pântano, O Coveiro Rubro e O Ceifador, nos covis e como minichefes das fases. O **chefe final** tem 3 fases; em cada troca de fase fica protegido até você tomar os altares da arena (8 min de prazo).
- **Mapa procedural ~3x maior** por seed, com 4 biomas (cemitério, floresta morta, pântano, ruínas), 7 tipos de obstáculo, **3 covis de vilão**, 48 baús de 5 tipos (caixote, ferro, relicário dourado, baú de sangue e **mímico**), fogueiras que curam, altares de sangue e 20 santuários.
- **Eventos**: lua de sangue, névoa densa, túmulos que se abrem, enxames de morcegos e ratos, cercos, debandadas, brasas infernais e elites.
- **Diretor de dificuldade**: alivia quando sua vida está baixa e aperta quando você está sobrando.
- **Ato II — O Abismo de Cinzas** (7 min): mapa com lava, céu em brasa, 10 inimigos novos e a chefe **Mãe das Cinzas**. **Ato III — A Catedral Afogada** (6 min): o pior dos dois atos juntos; o portal leva à arena final. A dificuldade continua a curva do ato anterior.
- **27 itens em 5 raridades** (Comum → Lendário) com gatilhos (ao acertar, ao matar, ao pular, ao critar, ao sofrer dano), limite de cópias por raridade, vindos de baús e do **Mercador Encapuzado** (compre com ouro, reroll de ofertas).
- **Tomos malditos**: bônus forte com custo (Fúria, Frenesi, Gula, Sacrifício, Vidro).
- **Anti-`parado mata tudo`**: diretor por saturação (mais inimigos quando a tela esvazia), **Mãos da Cova** (ficar parado atrai mãos que agarram) e **Embalo** (correr dá até +20% de dano).
- **Pesadelo 1–5**: mais vida, dano e spawn, com mais essência. Desbloqueia ao vencer.
- **HUD polida**: vida com dano atrasado, cura, escudo e batimento em vida baixa; XP com brilho; level up com flash, onda e câmera lenta; cartas com números `Dano: 12 → 15`; moedas 3D quicando com ímã e contador rolante; ícones com raridade, recarga radial e tooltips; números de dano por tipo; barra de chefe com fases. Cores, tempos e easings em `src/ui/theme.ts`.
- **Arte das habilidades**: atlas procedural próprio com 32 desenhos (runas, caveiras, chamas, mãos esqueléticas, almas, lâminas...) renderizado em sprites instanciados. Cada arma, evolução, item, magia de herói, tiro inimigo, telegrafia e coletável tem arte própria. Mapeamento em `docs/ARTE-DE-HABILIDADES.md`.
- **Meta-progressão**: a essência ganha nas runs compra melhorias permanentes, rerolls, banimentos, pulos e revive. São 11 conquistas. O save fica no `localStorage` com versionamento e migração.

## Arquitetura

```
src/
  core/      RNG com seed, StatSheet (modificadores), hash espacial, pool de slots, input
  content/   dados: armas, tomos, inimigos, ondas/eventos, heróis, loja, conquistas
  game/      simulação pura (sem Three.js): World, jogador, IA, armas, projéteis/áreas/coletáveis,
             spawner/diretor, chefes, upgrades
  render/    Three.js: cena, InstancedMesh por tipo, efeitos, overlay 2D (números de dano e setas)
  ui/        HUD, menus e telas em DOM
  audio/     SFX sintetizados
  save/      persistência
```

- A **simulação** roda a 60 Hz fixos e a renderização interpola entre ticks. A pasta `game/` não importa Three.js, então os testes rodam a run inteira em Node.
- Inimigos, projéteis, coletáveis e áreas ficam em **stores SoA** (`Float32Array`) com pools de slots, sem alocação no loop quente.
- Colisão e busca de alvo usam um **hash espacial** reconstruído a cada tick (counting sort).
- A renderização usa **um InstancedMesh por tipo**, com cerca de 60 draw calls mesmo com centenas de inimigos.
- A simulação conversa com a apresentação só pela interface `FxSink` (dano, partículas, som, tremor, toasts).

### Fórmula de stats

`final = (base + Σflat) × (1 + Σpct) × Πmult`, definida em `src/core/stats.ts`.

Stats efetivos de arma (`src/game/weaponStats.ts`):

- dano × `damage`
- recarga ÷ `attackSpeed`, com mínimo de 25% da base
- quantidade = piso(base + bônus + `amount`)
- área × `area`, duração × `duration` e velocidade × `projSpeed`

### Como adicionar conteúdo

- **Arma nova de um tipo existente**: um objeto em `src/content/weapons.ts` com `kind`, `base`, `perLevel` e, opcionalmente, `evolution`. Não precisa mexer em nenhum sistema.
- **Arma de um tipo novo**: adicione o `kind` em `content/types.ts`, o comportamento em `game/weapons.ts` e o visual em `render/renderer.ts`.
- **Inimigo**: um objeto em `src/content/enemies.ts`. O `behavior` define a IA e o `shape` define o modelo.
- **Ondas e eventos**: `src/content/waves.ts`. Ali também ficam a curva de XP e o escalonamento.
- **Tomo, item da loja, herói ou conquista**: os arquivos correspondentes em `src/content/`.

## Parâmetros de URL (desenvolvimento)

| Parâmetro | Efeito |
| --- | --- |
| `?play=kael` | começa uma run direto com o herói |
| `?seed=123` | seed fixa do mapa e da run |
| `?time=600` | começa no minuto 10 (eventos anteriores são pulados) |
| `?god` | invulnerável |
| `?stress=600` | mantém 600 inimigos vivos (com god mode) para medir performance |
| `?perf` ou `?perf=300` | mede ~16 s de uma partida fixa e mostra FPS, 1% pior, CPU por parte e custo de desenho (docs/DESEMPENHO.md) |
| `?debug` | abre o overlay F3 |
| `?dev` | habilita o painel de balanceamento (F4): +nível, ouro, itens, spawn, vilão, ir ao portal, Enxame Final, próxima fase |
| `?act2` / `?act3` / `?arena` | começa direto no Ato II, no Ato III ou na arena final |
| `?weapons=arcane_storm,soul_swamp` | começa com essas armas (até 6) no nível máximo |
| `?nightmare=3` | começa no nível de pesadelo 3 |

Balanceamento: todos os números em `src/content/balance.ts`; `npm run sim` (bot joga com cada herói, log em `balance.log`; `SIM_SEEDS=1,2,3`) e `npm run dps` (DPS por arma). Documentação em `docs/balanceamento/`.

No modo dev, `window.__hf` expõe `{ world, renderer, save }` para inspeção no console.

## Performance medida

Com `?stress=600`, seis armas no nível 5, ~600 inimigos, 1.500 coletáveis e 500 partículas, o jogo rodou a **144 FPS** (limite do monitor). A simulação inteira gastou **~0,3 ms por tick** e foram ~60 draw calls.

## Créditos dos assets

- **Kay Lousberg (KayKit)**: heróis, esqueletos, masmorra e cemitério (CC0).
- **Lote 1** (Capivarão, Pombo, Múmia, Renato): malhas geradas no Tripo AI em plano gratuito, sem licença comercial; ver `public/assets/CREDITS.md`.
- **Quaternius**: monstros e criaturas (CC0; a bruxa é CC BY 3.0).
- **Poly Haven**: texturas de terreno (CC0).
- **game-icons.net**: ícones de Lorc, Delapouite, sbed e Heavenly Dog (CC BY 3.0).

Detalhes em [public/assets/CREDITS.md](public/assets/CREDITS.md). Os modelos são otimizados com `node tools/optimize-assets.mjs` e os ícones gerados com `node tools/build-icons.mjs`.

## Contribuindo

Veja o [CONTRIBUTING.md](CONTRIBUTING.md).

## Licença

[MIT](LICENSE)
