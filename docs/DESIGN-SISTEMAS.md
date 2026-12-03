# Hordefall — Design dos sistemas (rodada, tarefas, itens, altares)

Documento para refazer o jogo como **companheiro de desktop**: 6 fases, rodadas curtas, movimento automático regulado por 3 sliders, uma habilidade de congelamento e prestígio. Os personagens e inimigos continuam os do jogo (nada novo, só reorganizado). O Megabonk e o gênero (Vampire Survivors, Brotato, Halls of Torment) servem só como referência estrutural.

**Premissas que eu defini.** Você disse que congelamento e prestígio ainda não estavam definidos; o resto é decisão minha, ajustável:
- **Uma rodada = uma fase**, com cronômetro de 8 min (o que você pediu antes).
- **O movimento automático é o padrão.** Segurar WASD assume o controle; soltar devolve o piloto automático. Assim o trabalho de movimento (pulo, deslize) continua útil para quem quiser jogar ativo.
- **O congelamento é a única habilidade ativa, igual para todos os heróis.** As habilidades atuais (tecla F) viram uma variação do congelamento por herói (seção 3.3).
- **O prestígio substitui os níveis de Pesadelo**, que hoje são 5 degraus de dificuldade com recompensa.

---

## 0. Fundamentos que os quatro sistemas usam

### 0.1 Movimento automático (3 sliders)

| Slider | Faixa | Padrão | O que faz | Custo da escolha |
|---|---|---|---|---|
| **Aproximação** (distância de ataque preferida) | 3–18 m | 8 m | O herói orbita o alvo a essa distância | Perto: armas de curto alcance acertam tudo (+DPS), mas ele toma contato. Longe: seguro, mas auras, cones e órbitas erram |
| **Raio de segurança** (distância mínima de qualquer inimigo) | 1,5–10 m | 4,5 m | Inimigo dentro do raio → foge antes de atacar | Raio grande: quase não apanha, mas passa a rodada fugindo e coleta menos XP. A Mão da Cova pune quem para |
| **Prioridade de alvo** | 0–100 | 40 | 0 = fracos e coleta (XP, ouro); 100 = elites, minichefes e chefe | 0: sobe de nível rápido, mas o chefe chega forte. 100: mata elites cedo (baús grátis), mas perde XP |

O controlador reaproveita o bot de simulação (`tests/simBot.ts`), que já desvia de telegrafias e busca gemas e baús. Ele passa a ser o **mesmo código** no jogo e no `npm run sim`. Isso também resolve o problema atual do bot, que não mirava no chefe: a prioridade de alvo faz isso.

### 0.2 Congelamento ("Inverno Súbito")

| Parâmetro | Valor | Justificativa |
|---|---|---|
| Ativação | tecla **Espaço** ou clique; modo "auto" opcional (dispara quando ≥ 12 inimigos estão a 8 m) | Única decisão ativa do modo companheiro; o "auto" serve para quem deixa o jogo rodando de lado |
| Raio | 9 m | Cobre a roda de inimigos em volta do herói |
| Duração | 2,5 s (comuns) · 1,25 s (elites) · chefes não congelam: 60% de lentidão por 2,5 s | Chefe congelado = luta trivial |
| Recarga | 20 s (mínimo 8 s com itens) | ~24 usos por rodada de 8 min |
| **Resfriado** (status leve) | cada acúmulo = −12% de velocidade (máx. 5); com 5 acúmulos, congela 1,5 s | Itens de "frio" contribuem sem precisar do ativo |
| **Estilhaçar** | inimigo congelado que morre explode: 25% da vida máxima dele em 3 m | O momento "pico" do congelamento: congelar e depois limpar |
| **Imunidade** | 3 s sem congelar de novo após descongelar | Impede congelamento eterno (risco 2 da seção 5) |

### 0.3 Moedas

