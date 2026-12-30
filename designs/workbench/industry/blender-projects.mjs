// Optional companion files. Run in an isolated Python environment with bpy.
// The HTML build only needs the in-browser script generators.
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import gripper from "./r2.mjs";
import motion from "./r6.mjs";

const out = new URL("../../../artifacts/workbench-industry/blender/", import.meta.url);
await mkdir(out, { recursive: true });
const hash = (value) => createHash("sha256").update(value).digest("hex");
const results = [];
for (const [config, label] of [
  ["A", "夹爪 G1 · 最不利余量 0.2 mm"],
  ["B", "夹爪 G2 · 最不利余量 0.6 mm"],
  ["C", "机械臂 C · T0 路径 1,000 ms"],
  ["D", "机械臂 D · T1 路径 1,080 ms"],
]) {
  const id = "AB".includes(config) ? 2 : 6;
  const item = id === 2 ? gripper : motion;
  const state = item.init(0);
  item.act(state, "config", config);
  if (id === 2) item.act(state, "mode", "worst");
  const script = item.export(state);
  assert(script.text && /^[A-Za-z0-9-]+\.py$/.test(script.name));
  const name = script.name.replace(/\.py$/, ".blend");
  await writeFile(new URL(script.name, out), script.text);
  // Execute only the four built-in presets, never input from a browser or a project.
  execFileSync(
    process.env.PYTHON || "python3",
    [
      "-c",
      `
import bpy, json, math, sys
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
empty = bpy.context.scene
${script.text}
assert bpy.context.scene == scene and not empty.objects
bpy.data.scenes.remove(empty)
assert len(bpy.data.scenes)==1 and not bpy.data.texts and not bpy.data.libraries
assert all(not mesh.validate(verbose=False) for mesh in bpy.data.meshes)
scene.render.engine='CYCLES'
scene.cycles.samples=32
scene.cycles.use_denoising=True
scene.render.filepath='//render/'
# Blender initializes the Shading workspace file browser with the host home.
for screen in bpy.data.screens:
    for area in screen.areas:
        for tab in area.spaces:
            if tab.type=="FILE_BROWSER" and tab.params:
                # Clear unused bytes of Blender's fixed-size path field as well.
                tab.params.directory=b"."*1023
                tab.params.directory=b"//"
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.region_3d.view_perspective='CAMERA'
        space.region_3d.view_camera_zoom=0
        space.overlay.show_overlays=False
        space.shading.color_type='MATERIAL'
        space.shading.show_cavity=True
        space.shading.show_shadows=True
scene_name=scene.name
expected_frame=scene.frame_current
path=Path("${name}")
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(path.resolve()),relative_remap=False,check_existing=False,copy=True,compress=False)
bpy.ops.wm.open_mainfile(filepath=str(path.resolve()),load_ui=True,use_scripts=False)
scene=bpy.context.scene
assert len(bpy.data.scenes)==1 and scene.name==scene_name and scene.camera and scene.world
assert not bpy.data.texts and not bpy.data.libraries
assert scene.frame_current==expected_frame
assert abs(scene.unit_settings.scale_length-.1)<1e-6
result=dict(blender=bpy.app.version_string,objects=len(scene.objects),frame=expected_frame)
dg=bpy.context.evaluated_depsgraph_get()
parts=[scene.objects[group[0]] for group in rig]
if 'samples' in globals():
    assert scene.render.fps==200 and scene.frame_end==len(samples)
    error=0
    for f,(q1,q2,z) in enumerate(samples,1):
        scene.frame_set(f)
        xyz=[v*100 for v in parts[3].evaluated_get(dg).matrix_world.translation]
        target=[128*math.cos(q1)+118*math.cos(q1+q2),128*math.sin(q1)+118*math.sin(q1+q2),z]
        error=max(error,math.dist(xyz,target))
    assert error<.0003
    result.update(frames=len(samples),maxErrorMm=error)
    scene.frame_set(expected_frame)
else:
    def bounds(part):
        xs=[]
        for obj in part.children:
            m=obj.evaluated_get(dg).matrix_world
            verts=[m @ v.co for v in obj.data.vertices]
            if min(p.z for p in verts)<=0<=max(p.z for p in verts):
                xs.extend(p.x*100 for p in verts)
        return min(xs),max(xs)
    _,left,right,piece=parts
    lo,hi=bounds(piece)
    gap=min(lo-bounds(left)[1],bounds(right)[0]-hi)
    assert abs(hi-lo-44.2)<.0001 and abs(gap-${config === "A" ? 0.2 : 0.6})<.0001
    result.update(clearanceMm=gap)
path.with_suffix('.json').write_text(json.dumps(result))
if '--render' in sys.argv:
    scene.render.threads_mode='FIXED'
    scene.render.threads=8
    scene.render.filepath=str(path.with_suffix('.png').resolve())
    bpy.ops.render.render(write_still=True,scene=scene.name)
`,
      ...(process.argv.includes("--render") ? ["--render"] : []),
    ],
    {
      cwd: fileURLToPath(out),
      env: { ...process.env, PWD: fileURLToPath(out) },
      maxBuffer: 4 * 1024 * 1024,
    },
  );
  const data = await readFile(new URL(name, out));
  assert.equal(data.subarray(0, 7).toString(), "BLENDER");
  assert(data.length < 8 * 1024 * 1024);
  assert(
    !/\/home\/|\/data2-HDD|Bearer\s|\\Users\\/.test(data.toString("latin1")),
    "Local path in Blender project",
  );
  const checks = JSON.parse(await readFile(new URL(name.replace(".blend", ".json"), out), "utf8"));
  results.push({
    name,
    id,
    config,
    label,
    bytes: data.length,
    sha256: hash(data),
    scriptHash: hash(script.text),
    checks,
  });
  console.log(name, data.length, checks);
}
await writeFile(new URL("manifest.json", out), JSON.stringify(results, null, 2) + "\n");
