// Núcleo em C++ do passo de movimento dos inimigos (mesmo cálculo de Enemies._move_enemies em
// GDScript e de moveEnemies em src/game/enemies.ts). Contas em double e armazenamento em float,
// como o GDScript faz com PackedFloat32Array, para dar exatamente o mesmo resultado.

#include "horde_move.h"

#include <godot_cpp/core/class_db.hpp>

#include <cmath>

using namespace godot;

namespace {
const int SEP_CAP = 24;
const int B_FLYER = 3;
const double FLY_HEIGHT = 2.4;

inline double clampd(double v, double lo, double hi) {
	return v < lo ? lo : (v > hi ? hi : v);
}
} // namespace

void HordeMove::_bind_methods() {
	ClassDB::bind_method(D_METHOD("set_terrain", "heights", "n", "map_half", "play_half", "grid_cell", "grid_cols", "grid_start", "grid_items", "obs"), &HordeMove::set_terrain);
	ClassDB::bind_method(D_METHOD("make_heights", "base", "biome", "ridge", "plateaus", "n", "map_half", "play_half", "mount_k"), &HordeMove::make_heights);
	ClassDB::bind_method(D_METHOD("terrain_tile", "heights", "n", "biome", "map_half", "play_half", "layout", "abyss", "pal", "seg", "tile_seg", "tx", "tz"), &HordeMove::terrain_tile);
	ClassDB::bind_method(D_METHOD("move", "count", "alive", "type", "beh", "moving", "move_vx", "move_vz", "x", "y", "z", "px", "pz", "radius", "kbx", "kbz", "facing", "phase", "h_head", "h_next", "params"), &HordeMove::move);
}

void HordeMove::set_terrain(const PackedFloat32Array &p_heights, int p_n, double p_map_half, double p_play_half, int p_grid_cell, int p_grid_cols,
		const PackedInt32Array &p_grid_start, const PackedInt32Array &p_grid_items, const PackedFloat64Array &p_obs) {
	heights = p_heights;
	n = p_n;
	map_half = p_map_half;
	play_half = p_play_half;
	grid_cell = p_grid_cell;
	grid_cols = p_grid_cols;
	grid_start = p_grid_start;
	grid_items = p_grid_items;
	obs = p_obs;
}

double HordeMove::height(double x, double z) const {
	const float *h = heights.ptr();
	const double hmax = n - 1.001;
	double fx = x + map_half;
	double fz = z + map_half;
	if (fx < 0.0) fx = 0.0;
	else if (fx > hmax) fx = hmax;
	if (fz < 0.0) fz = 0.0;
	else if (fz > hmax) fz = hmax;
	const int ix = int(fx);
	const int iz = int(fz);
	const double tx = fx - ix;
	const double tz = fz - iz;
	const int i = iz * n + ix;
	const double a = h[i];
	const double b = h[i + 1];
	const double c = h[i + n];
	const double d = h[i + n + 1];
	return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
}

bool HordeMove::push_out(double &x, double &z, double r) const {
	const int cx = int(std::floor((x + map_half) / double(grid_cell)));
	const int cz = int(std::floor((z + map_half) / double(grid_cell)));
	if (cx < 0 || cz < 0 || cx >= grid_cols || cz >= grid_cols) return false;
	const int c = cz * grid_cols + cx;
	const int *gs = grid_start.ptr();
	const int *gi = grid_items.ptr();
	const double *o = obs.ptr();
	bool hit = false;
	for (int k = gs[c]; k < gs[c + 1]; k++) {
		const int oi = gi[k] * 3;
		const double ox = o[oi], oz = o[oi + 1], orad = o[oi + 2];
		const double dx = x - ox;
		const double dz = z - oz;
		const double mn = orad + r;
		const double d2 = dx * dx + dz * dz;
		if (d2 >= mn * mn) continue;
		double d = std::sqrt(d2);
		if (d == 0.0) d = 0.0001;
		x = ox + (dx / d) * mn;
		z = oz + (dz / d) * mn;
		hit = true;
	}
	return hit;
}

