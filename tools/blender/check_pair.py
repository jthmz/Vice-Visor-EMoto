"""Read-only preflight for the shared Blender and Unreal fitted GLBs. No editor needed."""
import argparse
import json
import math
from pathlib import Path
import struct
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "unreal"))
from stage import BIKES, inspection_mesh


def floor_gaps(blob):
    """After inspection_mesh, measure only referenced vertices. Source Y is up."""
    length = struct.unpack_from("<I", blob, 12)[0]
    doc = json.loads(blob[20:20 + length])

    def start(accessor):
        return 28 + length + doc["bufferViews"][accessor["bufferView"]].get("byteOffset", 0)

    low = dict.fromkeys(("fw", "rw", "body", "steer"), math.inf)
    for node in doc["nodes"]:
        group = node["extras"]["assembly"]
        part = doc["meshes"][node["mesh"]]["primitives"][0]
        pos = doc["accessors"][part["attributes"]["POSITION"]]
        idx = doc["accessors"][part["indices"]]
        base, first = start(pos), start(idx)
        for i, in struct.iter_unpack("<H", memoryview(blob)[first:first + 2*idx["count"]]):
            y = struct.unpack_from("<f", blob, base + 12*i + 4)[0]
            low[group] = min(low[group], y)
    floor = min(low.values())
    return {key: (height - floor) * 1000 for key, height in low.items()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="Folder containing both fitted .glb files")
    parser.add_argument("--finishes", action="store_true", help="Also check studio palette conversion")
    args = parser.parse_args()
    for bike, slug, label, _ in BIKES:
        path = args.folder / f"{bike}-studio-fit.glb"
        try:
            if not 0 < path.stat().st_size <= 32 * 1024**2:
                raise ValueError("Expected a nonempty GLB no larger than 32 MiB")
            blob = path.read_bytes()
            _, info = inspection_mesh(blob, slug, finishes=args.finishes)
            gaps = floor_gaps(blob)
        except (OSError, ValueError, TypeError, KeyError, IndexError, struct.error, ArithmeticError) as e:
            parser.error(f"{path.name}: {e}")
        width, height, length = info["size_cm"]
        print(f"{label}  {info['triangles']:,} triangles  L/W/H {length:.2f}/{width:.2f}/{height:.2f} cm")
        print("  Above lowest vertex, mm  " + "  ".join(f"{k}={v:.2f}" for k, v in gaps.items()))
        print("  Source SHA-256  " + info["source_sha256"])


if __name__ == "__main__":
    main()
