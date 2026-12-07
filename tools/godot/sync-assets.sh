#!/usr/bin/env bash
# Copia os modelos e texturas da versão web (public/assets) para o projeto Godot (godot/assets/game,
# fora do git) e gera data/content.json. Rodar antes de abrir o projeto no Godot ou de exportar.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DEST="$ROOT/godot/assets/game"
mkdir -p "$DEST"
rm -rf "$DEST" && mkdir -p "$DEST" && cp -r "$ROOT/public/assets/models" "$ROOT/public/assets/textures" "$DEST/"
cp "$ROOT/public/assets/CREDITS.md" "$ROOT/godot/CREDITS.md"  # fora do git (cópia)
echo "assets copiados para $DEST"
node "$ROOT/tools/godot/render-audio.mjs"
( cd "$ROOT" && npx vitest run --mode parity tests/godot-content.parity.ts tests/godot-icons.parity.ts >/dev/null ) && echo "conteúdo e ícones exportados"
