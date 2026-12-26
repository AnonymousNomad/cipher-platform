import bpy, math, sys, os
args = sys.argv[sys.argv.index('--') + 1:]
outdir = args[0]
os.makedirs(outdir, exist_ok=True)

def base_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE_NEXT'
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.resolution_x = 512
    sc.render.resolution_y = 512
    sc.render.resolution_percentage = 100
    world = bpy.data.worlds.new('W'); sc.world = world; world.use_nodes = True
    bg = world.node_tree.nodes['Background']; bg.inputs[1].default_value = 0.9
    l = bpy.data.lights.new('Sun', 'SUN'); l.energy = 3.0
    lo = bpy.data.objects.new('Sun', l); sc.collection.objects.link(lo)
    lo.rotation_euler = (math.radians(50), 0, math.radians(30))
    cam = bpy.data.cameras.new('Cam'); cam.lens = 50
    co = bpy.data.objects.new('Cam', cam); sc.collection.objects.link(co)
    sc.camera = co
    return sc, co

def aim(co, loc, target):
    import mathutils
    co.location = loc
    d = mathutils.Vector(target) - co.location
    co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

def mat(name, color, rough=0.8):
    m = bpy.data.materials.new(name); m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    return m

# subject 1: boulder
sc, co = base_scene()
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.15)
ob = bpy.context.object
tex = bpy.data.textures.new('Cl', 'CLOUDS'); tex.noise_scale = 0.55
mod = ob.modifiers.new('Disp', 'DISPLACE'); mod.texture = tex; mod.strength = 0.38
bpy.ops.object.shade_smooth()
ob.data.materials.append(mat('rock', (0.36, 0.33, 0.30), 0.85))
aim(co, (4.0, -4.6, 2.6), (0, 0, 0.25))
sc.render.filepath = os.path.join(outdir, 'boulder.png')
bpy.ops.render.render(write_still=True)
print('RENDERED boulder')

# subject 2: barrel
sc, co = base_scene()
bpy.ops.mesh.primitive_cylinder_add(radius=0.8, depth=1.7, vertices=28)
body = bpy.context.object
bev = body.modifiers.new('Bevel', 'BEVEL'); bev.width = 0.06; bev.segments = 3
body.data.materials.append(mat('wood', (0.38, 0.24, 0.13), 0.7))
for zz in (0.55, -0.55):
    bpy.ops.mesh.primitive_torus_add(major_radius=0.82, minor_radius=0.055, major_segments=28, minor_segments=10, location=(0, 0, zz))
    t = bpy.context.object; t.data.materials.append(mat('iron', (0.18, 0.18, 0.2), 0.45))
aim(co, (3.7, -4.4, 2.5), (0, 0, 0.0))
sc.render.filepath = os.path.join(outdir, 'barrel.png')
bpy.ops.render.render(write_still=True)
print('RENDERED barrel')