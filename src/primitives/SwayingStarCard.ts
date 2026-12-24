import * as THREE from 'three';
import { createPaperMaterial, PALETTE } from '../engine/PaperMaterials';
import { SpreadKinematics } from '../spreads/types';
import { computeWedgeFold, PopUpPrimitive, syncPagePivot, XRayHelper } from './PopUpPrimitive';

export interface SwayingStarCardOptions {
  name: string;
  pageSide: 'left' | 'right';
  x: number;
  z: number;
  /** 细长方卡纸杆高度 */
  stalkHeight: number;
  /** 细长方卡纸杆宽度（直、方、偏细的纸条） */
  stalkWidth?: number;
  /** 顶部手绘星星尺寸 */
  starSize: number;
  starTexture: THREE.Texture;
  yawRad?: number;
  swaySpeed?: number;
  swayAmplitude?: number;
  swayPhase?: number;
  stackLayer?: number;
}

/**
 * 手绘星星 + 细长方形纸卡片支撑杆（SwayingStarCard）：
 * - 一根笔直、方正、纤细的冷压水彩纸卡片直连书页，底座带真实迷你折纸粘舌
 * - 顶部固定一枚较大的手绘水彩双面金星，随微风温柔摇曳，点击时还会轻轻晃动并响起风铃
 * - 依据落点 z 自动向书心方向折叠放平，保证合书 0% 时完全收纳在书封内零穿模
 */
export class SwayingStarCard implements PopUpPrimitive {
  readonly name: string;
  readonly group = new THREE.Group();
  readonly hitMesh: THREE.Mesh;

  private readonly pagePivot = new THREE.Group();
  private readonly foldPivot = new THREE.Group();
  private readonly swayPivot = new THREE.Group();
  private readonly starPivot = new THREE.Group();
  private readonly starMat: THREE.MeshStandardMaterial;
  private readonly pageSide: 'left' | 'right';
  private readonly localX: number;
  private readonly stackYOffset: number;
  private readonly foldDirection: 1 | -1;
  private readonly swaySpeed: number;
  private readonly swayAmplitude: number;
  private readonly swayPhase: number;
  private readonly xray: XRayHelper;
  private readonly starTexture: THREE.Texture;

  private tapBoost = 0;

  constructor(opts: SwayingStarCardOptions) {
    this.name = opts.name;
    this.pageSide = opts.pageSide;
    this.localX = opts.x;
    this.stackYOffset = 0.012 + (opts.stackLayer ?? 0) * 0.006;
    // 上半页 (z < 0) 向下 (+Z) 折叠，下半页 (z >= 0) 向上 (-Z) 折叠，确保合书永不伸出封面外！
    this.foldDirection = opts.z < 0 ? 1 : -1;
    this.swaySpeed = opts.swaySpeed ?? 0.9;
    this.swayAmplitude = opts.swayAmplitude ?? 0.068;
    this.swayPhase = opts.swayPhase ?? opts.x * 1.3 + opts.z * 2.1;
    this.starTexture = opts.starTexture;

    const stalkW = opts.stalkWidth ?? 0.058;
    const stalkH = opts.stalkHeight;
    const stalkThickness = 0.016;

    this.group.name = `SwayingStarCard_${opts.name}`;
    this.group.add(this.pagePivot);

    this.foldPivot.position.set(opts.x, this.stackYOffset, opts.z);
    this.foldPivot.rotation.y = opts.yawRad ?? 0;
    this.pagePivot.add(this.foldPivot);
    this.foldPivot.add(this.swayPivot);

    // 1. 书页粘接处的精致小折纸方底舌（模拟真实立体书纸条底部折脚）
    const footMat = createPaperMaterial({ color: PALETTE.paperWarm, roughness: 0.93 });
    const foot = new THREE.Mesh(new THREE.BoxGeometry(stalkW * 2.4, 0.012, 0.14), footMat);
    foot.position.set(0, 0.006, 0);
    foot.receiveShadow = true;
    this.foldPivot.add(foot);

    // 2. 笔直、方正、纤细的水彩卡纸连杆（带极浅淡金棕纸边质感）
    const stalkMat = createPaperMaterial({
      color: '#f5ecd9',
      roughness: 0.9,
      normalScale: 0.28,
    });
    const edgeMat = createPaperMaterial({
      color: '#c9b38f',
      roughness: 0.92,
    });
    const stalkGeo = new THREE.BoxGeometry(stalkW, stalkH, stalkThickness);
    stalkGeo.translate(0, stalkH / 2, 0);
    // 左右侧面略带淡暖棕纸切边，正面/背面为柔和米白水彩卡纸
    const stalkMesh = new THREE.Mesh(stalkGeo, [
      edgeMat,
      edgeMat,
      edgeMat,
      edgeMat,
      stalkMat,
      stalkMat,
    ]);
    stalkMesh.castShadow = true;
    stalkMesh.receiveShadow = true;
    this.swayPivot.add(stalkMesh);

    // 3. 顶部大号手绘水彩金星（双面完整水彩星纹，360° 环视皆温柔发光）
    this.starPivot.position.set(0, stalkH + opts.starSize * 0.34, 0);
    this.swayPivot.add(this.starPivot);

    this.starMat = createPaperMaterial({
      color: '#ffffff',
      map: opts.starTexture,
      transparent: true,
      alphaTest: 0.24,
      side: THREE.DoubleSide,
      emissive: PALETTE.candleGold,
      emissiveIntensity: 0.18,
      roughness: 0.84,
    });
    const starGeo = new THREE.PlaneGeometry(opts.starSize, opts.starSize);
    const starMesh = new THREE.Mesh(starGeo, this.starMat);
    starMesh.castShadow = true;
    starMesh.receiveShadow = true;
    this.starPivot.add(starMesh);
    this.hitMesh = starMesh;

    // X-Ray 金色铰链与纸杆中轴线
    this.xray = new XRayHelper(this.foldPivot, [
      -stalkW * 1.4, 0.01, 0, stalkW * 1.4, 0.01, 0,
      0, 0.01, 0, 0, stalkH + opts.starSize * 0.35, 0,
    ]);
  }

