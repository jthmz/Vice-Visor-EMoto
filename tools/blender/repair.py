"""Closed-shell winding repair. Called by prepare-bike.cjs in background Blender."""
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector


def islands(faces):
    pending = set(faces)
    for seed in faces:
        if seed not in pending:
            continue
        pending.remove(seed)
        stack = [seed]
        group = []
        while stack:
            face = stack.pop()
            group.append(face)
            for edge in face.edges:
                for other in edge.link_faces:
                    if other in pending:
                        pending.remove(other)
                        stack.append(other)
        yield group


def volume(faces):
    # Shift to a point on this shell to avoid cancellation far from the origin.
    origin = faces[0].verts[0].co.copy()
    return math.fsum((a-origin).dot((b-origin).cross(c-origin))
                     for a, b, c in ([v.co for v in f.verts] for f in faces)) / 6


def corner_normal(around, vertex):
    total = Vector((0., 0., 0.))
    for face in around:
        loop = next(corner for corner in face.loops if corner.vert == vertex)
        total += face.normal * loop.calc_angle()
    total.normalize()
    if min(face.normal.dot(total) for face in around) < .75:
        total = sum((f.normal for f in around), Vector((0., 0., 0.))).normalized()
    if any(face.normal.dot(total) <= .01 for face in around):
        raise ValueError("Conflicting smoothing group. Split the sharp corners in Blender first.")
    return tuple(total)


def repair(mesh, bm):
    pos, tri = mesh["positions"], mesh["triangles"]
    # Weld only in the inspection mesh. Export keeps each original position and normal seam.
    lookup = {}
    verts = []
    for xyz in pos:
        pt = tuple(xyz)
        if pt not in lookup:
            lookup[pt] = bm.verts.new(pt)
        verts.append(lookup[pt])
    faces = [bm.faces.new(tuple(verts[i] for i in ids)) for ids in tri]
    bm.faces.index_update()
    bm.normal_update()
    if (any(not edge.is_manifold for edge in bm.edges)
            or any(not v.is_manifold for v in bm.verts)
            or any(face.calc_area() <= 0 for face in faces)):
        raise ValueError("Select a closed, manifold solid without unused vertices or flat triangles.")

    original = [f.normal.copy() for f in faces]
    inconsistent = sum(not e.is_contiguous for e in bm.edges)
    groups = list(islands(faces))
    for group in groups:
        if any(not e.is_contiguous for f in group for e in f.edges):
            bmesh.ops.recalc_face_normals(bm, faces=group)
        if volume(group) < 0:
            bmesh.ops.reverse_faces(bm, faces=group)
        if volume(group) <= 1.e-12:
            raise ValueError("Cannot establish positive volume for this shell.")
    bm.normal_update()
    if any(not e.is_contiguous for e in bm.edges):
        raise ValueError("Inconsistent winding remained after repair.")

    flipped = set()
    incidence = defaultdict(list)
    for i, face in enumerate(faces):
        alignment = face.normal.dot(original[i])
        if abs(alignment) < .999:
            raise ValueError("Unexpected face rotation during repair.")
        if alignment < 0:
            flipped.add(i)
        for vert in tri[i]:
            incidence[vert].append(i)

    normals = mesh["normals"].copy()
    duplicates = {}
    for vi, around in incidence.items():
        changed = [faces[i] for i in around if i in flipped]
        if not changed:
            continue
        kept = [faces[i] for i in around if i not in flipped]
        if not kept:
            # Preserve valid custom normals, including those already pointing out.
            n = Vector(normals[vi])
            if all(f.normal.dot(n) < -.01 for f in changed):
                normals[vi] = tuple(-n)
            elif any(f.normal.dot(n) <= .01 for f in changed):
                normals[vi] = corner_normal(changed, verts[vi])
        else:
            # Keep both sides smooth locally, with separate normal groups at a fold.
            normals[vi] = corner_normal(kept, verts[vi])
            duplicates[vi] = len(normals)
            normals.append(corner_normal(changed, verts[vi]))

    output = []
    for i, (a, b, c) in enumerate(tri):
        output.append([duplicates.get(v, v) for v in (a, c, b)] if i in flipped else [a, b, c])
    return dict(shells=len(groups), inconsistentEdges=inconsistent, reversedFaces=len(flipped),
                duplicates=list(duplicates), normals=normals, triangles=output)


if __name__ == "__main__":
    if not bpy.app.background:
        raise RuntimeError("Use prepare-bike.cjs to run this offline in background mode.")
    source, target = map(Path, sys.argv[sys.argv.index("--")+1:])
    results = {}
    for index, mesh in json.loads(source.read_text(encoding="utf-8")).items():
        bm = bmesh.new()
        try:
            results[index] = repair(mesh, bm)
        except ValueError as error:
            raise ValueError(f"Node {index}: {error}") from error
        finally:
            bm.free()
    with target.open("x", encoding="utf-8") as out:
        json.dump(results, out, allow_nan=False)