| Moeda | Escopo | Onde ganha | Onde gasta |
|---|---|---|---|
| **Ouro** | rodada | inimigos, altar da Cobiça | baús, mercador |
| **Essência** (já existe) | permanente | fim da rodada (fórmula atual), **tarefas** | loja permanente, desbloqueio de heróis e itens |
| **Selos de Prestígio** | permanente | cada novo nível de prestígio | passivas de prestígio (seção 1.4) |

---

## 1. Ritmo e duração da rodada

### 1.1 Duração: 8 minutos (+ Noite Sem Fim)

Oito minutos cabem numa pausa de trabalho e são curtos o bastante para "mais uma". No Megabonk as fases têm 10, 9 e 8 min; no gênero, 15–30 min. Para um companheiro de desktop, rodadas mais curtas e sempre do mesmo tamanho ficam previsíveis.

### 1.2 Curva minuto a minuto (fase N)

Cada fase tem 3 inimigos: **A** (horda comum), **B** (rápido ou à distância) e **C** (pesado). Mais o **chefe**.

| Tempo (decorrido) | Restante | Evento | Spawn/s* | Vivos máx. | Elite (chance por spawn) |
|---|---|---|---|---|---|
| 0:00 | 8:00 | Só **A** | 2,0 | 60 | 0% |
| 0:45 | 7:15 | Entra **B** (A 70% / B 30%) | 2,6 | 90 | 0% |
| 1:30 | 6:30 | Primeiras elites | 3,0 | 110 | 0,6% |
| 2:24 | 5:36 | **Campeão**: elite de C com 2 afixos (TTK ~15 s), solta relicário | 3,0 | 110 | 0,6% |
| 3:00 | 5:00 | Entra **C** (A 50 / B 30 / C 20) | 3,6 | 140 | 0,9% |
| 3:12 | 4:48 | **Enxame** de A, 40 de uma vez, taxa ×1,8 por 15 s | — | — | — |
| 4:30 | 3:30 | Pico de densidade | 4,4 | 180 | 1,2% |
| 5:36 | 2:24 | **Enxame** de B (rápidos) | — | — | — |
| 6:00 | 2:00 | **Chefe**: o portal o invoca sozinho se o jogador ainda não tiver ido; spawn ×0,55 enquanto vive | 2,4 | 120 | 0% |
| 6:24 | 1:36 | 2º campeão, se o chefe já morreu | — | — | — |
| 8:00 | 0:00 | **Noite Sem Fim** (ver 1.3) | +25%/min | +60/min | sobe 1%/min |

\* Taxas na fase 1 sem prestígio. A vida dos inimigos segue a linha de poder (`balance.ts`), então a taxa controla a sensação de horda e a vida controla a dificuldade.

**O chefe derrotado** abre o portal. A rodada termina como vitória ao atravessar o portal ou automaticamente após 10 s. Recompensas: toda a XP do chão é puxada (ímã), 2 baús dourados e +50% de essência.

### 1.3 Tempo acabou sem matar o chefe

- O chefe fica **enfurecido**: +50% de dano e +30% de velocidade, e passa a perseguir o herói.
- Começa a **Noite Sem Fim**:
  - taxa de spawn +25% por minuto;
  - assombrações (Sombra Rastejante) a +1 min, +3 min (elites) e +5 min (todas elites);
  - essência ×(1 + 0,5 por minuto), com teto de ×4.
- **Matar o chefe na Noite** ainda conta como vitória, mas sem o bônus de +50%.
- **Morrer na Noite** encerra a rodada **sem derrota de progressão**: a fase não conta como vencida, mas a essência ganha fica.

Assim o tempo esgotado não é um "game over" seco: vira uma escolha entre arriscar mais tempo por mais essência ou fechar a rodada.

### 1.4 Seis fases e prestígio

