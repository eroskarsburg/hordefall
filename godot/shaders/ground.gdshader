// Chão escuro com grade (para ler o deslocamento).
shader_type spatial;

uniform vec3 base_color : source_color = vec3(0.12, 0.11, 0.14);
uniform vec3 line_color : source_color = vec3(0.24, 0.21, 0.29);
uniform float cell = 2.0;

void fragment() {
	vec3 world = (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz;
	vec2 p = world.xz / cell;
	vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p);
	float l = 1.0 - min(min(g.x, g.y), 1.0);
	ALBEDO = mix(base_color, line_color, l);
	ROUGHNESS = 0.95;
}
