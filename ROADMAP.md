# CozyNook — Progress Log, Current Status & Roadmap

**Live Deployment:** https://cozynook.paulthedev007.workers.dev  
**GitHub Repo:** https://github.com/PaulElcampeon/cozynook-home-builder  
**Last Updated:** 2026-12-16

---

## Where We Are Now (Completed & Verified Live)

### ✅ Phase 1 — Core Isometric 3D Engine & Blender Asset Library
- Built headless **Blender 5.x procedural pipeline** (`assets-src/generate_assets.py`) exporting lightweight Y-up GLB models with semantic material slots (`fabric_main`, `wood_main`, `cat_fur`, etc.) + matching transparent Cycles isometric PNG thumbnails.
- Built **Three.js Orthographic Isometric Engine** (`src/engine/sceneEngine.ts`) with smooth damped orbit/pan/zoom, multi-touch mobile gestures (1-finger drag/orbit, 2-finger pinch-zoom + pan), 90° snap buttons, Close-Up Inspect mode, and Photo Mode PNG postcard capture.
- Built **Cutaway Room Builder** (`src/engine/roomBuilder.ts`) with customizable Width (`4–10m`), Depth (`4–10m`), Wall Height (`2.6–4.2m`), raised floor platform, baseboards, procedural canvas textures, and **true 3D wall cutouts** for 5 window/door types (with interior sills, sky/sunset/starry-night backdrops, sunlight patches, clickable blinds, and swinging doors).
- Built **Event-Sourced Room Store** (`src/store/roomStore.ts`) using typed JSON `RoomOp` commands powering Undo/Redo, autosave, multi-slot local saves, `#room=` URL share links, and future real-time multiplayer sync.
- Built **Web Audio Synthesizer** (`src/audio/cozyAudio.ts`) with tactile wood pops, chimes, switches, shutter clicks, synthesized cat meow/purr, and optional ambient music loop.

### ✅ Phase 2 — Flip & Sell Mode, Creator Story & Full SEO
- Added **Flip & Sell Mode** (`src/data/buyers.ts`, `BuyerHud.tsx`, `SaleModal.tsx`) alongside **Design Mode** with **5 Prospective Buyer Profiles** (*Maya & Mochi*, *Chef Leo*, *Sam*, *Clara*, *Grandpa Arthur*), messy fixer-upper starter rooms, live wish checklists & star ratings, chime feedback, celebratory Sale Offer modals, and persisted `Sold ⭐` badges.
- Added **About Us Modal** (`src/ui/AboutModal.tsx`) sharing the heartfelt creator origin story.
- Shipped full **SEO & Social Sharing package**: Open Graph + Twitter Cards (`1200×630` `public/og-preview.png`), canonical URL, `VideoGame` JSON-LD structured data, `robots.txt`, `sitemap.xml`, `manifest.webmanifest`, and `<noscript>` crawler content.

### ✅ Phase 3 — UX Polish, Expanded 50-Item Catalog, Custom RGB & Living Pets
- Expanded catalog to **50 100% free items** (added L-Sectional Sofa, Hearth Fireplace with flickering firelight & stackable mantel, Candle Trio, Cat Tree, Fiddle Leaf Tree, Hanging Vine, Cozy TV, Nightstand, Wardrobe, and Kitchen Island).
- Added **Custom RGB Color Pickers** everywhere: every customizable furniture material slot, Flooring (tints any floor texture with 1-tap Reset), Walls (left/right/both), and Baseboard & Trim.
- Added major intuitiveness upgrades:
  - **Tappable Buyer Wishes** that jump straight to Room & Paint, the exact catalog tab, mood, or stray clutter.
  - **Side-by-Side Room & Paint** in Flip & Sell Mode (docks right so Buyer Tasks stay visible on the left).
  - **Hover Wireframes & Cursor Feedback** + **Glowing Mint Tabletop Snap Highlight** when dragging stackable clutter over tables/desks/sofas.
  - **Floating Quick-Action Pill** (`FloatingItemBar.tsx`) hovering right above the selected item.
  - **First-Time Controls Tip** + **Mobile Portrait Reset Camera button** verified cleanly inside `390×844`.
