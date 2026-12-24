import * as THREE from 'three';
import { isMobileDevice, loadWatercolorTexture } from '../engine/ArtLoader';
import { createPaperMaterial, PALETTE } from '../engine/PaperMaterials';
import { SpreadKinematics } from '../spreads/types';
import { computeWedgeFold, PopUpPrimitive, XRayHelper } from './PopUpPrimitive';

interface TreeFin {
  pivot: THREE.Group;
  targetAzimuth: number;
  flatAzimuth: number;
  bulbs: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; orderIndex: number }[];
  ornamentMesh: THREE.Mesh;
  ornamentMat: THREE.MeshStandardMaterial;
  ornamentIndex: number;
}

/**
 * 压轴终章旗舰机关：8 叶星形交叉折叠立体圣诞树（StarTree Pop-Up Mechanism）
 * - 真实 Robert Sabuda 级纸艺数学结构：
 *     p = 0 (合书) 时，中心树干与全部 8 片双面手绘水彩松枝严丝合缝叠平于 YZ 书脊平面内，绝不穿出书封
 *     p = 0 → 1 (翻开最后一页) 时，整棵圣诞树沿角平分面 β 拔地而起，同时 8 片松枝绕树干 360° 如折纸星花般优雅绽放！
 * - 树顶 3D 交叉金星随书页同步展开，点击触发自顶向下的螺旋点亮演出 + 挂饰五声音阶风铃互动
 */
export class StarTreeMechanism implements PopUpPrimitive {
  readonly name = 'StarTreeMechanism';
  readonly group = new THREE.Group();
  readonly starTopperHit: THREE.Group = new THREE.Group();
  readonly ornamentHitMeshes: { mesh: THREE.Mesh; index: number }[] = [];

  private readonly bisectorGroup = new THREE.Group();
  private readonly treeRoot = new THREE.Group();
  private readonly fins: TreeFin[] = [];
  private readonly starPlateA: THREE.Mesh;
  private readonly starPlateB: THREE.Mesh;
  private readonly starMat: THREE.MeshStandardMaterial;
  private readonly starGlowLight: THREE.PointLight | null;
  private readonly treeWarmLight: THREE.PointLight | null;
  private readonly isMobile = isMobileDevice();
  private readonly xray: XRayHelper;
  private readonly finTexture: THREE.Texture;
  private readonly starTexture: THREE.Texture;

  private readonly treeHeight = 3.58;
  private readonly finMaxRadius = 1.56;

  // 点亮仪式状态：0 = 温柔微光待点亮，0 → 1 = 螺旋瀑布流光点亮全树！
  private litTarget = 0;
  private litProgress = 0;
  private starSpinAngle = 0;
  private ornamentPulses: number[] = new Array(8).fill(0);

