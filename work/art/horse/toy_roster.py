"""Reference-led riding adaptations. Executed by create_racehorse.py.

The continuous profile meshes below replace the former shared sphere-face dolls.
Dimensions are in the saddle's local coordinates, front is +Y, up is +Z.
"""
lip=mat('WarmLip',(.57,.22,.15),.45)
mouth=mat('SmileInterior',(.12,.025,.022),.52)
peach=mat('PorcelainSkin',(.96,.72,.58),.30)
earpink=mat('EarWarmth',(.77,.40,.29),.53)
hatbrown=mat('WoodyHat',(.33,.16,.072),.49)
stitch=mat('HatStitch',(.72,.49,.28),.63)
darkblue=mat('AlienBelt',(.025,.065,.23),.46)
greenlip=mat('AlienLip',(.31,.57,.06),.45)

def profile(name,rings,m,g,segments=32,sub=1):
    """Closed ring loft along Z. Ring=(z,width,frontDepth,backDepth,centerY).
    Shared end poles avoid coincident vertices and zero-length pole edges.
    """
    verts=[];faces=[]
    z,rx,rf,rb,cy=rings[0];verts.append((0,cy,z))
    for z,rx,rf,rb,cy in rings[1:-1]:
        for i in range(segments):
            a=math.tau*i/segments;c=math.cos(a)
            verts.append((rx*math.sin(a),cy+c*(rf if c>=0 else rb),z))
    z,rx,rf,rb,cy=rings[-1];top=len(verts);verts.append((0,cy,z))
    for i in range(segments):faces.append((0,1+(i+1)%segments,1+i))
    for j in range(len(rings)-3):
        for i in range(segments):
            a=1+j*segments+i;b=1+j*segments+(i+1)%segments
            faces.append((a,b,b+segments,a+segments))
    start=1+(len(rings)-3)*segments
    for i in range(segments):faces.append((start+i,start+(i+1)%segments,top))
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
    ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob);finish(ob,name,m,g)
    uv=me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices:
            co=me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv=(math.atan2(co.x,co.y)/math.tau+.5,(co.z-rings[0][0])/(rings[-1][0]-rings[0][0]))
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
    if sub:
        mod=ob.modifiers.new('Sculpted continuous form','SUBSURF');mod.levels=1
        bpy.context.view_layer.objects.active=ob;bpy.ops.object.modifier_apply(modifier=mod.name)
    return ob

def panel(name,points,m,g,thickness=.006):
    me=bpy.data.meshes.new(name);me.from_pydata(points,[],[tuple(range(len(points)))]);me.update()
    ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob);finish(ob,name,m,g)
    uv=me.uv_layers.new(name='UVMap')
    for loop in me.loops:
        co=me.vertices[loop.vertex_index].co
        uv.data[loop.index].uv=(.5+co.x*2.7,co.z*2.3)
    mod=ob.modifiers.new('Fitted cloth thickness','SOLIDIFY');mod.thickness=thickness
    bpy.context.view_layer.objects.active=ob;bpy.ops.object.modifier_apply(modifier=mod.name)
    return ob

def eye_detail(g,x,y,z,rx,rz,iris,skinmat,browmat=brown,female=False,brow_tilt=0,brow=True):
    # Eyeballs sit in the shaped face with skinned upper/lower rims, circular irises.
    first=len(ALL)
    ell('Sclera',(x,y,z),(rx,.019,rz),white,g,seg=24,rings=16)
    ir=rx*.52
    ell('Iris',(x,y+.018,z-.001),(ir,.005,ir*1.04),iris,g,seg=24,rings=14)
    ell('Pupil',(x,y+.023,z-.001),(ir*.47,.003,ir*.53),black,g,seg=20,rings=12)
    ell('EyeCatchlight',(x-ir*.25,y+.026,z+ir*.35),(ir*.18,.002,ir*.18),white,g,seg=12,rings=8)
    upper=[];lower=[]
    for i in range(9):
        a=math.pi*i/8
        upper.append((x-rx*math.cos(a),y+.004+.018*math.sin(a),z+rz*math.sin(a)))
        lower.append((x-rx*math.cos(a),y+.003+.013*math.sin(a),z-rz*math.sin(a)))
    curve('UpperLid',upper,.0025,skinmat,g)
    if female:
        curve('PaintedUpperLash',[(a,b+.003,c+.001) for a,b,c in upper],.0025,brown,g)
        s=1 if x>0 else -1
        for k in range(3):
            curve('OuterLash',[(x+s*(rx-.01*k),y+.007,z+.012+.01*k),(x+s*(rx+.014-.005*k),y+.008,z+.032+.014*k)],.0028,brown,g)
    s=1 if x>0 else -1
    if brow:curve('ExpressiveBrow',[(x-rx*.88,y-.002,z+rz+.025),(x,y+.002,z+rz+.038),(x+rx*.88,y-.002,z+rz+.027)],.0055 if female else .0065,browmat,g)
    # Fit the whole socket to the lateral cheek/temple surface, rather than
    # leaving the outer white edge and lids floating in front of the skull.
    pivot=Matrix.Translation(Vector((x,y,z)));rot=Matrix.Rotation(-s*.20,4,'Z')
    for ob in ALL[first:]:ob.matrix_basis=pivot@rot@pivot.inverted()@ob.matrix_basis