  /** 点击星星时轻盈加速晃动并泛起柔光 */
  nudge(): void {
    this.tapBoost = 1.0;
  }

  updateFold(kin: SpreadKinematics, dt: number, elapsed: number): void {
    const wf = computeWedgeFold(kin.openProgress);
    this.foldPivot.visible = wf.visible;
    if (!wf.visible) return;

    const surfaceY = syncPagePivot(this.pagePivot, this.pageSide, kin, this.localX);
    this.foldPivot.position.y = surfaceY + this.stackYOffset;

    // 随书页打开从平贴纸面平滑竖起，合书时优雅折平并同步收纳回页内，绝不垂出书缘或穿透封底
    this.foldPivot.rotation.x = this.foldDirection * (1 - wf.eased) * (Math.PI * 0.5);
    this.foldPivot.scale.setScalar(Math.max(0.01, wf.tuckScale));

    // 慢慢悠悠的自然摇曳（底座轻摆 + 顶部星星略滞后一点点形成纸条弹性感！）
    this.tapBoost = Math.max(0, this.tapBoost - dt * 1.15);
    const activeFactor = THREE.MathUtils.smoothstep(wf.p, 0.65, 1.0);
    const boostAmp = 1 + this.tapBoost * 1.45;
    const t = elapsed * this.swaySpeed + this.swayPhase;

    const primarySway = Math.sin(t) * this.swayAmplitude * boostAmp * activeFactor;
    const secondaryNod = Math.cos(t * 0.72) * this.swayAmplitude * 0.32 * activeFactor;
    this.swayPivot.rotation.z = primarySway;
    this.swayPivot.rotation.x = secondaryNod;

    // 星星头部微滞后跟摆，模拟纤细长方纸卡片的温柔弹性
    this.starPivot.rotation.z = Math.sin(t - 0.45) * (this.swayAmplitude * 0.55) * boostAmp * activeFactor;
    this.starMat.emissiveIntensity =
      (0.14 + Math.sin(elapsed * 2.1 + this.swayPhase) * 0.06 + this.tapBoost * 0.45) * wf.p;
  }

  setXRayMode(enabled: boolean): void {
    this.xray.apply(this.foldPivot, enabled);
  }

  dispose(): void {
    this.xray.dispose();
    this.starTexture.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
