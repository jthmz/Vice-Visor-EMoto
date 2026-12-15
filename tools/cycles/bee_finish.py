"""Vice Visor studio finishes. Blender 4.5, Cycles, metric factory rigs.

Call finish(obj, "LBX") or finish(obj, "Ultra") once per glTF mesh.
Shared finishes remain editable by name in the material browser. Textures
use object space in metres and need no images, UVs or scene dependencies.
"""
import math


def _rgba(code):
    def linear(byte):
        s = byte / 255
        return s / 12.92 if s <= .04045 else ((s + .055) / 1.055) ** 2.4
    return tuple(linear(v) for v in bytes.fromhex(code)) + (1.,)


# Display names, sRGB swatch, metal, base roughness, clear coat, treatment.
_PALETTE = {
    "tread": ("Knobbies", "292724", 0, .76, 0, "tire"),
    "tire": ("Sidewall", "212125", 0, .56, 0, "tire"),
    "rim": ("Obsidian rim", "30323b", .76, .235, .45, ""),
    "hub": ("Satin hub", "acb4bc", .91, .31, .08, "satin"),
    "wire": ("Drawn spokes", "cbd1d7", .96, .235, .03, ""),
    "disc": ("Ground rotor", "bcc1c7", .96, .29, 0, "lathe"),
    "caliper": ("Titanium caliper", "696b72", .61, .31, .25, "cast"),
    "steel": ("Blued steel", "737782", .9, .34, .06, "satin"),
    "silver": ("Machined alloy", "b8bec6", .91, .28, .07, "satin"),
    "chrome": ("Hard chrome", "e1e5ec", 1, .135, 0, ""),
    "chain": ("Oiled chain", "c5aa7f", .94, .31, .08, "satin"),
    "gold": ("Honey anodized fork", "e1a14b", .87, .235, .32, "satin"),
    "black_fork": ("Onyx anodized fork", "343844", .81, .22, .34, "satin"),
    "motor": ("Cast motor case", "575b64", .69, .39, .12, "cast"),
    "frame": ("Graphite powder coat", "484d58", .59, .325, .22, "cast"),
    "brass": ("Warm alloy", "bda380", .86, .29, .15, "satin"),
    "copper": ("Copper winding", "de7c40", .95, .26, .2, ""),
    "sleeve": ("HV sleeve", "df5a16", 0, .39, .08, ""),
    "black": ("Injection molded trim", "1b1d23", 0, .46, .06, "poly"),
    "rubber": ("Seal rubber", "19191d", 0, .57, 0, "poly"),
    "grip": ("Knurled rubber", "202124", 0, .59, 0, "grip"),
    "seat": ("Ribbed gripper seat", "29272b", 0, .62, 0, "leather"),
    "paint": ("Midnight enamel", "272a34", .23, .285, .53, "paint"),
    "white": ("Glacier pearl", "edece7", .105, .275, .55, "pearl"),
    "yellow": ("Voltage yellow", "ffdc17", .055, .27, .52, "paint"),
    "ink": ("Ceramic transfer", "dcdee1", 0, .36, .2, ""),
    "screen": ("Dark instrument glass", "101e23", .23, .15, .65, ""),
    "smoke": ("Smoke lens", "454e60", .3, .185, .67, ""),
    "led": ("Headlamp diffuser", "e2f2ff", .06, .175, .61, "lamp"),
    "red": ("Ruby tail lens", "c21020", .05, .185, .68, "lamp"),
    "amber": ("Amber reflector", "ed6d0e", .12, .205, .65, "lamp"),
}


def _role(name, ultra):
    n = name.lower().split(".")[0]
    if n.startswith(("vv_", "detail_")):
        key = n.rsplit("_", 1)[-1]
        return {"graphite": "frame", "vinyl": "paint", "pale": "brass",
                "accent": "yellow", "signal": "yellow", "shoe": "rubber"}.get(key, key)
    if "_tires_" in n:
        return "tread" if n.endswith(("_i0", "_i2")) else "tire"
    if "_forkupper_" in n:
        return "black_fork" if ultra else "gold"
    if "_motor_alloy" in n:
        return "brass" if ultra else "frame"
    if "_plastics_plastic_" in n:
        return "white" if ultra else "paint"
    for sub, role in (
        ("_seat_seat_seat_", "seat"), ("_grips_grip_", "grip"),
        ("_spoke_", "wire"), ("_brake-rotors_steel_", "disc"),
        ("_wheels_alloy_", "hub"), ("_rim_", "rim"),
        ("_caliper_", "caliper"), ("_screen_", "screen"), ("_lensrear_", "red"),
        ("_batteryglow_", "yellow"), ("_accent_", "yellow"), ("_graphic_", "yellow"),
        ("_wiring-harness_copper_", "sleeve"), ("_copper_", "copper"),
        ("_motor_motor_", "motor"), ("_controller_controller_", "motor"),
        ("_chain_chain_", "chain"), ("_chrome_", "chrome"), ("_steel_", "steel"),
        ("_handlebars_alloy_", "black_fork"), ("_alloy_", "silver"),
        ("_frame_frame_", "frame"), ("_rubber_", "rubber"),
        ("_ink_", "ink"), ("_battery_battery_", "paint"),
        ("_handguards_", "paint"), ("_plastics_", "black"),
    ):
        if sub in n:
            return role
    return "black"