- Upgraded **Living Pets**:
  - **Swimming Goldfish** smoothly orbiting inside the glass fishbowl.
  - **Dual-Pose Articulated Cozy Cat** (`CatSleepModel` curled donut ball with floating **`z`** bubbles + `CatActiveModel` 4-legged articulated rig with diagonal trot, crouch-coil-leap-land, upright swishing tail, ear twitches, and synthesized **meow** when poked).
  - **2D A\* Obstacle-Grid Pathfinder** (`src/engine/catPathfinder.ts`) with rotated-OBB furniture collision avoidance, string-pulling path smoothing, clear perimeter takeoff/landing selection, and clear-arc jump validation—verified live with **0 furniture collisions across 82 sampled walk/jump frames**.

### ✅ Phase 4 — Diorama Visual Polish, Cozy Weather & Placement Juice
- **Soft Contact Shadows & Corner Ambient Occlusion:** Added baked warm radial contact shadows under every floor/tabletop item (`sceneEngine.ts`), architectural floor-wall & inner-corner AO strips + floating diorama plinth shadow (`roomBuilder.ts`).
- **Living Windows & Cozy Rain Toggle:** Upgraded window & patio-door skies to scrolling painted panoramas (drifting clouds in Day/Golden, moon & twinkling stars at Night), added floating golden dust motes in sunbeams, and shipped a TopBar **Cozy Rain** toggle (`rain` op in `roomStore.ts`) with animated falling rain streaks on window glass, moody rain lighting with extra-warm lamps, and zero-dependency synthesized Web Audio rain patter & window drips (`cozyAudio.ts`).
- **Tactile Placement Juice:** Upgraded squash-and-stretch spring settle and added radial warm dust puff particles whenever items are spawned, dropped after dragging, duplicated, or rotated.
- **Living Exterior Garden Environment (`src/engine/exteriorBuilder.ts`):** Added a handcrafted floating meadow & terracotta garden island around the house that adapts to any custom room size, with swaying oak/pine/cherry-blossom trees, wooden fence, flower-dotted bushes, stepping stones, glowing night/golden pathway lanterns, fluttering daytime butterflies, glowing night fireflies, and 3D falling outdoor rain streaks.
- **Mobile Portrait UX Overhaul & Cat Surface-Occupancy Guard:** Moved mobile Color Inspector to a thumb-friendly bottom sheet (hiding the floating bar while open), removed redundant mobile 2×2 action pad for full-width catalog scrolling, tightened 360px TopBar fit, and prevented the Cozy Cat from ever napping inside lamps or occupied tabletop items.

### ✅ Phase 5–8 — 81-Item Sandbox, 10 Outside Worlds, 3 Music Tracks & Interactive Appliances
- Expanded to **81 100% free items** (Home Office PCs/desks, Kitchen Diner, Bathroom & Spa, Interior Archways & Room Dividers, Spinning Ceiling Fan, Trio Pendant Lights, Animated Smart TV with 3 channels, 6-painting Wall Art Gallery, Resizable Rugs, Interactive Goldfish feeding, and 14 animated appliances with Web Audio SFX).
- Built **10 selectable 3D exterior worlds** (Garden, Forest, Busy Street, Snowy Peaks, Penthouse, Tropical Beach, Sakura Zen, Autumn Park, Desert Oasis, Sky Island) + **3 synthesized Web Audio music tracks** (*Lo-Fi Study*, *Gentle Piano*, *Music Box*) + instant **Catalog Search**, **❤️ Favorites**, and **Drag-from-Tray 3D Ghost Preview**.
- Added reusable **26-check multi-viewport WebGL QA (`npm run qa`)** and **Cloudflare release tooling (`npm run deploy` / `npm run release`)**.

