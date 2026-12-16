"""Build the Solstice rally body from the included, checked Volta 72. Offline."""

import argparse
from collections import namedtuple
from hashlib import sha256
import json
from math import cos, sin, sqrt, tau
from pathlib import Path
import struct
import sys

ELECTRIC = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ELECTRIC))
from model import Mesh, Model, unit
from volta import FINISHES


BASE = "ec0c0ba1559a680bc1d32bc75f75e348780e2c40c4ade1d578abd0ede9fe80fc"
PAINT = {
    **FINISHES,
    "Sunflower": ("ffcf28", .05, .255, 0),
    "Ember": ("ef4346", .07, .29, 0),
    "Indigo": ("212e59", .17, .27, 0),
    "Sea glass": ("48e0d7", .18, .24, 0),
}

# Each name identifies a removable shell or an applique, never running gear.
REPLACE = {
    "Lamp surround", "Lamp recess", "Light bars", "Wind deflector",
    "Rear blade", "Tail ribbon", "Taillight bezel", "Rear side shell",
    "Race plate", "Plate slash", "Seat piping", "Battery fairing",
    "Shoulder plate", "Tide break", "Flash high", "Flash low", "Discharge slots",
}
Original = namedtuple("Original", "vertices faces")


def rolling_chassis(source):
    # The source is a single known, tightly packed glTF. Only decode its
    # float3 and uint16 rows after authenticating the entire file.
    if sha256(source).hexdigest() != BASE:
        raise ValueError("Expected the included Volta 72, SHA-256 mismatch")
    end = 20 + struct.unpack_from("<I", source, 12)[0]
    doc = json.loads(source[20:end])
    binary = memoryview(source)[end + 8:]

    def rows(index, fmt):
        view = doc["bufferViews"][doc["accessors"][index]["bufferView"]]
        start = view["byteOffset"]
        return struct.iter_unpack(fmt, binary[start:start+view["byteLength"]])

    model = Model(PAINT)
    for node in doc["nodes"]:
        name, material = node["name"].rsplit(" / ", 1)
        if name in REPLACE:
            continue
        role = node["extras"]["assembly"]
        p = doc["meshes"][node["mesh"]]["primitives"][0]
        pos = rows(p["attributes"]["POSITION"], "<3f")
        normals = rows(p["attributes"]["NORMAL"], "<3f")
        # Keep split normals, duplicated float32 corners and face order.
        model.meshes[role, name, material] = Original(list(zip(pos, normals)), list(rows(p["indices"], "<3H")))
    return model


