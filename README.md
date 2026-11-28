# Hordefall

![CI](https://github.com/eroskarsburg/hordefall/actions/workflows/ci.yml/badge.svg) ![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)

Roguelite **survivors-like em 3D** que roda no navegador. Você controla um herói numa arena aberta e sobrevive a ondas cada vez maiores. As armas atacam sozinhas; você cuida do movimento, da coleta de XP e das escolhas de upgrade. A run dura cerca de 15 minutos e termina com o **Colosso do Eclipse**. Depois dele vem o modo infinito.

Feito com TypeScript, Vite e Three.js. Não usa assets externos: modelos low-poly procedurais e sons sintetizados com Web Audio.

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
| Abrir baú | E | X |
| Alternar mira manual/automática | Q | — |
| Pausar | Esc / P | Start |
| Level-up: escolher / reroll / pular | 1-3 / R / X | ←→ + A / Y |
| Overlay de debug | F3 | — |

## Conteúdo

- **4 heróis**: Kael, Mira, Brann e Lys, cada um com arma inicial, passiva e stats próprios. Os três últimos se desbloqueiam com essência ou conquistas.
- **10 armas** com 5 níveis cada e **5 evoluções**. A evolução acontece ao abrir um baú com a arma no nível máximo e o tomo exigido: Seta Arcana + Multiplicação, Lâminas + Amplitude, Halo + Renovação, Faísca + Precisão, Feixe + Persistência.
- **18 tomos passivos**, todos no mesmo sistema de modificadores.
- **Raridades** (Comum, Raro, Épico, Lendário) multiplicam o ganho do upgrade. A sorte desloca as chances.
- **9 inimigos** (enxame, corredor, tanque, atirador, kamikaze, voador, invocador, divisor e filhote), **elites** que dropam baús, um **miniboss** (10:00) e um **chefe final** (15:00) com ataques telegrafados e 3 fases.
- **Mapa procedural** por seed: relevo com planaltos, obstáculos, 16 baús, santuários do Poder (bênção permanente), da Ganância (ouro e emboscada) e Malditos (mais inimigos e mais XP).
- **Eventos**: cercos, debandadas, chuva de meteoros e elites.
- **Diretor de dificuldade**: alivia quando sua vida está baixa e aperta quando você está sobrando.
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
| `?debug` | abre o overlay F3 |

No modo dev, `window.__hf` expõe `{ world, renderer, save }` para inspeção no console.

## Performance medida

Com `?stress=600`, seis armas no nível 5, ~600 inimigos, 1.500 coletáveis e 500 partículas, o jogo rodou a **144 FPS** (limite do monitor). A simulação inteira gastou **~0,3 ms por tick** e foram ~60 draw calls.

## Contribuindo

Veja o [CONTRIBUTING.md](CONTRIBUTING.md).

## Licença

[MIT](LICENSE)
