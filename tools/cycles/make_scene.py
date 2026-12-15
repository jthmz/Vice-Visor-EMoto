"""Build an editable two-bike reference scene in a fresh Blender background session."""

import argparse
from pathlib import Path
import sys

import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "unreal"))
from bee_finish import finish
from bee_studio import setup
from stage import inspection_mesh


def main(args):
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError("Run in background with factory startup and no .blend open")
    output = args.out.resolve()
    if output.exists() or output.is_relative_to(HERE.parents[1]):
        raise ValueError("Choose a new output directory outside the source checkout")
    sources = {}
    for bike in ("LBX", "Ultra"):
        path = args.models.resolve() / f"{bike}-studio-fit.glb"
        if not 0 < path.stat().st_size <= 32 * 1024**2:
            raise ValueError("Unexpected model size")
        # Same baked single-buffer geometry contract as the Unreal stage.
        _, info = inspection_mesh(path.read_bytes(), bike)
        sources[bike] = path, info["triangles"]

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "Vice Visor • Electric Division"
    scene.unit_settings.system = 'METRIC'
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    bikes = []
    for key, (source, expected) in sources.items():
        other = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(source), merge_vertices=False, import_shading='NORMALS')
        meshes = [o for o in bpy.data.objects if o not in other and o.type == 'MESH']
        count = sum(len(obj.data.polygons) for obj in meshes)
        if count != expected:
            raise ValueError(f"{key} expected {expected} triangles but read {count}")
        group = bpy.data.collections.new(key)
        scene.collection.children.link(group)
        root = bpy.data.objects.new(key + " • position", None)
        group.objects.link(root)
        bikes.append(root)
        low = min((obj.matrix_world @ v.co).z for obj in meshes for v in obj.data.vertices)
        for obj in meshes:
            world = obj.matrix_world.copy()
            world.translation.z -= low
            for previous in tuple(obj.users_collection):
                previous.objects.unlink(obj)
            group.objects.link(obj)
            obj.parent = root
            obj.matrix_world = world
            if args.finishes:
                finish(obj, key)
            obj.name = key + " / " + obj.name
        print(f"{key}  {count:,} triangles  floor correction {-low * 1000:.2f} mm")
    setup(scene, bikes)
    if not scene.camera or len([o for o in scene.objects if o.type == 'LIGHT']) != 7:
        raise RuntimeError("Missing camera or light")
    for root in bikes:
        bottom = min((o.matrix_world @ v.co).z for o in root.children for v in o.data.vertices)
        if abs(bottom) > .0001:
            raise ValueError(f"{root.name} is off the floor")
    bpy.ops.object.select_all(action='DESELECT')
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            viewport = area.spaces.active
            viewport.region_3d.view_perspective = 'CAMERA'
            viewport.overlay.show_overlays = False
            viewport.shading.color_type = 'MATERIAL'
    scene.render.filepath = "//Electric Division.png"
    output.mkdir(parents=True, exist_ok=False)
    result = bpy.ops.wm.save_as_mainfile(filepath=str(output / "Electric Division.blend"), compress=True)
    if 'FINISHED' not in result:
        raise RuntimeError("Scene could not be saved")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--finishes", action="store_true")
    main(parser.parse_args(sys.argv[sys.argv.index("--")+1:]))
