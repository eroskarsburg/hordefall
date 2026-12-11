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
`play`, `seed`, `god`, `stress=600`, `time=300`, `weapons=arcane_storm,soul_swamp`, `act2`, `act3`,
`arena`, `nightmare=2`, `movetest`, `debug` (F3), `dev` (F4).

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
xvfb-run godot --path godot --rendering-driver opengl3 --script res://tests/shots_move.gd -- --out=/tmp/move  # movimento: agachar/deslizar
```

## Exportar

`export_presets.cfg` tem Web (sem threads, roda no GitHub Pages sem cabeçalhos especiais), Linux e
Windows (feature `steam`, para a futura publicação na Steam). O workflow `pages.yml` exporta a Web e
publica em `/godot/`.

```bash
godot --headless --path godot --export-release "Web" build/web/index.html
```
