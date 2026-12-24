import * as THREE from 'three';
import { loadWatercolorTexture } from '../engine/ArtLoader';
import { InteractiveWidget } from '../engine/InputArbiter';
import { createPaperMaterial, createWatercolorPageTexture, PALETTE } from '../engine/PaperMaterials';
import { SpreadKinematics } from '../spreads/types';
import { syncPagePivot } from './PopUpPrimitive';

/**
 * 手绘水彩复古星盘转轮（VolvelleWidget — Spread 1 极光页交互机关）
 * 使用真正手绘水彩星盘贴图（/assets/props/star-wheel.front.webp），支持拖动与点击旋转。
 */
export class VolvelleWidget implements InteractiveWidget {
  readonly id = 'volvelle-wheel';
  readonly group = new THREE.Group();
  readonly hitObject: THREE.Object3D;
  readonly cursor = 'grab';

  private readonly pagePivot = new THREE.Group();
  private readonly wheelGroup = new THREE.Group();
  private readonly wheelMat: THREE.MeshStandardMaterial;
  private readonly wheelTex: THREE.Texture;
  private angle = 0;
  private targetAngle = 0;
  private hovered = false;
  private readonly onChange: (angleRad: number) => void;
  private readonly onTickSound: () => void;
  private lastTickStep = 0;

  constructor(onChange: (angleRad: number) => void, onTickSound: () => void) {
    this.onChange = onChange;
    this.onTickSound = onTickSound;
    this.group.add(this.pagePivot);

    this.wheelGroup.position.set(3.75, 0.036, 1.32);
    this.pagePivot.add(this.wheelGroup);

    this.wheelTex = loadWatercolorTexture('/assets/props/star-wheel.front.webp');
    this.wheelMat = createPaperMaterial({
      color: '#ffffff',
      map: this.wheelTex,
      transparent: true,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      emissive: PALETTE.candleGold,
      emissiveIntensity: 0.04,
      roughness: 0.88,
    });

    const wheelPlane = new THREE.PlaneGeometry(1.58, 1.58);
    wheelPlane.rotateX(-Math.PI / 2);
    const wheelMesh = new THREE.Mesh(wheelPlane, this.wheelMat);
    wheelMesh.castShadow = true;
    wheelMesh.receiveShadow = true;
    this.wheelGroup.add(wheelMesh);

    // 柔和卡纸底托增加立体厚度感
    const backing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.7, 0.022, 28),
      createPaperMaterial({ color: PALETTE.paperBack, roughness: 0.94 }),
    );
    backing.position.y = -0.015;
    this.wheelGroup.add(backing);

    this.hitObject = wheelMesh;
  }

  onHover(hovered: boolean): void {
    this.hovered = hovered;
  }

  onClick(): void {
    this.targetAngle += Math.PI / 3;
    this.onTickSound();
  }

  onDragMove(dx: number, dy: number): void {
    this.targetAngle += (dy - dx) * 0.014;
    const step = Math.floor(this.targetAngle / 0.45);
    if (step !== this.lastTickStep) {
      this.lastTickStep = step;
      this.onTickSound();
    }
  }

  update(kin: SpreadKinematics, dt: number, elapsed: number): void {
    this.pagePivot.visible = kin.openProgress > 0.35;
    if (!this.pagePivot.visible) return;
    const surfaceY = syncPagePivot(this.pagePivot, 'right', kin, 3.75);
    this.wheelGroup.position.y = surfaceY + 0.028;

    this.angle += (this.targetAngle - this.angle) * Math.min(1, dt * 10);
    this.wheelGroup.rotation.y = this.angle;
    this.onChange(this.angle);

    this.wheelMat.emissiveIntensity = this.hovered ? 0.24 : 0.04 + Math.sin(elapsed * 2.5) * 0.03;
  }

  dispose(): void {
    this.wheelTex.dispose();
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
  }
}

/**
 * 书页侧边纸质推拉条（PullTabWidget — Spread 2 雪人森林木屋交互机关）
 * 向右拖出或点击切换 0 ↔ 1，联动点亮木屋暖窗、升起烟雾、雪人挥手、小红花从门后探头！
 */
export class PullTabWidget implements InteractiveWidget {
  readonly id = 'pull-tab';
  readonly group = new THREE.Group();
  readonly hitObject: THREE.Object3D;
  readonly cursor = 'ew-resize';

  private readonly pagePivot = new THREE.Group();
  private readonly slotMesh: THREE.Mesh;
  private readonly tabGroup = new THREE.Group();
  private readonly tabMat: THREE.MeshStandardMaterial;
  private readonly tabTex: THREE.CanvasTexture;
  private readonly slotTex: THREE.CanvasTexture;
  private value = 0;
  private targetValue = 0;
  private hovered = false;
  private readonly onChange: (value: number) => void;
  private readonly onSlideSound: () => void;

