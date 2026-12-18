# CozyNook 🛋️✨

A free, relaxing, browser-based **isometric 3D home design & furnishing game** built with **Three.js**, **React**, **TypeScript**, and a bespoke **Blender 5.x low-poly 3D asset library**—crafted for both kids and adults on desktop, tablet, and mobile.

- **Play Live:** https://cozynook.paulthedev007.workers.dev
- **Repository:** https://github.com/PaulElcampeon/cozynook-home-builder
- **Local HTML Handbook:** [`docs/handbook.html`](./docs/handbook.html)
- **Notion Project Hub:** [CozyNook — Project Hub](https://app.notion.com/p/CozyNook-Project-Hub-437ef2cd3a2f810c8758d61d2b7975e0)

---

## 100% Free Creative Sandbox (Zero Timers, Zero Paywalls)

Start from 6 live-preview starter templates (*Cozy Living Room*, *Dream Bedroom*, *Kitchen Diner*, *Cozy Home Office*, *Skyline Penthouse*, or *Blank Canvas*), pick from **10 outside worlds right on the main menu**, and customize every inch of the room — inside and out — at your own pace.

---

## Key Features Built & Verified
- **81 Free, Interchangeable Items**: 76 bespoke low-poly Blender GLB models across 12 categories (including Living Room, **Home Office / Computers**, **Kitchen Diner**, **Bathroom & Spa**, **Interior Archway & Partition Room Dividers**, **Spinning Ceiling Fan & Trio Pendant Lights**, **Radiators**, **Tiger/Checker/Cloud Rugs**, Upright Piano, Canopy Bed, Baby Crib, Plush Pet Bed, articulated **Cozy Cat**, **Golden Puppy** & swimming Goldfish) + 5 procedural recessed Windows & Doors — with instant **Catalog Search**, **❤️ Favorites**, and **Drag-from-Tray 3D Ghost Placement**.
- **Custom Room Size & Full RGB Color Pickers**: Live sliders for Width (`4–10m`), Depth (`4–10m`), and Wall Height (`2.6–4.2m`); 7 flooring styles + 5 wall patterns; curated palettes **plus full custom RGB color pickers** for every furniture part, flooring, walls (left/right/both), and baseboards.
- **Real Recessed Windows, Living Skies & Cozy Rain**: Dynamic 3D wall cutouts with interior sills, scrolling painted cloud/sunset/starry-night panoramas, twinkling night stars, floating sunbeam dust motes, clickable slatted blinds, swinging doors, and a **Cozy Rain** toggle (animated raindrop glass, moody rain lighting with warmer interior lamps, and synthesized Web Audio rain patter).
- **Diorama Dock Landing Experience & 10 Selectable 3D Outside Worlds**: Opens with a centered, full-viewport live breathing 3D hero diorama framed by a compact top-left brand pill, top-right **Outside World Dial** (`‹` / dropdown popover / `›`), and sleek `91px` floating bottom **Diorama Dock** (autosave Resume pill, scrollable starter room pills, and Start Furnishing CTA) — plus full exterior switching anytime in **Room & Paint**:
  - **🏡 Garden:** Meadow & terracotta island, swaying oak/pine/blossom grove, garden pond with lotus lily pads, bench, mailbox, wooden fence, flower bushes, stepping stones, butterflies & fireflies.
  - **🌲 Forest:** Deep mossy woodland floor, towering pine & oak grove, mossy boulders, fallen hollow log, toadstool mushrooms, woodland lanterns & fireflies.
  - **🏙️ Busy Street:** Sidewalk & two-lane asphalt road with zebra crosswalk, glowing streetlamps, fire hydrant, neighboring city buildings & **3 animated cruising low-poly cars**.
  - **🏔️ Snowy Peaks:** Snow-blanketed terrain, snow-capped alpine mountains, snow-frosted pines, frozen blue pond, cozy snowman & **swirling 3D falling snowflakes**.
  - **🌆 Penthouse:** Sleek slate rooftop terrace atop a descending skyscraper with glass railings, sun-deck loungers, 25 Art-Deco/modern skyscrapers, ground-level cruising taxis & **drifting 3D clouds**.
  - **🏖️ Tropical Beach:** Golden sand cove, turquoise ocean waves, swaying palm trees, beach umbrellas & surfboard.
  - **🌸 Sakura Zen:** Raked zen gravel, koi pond, red wooden bridge, stone lanterns & cherry blossoms.
  - **🍂 Autumn Park:** Crimson & amber maples, meandering brook & fallen autumn leaves.
  - **🏜️ Desert Oasis:** Red-rock mesas, saguaro cacti & shimmering oasis pool.
  - **☁️ Sky Island:** Floating grassy sky island with cascading waterfall, drifting clouds & bobbing hot-air balloons.
- **3 Cozy Background Music Tracks**: Switch between synthesized **🎧 Lo-Fi Study**, **🎹 Gentle Piano**, and **✨ Music Box** directly from the TopBar music picker or Room & Paint.
- **Resizable Rugs, Interactive Goldfish & 14 Animated Appliances**: Resize any rug (`50%–200%` or `S / M / L / XL`) with Undo/Redo, feed the nose-first swimming Goldfish, and interact with **14 animated appliances & decor items** (glowing 4-burner cooker + steam, microwave glow/hum/ding, running sink & vanity taps, bubble-bath clawfoot tub, popping toaster, pouring espresso maker, steaming coffee mug, sliding office printer, spinning 33 RPM record player, playable upright piano, rocking chair, laptop screen, and chiming wall clock).
- **Reusable QA & Release Tools**: Run `npm run qa` (26-point Desktop + Mobile Portrait + Mobile Landscape Metal WebGL suite), `npm run deploy` (Cloudflare Workers Static Assets with retry backoff), `npm run release -- "msg"`, or `npm run docs` (opens `docs/handbook.html`).
- **Diorama Lighting, Contact Shadows & Tactile Juice**: Soft warm radial contact shadows under furniture, architectural floor-wall & inner-corner Ambient Occlusion, studio plinth shadow, and springy squash-and-stretch bounce + dust puffs whenever you place, drag-drop, or rotate items.
- **Surface Snapping & Stackable Clutter**: Mugs, books, laptops, TVs, candles, table lamps, succulents, goldfish bowls, and the Cozy Cat snap onto tables, desks, counters, beds, fireplace mantels, and the Cat Tree (with a glowing mint tabletop snap highlight while dragging!).
- **Living Animated Pets (Meshy v2 Quadruped Rigs + 2D A\* Pathfinding)**:
  - **🐱 Cozy Cat & 🐶 Golden Puppy:** Sculpted via **Meshy Image-to-3D** and auto-rigged with **39-bone Meshy v2 quadruped skeletons** + 7 motion-captured clips (`Idle`, `Walk`, `LieDown`, `Sleep`, `StandUp`, `Happy`, `Jump`) driven by `THREE.AnimationMixer` & `SkeletonUtils.clone` — smoothly waking up (`StandUp`), trotting around obstacles via **2D A\* pathfinding**, leaping onto beds/sofas/Cat Tree, reacting with hearts & meow/bark when petted, and lying smoothly back down (`LieDown` → `Sleep`) with zero model pops!
  - **🐟 Swimming Goldfish:** Smoothly swims around inside the glass fishbowl with vertical bobbing and tail swish.
- **Intuitive Mouse, Mobile Touch & 1-Tap Fullscreen Controls**: Hover outlines & cursor feedback, floating quick-action bar right above the selected item (`Interact`, `Rotate`, `Colors`, `Delete`), 1-finger drag item / orbit, 2-finger pinch zoom & pan, **1-tap Fullscreen toggle** (native Fullscreen API on Desktop/Android + clean 1-tap `Exit Fullscreen` immersive fallback on iPhone Safari + iOS standalone PWA meta tags), mobile Reset Camera button, Undo/Redo, Photo Mode PNG postcards, local multi-slot saves, and shareable `#room=` URL links.
- **SEO, Social Cards & Creator Story**: Full Open Graph / Twitter Card metadata with `1200×630` preview image, `VideoGame` JSON-LD structured data, `robots.txt`, `sitemap.xml`, PWA manifest, and an **About Us** story modal.

---

## Controls
| Action | Desktop (Mouse / Keyboard) | Mobile / Tablet (Touch) |
| --- | --- | --- |
| Select / Drag item | Left-click & drag | 1-finger tap & drag |
| Orbit camera | Left-drag empty space | 1-finger drag empty space |
| Zoom | Mouse wheel | 2-finger pinch |
| Pan | Right-drag / Shift+drag | 2-finger drag |
| Rotate 90° / Flip wall | Floating bar, green crown, or `R` | Floating bar or green crown |
| Interact (Lamp/Fire/Blinds/Cat) | Double-click item or floating bar | Double-tap item or floating bar |
| Undo / Duplicate / Delete | `Ctrl/Cmd+Z`, `D`, `Delete` | Top bar, floating bar & 2×2 pad |

---

## Project Structure
```text
assets-src/
  generate_assets.py        # Headless Blender 5.x procedural GLB + Cycles thumbnail generator
  rig_meshy_pets.py         # Blender quadruped rigging & thumbnail pipeline for Meshy pets
  optimize_meshy_v2_pets.py # Meshy v2 39-bone quadruped GLB optimizer & 7-clip NLA standardizer
public/
  models/*.glb             # 70 lightweight low-poly GLB assets (semantic recolorable slots)
  thumbs/*.png             # 75 matching transparent Cycles isometric thumbnails
  og-preview.png           # 1200x630 Open Graph / social preview image
  robots.txt, sitemap.xml, manifest.webmanifest, icon.svg
src/
  audio/cozyAudio.ts       # Web Audio synthesized SFX (wood pops, chimes, meow, purr, bubbles, shutter) + 3 selectable music tracks
  data/
    catalog.ts             # All 75 items, footprints, stack surfaces, interactive flags, customizable slots
    surfaces.ts            # Floors, wall patterns, curated palettes, Day/Golden/Night lighting moods
    presets.ts             # 5 Design Mode starter rooms (Living, Bedroom, Kitchen Diner, Home Office, Blank)
  engine/
    textures.ts            # Procedural canvas PBR floor & wall textures (with custom RGB tinting)
    roomBuilder.ts         # Cutaway 2-wall room with raised platform, baseboards & real window/door cutouts
    exteriorBuilder.ts     # 10 selectable 3D exterior worlds (Garden, Forest, Street, Snow, Penthouse, Beach, Zen, Autumn, Desert, Sky Island)
    gizmoManager.ts        # Selection box, floating rotate crown, hover outline & tabletop snap glow
    catPathfinder.ts       # 2D A* floor obstacle grid, string-pulling smoothing & clear-arc jump validator
    sceneEngine.ts         # Three.js orthographic engine, multi-touch controls, living animations & debug hooks
  store/
    types.ts, roomStore.ts # Event-sourced RoomOp store (Undo/Redo, localStorage saves, URL hash sharing, co-op ready)
  ui/                      # React HUD (WelcomeOverlay, TopBar, CatalogTray, RoomDrawer, ItemInspector,
                           # FloatingItemBar, AboutModal, SaveShareModal, PhotoModeOverlay)
```

---

## Local Development & Asset Pipeline
```bash
npm install
npm run dev
```

Build & preview production bundle:
```bash
npm run build
npm run preview
```

Regenerate Blender 3D models & thumbnails (requires Blender 4.x/5.x on `PATH`):
```bash
npm run assets:build
```

Deploy to Cloudflare Workers Static Assets:
```bash
npx wrangler deploy
```

See [`ROADMAP.md`](./ROADMAP.md) for our completed milestones, current status, and upcoming v2 roadmap (including **2-Player Live Co-op Decorating** on Cloudflare Durable Objects).
