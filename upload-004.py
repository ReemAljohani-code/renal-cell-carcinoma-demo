"""Original StagePath renal specimen, authored in Blender, not a patient scan.

Run: Blender --background --python assets/blender/generate_kidney.py
Y superior, Z anterior; 1 unit = 30 mm. GLB preserves this coordinate system.
All material detail is baked into vertex colours for the interactive renderer.
CAP Kidney 4.3.0.0 (June 2026), pp. 8–9 and note D inform the stage examples.
"""
import bpy, bmesh, math, os, json, random, struct, hashlib
from mathutils import Vector, Matrix, noise, geometry

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
random.seed(68)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
PROFILE = 'renal-cell-carcinoma'
ORIGIN = Vector((.35, 0, 0))
TAU = math.pi * 2

def material(name, color, rough=.48, vertex=False, alpha=1):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, alpha)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, alpha)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = .30
    b.inputs['Alpha'].default_value = alpha
    if alpha < 1:
        m.surface_render_method = 'DITHERED'
    if vertex:
        c = m.node_tree.nodes.new('ShaderNodeVertexColor')
        c.layer_name = 'Tissue'
        m.node_tree.links.new(c.outputs['Color'], b.inputs['Base Color'])
    return m

renal = material('Renal capsule · smooth moist reddish brown', (.30,.075,.045), .44, True)
cut = material('Fresh renal cut surface', (.42,.17,.12), .54, True)
fat = material('Lobulated renal sinus and perirenal fat', (.49,.33,.17), .67, True)
fascia = material('Renal fascia · thin connective tissue', (.49,.38,.26), .68)
medulla = material('Radially striated medullary pyramids', (.25,.085,.057), .53, True)
pelvis_mat = material('Pelvis and calyceal urothelium', (.34,.22,.16), .55, True)
artery_mat = material('Arterial wall', (.24,.039,.030), .52, True)
vein_mat = material('Venous wall', (.080,.145,.17), .51, True)
vein_inside = material('Opened venous intima', (.21,.30,.30), .38)
tumor_mat = material('Representative clear cell RCC · golden tan cut surface', (.72,.45,.10), .40, True)
rim_mat = material('Compressed parenchymal rim', (.42,.21,.13), .47)
adrenal_mat = material('Adrenal cortex', (.61,.35,.09), .52, True)
adrenal_medulla = material('Adrenal medulla', (.31,.13,.08), .50)
diaphragm_mat = material('Diaphragm landmark', (.48,.23,.17), .61, True)

def meta(o, ident, label, mode=None, stages=None, role='anatomy', point=None, outer=False, kind=None):
    o['sp_id'] = ident
    o['sp_label'] = label
    o['sp_role'] = role
    o['sp_profiles'] = PROFILE
    if mode: o['sp_mode'] = mode
    if stages: o['sp_stages'] = stages
    if point is not None: o['sp_label_point'] = list(point)
    if outer: o['sp_outer'] = True
    if kind: o['sp_kind'] = kind
    o['author'] = 'StagePath · original Blender geometry'
    o['medical_validation'] = 'Illustrative gross anatomy; medical review pending'
    return o

def mesh(name, verts, faces, mat, color=None, smooth=True):
    d = bpy.data.meshes.new(name)
    d.from_pydata(verts, [], faces)
    d.materials.append(mat)
    d.update()
    bm=bmesh.new();bm.from_mesh(d)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00001)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.verts.ensure_lookup_table()
    if bm.faces and all(abs(v.co.z-bm.verts[0].co.z)<.003 for v in bm.verts):
        for face in bm.faces:
            if face.normal.z<0:face.normal_flip()
    bm.to_mesh(d);bm.free();d.update()
    o = bpy.data.objects.new(name, d)
    bpy.context.collection.objects.link(o)
    for p in d.polygons: p.use_smooth = smooth
    if color:
        a = d.color_attributes.new(name='Tissue', type='BYTE_COLOR', domain='POINT')
        for v in d.vertices:
            a.data[v.index].color = (*color(v.co), 1)
    return o

def n(p, scale=7): return noise.noise(Vector(p) * scale)
def clamp(x, lo=0, hi=1): return max(lo,min(hi,x))
def lerp(a,b,t): return tuple(a[i]*(1-t)+b[i]*t for i in range(3))

def renal_color(p):
    v = n(p,5)*.029 + n(p,41)*.006
    return (.205+v, .052+v*.40, .037+v*.29)

def cut_color(p):
    v = n(p,12)*.036+n(p,65)*.014
    return (.275+v,.096+v*.48,.065+v*.38)

def fat_color(p):
    distances,_=noise.voronoi(Vector(p)*18)
    lobule=clamp((distances[1]-distances[0])*3.5)
    v=n(p,11)*.045+n(p,45)*.012 + lobule*.028
    return (.48+v,.33+v*.75,.17+v*.42)

