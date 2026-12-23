# Referência de movimento e progressão (clean room)

Ficha de medição para reproduzir a **sensação** de movimento e progressão de um survivors-like 3D de referência, usando só **observação externa**: vídeo de gameplay analisado quadro a quadro, guias da comunidade, patch notes e medições feitas jogando. Os valores do Hordefall são próprios e vão para `src/content/balance.ts`. Nada de nomes, textos ou assets do jogo de referência.

## Regras de fonte

| Permitido | Proibido |
| --- | --- |
| Vídeo de gameplay (inclusive gravações próprias), quadro a quadro | Descompilar, abrir binários, ler arquivos de dados ou assets do jogo |
| Guias e discussões de jogadores baseados em teste no jogo | Sites cujos números vêm de código descompilado ou dump de memória |
| Patch notes oficiais | Repositórios de datamining |
| Leituras de HUD/opções do próprio jogo (ex.: medidor de velocidade de debug) | Copiar fórmulas "lidas do código", mesmo citadas por terceiros |

**Fontes excluídas** por declararem origem em descompilação/dump: `bonk.wiki` ("Every formula here comes from … compiled code … decompiled"), `github.com/dgros1995/megabonk_data` e `github.com/lukeod/megabonk_research`. Nenhum número desta ficha vem delas. Trechos de guias da Steam que creditam datamining também foram descartados.

## Como medir (protocolo)

1. Grave a 60 fps fixos (OBS, CFR), resolução nativa, sem motion blur. Ative no jogo **Settings → Game → Other → Debug Speed**: mostra a velocidade horizontal no canto inferior esquerdo (unidade própria do jogo, aqui chamada **SPD**). Não conta velocidade vertical.
2. Abra o vídeo num player com avanço quadro a quadro (mpv: `.` e `,`; ou `ffmpeg -i in.mp4 -vf "drawtext=text='%{n}'" out.mp4` para queimar o número do quadro).
3. **Escala**: as distâncias são medidas em **alturas do personagem (AP)**: altura do boneco em pixels, no mesmo quadro e à mesma profundidade. Para converter para o Hordefall: 1 AP ≈ 1,8 m.
4. Cada medição deve ser feita **3 vezes**. Anote a média; a margem é a maior diferença para a média, ou ±1 quadro (±17 ms), o que for maior.
5. Comparações que não dependem de unidade (razões como pulo/corrida e slide/corrida) valem mais que valores absolutos. Use-as para calibrar o Hordefall.

Na coluna **Trecho**: `G#` = guia listado no fim; `V:…` = clipe a gravar/marcar (timestamp a preencher após a gravação). Ainda **não analisei nenhum vídeo**: as estimativas vêm das fontes G1–G5. As linhas marcadas *a medir* não têm número público e dependem da sua gravação.

## Tabela de hipóteses

### Corrida

| # | Hipótese | Estimativa | Margem | Como medir (60 fps) | Trecho | Hordefall hoje |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | Velocidade base de corrida (W, chão plano, sem bônus) | ~10 SPD; **medido 10,6 SPD a 1,0×** (gravação B) | ±0,6 SPD | Ler o Debug Speed estável. Em AP/s: quadros para cruzar uma distância conhecida em AP | G1 ("Running speed is around 10 SPD"); V:corrida-reta | 9 m/s (`moveSpeed`) |
| R2 | Tempo de 0 ao máximo | **medido ~0,3 s (18 quadros), rampa linear** | ±6 quadros | Parado → W. Contar quadros até o SPD parar de subir | *a medir*; V:arranque | Exponencial k=12 → 95% em 0,25 s |
| R3 | Desaceleração ao soltar | **medido ~0,3 s (18 quadros), linear** | ±6 quadros | Soltar W em velocidade base. Contar quadros até SPD 0 | *a medir*; V:parada | igual a R2 |
| R4 | Diagonal mais rápida (W+A vs W) | 1,0–1,4× | ±0,05× | Comparar SPD estável em W e em W+A | G2 ("Moving diagonally … will cause you to move faster"), G4 | 1,0× (normalizado) |
| R5 | No chão, o atrito puxa de volta para a velocidade base quando acima dela | sim; tempo de retorno *a medir* | — | Pousar acima da base sem pular de novo. Quadros até voltar a ~10 SPD | G2 ("ground friction … slows you down to your normal move speed") | sim, via k=12 (~0,25 s) |

### Pulo

| # | Hipótese | Estimativa | Margem | Como medir (60 fps) | Trecho | Hordefall hoje |
| --- | --- | --- | --- | --- | --- | --- |
| J1 | Duração do pulo (chão plano, personagem padrão) | 1,00–1,04 s (60–62 quadros) | ±2 quadros | Quadro da decolagem → quadro do pouso | G1 (tempos no ar por personagem: maioria 1,00–1,04 s) | 0,72 s |
| J2 | Altura do pulo | 1,2–2,0 AP | ±0,2 AP | Pixel do pé no ápice − pixel do pé no chão, ÷ altura do boneco. Câmera parada, pulo parado | *a medir*; V:pulo-parado | 2,07 m (~1,15 AP) |
| J3 | Gravidade na subida × descida | simétrica (t_subida ≈ t_descida) | ±10% | Quadros decolagem→ápice vs ápice→pouso. Se descer mais rápido, a gravidade da queda é maior | *a medir*; V:pulo-parado | simétrica, g=32 |
| J4 | Coyote time | 0,08–0,15 s (5–9 quadros) | ±2 quadros | Correr para fora de uma borda e apertar pulo cada vez mais tarde. Último quadro após sair da borda que ainda pula | *a medir*; V:borda | 0,10 s |
| J5 | Buffer de pulo (apertar antes de pousar) | 0,08–0,15 s | ±2 quadros | Apertar pulo antes do pouso, cada vez mais cedo. Primeiro quadro em que o pulo sai no pouso | G1 ("press Ctrl a split second before jumping … reasonably big window"); V:buffer | 0,14 s |
| J6 | Pulo em rampa sai perpendicular à superfície | sim | — | Pular de frente para a descida vs subida. SPD horizontal logo após decolar | G3 ("perpendicular to the angle of the surface") | não (impulso só vertical) |

