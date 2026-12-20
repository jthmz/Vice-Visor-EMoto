"""Ember MX. Independent electric motocross geometry for Vice Visor.

python -B ember.py tevy-lod0.glb new-output-directory
Uses only the standard library and the E-Moto project's own metric mesh tools.
"""
from __future__ import annotations
import argparse
from hashlib import sha256
import json
from math import sin, cos, radians, tau, hypot
from pathlib import Path
import struct
import sys

HERE = Path(__file__).resolve().parent
TOOLS = HERE.parent

# sRGB, metalness, perceptual roughness and a small amount of emission.
PAINT = {
    'Scarlet':    ('eb1624', .13, .235, 0),
    'Heat':       ('ff3730', .09, .28, 0),
    'Carmine':    ('9a1021', .13, .32, 0),
    'Amber':      ('ff9419', .27, .26, 0),
    'Porcelain':  ('f8f5ec', .07, .21, 0),
    'Lacquer':    ('17191e', .37, .21, 0),
    'Carbon':     ('282e34', .42, .31, 0),
    'Gripper':    ('1c1e22', .03, .82, 0),
    'Nubuck':     ('343639', .02, .73, 0),
    'Rubber':     ('28282a', .01, .70, 0),
    'Tread':      ('353437', .02, .81, 0),
    'Hard black': ('1f2329', .80, .28, 0),
    'Magnesium':  ('525b63', .73, .39, 0),
    'Forged':     ('87919b', .78, .27, 0),
    'Machined':   ('c5ced1', .82, .24, 0),
    'Steel':      ('939698', .90, .32, 0),
    'Bronze':     ('ce9351', .78, .29, 0),
    'Straw':      ('e9bf74', .67, .24, 0),
    'Shadow':     ('101419', .11, .49, 0),
    'Screen':     ('45dfbe', .15, .19, .42),
}
FRONT = (0., .347, .745)
REAR = (0., .340, -.742)
TOP = (0., 1.075, .349374334)
AXIS = (0., cos(radians(27)), -sin(radians(27)))


def fork_and_wheels(model, source):
    """Keep all triangles of both wheels, with the full-scale original normals."""
    tri = {'fw': 0, 'rw': 0}
    for name, material, vertices, faces in tevy.parts(source):
        role = 'steer' if name.startswith('fork') else ('fw' if name.startswith('wheel_F') else 'rw')
        dz = 0 if role == 'rw' else .017
        for k, shell in enumerate(islands(vertices, faces)):
            if material:
                paint = {1: 'Machined', 2: 'Steel', 3: 'Steel'}[material]
                if role == 'steer' and material == 1 and k < 2:
                    paint = 'Hard black'
                if role == 'rw' and material == 1 and k == 2:
                    paint = 'Bronze'
            elif role == 'steer':
                # Replace the mudguard, rear-facing number plate and bar pad.
                if k in (0, 1, 11, 12, 19):
                    continue
                paint = {2:'Rubber', 3:'Rubber', 4:'Rubber', 9:'Bronze', 10:'Bronze',
                         38:'Forged', 39:'Steel', 49:'Carbon', 50:'Carbon',
                         55:'Forged', 56:'Forged'}.get(k, 'Gripper' if 20 <= k <= 35 else 'Hard black')
            else:
                paint = {1904:'Rubber', 672:'Hard black', 996:'Bronze',
                         12:'Tread', 28:'Steel'}.get(len(shell), 'Forged')
            surface = model.part(name.replace('_',' '), paint, role)
            for face in shell:
                pts, normals = zip(*(vertices[i] for i in face))
                def move(p):
                    x, y, z = p
                    if role == 'steer' and abs(x) > .205:
                        x = (.205 + (abs(x)-.205)*.938) * (1 if x > 0 else -1)
                    return x, y, z+dz
                surface.tri([move(p) for p in pts], normals)
            if role in tri:
                tri[role] += len(shell)
    assert tri == {'fw':5868, 'rw':6944}
    for group, hub, r, extent in [('fw', FRONT, .263, .0245), ('rw', REAR, .235, .0346)]:
        def point(x, radius, theta):
            return add(hub, (x, radius*cos(theta), radius*sin(theta)))
        # Two interleaved spoke courses with independent anchor points at the flange.
        for i in range(36):
            sign = (-1,1)[i%2]
            theta = tau*i/36
            a = point(.040*sign, .051, theta + (.52 if i%4 < 2 else -.52))
            b = point(.55*extent*sign, r, theta)
            model.part('Crossed spokes','Machined',group).tube(a,b,.0019,6,False)
            model.part('Spoke nipples','Bronze',group).tube(add(b,mul(unit(sub(a,b)),.014)),b,.003,6,False)
        for side in (-1,1):
            for sector in range(3):
                for i,(a,b,finish) in enumerate([(0,.31,'Scarlet'),(.34,.44,'Porcelain'),(.47,.52,'Heat')]):
                    step = (b-a)/6
                    for n in range(6):
                        start = sector*tau/3 + a + step*n
                        points = [point(extent*side,s,t) for s,t in
                                  ((r-.002,start),(r+.005,start),(r+.005,start+step),(r-.002,start+step))]
                        model.part('Bead flash',finish,group).quad(*(points if side > 0 else points[::-1]))
        front = group == 'fw'
        for i in range(24):
            a = tau*i/24
            x, rad = (-.0608,.119) if front else (-.0698,.104)
            p = point(x,rad+(.004 if i%2 else 0),a)
            model.part('Drill shadow','Shadow',group).tube(p,add(p,(.002,0,0)),.0038,7)
            if i%4 == 0:
                p=point(x,rad-.018,a)
                model.part('Rotor button','Bronze',group).tube(p,add(p,(.005,0,0)),.0052,8)
                if not front:
                    p=point(.102,.086,a)
                    model.part('Web relief','Shadow',group).tube(p,add(p,(-.003,0,0)),.019,10)


