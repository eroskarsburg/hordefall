// Terreno (src/render/terrainMaterial.ts): cor do bioma (vértice) × mistura de 4 texturas —
// chão, lama, cinza (projetadas em XZ) e rocha nas encostas (triplanar). O "splat" (rocha, lama,
// cinza) vem do gerador no canal CUSTOM0. Texturas pixeladas (32 px, sem filtro).
shader_type spatial;
render_mode diffuse_toon, specular_disabled;
// visual cartunesco (Godot): luz em faixas e cores mais vivas
uniform float saturation = 1.25;
uniform float lift = 1.15;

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
	vec3 n = pow(abs(normalize(v_wnrm)), vec3(4.0));
	n /= (n.x + n.y + n.z);
	vec3 rock = texture(t_rock, v_wpos.zy * 0.125).rgb * n.x
		+ texture(t_rock, v_wpos.xz * 0.125).rgb * n.y
		+ texture(t_rock, v_wpos.xy * 0.125).rgb * n.z;
	vec3 col = ground;
	col = mix(col, ash, clamp(v_splat.z, 0.0, 1.0) * 0.85);
	col = mix(col, mud, clamp(v_splat.y, 0.0, 1.0));
	col = mix(col, rock * 0.9, smoothstep(0.15, 0.75, v_splat.x));
	vec3 c = COLOR.rgb * col * 0.95;
	float l = dot(c, vec3(0.299, 0.587, 0.114));
	ALBEDO = clamp(mix(vec3(l), c, saturation) * lift, 0.0, 1.0);
	ROUGHNESS = 0.4;
}