def vessel_color(p,arterial=False):
    v=.012*n(p,9)+.004*n(p,37)
    return (.24+v,.039+v*.35,.030+v*.3) if arterial else (.080+v*.45,.145+v*.75,.17+v)

def urothelial_color(p):
    v=.014*n(p,24)
    return (.34+v,.22+v*.7,.16+v*.5)

def tumor_color(p):
    # Lobular golden parenchyma, geographic pale necrosis and mottled hemorrhage.
    q=Vector(p)
    coarse=n(q+Vector((2,8,-1)),3.3)
    fine=n(q,32)
    c=(.54+fine*.055,.30+fine*.048,.068+fine*.025)
    heme=clamp((n(q+Vector((8,3,7)),5.7)-.19)*3.7)
    necrosis=clamp((coarse-.26)*3.8)
    c=lerp(c,(.16,.020,.013),heme*.9)
    return lerp(c,(.69,.53,.29),necrosis*.92)

def ellipsoid_ray(direction, center, radii):
    c=Vector(center)-ORIGIN
    a=sum((direction[i]/radii[i])**2 for i in range(3))
    b=-2*sum(direction[i]*c[i]/radii[i]**2 for i in range(3))
    d=sum((c[i]/radii[i])**2 for i in range(3))-1
    disc=b*b-4*a*d
    return (-b+math.sqrt(disc))/(2*a) if disc >= 0 else 0

def body_radius(direction, cfg, extra=0):
    # Smooth renal outline with a genuine medial hilar concavity.
    r=1/math.sqrt((direction.x/1.16)**2+(direction.y/2.0)**2+(direction.z/.66)**2)
    p=direction*r
    r*=1+(.025*(direction.y+.4)+.014*math.sin(p.y*2.6))*abs(direction.x)
    notch=.40 * math.exp(-(p.y/.70)**2) * max(0,-direction.x)**5
    r *= 1-notch
    # Expansion is the intact capsule over the embedded renal tumor. Its rim
    # exceeds the worst lesion lobulation, including the posterior surface.
    c,rs=cfg['center'],cfg['radii']
    envelope=ellipsoid_ray(direction,c,tuple(v*1.10+.13 for v in rs))
    r=max(r,envelope)
    return r+extra

def body_surface(cfg, mode):
    az,rows=80,28 if mode=='whole' else 14
    start=0 if mode=='whole' else math.pi/2
    verts=[]
    for j in range(rows+1):
        ph=start+(math.pi-start)*j/rows
        for i in range(az):
            th=TAU*i/az
            d=Vector((math.sin(ph)*math.cos(th),math.cos(ph),math.sin(ph)*math.sin(th))) if mode=='whole' else Vector((math.sin(ph)*math.cos(th),math.sin(ph)*math.sin(th),math.cos(ph)))
            p=ORIGIN+d*body_radius(d,cfg)
            # Fine surface undulation, not a noise-covered sphere.
            if j not in (0,rows): p += d*(n(p,5)*.004+n(p,32)*.0015)
            verts.append(tuple(p))
    faces=[]
    for j in range(rows):
        for i in range(az):
            a=j*az+i;b=j*az+(i+1)%az
            faces.append((a,b,b+az,a+az))
    o=mesh('Renal capsule '+cfg['stage']+' '+mode,verts,faces,renal,renal_color)
    meta(o,'renal-capsule','Renal capsule',mode,cfg['stage'],point=(1.32,-1.1,.02),outer=mode=='whole')
    if mode=='section':
        # A dense planar mesh bakes the cut-surface color; there is no empty
        # clipping shell. Outer cortical ring is modelled separately below.
        verts=[tuple(ORIGIN)];faces=[]
        rings=16
        for j in range(1,rings+1):
            f=j/rings
            for i in range(az):
                th=TAU*i/az;d=Vector((math.cos(th),math.sin(th),0))
                p=ORIGIN+d*body_radius(d,cfg)*f
                # Open the sinus as a recessed anatomical space, so the
                # collecting walls sit within the organ instead of on top.
                shift=-.25 if cfg['stage'] in ('pT2a','pT2b') else 0
                boundary=[Vector((x+shift,y-(.10 if shift else 0))) for x,y in sinus]
                q=Vector((p.x,p.y));inside=False;dist=100
                for k,a in enumerate(boundary):
                    b=boundary[(k+1)%len(boundary)];ab=b-a;t=clamp((q-a).dot(ab)/ab.length_squared)
                    dist=min(dist,(q-a-t*ab).length)
                    if (a.y>q.y)!=(b.y>q.y) and q.x<(b.x-a.x)*(q.y-a.y)/(b.y-a.y)+a.x:inside=not inside
                weight=1 if inside else clamp(1-dist/.12)
                p.z=-.16*weight*weight*(3-2*weight)
                verts.append(tuple(p))
        for i in range(az):faces.append((0,1+i,1+(i+1)%az))
        for j in range(rings-1):
            for i in range(az):
                a=1+j*az+i;b=1+j*az+(i+1)%az
                faces.append((a,a+az,b+az,b))
        def cortical_color(p):
            dv=p-ORIGIN;r=dv.length
            if r<.001:return cut_color(p)
            edge=body_radius(dv.normalized(),cfg)-r
            c=cut_color(p)
            return lerp((.25,.064,.038),c,clamp(edge/.16))
        meta(mesh('Renal cut face '+cfg['stage'],verts,faces,cut,cortical_color,True),
             'renal-cortex','Renal cortex','section',cfg['stage'],point=(.72,-1.75,.002))

