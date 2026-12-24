import * as THREE from 'three';
import { loadDieCutPair } from '../engine/ArtLoader';
import { createPaperMaterial } from '../engine/PaperMaterials';
import { SpreadKinematics } from '../spreads/types';
import { computeWedgeFold, PopUpPrimitive, XRayHelper } from './PopUpPrimitive';

export interface VFoldBackdropOptions {
  name: string;
  assetBase: string;
  width: number;
  height: number;
  z: number;
  openAngleRad?: number;
}

/**
 * 跨中缝双翼 V-Fold 立体远景主景原语（专用于雪落富士山等横跨左右双页的宏伟主景）：
 * - 沿书脊角平分面 β 竖起，左右两翼分别取贴图 [0..0.5] 与 [0.5..1] 并严格镜像背面贴图
 * - 合书时自动沿中缝严丝合缝夹平收纳，零穿透、零滞留
 */
export class VFoldBackdrop implements PopUpPrimitive {
  readonly name: string;
  readonly group = new THREE.Group();
  readonly hitMesh: THREE.Mesh;

  private readonly bisectorGroup = new THREE.Group();
  private readonly leftWing = new THREE.Group();
  private readonly rightWing = new THREE.Group();
  private readonly zPos: number;
  private readonly openAngleRad: number;
  private readonly xray: XRayHelper;
  private readonly pair: { front: THREE.Texture; back: THREE.Texture };

  private pulse = 0;

  constructor(opts: VFoldBackdropOptions) {
    this.name = opts.name;
    this.zPos = opts.z;
    this.openAngleRad = opts.openAngleRad ?? 0.22;
    this.group.name = `VFoldBackdrop_${opts.name}`;
    this.group.add(this.bisectorGroup);

    const halfW = opts.width / 2;
    const h = opts.height;
    this.pair = loadDieCutPair(opts.assetBase);

    const buildWing = (side: -1 | 1): THREE.Group => {
      const wing = new THREE.Group();

      const frontGeo = new THREE.PlaneGeometry(halfW, h);
      frontGeo.translate(side * (halfW / 2), h / 2, 0);
      const fUv = frontGeo.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < fUv.count; i++) {
        const u = fUv.getX(i);
        fUv.setX(i, side === -1 ? u * 0.5 : 0.5 + u * 0.5);
      }
      fUv.needsUpdate = true;

      const frontMat = createPaperMaterial({
        color: '#ffffff',
        map: this.pair.front,
        transparent: true,
        alphaTest: 0.24,
        side: THREE.FrontSide,
        roughness: 0.9,
      });
      const frontMesh = new THREE.Mesh(frontGeo, frontMat);
      frontMesh.position.z = 0.01;
      frontMesh.castShadow = true;
      frontMesh.receiveShadow = true;

      const backGeo = new THREE.PlaneGeometry(halfW, h);
      backGeo.translate(-side * (halfW / 2), h / 2, 0);
      const bUv = backGeo.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < bUv.count; i++) {
        const u = bUv.getX(i);
        bUv.setX(i, side === -1 ? 0.5 + u * 0.5 : u * 0.5);
      }
      bUv.needsUpdate = true;

      const backMat = createPaperMaterial({
        color: '#ffffff',
        map: this.pair.back,
        transparent: true,
        alphaTest: 0.24,
        side: THREE.FrontSide,
        roughness: 0.93,
      });
      const backMesh = new THREE.Mesh(backGeo, backMat);
      backMesh.rotation.y = Math.PI;
      backMesh.position.z = -0.01;
      backMesh.castShadow = true;
      backMesh.receiveShadow = true;

      wing.add(frontMesh, backMesh);
      return wing;
    };

    this.leftWing = buildWing(-1);
    this.rightWing = buildWing(1);
    this.bisectorGroup.add(this.leftWing, this.rightWing);

    // 隐形点击热区，支持点击富士山触发微光与雪花祝贺
    const hitGeo = new THREE.PlaneGeometry(opts.width * 0.85, h * 0.88);
    hitGeo.translate(0, h * 0.46, 0.05);
    this.hitMesh = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
    this.hitMesh.name = `${opts.name}_Hit`;
    this.bisectorGroup.add(this.hitMesh);

    this.xray = new XRayHelper(this.bisectorGroup, [
      0, 0, 0, 0, h, 0,
      -halfW, 0, 0.25, 0, 0, 0,
      halfW, 0, 0.25, 0, 0, 0,
    ]);
  }

  nudge(): void {
    this.pulse = 1;
  }

  updateFold(kin: SpreadKinematics, dt: number, _elapsed: number): void {
    const wf = computeWedgeFold(kin.openProgress);
    this.bisectorGroup.visible = wf.visible;
    if (!wf.visible) return;

    this.pulse = Math.max(0, this.pulse - dt * 2.1);
    const pulseScale = 1 + Math.sin(this.pulse * Math.PI) * 0.04;

    this.bisectorGroup.position.set(kin.bisectorX, kin.bisectorY + 0.014, this.zPos);
    this.bisectorGroup.rotation.z = kin.bisector - Math.PI / 2;

    const wingOpenRad = THREE.MathUtils.lerp(Math.PI / 2 - 0.012, this.openAngleRad, Math.pow(wf.foldT, 1.18));
    this.rightWing.rotation.y = wingOpenRad;
    this.leftWing.rotation.y = -wingOpenRad;

    const s = Math.max(0.01, wf.tuckScale);
    this.bisectorGroup.scale.set(1, s * pulseScale, s);
  }

  setXRayMode(enabled: boolean): void {
    this.xray.apply(this.bisectorGroup, enabled);
  }

  dispose(): void {
    this.xray.dispose();
    this.pair.front.dispose();
    this.pair.back.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