### Bunny hop e ganho de velocidade

| # | Hipótese | Estimativa | Margem | Como medir (60 fps) | Trecho | Hordefall hoje |
| --- | --- | --- | --- | --- | --- | --- |
| B1 | Pulo encadeado **preserva** velocidade, mas não cria | ganho por pulo ≈ 0% | ±5% | 10 pulos em linha reta sem girar a câmera. SPD no pouso de cada pulo | G2 ("you can't gain speed by bunnyhopping") vs G3/G4 (dizem que ganha). Conflito: medir | até +5% por pulo, teto 2,4× base |
| B2 | Janela de encadeamento: alguns quadros no chão sem atrito | 3–6 quadros (50–100 ms) | ±1 quadro | Contar quadros entre pouso e nova decolagem e cruzar com a queda de SPD. A janela é o maior intervalo sem queda | G2 ("a few frames when you hit the ground where you won't lose any speed") | só no mesmo tick do pouso (+ buffer) |
| B3 | O ganho vem de **girar a câmera** no ar com W, 30–60° fora da direção do movimento (pico ~45°). Mais que ~60° perde velocidade | pico ~45°; ganho/s *a medir* | ±10° | Gravar a tela inteira com o SPD. Medir o ângulo câmera×trajetória e ΔSPD/s em giros constantes | G2 ("sweet spot … 45 degrees"; "past 60 … slowing you down") | não existe |
| B4 | Ganho independe do lado do giro e da tecla de strafe | sim | — | Girar só com W, esquerda vs direita | G2 ("you do not even need to strafe") | — |
| B5 | Teto de velocidade | **sem teto duro**; a janela de ângulo estreita com a velocidade (teto suave) | — | Encadear giros longos e plotar SPD × tempo. Procurar platô | G2 ("gain speed infinitely"; "angle … will shrink as you go faster") | teto duro 3× base |
| B6 | Bônus de velocidade de movimento acelera o ganho | sim, ~proporcional | *a medir* | Repetir B3 com +20% de velocidade | G2 ("the faster your movement stat, the faster you gain speed"), G4 | — |
| B7 | Velocidade com pulos simples (sem técnica avançada) | 20–40 SPD (2–4× corrida) | ±5 SPD | SPD de pico em pulos casuais | G1 ("Simply jumping … SPD of around 20-40") | máx. 2,4× |

### Slide

| # | Hipótese | Estimativa | Margem | Como medir (60 fps) | Trecho | Hordefall hoje |
| --- | --- | --- | --- | --- | --- | --- |
| S1 | Slide (segurar agachar) não dá impulso inicial: começa na velocidade atual | 1,0× a velocidade de entrada | ±0,1× | SPD no quadro antes e 2 quadros depois de agachar, no plano | G2 (agachar ao pousar "will immediately cause you to start losing speed") | dash dá 2,8× por 0,18 s; slide depois do dash |
| S2 | Atrito do slide no plano | decai até a base em ~0,5–1,5 s | *a medir* | Slide no plano a partir de ~30 SPD. Plotar SPD por quadro e ajustar uma exponencial | G2, G3 ("Sliding forward loses the least") | arrasto 0,5/s |
| S3 | Slide em descida acelera forte | ~50 SPD (G1); **medido 43,4 SPD de pico, +20 SPD/s, numa descida** | ±1 SPD | SPD máximo descendo rampa longa; ΔSPD/s no começo | G1 ("Sliding down Slopes is around 50 SPD"), G2, G4 | gradiente × 30, teto 3× base |
| S4 | Virar durante o slide perde muita velocidade | sim | *a medir* | Slide com giro de 90° vs reto. Comparar a queda de SPD | G3 ("Turning while sliding rapidly loses speed") | controle de 6 m/s² sem perda extra |
| S5 | Agachar reduz muito a aceleração, inclusive no ar, mas não o ganho por giro de câmera | aceleração ×0,2–0,4 | *a medir* | B3 com e sem agachar | G2 ("crouching/sliding reduces your acceleration greatly, including your air acceleration") | — |
| S6 | Controle aéreo baixo: não dá para virar bruscamente, fica preso à velocidade atual | aceleração no ar ≪ chão | *a medir* | No ar, inverter a direção (S) e contar quadros até SPD 0 | G2 ("generally locked to your pre-existing velocity"), G1 (só personagens específicos mudam de direção no ar) | 18 m/s², sem ultrapassar a velocidade atual |
| S7 | Slide descendo e invertendo para a subida lança para cima ("catapulta") | sim | — | Gravar o movimento e medir a altura do lançamento | G1 | não |

### Câmera

| # | Hipótese | Estimativa | Margem | Como medir (60 fps) | Trecho | Hordefall hoje |
| --- | --- | --- | --- | --- | --- | --- |
| C1 | Terceira pessoa atrás do personagem; direção do input relativa à câmera | sim | — | Observação | G2 ("always relative to the angle of your camera") | orbital, input relativo à câmera |
| C2 | Distância da câmera | 3–5 AP atrás, 1–2 AP acima | ±0,5 AP | Altura do boneco em pixels ÷ altura da tela, com FOV de C3, dá a distância por trigonometria | *a medir*; V:parado | 14 m (~7,8 AP), zoom 7–26 |
| C3 | FOV base | ler nas opções do jogo, se houver slider | — | Menu de opções (observação de UI) | *a medir* | 60° vertical fixo |
| C4 | FOV aumenta com a velocidade | *a medir* (sim/não) | — | Mesma cena a 10 e a 40+ SPD: comparar o tamanho do boneco e a convergência das bordas | *a medir*; V:rampa-rapida | não |
| C5 | Atraso da câmera (o boneco desloca na tela ao acelerar) | 2–6 quadros | ±1 quadro | Arranque e parada: quadros entre o boneco começar a se mover e a câmera acompanhar, e o deslocamento máximo em pixels | *a medir*; V:arranque | suavização exponencial k=14 (~70 ms) |

### Progressão