def cell_bank(m, s):
    """Cast side cover. A tapered bank of recessed cells sits below each air scoop."""
    # Pointed ends face up and down. Odd rows sit astride the previous web.
    # Step outward from the flange, into the lip, then back into the dark cell.
    # The lip has a real edge for highlights, even when viewed nearly head-on.
    pitch = .016 * 3**.5
    for row, count in enumerate((2, 3, 6, 7, 8, 9, 10)):
        y = .492 + .024*row
        for i in range(count):
            z = .080 + (i-(count-1)*.5)*pitch
            if s < 0 and hypot(y-.487,z+.021) < .122:
                continue  # keep clear of the motor flange on this side

            def rim(x, radius):
                return [(s*x, y+radius*cos(tau*j/6), z+s*radius*sin(tau*j/6))
                        for j in range(6)]
            base = rim(.106, .0159)
            edge = rim(.115, .0158)
            lip = rim(.116, .0129)
            well = rim(.109, .0107)
            m.part('Cell webs','Magnesium').bridge(base, edge)
            m.part('Cell bevels','Forged').bridge(edge, lip)
            m.part('Cell pockets','Carbon').bridge(lip, well)
            m.part('Cell floors','Shadow').cap(well)


def chassis(m):
    p = m.part
    p('Head stock','Hard black').tube(add(TOP,mul(AXIS,-.167)),add(TOP,mul(AXIS,.028)),.043,18)
    shell = [(-.128,.583),(-.085,.750),(.098,.933),(.287,.923),
             (.319,.835),(.185,.481),(.088,.418),(-.054,.450)]
    p('Cell enclosure','Magnesium').panel(shell,-.10,.10,.021)
    p('Vault','Carbon').loft([(-.14,.815,.060,.052),(.012,.878,.097,.064),
                            (.138,.936,.105,.054),(.233,.979,.067,.036),(.312,1.005,.040,.024)])
    p('Skid plate','Hard black').loft([(-.181,.389,.068,.008),(-.123,.353,.106,.014),
                                    (.052,.356,.117,.016),(.153,.403,.109,.014),(.204,.514,.081,.008)])
    p('Belly rib','Forged').loft([(-.096,.343,.046,.004),(.046,.345,.048,.006),
                               (.157,.396,.041,.005),(.202,.490,.025,.004)])
    for s in (-1,1):
        def side(tag, color, x, w, profile, b=.004):
            p(tag,color).panel(profile,s*x,s*(x+w),b)
        side('Battery flange','Carbon',.097,.011,[(-.102,.538),(-.064,.721),(.094,.907),
                                               (.266,.902),(.299,.827),(.172,.492),(.052,.443)])
        cell_bank(m, s)
        # The lower half of the V follows the sloping pack rather than the skid.
        side('Cell keel','Magnesium',.098,.020,[(.065,.447),(.180,.507),
                                               (.183,.535),(.065,.470)],.004)
        side('Cell keel','Magnesium',.098,.020,[(-.080,.534),(.065,.447),
                                               (.065,.470),(-.060,.541)],.004)
        side('Keel bevel','Forged',.118,.002,[(.065,.454),(.162,.505),
                                               (.169,.516),(.065,.463)],.0004)
        p('Upper truss','Carbon').route([(s*.085,.793,-.155),(s*.091,.874,-.019),
                                         (s*.077,.94,.219),(s*.027,1.016,.376)],.022,11)
        p('Trailing spar','Hard black').route([(s*.071,.826,-.127),(s*.081,.710,-.190),
                                               (s*.093,.497,-.197),(s*.090,.438,-.150)],.021,10)
        p('Seat stay','Carbon').route([(s*.068,.741,-.189),(s*.075,.905,-.475),
                                       (s*.056,.995,-.704)],.015,10)
        side('Pivot casting','Magnesium',.091,.031,[(-.228,.456),(-.211,.565),(-.175,.642),
                                                  (-.137,.619),(-.116,.441),(-.151,.381),(-.205,.384)],.008)
        side('Nose guard','Carbon',.069,.036,[(.101,.369),(.199,.427),(.234,.628),(.156,.501)],.005)
        side('Sump edge','Magnesium',.097,.017,[(-.107,.354),(.052,.355),(.145,.401),(.079,.394)])
        p('Insulated leads','Amber').route([(s*.096,.476,.121),(s*.122,.494,.151),
            (s*.122,.524,.187),(s*.121,.595,.214),(s*.116,.661,.240),
            (s*.093,.686,.248)],.0058)
        for y,z in ((.532,.190),(.610,.220)):
            p('Cable gland','Hard black').tube((s*.121,y-.009,z-.0035),
                                                (s*.121,y+.009,z+.0035),.0095,10)
        for y,z in ((.568,-.190),(.413,-.165),(.443,.139),(.564,.188)):
            stud(m,s,.123 if z<0 else .107,y,z,.0062)
        side('Peg perch','Hard black',.10,.050,[(-.196,.385),(-.176,.420),(-.119,.395),(-.135,.358)])
        side('Foot peg','Forged',.137,.083,[(-.189,.366),(-.124,.367),(-.125,.350),(-.180,.350)],.003)
        for i in range(6):
            z = -.185+.011*i
            p('Serrations','Machined').tube((s*.144,.366,z),(s*.217,.366,z),.0028,5)
    for i in range(11):
        t = i/10
        z = .186 + .111*t
        y = .493 + .297*t
        p('Cooling ribs','Forged').loft([(z-.015,y+.002,.086,.003),(z+.011,y,.081,.002)])


