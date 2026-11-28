# Fase 1 — Infraestrutura de balanceamento

## Onde mora cada número

Todo número de balanceamento fica em **`src/content/balance.ts`**. O código de jogo só lê dali.
Conteúdo (armas, itens, inimigos, ondas, atos) fica em `src/content/*.ts`, como dados.

| Bloco | O que controla |
| --- | --- |
| `POWER_LINE` / `expectedDps(m)` | DPS esperado de um jogador médio no minuto *m*: `P(m) = 9·(1+m)^2.15` |
| `PRESSURE_CURVE` | Fração da linha de poder que a horda "absorve" por minuto (curva de dificuldade) |
| `ENEMY_HP` / `ENEMY_DMG` | Vida derivada da linha de poder; dano cresce 9%/min |
| `ACT_POWER_OFFSET_SEC` | O Ato II continua a curva a partir de 15 min (não reinicia) |
| `DIRECTOR` | Diretor por **saturação** de inimigos (a partir do 7º min, retenção de 5 s) |
| `STILLNESS` | Mãos da Cova: punição para quem fica parado (raio 4 m, janela 5 s, 7% da vida) |
| `MOMENTUM` | Embalo: velocidade vira até +20% de dano |
| `ITEM_MAX_BY_RARITY`, `ITEMS_PER_FILLER_LEVELUP` | Limites de cópias de item (evita DPS de milhões) |
| `XP_CURVE` | `xp(n) = 8 + 3n + 0,35·n^2,3` |
| `CHEST`, `MERCHANT`, `SITES`, `DROPS` | Economia |
| `NIGHTMARE`, `ESSENCE`, `ENDLESS` | Dificuldade extra, meta-progressão, modo infinito |

## Fórmula central: vida dos inimigos

```
vidaInimigo(t) = P(mp) · pressão(mp) / (spawnsPorSegundo(t) · vidaMédiaDoSegmento)
mp = (t + offsetDoAto) / 60
```

A horda é dimensionada para **absorver uma fração conhecida do DPS esperado**. Se o jogador
fica acima da linha de poder, ele limpa a tela e o diretor aumenta a taxa (até um teto). Se
fica abaixo, a horda acumula e a pressão real sobe. Os chefes usam `BOSS_SCALE_SHARE` da mesma
curva.

## Ferramentas

| Comando | O que faz |
| --- | --- |
| `npm test` | 61 testes (mundo, determinismo, chefe, Mãos da Cova, itens, mercador, atos) |
| `npm run sim` | Bot joga uma run com cada herói (`SIM_SEEDS=1234,77,4242`), log em `balance.log` |
| `npm run dps` | DPS de cada arma isolada em grupo e em alvo único |
| `?dev` + **F4** | Painel ao vivo: DPS, diretor, Embalo, tempo parado, dano por arma, botões de teste |
| `?time=380`, `?act2`, `?god`, `?nightmare=3`, `?seed=42`, `?play=kael` | Atalhos de teste |

## Por que "parado mata tudo" acabou

1. **Diretor por saturação**: o antigo sinal por DPS gerava bola de neve; agora a taxa sobe
   quando a tela fica vazia, então builds fortes enfrentam mais inimigos.
2. **Mãos da Cova**: ficar num raio de 4 m por 5 s invoca mãos telegrafadas que tiram 7% da vida.
3. **Embalo**: até +20% de dano em movimento, e itens como Embalo Infernal recompensam correr.
4. **Limite de itens** + **amortecimento de XP pelo diretor**: cortam o crescimento exponencial.
