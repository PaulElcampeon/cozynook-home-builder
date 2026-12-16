import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { cozyAudio } from '../audio/cozyAudio';
import { CATALOG_MAP } from '../data/catalog';
import { MOOD_CONFIGS } from '../data/surfaces';
import { generateUid, roomStore } from '../store/roomStore';
import { ExteriorSetting, LightingMood, PlacedItem, RoomState, WallSide } from '../store/types';
import { GizmoManager } from './gizmoManager';
import {
  buildFloorObstacles,
  findClearFloorSpotAround,
  findFloorPath,
  findNearestWalkableFloor,
  isJumpArcClear,
  isWalkableFloor,
} from './catPathfinder';
import { buildExterior, BuiltExterior } from './exteriorBuilder';
import { buildRoom, BuiltRoom, FLOOR_SLAB_HEIGHT, wallToWorld } from './roomBuilder';
import {
  ART_GALLERY_NAMES,
  createBackdropGridTexture,
  drawTvChannelFrame,
  getArtPaintingTexture,
  getContactShadowTexture,
  getSkyBackgroundTexture,
  getSoftDotTexture,
  TV_CHANNEL_NAMES,
} from './textures';

interface CatRig {
  activeModel?: THREE.Object3D;
  sleepModel?: THREE.Object3D;
  torso?: THREE.Object3D;
  head?: THREE.Object3D;
  earL?: THREE.Object3D;
  earR?: THREE.Object3D;
  legFL?: THREE.Object3D;
  legFR?: THREE.Object3D;
  legBL?: THREE.Object3D;
  legBR?: THREE.Object3D;
  tail?: THREE.Object3D;
}

interface CatStep {
  kind: 'walk' | 'jump';
  to: THREE.Vector3;
  parentUid?: string;
}

interface CatBrain {
  mode: 'sleeping' | 'standing_up' | 'waking' | 'walking' | 'jumping' | 'lying_down';
  isPuppy?: boolean;
  steps: CatStep[];
  timer: number;
  zzzTimer: number;
  walkPhase: number;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  targetParentUid?: string;
  progress: number;
  duration: number;
  heading: number;
  rig: CatRig;
  mixer?: THREE.AnimationMixer;
  actions?: Record<string, THREE.AnimationAction>;
  activeClip?: string;
  happyTimer?: number;
}

interface ManagedObject {
  uid: string;
  catalogId: string;
  group: THREE.Group;
  modelRoot?: THREE.Object3D;
  contactShadow?: THREE.Mesh;
  pointLight?: THREE.PointLight;
  cachedLit?: boolean;
  cachedLightBase?: number;
  activeFlag?: boolean;
  fxGroup?: THREE.Group;
  fxTimer?: number;
  actionT?: number;
  vinylDisc?: THREE.Object3D;
  fanBlades?: THREE.Object3D;
  fanSpeed?: number;
  artScreen?: THREE.Mesh;
  tvCanvasCtx?: CanvasRenderingContext2D;
  tvTex?: THREE.CanvasTexture;
  tvChannel?: number;
  tvFrameTimer?: number;
  fishPivot?: THREE.Group;
  fishFeedT?: number;
  fishPhase?: number;
  catBrain?: CatBrain;
  bounceT: number;
  baseScaleY: number;
  baseScaleXZ: number;
}

interface FloatingParticle {
  mesh: THREE.Object3D;
  mat: THREE.Material & { opacity: number };
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
  kind: 'heart' | 'zzz' | 'dust';
  baseScale: number;
}

export interface EngineCallbacks {
  onSelect: (uid: string | null) => void;
  onStatusHint?: (msg: string) => void;
  onSelectionAnchor?: (pos: { x: number; y: number } | null) => void;
  onFirstInteraction?: () => void;
}

const SNAP_STEP = 0.10;