def machinery(m):
    p = m.part
    base = .487,-.021
    def boss(name,color,x,t,r,n=28,end=None):
        p(name,color).tube((x,*base),(t,*base),r,n,second=end)
    boss('Motor drum','Carbon',-.118,.090,.116,36)
    boss('Machined flange','Forged',-.125,-.116,.113,36)
    boss('Rotor housing','Magnesium',-.139,-.124,.097,36,.109)
    boss('Service cover','Hard black',-.143,-.136,.082,36)
    boss('Ring seal','Bronze',-.144,-.141,.056,36)
    boss('Inspection cap','Lacquer',-.146,-.143,.051,36)
    boss('Centre hex','Forged',-.148,-.144,.015,6)
    for i in range(18):
        a=tau*i/18
        def face(r,t): return (-.143,base[0]+r*cos(t),base[1]+r*sin(t))
        p('Induction ring','Magnesium').tube(face(.058,a),face(.080,a+.095),.0023,6)
        if i%3==0:
            stud(m,-1,.140,base[0]+.087*cos(a),base[1]+.087*sin(a),.0054)
    sx=.098
    a0,b0=(sx,.49,-.114),(sx,*REAR[1:])
    p('Output flange','Hard black').tube((.082,*a0[1:]),(.096,*a0[1:]),.065,24)
    p('Pinion','Bronze').tube((.093,*a0[1:]),(.104,*a0[1:]),.041,22)
    p('Pinion nut','Steel').tube((.102,*a0[1:]),(.112,*a0[1:]),.019,6)
    direction = unit(sub(b0,a0))
    tangent = cross((1.,0.,0.),direction)
    slope = (.127-.044)/hypot(*sub(b0,a0))
    # Close both chain returns over the respective drive diameters.
    from math import acos
    for centre,r,extent,n,sense in ((b0,.127,acos(-slope),23,1),(a0,.044,acos(slope),9,-1)):
        pts=[add(centre,add(mul(direction,sense*r*cos(angle)),mul(tangent,r*sin(angle))))
             for angle in [extent*(2*i/n-1) for i in range(n+1)]]
        p('Chain return','Hard black').route(pts,.0066,6)
        for c in pts[1:-1]:
            p('Gold rollers','Bronze').tube(add(c,(-.007,0,0)),add(c,(.007,0,0)),.0035,5)
    for s in (-1,1):
        v = add(mul(tangent,s*(1-slope*slope)**.5),mul(direction,-slope))
        a=add(a0,mul(v,.044))
        b=add(b0,mul(v,.127))
        p('Chain guide','Hard black').tube(a,b,.0063,6)
        for i in range(40):
            c=add(a,mul(sub(b,a),(i+.5)/40))
            p('Gold rollers','Bronze').tube(add(c,(-.007,0,0)),add(c,(.007,0,0)),.0035,5)
        def side(tag,color,x,w,points,edge=.004):
            p(tag,color).panel(points,s*x,s*(x+w),edge)
        side('Swingarm','Forged',.109,.028,[(-.778,.336),(-.758,.370),(-.292,.491),
                                           (-.196,.487),(-.161,.423),(-.268,.379),(-.738,.308)],.009)
        side('Swingarm channel','Magnesium',.136,.002,[(-.624,.365),(-.283,.466),(-.234,.452),
                                                    (-.259,.412),(-.636,.350)],.0004)
        side('Brushed lip','Machined',.138,.002,[(-.609,.365),(-.305,.451),(-.264,.451),(-.273,.444)])
        side('Axle block','Steel',.135,.011,[(-.771,.342),(-.761,.361),(-.670,.375),
                                           (-.665,.342),(-.758,.322)],.002)
        stud(m,s,.148,.34,-.742,.013)
        stud(m,s,.14,.447,-.204,.015)
        for y,z in ((.341,-.693),(.383,-.381)):
            stud(m,s,.139,y,z,.0053)
    p('Pivot axle','Hard black').tube((-.138,.447,-.204),(.138,.447,-.204),.029,20)
    p('Rear axle','Steel').tube((-.150,.34,-.742),(.150,.34,-.742),.012,12)
    p('Rear caliper','Hard black').panel([(-.698,.414),(-.661,.443),(-.605,.413),
                                          (-.607,.362),(-.662,.369)],-.113,-.054,.004)
    p('Hydraulic line','Rubber').route([(-.095,.401,-.649),(-.108,.426,-.530),
                                       (-.110,.484,-.308),(-.104,.527,-.255)],.0032)
    p('Shock bridge','Magnesium').tube((-.092,.432,-.285),(.092,.432,-.285),.022,12)
    p('Shock mount','Hard black').tube((-.075,.799,-.178),(.075,.799,-.178),.026,12)
    a,b=(0,.432,-.285),(0,.799,-.178)
    def point(t): return add(a,mul(sub(b,a),t))
    p('Damper rod','Machined').tube(a,b,.016,16)
    p('Shock canister','Magnesium').tube(point(.49),point(.95),.031,20)
    for t in (.156,.832,.895):
        p('Coil collar','Straw').tube(point(t-.026),point(t+.022),.049,17)
    p('Single shock spring','Scarlet').route([
        (.039*cos(i*tau/15),point(.183+.623*i/120)[1]-.011*sin(i*tau/15),
         point(.183+.623*i/120)[2]+.037*sin(i*tau/15)) for i in range(121)],.006,8)