def smile(g,x,y,z,width,skinmat,teeth=True,height=.020):
    # Raised corners and a curved upper row replace the old concentric ovals.
    def p(xx,yy,zz):return (x+xx,y+yy,z+zz)
    outline=[p(-width,-.010,.017),p(-width*.52,.006,.004),p(0,.011,.003),p(width*.52,.006,.007),p(width,-.010,.021),p(width*.62,.006,-height*.55),p(0,.014,-height),p(-width*.62,.006,-height*.55)]
    panel('RaisedCornerSmile',outline,mouth,g,.004)
    if teeth:
        # Curved, continuous upper row. No separate bead teeth on human faces.
        panel('ContinuousUpperTeeth',[p(-width*.86,-.002,.013),p(-width*.45,.012,.003),p(0,.016,.002),p(width*.45,.012,.006),p(width*.86,-.002,.017),p(width*.64,.009,.002),p(0,.018,-.008),p(-width*.64,.009,-.002)],white,g,.003)
    curve('LowerSmileLip',[p(-width*.95,-.007,.014),p(-width*.55,.011,-height*.68),p(0,.017,-height*.93),p(width*.55,.011,-height*.68),p(width*.95,-.007,.017)],.0028,lip,g)

def nose_model(g,z,skinmat,long=False,wide=False,small=False,yoffset=0,snub=False):
    # A bridge narrowing toward the brow and a projected tip, continuously modeled.
    ob=profile('ModeledNose',[(z-.033,0,0,0,.183),(z-.027,.021 if not wide else .031,.020,.060,.215),(z-.008,.034 if not wide else .042,.043 if long else .033,.070,.231 if long else .222),(z+.019,.022,.038 if long else .029,.066,.218),(z+.069,.014,.014,.050,.188),(z+.085,0,0,0,.174)],skinmat,g,24,1)
    for v in ob.data.vertices:
        v.co.y+=yoffset
        if small:v.co.x*=.74;v.co.z=z+(v.co.z-z)*.72
        if snub:v.co.x*=1.06;v.co.z=z+(v.co.z-z)*.60
    return ob

