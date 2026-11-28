# Fase 0 — Relatório do Estado Atual

Stack: **TypeScript + Vite + Three.js** (navegador). Simulação pura em `src/game/` (roda headless em Node), conteúdo em `src/content/`, render em `src/render/`, UI em DOM.

Fontes deste relatório:
- leitura de todo o código de jogo;
- `npm run sim` (bot joga 20 min com cada um dos 6 heróis, seed 1234);
- uma **sonda de DPS** temporária (cada arma isolada, Kael sem tomos, alvos imóveis de vida infinita por 20 s);
- cálculo da **vida de inimigos que entra por segundo**, a partir das tabelas de onda.

Nada foi alterado no jogo nesta fase.

---

## 1. Todos os números de balanceamento e onde estão

### 1.1 Já em arquivos de dados (`src/content/`)

| Arquivo | O que define |
| --- | --- |
| `weapons.ts` | 10 armas + 5 evoluções: `base` (dano, recarga, quantidade, área, duração, velocidade, perfuração, empurrão, crítico, queimadura, lentidão) e `perLevel` |
| `passives.ts` | 18 tomos, ganho por nível, nível máximo 5 |
| `enemies.ts` | 25 inimigos: vida, velocidade, dano, raio, XP, escala, resistência a empurrão |
| `waves.ts` | 9 segmentos de onda (taxa/s, teto de vivos, mistura), 23 eventos com horário, **curva de XP** e **escalonamento dos inimigos** |
| `characters.ts` | 6 heróis: modificadores iniciais, ganho por nível, recarga do dash, habilidade (recarga) |
| `meta.ts` | loja permanente (12 itens), custo `base × (nível+1)^1,4`, rerolls/banir/pular iniciais, **fórmula de essência** |
| `achievements.ts` | 16 conquistas e recompensa em essência |
| `core/stats.ts` | atributos base do jogador (vida 100, velocidade 9, crítico 5%, dano crítico ×1,5, coleta 4…) |

**Fórmulas atuais (em `waves.ts`):**
- XP para o próximo nível: `⌊6 + 3,6·n + n^1,6⌋`
- Vida dos inimigos: `1 + 0,12·m + 0,024·m² + 0,006·(nível−1)` (m = minutos)
- Dano dos inimigos: `1 + 0,09·m`
- Modo infinito (após 15:00): vida `×1,18^min`, dano `×1,1^min`
- Chefes/vilões ganham só **metade** do escalonamento (em `combat.ts`)

### 1.2 Números *hardcoded* espalhados pelo código (deveriam ir para dados)

| Onde | Valores |
| --- | --- |
| `game/combat.ts` | elite: vida ×10, dano ×1,5, velocidade ×1,08, raio ×1,5, escala ×1,6, XP ×12; variação de dano ±8%; empurrão ×2,2; queimadura 3 s; lentidão 0,6 s; roubo de vida = **1 de vida fixo** por proc; drops: ouro 12% (1–4), coração 1,2% (cura 20%), ímã 0,25%; elite solta 6 pilhas de ouro; XP ≥100 dividida em 10 gemas; armadura `50/(50+a)`; i-frames 0,12 s ao levar dano; Coração de Brasa (raio 3,2, dano 10×); Escudo do Mártir (raio 5, recarga 1 s) |
| `game/weapons.ts` | **toda a geometria das armas**: alcance de mira 34/26/24/22, raio do projétil `0,35√área`, órbita `3,2×área`, aura `3,6×área`, salto do raio `8√área`, poça `2,6×área` e tique 0,4 s, cone `8×área` com meia-abertura 0,55, mina `3,8×área`/armação 0,5 s/gatilho 1,6, chuva `2,6×área`, laser `12×área` e largura `0,55√área`, recargas de acerto 0,45/0,35/0,22 s |
| `game/weaponStats.ts` | recarga mínima = 25% da base; lentidão máxima 0,8 |
| `game/enemies.ts` | atirador mantém 11–18 m, tiro a cada 3,4 s (elite 1,6 s ×5 tiros), velocidade 10, dano ×0,6; kamikaze ativa a 3,4 m, pavio 0,85 s, raio 3,6/6; invocador a cada 6 s (elite 3 s), 3/6 crias; investida: preparo 0,65 s, velocidade ×3,4 por 0,5 s, recarga 3,2–4,8 s; teleporte a cada 4–6 s a 4,5 m; voo a 2,4 m; recarga de contato 1 s; reposiciona inimigos a >85 m |
| `game/bosses.ts` | recarga por chefe (2,2–3 s), raio da pancada 4,5/6, nova `14+8·fase` tiros, espiral, chuva de pancadas, invocação `6+4·fase`, velocidade de investida 20–32, fases em 66%/33% (+12% velocidade, +40% ritmo), alcance 60 m |
| `game/spawner.ts` | anel de spawn 34–44 m; **diretor** (vida <30% → ×0,6; >80% e poucos vivos → ×1,4; ajuste 25%/s); chefe vivo → spawn ×0,55; maldição +15% taxa/+10% teto; lua de sangue ×1,4; modo infinito: a cada 40 s 2 elites + anel de 30, 35% de lua de sangue, taxa `×(1+(t−900)/120)`; brasas: a cada 0,45 s, dano `14·(1+t/600)`, raio 3,6 |
| `game/world.ts` | custo do baú `(12+9k)·(1+t/900)` × tipo (caixote 0,55; relicário 2,4); baú de sangue 20% da vida; bônus de sorte por baú (0,3/0,8/2,5/1,6); altar 25% da vida; fogueira cura 12%/s até 60%; covil desperta a 24 m; tempos dos santuários (4/3/2 s); ganância `(30+t/8)·ouro`; maldição +20% XP; pular = +10 de ouro |
| `game/upgrades.ts` | raridades ×1/1,35/1,75/2,3 com pesos 62/25/10/3; sorte `peso×(1+1,5·sorte)^tier`; pesos de sorteio (melhorar arma 1,3, nova arma 0,8, melhorar tomo 1, novo tomo 0,55); limite 6 armas + 6 tomos; recompensas de enchimento (+25 de ouro, cura 40%); bênçãos de santuário |
| `game/player.ts` | gravidade 32, pulo 11,5, resposta no chão 12, controle aéreo 18, dash `max(2,8·vel, vel atual)` por 0,18 s com 0,28 s de invulnerabilidade, teto de velocidade ×3, bônus do bhop, deslize (gradiente ×30, arrasto 0,5) |
| `game/abilities.ts` | dano, raio e duração de todas as habilidades ativas |
| `game/entities.ts` | ímã acelera 55/s até 70; fusão de gemas com >450 coletáveis a >45 m |

