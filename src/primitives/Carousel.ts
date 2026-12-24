import * as THREE from 'three';
import { isMobileDevice, loadWatercolorTexture } from '../engine/ArtLoader';
import { createPaperMaterial, PALETTE } from '../engine/PaperMaterials';
import { SpreadKinematics } from '../spreads/types';
import { computeWedgeFold, createDoubleSidedCardMesh, PopUpPrimitive, XRayHelper } from './PopUpPrimitive';

interface CanopyPanel {
  azimuthPivot: THREE.Group;
  flarePivot: THREE.Group;
  targetAzimuth: number;
  flatAzimuth: number;
  bulb: THREE.Mesh;
  bulbMat: THREE.MeshStandardMaterial;
}

interface HorseMount {
  armPivot: THREE.Group;
  horseGroup: THREE.Group;
  targetAzimuth: number;
  flatAzimuth: number;
  phase: number;
}

/**
 * Spread 3 核心大型机关：360° 真折叠纸艺旋转木马（Carousel Pop-Up Mechanism）
 * - 8 瓣红米条纹折叠伞顶：随书页开合进度 p ∈ [0, 1] 像真实折纸伞一样从完全平贴书页撑起为饱满八角彩棚
 * - 中央金色立柱 + 平行折八角底座 + 6 匹双面水彩小木马（头号白马上坐着小红花！）
 * - 拨动发条后整座木马悠扬旋转、小木马正弦起伏、伞顶 16 盏暖光跑马灯依次流转
 */
export class CarouselMechanism implements PopUpPrimitive {
  readonly name = 'CarouselMechanism';
  readonly group = new THREE.Group();

  private readonly bisectorGroup = new THREE.Group();
  private readonly rotorGroup = new THREE.Group();
  private readonly canopyPanels: CanopyPanel[] = [];
  private readonly horses: HorseMount[] = [];
  private readonly platformMesh: THREE.Mesh;
  private readonly centerPole: THREE.Mesh;
  private readonly finialGroup = new THREE.Group();
  private readonly warmLight: THREE.PointLight | null;
  private readonly xray: XRayHelper;
  private readonly textures: THREE.Texture[] = [];

  private spinEnabled = true;
  private spinSpeed = 0.56; // rad/s（更舒缓梦幻的八音盒木马节奏）
  private spinAngle = -0.45; // 展开瞬间让骑白马的小红花正面朝向观众！

  private readonly canopyRadius = 1.82;
  private readonly canopyApexY = 3.62;
  private readonly canopyDrop = 0.8;
  private readonly horseRingRadius = 1.28;