| # | Hipótese | Estimativa | Margem | Como medir | Trecho | Hordefall hoje |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | Duração das fases | 10, 9 e 8 min (fases 1–3) | exato | Timer na tela | G5 ("1 minute less … 10, 9, and 8 minutes") | run única de ~15 min + Ato II |
| P2 | Eventos da fase 1 (tempo restante no timer) | 1º mini-chefe aos 7:00 restantes (3:00 de jogo) | ±5 s | Timer no vídeo quando o aviso aparece | G5 ("first Mini Boss spawns at 7:00 for Stage 1 & 2, and 6:30 for Stage 3") | vilões em 5:00, 8:30, 11:30 |
| P3 | XP por nível cresce de forma quase linear (sem explosão quadrática) | *a medir* | ±10% | Contar gemas por nível: gema azul = 1 XP, dourada = 10 (G5). Nível × XP total coletada, em 3 runs | G5 (valores das gemas); V:run-inteira | `8 + 3n + 0,35·n^2,3` |
| P4 | Inimigos simultâneos por minuto | sobe ao longo da fase (G5 diz que não; verificar) | ±20% | Contar inimigos na tela a cada 30 s no mesmo zoom; anotar o minuto | G5 ("spawn count doesn't increase over time normally"). Conflito: medir | 2,1/s no início, cresce com o tempo |
| P5 | Custo do baú sobe por baú **comprado**, baús grátis não contam | sim; medido 30, 72, 115, 159, 206 | exato | Anotar o preço exibido antes e depois de cada baú, pago e grátis | G5 ("Only normal chests you have to purchase increase chest cost") | `(12 + 9k)(1 + t/900)` |
| P6 | O custo do baú **não** sobe com o tempo | confirmado (159 por ~100 s) | — | Ver o preço de um baú, esperar 3 min sem abrir nenhum, ver de novo | V:bau-espera | sobe com o tempo (t/900) |
| P7 | Elites podem dropar baú grátis, que não some | sim; chance *a medir* | — | Contar elites mortos e baús dropados em 3 runs | G5 | elite sempre dropa baú |

## Medições: gravação `2026-12-01 22-15-10.mkv`

Vídeo de 1920×1080 a 60 fps, com 7:16 de duração. A run da fase 1 (Floresta, Tier 2) vai de 1:11 a ~6:55. O personagem tem prancha flutuante e Movement Speed 1,30× no painel de stats. Morte com 5:55 restantes no timer, ou seja, ~4:05 de run. Frames extraídos com ffmpeg: visão geral a 1 quadro/10 s e trechos a 30 fps com recorte no personagem.

**Limites deste clipe:** o Debug Speed está desligado, então não há velocidade absoluta. O personagem é atípico (prancha, mais rápido sem pular; G1), e não há teste dedicado de bhop, slide, coyote ou buffer. As linhas R, B, S e J4/J5 continuam *a medir*.

| # | Medição | Valor | Margem | Trecho (tempo do vídeo) |
| --- | --- | --- | --- | --- |
| J1 | Tempo no ar de um pulo em terreno levemente descendente, do fim do agachamento até a poeira do pouso | ~1,4 s (42 quadros a 30 fps) | ±0,15 s: o quadro exato da decolagem é ambíguo, porque o agachamento antecipa o pulo | 2:24,2 → 2:25,6 |
| J1b | Tempo no chão entre dois pulos encadeados pelo jogador (pouso → nova decolagem) | ~0,2 s (6 quadros a 30 fps) | ±1 quadro | 2:24,0 → 2:24,2 e 2:25,6 → 2:25,8 |
| J7 | O pulo tem animação de truque: a prancha gira sob os pés e volta antes do pouso. Antecipação com agachamento de ~3 quadros a 30 fps | sim | — | 2:24,1 → 2:25,1 |
| C1 | Terceira pessoa, atrás e acima do personagem, câmera inclinada ~20–30° para baixo | sim | ±5° | todo o gameplay |
| C2 | Altura do personagem na tela | ~190 px de 1080 (17,5%). Com FOV vertical de 60°, isso dá ~5 AP de distância | ±1 AP (depende do FOV real) | 1:32 |
| C5 | Câmera acompanha o pulo quase sem atraso vertical: o personagem fica na mesma altura da tela no ar e no chão | atraso vertical ≤ 2 quadros | — | 2:24,2 → 2:25,6 |
| P2 | Primeiro mini-chefe (barra de vida no topo) | ~3:00 de run (7:09 → 6:57 restantes) | ±10 s | 5:10 → 5:30 |
| P3 | Nível × tempo de run (timer 10:00 → tempo decorrido) | L1 0:22 · L2 0:35 · L3 1:06 · L4 1:22 · L5 1:56 · L6 2:01 · L7 3:00 · L8 3:18 · L9 3:28 | ±10 s (amostragem de 10 s) | 1:20 → 6:40 |
| P5 | Preço do próximo baú (ícone de baú no topo direito) | 30 → 72 → 115 → 159 → 206: degraus de +42, +43, +44, +47, quase lineares com leve aceleração | exato | 1:20, 2:40, 4:00, 4:40, 6:40 |
| P5b | Alguns baús abertos não mudam o preço (ex.: Lendário aos 3:40 com o preço seguindo 72) | compatível com "baú grátis não conta" (G5) | — | 3:40 → 3:50 |
| P6 | Preço **não** sobe com o tempo: ficou 159 de 4:50 a 6:30 (~100 s) sem compra | confirmado | — | 4:50 → 6:30 |
| HUD | Stats de movimento visíveis no painel: Movement Speed (multiplicador), Jump Height (10), Extra Jumps (0 → +1 por shrine/upgrade) | pulo extra existe como stat | — | 3:45, 5:00 ("+1 Extra Jumps") |

## Medições: gravações `2026-12-01 22-31-13.mkv` (A) e `22-36-32.mkv` (B)

As duas gravações são uma run contínua: Ogre (Movement Speed 0,94×, Jump Height 7, Extra Jumps 0), Floresta Tier 1, de 10:00 a 1:40 no timer. São 4:18 + 6:17 de vídeo a 1920×1080 e 60 fps, assistidos inteiros (1 quadro/5 s mais trechos a 10–30 fps).

