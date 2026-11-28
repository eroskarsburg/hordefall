# Contribuindo com o Hordefall

## Ambiente

Requer Node.js LTS (20 ou mais recente).

```bash
npm install
npm run dev     # http://localhost:5173
```

## Fluxo de branches

- Crie branches a partir de `main`: `feature/<descricao>` para funcionalidades e `fix/<descricao>` para correções.
- Abra um Pull Request para `main`. O CI (build e testes) precisa passar antes do merge.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/pt-br/):

- `feat:` nova funcionalidade (arma, inimigo, sistema)
- `fix:` correção de bug
- `balance:` ou `chore:` ajuste de números de balanceamento
- `docs:` documentação
- `refactor:`, `test:`, `perf:` quando fizer sentido

## Build e testes locais

```bash
npm run build   # typecheck + build de produção
npm test        # testes unitários e de simulação
npm run sim     # (opcional) simulação de balanceamento com bot, saída em balance.log
```

Ao mexer em números de balanceamento (`src/content/`), rode `npm run sim` e descreva no PR o antes e o depois.

## Checklist do PR

- [ ] A descrição explica o quê e o porquê
- [ ] Testes adicionados ou atualizados (a lógica em `src/game/` roda em Node e deve ser testada)
- [ ] `npm run build` e `npm test` passando
- [ ] README atualizado se mudou controle, conteúdo ou comando

## Bugs e sugestões

Abra uma issue com os passos para reproduzir. Se possível, inclua a seed (`?seed=N`), o minuto da run e uma captura do overlay de debug (F3).