def human_head(g,key):
    if key=='woody':
        profile('WoodyLongFace',[(.675,0,0,0,.065),(.688,.065,.095,.080,.067),(.725,.119,.126,.105,.061),(.790,.150,.139,.122,.054),(.865,.166,.145,.131,.050),(.952,.162,.143,.138,.046),(1.040,.159,.139,.139,.040),(1.106,.150,.130,.127,.036),(1.151,.108,.096,.093,.029),(1.169,0,0,0,.028)],skin,g)
        for s in [-1,1]:
            ell('WoodyEar',(s*.168,.043,.899),(.034,.035,.068),skin,g,seg=24,rings=16)
            curve('WoodyEarFold',[(s*.177,.075,.937),(s*.191,.080,.916),(s*.181,.080,.873)],.006,earpink,g)
            eye_detail(g,s*.073,.179,1.008,.051,.061,irisBrown,skin,brow_tilt=.007)
            cap('WoodySideburn',(s*.150,.025,.926),(s*.147,.023,1.095),.018,brown,g)
        nose_model(g,.940,skin,long=True)
        smile(g,0,.194,.812,.084,skin,height=.024)
        profile('WoodyHairBack',[(.920,0,0,0,-.035),(.95,.13,.005,.105,-.032),(1.08,.157,.035,.116,-.008),(1.145,.13,.06,.10,-.006),(1.167,0,0,0,.005)],brown,g)
        curve('WoodyHairPart',[(-.14,.082,1.115),(-.06,.166,1.129),(.01,.177,1.118),(.10,.146,1.122)],.015,brown,g)
        return
    if key=='buzz':
        # Broad rigid jaw and lower chin, unlike the long cowboy and round Jessie.
        profile('BuzzCowl',[(.603,0,0,0,.012),(.640,.15,.14,.13,.010),(.720,.194,.158,.151,.008),(.87,.210,.157,.163,.005),(1.035,.198,.152,.151,.005),(1.115,.130,.114,.110,.012),(1.137,0,0,0,.015)],purple,g)
        buzzface=profile('BuzzSquareFace',[(.643,0,0,0,.083),(.655,.117,.135,.065,.083),(.685,.174,.154,.070,.080),(.745,.187,.151,.075,.069),(.825,.193,.143,.081,.061),(.930,.196,.139,.080,.056),(1.025,.177,.136,.076,.052),(1.083,.113,.093,.060,.050),(1.094,0,0,0,.050)],skin,g)
        for v in buzzface.data.vertices:
            if v.co.y>.19 and v.co.z<.75:
                v.co.y-=.006*math.exp(-(v.co.x/.019)**2)*math.exp(-((v.co.z-.70)/.045)**2)
        for s in [-1,1]:
            eye_detail(g,s*.077,.185,.958,.053,.037,irisBlue,skin,browmat=brown,brow_tilt=-.006,brow=False)
            curve('BuzzHeavyBrow',[(s*.023,.194,1.012),(s*.075,.204,1.024),(s*.135,.182,1.015)],.010,brown,g)
            ell('BuzzCowlHinge',(s*.190,.011,.806),(.028,.057,.060),armor,g,seg=24,rings=16)
            ell('BuzzPurpleHinge',(s*.213,.012,.806),(.010,.029,.031),purple,g,seg=20,rings=14)
        nose_model(g,.888,skin,wide=True,snub=True)
        smile(g,.008,.211,.800,.086,skin,height=.024)
        # The large chin has a molded central cleft and curved lower lip.
        curve('BuzzChinCleft',[(-.013,.231,.706),(0,.232,.697),(.013,.231,.706)],.003,earpink,g)
        curve('BuzzChinSpiral',[(.018,.227,.719),(.027,.226,.728),(.019,.229,.735),(.008,.230,.732)],.0025,earpink,g)
        return
    if key=='jessie':
        profile('JessieHeartFace',[(.699,0,0,0,.058),(.712,.052,.074,.064,.059),(.750,.113,.117,.095,.055),(.823,.166,.145,.115,.048),(.900,.183,.151,.132,.041),(1.004,.174,.144,.138,.033),(1.088,.151,.127,.123,.024),(1.127,.080,.078,.074,.019),(1.137,0,0,0,.019)],pinkskin,g)
        for s in [-1,1]:
            ell('JessieEar',(s*.178,.025,.895),(.033,.030,.056),pinkskin,g,seg=24,rings=16)
            eye_detail(g,s*.081,.168,.977,.058,.067,irisGreen,pinkskin,orange,True,brow_tilt=.005)
        nose_model(g,.894,pinkskin,small=True,yoffset=-.010)
        smile(g,0,.194,.822,.091,pinkskin,height=.022)
        # Molded red yarn hair sweeps from a center part, with narrow strand grooves.
        profile('JessieHairBack',[(.889,0,0,0,-.026),(.938,.162,.035,.124,-.020),(1.067,.175,.100,.131,-.004),(1.125,.130,.093,.107,.003),(1.149,0,0,0,.012)],orange,g)
        for s in [-1,1]:
            curve('JessieSweptFringe',[(s*.006,.158,1.117),(s*.058,.171,1.099),(s*.122,.150,1.069),(s*.158,.109,1.005)],.023,orange,g)
            for j in range(5):
                shift=j*.008
                curve('JessieHairStrand',[(s*(.008+shift),.165,1.121-j*.001),(s*(.061+shift),.172,1.105-j*.007),(s*(.122+shift*.6),.149,1.073-j*.010)],.0025,red,g)
        for i in range(11):
            z=.99-i*.047
            for s in [-1,1]:ell('JessieInterlacedBraid',(s*.023+.125*math.sin(i*.11),-.123-.014*i,z),(.033,.033,.034),orange,g,seg=20,rings=12)
        for s in [-1,1]:ell('JessieBraidBow',(s*.042+.11,-.264,.493),(.049,.018,.027),yellow,g)
        return
    # Bo Peep's narrower porcelain face and swept hair are a separate design.
    profile('BoPeepOvalFace',[(.704,0,0,0,.052),(.718,.055,.082,.065,.048),(.760,.109,.117,.092,.041),(.835,.148,.137,.117,.031),(.920,.157,.139,.130,.025),(1.010,.150,.135,.127,.020),(1.085,.126,.117,.106,.014),(1.123,.065,.067,.060,.012),(1.136,0,0,0,.012)],peach,g)
    for s in [-1,1]:
        ell('BoEar',(s*.154,.006,.902),(.027,.027,.050),peach,g,seg=24,rings=16)
        eye_detail(g,s*.069,.162,.972,.047,.043,irisBlue,peach,brown,True,brow_tilt=.003)
    nose_model(g,.891,peach,small=True,yoffset=-.035)
    smile(g,0,.177,.820,.064,peach,height=.011)
    profile('BoSweptHairBack',[(.89,0,0,0,-.025),(.940,.149,.021,.118,-.020),(1.062,.166,.070,.132,-.012),(1.143,.139,.105,.115,-.006),(1.177,.063,.065,.050,.0),(1.185,0,0,0,.005)],blonde,g)
    # One large sculpted swept quiff, then small strand ridges rather than bead curls.
    for i in range(6):
        curve('BoSweptFringe',[(-.138+i*.010,.080,1.058+i*.009),(-.102+i*.013,.151,1.090+i*.009),(-.025+i*.017,.176,1.092+i*.007),(.069+i*.013,.144,1.117+i*.006),(.127+i*.004,.091,1.092+i*.006)],.016 if i<4 else .012,blonde,g)
    ell('BoHairBun',(0,-.151,1.060),(.112,.087,.103),blonde,g,seg=32,rings=20)
    for s in [-1,1]:
        ob=ell('BoPinkHairBow',(-.164,.025+s*.042,1.123),(.030,.059,.056),bopink,g,seg=24,rings=16);ob.rotation_euler.x=s*.25
    ell('BoBowKnot',(-.172,.025,1.120),(.028,.026,.029),bopink,g,seg=24,rings=16)

