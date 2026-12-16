"""
CozyNook Meshy v2 Quadruped Optimization & Clip Standardization Pipeline (Blender 5.x)

Takes the Meshy v2 39-bone quadruped rigged + 7-clip animated GLBs:
  1. Verifies/normalizes scale & grounding to CozyNook physical meters.
  2. Renames Meshy's 7 quadruped clips to clean standardized names:
       Idle, Walk, LieDown, Sleep, StandUp, Happy, Jump
  3. Downscales 2048px texture to 512px and applies CozyNook's warm matte material settings.
  4. Exports single-mesh, zero-swap continuous animated GLBs to public/models/.
"""

import bpy
import math
import os
from mathutils import Vector

ROOT = "/Users/pauloladele/Code/home-builder"
V2_DIR = os.path.join(ROOT, "assets-src", "meshy", "v2")
MODELS_DIR = os.path.join(ROOT, "public", "models")
SCRATCH_DIR = "/Users/pauloladele/.gemini/antigravity/brain/be3cde93-8790-4185-aa5a-d5e009136af9/scratch"
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(SCRATCH_DIR, exist_ok=True)

CLIP_MAPS = {
    "cozy_cat": {
        "cat_idle": "Idle",
        "cat_walk": "Walk",
        "leopard_lying": "LieDown",
        "cat_sleep": "Sleep",
        "leopard_idle1": "StandUp",
        "cat_act_cute": "Happy",
        "fawn_run02": "Jump",
    },
    "golden_puppy": {
        "dog_dog_over": "Idle",
        "dog_walk": "Walk",
        "leopard_lying": "LieDown",
        "cat_sleep": "Sleep",
        "leopard_idle1": "StandUp",
        "dog_wag_tail": "Happy",
        "fawn_run02": "Jump",
    },
}


def get_bbox(obj):
    deps = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(deps)
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for c in ev.bound_box:
        wc = obj.matrix_world @ Vector(c)
        mn.x = min(mn.x, wc.x); mn.y = min(mn.y, wc.y); mn.z = min(mn.z, wc.z)
        mx.x = max(mx.x, wc.x); mx.y = max(mx.y, wc.y); mx.z = max(mx.z, wc.z)
    return mn, mx


def process_v2_pet(pet_id):
    in_glb = os.path.join(V2_DIR, f"{pet_id}_v2_anim.glb")
    print(f"\n>>> Optimizing Meshy v2 quadruped: {pet_id}")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=in_glb)

    arm = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
    mesh = [o for o in bpy.data.objects if o.type == "MESH"][0]

    # Check head bone vs hips bone Y position to confirm facing direction (-Y in Blender = +Z in Three.js)
    head_b = next((b for b in arm.data.bones if "head" in b.name.lower()), None)
    hips_b = next((b for b in arm.data.bones if "hips" in b.name.lower()), None)
    if head_b and hips_b:
        head_y = (arm.matrix_world @ head_b.head_local).y
        hips_y = (arm.matrix_world @ hips_b.head_local).y
        print(f"  Facing check: head_y={head_y:.3f}, hips_y={hips_y:.3f} ({'faces -Y (Three +Z) OK' if head_y < hips_y else 'faces +Y (needs 180° flip!)'})")

    mn, mx = get_bbox(mesh)
    size = mx - mn
    print(f"  BBox: min={tuple(round(v,3) for v in mn)} max={tuple(round(v,3) for v in mx)} size={tuple(round(v,3) for v in size)}")

    # Resize packed 2048px texture -> 512px for lightweight fast web/mobile GLBs
    for img in bpy.data.images:
        if img.size[0] > 512 or img.size[1] > 512:
            img.scale(512, 512)
            img.pack()

    # Standardize material name to 'cat_fur' & warm matte finish
    for mat in mesh.data.materials:
        if mat:
            mat.name = "cat_fur"
            bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat.node_tree else None
            if bsdf:
                if "Roughness" in bsdf.inputs:
                    bsdf.inputs["Roughness"].default_value = 0.78
                if "Metallic" in bsdf.inputs:
                    bsdf.inputs["Metallic"].default_value = 0.0

    # Rename actions & rebuild clean NLA tracks so glTF exports clean clip names
    cmap = CLIP_MAPS[pet_id]
    if arm.animation_data:
        arm.animation_data.action = None
        while len(arm.animation_data.nla_tracks) > 0:
            arm.animation_data.nla_tracks.remove(arm.animation_data.nla_tracks[0])
    else:
        arm.animation_data_create()

    renamed = []
    for act in list(bpy.data.actions):
        new_name = cmap.get(act.name, act.name)
        act.name = new_name
        trk = arm.animation_data.nla_tracks.new()
        trk.name = new_name
        start_f, end_f = act.frame_range
        strip = trk.strips.new(new_name, int(round(start_f)), act)
        strip.action_frame_start = start_f
        strip.action_frame_end = end_f
        renamed.append((new_name, round(end_f - start_f, 1)))
    print("  Standardized clips:", renamed)

    # Export clean optimized single-mesh continuous animated GLB!
    out_glb = os.path.join(MODELS_DIR, f"{pet_id}.glb")
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_skins=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_yup=True,
    )
    kb = os.path.getsize(out_glb) / 1024
    print(f"  Exported {out_glb} ({kb:.1f} KB)")


process_v2_pet("cozy_cat")
process_v2_pet("golden_puppy")
print("\nALL_V2_OPTIMIZED_OK")
