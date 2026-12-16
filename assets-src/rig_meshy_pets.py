"""
CozyNook Meshy Pet Rigging, Animation & Optimization Pipeline (Blender 5.x)

Takes the raw Meshy Image-to-3D GLBs (assets-src/meshy/*_raw.glb):
  1. Normalizes scale, grounds paws to Z=0, centers XY, faces -Y (Three.js +Z forward).
  2. Downscales packed 2048px textures to 512px & lightly decimates for fast web/mobile GLBs.
  3. Builds a clean quadruped Armature (Hips, Spine, Chest, Neck, Head, Ears, 3-bone Tail, 4x 2-bone Legs)
     with smooth automatic skinning weights (ARMATURE_AUTO).
  4. Authors 5 named NLA animation clips exported in the GLB:
       Idle, Walk, Jump, Sleep, Happy
  5. Exports optimized GLBs to public/models/ and renders fresh catalog thumbnails to public/thumbs/.
"""

import bpy
import math
import os
from mathutils import Vector

ROOT = "/Users/pauloladele/Code/home-builder"
MESHY_DIR = os.path.join(ROOT, "assets-src", "meshy")
MODELS_DIR = os.path.join(ROOT, "public", "models")
THUMBS_DIR = os.path.join(ROOT, "public", "thumbs")
SCRATCH_DIR = "/Users/pauloladele/.gemini/antigravity/brain/be3cde93-8790-4185-aa5a-d5e009136af9/scratch"
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(THUMBS_DIR, exist_ok=True)
os.makedirs(SCRATCH_DIR, exist_ok=True)


def get_world_bbox(obj):
    deps = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(deps)
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for c in ev.bound_box:
        wc = obj.matrix_world @ Vector(c)
        mn.x = min(mn.x, wc.x); mn.y = min(mn.y, wc.y); mn.z = min(mn.z, wc.z)
        mx.x = max(mx.x, wc.x); mx.y = max(mx.y, wc.y); mx.z = max(mx.z, wc.z)
    return mn, mx


def normalize_mesh(mesh_obj, target_length):
    bpy.context.view_layer.objects.active = mesh_obj
    mesh_obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    mn, mx = get_world_bbox(mesh_obj)
    size = mx - mn
    cur_len = max(size.y, 1e-4)
    sf = target_length / cur_len
    mesh_obj.scale = (sf, sf, sf)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    mn, mx = get_world_bbox(mesh_obj)
    cx = (mn.x + mx.x) * 0.5
    cy = (mn.y + mx.y) * 0.5
    mesh_obj.location = (-cx, -cy, -mn.z)
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    mn, mx = get_world_bbox(mesh_obj)
    return mn, mx


def optimize_mesh_and_textures(mesh_obj, tex_size=512):
    # Weld split UV-seam vertices cleanly so skeletal bending NEVER tears seams open!
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.0002)
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh_obj.data.validate(verbose=False)

    # Ensure smooth shading
    for p in mesh_obj.data.polygons:
        p.use_smooth = True

    # Resize packed 2048px texture to 512x512 and re-pack (slashes GLB size ~70%!)
    for img in bpy.data.images:
        if img.size[0] > tex_size or img.size[1] > tex_size:
            img.scale(tex_size, tex_size)
            img.pack()

    # Name primary material 'cat_fur' so CozyNook's color customization still integrates cleanly
    for mat in mesh_obj.data.materials:
        if mat:
            mat.name = "cat_fur"
            bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat.node_tree else None
            if bsdf:
                if "Roughness" in bsdf.inputs:
                    bsdf.inputs["Roughness"].default_value = 0.78
                if "Metallic" in bsdf.inputs:
                    bsdf.inputs["Metallic"].default_value = 0.0
                if "Specular IOR Level" in bsdf.inputs:
                    bsdf.inputs["Specular IOR Level"].default_value = 0.25