  constructor() {
    this.group.name = 'StarTreeMechanism';
    this.bisectorGroup.position.set(0, 0.04, -0.05);
    this.group.add(this.bisectorGroup);
    this.bisectorGroup.add(this.treeRoot);

    // 1. 中心树干轴 + 雪丘树座
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.14, this.treeHeight * 0.94, 8),
      createPaperMaterial({ color: '#6e503d', roughness: 0.94 }),
    );
    trunk.position.y = this.treeHeight * 0.47 + 0.08;
    trunk.castShadow = true;
    this.treeRoot.add(trunk);

    // 2. 加载真正手绘水彩半棵圣诞松枝（带模切暖白边 + 积雪松针 + 金丝带 + 松果 + 红浆果）
    this.finTexture = loadWatercolorTexture('/assets/props/tree-fin.front.webp');

    const finGeo = new THREE.PlaneGeometry(this.finMaxRadius, this.treeHeight);
    // 左边缘对齐树干 x=0，底部留出 0.24 的净空，确保任意半开角绝不碰书页
    finGeo.translate(this.finMaxRadius / 2, this.treeHeight / 2 + 0.24, 0);

    // 压轴圣诞树为 360° 真立体主角：8 片松枝双面均使用饱满手绘水彩松针纹理，任何角度皆苍翠立体！
    const finMat = createPaperMaterial({
      color: '#ffffff',
      map: this.finTexture,
      transparent: true,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.89,
    });

    const finCount = 8;
    const ornamentPalette = [
      PALETTE.berryRed,
      PALETTE.candleGold,
      '#d98b78',
      PALETTE.auroraMint,
      PALETTE.berryRed,
      PALETTE.candleGold,
      '#8fb4d9',
      PALETTE.berryRed,
    ];

    const hingeCoords: number[] = [
      0, 0.05, 0, 0, this.treeHeight + 0.45, 0, // 中心树干铰链主轴
    ];

    // 严格对称有符号角度表（范围 [-π, +π]），每片折角位移不超过 67.5°，绝不跨越 ±X 书页平面！
    // Three.js rotation.y 映射 (+1,0,0) → (cos θ, 0, -sin θ)，故 YZ 合书平面对齐 θ = +π/2 (-Z) 与 -π/2 (+Z)
    const finAngles = [
      Math.PI / 8,       // +22.5° → 折向 +π/2 (-Z)
      (3 * Math.PI) / 8, // +67.5° → 折向 +π/2 (-Z)
      (5 * Math.PI) / 8, // +112.5° → 折向 +π/2 (-Z)
      (7 * Math.PI) / 8, // +157.5° → 折向 +π/2 (-Z)
      -(7 * Math.PI) / 8, // -157.5° → 折向 -π/2 (+Z)
      -(5 * Math.PI) / 8, // -112.5° → 折向 -π/2 (+Z)
      -(3 * Math.PI) / 8, // -67.5° → 折向 -π/2 (+Z)
      -Math.PI / 8,      // -22.5° → 折向 -π/2 (+Z)
    ];

    const sharedBulbGeo = new THREE.SphereGeometry(0.052, 6, 6);
    const sharedOrnGeo = new THREE.SphereGeometry(0.125, 12, 10);

    for (let i = 0; i < finCount; i++) {
      const targetAz = finAngles[i];
      const flatAz = targetAz >= 0 ? Math.PI / 2 : -Math.PI / 2;
      // 微量堆叠角错开，消除合书平叠时的 Z-fighting
      const stackBias = ((i % 4) - 1.5) * 0.009;

      const pivot = new THREE.Group();
      const finMesh = new THREE.Mesh(finGeo, finMat);
      finMesh.castShadow = true;
      finMesh.receiveShadow = true;
      pivot.add(finMesh);

      // 每片松枝边缘挂 5 颗螺旋灯珠（共 40 颗！共享单一球体与轻量化自发光基础材质，手机端零 PBR 负担）
      const bulbs: TreeFin['bulbs'] = [];
      for (let tier = 0; tier < 5; tier++) {
        const t = (tier + 0.15 + (i / finCount) * 0.18) / 5.15;
        const y = 0.42 + t * (this.treeHeight - 0.58);
        const r = this.finMaxRadius * (1 - t * 0.82) * 0.84;
        const bulbMat = new THREE.MeshBasicMaterial({ color: '#c8a968' });
        const bulb = new THREE.Mesh(sharedBulbGeo, bulbMat);
        bulb.position.set(r, y, tier % 2 === 0 ? 0.045 : -0.045);
        pivot.add(bulb);
        // 螺旋点亮顺序：从树顶 (tier=4) 顺着螺旋流淌到树底 (tier=0)
        const orderIndex = (4 - tier) * finCount + i;
        bulbs.push({ mesh: bulb, mat: bulbMat, orderIndex });
      }

      // 每片松枝配 1 枚可点击的复古水彩玻璃球挂饰
      const ornT = 0.22 + ((i * 3) % 5) * 0.14;
      const ornY = 0.56 + ornT * (this.treeHeight - 0.9);
      const ornR = this.finMaxRadius * (1 - ornT * 0.78) * 0.72;
      const ornMat = new THREE.MeshStandardMaterial({
        color: ornamentPalette[i],
        emissive: ornamentPalette[i],
        emissiveIntensity: 0.22,
        roughness: 0.42,
        metalness: 0.22,
      });
      const ornMesh = new THREE.Mesh(sharedOrnGeo, ornMat);
      ornMesh.position.set(ornR, ornY, 0.02);
      ornMesh.castShadow = !this.isMobile;
      ornMesh.name = `TreeOrnament_${i}`;
      pivot.add(ornMesh);
      this.ornamentHitMeshes.push({ mesh: ornMesh, index: i });

      this.treeRoot.add(pivot);
      this.fins.push({
        pivot,
        targetAzimuth: targetAz,
        flatAzimuth: flatAz + stackBias,
        bulbs,
        ornamentMesh: ornMesh,
        ornamentMat: ornMat,
        ornamentIndex: i,
      });

      // X-Ray 金色骨架折痕
      hingeCoords.push(
        0, 0.4, 0,
        Math.cos(targetAz) * this.finMaxRadius, 0.4, -Math.sin(targetAz) * this.finMaxRadius,
      );
    }

    // 3. 树顶 3D 折叠双片交叉手绘水彩暖金大星星（放大至 1.02 更耀眼！）
    this.starTopperHit.position.set(0, this.treeHeight + 0.44, 0);
    this.starTexture = loadWatercolorTexture('/assets/props/star-topper.front.webp');
    const starGeo = new THREE.PlaneGeometry(1.02, 1.02);

    this.starMat = createPaperMaterial({
      color: '#ffffff',
      map: this.starTexture,
      transparent: true,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      emissive: PALETTE.candleGold,
      emissiveIntensity: 0.35,
      roughness: 0.78,
    });
    this.starPlateA = new THREE.Mesh(starGeo, this.starMat);
    this.starPlateB = new THREE.Mesh(starGeo, this.starMat);
    // 微小 X 错层避免合拢成 YZ 平面时两片星星完全重合产生 Z-fighting 闪烁
    this.starPlateA.position.x = 0.005;
    this.starPlateB.position.x = -0.005;
    this.starPlateA.castShadow = true;
    this.starPlateB.castShadow = true;
    this.starTopperHit.add(this.starPlateA, this.starPlateB);
    this.treeRoot.add(this.starTopperHit);

    // 4. 树顶与树心暖光点光源（手机端统一由常驻 bookGlowLight 与自发光彩灯照亮，保证全流程光源数恒定、翻页零重编译！）
    if (!this.isMobile) {
      this.starGlowLight = new THREE.PointLight(PALETTE.warmGlow, 0.9, 8.5, 1.5);
      this.starGlowLight.position.set(0, this.treeHeight + 0.35, 0);
      this.treeRoot.add(this.starGlowLight);

      this.treeWarmLight = new THREE.PointLight('#ffca6b', 0.6, 7.5, 1.6);
      this.treeWarmLight.position.set(0, 1.85, 0.55);
      this.treeRoot.add(this.treeWarmLight);
    } else {
      this.starGlowLight = null;
      this.treeWarmLight = null;
    }

    this.xray = new XRayHelper(this.treeRoot, hingeCoords, PALETTE.pineLight);
  }

  /** 点亮/切换圣诞树终章灯光秀 */
  toggleTreeLights(): boolean {
    this.litTarget = this.litTarget > 0.5 ? 0 : 1;
    return this.litTarget > 0.5;
  }

  lightUpTree(): void {
    this.litTarget = 1;
  }

  isLit(): boolean {
    return this.litTarget > 0.5;
  }

  pulseOrnament(index: number): void {
    if (index >= 0 && index < this.ornamentPulses.length) {
      this.ornamentPulses[index] = 1.0;
    }
  }

  updateFold(kin: SpreadKinematics, dt: number, elapsed: number): void {
    const wf = computeWedgeFold(kin.openProgress);
    this.treeRoot.visible = wf.visible;
    if (!wf.visible) {
      if (this.starGlowLight) this.starGlowLight.intensity = 0;
      if (this.treeWarmLight) this.treeWarmLight.intensity = 0;
      this.starSpinAngle = 0;
      return;
    }

    // 核心物理：整个圣诞树精确锚定于左右内页中缝交界点并沿角平分面 β 立起
    this.bisectorGroup.position.set(kin.bisectorX, kin.bisectorY + 0.02, -0.05);
    this.bisectorGroup.rotation.z = kin.bisector - Math.PI / 2;

    // 严格遵守二面角楔形包络与页宽限制 (4.20)：合书过程中优雅收拢并平滑缩入书脊夹缝，绝不探出书缘或残留！
    const fanEase = Math.pow(wf.foldT, 1.85);
    const heightScale = THREE.MathUtils.smoothstep(wf.p, 0.22, 0.72);
    this.treeRoot.position.y = Math.sin(wf.p * Math.PI) * 0.05;
    this.treeRoot.scale.set(1, Math.max(0.01, heightScale), Math.max(0.01, heightScale));

    // 螺旋点亮进度平滑推进
    const litSpeed = this.litTarget > this.litProgress ? 0.65 : 1.4;
    this.litProgress += (this.litTarget - this.litProgress) * Math.min(1, dt * litSpeed * 3.5);

    // 8 片松枝从 YZ 平面堆叠态绽放成完整 360° 星形圣诞树
    for (let i = 0; i < this.fins.length; i++) {
      const fin = this.fins[i];
      fin.pivot.rotation.y = THREE.MathUtils.lerp(fin.flatAzimuth, fin.targetAzimuth, fanEase);

      // 更新该叶片上的 5 颗螺旋灯珠（随点亮进度由树顶顺螺旋流淌而下）
      for (const b of fin.bulbs) {
        const threshold = b.orderIndex / 40;
        const litFactor = THREE.MathUtils.smoothstep(this.litProgress * 1.18, threshold, threshold + 0.14);
        const twinkle = 0.8 + 0.2 * Math.sin(elapsed * 4.2 + b.orderIndex * 0.7);
        const lum = Math.min(1, (0.58 + litFactor * 0.42) * twinkle * Math.max(0.35, wf.p));
        b.mat.color.setRGB(lum, lum * (0.86 + litFactor * 0.1), lum * (0.52 + litFactor * 0.24));
        b.mesh.scale.setScalar(0.82 + litFactor * 0.36);
      }

      // 挂饰微交互脉冲反馈
      this.ornamentPulses[i] = Math.max(0, this.ornamentPulses[i] - dt * 1.6);
      const pulse = this.ornamentPulses[i];
      fin.ornamentMat.emissiveIntensity = (0.22 + this.litProgress * 0.65 + pulse * 1.8) * wf.p;
      fin.ornamentMesh.scale.setScalar(1 + Math.sin(pulse * Math.PI) * 0.42);
    }

    // 树顶 3D 双片交叉大星星同步展开 + 增量积分式轻盈旋转（彻底告别 elapsed * fanEase 引起的狂转震动！）
    this.starPlateA.rotation.y = THREE.MathUtils.lerp(Math.PI / 2 - 0.02, 0, fanEase);
    this.starPlateB.rotation.y = Math.PI / 2;
    const starBreath = 0.85 + Math.sin(elapsed * 3.1) * 0.15;
    if (wf.p > 0.85) {
      const spinSpeed = 0.35 + this.litProgress * 0.55;
      this.starSpinAngle = (this.starSpinAngle + dt * spinSpeed) % (Math.PI * 2);
      this.starTopperHit.rotation.y = this.starSpinAngle;
    } else {
      const shortest = Math.atan2(Math.sin(-this.starSpinAngle), Math.cos(-this.starSpinAngle));
      this.starSpinAngle += shortest * Math.min(1, dt * 8);
      this.starTopperHit.rotation.y = this.starSpinAngle * fanEase;
    }
    this.starTopperHit.scale.setScalar(Math.max(0.02, heightScale) * (1 + this.litProgress * 0.14));
    this.starMat.emissiveIntensity = (0.28 + this.litProgress * 0.95) * starBreath * wf.p;

    if (this.starGlowLight) {
      this.starGlowLight.intensity = (0.75 + this.litProgress * 2.3) * starBreath * wf.p * heightScale;
    }
    if (this.treeWarmLight) {
      this.treeWarmLight.intensity = (0.45 + this.litProgress * 1.6) * wf.p * heightScale;
    }
  }

  setXRayMode(enabled: boolean): void {
    this.xray.apply(this.treeRoot, enabled);
  }

  dispose(): void {
    this.xray.dispose();
    this.finTexture.dispose();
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
