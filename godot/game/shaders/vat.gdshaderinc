// Animação em textura (VAT): todas as poses de um inimigo ficam em duas texturas (posição e normal)
// e a placa escolhe a pose de cada instância. O quadro vem no alfa da cor da instância (0..1).
uniform sampler2D vat_pos : filter_nearest, repeat_disable;
uniform sampler2D vat_nrm : filter_nearest, repeat_disable;
uniform int vat_frames = 1;
uniform int vat_width = 1;
uniform int vat_rows = 1;
// 1 = mistura entre poses (perto); 0 = pose seca (longe: metade das leituras)
uniform bool vat_blend = true;

ivec2 vat_uv(int vid, int f) {
	return ivec2(vid % vat_width, vid / vat_width + f * vat_rows);
}

void vat_apply(int vid, float phase, inout vec3 v, inout vec3 n) {
	if (vat_frames <= 1) return;
	float ff = fract(phase) * float(vat_frames);
	int f0 = int(ff) % vat_frames;
	v = texelFetch(vat_pos, vat_uv(vid, f0), 0).xyz;
	n = texelFetch(vat_nrm, vat_uv(vid, f0), 0).xyz;
	if (vat_blend) {
		int f1 = (f0 + 1) % vat_frames;
		float k = fract(ff);
		v = mix(v, texelFetch(vat_pos, vat_uv(vid, f1), 0).xyz, k);
		n = normalize(mix(n, texelFetch(vat_nrm, vat_uv(vid, f1), 0).xyz, k));
	}
}