| # | Fase | Inimigo A | Inimigo B | Inimigo C | Chefe | Mapa |
|---|---|---|---|---|---|---|
| 1 | O Cemitério Sem Lua | Carniçal | Morcego Vampiro | Esqueleto Errante | O Coveiro Rubro | cemitério |
| 2 | O Pântano da Peste | Rato da Peste | Aranha Tecelã | Cadáver Inchado | A Bruxa do Pântano | pântano |
| 3 | A Catedral Afogada | Alma Penada | Arqueiro Ossudo | Abominação | A Noiva Pálida | ruínas |
| 4 | A Floresta dos Uivos | Massa Rastejante | Cão Infernal | Lobisomem | O Devorador do Eclipse | floresta |
| 5 | O Abismo de Cinzas | Casca Calcinada | Sabujo de Magma | Golem de Ossos | A Mãe das Cinzas | abismo (lava) |
| 6 | O Trono do Ceifador | Sombra Rastejante | Alma em Brasa | Demônio Cornífero | O Ceifador Coroado (com altares) | abismo |

- **Desbloqueio:** vencer a fase N libera a N+1. A escala entre fases continua pela linha de poder: a fase N começa no "minuto" 8·(N−1).
- **Prestígio** (substitui o Pesadelo): depois de vencer a fase 6, o botão **Ascender** devolve as fases ao estado bloqueado (volta à fase 1) e sobe 1 nível de prestígio (máx. 10).

| Por nível de prestígio | Valor | Por quê |
|---|---|---|
| Vida dos inimigos | ×1,18 (composto) | No P10 ≈ ×5,2: exige build, não só nível |
| Dano dos inimigos | ×1,10 (composto) | No P10 ≈ ×2,6: o raio de segurança volta a importar |
| Taxa de spawn | +6% (linear) | Mais horda, sem estourar a performance |
| Essência | +25% (linear) | No P10 = ×3,5: compensa refazer as fases |
| Selo de Prestígio | +1 | Moeda das passivas de prestígio |

**Mantém** heróis, loja permanente, itens desbloqueados e tarefas. **Reinicia** só o progresso das fases.

**Passivas de prestígio** (1 selo cada, até 3 níveis):
- Inverno Precoce: −1,5 s de recarga do congelamento;
- Sorte Ancestral: +8% de sorte;
- Começo Abastado: +40 de ouro inicial;
- Fôlego: +1 reroll;
- Olho Treinado: elites +15% de XP;
- Piloto Fino: os sliders ganham +2 m de faixa.

---

## 2. Tarefas e desbloqueios

Substituem as 19 conquistas atuais (as que fizerem sentido migram). São **42 tarefas**: 14 de personagem (2 por herói), 18 de fase (3 por fase) e 10 de maestria. Cada tarefa paga essência **uma única vez** e pode liberar um item, um herói ou uma passiva.

### 2.1 Custos e ritmo de progressão

- **Essência por rodada** (fórmula atual): fase 1 ≈ 60–90; fase 6 ≈ 200–300; ×prestígio.
- **Loja permanente:** os 12 upgrades atuais, custo `30 · 1,6^nível` (já existe).
- **Heróis:** Kael e Duda grátis (já é assim); Mira 300, Brann 300, Lys 600, Ezra 900, Morgana 1.200. Cada herói também é liberado de graça pela sua tarefa de personagem nº 1 (o jogador escolhe: pagar ou cumprir).
- **Itens:** 12 dos 28 itens começam liberados; os outros 16 saem de tarefas. Assim toda tarefa muda o jogo, não só a conta de essência.

**Ordem recomendada:**
1. Fases 1–2 e as tarefas de fase delas (aprende o congelamento e os sliders).
2. Tarefas de personagem dos dois heróis grátis.
3. Fases 3–4 e a loja permanente até o nível 2.
4. Maestria básica (M1–M4).
5. Fases 5–6 e o 1º prestígio.
6. Maestria avançada (M5–M10) ao longo dos prestígios.

### 2.2 Tarefas de personagem (2 por herói, 14 no total; exemplos)

