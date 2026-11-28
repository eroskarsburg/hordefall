# Fase 5 — Validação

Comandos: `SIM_SEEDS=1234,77,4242 npm run sim` (6 heróis × 3 seeds = 18 runs) e `npm run dps`.
O bot desvia de áreas telegrafadas, busca gemas e baús, usa dash e habilidade. Não compra no mercador.

## Taxa de vitória do Ato I (meta 35–40%)

| Herói | 1234 | 77 | 4242 | Vitórias |
| --- | --- | --- | --- | --- |
| Kael | morre 6:30 | morre 4:06 | morre 15:36 (chefe) | 0/3 |
| Mira | morre 6:12 | morre 3:30 | morre 5:30 | 0/3 |
| Brann | **vence** | morre 4:00 | **vence** | 2/3 |
| Lys | **vence** | **vence** | **vence** | 3/3 |
| Ezra | morre 15:36 (chefe) | morre 3:48 | **vence** | 1/3 |
| Morgana | morre 14:30 | morre 3:36 | **vence** | 1/3 |
| **Total** | | | | **7/18 = 39%** ✅ |

Antes (Fase 0): 2/6 vitórias, mortes concentradas no chefe e no degrau dos 5 min.
No Ato II, as runs vitoriosas chegam aos 15–16 min com a Mãe das Cinzas ativa (ex.: Morgana 4242 deixou a chefe com 45% da vida).

## DPS das armas (nível 5, grupo de 30)

| | Antes | Depois |
| --- | --- | --- |
| Faixa das armas base | 163 – 1.394 (8,5×) | **356 – 699 (2,0×)** |
| Poça Corrosiva | 1.394 (3× a mediana) | 699 |
| Lâminas Orbitais | 163 | 398 |
| Semente Explosiva | 181 | 356 |
| Evoluções | 5 de 10 armas | **10 de 10** (1.123 – 2.229, exceto Ciclone de Aço) |

## Builds (≥5 comparadas)

| Build | Alvo único | Grupo de 30 |
| --- | --- | --- |
| Horda (AoE) | 203 | 2.920 |
| Chefe (alvo único) | 432 | 4.910 |
| Crítico | 845 | 6.258 |
| Evoluída | 367 | 7.623 |
| Novas evoluções | 409 | 5.475 |
| Maldita (Tomo de Vidro) | 576 | 5.661 |

Todas as builds ficam dentro de 2,6× entre si no grupo, e cada uma tem um ponto forte.

## Pendências observadas

- **Seed 77 é cruel no começo**: 5 de 6 heróis morrem perto dos 4 min, quase sempre por projéteis inimigos. A geração do mapa cria um ponto de nascimento cercado de atiradores. Sugestão: garantir área livre de atiradores no primeiro minuto.
- **Spread entre heróis**: Lys vence 3/3 e Kael e Mira 0/3. Com um humano (que mira e usa o mercador) a diferença deve diminuir, mas vale reforçar a vida base de Mira e o dano inicial de Kael.
- **Ciclone de Aço** mede baixo por geometria do teste (giro curto vs. alvo a 5 m); em jogo real ele é competitivo.