def coachwork(m):
    """Tapered, folded side shells. Each profile is z, floor, ridge, outer X at ridge."""
    p = m.part
    def blade(name,finish,s,rings):
        sheet = p(name,finish)
        prev = None
        for z,lo,hi,x in rings:
            # In section: tapered lower return, hard ridge, inboard underseat lip.
            profile = [(x-.026,lo),(x-.019,lo),(x,lo+.38*(hi-lo)),
                       (x-.006,lo+.8*(hi-lo)),(x-.021,hi),(x-.057,hi-.003),
                       (x-.049,lo+.48*(hi-lo))]
            ring = [(s*a,b,z) for a,b in profile]
            if s<0: ring.reverse()
            if prev is None: sheet.cap(ring[::-1])
            else: sheet.bridge(prev,ring)
            prev = ring
        sheet.cap(prev)
    p('Rear fender','Scarlet').loft([(-1.032,1.099,.037,.006),(-.992,1.099,.080,.010),
        (-.861,1.073,.105,.019),(-.695,1.036,.112,.023),(-.497,.981,.098,.024),
        (-.286,.925,.070,.015),(-.161,.899,.058,.013)],.6)
    p('Rear spine','Heat').loft([(-1.022,1.105,.006,.002),(-.953,1.103,.020,.004),
        (-.852,1.090,.030,.008),(-.728,1.064,.022,.007),(-.609,1.028,.013,.006)])
    p('Undertray','Carbon').loft([(-.996,1.088,.055,.005),(-.840,1.046,.078,.012),
        (-.615,.986,.085,.011),(-.402,.940,.082,.015),(-.240,.878,.073,.028)])
    p('Saddle base','Lacquer').loft([(-.707,1.043,.084,.009),(-.525,.994,.093,.023),
        (-.349,.956,.084,.026),(-.157,.906,.070,.026),(.034,.879,.062,.028),
        (.195,.939,.062,.024),(.284,.989,.052,.018)])
    seat = [(-.782,1.070,.068,.009),(-.690,1.051,.081,.027),(-.589,1.028,.09,.038),(-.472,1.001,.092,.044),
            (-.335,.968,.082,.047),(-.196,.936,.074,.050),(-.088,.915,.069,.049),
            (.011,.913,.067,.047),(.086,.933,.068,.044),(.180,.981,.062,.033),(.254,1.013,.052,.019)]
    p('Gripper seat','Gripper').loft(seat,.42)
    for i in range(13):
        z = -.58+.040*i
        a,b = next((a,b) for a,b in zip(seat,seat[1:]) if a[0]<=z<=b[0])
        _,y,w,h=add(a,mul(sub(b,a),(z-a[0])/(b[0]-a[0])))
        p('Traction ribs','Nubuck').route([(-.89*w,y+.69*h,z-.013),(-.55*w,y+h,z),
                (0,y+h,z+.005),(.55*w,y+h,z),(.89*w,y+.69*h,z-.013)],.0035,6)
    p('Carbon crown','Lacquer').loft([(.114,.973,.076,.016),(.195,.991,.083,.025),
        (.270,1.024,.072,.027),(.311,1.038,.049,.016),(.345,1.038,.038,.010)])
    for s in (-1,1):
        blade('Knife tail','Scarlet',s,[(-.992,1.087,1.101,.068),(-.826,1.033,1.067,.107),
              (-.680,.941,1.042,.119),(-.510,.838,.992,.130),(-.320,.737,.943,.134),
              (-.254,.740,.922,.116),(-.187,.839,.911,.101),(-.154,.884,.900,.089)])
        blade('Seat welt','Lacquer',s,[(-.489,.983,1.005,.111),(-.338,.936,.970,.113),
              (-.234,.896,.936,.106),(-.145,.876,.915,.105),(-.035,.883,.914,.107)])
        blade('Knee guard','Carbon',s,[(-.272,.772,.860,.113),(-.183,.710,.854,.116),
              (-.118,.697,.826,.120),(-.060,.709,.773,.118),(.022,.707,.718,.120)])
        # A slim knee pocket feeds the upper blade. Leave an open dark reveal
        # between the red blade and the lower chin, with space for the cells.
        blade('Air tunnel','Shadow',s,[(-.283,.795,.886,.108),(-.150,.648,.890,.103),
              (-.030,.654,.910,.113),(.082,.660,.937,.122),(.194,.689,.978,.126),
              (.267,.755,.987,.125),(.298,.835,.936,.114)])
        blade('Chin spoiler','Carmine',s,[(-.111,.736,.745,.115),(.015,.653,.735,.133),
              (.125,.671,.743,.146),(.242,.761,.800,.140),(.313,.838,.848,.121)])
        flank=[(-.218,.879,.902,.111),(-.126,.806,.900,.117),(-.035,.737,.910,.122),
              (.053,.717,.935,.139),(.145,.758,.973,.154),(.234,.822,1.001,.158),
              (.286,.870,.985,.152),(.302,.901,.961,.143),(.321,.939,.949,.137)]
        blade('Flywing','Scarlet',s,flank)
        # Paint follows the swept compound cheek instead of hovering on a flat decal.
        def cheek(z,q,d=.0015):
            a,b=next((a,b) for a,b in zip(flank,flank[1:]) if a[0]<=z<=b[0])
            t=(z-a[0])/(b[0]-a[0])
            # Same triangle diagonal as Mesh.bridge, mirrored on the opposite cheek.
            v=(q-.38)/.42
            def edge(section,u):
                z,lo,hi,x=section
                return s*(x-.006*u+d),lo+(.38+.42*u)*(hi-lo),z
            if s<0: v=1-v
            def at(t,u): return edge((a,b)[t],u if s>0 else 1-u)
            if v>=t:
                return add(mul(at(0,0),1-v),add(mul(at(0,1),v-t),mul(at(1,1),t)))
            return add(mul(at(0,0),1-t),add(mul(at(1,0),t-v),mul(at(1,1),v)))
        def stripe(tag,paint,controls,d):
            prev = None
            for a,b in zip(controls,controls[1:]):
                for i in range(13):
                    if i==0 and prev: continue
                    z,l,h=add(a,mul(sub(b,a),i/12))
                    cur=cheek(z,l,d),cheek(z,h,d)
                    if prev is not None:
                        quad=(prev[0],prev[1],cur[1],cur[0])
                        p(tag,paint).quad(*(quad if s>0 else quad[::-1]))
                    prev=cur
        # Sample the paint at each hard break so the sweep stays flush in a turn.
        stripe('Jet intake','Lacquer',[(-.126,.491,.496),(-.035,.424,.632),
               (.053,.397,.708),(.145,.432,.695),(.234,.542,.664),
               (.286,.699,.704)],.0012)
        stripe('Long sweep','Heat',[(-.126,.520,.524),(-.035,.652,.674),
               (.053,.718,.79),(.145,.71,.782),(.234,.666,.735),(.286,.707,.711)],.00125)
        stripe('Hot edge','Carmine',[(-.035,.399,.403),(.053,.388,.394),
               (.145,.389,.416),(.234,.448,.527),(.286,.632,.641)],.00125)
        stripe('Ember spark','Porcelain',[(.007,.463,.471),(.053,.446,.547),
               (.145,.628,.672),(.198,.66,.666)],.0022)
        stripe('Afterglow','Amber',[(.067,.445,.450),(.092,.454,.508),(.145,.592,.597)],.0022)
        def fin(tag,color,x,yz,w=.0024):
            p(tag,color).panel(yz,s*x,s*(x+w),.00045)
        # Black race panel with a forward edge and a separate recessed lower slash.
        fin('Race panel','Lacquer',.128,[(-.61,.951),(-.586,.990),(-.369,.938),(-.285,.895),
                                     (-.279,.781),(-.368,.798),(-.525,.884)],.009)
        fin('Lower lip','Carmine',.132,[(-.564,.887),(-.368,.784),(-.278,.762),(-.350,.760)])
        for i in range(2):
            z=-.47 + .077*i
            base=.853-.028*i
            fin('Number eleven','Porcelain',.1374,[(z,base),(z+.036,base-.011),
                (z+.072,base+.076),(z+.036,base+.088)])
            t=z+(.032 if s<0 else .062)
            fin('Number corner','Porcelain',.1375,[(t,base+.086),(t+.023*s,base+.072),
                (t+.026*s,base+.058),(t-.008*s,base+.062)])
        fin('Team dash','Amber',.1377,[(-.559,.927),(-.508,.913),(-.481,.919),(-.546,.937)])
        # Three slanted vanes bridge the intake below the upper blade.
        for i in range(3):
            z = .139 + .033*i
            y = .719 + .023*i
            fin('Intake vanes','Magnesium',.123,[(z,y),(z+.008,y),
                (z+.026,y+.081),(z+.017,y+.081)],.010)
        for y,z in ((.848,-.301),(.964,-.542)):
            stud(m,s,.138,y,z,.0055)
        for z,q in ((.258,.47),(-.042,.732)):
            x,y,_=cheek(z,q)
            stud(m,s,abs(x),y,z,.0055)