---

## 2. Medições

### 2.1 DPS de cada arma (isolada, sem tomos, Kael)

| Arma | Nv1, 1 alvo | Nv5, 1 alvo | Nv5, grupo de 30 |
| --- | ---: | ---: | ---: |
| Seta Arcana | 18 | **174** | 404 |
| Lâminas Orbitais | 1* | 6* | **163** |
| Halo Ardente | 8 | 52 | 797 |
| Faísca em Cadeia | 10 | 29 | 454 |
| **Poça Corrosiva** | 13 | 142 | **1394** |
| Disco Ricochete | 23 | **30** | 451 |
| Sopro Ígneo | 18 | 46 | 416 |
| Semente Explosiva | 0* | 3* | **181** |
| Chuva de Estilhaços | 22 | 114 | 585 |
| Feixe Giratório | 2 | 18 | 578 |

\* Armas de contato próximo não alcançam um alvo parado a 5 m; o número de grupo é o comparável.
As evoluções foram medidas sem o bônus de nível herdado da arma base, então ainda não são comparáveis (anotado para a Fase 1).

### 2.2 Vida de inimigos que entra por segundo × DPS do jogador

| Minuto | Spawn/s | Vida média base | Escala | **Vida que entra/s** | DPS médio do bot (sim) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 2,6 | 9,7 | ×1,23 | 31 | ~50 |
| 3 | 4,4 | 10,6 | ×1,71 | 80 | ~90 |
| 4 | 4,4 | 10,6 | ×2,03 | 94 | ~120 |
| **5** | 5,4 | 22,4 | ×2,39 | **289** (×3 em 1 min) | ~150 |
| 7 | 6,6 | 24,0 | ×3,25 | 516 | ~300 |
| 9 | 6,6 | 24,0 | ×4,31 | 683 | ~500 |
| **10** | 8,0 | 32,8 | ×4,91 | **1.286** (×2 em 1 min) | ~650 |
| 12 | 9,5 | 28,7 | ×6,25 | 1.706 | ~900 |
| 15 | 11,5 | 31,7 | ×8,63 | 3.144 | ~1.700 |

Observação: o "DPS médio" da simulação é a média **desde o início da run**, então subestima o DPS do momento (que é ~2× maior no meio da partida). Por isso, hoje não dá para traçar a "linha de poder" com precisão. Isso é tarefa da Fase 1.

### 2.3 Simulação (6 heróis)

| Herói | Nível 5/10/15 min | Resultado |
| --- | --- | --- |
| Kael | 19 / 49 / 79 | morre no chefe (16:12) |
| Mira | 19 / 41 / 62 | morre no chefe (15:48) |
| Brann | 18 / 44 / 76 | vence |
| Lys | 15 / — / — | morre aos 5:12 (Carniceiro) |
| Ezra | 18 / 42 / 63 | morre no chefe |
| Morgana | 20 / 45 / 77 | vence |

---

## 3. Problemas encontrados

