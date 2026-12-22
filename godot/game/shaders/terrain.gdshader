// Terreno (src/render/terrainMaterial.ts): cor do bioma (vértice) × mistura de 4 texturas —
// chão, lama, cinza (projetadas em XZ) e rocha nas encostas (triplanar). O "splat" (rocha, lama,
// cinza) vem do gerador no canal CUSTOM0. Texturas pixeladas (32 px, sem filtro).
// Visual pintado em pixels (Godot): as transições entre camadas são pontilhadas texel a texel, em vez
// de degradê, e a rocha das encostas troca de projeção sem borrar.
shader_type spatial;
render_mode diffuse_toon, specular_disabled;
// visual cartunesco (Godot): luz em faixas e cores mais vivas
uniform float saturation = 1.25;
uniform float lift = 1.15;
// 1 = transições pontilhadas em pixels; 0 = degradê suave (opção de vídeo)
uniform float pixel_blend = 1.0;
// texels por metro (as texturas têm 32 px a cada 8 m)
const float TEXELS = 4.0;

float hash2(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
// peso suave → 0/1 por texel (pontilhado), mantendo a proporção média
float dither(float w, vec2 cell, float salt) {
	return mix(w, step(hash2(cell + salt), w), pixel_blend);
}

uniform sampler2D t_ground : source_color, filter_nearest_mipmap, repeat_enable;
uniform sampler2D t_rock : source_color, filter_nearest_mipmap, repeat_enable;
uniform sampler2D t_mud : source_color, filter_nearest_mipmap, repeat_enable;
uniform sampler2D t_ash : source_color, filter_nearest_mipmap, repeat_enable;

varying vec3 v_wpos;
varying vec3 v_wnrm;
varying vec3 v_splat;

void vertex() {
	v_wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_wnrm = normalize(mat3(MODEL_MATRIX) * NORMAL);
	v_splat = CUSTOM0.xyz;
}

void fragment() {
	vec2 p = v_wpos.xz;
	vec3 ground = texture(t_ground, p * 0.125).rgb;
	vec3 mud = texture(t_mud, p * 0.125).rgb;
	vec3 ash = texture(t_ash, p * 0.125).rgb;
	vec3 n = pow(abs(normalize(v_wnrm)), vec3(mix(4.0, 24.0, pixel_blend)));
	n /= (n.x + n.y + n.z);
	vec3 rock = texture(t_rock, v_wpos.zy * 0.125).rgb * n.x
		+ texture(t_rock, v_wpos.xz * 0.125).rgb * n.y
		+ texture(t_rock, v_wpos.xy * 0.125).rgb * n.z;
	// célula do texel (no plano dominante da face) para o pontilhado
	vec2 cell = floor((n.y > 0.5 ? v_wpos.xz : (n.x > n.z ? v_wpos.zy : v_wpos.xy)) * TEXELS);
	vec3 col = ground;
	col = mix(col, ash, dither(clamp(v_splat.z, 0.0, 1.0) * 0.85, cell, 1.7));
	col = mix(col, mud, dither(clamp(v_splat.y, 0.0, 1.0), cell, 5.3));
	col = mix(col, rock * 0.9, dither(smoothstep(0.15, 0.75, v_splat.x), cell, 9.1));
	// variação de tom por texel, como pintura à mão (some no modo suave)
	col *= 1.0 + (hash2(cell + 13.0) - 0.5) * 0.12 * pixel_blend;
	vec3 c = COLOR.rgb * col * 0.95;
	float l = dot(c, vec3(0.299, 0.587, 0.114));
	ALBEDO = clamp(mix(vec3(l), c, saturation) * lift, 0.0, 1.0);
	ROUGHNESS = 0.4;
}