| ID | Herói | Tarefa | Recompensa |
|---|---|---|---|
| P1 | Kael | Estilhaçar 300 inimigos congelados em uma rodada | 80 ess. + item **Cristal Rachado** |
| P2 | Kael | Vencer a fase 3 com Aproximação ≥ 14 m | 150 ess. |
| P3 | Mira | Matar 50 inimigos com fogo enquanto estão congelados ("choque térmico") | libera a Mira + **Brasa Fria** |
| P4 | Mira | Vencer a fase 2 sem receber dano de contato no último minuto | 150 ess. |
| P5 | Brann | Sobreviver 2 min com Raio de segurança no mínimo (1,5 m) | libera o Brann + 100 ess. |
| P6 | Brann | Vencer o chefe da fase 4 com Prioridade de alvo em 100 | 200 ess. + **Escudo Gélido** |
| P7 | Lys | 20 elites mortas em uma rodada | libera a Lys |
| P8 | Ezra | Vencer uma fase sem usar o congelamento | 200 ess. + **Rosário de Gelo** |
| P9 | Morgana | Ter 150 inimigos resfriados ao mesmo tempo | libera a Morgana |
| P10 | Duda | Vencer a fase 6 no prestígio ≥ 1 | 400 ess. + skin |

### 2.3 Tarefas de fase (3 por fase, 18 no total; exemplos)

| ID | Fase | Tarefa | Recompensa |
|---|---|---|---|
| F1 | 1 | Vencer a fase 1 | 60 ess. + libera a fase 2 |
| F2 | 1 | Matar o Coveiro antes de 6:00 (indo ao portal) | 100 ess. + **Pá do Coveiro** |
| F3 | 2 | Vencer a fase 2 com no máximo 1 altar usado | 120 ess. |
| F4 | 2 | Sobreviver 3 min na Noite Sem Fim da fase 2 | 150 ess. + **Lanterna do Pântano** |
| F5 | 3 | Congelar a Noiva Pálida (lentidão) 5 vezes na mesma luta | 150 ess. |
| F6 | 4 | Vencer a fase 4 com Raio de segurança ≤ 3 m | 200 ess. + **Presa de Lobo** |
| F7 | 5 | Não pisar na lava a rodada inteira | 200 ess. |
| F8 | 5 | Vencer a fase 5 com 3 itens de risco equipados | 250 ess. + **Cinza Viva** |
| F9 | 6 | Tomar os 3 altares do Ceifador em menos de 20 s | 300 ess. |
| F10 | 6 | Vencer a fase 6 | 400 ess. + desbloqueia **Ascender** |

### 2.4 Tarefas de maestria (10; exemplos)

| ID | Tarefa | Recompensa |
|---|---|---|
| M1 | 1.000 inimigos estilhaçados (acumulado) | 150 ess. + recarga do congelamento −1 s permanente |
| M2 | Vencer qualquer fase sem mexer nos sliders desde o início | 100 ess. |
| M3 | Vencer 3 fases seguidas com sliders diferentes em cada uma | 200 ess. + **Bússola Partida** |
| M4 | Acionar os 3 tipos de altar numa mesma rodada | 150 ess. |
| M5 | Prestígio 1 | 2 selos extras |
| M6 | Prestígio 3 | **Coração Glacial** (lendário) |
| M7 | Prestígio 5 com todos os heróis liberados | 500 ess. |
| M8 | 10 min de Noite Sem Fim (acumulado numa rodada) | **Relógio Parado** |
| M9 | Vencer uma fase com 0 rerolls usados e 5+ itens raros | 250 ess. |
| M10 | Prestígio 10 | moldura dourada + título |

---

## 3. Itens e bônus passivos

### 3.1 Raridades e pool

Quatro raridades (hoje são 5). Os pesos da coluna "0–2 min" valem para escolhas de nível e baús comuns:

| Raridade | Cor | 0–2 min | 2–5 min | 5–8 min | Noite | Baú dourado / chefe |
|---|---|---|---|---|---|---|
| Comum | cinza | 75% | 55% | 42% | 35% | — |
| Incomum | verde | 25% | 33% | 35% | 35% | 40% |
| Raro | azul | 0% | 11% | 19% | 24% | 45% |
| Lendário | dourado | 0% | 1% | 4% | 6% | 15% |

