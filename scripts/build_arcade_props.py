"""Build MotionParty's power-ups and bumper car from primitives with Blender."""
from pathlib import Path
import math
import bpy

OUTPUT = Path(__file__).resolve().parents[1] / "public" / "models"
INK = (0.018, 0.020, 0.025)
CREAM = (1.0, 0.95, 0.80)
YELLOW = (1.0, 0.72, 0.0)
ORANGE = (1.0, 0.12, 0.0)
CYAN = (0.0, 0.64, 1.0)

def finish(name, color):
    obj = bpy.context.object
    obj.name = name
    material = bpy.data.materials.get(str(color)) or bpy.data.materials.new(str(color))
    material.diffuse_color = (*color, 1)
    obj.data.materials.append(material)
    return obj

def slab(name, location, size, color, bevel=0.06):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = finish(name, color)
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    edge = obj.modifiers.new("Rounded molding", "BEVEL")
    edge.width = bevel
    edge.segments = 3
    bpy.ops.object.modifier_apply(modifier=edge.name)
    return obj

def disk(name, z, radius, height, color, sides=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=height, location=(0, 0, z))
    return finish(name, color)

def export(name):
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT / (name + ".glb")), export_format="GLB", export_yup=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
slab("Rubber skirt", (0, 0, 0.26), (1.66, 2.4, 0.45), INK, 0.21)
slab("Wraparound body", (0, 0, 0.48), (1.52, 2.21, 0.45), ORANGE, 0.20)
slab("Seat", (0, -0.22, 0.7), (0.84, 0.82, 0.18), CREAM)
slab("Seat back", (0, -0.65, 0.85), (0.93, 0.22, 0.52), INK)
for x in (-0.52, 0.52):
    slab("Running light", (x, 1.04, 0.53), (0.26, 0.11, 0.12), YELLOW)
export("arena_buggy")

disk("Prize capsule", 0, 0.72, 1.05, CYAN, 8)
for z in (-0.52, 0.52):
    disk("End cap", z, 0.75, 0.14, INK, 8)
disk("Prize band", 0, 0.75, 0.22, YELLOW, 8)
export("prize_capsule")

disk("Impact puck", 0.16, 0.65, 0.26, INK)
disk("Bright band", 0.32, 0.60, 0.13, ORANGE)
disk("Target dot", 0.41, 0.28, 0.06, CREAM)
export("impact_puck")

slab("Pad", (0, 0, 0.04), (3.8, 4.8, 0.08), INK)
for y in (-1.45, 0, 1.45):
    for side in (-1, 1):
        stripe = slab("Directional stripe", (0.59 * side, y, 0.105), (1.57, 0.32, 0.045), YELLOW)
        stripe.rotation_euler.z = side * math.radians(-29)
export("speed_strip")
