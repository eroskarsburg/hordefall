class_name PixelDraw
## Desenho da HUD em texels (estilo pintado em pixels da múmia): barras e o orbe de vida são
## montados como imagens pequenas (um pixel por texel), ampliadas UiKit.PX vezes sem filtro. A
## imagem só é refeita quando o valor muda de texel (ver `Cached`).

## Ruído fixo por texel (o mesmo texel tem sempre o mesmo tom: nada "ferve" entre quadros).
static func noise(i: int, j: int) -> float:
	var h := (i * 73856093) ^ (j * 19349663)
	h = (h ^ (h >> 13)) * 1274126177
	return float((h >> 8) & 0xffff) / 65535.0

static func _shade(c: Color, i: int, j: int, amt := 0.1) -> Color:
	var v := (noise(i, j) - 0.5) * 2.0 * amt
	return Color(clampf(c.r * (1.0 + v), 0, 1), clampf(c.g * (1.0 + v), 0, 1), clampf(c.b * (1.0 + v), 0, 1), c.a)

## Barra horizontal: `frac` da cor `col` (com `ghost` atrás, na cor `ghost_col`), fundo escuro,
## contorno de 1 texel, linha clara em cima e escura embaixo, e a ponta do preenchimento mais clara.
static func bar_image(w: int, h: int, fill_t: int, ghost_t: int, col: Color, ghost_col: Color, bg: Color) -> Image:
	var img := Image.create(w, h, false, Image.FORMAT_RGBA8)
	for j in h:
		for i in w:
			var c: Color
			var edge := i == 0 or j == 0 or i == w - 1 or j == h - 1
			if edge:
				if (i == 0 or i == w - 1) and (j == 0 or j == h - 1): continue
				c = Color(0.03, 0.02, 0.03, 0.95)
			else:
				var x := i - 1
				if x < fill_t:
					c = _shade(col, i, j, 0.08)
					if j == 1: c = c.lightened(0.3)
					elif j == h - 2: c = c.darkened(0.3)
					if x == fill_t - 1: c = c.lightened(0.25)
				elif x < ghost_t:
					c = _shade(ghost_col, i, j, 0.05)
				else:
					c = _shade(bg, i, j, 0.25)
					if j == 1: c = c.darkened(0.4)
			img.set_pixel(i, j, c)
	return img

## Texels de uma barra com `frac` (para saber se precisa refazer a imagem).
static func bar_texels(width_px: float, frac: float) -> int:
	return int(round((maxi(3, int(width_px / UiKit.PX)) - 2) * clampf(frac, 0.0, 1.0)))

## Orbe de vida em texels: vidro escuro, líquido subindo de baixo (com o fantasma atrás), superfície
## clara, sombra nas bordas, reflexo e moldura de dois anéis com espinhos de osso.
static func orb_image(r: int, fill_t: int, ghost_t: int, col: Color, ghost_col: Color, frame: Color, shield: float) -> Image:
	var rf := float(r)
	var lvl := rf - float(fill_t)
	var glvl := rf - float(ghost_t)
	const M := 8
	var side := 2 * r + 2 * M + 1
	var img := Image.create(side, side, false, Image.FORMAT_RGBA8)
	var seg := TAU / 12.0
	var bone := Color("#e3d5b5")
	for j in range(-r - M, r + M + 1):
		for i in range(-r - M, r + M + 1):
			var d := sqrt(float(i * i + j * j))
			var c := Color(0, 0, 0, 0)
			if d <= rf:
				var e := d / rf
				# pinceladas horizontais de 3 texels + variação por texel (como pintura em pixels)
				var stroke := (noise(int(floor((i + 64) / 3.0)), j) - 0.5) * 0.3 + (noise(i, j) - 0.5) * 0.12
				if float(j) >= lvl:
					c = col
					if float(j) < lvl + 1.0: c = c.lightened(0.4)
				elif float(j) >= glvl:
					c = ghost_col
					stroke *= 0.5
				else:
					c = Color(0.08, 0.035, 0.055, 0.95)
					stroke *= 1.6
				c = Color(clampf(c.r * (1.0 + stroke), 0, 1), clampf(c.g * (1.0 + stroke), 0, 1), clampf(c.b * (1.0 + stroke), 0, 1), c.a)
				# volume: borda escura, reflexo no alto à esquerda
				if e > 0.74: c = c.darkened(0.12 + 0.4 * (e - 0.74) / 0.26)
				var hx := float(i) + rf * 0.4
				var hy := float(j) + rf * 0.42
				if hx * hx + hy * hy < rf * rf * 0.05: c = c.lightened(0.5)
				if shield > 0.0 and e > 0.86: c = c.lerp(Color("#ffd54f"), 0.35 + shield * 0.4)
			elif d <= rf + 1.0:
				c = Color(0.03, 0.02, 0.03, 0.95)
			elif d <= rf + 2.5:
				c = frame.darkened(0.35) if (i + j) % 3 == 0 else frame.lightened(0.1)
			elif d <= rf + 3.4:
				c = Color(0.03, 0.02, 0.03, 0.9)
			if d > rf + 2.5:
				# espinhos de osso: 12, um a cada três maior, afinando para a ponta
				var a := atan2(float(j), float(i)) + PI / 2.0
				var idx := int(round(fposmod(a, TAU) / seg)) % 12
				var off := absf(fposmod(a + seg * 0.5, seg) - seg * 0.5) * d
				var ln := 6.0 if idx % 3 == 0 else 3.6
				var t := (d - rf - 2.5) / ln
				if t <= 1.0 and off <= 1.9 * (1.0 - t) + 0.35:
					c = bone.darkened(0.35 * t) if off < 1.9 * (1.0 - t) - 0.6 else bone.darkened(0.45)
			if c.a > 0.0: img.set_pixel(i + r + M, j + r + M, c)
	return img

## Textura que só é refeita quando a chave muda.
class Cached:
	var key := ""
	var tex: ImageTexture
	func get_tex(k: String, make: Callable) -> ImageTexture:
		if k != key or tex == null:
			key = k
			var img: Image = make.call()
			if tex and tex.get_size() == Vector2(img.get_size()): tex.update(img)
			else: tex = ImageTexture.create_from_image(img)
		return tex