def curved_hat(g,z,m,jessie=False):
    """Thin continuous saddle-shaped brim, tapered crown with crease valleys."""
    n=64;verts=[];faces=[]
    for j in range(6):
        t=j/5
        for i in range(n):
            a=math.tau*i/n;rx=.151+(.203 if not jessie else .225)*t;ry=.129+(.114 if not jessie else .145)*t
            x=rx*math.sin(a);y=.026+ry*math.cos(a)
            zz=z+.061*t*t*abs(math.sin(a))**3-.021*t*max(0,math.cos(a))+.008*math.cos(a)*t
            verts.append((x,y,zz))
    for j in range(5):
        for i in range(n):
            a=j*n+i;b=j*n+(i+1)%n;faces.append((a,b,b+n,a+n))
    me=bpy.data.meshes.new('CurvedHatBrim');me.from_pydata(verts,[],faces);me.update();ob=bpy.data.objects.new('CurvedHatBrim',me);bpy.context.collection.objects.link(ob);finish(ob,'CurvedHatBrim',m,g)
    mod=ob.modifiers.new('Brim leather thickness','SOLIDIFY');mod.thickness=.012 if not jessie else .010
    bpy.context.view_layer.objects.active=ob;bpy.ops.object.modifier_apply(modifier=mod.name)
    mod=ob.modifiers.new('Rounded brim edge','BEVEL');mod.width=.005;mod.segments=2;bpy.ops.object.modifier_apply(modifier=mod.name)
    crown=profile('ShapedHatCrown',[(z-.018,0,0,0,.023),(z-.007,.152,.129,.129,.023),(z+.035,.167,.140,.140,.023),(z+.113,.151,.132,.130,.023),(z+.172,.131,.110,.106,.024),(z+.190,.094,.081,.078,.024),(z+.197,0,0,0,.024)],m,g,48,2)
    # Lower a shallow lengthwise valley across the crown instead of a pillow box.
    for v in crown.data.vertices:
        if v.co.z>z+.155:v.co.z-=.019*math.exp(-(v.co.x/.054)**2)
    curve('HatCrownBand',[(.168*math.sin(i*math.tau/40),.023+.141*math.cos(i*math.tau/40),z+.034) for i in range(41)],.009,red if jessie else leather,g)
    for i in range(64):
        a=math.tau*i/64;x=(.363 if not jessie else .385)*math.sin(a);y=.026+(.250 if not jessie else .276)*math.cos(a)
        zz=z+.061*abs(math.sin(a))**3-.021*max(0,math.cos(a))+.008*math.cos(a)
        curve('BrimLoopStitch',[(x*.984,y*.984,zz+.004),(x*1.001,y*1.001,zz-.004)],.0026,white if jessie else stitch,g)

def shaped_boot(g,s,m,z=-.64):
    # Distinct toe, raised instep, heel and shaft, in place of the ovoid shoes.
    ob=profile('BootShaft',[(z-.005,0,0,0,.10),(z+.02,.069,.078,.078,.10),(z+.08,.073,.078,.074,.10),(z+.17,.065,.069,.067,.10),(z+.195,0,0,0,.10)],m,g,28,1);ob.location.x=s*.43
    ob=ell('ShapedBootFoot',(s*.43,.171,z-.008),(.079,.154,.070),m,g,seg=32,rings=20)
    ell('BootInstep',(s*.43,.141,z+.031),(.073,.095,.078),m,g,seg=28,rings=16)
    ell('BootWelt',(s*.43,.173,z-.060),(.081,.156,.014),leather,g,seg=32,rings=12)
    box('BootHeel',(s*.43,.075,z-.074),(.125,.074,.040),leather,g,bevel=.010)
    curve('BootToeStitch',[(s*.43-.053,.238,z+.017),(s*.43,.276,z+.030),(s*.43+.053,.238,z+.017)],.0024,stitch,g)

def rider_legs(g,pants,boots=boot,chaps=False):
    profile('TrouserSeat',[(-.07,0,0,0,-.015),(-.035,.145,.126,.13,-.014),(.075,.178,.129,.136,-.015),(.15,.159,.116,.12,-.014),(.17,0,0,0,-.014)],pants,g,32,2)
    for s in [-1,1]:
        cap('TrouserThigh',(s*.11,0,.07),(s*.365,.16,-.18),.078,pants,g)
        cap('TrouserCalf',(s*.365,.16,-.18),(s*.43,.105,-.54),.061,pants,g)
        if chaps:
            cap('FittedCowChap',(s*.370,.191,-.18),(s*.428,.141,-.485),.064,cow,g)
            for i in range(8):curve('ChapFringe',[(s*.429,.14,-.19-i*.036),(s*.465,.14,-.21-i*.036)],.004,white,g)
        shaped_boot(g,s,boots)

def hand_grip(g,s,m=skin,glove=False):
    x=s*.191;y=.50;z=.36
    ell('Palm',(x,y,z),(.043,.055,.038),m,g,seg=24,rings=16)
    for i in range(4):
        xx=x+(-1.5+i)*.018
        curve('GrippingFinger',[(xx,y+.022,z+.015),(xx,y+.062,z+.003),(xx,y+.058,z-.028)],.010 if not glove else .011,m,g)
    curve('OpposingThumb',[(x+s*.032,y-.015,z+.010),(x+s*.050,y+.018,z+.009),(x+s*.032,y+.039,z-.009)],.014,m,g)

def rider_arms(g,m,hands=skin,r=.054):
    for s in [-1,1]:
        cap('TailoredUpperSleeve',(s*.165,.017,.555),(s*.27,.27,.34),r,m,g)
        cap('TailoredForeSleeve',(s*.27,.27,.34),(s*.20,.46,.35),r*.87,m,g)
        # Fine seam follows the elbow rather than forming a detached joint.
        curve('ElbowSeam',[(s*.286,.242,.353),(s*.291,.272,.329),(s*.278,.299,.336)],.0028,m,g)
        hand_grip(g,s,hands)

def fitted_shirt(g,m,width=.172):
    return profile('FittedShirt',[(.12,0,0,0,.012),(.135,width*.80,.108,.100,.011),(.24,width*.85,.113,.107,.010),(.43,width,.126,.121,.010),(.55,width*.96,.115,.111,.009),(.602,.114,.090,.088,.008),(.642,.058,.052,.05,.008),(.650,0,0,0,.008)],m,g,40,2)

