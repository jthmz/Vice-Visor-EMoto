"""Geometry and material checks shared by the private stage and its offline tests."""
from math import atan2, degrees, hypot, isfinite

BIKES = (
    ("LBX", "Light_Bee_X", "Light Bee X", -118.0),
    ("Ultra", "Ultra_Bee", "Ultra Bee", 118.0),
)


def fit_stage(measured_xyz, source_xyz):
    """Return uniform scale and yaw correction for a Z-up editor, in cm."""
    x, y, z = measured_xyz
    width, height, length = source_xyz   # source axes X, Y up, Z forward
    if not all(isfinite(v) and v > 0 for v in (x, y, z, width, height, length)):
        raise ValueError("Empty or invalid bike bounds")
    if not (40 < width < 130 and 70 < height < 170 and 145 < length < 260):
        raise ValueError("Expected a full motorcycle expressed in meters")
    # Match known unit conversions only. Fitting arbitrary imports to a target
    # length would conceal a flipped up axis, omitted wheels or bad transforms.
    for factor in (1.0, 100.0, 0.01):
        dims = (min(x, y), z, max(x, y))
        if all(abs(value * factor - target) < 0.5 for value, target in zip(dims, source_xyz)):
            return factor, (90.0 if y > x else 0.0)
    raise ValueError(f"Imported dimensions {measured_xyz} disagree with source {source_xyz}")


def grounded(target_x, center, extents):
    """Translate a newly spawned actor from the origin. No hover offset."""
    return target_x - center[0], -center[1], extents[2] - center[2]


def aim_angles(origin, target):
    """Unreal +X is forward. Return pitch, yaw in degrees."""
    x, y, z = (b - a for a, b in zip(origin, target))
    return degrees(atan2(z, hypot(x, y))), degrees(atan2(y, x))


def material_report(slots, source_base_colors):
    """Check material assignments. Unreal may share one material across many slots."""
    defaults = {"defaultmaterial", "worldgridmaterial", "basicshapematerial", "defaultwhitematerial"}
    assigned = []
    for index, slot in enumerate(slots):
        interface = slot.get_editor_property("material_interface")
        base = interface.get_base_material() if interface else None
        if not base:
            raise ValueError(f"Material slot {index} has no usable material")
        path = interface.get_path_name()
        for candidate in (path, base.get_path_name()):
            lower = candidate.casefold()
            if lower.startswith("/engine/") and lower.rsplit(".", 1)[-1] in defaults:
                raise ValueError(f"Material slot {index} uses an engine placeholder")
        assigned.append(path)
    unique = len(set(assigned))
    if not assigned or (source_base_colors > 1 and unique < 2):
        raise ValueError("Missing or collapsed material assignments. Check Interchange material import.")
    return {"usable_material_slots": len(assigned), "distinct_materials": unique,
            "source_base_colors": source_base_colors}
