"""CozyNook Blender 5.x Procedural Low-Poly Furniture & Thumbnail Generator.

Generates 35 bespoke cozy stylized GLB models into public/models/ and renders
matching transparent Cycles isometric thumbnails (192x192 PNG) into public/thumbs/.

Coordinate Convention:
  - In Blender: +X right, -Y front, +Z up, bottom grounded at Z=0.
  - Exported with glTF Y-up (`export_yup=True`), so in Three.js:
      +X right, +Z front, +Y up, bottom grounded at Y=0!

Semantic Material Slot Names (recolorable live in Three.js):
  fabric_main, fabric_accent, wood_main, wood_dark, metal_accent,
  ceramic, plant_leaf, pot, lamp_shade, lamp_bulb, glass,
  rug_main, rug_trim, art_frame, art_canvas, art_accent1, art_accent2,
  cat_fur, cat_accent, appliance_main
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(ROOT_DIR, "public", "models")
THUMBS_DIR = os.path.join(ROOT_DIR, "public", "thumbs")
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(THUMBS_DIR, exist_ok=True)

# Cozy default palette matching the warm reference aesthetic (sRGB -> linear)
def srgb_to_linear(hex_str):
    h = hex_str.lstrip("#")
    r, g, b = (int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4))
    def conv(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (conv(r), conv(g), conv(b))

DEFAULT_MATS = {
    "fabric_main":   ("#62A8A8", 0.85, 0.0, None, 0.0),   # Cozy teal (reference sofa/chair)
    "fabric_accent": ("#F3E9D7", 0.88, 0.0, None, 0.0),   # Warm cream pillow
    "wood_main":     ("#B8895A", 0.65, 0.0, None, 0.0),   # Warm honey oak
    "wood_dark":     ("#8B613C", 0.68, 0.0, None, 0.0),   # Walnut accent
    "metal_accent":  ("#D6B16A", 0.32, 0.72, None, 0.0),  # Brushed warm brass
    "ceramic":       ("#F7F2E9", 0.35, 0.0, None, 0.0),   # Matte glaze cream
    "plant_leaf":    ("#5E9254", 0.68, 0.0, None, 0.0),   # Lush botanical green
    "pot":           ("#B96B47", 0.78, 0.0, None, 0.0),   # Warm terracotta
    "lamp_shade":    ("#F5EBD6", 0.78, 0.0, "#FFE4B5", 0.25),
    "lamp_bulb":     ("#FFF4D2", 0.25, 0.0, "#FFD98A", 3.5),
    "glass":         ("#BFE3EE", 0.14, 0.1, None, 0.0),
    "rug_main":      ("#EFE6D5", 0.92, 0.0, None, 0.0),
    "rug_trim":      ("#D2C0A4", 0.92, 0.0, None, 0.0),
    "art_frame":     ("#BC8A5A", 0.62, 0.0, None, 0.0),
    "art_canvas":    ("#F7EFE1", 0.85, 0.0, None, 0.0),
    "art_accent1":   ("#E5936A", 0.80, 0.0, None, 0.0),   # Warm sun terracotta
    "art_accent2":   ("#669F9B", 0.80, 0.0, None, 0.0),   # Teal mountain/hill
    "cat_fur":       ("#E3A466", 0.82, 0.0, None, 0.0),   # Ginger tabby
    "cat_accent":    ("#F8EAD8", 0.85, 0.0, None, 0.0),   # Cream chest/paws
    "appliance_main":("#9CC4B8", 0.32, 0.1, None, 0.0),   # Pastel mint retro fridge
    "dark_detail":   ("#3C3836", 0.55, 0.15, None, 0.0),  # Vinyl/screen/eyes/cord
    "book_a":        ("#5D9699", 0.78, 0.0, None, 0.0),
    "book_b":        ("#D98262", 0.78, 0.0, None, 0.0),
    "book_c":        ("#DFB86B", 0.78, 0.0, None, 0.0),
    "book_d":        ("#7E9E72", 0.78, 0.0, None, 0.0),
    "coffee_liquid": ("#63422B", 0.25, 0.0, None, 0.0),
    "screen_glow":   ("#9CD5E8", 0.25, 0.0, "#7EC8E3", 0.8),
    "goldfish":      ("#F28538", 0.45, 0.0, None, 0.0),
    "fire_glow":     ("#FF9B42", 0.30, 0.0, "#FF7B24", 4.2),
}


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_mat(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    hex_col, rough, metal, em_hex, em_str = DEFAULT_MATS.get(
        name, ("#CCCCCC", 0.75, 0.0, None, 0.0)
    )
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*srgb_to_linear(hex_col), 1.0)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        if name == "glass" and "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = 0.28
        if em_hex and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*srgb_to_linear(em_hex), 1.0)
            bsdf.inputs["Emission Strength"].default_value = em_str
    return mat


def add_rounded_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.02, segments=2, mat="wood_main"):
    """Create a beveled box centered at loc (with size = (sx, sy, sz))."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0.0:
        max_b = min(size) * 0.26
        b = min(bevel, max_b)
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=b,
            segments=segments,
            profile=0.55,
            affect="EDGES",
            clamp_overlap=True,
        )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.data.materials.append(get_mat(mat))
    return obj


def add_cyl(name, r1, r2, depth, loc=(0, 0, 0), rot=(0, 0, 0), segs=18, bevel=0.008, mat="wood_main"):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r1,
        radius2=r2,
        depth=depth,
    )
    if bevel > 0.0:
        cap_edges = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        if cap_edges:
            b = min(bevel, min(r1, r2) * 0.35, depth * 0.35)
            bmesh.ops.bevel(bm, geom=cap_edges, offset=b, segments=2, affect="EDGES", clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.data.materials.append(get_mat(mat))
    return obj


def add_sphere(name, radius, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), segs=18, rings=12, mat="fabric_main"):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.data.materials.append(get_mat(mat))
    return obj


def add_hollow_shade(name, r_bot, r_top, depth, thickness=0.015, loc=(0, 0, 0), segs=24, mat="lamp_shade"):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=False,
        segments=segs,
        radius1=r_bot,
        radius2=r_top,
        depth=depth,
    )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(loc)
    obj.data.materials.append(get_mat(mat))
    mod = obj.modifiers.new("Solidify", "SOLIDIFY")
    mod.thickness = thickness
    mod.offset = 0.0
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Solidify")
    return obj


def add_torus(name, major_r, minor_r, loc=(0, 0, 0), rot=(0, 0, 0), major_segs=20, minor_segs=10, mat="ceramic"):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_segs,
        minor_segments=minor_segs,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(get_mat(mat))
    return obj


