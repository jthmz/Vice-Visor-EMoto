"""Read only the pinned CC0 Dirt Bike v1 GLB from tevy.

Small, deliberately source-specific implementations of glTF's
EXT_meshopt_compression ATTRIBUTES v0 and TRIANGLES v1 streams.
https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Vendor/EXT_meshopt_compression/README.md
Textures are not needed. The new paint is applied per mechanical part.
"""

from collections import deque
from hashlib import sha256
import json
from math import hypot
from pathlib import Path
import struct


SOURCE = "https://tevy.dev/models/dirt-bike/v1/lod0.glb"
SHA256 = "1d7e3c531acd519281015e17a0408fa7a6f3d7749e7c2367e3016b270c903fbe"
CREDIT = "Dirt Bike v1 by tevy (CC0 1.0), https://tevy.dev/models/dirt-bike"
SIZE = 2_717_632


def zigzag(x):
    return (x >> 1) ^ -(x & 1)


def attributes(data, count, stride):
    """Deinterleave a quantized, unfiltered stream one block at a time."""
    if data[0] != 0xa0 or stride not in (4, 8):
        raise ValueError("Expected tevy vertex stream")
    last = list(data[-stride:])
    pos = 1
    out = bytearray(count * stride)
    for base in range(0, count, 256):
        rows = min(256, count - base)
        groups = (rows + 15) // 16
        for lane in range(stride):
            off = pos
            pos += (groups + 3) // 4
            value = last[lane]
            for j in range(groups):
                code = (data[off + j // 4] >> (2 * (j % 4))) & 3
                bits = (0, 2, 4, 8)[code]
                packet = data[pos:pos + 2 * bits]
                pos += len(packet)
                for k in range(16):
                    if bits == 8:
                        delta = packet[k]
                    elif bits:
                        mask = (1 << bits) - 1
                        delta = (packet[k * bits // 8] >> (8 - bits - k * bits % 8)) & mask
                        if delta == mask:
                            delta = data[pos]
                            pos += 1
                    else:
                        delta = 0
                    row = base + j * 16 + k
                    if row < count:
                        value = (value + zigzag(delta)) & 255
                        out[stride * row + lane] = value
            last[lane] = value
    if pos != len(data) - 32:
        raise ValueError("Bad vertex block length")
    return out


def indices(data, count):
    if data[0] != 0xe1 or count % 3:
        raise ValueError("Expected tevy triangle stream")
    edges, verts = deque(maxlen=16), deque(maxlen=16)
    pos = 1 + count // 3
    aux = data[-16:]
    high = last = 0

    def vertex(code):
        nonlocal last, pos, high
        if code == 0:
            high += 1
            return high - 1
        if code < 15:
            return verts[code - 1]
        value = 0
        for shift in range(0, 35, 7):
            b = data[pos]
            pos += 1
            value |= (b & 127) << shift
            if b < 128:
                last += zigzag(value)
                return last
        raise ValueError("Bad variable-length index")

    result = []
    for op in data[1:pos]:
        hi, lo = divmod(op, 16)
        if hi < 15:
            a, b = edges[hi]
            if 0 < lo < 13:
                c = verts[lo]
            else:
                if lo in (13, 14):
                    last += 1 if lo == 14 else -1
                    c = last
                else:
                    c = vertex(lo)
                verts.appendleft(c)
        else:
            if lo < 14:
                code = aux[lo]
            else:
                code = data[pos]
                pos += 1
                if code == 0:
                    high = 0
            u, v = divmod(code, 16)
            a, b, c = vertex(15 if lo == 15 else 0), vertex(u), vertex(v)
            verts.appendleft(a)
            if u in (0, 15):
                verts.appendleft(b)
            if v in (0, 15):
                verts.appendleft(c)
            edges.appendleft((b, a))
        edges.appendleft((c, b))
        edges.appendleft((a, c))
        result.extend((a, b, c))
    if pos != len(data) - 16:
        raise ValueError("Bad triangle stream length")
    return result


def transform(node, xyz, normal=False):
    # The pinned nodes have uniform scale and rotations about X only.
    x, y, z = xyz
    qx, _, _, qw = node.get("rotation", (0, 0, 0, 1))
    s, c = 2 * qx * qw, 1 - 2 * qx * qx
    p = x, c * y - s * z, s * y + c * z
    if normal:
        return p
    scale = node.get("scale", (1,))[0]
    return tuple(a * scale + b for a, b in zip(p, node.get("translation", (0, 0, 0))))


def parts(path):
    """Yield distinct world-space mechanical groups. Discard the petrol body."""
    path = Path(path)
    if not path.is_file() or path.stat().st_size != SIZE:
        raise ValueError("Expected the tevy Dirt Bike v1 LOD0 GLB")
    with path.open("rb") as f:
        blob = f.read(SIZE + 1)
    if sha256(blob).hexdigest() != SHA256:
        raise ValueError("Source SHA-256 mismatch. Use " + SOURCE)
    header = struct.unpack_from("<I", blob, 12)[0]
    doc = json.loads(blob[20:20 + header])
    binary = memoryview(blob)[28 + header:]

    def decode(view, unpack):
        meta = doc["bufferViews"][view]["extensions"]["EXT_meshopt_compression"]
        start = meta["byteOffset"]
        data = binary[start:start + meta["byteLength"]]
        if unpack is None:
            return indices(data, meta["count"])
        raw = attributes(data, meta["count"], meta["byteStride"])
        return list(struct.iter_unpack(unpack, raw))

    elements = decode(3, None)
    acc = doc["accessors"]
    nodes = doc["nodes"]
    parents = {child: i for i, node in enumerate(nodes) for child in node.get("children", ())}
    for i, node in enumerate(nodes):
        if "mesh" not in node or node["name"] in ("body", "fittings"):
            continue
        hierarchy = [node]
        while i in parents:
            i = parents[i]
            hierarchy.append(nodes[i])
        for primitive in doc["meshes"][node["mesh"]]["primitives"]:
            attrs = primitive["attributes"]
            loc = acc[attrs["POSITION"]]
            positions = decode(loc["bufferView"], "<3h2x")
            if any([op(axis) for axis in zip(*positions)] != loc[key]
                   for op, key in ((min, "min"), (max, "max"))):
                raise ValueError("Decoded geometry bounds do not match glTF accessor")
            normals = decode(acc[attrs["NORMAL"]]["bufferView"], "<3bx")
            vertices = []
            for point, direction in zip(positions, normals, strict=True):
                p = tuple(v / 32767 for v in point)
                length = hypot(*direction)
                n = tuple(v / length for v in direction)
                for tr in hierarchy:
                    p, n = transform(tr, p), transform(tr, n, True)
                vertices.append((p, n))
            idx = acc[primitive["indices"]]
            offset = idx["byteOffset"] // 2
            seq = elements[offset:offset + idx["count"]]
            if min(seq) < 0 or max(seq) >= len(vertices):
                raise ValueError("Invalid decoded triangle index")
            yield node["name"], primitive["material"], vertices, list(zip(*[iter(seq)] * 3))