def ring_strip(cfg, label, inner_extra, outer_extra, z, mat, color, ident):
    verts=[];faces=[];count=144;rows=9
    for j in range(rows+1):
        mix=j/rows
        for i in range(count):
            t=TAU*i/count;d=Vector((math.cos(t),math.sin(t),0))
            w=inner_extra+(outer_extra-inner_extra)*mix
            w*=1+.16*math.sin(t*4+.5)+.10*math.cos(t*9-1)
            w+=.023*math.sin(t*19+mix*5)*math.sin(math.pi*mix)+.012*math.cos(t*13)*mix
            p=ORIGIN+d*(body_radius(d,cfg)+w)
            p.z=z-.055*math.sin(math.pi*mix)+(.024*math.sin(t*17+mix*3)+.012*math.cos(t*29-mix*4))*math.sin(math.pi*mix)
            verts.append(tuple(p))
    for j in range(rows):
        for i in range(count):
            a=j*count+i;b=j*count+(i+1)%count
            faces.append((a,b,b+count,a+count))
    return meta(mesh(label+' '+cfg['stage'],verts,faces,mat,color),ident,label,'section',cfg['stage'])

def tube(name, points, radius, mat, ident, label, stages=None, mode=None, role='anatomy', point=None, variable=False):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.resolution_u=10
    c.bevel_depth=radius;c.bevel_resolution=3;c.use_fill_caps=True
    s=c.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
    for i,(p,co) in enumerate(zip(s.bezier_points,points)):
        p.co=co;p.handle_left_type=p.handle_right_type='AUTO'
        if callable(variable):p.radius=variable(i/max(1,len(points)-1))
        elif variable:p.radius=.90+.12*math.sin(i*2.1)
        elif mat in (artery_mat,pelvis_mat):p.radius=1.03-.20*i/max(1,len(points)-1)+.025*math.sin(i*2.3)
    o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    bpy.ops.object.convert(target='MESH')
    o=bpy.context.object;o.data.materials.append(mat)
    for p in o.data.polygons:p.use_smooth=True
    if mat in (tumor_mat,artery_mat,pelvis_mat):
        a=o.data.color_attributes.new(name='Tissue',type='BYTE_COLOR',domain='POINT')
        color=tumor_color if mat==tumor_mat else urothelial_color if mat==pelvis_mat else lambda p:vessel_color(p,True)
        for v in o.data.vertices:a.data[v.index].color=(*color(v.co),1)
    return meta(o,ident,label,mode,stages,role,point,kind='vessel' if role=='anatomy' and mat in (artery_mat,vein_mat) else None)

def smooth_outline(points, subdivisions=7):
    result=[]
    for i in range(len(points)):
        a,b,c,d=[Vector(points[k%len(points)]) for k in (i-1,i,i+1,i+2)]
        for j in range(subdivisions):
            t=j/subdivisions
            p=.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t)
            result.append(tuple(p))
    return result

def solid_outline(name, outline, depth, mat, color, ident, label, point=None, mode=None, stages=None, role='anatomy', front=.025):
    # Closed softly convex posterior volume with an actual planar cut face.
    outline=smooth_outline(outline)
    c=Vector((sum(p[0] for p in outline)/len(outline),sum(p[1] for p in outline)/len(outline),front))
    N=len(outline);verts=[];faces=[]
    for x,y in outline:verts.append((x,y,front))
    # Tessellate the actual crescent/branch contour, not a fan across a concavity.
    polygon=[Vector(p) for p in verts]
    index={tuple(p):i for i,p in enumerate(polygon)}
    for triangle in geometry.tessellate_polygon([polygon]):
        a,b,d=[polygon[p] if isinstance(p,int) else p for p in triangle];steps=5
        grid={}
        for u in range(steps+1):
            for v in range(steps+1-u):
                p=a+(b-a)*(u/steps)+(d-a)*(v/steps)
                grid[(u,v)]=len(verts);verts.append(tuple(p))
        for u in range(steps):
            for v in range(steps-u):
                faces.append((grid[(u,v)],grid[(u+1,v)],grid[(u,v+1)]))
                if u+v<steps-1:faces.append((grid[(u+1,v)],grid[(u+1,v+1)],grid[(u,v+1)]))
    side_start=len(verts)
    for x,y in outline:verts.append((x,y,front))
    for j in range(1,7):
        f=math.cos(j*math.pi/14)
        for x,y in outline:verts.append((c.x+(x-c.x)*f,c.y+(y-c.y)*f,front-depth*math.sin(j*math.pi/14)))
    for j in range(6):
        for i in range(N):
            a=side_start+j*N+i;b=side_start+j*N+(i+1)%N
            faces.append((a,b,b+N,a+N))
    verts.append((c.x,c.y,front-depth));end=len(verts)-1
    for i in range(N):faces.append((side_start+6*N+i,side_start+6*N+(i+1)%N,end))
    return meta(mesh(name,verts,faces,mat,color),ident,label,mode,stages,role,point)

