import * as THREE from 'three';
import { loadDieCutPair } from '../engine/ArtLoader';
import { createPaperMaterial, PALETTE } from '../engine/PaperMaterials';
import { SpreadKinematics } from '../spreads/types';
import { computeWedgeFold, createDoubleSidedCardMesh, PopUpPrimitive, syncPagePivot, XRayHelper } from './PopUpPrimitive';

/**
 * 100% 手绘水彩模切雪人立体卡片（与小红花完全统一画风！）：
 * - 加载 /assets/props/snowman.front.webp + 360° 背面淡墨剪影，带暖米色模切纸白边与真实三角形 V-brace 纸支撑
 * - 拉动 Spread 2 推拉条时，雪人欢快摇摆并轻轻雀跃弹跳！
 */
export class CrossSnowman implements PopUpPrimitive {
  readonly name = 'CrossSnowman';
  readonly group = new THREE.Group();
  readonly hitMesh: THREE.Mesh;

  private readonly pagePivot = new THREE.Group();
  private readonly snowPivot = new THREE.Group();
  private readonly cheerGroup = new THREE.Group();
  private readonly strutMesh: THREE.Mesh;
  private readonly textures: { front: THREE.Texture; back: THREE.Texture };
  private readonly xray: XRayHelper;
  private readonly localX: number;

  private cheerLevel = 0;
  private tapCheer = 0;

  constructor(x: number, z: number, height = 2.02) {
    this.localX = x;
    this.group.name = 'CrossSnowman';
    this.group.add(this.pagePivot);

    this.snowPivot.position.set(x, 0.014, z);
    this.snowPivot.rotation.y = 0.16;
    this.pagePivot.add(this.snowPivot);
    this.snowPivot.add(this.cheerGroup);

    // 处理后尺寸 418x519，原比例 0.805
    const width = height * (418 / 519);

    this.textures = loadDieCutPair('/assets/props/snowman');
    const card = createDoubleSidedCardMesh(width, height, this.textures.front, this.textures.back, true, 0.48);
    this.cheerGroup.add(card);
    this.hitMesh = card.children[0] as THREE.Mesh;

    // 背面精致纸质三角支撑折舌（360° 绕到背后看宛如真手工微距立体书）
    const strutShape = new THREE.Shape();
    strutShape.moveTo(0, 0);
    strutShape.lineTo(0.42, 0);
    strutShape.lineTo(0, 0.72);
    strutShape.closePath();
    const strutGeo = new THREE.ShapeGeometry(strutShape);
    strutGeo.rotateY(Math.PI / 2);
    this.strutMesh = new THREE.Mesh(
      strutGeo,
      createPaperMaterial({ color: PALETTE.paperBack, side: THREE.DoubleSide, roughness: 0.94 }),
    );
    this.strutMesh.position.set(0, 0.004, -0.012);
    this.strutMesh.castShadow = true;
    this.snowPivot.add(this.strutMesh);

    this.xray = new XRayHelper(this.snowPivot, [
      -width * 0.36, 0.01, 0, width * 0.36, 0.01, 0,
      0, 0.01, 0, 0, 0.01, -0.42,
    ]);
  }

  setCheerLevel(level: number): void {
    this.cheerLevel = Math.max(0, Math.min(1, level));
  }

  /** 直接点击雪人时的欢快摇摆彩蛋 */
  cheerBurst(): void {
    this.tapCheer = 1.0;
  }

  updateFold(kin: SpreadKinematics, dt: number, elapsed: number): void {
    const wf = computeWedgeFold(kin.openProgress);
    this.snowPivot.visible = wf.visible;
    if (!wf.visible) return;

    const surfaceY = syncPagePivot(this.pagePivot, 'left', kin, this.localX);
    this.snowPivot.position.y = surfaceY + 0.014;

    this.snowPivot.rotation.x = -(1 - wf.eased) * (Math.PI / 2);
    this.snowPivot.scale.set(1, Math.max(0.01, wf.tuckScale), 1);

    this.strutMesh.visible = wf.eased > 0.14;
    const s = Math.max(0.02, wf.eased);
    this.strutMesh.scale.set(1, s, s);

    this.tapCheer = Math.max(0, this.tapCheer - dt * 0.72);
    const activeCheer = Math.min(1, this.cheerLevel + this.tapCheer);

    // 拉出推拉条或点击雪人时开心地左右摇摆并轻盈弹跳！
    this.cheerGroup.rotation.z = Math.sin(elapsed * 5.8) * 0.095 * activeCheer;
    this.cheerGroup.position.y = Math.abs(Math.sin(elapsed * 5.8)) * 0.09 * activeCheer;
  }

  setXRayMode(enabled: boolean): void {
    this.xray.apply(this.snowPivot, enabled);
  }

  dispose(): void {
    this.xray.dispose();
    this.textures.front.dispose();
    this.textures.back.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
