# CozyNook 🛋️✨

A free, relaxing, browser-based **isometric 3D home design & furnishing game** built with **Three.js**, **React**, **TypeScript**, and a bespoke **Blender 5.x low-poly 3D asset library**—crafted for both kids and adults on desktop, tablet, and mobile.

- **Play Live:** https://cozynook.paulthedev007.workers.dev
- **Repository:** https://github.com/PaulElcampeon/cozynook-home-builder
- **Local HTML Handbook:** [`docs/handbook.html`](./docs/handbook.html)
- **Notion Project Hub:** [CozyNook — Project Hub](https://app.notion.com/p/CozyNook-Project-Hub-437ef2cd3a2f810c8758d61d2b7975e0)

---

## Two Ways to Play (100% Free, Zero Timers, Zero Paywalls)

### 🎨 Design Mode (Free Creative Sandbox)
Start from 5 live-preview starter templates (*Cozy Living Room*, *Dream Bedroom*, *Sunny Kitchen*, *Cozy Night Studio*, or *Blank Canvas*) and customize every inch of the room at your own pace.

### 🏡 Flip & Sell Mode (Cozy Buyer Challenges)
Renovate 5 messy fixer-uppers tailored to charming prospective buyers (**Maya & Mochi**, **Chef Leo**, **Sam**, **Clara**, and **Grandpa Arthur**):
- **Tappable Buyer Wishes:** Click any uncompleted wish to jump straight to **Room & Paint**, the exact catalog tab, mood switcher, or stray floor clutter.
- **Side-by-Side Layout:** Opening **Room & Paint** docks cleanly on the right so the buyer's live wishlist & star meter stay visible on the left.
- **Live Star Rating & Celebratory Offers:** Wishes check off with chimes in real time; click **Show & Sell** anytime for a personalized buyer reaction, offer value, and saved `Sold ⭐` badge.

---

## Key Features Built & Verified
- **75 Free, Interchangeable Items**: 70 bespoke low-poly Blender GLB models across 12 categories (including Living Room, **Home Office / Computers** with L-Desk, Desktop PC, Dual Monitors, Gaming Chair & Printer, **Kitchen Diner** with Island, Bar Stools, Retro Fridge/Microwave/Toaster & Espresso Maker, **Bathroom & Spa**, **Radiators**, **Tiger/Checker/Cloud Rugs**, Upright Piano, Canopy Bed, Baby Crib, Plush Pet Bed, articulated Cozy Cat & swimming Goldfish) + 5 procedural recessed Windows & Doors.
- **Custom Room Size & Full RGB Color Pickers**: Live sliders for Width (`4–10m`), Depth (`4–10m`), and Wall Height (`2.6–4.2m`); 7 flooring styles + 5 wall patterns; curated palettes **plus full custom RGB color pickers** for every furniture part, flooring, walls (left/right/both), and baseboards.
- **Real Recessed Windows, Living Skies & Cozy Rain**: Dynamic 3D wall cutouts with interior sills, scrolling painted cloud/sunset/starry-night panoramas, twinkling night stars, floating sunbeam dust motes, clickable slatted blinds, swinging doors, and a **Cozy Rain** toggle (animated raindrop glass, moody rain lighting with warmer interior lamps, and synthesized Web Audio rain patter).
- **Living Floating Garden Outside**: Handcrafted isometric meadow & terracotta island surrounding the house (scales automatically with room size) featuring swaying oak, pine & cherry-blossom trees, wooden garden fence, flower bushes, stepping stones, glowing night/golden pathway lanterns, fluttering butterflies, night fireflies, and 3D falling rain outside during Cozy Rain.
- **Diorama Lighting, Contact Shadows & Tactile Juice**: Soft warm radial contact shadows under furniture, architectural floor-wall & inner-corner Ambient Occlusion, studio plinth shadow, and springy squash-and-stretch bounce + dust puffs whenever you place, drag-drop, or rotate items.
- **Surface Snapping & Stackable Clutter**: Mugs, books, laptops, TVs, candles, table lamps, succulents, goldfish bowls, and the Cozy Cat snap onto tables, desks, counters, beds, fireplace mantels, and the Cat Tree (with a glowing mint tabletop snap highlight while dragging!).
- **Living Animated Pets**:
  - **🐱 Articulated Cozy Cat (Dual-Pose + 2D A\* Pathfinding):** Sleeps curled up in a cozy donut ball with floating **`z`** bubbles; wakes up onto all 4 paws; uses **2D A\* obstacle-grid pathfinding** to walk around sofas, tables, and furniture without clipping; **jumps DOWN** to the floor, **trots across**, and **crouches & jumps UP** onto reachable perches (sofas, beds, armchairs, tables, Cat Tree); and **meows** with floating pink hearts when poked!
  - **🐟 Swimming Goldfish:** Smoothly swims around inside the glass fishbowl with vertical bobbing and tail swish.
- **Intuitive Mouse & Mobile Touch Controls**: Hover outlines & cursor feedback, floating quick-action bar right above the selected item (`Interact`, `Rotate`, `Colors`, `Delete`), 1-finger drag item / orbit, 2-finger pinch zoom & pan, mobile Reset Camera button, Undo/Redo, Photo Mode PNG postcards, local multi-slot saves, and shareable `#room=` URL links.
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
  generate_assets.py       # Headless Blender 5.x procedural GLB + Cycles thumbnail generator
public/
  models/*.glb             # 45 lightweight low-poly GLB assets (semantic recolorable slots)
  thumbs/*.png             # 50 matching transparent Cycles isometric thumbnails
  og-preview.png           # 1200x630 Open Graph / social preview image
  robots.txt, sitemap.xml, manifest.webmanifest, icon.svg
src/
  audio/cozyAudio.ts       # Web Audio synthesized SFX (wood pops, chimes, meow, purr, shutter) + ambient loop
  data/
    catalog.ts             # All 50 items, footprints, stack surfaces, interactive flags, customizable slots
    surfaces.ts            # Floors, wall patterns, curated palettes, Day/Golden/Night lighting moods
    presets.ts             # 5 Design Mode starter rooms
    buyers.ts              # 5 Flip & Sell Mode buyer profiles, fixer-uppers, and live goal evaluator
  engine/
    textures.ts            # Procedural canvas PBR floor & wall textures (with custom RGB tinting)
    roomBuilder.ts         # Cutaway 2-wall room with raised platform, baseboards & real window/door cutouts
    gizmoManager.ts        # Selection box, floating rotate crown, hover outline & tabletop snap glow
    catPathfinder.ts       # 2D A* floor obstacle grid, string-pulling smoothing & clear-arc jump validator
    sceneEngine.ts         # Three.js orthographic engine, multi-touch controls, living animations & debug hooks
  store/
    types.ts, roomStore.ts # Event-sourced RoomOp store (Undo/Redo, localStorage saves, URL hash sharing, co-op ready)
  ui/                      # React HUD (WelcomeOverlay, TopBar, CatalogTray, RoomDrawer, ItemInspector,
                           # FloatingItemBar, BuyerHud, SaleModal, AboutModal, SaveShareModal, PhotoModeOverlay)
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
