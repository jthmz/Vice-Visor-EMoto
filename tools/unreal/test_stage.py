"""Offline checks for the import inputs. No Unreal installation required."""
import json
from pathlib import Path
import shutil
import struct
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

import stage
from bike_geometry import aim_angles, fit_stage, grounded, material_report


def sections(blob):
    n = struct.unpack_from("<I", blob, 12)[0]
    return json.loads(blob[20:20+n]), blob[28+n:]


def fixture(change=None):
    # Four tiny synthetic test parts spanning plausible bike bounds.
    pos = struct.pack("<9f", -.4, 0, -.95, .4, 0, .95, 0, 1.1, 0)
    normals = struct.pack("<9f", *([0,1,0]*3))
    payload = pos + normals + struct.pack("<4H", 0,1,2,0)
    doc = dict(asset={"version":"2.0"}, scene=0, scenes=[{"nodes":list(range(4))}],
               buffers=[{"byteLength":len(payload)}], materials=[{"name":"Test"}],
               bufferViews=[dict(buffer=0,byteOffset=start,byteLength=n)
                            for start,n in [(0,36),(36,36),(72,6)]],
               accessors=[dict(bufferView=i,count=3,type=kind,componentType=typ)
                          for i,(kind,typ) in enumerate([("VEC3",5126),("VEC3",5126),("SCALAR",5123)])],
               meshes=[dict(primitives=[dict(attributes={"POSITION":0,"NORMAL":1},material=0,indices=2)])
                       for _ in range(4)],
               nodes=[dict(mesh=i,extras={"assembly":role})
                      for i,role in enumerate(("fw","rw","steer","body"))])
    if change:
        change(doc)
    body = json.dumps(doc).encode()
    body += b" " * (-len(body)%4)
    return (struct.pack("<4sIII4s", b"glTF", 2, 28+len(body)+len(payload),len(body),b"JSON")
            + body + struct.pack("<I4s",len(payload),b"BIN\0") + payload)


def named_parts(doc):
    for node, name in zip(doc["nodes"], ("Wheel_spoke_front", "Wheel_spoke_rear",
                                         "Steering_forkUpper_pair", "Detail_body_led")):
        node["name"] = name


class Capture(unittest.TestCase):
    """Exercise the capture decisions without an editor, GPU or model files."""

    def setUp(self):
        self.ue = Mock()
        with patch.dict("sys.modules", {"unreal": self.ue}):
            import capture_bike_stills
        self.stills = capture_bike_stills

    def test_export_keeps_complete_chunks_and_rejects_bad_dimensions_or_damage(self):
        import zlib
        import struct

        def chunk(name, payload):
            return struct.pack(">I", len(payload)) + name + payload + struct.pack(">I", zlib.crc32(name+payload))

        data = (b"\x89PNG\r\n\x1a\n" +
                chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)) +
                chunk(b"IDAT", zlib.compress(b"\0\x80\x80\x80")) + chunk(b"IEND", b""))
        self.assertEqual(self.stills.png_end(data + b"unused bytes", 1, 1), len(data))
        self.assertEqual(self.stills.png_end(data, 1, 1), len(data))
        for invalid in (data[:-12], data[:-1], data[:32]+b"\x00"+data[33:]):
            with self.assertRaises(RuntimeError):
                self.stills.png_end(invalid, 1, 1)
        with self.assertRaisesRegex(RuntimeError, "size"):
            self.stills.png_end(data, 2, 1)

    def test_shared_exposure_and_blank_rejection(self):
        def pilot(mid, high):
            gray = lambda c: SimpleNamespace(r=c, g=c, b=c)
            return [gray(0)] * 1500 + [gray(mid)] * 12000 + [gray(high)] * 900

        read = self.ue.RenderingLibrary.read_render_target
        read.side_effect = [pilot(35, 68), pilot(95, 229), pilot(61, 160), pilot(0, 0)]
        bias, levels = self.stills.meter(None, Mock(), None)
        self.assertGreater(bias, -5)
        self.assertEqual(levels, [0, 95, 229])
        self.assertEqual(self.stills.meter(None, Mock(), bias), (bias, [0, 61, 160]))
        with self.assertRaisesRegex(RuntimeError, "Blank"):
            self.stills.meter(None, Mock(), bias)

    def test_export_error_cleans_up_temporary_camera(self):
        actors, folder = Mock(), Mock()
        actors.get_selected_level_actors.return_value = [Mock()]
        scene = {label: Mock() for label in self.stills.ACTORS}
        loaded = (None, actors, scene, folder, "TwinFloor")
        with patch.object(self.stills, "load_take", return_value=loaded), \
             patch.object(self.stills, "meter", return_value=(-4, [1, 100, 220])), \
             patch.object(self.stills, "write_frame", side_effect=OSError("disk full")), \
             self.assertRaisesRegex(OSError, "disk full"):
            self.stills.main()
        self.assertTrue(actors.spawn_actor_from_class.call_args.kwargs["transient"])
        actors.destroy_actor.assert_called_once_with(actors.spawn_actor_from_class.return_value)
        actors.set_selected_level_actors.assert_called_once_with(actors.get_selected_level_actors.return_value)


