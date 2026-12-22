# Hordefall — Guia de Estilo Dark Fantasy

> Sombrio, gótico, decadente e misterioso, cortado por **lampejos de magia intensa**. A escuridão é o
> cenário; a luz arcana é o que o jogador persegue. Clima: Dark Souls, Diablo, Darkest Dungeon e
> Bloodborne. Leitura de combate: Hades.

Os valores abaixo são a fonte da verdade. No código, eles vivem em `src/ui/theme.ts` (UI) e em
`src/content/stages.ts` (paletas de cena). Nenhuma cor de tema fica escrita direto em componente.

## 1. Paleta

| Papel | Nome | Hex | Uso |
| --- | --- | --- | --- |
| Base | Breu | `#07050a` | fundos, molduras externas |
| Base | Ferro frio | `#1a1820` | painéis |
| Base | Cinza de cripta | `#3a3640` | bordas, divisores |
| Base | Couro gasto | `#4a3426` | texturas de UI, cabos |
| Base | Pergaminho | `#d9c9a3` | texto principal |
| Base | Osso | `#efe3c8` | títulos, destaques neutros |
| Sangue | Sangue-velho | `#6b0f1a` | vida, perigo de fundo |
| Sangue | Sangue-vivo | `#c2182b` | vida cheia, botão primário |
| Acento | Ouro gasto | `#c9a227` | moedas, raridade lendária, molduras nobres |
| Acento | Verde-veneno | `#76ff03` | veneno, invocação |
| Acento | Roxo arcano | `#9b5cff` | magia, XP de alto nível, raridade épica |
| Acento | Azul espectral | `#5ff0ff` | almas (XP), escudos, espectros |
| **Alerta** | **Brasa hostil** | `#ff3b2f` → `#ffb02e` | **todo projétil e área inimiga** |

**Regra de exclusividade:** o laranja-avermelhado de alerta é reservado para tudo o que **fere o
jogador**. As armas do jogador nunca usam esse tom puro: o fogo do jogador puxa para âmbar/dourado.

## 2. Luz e atmosfera

- Ambiente escuro (luz hemisférica baixa), lua fria e uma **lanterna quente** presa ao herói.
- Névoa volumétrica (fog exponencial) com cor da paleta do ato. Ato I: azul-cripta. Ato II: brasa.
- Fontes pontuais: tochas, velas, braseiros e santuários pulsando.
- Bloom moderado só em magia (sprites aditivos com cor > 1) e vinheta leve permanente.
- Partículas ambientes: cinzas caindo, vagalumes espectrais e névoa rasteira.

## 3. Materiais

Ferro enferrujado, pedra rachada, couro gasto, ossos, pergaminho, ouro envelhecido e runas
brilhantes. Na UI, esses materiais aparecem como molduras de ferro com rebites, cantoneiras de osso,
fundos de pedra escura com granulado e divisores rúnicos.

### Textura pintada em pixels (versão Godot, referência: Múmia Sonâmbula)

A textura imita um atlas pequeno pintado à mão e ampliado sem filtro (a múmia usa 256×256
"nearest"): texels grandes, tons que variam texel a texel e pinceladas curtas. A cor de cada material
continua a mesma; só a textura muda. A opção **Visual pintado em pixels** (Vídeo) liga e desliga tudo.

- **Modelos e adereços** (`game/render/toon.gd`): textura de ruído de 32×32 texels, projetada em
  triplanar no espaço do objeto (texel de 4 cm no mundo) e multiplicada pela cor. Os tons vão de
  0,68 a 1,0, com pinceladas horizontais de 2 a 5 texels e emendas escuras.
- **Terreno** (`terrain.gdshader`): as transições entre chão, lama, cinza e rocha são pontilhadas
  texel a texel (4 texels por metro) em vez de degradê, e cada texel varia ±6% de tom.
- **Efeitos** (`vfx_sprite.gdshader`): cada sprite vira 16×16 texels com borda dura.
- **Interface** (`game/ui/ui_kit.gd`, `pixel_draw.gd`): painéis com texels de 3 px, cantos
  chanfrados, contorno escuro, anel de metal com desgaste, relevo e rebites. Barras e orbe de vida
  montados em texels; ícones reduzidos a 24×24 texels com paleta limitada. O texto continua nítido.

## 4. Tipografia

| Uso | Fonte | Regra |
| --- | --- | --- |
| Logo e títulos | **UnifrakturCook / Cinzel Decorative** | caixa alta, espaçamento largo, brilho sutil |
| Títulos de seção, nomes | **Cinzel** | caixa alta, 600–900 |
| Texto e números | **Cormorant Garamond** (texto) / **Cinzel** (números) | números sempre com contorno escuro |

## 5. Legibilidade (regra de ouro)

1. **Silhueta antes de detalhe:** cada inimigo tem forma única. Olhos e núcleos brilham.
2. **Rim light** em todos os personagens e monstros, para que se destaquem do chão escuro.
3. **Contraste de valor:** o chão é escuro e de baixa saturação; personagens, projéteis e coletáveis
   são mais claros ou saturados que o cenário.
4. **Perigo = brasa hostil**: projéteis inimigos são caveiras em chamas laranja-avermelhadas; áreas de
   perigo usam o sigilo de perigo com borda pulsante nesse tom. Afixos de elite usam aura colorida,
   mas o golpe deles sempre mostra a cor de alerta.
5. **Coletáveis brilham e pulsam:** XP em azul espectral, vida em carmesim com pilar de luz, ouro com
   cintilar e ímã em roxo com runa.
6. **Elites:** maiores, com anel e aura na cor do afixo. **Campeões:** coroa de runas e nome no topo.

## 6. Movimento e UI

- Nada aparece ou some de repente: entradas com `ease-out-back` (180–350 ms) e saídas com
  `ease-in` (120–200 ms).
- Hover: elevação de 2–6 px, brilho na borda e som metálico curto.
- Sons de UI: sino grave (confirmar), metal raspando (navegar) e sussurro (abrir menus).
- Opção de **reduzir flashes** na acessibilidade, para desligar os clarões de tela.

## 7. Raridade (cartas, ícones e itens)

| Raridade | Cor | Moldura |
| --- | --- | --- |
| Comum | `#cfd8dc` | ferro simples |
| Incomum | `#69f0ae` | ferro com rebites verdes |
| Raro | `#4fc3f7` | prata com runas |
| Épico | `#ce93d8` | prata com brilho roxo pulsante |
| Lendário | `#ffca28` | ouro gasto, raios girando e brilho forte |
| Maldito | `#ff1744` | ferro negro, espinhos e caveira |
