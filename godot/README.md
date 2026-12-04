# Hordefall em Godot 4

Protótipo do Hordefall no Godot 4.7 (renderizador Compatibility), começando pelo Renato Clark Gaucho.

## Abrir e jogar

1. Abra a pasta `godot/` no Godot 4.7 (Importar projeto).
2. Rode a cena principal (F5). **WASD** move, **Espaço** pula.

## O que tem

| Arquivo | Papel |
| --- | --- |
| `scripts/player.gd` | `CharacterBody3D`: aceleração e frenagem lineares, pulo com gravidade derivada de altura e tempo no ar, coyote time, buffer de pulo, trava pós-pouso, pulo variável e queda mais rápida opcionais (os mesmos números do jogo web) |
| `scripts/renato.gd` | modelo, contorno, `AnimationTree` montado em código e camada procedural (antecipação, esticada, pouso, inclinação) |
| `scripts/dribble.gd` | condução de bola com física própria, toque detectado pela ponta do pé direito do esqueleto |
| `scripts/main.gd` | chão, luz, névoa, câmera em terceira pessoa, controles e roteiros de gravação |
| `assets/models/renato.glb` | modelo gerado por `tools/blender/lowpoly.py` (com as animações adultas) |

### Máquina de estados (`AnimationTree`)

```
Move (BlendSpace1D: Idle_Real 0 · Walk_Real 0,35 · Run_Real 1) ─pulo─▶ Jump ─ápice─▶ Fall ─chão─▶ Land ─fim─▶ Move
                └─saiu da borda (0,12 s)─▶ Fall
```

Mistura de 0,06 s na decolagem, 0,28 s no ápice, 0,05 s no pouso e 0,14 s na volta para o Move.
A velocidade de reprodução do Move acompanha a velocidade real (TimeScale).

### Animações (Blender → GLB)

`Idle_Real`, `Walk_Real`, `Run_Real`, `Jump_Real`, `Fall_Real` e `Land_Real` são feitas por
`tools/blender/lowpoly.py` (`CLIPS`), com braços retos: o balanço vem do ombro e o cotovelo
quase não dobra. Para regenerar o modelo:

```bash
python tools/blender/lowpoly.py -- renato public/assets/models/adult/renato.glb
cp public/assets/models/adult/renato.glb godot/assets/models/
```

## Gravar vídeos (Movie Maker)

```bash
godot --path godot --write-movie /tmp/frames/f.png --fixed-fps 30 --quit-after 200 -- --demo=side
# --demo=side | curve | game
```