def flanks(model):
    """Matching stepped sun discs above the cell vents, in solid color."""
    for sign in (-1, 1):
        def plate(key, finish, inner, outer, corners, bevel=0):
            model.part(key, finish).panel(corners, sign*inner, sign*outer, bevel)

        # The first skin meets all three original removable fairing bolts.
        plate("Rally tank", "Sunflower", .082, .124, [
            (-.126,.621),(-.086,.737),(.081,.813),(.213,.814),(.247,.774),
            (.204,.632),(.080,.511),(.005,.493),(-.059,.535)], .011)
        plate("Upper cheek", "Indigo", .121, .127, [
            (-.076,.695),(.072,.789),(.185,.800),(.213,.745),(.149,.666),
            (.020,.607),(-.049,.654)], .002)
        plate("Solar trail", "Ivory", .126, .128, [
            (-.042,.673),(.046,.634),(.031,.622),(-.039,.664)])
        plate("Sky line", "Sea glass", .126, .128, [
            (-.057,.694),(.019,.661),(.032,.648),(-.056,.684)])
        # Six individually cut bands follow the circular profile. The gaps
        # reveal the indigo underneath, no transparency, texture or font.
        for i, color in enumerate(("Ember", "Ember", "Tangerine", "Tangerine", "Sunflower", "Ivory")):
            bottom = -.064 + .021*i
            half = lambda y: sqrt(.064**2 - y*y)
            lo, hi = bottom+.002, bottom+.019
            outline = [
                (.088 + side*half(y), .711 + y)
                for side in (-1, 1)
                for y in ((lo,(lo+hi)/2,hi) if side < 0 else (hi,(hi+lo)/2,lo))
            ]
            plate("Solstice disc", color, .1265, .129, outline)
        plate("Airbox", "Black anodized", .123, .126, [
            (-.064,.601),(.002,.531),(.071,.533),(.135,.598)], .0008)
        for i in range(5):
            z = -.007 + .019*i
            plate("Airbox vanes", "Machined edge", .125, .128, [
                (z,.551),(z+.006,.551),(z+.025,.582),(z+.019,.582)])
        # Shape the cove around the retained 72. The badge positions,
        # seat rails and shock bridge do not move with the new fender.
        plate("Race fin", "Ember", .090, .095, [
            (-.564,.833),(-.411,.816),(-.172,.741),(-.153,.650),
            (-.269,.611),(-.447,.703)], .0015)
        # Keep the fin clear of the wide tread at 80% frame scale. Reach
        # inward only where the two standoffs meet the existing seat rail.
        for z, y in ((-.353,.713),(-.411,.788)):
            model.part("Plate mounts", "Black anodized").tube(
                (sign*.057,y,z), (sign*.092,y,z), .008, 8)
        plate("Stage 72", "Ivory", .093, .099, [
            (-.490,.802),(-.402,.801),(-.195,.735),(-.184,.671),
            (-.251,.644),(-.400,.709)], .0018)
        for i, material in enumerate(("Indigo", "Sunflower", "Indigo")):
            z = -.466 + .022*i
            plate("Plate flashes", material, .098, .100, [
                (z,.790),(z+.013,.792),(z+.032,.773),(z+.020,.763)])


def tail(model):
    model.part("High tail", "Sunflower").loft([
        (-.842,.928,.048,.012),(-.802,.936,.072,.018),
        (-.715,.906,.095,.023),(-.577,.869,.097,.019),
        (-.398,.797,.092,.024),(-.151,.728,.056,.018)])
    model.part("Tail underside", "Indigo").loft([
        (-.839,.906,.048,.017),(-.808,.904,.067,.022),
        (-.687,.880,.073,.017),(-.568,.852,.070,.013)])
    model.part("Tail slot", "Smoke").loft([
        (-.849,.912,.046,.014),(-.824,.909,.050,.016)])
    model.part("Tail light", "Tail").loft([
        (-.853,.913,.039,.006),(-.848,.912,.043,.008)])
    model.part("Seat binding", "Sea glass").loft([
        (-.526,.843,.061,.006),(-.314,.780,.082,.008),(-.107,.766,.079,.007),
        (.049,.785,.067,.006),(.107,.819,.060,.006)])
    for side in (-1, 1):
        def on_edge(x, y, z):
            return (side*x, y, z)
        model.part("Lifting rail", "Black anodized").route([
            on_edge(.056,.874,-.620),on_edge(.080,.950,-.679),
            on_edge(.080,.974,-.761),on_edge(.052,.922,-.792)], .008, 9)
        model.part("Rail end", "Ember").tube(
            on_edge(.080,.967,-.737),on_edge(.080,.974,-.761),.010,10)


