# Rebalanceamento da escala dos inimigos (Missão dark fantasy, Fase 1)

Simulação: `npm run scaling`. O bot joga até o minuto 25 (chefe aos 15 min, depois o overtime). Os
perfis são build **fraca** (escolhas aleatórias, sem baús, sem habilidade), **média** (prioriza armas),
**forte** (média + item raro/lendário a cada 2 min) e **quebrada** (6 armas evoluídas no máximo +
8 itens épicos/lendários desde o início). O herói não morre: as "mortes" são contadas para medir o
perigo até o fim. Os logs ficam em `scaling-antes.log` e `scaling-depois2.log`.

## 1. Diagnóstico (antes)

### Fórmulas antigas (`src/content/waves.ts · enemyScaling`, `src/game/combat.ts · spawnEnemy`)

| Atributo | Fórmula | Onde |
| --- | --- | --- |
| Vida | `P(m)·pressão(m) / (spawn/s · vidaMédia)`, com `P(m) = 9·(1+m)^2,15` | `enemyScaling` |
| Vida extra | +1,5% por nível acima do esperado; diretor ×1 a ×4 com a tela vazia | `enemyScaling`, `spawner` |
| Dano | `1 + 0,09·m` | `enemyScaling` |
| Velocidade | fixa por tipo (±8%) | `spawnEnemy` |
| Spawn | taxa e teto por segmento de onda × diretor (0,6 a 1,5) | `waves.ts`, `spawner` |
| Chefes | metade da escala de vida e de dano | `BOSS_SCALE_SHARE` |
| Overtime | vida ×1,12/min, dano ×1,07/min | `ENDLESS` |

### Medição (Kael, seed 1234)

| min | Build | DPS | TTK comum | TTK elite | Dano recebido/min | Vida média |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 5 | média | 237 | 1,4 s | — | 112% | 66 |
| 10 | média | 1.258 | 2,0 s | 43 s | 92% | 460 |
| 15 | média | 5.700 | 1,9 s | 4,5 s | 67% | 2.492 |
| 20 | média | 39.380 | 2,3 s | 11 s | 141% | 4.354 |
| 25 | média | **205.201** | 2,4 s | 6 s | 99% | 4.863 |
| 10 | forte | 1.413 | 1,3 s | 17 s | **29%** | 660 |
| 15 | forte | 6.270 | 2,0 s | 2,5 s | **18%** | 3.644 |
| 15 | quebrada | 6.327 | 2,4 s | 3,6 s | **14%** | 3.264 |

### Onde o jogo quebra

| Minuto | Sintoma |
| --- | --- |
| **~8–10** | Builds forte e quebrada passam a receber menos de 30% da vida por minuto: os monstros deixam de ameaçar. |
| **15–20** | O DPS cresce ~7× em 5 min (nível 43 → 63) enquanto a vida dos inimigos cresce ~1,7×. |
| **20+ (overtime)** | DPS de 200 mil contra inimigos de ~5 mil de vida: tudo derrete sem contato. O ×1,12/min do overtime não acompanha. |

Causa: a vida acompanha só o **tempo**, enquanto o poder do jogador acompanha o **nível e os itens**
(exponencial). O diretor antigo reagia à tela vazia, mas tinha teto de ×4 e não olhava a sobrevivência.

## 2. Novas fórmulas

### Camada A: tempo (base previsível)

| Atributo | Fórmula | Config |
| --- | --- | --- |
| Vida | mesma curva de pressão (polinomial ~(1+m)^2,15) | `POWER_LINE`, `PRESSURE_CURVE` |
| Dano | `1 + 0,09·m` (mais devagar que a vida) | `ENEMY_DMG` |
| Velocidade | `min(1,2; 1 + 0,008·m)` | `ENEMY_SPEED` |
| Densidade | ondas por segmento (taxa e teto sobem por fase) | `waves.ts` |
| Elites errantes | chance por spawn `min(1,2%; 0,1% + 0,04%·m)` a partir do min 4; 2 afixos a partir do min 12 | `ELITE_SPAWN` |
| Campeões (minichefes) | a cada 4 min (1º aos 5 min), 2 afixos, vida ×2,5 de elite | `CHAMPION` |
| Armadura plana | `rampa(m 8→16) · 3,5% · vidaComum(m) · mult(categoria)`; golpe mínimo 25%; **DoT ignora** | `ARMOR` |
| Resistências | por categoria × elemento (ex.: espectro −50% físico/+25% arcano; demônio −60% fogo) | `RESIST`, `WEAPON_ELEMENT` |

