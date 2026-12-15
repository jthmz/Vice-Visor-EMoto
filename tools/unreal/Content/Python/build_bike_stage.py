"""Run manually inside the private ViceBikeStudio editor after staging the GLBs."""
import hashlib
import json
from pathlib import Path

import unreal as ue
from bike_geometry import BIKES, aim_angles, fit_stage, grounded, material_report


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def xyz(v):
    return v.x, v.y, v.z


def look_at(position, target):
    pitch, yaw = aim_angles(position, target)
    return ue.Rotator(pitch=pitch, yaw=yaw, roll=0.)


def spawn(kind, label, location, target=None):
    actors = ue.get_editor_subsystem(ue.EditorActorSubsystem)
    position = ue.Vector(*location)
    rotation = look_at(location, target) if target else ue.Rotator()
    actor = actors.spawn_actor_from_class(kind, position, rotation)
    require(actor, f"Could not spawn {label}")
    actor.set_actor_label(label)
    return actor


def import_mesh(path, destination):
    task = ue.AssetImportTask()
    task.filename = str(path)
    task.destination_path = destination
    task.automated = True
    task.async_ = False
    task.replace_existing = False
    task.save = True
    ue.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    meshes = [obj for obj in task.get_objects() if isinstance(obj, ue.StaticMesh)]
    if not meshes:
        assets = ue.get_editor_subsystem(ue.EditorAssetSubsystem)
        loaded = [assets.load_asset(p) for p in assets.list_assets(destination, True, False)]
        meshes = [obj for obj in loaded if isinstance(obj, ue.StaticMesh)]
    require(len(meshes) == 1, f"{path.name} returned {len(meshes)} meshes. Check Interchange GLB support.")
    return meshes[0]


def rigid(label, mesh, position):
    actor = spawn(ue.StaticMeshActor, label, position)
    component = actor.static_mesh_component
    component.set_mobility(ue.ComponentMobility.MOVABLE)
    component.set_static_mesh(mesh)
    component.set_cast_shadow(True)
    return actor


def place_bike(label, mesh, x, reference):
    actor = rigid(label, mesh, (0, 0, 0))
    _, extents = actor.get_actor_bounds(False)
    scale, yaw = fit_stage([2*v for v in xyz(extents)], reference)
    actor.set_actor_scale3d(ue.Vector(scale, scale, scale))
    actor.set_actor_rotation(ue.Rotator(pitch=0, yaw=yaw, roll=0), False)
    center, extents = actor.get_actor_bounds(False)
    location = grounded(x, xyz(center), xyz(extents))
    actor.set_actor_location(ue.Vector(*location), False, False)
    center, extents = actor.get_actor_bounds(False)
    require(abs(center.z-extents.z) < .05 and abs(center.x-x) < .05 and abs(center.y) < .05,
            f"Placement failed for {label}")
    dimensions = [2*v for v in xyz(extents)]
    require(all(abs(a-b) < .5 for a, b in zip(dimensions, (reference[2], reference[0], reference[1]))),
            f"Scale check failed for {label}")
    return {"mesh": mesh.get_path_name(), "size_cm": dimensions, "actor_scale": scale,
            "yaw_degrees": yaw, "lowest_point_cm": center.z-extents.z}


def studio_material(folder):
    tools = ue.AssetToolsHelpers.get_asset_tools()
    mat = tools.create_asset("M_Slate", folder, ue.Material, ue.MaterialFactoryNew())
    require(mat, "Could not create the stage material")
    lib = ue.MaterialEditingLibrary
    color = lib.create_material_expression(mat, ue.MaterialExpressionConstant3Vector, -350, 0)
    color.set_editor_property("constant", ue.LinearColor(.078, .095, .129, 1))
    rough = lib.create_material_expression(mat, ue.MaterialExpressionConstant, -350, 180)
    rough.set_editor_property("r", .58)
    require(lib.connect_material_property(color, "", ue.MaterialProperty.MP_BASE_COLOR), "Base color failed")
    require(lib.connect_material_property(rough, "", ue.MaterialProperty.MP_ROUGHNESS), "Roughness failed")
    lib.recompile_material(mat)
    return mat


def light(label, pos, target, width, height, lumens, color, shadows):
    actor = spawn(ue.RectLight, label, pos, target)
    comp = actor.get_component_by_class(ue.RectLightComponent)
    comp.set_mobility(ue.ComponentMobility.MOVABLE)
    comp.set_intensity_units(ue.LightUnits.LUMENS)
    comp.set_intensity(lumens)
    comp.set_source_width(width)
    comp.set_source_height(height)
    comp.set_attenuation_radius(1200.)
    comp.set_light_color(ue.LinearColor(*color, 1.), False)
    comp.set_cast_shadows(shadows)


