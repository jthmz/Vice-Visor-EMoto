"""Small metric loft and tube builder for the four-part rigid GLB contract."""

import collections
import hashlib
import json
from math import cos, hypot, sin, tau
import struct

import tevy


def add(a, b):
    return tuple(x + y for x, y in zip(a, b))


def sub(a, b):
    return tuple(x - y for x, y in zip(a, b))


def mul(a, s):
    return tuple(x * s for x in a)


def cross(a, b):
    x, y, z = a
    u, v, w = b
    return y*w - z*v, z*u - x*w, x*v - y*u


def unit(p):
    return mul(p, 1 / hypot(*p))


def average(points):
    return tuple(sum(axis)/len(points) for axis in zip(*points))


def linear(color):
    def convert(s):
        x = int(s, 16) / 255
        return x / 12.92 if x <= .04045 else ((x + .055) / 1.055)**2.4
    return [convert(color[i:i+2]) for i in (0, 2, 4)]


class Mesh:
    def __init__(self):
        self.vertices = {}
        self.faces = []

    def tri(self, points, normals=None):
        f = cross(sub(points[1], points[0]), sub(points[2], points[0]))
        if hypot(*f) < 1e-11:
            return
        if normals is None:
            normals = [unit(f)] * 3
        ids = tuple(self.vertices.setdefault((p, n), len(self.vertices)) for p, n in zip(points, normals))
        self.faces.append(ids)

    def quad(self, a, b, c, d, normals=None):
        for order in ((0, 1, 2), (0, 2, 3)):
            pts = [(a, b, c, d)[i] for i in order]
            self.tri(pts, [normals[i] for i in order] if normals else None)

    def cap(self, points):
        # Convex rings. The center fan avoids skinny triangles on a long rail.
        center = average(points)
        for p, q in zip(points, points[1:] + points[:1]):
            self.tri((center, p, q))

    def bridge(self, before, after, smooth=False):
        def radial(ring):
            middle = average(ring)
            return [unit(sub(p, middle)) for p in ring]
        if smooth:
            a, b = radial(before), radial(after)
        for i in range(len(before)):
            j = (i + 1) % len(before)
            self.quad(before[i], before[j], after[j], after[i],
                      (a[i], a[j], b[j], b[i]) if smooth else None)

    def tube(self, start, end, radius, n=10, caps=True, second=None):
        axis = unit(sub(end, start))
        x = unit(cross(axis, (0, 1, 0) if abs(axis[1]) < .9 else (1, 0, 0)))
        y = cross(axis, x)
        directions = [add(mul(x, cos(i*tau/n)), mul(y, sin(i*tau/n))) for i in range(n)]
        a = [add(start, mul(v, radius)) for v in directions]
        b = [add(end, mul(v, second or radius)) for v in directions]
        self.bridge(a, b, smooth=True)
        if caps:
            self.cap(a[::-1])
            self.cap(b)

    def route(self, points, radius, n=8):
        # Tangent bisectors at each joint keep cable bends closed.
        last = None
        for i, center in enumerate(points):
            d = unit(sub(points[min(i+1, len(points)-1)], points[max(0, i-1)]))
            if last is None:
                x = (0, 1, 0) if abs(d[1]) < .9 else (0, 0, 1)
            y = unit(cross(d, x))
            x = cross(y, d)
            ring = [add(center, add(mul(x, radius * cos(j*tau/n)),
                                    mul(y, radius * sin(j*tau/n)))) for j in range(n)]
            if last:
                self.bridge(last, ring, smooth=True)
            last = ring

    def loft(self, sections, bevel=.4):
        """Z, center Y, half width, half height. Octagonal X/Y sections."""
        b = 1 - bevel
        profile = ((1,-b), (1,b), (b,1), (-b,1), (-1,b), (-1,-b), (-b,-1), (b,-1))
        rings = [[(i*width, y + j*height, z) for i,j in profile]
                 for z, y, width, height in sections]
        self.cap(rings[0][::-1])
        for a, b in zip(rings, rings[1:]):
            self.bridge(a, b)
        self.cap(rings[-1])

    def panel(self, outline, start, end, bevel=0):
        """Convex (Z,Y) outline with measured X thickness, including edge returns."""
        if start > end:
            start, end = end, start
        if sum(a[0]*b[1] - a[1]*b[0] for a,b in zip(outline, outline[1:] + outline[:1])) > 0:
            outline = outline[::-1]
        center = average(outline)

        def ring(x, inset=0):
            scale = 1 - inset
            return [(x, center[1] + (y-center[1])*scale, center[0] + (z-center[0])*scale)
                    for z,y in outline]
        if bevel:
            r = min((end-start)*.32, bevel)
            inset = min(.22, r / max(hypot(*sub(p, center)) for p in outline))
            rings = [ring(start, inset), ring(start+r), ring(end-r), ring(end, inset)]
        else:
            rings = [ring(start), ring(end)]
        self.cap(rings[0][::-1])
        for a, b in zip(rings, rings[1:]):
            self.bridge(a,b)
        self.cap(rings[-1])


