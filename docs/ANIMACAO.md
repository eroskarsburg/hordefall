# Animação do herói: correr e pular

Física em `src/game/player.ts` (ajustes em `PLAYER`, `src/content/balance.ts`); animação em
`src/render/heroAnimator.ts`, chamada pelo `renderer.ts` a cada quadro. A física decide **onde** o
herói está; a máquina de estados só lê o resultado (no chão?, velocidade vertical e horizontal,
dash, deslize) e decide **como** ele aparece.

## Máquina de estados

```
Idle ⇄ Locomoção (blend parado/andar/correr pela velocidade)
  │ pulo                      │ saiu da borda (após LEDGE_GRACE = 0,12 s)
  ▼                           ▼
Jump (subida) ──ápice──▶ Fall (queda) ──chão──▶ Land ──▶ Locomoção
Por cima: Dash, Cast (habilidade), Dead, Victory
```

| Transição | Condição | Mistura |
| --- | --- | --- |
| Locomoção → Jump | decolou com `vy > 0,3 × vPulo` (também vale pular no coyote time) | 0,06 s |
| Jump → Fall | `vy < 0,2 × vPulo` (começa a misturar antes do ápice) | 0,28 s |
| Locomoção → Fall | no ar sem ter pulado por mais de 0,12 s (degraus e rampas não piscam) | 0,2 s |
| Jump/Fall → Land | tocou o chão | 0,05 s |
| Land → Locomoção | depois de 0,06 s (correndo) ou 0,08–0,29 s (parado, cresce com o impacto) | 0,14 s |
| qualquer → Dash / Dead | dash ativo / morreu | 0,05 / 0,12 s |

Os tempos ficam em `TRANSITIONS`. Os pesos se aproximam do alvo em curva exponencial (rápido no
começo, suave no fim) e são normalizados para somar 1, então nunca aparece a pose de repouso no meio
de uma troca.

**Locomoção é um blend tree, não três estados**: `Idle`, `Walking_A` e `Running_A` recebem pesos
pela razão velocidade/corrida (parado até 2%, andar por volta de 35%, correr acima de 70%). Andar e
correr seguem **um único relógio de passada**, então os pés ficam em fase durante a mistura e a
cadência acompanha a velocidade real.

## Game feel

Já na física (medido contra o jogo de referência, `docs/REFERENCIA-MOVIMENTO.md`):

- **Aceleração e frenagem lineares**: corrida em ~0,3 s, parada em ~0,3 s.
- **Coyote time** de 0,1 s depois de sair de uma borda.
- **Jump buffer** de 0,08 s, menor que a trava pós-pouso de 0,15 s, para o pulo não encadear sozinho.
- **Pulo encadeado** ao pousar, com +5% de velocidade.

Na animação (`heroAnimator.ts`), feito por molas, porque os clipes KayKit não têm "preparar pulo"
nem "pousar":

- **Antecipação**: a decolagem amassa o corpo (84%) e a mola lança numa esticada. Lê como "pegou
  impulso" sem atrasar o pulo.
- **Esticada no ar**, proporcional à velocidade vertical; perto do ápice o clipe desacelera e
  na queda acelera.
- **Pouso com peso**: amassada proporcional ao impacto, com um leve quique. Correndo, o pouso quase
  não segura, para não matar o embalo.
- **Inclinação**: para a frente ao acelerar e na corrida, para trás ao frear, para dentro das curvas.
- **Volume conservado**: ao amassar, o corpo alarga na mesma proporção.

Opcional, **desligado por padrão** para não quebrar a parábola simétrica medida (todos valem 1):

| Ajuste | Efeito | Sugestão para pulo "de plataforma" |
| --- | --- | --- |
| `jumpCut` | soltar o pulo na subida multiplica `vy` (altura variável) | 0,5 |
| `fallGravity` | gravidade na queda ÷ subida (cai mais rápido) | 1,6 |
| `apexGravity` / `apexBand` | gravidade perto do ápice (flutuar no topo) | 0,6 / 0,15 |

## Testar e ver