_LAMP_STRENGTH = {"led": 2.5, "red": .58, "amber": .12}


def _coat_roughness(treatment):
    return .135 if treatment == "lamp" else .19


def gltf_material(name, bike_id, double_sided=False):
    """Share the constant studio swatches with glTF tools outside Blender."""
    if bike_id not in ("LBX", "Ultra"):
        raise ValueError("Expected LBX or Ultra for the studio palette")
    role = _role(name, bike_id == "Ultra")
    if role not in _PALETTE:
        role = "black"
    title, code, metal, roughness, coat, treatment = _PALETTE[role]
    color = list(_rgba(code))
    material = {
        "name": f"{bike_id} {title}" + (" TwoSided" if double_sided else ""),
        "pbrMetallicRoughness": {"baseColorFactor": color, "metallicFactor": metal,
                                "roughnessFactor": roughness},
        "doubleSided": double_sided,
        "extras": {"studioRole": role, "studioTreatment": treatment},
    }
    if coat:
        material["extensions"] = {"KHR_materials_clearcoat": {
            "clearcoatFactor": coat, "clearcoatRoughnessFactor": _coat_roughness(treatment)}}
    if treatment == "lamp":
        strength = _LAMP_STRENGTH[role]
        # Keep the hue in core glTF's [0, 1] range without another extension.
        material["emissiveFactor"] = [v * min(1., strength) for v in color[:3]]
        material["extras"]["studioEmissionStrength"] = strength
    return material