function snap(v: number): number {
  return Math.round(v / SNAP_STEP) * SNAP_STEP;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class SceneEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private loader = new GLTFLoader();
  private modelCache = new Map<string, Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>>();

  private backdropPlane: THREE.Mesh;
  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;

  private builtRoom: BuiltRoom | null = null;
  private builtExterior: BuiltExterior | null = null;
  private roomStructKey = '';
  private exteriorKey = '';
  private objects = new Map<string, ManagedObject>();
  private gizmo = new GizmoManager();
  private particles: FloatingParticle[] = [];
  private zzzTexture: THREE.CanvasTexture | null = null;
  private noteTexture: THREE.CanvasTexture | null = null;
  private ghostGroup: THREE.Group | null = null;
  private ghostCatalogId: string | null = null;
  private ghostPlacement: { x: number; y: number; z: number; wall?: WallSide; wallPos?: number; parentUid?: string; rotation: number } | null = null;

  // Camera spherical orbit state (smooth damped)
  private targetAzimuth = Math.PI / 4; // 45 deg true iso
  private targetElevation = 0.615; // ~35.26 deg
  private targetZoom = 1.0;
  private targetPan = new THREE.Vector3(0, 0.85, 0);
  private azimuth = Math.PI / 4;
  private elevation = 0.615;
  private zoom = 1.0;
  private pan = new THREE.Vector3(0, 0.85, 0);
  private baseFrustum = 10.5;
  private closeUpMode = false;
  private welcomeIdleMode = true;
  private freeOrbit360 = false;

  // Selection & Pointer/Touch interaction state
  private selectedUid: string | null = null;
  private raycaster = new THREE.Raycaster();
  private activePointers = new Map<number, { x: number; y: number }>();
  private dragMode: 'none' | 'orbit' | 'pan' | 'item' | 'pinch' = 'none';
  private dragItemUid: string | null = null;
  private dragStartClient = { x: 0, y: 0 };
  private dragMoved = false;
  private dragOffset = new THREE.Vector3();
  private lastPointer = { x: 0, y: 0 };
  private lastPinchDist = 0;
  private lastPinchCenter = { x: 0, y: 0 };
  private lastTapTime = 0;
  private lastTapUid: string | null = null;
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private hoveredUid: string | null = null;
  private lastAnchorScreen: { x: number; y: number } | null = null;

  private rafId = 0;
  private clock = new THREE.Clock();
  private disposed = false;
  private unsubStore: () => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#F5EFE5');

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const aspect = w / h;
    this.camera = new THREE.OrthographicCamera(
      (-this.baseFrustum * aspect) / 2,
      (this.baseFrustum * aspect) / 2,
      this.baseFrustum / 2,
      -this.baseFrustum / 2,
      -40,
      90
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    const isMobile = Math.min(w, h) < 700;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.userSelect = 'none';
    container.appendChild(this.renderer.domElement);

    // Studio backdrop isometric grid plane underneath the raised diorama slab
    // Uses MeshBasicMaterial so both Day and Cozy Night keep a crisp subtle studio grid!
    const gridTex = createBackdropGridTexture('#F5EFE5', '#E5DBCC');
    const bgGeo = new THREE.PlaneGeometry(52, 52);
    const bgMat = new THREE.MeshBasicMaterial({ map: gridTex });
    this.backdropPlane = new THREE.Mesh(bgGeo, bgMat);
    this.backdropPlane.rotation.x = -Math.PI / 2;
    this.backdropPlane.position.y = -FLOOR_SLAB_HEIGHT - 0.44;
    this.backdropPlane.visible = false;
    this.scene.add(this.backdropPlane);

    // Subtle shadow-catcher right under the diorama platform rim (soft so low sunset sun doesn't darken backdrop)
    const shadowCatcher = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.ShadowMaterial({ opacity: 0.055 })
    );
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.y = -FLOOR_SLAB_HEIGHT - 0.435;
    shadowCatcher.receiveShadow = true;
    this.scene.add(shadowCatcher);

    // Warm Cozy Lighting Rig
    this.ambientLight = new THREE.AmbientLight('#FFF7EA', 0.55);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight('#FFFDF7', '#D9C2A5', 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFF4DF', 1.42);
    this.sunLight.position.set(8.5, 13.0, 9.5);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
    this.sunLight.shadow.camera.left = -7.5;
    this.sunLight.shadow.camera.right = 7.5;
    this.sunLight.shadow.camera.top = 7.5;
    this.sunLight.shadow.camera.bottom = -7.5;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 36;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight('#D4E6FA', 0.42);
    this.fillLight.position.set(-9, 8, -5);
    this.scene.add(this.fillLight);

    this.scene.add(this.gizmo.group);
    this.scene.add(this.gizmo.hoverGroup);
    this.scene.add(this.gizmo.snapMesh);

    this.fitCameraForViewport(roomStore.getState());
    this.syncFromState(roomStore.getState());
    this.unsubStore = roomStore.subscribe((next) => this.syncFromState(next));

    this.bindEvents();
    this.exposeDebugHook();
    this.animate();
  }

  // ---- PUBLIC CONTROLS ----

  setWelcomeIdle(idle: boolean): void {
    this.welcomeIdleMode = idle;
    const state = roomStore.getState();
    if (idle) {
      const w = this.container.clientWidth || 1280;
      const h = this.container.clientHeight || 800;
      if (w / h < 0.75) {
        // Mobile portrait Diorama Dock: gently frame the room in the center-upper vista above the compact dock
        this.targetPan.set(0, -0.35, 0);
        this.pan.copy(this.targetPan);
      } else {
        // Desktop/landscape Diorama Dock: center the hero 3D room cleanly above the bottom dock!
        this.targetPan.set(0, state.dimensions.height * 0.16, 0);
        this.pan.copy(this.targetPan);
      }
    } else {
      this.resetCamera();
    }
  }

  rotateCameraStep(dir: -1 | 1): void {
    cozyAudio.playTick(dir > 0 ? 1.05 : 0.92);
    this.targetAzimuth += dir * (Math.PI / 4);
    if (!this.freeOrbit360) {
      this.targetAzimuth = clamp(this.targetAzimuth, -0.30, Math.PI * 0.5 + 0.30);
    }
  }

  toggleFreeOrbit(): boolean {
    this.freeOrbit360 = !this.freeOrbit360;
    cozyAudio.playTick(1.1);
    if (!this.freeOrbit360) {
      this.targetAzimuth = clamp(this.targetAzimuth, -0.25, Math.PI * 0.5 + 0.25);
    }
    return this.freeOrbit360;
  }

  toggleCloseUp(): boolean {
    this.closeUpMode = !this.closeUpMode;
    cozyAudio.playTick(this.closeUpMode ? 1.18 : 0.88);
    if (this.closeUpMode) {
      this.targetZoom = this.getDefaultZoom(roomStore.getState()) * 1.65;
      this.targetElevation = 0.42;
      if (this.selectedUid) {
        const obj = this.getObjectByUid(this.selectedUid);
        if (obj) {
          const box = new THREE.Box3().setFromObject(obj);
          box.getCenter(this.targetPan);
        }
      }
    } else {
      this.resetCamera();
    }
    return this.closeUpMode;
  }

  resetCamera(): void {
    const state = roomStore.getState();
    this.closeUpMode = false;
    this.targetAzimuth = Math.PI / 4;
    this.targetElevation = 0.615;
    this.targetPan.set(0, state.dimensions.height * 0.28, 0);
    this.targetZoom = this.getDefaultZoom(state);
  }

  zoomBy(factor: number): void {
    const minZoom = this.getDefaultZoom(roomStore.getState());
    this.targetZoom = clamp(this.targetZoom * factor, minZoom, 3.2);
  }

  selectItem(uid: string | null): void {
    this.selectedUid = uid;
    this.refreshGizmo();
    this.callbacks.onSelect(uid);
  }

  /** Spawns a catalog item cleanly in an open spot (floor, surface, or wall) and selects it! */
  spawnCatalogItem(catalogId: string): PlacedItem | null {
    const def = CATALOG_MAP[catalogId];
    if (!def) return null;
    const state = roomStore.getState();
    const { width, depth, height } = state.dimensions;
    const uid = generateUid(catalogId.slice(0, 4));

    let item: PlacedItem;
    if (def.placement === 'wall' || def.placement === 'opening') {
      // Pick wall with fewer items, and find clear non-overlapping spot along either wall
      const northItems = state.items.filter((i) => i.wall === 'north');
      const westItems = state.items.filter((i) => i.wall === 'west');
      const wallOrder: WallSide[] = northItems.length <= westItems.length ? ['north', 'west'] : ['west', 'north'];
      let wall: WallSide = wallOrder[0];
      let wallPos = (wall === 'north' ? width : depth) * 0.5;
      const candidates = [0.5, 0.28, 0.72, 0.2, 0.8, 0.38, 0.62, 0.15, 0.85];
      let foundSpot = false;
      for (const candidateWall of wallOrder) {
        const wallLen = candidateWall === 'north' ? width : depth;
        const existing = state.items.filter((i) => i.wall === candidateWall && i.wallPos !== undefined);
        for (const frac of candidates) {
          const margin = def.size[0] / 2 + 0.22;
          if (wallLen < margin * 2) continue;
          const p = clamp(wallLen * frac, margin, wallLen - margin);
          const collides = existing.some((e) => {
            const eDef = CATALOG_MAP[e.catalogId];
            const minGap = ((eDef?.size[0] ?? 0.6) + def.size[0]) * 0.5 + 0.16;
            const sameBand = def.placement === 'opening' || eDef?.placement === 'opening' || Math.abs((e.y ?? 1.4) - (def.defaultMountY ?? 1.4)) < 0.75;
            return sameBand && Math.abs((e.wallPos ?? 0) - p) < minGap;
          });
          if (!collides) {
            wall = candidateWall;
            wallPos = p;
            foundSpot = true;
            break;
          }
        }
        if (foundSpot) break;
      }
      const mountY = def.id.startsWith('door_')
        ? 0
        : clamp(def.defaultMountY ?? 1.4, 0.6, height - def.size[1] - 0.15);
      item = {
        uid,
        catalogId,
        x: 0,
        y: mountY,
        z: 0,
        rotation: wall === 'west' ? Math.PI / 2 : 0,
        wall,
        wallPos: snap(wallPos),
        colors: {},
        active: def.interactive === 'light' ? true : false,
      };
    } else if (def.placement === 'surface') {
      // Prioritize tables, desks, kitchen counters & storage over sofas/beds (except Cozy Cat who loves sofas too!)
      let placedX = 0;
      let placedY = 0;
      let placedZ = 0;
      let parentUid: string | undefined;
      const surfaceHosts = state.items.filter((i) => {
        const d = CATALOG_MAP[i.catalogId];
        return d && d.surfaces && d.surfaces.length > 0 && !i.wall;
      });
      const preferredCats =
        catalogId === 'cozy_cat'
          ? ['seating', 'bedroom', 'tables', 'storage']
          : ['tables', 'kitchen', 'storage', 'seating', 'bedroom'];
      surfaceHosts.sort((a, b) => {
        const ca = preferredCats.indexOf(CATALOG_MAP[a.catalogId]?.category || '');
        const cb = preferredCats.indexOf(CATALOG_MAP[b.catalogId]?.category || '');
        return (ca === -1 ? 99 : ca) - (cb === -1 ? 99 : cb);
      });
      const host = surfaceHosts.find((h) => {
        if (catalogId !== 'cozy_cat') return true;
        const hd = CATALOG_MAP[h.catalogId];
        return hd?.surfaces && this.findClearCatSpotOnSurface(h, hd.surfaces[0], state, uid) !== null;
      }) ?? (catalogId === 'cozy_cat' ? undefined : surfaceHosts[0]);
      if (host) {
        const hDef = CATALOG_MAP[host.catalogId];
        const surf = hDef.surfaces![0];
        if (catalogId === 'cozy_cat') {
          const spot = this.findClearCatSpotOnSurface(host, surf, state, uid);
          if (spot) {
            placedX = spot.x;
            placedY = spot.y;
            placedZ = spot.z;
            parentUid = host.uid;
          }
        } else {
          const jitter = (Math.random() - 0.5) * 0.25;
          placedX = host.x + jitter;
          placedY = host.y + surf.y;
          placedZ = host.z + (Math.random() - 0.5) * 0.18;
          parentUid = host.uid;
        }
      }
      item = {
        uid,
        catalogId,
        x: snap(placedX),
        y: placedY,
        z: snap(placedZ),
        rotation: 0,
        colors: {},
        active: def.interactive === 'light' ? true : undefined,
        parentUid,
      };
    } else {
      // Floor or rug item: find a genuinely open spot using real AABB footprints!
      let px = 0;
      let pz = 0;
      const halfW = def.size[0] / 2 + 0.08;
      const halfD = def.size[2] / 2 + 0.08;
      const floorItems = state.items.filter((i) => !i.wall && CATALOG_MAP[i.catalogId]?.placement === 'floor');
      if (def.placement !== 'rug') {
        const offsets: [number, number][] = [
          [0, 0],
          [0, -1.2], [-1.3, 0], [1.3, 0], [0, 1.2],
          [-1.4, -1.3], [1.4, -1.3], [-1.4, 1.3], [1.4, 1.3],
          [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7],
          [-1.9, -0.4], [1.9, -0.4], [-0.4, -1.9], [0.4, 1.8],
        ];
        for (const [ox, oz] of offsets) {
          const cx = clamp(ox, -width / 2 + halfW, width / 2 - halfW);
          const cz = clamp(oz, -depth / 2 + halfD, depth / 2 - halfD);
          const overlaps = floorItems.some((f) => {
            const fDef = CATALOG_MAP[f.catalogId];
            if (!fDef) return false;
            const fRot = Math.abs(Math.sin(f.rotation)) > 0.7;
            const fw = (fRot ? fDef.size[2] : fDef.size[0]) / 2;
            const fd = (fRot ? fDef.size[0] : fDef.size[2]) / 2;
            return Math.abs(f.x - cx) < halfW + fw + 0.06 && Math.abs(f.z - cz) < halfD + fd + 0.06;
          });
          if (!overlaps) {
            px = cx;
            pz = cz;
            break;
          }
        }
      }
      item = {
        uid,
        catalogId,
        x: snap(px),
        y: 0,
        z: snap(pz),
        rotation: 0,
        colors: {},
        active: def.interactive === 'light' || def.interactive === 'fan' || def.interactive === 'tv' ? true : undefined,
        variant: def.interactive === 'tv' ? 1 : undefined,
      };
    }

    roomStore.dispatch({ type: 'PLACE_ITEM', item });
    cozyAudio.playPop(1.08);
    if (!item.wall) {
      this.spawnDustPuff(item.x, item.y, item.z, Math.max(def.size[0], def.size[2]) * 0.45);
    }
    this.selectItem(uid);
    return item;
  }

  /** Live 3D Ghost Placement Preview when dragging an item card out of the CatalogTray */
  updateGhostPreview(catalogId: string, clientX: number, clientY: number): void {
    const def = CATALOG_MAP[catalogId];
    if (!def) return;
    const state = roomStore.getState();
    const ndc = this.clientToNDC(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera);

    // Ensure ghost visual matches this catalog item's 3D bounding silhouette
    if (!this.ghostGroup || this.ghostCatalogId !== catalogId) {
      this.cancelGhostPreview();
      const g = new THREE.Group();
      const [sx, sy, sz] = def.size;
      const boxMat = new THREE.MeshBasicMaterial({
        color: '#4CC4A1',
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      const box = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), boxMat);
      box.position.y = def.placement === 'wall' || def.placement === 'opening' ? 0 : sy / 2;
      const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(sx, sy, sz));
      const edgeLine = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: '#39B591' }));
      edgeLine.position.copy(box.position);
      g.add(box, edgeLine);
      g.traverse((ch) => {
        ch.userData.ignoreBounds = true;
        ch.userData.ignoreRaycast = true;
      });
      this.scene.add(g);
      this.ghostGroup = g;
      this.ghostCatalogId = catalogId;
    }

    const { width, depth, height } = state.dimensions;
    if ((def.placement === 'wall' || def.placement === 'opening') && this.builtRoom) {
      const hits = this.raycaster.intersectObjects([this.builtRoom.wallHitNorth, this.builtRoom.wallHitWest], false);
      if (hits.length === 0) {
        this.ghostGroup.visible = false;
        this.ghostPlacement = null;
        return;
      }
      const hit = hits[0];
      const isNorth = hit.object === this.builtRoom.wallHitNorth;
      const wall: WallSide = isNorth ? 'north' : 'west';
      const wallLen = isNorth ? width : depth;
      const rawWallPos = isNorth ? hit.point.x + width / 2 : depth / 2 - hit.point.z;
      const wallPos = snap(clamp(rawWallPos, def.size[0] / 2 + 0.16, wallLen - def.size[0] / 2 - 0.16));
      const isDoor = def.id.startsWith('door_');
      const mountY = isDoor
        ? 0
        : def.placement === 'opening'
        ? def.defaultMountY ?? 1.0
        : snap(clamp(hit.point.y - def.size[1] / 2, 0.35, height - def.size[1] - 0.12));
      const wpos = wallToWorld(wall, wallPos, mountY, width, depth, def.size[2] / 2 + 0.02);
      this.ghostGroup.visible = true;
      this.ghostGroup.position.set(wpos.x, wpos.y, wpos.z);
      this.ghostGroup.rotation.set(0, wpos.rotY, 0);
      this.ghostPlacement = {
        x: 0,
        y: mountY,
        z: 0,
        wall,
        wallPos,
        rotation: wall === 'west' ? Math.PI / 2 : 0,
      };
      return;
    }

    // Check stackable host surfaces first when dragging surface clutter
    if (def.placement === 'surface') {
      const hostCandidates: THREE.Object3D[] = [];
      for (const other of state.items) {
        const oDef = CATALOG_MAP[other.catalogId];
        if (!oDef?.surfaces || oDef.surfaces.length === 0) continue;
        const m = this.objects.get(other.uid);
        if (m) hostCandidates.push(m.group);
      }
      if (hostCandidates.length > 0) {
        const hits = this.raycaster.intersectObjects(hostCandidates, true);
        if (hits.length > 0) {
          let curr: THREE.Object3D | null = hits[0].object;
          let hostUid: string | null = null;
          while (curr) {
            if (curr.userData?.uid) {
              hostUid = curr.userData.uid;
              break;
            }
            curr = curr.parent;
          }
          const host = hostUid ? roomStore.findItem(hostUid) : undefined;
          const hDef = host ? CATALOG_MAP[host.catalogId] : null;
          if (host && hDef?.surfaces && !host.wall) {
            const surf = hDef.surfaces[0];
            const dx = hits[0].point.x - host.x;
            const dz = hits[0].point.z - host.z;
            const cos = Math.cos(host.rotation);
            const sin = Math.sin(host.rotation);
            const lx = clamp(dx * cos - dz * sin, surf.minX, surf.maxX);
            const lz = clamp(dx * sin + dz * cos, surf.minZ, surf.maxZ);
            const wx = host.x + lx * cos + lz * sin;
            const wz = host.z - lx * sin + lz * cos;
            const wy = host.y + surf.y;
            this.gizmo.showSnapSurface(host.x, host.y, host.z, host.rotation, surf);
            this.ghostGroup.visible = true;
            this.ghostGroup.position.set(wx, wy, wz);
            this.ghostGroup.rotation.set(0, 0, 0);
            this.ghostPlacement = { x: wx, y: wy, z: wz, parentUid: host.uid, rotation: 0 };
            return;
          }
        }
      }
      this.gizmo.hideSnapSurface();
    }

    // Floor or rug placement via floorPlane intersection
    const hitFloor = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.floorPlane, hitFloor)) {
      this.ghostGroup.visible = false;
      this.ghostPlacement = null;
      return;
    }
    const marginX = Math.min(width / 2 - 0.25, def.size[0] / 2 + 0.06);
    const marginZ = Math.min(depth / 2 - 0.25, def.size[2] / 2 + 0.06);
    const px = snap(clamp(hitFloor.x, -width / 2 + marginX, width / 2 - marginX));
    const pz = snap(clamp(hitFloor.z, -depth / 2 + marginZ, depth / 2 - marginZ));
    this.ghostGroup.visible = true;
    this.ghostGroup.position.set(px, 0, pz);
    this.ghostGroup.rotation.set(0, 0, 0);
    this.ghostPlacement = { x: px, y: 0, z: pz, rotation: 0 };
  }

  dropGhostPreview(catalogId: string, clientX: number, clientY: number): void {
    this.updateGhostPreview(catalogId, clientX, clientY);
    const placed = this.ghostPlacement;
    const def = CATALOG_MAP[catalogId];
    this.cancelGhostPreview();
    if (!placed || !def) {
      this.spawnCatalogItem(catalogId);
      return;
    }
    const uid = generateUid(catalogId.slice(0, 4));
    const item: PlacedItem = {
      uid,
      catalogId,
      x: placed.x,
      y: placed.y,
      z: placed.z,
      rotation: placed.rotation,
      wall: placed.wall,
      wallPos: placed.wallPos,
      parentUid: placed.parentUid,
      colors: {},
      active: def.interactive === 'light' || def.interactive === 'fan' || def.interactive === 'tv' ? true : undefined,
      variant: def.interactive === 'tv' ? 1 : undefined,
    };
    roomStore.dispatch({ type: 'PLACE_ITEM', item });
    cozyAudio.playPop(1.12);
    if (!item.wall) {
      this.spawnDustPuff(item.x, item.y, item.z, Math.max(def.size[0], def.size[2]) * 0.45);
    }
    this.selectItem(uid);
  }

  cancelGhostPreview(): void {
    this.gizmo.hideSnapSurface();
    if (this.ghostGroup) {
      this.scene.remove(this.ghostGroup);
      this.ghostGroup.traverse((ch) => {
        if (ch instanceof THREE.Mesh || ch instanceof THREE.LineSegments) {
          ch.geometry.dispose();
          if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose());
          else ch.material.dispose();
        }
      });
      this.ghostGroup = null;
    }
    this.ghostCatalogId = null;
    this.ghostPlacement = null;
  }

  rotateSelected(): void {
    if (!this.selectedUid) return;
    const item = roomStore.findItem(this.selectedUid);
    if (!item) return;
    const def = CATALOG_MAP[item.catalogId];
    if (!def) return;
    if (def.placement === 'wall' || def.placement === 'opening') {
      // Flip between North and West wall and pick an open non-overlapping spot!
      const state = roomStore.getState();
      const nextWall: WallSide = item.wall === 'north' ? 'west' : 'north';
      const wallLen = nextWall === 'north' ? state.dimensions.width : state.dimensions.depth;
      const existing = state.items.filter((i) => i.uid !== item.uid && i.wall === nextWall && i.wallPos !== undefined);
      let nextPos = clamp(item.wallPos ?? wallLen / 2, def.size[0] / 2 + 0.25, wallLen - def.size[0] / 2 - 0.25);
      const candidates = [0.22, 0.78, 0.5, 0.35, 0.65, 0.16, 0.84];
      for (const frac of candidates) {
        const p = clamp(wallLen * frac, def.size[0] / 2 + 0.25, wallLen - def.size[0] / 2 - 0.25);
        const collides = existing.some((e) => {
          const eDef = CATALOG_MAP[e.catalogId];
          const minGap = ((eDef?.size[0] ?? 0.6) + def.size[0]) * 0.5 + 0.14;
          return Math.abs((e.wallPos ?? 0) - p) < minGap && Math.abs((e.y ?? 1) - item.y) < 1.1;
        });
        if (!collides) {
          nextPos = p;
          break;
        }
      }
      roomStore.dispatch({
        type: 'MOVE_ITEM',
        uid: item.uid,
        x: 0,
        y: item.y,
        z: 0,
        wall: nextWall,
        wallPos: snap(nextPos),
        rotation: nextWall === 'west' ? Math.PI / 2 : 0,
      });
      cozyAudio.playTick(1.1);
      return;
    }
    const nextRot = (Math.round(item.rotation / (Math.PI / 2)) + 1) * (Math.PI / 2);
    roomStore.dispatch({ type: 'ROTATE_ITEM', uid: item.uid, rotation: nextRot });
    const managed = this.objects.get(item.uid);
    if (managed) {
      managed.bounceT = 0.85;
      this.spawnDustPuff(item.x, item.y, item.z, Math.max(def.size[0], def.size[2]) * 0.35, 4);
    }
    cozyAudio.playTick(1.05);
  }

  duplicateSelected(): void {
    if (!this.selectedUid) return;
    const item = roomStore.findItem(this.selectedUid);
    if (!item) return;
    const state = roomStore.getState();
    const uid = generateUid('dup');
    const copy: PlacedItem = {
      ...JSON.parse(JSON.stringify(item)),
      uid,
      parentUid: undefined,
    };
    if (copy.wall) {
      const wallLen = copy.wall === 'north' ? state.dimensions.width : state.dimensions.depth;
      copy.wallPos = clamp((copy.wallPos ?? wallLen / 2) + 0.65, 0.5, wallLen - 0.5);
    } else {
      copy.x = clamp(copy.x + 0.55, -state.dimensions.width / 2 + 0.4, state.dimensions.width / 2 - 0.4);
      copy.z = clamp(copy.z + 0.55, -state.dimensions.depth / 2 + 0.4, state.dimensions.depth / 2 - 0.4);
      copy.y = 0;
    }
    roomStore.dispatch({ type: 'PLACE_ITEM', item: copy });
    cozyAudio.playPop(1.15);
    if (!copy.wall) {
      const copyDef = CATALOG_MAP[copy.catalogId];
      this.spawnDustPuff(copy.x, copy.y, copy.z, Math.max(copyDef?.size[0] ?? 0.6, copyDef?.size[2] ?? 0.6) * 0.42);
    }
    this.selectItem(uid);
  }

  deleteSelected(): void {
    if (!this.selectedUid) return;
    const uid = this.selectedUid;
    this.selectItem(null);
    roomStore.dispatch({ type: 'DELETE_ITEM', uid });
    cozyAudio.playDelete();
  }

  triggerInteraction(uid: string): void {
    const item = roomStore.findItem(uid);
    if (!item) return;
    const def = CATALOG_MAP[item.catalogId];
    if (!def?.interactive) return;

    if (def.interactive === 'fish') {
      cozyAudio.playBubbles();
      const obj = this.objects.get(uid);
      if (obj) {
        obj.fishFeedT = 4.8;
        obj.bounceT = 0.55;
        const pos = new THREE.Vector3();
        obj.group.getWorldPosition(pos);
        this.spawnFishFood(pos.x, pos.y + 0.29, pos.z);
        this.spawnHearts(pos.x, pos.y + 0.32, pos.z);
      }
      this.callbacks.onStatusHint?.('Blub blub! 🐟 Your goldfish loved the snack!');
      return;
    }

    if (def.interactive === 'pet') {
      const isPuppy = def.id === 'golden_puppy';
      if (isPuppy) cozyAudio.playBark();
      else cozyAudio.playMeow();
      const obj = this.objects.get(uid);
      if (obj) {
        const wasAsleep = obj.catBrain?.mode === 'sleeping' || obj.catBrain?.mode === 'lying_down';
        if (!wasAsleep) {
          obj.bounceT = 1.0;
          if (obj.catBrain) obj.catBrain.happyTimer = 0.85;
        }
        const pos = new THREE.Vector3();
        obj.group.getWorldPosition(pos);
        this.spawnHearts(pos.x, pos.y + (isPuppy ? 0.42 : 0.34), pos.z);
        this.commandCatMove(obj);
      }
      this.callbacks.onStatusHint?.(
        isPuppy ? 'Woof woof! 🐶 Cozy Puppy is trotting over!' : 'Meow! 🐱 Cozy Cat is hopping to a new spot!'
      );
      return;
    }

    if (def.interactive === 'art') {
      const nextVar = ((item.variant ?? 0) + 1) % ART_GALLERY_NAMES.length;
      roomStore.dispatch({ type: 'SET_ITEM_VARIANT', uid, variant: nextVar });
      cozyAudio.playChime();
      const obj = this.objects.get(uid);
      if (obj) obj.bounceT = 0.45;
      this.callbacks.onStatusHint?.(`Artwork: ${ART_GALLERY_NAMES[nextVar]} 🎨`);
      return;
    }

    if (def.interactive === 'tv') {
      const curCh = item.variant ?? (item.active === false ? 0 : 1);
      const nextCh = (curCh + 1) % TV_CHANNEL_NAMES.length;
      roomStore.dispatch({ type: 'SET_ITEM_VARIANT', uid, variant: nextCh });
      roomStore.dispatch({ type: 'TOGGLE_ITEM_ACTIVE', uid, active: nextCh > 0 }, false);
      cozyAudio.playSwitch(nextCh > 0);
      this.callbacks.onStatusHint?.(`Cozy TV: ${TV_CHANNEL_NAMES[nextCh]} 📺`);
      return;
    }

    if (def.interactive === 'fan') {
      const nextActive = item.active === false ? true : false;
      roomStore.dispatch({ type: 'TOGGLE_ITEM_ACTIVE', uid, active: nextActive });
      cozyAudio.playSwitch(nextActive);
      this.callbacks.onStatusHint?.(nextActive ? 'Ceiling fan & light on 🌀' : 'Ceiling fan turned off');
      return;
    }

    if (def.interactive === 'action') {
      const obj = this.objects.get(uid);
      const pos = new THREE.Vector3();
      obj?.group.getWorldPosition(pos);

      if (def.id === 'toaster_retro') {
        cozyAudio.playToasterPop();
        if (obj) {
          obj.actionT = 2.4;
          obj.bounceT = 0.65;
          this.spawnSteamPuff(pos.x, pos.y + 0.24, pos.z, 0.9);
        }
        this.callbacks.onStatusHint?.('Pop! 🍞 Golden toast is ready!');
        return;
      }
      if (def.id === 'printer_desk') {
        cozyAudio.playPrinter();
        if (obj) {
          obj.actionT = 2.6;
          obj.bounceT = 0.45;
        }
        this.callbacks.onStatusHint?.('Whirr… 🖨️ Printing a fresh page!');
        return;
      }
      if (def.id === 'piano_upright') {
        cozyAudio.playPianoChord();
        if (obj) {
          obj.bounceT = 0.45;
          for (let i = 0; i < 3; i++) {
            this.spawnMusicNote(pos.x + (i - 1) * 0.22, pos.y + 1.15 + i * 0.08, pos.z);
          }
        }
        this.callbacks.onStatusHint?.('Playing a cozy piano melody! 🎹');
        return;
      }
      if (def.id === 'wall_clock') {
        cozyAudio.playChime();
        if (obj) obj.bounceT = 0.5;
        this.callbacks.onStatusHint?.('Ding-dong! 🕰️ Cozy clock chime!');
        return;
      }
    }

    const nextActive = !item.active;
    roomStore.dispatch({ type: 'TOGGLE_ITEM_ACTIVE', uid, active: nextActive });

    if (def.interactive === 'water') {
      if (def.id === 'clawfoot_tub') {
        if (nextActive) cozyAudio.playBubbles();
        else cozyAudio.playWaterTap(false);
        this.callbacks.onStatusHint?.(nextActive ? 'Bubble bath running! 🛁🫧' : 'Bath drained');
      } else {
        cozyAudio.playWaterTap(nextActive);
        this.callbacks.onStatusHint?.(nextActive ? 'Tap water running 🚰' : 'Faucet turned off');
      }
      return;
    }

    if (def.interactive === 'cook') {
      if (def.id === 'microwave_retro') {
        if (nextActive) cozyAudio.playSwitch(true);
        else cozyAudio.playMicrowaveDing();
        this.callbacks.onStatusHint?.(nextActive ? 'Microwave heating… 📡' : 'Ding! 📡 Food is warm!');
      } else if (def.id === 'kitchen_stove') {
        if (nextActive) cozyAudio.playSizzle();
        else cozyAudio.playSwitch(false);
        this.callbacks.onStatusHint?.(nextActive ? 'Burners glowing & simmering! 🍳' : 'Stove turned off');
      } else if (def.id === 'espresso_machine') {
        if (nextActive) cozyAudio.playSizzle();
        else cozyAudio.playSwitch(false);
        this.callbacks.onStatusHint?.(nextActive ? 'Brewing fresh espresso! ☕' : 'Espresso maker off');
      } else {
        cozyAudio.playSwitch(nextActive);
        this.callbacks.onStatusHint?.(nextActive ? 'Steaming hot coffee! ☕' : 'Coffee cooled');
      }
      return;
    }

    if (def.interactive === 'motion') {
      cozyAudio.playSwitch(nextActive);
      if (def.id === 'vinyl_player') {
        this.callbacks.onStatusHint?.(nextActive ? 'Spinning cozy vinyl! 🎵' : 'Record paused');
      } else if (def.id === 'rocking_chair') {
        this.callbacks.onStatusHint?.(nextActive ? 'Rocking gently… 🪑' : 'Rocking chair still');
      }
      return;
    }

    cozyAudio.playSwitch(nextActive);
    if (def.interactive === 'blinds') {
      this.callbacks.onStatusHint?.(nextActive ? 'Blinds lowered 🪟' : 'Blinds opened ☀️');
    } else if (def.interactive === 'door') {
      this.callbacks.onStatusHint?.(nextActive ? 'Door opened 🚪' : 'Door closed 🚪');
    } else if (def.interactive === 'light') {
      this.callbacks.onStatusHint?.(nextActive ? 'Turned on 💡' : 'Turned off');
    }
  }

  /** Capture a crisp HUD-free postcard PNG data URL */
  capturePostcard(): string {
    const prevGizmo = this.gizmo.group.visible;
    this.gizmo.group.visible = false;
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    this.gizmo.group.visible = prevGizmo;
    cozyAudio.playShutter();
    return dataUrl;
  }

  // ---- STATE SYNCHRONIZATION ----

  private syncFromState(state: RoomState): void {
    const rain = Boolean(state.rain);
    this.applyMood(state.mood, rain);
    cozyAudio.setRain(rain);

    // Build structural signature (dimensions + surfaces + mood + rain + all opening items)
    const openingsSig = state.items
      .filter((i) => CATALOG_MAP[i.catalogId]?.placement === 'opening')
      .map((i) => `${i.uid}:${i.catalogId}:${i.wall}:${i.wallPos}:${i.y}:${i.active ? 1 : 0}:${JSON.stringify(i.colors)}`)
      .join('|');
    const structKey = `${state.dimensions.width}x${state.dimensions.depth}x${state.dimensions.height}|${JSON.stringify(state.surfaces)}|${state.mood}|r${rain ? 1 : 0}|${openingsSig}`;

    if (structKey !== this.roomStructKey) {
      this.roomStructKey = structKey;
      if (this.builtRoom) {
        this.scene.remove(this.builtRoom.group);
        this.builtRoom.dispose();
      }
      this.builtRoom = buildRoom(state);
      this.scene.add(this.builtRoom.group);
      this.scene.updateMatrixWorld(true);
      // Adjust shadow camera frustum to include room + expanded exterior garden grove
      const span = Math.max(state.dimensions.width, state.dimensions.depth) * 1.75;
      this.sunLight.shadow.camera.left = -span;
      this.sunLight.shadow.camera.right = span;
      this.sunLight.shadow.camera.top = span;
      this.sunLight.shadow.camera.bottom = -span;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }

    // Build / rebuild surrounding exterior world whenever size, mood, rain, or setting changes
    const setting = state.setting || 'garden';
    const extKey = `${state.dimensions.width}x${state.dimensions.depth}|${state.mood}|r${rain ? 1 : 0}|${setting}`;
    if (extKey !== this.exteriorKey) {
      const prevSize = this.exteriorKey.split('|')[0];
      const nextSize = `${state.dimensions.width}x${state.dimensions.depth}`;
      this.exteriorKey = extKey;
      if (this.builtExterior) {
        this.scene.remove(this.builtExterior.group);
        this.builtExterior.dispose();
      }
      this.builtExterior = buildExterior(state);
      this.scene.add(this.builtExterior.group);
      // Hide flat studio grid backdrop so the full painted sky & clouds fill the entire screen!
      this.backdropPlane.visible = false;
      this.applyMood(state.mood, Boolean(state.rain), setting);
      // Smoothly re-frame camera when user resizes room dimensions!
      if (prevSize && prevSize !== nextSize && !this.closeUpMode && !this.welcomeIdleMode) {
        this.targetZoom = this.getDefaultZoom(state);
      }
    }

    // Reconcile non-opening 3D GLB items
    const activeIds = new Set<string>();
    for (const item of state.items) {
      const def = CATALOG_MAP[item.catalogId];
      if (!def || def.placement === 'opening') continue;
      activeIds.add(item.uid);

      const existing = this.objects.get(item.uid);
      if (existing) {
        this.applyItemTransform(existing, item, state);
        this.applyItemAppearance(existing, item, state.mood, rain);
      } else {
        this.loadAndMountItem(item, state);
      }
    }

    // Remove deleted items & cleanly dispose cloned GPU materials/geometries
    for (const [uid, managed] of this.objects.entries()) {
      if (!activeIds.has(uid)) {
        this.scene.remove(managed.group);
        this.disposeManagedObject(managed);
        this.objects.delete(uid);
      }
    }

    // Validate selection still exists
    if (this.selectedUid && !state.items.some((i) => i.uid === this.selectedUid)) {
      this.selectedUid = null;
      this.callbacks.onSelect(null);
    }
    this.refreshGizmo();
  }

  private loadModelTemplate(url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
    let prom = this.modelCache.get(url);
    if (!prom) {
      prom = new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((resolve, reject) => {
        this.loader.load(
          url,
          (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations || [] }),
          undefined,
          (err) => reject(err)
        );
      });
      this.modelCache.set(url, prom);
    }
    return prom;
  }

  private loadAndMountItem(item: PlacedItem, state: RoomState): void {
    const def = CATALOG_MAP[item.catalogId];
    if (!def?.model) return;

    const group = new THREE.Group();
    group.userData = { uid: item.uid, catalogId: item.catalogId };
    const managed: ManagedObject = {
      uid: item.uid,
      catalogId: item.catalogId,
      group,
      bounceT: 0.9,
      baseScaleY: 1,
      baseScaleXZ: def.placement === 'rug' ? clamp(item.scale ?? 1, 0.5, 2.0) : 1,
    };

    // Soft warm elliptical contact shadow grounding every floor & tabletop item!
    if (def.placement === 'floor' || def.placement === 'surface') {
      const sw = Math.max(0.24, def.size[0] * 1.18);
      const sd = Math.max(0.24, def.size[2] * 1.18);
      const shMat = new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        opacity: def.placement === 'surface' ? 0.58 : 0.78,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const shMesh = new THREE.Mesh(new THREE.PlaneGeometry(sw, sd), shMat);
      shMesh.rotation.x = -Math.PI / 2;
      shMesh.position.y = def.placement === 'surface' ? 0.0025 : 0.0045;
      shMesh.userData.ignoreBounds = true;
      shMesh.userData.ignoreRaycast = true;
      group.add(shMesh);
      managed.contactShadow = shMesh;
    }

    // Real warm point light for lamps & string lights!
    if (def.lightOffset) {
      const pl = new THREE.PointLight(
        def.lightColor || '#FFD594',
        (def.lightIntensity || 1.5) * MOOD_CONFIGS[state.mood].lampMultiplier,
        def.lightDistance || 5.0,
        1.7
      );
      pl.position.set(def.lightOffset[0], def.lightOffset[1], def.lightOffset[2]);
      pl.castShadow = false;
      group.add(pl);
      managed.pointLight = pl;
    }

    this.objects.set(item.uid, managed);
    this.applyItemTransform(managed, item, state);
    this.scene.add(group);

    this.loadModelTemplate(def.model)
      .then((template) => {
        if (this.disposed || !this.objects.has(item.uid)) return;
        const hasAnims = template.animations.length > 0;
        const clone = hasAnims ? SkeletonUtils.clone(template.scene) : template.scene.clone(true);
        const isRug = def.placement === 'rug';
        clone.traverse((child) => {
          child.userData.uid = item.uid;
          if (child instanceof THREE.Mesh) {
            child.castShadow = !isRug;
            child.receiveShadow = true;
            if (child instanceof THREE.SkinnedMesh) {
              child.frustumCulled = false;
            }
            // Clone material so per-item recoloring is completely isolated
            if (Array.isArray(child.material)) {
              child.material = child.material.map((m) => m.clone());
            } else if (child.material) {
              child.material = child.material.clone();
            }
            const mat = child.material as THREE.MeshStandardMaterial;
            // Make fishbowl glass crystal-clear translucent so the swimming goldfish is unmistakable!
            if (item.catalogId === 'fishbowl' && mat?.name?.replace(/\.\d+$/, '') === 'glass') {
              mat.transparent = true;
              mat.opacity = 0.24;
              mat.roughness = 0.08;
              mat.depthWrite = false;
              child.castShadow = false;
              child.renderOrder = 2;
            }
            // Keep original base colors for resetting if needed
            if (mat && mat.color) {
              mat.userData.defaultColor = mat.color.getHex();
              mat.userData.defaultEmissive = mat.emissive ? mat.emissive.getHex() : 0x000000;
              mat.userData.defaultEmissiveIntensity = mat.emissiveIntensity ?? 0;
            }
          }
        });
        group.add(clone);
        managed.modelRoot = clone;

        // Attach lightweight procedural 3D FX for interactive appliances & decor!
        this.setupItemFX(managed, item.catalogId, clone);

        // Set up animated swimming goldfish inside crystal-clear fishbowl!
        if (item.catalogId === 'fishbowl') {
          const fishMeshes: THREE.Object3D[] = [];
          clone.traverse((ch) => {
            if (ch.name.startsWith('Fish')) {
              fishMeshes.push(ch);
            }
          });
          if (fishMeshes.length > 0) {
            const pivot = new THREE.Group();
            pivot.position.set(0, 0.168, 0);
            clone.add(pivot);
            for (const fm of fishMeshes) {
              fm.position.y -= 0.168;
              pivot.add(fm);
            }
            managed.fishPivot = pivot;
            managed.fishPhase = Math.random() * Math.PI * 2;
          }
        }

        // Initialize autonomous living cat or puppy brain + skeletal AnimationMixer (or legacy dual-pose fallback)!
        if (item.catalogId === 'cozy_cat' || item.catalogId === 'golden_puppy') {
          const isPuppy = item.catalogId === 'golden_puppy';
          const p = isPuppy ? 'Puppy' : 'Cat';
          const rig: CatRig = {
            activeModel: clone.getObjectByName(`${p}ActiveModel`),
            sleepModel: clone.getObjectByName(`${p}SleepModel`),
            torso: clone.getObjectByName(`${p}Torso`),
            head: clone.getObjectByName(`${p}Head`),
            earL: clone.getObjectByName(`${p}EarL`),
            earR: clone.getObjectByName(`${p}EarR`),
            legFL: clone.getObjectByName(`${p}LegFL`),
            legFR: clone.getObjectByName(`${p}LegFR`),
            legBL: clone.getObjectByName(`${p}LegBL`),
            legBR: clone.getObjectByName(`${p}LegBR`),
            tail: clone.getObjectByName(`${p}TailBase`),
          };

          let mixer: THREE.AnimationMixer | undefined;
          let actions: Record<string, THREE.AnimationAction> | undefined;
          let activeClip: string | undefined;
          if (template.animations.length > 0) {
            mixer = new THREE.AnimationMixer(clone);
            actions = {};
            for (const clip of template.animations) {
              if (clip.name === 'StandUp' && clip.duration > 5.0) {
                // Meshy's leopard_idle1 (0..226f @ 30fps) holds both a clean LieDown (0..36f)
                // and a clean StandUp (78..128f) without the extra trailing head-shake idle!
                const cleanLieDown = THREE.AnimationUtils.subclip(clip, 'LieDown', 0, 36, 30);
                const cleanStandUp = THREE.AnimationUtils.subclip(clip, 'StandUp', 78, 128, 30);
                actions['LieDown'] = mixer.clipAction(cleanLieDown);
                actions['StandUp'] = mixer.clipAction(cleanStandUp);
              } else if (clip.name === 'LieDown' && actions['LieDown']) {
                // Keep the clean Stand->Lie transition slice over the static lying idle
                continue;
              } else {
                actions[clip.name] = mixer.clipAction(clip);
              }
            }
            const startClip = isPuppy ? 'Idle' : (actions['Sleep'] ? 'Sleep' : 'Idle');
            if (actions[startClip]) {
              actions[startClip].reset().play();
              activeClip = startClip;
            }
          }
          // Legacy fallback only when dedicated dual meshes exist
          if (rig.activeModel && rig.sleepModel) {
            rig.activeModel.visible = isPuppy;
            rig.sleepModel.visible = !isPuppy;
          }

          managed.catBrain = {
            mode: isPuppy ? 'waking' : 'sleeping',
            isPuppy,
            steps: [],
            timer: isPuppy ? 2.5 : 600,
            zzzTimer: 2.2 + Math.random() * 1.5,
            walkPhase: 0,
            startPos: group.position.clone(),
            targetPos: group.position.clone(),
            progress: 1,
            duration: 1,
            heading: group.rotation.y,
            rig,
            mixer,
            actions,
            activeClip,
          };
        }

        const latest = roomStore.findItem(item.uid);
        if (latest) {
          const st = roomStore.getState();
          this.applyItemAppearance(managed, latest, st.mood, Boolean(st.rain));
        }
        if (this.selectedUid === item.uid) {
          this.refreshGizmo();
        }
      })
      .catch((err) => {
        console.warn('[CozyNook] Failed loading GLB:', def.model, err);
      });
  }

  private applyItemTransform(managed: ManagedObject, item: PlacedItem, state: RoomState): void {
    const def = CATALOG_MAP[item.catalogId];
    if (!def) return;
    if (def.placement === 'wall' && item.wall) {
      const pos = wallToWorld(
        item.wall,
        item.wallPos ?? state.dimensions.width / 2,
        item.y,
        state.dimensions.width,
        state.dimensions.depth,
        def.size[2] / 2 + 0.015
      );
      managed.group.position.set(pos.x, pos.y, pos.z);
      managed.group.rotation.set(0, pos.rotY, 0);
    } else {
      // Do not snap an actively walking/jumping cat mid-stride unless the user is dragging it!
      if (!managed.catBrain || managed.catBrain.mode === 'sleeping' || this.dragItemUid === item.uid) {
        managed.group.position.set(item.x, item.y, item.z);
        managed.group.rotation.set(0, item.rotation, 0);
      }
      if (def.placement === 'rug') {
        const s = clamp(item.scale ?? 1, 0.5, 2.0);
        managed.baseScaleXZ = s;
        if (managed.bounceT <= 0) {
          managed.group.scale.set(s, 1, s);
        }
      }
    }
  }

  private applyItemAppearance(managed: ManagedObject, item: PlacedItem, mood: LightingMood, rain = false): void {
    const def = CATALOG_MAP[item.catalogId];
    const isLight = def?.interactive === 'light' || def?.interactive === 'fan' || def?.interactive === 'tv';
    const isLit =
      def?.interactive === 'tv'
        ? (item.variant ?? (item.active === false ? 0 : 1)) > 0
        : isLight
        ? item.active !== false
        : false;
    const moodMult = MOOD_CONFIGS[mood].lampMultiplier * (rain ? 1.24 : 1.0);
    managed.activeFlag = Boolean(item.active);

    if (managed.contactShadow && (item.catalogId === 'ceiling_fan' || item.catalogId === 'pendant_lamp')) {
      managed.contactShadow.visible = false;
    }

    if (managed.artScreen) {
      if (item.variant !== undefined) {
        const mat = managed.artScreen.material as THREE.MeshBasicMaterial;
        mat.map = getArtPaintingTexture(item.variant);
        mat.needsUpdate = true;
        managed.artScreen.visible = true;
      } else {
        managed.artScreen.visible = false;
      }
    }

    if (managed.tvCanvasCtx && managed.tvTex) {
      const ch = item.variant ?? (item.active === false ? 0 : 1);
      managed.tvChannel = ch;
      drawTvChannelFrame(managed.tvCanvasCtx, ch, performance.now() * 0.001);
      managed.tvTex.needsUpdate = true;
    }

    if (managed.fxGroup) {
      // Toggle-driven FX show while active; one-shot action FX (toaster/printer) are driven by actionT!
      const isAction = def?.interactive === 'action';
      if (!isAction) {
        managed.fxGroup.visible = Boolean(item.active);
      }
    }

    if (managed.pointLight && def) {
      const baseI = (def.lightIntensity || 1.5) * moodMult;
      managed.cachedLit = isLit;
      managed.cachedLightBase = baseI;
      managed.pointLight.intensity = isLit ? baseI : 0;
    }

    managed.group.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (!std || !std.name) continue;
        // Strip Blender duplicate suffix like ".001" if ever present
        const slotName = std.name.replace(/\.\d+$/, '');
        if (item.colors[slotName]) {
          std.color.set(item.colors[slotName]);
        } else if (std.userData.defaultColor !== undefined) {
          std.color.setHex(std.userData.defaultColor);
        }
        if (isLight && (slotName === 'lamp_bulb' || slotName === 'lamp_shade' || slotName === 'fire_glow' || slotName === 'screen_glow')) {
          if (isLit) {
            const glowHex =
              item.colors[slotName] ||
              (slotName === 'fire_glow'
                ? '#FF8A33'
                : slotName === 'screen_glow'
                ? '#8AD2EC'
                : slotName === 'lamp_bulb'
                ? '#FFE299'
                : '#FFDFB0');
            std.emissive.set(glowHex);
            std.emissiveIntensity =
              slotName === 'fire_glow'
                ? 2.8 * moodMult
                : slotName === 'screen_glow'
                ? 1.15
                : slotName === 'lamp_bulb'
                ? 2.2 * moodMult
                : 0.35 * moodMult;
          } else {
            std.emissive.set('#000000');
            std.emissiveIntensity = 0;
          }
        }
      }
    });
  }

  private applyMood(mood: LightingMood, rain = false, setting?: ExteriorSetting): void {
    const cfg = MOOD_CONFIGS[mood];
    const activeSetting: ExteriorSetting = setting ?? roomStore.getState().setting ?? 'garden';

    this.scene.background = getSkyBackgroundTexture(mood, activeSetting, rain);
    this.backdropPlane.visible = false;
    this.ambientLight.color.set(rain && mood !== 'night' ? '#DFE8F2' : cfg.ambientColor);
    this.ambientLight.intensity = cfg.ambientIntensity * (rain ? 0.96 : 1.0);
    this.hemiLight.color.set(rain && mood !== 'night' ? '#D6E4F0' : cfg.hemiSky);
    this.hemiLight.groundColor.set(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity * (rain ? 0.90 : 1.0);
    this.sunLight.color.set(rain ? (mood === 'night' ? '#7090C8' : '#CFE0EE') : cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity * (rain ? 0.56 : 1.0);
    this.sunLight.position.set(...cfg.sunPos);
    this.fillLight.color.set(rain ? '#AFC4DC' : cfg.fillColor);
    this.fillLight.intensity = cfg.fillIntensity * (rain ? 1.12 : 1.0);
  }

  private getObjectByUid(uid: string): THREE.Object3D | null {
    const managed = this.objects.get(uid);
    if (managed) return managed.group;
    const opening = this.builtRoom?.openingRefs.get(uid);
    if (opening) return opening.group;
    return null;
  }

  private refreshGizmo(): void {
    if (!this.selectedUid) {
      this.gizmo.attachTo(null);
      return;
    }
    const obj = this.getObjectByUid(this.selectedUid);
    const item = roomStore.findItem(this.selectedUid);
    const def = item ? CATALOG_MAP[item.catalogId] : null;
    const showCrown = def ? def.placement !== 'opening' : true;
    this.gizmo.attachTo(obj, showCrown);
  }

  /** Builds lightweight procedural 3D FX (water streams, burner coils, toast slices, printer paper, spinning vinyl) */
  private setupItemFX(managed: ManagedObject, catalogId: string, clone: THREE.Object3D): void {
    const markFX = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData.ignoreBounds = true;
        ch.userData.ignoreRaycast = true;
      });
    };

    if (catalogId === 'kitchen_sink' || catalogId === 'bathroom_vanity') {
      const fx = new THREE.Group();
      const streamMat = new THREE.MeshBasicMaterial({ color: '#7AD4F5', transparent: true, opacity: 0.72 });
      const streamH = catalogId === 'kitchen_sink' ? 0.24 : 0.16;
      const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, streamH, 10), streamMat);
      if (catalogId === 'kitchen_sink') {
        stream.position.set(0.0, 0.94, -0.06);
      } else {
        stream.position.set(0.0, 0.87, -0.06);
      }
      const pool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.01, 14),
        new THREE.MeshBasicMaterial({ color: '#8DE0FA', transparent: true, opacity: 0.48 })
      );
      pool.position.set(stream.position.x, stream.position.y - streamH / 2 + 0.01, stream.position.z);
      fx.add(stream, pool);
      fx.visible = false;
      markFX(fx);
      managed.group.add(fx);
      managed.fxGroup = fx;
      return;
    }

    if (catalogId === 'clawfoot_tub') {
      const fx = new THREE.Group();
      const bathMat = new THREE.MeshStandardMaterial({
        color: '#7CE0F0',
        roughness: 0.12,
        metalness: 0.08,
        transparent: true,
        opacity: 0.72,
      });
      const water = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.30, 0.04, 20), bathMat);
      water.scale.set(2.15, 1, 1.02);
      water.position.set(0, 0.54, 0);
      fx.add(water);
      fx.visible = false;
      markFX(fx);
      managed.group.add(fx);
      managed.fxGroup = fx;
      return;
    }

    if (catalogId === 'kitchen_stove') {
      const fx = new THREE.Group();
      const coilMat = new THREE.MeshBasicMaterial({ color: '#FF5E2B', transparent: true, opacity: 0.9 });
      for (const [bx, bz] of [[-0.19, -0.13], [0.19, -0.13], [-0.19, 0.12], [0.19, 0.12]] as [number, number][]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.038, 0.078, 16), coilMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(bx, 0.922, bz);
        fx.add(ring);
      }
      fx.visible = false;
      markFX(fx);
      managed.group.add(fx);
      managed.fxGroup = fx;
      return;
    }

    if (catalogId === 'microwave_retro') {
      const fx = new THREE.Group();
      const glowMat = new THREE.MeshBasicMaterial({ color: '#FFD27A', transparent: true, opacity: 0.58 });
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.16), glowMat);
      pane.position.set(-0.045, 0.15, 0.178);
      fx.add(pane);
      fx.visible = false;
      markFX(fx);
      managed.group.add(fx);
      managed.fxGroup = fx;
      return;
    }

    if (catalogId === 'espresso_machine') {
      const fx = new THREE.Group();
      const coffeeMat = new THREE.MeshBasicMaterial({ color: '#4A2B18', transparent: true, opacity: 0.88 });
      const pour = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.11, 8), coffeeMat);
      pour.position.set(0, 0.16, 0.055);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), new THREE.MeshBasicMaterial({ color: '#5FE38E' }));
      led.position.set(0.075, 0.30, 0.13);
      fx.add(pour, led);
      fx.visible = false;
      markFX(fx);
      managed.group.add(fx);
      managed.fxGroup = fx;
      return;
    }

    if (catalogId === 'toaster_retro') {
      const fx = new THREE.Group();
      const toastMat = new THREE.MeshStandardMaterial({ color: '#C98A42', roughness: 0.85 });
      for (const sz of [-0.032, 0.032]) {
        const slice = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.018), toastMat);
        slice.position.set(0, 0.21, sz);
        fx.add(slice);
      }
      fx.visible = false;
      markFX(fx);
      managed.group.add(fx);
      managed.fxGroup = fx;
      return;
    }

    if (catalogId === 'printer_desk') {
      const fx = new THREE.Group();
      const paperMat = new THREE.MeshStandardMaterial({ color: '#FAF8F4', roughness: 0.7 });
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.006, 0.24), paperMat);
      sheet.position.set(0, 0.09, 0.14);
      fx.add(sheet);
      fx.visible = false;
      markFX(fx);
      managed.group.add(fx);
      managed.fxGroup = fx;
      return;
    }

    if (catalogId === 'vinyl_player') {
      // Find existing turntable disc or attach a crisp spinning vinyl platter!
      let disc: THREE.Object3D | undefined;
      clone.traverse((ch) => {
        if (/disc|record|vinyl|platter/i.test(ch.name)) disc = ch;
      });
      if (!disc) {
        const platter = new THREE.Group();
        const vinyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.125, 0.125, 0.008, 22),
          new THREE.MeshStandardMaterial({ color: '#1B1D22', roughness: 0.28, metalness: 0.25 })
        );
        const label = new THREE.Mesh(
          new THREE.CylinderGeometry(0.042, 0.042, 0.010, 16),
          new THREE.MeshBasicMaterial({ color: '#D96B52' })
        );
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.09, 0.011, 0.008),
          new THREE.MeshBasicMaterial({ color: '#383C46' })
        );
        stripe.position.x = 0.04;
        platter.add(vinyl, label, stripe);
        platter.position.set(-0.02, 0.112, 0);
        markFX(platter);
        managed.group.add(platter);
        disc = platter;
      }
      managed.vinylDisc = disc;
      return;
    }

    if (catalogId === 'ceiling_fan') {
      const blades = clone.getObjectByName('FanBlades');
      if (blades) {
        managed.fanBlades = blades;
        managed.fanSpeed = 4.6;
      }
      return;
    }

    if (catalogId === 'wall_art_large' || catalogId === 'wall_art_small') {
      const pw = catalogId === 'wall_art_large' ? 0.44 : 0.27;
      const ph = catalogId === 'wall_art_large' ? 0.58 : 0.33;
      const py = catalogId === 'wall_art_large' ? 0.36 : 0.21;
      const mat = new THREE.MeshBasicMaterial({ map: getArtPaintingTexture(0) });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat);
      plane.position.set(0, py, 0.032);
      plane.visible = false;
      markFX(plane);
      managed.group.add(plane);
      managed.artScreen = plane;
      return;
    }

    if (catalogId === 'smart_tv') {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 160;
      const ctx = c.getContext('2d')!;
      drawTvChannelFrame(ctx, 1, 0);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.54), mat);
      screen.position.set(0, 0.43, 0.045);
      markFX(screen);
      managed.group.add(screen);
      managed.tvCanvasCtx = ctx;
      managed.tvTex = tex;
      managed.tvChannel = 1;
      managed.tvFrameTimer = 0;
    }
  }

  /** Spawns soft rising steam wisps (cooker, microwave, espresso, hot coffee, toaster) */
  private spawnSteamPuff(x: number, y: number, z: number, scale = 1.0): void {
    const mat = new THREE.SpriteMaterial({
      map: getSoftDotTexture(),
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    const sz = 0.14 * scale;
    sp.scale.set(sz, sz, 1);
    sp.position.set(x + (Math.random() - 0.5) * 0.08, y, z + (Math.random() - 0.5) * 0.08);
    sp.userData.ignoreBounds = true;
    sp.userData.ignoreRaycast = true;
    this.scene.add(sp);
    this.particles.push({
      mesh: sp,
      mat,
      age: 0,
      maxAge: 1.45,
      vx: (Math.random() - 0.5) * 0.06,
      vy: 0.24 + Math.random() * 0.08,
      vz: (Math.random() - 0.5) * 0.06,
      kind: 'dust',
      baseScale: sz,
    });
  }

  /** Spawns iridescent floating soap bubble (clawfoot tub, sinks) */
  private spawnSoapBubble(x: number, y: number, z: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: Math.random() > 0.4 ? '#C9F2FF' : '#FFF4FA',
      transparent: true,
      opacity: 0.72,
    });
    const r = 0.024 + Math.random() * 0.024;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
    mesh.position.set(x + (Math.random() - 0.5) * 0.55, y, z + (Math.random() - 0.5) * 0.28);
    mesh.userData.ignoreBounds = true;
    mesh.userData.ignoreRaycast = true;
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      mat,
      age: 0,
      maxAge: 1.65,
      vx: (Math.random() - 0.5) * 0.08,
      vy: 0.30 + Math.random() * 0.12,
      vz: (Math.random() - 0.5) * 0.08,
      kind: 'zzz',
      baseScale: 1,
    });
  }

  /** Spawns floating golden music note sprite (piano & spinning record player) */
  private spawnMusicNote(x: number, y: number, z: number): void {
    if (!this.noteTexture) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.font = 'bold 46px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#F2B84B';
      ctx.fillText('♪', 32, 34);
      this.noteTexture = new THREE.CanvasTexture(c);
      this.noteTexture.colorSpace = THREE.SRGBColorSpace;
    }
    const mat = new THREE.SpriteMaterial({
      map: this.noteTexture,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(0.20, 0.20, 1);
    sp.position.set(x + (Math.random() - 0.5) * 0.14, y, z + (Math.random() - 0.5) * 0.14);
    sp.userData.ignoreBounds = true;
    sp.userData.ignoreRaycast = true;
    this.scene.add(sp);
    this.particles.push({
      mesh: sp,
      mat,
      age: 0,
      maxAge: 1.7,
      vx: (Math.random() - 0.5) * 0.10,
      vy: 0.34,
      vz: (Math.random() - 0.5) * 0.10,
      kind: 'heart',
      baseScale: 0.20,
    });
  }

  /** Drops golden fish-food flakes into the water & spawns rising bubbles */
  private spawnFishFood(x: number, y: number, z: number): void {
    // 6 golden food flakes drifting slowly down into the bowl
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#E8B04A' : '#D98C3A', transparent: true, opacity: 1 });
      const flake = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.006, 0.014), mat);
      flake.position.set(x + (Math.random() - 0.5) * 0.09, y + 0.06 + i * 0.012, z + (Math.random() - 0.5) * 0.09);
      flake.userData.ignoreBounds = true;
      flake.userData.ignoreRaycast = true;
      this.scene.add(flake);
      this.particles.push({
        mesh: flake,
        mat,
        age: -i * 0.05,
        maxAge: 1.55,
        vx: (Math.random() - 0.5) * 0.02,
        vy: -0.095,
        vz: (Math.random() - 0.5) * 0.02,
        kind: 'heart',
        baseScale: 1.0,
      });
    }
    // 4 cute translucent rising water bubbles
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#D8F3FF', transparent: true, opacity: 0.85 });
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.013 + (i % 2) * 0.005, 8, 8), mat);
      bubble.position.set(x + (Math.random() - 0.5) * 0.08, y - 0.08, z + (Math.random() - 0.5) * 0.08);
      bubble.userData.ignoreBounds = true;
      bubble.userData.ignoreRaycast = true;
      this.scene.add(bubble);
      this.particles.push({
        mesh: bubble,
        mat,
        age: -0.15 - i * 0.14,
        maxAge: 1.1,
        vx: (Math.random() - 0.5) * 0.04,
        vy: 0.24 + Math.random() * 0.08,
        vz: (Math.random() - 0.5) * 0.04,
        kind: 'heart',
        baseScale: 1.0,
      });
    }
  }

  private spawnHearts(x: number, y: number, z: number): void {
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#FF7B9C', transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 1), mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.22, y + i * 0.05, z + (Math.random() - 0.5) * 0.22);
      mesh.scale.set(1.1, 1.0, 0.5);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        mat,
        age: -i * 0.08,
        maxAge: 1.15,
        vx: (Math.random() - 0.5) * 0.25,
        vy: 0.72 + Math.random() * 0.22,
        vz: (Math.random() - 0.5) * 0.25,
        kind: 'heart',
        baseScale: 1.0,
      });
    }
  }

  /** Soft radial dust puffs when placing, dropping, or rotating furniture */
  private spawnDustPuff(x: number, y: number, z: number, radius = 0.45, count = 6): void {
    const r = clamp(radius, 0.18, 0.85);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const mat = new THREE.SpriteMaterial({
        map: getSoftDotTexture(),
        color: '#F2E7D5',
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const startR = r * 0.55;
      sprite.position.set(x + Math.cos(ang) * startR, y + 0.06, z + Math.sin(ang) * startR);
      const s = 0.16 + Math.random() * 0.08;
      sprite.scale.set(s, s, 1);
      sprite.userData.ignoreBounds = true;
      sprite.userData.ignoreRaycast = true;
      this.scene.add(sprite);
      this.particles.push({
        mesh: sprite,
        mat,
        age: 0,
        maxAge: 0.42 + Math.random() * 0.12,
        vx: Math.cos(ang) * (0.42 + Math.random() * 0.22),
        vy: 0.22 + Math.random() * 0.16,
        vz: Math.sin(ang) * (0.42 + Math.random() * 0.22),
        kind: 'dust',
        baseScale: s,
      });
    }
  }

  private getZzzTexture(): THREE.CanvasTexture {
    if (!this.zzzTexture) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, 64, 64);
      ctx.font = 'bold 42px Fredoka, Nunito, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(255, 251, 244, 0.92)';
      ctx.strokeText('z', 32, 34);
      ctx.fillStyle = '#5C7B96';
      ctx.fillText('z', 32, 34);
      this.zzzTexture = new THREE.CanvasTexture(c);
      this.zzzTexture.colorSpace = THREE.SRGBColorSpace;
    }
    return this.zzzTexture;
  }

  private spawnSleepZ(x: number, y: number, z: number): void {
    const mat = new THREE.SpriteMaterial({
      map: this.getZzzTexture(),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x + (Math.random() - 0.5) * 0.08, y + 0.28, z + (Math.random() - 0.5) * 0.08);
    sprite.scale.set(0.18, 0.18, 1);
    this.scene.add(sprite);
    this.particles.push({
      mesh: sprite,
      mat,
      age: 0,
      maxAge: 1.85,
      vx: (Math.random() - 0.5) * 0.08,
      vy: 0.26,
      vz: (Math.random() - 0.5) * 0.08,
      kind: 'zzz',
      baseScale: 0.16,
    });
  }

  // ---- POINTER & MULTI-TOUCH CONTROLS (DESKTOP + TABLET + MOBILE) ----

  private getDefaultZoom(state: RoomState): number {
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 800;
    const aspect = w / h;
    const diag = Math.hypot(state.dimensions.width, state.dimensions.depth);
    // Automatically frame the room + surrounding garden generously on phones & desktops!
    const fitSpan = Math.max(diag * 1.06, state.dimensions.height * 2.15);
    let z = this.baseFrustum / fitSpan;
    if (aspect < 0.75) {
      // Portrait phone: fit width cleanly!
      z = Math.min(z, (this.baseFrustum * aspect) / (diag * 1.15));
    } else if (aspect < 1.15) {
      z *= 0.92;
    }
    return clamp(z, 0.55, 1.55);
  }

  private fitCameraForViewport(state: RoomState): void {
    this.targetZoom = this.getDefaultZoom(state);
    this.zoom = this.targetZoom;
    this.targetPan.set(0, state.dimensions.height * 0.28, 0);
    this.pan.copy(this.targetPan);
  }

  private clientToNDC(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
  }

  private hitTestItem(clientX: number, clientY: number): { uid: string | null; isRotateGizmo: boolean; point?: THREE.Vector3 } {
    this.raycaster.setFromCamera(this.clientToNDC(clientX, clientY), this.camera);

    // 1. Check floating rotate gizmo crown first!
    if (this.gizmo.group.visible) {
      const gizHits = this.raycaster.intersectObject(this.gizmo.rotateHitMesh, false);
      if (gizHits.length > 0) {
        return { uid: this.selectedUid, isRotateGizmo: true };
      }
    }

    // 2. Check all furniture objects + wall openings
    const targets: THREE.Object3D[] = [];
    for (const m of this.objects.values()) targets.push(m.group);
    if (this.builtRoom) {
      for (const ref of this.builtRoom.openingRefs.values()) targets.push(ref.group);
    }

    const hits = this.raycaster.intersectObjects(targets, true);
    // Prefer non-rug items over rugs when clicking something sitting on top of a rug!
    let rugFallback: { uid: string; point: THREE.Vector3 } | null = null;
    for (const hit of hits) {
      if (hit.object.userData?.ignoreRaycast) continue;
      let curr: THREE.Object3D | null = hit.object;
      let foundUid: string | null = null;
      while (curr) {
        if (curr.userData?.uid) {
          foundUid = curr.userData.uid;
          break;
        }
        curr = curr.parent;
      }
      if (!foundUid) continue;
      const item = roomStore.findItem(foundUid);
      const def = item ? CATALOG_MAP[item.catalogId] : null;
      if (def?.placement === 'rug') {
        if (!rugFallback) rugFallback = { uid: foundUid, point: hit.point };
        continue;
      }
      return { uid: foundUid, isRotateGizmo: false, point: hit.point };
    }
    if (rugFallback) return { uid: rugFallback.uid, isRotateGizmo: false, point: rugFallback.point };
    return { uid: null, isRotateGizmo: false };
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.welcomeIdleMode) return;
    this.callbacks.onFirstInteraction?.();
    this.gizmo.attachHover(null);
    this.hoveredUid = null;
    this.renderer.domElement.setPointerCapture(e.pointerId);
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Multi-touch (2 fingers): pinch to zoom + 2-finger drag to pan!
    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      this.dragMode = 'pinch';
      this.dragItemUid = null;
      this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      this.lastPinchCenter = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      return;
    }

    this.dragStartClient = { x: e.clientX, y: e.clientY };
    this.lastPointer = { x: e.clientX, y: e.clientY };
    this.dragMoved = false;

    // Right-click or middle-click or Shift+click pans camera
    if (e.button === 2 || e.button === 1 || e.shiftKey) {
      this.dragMode = 'pan';
      return;
    }

    const hit = this.hitTestItem(e.clientX, e.clientY);
    if (hit.isRotateGizmo) {
      this.rotateSelected();
      this.dragMode = 'none';
      return;
    }

    if (hit.uid) {
      const now = performance.now();
      const isDoubleTap = hit.uid === this.lastTapUid && now - this.lastTapTime < 340;
      this.lastTapTime = now;
      this.lastTapUid = hit.uid;

      if (this.selectedUid !== hit.uid) {
        this.selectItem(hit.uid);
        cozyAudio.playTick(0.96);
      }

      if (isDoubleTap) {
        this.triggerInteraction(hit.uid);
        this.dragMode = 'none';
        return;
      }

      // Prepare smooth item drag (compute offset on floorPlane Y=0 so tall items NEVER jump!)
      this.dragMode = 'item';
      this.dragItemUid = hit.uid;
      const draggedManaged = this.objects.get(hit.uid);
      if (draggedManaged?.catBrain) {
        draggedManaged.catBrain.mode = 'sleeping';
        draggedManaged.catBrain.steps = [];
        draggedManaged.catBrain.timer = 600;
        draggedManaged.group.rotation.x = 0;
        draggedManaged.group.rotation.z = 0;
      }
      const item = roomStore.findItem(hit.uid);
      if (item && !item.wall) {
        const startFloorHit = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.floorPlane, startFloorHit)) {
          this.dragOffset.set(item.x - startFloorHit.x, 0, item.z - startFloorHit.z);
        } else {
          this.dragOffset.set(0, 0, 0);
        }
      } else {
        this.dragOffset.set(0, 0, 0);
      }
      return;
    }

    // Clicked empty space: start gentle orbit (and deselect on clean click without drag)
    this.dragMode = 'orbit';
    this.dragItemUid = null;
  };

  private onPointerMove = (e: PointerEvent): void => {
    // Desktop hover feedback & cursor affordances when not actively dragging!
    if (!this.activePointers.has(e.pointerId)) {
      if (!this.welcomeIdleMode && e.pointerType === 'mouse' && this.dragMode === 'none') {
        const hit = this.hitTestItem(e.clientX, e.clientY);
        if (hit.isRotateGizmo) {
          this.renderer.domElement.style.cursor = 'pointer';
          this.gizmo.attachHover(null);
          this.hoveredUid = null;
        } else if (hit.uid) {
          this.renderer.domElement.style.cursor = 'grab';
          if (hit.uid !== this.selectedUid) {
            if (this.hoveredUid !== hit.uid) {
              this.hoveredUid = hit.uid;
              this.gizmo.attachHover(this.getObjectByUid(hit.uid));
            }
          } else {
            this.gizmo.attachHover(null);
            this.hoveredUid = null;
          }
        } else {
          this.renderer.domElement.style.cursor = 'default';
          if (this.hoveredUid !== null) {
            this.hoveredUid = null;
            this.gizmo.attachHover(null);
          }
        }
      }
      return;
    }
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Handle 2-finger pinch zoom + pan on mobile/tablet
    if (this.dragMode === 'pinch' && this.activePointers.size >= 2) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const center = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      if (this.lastPinchDist > 5) {
        this.zoomBy(dist / this.lastPinchDist);
      }
      this.applyPanDelta(center.x - this.lastPinchCenter.x, center.y - this.lastPinchCenter.y);
      this.lastPinchDist = dist;
      this.lastPinchCenter = center;
      return;
    }

    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer = { x: e.clientX, y: e.clientY };

    const totalDist = Math.hypot(e.clientX - this.dragStartClient.x, e.clientY - this.dragStartClient.y);
    if (totalDist > 6 && !this.dragMoved) {
      this.dragMoved = true;
      if (this.dragMode === 'item') {
        roomStore.checkpoint();
      }
    }

    if (this.dragMode === 'orbit') {
      this.targetAzimuth -= dx * 0.0068;
      if (!this.freeOrbit360) {
        this.targetAzimuth = clamp(this.targetAzimuth, -0.28, Math.PI * 0.5 + 0.28);
      }
      this.targetElevation = clamp(this.targetElevation + dy * 0.0052, 0.28, 1.15);
      return;
    }

    if (this.dragMode === 'pan') {
      this.applyPanDelta(dx, dy);
      return;
    }

    if (this.dragMode === 'item' && this.dragMoved && this.dragItemUid) {
      this.dragItemToClient(this.dragItemUid, e.clientX, e.clientY, e.altKey);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    try {
      this.renderer.domElement.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (this.activePointers.size === 1) {
      const remaining = Array.from(this.activePointers.values())[0];
      this.lastPointer = { x: remaining.x, y: remaining.y };
      this.dragMode = 'orbit';
      return;
    }

    if (this.dragMode === 'orbit' && !this.dragMoved) {
      this.selectItem(null);
    } else if (this.dragMode === 'item' && this.dragMoved) {
      cozyAudio.playPop(0.95);
      if (this.dragItemUid) {
        const dropped = this.objects.get(this.dragItemUid);
        const item = roomStore.findItem(this.dragItemUid);
        const def = item ? CATALOG_MAP[item.catalogId] : null;
        if (dropped && item && def && !item.wall) {
          dropped.bounceT = 1.0;
          this.spawnDustPuff(item.x, item.y, item.z, Math.max(def.size[0], def.size[2]) * 0.44);
        }
      }
    }

    this.gizmo.hideSnapSurface();
    this.dragMode = 'none';
    this.dragItemUid = null;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.welcomeIdleMode) return;
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.92 : 1.09;
    this.zoomBy(factor);
  };

  private applyPanDelta(dx: number, dy: number): void {
    const h = this.container.clientHeight || 800;
    const worldPerPx = this.baseFrustum / this.zoom / h;
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    this.camera.matrixWorld.extractBasis(right, up, new THREE.Vector3());
    this.targetPan.addScaledVector(right, -dx * worldPerPx);
    this.targetPan.addScaledVector(up, dy * worldPerPx);
    this.targetPan.x = clamp(this.targetPan.x, -4.5, 4.5);
    this.targetPan.y = clamp(this.targetPan.y, 0.1, 3.6);
    this.targetPan.z = clamp(this.targetPan.z, -4.5, 4.5);
  }

  private dragItemToClient(uid: string, clientX: number, clientY: number, freeSnap: boolean): void {
    const item = roomStore.findItem(uid);
    if (!item) return;
    const def = CATALOG_MAP[item.catalogId];
    if (!def) return;
    const state = roomStore.getState();
    const { width, depth, height } = state.dimensions;

    this.raycaster.setFromCamera(this.clientToNDC(clientX, clientY), this.camera);

    // 1. Wall-mounted items & Recessed Openings (Windows/Doors)
    if ((def.placement === 'wall' || def.placement === 'opening') && this.builtRoom) {
      const hits = this.raycaster.intersectObjects([this.builtRoom.wallHitNorth, this.builtRoom.wallHitWest], false);
      if (hits.length === 0) return;
      const hit = hits[0];
      const isNorth = hit.object === this.builtRoom.wallHitNorth;
      const wall: WallSide = isNorth ? 'north' : 'west';
      const wallLen = isNorth ? width : depth;
      const rawWallPos = isNorth ? hit.point.x + width / 2 : depth / 2 - hit.point.z;
      const halfSpan = def.size[0] / 2 + 0.16;
      const wallPos = clamp(freeSnap ? rawWallPos : snap(rawWallPos), halfSpan, wallLen - halfSpan);
      const isDoor = def.id.startsWith('door_');
      const mountY = isDoor
        ? 0
        : clamp(freeSnap ? hit.point.y - def.size[1] / 2 : snap(hit.point.y - def.size[1] / 2), 0.35, height - def.size[1] - 0.12);
      roomStore.dispatch(
        {
          type: 'MOVE_ITEM',
          uid,
          x: 0,
          y: mountY,
          z: 0,
          wall,
          wallPos,
          rotation: wall === 'west' ? Math.PI / 2 : 0,
        },
        false
      );
      return;
    }

    // 2. Stackable surface clutter items (coffee mug, books, table lamp, laptop, cozy cat, etc.)
    if (def.placement === 'surface') {
      const hostCandidates: THREE.Object3D[] = [];
      for (const other of state.items) {
        if (other.uid === uid) continue;
        const oDef = CATALOG_MAP[other.catalogId];
        if (!oDef?.surfaces || oDef.surfaces.length === 0) continue;
        const m = this.objects.get(other.uid);
        if (m) hostCandidates.push(m.group);
      }
      if (hostCandidates.length > 0) {
        const hits = this.raycaster.intersectObjects(hostCandidates, true);
        if (hits.length > 0) {
          const hit = hits[0];
          let curr: THREE.Object3D | null = hit.object;
          let hostUid: string | null = null;
          while (curr) {
            if (curr.userData?.uid) {
              hostUid = curr.userData.uid;
              break;
            }
            curr = curr.parent;
          }
          if (hostUid) {
            const host = roomStore.findItem(hostUid);
            const hDef = host ? CATALOG_MAP[host.catalogId] : null;
            if (host && hDef?.surfaces && !host.wall) {
              const surf = hDef.surfaces[0];
              // Clamp within host surface in host local space (exact Three.js Y-rotation)
              const dx = hit.point.x - host.x;
              const dz = hit.point.z - host.z;
              const cos = Math.cos(host.rotation);
              const sin = Math.sin(host.rotation);
              const lx = clamp(dx * cos - dz * sin, surf.minX, surf.maxX);
              const lz = clamp(dx * sin + dz * cos, surf.minZ, surf.maxZ);
              const wx = host.x + lx * cos + lz * sin;
              const wz = host.z - lx * sin + lz * cos;
              this.gizmo.showSnapSurface(host.x, host.y, host.z, host.rotation, surf);
              roomStore.dispatch(
                {
                  type: 'MOVE_ITEM',
                  uid,
                  x: wx,
                  y: host.y + surf.y,
                  z: wz,
                  parentUid: host.uid,
                },
                false
              );
              return;
            }
          }
        }
      }
      this.gizmo.hideSnapSurface();
    }

    // 3. Floor & Rug placement
    const floorHit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.floorPlane, floorHit)) return;

    const rawX = floorHit.x + this.dragOffset.x;
    const rawZ = floorHit.z + this.dragOffset.z;
    const rot = Math.abs(Math.sin(item.rotation)) > 0.7;
    const rugScale = def.placement === 'rug' ? clamp(item.scale ?? 1, 0.5, 2.0) : 1;
    const halfX = ((rot ? def.size[2] : def.size[0]) * rugScale) / 2 + 0.04;
    const halfZ = ((rot ? def.size[0] : def.size[2]) * rugScale) / 2 + 0.04;

    const x = clamp(freeSnap ? rawX : snap(rawX), -width / 2 + halfX, width / 2 - halfX);
    const z = clamp(freeSnap ? rawZ : snap(rawZ), -depth / 2 + halfZ, depth / 2 - halfZ);
    const y = def.placement === 'surface' ? 0.025 : 0;

    roomStore.dispatch({ type: 'MOVE_ITEM', uid, x, y, z, parentUid: '' }, false);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) roomStore.redo();
      else roomStore.undo();
      cozyAudio.playTick(0.95);
      return;
    }
    if (e.key.toLowerCase() === 'r' && this.selectedUid) {
      e.preventDefault();
      this.rotateSelected();
    } else if ((e.key === 'Backspace' || e.key === 'Delete') && this.selectedUid) {
      e.preventDefault();
      this.deleteSelected();
    } else if (e.key.toLowerCase() === 'd' && this.selectedUid && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      this.duplicateSelected();
    } else if (e.key === 'Escape') {
      this.selectItem(null);
    }
  };

  private onResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.camera.left = (-this.baseFrustum * aspect) / 2;
    this.camera.right = (this.baseFrustum * aspect) / 2;
    this.camera.top = this.baseFrustum / 2;
    this.camera.bottom = -this.baseFrustum / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (!this.closeUpMode) {
      this.targetZoom = this.getDefaultZoom(roomStore.getState());
    }
  };

  private onVisibilityChange = (): void => {
    if (this.disposed) return;
    if (document.hidden) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    } else if (!this.rafId) {
      this.clock.getDelta(); // reset dt spike after background pause
      this.animate();
    }
  };

  private disposeManagedObject(managed: ManagedObject): void {
    if (managed.catBrain?.mixer) {
      managed.catBrain.mixer.stopAllAction();
      managed.catBrain.mixer.uncacheRoot(managed.catBrain.mixer.getRoot());
    }
    managed.group.traverse((ch) => {
      if (ch instanceof THREE.Mesh) {
        if (ch === managed.contactShadow) ch.geometry?.dispose();
        const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
        for (const m of mats) m?.dispose?.();
      }
    });
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // Gentle breathing camera drift on landing hero screen
    const idleAzOffset = this.welcomeIdleMode ? Math.sin(elapsed * 0.32) * 0.055 : 0;
    const damp = 1 - Math.exp(-10 * dt);
    this.azimuth += (this.targetAzimuth + idleAzOffset - this.azimuth) * damp;
    this.elevation += (this.targetElevation - this.elevation) * damp;
    this.zoom += (this.targetZoom - this.zoom) * damp;
    this.pan.lerp(this.targetPan, damp);

    const dist = 18;
    const horiz = dist * Math.cos(this.elevation);
    this.camera.position.set(
      this.pan.x + Math.sin(this.azimuth) * horiz,
      this.pan.y + Math.sin(this.elevation) * dist,
      this.pan.z + Math.cos(this.azimuth) * horiz
    );
    this.camera.lookAt(this.pan);
    this.camera.zoom = this.zoom;
    this.camera.updateProjectionMatrix();

    // Living cozy animations (plants swaying, swimming goldfish, autonomous jumping cat, flickering fire!)
    for (const managed of this.objects.values()) {
      const def = CATALOG_MAP[managed.catalogId];

      // 1. Animated swimming goldfish inside fishbowl (swims excitedly to surface when fed!)
      if (managed.fishPivot) {
        const excited = (managed.fishFeedT ?? 0) > 0;
        if (excited) {
          managed.fishFeedT = Math.max(0, (managed.fishFeedT ?? 0) - dt);
        }
        const speed = excited ? 3.2 : 1.35;
        managed.fishPhase = (managed.fishPhase ?? 0) + dt * speed;
        const t = managed.fishPhase;
        const r = excited ? 0.042 : 0.062;
        const fx = Math.cos(t) * r;
        const fz = Math.sin(t) * r * 0.84;
        const vx = -Math.sin(t) * r;
        const vz = Math.cos(t) * r * 0.84;
        const targetY = excited ? 0.215 + Math.sin(t * 2.5) * 0.016 : 0.168 + Math.sin(t * 1.8) * 0.016;
        const fy = THREE.MathUtils.lerp(managed.fishPivot.position.y, targetY, Math.min(1, dt * 6));
        managed.fishPivot.position.set(fx, fy, fz);
        // Fish nose points along +X in local space; rotation.y = atan2(-vz, vx) aligns +X with (vx, vz)
        managed.fishPivot.rotation.y = Math.atan2(-vz, vx) + Math.sin(elapsed * (excited ? 16 : 8.5)) * (excited ? 0.16 : 0.09);
      }

      // 2. Subtle crackling fireplace / candle flicker (uses cached intensity — zero per-frame store lookups!)
      if (managed.pointLight && managed.cachedLit && managed.cachedLightBase && (managed.catalogId === 'cozy_fireplace' || managed.catalogId === 'candle_trio')) {
        managed.pointLight.intensity = managed.cachedLightBase * (0.92 + Math.sin(elapsed * 11.5) * 0.06 + Math.sin(elapsed * 19.3) * 0.04);
      }

      // 2A. Spinning Ceiling Fan blades + live animated Smart TV channels!
      if (managed.fanBlades) {
        const targetSpd = managed.cachedLit ? 5.2 : 0;
        managed.fanSpeed = THREE.MathUtils.lerp(managed.fanSpeed ?? 0, targetSpd, Math.min(1, dt * 2.8));
        if ((managed.fanSpeed ?? 0) > 0.02) {
          managed.fanBlades.rotation.y += dt * (managed.fanSpeed ?? 0);
        }
      }
      if (managed.tvCanvasCtx && managed.tvTex && (managed.tvChannel ?? 0) > 0) {
        managed.tvFrameTimer = (managed.tvFrameTimer ?? 0) + dt;
        if (managed.tvFrameTimer >= 0.075) {
          managed.tvFrameTimer = 0;
          drawTvChannelFrame(managed.tvCanvasCtx, managed.tvChannel ?? 1, elapsed);
          managed.tvTex.needsUpdate = true;
        }
      }

      // 2B. Living Appliance & Decor Animations (sinks, bubble bath, stove, microwave, espresso, toaster, printer, vinyl, rocking chair!)
      if (managed.activeFlag) {
        managed.fxTimer = (managed.fxTimer ?? 0) - dt;
        const cid = managed.catalogId;
        if (cid === 'kitchen_sink' || cid === 'bathroom_vanity') {
          if (managed.fxGroup) {
            managed.fxGroup.children[0].scale.set(
              0.88 + Math.sin(elapsed * 22) * 0.14,
              1,
              0.88 + Math.cos(elapsed * 24) * 0.14
            );
          }
          if (managed.fxTimer <= 0) {
            managed.fxTimer = 0.42;
            const wp = new THREE.Vector3();
            managed.group.getWorldPosition(wp);
            this.spawnSoapBubble(wp.x, wp.y + 0.85, wp.z);
          }
        } else if (cid === 'clawfoot_tub') {
          if (managed.fxGroup) {
            managed.fxGroup.position.y = Math.sin(elapsed * 2.4) * 0.008;
          }
          if (managed.fxTimer <= 0) {
            managed.fxTimer = 0.26;
            const wp = new THREE.Vector3();
            managed.group.getWorldPosition(wp);
            this.spawnSoapBubble(wp.x, wp.y + 0.62, wp.z);
          }
        } else if (cid === 'kitchen_stove') {
          if (managed.fxTimer <= 0) {
            managed.fxTimer = 0.36;
            const wp = new THREE.Vector3();
            managed.group.getWorldPosition(wp);
            this.spawnSteamPuff(wp.x + (Math.random() - 0.5) * 0.32, wp.y + 0.96, wp.z + (Math.random() - 0.5) * 0.24, 1.15);
          }
        } else if (cid === 'microwave_retro') {
          if (managed.modelRoot) {
            managed.modelRoot.position.x = Math.sin(elapsed * 55) * 0.0025;
          }
          if (managed.fxTimer <= 0) {
            managed.fxTimer = 0.65;
            const wp = new THREE.Vector3();
            managed.group.getWorldPosition(wp);
            this.spawnSteamPuff(wp.x, wp.y + 0.32, wp.z, 0.72);
          }
        } else if (cid === 'espresso_machine') {
          if (managed.fxTimer <= 0) {
            managed.fxTimer = 0.32;
            const wp = new THREE.Vector3();
            managed.group.getWorldPosition(wp);
            this.spawnSteamPuff(wp.x, wp.y + 0.28, wp.z, 0.68);
          }
        } else if (cid === 'coffee_mug') {
          if (managed.fxTimer <= 0) {
            managed.fxTimer = 0.55;
            const wp = new THREE.Vector3();
            managed.group.getWorldPosition(wp);
            this.spawnSteamPuff(wp.x, wp.y + 0.14, wp.z, 0.52);
          }
        } else if (cid === 'vinyl_player') {
          if (managed.vinylDisc) {
            managed.vinylDisc.rotation.y += dt * 3.4;
          }
          if (managed.fxTimer <= 0) {
            managed.fxTimer = 0.92;
            const wp = new THREE.Vector3();
            managed.group.getWorldPosition(wp);
            this.spawnMusicNote(wp.x, wp.y + 0.22, wp.z);
          }
        } else if (cid === 'rocking_chair' && managed.modelRoot) {
          managed.modelRoot.rotation.x = Math.sin(elapsed * 2.5) * 0.095;
        }
      } else {
        if (managed.catalogId === 'rocking_chair' && managed.modelRoot && Math.abs(managed.modelRoot.rotation.x) > 0.001) {
          managed.modelRoot.rotation.x = THREE.MathUtils.lerp(managed.modelRoot.rotation.x, 0, Math.min(1, dt * 6));
        }
        if (managed.catalogId === 'microwave_retro' && managed.modelRoot && managed.modelRoot.position.x !== 0) {
          managed.modelRoot.position.x = 0;
        }
      }

      // One-shot appliance action animations (toaster pop-up toast & printer sliding page!)
      if ((managed.actionT ?? 0) > 0 && managed.fxGroup) {
        managed.actionT = Math.max(0, (managed.actionT ?? 0) - dt);
        const rem = managed.actionT;
        if (managed.catalogId === 'toaster_retro') {
          managed.fxGroup.visible = rem > 0;
          const popProgress = rem > 2.0 ? (2.4 - rem) / 0.4 : rem < 0.35 ? rem / 0.35 : 1.0;
          managed.fxGroup.position.y = -0.06 + popProgress * 0.085;
        } else if (managed.catalogId === 'printer_desk') {
          managed.fxGroup.visible = rem > 0;
          const slideProgress = rem > 1.8 ? (2.6 - rem) / 0.8 : rem < 0.35 ? rem / 0.35 : 1.0;
          managed.fxGroup.position.z = -0.06 + slideProgress * 0.14;
        }
      }

      // 3. Autonomous Living Cozy Cat (walks, jumps onto sofas/beds/tables/cat tree, naps anywhere!)
      if (managed.catBrain && this.dragItemUid !== managed.uid) {
        this.updateCatBrain(managed, dt, elapsed);
        if (managed.contactShadow) {
          const shMat = managed.contactShadow.material as THREE.MeshBasicMaterial;
          shMat.opacity = managed.catBrain.mode === 'jumping' ? 0.14 : 0.62;
        }
      } else if (managed.bounceT > 0) {
        managed.bounceT = Math.max(0, managed.bounceT - dt * 3.1);
        const p = 1 - managed.bounceT;
        const sY = 1 - Math.sin(p * Math.PI * 2.2) * 0.14 * managed.bounceT;
        const sXZ = (1 / Math.sqrt(Math.max(0.7, sY))) * managed.baseScaleXZ;
        managed.group.scale.set(sXZ, sY, sXZ);
        if (managed.bounceT === 0) managed.group.scale.set(managed.baseScaleXZ, 1, managed.baseScaleXZ);
      } else if (def?.sway) {
        const phase = elapsed * 1.45 + managed.group.position.x * 2.1;
        managed.group.rotation.z = Math.sin(phase) * 0.018;
      }
    }

    // Living Windows: drifting clouds, falling raindrops, twinkling stars & floating sunbeam dust motes!
    if (this.builtRoom) {
      for (const ref of this.builtRoom.openingRefs.values()) {
        if (ref.skyTex) {
          ref.skyTex.offset.x = (elapsed * 0.014) % 1;
        }
        if (ref.rainTex) {
          ref.rainTex.offset.y = (elapsed * 0.85) % 1;
          ref.rainTex.offset.x = (-elapsed * 0.14) % 1;
        }
        if (ref.twinkleStars) {
          ref.twinkleStars.forEach((star, idx) => {
            const tw = 0.62 + 0.38 * Math.sin(elapsed * (2.4 + idx * 0.55) + idx * 1.9);
            star.scale.setScalar(0.75 + tw * 0.45);
            const sm = star.material as THREE.MeshBasicMaterial;
            sm.opacity = tw;
          });
        }
        if (ref.dustMotes) {
          const posAttr = ref.dustMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
          const base = ref.dustMotes.userData.basePositions as Float32Array;
          if (posAttr && base) {
            for (let i = 0; i < posAttr.count; i++) {
              const bx = base[i * 3];
              const by = base[i * 3 + 1];
              const bz = base[i * 3 + 2];
              posAttr.setXYZ(
                i,
                bx + Math.sin(elapsed * 0.65 + i * 1.7) * 0.08,
                by + Math.cos(elapsed * 0.48 + i * 1.3) * 0.06,
                bz + Math.sin(elapsed * 0.52 + i * 2.1) * 0.07
              );
            }
            posAttr.needsUpdate = true;
          }
        }
      }
    }

    // Living Exterior Garden: swaying trees, fluttering butterflies, glowing fireflies & 3D outdoor rain!
    if (this.builtExterior) {
      for (const t of this.builtExterior.trees) {
        t.crown.rotation.z = Math.sin(elapsed * 1.15 + t.phase) * t.amp;
        t.crown.rotation.x = Math.cos(elapsed * 0.85 + t.phase) * t.amp * 0.65;
      }
      for (const bf of this.builtExterior.butterflies) {
        const a = elapsed * bf.speed + bf.phase;
        const bx = bf.center.x + Math.cos(a) * bf.radius;
        const bz = bf.center.z + Math.sin(a * 2) * bf.radius * 0.55;
        const by = bf.center.y + Math.sin(a * 3.1) * 0.14;
        bf.group.position.set(bx, by, bz);
        bf.group.rotation.y = Math.atan2(-Math.sin(a) * bf.radius, Math.cos(a * 2) * bf.radius * 1.1);
        const flap = Math.sin(elapsed * 18 + bf.phase) * 0.72;
        bf.wingL.rotation.y = flap;
        bf.wingR.rotation.y = -flap;
      }
      if (this.builtExterior.fireflies) {
        const ff = this.builtExterior.fireflies;
        const posAttr = ff.geometry.getAttribute('position') as THREE.BufferAttribute;
        const base = ff.userData.basePositions as Float32Array;
        if (posAttr && base) {
          for (let i = 0; i < posAttr.count; i++) {
            posAttr.setXYZ(
              i,
              base[i * 3] + Math.sin(elapsed * 0.75 + i * 1.9) * 0.22,
              base[i * 3 + 1] + Math.cos(elapsed * 0.9 + i * 1.4) * 0.14,
              base[i * 3 + 2] + Math.sin(elapsed * 0.68 + i * 2.3) * 0.22
            );
          }
          posAttr.needsUpdate = true;
        }
        const fMat = ff.material as THREE.PointsMaterial;
        fMat.opacity = 0.62 + 0.35 * Math.sin(elapsed * 2.8);
      }
      // Cruising low-poly city cars on Busy Street!
      for (const car of this.builtExterior.cars) {
        if (car.axis === 'x') {
          car.group.position.x += car.speed * dt;
          if (car.speed > 0 && car.group.position.x > car.max) car.group.position.x = car.min;
          if (car.speed < 0 && car.group.position.x < car.min) car.group.position.x = car.max;
        } else {
          car.group.position.z += car.speed * dt;
          if (car.speed > 0 && car.group.position.z > car.max) car.group.position.z = car.min;
          if (car.speed < 0 && car.group.position.z < car.min) car.group.position.z = car.max;
        }
      }
      // Drifting penthouse clouds!
      for (const cl of this.builtExterior.clouds) {
        cl.group.position.x += cl.speed * dt;
        if (cl.group.position.x > cl.maxX) cl.group.position.x = cl.minX;
        cl.group.position.y = cl.baseY + Math.sin(elapsed * 0.6 + cl.phase) * 0.08;
      }
      // Gently swirling 3D Snowflakes in Snowy Mountains!
      if (this.builtExterior.snowFlakes) {
        const posAttr = this.builtExterior.snowFlakes.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const floorCut = -FLOOR_SLAB_HEIGHT - 0.05;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i] += Math.sin(elapsed * 1.1 + i) * 0.18 * dt;
          arr[i + 1] -= 0.72 * dt;
          arr[i + 2] += Math.cos(elapsed * 0.9 + i) * 0.14 * dt;
          if (arr[i + 1] < floorCut) {
            arr[i + 1] += 4.5;
          }
        }
        posAttr.needsUpdate = true;
      }
      if (this.builtExterior.rainLines && this.builtExterior.rainBounds) {
        const posAttr = this.builtExterior.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const fall = dt * 6.8;
        const driftX = -dt * 0.85;
        const driftZ = dt * 0.45;
        const floorCut = -FLOOR_SLAB_HEIGHT - 0.05;
        for (let i = 0; i < arr.length; i += 6) {
          arr[i] += driftX;
          arr[i + 1] -= fall;
          arr[i + 2] += driftZ;
          arr[i + 3] += driftX;
          arr[i + 4] -= fall;
          arr[i + 5] += driftZ;
          if (arr[i + 4] < floorCut) {
            const resetH = 4.1 + (i % 7) * 0.14;
            arr[i] -= driftX * 6.0;
            arr[i + 1] += resetH;
            arr[i + 2] -= driftZ * 6.0;
            arr[i + 3] -= driftX * 6.0;
            arr[i + 4] += resetH;
            arr[i + 5] -= driftZ * 6.0;
          }
        }
        posAttr.needsUpdate = true;
      }
    }

    // Floating hearts, sleep zZz bubbles & placement dust puffs
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const h = this.particles[i];
      h.age += dt;
      if (h.age < 0) continue;
      h.mesh.position.x += h.vx * dt;
      h.mesh.position.y += h.vy * dt;
      h.mesh.position.z += h.vz * dt;
      const frac = Math.min(1, h.age / h.maxAge);
      if (h.kind === 'heart') {
        h.mesh.rotation.y += dt * 3;
        h.mat.opacity = Math.max(0, 1 - frac);
      } else if (h.kind === 'dust') {
        h.vx *= Math.exp(-4.5 * dt);
        h.vz *= Math.exp(-4.5 * dt);
        const s = h.baseScale * (1 + frac * 1.35);
        h.mesh.scale.set(s, s, 1);
        h.mat.opacity = Math.max(0, 0.62 * (1 - frac));
      } else {
        const s = h.baseScale + frac * 0.12;
        h.mesh.scale.set(s, s, 1);
        h.mat.opacity = Math.max(0, 1 - frac);
      }
      if (h.age >= h.maxAge) {
        this.scene.remove(h.mesh);
        if (h.mesh instanceof THREE.Mesh) h.mesh.geometry.dispose();
        h.mat.dispose();
        this.particles.splice(i, 1);
      }
    }

    this.gizmo.update(elapsed);
    this.renderer.render(this.scene, this.camera);

    // Emit smooth throttled 2D screen anchor for the floating quick-action bar above the selected item
    if (this.callbacks.onSelectionAnchor) {
      const worldAnchor = !this.welcomeIdleMode && this.dragMode !== 'item' ? this.gizmo.getTopAnchorWorld() : null;
      if (worldAnchor) {
        worldAnchor.project(this.camera);
        const rect = this.renderer.domElement.getBoundingClientRect();
        const sx = Math.round(rect.left + (worldAnchor.x * 0.5 + 0.5) * rect.width);
        const sy = Math.round(rect.top + (-worldAnchor.y * 0.5 + 0.5) * rect.height);
        if (
          !this.lastAnchorScreen ||
          Math.abs(this.lastAnchorScreen.x - sx) > 1 ||
          Math.abs(this.lastAnchorScreen.y - sy) > 1
        ) {
          this.lastAnchorScreen = { x: sx, y: sy };
          this.callbacks.onSelectionAnchor(this.lastAnchorScreen);
        }
      } else if (this.lastAnchorScreen !== null) {
        this.lastAnchorScreen = null;
        this.callbacks.onSelectionAnchor(null);
      }
    }
  };

  private commandCatMove(managed: ManagedObject): void {
    const brain = managed.catBrain;
    if (!brain) return;
    const state = roomStore.getState();
    const { width, depth } = state.dimensions;
    const currPos = managed.group.position.clone();
    const catItem = roomStore.findItem(managed.uid);
    const obstacles = buildFloorObstacles(state, managed.uid);

    // STEP 1: If cat is currently elevated on furniture, find a truly clear floor landing spot beside it!
    const prefixSteps: CatStep[] = [];
    let walkStart = currPos.clone();

    if (currPos.y > 0.08) {
      const host = catItem?.parentUid ? state.items.find((i) => i.uid === catItem.parentUid) : undefined;
      const centerPref = new THREE.Vector3(0, 0.025, 0);
      let dropPos = host ? findClearFloorSpotAround(host, centerPref, state, obstacles) : null;
      if (!dropPos) dropPos = findNearestWalkableFloor(currPos, state, obstacles);
      if (!dropPos) return; // completely boxed in — stay cozily put!

      const dropArc = Math.max(0.28, (currPos.y - dropPos.y) * 0.30 + 0.16);
      const ignoreSet = new Set<string>(host ? [host.uid] : []);
      if (!isJumpArcClear(currPos, dropPos, dropArc, obstacles, ignoreSet)) {
        // Fallback: try nearest walkable spot even closer to host edge
        const alt = findNearestWalkableFloor(currPos, state, obstacles);
        if (!alt) return;
        dropPos = alt;
      }
      prefixSteps.push({ kind: 'jump', to: dropPos, parentUid: '' });
      walkStart = dropPos;
    } else if (!isWalkableFloor(currPos.x, currPos.z, state, obstacles)) {
      const safe = findNearestWalkableFloor(currPos, state, obstacles);
      if (safe) walkStart = safe;
    }

    // Collect reachable, unobstructed elevated perches (<= 1.25m high!) with valid clear takeoff & free surface spots!
    const perchCandidates: { pos: THREE.Vector3; takeoff: THREE.Vector3; parentUid: string; weight: number }[] = [];
    for (const other of state.items) {
      if (other.uid === managed.uid || other.wall || other.uid === catItem?.parentUid) continue;
      const oDef = CATALOG_MAP[other.catalogId];
      if (!oDef?.surfaces || oDef.surfaces.length === 0) continue;
      // Golden Puppy stays grounded — only hops onto cozy low Plush Pet Beds, never onto tables/bookcases!
      if (brain.isPuppy && other.catalogId !== 'pet_bed') continue;
      const surf = oDef.surfaces[0];
      const perchY = other.y + surf.y;
      if (perchY > 1.25) continue; // realistic cat jump height!

      const pos = this.findClearCatSpotOnSurface(other, surf, state, managed.uid);
      if (!pos) continue; // surface is occupied (e.g., lamp on side table) or unsuitable!
      if (pos.distanceTo(currPos) < 0.55) continue;

      const takeoff = findClearFloorSpotAround(other, walkStart, state, obstacles);
      if (!takeoff) continue;

      const upArc = Math.max(0.38, (pos.y - takeoff.y) * 0.55 + 0.24);
      if (!isJumpArcClear(takeoff, pos, upArc, obstacles, new Set([other.uid]))) continue;

      const weight =
        other.catalogId === 'cat_tree' || other.catalogId === 'pet_bed'
          ? 4
          : ['sofa_cozy', 'sectional_sofa', 'cozy_bed', 'canopy_bed', 'armchair_cozy', 'rocking_chair'].includes(other.catalogId)
          ? 2
          : 1;
      for (let k = 0; k < weight; k++) {
        perchCandidates.push({ pos, takeoff, parentUid: other.uid, weight });
      }
    }

    // Shuffle candidates and pick the first one with a real obstacle-free A* floor path!
    for (let i = perchCandidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [perchCandidates[i], perchCandidates[j]] = [perchCandidates[j], perchCandidates[i]];
    }

    const finalSteps: CatStep[] = [...prefixSteps];
    let planned = false;

    if (perchCandidates.length > 0 && Math.random() < 0.72) {
      for (const pick of perchCandidates.slice(0, 6)) {
        const floorWaypoints = findFloorPath(walkStart, pick.takeoff, state, obstacles);
        if (!floorWaypoints) continue;
        for (const wp of floorWaypoints) {
          if (wp.distanceTo(walkStart) > 0.14 || floorWaypoints.length > 1) {
            finalSteps.push({ kind: 'walk', to: wp, parentUid: '' });
          }
        }
        finalSteps.push({ kind: 'jump', to: pick.pos, parentUid: pick.parentUid });
        planned = true;
        break;
      }
    }

    // Otherwise find a walkable, obstacle-free floor/rug nap spot via A*!
    if (!planned) {
      for (let attempt = 0; attempt < 14; attempt++) {
        const rx = (Math.random() - 0.5) * (width - 1.1);
        const rz = (Math.random() - 0.5) * (depth - 1.1);
        if (!isWalkableFloor(rx, rz, state, obstacles)) continue;
        const spot = new THREE.Vector3(rx, 0.025, rz);
        if (spot.distanceTo(walkStart) < 0.65) continue;
        const floorWaypoints = findFloorPath(walkStart, spot, state, obstacles);
        if (!floorWaypoints) continue;
        for (const wp of floorWaypoints) {
          finalSteps.push({ kind: 'walk', to: wp, parentUid: '' });
        }
        planned = true;
        break;
      }
    }

    if (!planned && finalSteps.length === 0) return;

    const wasSleeping = brain.mode === 'sleeping' || brain.mode === 'lying_down';
    brain.steps = finalSteps;
    const first = finalSteps[0];
    brain.heading = Math.atan2(first.to.x - currPos.x, first.to.z - currPos.z);
    // Smoothly play StandUp transition at natural speed when waking from sleep!
    if (wasSleeping && brain.actions?.['StandUp']) {
      brain.mode = 'standing_up';
      const clipDur = brain.actions['StandUp'].getClip().duration;
      const speed = 1.15;
      brain.timer = Math.max(0.5, clipDur / speed - 0.12);
      this.playPetClip(brain, 'StandUp', 0.32, speed, THREE.LoopOnce);
    } else {
      brain.mode = 'waking';
      brain.timer = 0.28;
    }
  }

  /**
   * Finds an unoccupied spot on a furniture surface with enough clearance so the Cozy Cat
   * never curls up inside a table lamp, mug, book stack, TV, laptop, candle, or another pet.
   */
  private findClearCatSpotOnSurface(
    host: PlacedItem,
    surf: { y: number; minX: number; maxX: number; minZ: number; maxZ: number },
    state: RoomState,
    catUid: string
  ): THREE.Vector3 | null {
    if (host.catalogId === 'kitchen_sink') return null;

    const perchY = host.y + surf.y;
    const CAT_SLEEP_R = 0.21;

    // Gather every item sitting on or overlapping this surface elevation
    const occupants: { x: number; z: number; r: number }[] = [];
    for (const occ of state.items) {
      if (occ.uid === catUid || occ.uid === host.uid || occ.wall) continue;
      const occDef = CATALOG_MAP[occ.catalogId];
      if (!occDef || occDef.placement === 'rug') continue;
      const occTop = occ.y + occDef.size[1];
      const onHost = occ.parentUid === host.uid;
      const verticalOverlap = occ.y <= perchY + 0.32 && occTop >= perchY - 0.06;
      if (onHost || verticalOverlap) {
        const r = Math.max(occDef.size[0], occDef.size[2]) * 0.5 + 0.05;
        occupants.push({ x: occ.x, z: occ.z, r });
      }
    }

    const spanX = surf.maxX - surf.minX;
    const spanZ = surf.maxZ - surf.minZ;
    const padX = Math.min(0.10, spanX * 0.22);
    const padZ = Math.min(0.08, spanZ * 0.22);
    const x0 = surf.minX + padX;
    const x1 = surf.maxX - padX;
    const z0 = surf.minZ + padZ;
    const z1 = surf.maxZ - padZ;
    const cx = (surf.minX + surf.maxX) * 0.5;
    const cz = (surf.minZ + surf.maxZ) * 0.5;

    const localSpots: [number, number][] = [
      [cx, cz],
      [x0, cz],
      [x1, cz],
      [cx, z0],
      [cx, z1],
      [x0, z0],
      [x1, z0],
      [x0, z1],
      [x1, z1],
      [
        x0 + Math.random() * Math.max(0, x1 - x0),
        z0 + Math.random() * Math.max(0, z1 - z0),
      ],
    ];
    // Shuffle so the cat picks varied cozy spots rather than always the exact same corner
    for (let i = localSpots.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [localSpots[i], localSpots[j]] = [localSpots[j], localSpots[i]];
    }

    const cos = Math.cos(host.rotation);
    const sin = Math.sin(host.rotation);
    for (const [lx, lz] of localSpots) {
      const wx = host.x + lx * cos + lz * sin;
      const wz = host.z - lx * sin + lz * cos;
      const blocked = occupants.some((o) => Math.hypot(wx - o.x, wz - o.z) < CAT_SLEEP_R + o.r);
      if (!blocked) {
        return new THREE.Vector3(wx, perchY, wz);
      }
    }
    return null;
  }

  private startNextCatStep(managed: ManagedObject): void {
    const brain = managed.catBrain!;
    const next = brain.steps.shift();
    if (!next) {
      // Arrived! Persist new spot & smoothly play LieDown transition before Sleep!
      managed.group.position.copy(brain.targetPos);
      managed.group.rotation.set(0, brain.heading, 0);
      roomStore.dispatch(
        {
          type: 'MOVE_ITEM',
          uid: managed.uid,
          x: brain.targetPos.x,
          y: brain.targetPos.y,
          z: brain.targetPos.z,
          rotation: brain.heading,
          parentUid: brain.targetParentUid ?? '',
        },
        false
      );
      if (brain.actions?.['LieDown']) {
        brain.mode = 'lying_down';
        const clipDur = brain.actions['LieDown'].getClip().duration;
        const speed = 1.0;
        brain.timer = Math.max(0.5, clipDur / speed - 0.10);
        this.playPetClip(brain, 'LieDown', 0.28, speed, THREE.LoopOnce);
      } else {
        brain.mode = 'sleeping';
        brain.timer = 600;
        brain.zzzTimer = 2.4;
        managed.bounceT = 0.35;
      }
      return;
    }

    brain.startPos.copy(managed.group.position);
    brain.targetPos.copy(next.to);
    brain.targetParentUid = next.parentUid;
    brain.progress = 0;
    const dist = brain.startPos.distanceTo(brain.targetPos);
    brain.heading = Math.atan2(brain.targetPos.x - brain.startPos.x, brain.targetPos.z - brain.startPos.z);

    if (next.kind === 'jump') {
      brain.mode = 'jumping';
      const dy = Math.abs(brain.targetPos.y - brain.startPos.y);
      brain.duration = clamp(0.76 + dy * 0.32 + dist * 0.14, 0.78, 1.35);
    } else {
      brain.mode = 'walking';
      brain.duration = clamp(dist / 0.82, 0.55, 3.6);
    }
  }

  private playPetClip(
    brain: CatBrain,
    clipName: string,
    fade = 0.24,
    timeScale = 1.0,
    loopMode: THREE.AnimationActionLoopStyles = THREE.LoopRepeat
  ): void {
    if (!brain.actions || !brain.actions[clipName]) return;
    const nextAction = brain.actions[clipName];
    nextAction.setLoop(loopMode, loopMode === THREE.LoopOnce ? 1 : Infinity);
    nextAction.clampWhenFinished = loopMode === THREE.LoopOnce;
    nextAction.setEffectiveTimeScale(timeScale);
    if (brain.activeClip === clipName) return;
    const prevAction = brain.activeClip ? brain.actions[brain.activeClip] : undefined;
    nextAction.reset().setEffectiveWeight(1).play();
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fade, false);
    }
    brain.activeClip = clipName;
  }

  private updateCatBrain(managed: ManagedObject, dt: number, elapsed: number): void {
    const brain = managed.catBrain!;
    const r = brain.rig;
    const damp = 1 - Math.exp(-13 * dt);
    const hasSkeletal = Boolean(brain.mixer && brain.actions);

    if (brain.happyTimer && brain.happyTimer > 0) {
      brain.happyTimer = Math.max(0, brain.happyTimer - dt);
    }

    const isSleeping = brain.mode === 'sleeping';
    const hasSleepModel = Boolean(r.sleepModel && r.activeModel);
    if (hasSleepModel) {
      r.sleepModel!.visible = isSleeping;
      r.activeModel!.visible = !isSleeping;
    }

    if (hasSkeletal && brain.mixer && (!isSleeping || !hasSleepModel)) {
      if (brain.mode === 'standing_up') {
        // Playing StandUp once; smoothly transitions into Walk/Jump when finished
      } else if (brain.mode === 'lying_down') {
        // Playing LieDown once; smoothly crossfades into Sleep when finished
      } else if (brain.happyTimer && brain.happyTimer > 0 && brain.mode !== 'jumping') {
        this.playPetClip(brain, 'Happy', 0.20, 1.15);
      } else if (isSleeping) {
        this.playPetClip(brain, 'Sleep', 0.45, 0.85);
      } else if (brain.mode === 'waking') {
        this.playPetClip(brain, 'Idle', 0.25, 1.0);
      } else if (brain.mode === 'walking') {
        this.playPetClip(brain, 'Walk', 0.22, brain.isPuppy ? 1.25 : 1.15);
      } else if (brain.mode === 'jumping') {
        this.playPetClip(brain, 'Jump', 0.16, 1.1);
      }
      brain.mixer.update(dt);
    }

    if (brain.mode === 'standing_up') {
      const angleDiff = Math.atan2(
        Math.sin(brain.heading - managed.group.rotation.y),
        Math.cos(brain.heading - managed.group.rotation.y)
      );
      managed.group.rotation.y += angleDiff * Math.min(1, dt * 4.5);
      brain.timer -= dt;
      if (brain.timer <= 0) {
        this.startNextCatStep(managed);
      }
      return;
    }

    if (brain.mode === 'lying_down') {
      brain.timer -= dt;
      if (brain.timer <= 0) {
        brain.mode = 'sleeping';
        brain.timer = 600;
        brain.zzzTimer = 2.4;
      }
      return;
    }

    if (isSleeping) {
      // True curled-up eyes-closed sleeping donut + slow calm breathing + unhurried floating z bubbles!
      if (r.sleepModel) {
        const breath = Math.sin(elapsed * 1.15);
        r.sleepModel.scale.set(1.0 + breath * 0.022, 1.0 + breath * 0.048, 1.0 + breath * 0.022);
      }
      brain.zzzTimer -= dt;
      if (brain.zzzTimer <= 0 && !this.welcomeIdleMode) {
        brain.zzzTimer = 3.8 + Math.random() * 1.4;
        const wp = new THREE.Vector3();
        managed.group.getWorldPosition(wp);
        this.spawnSleepZ(wp.x, wp.y, wp.z);
      }
      brain.timer -= dt;
      if (brain.timer <= 0 && !this.welcomeIdleMode) {
        this.commandCatMove(managed);
      }
      return;
    }

    const lerpPose = (
      torsoY: number,
      torsoRotX: number,
      torsoRotZ: number,
      headRotX: number,
      headRotY: number,
      fl: number,
      fr: number,
      bl: number,
      br: number,
      tailX: number,
      tailZ: number
    ) => {
      if (r.torso) {
        r.torso.position.y = THREE.MathUtils.lerp(r.torso.position.y, torsoY, damp);
        r.torso.rotation.x = THREE.MathUtils.lerp(r.torso.rotation.x, torsoRotX, damp);
        r.torso.rotation.z = THREE.MathUtils.lerp(r.torso.rotation.z, torsoRotZ, damp);
      }
      if (r.head) {
        r.head.rotation.x = THREE.MathUtils.lerp(r.head.rotation.x, headRotX, damp);
        r.head.rotation.y = THREE.MathUtils.lerp(r.head.rotation.y, headRotY, damp);
      }
      if (r.legFL) r.legFL.rotation.x = THREE.MathUtils.lerp(r.legFL.rotation.x, fl, damp);
      if (r.legFR) r.legFR.rotation.x = THREE.MathUtils.lerp(r.legFR.rotation.x, fr, damp);
      if (r.legBL) r.legBL.rotation.x = THREE.MathUtils.lerp(r.legBL.rotation.x, bl, damp);
      if (r.legBR) r.legBR.rotation.x = THREE.MathUtils.lerp(r.legBR.rotation.x, br, damp);
      if (r.tail) {
        r.tail.rotation.x = THREE.MathUtils.lerp(r.tail.rotation.x, tailX, damp);
        r.tail.rotation.z = THREE.MathUtils.lerp(r.tail.rotation.z, tailZ, damp);
      }
    };

    const earTwitch = Math.sin(elapsed * 1.9) > 0.96 ? Math.sin(elapsed * 28) * 0.22 : 0;
    if (r.earL) r.earL.rotation.z = earTwitch;
    if (r.earR) r.earR.rotation.z = -earTwitch * 0.5;

    if (brain.mode === 'waking') {
      const angleDiff = Math.atan2(
        Math.sin(brain.heading - managed.group.rotation.y),
        Math.cos(brain.heading - managed.group.rotation.y)
      );
      managed.group.rotation.y += angleDiff * Math.min(1, dt * 12);
      lerpPose(0.165, -0.05, 0, -0.10, 0, 0, 0, 0, 0, -0.10, Math.sin(elapsed * 6) * 0.16);
      brain.timer -= dt;
      if (brain.timer <= 0) {
        this.startNextCatStep(managed);
      }
      return;
    }

    brain.progress = Math.min(1, brain.progress + dt / brain.duration);
    const t = brain.progress;

    const angleDiff = Math.atan2(
      Math.sin(brain.heading - managed.group.rotation.y),
      Math.cos(brain.heading - managed.group.rotation.y)
    );
    managed.group.rotation.y += angleDiff * Math.min(1, dt * 14);

    if (brain.mode === 'walking') {
      const x = THREE.MathUtils.lerp(brain.startPos.x, brain.targetPos.x, t);
      const z = THREE.MathUtils.lerp(brain.startPos.z, brain.targetPos.z, t);
      const y = THREE.MathUtils.lerp(brain.startPos.y, brain.targetPos.y, t);
      managed.group.position.set(x, y, z);

      brain.walkPhase += dt * 13.0;
      const swing = Math.sin(brain.walkPhase) * 0.65;
      const bob = Math.abs(Math.sin(brain.walkPhase)) * 0.022;
      lerpPose(
        0.165 + bob,
        0.04,
        Math.sin(brain.walkPhase) * 0.055,
        Math.sin(brain.walkPhase * 2) * 0.05,
        Math.sin(brain.walkPhase * 0.5) * 0.12,
        swing,
        -swing,
        -swing,
        swing,
        -0.14,
        Math.sin(brain.walkPhase * 0.85) * 0.28
      );
    } else if (brain.mode === 'jumping') {
      const jumpingUp = brain.targetPos.y > brain.startPos.y + 0.05;
      // Phase 1 (0..0.24): Crouch & coil before leaping UP (or peer over edge before jumping DOWN)
      if (t < 0.24) {
        managed.group.position.copy(brain.startPos);
        if (jumpingUp) {
          lerpPose(0.11, -0.22, 0, -0.35, 0, -0.45, -0.45, 0.75, 0.75, -0.45, 0);
        } else {
          lerpPose(0.12, 0.18, 0, 0.30, 0, -0.35, -0.35, 0.45, 0.45, -0.25, 0);
        }
      } else {
        // Phase 2 & 3 (0.24..1.0): Parabolic leap arc with graceful stretch & landing reach!
        const airT = (t - 0.24) / 0.76;
        const x = THREE.MathUtils.lerp(brain.startPos.x, brain.targetPos.x, airT);
        const z = THREE.MathUtils.lerp(brain.startPos.z, brain.targetPos.z, airT);
        const baseY = THREE.MathUtils.lerp(brain.startPos.y, brain.targetPos.y, airT);
        const arcH = jumpingUp
          ? Math.max(0.38, (brain.targetPos.y - brain.startPos.y) * 0.55 + 0.24)
          : Math.max(0.28, (brain.startPos.y - brain.targetPos.y) * 0.30 + 0.16);
        const y = baseY + Math.sin(airT * Math.PI) * arcH;
        managed.group.position.set(x, y, z);

        const pitch = -Math.cos(airT * Math.PI) * 0.42;
        if (airT < 0.58) {
          lerpPose(0.17, pitch, 0, -0.14, 0, -0.88, -0.88, 0.88, 0.88, -0.78, 0);
        } else {
          lerpPose(0.15, pitch * 0.6, 0, 0.12, 0, -0.28, -0.28, -0.30, -0.30, -0.32, 0);
        }
      }
    }

    if (this.selectedUid === managed.uid) {
      this.refreshGizmo();
    }

    if (t >= 1) {
      managed.group.position.copy(brain.targetPos);
      this.startNextCatStep(managed);
    }
  }

  private exposeDebugHook(): void {
    (window as unknown as Record<string, unknown>).__COZYNOOK__ = {
      getState: () => roomStore.getState(),
      getItemCount: () => roomStore.getState().items.length,
      selectItem: (uid: string | null) => this.selectItem(uid),
      setMood: (mood: LightingMood) => roomStore.dispatch({ type: 'SET_MOOD', mood }),
      setRain: (rain: boolean) => roomStore.dispatch({ type: 'SET_RAIN', rain }),
      setSetting: (setting: ExteriorSetting) => roomStore.dispatch({ type: 'SET_SETTING', setting }),
      spawnItem: (catalogId: string) => this.spawnCatalogItem(catalogId),
      rotateSelected: () => this.rotateSelected(),
      triggerInteraction: (uid: string) => this.triggerInteraction(uid),
      toggleCloseUp: () => this.toggleCloseUp(),
      resetCamera: () => this.resetCamera(),
      getPerfStats: () => ({
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
        dpr: this.renderer.getPixelRatio(),
      }),
      getCameraInfo: () => ({
        azimuth: this.azimuth,
        elevation: this.elevation,
        zoom: this.zoom,
        pan: this.pan.toArray(),
      }),
      getCatState: (uid = 'lr_cat') => {
        const m = this.objects.get(uid);
        if (!m?.catBrain) return null;
        return {
          mode: m.catBrain.mode,
          pos: m.group.position.toArray(),
          remainingSteps: m.catBrain.steps.map((s) => ({ kind: s.kind, to: s.to.toArray() })),
        };
      },
      getScreenPos: (uid: string) => {
        const obj = this.getObjectByUid(uid);
        if (!obj) return null;
        obj.updateWorldMatrix(true, true);
        const box = new THREE.Box3();
        const tmp = new THREE.Box3();
        obj.traverse((ch) => {
          if (ch.userData?.ignoreBounds) return;
          if (ch instanceof THREE.Mesh && ch.visible) {
            if (!ch.geometry.boundingBox) ch.geometry.computeBoundingBox();
            if (ch.geometry.boundingBox) {
              tmp.copy(ch.geometry.boundingBox).applyMatrix4(ch.matrixWorld);
              box.union(tmp);
            }
          }
        });
        if (box.isEmpty()) return null;
        const c = new THREE.Vector3();
        box.getCenter(c);
        c.project(this.camera);
        const rect = this.renderer.domElement.getBoundingClientRect();
        return {
          x: rect.left + (c.x * 0.5 + 0.5) * rect.width,
          y: rect.top + (-c.y * 0.5 + 0.5) * rect.height,
        };
      },
    };
  }

  dispose(): void {
    this.disposed = true;
    cozyAudio.setRain(false);
    cancelAnimationFrame(this.rafId);
    this.unsubStore();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    for (const managed of this.objects.values()) {
      this.disposeManagedObject(managed);
    }
    if (this.builtRoom) this.builtRoom.dispose();
    if (this.builtExterior) this.builtExterior.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
