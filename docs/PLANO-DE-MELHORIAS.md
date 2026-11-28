# Hordefall — Plano de melhorias e balanceamento

Diagnóstico feito rodando o jogo no navegador, lendo o código e rodando a simulação de balanceamento (`npm run sim`: um bot joga 20 min com cada herói).

## 1. Diagnóstico da versão original

### O que funcionava bem
- Arquitetura limpa (simulação pura em `game/`, render separado, stores SoA, hash espacial). Roda centenas de inimigos sem esforço.
- Sistema de upgrades com raridade, evoluções, santuários e meta-progressão já sólidos.
- Testes e simulação headless: é possível medir o balanceamento sem abrir o navegador.

### Problemas encontrados (com números da simulação original)

| Problema | Evidência | Impacto |
| --- | --- | --- |
| **Jogo fácil demais até o chefe** | Kael ficou com **vida cheia de 0 a 15 min**; inimigos vivos entre 20 e 140 com teto de 340–520 | Sem tensão. O jogador nunca é ameaçado antes do minuto 15 |
| **Nível sobe rápido demais** | Nível 67–74 aos 15 min; as 6 armas no máximo por volta do nível 40 | A segunda metade da run oferece só "ouro/cura" no level-up |
| **Projéteis eram a única ameaça** | 70–90% do dano sofrido vinha de "projétil inimigo" | Inimigos corpo a corpo eram decorativos |
| **Ouro sem uso** | 3.000–5.000 de ouro acumulado e só 2–4 baús abertos | Recurso morto, e ainda virava essência demais |
| **Essência inflada** | `gold × 0,5` → uma vitória dava >1.500 de essência | Toda a loja e os heróis desbloqueados em 2–3 runs |
| **Pico súbito no chefe** | Mira morreu para o chefe com 43k de vida sem ter levado dano antes | Curva de dificuldade sem rampa |
| **Pouca variedade** | 9 inimigos, 3 obstáculos, 1 tipo de baú, 4 eventos | Runs muito parecidas entre si |
| **Tema** | Céu azul, grama verde, gosmas com olhinhos | Visual de jogo infantil, sem identidade |

## 2. O que foi implementado nesta rodada

### Tema de terror
- **Noite sem lua**: céu negro com estrelas e lua, névoa arroxeada, luz da lua fria e **lanterna do herói** (luz quente que tremula). Vinheta escura nas bordas e **batimento vermelho** quando a vida está abaixo de 30%.
- **Lua de Sangue** (evento): céu, névoa e luz ficam vermelhos; inimigos +20% de velocidade, +40% de spawn e +50% de XP.
- **Névoa densa** (evento): a visibilidade cai para ~45 m.
- Interface gótica: fontes *Nosifer* (logo pingando sangue), *Cinzel* e *Crimson Pro*; paleta osso/sangue/ouro velho; textos reescritos ("Entrar na Noite", "Você tombou na escuridão…").
- Sons novos sintetizados: rosnado, sino fúnebre, teleporte, altar, queda de vilão.

### Monstros: 25 criaturas em 8 categorias
Modelos 3D novos, com **partes luminosas** (olhos, runas, brasas) que brilham no escuro e pulsam.

| Categoria | Criaturas |
| --- | --- |
| Mortos-Vivos | Carniçal, Esqueleto Errante, Abominação, Arqueiro Ossudo, Cadáver Inchado |
| Espectros | Alma Penada (voa), **Sombra Rastejante** (teleporta ao seu lado) |
| Bestas | Rato da Peste, Morcego Vampiro, **Lobisomem** (para, rosna e investe) |
| Aberrações | Olho Profano, Massa Rastejante → Larvas, Aranha Tecelã |
| Ocultistas | Cultista Encapuzado (invoca carniçais), **Mímico** |
| Demônios | Diabrete (atira brasas), **Cão Infernal** (investida) |
| Vilões | O Coveiro Rubro, O Carniceiro, A Noiva Pálida, A Bruxa do Pântano, O Ceifador |
| Chefe | O Devorador do Eclipse |

- **Retratos em SVG** de cada criatura no novo **Bestiário** (menu), com categoria, lore, stats e abates acumulados. Criaturas nunca derrotadas aparecem como silhueta "???".
- IA nova: `charger` (telegrafa e investe), `blinker` (teleporta).

### Vilões
- Cada vilão tem **kit próprio de ataques** (`game/bosses.ts`): pancada, nova radial, investida, invocação, teleporte, espiral tripla e chuva de pancadas.
  - **Carniceiro**: investidas em sequência + pancadas.
  - **Noiva Pálida**: teleporta atrás de você, grita (nova), invoca almas, espiral.
  - **Bruxa do Pântano**: chuva de círculos venenosos, invoca ratos e aranhas.
  - **Ceifador**: chega aos 20:00 no modo infinito; foice gigante, teleporte, espiral.
- Aparecem por **evento** (5:00 Carniceiro, 8:30 Noiva, 11:30 Bruxa) e nos **covis** do mapa.
- Derrotar um vilão dá um **Relicário Dourado** (2 recompensas com sorte alta).