def front(m):
    def part(n,c): return m.part(n,c,'steer')
    # Fork follows the original steering axis. Number board and black return sit in front.
    # A broad crown above the fork tapers down over the leading tread.
    part('MX blade','Scarlet').loft([(.306,.834,.041,.006),(.403,.873,.071,.024),
        (.482,.906,.092,.030),(.615,.939,.109,.032),(.765,.942,.107,.028),
        (.920,.915,.090,.016),(1.014,.878,.061,.010)],.48)
    part('Fender ridge','Heat').loft([(.459,.924,.044,.008),(.615,.968,.048,.009),
        (.765,.967,.038,.007),(.920,.928,.018,.006),(1.005,.891,.005,.003)])
    part('Front shield','Scarlet').loft([(.386,1.108,.105,.037),(.428,1.081,.127,.099),
        (.462,1.034,.128,.117),(.505,.994,.095,.076),(.523,.974,.059,.021)],.41)
    part('Number board','Lacquer').loft([(.425,1.14,.096,.035),(.478,1.080,.115,.088),
        (.510,1.025,.098,.057),(.525,.998,.066,.029)],.30)
    # The nose plate faces +Z. Its two strips remain obvious against both red and carbon.
    for s in (-1,1):
        def sweep(name,finish,sections):
            mesh=part(name,finish)
            finish_ring=None
            for x,y,z,w,d in sections:
                ring=[(s*x+w,y,z+d),(s*x+w,y,z-d),(s*x-w,y,z-d),(s*x-w,y,z+d)]
                if finish_ring is None: mesh.cap(ring[::-1])
                else: mesh.bridge(finish_ring,ring)
                finish_ring=ring
            mesh.cap(finish_ring)
        sweep('Number eleven','Porcelain',[(.03,.996,.526,.015,.0015),(.03,1.027,.526,.015,.0015),
              (.03,1.082,.511,.015,.0015),(.03,1.140,.4896,.015,.0015)])
        sweep('Number accent','Amber',[(.030,.980,.526,.015,.0015),(.030,.986,.526,.015,.0015)])
        sweep('Board flank','Heat',[(.074,.983,.513,.005,.003),(.115,1.064,.479,.010,.005),
              (.114,1.155,.445,.011,.004)])
        part('Cable loops','Rubber').route([(s*.241,1.196,.303),(s*.205,1.219,.346),
            (s*.163,1.190,.391),(s*.126,1.143,.408),(s*.089,1.115,.383)],.0035,7)
        # Short guards on each stanchion, leaving the polished sliders visible.
        part('Lower blades','Scarlet').panel([(.608,.586),(.589,.659),(.614,.674),
                   (.705,.493),(.720,.423),(.690,.428)],s*.096,s*.124,.004)
        part('Guard chevron','Porcelain').panel([(.613,.562),(.616,.609),(.654,.538),(.668,.461)],
                                            s*.124,s*.126)
        for y in (.708,.731,.844):
            z=.745-(y-.347)*.50953
            part('Dust seal','Hard black').tube((s*.098,y,z),(s*.098,y+.013,z-.0066),.033,12)
    part('Bar pad','Carbon').tube((-.123,1.204,.316),(.123,1.204,.316),.029,18)
    part('Cradle','Hard black').tube((0,1.130,.320),(0,1.204,.295),.021,12)
    part('Readout','Lacquer').loft([(.226,1.207,.056,.012),(.247,1.224,.083,.019),
                                  (.299,1.250,.085,.018),(.314,1.261,.072,.013)])
    part('Glass','Carbon').loft([(.242,1.242,.065,.002),(.298,1.270,.071,.002)])
    for i in range(9):
        x=-.057+i*.012
        part('Charge','Screen' if i<7 else 'Gripper').tube((x,1.249,.250),(x+.009,1.249,.250),.002,6)
    part('Cradle clamp','Hard black').tube((0,1.196,.269),(0,1.241,.279),.028,12)