- **Sorte** desloca os pesos: cada 10% de sorte move 3 pontos da raridade mais baixa para as maiores.
- **Reroll:** 2 por rodada (+1 por upgrade da loja, +1 por passiva de prestígio). O mercador também troca ofertas por 15 de ouro, e esse custo dobra a cada uso na rodada.
- **Banir** remove o item do pool da rodada (1 base).
- **Teto:** 6 itens distintos. Itens repetidos sobem de nível até o máximo da raridade (comum 5, incomum 4, raro 3, lendário 1).

### 3.2 Tabela (28 itens)

**Atributos (8)**

| Item | Raridade | Efeito por nível | Sinergia |
|---|---|---|---|
| Osso Afiado | Comum | +8% de dano | universal |
| Vela de Sebo | Comum | +10% de área | raio do congelamento e auras |
| Moeda Furada | Comum | +12% de ouro | mais baús, mais itens |
| Botas de Coveiro | Comum | +6% de velocidade | Aproximação longa: chega mais rápido |
| Escapulário | Comum | +12 de vida máxima | Raio de segurança pequeno |
| Pena de Corvo | Incomum | +15% de alcance de coleta | Prioridade de alvo alta (perde menos XP) |
| Ampulheta Rachada | Raro | −10% de recarga das armas e do congelamento | qualquer build de gelo |
| Coroa de Ossos | Raro | +1 projétil em todas as armas | Aproximação longa |

**Status: gelo (8)**

| Item | Raridade | Efeito por nível | Sinergia |
|---|---|---|---|
| Cristal Rachado | Comum | Acertos têm 6% de chance de resfriar | alimenta o Resfriado |
| Brasa Fria | Incomum | Dano de fogo em congelado ×1,5 ("choque térmico") | Mira, armas de fogo |
| Escudo Gélido | Incomum | Ao ser atingido, congela quem bateu (recarga 4 s) | Raio de segurança pequeno |
| Lanterna do Pântano | Incomum | Congelamento +0,4 s | — |
| Rosário de Gelo | Raro | Estilhaçar cura 1% da vida máxima | builds de horda |
| Geada Rastejante | Raro | O congelamento deixa chão gelado por 4 s (resfria 1 acúmulo/s) | Raio de segurança: os inimigos param na borda |
| Inverno Eterno | Lendário | Estilhaçar tem 25% de chance de congelar os vizinhos (respeita a imunidade) | reação em cadeia controlada |
| Coração Glacial | Lendário | O congelamento passa a disparar sozinho toda vez que a vida cai abaixo de 35% | modo companheiro / auto |

**Gatilhos condicionais (7)**

| Item | Raridade | Efeito por nível | Sinergia |
|---|---|---|---|
| Sino de Defunto | Incomum | A cada 100 abates, uma onda de choque (dano = 3× o dano base) | horda densa |
| Presa de Lobo | Incomum | +25% de dano contra alvos a menos de 5 m | Aproximação ≤ 6 m |
| Olho de Vidro | Raro | Contra elites e chefes: +20% de dano crítico | Prioridade de alvo alta |
| Pá do Coveiro | Raro | Matar elite reduz a recarga do congelamento em 5 s | Prioridade alta + gelo |
| Bússola Partida | Raro | Enquanto o piloto automático está fugindo, +30% de dano | Raio de segurança grande |
| Lanterna Fantasma | Raro | Após 3 s em movimento sem parar, +12% de velocidade de ataque por nível (zera ao parar) | casa com a Mão da Cova e com Raio de segurança grande |
| Relógio Parado | Lendário | Ao congelar, o tempo da rodada para por 2 s (máx. 1× a cada 30 s) | estica a janela antes da Noite |

**Risco (5)**