def _surface(role, material):
    title, code, metal, roughness, coat, treatment = _PALETTE[role]
    material.use_nodes = True
    material.diffuse_color = _rgba(code)
    material.metallic = metal
    material.roughness = roughness
    graph = material.node_tree
    graph.nodes.clear()
    link = graph.links.new

    def node(kind, x, y, label):
        n = graph.nodes.new("ShaderNode" + kind)
        n.location = (x, y)
        n.label = label
        return n

    def op(kind, a, b, x, y, title):
        m = node("Math", x, y, title)
        m.operation = kind
        link(a, m.inputs[0])
        m.inputs[1].default_value = b
        return m.outputs[0]

    bsdf = node("BsdfPrincipled", 420, 350, title)
    bsdf.width = 250
    inputs = bsdf.inputs
    for name, value in (("Base Color", _rgba(code)), ("Metallic", metal),
                        ("Roughness", roughness), ("Coat Weight", coat),
                        ("Coat Roughness", _coat_roughness(treatment)),
                        ("IOR", 1.47)):
        inputs[name].default_value = value
    out = node("OutputMaterial", 780, 350, "Cycles surface")
    link(bsdf.outputs[0], out.inputs["Surface"])
    if role in ("tire", "tread", "seat", "grip", "rubber"):
        inputs["Specular IOR Level"].default_value = .31
    if treatment == "lamp":
        inputs["Emission Color"].default_value = _rgba(code)
        inputs["Emission Strength"].default_value = _LAMP_STRENGTH[role]
    if not treatment or treatment == "lamp":
        return

    coord = node("TexCoord", -1430, 150, "Model coordinates in metres")
    vector = coord.outputs["Object"]
    if treatment == "pearl":
        layer = node("LayerWeight", -540, 680, "Clear pearl flop")
        shade = node("MixRGB", -210, 680, "Cool grazing tint")
        shade.inputs[1].default_value = _rgba(code)
        shade.inputs[2].default_value = _rgba("c4d4e4")
        link(layer.outputs["Facing"], shade.inputs[0])
        link(shade.outputs[0], inputs["Base Color"])
    if treatment == "lathe":
        # Generated coordinates centre the rotor regardless of the axle.
        # Wheel axis is local X after the glTF basis conversion.
        remap = node("VectorMath", -1170, 160, "Disc centre")
        remap.operation = "SUBTRACT"
        remap.inputs[1].default_value = (.5, .5, .5)
        link(coord.outputs["Generated"], remap.inputs[0])
        ring = node("TexWave", -910, 160, "Turned braking track")
        ring.wave_type = "RINGS"
        ring.rings_direction = "X"
        ring.inputs["Scale"].default_value = 32
        link(remap.outputs[0], ring.inputs["Vector"])
        grain = ring.outputs["Fac"]
    else:
        grain = node("TexNoise", -950, 160, "Mould grain" if not metal else "Surface grain")
        grain.inputs["Scale"].default_value = {
            "leather": 615, "tire": 200, "satin": 235, "cast": 565,
            "paint": 77, "pearl": 610, "poly": 460, "grip": 650
        }[treatment]
        grain.inputs["Detail"].default_value = 2
        grain.inputs["Roughness"].default_value = .62
        link(vector, grain.inputs["Vector"])
        grain = grain.outputs["Fac"]
    width = {"tire": .15, "cast": .11, "leather": .135, "lathe": .059,
             "satin": .095, "grip": .105}.get(treatment, .043)
    satin = node("MapRange", -220, 260, "Micro roughness")
    satin.inputs["To Min"].default_value = roughness - width / 2
    satin.inputs["To Max"].default_value = roughness + width / 2
    link(grain, satin.inputs[0])
    link(satin.outputs[0], inputs["Roughness"])
    depth = {"leather": .00024, "grip": .00016, "tire": .000125,
             "cast": .000065, "poly": .000049}.get(treatment)
    if depth is None:
        return
    if treatment in ("leather", "grip"):
        # Shading only. The saddle has gently swept ribs transverse to the
        # bike and grips use a much tighter pitch along the handlebar.
        xyz = node("SeparateXYZ", -1200, -360, "Local axes")
        link(vector, xyz.inputs[0])
        if treatment == "leather":
            inputs["Sheen Weight"].default_value = .105
            inputs["Sheen Roughness"].default_value = .68
            sweep = op("ABSOLUTE", xyz.outputs["X"], 0, -995, -585, "Centre seam")
            sweep = op("MULTIPLY", sweep, .17, -800, -585, "Swept edges")
            u = node("Math", -585, -390, "Upholstery")
            u.operation = "ADD"
            link(xyz.outputs["Y"], u.inputs[0])
            link(sweep, u.inputs[1])
            axis, pitch = u.outputs[0], .049
        else:
            axis, pitch = xyz.outputs["X"], .003
        waves = op("MULTIPLY", axis, math.tau/pitch, -385, -390, "Pitch")
        waves = op("SINE", waves, 0, -190, -390, "Profile")
        waves = op("MAXIMUM", waves, 0, 5, -390, "Raised strip")
        waves = op("POWER", waves, 4, 200, -390, "Soft shoulders")
        back = node("Bump", 410, -560, "Embossed ribs")
        back.inputs["Distance"].default_value = .00115 if treatment == "leather" else .000078
        back.inputs["Strength"].default_value = .79
        link(waves, back.inputs["Height"])
    bump = node("Bump", 90, -25, "Fine texture")
    bump.inputs["Distance"].default_value = depth
    bump.inputs["Strength"].default_value = .47
    link(grain, bump.inputs["Height"])
    if treatment in ("leather", "grip"):
        link(back.outputs[0], bump.inputs["Normal"])
    link(bump.outputs[0], inputs["Normal"])


def finish(bpy_obj, bike_id):
    """Bind a reusable surface without changing mesh coordinates or normals."""
    import bpy

    if bike_id not in ("LBX", "Ultra") or bpy_obj.type != "MESH":
        raise ValueError("Expected an LBX or Ultra mesh")
    role = _role(bpy_obj.name, bike_id == "Ultra")
    key = "VV / " + bike_id + " / " + _PALETTE[role][0]
    mat = bpy.data.materials.get(key)
    if mat is None:
        mat = bpy.data.materials.new(key)
        _surface(role, mat)
    if bpy_obj.material_slots:
        for slot in bpy_obj.material_slots:
            slot.link = "OBJECT"
            slot.material = mat
    else:
        bpy_obj.data.materials.append(mat)
    return mat