def collar(g,m):
    for s in [-1,1]:
        panel('PointedShirtCollar',[(s*.015,.082,.653),(s*.100,.092,.610),(s*.064,.137,.552),(s*.012,.124,.601)],m,g)

# Woody: taller lower face, thin lanky cloth silhouette, shaped hat and fitted vest.
g=character('woody');rider_legs(g,denim);fitted_shirt(g,plaid,.165);rider_arms(g,plaid,r=.050)
cap('WoodyNeck',(0,.016,.598),(0,.024,.724),.055,skin,g)
human_head(g,'woody');curved_hat(g,1.147,hatbrown)
# Continuous fitted back wraps the side ribs; the race chase camera sees it.
verts=[];faces=[]
for z,rx,ry in [(.18,.142,.106),(.30,.156,.115),(.44,.172,.125),(.55,.155,.116),(.602,.091,.090)]:
    for j in range(17):
        a=math.pi/2+j*math.pi/16;verts.append((rx*math.sin(a),.010+ry*math.cos(a)-.005,z))
for r in range(4):
    for j in range(16):
        a=r*17+j;faces.append((a,a+1,a+18,a+17))
me=bpy.data.meshes.new('FittedVestBack');me.from_pydata(verts,[],faces);me.update()
ob=bpy.data.objects.new('FittedVestBack',me);bpy.context.collection.objects.link(ob);finish(ob,'FittedVestBack',cow,g)
uv=me.uv_layers.new(name='UVMap')
for loop in me.loops:
    co=me.vertices[loop.vertex_index].co;uv.data[loop.index].uv=(co.x*2.7+.5,co.z*2.3)
mod=ob.modifiers.new('Vest cloth thickness','SOLIDIFY');mod.thickness=.006;bpy.context.view_layer.objects.active=ob;bpy.ops.object.modifier_apply(modifier=mod.name)
for s in [-1,1]:
    # Front panels wrap round the ribs instead of separate ovoid white lobes.
    panel('CowhideVest',[(s*.056,.132,.18),(s*.144,.095,.20),(s*.173,.061,.45),(s*.151,.066,.581),(s*.091,.100,.615),(s*.056,.145,.531)],cow,g,.008)
    curve('VestRopeEdge',[(s*.056,.146,.182),(s*.057,.151,.385),(s*.057,.154,.526),(s*.091,.112,.610)],.0045,white,g)
    curve('VestArmhole',[(s*.09,.103,.613),(s*.15,.081,.576),(s*.171,.074,.461)],.004,white,g)
collar(g,plaid)
panel('RedNeckerchief',[(-.068,.134,.647),(.066,.134,.647),(.020,.164,.531)],red,g,.008)
ell('BandanaKnot',(0,.151,.638),(.024,.018,.020),red,g)
torus('WoodyBelt',(0,.012,.151),.156,.022,boot,g,scale=(1,.75,1))
ell('OvalBeltBuckle',(0,.140,.15),(.057,.012,.039),gold,g,seg=32,rings=20)
torus('BuckleRim',(0,.151,.15),.041,.004,gold,g,rot=(math.pi/2,0,0),scale=(1.25,.84,1))
badge(g,(-.107,.150,.475),.048)
for z in [.25,.35,.44]:
    ell('WoodyShirtButton',(0,.139,z),(.014,.007,.014),white,g,seg=20,rings=12)
    ell('ButtonInset',(0,.146,z),(.005,.002,.005),gold,g,seg=12,rings=8)
# Holster sits at the right belt, with pull-string ring on the back of the vest.
ell('WoodyHolster',(.183,-.015,.01),(.049,.067,.117),boot,g)
torus('WoodyPullString',(0,-.123,.465),.051,.009,white,g,rot=(math.pi/2,0,0))

# Buzz: hard-shell tapered chest, pronounced jaw and distinct elbow/knee hardware.
g=character('buzz')
profile('BuzzHipShell',[(-.07,0,0,0,0),(-.03,.18,.14,.14,0),(.07,.23,.15,.15,0),(.145,.22,.151,.151,0),(.17,0,0,0,0)],armor,g)
for s in [-1,1]:
    cap('BuzzThighArmor',(s*.135,.01,.04),(s*.363,.155,-.20),.100,armor,g)
    ell('BuzzKnee',(s*.367,.155,-.205),(.088,.094,.083),purple,g)
    ell('BuzzKneeCap',(s*.367,.222,-.205),(.076,.037,.068),armor,g)
    cap('BuzzShinArmor',(s*.37,.16,-.23),(s*.43,.115,-.55),.081,armor,g)
    cap('BuzzGreenAnkle',(s*.43,.113,-.49),(s*.43,.12,-.58),.083,lime,g)
    ell('BuzzBoot',(s*.43,.182,-.636),(.104,.179,.081),armor,g,seg=32,rings=20)
    ell('BuzzGreenToe',(s*.43,.284,-.639),(.100,.085,.075),lime,g,seg=32,rings=20)
    ell('BuzzPurpleSole',(s*.43,.184,-.704),(.106,.181,.023),purple,g)
