import { materials } from "./r2-r6-scene.mjs";

// Transfer dimensions, not code from input fields. Coordinates are stored in
// mm, joint angles in radians. A script creates an independent Blender scene.
export function blender(name, scene, description, frames = [], sample = 0, keys = []) {
  const rig = scene.groups.map(({ name: part, parent, x, y, z, angle, pieces }) => [
    part,
    parent,
    x,
    y,
    z,
    angle,
    pieces,
  ]);
  // Keep tiny trigonometric differences across JS engines out of the file.
  const solids = JSON.stringify(rig, (_, v) => (typeof v === "number" ? +v.toFixed(9) : v));
  const modifiers = scene.groups
    .flatMap(({ hidden, scale }, i) => {
      const lines = [];
      if (scale && scale !== 1) lines.push(`pivots[${i}].scale = (${scale},) * 3`);
      if (hidden)
        lines.push(`for mesh in pivots[${i}].children:
    if mesh.type == "MESH":
        mesh.hide_viewport = mesh.hide_render = True`);
      return lines;
    })
    .map((line) => "\n" + line)
    .join("");
  // Preserve the slide's independent Z rotation when an operator edits
  // joint angles. Its base counter-rotation comes from the sampled arm.
  const roll = frames.length ? scene.groups.slice(1, 4).reduce((v, g) => v + g.angle, 0) : 0;
  const spin = Math.abs(roll) > 1e-9 ? ` + ${+roll.toFixed(9)}` : "";
  const markers = keys.length
    ? `
for t in ${JSON.stringify(keys.map(Number))}:
    scene.timeline_markers.new("K %d ms" % t, frame=1+t//5)
for pivot in pivots[1:4]:
    for curve in pivot.animation_data.action.fcurves:
        for point in curve.keyframe_points:
            point.interpolation = "LINEAR"`
    : "";
  const animation = frames.length
    ? `
# 5 ms per sample. Each link turns about its parent joint. The slide
# counter-rotates so the tool keeps its orientation in the BASE frame.
scene.render.fps = 200
scene.frame_start, scene.frame_end = 1, ${frames.length}
samples = ${JSON.stringify(frames)}
for frame, (q1, q2, z) in enumerate(samples, 1):
    for joint, value in [(1, q1), (2, q2), (3, -q1-q2${spin})]:
        pivots[joint].rotation_euler.z = value
        pivots[joint].keyframe_insert("rotation_euler", index=2, frame=frame)
    pivots[3].location.z = z / 100
    pivots[3].keyframe_insert("location", index=2, frame=frame)${markers}
scene.frame_set(${sample + 1})
`
    : "";
  return {
    name: name + ".py",
    help: `${description}。在 Blender 的「脚本」工作区打开 .py 或新建文本粘贴，核对后按 Alt+P。会新建独立场景，切到材质预览${frames.length ? "，按空格回放" : ""}。`,
    text: `# ${description} · 教学模型，尺寸单位 mm
import bpy
from math import sin, cos, pi
from mathutils import Vector

scene = bpy.data.scenes.new("${name}")
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 0.1
scene.unit_settings.length_unit = "MILLIMETERS"
scene["sample"] = "${description}"

def link(name, data=None):
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return obj

materials = []
for index, color in enumerate(${JSON.stringify(materials)}):
    mat = bpy.data.materials.new("Finish " + str(index))
    mat.diffuse_color = [pow(c / 255, 2.2) for c in color] + [1]
    mat.metallic = 0.66 if index in (1, 4) else 0.08
    mat.roughness = 0.32 if index < 5 else 0.7
    materials.append(mat)

def solid(part, c, x, y, z, w, d, h, r, front):
    ring = []
    for i in range(4):
        for j in range(13):
            a = (i + j / 12) * pi / 2
            u = (1 if i in (0, 3) else -1) * (w/2-r) + r*cos(a)
            v = (1 if i < 2 else -1) * (d/2-r) + r*sin(a)
            point = round(u/100, 8), round(v/100, 8)
            if point not in ring:
                ring.append(point)
    n = len(ring)
    vertices = [(u, v, k*h/200) for k in (-1, 1) for u, v in ring]
    faces = [list(reversed(range(n))), list(range(n, 2*n))]
    for i in range(n):
        j = (i+1) % n
        faces.append((i, j, j+n, i+n))
    mesh = bpy.data.meshes.new(part.name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    mesh.materials.append(materials[c])
    obj = link(part.name + ".mesh", mesh)
    obj.parent = part
    obj.location = (x/100, y/100, z/100)
    obj.rotation_euler.x = front*pi/2
    edge = obj.modifiers.new("Edge", "BEVEL")
    edge.width = min(1.45, r*0.48, h*0.32) / 100
    edge.segments = 3

pivots = []
# Component, parent index, local translation, Z rotation and solids.
rig = ${solids}
for name, parent, x, y, z, angle, pieces in rig:
    pivot = link(name)
    pivot.empty_display_size = 0.04
    if parent >= 0:
        pivot.parent = pivots[parent]
    pivot.location = (x/100, y/100, z/100)
    pivot.rotation_euler.z = angle
    pivots.append(pivot)
    for piece in pieces:
        solid(pivot, *piece)${modifiers}
${animation}
center = Vector(${JSON.stringify(scene.target)}) / 100
span = ${scene.span / 100}
solid(link("Ground"), 2, 0, 0, ${scene.floor - 1}, 1800*span, 1800*span, 2, 1, 0)
camera = link("View", bpy.data.cameras.new("View"))
camera.data.lens = ${frames.length ? 60 : 65}
camera.location = center + span * Vector((1.0, -2.2, 0.88))
camera.rotation_euler = (center - camera.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = camera
scene.render.resolution_x, scene.render.resolution_y = 1440, 1080
scene.world = bpy.data.worlds.new("Studio")
scene.world.color = (0.32, 0.34, 0.36)
for x, y, z, power in [(-1, -1.4, 2, 140), (1, 0.6, 1.2, 50)]:
    lamp = link("Studio", bpy.data.lights.new("Softbox", "AREA"))
    lamp.location = center + span * Vector((x, y, z))
    lamp.rotation_euler = (center - lamp.location).to_track_quat("-Z", "Y").to_euler()
    lamp.data.size = span
    lamp.data.energy = power * span**2
if bpy.context.window:
    bpy.context.window.scene = scene
`,
  };
}
