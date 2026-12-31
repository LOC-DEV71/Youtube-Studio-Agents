"""A 3D shot. Run: blender -b --factory-startup --python-exit-code 1 -P scene.py -- C:/abs/out.png (or .mp4)"""
import math
import sys

import bpy
out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def material(name, color, metallic=0.0, roughness=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = roughness
    return m

# MODEL: a turning bronze gear, as an example.
bronze = material("bronze", (0.45, 0.25, 0.09), 1.0, 0.35)
bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=1.4, depth=0.25)
gear = bpy.context.object
gear.data.materials.append(bronze)
for i in range(24):
    a = i / 24 * math.tau
    bpy.ops.mesh.primitive_cube_add(size=0.24, location=(1.46 * math.cos(a), 1.46 * math.sin(a), 0), rotation=(0, 0, a))
    tooth = bpy.context.object
    tooth.data.materials.append(bronze)
    tooth.parent = gear
gear.keyframe_insert("rotation_euler", frame=1)
gear.rotation_euler = (0, 0, math.tau / 8)
gear.keyframe_insert("rotation_euler", frame=48)

for part in (gear, *gear.children):
    bevel = part.modifiers.new("bevel", "BEVEL")
    bevel.width, bevel.segments = 0.02, 3

# END MODEL

world = bpy.data.worlds.new("w"); scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.01, 0.012, 0.02, 1)

target = bpy.data.objects.new("target", None); scene.collection.objects.link(target)
def aim(o):
    c = o.constraints.new("TRACK_TO"); c.target = target
def light(loc, energy, size, color):
    d = bpy.data.lights.new("l", "AREA"); d.energy = energy; d.size = size; d.color = color
    o = bpy.data.objects.new("l", d); o.location = loc; scene.collection.objects.link(o); aim(o)
# Metal shows only what it reflects: big lights, one of them behind the subject.
light((3.5, -2.5, 4), 500, 4, (1, 0.86, 0.7))
light((-3.5, 4.5, 3), 700, 5, (0.45, 0.62, 1))
light((0, 6, 5), 350, 6, (1, 0.9, 0.8))
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam)
cam.location = (0, -5.6, 3.6); cam.data.lens = 50; aim(cam); scene.camera = cam

r = scene.render
r.engine = "BLENDER_EEVEE"
r.resolution_x, r.resolution_y = 1920, 1080
r.fps = 30
scene.frame_start, scene.frame_end = 1, 48
if out.endswith(".png"):
    r.image_settings.file_format = "PNG"
    scene.frame_set(24)
    r.filepath = out
    bpy.ops.render.render(write_still=True)
else:
    r.image_settings.media_type = "VIDEO"
    r.image_settings.file_format = "FFMPEG"
    r.ffmpeg.format = "MPEG4"
    r.ffmpeg.codec = "H264"
    r.ffmpeg.constant_rate_factor = "HIGH"
    r.ffmpeg.gopsize = 15
    r.filepath = out
    bpy.ops.render.render(animation=True)