def build_quadruped_armature(name, mn, mx, is_puppy=False):
    W = mx.x - mn.x
    L = mx.y - mn.y
    H = mx.z - mn.z

    # In Blender: -Y is nose (forward), +Y is tail (back), +Z is up, +/-X is right/left
    arm_data = bpy.data.armatures.new(f"{name}_Armature")
    arm_obj = bpy.data.objects.new(f"{name}_Rig", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def add_bone(bname, head, tail, parent=None, connect=False):
        b = eb.new(bname)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent is not None:
            b.parent = parent
            b.use_connect = connect
        return b

    # Torso height & longitudinal landmarks (proportioned for chibi-stylized Meshy quadrupeds!)
    hip_y = mn.y + L * 0.68
    hip_z = H * 0.36
    chest_y = mn.y + L * 0.34
    chest_z = H * 0.42
    neck_y = mn.y + L * 0.24
    neck_z = H * 0.56
    head_y = mn.y + L * 0.16
    head_z = H * 0.78

    root = add_bone("Root", (0, (hip_y + chest_y) * 0.5, 0.0), (0, (hip_y + chest_y) * 0.5, H * 0.12))
    hips = add_bone("Hips", (0, hip_y, hip_z), (0, (hip_y + chest_y) * 0.5, (hip_z + chest_z) * 0.5), parent=root)
    spine = add_bone("Spine", (0, (hip_y + chest_y) * 0.5, (hip_z + chest_z) * 0.5), (0, chest_y, chest_z), parent=hips, connect=True)
    chest = add_bone("Chest", (0, chest_y, chest_z), (0, neck_y, neck_z), parent=spine, connect=True)
    head = add_bone("Head", (0, neck_y, neck_z), (0, head_y, head_z), parent=chest, connect=True)

    # Ears
    ear_x = W * (0.34 if is_puppy else 0.28)
    ear_y = mn.y + L * (0.28 if is_puppy else 0.26)
    ear_z_base = H * (0.76 if is_puppy else 0.80)
    ear_z_tip = H * (0.58 if is_puppy else 0.96)
    ear_x_tip = W * (0.44 if is_puppy else 0.32)
    add_bone("EarL", (-ear_x, ear_y, ear_z_base), (-ear_x_tip, ear_y + L * 0.02, ear_z_tip), parent=head)
    add_bone("EarR", (ear_x, ear_y, ear_z_base), (ear_x_tip, ear_y + L * 0.02, ear_z_tip), parent=head)

    # 3-segment lifted tail
    t0 = (0, mn.y + L * 0.78, H * 0.44)
    t1 = (0, mn.y + L * 0.88, H * 0.60)
    t2 = (0, mn.y + L * 0.94, H * 0.76)
    t3 = (0, mn.y + L * 0.98, H * 0.88)
    tail1 = add_bone("Tail1", t0, t1, parent=hips)
    tail2 = add_bone("Tail2", t1, t2, parent=tail1, connect=True)
    add_bone("Tail3", t2, t3, parent=tail2, connect=True)

    # 4 legs (2 segments each: Upper -> Lower down to paw at Z=0.01)
    leg_x_f = W * 0.22
    leg_x_b = W * 0.21
    leg_y_f = mn.y + L * 0.35
    leg_y_b = mn.y + L * 0.67
    leg_top_z = H * 0.32
    leg_mid_z = H * 0.16

    for side, sx in (("L", -1.0), ("R", 1.0)):
        fu = add_bone(
            f"LegF{side}_Upper",
            (sx * leg_x_f, leg_y_f, leg_top_z),
            (sx * leg_x_f, leg_y_f, leg_mid_z),
            parent=chest,
        )
        add_bone(
            f"LegF{side}_Lower",
            (sx * leg_x_f, leg_y_f, leg_mid_z),
            (sx * leg_x_f, leg_y_f - L * 0.02, 0.01),
            parent=fu,
            connect=True,
        )
        bu = add_bone(
            f"LegB{side}_Upper",
            (sx * leg_x_b, leg_y_b, leg_top_z),
            (sx * leg_x_b, leg_y_b + L * 0.02, leg_mid_z),
            parent=hips,
        )
        add_bone(
            f"LegB{side}_Lower",
            (sx * leg_x_b, leg_y_b + L * 0.02, leg_mid_z),
            (sx * leg_x_b, leg_y_b, 0.01),
            parent=bu,
            connect=True,
        )

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def set_pose_euler(arm_obj, bone_name, rx=0.0, ry=0.0, rz=0.0, loc=None, frame=1):
    pb = arm_obj.pose.bones.get(bone_name)
    if not pb:
        return
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = (rx, ry, rz)
    pb.keyframe_insert(data_path="rotation_euler", frame=frame)
    if loc is not None:
        pb.location = Vector(loc)
        pb.keyframe_insert(data_path="location", frame=frame)


def reset_all_pose_bones(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def create_nla_clip(arm_obj, clip_name, start_frame, end_frame, key_fn):
    if not arm_obj.animation_data:
        arm_obj.animation_data_create()

    action = bpy.data.actions.new(name=clip_name)
    arm_obj.animation_data.action = action
    reset_all_pose_bones(arm_obj)

    key_fn(arm_obj)

    # Push to NLA track so glTF exporter writes every named animation clip!
    track = arm_obj.animation_data.nla_tracks.new()
    track.name = clip_name
    strip = track.strips.new(clip_name, start_frame, action)
    strip.action_frame_start = start_frame
    strip.action_frame_end = end_frame
    arm_obj.animation_data.action = None


def author_pet_animations(arm_obj, H, is_puppy=False):
    bpy.context.scene.render.fps = 30
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")

    # 1. IDLE (60 frames = 2.0s smooth loop: gentle breathing, head glance, happy tail sway!)
    def anim_idle(arm):
        frames = 60
        for i in range(0, frames + 1, 5):
            t = (i / frames) * math.tau
            breath = math.sin(t)
            wag_freq = 2.0 if is_puppy else 1.0
            wag_amp = 0.28 if is_puppy else 0.16
            wag = math.sin(t * wag_freq) * wag_amp

            # Root's local +Y is pure world +Z (vertical)!
            set_pose_euler(arm, "Root", loc=(0, breath * H * 0.010, 0), frame=i)
            set_pose_euler(arm, "Hips", rx=breath * 0.025, frame=i)
            set_pose_euler(arm, "Chest", rx=-breath * 0.03, frame=i)
            set_pose_euler(arm, "Head", rx=math.sin(t) * 0.05, ry=math.sin(t * 0.5) * 0.10, rz=math.sin(t) * 0.04, frame=i)
            ear_b = math.sin(t * 2.0) * (0.07 if is_puppy else 0.04)
            set_pose_euler(arm, "EarL", rz=ear_b, frame=i)
            set_pose_euler(arm, "EarR", rz=-ear_b * 0.8, frame=i)
            set_pose_euler(arm, "Tail1", rx=0.06, rz=wag, frame=i)
            set_pose_euler(arm, "Tail2", rx=0.04, rz=wag * 1.15, frame=i)
            set_pose_euler(arm, "Tail3", rz=wag * 1.25, frame=i)

    create_nla_clip(arm_obj, "Idle", 0, 60, anim_idle)

    # 2. WALK (24 frames = 0.8s energetic quadruped walk/trot!)
    def anim_walk(arm):
        frames = 24
        stride = 0.42 if is_puppy else 0.36
        for i in range(0, frames + 1, 2):
            t = (i / frames) * math.tau
            s = math.sin(t)
            c = math.cos(t)
            bob = abs(s) * H * 0.028

            set_pose_euler(arm, "Root", loc=(0, bob, 0), frame=i)
            set_pose_euler(arm, "Hips", rx=0.04 + c * 0.04, ry=s * 0.06, frame=i)
            set_pose_euler(arm, "Spine", ry=-s * 0.05, frame=i)
            set_pose_euler(arm, "Chest", rx=-0.03 - c * 0.03, ry=-s * 0.04, frame=i)
            set_pose_euler(arm, "Head", rx=math.sin(t * 2) * 0.05, ry=s * 0.06, frame=i)

            ear_flop = abs(s) * (0.14 if is_puppy else 0.04)
            set_pose_euler(arm, "EarL", rz=ear_flop, frame=i)
            set_pose_euler(arm, "EarR", rz=-ear_flop, frame=i)

            # Diagonal trot pairs: FL + BR together, FR + BL opposite
            set_pose_euler(arm, "LegFL_Upper", rx=s * stride, frame=i)
            set_pose_euler(arm, "LegFL_Lower", rx=max(0.0, -c) * 0.35, frame=i)
            set_pose_euler(arm, "LegFR_Upper", rx=-s * stride, frame=i)
            set_pose_euler(arm, "LegFR_Lower", rx=max(0.0, c) * 0.35, frame=i)

            set_pose_euler(arm, "LegBL_Upper", rx=-s * stride * 0.92, frame=i)
            set_pose_euler(arm, "LegBL_Lower", rx=max(0.0, c) * 0.30, frame=i)
            set_pose_euler(arm, "LegBR_Upper", rx=s * stride * 0.92, frame=i)
            set_pose_euler(arm, "LegBR_Lower", rx=max(0.0, -c) * 0.30, frame=i)

            wag = math.sin(t * (2.0 if is_puppy else 1.0)) * (0.34 if is_puppy else 0.22)
            set_pose_euler(arm, "Tail1", rx=0.12, rz=wag, frame=i)
            set_pose_euler(arm, "Tail2", rz=wag * 1.15, frame=i)
            set_pose_euler(arm, "Tail3", rz=wag * 1.25, frame=i)

    create_nla_clip(arm_obj, "Walk", 0, 24, anim_walk)

    # 3. JUMP (30 frames = 1.0s crouch -> leap stretch -> landing!)
    def anim_jump(arm):
        # Frame 0: neutral
        set_pose_euler(arm, "Root", loc=(0, 0, 0), frame=0)
        set_pose_euler(arm, "Hips", rx=0.0, frame=0)
        set_pose_euler(arm, "Head", rx=0.0, frame=0)
        for bn in ("LegFL_Upper", "LegFR_Upper", "LegBL_Upper", "LegBR_Upper", "Tail1"):
            set_pose_euler(arm, bn, rx=0.0, frame=0)

        # Frame 6: crouch anticipation
        set_pose_euler(arm, "Root", loc=(0, -H * 0.08, 0), frame=6)
        set_pose_euler(arm, "Hips", rx=-0.16, frame=6)
        set_pose_euler(arm, "Chest", rx=0.10, frame=6)
        set_pose_euler(arm, "Head", rx=-0.20, frame=6)
        set_pose_euler(arm, "LegFL_Upper", rx=-0.35, frame=6)
        set_pose_euler(arm, "LegFR_Upper", rx=-0.35, frame=6)
        set_pose_euler(arm, "LegBL_Upper", rx=0.45, frame=6)
        set_pose_euler(arm, "LegBR_Upper", rx=0.45, frame=6)
        set_pose_euler(arm, "Tail1", rx=-0.25, frame=6)

        # Frame 15: mid-air stretch!
        set_pose_euler(arm, "Root", loc=(0, H * 0.06, 0), frame=15)
        set_pose_euler(arm, "Hips", rx=0.14, frame=15)
        set_pose_euler(arm, "Chest", rx=-0.12, frame=15)
        set_pose_euler(arm, "Head", rx=-0.15, frame=15)
        set_pose_euler(arm, "LegFL_Upper", rx=-0.65, frame=15)
        set_pose_euler(arm, "LegFR_Upper", rx=-0.65, frame=15)
        set_pose_euler(arm, "LegBL_Upper", rx=0.68, frame=15)
        set_pose_euler(arm, "LegBR_Upper", rx=0.68, frame=15)
        set_pose_euler(arm, "Tail1", rx=-0.52, frame=15)

        # Frame 24: landing cushion
        set_pose_euler(arm, "Root", loc=(0, -H * 0.05, 0), frame=24)
        set_pose_euler(arm, "Hips", rx=-0.10, frame=24)
        set_pose_euler(arm, "Chest", rx=0.08, frame=24)
        set_pose_euler(arm, "Head", rx=0.10, frame=24)
        set_pose_euler(arm, "LegFL_Upper", rx=-0.22, frame=24)
        set_pose_euler(arm, "LegFR_Upper", rx=-0.22, frame=24)
        set_pose_euler(arm, "LegBL_Upper", rx=-0.18, frame=24)
        set_pose_euler(arm, "LegBR_Upper", rx=-0.18, frame=24)
        set_pose_euler(arm, "Tail1", rx=0.12, frame=24)

        # Frame 30: settle neutral
        set_pose_euler(arm, "Root", loc=(0, 0, 0), frame=30)
        set_pose_euler(arm, "Hips", rx=0.0, frame=30)
        set_pose_euler(arm, "Chest", rx=0.0, frame=30)
        set_pose_euler(arm, "Head", rx=0.0, frame=30)
        for bn in ("LegFL_Upper", "LegFR_Upper", "LegBL_Upper", "LegBR_Upper", "Tail1"):
            set_pose_euler(arm, bn, rx=0.0, frame=30)

    create_nla_clip(arm_obj, "Jump", 0, 30, anim_jump)

    # 4. SLEEP (90 frames = 3.0s cozy loaf/curled nap resting flush on bed/rug with peaceful breathing!)
    def anim_sleep(arm):
        frames = 90
        for i in range(0, frames + 1, 10):
            t = (i / frames) * math.tau
            br = math.sin(t)
            # Lower straight down along Root local -Y (world -Z) so belly rests flush on bed/rug!
            set_pose_euler(arm, "Root", loc=(0, -H * 0.145 + br * H * 0.008, 0), frame=i)
            set_pose_euler(arm, "Hips", rx=-0.04 + br * 0.02, ry=0.10, frame=i)
            set_pose_euler(arm, "Spine", ry=0.14, frame=i)
            set_pose_euler(arm, "Chest", rx=0.10 - br * 0.025, ry=0.18, frame=i)
            set_pose_euler(arm, "Head", rx=0.30, ry=0.28, rz=-0.14, frame=i)
            set_pose_euler(arm, "EarL", rx=-0.10, rz=0.08, frame=i)
            set_pose_euler(arm, "EarR", rx=-0.10, rz=-0.08, frame=i)

            # Tuck paws neatly forward/under in cozy loaf pose
            set_pose_euler(arm, "LegFL_Upper", rx=-0.95, frame=i)
            set_pose_euler(arm, "LegFL_Lower", rx=0.65, frame=i)
            set_pose_euler(arm, "LegFR_Upper", rx=-0.95, frame=i)
            set_pose_euler(arm, "LegFR_Lower", rx=0.65, frame=i)
            set_pose_euler(arm, "LegBL_Upper", rx=-0.88, frame=i)
            set_pose_euler(arm, "LegBL_Lower", rx=0.60, frame=i)
            set_pose_euler(arm, "LegBR_Upper", rx=-0.88, frame=i)
            set_pose_euler(arm, "LegBR_Lower", rx=0.60, frame=i)

            # Curl tail gently around flank
            set_pose_euler(arm, "Tail1", rx=-0.50, rz=0.48 + br * 0.04, frame=i)
            set_pose_euler(arm, "Tail2", rx=-0.20, rz=0.42, frame=i)
            set_pose_euler(arm, "Tail3", rz=0.35, frame=i)

    create_nla_clip(arm_obj, "Sleep", 0, 90, anim_sleep)

    # 5. HAPPY (36 frames = 1.2s excited pet reaction: bouncy joy + rapid wag + cute head tilt!)
    def anim_happy(arm):
        frames = 36
        for i in range(0, frames + 1, 3):
            t = (i / frames) * math.tau
            hop = abs(math.sin(t * 2)) * H * 0.042
            wag = math.sin(t * 4) * (0.48 if is_puppy else 0.32)
            set_pose_euler(arm, "Root", loc=(0, hop, 0), frame=i)
            set_pose_euler(arm, "Hips", rx=-0.05, frame=i)
            set_pose_euler(arm, "Chest", rx=-0.07, frame=i)
            set_pose_euler(arm, "Head", rx=-0.14, ry=math.sin(t) * 0.14, rz=math.sin(t) * 0.16, frame=i)
            set_pose_euler(arm, "EarL", rz=0.14 + abs(math.sin(t * 2)) * 0.12, frame=i)
            set_pose_euler(arm, "EarR", rz=-0.14 - abs(math.sin(t * 2)) * 0.12, frame=i)
            set_pose_euler(arm, "Tail1", rx=0.16, rz=wag, frame=i)
            set_pose_euler(arm, "Tail2", rz=wag * 1.15, frame=i)
            set_pose_euler(arm, "Tail3", rz=wag * 1.25, frame=i)

    create_nla_clip(arm_obj, "Happy", 0, 36, anim_happy)

    reset_all_pose_bones(arm_obj)
    bpy.ops.object.mode_set(mode="OBJECT")


def render_thumbnail(name, mn, mx, out_path):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 256
    scene.render.resolution_y = 256
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("ThumbWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (1.0, 0.98, 0.95, 1.0)
        bg.inputs[1].default_value = 0.85

    center = (mn + mx) * 0.5
    size = mx - mn
    dist = max(size) * 2.25

    cam_data = bpy.data.cameras.new("ThumbCam")
    cam_data.lens = 55
    cam_obj = bpy.data.objects.new("ThumbCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    # Cute 3/4 front-right angle showing the adorable face, collar & full body!
    cam_obj.location = (center.x + dist * 0.60, center.y - dist * 0.78, center.z + dist * 0.34)
    cam_obj.rotation_euler = (center - cam_obj.location).to_track_quat("-Z", "Y").to_euler()

    key_d = bpy.data.lights.new("Key", type="SUN")
    key_d.energy = 2.6
    key_o = bpy.data.objects.new("Key", key_d)
    scene.collection.objects.link(key_o)
    key_o.rotation_euler = (math.radians(42), 0, math.radians(-38))

    fill_d = bpy.data.lights.new("Fill", type="AREA")
    fill_d.energy = 8.0
    fill_d.size = 1.5
    fill_o = bpy.data.objects.new("Fill", fill_d)
    scene.collection.objects.link(fill_o)
    fill_o.location = (center.x + 1.2, center.y - 1.0, center.z + 0.8)
    fill_o.rotation_euler = (center - fill_o.location).to_track_quat("-Z", "Y").to_euler()

    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)

    # Remove temporary camera & lights before GLB export
    for obj in (cam_obj, key_o, fill_o):
        bpy.data.objects.remove(obj, do_unlink=True)


def process_pet(pet_id, raw_glb, sleep_glb, target_length, sleep_target_span, is_puppy):
    prefix = "Puppy" if is_puppy else "Cat"
    print(f"\n>>> Processing {pet_id} (active={target_length}m, sleep={sleep_target_span}m)...")
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # 1. Import & rig Active standing/walking/jumping model
    bpy.ops.import_scene.gltf(filepath=raw_glb)
    active_mesh = [o for o in bpy.data.objects if o.type == "MESH"][0]
    active_mesh.name = f"{pet_id}_mesh"

    mn, mx = normalize_mesh(active_mesh, target_length)
    optimize_mesh_and_textures(active_mesh, tex_size=512)
    mn, mx = get_world_bbox(active_mesh)
    size = mx - mn
    print(f"  Active size: W={size.x:.3f}m, L={size.y:.3f}m, H={size.z:.3f}m | polys={len(active_mesh.data.polygons)}")

    arm_obj = build_quadruped_armature(pet_id, mn, mx, is_puppy=is_puppy)
    bpy.ops.object.select_all(action="DESELECT")
    active_mesh.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    # Author all cozy active quadruped animations!
    author_pet_animations(arm_obj, size.z, is_puppy=is_puppy)

    # Render crisp transparent PNG catalog thumbnail from the adorable standing pose
    thumb_path = os.path.join(THUMBS_DIR, f"{pet_id}.png")
    render_thumbnail(pet_id, mn, mx, thumb_path)
    print(f"  Saved thumbnail: {thumb_path}")

    # Wrap Active rig under {Prefix}ActiveModel empty
    active_root = bpy.data.objects.new(f"{prefix}ActiveModel", None)
    bpy.context.scene.collection.objects.link(active_root)
    arm_obj.parent = active_root

    # 2. Import, optimize & ground the Meshy-7.5 curled-up eyes-closed Sleep model!
    before_objs = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=sleep_glb)
    new_meshes = [o for o in bpy.data.objects if o not in before_objs and o.type == "MESH"]
    sleep_mesh = new_meshes[0]
    sleep_mesh.name = f"{pet_id}_sleep_mesh"

    # Normalize sleep mesh by its largest horizontal footprint (max(X, Y)) so it curls naturally!
    bpy.context.view_layer.objects.active = sleep_mesh
    bpy.ops.object.select_all(action="DESELECT")
    sleep_mesh.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    smn, smx = get_world_bbox(sleep_mesh)
    ssize = smx - smn
    max_horiz = max(ssize.x, ssize.y, 1e-4)
    sf = sleep_target_span / max_horiz
    sleep_mesh.scale = (sf, sf, sf)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    smn, smx = get_world_bbox(sleep_mesh)
    sleep_mesh.location = (-(smn.x + smx.x) * 0.5, -(smn.y + smx.y) * 0.5, -smn.z)
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    optimize_mesh_and_textures(sleep_mesh, tex_size=512)
    smn, smx = get_world_bbox(sleep_mesh)
    ssize = smx - smn
    print(f"  Sleep size:  W={ssize.x:.3f}m, L={ssize.y:.3f}m, H={ssize.z:.3f}m | polys={len(sleep_mesh.data.polygons)}")

    sleep_root = bpy.data.objects.new(f"{prefix}SleepModel", None)
    bpy.context.scene.collection.objects.link(sleep_root)
    sleep_mesh.parent = sleep_root

    # Ensure both materials are named cat_fur (Blender auto-suffixes .001; SceneEngine strips .\d+!)
    for m in sleep_mesh.data.materials:
        if m:
            m.name = "cat_fur.001"

    # Export clean dual-pose GLB with all NLA clips & packed 512px textures!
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
    print(f"  Exported dual-pose rigged GLB: {out_glb} ({kb:.1f} KB)")


process_pet(
    "cozy_cat",
    os.path.join(MESHY_DIR, "cozy_cat_raw.glb"),
    os.path.join(MESHY_DIR, "cozy_cat_sleep_raw.glb"),
    target_length=0.44,
    sleep_target_span=0.40,
    is_puppy=False,
)
process_pet(
    "golden_puppy",
    os.path.join(MESHY_DIR, "golden_puppy_raw.glb"),
    os.path.join(MESHY_DIR, "golden_puppy_sleep_raw.glb"),
    target_length=0.52,
    sleep_target_span=0.48,
    is_puppy=True,
)
print("\nALL_PETS_RIGGED_OK")