### Camada B: adaptativa (Índice de Poder do Jogador)

```
IP = (DPS₁₅ₛ/DPS*)^0,55 · (EHP/EHP*)^0,2 · (nível/nível*)^0,1 · (itens/itens*)^0,15
EHP = vida · (1 + armadura/50) · (1 + 20·regen/vida + 4·roubo)
itens = Σ cópias·(raridade+1)
```

`X*` é a **linha de poder esperada**, calibrada com a build média com o adaptativo desligado
(`SIM_ADAPTIVE=off`). Multiplicador:

- zona morta 0,9–1,15 → ×1
- acima: `1 + (IP − 1,15)·0,9`
- abaixo: `1 − (0,9 − IP)·0,8`
- limitado a **0,85×–2,5×**, sobe 3%/s e desce 8%/s

| Canal | Fração do multiplicador |
| --- | --- |
| Vida dos comuns | 100% |
| Dano | 45% |
| Taxa de spawn | 25% (com XP amortecida na mesma proporção, para não virar bola de neve) |
| Chance de elite | 100% |
| Elites, campeões, vilões e chefes | vida-base × `clamp(IP, 0,35, 2,5)` |

### Contra o "modo deus"

| Mecânica | Detalhe |
| --- | --- |
| Afixos de elite | **Escudado** (escudo de 50% que regenera), **Volátil** (explosão telegrafada ao morrer), **Profanador** (aura: aliados +25% velocidade, −30% dano recebido), **Invocador** (3 lacaios a cada 5 s), **Protegido** (imune 1,6 s a cada 6 s) |
| Ataques que forçam movimento | atiradores, investidas e Mãos da Cova, e agora também os campeões |
| Overtime | vida ×1,2/min, dano ×1,1/min, spawn +100% a cada 90 s, eventos a cada 25 s |
| Soft caps | crítico 50%→85%, roubo de vida 8%→20%, vel. de ataque 2,2→3,5×, área 2,5→4×, duração 2,5→4×, velocidade 16→22, armadura 60→110, regeneração 5→10, dano crítico 3,5→5× |

## 3. Validação (depois)

### Taxa de vitória do Ato I (7 heróis × 3 seeds, bot médio)

| | Antes | Depois |
| --- | --- | --- |
| Vitórias | 7/18 (39%) | **8/21 (38%)** ✅ meta 35–40% |

### Escala por build (Kael, seed 1234; dano recebido em % da vida por minuto)

| min | Build | DPS antes → depois | Dano recebido antes → depois | Multiplicador | TTK comum | TTK elite |
| --- | --- | --- | --- | --- | --- | --- |
| 5 | fraca | — → 238 | — → 52% | 0,98 | 0,9 s | 4,2 s |
| 10 | fraca | — → 1.304 | — → 104% | 1,02 | 2,4 s | 17 s |
| 10 | média | 1.258 → 2.620 | 92% → 218% | 1,46 | 1,5 s | 6,2 s |
| 15 | média | 5.700 → 6.361 | 67% → 105% | 1,01 | 1,6 s | 9 s |
| 10 | forte | 1.413 → 1.976 | **29% → 229%** | 1,36 | 2,2 s | 8,4 s |
| 15 | forte | 6.270 → 9.648 | **18% → 202%** | 1,27 | 2,1 s | 9,4 s |
| 10 | quebrada | — → 3.681 | — → 19% | 1,80 | 0,7 s | 4,1 s |
| 15 | quebrada | 6.327 → 13.318 | 14% → 34% | 1,33 | 0,9 s | 2,8 s |
| 20 (overtime) | quebrada | 24.697 → 80.056 | 59% → **1.148%** | 2,48 | 1,8 s | 5,6 s |
| 25 (overtime) | média | 205.201 → 180.238 | 99% → **858%** | 2,50 | — | — |

Leitura:

- **Build forte** voltou a ter perigo real (~200% da vida por minuto). Precisa se mover e curar.
- **Build quebrada** domina até o chefe (19–34%), como deve ser, mas o overtime acaba com ela.
- **Build fraca** é viável e o multiplicador cai para 0,85×–1,0× quando ela fica para trás.
- **TTK de elite** entre 3 e 9 s. Minichefe entre 6 e 70 s (média ~30 s). Chefe entre 98 e 225 s, um
  pouco acima da meta para builds fracas e dentro dela para as fortes.

### TTK

O TTK é medido do primeiro acerto até a morte. Para inimigos comuns, ele é inflado por auras e poças
que "raspam" muitos inimigos de uma vez; com armas de alvo único, fica em 0,3–1 s.
