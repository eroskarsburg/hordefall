# Hordefall — versão Unity (WebGL)

O jogo inteiro portado de Three.js/TypeScript para Unity 6.3 LTS. As regras (simulação) foram
traduzidas linha a linha para C# e são verificadas **bit a bit** contra o TypeScript; a apresentação
(visual, áudio, interface, entrada, save) foi reescrita para o Unity.

## Abrir e jogar

1. Unity Hub → **Add project from disk** → pasta `unity/`, com o **Unity 6.3 LTS** (6000.3.x).
2. Na primeira abertura, o script `Hordefall → Configurar projeto` roda sozinho: cria a cena
   `Assets/Hordefall/Scenes/Main.unity`, ativa o Input System, cria o asset do URP e ajusta o WebGL
   (Gzip + fallback, espaço de cor Gamma). Se o Unity pedir para reiniciar por causa do Input System, aceite.
3. Abra `Main.unity` e aperte **Play**. A cena é vazia de propósito: o `GameManager` nasce sozinho.
4. Build: `Hordefall → Build WebGL` (gera `unity/build/WebGL`).
5. Commite a pasta `ProjectSettings/` que o Unity criar.

Renato Clark Gaucho já vem liberado e é o herói selecionado no menu. Ele usa o modelo low-poly do
Blender (1.942 triângulos, 21 ossos) com as ações **Correr**, **Pular** e **Deslizar**, em
`Assets/Hordefall/Resources/Retro/Renato/`. Se ele aparecer correndo de costas, ajuste `Yaw = 180`
no `HeroLook` dele em `Runtime/View/HeroView.cs`.

## Estrutura

| Pasta | O que é |
| --- | --- |
| `Assets/Hordefall/Sim/Core` | Rng (mulberry32), Stats, SpatialHash, Slots, `JsMath` (sin/cos/atan2/exp/log/pow/hypot idênticos aos da V8) e `F32`/`U8`… (semântica dos TypedArrays). |
| `Assets/Hordefall/Sim/Content` | `ContentData.g.cs` (**gerado** de `src/content` por `npm run parity`) e `ContentLogic.cs` (curvas, escala, loja, conquistas). |
| `Assets/Hordefall/Sim/Game` | O mundo: jogador, inimigos, chefes, spawner, combate, armas, itens, habilidades, escala adaptativa, terreno, upgrades. C# puro (sem Unity). |
| `Assets/Hordefall/Runtime` | Camada Unity: `GameManager` (fluxo, passo fixo 60 Hz, hitstop, meta-progressão), `WorldView` (cena instanciada), `HeroView`, `FxView`, `ModelLibrary`, `SynthAudio`, `InputReader`, `SaveSystem`, `GameUI`. |
| `Assets/Hordefall/Editor` | `ProjectSetup` (configuração automática + build) e `RetroAssetImporter`. |
| `Assets/Hordefall/Resources` | Shaders do jogo, modelos CC0 da versão web (KayKit/Quaternius, importados pelo glTFast) e o Renato. |
| `Assets/Hordefall/Tests/EditMode` | Testes de paridade (NUnit). Fixtures `*.g.cs` geradas pelo TypeScript. |
| `sim-harness/Harness` | Roda os testes no .NET 8, sem Unity. |
| `sim-harness/UnityCheck` | Compila Runtime + Editor contra stubs da API do Unity (checagem de tipos sem o editor). |

## Paridade TypeScript → C#

`npm run parity` (na raiz) gera o conteúdo e as fixtures; `cd unity/sim-harness/Harness && dotnet run`
roda 24 testes:

- núcleo e conteúdo (Rng, stats, hash espacial, 68 tabelas, fórmulas, conquistas);
- **7 runs completas** (≈ 25 minutos de jogo no total) com entrada e escolhas roteirizadas: Kael 12 min e
  Renato 10 min (com evoluções de arma), Mira no pesadelo 2, Lys morrendo e revivendo, Duda descendo
  os três atos até o Enxame Final, Brann na arena do chefe final e a pista de movimento. A cada
  segundo, posição/vida/XP/ouro/abates do jogador, contagens, estado do Rng, índice de poder e hashes
  de todos os inimigos, projéteis, coletáveis e áreas precisam ser **idênticos** aos do TypeScript.

O System.Math do .NET/IL2CPP difere da V8 no último bit em 3–35% dos casos de sin/cos/exp/log/atan2/
pow/hypot; por isso a simulação usa `JsMath` (fdlibm portado da V8), que bate em 100% de 2,4 milhões
de amostras e deixa a simulação igual em qualquer plataforma.

## O que mudou em relação à versão web

- Interface em uGUI construída em código (sem prefabs). Ícones SVG viraram monogramas coloridos.
- Shaders próprios (`Hordefall/Retro`, `Hordefall/Glow`) independentes do pipeline: funcionam no URP e no Built-in.
- Visual: mesmos modelos 3D; inimigos e adereços pré-assados em quadros e desenhados instanciados
  (como na web). Pós-processamento (pixelização, bloom, contorno) e algumas artes de magia ainda são simples.
- Save em PlayerPrefs (no navegador: IndexedDB). O progresso da versão web não é importado.