### Armas e upgrades
1. **Poça Corrosiva é dominante em grupo**: 1.394 DPS, cerca de 3× a mediana (~450). As poças acumulam, prendem com lentidão e não têm limite de quantidade ativa.
2. **Lâminas Orbitais (163) e Semente Explosiva (181) são as piores armas**, menos da metade da mediana. Ninguém otimizando as escolheria.
3. **Disco Ricochete quase não escala em alvo único** (23 → 30 do nível 1 ao 5): os discos extras abrem em leque e só um acerta. É a arma inicial da Lys, e por isso ela morre cedo.
4. **Faísca em Cadeia e Feixe Giratório** são fracos contra um único alvo (29 e 18) e dependem de multidão. Isso é aceitável, mas sofrem contra chefes.
5. **Seta Arcana escala 10× do nível 1 ao 5** e é a melhor arma contra chefes. Aparece em quase toda build vencedora da simulação.
6. **Só 5 das 10 armas têm evolução**, e a evolução exige abrir um baú. Na simulação, de 0 a 2 evoluções por run.
7. **Tomos lineares e sem escolha difícil**: todos são "+X%". Não existem trocas com custo ("+50% de dano, −20% de vida").
8. **Tomos que pioram builds**: *Impacto* (empurrão) afasta inimigos de armas de curto alcance (aura, órbita, cone), e *Ímpeto* só afeta 2 armas.
9. **Roubo de vida não escala**: cura 1 de vida fixa por acerto. É útil no início e inútil no fim.
10. **Ganância e Sorte** são opacas e fracas na partida: o ouro tem pouco uso e a sorte não mostra o efeito.
11. **Não existe sistema de itens.** No Megabonk é o centro das sinergias ("ao acertar", "ao matar", "ao pular", "ao crítico", lendários que mudam regras). É a maior lacuna para o objetivo de "sinergias absurdas".
12. **Raridades**: são 4 (Comum, Raro, Épico, Lendário); falta *Incomum*.

### Curva de progressão
13. **Nível sobe rápido demais no fim**: 62–79 aos 15 min. Com 6 armas e 6 tomos no máximo (60 escolhas) o jogador fica cheio por volta do nível 55, e o restante do level-up oferece só "+25 de ouro" ou "cura". O fim da run fica sem decisões.
14. **A pressão sobe em degraus, não em rampa**: a vida que entra por segundo **triplica entre os minutos 4 e 5** e **dobra entre 9 e 10**, porque a mistura de inimigos muda de uma vez. Isso gera os picos injustos (ex.: Lys).
15. **Primeiros 3 minutos**: são acessíveis (dano sofrido baixo), mas monótonos. Os inimigos morrem num tiro e não há decisões até o primeiro baú.
16. **Chefe final**: tem 55 mil de vida aos 15 min. Para o bot, é onde 3 de 6 runs acabam. A luta dura mais de 60 s com o DPS da simulação, e o desenho não depende de esquiva (o bot não desvia).
17. **Modo infinito morre por números**: a vida ×1,18^min chega a **×29,7 aos 20 min**. A morte vem da conta, não de pressão interessante.

### Ameaças
18. **"Projétil inimigo" é a maior causa de dano** no meio e no fim da partida (40–70%). Os inimigos corpo a corpo raramente ameaçam, exceto a Abominação.
19. **Vilões aos 5 min** finalizam heróis que já chegam feridos. Não há aviso antes da entrada, só a mensagem na tela.
20. **Diretor de dificuldade** olha só a vida. Ignora o DPS do momento e quantos inimigos estão vivos.

### Economia
21. **O ouro sobra**: 1.800–3.800 aos 15 min. Os baús ficam mais caros com o tempo, mas não há outro destino para o ouro: falta mercador, reroll pago, aposta ou investimento.
22. **Pular dá +10 de ouro**, um valor irrelevante depois do minuto 3.
23. **Baús não comunicam valor**: o jogador não sabe se o relicário compensa 2,4× o preço.

### Movimento (referência Megabonk)
24. **Pulo, deslize e bhop existem, mas não recompensam**: velocidade não dá dano, defesa nem bônus. Mover-se bem serve só para fugir.
25. **Sem pulo duplo, sem impulso em rampa**, e o mapa grande (690 m) torna o deslize em descida pouco usado.

### Meta-progressão
26. A loja tem 12 melhorias pequenas (+3 a +6% por nível). Não há árvore de talentos, desafios diários, níveis de dificuldade (ascensão) nem modos alternativos.

### Ferramentas
27. **O bot de simulação não é confiável** para metas finas: não desvia de áreas telegrafadas, não abre baús, não usa fogueiras e anda em círculo. Ele subestima o jogador nos vilões e superestima no início.
28. **Não há modo debug em jogo**: falta spawnar inimigos, dar itens, pular o tempo e ver o DPS ao vivo. Só existem parâmetros de URL (`?time`, `?god`, `?stress`) e o overlay F3 de performance.

---

## 4. O que precisa de definição sua antes da Fase 1

A missão deixou dois valores em aberto. Minha sugestão:

- **Duração típica da partida:** 15 min até o chefe final (+1–2 min de luta), como hoje.
- **Taxa de vitória de um jogador médio:** cerca de **35–40%** na dificuldade base, com níveis de ascensão para quem quiser mais.
