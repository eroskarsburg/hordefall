// Sprites de efeito com mistura normal (fumaça, sombras) (src/render/sprites.ts): quads instanciados com célula do atlas procedural
// (INSTANCE_CUSTOM.x), cor por instância e brilho (INSTANCE_CUSTOM.y multiplica a cor).
shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, blend_mix;

uniform sampler2D atlas : source_color, filter_linear;
uniform float cells = 4.0;

varying vec4 v_custom;

void vertex() {
	v_custom = INSTANCE_CUSTOM;
}

void fragment() {
	float c = floor(v_custom.x + 0.5);
	vec2 cell = vec2(mod(c, cells), floor(c / cells));
	vec2 uv = (cell + UV) / cells;
	vec4 t = texture(atlas, uv);
	ALBEDO = COLOR.rgb * t.rgb * max(v_custom.y, 0.0);
	ALPHA = t.a * COLOR.a;
}