def generate(source):
    m=Model(PAINT)
    fork_and_wheels(m,source)
    chassis(m)
    machinery(m)
    coachwork(m)
    front(m)
    return m


def export(m, dest):
    """Retain the project's flat, rigid GLB convention without assigning a game ID."""
    raw=m.glb()
    n=struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:20+n])
    doc['asset']['generator']='Vice Visor / Ember MX'
    doc['asset']['copyright']=tevy.CREDIT+'. Original Ember MX conversion by Joe Martin and Vice Visor contributors.'
    meta=json.dumps(doc,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    blob=struct.pack('<4sIII4s',b'glTF',2,len(raw)-n+len(meta),len(meta),b'JSON')+meta+raw[20+n:]
    digest=sha256(blob).hexdigest()
    anchors=dict(sourceSha256=digest, front=FRONT,rear=REAR,
                 steerTop=TOP,steerBottom=add(TOP,mul(AXIS,-.18)))
    dest.mkdir(exist_ok=False)
    (dest/'ember-mx.glb').write_bytes(blob)
    (dest/'landmarks.json').write_text(json.dumps(anchors,indent=2)+'\n',encoding='utf-8',newline='\n')
    (dest/'CREDITS.txt').write_text(
        'Ember MX / an independent electric motocross study by Joe Martin and Vice Visor contributors.\n'
        'Original body, frame, electric drive, cockpit, suspension details, spoke lacing and finishes.\n'
        'Fork, handlebars and wheel assemblies adapted from '+tevy.CREDIT+'\n'
        'https://creativecommons.org/publicdomain/zero/1.0/\n'+tevy.SOURCE+'\n'
        'Original input SHA-256 '+tevy.SHA256+'\n'
        'Original Ember shrouds, tail and recessed cell casting inspired by the Stark VARG MX 1.2.\n'
        'Independent artwork. No Stark logos or models. No affiliation with or approval by Stark Future.\n'
        'https://starkfuture.com/products/stark-varg\n'
        'https://sama.nu/app/uploads/2024/10/varg-12-specsheetv.pdf\n',encoding='utf-8',newline='\n')
    print('Ember MX / %d vertices, %d triangles' % m.geometry())
    print('SHA-256',digest)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,help='Pinned tevy Dirt Bike v1 LOD0 GLB')
    parser.add_argument('out',type=Path,help='New directory outside the repository')
    args=parser.parse_args()
    sys.path.insert(0,str(TOOLS))
    from model import Model, add, mul, sub, unit, cross
    import tevy
    from volta import islands
    def stud(m,s,x,y,z,r):
        def pt(dx): return (s*(x+dx),y,z)
        m.part('Recess','Shadow').tube(pt(-.003),pt(.0008),r*1.3,10)
        m.part('Hex heads','Machined').tube(pt(.0003),pt(.003),r,6)
        m.part('Sockets','Hard black').tube(pt(.002),pt(.0038),r*.5,6)
    dest=args.out.resolve()
    if dest.is_relative_to(HERE.parents[2]) or dest.exists():
        parser.error('Choose a new output folder outside the source tree.')
    export(generate(args.source), dest)