### Mapa ~3x maior (lado 400 → 690)
- **4 biomas**: Cemitério (lápides, criptas, anjos chorando, abóboras acesas, velas), Floresta Morta, Pântano (terreno afundado, água parada, cogumelos luminosos) e Ruínas (pilares quebrados, estátuas).
- **7 tipos de obstáculo** (antes 3), ~900 no mapa; ossos e crânios espalhados como decoração.
- **3 covis de vilão** com arco de ossos e pilar de luz visível de longe; o vilão acorda quando você chega perto. Aparecem no minimapa (☠) mesmo fora do alcance.
- **Fogueiras** (10): ficar perto cura até 60% da vida, e então apagam.
- **Altares de Sangue** (8): sacrifique 25% da vida máxima por uma bênção permanente de raridade alta.
- Santuários: 8 → 20.

### Baús diferentes (48 no mapa)
| Baú | Custo | Recompensa |
| --- | --- | --- |
| Caixote Podre | 55% do preço | Sorte baixa |
| Baú de Ferro | preço normal | Sorte média |
| **Relicário Dourado** | 240% do preço | **2 recompensas**, sorte muito alta (ou evolução + 1 recompensa) |
| **Baú de Sangue** | 20% da vida máxima | Sorte alta |
| **Mímico** | parece um Baú de Ferro | Acorda e morde; ao morrer, deixa um Relicário |
| Baú do Elite | grátis | Drop de elites |

### Heróis: 6, cada um com objeto especial e habilidade (tecla **F** / LB)
| Herói | Arma | Objeto especial (passiva única) | Habilidade |
| --- | --- | --- | --- |
| Kael, Sentinela Arcano | Seta Arcana | Grimório Rachado: +10% XP, +1 reroll | Runa do Vazio: explosão que repele |
| Mira, Piromante | Sopro Ígneo | Coração de Brasa: quem morre queimando explode | Pira Funerária: incendeia tudo ao redor |
| Brann, Bastião | Halo Ardente | Escudo do Mártir: devolve onda de choque ao ser ferido | Muralha de Ferro: 3 s invulnerável + repulsão |
| Lys, Caçadora Noturna | Disco Ricochete | Adaga de Prata: o dash corta inimigos | Passo Sombrio: teleporte com explosão |
| **Ezra, Exorcista** (novo) | Faísca em Cadeia | Rosário Bento: +30% de dano em elites/vilões/chefes | Consagração: cura 30% + círculo sagrado |
| **Morgana, Necromante** (nova) | Poça Corrosiva | Crânio Sussurrante: +15% XP das gemas | Colheita de Almas: puxa toda a XP e drena vida |

- Nova tela de heróis: retrato grande, lore, barras de Vida/Dano/Velocidade/Controle, e cartões com ícone para arma, objeto especial, habilidade e passiva.
- HUD com o slot da habilidade (recarga em contagem regressiva, brilho quando pronta).

### Ícones
- Todos os ícones (10 armas, 5 evoluções, 18 tomos, 6 habilidades, 6 relíquias, 12 itens da loja) agora são **SVG desenhados**: medalhão com gradiente na cor do item, moldura na cor da raridade e símbolo com brilho. Usados no level-up, HUD, loja, tela de heróis e resultados.

### Balanceamento aplicado
| Alavanca | Antes | Depois |
| --- | --- | --- |
| Curva de XP | `5 + 3n + n^1,45` | `6 + 3,6n + n^1,6` |
| Vida dos inimigos por tempo | `1 + 0,1m + 0,014m²` | `1 + 0,12m + 0,024m²` |
| Dano dos inimigos por tempo | `1 + 0,07m` | `1 + 0,09m` (vilões e chefes: metade do ganho) |
| Halo Ardente (arma do Brann) | dano 8, área 1,25 | dano 10, área 1,3 |
| Spawn inicial | 1,4/s, teto 60 | 2,1/s, teto 70 (com crescimento mais cedo) |
| Dano de projétil inimigo | 70% do dano base | 60% |
| Drop de ouro | 15% | 12% |
| Custo de baú | `(10 + 8k)(1 + t/1800)` | `(12 + 9k)(1 + t/900)` × tipo |
| Essência por ouro | `gold × 0,5` sem teto | `min(gold, 1500) × 0,2` |

Resultados da simulação depois das mudanças estão na seção 4.

## 3. O que ainda falta (próximos passos, por prioridade)

### Balanceamento (alta prioridade)
1. **Bot de simulação mais humano**: o bot atual não desvia de ataques telegrafados, não busca baús/fogueiras e anda em círculos. Ele subestima o jogador nos vilões e superestima no início. Dar a ele (a) desvio de áreas `AR_TELEGRAPH`, (b) rota até o baú mais próximo quando tem ouro e (c) uso da fogueira com vida baixa.
2. **Metas de curva** para validar automaticamente na simulação (falhar o teste se sair da faixa):
   - minuto 5: vida entre 40% e 90%, nível 18–24;
   - minuto 10: 1–2 vilões derrotados, nível 32–40;
   - chefe: luta de 60–120 s com o dano médio da build.
