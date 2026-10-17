"""Reproducible Toy Story fan-art riding roster and animated toy racehorse.
Blender 5.2. Runtime: Y-up, -Z forward, hoof ground zero. Original authored meshes.
"""
import bpy, bmesh, math, os, json, random
from mathutils import Vector, Matrix
random.seed(1147)
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..'))
ART=os.path.join(ROOT,'work/art/horse');ASSETS=os.environ.get('TOY_ASSET_DIR',os.path.join(ROOT,'work/art/horse/candidate-assets'))
os.makedirs(ART,exist_ok=True);os.makedirs(os.path.join(ASSETS,'portraits'),exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene;scene.unit_settings.system='METRIC';scene.render.engine='CYCLES';scene.cycles.samples=24
scene.render.threads_mode='FIXED';scene.render.threads=4
scene.render.fps=30;scene.render.resolution_x=scene.render.resolution_y=640;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX';scene.world.color=(.12,.14,.17)
ALL=[];HORSE=[];CHARS={};SEAT=1.91

def mat(name,c,rough=.43,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    return m
coat=mat('WarmBay',(.43,.18,.075),.39);coatlight=mat('MuzzleTan',(.61,.34,.17),.48)
hair=mat('HorseMane',(.075,.038,.024),.45);hoof=mat('Hoof',(.12,.075,.047),.38)
leather=mat('SaddleLeather',(.22,.085,.035),.42);cloth=mat('Accent',(.22,.36,.20),.63)
white=mat('Ivory',(.93,.92,.84),.43);black=mat('Black',(.016,.02,.026),.36)
gold=mat('Brass',(.75,.47,.12),.30,.62);steel=mat('Steel',(.50,.55,.55),.29,.74)
skin=mat('ToySkin',(.84,.57,.38),.48);pinkskin=mat('JessieSkin',(.95,.68,.49),.48)
brown=mat('BrownHair',(.19,.065,.025));red=mat('CowboyRed',(.70,.055,.035),.48)
yellow=mat('ShirtYellow',(.96,.58,.055),.62);denim=mat('BlueDenim',(.055,.19,.38),.74)
boot=mat('BootLeather',(.31,.12,.045),.47);orange=mat('JessieHair',(.77,.19,.025),.53)
lime=mat('BuzzLime',(.49,.78,.07),.29);purple=mat('BuzzPurple',(.27,.10,.50),.34)
armor=mat('BuzzWhite',(.87,.90,.87),.27);blue=mat('AlienBlue',(.055,.23,.67),.41)
green=mat('AlienGreen',(.42,.76,.13),.42);rexgreen=mat('RexGreen',(.14,.43,.055),.38)
rexlight=mat('RexBelly',(.27,.50,.10),.44);blonde=mat('BoHair',(.96,.65,.12),.41)
bopink=mat('BoPink',(.89,.27,.49),.39);boblue=mat('BoBlue',(.13,.56,.78),.43)
irisBrown=mat('BrownIris',(.22,.09,.03),.30);irisGreen=mat('GreenIris',(.08,.31,.10),.32);irisBlue=mat('BlueIris',(.04,.30,.52),.28)

def pattern_material(name,kind):
    size=128;image=bpy.data.images.new(name+'Texture',width=size,height=size,alpha=False)
    pixels=[]
    for y in range(size):
        for x in range(size):
            if kind=='plaid':
                line=(x%32<2 or y%32<2);thin=(x%16==0 or y%16==0)
                c=(.64,.23,.035) if line else ((.85,.43,.05) if thin else (.98,.68,.12))
            elif kind=='cow':
                v=math.sin(x*.083+math.sin(y*.09)*2)+math.cos(y*.10+math.sin(x*.12)*1.7)
                c=(.04,.035,.035) if v>.57 else (.96,.94,.87)
            else:
                row=y//12;dx=((x+(8 if row%2 else 0))%16-8)/8;dy=(y%12-6)/6
                line=abs(dx*dx+dy*dy-1)<.17;c=(.12,.35,.042) if line else (.18,.46,.068)
            pixels.extend((*c,1))
    image.pixels=pixels;image.pack();m=mat(name,(1,1,1),.58 if kind!='scales' else .37)
    n=m.node_tree.nodes.new('ShaderNodeTexImage');n.image=image;m.node_tree.links.new(n.outputs['Color'],m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    return m
plaid=pattern_material('WoodyPlaid','plaid');cow=pattern_material('Cowprint','cow');scales=pattern_material('RexScales','scales')

def empty(name,parent=None,loc=(0,0,0)):
    ob=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(ob);ob.parent=parent;ob.location=loc;return ob
ROOT_OB=empty('Racehorse')

def finish(ob,name,m,parent=ROOT_OB,bone=None):
    ob.name=name;ob.data.materials.append(m);ob.parent=parent
    for p in ob.data.polygons:p.use_smooth=True
    ALL.append(ob)
    if bone:ob['rig_bone']=bone;HORSE.append(ob)
    return ob
def ell(name,loc,scale,m,parent=ROOT_OB,bone=None,seg=24,rings=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=rings,location=loc);ob=bpy.context.object;ob.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return finish(ob,name,m,parent,bone)
def cap(name,a,b,r,m,parent=ROOT_OB,bone=None,r2=None):
    a,b=Vector(a),Vector(b);ob=ell(name,(a+b)*.5,(r,r,(b-a).length/2+r*.65),m,parent,bone,20,12)
    ob.rotation_mode='QUATERNION';ob.rotation_quaternion=Vector((0,0,1)).rotation_difference(b-a);return ob
def box(name,loc,size,m,parent=ROOT_OB,bone=None,bevel=.035):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);ob=bpy.context.object;ob.scale=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    be=ob.modifiers.new('Soft toy edge','BEVEL');be.width=min(bevel,min(size)*.42);be.segments=3
    bpy.context.view_layer.objects.active=ob;bpy.ops.object.modifier_apply(modifier=be.name)
    ob.modifiers.new('Weighted normals','WEIGHTED_NORMAL');return finish(ob,name,m,parent,bone)
def cyl(name,loc,r,depth,m,parent=ROOT_OB,bone=None,rot=(0,0,0),scale=(1,1,1)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=r,depth=depth,location=loc,rotation=rot);ob=bpy.context.object;ob.scale=scale
    be=ob.modifiers.new('Soft lip','BEVEL');be.width=.01;be.segments=2;bpy.ops.object.modifier_apply(modifier=be.name)
    return finish(ob,name,m,parent,bone)
def curve(name,points,r,m,parent=ROOT_OB,bone=None):
    data=bpy.data.curves.new(name,'CURVE');data.dimensions='3D';data.resolution_u=4 if globals().get('ROSTER_BUILD') else 10;data.bevel_depth=r;data.bevel_resolution=1 if globals().get('ROSTER_BUILD') else 2
    s=data.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
    for p,co in zip(s.bezier_points,points):p.co=co;p.handle_left_type=p.handle_right_type='AUTO'
    ob=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(ob);ob.parent=parent;ob.data.materials.append(m)
    bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob;bpy.ops.object.convert(target='MESH');ob=bpy.context.object
    ALL.append(ob)
    if bone:ob['rig_bone']=bone;HORSE.append(ob)
    return ob
def torus(name,loc,r,t,m,parent=ROOT_OB,bone=None,rot=(0,0,0),scale=(1,1,1)):
    bpy.ops.mesh.primitive_torus_add(major_segments=32,minor_segments=8,major_radius=r,minor_radius=t,location=loc,rotation=rot);ob=bpy.context.object;ob.scale=scale
    return finish(ob,name,m,parent,bone)
def cone(name,loc,r1,r2,depth,m,parent=ROOT_OB,bone=None,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cone_add(vertices=12,radius1=r1,radius2=r2,depth=depth,location=loc,rotation=rot);return finish(bpy.context.object,name,m,parent,bone)
def loft(name,rings,m,parent=ROOT_OB,bone=None,segments=20):
    # Rings: center x,y,z and x/z radii, transverse plane perpendicular to Y.
    first,last=rings[0],rings[-1]
    rings=[(first[0],first[1]+(first[1]-rings[1][1])*.1,first[2],.001,.001)]+list(rings)+[(last[0],last[1]+(last[1]-rings[-2][1])*.1,last[2],.001,.001)]
    verts=[];faces=[]
    for cx,cy,cz,rx,rz in rings:
        for i in range(segments):
            a=i/segments*math.tau;verts.append((cx+rx*math.cos(a),cy,cz+rz*math.sin(a)))
    for row in range(len(rings)-1):
        for i in range(segments):
            a=row*segments+i;b=row*segments+(i+1)%segments;faces.append((a,a+segments,b+segments,b))
    faces.append(tuple(range(segments)));faces.append(tuple(reversed(tuple((len(rings)-1)*segments+i for i in range(segments)))))
    data=bpy.data.meshes.new(name);data.from_pydata(verts,[],faces);data.update();ob=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(ob)
    uv=data.uv_layers.new(name='UVMap')
    y_min=min(row[1] for row in rings);y_span=max(row[1] for row in rings)-y_min
    for loop in data.loops:
        row=loop.vertex_index//segments;idx=loop.vertex_index%segments
        if name=='RexLongSkull' and data.vertices[loop.vertex_index].co.y>.59:
            co=data.vertices[loop.vertex_index].co
            uv.data[loop.index].uv=(.5+co.x*3,.5+(co.z-.82)*3)
        else:uv.data[loop.index].uv=(idx/segments*3,(rings[row][1]-y_min)/max(y_span,.001)*3)
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(data);bm.free()
    ob=finish(ob,name,m,parent,bone)
    sub=ob.modifiers.new('Soft modeled silhouette','SUBSURF');sub.levels=1;bpy.context.view_layer.objects.active=ob;bpy.ops.object.modifier_apply(modifier=sub.name)
    return ob

# Horse primary shapes deliberately follow a barrel/chest/rump, rising neck,
# long angled head and slender four limbs, not an assemblage of equal spheres.
body=loft('HorseBarrel',[(0,-1.02,1.43,.17,.23),(0,-.86,1.48,.36,.39),(0,-.50,1.47,.43,.43),(0,0,1.45,.43,.43),(0,.42,1.48,.37,.47),(0,.73,1.48,.27,.34),(0,.87,1.50,.12,.20)],coat,bone='Body')
ell('Haunches',(0,-.65,1.52),(.41,.39,.42),coat,bone='Body')
ell('Chest',(0,.59,1.47),(.32,.37,.46),coat,bone='Body')
neck=loft('ArchedNeck',[(0,.40,1.60,.29,.32),(0,.65,1.85,.25,.34),(0,.86,2.10,.20,.30),(0,1.04,2.29,.16,.23),(0,1.16,2.35,.14,.16)],coat,bone='Neck')
head=loft('LongHorseHead',[(0,1.00,2.32,.13,.18),(0,1.15,2.34,.23,.27),(0,1.36,2.23,.20,.23),(0,1.60,2.09,.17,.17),(0,1.79,2.04,.205,.15),(0,1.93,2.04,.13,.105)],coat,bone='Neck')
ell('VelvetyMuzzle',(0,1.77,2.035),(.222,.23,.156),coatlight,bone='Neck')
curve('HorseSmile',[(-.17,1.87,1.991),(0,1.972,1.969),(.17,1.87,1.991)],.009,hair,bone='Neck')
for s in [-1,1]:
    ell('Nostril',(s*.135,1.936,2.092),(.046,.016,.035),hair,bone='Neck',seg=20,rings=12)
    ell('HorseEyeWhite',(s*.165,1.316,2.425),(.089,.065,.103),white,bone='Neck')
    ell('HorseIris',(s*.168,1.371,2.428),(.049,.022,.068),irisBrown,bone='Neck')
    ell('HorsePupil',(s*.168,1.391,2.431),(.027,.010,.050),black,bone='Neck',seg=20,rings=12)
    ell('EyeGlint',(s*.15,1.403,2.454),(.012,.005,.015),white,bone='Neck',seg=12,rings=8)
    curve('HorseBrow',[(s*.235,1.29,2.52),(s*.17,1.32,2.55),(s*.10,1.31,2.53)],.019,hair,bone='Neck')
    ear=ell('HorseEar',(s*.16,1.085,2.646),(.075,.072,.208),coat,bone='Neck');ear.rotation_euler[1]=s*.20
    inner=ell('EarInset',(s*.16,1.137,2.663),(.041,.018,.137),coatlight,bone='Neck');inner.rotation_euler[1]=s*.20
# Narrow cream forehead blaze, dark molded mane and tail.
ell('ForeheadBlaze',(0,1.467,2.324),(.045,.018,.15),white,bone='Neck')
for i in range(12):
    t=i/11;y=.45+t*.67;z=1.91+t*.62
    tuft=ell('ManeTuft',(0,y-.11,z),(.095,.075,.13),hair,bone='Neck',seg=16,rings=10);tuft.rotation_euler[0]=-.22
tail=loft('FlowingTail',[(0,-.93,1.65,.10,.11),(0,-1.15,1.54,.13,.14),(.04,-1.39,1.31,.13,.16),(.07,-1.64,1.10,.095,.13),(.06,-1.82,1.05,.018,.03)],hair,bone='Tail')

# Four anatomically distinct leg chains, with fitted hoof and fetlock transitions.
LEGS={}
for front in [True,False]:
    for s,label in [(-1,'L'),(1,'R')]:
        key=('F' if front else 'H')+label
        if front:A=(s*.275,.56,1.51);B=(s*.27,.59,.80);C=(s*.26,.62,.235);D=(s*.26,.735,.065)
        else:A=(s*.295,-.65,1.49);B=(s*.32,-.39,.95);C=(s*.28,-.80,.47);D=(s*.27,-.70,.065)
        LEGS[key]=(A,B,C,D)
        cap(key+' upper',A,B,.135 if front else .18,coat,bone=key+'_Upper')
        ell(key+' joint',B,(.091,.11,.10),coat,bone=key+'_Lower')
        cap(key+' cannon',B,C,.068 if front else .08,coat,bone=key+'_Lower')
        ell(key+' fetlock',C,(.080,.085,.092),coat,bone=key+'_Foot')
        cap(key+' pastern',C,D,.065,coatlight,bone=key+'_Foot')
        h=ell(key+' hoof',(D[0],D[1]+.025,.075),(.091,.134,.076),hoof,bone=key+'_Foot')
        ell(key+' hoof sole',(D[0],D[1]+.025,.020),(.094,.136,.021),hair,bone=key+'_Foot')

# Saddle, blanket, girth, stirrups and reins have actual visible attachments.
ell('SaddleBlanket',(0,-.05,1.80),(.465,.50,.095),cloth,bone='Body')
ell('SaddleSeat',(0,-.10,1.885),(.34,.33,.062),leather,bone='Body')
ell('SaddleCantle',(0,-.37,1.89),(.34,.07,.11),leather,bone='Body')
ell('SaddlePommel',(0,.19,1.88),(.30,.06,.09),leather,bone='Body')
for s in [-1,1]:
    curve('Girth',[(s*.4,.12,1.74),(s*.44,.12,1.32),(s*.25,.12,1.05),(0,.12,1.01)],.026,leather,bone='Body')
    curve('StirrupLeather',[(s*.31,-.08,1.88),(s*.45,.03,1.48),(s*.46,.11,1.32)],.018,leather,bone='Body')
    torus('Stirrup',(s*.46,.12,1.245),.09,.014,steel,bone='Body',rot=(math.pi/2,0,0),scale=(1,.72,1))
    curve('BridleCheek',[(s*.19,1.02,2.56),(s*.23,1.34,2.35),(s*.22,1.70,2.12)],.014,leather,bone='Neck')
    torus('BitRing',(s*.225,1.72,2.04),.049,.009,steel,bone='Neck',rot=(0,math.pi/2,0))
    curve('Rein',[(s*.22,1.73,2.08),(s*.31,1.30,1.94),(s*.30,.82,2.08),(s*.19,.52,SEAT+.36)],.011,leather,bone='Body')
curve('Noseband',[(-.22,1.72,2.13),(0,1.83,2.19),(.22,1.72,2.13)],.017,leather,bone='Neck')
curve('Browband',[(-.21,1.18,2.55),(0,1.28,2.57),(.21,1.18,2.55)],.015,leather,bone='Neck')

# Character helpers: all six variants retain distinctive geometry and materials.
saddle=empty('SaddleAnchor',ROOT_OB,(0,-.10,SEAT))
def character(key):
    g=empty('Character_'+key,saddle);CHARS[key]=g;return g
def face(g,center,scale=(.16,.13,.205),female=False,eye=irisBrown,skinmat=skin):
    x,y,z=center;ell('Face',center,scale,skinmat,g)
    ell('Jaw',(x,y+.018,z-.115),(scale[0]*.76,scale[1]*.85,.09),skinmat,g)
    for s in [-1,1]:
        ell('Ear',(x+s*scale[0],y,z),(.034,.031,.062),skinmat,g,seg=16,rings=10)
        ex=x+s*.065;ey=y+scale[1]*.88;ez=z+.032
        ell('EyeWhite',(ex,ey,ez),(.045,.022,.058),white,g,seg=20,rings=12)
        ell('Iris',(ex,ey+.019,ez),(.023,.011,.033),eye,g,seg=18,rings=12)
        ell('Pupil',(ex,ey+.028,ez),(.011,.005,.022),black,g,seg=16,rings=10)
        ell('Catchlight',(ex-.006,ey+.033,ez+.010),(.006,.003,.008),white,g,seg=12,rings=8)
        curve('Brow',[(ex-s*.043,ey-.002,ez+.074),(ex,ey+.001,ez+.086),(ex+s*.043,ey-.001,ez+.070)],.008,brown,g)
        if female:curve('Eyelash',[(ex+s*.026,ey+.010,ez+.039),(ex+s*.051,ey+.008,ez+.049)],.004,brown,g)
    ell('Nose',(x,y+scale[1]+.028,z-.035),(.033,.043,.035),skinmat,g,seg=20,rings=12)
    curve('Smile',[(x-.061,y+scale[1]*.90,z-.104),(x,y+scale[1]+.012,z-.121),(x+.061,y+scale[1]*.90,z-.104)],.006,brown,g)
    return g
def cowboy_hat(g,z,m):
    ell('HatBrim',(0,.04,z),(.345,.245,.030),m,g,seg=40,rings=12)
    box('HatCrown',(0,.01,z+.105),(.335,.265,.195),m,g,bevel=.069)
    torus('HatBand',(0,.012,z+.045),.164,.012,leather,g,scale=(1,.82,1))
    for s in [-1,1]:ell('CurledBrim',(s*.285,.04,z+.025),(.07,.20,.026),m,g,seg=20,rings=12)
def humanoid_legs(g,pants,boots=boot,chaps=None):
    ell('Seat',(0,-.02,.08),(.19,.14,.15),pants,g)
    for s in [-1,1]:
        cap('Thigh',(s*.12,.0,.08),(s*.37,.16,-.18),.083,pants,g)
        cap('LowerLeg',(s*.37,.16,-.18),(s*.43,.10,-.56),.065,pants,g)
        if chaps:cap('CowhideChap',(s*.378,.19,-.19),(s*.435,.13,-.48),.067,chaps,g)
        ell('Boot',(s*.43,.16,-.64),(.080,.155,.091),boots,g)
        cap('BootShaft',(s*.43,.10,-.48),(s*.43,.11,-.60),.078,boots,g)
def arms(g,sleeves,hands=skin,bulk=.068):
    for s in [-1,1]:
        cap('UpperSleeve',(s*.18,.02,.53),(s*.27,.27,.34),bulk,sleeves,g)
        cap('ForeSleeve',(s*.27,.27,.34),(s*.20,.46,.35),bulk*.87,sleeves,g)
        ell('Hand',(s*.19,.50,.36),(.057,.073,.047),hands,g,seg=20,rings=12)
def badge(g,loc,r=.052):
    x,y,z=loc;verts=[]
    for i in range(10):
        a=i*math.pi/5;rr=r if i%2==0 else r*.44;verts.append((x+math.sin(a)*rr,y,z+math.cos(a)*rr))
    data=bpy.data.meshes.new('SheriffStar');data.from_pydata(verts,[],[tuple(range(10))]);data.update();ob=bpy.data.objects.new('SheriffStar',data);bpy.context.collection.objects.link(ob);finish(ob,'SheriffStar',gold,g)
    sol=ob.modifiers.new('Badge thickness','SOLIDIFY');sol.thickness=.008;bpy.context.view_layer.objects.active=ob;bpy.ops.object.modifier_apply(modifier=sol.name)

# Reference-led source keeps each character's sculpted shape language separate.
ROSTER_BUILD=True
with open(os.path.join(ART,'toy_roster.py'),encoding='utf-8') as roster_source:
    exec(compile(roster_source.read(),'toy_roster.py','exec'),globals())

ROSTER_BUILD=False

# Join each character by material for modest runtime draw calls while retaining
# the six named group roots. This does not merge or obscure animated horse bones.
def join_materials(group):
    buckets={}
    for ob in list(group.children):
        if ob.type=='MESH':buckets.setdefault(ob.data.materials[0].name,[]).append(ob)
    for name,objects in buckets.items():
        bpy.ops.object.select_all(action='DESELECT')
        for ob in objects:ob.select_set(True)
        bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();bpy.context.object.name=group.name+'_'+name
for g in CHARS.values():
    join_materials(g)
    for ob in g.children:
        if ob.type=='MESH' and len(ob.data.polygons)>160:
            # Mild source-level simplification retains silhouettes/UVs while
            # keeping all-six aggregate below250k; horse geometry is untouched.
            mod=ob.modifiers.new('Rider runtime density','DECIMATE');mod.ratio=.84
            mod.use_collapse_triangulate=True
            bpy.context.view_layer.objects.active=ob;bpy.ops.object.modifier_apply(modifier=mod.name)

# A real armature with rigid toy segment weighting, not unrelated leg oscillators.
bpy.ops.object.armature_add(enter_editmode=True,location=(0,0,0));rig=bpy.context.object;rig.name='HorseRig';rig.parent=ROOT_OB
for b in list(rig.data.edit_bones):rig.data.edit_bones.remove(b)
def bone(name,head,tail,parent=None):
    b=rig.data.edit_bones.new(name);b.head=head;b.tail=tail
    if parent:b.parent=rig.data.edit_bones[parent]
    return b
bone('Root',(0,0,0),(0,0,.3));bone('Body',(0,0,1.45),(0,0,1.80),'Root')
bone('Neck',(0,.44,1.67),(0,1.04,2.28),'Body');bone('Tail',(0,-.93,1.65),(0,-1.60,1.15),'Body')
for key,(A,B,C,D) in LEGS.items():
    bone(key+'_Upper',A,B,'Body');bone(key+'_Lower',B,C,key+'_Upper');bone(key+'_Foot',C,D,key+'_Lower')
bpy.ops.object.mode_set(mode='OBJECT')
for ob in HORSE:
    name=ob['rig_bone'];vg=ob.vertex_groups.new(name=name);vg.add(list(range(len(ob.data.vertices))),1,'REPLACE')
    mod=ob.modifiers.new('ToyHorseRig','ARMATURE');mod.object=rig
# Consolidate weighted horse meshes; glTF skins retain the individual joint groups.
bpy.ops.object.select_all(action='DESELECT')
for ob in HORSE:ob.select_set(True)
bpy.context.view_layer.objects.active=HORSE[0];bpy.ops.object.join();horse=bpy.context.object;horse.name='SkinnedHorse'
horse.parent=rig
# Weighted-normal modifiers from tiny tack are unnecessary after aggregation.
for mod in list(horse.modifiers):
    if mod.type!='ARMATURE':horse.modifiers.remove(mod)
world=saddle.matrix_world.copy();saddle.parent=rig;saddle.parent_type='BONE';saddle.parent_bone='Body';saddle.matrix_world=world

def reset_pose():
    for p in rig.pose.bones:p.rotation_mode='XYZ';p.rotation_euler=(0,0,0);p.location=(0,0,0);p.scale=(1,1,1)
def make_action(name,frames):
    rig.animation_data_create();act=bpy.data.actions.new(name);rig.animation_data.action=act
    for f in range(1,frames+1):
        reset_pose();t=(f-1)/(frames-1);a=t*math.tau
        body=rig.pose.bones['Body'];neck=rig.pose.bones['Neck'];tail=rig.pose.bones['Tail']
        if name=='Idle':
            body.location.y=.005*(1-math.cos(a));neck.rotation_euler.x=.012*math.sin(a);tail.rotation_euler.y=.055*math.sin(a)
        else:
            body.rotation_euler.x=.035*math.sin(a+.4);neck.rotation_euler.x=.065*math.sin(a-.5);tail.rotation_euler.x=.13*math.sin(a+.8);tail.rotation_euler.y=.09*math.cos(a)
            for key in LEGS:
                front=key.startswith('F');phase=a+(0 if front else math.pi)+(.18 if key.endswith('R') else 0)
                u=rig.pose.bones[key+'_Upper'];l=rig.pose.bones[key+'_Lower'];foot=rig.pose.bones[key+'_Foot']
                u.rotation_euler.x=(.70 if front else .62)*math.sin(phase)-(.06 if front else .04)
                l.rotation_euler.x=(-1.18*max(0,math.cos(phase))) if front else (.72*max(0,-math.cos(phase)))
                foot.rotation_euler.x=-(u.rotation_euler.x+l.rotation_euler.x)*.42
            bpy.context.view_layer.update()
            minimum=100
            for key,(_,_,_,D) in LEGS.items():
                deform=rig.pose.bones[key+'_Foot'].matrix @ rig.data.bones[key+'_Foot'].matrix_local.inverted()
                for dx in [-.10,.10]:
                    for dy in [-.13,.16]:
                        minimum=min(minimum,(deform@Vector((D[0]+dx,D[1]+dy,0))).z)
            body.location.y=-minimum+.025+.045*max(0,math.sin(a*2+.2))
        for p in rig.pose.bones:
            p.keyframe_insert('rotation_euler',frame=f,group=p.name);p.keyframe_insert('location',frame=f,group=p.name)
    return act
idle=make_action('Idle',61);gallop=make_action('Gallop',25)
rig.animation_data.action=idle
track=rig.animation_data.nla_tracks.new();track.name='Gallop';strip=track.strips.new('Gallop',1,gallop);track.mute=True
scene.frame_start=1;scene.frame_end=61;scene.frame_set(1);bpy.context.view_layer.update()

# Export all variants visible; runtime must select exactly one Character_<id>.
bpy.ops.object.select_all(action='DESELECT')
def select_tree(ob):
    ob.select_set(True)
    for child in ob.children:select_tree(child)
select_tree(ROOT_OB);bpy.context.view_layer.objects.active=rig
target=os.path.join(ASSETS,'racehorse.glb')
bpy.ops.export_scene.gltf(filepath=target,export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='ACTIONS',export_skins=True,export_force_sampling=True,export_frame_range=False,export_anim_slide_to_zero=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ART,'racehorse.blend'))
print('EARLY_ASSET_READY',target,flush=True)

# Consistent fixed studio, actual models shown in portraits rather than labels.
def camera(name,loc,target,scale):
    bpy.ops.object.camera_add(location=loc);cam=bpy.context.object;cam.name=name;cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=scale;return cam
for name,loc,power,size,color in [('Key',(4,6,7),650,5,(1,.86,.69)),('Fill',(-4,3,4),420,4,(.74,.85,1)),('Rim',(1,-4,6),800,4,(1,.82,.65))]:
    bpy.ops.object.light_add(type='AREA',location=loc);ob=bpy.context.object;ob.name=name;ob.data.energy=power;ob.data.shape='DISK';ob.data.size=size;ob.data.color=color;ob.rotation_euler=(Vector((0,0,1.4))-ob.location).to_track_quat('-Z','Y').to_euler()
def show_character(key):
    for k,g in CHARS.items():
        for ob in g.children:ob.hide_render=k!=key
show_character('woody');scene.camera=camera('HorseHero',(5.5,6.2,3.5),(0,.15,1.43),4.7)
scene.render.filepath=os.path.join(ART,'horse-hero.png');bpy.ops.render.render(write_still=True)
scene.render.resolution_x=scene.render.resolution_y=384
for name,loc in {'profile':(6,0,2.0),'front':(0,6,2),'back':(0,-6,2),'top':(0,.001,8)}.items():
    scene.camera=camera('Review_'+name,loc,(0,.10,1.44),4.5);scene.render.filepath=os.path.join(ART,'horse-'+name+'.png');bpy.ops.render.render(write_still=True)
horse.hide_render=True;scene.render.film_transparent=True;scene.render.resolution_x=scene.render.resolution_y=192
portrait=camera('RosterPortrait',(2.8,6.0,SEAT+2.45),(0,.10,SEAT+.64),1.35);scene.camera=portrait
for key in CHARS:
    portrait.data.ortho_scale=1.65 if key=='buzz' else 1.40
    show_character(key);scene.render.filepath=os.path.join(ASSETS,'portraits',key+'.png');bpy.ops.render.render(write_still=True)
# Fixed face close-ups prove likeness at a readable size, not only thumbnails.
scene.render.resolution_x=scene.render.resolution_y=512
close=camera('FaceCloseup',(1.45,6.0,SEAT+1.50),(0,.10,SEAT+.96),1.05);scene.camera=close
os.makedirs(os.path.join(ART,'closeups'),exist_ok=True)
for key in CHARS:
    show_character(key);scene.render.filepath=os.path.join(ART,'closeups',key+'.png');bpy.ops.render.render(write_still=True)
if os.environ.get('TOY_REVIEW_ONLY')=='1':
    print('TOY_CLOSEUPS_READY',flush=True)
    raise SystemExit(0)
horse.hide_render=False;scene.render.film_transparent=False;scene.render.resolution_x=scene.render.resolution_y=384;show_character('woody')
rig.animation_data.action=gallop;scene.camera=camera('GallopProfile',(6,0,2.0),(0,.10,1.44),4.5)
for f in [1,5,9,13,17,21]:
    scene.frame_set(f);scene.render.filepath=os.path.join(ART,'gallop-%02d.png'%f);bpy.ops.render.render(write_still=True)
rig.animation_data.action=idle;scene.frame_set(1)
print('HORSE_AND_ROSTER_COMPLETE',flush=True)
