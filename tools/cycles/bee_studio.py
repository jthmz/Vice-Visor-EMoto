"""Two-bike studio, with a continuous satin cove and physically lit split backdrop."""
import math
import bpy
from mathutils import Vector


def setup(sc, bikes):
    if len(bikes) != 2:
        raise ValueError('Expected Light and Ultra in that order')
    room = bpy.data.collections.new('Studio   /   Sundown')
    sc.collection.children.link(room)
    def link(name, data, xyz=(0,0,0), target=None):
        ob = bpy.data.objects.new(name, data)
        room.objects.link(ob)
        ob.location = xyz
        if target is not None:
            ob.rotation_euler = (Vector(target)-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
        return ob

    for bike, pos, turn in zip(bikes, ((.62, -.955, 0), (-.72,.935,0)), (35,-14)):
        bike.location = pos
        bike.rotation_euler = (0,0,math.radians(turn))
    cam = bpy.data.cameras.new('Telephoto')
    cam.lens = 115
    cam.sensor_width = 36
    cam.dof.use_dof = False
    sc.camera = link('Cover  /  both drives', cam, (12.87,0,4.04), (0,0,.55))
    sc.render.resolution_x = 1560
    sc.render.resolution_y = 990
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = -.65
    world = bpy.data.worlds.new('Neutral overhead')
    sc.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.56,.61,.72,1.)
    world.node_tree.nodes['Background'].inputs[1].default_value = .17

    # Curve a seamless floor up behind the bikes. A low clear coat picks up subtle reflections.
    profile = [(8,0),(-2.12,0)]
    for i in range(1,65):
        t = i * math.pi/128
        profile.append((-2.12-1.38*math.sin(t),1.38*(1-math.cos(t))))
    profile.append((-3.5,10))
    coords = [(x,y,z) for x,z in profile for y in (-14,14)]
    faces = [(i,i+1,i+3,i+2) for i in range(0,len(coords)-2,2)]
    data = bpy.data.meshes.new('Continuous radius cove')
    data.from_pydata(coords,[],faces)
    data.update()
    for f in data.polygons: f.use_smooth = True
    cyc = link('Satin floor and sweep', data)
    mat = bpy.data.materials.new('Graphite lacquer')
    mat.use_nodes = True
    p = mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (.044,.046,.059,1.)
    p.inputs['Roughness'].default_value = .341
    p.inputs['Coat Weight'].default_value = .29
    p.inputs['Coat Roughness'].default_value = .165
    cyc.data.materials.append(mat)

    def box(name, at, target, power, rgb, dims, spread=155):
        l = bpy.data.lights.new(name, 'AREA')
        l.shape = 'RECTANGLE'
        l.size,l.size_y = dims
        l.energy = power
        l.color = rgb
        l.spread = math.radians(spread)
        return link(name, l, at, target)
    box('01  /  warm key', (3.3,-3.1,4.8), (0,-.1,.6), 550, (1,.88,.76), (3.8,1.7))
    box('02  /  window', (2.4,3.5,2.7), (0,.3,.45), 260, (.72,.84,1), (2.35,3.3))
    box('03  /  overhead blade', (1.35,-.1,5.7), (0,0,.4), 510, (.9,.95,1), (4.8,1.85))
    box('04  /  copper edge', (-1.5,-3.7,2.5), (.6,-1,.6), 360, (1,.31,.135), (.55,3.8))
    box('05  /  ice edge', (-2.3,3.7,2.4), (-.1,1,.5), 350, (.13,.68,1), (.5,3.6))
    box('06  /  peach bounce', (-1,-2.7,2.4), (-3.5,-2,.8), 670, (1,.145,.07), (2.5,1.6),110)
    box('07  /  lagoon bounce', (-1,2.8,2.1), (-3.5,2.2,.95), 740, (.025,.53,1), (3.2,1.8),112)
    bpy.context.view_layer.update()
    return sc.camera