3. **Pico dos vilões**: o Carniceiro aos 5:00 ainda mata parte dos bots. Considerar o primeiro vilão aparecer com 70% da vida, ou dar um aviso de 5 s (sino + seta na tela) antes de ele entrar.
4. **Armas desequilibradas**: Faísca em Cadeia e Feixe Giratório aparecem em quase toda build vencedora; Lâminas Orbitais e Semente Explosiva quase nunca. Medir DPS por arma isolada no nível 5 (teste já existe em `weapons.test.ts`) e normalizar para ±20%.
5. **Escalonamento por nível**: hoje o termo `0,006 × nível` na vida dos inimigos é pequeno. Se a curva de XP nova ainda deixar o jogador forte demais, subir para 0,01.
6. **Diretor de dificuldade**: hoje só olha a vida. Incluir DPS recente e inimigos vivos para apertar quando o jogador "limpa a tela" com folga.
7. **Modo infinito**: o crescimento `1,18^min` explode rápido; testar `1,12^min` com mais elites para a morte vir por pressão, não por números.

### Conteúdo
8. **Evoluções para as 5 armas que não têm** (Poça, Disco, Sopro, Semente, Chuva), com temas de terror: ex. Poça → *Pântano de Almas*, Sopro → *Inferno Vivo*.
9. **Armas de terror novas**: Corrente Fantasma (puxa inimigos), Enxame de Corvos, Foice Espectral, Lanterna Sagrada (cone de luz que atordoa espectros).
10. **Fraquezas por categoria**: espectros resistem a dano físico e sofrem mais com fogo/sagrado; mortos-vivos vulneráveis a sagrado (o Ezra vira especialista).
11. **Eventos novos**: "Procissão" (fila de cultistas que precisa ser interrompida antes do ritual), "Caçada" (o Lobisomem Alfa persegue você por 60 s e foge se não for morto), "Eclipse total" (apaga a lanterna por 20 s).
12. **Mais variação de mapa**: igreja em ruínas com sino (tocar o sino atrai uma horda e dá um baú), poços amaldiçoados e caminhos de terra ligando os biomas.
13. **Biomas com efeitos**: pântano deixa mais lento; dentro do cemitério surgem mais mortos-vivos; a floresta esconde lobisomens.

### Apresentação
14. **Animação dos modelos**: hoje os inimigos só "respiram" (escala). Uma inclinação no passo e balanço de braços via shader de vértice daria muita vida, sem custo de draw calls.
15. **Partículas de névoa rasteira** e vaga-lumes/almas flutuando nos biomas.
16. **Trilha sonora ambiente** sintetizada (drone grave + sinos distantes), que muda na lua de sangue e nos vilões.
17. **Tela de morte** com o retrato do monstro que te matou (os retratos já existem).
18. Pós-processamento opcional (grão de filme + aberração cromática leve) na qualidade Alta.

### Técnico
19. O bundle tem ~760 KB; separar o Three.js num chunk próprio melhora o cache entre versões.
20. Gerar o mapa grande é síncrono (~1 s); mover para um Web Worker ou gerar o terreno em blocos durante a tela de carregamento.

## 4. Simulação depois das mudanças

Bot simples (não desvia de nada), seed 1234, 20 min por herói:

| Herói | Nível aos 5 / 10 / 15 min | Vida aos 5 min | Resultado |
| --- | --- | --- | --- |
| Kael | 19 / 49 / 79 | 99% | Morre na luta com o chefe (16:12) |
| Mira | 19 / 41 / 62 | 86% | Morre na luta com o chefe (15:48) |
| Brann | 18 / 44 / 76 | 82% | **Vence** (16:24) |
| Lys | 15 / — / — | 23% | Morre para o Carniceiro (5:12) |
| Ezra | 18 / 42 / 63 | 100% | Morre para o Devorador (16:24) |
| Morgana | 20 / 45 / 77 | 63% | **Vence** (18:12) |

Comparação com a versão original: antes, todos os bots chegavam ao minuto 15 **com a vida cheia** e no nível 67–74. Agora há dano real desde o minuto 3, os vilões causam picos de perigo e o chefe é a prova final. 5 de 6 heróis chegam a ele.

**Pendências de balanceamento identificadas:**
- **Lys** chega ao minuto 5 com 23% de vida: o Disco Ricochete tem DPS inicial baixo e o bot não aproveita o dash curto dela. Sugestão: dano base do disco 16 → 19, ou o primeiro Passo Sombrio disponível desde o início.
- O nível aos 15 min (62–79) ainda é alto; a próxima alavanca é a curva de XP (`n^1,6` → `n^1,65`) depois que o bot desviar de ataques.
- "Projétil inimigo" segue sendo a maior fonte de dano no fim; ver item 4 da seção 3.

Rode `npm run sim` para gerar o `balance.log` atualizado.
