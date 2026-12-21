"""Synthetic inputs only. No Git checkout, assets or network access required."""
from base64 import b64encode
import unittest

from check_public_models import blocked


class PublicModelTests(unittest.TestCase):
    def test_renamed_binary_and_embedded_models(self):
        glb = b"gl" + b"TF" + bytes([2, 0, 0, 0])
        pack = b"VVBK" + b"0001"
        for header in (glb, pack, b"BLEN" + b"DER", b"Kaydara FBX " + b"Binary",
                       b"PK" + bytes([3, 4]), b"7z" + bytes.fromhex("bcaf271c"),
                       bytes(257) + b"ustar"):
            with self.subTest(header=header):
                self.assertTrue(blocked("images/cover.png", header + bytes(16)))
        for header in (glb, pack):
            uri = b"data:application/octet-stream;base64," + b64encode(header + b"\xff")
            self.assertTrue(blocked("preview.html", uri))
        self.assertFalse(blocked("format.md", b"Pack header " + pack))

    def test_renamed_generator(self):
        construct = b"bike = Model" + b" (paint)\n"
        use = b"bike.part" + b"('lamp', color)"
        self.assertTrue(blocked("backup.txt", construct + use))
        self.assertFalse(blocked("helper.py", b"class Model:\n    def part(self): pass"))
        self.assertFalse(blocked("other.py", construct))

    def test_direct_links(self):
        origin = b"https:" + b"//example.invalid/"
        donor = b"https://tevy.dev/models/dirt-bike/v1/lod0." + b"glb"
        for link in (origin + b"red%20bike%2EG%4cb?get=1", donor + b"/other.glb",
                     b"[bike](" + b"./ride.vvbike#mesh)",
                     b"<img SRC = " + b"'my bike&#46;glTF'>",
                     b"<a href=" + b"../source.blend>",
                     b"https:" + br"\/\/example.invalid\/" + b"bike.fbx"):
            with self.subTest(link=link):
                self.assertTrue(blocked("notes.md", link))
        self.assertFalse(blocked("credits.txt", donor + b"\n"))
        self.assertFalse(blocked("notes.md", b"[render](bike.png) requires a local file.glb"))


if __name__ == "__main__":
    unittest.main()