# Base medullary architecture is shared by the eight examples; tumor cut
# surfaces replace/compress the underlying tissue without moving the cell scale.
sinus=[(-.38,.92),(-.12,1.04),(.04,.76),(.13,.46),(.01,.23),(.25,.03),
       (.20,-.29),(.06,-.47),(.10,-.83),(-.12,-1.12),(-.38,-1.02),(-.26,-.61),
       (-.43,-.32),(-.33,-.04),(-.43,.30),(-.31,.59)]
small='pT1a,pT1b,pT3a,pT3b,pT3c,pT4'
solid_outline('Renal sinus fat',sinus,.32,fat,fat_color,'renal-sinus-fat','Renal sinus fat',(-.05,-.80,-.08),'section',small,front=-.085)
solid_outline('Displaced renal sinus fat',[(x-.25,y-.10) for x,y in sinus],.32,fat,fat_color,'renal-sinus-fat','Displaced renal sinus fat',(-.30,-.90,-.08),'section','pT2a,pT2b',front=-.085)

def pyramid(base1,base2,tip,index):
    # Rounded medullary lobes blend into the cortical columns. The papilla is
    # blunted, the side margins bow, and only fine collecting-tubule striae
    # remain; there are no hard-edged triangular stickers on the cut face.
    verts=[];faces=[];rows=24;cols=20
    a,b,c=Vector((*base1,.006)),Vector((*base2,.006)),Vector((*tip,.008))
    mid=(a+b)*.5;along=(mid-c).normalized();side=(b-a).normalized();half=(b-a).length*.5
    for j in range(rows+1):
        f=j/rows
        for i in range(cols+1):
            u=i/cols;across=2*u-1
            width=half*(1-.94*f)**.84*(1+.055*math.sin(f*9+index)*math.sin(math.pi*f))
            p=mid*(1-f)+c*f+side*(across*width+.025*math.sin(math.pi*f)*math.sin(index+f*4))
            p+=along*(.075*(1-across*across)*(1-f)**3)
            border=clamp(min(u,1-u)*10)*clamp(f/.12)*clamp((1-f)/.10)
            p.z=.0002+.0011*border
            verts.append(tuple(p))
    for j in range(rows):
        for i in range(cols):
            q=j*(cols+1)+i;faces.append((q,q+1,q+cols+2,q+cols+1))
    o=mesh('Medullary pyramid '+str(index),verts,faces,medulla)
    colors=o.data.color_attributes.new(name='Tissue',type='BYTE_COLOR',domain='POINT')
    for v in o.data.vertices:
        p=v.co;ax=clamp((p-c).dot(along)/max(.01,(mid-c).length));f=1-ax
        width=half*(1-.94*f)**.84
        across=abs((p-(mid*(1-f)+c*f)).dot(side))/max(.02,width)
        edge=clamp((1-across)*4)*clamp(ax/.10)*clamp((1-ax)/.14)
        angle=math.atan2(p.y-c.y,p.x-c.x)
        st=.014*math.sin(angle*190+2*n(p,6))+.008*n(p,45)
        med=(.205+st,.061+st*.55,.041+st*.4)
        colors.data[v.index].color=(*lerp(cut_color(p),med,edge*.92),1)
    meta(o,'medullary-pyramid-'+str(index),'Medullary pyramid','section',point=(base1[0],base1[1],.009) if index==5 else None)

for i,data in enumerate([
    ((-.28,1.65),(.23,1.78),(-.13,.86)),((.37,1.72),(.93,1.51),(.04,.64)),
    ((1.22,1.18),(1.38,.66),(.22,.24)),((1.40,.40),(1.42,-.12),(.24,-.03)),
    ((1.36,-.40),(1.15,-1.0),(.17,-.36)),((.98,-1.22),(.49,-1.63),(-.02,-.76)),
    ((.25,-1.72),(-.22,-1.56),(-.17,-1.00)),((-.42,-1.39),(-.65,-.98),(-.27,-.69))
]):pyramid(*data,i)

# The collecting system is posterior in the hilum; the pale cut lumina are
# brought to the coronal section plane only in the opened specimen.
tube('Ureter',[(-.40,-.48,-.20),(-.55,-1.12,-.22),(-.53,-1.95,-.15),(-.63,-2.68,-.11)],.064,pelvis_mat,'ureter','Ureter',point=(-.57,-2.05,-.07))