for z in [.17,.211,.252]:torus('BuzzWaistBellows',(0,0,z),.187,.021,black,g,scale=(1,.78,1))
profile('BuzzArmoredTorso',[(.232,0,0,0,0),(.258,.188,.14,.13,0),(.34,.243,.17,.16,0),(.47,.288,.174,.16,0),(.57,.280,.158,.15,0),(.623,.222,.122,.12,0),(.642,0,0,0,0)],armor,g,48,2)
for s in [-1,1]:
    panel('BuzzPurpleChestSeam',[(s*.015,.176,.30),(s*.236,.116,.442),(s*.276,.104,.495),(s*.276,.106,.458),(s*.039,.175,.276)],purple,g,.008)
    panel('BuzzLimeChestPanel',[(s*.009,.185,.425),(s*.238,.132,.465),(s*.280,.105,.568),(s*.170,.146,.610),(s*.013,.179,.610)],lime,g,.014)
    ell('BuzzBlackShoulderJoint',(s*.286,.0,.526),(.061,.119,.119),black,g)
    ell('BuzzWhiteShoulderCap',(s*.318,.007,.526),(.088,.110,.103),armor,g)
    cap('BuzzUpperArm',(s*.319,.03,.494),(s*.345,.275,.342),.079,armor,g)
    ell('BuzzElbowHinge',(s*.342,.274,.343),(.086,.085,.079),purple,g)
    ell('BuzzElbowBolt',(s*.408,.274,.343),(.016,.036,.036),lime,g)
    cap('BuzzForearmShell',(s*.341,.292,.343),(s*.207,.455,.353),.080,armor,g)
    cap('BuzzGreenWrist',(s*.226,.426,.351),(s*.200,.467,.354),.078,lime,g)
    hand_grip(g,s,armor,True)
    curve('BuzzPurpleGloveSeam',[(s*.150,.52,.347),(s*.185,.55,.354),(s*.220,.52,.347)],.005,purple,g)
    # Wider tapered wings with red striped tips and purple lower rail.
    panel('BuzzWing',[(s*.18,-.177,.48),(s*.70,-.177,.53),(s*.73,-.177,.42),(s*.22,-.177,.37)],armor,g,.028)
    panel('BuzzWingPurpleRail',[(s*.22,-.197,.37),(s*.73,-.197,.42),(s*.73,-.197,.445),(s*.22,-.197,.395)],purple,g,.008)
    for j in range(3):
        x=s*(.60+j*.039)
        panel('BuzzRedWingStripe',[(x,-.198,.429),(x+s*.021,-.198,.432),(x+s*.030,-.198,.520),(x+s*.008,-.198,.518)],red,g,.006)
box('BuzzBackpack',(0,-.162,.449),(.35,.13,.36),armor,g,bevel=.043)
torus('BuzzWhiteCollar',(0,.018,.635),.222,.033,armor,g,scale=(1,.88,1))
torus('BuzzPurpleCollarInset',(0,.018,.653),.202,.011,purple,g,scale=(1,.88,1))
human_head(g,'buzz')
for x,m in [(-.198,blue),(-.155,lime),(-.112,red)]:
    box('BuzzButtonSocket',(x,.168,.525),(.032,.025,.074),purple,g,bevel=.010)
    cap('BuzzColoredButton',(x,.185,.505),(x,.185,.545),.011,m,g)
ell('BuzzRedChestButton',(.172,.170,.524),(.037,.018,.038),red,g,seg=28,rings=16)
panel('BuzzRangerBadge',[(-.06,.191,.565),(.06,.191,.565),(.038,.194,.525),(0,.196,.511),(-.038,.194,.525)],white,g,.004)
curve('BuzzBadgeWings',[(-.047,.198,.548),(0,.202,.538),(.047,.198,.548)],.004,blue,g)
box('BuzzNameplate',(.143,.170,.580),(.102,.009,.023),yellow,g,bevel=.004)

# Jessie: expressive large green eyes, heart face, yarn braid and stitched red hat.
g=character('jessie');rider_legs(g,denim,chaps=True);fitted_shirt(g,white,.163);rider_arms(g,white,pinkskin,.047)
cap('JessieNeck',(0,.01,.598),(0,.02,.744),.052,pinkskin,g)
human_head(g,'jessie');curved_hat(g,1.137,red,True)
for s in [-1,1]:
    panel('JessieYellowYoke',[(s*.004,.134,.581),(s*.142,.102,.583),(s*.158,.095,.535),(s*.086,.133,.510),(s*.004,.143,.544)],yellow,g,.006)
    curve('JessieRedYokeStitch',[(s*.004,.151,.543),(s*.085,.141,.517),(s*.156,.107,.540)],.004,red,g)
    cap('JessieYellowCuff',(s*.218,.423,.347),(s*.196,.464,.352),.053,yellow,g)
    curve('JessieCuffStitch',[(s*.164,.466,.374),(s*.190,.478,.397),(s*.222,.456,.381)],.003,red,g)
collar(g,white)
torus('JessieBelt',(0,.009,.15),.158,.019,boot,g,scale=(1,.75,1))
ell('JessieOvalBuckle',(0,.144,.153),(.055,.012,.039),gold,g)
for z in [.24,.34,.44]:ell('JessieButton',(0,.139,z),(.011,.006,.012),white,g,seg=16,rings=10)