| Item | Raridade | Efeito | Sinergia / risco |
|---|---|---|---|
| Frasco de Sangue | Incomum | +25% de dano, −15% de vida máxima | Raio de segurança grande compensa |
| Pacto de Sangue | Raro | +50% de dano; cada congelamento custa 5% da vida atual | gelo vira escolha |
| Grilhões do Ceifador | Raro | Inimigos +20% de vida e velocidade; você ganha +40% de XP | sobe de nível rápido, chefe mais duro |
| Cinza Viva | Lendário | A Noite Sem Fim dá essência ×2 em vez de ×1,5/min, mas o chefe enfurecido também ganha +100% de vida | jogadores de Noite |
| Coroa do Eclipse | Lendário | XP ×2; o raio de segurança mínimo do piloto sobe para 6 m (não dá para jogar colado) | força uma build de distância |

### 3.3 Variação de congelamento por herói (no lugar da tecla F)

| Herói | Variação |
|---|---|
| Kael | Raio +3 m |
| Mira | Estilhaçar também incendeia |
| Brann | Congela tudo a 4 m e dá 40% de redução de dano por 3 s |
| Lys | Ao congelar, teleporta 8 m para longe da horda |
| Ezra | Cura 10% da vida máxima a cada congelamento |
| Morgana | Estilhaçar ergue um esqueleto aliado por 10 s |
| Duda | O congelamento dispara em espiral de espinhos (dano extra 2×) |

---

## 4. Altares de risco (santuários de carga)

A regra comum aos três é que **nenhum é grátis**: cada um tem um custo que dura até o fim da rodada.

- **Carga:** fique dentro do círculo. A carga cai pela metade se você sair.
- **Quantidade por mapa:** 3 de cada tipo (o mapa novo tem metade da área).
- **Piloto automático:** com Prioridade de alvo ≤ 30, o piloto visita altares próximos (≤ 40 m) quando não há elite viva. Em qualquer configuração, clicar num altar no mapa (tecla M) define um destino.

| Altar | Visual e som | Condição para carregar | Custo | Recompensa | A decisão |
|---|---|---|---|---|---|
| **Altar da Geada** | pedra azul com cristais; a carga trinca o gelo em volta; som de vidro rangendo; ao completar, estalo seco e neve | carrega só enquanto **≥ 5 inimigos congelados** estão dentro do raio (8 m) por 4 s somados | a recarga do congelamento aumenta **+4 s** até o fim da rodada | escolha 1 de 3 **itens de gelo** (raridade sobe 1 nível com esse sorteio) | Gastar o congelamento em segurança ou chamar a horda para o altar? E aceitar menos congelamentos por um gelo mais forte? |
| **Altar da Cobiça** | baú dourado meio enterrado; moedas sobem em espiral; tilintar crescente; ao completar, chuva de moedas | 3 s dentro do raio | por **60 s**: inimigos +40% de vida e spawn +30% | ouro = 30 + 1/8 s de rodada (fórmula atual) **×2** e o **próximo baú custa 0** | Ouro e baú grátis agora contra um minuto difícil. Péssimo perto do chefe, ótimo no início |
| **Altar do Sacrifício** | obelisco preto com olho vermelho; a carga escurece a tela nas bordas; batimento cardíaco; ao completar, grito e flash vermelho | 2 s dentro do raio, **sem estar congelando** (o congelamento interrompe a carga) | **−20% de vida máxima** até o fim da rodada (sem cura) | **item raro garantido** + **essência ×1,25** na rodada (acumula até ×1,5 com 2 altares) | Vida contra essência e poder. Com Raio de segurança grande o custo pesa menos: a decisão conversa com os sliders |

**Interação com o prestígio:**
- A cada 2 níveis de prestígio, o custo dos altares sobe 10%: Geada +0,5 s, Cobiça +5% de vida dos inimigos, Sacrifício −2% de vida.
- A recompensa sobe junto: Geada +5% de chance de lendário, Cobiça +10% de ouro, Sacrifício +0,05 na essência.
- No prestígio alto, os altares ficam mais arriscados e mais lucrativos.

**Interação com as tarefas:** M4 (os 3 altares numa rodada), F3 (vencer com no máximo 1 altar) e P8 (vencer sem congelar, o que veta o Altar da Geada). As tarefas pedem tanto usar quanto evitar altares, então nenhum vira obrigatório.

---

## 5. Integração e balanceamento