def curved_path(points,per=8):
    points=[Vector(p) for p in points];out=[]
    for i in range(len(points)-1):
        a,b,c,d=points[max(0,i-1)],points[i],points[i+1],points[min(i+2,len(points)-1)]
        for j in range(per):
            t=j/per;out.append(.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t))
    return out+[points[-1]]

def collecting_tree(branches,stages):
    # Unite the true branching wall before opening it. Splitting the finished
    # surface by nearest centerline preserves stable part IDs and labels while
    # its visible bifurcations remain one continuously shaped anatomical wall.
    shells=[]
    for inner in (False,True):
        parts=[]
        for path,radius,ident,label,anchor in branches:
            pts=[Vector((p[0],p[1],.035)) for p in path]
            if inner:
                pts[0]-=(pts[1]-pts[0]).normalized()*.09
                pts[-1]+=(pts[-1]-pts[-2]).normalized()*.09
            fn=lambda t,rad=radius,inside=inner:rad(t)-(.011 if inside else 0)
            parts.append(tube('Collecting wall construction',pts,1,pelvis_mat,'temporary','temporary',variable=fn))
        bpy.ops.object.select_all(action='DESELECT')
        for o in parts:o.select_set(True)
        obj=parts[0];bpy.context.view_layer.objects.active=obj;bpy.ops.object.join()
        rem=obj.modifiers.new('Joined collecting-system volume','REMESH');rem.mode='VOXEL';rem.voxel_size=.008
        bpy.ops.object.modifier_apply(modifier=rem.name)
        sm=obj.modifiers.new('Continuous calyceal bifurcations','SMOOTH');sm.factor=.65;sm.iterations=3;bpy.ops.object.modifier_apply(modifier=sm.name)
        shells.append(obj)
    outer,inner=shells;bpy.context.view_layer.objects.active=outer
    mod=outer.modifiers.new('Communicating collecting lumen','BOOLEAN');mod.operation='DIFFERENCE';mod.solver='EXACT';mod.object=inner
    bpy.ops.object.modifier_apply(modifier=mod.name);bpy.data.objects.remove(inner,do_unlink=True)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,1.043));cutter=bpy.context.object;cutter.scale=(10,10,2)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    bpy.context.view_layer.objects.active=outer
    mod=outer.modifiers.new('Coronal opening through collecting walls','BOOLEAN');mod.operation='DIFFERENCE';mod.solver='EXACT';mod.object=cutter
    bpy.ops.object.modifier_apply(modifier=mod.name);bpy.data.objects.remove(cutter,do_unlink=True)
    dec=outer.modifiers.new('Collecting wall runtime budget','DECIMATE');dec.ratio=.45;bpy.ops.object.modifier_apply(modifier=dec.name)
    paths=[curved_path([Vector((p[0],p[1],.035)) for p in data[0]],5) for data in branches]
    face_groups=[[] for data in branches]
    for face in outer.data.polygons:
        q=face.center
        distances=[]
        for path in paths:
            best=100
            for a,b in zip(path,path[1:]):
                ab=b-a;t=clamp((q-a).dot(ab)/ab.length_squared);best=min(best,(q-a-t*ab).length_squared)
            distances.append(best)
        face_groups[min(range(len(distances)),key=lambda i:distances[i])].append(list(face.vertices))
    for data,faces in zip(branches,face_groups):
        path,radius,ident,label,anchor=data
        assert faces,'Missing collecting branch '+ident
        used=sorted({i for face in faces for i in face});remap={v:i for i,v in enumerate(used)}
        verts=[tuple(outer.data.vertices[i].co) for i in used];faces=[[remap[i] for i in face] for face in faces]
        meta(mesh(label+' '+stages,verts,faces,pelvis_mat,urothelial_color),ident,label,'section',stages,point=anchor)
    bpy.data.objects.remove(outer,do_unlink=True)

for shift,stages in [(0,small),(-.25,'pT2a,pT2b')]:
    branches=[([(-.39+shift,-.50,.02),(-.38+shift,-.15,.025),(-.32+shift,.29,.02)],lambda t:.073+.042*math.sin(math.pi*t*.85),'renal-pelvis','Renal pelvis',(-.39+shift,-.39,.043))]
    for i,(tip,root) in enumerate([((-.12,.84),(-.30,.25)),((.04,.63),(-.27,.19)),((.20,.23),(-.28,.02)),((.22,-.02),(-.32,-.10)),((.15,-.35),(-.34,-.22)),((-.02,-.76),(-.39,-.35)),((-.17,-1.0),(-.42,-.44))]):
        points=[(root[0]+shift,root[1],.023),((root[0]+tip[0])*.5+shift-.025,(root[1]+tip[1])*.5+.025*math.sin(i),.023),(tip[0]+shift,tip[1],.022)]
        branches.append((points,lambda t:.035+.026*clamp((t-.64)/.36)**2,'calyx-'+str(i),'Minor / major calyx',(tip[0]+shift,tip[1],.043) if i==0 else None))
    collecting_tree(branches,stages)

