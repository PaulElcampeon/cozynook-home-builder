# CozyNook 🛋️✨

A free, joyful, browser-based **isometric 3D home furnishing sandbox** built with **Three.js**, **React**, and a bespoke **Blender 5.x low-poly 3D asset library** — designed for both kids and adults on desktop, tablet, and mobile.

## Highlights
- **100% Free & Interchangeable Catalog (40 Items)**: 35 bespoke low-poly Blender GLB models + 5 procedural recessed Windows & Doors with matching Blender Cycles thumbnails.
- **Custom Room Size & Full Surface Customization**: Live sliders for Width (`4–10m`), Depth (`4–10m`), and Wall Height (`2.6–4.2m`), plus 7 flooring presets, 5 wall patterns, 10 wall paint colors (independent per wall or synced), and baseboard trims.
- **Real Recessed Windows & Doors**: Placing a window or door dynamically carves true 3D wall cutouts with interior sills, sky/sunset/starry-night backdrops, sunlight patches, and clickable slatted blinds / swinging doors.
- **Surface Snapping & Stackable Clutter**: Place mugs, books, lamps, laptops, vinyl players, succulents, goldfish bowls, and the Cozy Cat right onto tables, desks, counters, beds, and shelves — moving a table moves everything stacked on it.
- **Playful Living Details**:
  - **Day / Golden Hour / Cozy Night** lighting moods where lamps & fairy string lights genuinely illuminate the room
  - **Interactive Props**: toggle lights, raise/lower window blinds, open doors, and pet the purring Cozy Cat
  - **Tactile Web Audio SFX + Optional Ambient Chimes**
  - **Photo Mode Postcard PNG Export**, local multi-slot saves, and **Shareable Room Links**
- **Mouse & Mobile Touch First**: Smooth orthographic orbit, pan, pinch-zoom, 90° snap buttons, Close-Up Inspect mode, and adaptive phone/tablet/desktop HUD.

## Controls
| Action | Desktop (Mouse / Keyboard) | Mobile / Tablet (Touch) |
| --- | --- | --- |
| Select / Drag item | Left-click & drag | 1-finger tap & drag |
| Orbit camera | Left-drag empty space | 1-finger drag empty space |
| Zoom | Mouse wheel | 2-finger pinch |
| Pan | Right-drag / Shift+drag | 2-finger drag |
| Rotate 90° / Flip wall | Tap green crown, `R`, or Rotate button | Tap green crown or Rotate button |
| Interact (Lamp/Blinds/Cat) | Double-click item or Inspector button | Double-tap item or Inspector button |
| Undo / Duplicate / Delete | `Ctrl/Cmd+Z`, `D`, `Delete` | Top bar & 2×2 action pad |

## Local Development
```bash
npm install
npm run dev
```

### Regenerate Blender 3D Models & Thumbnails
Requires Blender 4.x/5.x on `PATH`:
```bash
npm run assets:build
```

## Roadmap
See [`ROADMAP.md`](./ROADMAP.md) for the **v2 Live 2-Player Co-op Decorating** architecture powered by **Cloudflare Durable Objects + WebSockets** built directly on CozyNook's event-sourced `RoomOp` store.