# Rex: long rectangular-rounded T-rex head and separate tooth-lined lower jaw.
g=character('rex')
profile('RexPearBody',[(-.10,0,0,0,-.03),(-.07,.19,.18,.18,-.03),(.10,.29,.205,.23,-.03),(.30,.285,.213,.22,-.025),(.48,.218,.18,.18,-.01),(.65,.168,.15,.15,.015),(.73,0,0,0,.03)],scales,g)
ell('RexBelly',(0,.146,.25),(.198,.061,.278),rexlight,g,seg=32,rings=20)
cap('RexTallNeck',(0,.01,.51),(0,.05,.858),.153,scales,g)
# Transverse rings along the long snout create one defined skull rather than balls.
loft('RexLongSkull',[(0,-.045,.900,.14,.15),(0,.08,.94,.225,.18),(0,.25,.91,.251,.171),(0,.44,.852,.255,.135),(0,.62,.82,.228,.106),(0,.71,.822,.15,.075)],scales,g,segments=32)
loft('RexLowerJaw',[(0,.05,.735,.13,.06),(0,.23,.690,.219,.055),(0,.43,.669,.228,.052),(0,.64,.694,.209,.049),(0,.70,.710,.13,.038)],rexgreen,g,segments=32)
loft('RexSmileInterior',[(0,.18,.749,.15,.026),(0,.39,.733,.22,.022),(0,.61,.738,.204,.022),(0,.70,.754,.13,.016)],mouth,g,segments=28)
for s in [-1,1]:
    ell('RexEyeRidge',(s*.146,.083,1.071),(.084,.105,.097),scales,g,seg=28,rings=16)
    ell('RexWhiteEye',(s*.149,.145,1.093),(.063,.045,.074),white,g,seg=32,rings=20)
    ell('RexPupil',(s*.149,.186,1.084),(.026,.009,.036),black,g,seg=24,rings=16)
    ell('RexEyeGlint',(s*.149-.007,.194,1.098),(.007,.003,.008),white,g,seg=12,rings=8)
    ell('RexNostrilRim',(s*.130,.670,.891),(.050,.035,.043),rexgreen,g,seg=24,rings=16)
    ell('RexNostril',(s*.130,.696,.893),(.031,.011,.026),black,g,seg=24,rings=16)
    cap('RexTinyUpperArm',(s*.228,.071,.496),(s*.307,.240,.478),.047,scales,g)
    cap('RexTinyForearm',(s*.307,.240,.478),(s*.278,.400,.565),.035,scales,g)
    ell('RexPalm',(s*.28,.41,.568),(.044,.05,.031),rexgreen,g)
    for i in [-1,0,1]:curve('RexThreeFinger',[(s*.28+i*.027,.42,.57),(s*.28+i*.040,.475,.604),(s*.28+i*.038,.489,.584)],.012,rexgreen,g)
    ell('RexHaunch',(s*.269,-.057,.005),(.147,.187,.212),scales,g,seg=32,rings=20)
    cap('RexBentShin',(s*.30,.025,-.08),(s*.365,.15,-.30),.075,scales,g)
    ell('RexFoot',(s*.37,.20,-.324),(.127,.193,.082),rexgreen,g,seg=32,rings=20)
    for i in [-1,0,1]:
        ell('RexRoundedToe',(s*.37+i*.065,.345,-.318),(.037,.087,.045),rexgreen,g,seg=20,rings=12)
        cone('RexClaw',(s*.37+i*.065,.416,-.310),.019,.003,.065,white,g,rot=(math.pi/2,0,0))
    # Roots follow the actual rounded skull's lower surface, inside the cheek.
    # Former x=.237 fangs sat outside this floor and visibly floated sideways.
    skull=[(.25,.91,.251,.171),(.44,.852,.255,.135),(.62,.82,.228,.106)]
    for yy in [.31,.405,.50,.59]:
        a,b=next((a,b) for a,b in zip(skull,skull[1:]) if a[0]<=yy<=b[0])
        t=(yy-a[0])/(b[0]-a[0]);cz=a[1]+(b[1]-a[1])*t;rx=a[2]+(b[2]-a[2])*t;rz=a[3]+(b[3]-a[3])*t
        xx=s*.17;root_z=cz-rz*math.sqrt(1-(xx/rx)**2)+.007
        cone('RexAttachedTooth',(xx,yy,root_z-.016),.012,.003,.032,white,g,rot=(math.pi,0,0))
loft('RexLongTail',[(0,-.18,.22,.12,.15),(0,-.42,.13,.12,.12),(.015,-.70,.063,.085,.076),(.035,-.98,.117,.043,.045),(.047,-1.13,.203,.006,.008)],scales,g,segments=28)

# Alien: broad low head, three eyes following domed forehead and actual pointed ears.
g=character('alien')
profile('AlienBlueSuit',[(-.12,0,0,0,0),(-.09,.16,.13,.14,0),(.02,.23,.15,.16,0),(.24,.23,.16,.17,0),(.40,.203,.14,.15,0),(.455,.17,.122,.123,0),(.47,0,0,0,0)],blue,g)
for s in [-1,1]:
    cap('AlienShortLeg',(s*.12,0,.0),(s*.29,.13,-.22),.095,blue,g)
    ell('AlienBoot',(s*.31,.20,-.264),(.129,.182,.060),darkblue,g,seg=32,rings=20)
    cap('AlienSleeve',(s*.17,.02,.358),(s*.28,.29,.27),.067,blue,g)
    cap('AlienForearm',(s*.28,.29,.27),(s*.20,.45,.34),.057,blue,g)
    hand_grip(g,s,green)