### ✅ Phase 9 — Diorama Dock Home Page, Meshy v2 Quadruped Pets & 1-Tap Fullscreen (Dec 16, 2026)
- **Diorama Dock Home Page Redesign (`WelcomeOverlay.tsx`, `sceneEngine.ts`, `index.css`):** Replaced the tall left welcome card with a centered full-viewport 3D hero diorama framed by a floating top-left **CozyNook** brand pill, top-right **Outside World Dial** (`‹` / 10-world dropdown popover / `›` with custom setting persistence across starter room previews), and sleek `91px` bottom **Diorama Dock** — tuned cleanly across Desktop (`1280×800`), Mobile Portrait (`360×740`), and Mobile Landscape (`844×390`).
- **Meshy v2 Sculpted & 39-Bone Quadruped-Rigged Pets (`optimize_meshy_v2_pets.py`, `sceneEngine.ts`):** Upgraded both **Cozy Cat** and **Golden Puppy** to sculpted Meshy Image-to-3D models rigged via Meshy v2 (`animation_type: "quadruped"`) with 7 motion-captured clips (`Idle`, `Walk`, `LieDown`, `Sleep`, `StandUp`, `Happy`, `Jump`), `SkeletonUtils.clone`, `THREE.AnimationMixer`, and clean `StandUp` (`78..128f`) / `LieDown` (`0..36f`) subclip slicing for zero-swap continuous sleep/wake transitions.
- **1-Tap Fullscreen + iOS Immersive Fallback (`TopBar.tsx`, `App.tsx`, `index.html`):** Added a TopBar Fullscreen toggle (native Fullscreen API on Desktop/Android + 1-tap `Exit Fullscreen` immersive view on iPhone Safari) and iOS standalone PWA meta tags, verified single-row on `360px` mobile portrait.

---

## Next Up — Near-Term Polish (v1.5)
- **Android App (Google Play AAB & Sideloadable APK):** Package the 100% offline-bundled `dist/` build (~6–8 MB total) with **Capacitor (`@capacitor/android`)**, native adaptive icons & splash screen, Android hardware back-button & edge-to-edge safe areas, in-app Privacy Policy (zero ads/tracking for Google Play Family/Kids compliance), and signed `cozynook-release.apk` + `cozynook-release.aab` (Target SDK 35).
- **Catalog Search & Quick Filter:** Instant search bar in the catalog tray (`"lamp"`, `"cat"`, `"window"`, `"bed"`) + optional desktop drag-out-of-catalog placement.
- **More Buyer Stories & Rooms:** Add Bathroom / Nursery / Sunroom items (bathtub, vanity, crib, bookshelf nook, hanging chair) and 3–5 more Flip & Sell buyer challenges.
- **Custom Domain Setup:** Point a custom domain (e.g., `cozynook.app` / `playcozynook.com`) on Cloudflare and update canonical URL, `sitemap.xml`, and `og:url`.
- **More Living Pets & Interactive Touches:** Sleeping puppy or chirping budgie cage, clickable record player music toggle, and clickable fireplace embers.

---

## v2 — 2-Player Live Co-op Decorating (Architected & Ready)
CozyNook's `roomStore.ts` already dispatches every room edit as a clean, serializable `RoomOp`, so **Cloudflare Durable Objects + WebSockets** drops straight in without rewriting the 3D engine:
1. **`RoomSessionDO` Durable Object:** 6-character invite codes (e.g., `NOOK-4821`) backed by durable state + WebSocket op broadcast.
2. **Real-Time Presence & Soft Locks:** Live colored selection boxes & floating cursor badges for Player 1 & Player 2 so two people (e.g., partners or friends on phone + laptop) decorate the same room simultaneously without fighting over the same item.
3. **Co-op Fun Touches:** Floating 3D emoji reactions (`✨`, `❤️`, `🐱`, `👏`) and instant invite links with zero sign-up.

---

## v3 — Future Ideas
- Multi-room floorplans & L-shaped rooms with connecting interior doors
- Exterior balcony / garden terrace & live weather outside windows (raindrops, falling snow, fireflies)
- Optional AI "Magic Craft" custom decor generator (Meshy / Tripo)
- Community gallery of remixable cozy rooms on Cloudflare R2 + D1