  constructor(onChange: (value: number) => void, onSlideSound: () => void) {
    this.onChange = onChange;
    this.onSlideSound = onSlideSound;
    this.group.add(this.pagePivot);

    // 手绘水彩缝线卡纸滑轨槽（与整本书水彩质感完美统一！）
    this.slotTex = createWatercolorPageTexture(
      (ctx, w, h) => {
        ctx.fillStyle = '#efe5d3';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(128, 102, 74, 0.55)';
        ctx.lineWidth = 4;
        ctx.strokeRect(8, 8, w - 16, h - 16);
        ctx.setLineDash([12, 8]);
        ctx.strokeStyle = 'rgba(184, 132, 46, 0.65)';
        ctx.lineWidth = 3;
        ctx.strokeRect(18, 18, w - 36, h - 36);
        ctx.setLineDash([]);
      },
      256,
      128,
    );
    this.slotMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.024, 0.62),
      createPaperMaterial({ color: '#ffffff', map: this.slotTex, roughness: 0.94 }),
    );
    this.slotMesh.position.set(3.52, 0.02, 1.38);
    this.slotMesh.receiveShadow = true;
    this.pagePivot.add(this.slotMesh);

    // 手绘水彩复古红拉条贴图（温润笔触 + 金色星纹虚线 + 小箭头）
    this.tabTex = createWatercolorPageTexture(
      (ctx, w, h) => {
        ctx.fillStyle = PALETTE.berryRed;
        ctx.globalAlpha = 0.86;
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;

        const g = ctx.createRadialGradient(w * 0.35, h * 0.35, 10, w * 0.5, h * 0.5, w * 0.7);
        g.addColorStop(0, 'rgba(255, 240, 224, 0.24)');
        g.addColorStop(1, 'rgba(92, 28, 28, 0.18)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(246, 224, 172, 0.72)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 7]);
        ctx.strokeRect(12, 12, w - 24, h - 24);
        ctx.setLineDash([]);

        ctx.strokeStyle = 'rgba(74, 52, 42, 0.5)';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, w - 8, h - 8);

        // 精致金色小箭头与四芒星
        ctx.fillStyle = '#fdf4df';
        ctx.font = '600 34px "Noto Serif SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✦  ⇢', w * 0.52, h * 0.52);
      },
      256,
      128,
    );

    // 可抽拉纸条本体
    this.tabGroup.position.set(3.84, 0.042, 1.38);
    this.pagePivot.add(this.tabGroup);

    this.tabMat = createPaperMaterial({
      color: '#ffffff',
      map: this.tabTex,
      emissive: PALETTE.berryRed,
      emissiveIntensity: 0.08,
      roughness: 0.88,
    });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.03, 0.44), this.tabMat);
    strip.castShadow = true;
    strip.receiveShadow = true;
    this.tabGroup.add(strip);

    // 末端复古黄铜小拉环
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.135, 0.028, 10, 22),
      createPaperMaterial({ color: '#d8a64e', roughness: 0.48, metalness: 0.3 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.55, 0.008, 0);
    this.tabGroup.add(ring);

    this.hitObject = strip;
  }

  onHover(hovered: boolean): void {
    this.hovered = hovered;
  }

  onClick(): void {
    this.targetValue = this.targetValue > 0.5 ? 0 : 1;
    this.onSlideSound();
  }

  onDragMove(dx: number): void {
    const prev = this.targetValue;
    this.targetValue = Math.max(0, Math.min(1, this.targetValue + dx * 0.0065));
    if (Math.abs(this.targetValue - prev) > 0.04) {
      this.onSlideSound();
    }
  }

  toggle(): boolean {
    this.targetValue = this.targetValue > 0.5 ? 0 : 1;
    this.onSlideSound();
    return this.targetValue > 0.5;
  }

  update(kin: SpreadKinematics, dt: number, elapsed: number): void {
    const p = kin.openProgress;
    this.pagePivot.visible = p > 0.35;
    if (!this.pagePivot.visible) return;
    const surfaceY = syncPagePivot(this.pagePivot, 'right', kin, 3.65);
    this.slotMesh.position.y = surfaceY + 0.014;
    this.tabGroup.position.y = surfaceY + 0.034;

    this.value += (this.targetValue * p - this.value) * Math.min(1, dt * 9);
    this.tabGroup.position.x = 3.84 + this.value * 0.72;
    this.onChange(this.value);

    const pulse = this.hovered ? 0.35 : 0.06 + Math.sin(elapsed * 3) * 0.04;
    this.tabMat.emissiveIntensity = pulse;
  }

  dispose(): void {
    this.tabTex.dispose();
    this.slotTex.dispose();
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
  }
}