def rally_tower(model):
    """An inclined navigation tower and two shielded projector lamps."""
    def part(name, finish):
        return model.part(name, finish, "steer")

    # All face detail is registered to one inclined plane. Its base mates
    # with the stock lamp collar above the fork's high mudguard.
    rake = .190
    def point(x, y, depth):
        return (x, y, .484 + depth - rake*(y-.850))

    def face(name, ink, outline, back, front, bevel=0):
        # Mesh.panel extrudes along X. Rotate its profile toward +Z, then
        # apply the rake to positions and the inverse transpose to normals.
        skin = Mesh()
        skin.panel(outline, -front, -back, bevel)
        vertices = [(point(z, y, -x), unit((nz, ny-rake*nx, -nx)))
                    for (x,y,z), (nx,ny,nz) in skin.vertices]
        target = part(name, ink)
        for tri in skin.faces:
            xyz, normals = zip(*(vertices[i] for i in tri))
            target.tri(xyz, normals)

    face("Fairing", "Indigo", [
        (-.078,.787),(-.108,.842),(-.087,1.098),(-.059,1.126),
        (.059,1.126),(.087,1.098),(.108,.842),(.078,.787)], -.084, -.013, .009)
    face("Sun shield", "Sunflower", [
        (-.065,.795),(-.096,.847),(-.079,1.090),(-.059,1.111),
        (.059,1.111),(.079,1.090),(.096,.847),(.065,.795)], -.018, .001, .004)
    face("Lamp well", "Smoke", [
        (-.040,.809),(-.071,.938),(-.054,1.004),
        (.054,1.004),(.071,.938),(.040,.809)], -.002, .004, .002)
    for y, radius, count in ((.856,.036,24),(.948,.048,32)):
        def ring(depth, r):
            return [point(r*radius*cos(tau*i/count), y + r*radius*sin(tau*i/count), depth)
                    for i in range(count)]
        bands = ((.002,1.02),(.011,1.),(.016,.924),(.016,.810),(.011,.762),(.012,.582),(.018,.50))
        for i, ink in enumerate(("Black anodized", "Satin alloy", "Daylight",
                                 "Black anodized", "Indigo", "Machined edge")):
            part("Projector halo", ink).bridge(ring(*bands[i]), ring(*bands[i+1]))
        part("Projector lens", "Daylight").cap(ring(*bands[-1]))

    # The plate's 72 reads from in front, independent of either side badge.
    face("Navigation plate", "Ivory", [
        (-.071,1.016),(-.064,1.087),(-.050,1.100),
        (.050,1.100),(.064,1.087),(.071,1.016)], 0,.004,.001)
    segments = [
        [(-57,70),(-7,70),(-7,59),(-57,59)],
        [(-20,61),(-7,61),(-32,12),(-45,12)],
        [(6,70),(55,70),(55,59),(6,59)],
        [(42,60),(55,60),(55,36),(42,36)],
        [(6,45),(55,45),(55,34),(6,34)],
        [(6,37),(19,37),(19,15),(6,15)],
        [(6,23),(55,23),(55,12),(6,12)],
    ]
    for i, segment in enumerate(segments):
        face("Front 72", "Indigo", [(x*.001,1.016+y*.001) for x,y in segment],
             .0035,.0055 + (i%2)*.00045)
    for sign in (-1,1):
        for y in (.864,.920,.974,1.048):
            x = sign*(.086 - .079*(y-.864))
            part("Mask screws", "Satin alloy").tube(point(x,y,-.003),point(x,y,.004),.0044,6)
        face("Amber slash", "Tangerine", [
            (sign*.072,.886),(sign*.078,.874),
            (sign*.074,.960),(sign*.066,.965)], 0,.0025)
        part("Tower brace", "Machined edge").tube(
            (sign*.064,.851,.391), point(sign*.062,1.050,-.079), .0075,8)
        part("Cable grommets", "Grip rubber").tube(
            (sign*.071,.894,.377),(sign*.071,.894,.400),.009,10)


def build():
    model = rolling_chassis((ELECTRIC/"volta-72.glb").read_bytes())
    flanks(model)
    tail(model)
    rally_tower(model)
    return model


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path, help="New directory outside this checkout")
    args = parser.parse_args()
    dest = args.out.resolve()
    if dest.is_relative_to(ELECTRIC.parents[1]):
        parser.error("Choose a new folder outside the source tree")
    model = build()
    data = model.glb()
    start = 20 + struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:start])
    doc["asset"]["generator"] = "Vice Visor / Volta 72 Solstice"
    doc["extras"]["baseModelSha256"] = BASE
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    data = struct.pack("<4sIII4s", b"glTF", 2, 20+len(header)+len(data)-start,
                       len(header), b"JSON") + header + data[start:]
    dest.mkdir()
    with (dest/"solstice.glb").open("xb") as f:
        f.write(data)
    print("Solstice / %d vertices / %d triangles" % model.geometry())
    print("SHA-256", sha256(data).hexdigest())


if __name__ == "__main__":
    main()