**A gravação B tem o Debug Speed ligado.** O valor de SPD foi lido em **todos os 22.611 quadros** por OCR de templates: crop do canto inferior esquerdo, 56 glifos rotulados à mão e um classificador extra para 0 × 8. Acerto de 52/53 em leave-one-out contra leituras manuais. 21.135 quadros decodificados; o resto são menus. O medidor atualiza a cada ~6 quadros (10 Hz), então tempos derivados dele têm ±6 quadros (±0,1 s).

| # | Medição | Valor | Margem | Trecho (B, salvo indicação) |
| --- | --- | --- | --- | --- |
| R1 | Velocidade estável de corrida, Ogre 0,94× (105 janelas de 1 s) | mediana **9,94 SPD** (p10 9,40, p90 10,55). Normalizado para 1,0×: **~10,6 SPD** | ±0,6 SPD (variação de terreno) | todo o vídeo |
| R2 | Arranque 0 → máximo: rampa quase **linear** (0 → 3,8 → 8,5 → 9,9 a cada 6 quadros), não exponencial | **~18 quadros (0,3 s)**; aceleração ~45 SPD/s, ≈ 4,5× a velocidade base por segundo | ±6 quadros | 51 arranques; ex.: 0:37,0 / 0:44,3 / 1:30,1 / 4:15,5 |
| R3 | Parada ao soltar: também quase linear (10 → 6 → 1,6 → 0,3 a cada 6 quadros) | **~18 quadros (0,3 s)**; desaceleração ~45 SPD/s | ±6 quadros | 52 paradas; ex.: 0:09,5 / 0:32,6 / 1:28,6 |
| S3 | Descida de ladeira longa: SPD subiu de 15,5 para **43,4** em 1,4 s (~20 SPD/s ≈ 2× a base por segundo) e voltou a ~10 no plano em ~0,5 s. No recorte o personagem aparece de pé, então não dá para afirmar se era slide | pico ~4× a velocidade base | ±1 SPD | 1:04,0 → 1:05,5 |
| R6 | Fração do tempo parado (SPD < 0,6) em jogo normal | 31 s de 352 s (9%) | — | todo o vídeo |
| P2 | Mini-chefe 1 (Stone Golem) aos 3:04 de run. Aviso "SWARM INCOMING!" aos 4:03. Mini-chefe 2 (Chunkham) aos 8:02 | ±5 s | — | A 3:55; B 0:55, 5:45 |
| P3 | Nível × tempo de run | L1 0:19 · L2 1:13 · L5 1:55 · L7 2:47 · L8 3:24 · L10 3:47 · L12 4:18 · L15 4:57 · L17 5:23 · L18 6:14 · L20 6:52 · L23 7:50 | ±5 s | A e B |
| P5 | Preço do baú: **30 → 72 → 115 → 159**, a mesma sequência da 1ª gravação, com outro personagem e outra run | exato | — | A 3:25; B 0:35, 5:40 |
| P6 | Preço ficou em 115 de 6:16 a 2:03 no timer (**~4 min**) sem compra | confirmado: o tempo não encarece o baú | — | B 0:35 → 5:40 |

**O que estas gravações não mostram:** não há treino de pulo, bhop, giro de câmera, slide no plano, borda (coyote) nem buffer, só jogo normal. J2–J5, B1–B7, S1, S2 e S4–S7 continuam *a medir*. A ferramenta de OCR fica pronta: qualquer gravação nova com Debug Speed ligado vira uma série de SPD por quadro.

## Medições: testes controlados (jogo rodando, entrada automatizada)

Feito em 2026-12-01 com o jogo aberto na máquina do usuário, só por observação externa:

- **Entrada:** `SendInput` do Windows com sequências temporizadas de teclas e mouse.
- **Gravação:** captura da tela com ffmpeg (gdigrab), com timestamps reais, porque a captura rendeu ~51–62 fps.
- **Leitura da velocidade:** o mesmo OCR do Debug Speed.

**Configuração:** Fox (Movement Speed 1,04×, Jump Height 8), Floresta Tier 1. Nas opções do jogo: FOV 85, Camera Distance 0,00, Look Smoothing 0,60, Hold Crouch On. Teclas: Space = pulo, Left Ctrl = slide, R (segurar) = Quick Reset.

**Ruído:** level-ups pausam o jogo no meio do teste, e houve colisões com pedras e paredes. Os trechos usados foram conferidos quadro a quadro.

| # | Medição | Valor | Margem | Teste |
| --- | --- | --- | --- | --- |
| R1 | Corrida do Fox (1,04×) | 10,9–11,2 SPD (bate com 10,6 × 1,04) | ±0,2 | t2, t3 |
| R2 | Arranque | 2,7 → 8,1 → 10,6 → 10,9 em ~0,3 s (linear) | ±0,1 s | t3 2,0 s e 7,7 s |
| J1 | Tempo no ar, pulo parado (3 pulos) | **1,13 / 1,12 / 1,10 s** | ±0,03 s | t2 (deslocamento vertical do cenário) |
| J3 | Gravidade subida × descida | **simétrica**: 0,57 s subindo, 0,56 s descendo. Forma de parábola de gravidade constante, sem queda acelerada | ±0,03 s | t2 |
| J2 | Altura do pulo parado | **~1,0 altura do personagem** (câmera sobe ~170 px + personagem sobe ~65 px na tela; personagem ≈ 220 px) | ±0,15 AP | t2 1,9 s |
| C5 | Câmera acompanha a altura do pulo com atraso: ~70% da altura no ápice, com leve "afundada" de ~0,15 s após o pouso | — | — | t2 |
| C3 | FOV e distância da câmera são opções do jogador (FOV 85 nesta máquina) | — | — | menu Video |
| B1 | Pulos encadeados **em linha reta sem girar a câmera**: velocidade fica em 11,0–11,6 por 3 s (preserva, não cria) | ganho ≈ 0–2% por pulo | — | t2 10,5 → 13,8 s |
| J6 | Pular **na descida** ganha velocidade na hora: 11,6 → 15,0 → 18,3 em ~0,1 s | — | — | t2 15,0 s |
| B3 | Pulos encadeados **girando a câmera** (mouse constante, ~400 px/s): velocidade **sobe ~4–8 SPD/s** (≈ 0,4–0,75× a base por segundo). Chegou a 19,7, com pico de 23,8; só parou ao bater em obstáculos | ganho/s ±2 | — | t3 10,5 → 15,6 s |
| B5 | Teto | nenhum teto visto até ~24 SPD (2,2× a base) | — | t3 |
| S1 | **Slide no plano dá impulso**: 10,9 → **14,7** (+35%) no 1º quadro | ±0,3 | — | t3 4,1 s |
| S2 | Atrito do slide no plano: queda **linear de ~5,4 SPD/s**, que continua abaixo da velocidade de corrida mesmo segurando W (5,7 após 1,4 s) | ±0,5 SPD/s | — | t3 4,1 → 5,5 s |
| S2b | Soltar o slide segurando W volta à corrida (8,3 → 10,9 em ~0,1 s) | — | — | t3 6,5 s |