class Stage(unittest.TestCase):
    def check_uvs(self, packed, indices):
        # Reconstruct the normalized UVs and the half-precision values used
        # by a standard static mesh. Every face must have usable UV gradients.
        uv = [tuple(c/65535 for c in point) for point in struct.iter_unpack("<2H", packed)]
        half = [struct.unpack("<2e", struct.pack("<2e", *p)) for p in uv]
        for coords in (uv, half):
            for i in range(0, len(indices), 3):
                (x, y), (a, b), (c, d) = (coords[j] for j in indices[i:i+3])
                self.assertGreater(abs((a-x)*(d-y) - (b-y)*(c-x)), 1e-7)

    def test_scene_preserves_geometry(self):
        source = fixture()
        packed, stats = stage.inspection_mesh(source, "Fixture")
        a,b = sections(source),sections(packed)
        self.assertEqual(b[1][:len(a[1])], a[1])
        self.assertEqual(b[0]["buffers"], [{"byteLength":len(b[1])}])
        self.assertEqual(len(b[1]), len(a[1]) + 4 * stats["vertices"])
        for key in ("accessors", "bufferViews"):
            self.assertEqual(b[0][key][:len(a[0][key])], a[0][key])
        self.assertEqual(len(b[0]["meshes"]),1)
        primitives = b[0]["meshes"][0]["primitives"]
        end = len(a[1])
        for p in primitives:
            uv = b[0]["accessors"][p["attributes"].pop("TEXCOORD_0")]
            view = b[0]["bufferViews"][uv["bufferView"]]
            self.assertEqual((uv["type"], uv["componentType"], uv["normalized"]), ("VEC2", 5123, True))
            self.assertEqual(uv["count"], b[0]["accessors"][p["attributes"]["POSITION"]]["count"])
            self.assertEqual((view["target"], view["byteOffset"], view["byteLength"]), (34962, end, 12))
            self.check_uvs(b[1][end:end+12], [0, 1, 2])
            end += 12
        self.assertEqual(primitives, [m["primitives"][0] for m in a[0]["meshes"]])
        self.assertEqual((stats["triangles"],stats["vertices"]),(4,12))
        self.assertEqual(packed,stage.inspection_mesh(source,"Fixture")[0])

    def test_curved_shell_and_tiny_edges_survive_half_uvs(self):
        # Three orthogonal walls, a sub-grid triangle sharing a wall edge,
        # and a detached piece smaller than one grid cell of the first shell.
        vertices = [(0,0,0), (1,0,0), (0,1,0), (0,0,1), (.000001,.000001,0),
                    (0,0,2), (0,.000001,2), (0,0,2.000001)]
        indices = [0,1,2, 0,2,3, 0,3,1, 1,3,2, 0,4,1, 5,6,7]
        packed = stage.tangent_uvs(vertices, [(i,) for i in indices])
        self.assertEqual(len(packed), len(vertices)*4)
        self.check_uvs(packed, indices)
        with self.assertRaisesRegex(ValueError, "Zero-area"):
            stage.tangent_uvs(vertices, [(0,), (0,), (2,)])

    def test_rejects_missing_and_unbaked_parts(self):
        for malformed in (
            fixture()[:-1],
            fixture(lambda d:d["nodes"][0].update(translation=[0,1,0])),
            fixture(lambda d:d["nodes"][0]["extras"].update(assembly="body")),
            fixture(lambda d:d["buffers"][0].update(uri="external.bin")),
            fixture(lambda d:d["bufferViews"][0].update(byteOffset=4096)),
        ):
            with self.assertRaises(ValueError):
                stage.inspection_mesh(malformed,"Fixture")

    def test_pigments_and_finish_survive_staging(self):
        def paint(doc):
            doc["materials"].append({"pbrMetallicRoughness": {
                "baseColorFactor": [.2, .3, .8, 1], "metallicFactor": .75, "roughnessFactor": .26}})
            doc["meshes"][0]["primitives"][0]["material"] = 1

        source = fixture(paint)
        packed, stats = stage.inspection_mesh(source, "Fixture")
        self.assertEqual(stats["source_base_colors"], 2)
        self.assertEqual(sections(source)[0]["materials"][1]["pbrMetallicRoughness"],
                         sections(packed)[0]["materials"][1]["pbrMetallicRoughness"])

    def test_studio_finishes_classify_before_merge(self):
        source = fixture(named_parts)
        original, payload = sections(source)
        for code, fork in (("LBX", "gold"), ("Ultra", "black_fork")):
            packed, report = stage.inspection_mesh(source, code, finishes=True)
            doc, binary = sections(packed)
            self.assertEqual(binary[:len(payload)], payload)
            self.assertEqual(doc["accessors"][:len(original["accessors"])], original["accessors"])
            self.assertEqual(binary, sections(stage.inspection_mesh(source, code)[0])[1])
            self.assertEqual(report["source_sha256"], stage.sha(source))
            self.assertEqual(report["source_base_colors"], 3)
            self.assertEqual([p["material"] for p in doc["meshes"][0]["primitives"]], [0,0,1,2])
            self.assertEqual([m["extras"]["studioRole"] for m in doc["materials"]], ["wire", fork, "led"])
            wire, _, led = doc["materials"]
            pbr = wire["pbrMetallicRoughness"]
            self.assertAlmostEqual(pbr["baseColorFactor"][0], ((203/255+.055)/1.055)**2.4)
            self.assertEqual((pbr["metallicFactor"], pbr["roughnessFactor"]), (.96,.235))
            self.assertEqual(doc["extensionsUsed"], ["KHR_materials_clearcoat"])
            self.assertEqual(led["extensions"]["KHR_materials_clearcoat"]["clearcoatRoughnessFactor"], .135)
            self.assertEqual(max(led["emissiveFactor"]), 1.)
        default, _ = stage.inspection_mesh(source, "LBX")
        self.assertEqual(default, stage.inspection_mesh(source, "LBX", finishes=False)[0])
        self.assertEqual(len(sections(default)[0]["materials"]), 1)
        with self.assertRaisesRegex(ValueError, "named mesh"):
            stage.inspection_mesh(fixture(), "Ultra", finishes=True)

    def test_studio_respects_sidedness_and_unrecognized_names(self):
        def change(doc):
            for node in doc["nodes"]:
                node["name"] = "unrecognized"
            doc["materials"].append({"doubleSided": True})
            doc["meshes"][1]["primitives"][0]["material"] = 1
        doc, _ = sections(stage.inspection_mesh(fixture(change), "LBX", finishes=True)[0])
        self.assertEqual([m["doubleSided"] for m in doc["materials"]], [False,True])
        self.assertEqual([m["extras"]["studioRole"] for m in doc["materials"]], ["black","black"])

    def test_editor_material_slots(self):
        def slot(path, parent=None):
            item, material = Mock(), Mock()
            item.get_editor_property.return_value = material if path else None
            material.get_path_name.return_value = path
            material.get_base_material.return_value.get_path_name.return_value = parent or path
            return item

        a, b = slot("/Game/Frame.Frame"), slot("/Game/Paint.Paint")
        self.assertEqual(material_report([a, b, b], 9),
                         {"usable_material_slots": 3, "distinct_materials": 2, "source_base_colors": 9})
        self.assertEqual(material_report([a], 1)["usable_material_slots"], 1)
        for slots in ([], [a, a], [a, slot(None)], [a, slot("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")],
                      [a, slot("/Game/B.B", "/Engine/EngineMaterials/WorldGridMaterial.WorldGridMaterial")]):
            with self.assertRaises(ValueError):
                material_report(slots, 3)

    def test_scale_and_camera(self):
        dims = (78,110,188)
        self.assertEqual(fit_stage((188,78,110),dims),(1.,0.))
        self.assertEqual(fit_stage((.78,1.88,1.1),dims),(100.,90.))
        self.assertEqual(fit_stage((18800,7800,11000),dims),(.01,0.))
        for wrong in [(78,110,188),(188,90,110),(0,1,1),(188,78,float("nan"))]:
            with self.assertRaises(ValueError):
                fit_stage(wrong,dims)
        self.assertEqual(grounded(-118,(5,3,56),(93,39,55)),(-123,-3,-1))
        self.assertEqual(aim_angles((0,-5,5),(0,0,0)),(-45.,90.))

    def test_no_private_project_in_public_checkout(self):
        with self.assertRaises(ValueError):
            stage.stage(stage.ROOT, stage.ROOT.parents[1] / "MyPrivateBikeReview")

    def test_fresh_private_stage(self):
        with tempfile.TemporaryDirectory(dir=stage.ROOT) as scratch:
            base = Path(scratch)
            source = base / "template"
            for entry in stage.TEMPLATE:
                (source/entry).parent.mkdir(parents=True,exist_ok=True)
                shutil.copyfile(stage.ROOT/entry,source/entry)
                if entry.endswith(".py"):
                    compile((source/entry).read_bytes(),entry,"exec")
            self.assertEqual(json.loads((source/"ViceBikeStudio.uproject").read_text())["FileVersion"],3)
            out = base / "Private stage"
            with patch.object(stage,"ROOT",source):
                (base/"LBX-studio-fit.glb").write_bytes(fixture())
                with self.assertRaises(FileNotFoundError):
                    stage.stage(base,out)
                self.assertFalse(out.exists())
                (base/"Ultra-studio-fit.glb").write_bytes(fixture())
                report = stage.stage(base,out)
                self.assertTrue((out/"Content/Python/capture_bike_stills.py").is_file())
                saved = json.loads((out/"Private/models.json").read_text())
                self.assertEqual(report,saved)
                for slug,meta in saved.items():
                    self.assertEqual(stage.sha((out/"Private"/(slug+".glb")).read_bytes()),meta["sha256"])
                self.assertFalse(list((out/"Content").rglob("*.glb")))
                with self.assertRaises(ValueError):
                    stage.stage(base,out)
                for code, *_ in stage.BIKES:
                    (base/f"{code}-studio-fit.glb").write_bytes(fixture(named_parts))
                look = base / "Studio finishes"
                with patch.dict("sys.modules", {"bpy": None}):
                    stage.main(["--models",str(base),"--out",str(look),"--finishes"])
                report = json.loads((look/"Private/models.json").read_text())
                for slug, meta in report.items():
                    self.assertEqual(meta["finish_palette"], "studio")
                    self.assertEqual(meta["source_base_colors"], 3)
                    self.assertEqual(stage.sha((look/"Private"/(slug+".glb")).read_bytes()),meta["sha256"])


if __name__ == "__main__":
    unittest.main()
