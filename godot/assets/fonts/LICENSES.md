# Fontes

| Arquivo | Fonte | Licença |
| --- | --- | --- |
| Cinzel.ttf, CrimsonPro.ttf, Nosifer.ttf | Google Fonts | SIL Open Font License 1.1 |
| DejaVuSans-symbols.ttf | DejaVu Sans (recortada só com os símbolos usados no jogo: ✦ ☠ ● ◆ ★ …) | licença Bitstream Vera / DejaVu (livre, permite modificar e redistribuir) |

Para regenerar o recorte depois de usar um símbolo novo:

```bash
chars=$(grep -rhoP "[^\x00-\x7F]" game/ sim/ data/content.json | sort -u | tr -d '\n')
pyftsubset /usr/share/fonts/truetype/dejavu/DejaVuSans.ttf --text="$chars" --output-file=assets/fonts/DejaVuSans-symbols.ttf
```
