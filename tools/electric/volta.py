"""Volta 72, an original electric dirt-bike study using tevy's CC0 running gear."""

import argparse
from collections import defaultdict
from math import cos, hypot, pi, sin, tau
from pathlib import Path

import tevy
from model import Model, add, mul, sub, unit, cross


# sRGB, metal, roughness, emission fraction. Colors remain readable if the
# packaging target stores only a single constant RGBA value per vertex.
FINISHES = {
    "Midnight Atlantic": ("08605e", .48, .24, 0),
    "Lagoon": ("12948a", .41, .21, 0),
    "Deep tide": ("073b41", .43, .31, 0),
    "Ivory": ("f7ebcf", .12, .28, 0),
    "Tangerine": ("ff631e", .23, .24, 0),
    "Black anodized": ("252c32", .77, .35, 0),
    "Machined edge": ("737d82", .89, .28, 0),
    "Satin alloy": ("aeb9bb", .83, .29, 0),
    "Rotor": ("939b9f", .93, .34, 0),
    "Brass": ("b58646", .81, .28, 0),
    "Smoke": ("141e24", .20, .26, 0),
    "Grip rubber": ("25272c", .01, .76, 0),
    "Sidewall": ("28282a", .05, .64, 0),
    "Tread": ("313133", .03, .79, 0),
    "Seat": ("21242a", .0, .56, 0),
    "Daylight": ("9ed8e4", .05, .18, .53),
    "Tail": ("ca2921", .04, .19, .56),
}

SCALE = 6 / 7
FRONT = (0, .347*SCALE, .630)
REAR = (0, .340*SCALE, -.630)
AXIS = (0, cos(.15*pi), -sin(.15*pi))
CROWN = (0, 1.075*SCALE, (.332374334 + .007)*SCALE)
LANDMARKS = {"front":FRONT, "rear":REAR, "steerTop":CROWN,
             "steerBottom":add(CROWN, mul(AXIS, -.154))}


def islands(vertices, faces):
    # Weld coincident positions for classification only. The exported
    # vertices retain the source artist's hard edges and split normals.
    links = {p:p for p,_ in vertices}

    def root(p):
        while p != links[p]:
            links[p] = links[links[p]]
            p = links[p]
        return p

    for face in faces:
        a, b, c = [root(vertices[i][0]) for i in face]
        links[b] = links[c] = a
    components = defaultdict(list)
    for face in faces:
        components[root(vertices[face[0]][0])].append(face)
    return sorted(components.values(), key=len, reverse=True)


