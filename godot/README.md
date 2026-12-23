# Hordefall em Godot 4

Porte completo do Hordefall para o Godot 4.7 (GDScript, renderizador Compatibility/WebGL2). A
versão Three.js continua sendo a publicada na raiz do site; esta convive com ela e é publicada em
`/godot/`.

## Rodar

```bash
bash tools/godot/sync-assets.sh   # copia modelos/texturas, gera content.json, ícones e sons
godot --path godot                # ou abra a pasta no editor e aperte F5
```

Os assets ficam em `godot/assets/game/` (fora do git) e saem sempre da versão web, então as duas
usam os mesmos modelos, o mesmo balanceamento e o mesmo save (formato JSON idêntico; no navegador o
Godot guarda em IndexedDB).

Parâmetros de teste (web: `?play=kael&god`; desktop: `godot --path godot -- --play=kael --god`):
`play`, `seed`, `god`, `stress=600`, `perf`, `time=300`, `weapons=arcane_storm,soul_swamp`, `act2`, `act3`,
`arena`, `nightmare=2`, `movetest`, `debug` (F3), `dev` (F4).

## Modo Megabonk

É o padrão no Godot (`?classic` volta às regras da versão web, usadas na paridade). Tudo fica em
`sim/game/bonk.gd`:

- **Locais**: urnas quebráveis (ouro, XP, essência, cura e, raramente, powerup), Anjo de Pedra
  (item grátis), Caldeirão da Bruxa (copia um item seu), Sino do Desafio (onda de elites → relicário
  dourado), Lápide Maldita (vilão extra, +10% de dificuldade) e **Santuário do Ímã** (puxa todo o
  XP e o ouro do mapa).
- **Santuário de carga**: sair da bolha zera a carga; 22% viram **dourados** (bênçãos quase sempre
  lendárias). As bênçãos podem ser **+1 pulo extra no ar** (até 3) ou **altura do pulo** (+10% ×
  raridade); no dourado uma delas sempre aparece.
- **Ganância**: ouro na hora, +5% de dificuldade permanente.
- **Mercador com raridade**: a cor do capuz (e do facho e do minimapa) diz a raridade do que ele
  vende; 3 ofertas daquela raridade, **uma compra só** e ele some.
- **Powerups** (caem raramente de inimigos, em 35% das elites e em urnas): Fúria (+50% dano e
  ataque, 10 s), Relógio (inimigos param, 8 s), Escudo (invulnerável, 15 s), Febre do Ouro (todo
  abate solta ouro em dobro, 15 s), Bomba de Ossos (mata os comuns num raio de 40 m e tira 12% dos
  chefes), Coração (cura 33%) e Ímã. O HUD mostra os que estão ativos.
- **Itens próprios** (`bonk: true` no conteúdo, só neste modo): Chave do Coveiro (10% de baú
  grátis), Torquês Enferrujada (carga 10% mais rápida, +7,5% de sorte nas bênçãos), Lanterna-Farol
  (santuário carregado vira zona de cura; +2 santuários de carga por fase), Penas de Coruja (+12%
  de altura do pulo), Cachecol do Enforcado (+25% de dano no ar) e Asas de Morcego (+1 pulo extra).
- **Dificuldade** como atributo (Ganância, Lápide): inimigos mais fortes e numerosos.

## Estrutura

| Pasta | Papel |
| --- | --- |
| `sim/` | simulação (porte linha a linha de `src/game`, `src/core`, `src/content`): determinística, sem nós, testada contra a versão TS |
| `game/main.gd` | orquestrador (`src/main.ts`): passo fixo de 60 Hz com interpolação, câmera lenta do level up, hitstop, pausa, modais, resolução dinâmica, painel de dev |
| `game/render/` | renderizador (MultiMesh com quadros de animação assados, terreno com splat, VFX em atlas procedural, herói animado, corvos, cena do menu, retratos) |
| `game/ui/` | HUD, números de dano, minimapa, mapa com névoa e todas as telas (menu, heróis, santuário, conquistas, bestiário, opções em abas, pausa, level up, mercador, vitória, resultado) |
| `game/audio.gd`, `controls.gd`, `save_data.gd` | áudio (sons sintetizados offline), entrada com remapeamento e controle, save |
| `data/content.json` | conteúdo exportado do TS (`tests/godot-content.parity.ts`) |

## Testes

```bash
npx vitest run --mode parity                                            # simulação Godot × TS
godot --headless --path godot --script res://tests/check_scripts.gd     # todos os scripts compilam
godot --headless --path godot --script res://tests/smoke.gd             # telas, run, atos, arena, resultado
godot --headless --path godot --script res://tests/bench.gd -- --n=600  # custo da simulação por passo
xvfb-run godot --path godot --rendering-driver opengl3 --script res://tests/shots.gd -- --out=/tmp/shots
godot --headless --path godot --script res://tests/bonk.gd             # mecânicas do modo Megabonk
xvfb-run godot --path godot --rendering-driver opengl3 --script res://tests/shots_move.gd -- --out=/tmp/move  # movimento: agachar/deslizar
xvfb-run godot --path godot --rendering-driver opengl3 --script res://tests/shots_bonk.gd -- --out=/tmp/bonk  # locais, powerups e cartões do modo Megabonk
```

## Exportar

`export_presets.cfg` tem Web (sem threads, roda no GitHub Pages sem cabeçalhos especiais), Linux e
Windows (feature `steam`, para a futura publicação na Steam). O workflow `pages.yml` exporta a Web e
publica em `/godot/`.

```bash
godot --headless --path godot --export-release "Web" build/web/index.html
```