def dress(folder):
    cube = ue.load_asset("/Engine/BasicShapes/Cube.Cube")
    require(cube, "Missing engine cube")
    slate = studio_material(folder)
    for title, pos, scale in (
        ("Slate floor", (0, 0, -5), (15., 16., .1)),
        ("Backdrop", (0, 345, 295), (15., .1, 6.)),
    ):
        actor = rigid(title, cube, pos)
        actor.set_actor_scale3d(ue.Vector(*scale))
        actor.static_mesh_component.set_material(0, slate)
        if title == "Slate floor":
            center, extents = actor.get_actor_bounds(False)
            require(abs(center.z + extents.z) < .05, "Expected floor surface at zero")
    # One real-time shadow caster keeps the silhouette readable. Unshadowed
    # fill and edge lights keep the two bikes easy to compare on midrange GPUs.
    focus = (0, 0, 54)
    light("01 · Key", (-215,-215,365), focus, 280, 155, 18000, (1.,.955,.90), True)
    light("02 · Fill", (270,-195,205), focus, 210, 235, 5200, (.79,.90,1.), False)
    light("03 · Rim", (0,200,240), focus, 350, 42, 8600, (.46,.77,1.), False)
    # Face the backdrop, away from the paint. Keep the key neutral while
    # picking up the two studio colors in the wall and polished edges.
    light("04 · Coral wash", (-220,218,120), (-235,340,115), 220, 95, 5200, (1.,.20,.11), False)
    light("05 · Ice wash", (220,218,120), (235,340,115), 220, 95, 4400, (.09,.61,1.), False)
    for title, pos, aim, fov in (
        ("A · Pair", (0,-660,145), focus, 43),
        ("B · Light Bee X", (-280,-235,94), (-118,0,52), 50),
        ("C · Ultra Bee", (295,-245,106), (118,0,58), 50),
        ("D · Ground contact", (0,-445,23), (0,0,28), 59),
    ):
        camera = spawn(ue.CameraActor, title, pos, aim)
        camera.get_component_by_class(ue.CameraComponent).set_field_of_view(fov)
    editor = ue.get_editor_subsystem(ue.UnrealEditorSubsystem)
    eye = (0,-340,112)
    editor.set_level_viewport_camera_info(ue.Vector(*eye), look_at(eye, focus))


def main():
    project = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
    require((project / "ViceBikeStudio.uproject").is_file(), "Open the staged ViceBikeStudio project")
    private = project / "Private"
    require((private / "models.json").is_file(), "First prepare a private project with stage.py")
    manifest = json.loads((private / "models.json").read_text(encoding="utf-8"))
    for _, slug, _, _ in BIKES:
        source = private / f"{slug}.glb"
        require(hashlib.sha256(source.read_bytes()).hexdigest() == manifest[slug]["sha256"],
                f"Source mismatch for {slug}. Stage a fresh private project.")
    require(not ue.EditorLoadingAndSavingUtils.get_dirty_map_packages(),
            "Save open levels before creating a new review map.")
    assets = ue.get_editor_subsystem(ue.EditorAssetSubsystem)
    levels = ue.get_editor_subsystem(ue.LevelEditorSubsystem)
    # A fresh folder on each run protects artist edits and partial imports.
    candidates = (f"/Game/BeeStudio/Take_{i:03d}" for i in range(1,10000))
    folder = next(p for p in candidates if not assets.does_directory_exist(p))
    level = folder + "/TwinFloor"
    require(levels.new_level(level), f"Could not create {level}")
    report = {"level": level, "bikes": {}}
    for _, slug, label, x in BIKES:
        mesh = import_mesh(private / f"{slug}.glb", f"{folder}/{slug}")
        materials = material_report(mesh.get_editor_property("static_materials"),
                                    manifest[slug]["source_base_colors"])
        report["bikes"][slug] = place_bike(label, mesh, x, manifest[slug]["size_cm"])
        report["bikes"][slug].update(materials)
    dress(folder)
    require(levels.save_current_level(), f"Could not save {level}")
    require(assets.save_directory(folder, True, True), f"Check unsaved materials in {folder}")
    output = private / (folder.rsplit("/",1)[1] + ".json")
    output.write_text(json.dumps(report, indent=2)+"\n", encoding="utf-8")
    ue.log(f"Vice Visor review ready in {level} · {output.name}")


if __name__ == "__main__":
    main()