# Both vessels are hollow, and only the anterior wall is removed in section
# mode. This exposes intraluminal thrombus without placing it on the vessel.
def hollow_vein(name, pts, radius, ident, label, point, mode):
    pts=curved_path(pts,5);N=28;verts=[];faces=[]
    angles=[(0 if mode=='whole' else math.pi)+((TAU if mode=='whole' else math.pi)*j/N) for j in range(N+1)]
    stride=len(angles)
    for inner in (False,True):
        for i,p in enumerate(pts):
            t=i/(len(pts)-1);r=radius*(1.015-.045*t+.025*math.sin(t*7))-(.026 if inner else 0)
            tangent=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
            across=Vector((tangent.y,-tangent.x,0)).normalized()
            for th in angles:verts.append(tuple(p+across*(r*math.cos(th))+Vector((0,0,r*.94*math.sin(th)))))
    count=len(pts)*stride
    for inside in (0,1):
        off=inside*count
        for i in range(len(pts)-1):
            for j in range(N):
                a=off+i*stride+j;b=a+stride
                faces.append((a,a+1,b+1,b) if not inside else (a,b,b+1,a+1))
    for i in (0,len(pts)-1):
        for j in range(N):
            a=i*stride+j;faces.append((a,a+1,a+1+count,a+count))
    if mode=='section':
        for i in range(len(pts)-1):
            for j in (0,N):
                a=i*stride+j;b=a+stride;faces.append((a,b,b+count,a+count))
    o=mesh(name+' '+mode,verts,faces,vein_mat,vessel_color)
    return meta(o,ident,label,mode,point=point,outer=mode=='whole',kind='vessel')

ivc_pts=[(-1.68,-2.52,.12),(-1.67,-1.8,.12),(-1.66,-.8,.12),(-1.66,.12,.12),(-1.67,1.18,.12),(-1.70,2.42,.12),(-1.70,3.22,.12)]
rv_pts=[(-.25,.04,.12),(-.56,.02,.12),(-.91,.04,.12),(-1.25,.10,.12),(-1.66,.12,.12)]
for mode in ('whole','section'):
    hollow_vein('Inferior vena cava',ivc_pts,.20,'inferior-vena-cava','Inferior vena cava',(-1.69,1.58,.14),mode)
    hollow_vein('Renal vein',rv_pts,.13,'renal-vein','Renal vein',(-.95,.06,.14),mode)
tube('Abdominal aorta',[(-2.22,3.0,-.25),(-2.19,1.6,-.25),(-2.18,.3,-.24),(-2.13,-2.48,-.20)],.16,artery_mat,'aorta','Abdominal aorta',point=(-2.17,-1.20,-.09))
tube('Renal artery',[(-2.18,.30,-.24),(-1.56,.32,-.21),(-.95,.28,-.18),(-.34,.14,-.12)],.07,artery_mat,'renal-artery','Renal artery',point=(-.93,.29,-.10))
tube('Segmental artery',[(-.34,.14,-.12),(-.25,.50,-.13),(-.02,.84,-.14)],.035,artery_mat,'segmental-artery','Segmental renal artery')

# Crescentic adrenal over the upper renal pole, not a disk floating above it.
adrenal_outline=[(-.43,2.03),(-.55,2.20),(-.42,2.43),(-.05,2.55),(.42,2.49),(.77,2.26),(.89,1.99),(.71,2.02),(.48,2.19),(.19,2.28),(-.08,2.21),(-.25,2.06)]
solid_outline('Adrenal cortex',adrenal_outline,.30,adrenal_mat,fat_color,'adrenal-gland','Ipsilateral adrenal gland',(.20,2.40,.03))
solid_outline('Adrenal medulla',[(-.34,2.20),(-.10,2.34),(.25,2.37),(.56,2.24),(.31,2.26),(-.04,2.27)],.04,adrenal_medulla,None,'adrenal-medulla','Adrenal medulla',mode='section',front=.034)

# Diaphragm is a restrained anatomical landmark, with the cava passing through.
verts=[];faces=[]
for j in range(4):
    for i in range(41):
        x=-2.52+4.85*i/40;y=2.66+.11*math.sin((x+.1)*1.3)
        verts.append((x,y+.055*j,-.45+.15*j))
for j in range(3):
    for i in range(40):a=j*41+i;faces.append((a,a+1,a+42,a+41))
meta(mesh('Diaphragm landmark',verts,faces,diaphragm_mat,cut_color),'diaphragm','Diaphragm',point=(-1.08,2.70,-.02))

