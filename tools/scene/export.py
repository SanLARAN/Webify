import bpy,os,struct
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=os.path.abspath('tools/scene/yste.fbx'))
ob=next(ob for ob in bpy.context.scene.objects if ob.type=='MESH')
me=ob.data
world=[ob.matrix_world@v.co for v in me.vertices]
groups={}
for v in me.vertices:groups[v.index]=set()
for e in me.edges:
 a,b=e.vertices;groups[a].add(b);groups[b].add(a)
parts={}
for i in groups:
 if i in parts:continue
 todo=[i]
 while todo:
  j=todo.pop()
  if j in parts:continue
  parts[j]=i
  todo.extend(groups[j])
def bounds(v):
 return [(round(min(x[k] for x in v),3),round(max(x[k] for x in v),3)) for k in range(3)]
print('bounds',bounds(world))
for i in sorted(set(parts.values())):
 v=[world[j] for j in parts if parts[j]==i]
 if len(v)>5:print(i,len(v),bounds(v))
me.calc_loop_triangles()
with open('ui/yste.bin','wb') as f:
 for tri in me.loop_triangles:
  for j in tri.loops:
   i=me.loops[j].vertex_index
   x,y,z=world[i]
   u,v=me.uv_layers.active.data[j].uv
   f.write(struct.pack('<7f',x,y,z,u,v,parts[i],tri.material_index))
