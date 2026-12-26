import bpy, bmesh, sys, json
args = sys.argv[sys.argv.index('--') + 1:]
glb = args[0]
outjson = args[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
try:
    bpy.ops.import_scene.gltf(filepath=glb)
    import_ok = True
except Exception as e:
    import_ok = False
    print('IMPORT_ERROR ' + str(e))
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
rep = {'glb': glb, 'import_ok': import_ok, 'object_count': len(objs), 'meshes': []}
for o in objs:
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me)
    try:
        vol = bm.calc_volume(signed=True)
    except Exception:
        vol = None
    bm.free()
    dims = [round(x, 4) for x in o.dimensions]
    mats = [m.name if m else None for m in me.materials]
    rep['meshes'].append({'name': o.name, 'verts': len(me.vertices), 'polys': len(me.polygons), 'uv_layers': len(me.uv_layers), 'materials': mats, 'dimensions': dims, 'signed_volume': round(vol, 6) if vol is not None else None, 'has_custom_normals': bool(getattr(me, 'has_custom_normals', False)), 'color_attributes': len(me.color_attributes) if hasattr(me, 'color_attributes') else None})
with open(outjson, 'w') as f: json.dump(rep, f, indent=1)
print('VERIFY_WRITTEN ' + outjson)