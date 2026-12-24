import * as THREE from 'three';
import { createPaperMaterial, createWatercolorPageTexture, PALETTE } from '../engine/PaperMaterials';
import { SpreadKinematics } from '../spreads/types';
import { computeWedgeFold, PopUpPrimitive, syncPagePivot, XRayHelper } from './PopUpPrimitive';

function createWatercolorGiftPaperTexture(baseHex: string, accentHex: string): THREE.CanvasTexture {
  return createWatercolorPageTexture(
    (ctx, w, h) => {
      // 柔和复古水彩晕染底色（不再是纯色硬塑料方块！）
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;

      // 湿画法笔触斑块
      const grad = ctx.createRadialGradient(w * 0.35, h * 0.3, 12, w * 0.5, h * 0.5, w * 0.72);
      grad.addColorStop(0, 'rgba(255, 250, 238, 0.28)');
      grad.addColorStop(1, 'rgba(74, 67, 61, 0.16)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 手绘棕墨细格纹与复古小星星/浆果点缀
      ctx.strokeStyle = 'rgba(74, 67, 61, 0.16)';
      ctx.lineWidth = 2;
      for (let i = 32; i < w; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }

      ctx.fillStyle = accentHex;
      for (let y = 32; y < h; y += 64) {
        for (let x = 32; x < w; x += 64) {
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 外框细棕墨手绘折痕边线
      ctx.strokeStyle = 'rgba(74, 67, 61, 0.45)';
      ctx.lineWidth = 5;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    },
    256,
    256,
  );
}

export interface BoxFoldGiftOptions {
  name: string;
  pageSide: 'left' | 'right';
  x: number;
  z: number;
  size: [number, number, number]; // [width, height, depth]
  boxColor: string;
  ribbonColor?: string;
  yawRad?: number;
  /** 是否允许顶盖可掀开（Flap 翻盖彩蛋） */
  hasLiftLid?: boolean;
}

/**
 * 平行折 / 盒式立体礼盒原语（ParallelFold Box）：
 * - 基于真实四连杆平行剪切折叠原理：合书 p=0 时整个 3D 礼盒像真折纸盒一样沿斜线压平成一片薄纸，
 *   开书 p=1 时干净利落弹成饱满 3D 礼盒（带蝴蝶结，可选可掀盖彩蛋！）
 */
export class ParallelFoldGift implements PopUpPrimitive {
  readonly name: string;
  readonly group = new THREE.Group();
  readonly lidPivot = new THREE.Group();
  readonly hitMesh: THREE.Mesh;

  private readonly pagePivot = new THREE.Group();
  private readonly boxAnchor = new THREE.Group();
  private readonly shearGroup = new THREE.Group();
  private readonly surpriseGroup = new THREE.Group();
  private readonly pageSide: 'left' | 'right';
  private readonly localX: number;
  private readonly height: number;
  private readonly xray: XRayHelper;
  private readonly wrapTexture: THREE.CanvasTexture;

  private lidTargetOpen = 0;
  private lidCurrentOpen = 0;

  constructor(opts: BoxFoldGiftOptions) {
    this.name = opts.name;
    this.pageSide = opts.pageSide;
    this.localX = opts.x;
    const [w, h, d] = opts.size;
    this.height = h;

    this.group.name = `ParallelFoldGift_${opts.name}`;
    this.group.add(this.pagePivot);

    this.boxAnchor.position.set(opts.x, 0.008, opts.z);
    this.boxAnchor.rotation.y = opts.yawRad ?? 0;
    this.pagePivot.add(this.boxAnchor);
    this.boxAnchor.add(this.shearGroup);

    this.wrapTexture = createWatercolorGiftPaperTexture(
      opts.boxColor,
      opts.ribbonColor ?? PALETTE.candleGold,
    );
    const boxMat = createPaperMaterial({
      color: '#ffffff',
      map: this.wrapTexture,
      roughness: 0.92,
    });
    const ribbonMat = createPaperMaterial({
      color: opts.ribbonColor ?? PALETTE.candleGold,
      roughness: 0.85,
    });

    // 礼盒主体（底面居中于 y=0）
    const bodyGeo = new THREE.BoxGeometry(w, h, d);
    bodyGeo.translate(0, h / 2, 0);
    const bodyMesh = new THREE.Mesh(bodyGeo, boxMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    this.shearGroup.add(bodyMesh);
    this.hitMesh = bodyMesh;

    // 十字丝带装饰（底部严格 >= 0.002，绝不向下探出纸面！）
    const ribA = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, h + 0.004, d * 0.2), ribbonMat);
    ribA.position.y = h / 2 + 0.004;
    const ribB = new THREE.Mesh(new THREE.BoxGeometry(w * 0.2, h + 0.004, d + 0.02), ribbonMat);
    ribB.position.y = h / 2 + 0.004;
    this.shearGroup.add(ribA, ribB);

    // 盒盖（以 -Z 后缘为铰链，支持点击掀开！）
    this.lidPivot.position.set(0, h, -d / 2);
    const lidThick = 0.075;
    const lidGeo = new THREE.BoxGeometry(w + 0.06, lidThick, d + 0.06);
    lidGeo.translate(0, lidThick / 2, d / 2);
    const lidMesh = new THREE.Mesh(lidGeo, boxMat);
    lidMesh.castShadow = true;
    this.lidPivot.add(lidMesh);

    // 顶部丝带蝴蝶结
    const bowGeo = new THREE.TorusGeometry(Math.min(w, d) * 0.22, 0.032, 8, 16);
    const bowL = new THREE.Mesh(bowGeo, ribbonMat);
    bowL.position.set(-0.08, lidThick + 0.08, d / 2);
    bowL.rotation.set(0.3, 0.5, 0.35);
    const bowR = new THREE.Mesh(bowGeo, ribbonMat);
    bowR.position.set(0.08, lidThick + 0.08, d / 2);
    bowR.rotation.set(0.3, -0.5, -0.35);
    this.lidPivot.add(bowL, bowR);
    this.shearGroup.add(this.lidPivot);

    // 掀开盒盖时蹦出的迷你金色铃铛小彩蛋
    if (opts.hasLiftLid) {
      const bell = new THREE.Mesh(
        new THREE.SphereGeometry(Math.min(w, d) * 0.24, 14, 12),
        new THREE.MeshStandardMaterial({
          color: PALETTE.candleGold,
          emissive: '#e5a73a',
          emissiveIntensity: 0.45,
          roughness: 0.35,
          metalness: 0.45,
        }),
      );
      const starRing = new THREE.Mesh(
        new THREE.TorusGeometry(Math.min(w, d) * 0.14, 0.02, 8, 16),
        ribbonMat,
      );
      starRing.position.y = Math.min(w, d) * 0.24;
      this.surpriseGroup.add(bell, starRing);
      this.surpriseGroup.position.set(0, h * 0.5, 0);
      this.surpriseGroup.visible = false;
      this.shearGroup.add(this.surpriseGroup);
    }

    this.xray = new XRayHelper(this.boxAnchor, [
      -w / 2, 0.01, -d / 2, w / 2, 0.01, -d / 2,
      -w / 2, 0.01, d / 2, w / 2, 0.01, d / 2,
      -w / 2, h, -d / 2, w / 2, h, -d / 2,
    ]);
  }

  toggleLid(): boolean {
    this.lidTargetOpen = this.lidTargetOpen > 0.5 ? 0 : 1;
    return this.lidTargetOpen > 0.5;
  }

  updateFold(kin: SpreadKinematics, dt: number, elapsed: number): void {
    const wf = computeWedgeFold(kin.openProgress);
    this.boxAnchor.visible = wf.visible;
    if (!wf.visible) return;

    const surfaceY = syncPagePivot(this.pagePivot, this.pageSide, kin, this.localX);
    this.boxAnchor.position.y = surfaceY + 0.006;

    // 严格保持礼盒底面贴合内页上表面（绝不倾倒穿透封底！），合书前平滑压扁并收回至零
    const xzScale = Math.max(0.02, wf.tuckScale);
    this.shearGroup.rotation.z = 0;
    this.shearGroup.scale.set(xzScale, Math.max(0.01, wf.eased * wf.tuckScale), xzScale);

    // 掀盖动画与彩蛋弹出
    this.lidCurrentOpen += (this.lidTargetOpen * wf.p - this.lidCurrentOpen) * Math.min(1, dt * 8);
    this.lidPivot.rotation.x = -this.lidCurrentOpen * (Math.PI * 0.62);

    if (this.surpriseGroup.children.length > 0) {
      this.surpriseGroup.visible = this.lidCurrentOpen > 0.12 && wf.eased > 0.25;
      this.surpriseGroup.position.y =
        this.height * (0.45 + this.lidCurrentOpen * 0.88) + Math.sin(elapsed * 4) * 0.04 * this.lidCurrentOpen;
      this.surpriseGroup.rotation.y = elapsed * 1.4;
      this.surpriseGroup.scale.setScalar(Math.max(0.01, this.lidCurrentOpen));
    }
  }

  setXRayMode(enabled: boolean): void {
    this.xray.apply(this.boxAnchor, enabled);
  }

  dispose(): void {
    this.xray.dispose();
    this.wrapTexture.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
