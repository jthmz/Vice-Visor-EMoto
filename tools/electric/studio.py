"""Build an editable Volta studio file with Blender 4.5. Run in background only."""

import argparse
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector


def blender(p):
    return Vector((p[0], -p[2], p[1]))


def setup(source):
    if not bpy.app.background:
        raise RuntimeError("Use Blender in background mode with factory startup")
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    # The studio can use a private input without its original generator.
    # Same axle and steering locations as pack-volta.cjs, in glTF metres.
    LANDMARKS = {
        "front": (0, .2974285714285714, .630),
        "rear": (0, .2914285714285714, -.630),
        "steerTop": (0, .9214285714285714, .2908922862857143),
        "steerBottom": (0, .7842135667035627, .3608068232456045),
    }
    from tevy import CREDIT
    from model import linear
    with source.open("rb") as f:
        header = f.read(20)
        doc = json.loads(f.read(int.from_bytes(header[12:16],"little")))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1408, 880
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.use_stamp_filename = False
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.world = bpy.data.worlds.new("Cool fill")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (.32,.39,.52,1)
    bg.inputs[1].default_value = .52

    bpy.ops.import_scene.gltf(filepath=str(source))
    objects = list(scene.objects)
    if len(objects) != len(doc["nodes"]):
        raise ValueError("Unexpected imported scene")
    # These pivots let a reviewer spin both wheels along local X and
    # steer about local Z. The front hub follows the steering parent.
    pivots = {}
    top = blender(LANDMARKS["steerTop"])
    bottom = blender(LANDMARKS["steerBottom"])
    for role, pos in (("body", Vector((0,0,0))), ("steer",(top+bottom)/2),
                      ("fw",blender(LANDMARKS["front"])), ("rw",blender(LANDMARKS["rear"]))):
        empty = bpy.data.objects.new("Volta 72 / " + role, None)
        scene.collection.objects.link(empty)
        empty.empty_display_size = .065
        empty.location = pos
        if role == "steer":
            empty.rotation_euler = (top-bottom).to_track_quat("Z","Y").to_euler()
        if role != "body":
            empty.parent = pivots["steer" if role == "fw" else "body"]
            empty.matrix_parent_inverse = empty.parent.matrix_world.inverted()
        else:
            empty["running_gear"] = CREDIT
        pivots[role] = empty
        bpy.context.view_layer.update()
    # Wheel hardware uses the same human-readable names at both ends.
    # The glTF extras survive Blender's automatic .001 name suffixes.
    for obj in objects:
        obj.parent = pivots[obj["assembly"]]
        obj.matrix_parent_inverse = obj.parent.matrix_world.inverted()
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        nodes = mat.node_tree.nodes
        shader = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
        if shader is None:
            continue
        if mat.name in ("Midnight Atlantic", "Ivory", "Tangerine", "Lagoon", "Deep tide"):
            shader.inputs["Coat Weight"].default_value = .37
            shader.inputs["Coat Roughness"].default_value = .19
        if mat.name in ("Daylight", "Tail"):
            shader.inputs["Emission Strength"].default_value = 4.2
        if mat.name in ("Tread","Sidewall","Seat","Grip rubber","Black anodized"):
            noise = nodes.new("ShaderNodeTexNoise")
            noise.location = (-610,-160)
            noise.inputs["Scale"].default_value = 165 if mat.name == "Seat" else 215
            noise.inputs["Detail"].default_value = 3
            bump = nodes.new("ShaderNodeBump")
            bump.location = (-305,-160)
            bump.inputs["Strength"].default_value = .26
            bump.inputs["Distance"].default_value = .0008
            mat.node_tree.links.new(noise.outputs["Fac"],bump.inputs["Height"])
            mat.node_tree.links.new(bump.outputs["Normal"],shader.inputs["Normal"])

    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.00025))
    floor = bpy.context.object
    floor.name = "Stone floor"
    material = bpy.data.materials.new("Slate")
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = linear("69747a") + [1.]
    shader.inputs["Roughness"].default_value = .35
    floor.data.materials.append(material)
    target = Vector((0,0,.526))

    def place(obj, xyz):
        scene.collection.objects.link(obj)
        obj.location = xyz
        obj.rotation_euler = (target - Vector(xyz)).to_track_quat("-Z","Y").to_euler()

    def area(name, position, color, power, width, height):
        data = bpy.data.lights.new(name,"AREA")
        data.energy = power
        data.color = color
        data.shape = "RECTANGLE"
        data.size, data.size_y = width,height
        place(bpy.data.objects.new(name, data), position)

    area("Canopy", (-1.1,-1.8,3.3), (1,.93,.81), 285, 2.4,1.6)
    area("Trailing edge", (1.4,1.5,2.25), (.64,.84,1), 335, 1.4,.5)
    area("Warm strip", (-.4,2.3,1.6), (1,.63,.36), 96,1.9,.24)
    area("Drive cover", (-2.7,.18,1.2), (.86,.94,1), 115,1.6,1.4)
    for name, location in (("A • Drive",(-3.23,-1.36,1.28)),("B • Chain",(3.24,-1.21,1.20))):
        camera = bpy.data.cameras.new(name)
        camera.lens = 56
        obj = bpy.data.objects.new(name,camera)
        place(obj,location)
        if name.startswith("A"):
            scene.camera = obj
    bpy.ops.object.select_all(action="DESELECT")
    return scene


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--draft", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    output = args.out.resolve()
    if output.is_relative_to(Path(__file__).resolve().parents[2]):
        parser.error("Use a new directory outside the repository")
    scene = setup(args.source.resolve(strict=True))
    output.mkdir(exist_ok=False)
    scene.render.filepath = "//Volta-72.png"
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "Volta-72.blend"))
    if args.draft:
        scene.cycles.samples = 3
        scene.render.resolution_x, scene.render.resolution_y = 672,420
        scene.render.filepath = str(output / "draft.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