STAGES=[
 {'stage':'pT1a','mm':30,'center':(.84,.65,0),'radii':(.40,.50,.32)},
 {'stage':'pT1b','mm':55,'center':(.92,.58,0),'radii':(.70,55/60,.52)},
 {'stage':'pT2a','mm':85,'center':(1.03,.43,0),'radii':(.99,85/60,.71)},
 {'stage':'pT2b','mm':110,'center':(1.15,.33,0),'radii':(1.28,110/60,.88)},
 {'stage':'pT3a','center':(.83,.65,0),'radii':(.77,1.04,.56)},
 {'stage':'pT3b','center':(.83,.65,0),'radii':(.77,1.04,.56)},
 {'stage':'pT3c','center':(.83,.65,0),'radii':(.77,1.04,.56)},
 {'stage':'pT4','center':(.83,.65,0),'radii':(.77,1.04,.56)},
]

def lesion_surface(cfg, mode, ident='renal-primary', label=None):
    center=Vector(cfg['center']);rx,ry,rz=cfg['radii'];az=96;rows=32 if mode=='whole' else 16
    start=0 if mode=='whole' else math.pi/2
    def radial(t):
        return 1+.035*math.sin(t*5+.4)+.024*math.sin(t*9-1.4)+.014*math.sin(t*13)
    # Normalize the profile's greatest dimension including the lobulated edge.
    # Longitudinal extremities stay at the calibrated poles.
    def loc(t,p):
        r=radial(t);s=math.sin(p)
        return Vector((rx*math.cos(t)*s*r,ry*math.sin(t)*s*(1+.028*math.cos(t*7)*math.cos(t)**2),rz*math.cos(p)*(1+.04*math.cos(t*6)*s)))
    verts=[];faces=[]
    for j in range(rows+1):
        ph=start+(math.pi-start)*j/rows
        for i in range(az):
            p=center+loc(TAU*i/az,ph)
            verts.append(tuple(p))
    for j in range(rows):
        for i in range(az):a=j*az+i;b=j*az+(i+1)%az;faces.append((a,b,b+az,a+az))
    text=label or ((str(cfg['mm'])+' mm kidney-confined tumor') if 'mm' in cfg else 'Renal primary tumor')
    meta(mesh(text+' '+mode,verts,faces,tumor_mat,tumor_color),ident,text,mode,cfg['stage'],'finding',point=(center.x+.15,center.y,.021))
    if mode=='section':
        # Flat solid tumor face coincides with the opened renal section. The
        # vertex-color surface is deliberately not a sphere placed in front.
        verts=[(center.x,center.y,.018)];faces=[];rings=23
        for j in range(1,rings+1):
            f=j/rings
            for i in range(az):
                p=center+loc(TAU*i/az,math.pi/2)*f
                p.z=.018+.001*n(p,29)
                verts.append(tuple(p))
        for i in range(az):faces.append((0,1+i,1+(i+1)%az))
        for j in range(rings-1):
            for i in range(az):a=1+j*az+i;b=1+j*az+(i+1)%az;faces.append((a,a+az,b+az,b))
        meta(mesh('Opened tumor '+cfg['stage'],verts,faces,tumor_mat,tumor_color,False),ident+'-cut',text,'section',cfg['stage'],'finding')
        # A narrow compressed tissue rim clarifies confinement, without claiming
        # that a grossly visible boundary alone establishes the pT category.
        verts=[];faces=[]
        for f in (1.0,1.035):
            for i in range(az):
                p=center+loc(TAU*i/az,math.pi/2)*f;p.z=.012;verts.append(tuple(p))
        for i in range(az):j=(i+1)%az;faces.append((i,j,j+az,i+az))
        meta(mesh('Compressed parenchymal rim '+cfg['stage'],verts,faces,rim_mat),ident+'-rim','Compressed renal tissue','section',cfg['stage'])

for cfg in STAGES:
    for mode in ('whole','section'):
        body_surface(cfg,mode)
        lesion_surface(cfg,mode)
    ring_strip(cfg,'Perirenal fat',.02,.24,-.04,fat,fat_color,'perirenal-fat')
    ring_strip(cfg,'Gerota fascia',.24,.262,-.035,fascia,None,'gerota-fascia')

# Continuous renal-vein extension for pT3a; caval extension is an additional
# intraluminal portion for pT3b/c, bounded relative to the diaphragm landmark.
for stage,end in [('pT3a',-.98),('pT3b',-1.66),('pT3c',-1.66)]:
    points=[(.26,.32,.12),(.04,.17,.12),(-.25,.04,.12),(-.55,.025,.12),(end,.06,.12)]
    for mode in ('whole','section'):
        o=tube('Renal venous tumor '+stage,points,.085,tumor_mat,'renal-vein-tumor','Tumor within renal vein',stage,mode,'finding',(-.73,.05,.13),True)
        # A natural luminal solid, with an opened surface at the vessel's cut.
        if mode=='section':
            import bmesh
            bm=bmesh.new();bm.from_mesh(o.data)
            bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=.0001,plane_co=(0,0,.125),plane_no=(0,0,1),clear_outer=True)
            edges=[e for e in bm.edges if e.is_boundary and all(abs(v.co.z-.125)<.001 for v in e.verts)]
            bmesh.ops.holes_fill(bm,edges=edges,sides=0);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(o.data);bm.free()
    if stage!='pT3a':
        top=1.92 if stage=='pT3b' else 3.00
        for mode in ('whole','section'):
            points=[(-1.56,.08,.12),(-1.66,.36,.12),(-1.665,.93,.12),(-1.68,1.53,.12),(-1.70,top,.12)]
            o=tube('Caval tumor thrombus '+stage,points,.137,tumor_mat,'caval-tumor', 'Caval tumor below diaphragm' if stage=='pT3b' else 'Caval tumor above diaphragm',stage,mode,'finding',(-1.70,top-.15,.15),True)
            if mode=='section':
                bm=bmesh.new();bm.from_mesh(o.data)
                bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=.0001,plane_co=(0,0,.125),plane_no=(0,0,1),clear_outer=True)
                edges=[e for e in bm.edges if e.is_boundary and all(abs(v.co.z-.125)<.001 for v in e.verts)]
                bmesh.ops.holes_fill(bm,edges=edges,sides=0);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(o.data);bm.free()

