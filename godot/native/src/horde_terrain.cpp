// Geração do relevo e das malhas do terreno. Mesmo cálculo de Terrain._init (sim/game/terrain.gd)
// e de GameRenderer._build_terrain, em C++: em GDScript os 231 mil pontos congelavam o jogo por
// segundos no começo da partida e na troca de ato.

#include "horde_move.h"

#include <cmath>

using namespace godot;

namespace {
const int N = 256;
const double TAU_ = 6.2831853071795864769252867666;
const double PI_ = 3.1415926535897932384626433833;

inline double smooth(double t) { return t * t * (3.0 - 2.0 * t); }
inline double sstep(double a, double b, double x) { return smooth(std::fmin(1.0, std::fmax(0.0, (x - a) / (b - a)))); }
inline int pmod(int a) { return ((a % N) + N) % N; }

double sample(const float *v, double x, double z) {
	const int ix = int(std::floor(x));
	const int iz = int(std::floor(z));
	const double fx = smooth(x - ix);
	const double fz = smooth(z - iz);
	const int x0 = pmod(ix), x1 = pmod(ix + 1), z0 = pmod(iz) * N, z1 = pmod(iz + 1) * N;
	const double a = v[z0 + x0], b = v[z0 + x1], c = v[z1 + x0], d = v[z1 + x1];
	return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
inline double swamp(const float *bv, double x, double z) { return sstep(-0.18, -0.4, sample(bv, x / 110.0 + 7.0, z / 110.0 + 3.0)); }
} // namespace

PackedFloat32Array HordeMove::make_heights(const PackedFloat32Array &base, const PackedFloat32Array &biome, const PackedFloat32Array &ridge_v,
		const PackedFloat64Array &plateaus, int p_n, double mh, double ph, double mount_k) {
	PackedFloat32Array out;
	out.resize(int64_t(p_n) * p_n);
	float *hh = out.ptrw();
	const float *no = base.ptr(), *bi = biome.ptr(), *ri = ridge_v.ptr();
	const double *pl = plateaus.ptr();
	const int np = int(plateaus.size() / 5);
	for (int iz = 0; iz < p_n; iz++) {
		const double z = iz - mh;
		for (int ix = 0; ix < p_n; ix++) {
			const double x = ix - mh;
			double h = sample(no, x / 95.0, z / 95.0) * 13.0 + sample(no, x / 34.0 + 50.0, z / 34.0 + 50.0) * 4.5 + sample(no, x / 11.0 + 100.0, z / 11.0 + 100.0) * 0.8;
			const double mask = sstep(0.05, 0.4, sample(ri, x / 170.0 + 9.0, z / 170.0 - 4.0));
			if (mask > 0.0) {
				const double rn = 1.0 - std::fabs(sample(ri, x / 62.0, z / 62.0));
				h += rn * rn * rn * mount_k * mask;
			}
			const double rv = 1.0 - std::fabs(sample(no, x / 58.0 + 200.0, z / 58.0 - 70.0));
			const double rav = sstep(-0.1, 0.3, sample(ri, x / 140.0 - 30.0, z / 140.0 + 60.0));
			h -= sstep(0.9, 0.985, rv) * 9.0 * rav;
			for (int k = 0; k < np; k++) {
				const double *m = pl + k * 5; // x, z, r, h, ramp
				const double dx = x - m[0], dz = z - m[1], mr = m[2];
				if (std::fabs(dx) > mr * 2.0 || std::fabs(dz) > mr * 2.0) continue;
				const double d = std::sqrt(dx * dx + dz * dz);
				double da = std::fmod(std::fabs(std::atan2(dz, dx) - m[4]), TAU_);
				if (da > PI_) da = TAU_ - da;
				const double outer = mr * (1.0 + sstep(0.42, 0.18, da) * 1.1);
				const double inner = mr * 0.86;
				const double top = m[3] + sample(no, x / 9.0 + 300.0, z / 9.0) * 0.35;
				const double q = 1.0 - sstep(inner, outer, d);
				if (q > 0.0) h = std::fmax(h, h * (1.0 - q) + (h * 0.3 + top) * q);
			}
			const double sw = swamp(bi, x, z);
			if (sw > 0.0) h = h * (1.0 - sw * 0.75) - sw * 3.2;
			h *= sstep(12, 55, std::sqrt(x * x + z * z));
			h += sstep(ph - 45, mh, std::fmax(std::fabs(x), std::fabs(z))) * 38.0;
			hh[iz * p_n + ix] = float(h);
		}
	}
	return out;
}

Array HordeMove::terrain_tile(const PackedFloat32Array &p_heights, int p_n, const PackedFloat32Array &biome, double mh, double ph, int layout, bool abyss,
		const PackedColorArray &pal, int seg, int tile_seg, int tx, int tz) {
	heights = p_heights;
	n = p_n;
	map_half = mh;
	const float *bi = biome.ptr();
	const Color *bc = pal.ptr(); // cemitério, floresta, pântano, ruínas, borda
	const int n1 = tile_seg + 1;
	const double step = mh * 2.0 / seg;
	PackedVector3Array verts, norms;
	PackedColorArray cols;
	PackedFloat32Array custom;
	verts.resize(n1 * n1);
	norms.resize(n1 * n1);
	cols.resize(n1 * n1);
	custom.resize(n1 * n1 * 4);
	Vector3 *v = verts.ptrw(), *nn = norms.ptrw();
	Color *cc = cols.ptrw();
	float *cu = custom.ptrw();
	for (int iz = 0, o = 0; iz < n1; iz++) {
		for (int ix = 0; ix < n1; ix++, o++) {
			const int gxi = tx * tile_seg + ix, gzi = tz * tile_seg + iz;
			const double x = -mh + gxi * step, z = -mh + gzi * step;
			const double h = height(x, z);
			const double gx = height(x + 0.5, z) - height(x - 0.5, z);
			const double gz = height(x, z + 0.5) - height(x, z - 0.5);
			v[o] = Vector3(x, h, z);
			nn[o] = Vector3(-gx, 1.0, -gz).normalized();
			const double slope = std::sqrt(gx * gx + gz * gz);
			int b = 0;
			if (layout != 0) b = layout == 1 ? 3 : 0;
			else if (std::sqrt(x * x + z * z) >= 45.0) {
				const double a = sample(bi, x / 110.0 + 7.0, z / 110.0 + 3.0);
				b = a < -0.25 ? 2 : (a > 0.18 ? 1 : (sample(bi, x / 80.0 + 40.0, z / 80.0 + 11.0) > -0.05 ? 0 : 3));
			}
			Color c = bc[b];
			const double border = std::fmax(std::fabs(x), std::fabs(z));
			if (border > ph - 10.0) c = c.lerp(bc[4], std::fmin(1.0, (border - ph + 10.0) / 30.0));
			const int64_t gi = int64_t(gzi) * (seg + 1) + gxi;
			const double speck = 0.88 + double((gi * 2654435761LL) % 1000) / 1000.0 * 0.24;
			cc[o] = Color(c.r * speck, c.g * speck, c.b * speck);
			const double blotch = std::sin(x * 0.05 + 3.0) * std::sin(z * 0.06 - 1.0);
			cu[o * 4] = std::fmin(1.0, std::fmax(0.0, (slope - 0.45) * 2.2) + std::fmax(0.0, (h - 18.0) / 10.0));
			cu[o * 4 + 1] = std::fmin(1.0, swamp(bi, x, z) * 1.3 + std::fmax(0.0, (-2.0 - h) / 3.0));
			cu[o * 4 + 2] = abyss ? 0.85 : std::fmin(1.0, (b == 3 ? 0.7 : 0.0) + std::fmax(0.0, (blotch - 0.6) * 2.5));
			cu[o * 4 + 3] = 0.0;
		}
	}
	Array out;
	out.push_back(verts);
	out.push_back(norms);
	out.push_back(cols);
	out.push_back(custom);
	return out;
}