### 5.1 Como os sistemas se conectam

| De → para | Conexão |
|---|---|
| Ritmo → itens | Os pesos de raridade sobem com o minuto; campeões (2:24 e 6:24) e o chefe soltam relicários com 45% de raro |
| Ritmo → altares | Cobiça é boa antes de 3:00 e ruim depois de 5:00 (chefe às 6:00); Geada pede horda (melhor depois do enxame das 3:12) |
| Ritmo → tarefas | Tarefas usam os marcos ("antes de 6:00", "3 min de Noite") |
| Tarefas → itens | 16 dos 28 itens saem de tarefas; cada tarefa amplia o pool |
| Tarefas → prestígio | F10 libera Ascender; M5–M10 pedem prestígio |
| Itens → sliders | Presa de Lobo pede Aproximação curta; Bússola Partida pede Raio grande; Coroa do Eclipse trava o Raio mínimo |
| Itens → congelamento | 8 itens de gelo + Ampulheta e Pá do Coveiro (recarga) |
| Altares → itens | Geada dá item de gelo; Sacrifício dá raro |
| Prestígio → tudo | Multiplica inimigos, essência e o custo/recompensa dos altares; selos compram passivas |

### 5.2 Os 3 maiores riscos de balanceamento

1. **O piloto automático ganha sozinho** (o jogo vira idle) ou **perde sozinho** (frustra).
   - Mitigação: o próprio piloto é o bot do `npm run sim`.
   - Meta: com os sliders no padrão, **vencer a fase 1 em 70–80% das rodadas e a fase 6 em 20–30%**.
   - Os padrões do chefe (telegrafias) e a Mão da Cova exigem ajustar os sliders, ou assumir o controle no WASD, nas fases 4+.
2. **Congelamento eterno** (recarga baixa + itens de gelo + Inverno Eterno).
   - Mitigação: imunidade de 3 s, recarga mínima de 8 s, chefes nunca congelam e elites congelam pela metade do tempo.
   - Inverno Eterno respeita a imunidade.
   - Testar no sim uma build "só gelo" com recarga mínima: o DPS no chefe não pode passar de 1,5× o de uma build média.
3. **Inflação de essência com o prestígio** (×3,5 no P10 com Sacrifício e Noite).
   - Mitigação: as tarefas pagam uma vez só, a Noite tem teto ×4, o Sacrifício acumula no máximo ×1,5 e a loja permanente tem custo exponencial (1,6^n).
   - Meta: **a loja permanente toda comprada perto do prestígio 6–7**, não antes.

### 5.3 Ordem de implementação

| # | Etapa | Por quê primeiro | Teste |
|---|---|---|---|
| 1 | **Piloto automático + 3 sliders** (reaproveitando o bot) | É o coração do modo companheiro e vira a ferramenta de balanceamento | `npm run sim` com 3 combinações de sliders; WASD assume e devolve |
| 2 | **Congelamento** (Inverno Súbito, Resfriado, Estilhaçar, imunidade) | Única ação ativa; todos os outros sistemas o usam | Testes de status; sim: % do tempo de inimigos congelados < 35% |
| 3 | **6 fases** (rodada = fase, 8 min, timeline 1.2, Noite Sem Fim) | Define o ritmo onde o resto se encaixa | Teste dos marcos por fase; sim: taxa de vitória por fase |
| 4 | **Prestígio** (Pesadelo → Ascender, selos, passivas) | Precisa das 6 fases | Teste de reset (mantém/reinicia); multiplicadores |
| 5 | **Itens** (4 raridades, 28 itens, pool por minuto) | Depende do gelo e dos sliders | Teste por item; sim com build aleatória |
| 6 | **Altares** (Geada, Cobiça, Sacrifício) | Dependem de itens e gelo | Teste de custo e recompensa |
| 7 | **Tarefas** (42) e desbloqueios | Por último: medem tudo o que veio antes | Teste de cada condição com o mundo simulado |
| 8 | **Balanceamento final** com o sim | — | Metas da seção 5.2 |