# Direct, continuous extension into ipsilateral adrenal: a pT4 example.
extension=[(.38,1.16),(.83,1.25),(.83,1.62),(.62,1.91),(.55,2.17),(.31,2.40),(.02,2.39),(-.15,2.22),(.02,1.99),(.16,1.68),(.18,1.36)]
for mode in ('whole','section'):
    solid_outline('Direct adrenal invasion '+mode,extension,.34,tumor_mat,tumor_color,'adrenal-invasion','Direct invasion into ipsilateral adrenal gland',(.23,2.20,.04),mode,'pT4','finding',front=.044 if mode=='section' else .21)

# Export assets only; preview cameras/lights are added afterwards.
for o in bpy.context.scene.objects:
    if o.type=='MESH':
        o['orientation']='Y superior; Z anterior; viewer left is medial'
        o['mm_per_unit']=30
        m=o.data.materials[0] if o.data.materials else None
        o['sp_surface']='tumor' if o.get('sp_role')=='finding' else 'fat' if m==fat else 'vessel' if m in (artery_mat,vein_mat) else 'mucosa' if m==pelvis_mat else 'muscle' if m==diaphragm_mat else 'organ'
        o.data.validate(verbose=False)
os.makedirs(os.path.join(ROOT,'public/models'),exist_ok=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'assets/blender/kidney.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT,'public/models/kidney.glb'),export_format='GLB',export_extras=True,export_yup=False,export_cameras=False,export_lights=False)

blob=open(os.path.join(ROOT,'public/models/kidney.glb'),'rb').read();gltf=json.loads(blob[20:20+struct.unpack_from('<I',blob,12)[0]])
stats={'meshes':len(gltf['meshes']),'triangles':sum(sum(gltf['accessors'][p['indices']]['count']//3 for p in m['primitives']) for m in gltf['meshes']),'bytes':len(blob),'sha256':hashlib.sha256(blob).hexdigest()}
print('KIDNEY_ASSET_STATS '+json.dumps(stats))

def show_stage(stage,mode):
    for o in bpy.context.scene.objects:
        if o.type=='MESH':
            visible=(not o.get('sp_stages') or stage in o['sp_stages'].split(',')) and (not o.get('sp_mode') or o['sp_mode']==mode)
            o.hide_render=not visible

world=bpy.context.scene.world
world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=(.75,.72,.65,1)
world.node_tree.nodes['Background'].inputs[1].default_value=.5
def area(name,loc,power,size):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size
    o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=loc
    o.rotation_euler=(Vector((0,.2,0))-o.location).to_track_quat('-Z','Y').to_euler()
area('Large softbox',(-3,6,7),750,6)
area('Fill',(5,1,5),450,5)
area('Rim',(1,3,-4),500,4)
camd=bpy.data.cameras.new('QA camera');cam=bpy.data.objects.new('QA camera',camd);bpy.context.collection.objects.link(cam)
cam.location=(.55,.65,11);target=Vector((-.15,.28,0));direction=(target-cam.location).normalized()
right=direction.cross(Vector((0,1,0))).normalized();up=right.cross(direction)
cam.matrix_world=Matrix(((right.x,up.x,-direction.x,cam.location.x),(right.y,up.y,-direction.y,cam.location.y),(right.z,up.z,-direction.z,cam.location.z),(0,0,0,1)))
camd.type='ORTHO';camd.ortho_scale=7.1
scene=bpy.context.scene;scene.camera=cam;scene.render.engine='CYCLES';scene.cycles.samples=32
scene.render.resolution_x=1000;scene.render.resolution_y=1100;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
for stage,mode in [('pT1a','section'),('pT2b','section'),('pT3c','section'),('pT4','section'),('pT1a','whole')]:
    show_stage(stage,mode)
    scene.render.filepath='/tmp/stagepath-kidney-'+stage+'-'+mode+'.png'
    bpy.ops.render.render(write_still=True)
print('KIDNEY_ASSET_COMPLETE')