- `npm test` inclui `tests/heroAnimator.test.ts`: blend de locomoção, ciclo completo
  jump → fall → land → locomoção com a gravidade do jogo, antecipação/pouso, degrau sem piscar,
  coyote jump, dash e morte.
- Laboratório (`npm run dev`, abrir `/tools/herolab/?ids=renato,renato&demo=1&compare=1`): roteiro
  parado → corre → pula → pousa → para, com o sistema antigo e o novo lado a lado.

## Corrida realista e condução de bola (Renato)

**`Run_Real`**: ciclo de corrida feito no Blender (`tools/blender/lowpoly.py`, `run_pose` e
`author_run`) para o esqueleto adulto: 22 quadros a 30 fps (2 passos em ~0,73 s). Tem tronco
inclinado ~9°, coxa até 40° à frente, joelho a 120° no balanço (calcanhar chuta para trás),
amortecimento no apoio, fase de voo (quadril sobe e desce 2× por ciclo), braços a ~90° em oposição
às pernas e contra-rotação de quadril e peito com a cabeça estável. O `HeroAnimator` usa `Run_Real`
no lugar de `Running_A` quando o modelo tem, e a correção de pose dos clipes chibi
(`adultHero.ts`) sai de cena na mesma proporção do peso desse clipe.

**Condução (`src/render/dribble.ts`)**: a bola tem posição e velocidade próprias no chão e não fica
presa ao pé.

- O pé direito toca quando a passada cruza `touchPhase` (0,9: o pé passando pela bola antes do
  contato) e a bola está ao alcance (0,25–1,3 u à frente).
- O toque é **dosado**: com atrito `f`, a bola deve voltar a `touchAt` à frente depois de `cycles`
  passadas (`u − v = (touchAt − d + f·T²/2) / T`). Por isso a condução fica regular em qualquer
  velocidade: ela abre até ~1,5–2 u e volta para o pé a cada 2 passadas.
- Em curva a bola segue reta até o próximo toque, que a recoloca à frente do pé direito.
- Parado, o pé domina a bola e a deixa a meio passo; numa arrancada ou dash, ela volta rolando
  para a frente dos pés sem acumular velocidade.
- Liga por herói com `dribble: true` em `HERO_LOOKS`. Testes em `tests/dribble.test.ts`.

> O Renato atual (lote 1) traz a bola animada nos próprios clipes; a condução abaixo ficou para
> heróis com `dribble: true`.

Laboratório: `/tools/herolab/?ids=renato&demo=1&jump=0` (de lado) e
`/tools/herolab/?ids=renato&demo=1&path=curve&view=game` (curva, câmera do jogo).

## Heróis com clipes próprios (lote 1)

Capivarão, Pombo Express, Múmia Sonâmbula e Renato (`public/assets/models/lote1/`) não usam os
clipes KayKit: cada GLB traz `run`, `jump_start/air/land`, `slide_start/slide/slide_end`, `idle`,
`idle_fidget`, `attack_basic`, `attack_special`, `hit`, `death`, `victory` (e `block` no Capivarão),
em poses em degraus (15 por segundo, sem interpolar).

- **Animadores**: `src/render/clipHero.ts` e `godot/game/render/clip_hero_view.gd` (mesma lógica).
- **Duas camadas**: a base toca o corpo todo; correndo, o golpe toca só do tronco para cima e as
  pernas seguem na corrida. O chute do Renato e as especiais seguram o corpo todo por um instante.
- **Sincronia**: a simulação avisa o começo do golpe (`attackSeq`, `castSeq`, `blockSeq`) e só acerta
  depois da preparação (`ATTACK_WINDUP`, `CAST_WINDUP` em `src/game/signature.ts`); o clipe é
  acelerado para o quadro de impacto (`hit`, `cast` em `HERO_LOOKS`) cair no mesmo instante.
- **Corrida**: cadência = velocidade ÷ (`stride` × `scale`), com teto de 2,1×.
- **Textura**: já é pintada em pixels; não passa por `pixelateModelTextures` nem pelo ruído do Toon.
- **Conferir**: `godot/tests/shots_lote1.gd` grava as sequências dentro do jogo; os testes ficam em
  `tests/signature.test.ts`.
