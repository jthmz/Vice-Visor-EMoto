"""Check the staged public tree. This cannot revoke existing copies or old commits."""
from base64 import b64encode
from html import unescape
from pathlib import PurePosixPath
import re
import subprocess
import sys
from urllib.parse import unquote

# Deny source geometry, alternate archives and hand-built studio payloads.
MODELS = (
    r"glb|gltf|fbx|obj|stl|ply|dae|usdz?|usda|usdc|3ds|blend\d*|uasset|umap|vvbike"
)
DENIED = re.compile(rf"\.(?:{MODELS}|zip|7z|rar|tar|tgz|gz|bz2|xz|zst)(?:$|[.?#])", re.I)
PRIVATE = {
    "showroom/index.html",
    "showroom/axles.cjs",
    "tools/electric/volta.py",
    "tools/electric/solstice/solstice.py",
    "tools/electric/ember/ember.py",
}
# Check binary headers independently of the filename. Text references to the
# ride pack format are expected in the rig tools and their documentation.
MAGIC = b"glTF" + bytes([2, 0, 0, 0])
PACK = b"VVBK0001"
HEADERS = (
    PACK, b"BLENDER", b"Kaydara FBX Binary", b"PXR-USDC", b"version https://git-lfs.github.com/spec/",
    b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08", b"7z\xbc\xaf\x27\x1c", b"Rar!\x1a\x07",
    b"\x1f\x8b\x08", b"BZh", b"\xfd7zXZ\x00", b"\x28\xb5\x2f\xfd",
)
# Only the first ten base64 characters are independent of the following byte.
EMBEDDED = tuple(b64encode(header)[:10] for header in (MAGIC, PACK))
PUBLIC_DONOR = "https://tevy.dev/models/dirt-bike/v1/lod0.glb"
LINK = re.compile(
    r"""(?:\b(?:src|href)\s*=\s*|\]\(\s*<?|(?=(?:https?:)?//))"""
    r"""(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^\s"'\x60<>()\[\]]+))""", re.I
)
MODEL_LINK = re.compile(rf"\.(?:{MODELS})(?=[?#&,;:.!/]|$)", re.I)


def direct_link(blob):
    # Normalize URL escapes, HTML entities and JSON slashes. Keep encoded
    # spaces within their URL while scanning Markdown and unquoted links.
    text = blob.decode("utf-8", "replace").replace("%20", "+")
    text = unescape(unquote(text)).replace("\\/", "/")
    for match in LINK.finditer(text):
        url = match.group(match.lastindex).strip()
        if url != PUBLIC_DONOR and MODEL_LINK.search(url):
            return True
    return False


def blocked(path, blob):
    if path.casefold() in PRIVATE or DENIED.search(PurePosixPath(path).name):
        return True
    if blob.startswith(HEADERS) or blob[257:262] == b"ustar":
        return True
    if MAGIC in blob or any(prefix in blob for prefix in EMBEDDED):
        return True
    # Production generators construct a Model and request parts on it. The
    # generic library defines those methods but never assembles a bike.
    if re.search(rb"\bModel\s*\(", blob) and re.search(rb"\.part\s*\(", blob):
        return True
    if blob.lstrip().startswith(b"{") and all(k in blob for k in (b'"asset"', b'"meshes"', b'"accessors"')):
        return True
    return direct_link(blob)


def main():
    entries = subprocess.check_output(["git", "ls-files", "--stage", "-z"]).split(b"\0")
    bad = []
    for entry in entries:
        if not entry:
            continue
        meta, name = entry.split(b"\t", 1)
        mode, oid, stage = meta.split()
        path = name.decode("utf-8", "surrogateescape")
        if mode not in (b"100644", b"100755") or stage != b"0":
            bad.append(path)
            continue
        blob = subprocess.check_output(["git", "cat-file", "blob", oid.decode("ascii")])
        if blocked(path, blob):
            bad.append(path)
    if bad:
        print("Remove private model inputs or direct links from the staged public tree:", *bad, sep="\n")
        return 1
    print(f"Checked {len(entries) - 1} staged entries for model data.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