Array HordeMove::move(int count, const PackedByteArray &alive, const PackedInt32Array &type, const PackedInt32Array &beh, const PackedByteArray &moving,
		const PackedFloat64Array &move_vx, const PackedFloat64Array &move_vz, PackedFloat32Array x, PackedFloat32Array y, PackedFloat32Array z,
		const PackedFloat32Array &px, const PackedFloat32Array &pz, const PackedFloat32Array &radius, PackedFloat32Array kbx, PackedFloat32Array kbz,
		PackedFloat32Array facing, const PackedFloat32Array &phase, const PackedInt32Array &h_head, const PackedInt32Array &h_next, const PackedFloat64Array &params) {
	const double h_minx = params[0], h_minz = params[1], h_inv = params[2];
	const int h_cols = int(params[3]), h_rows = int(params[4]);
	const double dt = params[5], kb_decay = params[6], climb = params[7], wtime = params[8];

	const uint8_t *al = alive.ptr();
	const int32_t *ty = type.ptr();
	const int32_t *bh = beh.ptr();
	const uint8_t *mv = moving.ptr();
	const double *wvx = move_vx.ptr();
	const double *wvz = move_vz.ptr();
	const float *epx = px.ptr();
	const float *epz = pz.ptr();
	const float *rad = radius.ptr();
	const float *ph = phase.ptr();
	const int32_t *hd = h_head.ptr();
	const int32_t *nx_ = h_next.ptr();
	float *ex = x.ptrw();
	float *ey = y.ptrw();
	float *ez = z.ptrw();
	float *kx = kbx.ptrw();
	float *kz = kbz.ptrw();
	float *fc = facing.ptrw();

	for (int i = 0; i < count; i++) {
		if (!mv[i] || !al[i]) continue;
		const bool flyer = bh[ty[i]] == B_FLYER;
		double vx = wvx[i];
		double vz = wvz[i];
		const double r = rad[i];
		const double xi = ex[i];
		const double zi = ez[i];
		// SpatialHash.query com limite de 24, fundido com a separação
		double sx = 0.0, sz = 0.0;
		const double qr = r * 2.0 + 0.6;
		const int qx0 = std::max(0, int(std::floor((xi - qr - h_minx) * h_inv)));
		const int qx1 = std::min(h_cols - 1, int(std::floor((xi + qr - h_minx) * h_inv)));
		int qz = std::max(0, int(std::floor((zi - qr - h_minz) * h_inv)));
		const int qz1 = std::min(h_rows - 1, int(std::floor((zi + qr - h_minz) * h_inv)));
		int seen = 0;
		for (; qz <= qz1 && seen < SEP_CAP; qz++) {
			for (int qc = qz * h_cols + qx0, qce = qz * h_cols + qx1; qc <= qce && seen < SEP_CAP; qc++) {
				for (int j = hd[qc]; j >= 0; j = nx_[j]) {
					if (seen >= SEP_CAP) break;
					seen++;
					if (j == i || !al[j]) continue;
					const double ox = xi - double(epx[j]);
					const double oz = zi - double(epz[j]);
					const double mn = r + double(rad[j]);
					const double d2 = ox * ox + oz * oz;
					if (d2 < mn * mn && d2 >= 1e-6) {
						const double d = std::sqrt(d2);
						const double push = (mn - d) / mn;
						sx += (ox / d) * push;
						sz += (oz / d) * push;
					}
				}
			}
		}
		vx += sx * 6.0 + double(kx[i]);
		vz += sz * 6.0 + double(kz[i]);
		kx[i] = float(double(kx[i]) * kb_decay);
		kz[i] = float(double(kz[i]) * kb_decay);

		double nx = xi + vx * dt;
		double nz = zi + vz * dt;
		if (!flyer) {
			const double sl = std::sqrt((nx - xi) * (nx - xi) + (nz - zi) * (nz - zi));
			if (sl > 1e-5) {
				const double h1 = height(nx, nz);
				const double h0 = height(xi, zi);
				if ((h1 - h0) / sl > 1.0) {
					nx = xi + (nx - xi) * climb;
					nz = zi + (nz - zi) * climb;
				}
			}
			push_out(nx, nz, r);
		}
		ex[i] = float(clampd(nx, -play_half, play_half));
		ez[i] = float(clampd(nz, -play_half, play_half));
		const double gh = height(double(ex[i]), double(ez[i]));
		ey[i] = float(flyer ? gh + FLY_HEIGHT + std::sin(wtime * 2.0 + double(ph[i])) * 0.4 : gh);
		if (vx * vx + vz * vz > 0.05) fc[i] = float(std::atan2(vx, vz));
	}
	Array out;
	out.push_back(x);
	out.push_back(y);
	out.push_back(z);
	out.push_back(kbx);
	out.push_back(kbz);
	out.push_back(facing);
	return out;
}