def running_gear(model, path):
    # The pinned fork mesh also carries the flat rear-facing plate and
    # two brackets. Replace them with a hardshell, forward-facing cowl.
    fork = {
        0: "Midnight Atlantic", 2: "Grip rubber", 3: "Grip rubber", 4: "Grip rubber",
        9: "Black anodized", 10: "Black anodized", 19: "Deep tide",
        38: "Tangerine", 39: "Satin alloy", 49: "Ivory", 50: "Ivory",
        55: "Satin alloy", 56: "Satin alloy",
    }
    for name, material, vertices, faces in tevy.parts(path):
        role = "steer" if name.startswith("fork") else ("fw" if name.startswith("wheel_F") else "rw")
        for number, section in enumerate(islands(vertices, faces)):
            if material:
                paint = {1:"Satin alloy", 2:"Brass", 3:"Rotor"}[material]
                if role == "steer" and material == 1 and number < 2:
                    paint = "Black anodized"
            elif role == "steer":
                if number in (1, 11, 12, 19):
                    continue
                paint = fork.get(number, "Grip rubber" if 20 <= number <= 35 else "Black anodized")
            else:
                paint = {1904:"Sidewall", 672:"Black anodized", 996:"Machined edge",
                         12:"Tread", 28:"Machined edge"}.get(len(section), "Satin alloy")
            part = model.part(name.replace("_", " "), paint, role)
            for face in section:
                pts, normals = zip(*(vertices[i] for i in face))
                pts = [mul(add(p, (0,0,.007)), SCALE) for p in pts]
                part.tri(pts, normals)
    # Separate crossed spokes join the two hub flanges to the inner rim.
    for group, axle, radius, offset in (("fw", FRONT, .226, .013), ("rw", REAR, .203, .019)):
        lacing = model.part("Cross lacing", "Satin alloy", group)
        pin = model.part("Spoke nipples", "Brass", group)
        for i in range(36):
            side = (-1, 1)[i % 2]
            a = tau * i / 36
            b = a + (-1, 1)[(i // 2) % 2] * .52
            p = add(axle, (side*.035, .043*cos(b), .043*sin(b)))
            q = add(axle, (side*offset, radius*cos(a), radius*sin(a)))
            lacing.tube(p, q, .00165, 5, caps=False)
            pin.tube(add(q, mul(unit(sub(p,q)), .011)), q, .0027, 5, caps=False)
        wheel_details(model, group, axle)


def wheel_details(model, group, axle):
    # Broken pinstripes on the outer bead make low-speed rotation legible.
    front = group == "fw"
    edge = .225 if front else .201
    rotor = .094 if front else .083
    disc_x = -.053 if front else -.060

    def point(x, radius, angle):
        return add(axle, (x, radius*cos(angle), radius*sin(angle)))
    for sign in (1,-1):
        x = sign * (.0206 if front else .0296)
        for sector in range(3):
            a = sector*tau/3
            for finish, begin, length in (("Tangerine",0,.29), ("Lagoon",.38,1.29)):
                ink = model.part("Rim stripe", finish, group)
                count = 15 if length > 1 else 4
                for i in range(count):
                    b = a + begin + length*i/count
                    c = b + length/count
                    corners = [point(x,r,t) for r,t in (
                        (edge-.002,b),(edge+.002,b),(edge+.002,c),(edge-.002,c))]
                    ink.quad(*(corners if sign == 1 else corners[::-1]))
    # Drill shadows and gold rotor buttons. These follow the wheel with
    # its disc. The bright caliper stays on the fork or swingarm.
    for i in range(24):
        angle = tau*i/24
        p = point(disc_x, rotor + (.008 if i%2 else .002), angle)
        model.part("Drill relief", "Smoke", group).tube(p,add(p,(.002,0,0)),.0035,6)
        if i%4 == 0:
            p = point(disc_x, rotor-.014, angle)
            model.part("Rotor button", "Brass", group).tube(p,add(p,(.004,0,0)),.0058,8)
            p = point(disc_x, rotor-.038, angle)
            model.part("Carrier cut", "Black anodized", group).tube(p,add(p,(.006,0,0)),.0112,9)
            if not front:
                p = point(.088,.074,angle)
                model.part("Sprocket pocket", "Black anodized", group).tube(p,add(p,(-.003,0,0)),.017,10)
                p = point(.089,.047,angle)
                model.part("Drive stud", "Brass", group).tube(p,add(p,(-.008,0,0)),.0075,6)


def chassis(model):
    part = model.part
    # Low motor cradle, faceted battery enclosure and removable lid.
    part("Cell case", "Black anodized").panel(
        [(-.099,.373),(-.130,.656),(-.07,.748),(.184,.788),
         (.222,.684),(.116,.377),(.036,.338)], -.086,.086,.016)
    part("Service hatch", "Deep tide").loft([
        (-.131,.730,.057,.021),(-.026,.758,.079,.043),(.123,.790,.082,.045),
        (.210,.810,.063,.034),(.257,.817,.039,.016)])
    part("Battery seam", "Lagoon").loft([
        (-.093,.717,.079,.004),(.125,.754,.085,.006),(.196,.765,.080,.003)])
    part("Headstock", "Black anodized").tube(
        add(CROWN, mul(AXIS,-.151)), add(CROWN, mul(AXIS,-.028)), .044, 16)
    part("Keel", "Machined edge").loft([
        (-.175,.245,.052,.011),(-.107,.216,.089,.012),(.053,.212,.094,.013),
        (.118,.260,.085,.012),(.148,.357,.058,.012)])
    part("Inverter", "Black anodized").panel(
        [(.083,.300),(.132,.326),(.190,.513),(.135,.529),(.065,.355)],-.063,.063,.009)
    for j in range(8):
        y = .344 + j*.020
        z = .119 + j*.0064
        part("Inverter fins", "Machined edge").panel(
            [(z,y),(z+.023,y-.006),(z+.025,y+.001),(z+.002,y+.007)],-.067,.067)
    for side in (-1,1):
        rail = part("Box spar", "Deep tide")
        rail.panel([(-.177,.325),(-.154,.44),(.154,.797),(.284,.873),
                    (.319,.822),(-.107,.305)],side*.087,side*.119,.011)
        rail.panel([(.082,.298),(.092,.361),(.261,.781),(.338,.821),
                    (.306,.687),(.146,.303)], side*.071,side*.096,.009)
        rail.panel([(-.155,.349),(-.158,.465),(-.045,.753),(.012,.756),
                    (-.073,.376)],side*.066,side*.090,.009)
        # A line of copper and an insulated return sit between flange and lid.
        part("Phase cables", "Tangerine").route([
            (side*.079,.359,.069),(side*.096,.398,.086),(side*.094,.466,.070),
            (side*.09,.499,.047),(side*.081,.543,.035)],.0085)
        part("Cable boot", "Grip rubber").tube(
            (side*.090,.387,.081),(side*.096,.414,.085),.012,10)
        part("Lower shield", "Black anodized").panel(
            [(-.135,.229),(-.008,.209),(.051,.217),(.005,.249),(-.119,.254)],side*.077,side*.096,.006)
        part("Skid ramp", "Black anodized").panel(
            [(.005,.249),(.051,.217),(.135,.298),(.116,.310)],side*.077,side*.096,.006)
        for i in range(9):
            z = -.092 + .017*i
            part("Cell channels", "Machined edge").tube(
                (side*.087,.400,z), (side*.087,.526 + i*.012,z+.022), .0024,6)
        for y,z in ((.364,-.116),(.412,-.121),(.344,.114),(.684,.277),(.782,.271)):
            stud(model,side,.119 if z < 0 or y > .77 else .096,y,z)


def stud(model, side, x, y, z, radius=.009, group="body"):
    def at(dx):
        return side*(x+dx), y, z
    model.part("Counterbores", "Smoke", group).tube(at(-.003),at(.001),radius*1.30,10)
    model.part("Hex fasteners", "Satin alloy", group).tube(at(.0005),at(.003),radius,6)
    model.part("Sockets", "Black anodized", group).tube(at(.002),at(.0038),radius*.46,6)


def drive(model):
    part = model.part
    cy, cz = .331, -.026
    part("Drive core", "Black anodized").tube((-.101,cy,cz),(.086,cy,cz),.106,36)
    part("Stator", "Machined edge").tube((-.112,cy,cz),(-.098,cy,cz),.101,36)
    part("Gearcase", "Black anodized").tube((-.126,cy,cz),(-.111,cy,cz),.089,36,second=.101)
    part("Orange seal", "Tangerine").tube((-.128,cy,cz),(-.125,cy,cz),.064,36)
    part("Motor inset", "Smoke").tube((-.131,cy,cz),(-.126,cy,cz),.059,36)
    for i in range(12):
        a = i*tau/12
        part("Motor louvers", "Black anodized").tube(
            (-.132,cy+.032*cos(a),cz+.032*sin(a)),
            (-.132,cy+.052*cos(a+.14),cz+.052*sin(a+.14)),.0025,6)
        if i % 2 == 0:
            stud(model,-1,.126,cy+.078*cos(a),cz+.078*sin(a),.0047)
    # Chain centerline follows the two external tangents of the sprockets.
    sx = .084
    center = (sx, cy, cz)
    rear = (sx, REAR[1], REAR[2])
    part("Pinion", "Brass").tube((.078,cy,cz),(.093,cy,cz),.045,22)
    part("Pinion cap", "Machined edge").tube((.093,cy,cz),(.103,cy,cz),.017,8)
    direction = unit(sub(rear, center))
    tangent = cross((1,0,0), direction)
    angle = (.110-.046)/hypot(*sub(rear, center))
    for side in (-1,1):
        outward = add(mul(tangent, side*(1-angle**2)**.5), mul(direction,-angle))
        a, b = add(center, mul(outward,.046)), add(rear,mul(outward,.110))
        part("Chain run", "Black anodized").tube(a,b,.006,6)
        for i in range(36):
            p = add(a,mul(sub(b,a), (i+.5)/36))
            part("Chain pins", "Brass").tube(add(p,(-.006,0,0)),add(p,(.007,0,0)),.003,5)
        # Long triangle rear linkage, service slots and adjusters.
        part("Swingarm", "Black anodized").panel(
            [(-.654,.280),(-.631,.310),(-.202,.404),(-.121,.394),
             (-.107,.321),(-.269,.294),(-.618,.272)],side*.095,side*.119,.008)
        part("Spar inlay", "Machined edge").panel(
            [(-.584,.294),(-.230,.371),(-.203,.353),(-.462,.301)],side*.118,side*.120)
        part("Adjusters", "Satin alloy").panel(
            [(-.656,.288),(-.631,.307),(-.586,.313),(-.582,.287),(-.636,.276)],
            side*.119,side*.125,.001)
        stud(model,side,.126,REAR[1],REAR[2],.011)
        part("Pivot", "Machined edge").tube((0,.363,-.147),(side*.126,.363,-.147),.022,12)
        stud(model,side,.126,.363,-.147,.012)
    part("Axle", "Machined edge").tube((-.120,REAR[1],REAR[2]),(.120,REAR[1],REAR[2]),.012)
    part("Guard", "Deep tide").panel(
        [(-.635,.431),(-.498,.428),(-.153,.409),(-.10,.397),(-.182,.395),(-.615,.413)],
        .070,.099,.002)
    for z,y in ((-.442,.321),(-.213,.362)):
        part("Chainguard bracket","Black anodized").tube(
            (.112,y,z),(.095,.410,z),.007,8)
    part("Caliper", "Tangerine").panel(
        [(-.571,.335),(-.561,.360),(-.532,.353),(-.510,.321),(-.521,.295),(-.565,.299)],
        -.102,-.044,.006)
    part("Shock clevis", "Machined edge").tube((-.096,.344,-.249),(.096,.344,-.249),.016)
    start, end = (0,.344,-.249),(0,.660,-.178)
    part("Rear damper", "Satin alloy").tube(start,end,.018,14)
    part("Preload", "Black anodized").tube((0,.574,-.197),end,.032,18)
    for y,z in ((.384,-.240),(.596,-.192)):
        part("Coil seat","Black anodized").tube((0,y-.009,z-.002),(0,y+.009,z+.002),.041,16)
    part("Shock bridge","Black anodized").tube((-.074,.661,-.178),(.074,.661,-.178),.025,14)
    part("Coilover", "Tangerine").route([
        (.034*cos(i*tau/12), .389 + .204*i/96 - .007*sin(i*tau/12),
         -.239 + .046*i/96 + .034*sin(i*tau/12)) for i in range(97)],.0065,7)


def bodywork(model):
    part = model.part
    # Narrow waist, a stepped rear fender, exposed shock and ribbed saddle.
    part("Rear blade", "Midnight Atlantic").loft([
        (-.791,.892,.036,.006),(-.750,.896,.065,.014),(-.606,.859,.093,.021),
        (-.449,.808,.096,.026),(-.273,.754,.085,.021),(-.156,.734,.059,.017)])
    part("Taillight bezel", "Smoke").loft([
        (-.778,.879,.054,.012),(-.749,.878,.059,.015),(-.703,.869,.050,.010)])
    part("Tail ribbon", "Tail").loft([
        (-.782,.879,.047,.005),(-.775,.879,.052,.007)])
    part("Subframe", "Black anodized").loft([
        (-.581,.848,.060,.015),(-.357,.772,.078,.034),(-.163,.714,.068,.038),
        (-.090,.706,.057,.028)])
    part("Seat piping", "Tangerine").loft([
        (-.526,.843,.060,.005),(-.314,.780,.082,.008),(-.107,.766,.079,.007),
        (.049,.785,.067,.006),(.107,.819,.060,.006)])
    part("Seat cushion", "Seat").loft([
        (-.573,.864,.047,.011),(-.514,.866,.071,.025),(-.385,.836,.079,.033),
        (-.308,.818,.083,.036),(-.113,.792,.078,.029),(.023,.807,.067,.03),
        (.091,.831,.061,.024),(.132,.845,.052,.015)],.31)
    for i in range(6):
        z = -.456 + i*.024
        y = .853 - (z+.308)*.226
        part("Saddle ribs", "Grip rubber").tube((-.063,y,z),(.063,y,z),.0036,8)
    # Side covers share a continuous swept top edge with the hatch. The
    # lightning shape is split at its elbow to keep all faces convex.
    for side in (-1, 1):
        def flank(name, material, x0, x1, points, edge=0):
            part(name,material).panel(points, x0*side, x1*side, edge)
        flank("Battery fairing", "Midnight Atlantic", .083,.124,
              [(-.121,.604),(-.091,.732),(.118,.827),(.229,.815),(.251,.758),
               (.184,.615),(.061,.500),(-.022,.491)],.012)
        flank("Shoulder plate", "Ivory", .118,.129,
              [(-.086,.681),(-.052,.724),(.124,.814),(.226,.794),(.184,.719),
               (-.005,.651)],.003)
        flank("Tide break", "Lagoon", .123,.126,
              [(-.047,.522),(.022,.557),(.109,.634)])
        flank("Flash high", "Tangerine", .129,.132,
              [(.186,.784),(.003,.651),(.067,.651),(.211,.772)])
        flank("Flash low", "Tangerine", .128,.131,
              [(.023,.635),(.107,.664),(-.078,.549)])
        for j in range(4):
            z = .090 + j*.023
            y = .550 + j*.020
            flank("Discharge slots", "Deep tide", .123,.126,
                  [(z,y),(z+.014,y+.013),(z+.032,y+.065),(z+.014,y+.052)])
        for y,z in ((.613,-.089),(.531,.024),(.772,.214)):
            stud(model,side,.124,y,z,.0047)
        # A floating rear number panel is supported at both ends.
        part("Seat rail", "Machined edge").tube(
            (side*.061,.423,-.137),(side*.068,.814,-.429),.017,10)
        part("Upper shock mount", "Black anodized").tube(
            (0,.660,-.178),(side*.073,.688,-.238),.018,10)
        flank("Rear side shell", "Deep tide", .063,.096,
              [(-.567,.836),(-.279,.771),(-.151,.729),(-.180,.637),
               (-.286,.627),(-.475,.744)],.008)
        flank("Race plate", "Ivory", .095,.099,
              [(-.532,.818),(-.278,.758),(-.169,.722),(-.199,.654),
               (-.278,.645),(-.452,.757)],.002)
        # Slanted race digits assembled from strokes. Mirror the sign of
        # the baseline, not the number, on the far side of the bike.
        def display(u, v):
            z = -.306 - side*(.895*(u-.070) + v*.17)
            return z, .697 + v*.78 - .265*(z+.306)
        digits = (
            ((0,.065),(.060,.065),(.060,.052),(0,.052)),
            ((.044,.055),(.060,.055),(.023,0),(.006,0)),
            ((.075,.065),(.139,.065),(.139,.052),(.075,.052)),
            ((.123,.057),(.139,.057),(.139,.027),(.123,.027)),
            ((.075,.039),(.139,.039),(.139,.026),(.075,.026)),
            ((.075,.026),(.091,.026),(.091,.009),(.075,.009)),
            ((.075,.013),(.139,.013),(.139,0),(.075,0)),
        )
        for i, stroke in enumerate(digits):
            flank("Number 72","Deep tide",.098,.100 + (i%2)*.0003,
                  [display(u,v) for u,v in stroke])
        flank("Plate slash", "Tangerine",.098,.100,
              [(-.481,.798),(-.453,.790),(-.412,.736),(-.434,.752)])
        part("Foot bracket","Black anodized").tube(
            (side*.089,.339,-.116),(side*.129,.265,-.105),.015,10)
        flank("Foot platform","Machined edge",.110,.209,
              [(-.139,.265),(-.081,.265),(-.086,.253),(-.131,.253)],.003)
        for j in range(5):
            z = -.135 + .012*j
            part("Foot teeth","Satin alloy").tube(
                (side*.119,.265,z),(side*.206,.265,z),.003,5)
        stud(model,side,.130,.269,-.105,.007)


def lights(model):
    def part(name, material):
        return model.part(name, material, "steer")
    # A compact twin LED sits forward of the steering head. The whole unit,
    # including the screen and the wiring, turns with the fork.
    part("Lamp collar","Black anodized").loft([
        (.337,.857,.056,.038),(.401,.843,.086,.051),(.439,.840,.094,.056)])
    part("Wind deflector","Midnight Atlantic").loft([
        (.373,.867,.073,.050),(.420,.867,.110,.078),(.451,.846,.109,.062),
        (.469,.834,.097,.044)],.55)
    part("Lamp surround","Ivory").loft([
        (.457,.834,.098,.039),(.476,.833,.092,.036)])
    part("Lamp recess","Smoke").loft([
        (.472,.833,.087,.028),(.483,.833,.084,.026)])
    for side in (-1,1):
        def segment(x,y,to_x,to_y,r,paint):
            part("Light bars",paint).tube((side*x,y,.483),(side*to_x,to_y,.483),r,10)
        segment(.008,.839,.072,.845,.006,"Daylight")
        segment(.009,.821,.063,.826,.003,"Daylight")
        segment(.072,.845,.081,.834,.004,"Tangerine")
        part("Control cable","Grip rubber").route([
            (side*.234,1.010,.261),(side*.188,.976,.345),(side*.115,.939,.376),
            (side*.071,.894,.382)],.003)
        part("Cross brace","Black anodized").tube(
            (side*.110,1.042,.258),(side*.166,.998,.254),.008)
        part("Brace cap","Tangerine").tube(
            (side*.103,1.042,.258),(side*.114,1.042,.258),.019)
        part("Hand shield","Midnight Atlantic").panel(
            [(.241,1.025),(.256,.994),(.302,.992),(.317,1.026),
             (.310,1.046),(.262,1.049)],side*.320,side*.359,.006)
        part("Outer lip","Tangerine").tube(
            (side*.355,1.030,.307),(side*.207,1.018,.317),.008,8)
        part("Brush guard","Midnight Atlantic").tube(
            (side*.345,1.012,.306),(side*.209,1.005,.314),.018,10,second=.010)
        part("Bark mount","Black anodized").tube(
            (side*.209,1.005,.314),(side*.210,1.021,.255),.007)
    part("Dashboard","Black anodized").loft([
        (.196,.974,.045,.011),(.229,.989,.053,.016),(.264,.996,.042,.009)])
    part("LCD","Lagoon").loft([
        (.197,.984,.035,.003),(.231,1.005,.042,.002)])
    part("Console stem","Black anodized").tube((0,.952,.280),(0,.983,.236),.014)
    part("Bar cushion","Deep tide").tube((-.106,1.042,.258),(.106,1.042,.258),.019,14)


def build(source):
    model = Model(FINISHES)
    running_gear(model, source)
    chassis(model)
    drive(model)
    bodywork(model)
    lights(model)
    return model


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Pinned tevy Dirt Bike v1 LOD0 GLB")
    parser.add_argument("out", type=Path, help="New directory outside the repository")
    args = parser.parse_args()
    if args.out.resolve().is_relative_to(Path(__file__).resolve().parents[2]):
        parser.error("Keep generated models outside the repository")
    model = build(args.source)
    digest = model.write(args.out, LANDMARKS)
    print("Volta 72 / %d vertices / %d triangles" % model.geometry())
    print("SHA-256", digest)


if __name__ == "__main__":
    main()