### Bateria 2: janela, slide-hop, giro e controle aéreo

**Método:**

- Cada teste começa com Quick Reset (R segurado). O mapa pós-reset é **o mesmo sempre** (determinístico), então os testes são comparáveis entre si.
- Pouso e decolagem foram medidos pelo deslocamento vertical da câmera, parado (margem ~±40 ms pelo atraso da câmera).
- Giro de câmera calibrado pela bússola do minimapa: **~0,12°/px de mouse** (600 px → 68–76°).

| # | Medição | Valor | Teste |
| --- | --- | --- | --- |
| J1b | Pulos encadeados parado (aperto a cada 100 ms) | ar 1,0–1,1 s, **chão 0,12–0,15 s** entre pulos, sempre | sj |
| J8 | Segurar Space | pula **uma vez só**: precisa soltar e apertar de novo | sh |
| B2 | **Trava após o pouso:** pulo só sai ~0,15 s depois de tocar o chão. Aperto −17 ms e +44 ms do pouso: ignorado. +87 ms: guardado, sai ~64 ms depois. +163 ms ou mais: sai na hora | trava ≈ 0,15 s; buffer só nos ~0,1 s finais da trava | lk |
| J5 | Buffer antes do pouso | **não existe**: aperto antes de tocar o chão é descartado | lk |
| B1b | Cada pulo soma ~**+5%** à velocidade horizontal (10,9 → 11,5, repetido em vários testes) | +0,6 SPD a 10,9 | t1, t3, wd*, air2 |
| B2b | Pulo encadeado **sem** slide, acima da corrida: a trava de 0,15 s no chão aplica atrito cheio e a velocidade cai à corrida (13,9 → ~10,9, mais 5% = 11,5) | perde todo o excedente | wd b/c/d |
| B6 | **Slide-hop** (Ctrl segurado nos pousos): perde só **~0,8 SPD por pouso** (13,8 → 13,0 → 12,3 → 11,6). Bate com 5,4 SPD/s × 0,15 s | ~6% por pulo | slh |
| B3b | Ganho por giro de câmera, slide-hop, giro constante | **30°/s: +3,3 SPD/s** · **60°/s: +8 SPD/s, estabiliza em ~24 SPD** · **120°/s: +15 SPD/s** (14,5 → 34,5 em 1,3 s, pico 43,7) · **240°/s: instável**, ganha e perde | tr250–tr2000 |
| B5b | Teto | não é fixo: para cada taxa de giro existe uma **velocidade de equilíbrio** (~24 SPD a 60°/s); girar rápido demais perde | tr500, tr2000 |
| S6 | Controle aéreo, **S no ar** (velocidade 10,1) | zera em ~0,35 s (**~28 SPD/s**) e acelera para trás (7,2 em mais 0,4 s) | air2 |
| S6b | **Só A no ar** (lateral, sem mouse) | **ganha** velocidade: 11,6 → 15,1 em ~0,4 s (~9 SPD/s) | air2 |
| S6c | **Soltar tudo no ar** | perde velocidade: 13,4 → 5,3 em ~0,4 s (~20 SPD/s). Há frenagem no ar sem input; com W segurado, a velocidade se mantém | air2, t2 |

**Leitura do modelo:**

- **Chão:** aceleração e frenagem lineares de ~45 SPD/s até a velocidade-alvo. Acima dela, o atrito puxa de volta rápido.
- **Pulo:** gravidade constante e simétrica, ~1,1 s no ar, altura ~1 personagem, +5% de velocidade horizontal. Só sai ~0,15 s após o pouso e não tem buffer antes do pouso.
- **Slide:** +35% na entrada e −5,4 SPD/s; segurar o slide no pouso protege a velocidade.
- **Ar:** muito controle. A direção desejada (câmera + teclas) acelera em direção a ela, e o componente perpendicular à velocidade **soma** velocidade, no estilo strafe. Isso explica o ganho ao girar a câmera, o ganho com A/D puro e o equilíbrio por taxa de giro.

**Ainda sem medida:**

- janela de encadeamento, no sentido de "quadros sem atrito": substituída pelo achado de trava + atrito cheio (B2, B2b, B6);
- coyote (J4): precisa de uma borda conhecida no mapa, e o mapa pós-reset não tem uma no caminho;
- ângulo ótimo de giro em graus (B3): medida a taxa de giro (°/s), não o ângulo instantâneo câmera × trajetória;
- slide em descida controlado (S3/S4);
- ~~controle aéreo (S6)~~: medido na bateria 2.

## Lacunas: o que só a sua gravação resolve

Clipes curtos (10–30 s cada) com Debug Speed ligado:

1. **corrida-reta**, **arranque** e **parada** no plano (R1–R3, C5).
2. **pulo-parado** com a câmera parada de lado (J1–J3, C2).
3. **borda** e **buffer**: pular atrasado ao sair de uma borda e adiantado antes do pouso (J4, J5).
4. **bhop-reto**: 10 pulos sem girar a câmera (B1, B2).
5. **bhop-giro**: giros suaves de 30°, 45° e 60° (B3–B5).
6. **slide-plano** e **slide-rampa** (S1–S4, S7), mais **rampa-rapida** para o FOV (C4).
7. **run-inteira** da fase 1 com o preço dos baús visível (P3–P6).

