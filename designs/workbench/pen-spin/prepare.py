"""Prepare the pinned scene, parameters and the optional visual meshes for build.mjs."""
import argparse
import ast
import hashlib
import io
import json
import re
import subprocess
import tarfile
from pathlib import Path

import mujoco
import numpy as np
from pxr import Usd, UsdGeom

ROOT = Path(__file__).resolve().parents[3]
CACHE = ROOT / ".plans/pen-spin"
BASE = CACHE / "upstream"
OUT = CACHE / "baked"
POLICY = "bbf62bc062c414a93d293769867ca0a9adfae2ae"
UNITREE = "c94e1e8496f743f469d14475475166b14923747c"
RAW = "https://raw.githubusercontent.com/"
WENG = f"Trinkle23897/beating-neural-nets/{POLICY}/unitree/"
NUMPY = RAW + "numpy/numpy/v2.2.6/"
DEX = RAW + f"unitreerobotics/unitree_dex5s_pen_spin/{UNITREE}/src/unitree_dex5s_pen_spin/assets/resources/dex5s_right/"

# Only build from reviewed, immutable inputs. Never run code from a dropped file.
SOURCES = {
    "upstream/scene.npz": ("04d32013c179d2f3272e0d4bb07e473465a25f9193ab30be94ae449903fd22cc", "https://media.githubusercontent.com/media/" + WENG + "scene.npz"),
    "upstream/365b.py": ("03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b", RAW + WENG + "365b.py"),
    "upstream/365b-thick.py": ("856e02999b8ace66e52a9cb970f21fcc03d5f7cbc7e811b0c8d4696e3ff6c19e", RAW + WENG + "365b-thick.py"),
    "upstream/eval.py": ("9130a1f182bdc7e12cc4635c536236ebbe925ad14209e1d6a874ff2af6d86205", RAW + WENG + "eval.py"),
    "upstream/licenses/robot.txt": ("84aac59fd3246e3ddc49d1387644e8fcf43b0def4f0b9fe687f372e90446df2d", RAW + WENG + "licenses/robot.txt"),
    "upstream/licenses/pen-spin.txt": ("f0513307900b78486da91af885621db01d42955da5687bd0343f21dd85f78112", RAW + WENG + "licenses/pen-spin.txt"),
    "upstream/licenses/mujoco.txt": ("cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30", RAW + "google-deepmind/mujoco/3.15.0/LICENSE"),
    "upstream/dex5s_right_hand.usd": ("c1f1ad036fc641be49c5e4161d3d2f82ed47853f2d1d2cdcab68e98804571a92", DEX + "dex5s_right_hand.usd"),
    "upstream/np-zig.h": ("9f8b114014b8475777e88c6af80e126654fe0753693d6eabba365d3c4051236c", NUMPY + "numpy/random/src/distributions/ziggurat_constants.h"),
    "upstream/np-license": ("01fb016849aa427edb1bbbbd55f91c26ca6cadb32a5b20e7f000655dd05b0760", NUMPY + "LICENSE.txt"),
    "upstream/np-pcg64.h": ("2ce9cc9366a9993cfd786a1ee63eaad35d8761c0ff9744ee5508192156f33d4a", NUMPY + "numpy/random/src/pcg64/pcg64.h"),
    "env/mujoco.tgz": ("e0a772ace69f51f4218ee1e09a7593c2f1daa1451ea13fd53a82b4ea62a27026", "https://registry.npmjs.org/@mujoco/mujoco/-/mujoco-3.15.0.tgz"),
    "env/three.tgz": ("492c32ad1815b8ff261d398e0641e97df1f85fbc78cbc0a2d77bcf45de6e5cb0", "https://registry.npmjs.org/three/-/three-0.181.2.tgz"),
    "env/meshoptimizer.tgz": ("dc81f04fda9e01efe4d46636b813b28a5376a72ab0628717f73c0a05eb465d5b", "https://registry.npmjs.org/meshoptimizer/-/meshoptimizer-0.25.0.tgz"),
}


def prepare_inputs(fetch):
    for name, (sha, url) in SOURCES.items():
        path = CACHE / name
        if fetch and not path.is_file():
            path.parent.mkdir(parents=True, exist_ok=True)
            data = subprocess.check_output(["curl", "-fsSL", "--retry", "2", "--max-time", "120", url])
            assert hashlib.sha256(data).hexdigest() == sha, name
            path.write_bytes(data)
        if not path.exists():
            raise FileNotFoundError(f"Missing {name}. Run prepare.py --fetch first.")
        if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
            raise ValueError(f"Unexpected digest for {name}")
    for package, members in {
        "mujoco": ["mujoco.js", "mujoco.wasm", "package.json"],
        "three": ["build/three.module.js", "build/three.core.js", "package.json", "LICENSE"],
        "meshoptimizer": ["meshopt_simplifier.js", "package.json", "LICENSE.md"],
    }.items():
        with tarfile.open(CACHE / f"env/{package}.tgz") as archive:
            for name in members:
                dest = CACHE / f"env/{package}" / name
                dest.parent.mkdir(exist_ok=True, parents=True)
                dest.write_bytes(archive.extractfile("package/" + name).read())


def table(file):
    # Preserve each source character value. The JS decoder performs the policy's
    # per-joint angle transformation and computes its initial phase at run time.
    root = ast.parse((BASE / file).read_text())
    (encoded,) = [n.value for n in ast.walk(root)
                  if isinstance(n, ast.Constant) and isinstance(n.value, str)]
    assert len(encoded) == 22 * 8
    return list(map(ord, encoded))