def add_curve_tube(name, points, radius=0.012, mat="dark_detail"):
    curve_data = bpy.data.curves.new(name=name, type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 3
    spline = curve_data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for i, pt in enumerate(points):
        spline.points[i].co = (pt[0], pt[1], pt[2], 1.0)
    obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.active_object
    obj.select_set(False)
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(get_mat(mat))
    return obj


# =====================================================================
# MODEL BUILDERS (each builds centered in X/Y, grounded at Z=0, front -Y)
# =====================================================================

def build_sofa_cozy():
    # Wooden plinth & 4 tapered legs
    for sx in (-0.82, 0.82):
        for sy in (-0.32, 0.32):
            add_cyl("Leg", 0.022, 0.034, 0.14, (sx, sy, 0.07), (math.radians(5 if sy < 0 else -5), math.radians(-5 if sx < 0 else 5), 0), mat="wood_main")
    add_rounded_box("Base", (1.84, 0.78, 0.12), (0, 0.02, 0.19), bevel=0.03, mat="fabric_main")
    # Two plush seat cushions
    for sx in (-0.40, 0.40):
        add_rounded_box("SeatCushion", (0.78, 0.68, 0.17), (sx, -0.04, 0.32), bevel=0.055, segments=3, mat="fabric_main")
    # Back frame & two plush back cushions
    add_rounded_box("BackFrame", (1.84, 0.18, 0.56), (0, 0.33, 0.46), bevel=0.045, mat="fabric_main")
    for sx in (-0.40, 0.40):
        add_rounded_box("BackCushion", (0.77, 0.18, 0.38), (sx, 0.22, 0.54), rot=(math.radians(-10), 0, 0), bevel=0.06, segments=3, mat="fabric_main")
    # Rounded armrests
    for sx in (-0.84, 0.84):
        add_rounded_box("Arm", (0.17, 0.80, 0.42), (sx, 0.01, 0.38), bevel=0.055, segments=3, mat="fabric_main")
    # Two cozy accent pillows tilted into corners
    add_rounded_box("PillowL", (0.28, 0.12, 0.28), (-0.62, 0.06, 0.49), rot=(math.radians(-18), math.radians(14), math.radians(-22)), bevel=0.055, segments=3, mat="fabric_accent")
    add_rounded_box("PillowR", (0.28, 0.12, 0.28), (0.62, 0.06, 0.49), rot=(math.radians(-18), math.radians(-14), math.radians(22)), bevel=0.055, segments=3, mat="fabric_accent")


def build_armchair_cozy():
    # Classic mid-century wooden frame armchair (matches reference!)
    for sx in (-0.36, 0.36):
        add_cyl("FrontLeg", 0.02, 0.028, 0.56, (sx, -0.28, 0.28), (math.radians(6), 0, 0), mat="wood_main")
        add_cyl("BackLeg", 0.02, 0.028, 0.54, (sx, 0.30, 0.27), (math.radians(-10), 0, 0), mat="wood_main")
        add_rounded_box("SideRail", (0.045, 0.62, 0.055), (sx, 0.01, 0.26), bevel=0.015, mat="wood_main")
        add_rounded_box("ArmRest", (0.065, 0.68, 0.045), (sx, 0.0, 0.55), rot=(math.radians(3), 0, 0), bevel=0.018, mat="wood_main")
    add_rounded_box("CrossRailF", (0.72, 0.05, 0.055), (0, -0.26, 0.25), bevel=0.015, mat="wood_main")
    add_rounded_box("CrossRailB", (0.72, 0.05, 0.055), (0, 0.26, 0.25), bevel=0.015, mat="wood_main")
    # Plush cushions
    add_rounded_box("Seat", (0.66, 0.60, 0.18), (0, -0.02, 0.36), bevel=0.06, segments=3, mat="fabric_main")
    add_rounded_box("Back", (0.66, 0.17, 0.44), (0, 0.24, 0.58), rot=(math.radians(-14), 0, 0), bevel=0.06, segments=3, mat="fabric_main")


def build_pouf_ottoman():
    add_cyl("PoufBase", 0.28, 0.29, 0.34, (0, 0, 0.18), segs=24, bevel=0.10, mat="fabric_main")
    add_torus("PoufRing1", 0.26, 0.03, (0, 0, 0.12), mat="fabric_accent")
    add_torus("PoufRing2", 0.26, 0.03, (0, 0, 0.24), mat="fabric_accent")
    add_sphere("Button", 0.035, (1, 1, 0.5), (0, 0, 0.345), mat="fabric_accent")


def build_dining_chair():
    for sx in (-0.20, 0.20):
        add_cyl("FLeg", 0.015, 0.022, 0.44, (sx, -0.18, 0.22), (math.radians(5), math.radians(-4 if sx < 0 else 4), 0), mat="wood_main")
        add_cyl("BLeg", 0.015, 0.024, 0.78, (sx, 0.20, 0.39), (math.radians(-8), 0, 0), mat="wood_main")
    add_rounded_box("SeatWood", (0.44, 0.44, 0.04), (0, 0.0, 0.43), bevel=0.015, mat="wood_main")
    add_rounded_box("SeatPad", (0.40, 0.40, 0.055), (0, -0.01, 0.475), bevel=0.022, mat="fabric_main")
    add_rounded_box("BackSlat", (0.46, 0.045, 0.18), (0, 0.24, 0.70), rot=(math.radians(-8), 0, 0), bevel=0.018, mat="wood_main")


def build_beanbag():
    add_sphere("BagBody", 0.44, (1.05, 1.05, 0.65), (0, 0, 0.26), segs=22, rings=14, mat="fabric_main")
    add_sphere("BagBack", 0.34, (1.0, 0.75, 0.95), (0, 0.20, 0.40), rot=(math.radians(-18), 0, 0), segs=20, rings=12, mat="fabric_main")
    add_torus("BagSeam", 0.39, 0.016, (0, 0, 0.28), mat="fabric_accent")


def build_coffee_table():
    # Rectangular warm oak coffee table with lower shelf (matches reference!)
    for sx in (-0.50, 0.50):
        for sy in (-0.23, 0.23):
            add_cyl("Leg", 0.020, 0.030, 0.41, (sx, sy, 0.205), (math.radians(6 if sy < 0 else -6), math.radians(-5 if sx < 0 else 5), 0), mat="wood_main")
    add_rounded_box("LowerShelf", (0.94, 0.44, 0.032), (0, 0, 0.16), bevel=0.01, mat="wood_dark")
    add_rounded_box("TableTop", (1.18, 0.62, 0.055), (0, 0, 0.412), bevel=0.018, mat="wood_main")


def build_side_table():
    for i in range(3):
        ang = i * (2 * math.pi / 3) + math.pi / 6
        x = math.cos(ang) * 0.17
        y = math.sin(ang) * 0.17
        add_cyl("Leg", 0.016, 0.024, 0.51, (x, y, 0.255), (math.sin(ang) * -0.10, math.cos(ang) * 0.10, 0), mat="wood_main")
    add_cyl("Top", 0.25, 0.25, 0.04, (0, 0, 0.52), segs=26, bevel=0.012, mat="wood_main")
    add_torus("TopRim", 0.242, 0.012, (0, 0, 0.542), major_segs=26, mat="wood_dark")


def build_study_desk():
    for sx in (-0.60, 0.60):
        for sy in (-0.25, 0.25):
            add_cyl("Leg", 0.020, 0.028, 0.72, (sx, sy, 0.36), (math.radians(4 if sy < 0 else -4), math.radians(-4 if sx < 0 else 4), 0), mat="wood_main")
    add_rounded_box("Apron", (1.24, 0.54, 0.14), (0, 0.02, 0.66), bevel=0.015, mat="wood_dark")
    for sx in (-0.30, 0.30):
        add_rounded_box("Drawer", (0.56, 0.04, 0.11), (sx, -0.26, 0.66), bevel=0.012, mat="wood_main")
        add_cyl("Knob", 0.014, 0.014, 0.03, (sx, -0.29, 0.66), (math.pi / 2, 0, 0), mat="metal_accent")
    add_rounded_box("Top", (1.36, 0.66, 0.048), (0, 0, 0.736), bevel=0.016, mat="wood_main")


def build_dining_table():
    for sx in (-0.64, 0.64):
        for sy in (-0.35, 0.35):
            add_cyl("Leg", 0.024, 0.036, 0.72, (sx, sy, 0.36), (math.radians(4 if sy < 0 else -4), math.radians(-4 if sx < 0 else 4), 0), mat="wood_main")
    add_rounded_box("Apron", (1.30, 0.72, 0.08), (0, 0, 0.69), bevel=0.015, mat="wood_dark")
    add_rounded_box("Top", (1.50, 0.90, 0.055), (0, 0, 0.732), bevel=0.02, mat="wood_main")


def build_tv_console():
    for sx in (-0.64, 0.64):
        for sy in (-0.16, 0.16):
            add_cyl("Leg", 0.018, 0.026, 0.16, (sx, sy, 0.08), mat="wood_dark")
    add_rounded_box("Body", (1.48, 0.44, 0.36), (0, 0, 0.34), bevel=0.02, mat="wood_main")
    # Recessed center cubby
    add_rounded_box("CubbyBack", (0.48, 0.04, 0.28), (0, -0.18, 0.34), bevel=0.008, mat="wood_dark")
    for sx in (-0.48, 0.48):
        add_rounded_box("Door", (0.44, 0.035, 0.30), (sx, -0.215, 0.34), bevel=0.012, mat="fabric_accent")
        add_cyl("Handle", 0.012, 0.012, 0.03, (sx * 0.68, -0.24, 0.34), (math.pi / 2, 0, 0), mat="metal_accent")


def build_bookcase():
    # Tall warm oak bookcase matching reference image (open shelves + lower 2-door cabinet)
    w, d, h = 0.96, 0.38, 1.68
    add_rounded_box("BackPanel", (w - 0.04, 0.03, h - 0.06), (0, d/2 - 0.02, h/2), bevel=0.006, mat="wood_dark")
    for sx in (-w/2 + 0.025, w/2 - 0.025):
        add_rounded_box("Side", (0.05, d, h - 0.05), (sx, 0, (h - 0.05)/2), bevel=0.010, mat="wood_main")
    add_rounded_box("TopCap", (w + 0.04, d + 0.03, 0.05), (0, 0, h - 0.025), bevel=0.012, mat="wood_main")
    add_rounded_box("Plinth", (w - 0.02, d - 0.02, 0.08), (0, 0, 0.04), bevel=0.01, mat="wood_dark")
    # Lower cabinet doors
    for sx in (-0.21, 0.21):
        add_rounded_box("CabDoor", (0.40, 0.035, 0.46), (sx, -d/2 + 0.01, 0.31), bevel=0.012, mat="wood_main")
        add_sphere("Knob", 0.016, (1, 1, 1), (sx * 0.25, -d/2 - 0.02, 0.35), mat="metal_accent")
    # Shelves
    shelf_zs = [0.56, 0.92, 1.28]
    for sz in shelf_zs:
        add_rounded_box("Shelf", (w - 0.08, d - 0.04, 0.036), (0, 0.01, sz), bevel=0.008, mat="wood_main")
    # Populate shelves with colorful books & cozy decor!
    book_mats = ["book_a", "book_b", "book_c", "book_d", "ceramic"]
    # Top shelf (z=1.28)
    x = -0.34
    for i, (bw, bh, tilt) in enumerate([(0.055, 0.24, 0), (0.05, 0.22, 0), (0.06, 0.26, 0), (0.05, 0.21, 0.18)]):
        add_rounded_box(f"BookT{i}", (bw, 0.20, bh), (x + bw/2, 0.02, 1.30 + bh/2), rot=(0, tilt, 0), bevel=0.008, mat=book_mats[i % 4])
        x += bw + 0.012
    add_cyl("MiniPot", 0.06, 0.075, 0.11, (0.24, 0.0, 1.355), mat="pot")
    add_sphere("MiniPlant", 0.085, (1.1, 1.1, 0.8), (0.24, 0.0, 1.44), mat="plant_leaf")
    # Mid shelf (z=0.92)
    x = -0.34
    for i, (bw, bh) in enumerate([(0.05, 0.23), (0.06, 0.25), (0.05, 0.20), (0.055, 0.24), (0.05, 0.22)]):
        add_rounded_box(f"BookM{i}", (bw, 0.20, bh), (x + bw/2, 0.02, 0.94 + bh/2), bevel=0.008, mat=book_mats[(i + 1) % 4])
        x += bw + 0.012
    add_rounded_box("BoxM", (0.20, 0.20, 0.14), (0.22, 0.01, 1.01), bevel=0.015, mat="book_a")
    # Bottom open shelf (z=0.56)
    add_rounded_box("FrameS", (0.16, 0.03, 0.20), (-0.22, -0.02, 0.68), rot=(math.radians(-10), 0, math.radians(12)), bevel=0.008, mat="art_frame")
    add_rounded_box("BoxB", (0.24, 0.22, 0.15), (0.18, 0.01, 0.655), bevel=0.015, mat="fabric_main")
    add_rounded_box("FlatBook", (0.22, 0.18, 0.04), (0.18, 0.01, 0.755), bevel=0.008, mat="book_c")


def build_dresser():
    for sx in (-0.44, 0.44):
        for sy in (-0.18, 0.18):
            add_cyl("Leg", 0.02, 0.028, 0.12, (sx, sy, 0.06), mat="wood_dark")
    add_rounded_box("Carcass", (1.04, 0.48, 0.72), (0, 0, 0.48), bevel=0.022, mat="wood_main")
    for idx, z in enumerate([0.26, 0.48, 0.70]):
        add_rounded_box(f"Drawer{idx}", (0.94, 0.04, 0.18), (0, -0.235, z), bevel=0.014, mat="fabric_accent")
        for sx in (-0.22, 0.22):
            add_sphere("Pull", 0.018, (1, 1, 1), (sx, -0.265, z), mat="metal_accent")


def build_wall_shelf():
    # Centered at Z=0.04 so bottom is Z=0, back at Y=+0.12
    add_rounded_box("Plank", (0.96, 0.24, 0.055), (0, 0.0, 0.055), bevel=0.012, mat="wood_main")
    for sx in (-0.34, 0.34):
        add_rounded_box("Bracket", (0.035, 0.18, 0.045), (sx, 0.02, 0.022), bevel=0.008, mat="metal_accent")


def build_floor_lamp():
    # Tall cozy floor lamp matching reference image
    add_cyl("Base", 0.18, 0.17, 0.04, (0, 0, 0.02), segs=24, bevel=0.012, mat="wood_dark")
    add_cyl("Stem", 0.018, 0.015, 1.32, (0, 0, 0.68), segs=16, bevel=0.0, mat="wood_main")
    add_cyl("Collar", 0.028, 0.028, 0.05, (0, 0, 1.24), mat="metal_accent")
    add_hollow_shade("Shade", 0.21, 0.13, 0.32, thickness=0.012, loc=(0, 0, 1.40), segs=28, mat="lamp_shade")
    add_sphere("Bulb", 0.045, (1, 1, 1.15), (0, 0, 1.36), mat="lamp_bulb")


def build_table_lamp():
    # Cute ceramic mushroom / dome table lamp
    add_cyl("Base", 0.095, 0.065, 0.18, (0, 0, 0.09), segs=22, bevel=0.02, mat="ceramic")
    add_cyl("Neck", 0.022, 0.022, 0.06, (0, 0, 0.20), mat="metal_accent")
    add_sphere("Dome", 0.145, (1.0, 1.0, 0.65), (0, 0, 0.28), segs=24, rings=14, mat="lamp_shade")
    add_sphere("Bulb", 0.04, (1, 1, 1), (0, 0, 0.23), mat="lamp_bulb")


def build_string_lights():
    # Scalloped fairy string lights for wall mounting (width 2.4m, 2 gentle swags like reference!)
    pts = []
    bulb_pts = []
    steps = 36
    w = 2.40
    for i in range(steps + 1):
        t = i / steps
        x = (t - 0.5) * w
        # 2 scalloped arches
        swag = abs(math.sin(t * math.pi * 2.0))
        z = 0.36 - swag * 0.26
        y = 0.04 - swag * 0.04
        pts.append((x, y, z))
        if i in (3, 7, 11, 15, 18, 21, 25, 29, 33):
            bulb_pts.append((x, y, z))
    add_curve_tube("Cord", pts, radius=0.012, mat="dark_detail")
    for idx, (bx, by, bz) in enumerate(bulb_pts):
        add_cyl(f"Socket{idx}", 0.016, 0.016, 0.032, (bx, by, bz - 0.016), mat="dark_detail")
        add_sphere(f"Bulb{idx}", 0.048, (0.95, 0.95, 1.15), (bx, by, bz - 0.062), segs=14, rings=10, mat="lamp_bulb")


def build_monstera_plant():
    # Lush potted monstera matching reference image!
    add_cyl("Pot", 0.14, 0.19, 0.32, (0, 0, 0.16), segs=22, bevel=0.018, mat="pot")
    add_torus("PotRim", 0.19, 0.022, (0, 0, 0.31), major_segs=22, mat="pot")
    add_cyl("Soil", 0.175, 0.175, 0.03, (0, 0, 0.302), segs=20, bevel=0.005, mat="coffee_liquid")
    # 9 expressive curved stems + lush stylized broad leaves
    leaf_configs = [
        (10.0,  0.96, 0.18, 0.42, 0.30, 26),
        (55.0,  0.84, 0.22, 0.46, 0.31, 34),
        (105.0, 0.92, 0.20, 0.44, 0.30, 28),
        (155.0, 0.78, 0.24, 0.46, 0.29, 36),
        (205.0, 0.88, 0.20, 0.42, 0.29, 30),
        (255.0, 0.74, 0.23, 0.44, 0.28, 38),
        (305.0, 0.80, 0.21, 0.42, 0.28, 34),
        (35.0,  0.58, 0.19, 0.34, 0.24, 48),
        (215.0, 0.56, 0.20, 0.34, 0.24, 50),
    ]
    for idx, (ang_deg, h, spread, leaf_len, leaf_w, pitch) in enumerate(leaf_configs):
        a = math.radians(ang_deg)
        dx, dy = math.cos(a), math.sin(a)
        stem_pts = [
            (dx * 0.02, dy * 0.02, 0.29),
            (dx * spread * 0.45, dy * spread * 0.45, 0.30 + (h - 0.30) * 0.55),
            (dx * spread, dy * spread, h),
        ]
        add_curve_tube(f"Stem{idx}", stem_pts, radius=0.012, mat="plant_leaf")
        lx, ly, lz = dx * (spread + leaf_len * 0.28), dy * (spread + leaf_len * 0.28), h + 0.01
        rot = (math.radians(pitch) * -dy, math.radians(pitch) * dx, a)
        add_sphere(f"Leaf{idx}", 1.0, (leaf_len * 0.52, leaf_w * 0.50, 0.018), (lx, ly, lz), rot=rot, segs=16, rings=8, mat="plant_leaf")


def build_mini_succulent():
    add_cyl("Pot", 0.075, 0.095, 0.12, (0, 0, 0.06), segs=20, bevel=0.014, mat="ceramic")
    add_cyl("Soil", 0.085, 0.085, 0.02, (0, 0, 0.11), mat="wood_dark")
    # Rosette petals
    for ring, (count, r, z, sc, tilt) in enumerate([(7, 0.06, 0.145, 0.045, 58), (5, 0.036, 0.168, 0.036, 36), (3, 0.014, 0.185, 0.026, 15)]):
        for i in range(count):
            a = (i / count) * 2 * math.pi + ring * 0.5
            add_sphere(
                f"Petal_{ring}_{i}",
                1.0,
                (sc * 1.25, sc * 0.72, sc * 0.42),
                (math.cos(a) * r, math.sin(a) * r, z),
                rot=(0, math.radians(-tilt), a),
                segs=10,
                rings=8,
                mat="plant_leaf",
            )


def add_empty(name, loc=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(loc)
    if parent:
        obj.parent = parent
    return obj


def build_cozy_cat():
    # Dual-pose Cozy Cat in one lightweight GLB (both share cat_fur & cat_accent for live RGB recoloring!):
    # 1) CatActiveModel: Articulated 4-legged standing/walking/jumping cat
    # 2) CatSleepModel:  Adorable curled-up sleeping donut cat (shown when napping + floating zZz!)
    active_root = add_empty("CatActiveModel", (0.0, 0.0, 0.0))
    torso = add_empty("CatTorso", (0.0, 0.0, 0.165), parent=active_root)

    body = add_sphere("BodyMesh", 0.115, (0.95, 1.42, 0.86), (0.0, 0.0, 0.0), segs=20, rings=14, mat="cat_fur")
    body.parent = torso
    belly = add_sphere("BellyMesh", 0.088, (0.86, 1.15, 0.65), (0.0, -0.015, -0.032), segs=16, rings=10, mat="cat_accent")
    belly.parent = torso

    # Head pivot at neck front (-Y is forward -> +Z in Three.js)
    head = add_empty("CatHead", (0.0, -0.155, 0.065), parent=torso)
    skull = add_sphere("SkullMesh", 0.086, (1.06, 0.96, 0.92), (0.0, -0.025, 0.02), segs=18, rings=12, mat="cat_fur")
    skull.parent = head
    muzzle = add_sphere("MuzzleMesh", 0.042, (1.12, 0.82, 0.72), (0.0, -0.095, 0.002), segs=14, rings=10, mat="cat_accent")
    muzzle.parent = head
    nose = add_sphere("NoseMesh", 0.011, (1.2, 0.8, 0.9), (0.0, -0.128, 0.014), segs=10, rings=8, mat="pot")
    nose.parent = head

    for ename, sx in (("CatEarL", -0.048), ("CatEarR", 0.048)):
        ear_piv = add_empty(ename, (sx, -0.015, 0.082), parent=head)
        ear = add_cyl(f"{ename}Mesh", 0.030, 0.006, 0.062, (0.0, 0.0, 0.024), (math.radians(-8), math.radians(-16 if sx < 0 else 16), 0), segs=6, bevel=0.004, mat="cat_fur")
        ear.parent = ear_piv

    for sx in (-0.032, 0.032):
        eo = add_sphere("EyeOpen", 0.013, (1.0, 0.7, 1.1), (sx, -0.104, 0.030), segs=10, rings=8, mat="dark_detail")
        eo.parent = head

    leg_defs = [
        ("CatLegFL", (-0.064, -0.095, -0.025)),
        ("CatLegFR", (0.064, -0.095, -0.025)),
        ("CatLegBL", (-0.066, 0.095, -0.025)),
        ("CatLegBR", (0.066, 0.095, -0.025)),
    ]
    for lname, lpos in leg_defs:
        lpiv = add_empty(lname, lpos, parent=torso)
        limb = add_cyl(f"{lname}Upper", 0.024, 0.028, 0.115, (0.0, 0.0, -0.058), segs=12, bevel=0.006, mat="cat_fur")
        limb.parent = lpiv
        paw = add_sphere(f"{lname}Paw", 0.026, (0.95, 1.18, 0.72), (0.0, -0.010, -0.122), segs=12, rings=8, mat="cat_accent")
        paw.parent = lpiv

    tail_base = add_empty("CatTailBase", (0.0, 0.145, 0.025), parent=torso)
    tail_pts = [(0.0, 0.0, 0.0), (0.0, 0.065, 0.055), (0.0, 0.095, 0.135), (0.0, 0.075, 0.205)]
    tail_mesh = add_curve_tube("TailMesh", tail_pts, radius=0.022, mat="cat_fur")
    tail_mesh.parent = tail_base
    tail_tip = add_sphere("TailTipMesh", 0.023, (1, 1, 1), (0.0, 0.075, 0.205), segs=12, rings=8, mat="cat_accent")
    tail_tip.parent = tail_base

    # 2) Curled-Up Sleeping Donut Cat (hidden during thumbnail render? No — let's keep it cleanly positioned
    #    at origin; Three.js hides CatActiveModel when sleeping and hides CatSleepModel when awake!)
    sleep_root = add_empty("CatSleepModel", (0.0, 0.0, 0.0))
    s_body = add_sphere("SleepBody", 0.155, (1.18, 0.96, 0.62), (0.0, 0.02, 0.095), segs=20, rings=14, mat="cat_fur")
    s_body.parent = sleep_root
    s_belly = add_sphere("SleepBelly", 0.10, (0.95, 0.85, 0.50), (0.0, -0.05, 0.075), mat="cat_accent")
    s_belly.parent = sleep_root
    s_head = add_sphere("SleepHead", 0.092, (1.05, 0.98, 0.92), (-0.09, -0.09, 0.145), segs=18, rings=12, mat="cat_fur")
    s_head.parent = sleep_root
    s_muz = add_sphere("SleepMuzzle", 0.042, (1.1, 0.8, 0.75), (-0.11, -0.165, 0.128), mat="cat_accent")
    s_muz.parent = sleep_root
    for sx in (-0.055, 0.045):
        s_ear = add_cyl("SleepEar", 0.034, 0.006, 0.065, (-0.09 + sx, -0.085, 0.225), (math.radians(-10), math.radians(-18 if sx < 0 else 18), 0), segs=6, bevel=0.004, mat="cat_fur")
        s_ear.parent = sleep_root
    for sx in (-0.032, 0.026):
        s_eye = add_rounded_box("SleepEye", (0.022, 0.012, 0.008), (-0.105 + sx, -0.175, 0.155), bevel=0.003, mat="dark_detail")
        s_eye.parent = sleep_root
    s_nose = add_sphere("SleepNose", 0.010, (1.2, 0.8, 0.9), (-0.11, -0.195, 0.136), mat="pot")
    s_nose.parent = sleep_root
    for sx in (-0.042, 0.032):
        s_paw = add_sphere("SleepPaw", 0.032, (1.0, 1.35, 0.65), (-0.075 + sx, -0.105, 0.032), mat="cat_accent")
        s_paw.parent = sleep_root
    s_tail_pts = [(0.13, 0.07, 0.045), (0.185, -0.02, 0.045), (0.135, -0.12, 0.045), (0.045, -0.145, 0.045)]
    s_tail = add_curve_tube("SleepTail", s_tail_pts, radius=0.026, mat="cat_fur")
    s_tail.parent = sleep_root
    s_ttip = add_sphere("SleepTailTip", 0.026, (1, 1, 1), (0.045, -0.145, 0.045), mat="cat_accent")
    s_ttip.parent = sleep_root


def build_fishbowl():
    add_cyl("Stand", 0.105, 0.115, 0.028, (0, 0, 0.014), segs=22, mat="wood_main")
    add_sphere("Bowl", 0.165, (1.0, 1.0, 0.88), (0, 0, 0.162), segs=24, rings=16, mat="glass")
    add_torus("Lip", 0.104, 0.013, (0, 0, 0.292), major_segs=22, mat="glass")
    add_cyl("Sand", 0.105, 0.118, 0.032, (0, 0, 0.048), segs=20, mat="rug_trim")
    # Cute vibrant orange goldfish inside (clearly visible through crystal glass!)
    add_sphere("FishBody", 0.038, (1.45, 0.76, 0.92), (0.025, -0.01, 0.168), mat="goldfish")
    add_cyl("FishTail", 0.032, 0.006, 0.044, (-0.032, -0.01, 0.168), (0, math.pi / 2, 0), segs=4, mat="goldfish")
    add_rounded_box("FishFin", (0.032, 0.008, 0.022), (0.015, -0.01, 0.205), rot=(0, 0.25, 0), bevel=0.003, mat="goldfish")
    add_sphere("FishEyeL", 0.007, (1, 1, 1), (0.062, -0.024, 0.178), mat="dark_detail")
    add_sphere("FishEyeR", 0.007, (1, 1, 1), (0.062, 0.004, 0.178), mat="dark_detail")
    # Little botanical kelp sprigs
    add_cyl("Kelp1", 0.011, 0.005, 0.13, (-0.055, 0.035, 0.115), (0.16, -0.14, 0), mat="plant_leaf")
    add_cyl("Kelp2", 0.009, 0.004, 0.10, (-0.035, 0.055, 0.100), (-0.12, -0.18, 0), mat="plant_leaf")


def build_rug_fringed():
    # Cream woven rug with inset border & fringes (matches reference!)
    w, d = 2.45, 1.72
    add_rounded_box("MainRug", (w, d, 0.024), (0, 0, 0.012), bevel=0.008, mat="rug_main")
    # Inset border lines (raised by 0.004 to prevent coplanar z-fighting!)
    bw = 0.055
    add_rounded_box("TrimN", (w - 0.28, bw, 0.008), (0, d/2 - 0.16, 0.024), bevel=0.003, mat="rug_trim")
    add_rounded_box("TrimS", (w - 0.28, bw, 0.008), (0, -d/2 + 0.16, 0.024), bevel=0.003, mat="rug_trim")
    add_rounded_box("TrimW", (bw, d - 0.28, 0.008), (-w/2 + 0.16, 0, 0.024), bevel=0.003, mat="rug_trim")
    add_rounded_box("TrimE", (bw, d - 0.28, 0.008), (w/2 - 0.16, 0, 0.024), bevel=0.003, mat="rug_trim")
    # Tassel fringes on left & right ends
    for side in (-1, 1):
        for i in range(15):
            fy = -d/2 + 0.10 + (i / 14.0) * (d - 0.20)
            add_rounded_box(f"Fringe_{side}_{i}", (0.11, 0.018, 0.010), (side * (w/2 + 0.05), fy, 0.008), bevel=0.003, mat="rug_main")


def build_rug_round():
    add_cyl("Outer", 0.88, 0.88, 0.022, (0, 0, 0.011), segs=32, bevel=0.008, mat="rug_main")
    add_cyl("MidRing", 0.64, 0.64, 0.008, (0, 0, 0.023), segs=28, bevel=0.003, mat="rug_trim")
    add_cyl("Inner", 0.42, 0.42, 0.008, (0, 0, 0.026), segs=24, bevel=0.003, mat="rug_main")


def build_wall_art_large():
    # Framed minimalist sunset + hills artwork matching reference!
    w, h = 0.56, 0.72
    add_rounded_box("Frame", (w, 0.045, h), (0, 0, h/2), bevel=0.010, mat="art_frame")
    add_rounded_box("Canvas", (w - 0.08, 0.016, h - 0.08), (0, -0.022, h/2), bevel=0.003, mat="art_canvas")
    # Stylized geometric sun + layered hills in slight relief (offset by 0.008 so zero z-fighting)
    add_cyl("Sun", 0.095, 0.095, 0.012, (-0.06, -0.032, h * 0.64), (math.pi / 2, 0, 0), segs=20, bevel=0.003, mat="art_accent1")
    add_rounded_box("Hill1", (w - 0.12, 0.012, 0.18), (0, -0.033, 0.17), bevel=0.004, mat="art_accent2")
    add_rounded_box("Hill2", (w - 0.16, 0.012, 0.10), (0.04, -0.036, 0.12), rot=(0, 0.12, 0), bevel=0.004, mat="art_accent1")


def build_wall_art_small():
    w, h = 0.36, 0.42
    add_rounded_box("Frame", (w, 0.04, h), (0, 0, h/2), bevel=0.009, mat="art_frame")
    add_rounded_box("Canvas", (w - 0.065, 0.014, h - 0.065), (0, -0.020, h/2), bevel=0.003, mat="art_canvas")
    add_cyl("Circle", 0.085, 0.085, 0.012, (0.0, -0.030, h * 0.54), (math.pi / 2, 0, 0), segs=20, bevel=0.003, mat="art_accent2")
    add_rounded_box("Bar", (0.20, 0.012, 0.07), (0, -0.033, 0.11), bevel=0.004, mat="art_accent1")


def build_arch_mirror():
    """Single seamless extruded arch frame + single seamless extruded arch mirror glass (zero coplanar overlap!)"""
    def make_arch_slab(name, width, straight_h, depth, y_center, bevel_w, mat_name, segs=24):
        bm = bmesh.new()
        r = width / 2.0
        pts = [(-r, 0.0), (r, 0.0)]
        for i in range(segs + 1):
            ang = (i / segs) * math.pi  # 0 (right) -> pi (left)
            pts.append((math.cos(ang) * r, straight_h + math.sin(ang) * r))
        y0 = y_center - depth / 2.0
        verts_front = [bm.verts.new((px, y0, pz)) for (px, pz) in pts]
        face = bm.faces.new(verts_front)
        res = bmesh.ops.extrude_face_region(bm, geom=[face])
        extruded_verts = [e for e in res["geom"] if isinstance(e, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, vec=(0.0, depth, 0.0), verts=extruded_verts)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        if bevel_w > 0:
            mod = obj.modifiers.new("Bevel", "BEVEL")
            mod.width = bevel_w
            mod.segments = 2
            mod.limit_method = "ANGLE"
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier="Bevel")
        for p in obj.data.polygons:
            p.use_smooth = False
        obj.data.materials.append(get_mat(mat_name))
        return obj

    w, straight_h = 0.52, 0.60
    make_arch_slab("Frame", w, straight_h, 0.044, 0.0, 0.008, "metal_accent", segs=24)
    glass_obj = make_arch_slab("Glass", w - 0.068, straight_h - 0.034, 0.012, -0.024, 0.0, "glass", segs=24)
    glass_obj.location.z = 0.032


def build_wall_clock():
    r = 0.19
    add_cyl("Rim", r, r, 0.05, (0, 0, r), (math.pi / 2, 0, 0), segs=28, bevel=0.012, mat="wood_main")
    add_cyl("Face", r - 0.028, r - 0.028, 0.016, (0, -0.024, r), (math.pi / 2, 0, 0), segs=28, bevel=0.003, mat="ceramic")
    add_rounded_box("HourHand", (0.014, 0.010, 0.085), (0.022, -0.035, r + 0.025), rot=(0, -0.65, 0), bevel=0.003, mat="dark_detail")
    add_rounded_box("MinHand", (0.010, 0.010, 0.12), (-0.01, -0.038, r + 0.048), rot=(0, 0.15, 0), bevel=0.003, mat="dark_detail")
    add_sphere("Pin", 0.014, (1, 1, 1), (0, -0.040, r), mat="metal_accent")


def build_coffee_mug():
    add_cyl("Cup", 0.055, 0.060, 0.12, (0, 0, 0.06), segs=20, bevel=0.010, mat="ceramic")
    add_cyl("Coffee", 0.048, 0.048, 0.012, (0, 0, 0.118), segs=18, bevel=0.003, mat="coffee_liquid")
    add_torus("Handle", 0.036, 0.011, (0.062, 0, 0.064), rot=(math.pi / 2, 0, 0), major_segs=16, mat="ceramic")


def build_book_stack():
    add_rounded_box("Book1", (0.28, 0.20, 0.045), (0, 0, 0.0225), bevel=0.008, mat="book_a")
    add_rounded_box("Book2", (0.25, 0.185, 0.042), (0.01, 0.0, 0.066), rot=(0, 0, 0.12), bevel=0.008, mat="book_b")
    add_rounded_box("Book3", (0.22, 0.165, 0.036), (-0.01, 0.005, 0.105), rot=(0, 0, -0.18), bevel=0.007, mat="book_c")


def build_laptop():
    add_rounded_box("Base", (0.36, 0.25, 0.018), (0, 0, 0.009), bevel=0.005, mat="ceramic")
    add_rounded_box("Keys", (0.30, 0.14, 0.006), (0, 0.02, 0.019), bevel=0.002, mat="dark_detail")
    add_rounded_box("Lid", (0.36, 0.016, 0.24), (0, 0.145, 0.125), rot=(math.radians(-16), 0, 0), bevel=0.005, mat="ceramic")
    add_rounded_box("Screen", (0.32, 0.008, 0.20), (0, 0.135, 0.125), rot=(math.radians(-16), 0, 0), bevel=0.002, mat="screen_glow")


def build_vinyl_player():
    add_rounded_box("Plinth", (0.42, 0.34, 0.11), (0, 0, 0.055), bevel=0.015, mat="wood_main")
    add_cyl("Vinyl", 0.135, 0.135, 0.014, (-0.035, 0.0, 0.118), segs=26, bevel=0.003, mat="dark_detail")
    add_cyl("Label", 0.045, 0.045, 0.006, (-0.035, 0.0, 0.126), segs=18, mat="book_b")
    add_cyl("ArmBase", 0.024, 0.024, 0.03, (0.145, 0.10, 0.125), mat="metal_accent")
    add_rounded_box("ToneArm", (0.012, 0.19, 0.010), (0.115, 0.02, 0.140), rot=(0, 0, 0.32), bevel=0.003, mat="metal_accent")


def build_cozy_bed():
    # Wooden frame + slatted headboard + fluffy duvet + 2 plush pillows
    w, l = 1.66, 2.04
    for sx in (-w/2 + 0.06, w/2 - 0.06):
        for sy in (-l/2 + 0.06, l/2 - 0.06):
            add_cyl("Leg", 0.028, 0.036, 0.22, (sx, sy, 0.11), mat="wood_main")
    add_rounded_box("Frame", (w, l, 0.18), (0, 0, 0.26), bevel=0.025, mat="wood_main")
    add_rounded_box("Headboard", (w + 0.04, 0.09, 0.72), (0, l/2 - 0.03, 0.56), bevel=0.03, mat="wood_main")
    add_rounded_box("Mattress", (w - 0.10, l - 0.14, 0.22), (0, -0.02, 0.44), bevel=0.055, segments=3, mat="fabric_accent")
    # Fluffy duvet covering lower 70% of bed
    add_rounded_box("Duvet", (w - 0.04, l * 0.66, 0.24), (0, -l * 0.17, 0.47), bevel=0.08, segments=3, mat="fabric_main")
    # Folded top edge accent
    add_rounded_box("DuvetFold", (w - 0.05, 0.24, 0.08), (0, l * 0.10, 0.57), bevel=0.035, mat="fabric_accent")
    # Two pillows
    for sx in (-0.38, 0.38):
        add_rounded_box("Pillow", (0.64, 0.38, 0.15), (sx, l * 0.31, 0.60), rot=(math.radians(-14), 0, 0), bevel=0.065, segments=3, mat="fabric_accent")


def build_kitchen_counter():
    add_rounded_box("Base", (1.18, 0.62, 0.82), (0, 0.01, 0.41), bevel=0.016, mat="fabric_accent")
    add_rounded_box("Top", (1.22, 0.66, 0.06), (0, 0, 0.85), bevel=0.014, mat="wood_main")
    for sx in (-0.28, 0.28):
        add_rounded_box("Drawer", (0.52, 0.03, 0.16), (sx, -0.305, 0.69), bevel=0.010, mat="ceramic")
        add_rounded_box("Door", (0.52, 0.03, 0.48), (sx, -0.305, 0.32), bevel=0.010, mat="ceramic")
        add_rounded_box("HandleU", (0.12, 0.022, 0.018), (sx, -0.33, 0.69), bevel=0.006, mat="metal_accent")
        add_rounded_box("HandleL", (0.018, 0.022, 0.12), (sx * 0.22, -0.33, 0.45), bevel=0.006, mat="metal_accent")


def build_kitchen_sink():
    build_kitchen_counter()
    # Recessed basin & curved brass gooseneck faucet
    add_rounded_box("Basin", (0.58, 0.42, 0.035), (0, -0.02, 0.875), bevel=0.010, mat="glass")
    faucet_pts = [(0, 0.21, 0.88), (0, 0.21, 1.08), (0, 0.14, 1.15), (0, 0.05, 1.13), (0, 0.03, 1.06)]
    add_curve_tube("Faucet", faucet_pts, radius=0.015, mat="metal_accent")
    add_cyl("TapBase", 0.035, 0.035, 0.03, (0, 0.21, 0.89), mat="metal_accent")


def build_retro_fridge():
    add_rounded_box("Body", (0.76, 0.68, 1.66), (0, 0, 0.87), bevel=0.09, segments=3, mat="appliance_main")
    for sx in (-0.28, 0.28):
        for sy in (-0.24, 0.24):
            add_cyl("Foot", 0.03, 0.035, 0.06, (sx, sy, 0.03), mat="dark_detail")
    # Freezer & main door seam + chrome handles
    add_rounded_box("Seam", (0.70, 0.02, 0.018), (0, -0.34, 1.24), bevel=0.005, mat="dark_detail")
    add_rounded_box("HandleTop", (0.026, 0.045, 0.22), (-0.25, -0.365, 1.42), bevel=0.010, mat="metal_accent")
    add_rounded_box("HandleBot", (0.026, 0.045, 0.30), (-0.25, -0.365, 0.96), bevel=0.010, mat="metal_accent")


def build_kitchen_stove():
    add_rounded_box("Body", (0.82, 0.66, 0.86), (0, 0, 0.43), bevel=0.022, mat="ceramic")
    add_rounded_box("Cooktop", (0.82, 0.66, 0.04), (0, 0, 0.88), bevel=0.012, mat="dark_detail")
    for sx in (-0.20, 0.20):
        for sy in (-0.15, 0.15):
            add_cyl("Burner", 0.09, 0.09, 0.018, (sx, sy, 0.908), segs=18, mat="metal_accent")
    add_rounded_box("OvenWindow", (0.58, 0.03, 0.38), (0, -0.325, 0.42), bevel=0.012, mat="dark_detail")
    add_rounded_box("OvenHandle", (0.56, 0.035, 0.026), (0, -0.36, 0.67), bevel=0.010, mat="metal_accent")
    for i, sx in enumerate([-0.26, -0.09, 0.09, 0.26]):
        add_cyl(f"Dial{i}", 0.026, 0.026, 0.026, (sx, -0.34, 0.78), (math.pi / 2, 0, 0), mat="metal_accent")


def build_sectional_sofa():
    # L-shaped plush corner sectional sofa (2.10m x 1.58m)
    legs = [(-0.92, -0.32), (0.92, -0.32), (-0.92, 0.32), (0.92, 0.32), (-0.92, -1.08), (-0.28, -1.08)]
    for sx, sy in legs:
        add_cyl("Leg", 0.022, 0.032, 0.14, (sx, sy, 0.07), mat="wood_main")
    # Main horizontal base + cushions
    add_rounded_box("MainBase", (2.04, 0.78, 0.13), (0, 0.02, 0.19), bevel=0.03, mat="fabric_main")
    add_rounded_box("ChaiseBase", (0.76, 0.82, 0.13), (-0.64, -0.74, 0.19), bevel=0.03, mat="fabric_main")
    for sx in (-0.64, 0.0, 0.64):
        add_rounded_box("SeatCushion", (0.62, 0.68, 0.17), (sx, -0.04, 0.32), bevel=0.045, segments=3, mat="fabric_main")
    add_rounded_box("ChaiseCushion", (0.68, 0.78, 0.17), (-0.64, -0.75, 0.32), bevel=0.045, segments=3, mat="fabric_main")
    # Backrest & arms
    add_rounded_box("BackFrame", (2.04, 0.18, 0.56), (0, 0.33, 0.46), bevel=0.04, mat="fabric_main")
    for sx in (-0.62, 0.0, 0.62):
        add_rounded_box("BackCushion", (0.60, 0.17, 0.37), (sx, 0.22, 0.54), rot=(math.radians(-10), 0, 0), bevel=0.045, segments=3, mat="fabric_main")
    add_rounded_box("ArmR", (0.17, 0.80, 0.42), (0.94, 0.01, 0.38), bevel=0.045, segments=3, mat="fabric_main")
    add_rounded_box("ArmL", (0.17, 1.56, 0.42), (-0.96, -0.37, 0.38), bevel=0.045, segments=3, mat="fabric_main")
    # Three cozy accent pillows
    add_rounded_box("Pillow1", (0.28, 0.12, 0.28), (-0.70, 0.08, 0.50), rot=(math.radians(-16), math.radians(15), math.radians(-24)), bevel=0.04, segments=3, mat="fabric_accent")
    add_rounded_box("Pillow2", (0.26, 0.11, 0.26), (0.70, 0.08, 0.49), rot=(math.radians(-16), math.radians(-15), math.radians(24)), bevel=0.04, segments=3, mat="fabric_accent")
    add_rounded_box("Pillow3", (0.24, 0.11, 0.24), (-0.72, -0.35, 0.48), rot=(math.radians(8), math.radians(18), math.radians(78)), bevel=0.04, segments=3, mat="book_c")


def build_cozy_fireplace():
    # Warm hearth fireplace with wooden mantel & glowing fire embers
    add_rounded_box("Hearth", (1.42, 0.58, 0.10), (0, -0.04, 0.05), bevel=0.016, mat="ceramic")
    for sx in (-0.48, 0.48):
        add_rounded_box("Pillar", (0.34, 0.46, 0.73), (sx, 0.02, 0.465), bevel=0.016, mat="ceramic")
    add_rounded_box("Header", (1.30, 0.46, 0.25), (0, 0.02, 0.955), bevel=0.016, mat="ceramic")
    add_rounded_box("FireboxBack", (0.66, 0.08, 0.74), (0, 0.21, 0.47), bevel=0.010, mat="dark_detail")
    add_rounded_box("Mantel", (1.48, 0.54, 0.09), (0, 0.0, 1.13), bevel=0.018, mat="wood_main")
    # Logs & stylized glowing flames
    add_cyl("Log1", 0.045, 0.045, 0.44, (0, 0.02, 0.16), (0, math.radians(80), 0.22), mat="wood_dark")
    add_cyl("Log2", 0.042, 0.042, 0.42, (0.02, 0.05, 0.18), (0, math.radians(-78), -0.32), mat="wood_dark")
    add_sphere("FlameMain", 0.14, (0.9, 0.7, 1.45), (0, 0.02, 0.30), mat="fire_glow")
    add_sphere("FlameL", 0.09, (0.85, 0.65, 1.35), (-0.11, 0.03, 0.25), mat="lamp_bulb")
    add_sphere("FlameR", 0.085, (0.85, 0.65, 1.25), (0.11, 0.02, 0.24), mat="fire_glow")


def build_candle_trio():
    add_cyl("Tray", 0.15, 0.15, 0.022, (0, 0, 0.011), segs=24, bevel=0.006, mat="wood_main")
    candles = [(-0.055, 0.03, 0.17, 0.034), (0.055, 0.02, 0.13, 0.032), (0.0, -0.055, 0.10, 0.030)]
    for i, (cx, cy, ch, cr) in enumerate(candles):
        add_cyl(f"Wax{i}", cr, cr, ch, (cx, cy, 0.02 + ch / 2), segs=18, bevel=0.006, mat="ceramic")
        add_sphere(f"Flame{i}", 0.018, (0.7, 0.7, 1.6), (cx, cy, 0.025 + ch + 0.022), mat="lamp_bulb")


def build_cat_tree():
    # Cozy multi-level cat scratching tree & high nap perch!
    add_rounded_box("Base", (0.64, 0.64, 0.06), (0, 0, 0.03), bevel=0.016, mat="fabric_accent")
    add_cyl("PostMain", 0.055, 0.055, 0.96, (-0.12, 0.08, 0.54), segs=18, mat="wood_main")
    add_cyl("PostLow", 0.048, 0.048, 0.44, (0.16, -0.10, 0.28), segs=18, mat="wood_main")
    # Mid step platform
    add_rounded_box("MidStep", (0.36, 0.36, 0.05), (0.15, -0.08, 0.51), bevel=0.014, mat="fabric_main")
    # Cozy top padded cat bed perch (top surface at z = 1.06m!)
    add_cyl("TopPad", 0.27, 0.27, 0.055, (-0.12, 0.08, 1.04), segs=26, bevel=0.014, mat="fabric_accent")
    add_torus("TopRim", 0.25, 0.045, (-0.12, 0.08, 1.09), major_segs=26, mat="fabric_main")
    # Dangling toy ball
    add_cyl("ToyCord", 0.006, 0.006, 0.22, (0.06, -0.05, 0.92), mat="dark_detail")
    add_sphere("ToyBall", 0.035, (1, 1, 1), (0.06, -0.05, 0.80), mat="pot")


def build_fiddle_tree():
    # Tall lush indoor Fiddle Leaf Fig tree in woven basket
    add_cyl("Basket", 0.16, 0.21, 0.36, (0, 0, 0.18), segs=22, bevel=0.018, mat="rug_trim")
    add_torus("BasketRim", 0.21, 0.022, (0, 0, 0.35), major_segs=22, mat="wood_main")
    add_cyl("Soil", 0.19, 0.19, 0.03, (0, 0, 0.335), segs=18, mat="coffee_liquid")
    trunk_pts = [(0, 0, 0.32), (0.02, -0.02, 0.72), (-0.01, 0.01, 1.15), (0.01, 0.0, 1.48)]
    add_curve_tube("Trunk", trunk_pts, radius=0.024, mat="wood_dark")
    canopy = [
        (0.0, 0.0, 1.56, 0.26), (-0.18, -0.10, 1.42, 0.24), (0.19, -0.08, 1.44, 0.23),
        (-0.14, 0.16, 1.36, 0.24), (0.16, 0.15, 1.32, 0.22), (0.0, -0.22, 1.24, 0.21),
        (-0.22, 0.02, 1.18, 0.20), (0.20, 0.04, 1.16, 0.20), (0.02, 0.20, 1.14, 0.19),
    ]
    for i, (lx, ly, lz, r) in enumerate(canopy):
        add_sphere(f"Canopy{i}", r, (1.15, 1.05, 0.72), (lx, ly, lz), segs=14, rings=10, mat="plant_leaf")


def build_nightstand():
    for sx in (-0.21, 0.21):
        for sy in (-0.17, 0.17):
            add_cyl("Leg", 0.016, 0.024, 0.14, (sx, sy, 0.07), mat="wood_dark")
    add_rounded_box("Body", (0.52, 0.42, 0.44), (0, 0, 0.36), bevel=0.018, mat="wood_main")
    for idx, z in enumerate([0.26, 0.46]):
        add_rounded_box(f"Drawer{idx}", (0.44, 0.035, 0.16), (0, -0.205, z), bevel=0.010, mat="fabric_accent")
        add_sphere("Knob", 0.016, (1, 1, 1), (0, -0.232, z), mat="metal_accent")


def build_wardrobe():
    w, d, h = 1.16, 0.56, 1.96
    for sx in (-w/2 + 0.08, w/2 - 0.08):
        for sy in (-d/2 + 0.08, d/2 - 0.08):
            add_cyl("Leg", 0.024, 0.032, 0.12, (sx, sy, 0.06), mat="wood_dark")
    add_rounded_box("Body", (w, d, h - 0.16), (0, 0, 0.12 + (h - 0.16) / 2), bevel=0.024, mat="wood_main")
    add_rounded_box("Crown", (w + 0.05, d + 0.04, 0.055), (0, 0, h - 0.028), bevel=0.014, mat="wood_main")
    for sx in (-0.26, 0.26):
        add_rounded_box("Door", (0.50, 0.035, h - 0.28), (sx, -d/2 - 0.005, 0.16 + (h - 0.28) / 2), bevel=0.014, mat="fabric_accent")
        add_rounded_box("Handle", (0.022, 0.032, 0.22), (sx * 0.20, -d/2 - 0.035, 1.05), bevel=0.006, mat="metal_accent")


def build_kitchen_island():
    w, d, h = 1.44, 0.78, 0.88
    add_rounded_box("Body", (w - 0.08, d - 0.08, h - 0.08), (0, 0, (h - 0.08) / 2), bevel=0.018, mat="fabric_accent")
    add_rounded_box("Top", (w + 0.06, d + 0.06, 0.065), (0, 0, h - 0.032), bevel=0.016, mat="wood_main")
    for sx in (-0.34, 0.34):
        add_rounded_box("Drawer", (0.58, 0.03, 0.16), (sx, -d/2 + 0.035, 0.68), bevel=0.010, mat="ceramic")
        add_rounded_box("Handle", (0.14, 0.024, 0.018), (sx, -d/2 + 0.012, 0.68), bevel=0.006, mat="metal_accent")
    add_rounded_box("OpenShelf", (w - 0.20, d - 0.14, 0.035), (0, 0, 0.24), bevel=0.010, mat="wood_dark")


def build_smart_tv():
    # Sleek low-poly living room TV on splayed legs
    for sx in (-0.34, 0.34):
        add_cyl("LegF", 0.012, 0.014, 0.12, (sx, -0.04, 0.06), (math.radians(18), 0, 0), mat="dark_detail")
        add_cyl("LegB", 0.012, 0.014, 0.12, (sx, 0.04, 0.06), (math.radians(-18), 0, 0), mat="dark_detail")
    add_rounded_box("Bezel", (1.06, 0.055, 0.64), (0, 0, 0.42), bevel=0.014, mat="dark_detail")
    add_rounded_box("Screen", (0.98, 0.014, 0.56), (0, -0.028, 0.42), bevel=0.003, mat="screen_glow")


def build_hanging_plant():
    # Wall-mounted ceramic planter with cascading trailing vines
    add_rounded_box("Mount", (0.14, 0.04, 0.14), (0, 0.02, 0.28), bevel=0.008, mat="wood_main")
    add_cyl("Pot", 0.085, 0.115, 0.16, (0, -0.08, 0.22), segs=20, bevel=0.014, mat="ceramic")
    vines = [
        [(-0.07, -0.10, 0.28), (-0.14, -0.14, 0.14), (-0.16, -0.13, -0.08), (-0.12, -0.12, -0.26)],
        [(0.0, -0.12, 0.28), (0.02, -0.16, 0.10), (-0.02, -0.15, -0.14), (0.03, -0.14, -0.34)],
        [(0.07, -0.10, 0.28), (0.14, -0.14, 0.12), (0.16, -0.13, -0.10), (0.11, -0.12, -0.24)],
    ]
    for vi, pts in enumerate(vines):
        add_curve_tube(f"Vine{vi}", pts, radius=0.008, mat="plant_leaf")
        for pi, (lx, ly, lz) in enumerate(pts[1:]):
            add_sphere(f"VLeaf{vi}_{pi}", 0.048, (1.2, 0.85, 0.35), (lx, ly - 0.02, lz), rot=(0.4, 0.2, vi * 0.6), segs=10, rings=8, mat="plant_leaf")


# ==============================================================================
# WAVE 2 EXPANSION: FUN RUGS (TIGER/CHECKER/CLOUD), RADIATORS, BATHROOM & MORE
# ==============================================================================

def build_rug_tiger():
    """Cute stylized low-poly Tiger Rug (recolorable fur, stripes & cream accents)."""
    # Plush main oval tiger body
    add_cyl("Body", 0.56, 0.56, 0.022, (0, 0.04, 0.011), segs=24, mat="cat_fur")
    bpy.context.scene.objects["Body"].scale = (0.86, 1.24, 1.0)
    # Four splayed cozy rounded paws + cream toe pads
    paws = [
        (-0.46, -0.44, 0.45),
        (0.46, -0.44, -0.45),
        (-0.44, 0.48, -0.42),
        (0.44, 0.48, 0.42),
    ]
    for i, (px, py, rz) in enumerate(paws):
        add_rounded_box(f"Paw{i}", (0.24, 0.32, 0.018), (px, py, 0.009), rot=(0, 0, rz), bevel=0.007, mat="cat_fur")
        add_cyl(f"PawTip{i}", 0.125, 0.125, 0.020, (px * 1.18, py * 1.14, 0.0105), segs=14, mat="cat_fur")
        add_cyl(f"Pad{i}", 0.062, 0.062, 0.006, (px * 1.18, py * 1.14, 0.024), segs=12, mat="cat_accent")
    # Cute rounded tiger head at front (-Y)
    add_cyl("Head", 0.25, 0.25, 0.036, (0, -0.72, 0.018), segs=20, mat="cat_fur")
    # Ears
    for sx in (-0.17, 0.17):
        add_cyl(f"Ear{sx}", 0.075, 0.075, 0.030, (sx, -0.58, 0.018), segs=14, mat="cat_fur")
        add_cyl(f"EarIn{sx}", 0.042, 0.042, 0.010, (sx, -0.58, 0.031), segs=12, mat="cat_accent")
    # Cream cheeks, nose & friendly closed/cute eyes
    add_cyl("Muzzle", 0.11, 0.11, 0.016, (0, -0.82, 0.034), segs=16, mat="cat_accent")
    add_sphere("Nose", 0.036, (1.1, 0.85, 0.65), (0, -0.86, 0.046), mat="dark_detail")
    for sx in (-0.085, 0.085):
        add_sphere(f"Eye{sx}", 0.024, (1, 1, 0.7), (sx, -0.76, 0.040), mat="dark_detail")
    # Bold stylized tiger stripes across back (raised +0.004 so zero z-fighting!)
    stripes = [
        (-0.24, -0.24, 0.24, 0.055, 0.14),
        (0.24, -0.24, 0.24, 0.055, -0.14),
        (-0.28, 0.04, 0.28, 0.060, 0.05),
        (0.28, 0.04, 0.28, 0.060, -0.05),
        (-0.24, 0.32, 0.24, 0.055, -0.12),
        (0.24, 0.32, 0.24, 0.055, 0.12),
        (0.0, -0.64, 0.12, 0.036, 0.0),
    ]
    for i, (sx, sy, sw, sd, rz) in enumerate(stripes):
        add_rounded_box(f"Stripe{i}", (sw, sd, 0.008), (sx, sy, 0.024), rot=(0, 0, rz), bevel=0.003, mat="dark_detail")
    # Continuous curvy striped tail at back (+Y)
    tail_pts = [(0.0, 0.66), (0.04, 0.74), (0.10, 0.82), (0.18, 0.89), (0.27, 0.93), (0.36, 0.94)]
    for i, (tx, ty) in enumerate(tail_pts):
        add_cyl(f"Tail{i}", 0.056 - i * 0.003, 0.056 - i * 0.003, 0.020, (tx, ty, 0.010), segs=12, mat="dark_detail" if i % 2 == 1 else "cat_fur")


def build_rug_checker():
    """Trendy cozy tufted checkerboard rug."""
    add_rounded_box("Base", (2.10, 1.50, 0.016), (0, 0, 0.008), bevel=0.006, mat="rug_trim")
    cols, rows = 6, 4
    tw = 1.98 / cols
    td = 1.38 / rows
    for c in range(cols):
        for r in range(rows):
            cx = -0.99 + (c + 0.5) * tw
            cy = -0.69 + (r + 0.5) * td
            m = "rug_main" if (c + r) % 2 == 0 else "fabric_main"
            add_rounded_box(f"Tile_{c}_{r}", (tw - 0.012, td - 0.012, 0.010), (cx, cy, 0.018), bevel=0.003, mat=m)


def build_rug_cloud():
    """Adorable fluffy scalloped cloud rug for bedrooms & nurseries (staggered Z so zero coplanar z-fighting)."""
    puffs = [
        (0.0, 0.0, 0.54),
        (-0.48, 0.08, 0.38),
        (0.48, 0.06, 0.40),
        (-0.26, -0.30, 0.36),
        (0.26, -0.28, 0.36),
        (-0.24, 0.32, 0.34),
        (0.24, 0.30, 0.35),
    ]
    for i, (px, py, r) in enumerate(puffs):
        dz = i * 0.0012
        add_cyl(f"CloudBase{i}", r, r, 0.016, (px, py, 0.008 + dz), segs=22, mat="rug_trim")
        add_cyl(f"CloudTop{i}", r * 0.87, r * 0.87, 0.008, (px, py, 0.020 + dz), segs=22, mat="rug_main")


def build_radiator_vintage():
    """Classic cozy cast-iron ribbed heating radiator with brass valve."""
    fins = 9
    span = 0.94
    for i in range(fins):
        fx = -span / 2 + (i / (fins - 1)) * span
        # Ribbed column fin
        add_rounded_box(f"Fin{i}", (0.056, 0.14, 0.54), (fx, 0, 0.35), bevel=0.016, mat="ceramic")
        add_rounded_box(f"Groove{i}", (0.062, 0.03, 0.44), (fx, 0, 0.35), bevel=0.006, mat="ceramic")
    # Horizontal top & bottom connecting manifolds
    add_cyl("PipeTop", 0.032, 0.032, span + 0.06, (0, 0, 0.56), (0, math.pi / 2, 0), segs=12, mat="ceramic")
    add_cyl("PipeBot", 0.032, 0.032, span + 0.06, (0, 0, 0.14), (0, math.pi / 2, 0), segs=12, mat="ceramic")
    # Sturdy cast feet
    for sx in (-span / 2 + 0.04, span / 2 - 0.04):
        add_rounded_box(f"Foot{sx}", (0.06, 0.16, 0.09), (sx, 0, 0.045), bevel=0.012, mat="ceramic")
    # Brass side rotary thermostat valve & pipe
    add_cyl("ValveStem", 0.018, 0.018, 0.12, (span / 2 + 0.06, 0, 0.14), (0, math.pi / 2, 0), segs=10, mat="metal_accent")
    add_cyl("ValveDown", 0.016, 0.016, 0.15, (span / 2 + 0.10, 0, 0.075), (0, 0, 0), segs=10, mat="metal_accent")
    add_cyl("ValveKnob", 0.036, 0.036, 0.022, (span / 2 + 0.10, 0, 0.20), (0, 0, 0), segs=12, mat="metal_accent")


def build_radiator_modern():
    """Sleek minimalist flat panel wall radiator."""
    add_rounded_box("Panel", (1.06, 0.09, 0.56), (0, 0, 0.38), bevel=0.016, mat="ceramic")
    add_rounded_box("TopGrille", (1.02, 0.07, 0.02), (0, 0, 0.665), bevel=0.004, mat="metal_accent")
    for i in range(7):
        gx = -0.42 + i * 0.14
        add_rounded_box(f"Slit{i}", (0.012, 0.012, 0.48), (gx, -0.045, 0.38), bevel=0.002, mat="rug_trim")
    # Side thermostat knob
    add_cyl("Dial", 0.028, 0.028, 0.065, (0.56, 0, 0.18), (0, math.pi / 2, 0), segs=12, mat="metal_accent")
    for sx in (-0.34, 0.34):
        add_rounded_box(f"Bracket{sx}", (0.04, 0.06, 0.06), (sx, 0.06, 0.42), bevel=0.005, mat="metal_accent")


def build_clawfoot_tub():
    """Cozy deep clawfoot soaking bathtub with open rim, brass faucet & sparkling blue bathwater."""
    # Outer tub body & open hollow rim walls
    add_rounded_box("TubOuter", (1.56, 0.78, 0.46), (0, 0, 0.31), bevel=0.12, segments=3, mat="ceramic")
    # Raised outer lip around all 4 edges (non-overlapping corners so zero z-fighting!)
    add_rounded_box("RimFront", (1.64, 0.09, 0.08), (0, -0.37, 0.56), bevel=0.024, mat="ceramic")
    add_rounded_box("RimBack", (1.64, 0.09, 0.08), (0, 0.37, 0.56), bevel=0.024, mat="ceramic")
    add_rounded_box("RimLeft", (0.10, 0.65, 0.076), (-0.77, 0, 0.558), bevel=0.022, mat="ceramic")
    add_rounded_box("RimRight", (0.12, 0.65, 0.076), (0.76, 0, 0.558), bevel=0.022, mat="ceramic")
    # Warm glossy sky-blue bathwater inset visibly inside the open rim!
    add_rounded_box("Water", (1.42, 0.65, 0.04), (0, 0, 0.545), bevel=0.015, mat="glass")
    # Cute little bath bubbles
    for i, (bx, by, br) in enumerate([(-0.32, -0.08, 0.06), (-0.18, 0.10, 0.05), (0.10, -0.12, 0.055), (0.28, 0.06, 0.045)]):
        add_sphere(f"Bubble{i}", br, (1.1, 1.1, 0.65), (bx, by, 0.57), mat="ceramic")
    # Four warm brass claw feet
    for sx in (-0.56, 0.56):
        for sy in (-0.26, 0.26):
            add_sphere(f"Foot_{sx}_{sy}", 0.068, (1.1, 1.1, 0.9), (sx, sy, 0.062), mat="metal_accent")
    # Vintage brass curved faucet & twin taps at right end
    add_cyl("FaucetStem", 0.024, 0.024, 0.28, (0.72, 0, 0.72), segs=12, mat="metal_accent")
    add_cyl("FaucetSpout", 0.020, 0.020, 0.16, (0.64, 0, 0.83), (0, math.pi / 2, 0), segs=10, mat="metal_accent")
    for sy in (-0.10, 0.10):
        add_cyl(f"Tap{sy}", 0.022, 0.022, 0.06, (0.72, sy, 0.64), segs=10, mat="metal_accent")


def build_bathroom_vanity():
    """Warm wooden bathroom vanity sink cabinet with brass faucet & countertop."""
    add_rounded_box("Cabinet", (0.96, 0.52, 0.72), (0, 0, 0.42), bevel=0.018, mat="wood_main")
    for sx in (-0.42, 0.42):
        for sy in (-0.20, 0.20):
            add_cyl(f"Leg_{sx}_{sy}", 0.028, 0.022, 0.08, (sx, sy, 0.04), segs=10, mat="wood_dark")
    # Countertop + vessel ceramic basin
    add_rounded_box("Counter", (1.02, 0.56, 0.05), (0, 0, 0.805), bevel=0.012, mat="ceramic")
    add_cyl("BasinOuter", 0.22, 0.18, 0.11, (0, -0.02, 0.87), segs=20, mat="ceramic")
    add_cyl("BasinInner", 0.17, 0.15, 0.02, (0, -0.02, 0.92), segs=18, mat="glass")
    # Brass gooseneck faucet
    add_cyl("Faucet", 0.016, 0.016, 0.16, (0, 0.17, 0.91), segs=10, mat="metal_accent")
    add_cyl("Spout", 0.014, 0.014, 0.12, (0, 0.11, 0.98), (math.pi / 2, 0, 0), segs=10, mat="metal_accent")
    # Twin cabinet doors + brass knobs
    for sx in (-0.23, 0.23):
        add_rounded_box(f"Door{sx}", (0.42, 0.025, 0.58), (sx, -0.265, 0.42), bevel=0.008, mat="wood_dark")
        add_sphere(f"Knob{sx}", 0.022, (1, 1, 1), (sx * 0.28, -0.29, 0.46), mat="metal_accent")


def build_toilet_cozy():
    """Clean low-poly ceramic bathroom toilet with brass flush handle."""
    add_cyl("Pedestal", 0.16, 0.19, 0.24, (0, -0.04, 0.12), segs=16, mat="ceramic")
    add_cyl("Bowl", 0.22, 0.17, 0.18, (0, -0.08, 0.32), segs=20, mat="ceramic")
    add_cyl("Lid", 0.22, 0.22, 0.035, (0, -0.08, 0.425), segs=20, mat="ceramic")
    add_rounded_box("Tank", (0.40, 0.20, 0.44), (0, 0.18, 0.56), bevel=0.03, mat="ceramic")
    add_rounded_box("TankLid", (0.43, 0.22, 0.04), (0, 0.18, 0.79), bevel=0.014, mat="ceramic")
    add_rounded_box("Flush", (0.07, 0.02, 0.02), (-0.22, 0.10, 0.72), bevel=0.005, mat="metal_accent")


def build_canopy_bed():
    """Four-poster wooden canopy bed with soft draped frame & cozy duvet."""
    # Frame + headboard
    add_rounded_box("Base", (1.68, 2.04, 0.24), (0, 0, 0.24), bevel=0.025, mat="wood_main")
    add_rounded_box("Headboard", (1.68, 0.09, 0.88), (0, 0.98, 0.68), bevel=0.025, mat="wood_main")
    # Four tall corner canopy posts + top canopy rails
    for sx in (-0.80, 0.80):
        for sy in (-0.98, 0.98):
            add_cyl(f"Post_{sx}_{sy}", 0.042, 0.045, 2.02, (sx, sy, 1.01), segs=10, mat="wood_main")
    add_rounded_box("RailF", (1.66, 0.06, 0.06), (0, -0.98, 2.00), bevel=0.012, mat="wood_main")
    add_rounded_box("RailB", (1.66, 0.06, 0.06), (0, 0.98, 2.00), bevel=0.012, mat="wood_main")
    add_rounded_box("RailL", (0.06, 2.02, 0.06), (-0.80, 0, 2.00), bevel=0.012, mat="wood_main")
    add_rounded_box("RailR", (0.06, 2.02, 0.06), (0.80, 0, 2.00), bevel=0.012, mat="wood_main")
    # Soft draped canopy valance & corner curtains
    add_rounded_box("CanopyTop", (1.56, 1.90, 0.025), (0, 0, 2.03), bevel=0.008, mat="fabric_accent")
    for sx in (-0.75, 0.75):
        for sy in (-0.93, 0.93):
            add_cyl(f"Drape_{sx}_{sy}", 0.085, 0.11, 1.56, (sx, sy, 1.20), segs=10, mat="fabric_accent")
    # Mattress, folded duvet & two plump pillows
    add_rounded_box("Mattress", (1.56, 1.92, 0.22), (0, 0, 0.46), bevel=0.05, mat="fabric_accent")
    add_rounded_box("Duvet", (1.60, 1.38, 0.24), (0, -0.26, 0.49), bevel=0.06, mat="fabric_main")
    for sx in (-0.38, 0.38):
        add_rounded_box(f"Pillow{sx}", (0.62, 0.38, 0.16), (sx, 0.68, 0.64), rot=(0.14, 0, 0), bevel=0.06, mat="fabric_accent")


def build_baby_crib():
    """Sweet slatted wooden baby crib with cozy quilted blanket."""
    w, d = 1.24, 0.72
    add_rounded_box("Floor", (w - 0.06, d - 0.06, 0.05), (0, 0, 0.28), bevel=0.01, mat="wood_main")
    for sx in (-w/2 + 0.03, w/2 - 0.03):
        for sy in (-d/2 + 0.03, d/2 - 0.03):
            add_cyl(f"Post_{sx}_{sy}", 0.028, 0.028, 0.92, (sx, sy, 0.46), segs=10, mat="wood_main")
    # Top & bottom horizontal crib rails
    for rz in (0.30, 0.90):
        for sy in (-d/2 + 0.03, d/2 - 0.03):
            add_rounded_box(f"RailX_{rz}_{sy}", (w, 0.04, 0.04), (0, sy, rz), bevel=0.01, mat="wood_main")
        for sx in (-w/2 + 0.03, w/2 - 0.03):
            add_rounded_box(f"RailY_{rz}_{sx}", (0.04, d, 0.04), (sx, 0, rz), bevel=0.01, mat="wood_main")
    # Vertical crib slats
    for i in range(9):
        sx = -w/2 + 0.14 + i * ((w - 0.28) / 8)
        for sy in (-d/2 + 0.03, d/2 - 0.03):
            add_cyl(f"SlatX_{i}_{sy}", 0.012, 0.012, 0.58, (sx, sy, 0.60), segs=8, mat="wood_main")
    for i in range(4):
        sy = -d/2 + 0.14 + i * ((d - 0.28) / 3)
        for sx in (-w/2 + 0.03, w/2 - 0.03):
            add_cyl(f"SlatY_{i}_{sx}", 0.012, 0.012, 0.58, (sx, sy, 0.60), segs=8, mat="wood_main")
    # Soft mattress, blanket & tiny pillow
    add_rounded_box("Mattress", (w - 0.10, d - 0.10, 0.12), (0, 0, 0.36), bevel=0.03, mat="fabric_accent")
    add_rounded_box("Blanket", (0.76, d - 0.12, 0.13), (0.16, 0, 0.38), bevel=0.035, mat="fabric_main")
    add_rounded_box("Pillow", (0.24, 0.38, 0.09), (-0.38, 0, 0.45), bevel=0.035, mat="fabric_accent")


def build_rocking_chair():
    """Cozy wooden rocking chair with curved runners & plush cushion."""
    # Curved rocker runners
    for sx in (-0.28, 0.28):
        add_rounded_box(f"Runner{sx}", (0.045, 0.88, 0.045), (sx, 0, 0.035), bevel=0.014, mat="wood_main")
        add_cyl(f"LegF{sx}", 0.022, 0.022, 0.38, (sx, -0.22, 0.23), rot=(0.12, 0, 0), segs=8, mat="wood_main")
        add_cyl(f"LegB{sx}", 0.022, 0.022, 0.40, (sx, 0.24, 0.24), rot=(-0.15, 0, 0), segs=8, mat="wood_main")
        add_rounded_box(f"Arm{sx}", (0.055, 0.48, 0.04), (sx, -0.02, 0.60), bevel=0.012, mat="wood_main")
        add_cyl(f"ArmPost{sx}", 0.018, 0.018, 0.18, (sx, -0.20, 0.50), segs=8, mat="wood_main")
    # Seat & angled slatted backrest
    add_rounded_box("SeatWood", (0.58, 0.52, 0.05), (0, 0, 0.41), bevel=0.015, mat="wood_main")
    add_rounded_box("SeatPad", (0.52, 0.46, 0.09), (0, -0.01, 0.47), bevel=0.03, mat="fabric_main")
    add_rounded_box("BackTop", (0.58, 0.05, 0.11), (0, 0.30, 0.94), rot=(-0.16, 0, 0), bevel=0.018, mat="wood_main")
    for sx in (-0.24, -0.12, 0.0, 0.12, 0.24):
        add_cyl(f"Spindle{sx}", 0.014, 0.014, 0.50, (sx, 0.27, 0.68), rot=(-0.16, 0, 0), segs=8, mat="wood_main")


def build_desk_chair():
    """Cozy ergonomic swivel desk / gaming chair on 5-star caster base."""
    # 5-star base + gas lift
    add_cyl("Stem", 0.032, 0.035, 0.36, (0, 0, 0.24), segs=12, mat="dark_detail")
    for i in range(5):
        ang = i * (math.pi * 2 / 5)
        lx = math.cos(ang) * 0.15
        ly = math.sin(ang) * 0.15
        add_rounded_box(f"Spoke{i}", (0.30, 0.042, 0.032), (lx, ly, 0.075), rot=(0, 0, ang), bevel=0.01, mat="dark_detail")
        add_sphere(f"Wheel{i}", 0.034, (1, 1, 1), (math.cos(ang) * 0.28, math.sin(ang) * 0.28, 0.034), mat="dark_detail")
    # Cushioned seat, curved backrest & armrests
    add_rounded_box("Seat", (0.54, 0.50, 0.10), (0, 0, 0.45), bevel=0.035, mat="fabric_main")
    add_rounded_box("Back", (0.50, 0.10, 0.56), (0, 0.23, 0.74), rot=(-0.12, 0, 0), bevel=0.038, mat="fabric_main")
    add_rounded_box("HeadPad", (0.30, 0.07, 0.14), (0, 0.20, 0.94), rot=(-0.12, 0, 0), bevel=0.03, mat="fabric_accent")
    for sx in (-0.29, 0.29):
        add_rounded_box(f"Arm{sx}", (0.055, 0.34, 0.04), (sx, 0.02, 0.64), bevel=0.014, mat="dark_detail")
        add_rounded_box(f"ArmPost{sx}", (0.04, 0.05, 0.20), (sx, 0.04, 0.54), bevel=0.01, mat="dark_detail")


def build_piano_upright():
    """Classic cozy upright piano with keys, brass pedals & matching bench."""
    # Main piano cabinet
    add_rounded_box("Body", (1.38, 0.44, 1.14), (0, 0.14, 0.57), bevel=0.022, mat="wood_dark")
    add_rounded_box("TopLid", (1.42, 0.48, 0.045), (0, 0.14, 1.15), bevel=0.012, mat="wood_main")
    # Keybed shelf + white & black keys
    add_rounded_box("Keybed", (1.36, 0.26, 0.08), (0, -0.14, 0.70), bevel=0.014, mat="wood_dark")
    add_rounded_box("WhiteKeys", (1.22, 0.18, 0.035), (0, -0.15, 0.755), bevel=0.005, mat="ceramic")
    for i in range(14):
        if i % 7 in (2, 6):
            continue
        kx = -0.54 + i * 0.082
        add_rounded_box(f"BKey{i}", (0.038, 0.11, 0.025), (kx, -0.11, 0.78), bevel=0.004, mat="dark_detail")
    # Sheet music stand + sheet
    add_rounded_box("Stand", (0.48, 0.02, 0.22), (0, -0.09, 0.92), rot=(-0.18, 0, 0), bevel=0.004, mat="wood_main")
    add_rounded_box("Sheet", (0.36, 0.012, 0.22), (0, -0.105, 0.94), rot=(-0.18, 0, 0), bevel=0.002, mat="ceramic")
    # Three brass pedals
    for sx in (-0.11, 0.0, 0.11):
        add_rounded_box(f"Pedal{sx}", (0.042, 0.10, 0.022), (sx, -0.10, 0.045), bevel=0.006, mat="metal_accent")
    # Matching cozy piano bench tucked in front
    add_rounded_box("BenchSeat", (0.68, 0.34, 0.07), (0, -0.46, 0.46), bevel=0.02, mat="fabric_main")
    for sx in (-0.28, 0.28):
        for sy in (-0.58, -0.34):
            add_cyl(f"BLeg_{sx}_{sy}", 0.022, 0.018, 0.44, (sx, sy, 0.22), segs=8, mat="wood_dark")


def build_pet_bed():
    """Plush bolstered round pet bed — Cozy Cat's favorite napping spot!"""
    add_torus("Bolster", 0.27, 0.095, (0, 0, 0.095), major_segs=26, minor_segs=14, mat="fabric_main")
    add_cyl("Cushion", 0.25, 0.25, 0.08, (0, 0, 0.045), segs=22, mat="fabric_accent")


def build_espresso_machine():
    """Cute retro countertop espresso machine with portafilter & cup."""
    add_rounded_box("Base", (0.30, 0.28, 0.045), (0, 0, 0.022), bevel=0.01, mat="metal_accent")
    add_rounded_box("Body", (0.28, 0.18, 0.34), (0, 0.04, 0.20), bevel=0.028, mat="appliance_main")
    add_rounded_box("TopHead", (0.28, 0.26, 0.09), (0, 0.0, 0.34), bevel=0.022, mat="appliance_main")
    # Portafilter + handle
    add_cyl("Filter", 0.042, 0.036, 0.04, (0, -0.06, 0.26), segs=12, mat="metal_accent")
    add_cyl("Handle", 0.012, 0.014, 0.13, (0, -0.14, 0.26), (math.pi / 2, 0, 0), segs=8, mat="wood_dark")
    # Pressure dial
    add_cyl("Dial", 0.032, 0.032, 0.014, (0, -0.132, 0.34), (math.pi / 2, 0, 0), segs=14, mat="ceramic")
    # Little espresso cup on drip tray
    add_cyl("Cup", 0.032, 0.026, 0.055, (0, -0.06, 0.072), segs=12, mat="ceramic")
    add_cyl("Coffee", 0.028, 0.028, 0.008, (0, -0.06, 0.098), segs=12, mat="coffee_liquid")


# ==============================================================================
# WAVE 3 EXPANSION: COMPUTERS, OFFICE DESK/CHAIR, KITCHEN DINER APPLIANCES
# ==============================================================================

def build_computer_desk():
    """Generous modern L-shaped computer desk with oak top, dark steel frame & side shelf."""
    # Main wide desk surface (along X) + side return wing (forward-right along -Y)
    add_rounded_box("MainTop", (1.62, 0.72, 0.048), (-0.04, 0.24, 0.745), bevel=0.012, mat="wood_main")
    add_rounded_box("ReturnTop", (0.64, 0.76, 0.046), (0.45, -0.46, 0.743), bevel=0.012, mat="wood_main")
    # Cable grommet accent
    add_cyl("Grommet", 0.036, 0.036, 0.01, (0.0, 0.48, 0.770), segs=14, mat="dark_detail")
    # Sleek matte dark steel legs & crossbars
    legs = [(-0.80, 0.54), (-0.80, -0.06), (0.72, 0.54), (0.72, -0.78), (0.18, -0.78)]
    for i, (lx, ly) in enumerate(legs):
        add_rounded_box(f"Leg{i}", (0.045, 0.045, 0.72), (lx, ly, 0.36), bevel=0.008, mat="dark_detail")
    # Modesty / stability bars
    add_rounded_box("BarBack", (1.52, 0.03, 0.04), (-0.04, 0.54, 0.22), bevel=0.006, mat="dark_detail")
    add_rounded_box("BarSide", (0.03, 0.60, 0.04), (-0.80, 0.24, 0.14), bevel=0.006, mat="dark_detail")
    # Under-desk side PC shelf on return wing
    add_rounded_box("SideShelf", (0.52, 0.56, 0.03), (0.45, -0.46, 0.22), bevel=0.008, mat="wood_dark")


def build_desktop_pc():
    """Desktop PC & Ultrawide Monitor Setup with mini tower, keyboard & mouse on desk mat."""
    # Soft desk mat
    add_rounded_box("DeskMat", (0.76, 0.34, 0.006), (-0.08, -0.06, 0.003), bevel=0.002, mat="dark_detail")
    # Ultrawide monitor stand + bezel + glowing screen
    add_rounded_box("StandBase", (0.24, 0.16, 0.014), (-0.08, 0.08, 0.007), bevel=0.005, mat="dark_detail")
    add_rounded_box("StandNeck", (0.045, 0.035, 0.22), (-0.08, 0.12, 0.12), bevel=0.006, mat="dark_detail")
    add_rounded_box("MonBezel", (0.68, 0.032, 0.34), (-0.08, 0.09, 0.31), bevel=0.008, mat="dark_detail")
    add_rounded_box("MonScreen", (0.63, 0.010, 0.29), (-0.08, 0.071, 0.31), bevel=0.002, mat="screen_glow")
    # Sleek mini PC tower on right with subtle accent strip
    add_rounded_box("Tower", (0.20, 0.38, 0.40), (0.42, 0.04, 0.20), bevel=0.016, mat="dark_detail")
    add_rounded_box("TowerGlass", (0.012, 0.30, 0.32), (0.318, 0.04, 0.20), bevel=0.004, mat="glass")
    add_rounded_box("TowerGlow", (0.018, 0.016, 0.30), (0.37, -0.152, 0.20), bevel=0.004, mat="screen_glow")
    # Mechanical keyboard + mouse
    add_rounded_box("Keyboard", (0.34, 0.12, 0.018), (-0.12, -0.10, 0.015), rot=(0.06, 0, 0), bevel=0.005, mat="ceramic")
    add_rounded_box("KeyCaps", (0.31, 0.09, 0.008), (-0.12, -0.10, 0.025), rot=(0.06, 0, 0), bevel=0.002, mat="fabric_main")
    add_rounded_box("Mouse", (0.06, 0.10, 0.022), (0.14, -0.10, 0.016), bevel=0.010, mat="ceramic")


def build_dual_monitor():
    """Twin angled widescreen monitors on sleek dual arm + keyboard & mouse."""
    add_rounded_box("DeskMat", (0.86, 0.34, 0.006), (0, -0.08, 0.003), bevel=0.002, mat="dark_detail")
    add_rounded_box("Base", (0.22, 0.14, 0.015), (0, 0.10, 0.008), bevel=0.005, mat="dark_detail")
    add_cyl("Pole", 0.020, 0.022, 0.30, (0, 0.12, 0.15), segs=10, mat="dark_detail")
    # Left & right angled displays
    for sx, yaw in ((-0.26, 0.16), (0.26, -0.16)):
        add_rounded_box(f"Bezel{sx}", (0.48, 0.028, 0.30), (sx, 0.08, 0.30), rot=(0, 0, yaw), bevel=0.007, mat="dark_detail")
        dx = math.sin(yaw) * 0.018
        dy = -math.cos(yaw) * 0.018
        add_rounded_box(f"Screen{sx}", (0.44, 0.008, 0.26), (sx + dx, 0.08 + dy, 0.30), rot=(0, 0, yaw), bevel=0.002, mat="screen_glow")
    # Keyboard & mouse
    add_rounded_box("Keyboard", (0.36, 0.12, 0.018), (-0.05, -0.11, 0.015), rot=(0.06, 0, 0), bevel=0.005, mat="ceramic")
    add_rounded_box("Mouse", (0.06, 0.10, 0.022), (0.22, -0.11, 0.016), bevel=0.010, mat="ceramic")


def build_gaming_chair():
    """Pro high-back bolstered computer / gaming chair with lumbar & head cushions."""
    add_cyl("Stem", 0.034, 0.038, 0.35, (0, 0, 0.24), segs=12, mat="dark_detail")
    for i in range(5):
        ang = i * (math.pi * 2 / 5)
        add_rounded_box(f"Spoke{i}", (0.33, 0.044, 0.032), (math.cos(ang) * 0.16, math.sin(ang) * 0.16, 0.075), rot=(0, 0, ang), bevel=0.01, mat="dark_detail")
        add_sphere(f"Wheel{i}", 0.036, (1, 1, 1), (math.cos(ang) * 0.30, math.sin(ang) * 0.30, 0.036), mat="dark_detail")
    # Deep bolstered bucket seat
    add_rounded_box("Seat", (0.56, 0.54, 0.11), (0, 0, 0.45), bevel=0.038, mat="fabric_main")
    for sx in (-0.25, 0.25):
        add_rounded_box(f"SeatWing{sx}", (0.08, 0.48, 0.13), (sx, 0.01, 0.48), bevel=0.025, mat="fabric_accent")
    # Tall racing backrest + side bolsters + lumbar & neck pillows
    add_rounded_box("Back", (0.50, 0.10, 0.78), (0, 0.24, 0.86), rot=(-0.10, 0, 0), bevel=0.04, mat="fabric_main")
    for sx in (-0.23, 0.23):
        add_rounded_box(f"BackWing{sx}", (0.08, 0.12, 0.68), (sx, 0.20, 0.84), rot=(-0.10, 0, 0), bevel=0.028, mat="fabric_accent")
    add_rounded_box("Lumbar", (0.34, 0.075, 0.14), (0, 0.18, 0.60), rot=(-0.10, 0, 0), bevel=0.032, mat="dark_detail")
    add_rounded_box("HeadPillow", (0.28, 0.075, 0.14), (0, 0.22, 1.14), rot=(-0.10, 0, 0), bevel=0.032, mat="dark_detail")
    # T-armrests
    for sx in (-0.31, 0.31):
        add_rounded_box(f"Arm{sx}", (0.07, 0.34, 0.042), (sx, 0.02, 0.65), bevel=0.014, mat="dark_detail")
        add_rounded_box(f"ArmPost{sx}", (0.042, 0.055, 0.20), (sx, 0.04, 0.55), bevel=0.01, mat="dark_detail")


def build_printer_desk():
    """Compact home office printer with paper tray & printed sheet."""
    add_rounded_box("Body", (0.44, 0.34, 0.20), (0, 0, 0.10), bevel=0.022, mat="ceramic")
    add_rounded_box("TopLid", (0.42, 0.30, 0.03), (0, 0.01, 0.21), bevel=0.008, mat="dark_detail")
    add_rounded_box("PaperIn", (0.24, 0.02, 0.16), (0, 0.14, 0.25), rot=(-0.22, 0, 0), bevel=0.003, mat="fabric_accent")
    add_rounded_box("PaperOut", (0.24, 0.14, 0.010), (0, -0.18, 0.07), bevel=0.002, mat="fabric_accent")
    add_rounded_box("Panel", (0.12, 0.02, 0.045), (0.14, -0.172, 0.15), bevel=0.004, mat="screen_glow")


def build_desk_lamp():
    """Articulated architect task lamp with glowing warm bulb."""
    add_cyl("Base", 0.095, 0.105, 0.026, (0, 0, 0.013), segs=18, mat="metal_accent")
    add_cyl("ArmLow", 0.012, 0.012, 0.28, (0, 0.04, 0.14), rot=(-0.25, 0, 0), segs=8, mat="metal_accent")
    add_cyl("ArmHigh", 0.011, 0.011, 0.26, (0, 0.01, 0.35), rot=(0.45, 0, 0), segs=8, mat="metal_accent")
    add_cyl("Shade", 0.032, 0.082, 0.11, (0, -0.07, 0.40), rot=(0.35, 0, 0), segs=16, mat="fabric_main")
    add_sphere("Bulb", 0.036, (1, 1, 1), (0, -0.09, 0.365), mat="lamp_bulb")


def build_dining_table_round():
    """Cozy round wooden bistro dining table with splayed mid-century legs."""
    add_cyl("Top", 0.62, 0.62, 0.055, (0, 0, 0.735), segs=28, mat="wood_main")
    add_cyl("Apron", 0.44, 0.44, 0.06, (0, 0, 0.69), segs=22, mat="wood_dark")
    for i in range(4):
        ang = i * (math.pi / 2) + math.pi / 4
        lx = math.cos(ang) * 0.36
        ly = math.sin(ang) * 0.36
        add_cyl(f"Leg{i}", 0.024, 0.034, 0.72, (lx, ly, 0.36), rot=(-math.sin(ang) * 0.12, math.cos(ang) * 0.12, 0), segs=10, mat="wood_main")


def build_bar_stool():
    """Tall wooden & cushioned kitchen island bar stool with brass footrest ring."""
    add_cyl("Seat", 0.19, 0.18, 0.075, (0, 0, 0.64), segs=20, mat="fabric_main")
    add_cyl("SeatRim", 0.185, 0.185, 0.03, (0, 0, 0.60), segs=20, mat="wood_main")
    for i in range(4):
        ang = i * (math.pi / 2) + math.pi / 4
        lx = math.cos(ang) * 0.15
        ly = math.sin(ang) * 0.15
        add_cyl(f"Leg{i}", 0.017, 0.022, 0.60, (lx, ly, 0.30), rot=(-math.sin(ang) * 0.10, math.cos(ang) * 0.10, 0), segs=8, mat="wood_main")
    add_torus("FootRing", 0.155, 0.012, (0, 0, 0.22), major_segs=20, minor_segs=8, mat="metal_accent")


def build_microwave_retro():
    """Cute pastel retro countertop microwave with glass door & chrome handle."""
    add_rounded_box("Body", (0.48, 0.32, 0.29), (0, 0, 0.155), bevel=0.028, mat="appliance_main")
    for sx in (-0.18, 0.18):
        for sy in (-0.11, 0.11):
            add_cyl(f"Foot_{sx}_{sy}", 0.022, 0.022, 0.02, (sx, sy, 0.01), segs=10, mat="dark_detail")
    add_rounded_box("DoorFrame", (0.31, 0.018, 0.22), (-0.055, -0.158, 0.155), bevel=0.012, mat="ceramic")
    add_rounded_box("DoorGlass", (0.25, 0.010, 0.16), (-0.055, -0.166, 0.155), bevel=0.004, mat="dark_detail")
    add_rounded_box("Handle", (0.022, 0.032, 0.16), (0.085, -0.178, 0.155), bevel=0.008, mat="metal_accent")
    for sz in (0.19, 0.12):
        add_cyl(f"Dial{sz}", 0.024, 0.024, 0.022, (0.175, -0.162, sz), (math.pi / 2, 0, 0), segs=12, mat="metal_accent")


def build_toaster_retro():
    """Cute pastel 2-slice retro toaster with golden toast slices peeking out!"""
    add_rounded_box("Body", (0.26, 0.17, 0.18), (0, 0, 0.095), bevel=0.035, mat="appliance_main")
    add_rounded_box("Base", (0.27, 0.18, 0.022), (0, 0, 0.011), bevel=0.008, mat="metal_accent")
    for sy in (-0.035, 0.035):
        add_rounded_box(f"Slot{sy}", (0.17, 0.026, 0.010), (0, sy, 0.184), bevel=0.002, mat="dark_detail")
        add_rounded_box(f"Toast{sy}", (0.14, 0.018, 0.075), (0, sy, 0.210), bevel=0.007, mat="wood_main")
    add_rounded_box("Lever", (0.035, 0.026, 0.018), (0.145, 0, 0.13), bevel=0.006, mat="metal_accent")


def build_golden_puppy():
    """Dual-pose Golden Puppy: PuppyActiveModel (standing/trotting/wagging) + PuppySleepModel (curled up napping!)"""
    active_root = add_empty("PuppyActiveModel", (0.0, 0.0, 0.0))
    torso = add_empty("PuppyTorso", (0.0, 0.0, 0.195), parent=active_root)

    body = add_sphere("PBody", 0.132, (0.94, 1.48, 0.88), (0.0, 0.0, 0.0), segs=20, rings=14, mat="cat_fur")
    body.parent = torso
    chest = add_sphere("PChest", 0.102, (0.90, 1.05, 0.80), (0.0, -0.075, -0.015), segs=16, rings=10, mat="cat_accent")
    chest.parent = torso

    # Cute colored dog collar + gold name tag!
    collar = add_torus("PCollar", 0.090, 0.018, (0.0, -0.145, 0.042), rot=(math.radians(52), 0, 0), major_segs=18, mat="fabric_main")
    collar.parent = torso
    tag = add_sphere("PCollarTag", 0.018, (1.0, 0.5, 1.0), (0.0, -0.212, -0.022), segs=10, rings=8, mat="metal_accent")
    tag.parent = torso

    # Head pivot (-Y forward -> +Z in Three.js)
    head = add_empty("PuppyHead", (0.0, -0.175, 0.088), parent=torso)
    skull = add_sphere("PSkull", 0.098, (1.02, 1.04, 0.94), (0.0, -0.02, 0.025), segs=18, rings=12, mat="cat_fur")
    skull.parent = head
    snout = add_sphere("PSnout", 0.056, (0.94, 1.24, 0.78), (0.0, -0.115, -0.008), segs=14, rings=10, mat="cat_accent")
    snout.parent = head
    nose = add_sphere("PNose", 0.020, (1.15, 0.85, 0.90), (0.0, -0.168, 0.010), segs=10, rings=8, mat="dark_detail")
    nose.parent = head
    tongue = add_sphere("PTongue", 0.016, (0.9, 0.55, 1.25), (0.0, -0.145, -0.042), segs=10, rings=8, mat="pot")
    tongue.parent = head

    # Adorable floppy puppy ears!
    for ename, sx in (("PuppyEarL", -0.082), ("PuppyEarR", 0.082)):
        ear_piv = add_empty(ename, (sx, -0.01, 0.068), parent=head)
        ear = add_sphere(
            f"{ename}Mesh",
            0.042,
            (0.45, 0.85, 1.55),
            (0.014 if sx > 0 else -0.014, 0.0, -0.045),
            rot=(0.12, math.radians(18 if sx > 0 else -18), 0),
            segs=12,
            rings=10,
            mat="wood_main",
        )
        ear.parent = ear_piv

    for sx in (-0.038, 0.038):
        eo = add_sphere("PEye", 0.014, (1.0, 0.7, 1.1), (sx, -0.112, 0.042), segs=10, rings=8, mat="dark_detail")
        eo.parent = head

    leg_defs = [
        ("PuppyLegFL", (-0.072, -0.105, -0.032)),
        ("PuppyLegFR", (0.072, -0.105, -0.032)),
        ("PuppyLegBL", (-0.074, 0.108, -0.032)),
        ("PuppyLegBR", (0.074, 0.108, -0.032)),
    ]
    for lname, lpos in leg_defs:
        lpiv = add_empty(lname, lpos, parent=torso)
        limb = add_cyl(f"{lname}Upper", 0.028, 0.032, 0.135, (0.0, 0.0, -0.068), segs=12, bevel=0.006, mat="cat_fur")
        limb.parent = lpiv
        paw = add_sphere(f"{lname}Paw", 0.032, (0.98, 1.22, 0.72), (0.0, -0.012, -0.142), segs=12, rings=8, mat="cat_accent")
        paw.parent = lpiv

    tail_base = add_empty("PuppyTailBase", (0.0, 0.168, 0.035), parent=torso)
    tail_pts = [(0.0, 0.0, 0.0), (0.0, 0.075, 0.065), (0.0, 0.125, 0.145)]
    tail_mesh = add_curve_tube("PTailMesh", tail_pts, radius=0.028, mat="cat_fur")
    tail_mesh.parent = tail_base
    tail_tip = add_sphere("PTailTip", 0.028, (1, 1, 1), (0.0, 0.125, 0.145), segs=12, rings=8, mat="cat_accent")
    tail_tip.parent = tail_base

    # Curled-up sleeping puppy pose!
    sleep_root = add_empty("PuppySleepModel", (0.0, 0.0, 0.0))
    s_body = add_sphere("PSleepBody", 0.165, (1.20, 1.05, 0.62), (0.02, 0.02, 0.095), segs=22, rings=14, mat="cat_fur")
    s_body.parent = sleep_root
    s_head = add_sphere("PSleepHead", 0.095, (1.05, 1.02, 0.85), (-0.11, -0.105, 0.135), segs=18, rings=12, mat="cat_fur")
    s_head.parent = sleep_root
    s_snout = add_sphere("PSleepSnout", 0.052, (0.96, 1.22, 0.72), (-0.125, -0.185, 0.118), segs=14, rings=10, mat="cat_accent")
    s_snout.parent = sleep_root
    s_nose = add_sphere("PSleepNose", 0.018, (1.1, 0.85, 0.9), (-0.125, -0.232, 0.126), segs=10, rings=8, mat="dark_detail")
    s_nose.parent = sleep_root
    for sx in (-0.072, 0.062):
        s_ear = add_sphere("PSleepEar", 0.038, (0.5, 0.9, 1.35), (-0.11 + sx, -0.10, 0.115), segs=10, rings=8, mat="wood_main")
        s_ear.parent = sleep_root
    for sx in (-0.034, 0.028):
        s_eye = add_rounded_box("PSleepEye", (0.024, 0.012, 0.008), (-0.115 + sx, -0.192, 0.155), bevel=0.003, mat="dark_detail")
        s_eye.parent = sleep_root
    s_collar = add_torus("PSleepCollar", 0.088, 0.016, (-0.06, -0.06, 0.12), rot=(math.radians(40), 0, math.radians(-30)), major_segs=16, mat="fabric_main")
    s_collar.parent = sleep_root
    s_tail = add_curve_tube("PSleepTail", [(0.15, 0.08, 0.05), (0.21, -0.02, 0.05), (0.14, -0.14, 0.05)], radius=0.030, mat="cat_fur")
    s_tail.parent = sleep_root


def build_divider_wall():
    """Paintable interior partition wall with matching baseboards and crisp top cap"""
    w, t, h = 1.60, 0.14, 2.55
    add_rounded_box("WallPanel", (w, t, h - 0.12), (0, 0, 0.10 + (h - 0.12) / 2), bevel=0.008, mat="ceramic")
    add_rounded_box("Baseboard", (w + 0.02, t + 0.028, 0.12), (0, 0, 0.06), bevel=0.008, mat="fabric_accent")
    add_rounded_box("TopCap", (w + 0.02, t + 0.024, 0.05), (0, 0, h - 0.025), bevel=0.008, mat="fabric_accent")


def build_divider_arch():
    """Architectural interior archway portal divider (single seamless bmesh arch, zero coplanar overlap!)"""
    w, t, h = 1.80, 0.16, 2.65
    open_w = 1.04
    open_straight_h = 1.56
    r = open_w / 2.0
    segs = 20

    # Build clean 2D wall silhouette with arched cutout, then extrude along Y
    bm = bmesh.new()
    y0 = -t / 2.0
    # Left pillar (full height)
    lp = [(-w / 2, 0), (-r, 0), (-r, h), (-w / 2, h)]
    # Right pillar (full height)
    rp = [(r, 0), (w / 2, 0), (w / 2, h), (r, h)]
    # Arch spandrel above the semicircular opening
    spandrel = [(-r, h), (r, h)]
    for i in range(segs + 1):
        ang = (i / segs) * math.pi  # 0 (right) -> pi (left)
        spandrel.append((math.cos(ang) * r, open_straight_h + math.sin(ang) * r))

    for poly in (lp, rp, spandrel):
        verts = [bm.verts.new((px, y0, pz)) for (px, pz) in poly]
        face = bm.faces.new(verts)
        res = bmesh.ops.extrude_face_region(bm, geom=[face])
        ex_verts = [e for e in res["geom"] if isinstance(e, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, vec=(0.0, t, 0.0), verts=ex_verts)

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("ArchWall")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("ArchWall", mesh)
    bpy.context.collection.objects.link(obj)
    for p in obj.data.polygons:
        p.use_smooth = False
    obj.data.materials.append(get_mat("ceramic"))

    # Crisp baseboards on left & right piers + warm wood inner threshold trim
    pier_w = (w - open_w) / 2.0
    for sx in (-w / 2 + pier_w / 2, w / 2 - pier_w / 2):
        add_rounded_box("PierBase", (pier_w + 0.018, t + 0.026, 0.12), (sx, 0, 0.06), bevel=0.006, mat="wood_main")
    add_rounded_box("ArchCap", (w + 0.02, t + 0.024, 0.055), (0, 0, h + 0.02), bevel=0.008, mat="wood_main")


def build_divider_slat():
    """Scandinavian vertical oak slat room divider screen"""
    w, t, h = 1.24, 0.10, 2.35
    add_rounded_box("BaseRail", (w, t, 0.07), (0, 0, 0.035), bevel=0.010, mat="wood_dark")
    add_rounded_box("TopRail", (w, t, 0.06), (0, 0, h - 0.03), bevel=0.010, mat="wood_dark")
    n_slats = 10
    for i in range(n_slats):
        sx = -w / 2 + 0.075 + i * ((w - 0.15) / (n_slats - 1))
        add_rounded_box(f"Slat{i}", (0.048, 0.072, h - 0.12), (sx, 0, h / 2), bevel=0.008, mat="wood_main")


def build_ceiling_fan():
    """Modern brass & walnut spinning ceiling fan with warm glowing frosted dome light"""
    z_hub = 2.66
    # Ceiling canopy + downrod
    add_cyl("Canopy", 0.09, 0.11, 0.05, (0, 0, 3.04), segs=18, bevel=0.008, mat="metal_accent")
    add_cyl("Downrod", 0.018, 0.018, 0.36, (0, 0, 2.86), segs=12, mat="metal_accent")
    add_cyl("MotorHub", 0.115, 0.115, 0.09, (0, 0, z_hub), segs=22, bevel=0.012, mat="metal_accent")
    # Glowing frosted dome globe underneath
    add_sphere("LightGlobe", 0.095, (1.0, 1.0, 0.72), (0, 0, z_hub - 0.075), segs=18, rings=12, mat="lamp_bulb")

    # 4 contoured wooden blades parented under FanBlades empty so Three.js spins them smoothly!
    blades_piv = add_empty("FanBlades", (0.0, 0.0, z_hub))
    for i in range(4):
        ang = i * (math.pi / 2.0)
        bx = math.cos(ang) * 0.34
        by = math.sin(ang) * 0.34
        blade = add_rounded_box(
            f"Blade{i}",
            (0.46, 0.135, 0.014),
            (bx, by, 0.0),
            rot=(math.radians(8), 0, ang),
            bevel=0.006,
            mat="wood_main",
        )
        blade.parent = blades_piv


def build_pendant_lamp():
    """Cozy trio of staggered brass-and-glass globe pendant lights"""
    add_rounded_box("CeilingBar", (0.86, 0.10, 0.045), (0, 0, 3.04), bevel=0.010, mat="metal_accent")
    pendants = [(-0.30, 0.02, 2.48), (0.0, -0.02, 2.34), (0.30, 0.02, 2.52)]
    for i, (px, py, pz) in enumerate(pendants):
        cord_h = 3.02 - pz
        add_cyl(f"Cord{i}", 0.006, 0.006, cord_h, (px, py, pz + cord_h / 2), segs=8, mat="dark_detail")
        add_cyl(f"Socket{i}", 0.028, 0.022, 0.055, (px, py, pz + 0.085), segs=14, bevel=0.005, mat="metal_accent")
        add_sphere(f"Globe{i}", 0.098, (1.0, 1.0, 0.96), (px, py, pz), segs=20, rings=14, mat="lamp_bulb")


MODELS = [
    ("sofa_cozy", build_sofa_cozy),
    ("sectional_sofa", build_sectional_sofa),
    ("armchair_cozy", build_armchair_cozy),
    ("pouf_ottoman", build_pouf_ottoman),
    ("dining_chair", build_dining_chair),
    ("beanbag", build_beanbag),
    ("rocking_chair", build_rocking_chair),
    ("desk_chair", build_desk_chair),
    ("gaming_chair", build_gaming_chair),
    ("bar_stool", build_bar_stool),
    ("coffee_table", build_coffee_table),
    ("side_table", build_side_table),
    ("study_desk", build_study_desk),
    ("computer_desk", build_computer_desk),
    ("dining_table", build_dining_table),
    ("dining_table_round", build_dining_table_round),
    ("tv_console", build_tv_console),
    ("bookcase", build_bookcase),
    ("dresser", build_dresser),
    ("wardrobe", build_wardrobe),
    ("wall_shelf", build_wall_shelf),
    ("floor_lamp", build_floor_lamp),
    ("table_lamp", build_table_lamp),
    ("desk_lamp", build_desk_lamp),
    ("string_lights", build_string_lights),
    ("cozy_fireplace", build_cozy_fireplace),
    ("candle_trio", build_candle_trio),
    ("radiator_vintage", build_radiator_vintage),
    ("radiator_modern", build_radiator_modern),
    ("monstera_plant", build_monstera_plant),
    ("fiddle_tree", build_fiddle_tree),
    ("mini_succulent", build_mini_succulent),
    ("cozy_cat", build_cozy_cat),
    ("golden_puppy", build_golden_puppy),
    ("cat_tree", build_cat_tree),
    ("pet_bed", build_pet_bed),
    ("fishbowl", build_fishbowl),
    ("rug_fringed", build_rug_fringed),
    ("rug_round", build_rug_round),
    ("rug_tiger", build_rug_tiger),
    ("rug_checker", build_rug_checker),
    ("rug_cloud", build_rug_cloud),
    ("wall_art_large", build_wall_art_large),
    ("wall_art_small", build_wall_art_small),
    ("arch_mirror", build_arch_mirror),
    ("wall_clock", build_wall_clock),
    ("hanging_plant", build_hanging_plant),
    ("coffee_mug", build_coffee_mug),
    ("book_stack", build_book_stack),
    ("laptop", build_laptop),
    ("desktop_pc", build_desktop_pc),
    ("dual_monitor", build_dual_monitor),
    ("printer_desk", build_printer_desk),
    ("vinyl_player", build_vinyl_player),
    ("smart_tv", build_smart_tv),
    ("piano_upright", build_piano_upright),
    ("espresso_machine", build_espresso_machine),
    ("microwave_retro", build_microwave_retro),
    ("toaster_retro", build_toaster_retro),
    ("cozy_bed", build_cozy_bed),
    ("canopy_bed", build_canopy_bed),
    ("baby_crib", build_baby_crib),
    ("nightstand", build_nightstand),
    ("clawfoot_tub", build_clawfoot_tub),
    ("bathroom_vanity", build_bathroom_vanity),
    ("toilet_cozy", build_toilet_cozy),
    ("kitchen_counter", build_kitchen_counter),
    ("kitchen_sink", build_kitchen_sink),
    ("kitchen_island", build_kitchen_island),
    ("retro_fridge", build_retro_fridge),
    ("kitchen_stove", build_kitchen_stove),
    ("divider_wall", build_divider_wall),
    ("divider_arch", build_divider_arch),
    ("divider_slat", build_divider_slat),
    ("ceiling_fan", build_ceiling_fan),
    ("pendant_lamp", build_pendant_lamp),
]


def setup_thumb_scene(bounds_center, bounds_size):
    bpy.ops.preferences.addon_enable(module="cycles")
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.render.resolution_x = 192
    scene.render.resolution_y = 192
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = -0.10

    world = bpy.data.worlds.new("ThumbWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (1.0, 0.96, 0.90, 1.0)
        bg.inputs["Strength"].default_value = 0.72

    sun = bpy.data.lights.new("Sun", type="SUN")
    sun.energy = 2.6
    sun.color = (1.0, 0.95, 0.86)
    sun_obj = bpy.data.objects.new("Sun", sun)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = Euler((math.radians(45), math.radians(15), math.radians(-35)), "XYZ")

    fill = bpy.data.lights.new("Fill", type="SUN")
    fill.energy = 0.75
    fill.color = (0.82, 0.90, 1.0)
    fill_obj = bpy.data.objects.new("Fill", fill)
    bpy.context.collection.objects.link(fill_obj)
    fill_obj.rotation_euler = Euler((math.radians(55), math.radians(-20), math.radians(140)), "XYZ")

    cam_data = bpy.data.cameras.new("ThumbCam")
    cam_data.type = "ORTHO"
    max_dim = max(bounds_size.x, bounds_size.y, bounds_size.z, 0.15)
    cam_data.ortho_scale = max_dim * 1.48
    cam_obj = bpy.data.objects.new("ThumbCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    # Front-right isometric angle looking at (-Y front, +X right, +Z up)
    dist = 10.0
    cam_pos = bounds_center + Vector((dist * 0.72, -dist * 0.78, dist * 0.62))
    cam_obj.location = cam_pos
    direction = (bounds_center - cam_pos).normalized()
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj
    return scene


def compute_scene_bounds():
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    bpy.context.view_layer.update()
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)
    center = (min_v + max_v) * 0.5
    size = max_v - min_v
    return center, size


def build_window_classic_thumb():
    w, h = 1.20, 1.25
    add_rounded_box("Sill", (w + 0.14, 0.22, 0.07), (0, -0.02, 0.035), bevel=0.012, mat="wood_main")
    add_rounded_box("Top", (w + 0.08, 0.16, 0.07), (0, 0, h - 0.035), bevel=0.012, mat="fabric_accent")
    for sx in (-w/2, w/2):
        add_rounded_box("Side", (0.07, 0.16, h), (sx, 0, h/2), bevel=0.012, mat="fabric_accent")
    add_rounded_box("Glass", (w - 0.08, 0.02, h - 0.12), (0, 0.02, h/2), bevel=0.002, mat="glass")
    add_rounded_box("MullV", (0.04, 0.06, h - 0.10), (0, -0.01, h/2), bevel=0.006, mat="fabric_accent")
    add_rounded_box("MullH", (w - 0.08, 0.06, 0.04), (0, -0.01, h/2), bevel=0.006, mat="fabric_accent")
    # Subtle partially raised blinds at top
    for i in range(4):
        add_rounded_box(f"Blind{i}", (w - 0.12, 0.04, 0.03), (0, -0.04, h - 0.12 - i * 0.055), rot=(0.25, 0, 0), bevel=0.005, mat="wood_main")


def build_window_arch_thumb():
    w, h = 1.05, 1.45
    add_rounded_box("Sill", (w + 0.14, 0.22, 0.07), (0, -0.02, 0.035), bevel=0.012, mat="wood_main")
    for sx in (-w/2, w/2):
        add_rounded_box("Side", (0.07, 0.16, h * 0.65), (sx, 0, h * 0.325), bevel=0.012, mat="fabric_accent")
    add_torus("Arch", w/2, 0.055, (0, 0, h * 0.65), rot=(math.pi / 2, 0, 0), major_segs=26, mat="fabric_accent")
    add_rounded_box("GlassB", (w - 0.08, 0.02, h * 0.62), (0, 0.02, h * 0.33), bevel=0.002, mat="glass")
    add_cyl("GlassA", w/2 - 0.04, w/2 - 0.04, 0.02, (0, 0.02, h * 0.65), (math.pi / 2, 0, 0), segs=24, mat="glass")
    add_rounded_box("MullV", (0.04, 0.05, h * 0.88), (0, -0.01, h * 0.48), bevel=0.006, mat="fabric_accent")
    add_rounded_box("MullH", (w - 0.08, 0.05, 0.04), (0, -0.01, h * 0.55), bevel=0.006, mat="fabric_accent")


def build_window_wide_thumb():
    w, h = 1.90, 1.15
    add_rounded_box("Sill", (w + 0.14, 0.22, 0.07), (0, -0.02, 0.035), bevel=0.012, mat="wood_main")
    add_rounded_box("Top", (w + 0.08, 0.16, 0.07), (0, 0, h - 0.035), bevel=0.012, mat="fabric_accent")
    for sx in (-w/2, w/2):
        add_rounded_box("Side", (0.07, 0.16, h), (sx, 0, h/2), bevel=0.012, mat="fabric_accent")
    add_rounded_box("Glass", (w - 0.08, 0.02, h - 0.12), (0, 0.02, h/2), bevel=0.002, mat="glass")
    for sx in (-w/6, w/6):
        add_rounded_box("MullV", (0.04, 0.06, h - 0.10), (sx, -0.01, h/2), bevel=0.006, mat="fabric_accent")


def build_door_wood_thumb():
    w, h = 0.96, 2.08
    add_rounded_box("FrameTop", (w + 0.12, 0.16, 0.08), (0, 0, h - 0.04), bevel=0.012, mat="fabric_accent")
    for sx in (-w/2 - 0.02, w/2 + 0.02):
        add_rounded_box("FrameSide", (0.08, 0.16, h), (sx, 0, h/2), bevel=0.012, mat="fabric_accent")
    add_rounded_box("Leaf", (w - 0.04, 0.06, h - 0.08), (0, 0.01, h/2 - 0.02), bevel=0.010, mat="wood_main")
    add_rounded_box("PanelU", (w - 0.26, 0.025, 0.78), (0, -0.025, 1.44), bevel=0.008, mat="wood_dark")
    add_rounded_box("PanelL", (w - 0.26, 0.025, 0.68), (0, -0.025, 0.56), bevel=0.008, mat="wood_dark")
    add_sphere("Knob", 0.036, (1, 1, 1), (0.34, -0.06, 0.98), mat="metal_accent")


def build_door_patio_thumb():
    w, h = 1.56, 2.12
    add_rounded_box("FrameTop", (w + 0.12, 0.16, 0.08), (0, 0, h - 0.04), bevel=0.012, mat="fabric_accent")
    for sx in (-w/2 - 0.02, w/2 + 0.02):
        add_rounded_box("FrameSide", (0.08, 0.16, h), (sx, 0, h/2), bevel=0.012, mat="fabric_accent")
    add_rounded_box("Glass", (w - 0.10, 0.02, h - 0.16), (0, 0.02, h/2), bevel=0.002, mat="glass")
    add_rounded_box("MidPost", (0.06, 0.08, h - 0.08), (0, -0.01, h/2), bevel=0.008, mat="fabric_accent")
    for z in (0.65, 1.35):
        add_rounded_box("Bar", (w - 0.10, 0.05, 0.035), (0, -0.01, z), bevel=0.006, mat="fabric_accent")
    for sx in (-0.07, 0.07):
        add_rounded_box("Handle", (0.02, 0.05, 0.16), (sx, -0.05, 1.02), bevel=0.006, mat="metal_accent")


THUMB_ONLY_MODELS = [
    ("window_classic", build_window_classic_thumb),
    ("window_arch", build_window_arch_thumb),
    ("window_wide", build_window_wide_thumb),
    ("door_wood", build_door_wood_thumb),
    ("door_patio", build_door_patio_thumb),
]


def main():
    only = None
    if "--" in sys.argv:
        extra = sys.argv[sys.argv.index("--") + 1:]
        if extra:
            only = set(extra)

    for name, builder in MODELS:
        if only and name not in only:
            continue
        clear_scene()
        builder()
        # Export GLB (only meshes, Y-up)
        glb_path = os.path.join(MODELS_DIR, f"{name}.glb")
        bpy.ops.export_scene.gltf(
            filepath=glb_path,
            export_format="GLB",
            export_yup=True,
            export_materials="EXPORT",
            export_apply=True,
        )
        # Render Cycles isometric thumbnail (for dual-pose cozy_cat, hide CatSleepModel during standing thumb render!)
        for sleep_name in ("CatSleepModel", "PuppySleepModel"):
            sleep_node = bpy.data.objects.get(sleep_name)
            if sleep_node:
                for o in bpy.context.scene.objects:
                    p = o
                    while p:
                        if p == sleep_node:
                            o.hide_render = True
                            break
                        p = p.parent
        center, size = compute_scene_bounds()
        scene = setup_thumb_scene(center, size)
        thumb_path = os.path.join(THUMBS_DIR, f"{name}.png")
        scene.render.filepath = thumb_path
        bpy.ops.render.render(write_still=True)
        print(f"[CozyNook] Built {name}.glb + {name}.png ({size.x:.2f} x {size.y:.2f} x {size.z:.2f}m)")

    for name, builder in THUMB_ONLY_MODELS:
        if only and name not in only:
            continue
        clear_scene()
        builder()
        center, size = compute_scene_bounds()
        scene = setup_thumb_scene(center, size)
        thumb_path = os.path.join(THUMBS_DIR, f"{name}.png")
        scene.render.filepath = thumb_path
        bpy.ops.render.render(write_still=True)
        print(f"[CozyNook] Rendered architectural thumb {name}.png")


if __name__ == "__main__":
    main()