torus('AlienDarkBelt',(0,0,.10),.221,.018,darkblue,g,scale=(1,.69,1))
box('AlienBeltBuckle',(0,.162,.10),(.068,.018,.037),darkblue,g,bevel=.009)
torus('AlienPurpleCollar',(0,.01,.453),.186,.027,purple,g,scale=(1,.78,1))
profile('AlienWideHead',[(.474,0,0,0,.024),(.491,.17,.111,.105,.026),(.524,.267,.141,.130,.025),(.597,.329,.155,.148,.025),(.688,.340,.154,.148,.020),(.765,.293,.136,.137,.012),(.817,.205,.115,.111,.009),(.839,.095,.064,.067,.008),(.844,0,0,0,.008)],green,g,48,2)
for s in [-1,1]:
    # Lobed triangle with a narrow sharp upper tip, not a sausage ear.
    pts=[(s*.286,.022,.667),(s*.427,.014,.827),(s*.461,.011,.886),(s*.457,.010,.700),(s*.405,.020,.591),(s*.303,.027,.591)]
    ob=panel('AlienPointedEar',pts,green,g,.024)
    mod=ob.modifiers.new('Soft molded ear edge','BEVEL');mod.width=.016;mod.segments=3;bpy.context.view_layer.objects.active=ob;bpy.ops.object.modifier_apply(modifier=mod.name)
    panel('AlienEarInset',[(s*.332,.041,.661),(s*.431,.036,.809),(s*.424,.036,.685),(s*.394,.042,.635)],greenlip,g,.003)
for i,x in enumerate([-.153,0,.153]):
    zz=.727+(.025 if i==1 else 0);yy=.166 if i==1 else .150
    ell('AlienEye',(x,yy,zz),(.065,.030,.068),white,g,seg=32,rings=20)
    ell('AlienPupil',(x,yy+.028,zz+.004),(.025,.007,.029),black,g,seg=24,rings=14)
    ell('AlienEyeGlint',(x-.006,yy+.035,zz+.014),(.006,.003,.007),white,g,seg=12,rings=8)
    curve('AlienEyeRim',[(x-.063,yy+.003,zz+.008),(x-.036,yy+.016,zz+.065),(x+.024,yy+.016,zz+.069),(x+.063,yy+.003,zz+.012)],.005,greenlip,g)
panel('AlienWideSmile',[(-.142,.167,.575),(0,.188,.570),(.142,.167,.575),(.077,.185,.541),(0,.192,.528),(-.077,.185,.541)],black,g,.003)
curve('AlienLowerLip',[(-.139,.171,.564),(-.080,.186,.536),(0,.191,.528),(.080,.186,.536),(.139,.171,.564)],.0055,greenlip,g)
curve('AlienAntenna',[(0,.007,.825),(.008,.007,.937),(.018,.005,1.063)],.015,green,g)
ell('AlienAntennaTip',(.018,.005,1.071),(.036,.034,.038),green,g,seg=24,rings=16)
ell('AlienPlanetPatch',(-.092,.156,.322),(.047,.010,.042),yellow,g,seg=28,rings=16)
ell('AlienPatchPlanet',(-.092,.166,.322),(.030,.005,.030),blue,g,seg=24,rings=14)
torus('AlienPlanetRing',(-.092,.174,.322),.048,.005,yellow,g,rot=(math.pi/2,.0,.25),scale=(1,.57,1))
for dx,dz in [(-.011,.012),(.012,.006),(.0,-.015)]:ell('PlanetDots',(-.092+dx,.173,.322+dz),(.005,.003,.005),red,g,seg=12,rings=8)

# Bo Peep: Toy Story 4's blue riding outfit, porcelain face and sculpted side sweep.
g=character('bopeep');rider_legs(g,boblue,boblue);fitted_shirt(g,boblue,.151)
cap('BoPeepNeck',(0,.012,.59),(0,.015,.76),.047,peach,g)
human_head(g,'bopeep')
for s in [-1,1]:
    cap('BoBareUpperArm',(s*.151,.016,.556),(s*.259,.270,.340),.042,peach,g)
    cap('BoBlueArmWrap',(s*.258,.28,.341),(s*.204,.448,.351),.042,boblue,g)
    for i in range(4):curve('BoArmWrapSeam',[(s*.231,.338+i*.023,.385),(s*.250,.354+i*.023,.365),(s*.248,.345+i*.023,.336)],.002,white,g)
    hand_grip(g,s,peach)
    # White scalloped shoulder trim and fitted straps.
    curve('BoShoulderStrap',[(s*.103,.105,.47),(s*.124,.10,.61),(s*.134,.0,.636),(s*.13,-.086,.60)],.020,boblue,g)
    for i in range(6):ell('BoScallopTrim',(s*(.105+i*.009),.102-i*.016,.603+i*.004),(.012,.012,.009),white,g,seg=12,rings=8)
panel('BoBodiceNeckline',[(-.115,.121,.54),(-.082,.131,.566),(0,.141,.535),(.082,.131,.566),(.115,.121,.54),(0,.145,.508)],white,g,.004)
curve('BoBodiceLacing',[(0,.135,.215),(-.024,.145,.265),(.024,.145,.31),(-.024,.145,.355),(.024,.145,.40),(0,.145,.448)],.003,white,g)
torus('BoPinkSash',(0,.009,.165),.142,.020,bopink,g,scale=(1,.77,1))
for s in [-1,1]:ell('BoSashBow',(s*.038,.130,.169),(.047,.015,.025),bopink,g)
curve('BoShepherdCrook',[(.31,.51,-.40),(.31,.51,.92),(.31,.51,1.12),(.43,.51,1.23),(.56,.51,1.13),(.54,.51,1.04)],.016,boblue,g)
for i in range(5):torus('BoCrookGrip',(.31,.51,.32+i*.017),.018,.003,white,g)