def zig():
    source = (BASE / "np-zig.h").read_text()
    result = {}
    for name in ("ki", "fi", "wi"):
        values = re.search(name + r"_double\[\]\s*=\s*\{([^}]+)\}", source)[1]
        parse = int if name == "ki" else float
        result[name] = [(parse(x.strip().replace("ULL", ""), 0) if name == "ki" else parse(x))
                        for x in values.split(",") if x.strip()]
        assert len(result[name]) == 256
    return result


def body_layout(m):
    assert m.nbody == 25 and m.nq == 29 and m.nu == 44 and m.ngeom == 49
    assert np.max(np.abs(m.jnt_pos[:22])) < 1e-7
    assert (m.jnt_bodyid[:22] == np.arange(2, 24)).all()
    links = []
    for body in range(1, 24):
        links.append(dict(name=m.body(body).name.split("_Links_")[1],
                          parent=int(m.body_parentid[body]), pos=m.body_pos[body].tolist(),
                          rotation=m.body_quat[body].tolist(),
                          axis=m.jnt_axis[body-2].tolist() if body > 1 else None))
    return links


def geometry(m, links):
    stage = Usd.Stage.Open(str(BASE / "dex5s_right_hand.usd"))
    assert UsdGeom.GetStageMetersPerUnit(stage) == 1
    cache = UsdGeom.XformCache()
    unique = {}
    parts = []
    data = io.BytesIO()
    link_ids = {link['name']: i + 1 for i, link in enumerate(links)}

    def pack(body, points, faces, normals, dark, low):
        # Quantize only the optics. The solver reads the unmodified float64 MJB.
        p = np.rint(points * 250000)
        assert np.abs(p).max() <= 32767 and int(faces.max()) < len(p) < 65536
        blob = (p.astype("<i2").tobytes() + faces.astype("<u2").tobytes() +
                np.rint(normals * 127).clip(-127, 127).astype("i1").tobytes())
        if blob not in unique:
            unique[blob] = data.tell()
            data.write(blob)
            data.write(b"\0" * (-data.tell() % 4))
        parts.append([body, unique[blob], len(points), int(faces.size), int(dark), int(low)])

    for prim in stage.Traverse(Usd.TraverseInstanceProxies()):
        mesh = UsdGeom.Mesh(prim)
        path = str(prim.GetPath())
        if not mesh or "/Visuals/" not in path:
            continue
        body = link_ids[path.split("/")[3]]
        link = stage.GetPrimAtPath(path.split("/Visuals/")[0])
        relative = np.array(cache.ComputeRelativeTransform(prim, link)[0])
        points = np.array(mesh.GetPointsAttr().Get()) @ relative[:3, :3] + relative[3, :3]
        normals = np.array(mesh.GetNormalsAttr().Get()) @ np.linalg.inv(relative[:3, :3]).T
        normals /= np.maximum(np.linalg.norm(normals, axis=1)[:, None], 1e-9)
        faces = np.array(mesh.GetFaceVertexIndicesAttr().Get())
        assert np.all(np.array(mesh.GetFaceVertexCountsAttr().Get()) == 3)
        assert mesh.GetNormalsInterpolation() == "vertex"
        pack(body, points, faces, normals, "silicone" in path, False)
    assert set(p[0] for p in parts) == set(range(1, 24))
    # The low-detail display mode draws the exact hulls used for contact.
    for g in range(1, 48):
        idx = int(m.geom_dataid[g])
        a, b = int(m.mesh_vertadr[idx]), int(m.mesh_faceadr[idx])
        verts = m.mesh_vert[a:a + m.mesh_vertnum[idx]]
        faces = m.mesh_face[b:b + m.mesh_facenum[idx]]
        rot = np.empty(9)
        mujoco.mju_quat2Mat(rot, m.geom_quat[g])
        points = verts @ rot.reshape(3, 3).T + m.geom_pos[g]
        normals = np.zeros_like(points)
        a, b, c = points[faces].transpose(1, 0, 2)
        cross = np.cross(b-a, c-a)
        for corner in faces.T:
            np.add.at(normals, corner, cross)
        normals /= np.maximum(np.linalg.norm(normals, axis=1)[:, None], 1e-9)
        pack(int(m.geom_bodyid[g]), points, faces, normals, "silicone" in m.geom(g).name, True)
    (OUT / "hand.bin").write_bytes(data.getvalue())
    print(f"Hand: {len(links)} links, {len(parts)} visual/collision meshes, {data.tell()} bytes")
    return parts


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--fetch", action="store_true")
    args = parser.parse_args()
    prepare_inputs(args.fetch)
    OUT.mkdir(parents=True, exist_ok=True)
    assert mujoco.__version__ == "3.15.0" and np.__version__ == "2.2.6"
    with np.load(BASE / "scene.npz", allow_pickle=False) as scene:
        binary = scene["mjb"]
        thick = scene["mjb_thick"]
        # A sparse XOR difference avoids storing the identical hand twice.
        delta = binary ^ thick
        assert np.array_equal(binary ^ delta, thick)
        (OUT / "scene.bin").write_bytes(binary.tobytes())
        (OUT / "delta.bin").write_bytes(delta.tobytes())
        friction = {k: scene[k].tolist() for k in ("static", "dynamic", "speed")}
        model = mujoco.MjModel.from_binary_path("hand.mjb", {"hand.mjb": binary.tobytes()})
        params = dict(friction=friction, zig=zig(),
                      programs=[table("365b.py"), table("365b-thick.py")],
                      hashes=[hashlib.sha256(src.tobytes()).hexdigest() for src in (binary, thick)])
        links = body_layout(model)
        optics = dict(parts=geometry(model, links), links=links)
        for name, obj in (("parameters", params), ("parts", optics)):
            (OUT / (name + ".json")).write_text(json.dumps(obj, separators=(",", ":")))


if __name__ == "__main__":
    main()
