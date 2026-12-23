// Contorno da horda (casco invertido) com a mesma animação em textura. Igual a Toon.OUTLINE_CODE.
shader_type spatial;
render_mode unshaded, cull_front, depth_draw_opaque, specular_disabled, skip_vertex_transform;
#include "vat.gdshaderinc"
uniform vec4 line_color : source_color = vec4(0.07, 0.05, 0.09, 1.0);
uniform float width = 0.0045;
void vertex() {
	vec3 p = VERTEX;
	vec3 nn = NORMAL;
	vat_apply(VERTEX_ID, COLOR.a, p, nn);
	vec4 v = MODELVIEW_MATRIX * vec4(p, 1.0);
	vec3 n = normalize(mat3(MODELVIEW_MATRIX) * nn);
	// partes que brilham não têm contorno
	v.xyz += UV2.x > 0.5 ? vec3(0.0) : n * width * clamp(-v.z, 2.0, 30.0);
	VERTEX = v.xyz;
	NORMAL = n;
}
void fragment() {
	ALBEDO = line_color.rgb;
}
