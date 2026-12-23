#pragma once

#include <godot_cpp/classes/ref_counted.hpp>
#include <godot_cpp/variant/array.hpp>
#include <godot_cpp/variant/packed_byte_array.hpp>
#include <godot_cpp/variant/packed_float32_array.hpp>
#include <godot_cpp/variant/packed_float64_array.hpp>
#include <godot_cpp/variant/packed_color_array.hpp>
#include <godot_cpp/variant/packed_int32_array.hpp>
#include <godot_cpp/variant/packed_vector3_array.hpp>

namespace godot {

class HordeMove : public RefCounted {
	GDCLASS(HordeMove, RefCounted)

	PackedFloat32Array heights;
	int n = 0;
	double map_half = 0.0;
	double play_half = 0.0;
	int grid_cell = 10;
	int grid_cols = 0;
	PackedInt32Array grid_start;
	PackedInt32Array grid_items;
	PackedFloat64Array obs;

	double height(double x, double z) const;
	bool push_out(double &x, double &z, double r) const;

protected:
	static void _bind_methods();

public:
	void set_terrain(const PackedFloat32Array &p_heights, int p_n, double p_map_half, double p_play_half, int p_grid_cell, int p_grid_cols,
			const PackedInt32Array &p_grid_start, const PackedInt32Array &p_grid_items, const PackedFloat64Array &p_obs);
	// horde_terrain.cpp
	PackedFloat32Array make_heights(const PackedFloat32Array &base, const PackedFloat32Array &biome, const PackedFloat32Array &ridge_v,
			const PackedFloat64Array &plateaus, int p_n, double mh, double ph, double mount_k);
	Array terrain_tile(const PackedFloat32Array &p_heights, int p_n, const PackedFloat32Array &biome, double mh, double ph, int layout, bool abyss,
			const PackedColorArray &pal, int seg, int tile_seg, int tx, int tz);
	Array move(int count, const PackedByteArray &alive, const PackedInt32Array &type, const PackedInt32Array &beh, const PackedByteArray &moving,
			const PackedFloat64Array &move_vx, const PackedFloat64Array &move_vz, PackedFloat32Array x, PackedFloat32Array y, PackedFloat32Array z,
			const PackedFloat32Array &px, const PackedFloat32Array &pz, const PackedFloat32Array &radius, PackedFloat32Array kbx, PackedFloat32Array kbz,
			PackedFloat32Array facing, const PackedFloat32Array &phase, const PackedInt32Array &h_head, const PackedInt32Array &h_next, const PackedFloat64Array &params);
};

} // namespace godot
