import * as THREE from 'three';
import { SurfaceRect } from '../store/types';

/**
 * Reference-accurate Selection Gizmo + Hover Outline + Surface-Stacking Snap Glow:
 * - Glowing mint-green wireframe bounding box around the selected item
 * - Floating curved green rotate arrows + vertical lift arrow above the item
 * - Subtle warm hover wireframe when mousing over any grabbable item
 * - Glowing mint tabletop rectangle when dragging stackable clutter onto a surface!
 */
export class GizmoManager {
  readonly group = new THREE.Group();
  readonly hoverGroup = new THREE.Group();
  readonly snapMesh: THREE.Mesh;
  readonly rotateHitMesh: THREE.Mesh;

  private boxLines: THREE.LineSegments;
  private boxGlow: THREE.Mesh;
  private hoverLines: THREE.LineSegments;
  private crownGroup = new THREE.Group();
  private boxMat: THREE.LineBasicMaterial;
  private arrowMat: THREE.MeshStandardMaterial;
  private baseCrownY = 1.0;

  constructor() {
    this.group.visible = false;
    this.hoverGroup.visible = false;

    this.boxMat = new THREE.LineBasicMaterial({
      color: '#34E878',
      transparent: true,
      opacity: 1.0,
    });
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const unitEdges = new THREE.EdgesGeometry(unitBox);
    this.boxLines = new THREE.LineSegments(unitEdges, this.boxMat);
    this.group.add(this.boxLines);

    this.boxGlow = new THREE.Mesh(
      unitBox,
      new THREE.MeshBasicMaterial({
        color: '#4CE084',
        transparent: true,
        opacity: 0.09,
        depthWrite: false,
      })
    );
    this.group.add(this.boxGlow);

    // Soft warm-teal hover outline for discoverability
    this.hoverLines = new THREE.LineSegments(
      unitEdges,
      new THREE.LineBasicMaterial({
        color: '#52B3AF',
        transparent: true,
        opacity: 0.72,
      })
    );
    this.hoverGroup.add(this.hoverLines);

    // Tabletop snap highlight plane (lights up when dragging a mug/laptop/cat over a table!)
    this.snapMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: '#38D97C',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.snapMesh.rotation.x = -Math.PI / 2;
    this.snapMesh.visible = false;

    // Floating green arrow crown matching the reference image
    this.arrowMat = new THREE.MeshStandardMaterial({
      color: '#4CE084',
      emissive: '#1D8B4C',
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.24, 12), this.arrowMat);
    this.crownGroup.add(shaft);
    const tipUp = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.11, 12), this.arrowMat);
    tipUp.position.y = 0.16;
    this.crownGroup.add(tipUp);
    const tipDown = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.11, 12), this.arrowMat);
    tipDown.rotation.x = Math.PI;
    tipDown.position.y = -0.16;
    this.crownGroup.add(tipDown);

    for (const side of [0, Math.PI]) {
      const arcGroup = new THREE.Group();
      arcGroup.rotation.y = side;
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.026, 10, 18, Math.PI * 0.58), this.arrowMat);
      arc.rotation.x = Math.PI / 2;
      arc.rotation.z = -Math.PI * 0.29;
      arcGroup.add(arc);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.11, 10), this.arrowMat);
      head.position.set(Math.cos(Math.PI * 0.29) * 0.22, 0, Math.sin(Math.PI * 0.29) * 0.22);
      head.rotation.x = Math.PI / 2;
      head.rotation.z = -Math.PI * 0.29;
      arcGroup.add(head);
      this.crownGroup.add(arcGroup);
    }

    this.rotateHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.rotateHitMesh.userData.isRotateGizmo = true;
    this.crownGroup.add(this.rotateHitMesh);

    this.group.add(this.crownGroup);
  }

  private computeBounds(target: THREE.Object3D): THREE.Box3 {
    target.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    const tmpBox = new THREE.Box3();
    target.traverse((obj) => {
      if (obj.userData?.ignoreBounds) return;
      if (obj instanceof THREE.Mesh && obj.visible) {
        if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
        if (obj.geometry.boundingBox) {
          tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
          box.union(tmpBox);
        }
      }
    });
    return box;
  }

  attachTo(target: THREE.Object3D | null, showRotateCrown = true): void {
    if (!target) {
      this.group.visible = false;
      return;
    }
    const box = this.computeBounds(target);
    if (box.isEmpty()) {
      this.group.visible = false;
      return;
    }
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const pad = 0.08;
    const sx = Math.max(0.22, size.x + pad);
    const sy = Math.max(0.14, size.y + pad);
    const sz = Math.max(0.22, size.z + pad);
    this.boxLines.scale.set(sx, sy, sz);
    this.boxLines.position.copy(center);
    this.boxGlow.scale.set(sx, sy, sz);
    this.boxGlow.position.copy(center);

    this.baseCrownY = box.max.y + 0.34;
    this.crownGroup.position.set(center.x, this.baseCrownY, center.z);
    this.crownGroup.visible = showRotateCrown;
    this.group.visible = true;
  }

  attachHover(target: THREE.Object3D | null): void {
    if (!target) {
      this.hoverGroup.visible = false;
      return;
    }
    const box = this.computeBounds(target);
    if (box.isEmpty()) {
      this.hoverGroup.visible = false;
      return;
    }
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const pad = 0.06;
    this.hoverLines.scale.set(Math.max(0.2, size.x + pad), Math.max(0.12, size.y + pad), Math.max(0.2, size.z + pad));
    this.hoverLines.position.copy(center);
    this.hoverGroup.visible = true;
  }

  showSnapSurface(hostX: number, hostY: number, hostZ: number, hostRot: number, surf: SurfaceRect): void {
    const w = surf.maxX - surf.minX;
    const d = surf.maxZ - surf.minZ;
    const cx = (surf.minX + surf.maxX) / 2;
    const cz = (surf.minZ + surf.maxZ) / 2;
    const cos = Math.cos(hostRot);
    const sin = Math.sin(hostRot);
    this.snapMesh.scale.set(w, d, 1);
    this.snapMesh.position.set(hostX + cx * cos - cz * sin, hostY + surf.y + 0.008, hostZ + cx * sin + cz * cos);
    this.snapMesh.rotation.set(-Math.PI / 2, 0, -hostRot);
    this.snapMesh.visible = true;
  }

  hideSnapSurface(): void {
    this.snapMesh.visible = false;
  }

  /** World-space anchor point right above the selection box for floating 2D quick actions */
  getTopAnchorWorld(): THREE.Vector3 | null {
    if (!this.group.visible) return null;
    return new THREE.Vector3(
      this.boxLines.position.x,
      this.crownGroup.visible ? this.baseCrownY + 0.34 : this.boxLines.position.y + this.boxLines.scale.y / 2 + 0.16,
      this.boxLines.position.z
    );
  }

  update(time: number): void {
    if (this.group.visible) {
      this.crownGroup.position.y = this.baseCrownY + Math.sin(time * 3.2) * 0.035;
      this.crownGroup.rotation.y = Math.sin(time * 1.4) * 0.18;
    }
    if (this.snapMesh.visible) {
      const mat = this.snapMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.26 + Math.sin(time * 6.0) * 0.09;
    }
  }
}