  constructor() {
    this.group.name = 'CarouselMechanism';
    this.bisectorGroup.position.set(0, 0.04, -0.08);
    this.group.add(this.bisectorGroup);
    this.bisectorGroup.add(this.rotorGroup);

    // 1. 放大版八角形阶梯底座（气势饱满，合书时沿 X 压扁贴平）
    const baseGeo = new THREE.CylinderGeometry(1.72, 1.86, 0.25, 8);
    baseGeo.translate(0, 0.125, 0);
    const baseMat = createPaperMaterial({ color: PALETTE.paperWarm, roughness: 0.9 });
    this.platformMesh = new THREE.Mesh(baseGeo, baseMat);
    this.platformMesh.castShadow = true;
    this.platformMesh.receiveShadow = true;
    this.bisectorGroup.add(this.platformMesh);

    // 底座边缘复古金边
    const rimMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.76, 1.76, 0.06, 8, 1, true),
      createPaperMaterial({ color: PALETTE.candleGold, side: THREE.DoubleSide, roughness: 0.6 }),
    );
    rimMesh.position.y = 0.22;
    this.platformMesh.add(rimMesh);

    // 2. 中央暖金中轴立柱
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, this.canopyApexY - 0.12, 10);
    poleGeo.translate(0, (this.canopyApexY - 0.12) / 2 + 0.12, 0);
    const poleMat = createPaperMaterial({
      color: PALETTE.candleGold,
      roughness: 0.55,
      metalness: 0.22,
    });
    this.centerPole = new THREE.Mesh(poleGeo, poleMat);
    this.centerPole.castShadow = true;
    this.rotorGroup.add(this.centerPole);

    // 顶尖星旗小塔尖
    this.finialGroup.position.set(0, this.canopyApexY + 0.02, 0);
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.36, 6),
      createPaperMaterial({ color: PALETTE.candleGold, roughness: 0.45, metalness: 0.3 }),
    );
    spire.position.y = 0.16;
    const topStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshStandardMaterial({
        color: PALETTE.warmGlow,
        emissive: PALETTE.candleGold,
        emissiveIntensity: 0.9,
        roughness: 0.3,
      }),
    );
    topStar.position.y = 0.42;
    this.finialGroup.add(spire, topStar);
    this.rotorGroup.add(this.finialGroup);

    // 3. 8 瓣红米条纹折叠伞顶（每瓣为独立铰链折纸三角扇片 + 锯齿花边 + 跑马灯小灯泡）
    const panelCount = 8;
    const slantLen = Math.hypot(this.canopyRadius, this.canopyDrop);
    const panelBottomW = 2 * this.canopyRadius * Math.sin(Math.PI / panelCount) * 1.03;

    const panelShape = new THREE.Shape();
    panelShape.moveTo(0, 0);
    panelShape.lineTo(-panelBottomW / 2, -slantLen);
    // 底部复古波浪花边
    panelShape.quadraticCurveTo(-panelBottomW / 4, -slantLen - 0.14, 0, -slantLen - 0.02);
    panelShape.quadraticCurveTo(panelBottomW / 4, -slantLen - 0.14, panelBottomW / 2, -slantLen);
    panelShape.closePath();

    const panelGeo = new THREE.ShapeGeometry(panelShape);
    // 归一化 UV：伞顶顶点 (0,0) → v=1，底部蕾丝花边 (-slantLen) → v=0，左右对称 u ∈ [0,1]
    const posAttr = panelGeo.getAttribute('position') as THREE.BufferAttribute;
    const uvAttr = panelGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let vi = 0; vi < posAttr.count; vi++) {
      const px = posAttr.getX(vi);
      const py = posAttr.getY(vi);
      const u = THREE.MathUtils.clamp(px / panelBottomW + 0.5, 0, 1);
      const v = THREE.MathUtils.clamp(1 + py / (slantLen + 0.1), 0, 1);
      uvAttr.setXY(vi, u, v);
    }
    uvAttr.needsUpdate = true;

    // 真正手绘水彩红米条纹 + 金星花边伞顶布纹！
    const canopyTex = loadWatercolorTexture('/assets/props/carousel-panel.webp');
    this.textures.push(canopyTex);
    const canopyMat = createPaperMaterial({
      color: '#ffffff',
      map: canopyTex,
      side: THREE.DoubleSide,
      roughness: 0.9,
    });
    const trimLineMat = createPaperMaterial({
      color: PALETTE.candleGold,
      side: THREE.DoubleSide,
      roughness: 0.65,
    });

    const hingeCoords: number[] = [
      0, 0.1, 0, 0, this.canopyApexY + 0.35, 0, // 中轴铰链
    ];

    for (let i = 0; i < panelCount; i++) {
      // 使用有符号角度 (-π, +π]，折向最近 YZ 平面 (0 或 ±π)，单瓣最大位移仅 67.5°，绝不穿模！
      const rawAz = (i + 0.5) * ((Math.PI * 2) / panelCount);
      const targetAz = rawAz > Math.PI ? rawAz - Math.PI * 2 : rawAz;
      const flatAz =
        Math.abs(targetAz) <= Math.PI / 2 ? 0 : targetAz > 0 ? Math.PI : -Math.PI;

      const azimuthPivot = new THREE.Group();
      azimuthPivot.position.set(0, this.canopyApexY, 0);
      const flarePivot = new THREE.Group();
      azimuthPivot.add(flarePivot);

      const panelMesh = new THREE.Mesh(panelGeo, canopyMat);
      panelMesh.castShadow = true;
      panelMesh.receiveShadow = true;
      flarePivot.add(panelMesh);

      // 金色花边镶条
      const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(panelBottomW * 0.96, 0.045, 0.025), trimLineMat);
      goldTrim.position.set(0, -slantLen + 0.02, 0.015);
      flarePivot.add(goldTrim);

      // 跑马灯暖黄小灯泡
      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#fff4d2',
        emissive: PALETTE.candleGold,
        emissiveIntensity: 1.1,
        roughness: 0.3,
      });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), bulbMat);
      bulb.position.set(0, -slantLen - 0.03, 0.04);
      flarePivot.add(bulb);

      this.rotorGroup.add(azimuthPivot);
      this.canopyPanels.push({
        azimuthPivot,
        flarePivot,
        targetAzimuth: targetAz,
        flatAzimuth: flatAz,
        bulb,
        bulbMat,
      });

      const rx = Math.sin(targetAz) * this.canopyRadius;
      const rz = Math.cos(targetAz) * this.canopyRadius;
      hingeCoords.push(0, this.canopyApexY, 0, rx, this.canopyApexY - this.canopyDrop, rz);
    }

    // 4. 6 匹真正手绘水彩小木马（柔和粉彩微调区分 6 匹马，0 号星光白马上坐着小红花！）
    const horseTints = ['#ffffff', '#fff5e6', '#f2edf7', '#eef6f1', '#fdeee7', '#edf3fa'];
    const horseFrontTex = loadWatercolorTexture('/assets/props/carousel-horse.front.webp');
    const kittyRiderTex = loadWatercolorTexture('/assets/kitty/ride.front.webp');
    this.textures.push(horseFrontTex, kittyRiderTex);

    const rodMat = createPaperMaterial({ color: PALETTE.candleGold, roughness: 0.5, metalness: 0.25 });

    for (let i = 0; i < 6; i++) {
      const rawAz = (i * Math.PI * 2) / 6 + Math.PI / 6;
      const targetAz = rawAz > Math.PI ? rawAz - Math.PI * 2 : rawAz;
      const flatAz =
        Math.abs(targetAz) <= Math.PI / 2 ? 0 : targetAz > 0 ? Math.PI : -Math.PI;

      const armPivot = new THREE.Group();
      armPivot.position.set(0, 0.22, 0);

      const horseGroup = new THREE.Group();
      // 细金立杆（贯穿到底座与伞顶）
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 2.62, 6), rodMat);
      rod.position.set(0, 1.32, this.horseRingRadius);
      horseGroup.add(rod);

      // 放大版双面手绘水彩小木马立片（554x437 原比例 1.27，朝向径向外侧 +Z）
      const horseCard = createDoubleSidedCardMesh(1.34, 1.06, horseFrontTex, horseFrontTex, false);
      horseCard.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
          obj.material.color.set(horseTints[i]);
        }
      });
      horseCard.position.set(0, 1.18, this.horseRingRadius);
      horseGroup.add(horseCard);

      // 0 号星光白马背上稳稳坐着更大更清晰的开心举爪欢呼小红花（566x630 原比例 0.898）
      if (i === 0) {
        const rider = createDoubleSidedCardMesh(0.94, 1.05, kittyRiderTex, kittyRiderTex, true, 0.44);
        rider.position.set(-0.1, 1.24, this.horseRingRadius + 0.045);
        horseGroup.add(rider);
      }

      armPivot.add(horseGroup);
      this.rotorGroup.add(armPivot);
      this.horses.push({
        armPivot,
        horseGroup,
        targetAzimuth: targetAz,
        flatAzimuth: flatAz,
        phase: (i * Math.PI * 2) / 6,
      });
    }

    // 5. 伞顶内部暖金氛围灯光（手机端省略以保持全流程恒定光源数，彻底消除翻页着色器重编译！）
    if (!isMobileDevice()) {
      this.warmLight = new THREE.PointLight(PALETTE.candleGold, 1.4, 6.5, 1.6);
      this.warmLight.position.set(0, 1.95, 0);
      this.bisectorGroup.add(this.warmLight);
    } else {
      this.warmLight = null;
    }

    this.xray = new XRayHelper(this.bisectorGroup, hingeCoords, PALETTE.berryRed);
  }

  toggleSpin(): boolean {
    this.spinEnabled = !this.spinEnabled;
    return this.spinEnabled;
  }

  boostSpin(): void {
    this.spinEnabled = true;
    this.spinSpeed = 1.65;
  }

  isSpinning(): boolean {
    return this.spinEnabled;
  }

  updateFold(kin: SpreadKinematics, dt: number, elapsed: number): void {
    const wf = computeWedgeFold(kin.openProgress);
    this.bisectorGroup.visible = wf.visible;
    if (!wf.visible) {
      if (this.warmLight) this.warmLight.intensity = 0;
      return;
    }

    this.bisectorGroup.position.set(kin.bisectorX, kin.bisectorY + 0.02, -0.08);
    this.bisectorGroup.rotation.z = kin.bisector - Math.PI / 2;

    const fanEase = Math.pow(wf.foldT, 1.55);
    const heightScale = THREE.MathUtils.smoothstep(wf.p, 0.22, 0.62);
    const maxFlare = Math.atan2(this.canopyRadius, this.canopyDrop);

    // 仅在书页基本完全展开时启动发条旋转；开始合书时优雅回正到折痕平面
    if (wf.p > 0.92) {
      if (this.spinEnabled) {
        this.spinSpeed += (0.62 - this.spinSpeed) * Math.min(1, dt * 1.4);
        this.spinAngle = (this.spinAngle + this.spinSpeed * dt) % (Math.PI * 2);
      }
      this.rotorGroup.rotation.y = this.spinAngle;
    } else {
      // 合书过程中旋转角平滑归零，使 8 瓣伞顶与 6 匹木马完美对齐 YZ 折痕面！
      const ShortestDiff = Math.atan2(Math.sin(-this.spinAngle), Math.cos(-this.spinAngle));
      this.spinAngle += ShortestDiff * Math.min(1, dt * 10);
      this.rotorGroup.rotation.y = this.spinAngle * fanEase;
    }

    // 整体平滑收进书脊夹层，合书零探出、零延迟消失
    this.rotorGroup.scale.set(1, Math.max(0.01, heightScale), Math.max(0.01, heightScale));

    // 底座与中柱随 p 优雅撑起（合书时沿 X 压平）
    this.platformMesh.scale.set(Math.max(0.02, fanEase), Math.max(0.02, heightScale), Math.max(0.02, heightScale));
    this.centerPole.scale.set(Math.max(0.06, fanEase), Math.max(0.06, wf.p), Math.max(0.06, wf.p));
    this.finialGroup.scale.setScalar(Math.max(0.01, fanEase * heightScale));
    this.finialGroup.rotation.y = elapsed * 0.9;

    // 8 瓣伞顶实时伞式展开 + 跑马灯暖光波浪闪烁
    for (let i = 0; i < this.canopyPanels.length; i++) {
      const panel = this.canopyPanels[i];
      panel.azimuthPivot.rotation.y = THREE.MathUtils.lerp(
        panel.flatAzimuth,
        panel.targetAzimuth,
        fanEase,
      );
      // 伞瓣向外张开到八角圆锥顶
      panel.flarePivot.rotation.x = -maxFlare * fanEase;

      const wave = Math.sin(elapsed * 4.5 - i * 0.85) * 0.5 + 0.5;
      panel.bulbMat.emissiveIntensity = (0.45 + wave * 1.35) * wf.p;
    }

    // 6 匹小木马随伞顶展开，并做温柔波浪起伏
    const gallopAmp = wf.p > 0.9 && this.spinEnabled ? 0.16 : 0;
    for (let i = 0; i < this.horses.length; i++) {
      const h = this.horses[i];
      h.armPivot.rotation.y = THREE.MathUtils.lerp(h.flatAzimuth, h.targetAzimuth, fanEase);
      h.horseGroup.scale.set(Math.max(0.02, fanEase), Math.max(0.04, wf.p), Math.max(0.02, fanEase));
      h.horseGroup.position.y = Math.sin(elapsed * 2.6 + h.phase) * gallopAmp;
    }

    if (this.warmLight) {
      this.warmLight.intensity = 1.45 * wf.p * heightScale * (0.9 + Math.sin(elapsed * 3.2) * 0.1);
    }
  }

  setXRayMode(enabled: boolean): void {
    this.xray.apply(this.bisectorGroup, enabled);
  }

  dispose(): void {
    this.xray.dispose();
    this.textures.forEach((t) => t.dispose());
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