/**
 * 旋转木马金色发条钥匙（CrankWidget — Spread 3 交互机关）
 * 点击切换转动/加速，拖动可上发条并触发清脆棘轮声！
 */
export class CrankWidget implements InteractiveWidget {
  readonly id = 'carousel-crank';
  readonly group = new THREE.Group();
  readonly hitObject: THREE.Object3D;
  readonly cursor = 'pointer';

  private readonly pagePivot = new THREE.Group();
  private readonly keyGroup = new THREE.Group();
  private readonly keyMat: THREE.MeshStandardMaterial;
  private readonly baseTex: THREE.CanvasTexture;
  private hovered = false;
  private spinVisualAngle = 0;
  private readonly onToggle: () => void;
  private readonly onWind: () => void;

  constructor(onToggle: () => void, onWind: () => void) {
    this.onToggle = onToggle;
    this.onWind = onWind;
    this.group.add(this.pagePivot);

    // 独立安放于右前空位，与绿礼盒和松树完全错开留白
    this.keyGroup.position.set(3.16, 0.07, 1.32);
    this.pagePivot.add(this.keyGroup);

    this.keyMat = createPaperMaterial({
      color: '#e5b961',
      emissive: PALETTE.candleGold,
      emissiveIntensity: 0.18,
      roughness: 0.42,
      metalness: 0.38,
    });

    // 手绘水彩复古红金星盘花边底座
    this.baseTex = createWatercolorPageTexture(
      (ctx, w, h) => {
        const cx = w / 2;
        const cy = h / 2;
        ctx.fillStyle = PALETTE.berryRed;
        ctx.fillRect(0, 0, w, h);
        const rad = ctx.createRadialGradient(cx, cy, 12, cx, cy, w * 0.48);
        rad.addColorStop(0, 'rgba(255, 240, 210, 0.25)');
        rad.addColorStop(1, 'rgba(82, 24, 24, 0.22)');
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(246, 224, 172, 0.8)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.42, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([8, 8]);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      },
      256,
      256,
    );

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.45, 0.055, 24),
      createPaperMaterial({ color: '#ffffff', map: this.baseTex, roughness: 0.86 }),
    );
    base.position.y = -0.02;
    base.castShadow = true;
    base.receiveShadow = true;
    this.keyGroup.add(base);

    // 底座暖金镶边圈
    const baseRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.41, 0.02, 8, 28),
      this.keyMat,
    );
    baseRim.rotation.x = Math.PI / 2;
    baseRim.position.y = 0.01;
    this.keyGroup.add(baseRim);

    // 复古蝴蝶形发条柄
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.34, 12), this.keyMat);
    stem.position.y = 0.17;
    stem.castShadow = true;
    const wingL = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.038, 10, 20), this.keyMat);
    wingL.position.set(-0.175, 0.33, 0);
    wingL.castShadow = true;
    const wingR = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.038, 10, 20), this.keyMat);
    wingR.position.set(0.175, 0.33, 0);
    wingR.castShadow = true;
    this.keyGroup.add(stem, wingL, wingR);

    // 略宽的透明点击碰撞盒方便手机端点击
    const hitBox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.56, 0.56, 12),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitBox.position.y = 0.22;
    hitBox.userData.skipXRay = true;
    this.keyGroup.add(hitBox);
    this.hitObject = hitBox;
  }

  onHover(hovered: boolean): void {
    this.hovered = hovered;
  }

  onClick(): void {
    this.onToggle();
  }

  onDragMove(dx: number): void {
    if (Math.abs(dx) > 4) {
      this.spinVisualAngle += dx * 0.05;
      this.onWind();
    }
  }

  update(kin: SpreadKinematics, dt: number, elapsed: number, spinning: boolean): void {
    const p = kin.openProgress;
    this.pagePivot.visible = p > 0.35;
    if (!this.pagePivot.visible) return;
    const surfaceY = syncPagePivot(this.pagePivot, 'right', kin, 3.16);
    this.keyGroup.position.y = surfaceY + 0.055;
    this.keyGroup.scale.setScalar(Math.max(0.05, p));

    if (spinning) {
      this.spinVisualAngle += dt * 1.6;
    }
    this.keyGroup.rotation.y = this.spinVisualAngle;
    this.keyMat.emissiveIntensity = this.hovered ? 0.65 : 0.16 + Math.sin(elapsed * 3.4) * 0.08;
  }

  dispose(): void {
    this.baseTex.dispose();
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
  }
}
