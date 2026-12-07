shader_type canvas_item;
// Correção para daltonismo (mesmas matrizes do filtro SVG da versão web).
uniform sampler2D screen_tex : hint_screen_texture, filter_linear;
uniform vec3 r0 = vec3(1.0, 0.0, 0.0);
uniform vec3 r1 = vec3(0.0, 1.0, 0.0);
uniform vec3 r2 = vec3(0.0, 0.0, 1.0);

void fragment() {
	vec3 c = texture(screen_tex, SCREEN_UV).rgb;
	COLOR = vec4(clamp(vec3(dot(r0, c), dot(r1, c), dot(r2, c)), 0.0, 1.0), 1.0);
}