class Model:
    def __init__(self, finishes):
        self.meshes = collections.defaultdict(Mesh)
        self.finishes = finishes

    def part(self, name, finish, group="body"):
        return self.meshes[group, name, finish]

    def geometry(self):
        return (sum(len(m.vertices) for m in self.meshes.values()),
                sum(len(m.faces) for m in self.meshes.values()))

    def glb(self):
        vertices, triangles = self.geometry()
        if not (0 < vertices <= 65535 and 0 < triangles <= 48000):
            raise ValueError(f"Reduce geometry for rig-lab ({vertices} vertices / {triangles} triangles)")
        binary = bytearray()
        doc = {
            "asset": {"version":"2.0", "generator":"Vice Visor / Volta 72",
                      "copyright":tevy.CREDIT + ". Electric conversion by Vice Visor contributors."},
            "extras":{"units":"m", "forward":"+Z", "up":"+Y", "sourceSha256":tevy.SHA256},
            "scene":0, "scenes":[{"nodes":list(range(len(self.meshes)))}], "nodes":[],
            "meshes":[], "materials":[], "accessors":[], "bufferViews":[], "buffers":[]
        }

        def append(rows, indices=False, bounds=False):
            fmt = struct.Struct("<3H" if indices else "<3f")
            view = len(doc["bufferViews"])
            length = fmt.size * len(rows)
            doc["bufferViews"].append({"buffer":0, "byteOffset":len(binary), "byteLength":length,
                                       "target":34963 if indices else 34962})
            for row in rows:
                binary.extend(fmt.pack(*row))
            binary.extend(bytes(-length % 4))
            accessor = {"bufferView":view, "count":len(rows)*(3 if indices else 1),
                        "type":"SCALAR" if indices else "VEC3", "componentType":5123 if indices else 5126}
            if bounds:
                for attr, op in (("min", min), ("max", max)):
                    accessor[attr] = [op(a) for a in zip(*rows)]
            doc["accessors"].append(accessor)
            return len(doc["accessors"]) - 1

        materials = {}
        for (role, name, finish), mesh in self.meshes.items():
            if finish not in materials:
                color, metal, rough, glow = self.finishes[finish]
                materials[finish] = len(doc["materials"])
                rgb = linear(color)
                doc["materials"].append({
                    "name":finish, "doubleSided":True,
                    "pbrMetallicRoughness":{"baseColorFactor":rgb+[1.], "metallicFactor":metal,
                                            "roughnessFactor":rough},
                    "emissiveFactor":mul(rgb, glow),
                })
            positions, normals = zip(*mesh.vertices)
            label = f"{name} / {finish}"
            doc["nodes"].append({"mesh":len(doc["meshes"]), "name":label, "extras":{"assembly":role}})
            doc["meshes"].append({"name":label, "primitives":[{
                "attributes":{"POSITION":append(positions, bounds=True), "NORMAL":append(normals)},
                "material":materials[finish], "indices":append(mesh.faces, indices=True), "mode":4
            }]})
        doc["buffers"].append({"byteLength":len(binary)})
        header = json.dumps(doc, separators=(",", ":")).encode()
        header += b" " * (-len(header) % 4)
        return (struct.pack("<4sIII4s", b"glTF", 2, 28+len(header)+len(binary), len(header), b"JSON")
                + header + struct.pack("<I4s", len(binary), b"BIN\0") + binary)

    def write(self, dest, landmarks):
        blob = self.glb()
        digest = hashlib.sha256(blob).hexdigest()
        dest.mkdir(exist_ok=False)
        (dest / "volta-72.glb").write_bytes(blob)
        source = {"sourceSha256":digest, **landmarks}
        (dest / "landmarks.json").write_text(json.dumps(source, indent=2) + "\n", encoding="utf-8")
        (dest / "CREDITS.txt").write_text(
            tevy.CREDIT + "\nhttps://creativecommons.org/publicdomain/zero/1.0/\n"
            + tevy.SOURCE + "\nOriginal input SHA-256 " + tevy.SHA256
            + "\nVolta 72 / original electric bodywork, rider fit and finishes by Vice Visor contributors.\n",
            encoding="utf-8")
        return digest
