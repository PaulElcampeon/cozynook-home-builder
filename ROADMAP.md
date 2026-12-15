# CozyNook Roadmap & Architecture

## v1 — Free Cozy Isometric Room Builder (Current)
- **Isometric 3D Diorama Engine (Three.js)**: Orthographic camera with smooth orbit, pan, pinch-zoom, 90° snap buttons, and close-up inspect/photo mode across desktop, tablet, and mobile touch.
- **Custom Blender Low-Poly GLB Library**: Bespoke beveled low-poly furniture, lighting, plants, windows, doors, rugs, wall art, bedroom & kitchen pieces, and interactive cozy pets — all 100% free and color-customizable by semantic material slot.
- **Full Architectural Customization**: Adjustable room width, depth, and wall height; real recessed wall cutouts for windows & doors; swappable flooring textures, wall paints/wallpapers, and baseboard trims.
- **Surface Snapping & Stackable Clutter**: Place mugs, books, lamps, laptops, plants, and cats directly onto coffee tables, desks, nightstands, counters, and shelves.
- **Playful Living Details**: Day / Golden Hour / Cozy Night moods with real glowing lamps & fairy lights, clickable interactive props (lamp switches, window blinds, purring cozy cat, gently swaying plants), tactile Web Audio SFX + optional cozy ambient music, Photo Mode postcards, local multi-slot saves, and shareable URL room links.

---

## v2 — 2-Player Live Co-op Decorating (Planned)
CozyNook's state store (`src/store/roomStore.ts`) is **event-sourced via typed JSON `RoomOp` operations** from day one so live 2-player (or multi-player) decorating plugs directly into **Cloudflare Durable Objects + WebSockets** without rewriting the 3D engine:

### How Co-op Sync Will Plug In
1. **Room Session Durable Object (`RoomSessionDO`)**:
   - Each shared room gets a 6-character invite code (e.g. `NOOK-4821`) mapped to a Cloudflare Durable Object instance.
   - The DO holds the canonical `RoomState` snapshot in durable storage + broadcasts validated `RoomOp` messages over WebSockets to connected peers.
2. **Optimistic Local Dispatch + Conflict Resolution**:
   - When Player A drags a sofa, local state applies `MOVE_ITEM` optimistically at 60fps while broadcasting lightweight `CURSOR_DRAG` ephemeral presence messages (so Player B sees a friendly colored outline + floating cursor avatar moving the sofa in real time!).
   - On pointer release, the committed `MOVE_ITEM` op (with Lamport/server sequence ID) is broadcast and persisted. Per-item soft locks prevent two players from grabbing the same item simultaneously.
3. **Co-op Fun Touches**:
   - Live 3D floating player badges & colored selection rings (Mint Green for Player 1, Coral Peach for Player 2).
   - Quick emoji reactions (`✨`, `❤️`, `🐱`, `👏`) that float up in 3D space.
   - Instant link invite: click **Invite Friend** → copy link → both players decorate together on mobile or desktop with zero sign-up required.

---

## v3 — Future Ideas
- Multi-room floorplans & L-shaped rooms with connecting doorways
- Exterior balcony / garden terrace & seasonal weather outside windows (raindrops, falling snow, fireflies)
- Optional AI "Magic Craft" item generator (Meshy / Tripo) for custom player-prompted decor
- Community gallery of remixable cozy rooms hosted on Cloudflare R2 + D1