Pode me passar as medições por texto também, por exemplo: "pulo parado: decolagem no quadro 120, ápice no 151, pouso no 181".

## Fontes

- G1: [Megabonk Movement Guide — gamer-guides.com](https://gamer-guides.com/megabonk/movement-guide/): testes do autor com o Debug Speed.
- G2: [How To Go Fast — guia Steam (sev)](https://steamcommunity.com/sharedfiles/filedetails/?id=3580446535): testes do autor com o Debug Speed.
- G3: [Bunny Hopping, Or: How I Learned To Stop Walking… — guia Steam (Grommet)](https://steamcommunity.com/sharedfiles/filedetails/?id=3575226808): observação. Resumido em [gurugamer](https://gurugamer.com/pc-console/complete-guide-for-bunny-hopping-in-megabonk-25643).
- G4: [Movement Tipps — discussão Steam](https://steamcommunity.com/app/3405340/discussions/0/600790307912615909/): observação.
- G5: [What Stuff Does and How to Bonk Your Way to Them — guia Steam](https://steamcommunity.com/sharedfiles/filedetails/?id=3571240516): só os trechos de observação e patch notes; partes creditadas a datamining foram descartadas.

## Etapa 2: como cada hipótese virou código

Valores próprios do Hordefall em `src/content/balance.ts` (`PLAYER`, `CAMERA`, `CHEST`), em múltiplos da velocidade de corrida (`moveSpeed` = 9 m/s), para que bônus de velocidade escalem o movimento inteiro.

| Hipótese | Implementação | Valor inicial |
|---|---|---|
| R2, R3 | Aceleração e parada lineares; acima da corrida o atrito tira o excedente | 3,4×corrida/s (0,29 s) |
| J1, J2, J3 | Parábola simétrica derivada de altura e tempo no ar | 1,9 m, 1,08 s |
| B1b, B6 | Cada pulo a partir da corrida multiplica a velocidade horizontal; pular de dentro do deslize não ganha | +5% |
| B2, J5 | Trava pós-pouso + buffer mais curto que a trava (apertar no ar não vale) | 0,15 s e 0,08 s |
| J4 | Coyote time | 0,10 s (não medido) |
| J6 | Impulso do pulo segue em parte a normal do terreno | 60% |
| S1, S2 | Deslize: entrada leva a ≥ 1,35× a corrida, perda linear que continua abaixo da corrida | 0,5×corrida/s |
| B6 | Deslize segurado nos pousos não recebe o impulso de novo e só perde a parte linear | — |
| S3 | Declive acelera o deslize | 62 m/s² por unidade de inclinação |
| S4 | Virar deslizando gira devagar e perde velocidade | 1,8 rad/s, 30%/rad |
| B3b, B5b | No ar, perto da direção desejada a trajetória acompanha o giro (até 2,6 rad/s) e ganha 1,05×corrida por radiano; arrasto ao girar, proporcional ao excedente (enfraquece acima de 60°/s), dá um equilíbrio por taxa de giro | ver Etapa 3 |
| S6, S6b | Fora desse ângulo, aceleração tipo strafe até a projeção chegar à corrida | 2,6×/s: S zera em ~0,37 s; só A: 1,0 → 1,5× em 0,4 s |
| S6c | Sem input no ar, freia | 1,9×corrida/s |
| B5 | Teto de segurança | 4,5× a corrida |
| C2, C3, C4, C5 | Distância 9 m (roda do mouse: 7–26), FOV base 70°, abre +7° por múltiplo da corrida acima de 1× (máx. +16°); vertical segue mais devagar (6/s) e afunda no pouso | — |
| P5, P6 | Baú: `14 + 19k + 0,4k²` por baú **comprado**; o tempo não encarece; grátis e de sangue não contam | — |

A tecla de deslizar é `C` (ou segurar o dash, `Shift`). `Ctrl` foi evitado porque, no navegador, `Ctrl+W` fecha a aba.

Pista: `?movetest` tem plano, cinco rampas ao norte (inclinação 0,15 a 1,0, sobem 8 m e terminam em borda para testar o coyote time) e duas ladeiras longas ao sul (0,2 e 0,35) para o deslize em descida. Painel no canto direito: velocidade, pico, estado, pulos encadeados e altura.

## Etapa 3: checklist de diferenças (Hordefall `?movetest` × referência)

Medido com `scripts/movebench.playwright.js`: o Playwright aperta as teclas de verdade na pista, gira a câmera a uma taxa constante e registra cada tick da simulação. As velocidades estão em múltiplos da corrida (referência: 1× = 10,6 SPD). Depois da 1ª rodada, os ajustes da coluna "Ajuste" foram aplicados em `balance.ts`; a coluna "Hordefall" é a rodada final.

| # | Item | Referência | Hordefall (1ª rodada) | Ajuste | Hordefall (final) | Estado |
|---|---|---|---|---|---|---|
| 1 | Arranque 0 → corrida | ~0,3 s, linear | 0,23 s | `groundAccel` 4 → 3,4 | 0,28 s | ✅ |
| 2 | Parada ao soltar | ~0,3 s, linear | 0,23 s | `groundDecel` 4 → 3,4 | 0,28 s | ✅ |
| 3 | Tempo no ar, pulo parado | 1,10–1,13 s, simétrico | 0,93 s | `jumpAirTime` 0,95 → 1,08; `jumpHeight` 2,0 → 1,9 | 1,05 s (sobe 0,52 s), 1,84 m | ✅ |
| 4 | Bunny hop reto | 1,05× estável, 0,12–0,15 s no chão | 1,05×, 0,15 s | — | 1,05×, 0,15 s | ✅ |
| 5 | Trava após o pouso | +44 ms descartado; +87 ms guardado, sai em ~150 ms; +163 ms sai na hora | +50 ms já guardado | `jumpBuffer` 0,10 → 0,08 | +17 e +50 ms descartados; +100 e +133 ms saem em 150 ms; +167 ms sai em 183 ms (1 tick de entrada) | ✅ |
| 6 | Deslize no plano | +35%, −0,51×/s, continua abaixo da corrida | +34%, −0,50×/s, 0,35× após 2 s | — | igual | ✅ |
| 7 | Slide-hop reto | perde ~0,075× por pouso | **quase não perdia**: o +5% do pulo compensava o atrito | sem +5% ao pular de dentro do deslize | 1,30 → 1,23 → 1,17 → 1,10 (−0,07× por pouso) | ✅ |
| 8 | Giro 30°/s | +0,31×/s | +0,08×/s, platô 1,68× | ganho por radiano 0,65 → 1,05; arrasto 0,45 → 0,75, enfraquece acima de 60°/s | +0,07×/s no 1º s, platô 1,64× | ⚠️ ganho lento |
| 9 | Giro 60°/s | +0,75×/s, platô ~2,26× | +0,27×/s, platô 2,35× | idem | +0,28×/s no 1º s, platô 2,3× | ⚠️ platô certo, subida mais lenta |
| 10 | Giro 120°/s | +1,4×/s, pico 4,1× | +0,66×/s, platô 3,7× | idem | +1,15×/s, chega ao teto 4,5× | ✅ |
| 11 | Giro 240°/s | instável (ganha e perde) | instável | — | instável | ✅ |
| 12 | Só S no ar | zera em ~0,35 s | ~0,4 s | — | ~0,4 s | ✅ |
| 13 | Só A no ar | 1,09 → 1,42 em 0,4 s | 1,05 → 1,54 | janela de ganho 0,9 → 0,75 rad | 1,05 → 1,45 | ✅ |
| 14 | Nada no ar | −1,9×/s | −1,9×/s | — | −1,9×/s | ✅ |
| 15 | Deslize em ladeira | +1,9×/s, pico ~4,1× | +1,05×/s, pico 3,8× | `slideSlopeAccel` 40 → 62 | +1,9×/s, pico 4,5× (teto) | ✅ |
| 16 | Herói na tela | ~17–20% da altura (FOV 85) | 9% (14 m, FOV 62°) | distância 14 → 9 m, FOV 62° → 70° | 12% | ⚠️ de propósito |

**O que ficou diferente, e por quê**

- **8 e 9: ganho em giros lentos.** O modelo linear (ganho por radiano − arrasto proporcional ao excedente) não reproduz ao mesmo tempo o patamar de 2,26× a 60°/s e a subida rápida a 30–60°/s. Escolhi acertar os patamares, porque são eles que definem a velocidade de cruzeiro. Se a subida parecer lenta jogando, aumente `airTurnGain` e `airDrag` na mesma proporção: o patamar fica no lugar e a subida acelera.
- **16: câmera.** Na referência, a câmera fica a ~5 m do personagem. No Hordefall, a horda chega por todos os lados e precisa ser vista de longe, então a câmera ficou a 9 m (o herói ocupa 12% da tela), mais perto que os 14 m de antes. A roda do mouse continua ajustando de 7 a 26 m.
- **Coyote time:** a referência não foi medida. Mantive 0,1 s e o teste automatizado garante que ele funciona.
- **Progressão:** o preço do baú segue a forma medida (sobe por compra, não com o tempo). O ritmo das fases (cronômetro, minichefes, enxames, portal, Enxame Final e arena) está na seção "Ritmo das fases" abaixo.

## Etapa 4: agachar e ajuste fino (11/12/2026)

Sem vídeo novo: a base continua sendo as medições quadro a quadro acima, mais os guias G2 e G3. Comparação feita com um banco de testes que repete os protocolos da Etapa 3 na simulação (TS e Godot dão o mesmo resultado; a pista `movetest` não diverge na paridade).

**Problemas encontrados antes do ajuste**

- Segurando a tecla, o fim do deslize oscilava: a 0,35× o deslize acabava, o herói voltava a correr e, a 0,5×, deslizava de novo.
- Agachar parado e andar virava deslize **com impulso** (1,25×), um atalho que a referência não tem.
- Agachar no ar não mudava o controle aéreo (S5).

**O que mudou**

| Item | Referência | Antes | Agora |
|---|---|---|---|
| Fim do deslize | continua perdendo velocidade abaixo da corrida (S2) | oscilava entre correr e deslizar | decai até `crouchSpeed` (0,35×) e fica **agachado**; soltar volta a correr |
| Agachar parado/devagar | "agachar reduz muito a aceleração" (G2) | andava normal e depois deslizava com impulso | agachado: 0,35× da corrida, aceleração 1,2×/s (~35% da corrida), sem impulso |
| Pousar agachado | começa a deslizar e perde velocidade na hora (G2) | igual | igual (impulso só ao apertar de novo) |
| Agachado no ar (S5) | aceleração aérea bem menor, mas o ganho por giro de câmera não muda (G2) | sem efeito | aceleração aérea ×0,3; giro igual. Só A no ar: 1,05 → 1,45× em pé, 1,05 → 1,10× agachado |
| Agachar em encosta íngreme | deslizar ladeira abaixo (G1, G2) | só a partir do deslize | inclinação > 0,25 puxa morro abaixo e vira deslize |
| Giro 30°/s (item 8) | +0,31×/s | +0,22×/s | **+0,34×/s** |
| Giro 60°/s (item 9) | +0,75×/s, platô ~2,26× | +0,60×/s, platô 2,17× | **+0,70×/s, platô 2,25×** |
| Giro 120°/s (item 10) | +1,4×/s, pico 4,1× | +1,72×/s, teto 4,5× | **+1,56×/s, pico 3,7×** |
| Giro 240°/s (item 11) | instável | instável | instável (ganha e perde) |

O ajuste dos giros trocou o arrasto linear por um quadrático no excedente (`airDragPow` 2): quase nada logo acima da corrida e forte no alto. Assim a subida lenta e os platôs batem ao mesmo tempo (`airTurnGain` 0,95, `airDrag` 0,6, `airDragFadeFrom` 0,9).

**Godot (visual e controles)**

- Pose no esqueleto (`game/render/hero_pose.gd`, um `SkeletonModifier3D`): agachado dobra quadril e joelhos; no deslize o herói senta e reclina, com a perna da frente esticada e a de trás dobrada. O quadril desce até o pé mais baixo tocar o chão, então funciona em qualquer rig e animação. O Renato usa a própria animação de deslize.
- Câmera desce 0,55 m agachado e 0,8 m deslizando; poeira atrás do deslize; no ar, com a tecla segurada, o herói se encolhe.
- Opção **Deslizar/agachar alterna** (Configurações → Controles), equivalente ao "Hold Crouch" da referência; o padrão é segurar.
- Capturas: `tests/shots_move.gd` (parado, agachado de frente e de lado, andando agachado, correndo, deslizando e pousando deslizando).

Na versão web (Three.js) a física é a mesma, mas ainda não há pose de agachado.

## Etapa 5: câmera, escala e colisão (23/12/2026)

O pedido foi ficar "quase fiel". As razões entre velocidades já batiam; o que destoava era a escala em relação ao tamanho do herói, a câmera e a colisão.

| Item | Referência | Antes | Agora |
|---|---|---|---|
| FOV e distância | FOV 85; personagem com 17–20% da altura da tela | FOV 70, 9 m | FOV 85, 8 m (~18 a 20%); abre até +12° com a velocidade |
| Altura do pulo | ~1 altura do personagem, 1,10–1,13 s no ar | 1,9 m (0,76 do herói de 2,5 m), 1,08 s | 2,5 m, 1,12 s |
| Corrida | 10,6 SPD | 9 m/s | 10,6 m/s (1 SPD = 1 m/s é uma escolha: a unidade da referência não é conhecida) |
| Giro 60°/s | +0,75×/s, platô 2,26× | +0,70, 2,33× | +0,75, 2,39× |
| Giro 120°/s | +1,4×/s, pico 4,1× | +1,56, 3,68× | +1,64, 3,80× |
| Obstáculos | — (não medido) | cilindro sem fim: barrava até quem pulava | têm topo: dá para passar por cima e ficar em cima (menos árvores) |
| Crista da subida | G1 cita o lançamento com deslize | o herói colava no chão | acima de 1,25× da corrida, decola |

## Ritmo das fases (estrutura da run)

Fontes: guias G5 e G6–G8 (só observação; o único dado creditado a datamining, os multiplicadores por tier, foi descartado) e as três gravações de 2026-12-01, revistas com um quadro a cada 5 s.

| # | Item | Referência | Fonte | Hordefall |
|---|---|---|---|---|
| F1 | Duração das fases | 10, 9 e 8 min, com cronômetro regressivo | G5, G7; gravações (9:59 → …) | **encurtado a pedido: 8, 7 e 6 min** (`RUN.stageSec`); marcos F3–F6 nas mesmas proporções do cronômetro (`RUN.minibossFrac`, `RUN.hordeFrac`); Ato III novo |
| F2 | Fases por run | Tier 1 = 1 fase, Tier 2 = 2, Tier 3 = 3 fases + chefe final | G5; menu na gravação 1 ("Stages: 2" na Tier 2) | run única equivalente à Tier 3: 3 fases + arena |
| F3 | 1º minichefe | 7:00 restantes (6:30 na fase 3) | G5, G6; **gravações: barra aos 6:55 e 6:56** | `RUN.minibossAt` |
| F4 | 1º enxame | 6:00 restantes (5:30 na fase 3) | G5, G6; **gravação 1: aviso aos 5:57** | evento `horde` |
| F5 | 2º enxame | 3:00 restantes (4:00 na fase 3) | G5, G6; **gravação 3: tela lotada de 2:50 a 2:30** | evento `horde` |
| F6 | 2º minichefe | 2:00 restantes (3:00 na fase 3) | G5, G7; **gravação 3: barra aos 1:58** | `RUN.minibossAt` |
| F7 | O cronômetro não para nos menus (nível, baú, mercador) | tempo decorrido + restante ≈ 10:00 em toda a gravação | gravações 1 e 3 | já era assim (tempo de simulação) |
| F8 | Portal do chefe | arco num ponto aleatório do mapa; objetivo "encontre o portal" desde o início; pode ser ativado a qualquer momento | G7, G8; HUD das gravações | `terrain.portal` a 110–200 m do início; [E] invoca o chefe |
| F9 | Chefe derrotado | toda a XP vem até o jogador; o tempo restante vira ~10 s de folga; a passagem para a próxima fase abre no portal | G5, G8 | `onBossDefeated`: ímã, cronômetro em 0:10, eventos pulados descartados |
| F10 | Cronômetro em 0 | Enxame Final sem fim, cada vez mais forte; marcos a +1, +6 e +12 min; bônus de moeda até 8× | G5, G6, G7 | `endless` + assombrações em `RUN.hauntAtSec`; essência × até 8 |
| F11 | Última fase | o portal leva à arena do chefe final, com 10 min de prazo (Hordefall: 8 min); o chefe tem 3 fases e altares a capturar | G5, G7 | arena circular; o chefe fica imune até tomar 3 altares em cada troca de fase |
| F12 | Spawn ao longo da fase | o número de inimigos não sobe sozinho; inimigos mais fortes entram com o tempo | G5, G7 | mantida a rampa própria do Hordefall (taxa por segmento), com pressão aliviada entre 3 e 11 min |
| F13 | Minichefe dos 3 min é fraco | barras de 700 e 1.605 de vida, caindo em ~15 s | gravações 1 e 2 | vida pelo TTK-alvo (15 s) × DPS esperado no minuto; dano com rampa |

Não implementei: perder armas e tomos na 1ª fase da luta final (G7) e a seleção de tier no menu. As gravações não chegaram ao portal nem ao zero do cronômetro, então F8–F11 vêm só dos guias.

- G6: [Megabonk Timer Explained — megabonk.org](https://megabonk.org/guides/mechanics/timer/): linha do tempo de uma fase.
- G7: [EXPLAINING THE MECHANICS OF THIS GAME — guia Steam (k1rey)](https://steamcommunity.com/sharedfiles/filedetails/?id=3588811651): observação.
- G8: [Megabonk Boss Portal — megabonk.org](https://megabonk.org/guides/mechanics/boss-portal/): portal do chefe e portal da próxima fase.
