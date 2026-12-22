// Sprites de efeito (porte de src/render/sprites.ts). Cada instância é um quad do atlas de VFX da
// versão web. Os dados vêm empacotados na transformação da MultiMesh (o nó fica na origem):
//   linha 0 = posição xyz + rotação · linha 1 = tamanho x/y, célula, modo · linha 2 = direção (eixo)
// Modos: 0 de frente para a câmera · 1 deitado no chão · 2 alongado ao longo de uma direção.
shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, fog_disabled, skip_vertex_transform, blend_add;

uniform sampler2D atlas : filter_linear_mipmap, repeat_disable;
uniform vec2 grid = vec2(8.0, 4.0);
uniform float fog_near = 60.0;
uniform float fog_far = 160.0;
// visual cartunesco (Godot): recorta o degradê do sprite numa forma chapada com borda escura,
// em vez de somar luz. A forma encolhe conforme o alfa da partícula cai.
uniform bool toon = true;
uniform float toon_cut = 0.33;
uniform float toon_edge = 0.38;
uniform float toon_alpha = 0.92;
// visual pintado em pixels: cada sprite vira PIX_TEXELS×PIX_TEXELS texels com borda dura
uniform float pixel_vfx = 1.0;
const float PIX_TEXELS = 16.0;
varying vec2 v_cell;

varying vec4 v_col;
varying float v_depth;

void vertex() {
	vec4 A = vec4(MODEL_MATRIX[0][0], MODEL_MATRIX[1][0], MODEL_MATRIX[2][0], MODEL_MATRIX[3][0]);
	vec4 B = vec4(MODEL_MATRIX[0][1], MODEL_MATRIX[1][1], MODEL_MATRIX[2][1], MODEL_MATRIX[3][1]);
	vec3 D = vec3(MODEL_MATRIX[0][2], MODEL_MATRIX[1][2], MODEL_MATRIX[2][2]);
	vec2 q = VERTEX.xy * B.xy;
	float c = cos(A.w), s = sin(A.w);
	vec2 r = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
	vec4 mv;
	if (B.w < 0.5) {
		mv = VIEW_MATRIX * vec4(A.xyz, 1.0);
		mv.xy += r;
	} else if (B.w < 1.5) {
		mv = VIEW_MATRIX * vec4(A.x + r.x, A.y, A.z - r.y, 1.0);
	} else {
		mv = VIEW_MATRIX * vec4(A.xyz, 1.0);
		vec3 d = (VIEW_MATRIX * vec4(D, 0.0)).xyz;
		float l = length(d);
		d = l > 1e-5 ? d / l : vec3(0.0, 1.0, 0.0);
		vec3 n = cross(d, normalize(-mv.xyz));
		float nl = length(n);
		n = nl > 1e-5 ? n / nl : vec3(1.0, 0.0, 0.0);
		mv.xyz += d * q.y + n * q.x;
	}
	VERTEX = mv.xyz;
	float col = mod(B.z, grid.x);
	float row = floor(B.z / grid.x + 0.001);
	v_cell = vec2(col, row);
	UV = (vec2(col, row) + UV) / grid;
	// cores chegam em sRGB (como na web): converte para linear
	v_col = vec4(pow(max(COLOR.rgb, vec3(0.0)), vec3(2.2)), COLOR.a);
	v_depth = -mv.z;
}

void fragment() {
	vec2 uv = UV;
	if (pixel_vfx > 0.5) {
		// UV dentro da célula, preso ao centro do texel
		vec2 local = UV * grid - v_cell;
		local = (floor(local * PIX_TEXELS) + 0.5) / PIX_TEXELS;
		uv = (v_cell + local) / grid;
	}
	vec4 t = textureLod(atlas, uv, 0.0);
	float f = 1.0 - smoothstep(fog_near, fog_far, v_depth);
	float a0 = t.a * v_col.a;
	vec3 rgb = t.rgb * v_col.rgb;
	if (toon) {
		float w = pixel_vfx > 0.5 ? 0.0001 : fwidth(a0) + 0.01;
		float inside = smoothstep(toon_cut - w, toon_cut + w, a0);
		float core = smoothstep(toon_cut + 0.06 - w, toon_cut + 0.06 + w, a0);
		rgb = mix(rgb * toon_edge, rgb, core);
		a0 = inside * toon_alpha;
	}
	float a = a0 * f;
	if (a < 0.004) discard;
	ALBEDO = rgb;
	ALPHA = a;
}
