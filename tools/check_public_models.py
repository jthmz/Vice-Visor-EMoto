"""Check the staged public tree. This cannot revoke existing copies or old commits."""
from pathlib import PurePosixPath
import re
import subprocess
import sys

# Deny source geometry, alternate archives and hand-built studio payloads.
DENIED = re.compile(
    r"\.(?:glb|gltf|fbx|obj|stl|ply|dae|usdz?|usda|usdc|3ds|blend\d*|uasset|umap|"
    r"vvbike|zip|7z|rar|tar|tar\.gz|tgz|gz|bz2|xz)(?:$|[.?#])", re.I
)
PRIVATE = {
    "showroom/index.html",
    "tools/electric/volta.py",
    "tools/electric/solstice/solstice.py",
    "tools/electric/ember/ember.py",
}
# GLB magic, embedded GLB v2 base64 (including data URIs), glTF JSON and LFS pointers.
MAGIC = b"glTF" + bytes([2, 0, 0, 0])
EMBED = b"Z2xU" + b"RgIAAA"
LINK = re.compile(rb"""(?:https?://(?!tevy\.dev/models/dirt-bike/v1/lod0\.glb)|(?:src|href)=["']/?)[^\s"'<>()]*?\.(?:glb|gltf|vvbike)(?=[?'"\s)#<]|$)""", re.I)


def blocked(path, blob):
    if path.casefold() in PRIVATE or DENIED.search(PurePosixPath(path).name):
        return True
    if MAGIC in blob or EMBED in blob or blob.startswith(b"version https://git-lfs.github.com/spec/"):
        return True
    if blob.lstrip().startswith(b"{") and all(k in blob for k in (b'"asset"', b'"meshes"', b'"accessors"')):
        return True
    return bool(LINK.search(blob))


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
