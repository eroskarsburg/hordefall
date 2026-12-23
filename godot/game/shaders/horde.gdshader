// Material único da horda, dos obstáculos e da decoração: cor por vértice (todas as partes do modelo
// numa superfície só), luz em faixas e a textura pintada em pixels numa única leitura (em vez de três
// do triplanar). UV2.x = 1 marca partes que brilham (sem luz).
shader_type spatial;
render_mode specular_disabled, diffuse_toon;
#include "vat.gdshaderinc"

uniform sampler2D tex : source_color, filter_nearest_mipmap, hint_default_white;
uniform bool use_tex = false;
uniform sampler2D grain : filter_nearest_mipmap, repeat_enable, hint_default_white;
uniform float grain_scale = 1.0;
uniform bool pixel = true;

varying vec3 v_rest;
varying vec3 v_rest_n;
varying float v_glow;

void vertex() {
	// textura presa ao corpo: usa a pose de repouso
	v_rest = VERTEX * grain_scale;
	v_rest_n = NORMAL;
	v_glow = UV2.x;
	vat_apply(VERTEX_ID, COLOR.a, VERTEX, NORMAL);
}

void fragment() {
	vec3 c = COLOR.rgb;
	if (use_tex) c *= texture(tex, UV).rgb;
	if (pixel) {
		vec3 a = abs(v_rest_n);
		vec2 g = a.y > a.x && a.y > a.z ? v_rest.xz : (a.x > a.z ? v_rest.zy : v_rest.xy);
		c *= texture(grain, g).r * 1.15;
	}
	ALBEDO = v_glow > 0.5 ? vec3(0.0) : c;
	EMISSION = v_glow > 0.5 ? c : vec3(0.0);
	ROUGHNESS = 0.35;
}
