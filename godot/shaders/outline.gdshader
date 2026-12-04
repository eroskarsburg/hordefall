// Contorno de casco invertido: copia a superfície inflada pelas normais, só as faces de trás, escura.
shader_type spatial;
render_mode unshaded, cull_front, depth_draw_opaque;

uniform float width = 0.014;
uniform vec4 color : source_color = vec4(0.045, 0.03, 0.04, 1.0);

void vertex() {
	VERTEX += normalize(NORMAL) * width;
}

void fragment() {
	ALBEDO = color.rgb;
}
