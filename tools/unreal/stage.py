"""Prepare a new private content-only UE5 project from two fitted Blender GLBs."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import shutil
import struct
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "cycles"))
sys.path.insert(0, str(ROOT / "Content" / "Python"))
from bike_geometry import BIKES, fit_stage

TEMPLATE = (
    ".gitignore", "ViceBikeStudio.uproject", "Config/DefaultEngine.ini", "Open-BikeStudio.ps1",
    "Content/Python/bike_geometry.py", "Content/Python/build_bike_stage.py",
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def inspection_mesh(blob, label, *, finishes=False):
    """Repackage already-baked primitives into one mesh. Never bake or weld geometry."""
    require(28 <= len(blob) <= 32 * 1024**2, "Unexpected source size")
    magic, version, size, n, kind = struct.unpack_from("<4sIII4s", blob)
    require((magic, version, size, kind) == (b"glTF", 2, len(blob), b"JSON")
            and n % 4 == 0 and 28 + n <= size, "Expected GLB 2.0")
    doc = json.loads(blob[20:20+n])
    payload = blob[28+n:]
    require(struct.unpack_from("<I4s", blob, 20+n) == (len(payload), b"BIN\0")
            and doc["buffers"] == [{"byteLength": len(payload)}], "One embedded buffer required")
    for key in ("animations", "skins", "images", "textures", "cameras", "extensionsRequired"):
        require(not doc.get(key), f"Unsupported fitted model field {key}")
    require(set(doc.get("extensionsUsed", ())) <= {"KHR_materials_clearcoat"}, "Unknown material extensions")
    nodes = doc["nodes"]
    require(len(doc["scenes"]) == 1 and doc.get("scene", 0) == 0
            and sorted(doc["scenes"][0]["nodes"]) == list(range(len(nodes)))
            and sorted(a["mesh"] for a in nodes) == list(range(len(doc["meshes"]))),
            "Expected a flat, single-scene assembly")
    require({n["extras"]["assembly"] for n in nodes} == {"fw", "rw", "steer", "body"},
            "Expected both wheels, steering and frame")

    def accessor(index, vector):
        a = doc["accessors"][index]
        view = doc["bufferViews"][a["bufferView"]]
        fmt, typ, component = ("<3f", "VEC3", 5126) if vector else ("<H", "SCALAR", 5123)
        start = view.get("byteOffset", 0)
        length = view["byteLength"]
        require(not a.get("sparse") and a.get("byteOffset", 0) == 0 and a["count"] > 0
                and a["componentType"] == component and a["type"] == typ
                and view["buffer"] == 0 and 0 <= start <= start + length <= len(payload)
                and not view.get("byteStride") and length == a["count"] * struct.calcsize(fmt),
                "Expected tightly packed arrays from the fitted GLBs")
        return list(struct.iter_unpack(fmt, payload[start:start+length]))

    if finishes:
        from bee_finish import gltf_material
        bike = next((code for code, slug, _, _ in BIKES if label in (code, slug)), None)
        require(bike, "Select a known bike for the studio palette")
        slots, palette = {}, []
    lo = [math.inf] * 3
    hi = [-math.inf] * 3
    primitives, count, triangles = [], 0, 0
    pigments = set()
    for node in nodes:
        require(set(node) <= {"name", "extras", "mesh"}, "Bake node transforms before staging")
        mesh = doc["meshes"][node["mesh"]]
        require(len(mesh["primitives"]) == 1, "Expected single-primitive source nodes")
        p = mesh["primitives"][0]
        require(p.get("mode", 4) == 4 and not p.get("targets") and not p.get("extensions")
                and set(p["attributes"]) == {"POSITION", "NORMAL"}
                and 0 <= p["material"] < len(doc["materials"]), "Unsupported mesh layout")
        positions = accessor(p["attributes"]["POSITION"], True)
        normals = accessor(p["attributes"]["NORMAL"], True)
        indices = accessor(p["indices"], False)
        require(len(positions) == len(normals) and len(indices) % 3 == 0
                and max(indices)[0] < len(positions)
                and all(abs(math.hypot(*v)-1) < .001 for v in normals)
                and all(abs(t) < 4 for v in positions for t in v), "Bad mesh indices, normals or coordinates")
        for i, axis in enumerate(zip(*positions)):
            lo[i], hi[i] = min(lo[i], min(axis)), max(hi[i], max(axis))
        primitives.append(p)
        # A merged material slot is fine. A multicolored bike collapsing
        # into one default assignment should fail the editor-side check.
        original = doc["materials"][p["material"]]
        pbr = original.get("pbrMetallicRoughness", {})
        rgba = pbr.get("baseColorFactor", [1, 1, 1, 1])
        require(len(rgba) == 4 and all(0 <= v <= 1 for v in rgba), "Invalid base color")
        if finishes:
            # Classify before merging nodes. Shared source paints may span
            # several different parts, or be two-sided on only some panels.
            name = node.get("name")
            sided = original.get("doubleSided", False)
            require(isinstance(name, str) and name.strip(), "Studio finishes require named mesh nodes")
            require(isinstance(sided, bool), "Expected boolean doubleSided material flag")
            mat = gltf_material(name, bike, sided)
            key = (mat["extras"]["studioRole"], sided)
            if key not in slots:
                slots[key] = len(palette)
                palette.append(mat)
            p["material"] = slots[key]
            rgba = mat["pbrMetallicRoughness"]["baseColorFactor"]
        pigments.add(tuple(round(v * 255) for v in rgba[:3]))
        count += len(positions)
        triangles += len(indices)//3
    dimensions = [(b-a)*100 for a, b in zip(lo, hi)]
    fit_stage((dimensions[2], dimensions[0], dimensions[1]), dimensions)

    # Do not rely on Interchange's handling of 100+ sibling nodes or assume
    # imported filenames. One mesh, unchanged geometry, unique material names.
    doc["scenes"] = [{"nodes": [0]}]
    doc["nodes"] = [{"name": label, "mesh": 0}]
    doc["meshes"] = [{"name": label, "primitives": primitives}]
    if finishes:
        doc["materials"] = palette
        if any("extensions" in mat for mat in palette):
            doc["extensionsUsed"] = ["KHR_materials_clearcoat"]
        else:
            doc.pop("extensionsUsed", None)
    for i, mat in enumerate(doc["materials"]):
        mat["name"] = f"{label}_M{i:03d}"
    text = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode()
    text += b" " * (-len(text) % 4)
    packed = struct.pack("<4sIII4s", b"glTF", 2, 28+len(text)+len(payload), len(text), b"JSON")
    packed += text + struct.pack("<I4s", len(payload), b"BIN\0") + payload
    return packed, dict(vertices=count, triangles=triangles, primitives=len(primitives),
                        source_base_colors=len(pigments),
                        size_cm=dimensions, source_sha256=sha(blob), sha256=sha(packed))


def stage(models, destination, *, finishes=False):
    destination = destination.resolve()
    tree = ROOT.parents[1] if ROOT.parent.name == "tools" else ROOT
    if destination.exists() or destination.is_relative_to(tree):
        raise ValueError("Choose a fresh output path outside the template")
    prepared = {}
    for code, label, _, _ in BIKES:
        source = models / f"{code}-studio-fit.glb"
        require(0 < source.stat().st_size <= 32*1024**2, "Unexpected source size")
        packed, metadata = inspection_mesh(source.read_bytes(), label, finishes=finishes)
        if finishes:
            metadata["finish_palette"] = "studio"
        prepared[label] = packed, metadata
    private = destination / "Private"
    destination.mkdir(parents=True, exist_ok=False)
    private.mkdir()
    for name in TEMPLATE:
        path = destination / name
        path.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(ROOT / name, path)
    report = {}
    for label, (packed, metadata) in prepared.items():
        (private / f"{label}.glb").write_bytes(packed)
        report[label] = metadata
        print(f"{label}  {metadata['triangles']:,} triangles  {metadata['vertices']:,} vertices")
    (private / "models.json").write_text(json.dumps(report, indent=2)+"\n", encoding="utf-8")
    print(destination / "ViceBikeStudio.uproject")
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, required=True, help="Private Blender fitted GLB directory")
    parser.add_argument("--out", type=Path, required=True, help="A new project directory")
    parser.add_argument("--finishes", action="store_true",
                        help="Assign Vice Visor studio materials from mesh names using plain Python")
    args = parser.parse_args(argv)
    stage(args.models, args.out, finishes=args.finishes)


if __name__ == "__main__":
    main()
