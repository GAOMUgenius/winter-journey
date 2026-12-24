import * as THREE from 'three';
import { loadDieCutPair } from '../engine/ArtLoader';
import { createPaperMaterial, getSoftCircleMap } from '../engine/PaperMaterials';
import { SpreadKinematics } from '../spreads/types';
import {
  computeWedgeFold,
  PopUpPrimitive,
  syncPagePivot,
  XRayHelper,
} from './PopUpPrimitive';

interface GondolaCar {
  pivot: THREE.Group;
  hitMesh: THREE.Mesh;
  glowSprite: THREE.Sprite;
  phaseOffset: number;
  direction: 1 | -1;
  strandIndex: 0 | 1;
  nudgeBoost: number;
}

/**
 * 滑雪页专属 3D 高山缆车索道机关（SkiCableCarMechanism）：
 * - 左右两座复古木铁混合高山索道塔架分别精准绑定在左页高坡与右页山谷，合书时优雅向页心平折收纳
 * - 双股微弧钢索横跨雪山上空，顶部金铜滑轮随缆车运行缓缓转动
 * - 两节 100% 手绘水彩复古小红缆车车厢（/assets/props/ski-gondola）一上一下沿斜索道悠悠滑行、微风摇摆、
 *   窗内透出温暖烛光，点击任意车厢还会欢快轻晃并响起清脆高山铃声！
 */
export class SkiCableCarMechanism implements PopUpPrimitive {
  readonly name = 'SkiCableCarMechanism';
  readonly group = new THREE.Group();
  readonly hitMeshes: THREE.Mesh[] = [];

  private readonly leftPagePivot = new THREE.Group();
  private readonly leftTowerFold = new THREE.Group();
  private readonly leftPulleyWheels: THREE.Mesh[] = [];

  private readonly rightPagePivot = new THREE.Group();
  private readonly rightTowerFold = new THREE.Group();
  private readonly rightPulleyWheels: THREE.Mesh[] = [];

  private readonly cableGroup = new THREE.Group();
  private readonly cableLines: THREE.Line[] = [];
  private readonly gondolas: GondolaCar[] = [];

  private readonly gondolaPair: { front: THREE.Texture; back: THREE.Texture };
  private readonly xray: XRayHelper;

  private readonly leftTowerPos = { x: -3.05, z: -1.26, h: 3.48 };
  private readonly rightTowerPos = { x: 3.18, z: -0.78, h: 2.78 };
  private readonly cableSpanHalfZ = 0.14;
  private readonly cableSegments = 22;

  private readonly leftAnchorLocalA = new THREE.Vector3();
  private readonly leftAnchorLocalB = new THREE.Vector3();
  private readonly rightAnchorLocalA = new THREE.Vector3();
  private readonly rightAnchorLocalB = new THREE.Vector3();
  private readonly tmpLeftA = new THREE.Vector3();
  private readonly tmpLeftB = new THREE.Vector3();
  private readonly tmpRightA = new THREE.Vector3();
  private readonly tmpRightB = new THREE.Vector3();

  private travelPhase = 0.22;

  constructor() {
    this.group.name = 'SkiCableCarMechanism';
    this.group.add(this.leftPagePivot, this.rightPagePivot, this.cableGroup);

    const woodMat = createPaperMaterial({ color: '#8e6a4a', roughness: 0.88 });
    const bronzeMat = createPaperMaterial({ color: '#5c4b40', roughness: 0.72, metalness: 0.25 });
    const pulleyMat = createPaperMaterial({ color: '#d8a94e', roughness: 0.45, metalness: 0.35 });

    const buildTower = (
      pagePivot: THREE.Group,
      foldPivot: THREE.Group,
      cfg: { x: number; z: number; h: number },
      pulleyOut: THREE.Mesh[],
    ) => {
      foldPivot.position.set(cfg.x, 0.018, cfg.z);
      pagePivot.add(foldPivot);

      // 木质雪地塔座小方台
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.36), woodMat);
      base.position.y = 0.04;
      base.castShadow = true;
      base.receiveShadow = true;
      foldPivot.add(base);

      // 纤细复古 A 字形高山缆车塔架双立柱
      const legGeo = new THREE.CylinderGeometry(0.028, 0.044, cfg.h, 8);
      const legL = new THREE.Mesh(legGeo, bronzeMat);
      legL.position.set(-0.08, cfg.h / 2, 0);
      legL.rotation.z = -0.045;
      legL.castShadow = true;
      const legR = new THREE.Mesh(legGeo, bronzeMat);
      legR.position.set(0.08, cfg.h / 2, 0);
      legR.rotation.z = 0.045;
      legR.castShadow = true;
      foldPivot.add(legL, legR);

      // 3 道交叉横撑（增加精巧复古铁塔细节）
      for (const frac of [0.3, 0.56, 0.8]) {
        const w = THREE.MathUtils.lerp(0.22, 0.1, frac);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.026, 0.026), woodMat);
        bar.position.set(0, cfg.h * frac, 0);
        foldPivot.add(bar);
      }

      // 顶部横向 T 型滑轮托架梁（沿 Z 方向支撑前后双股钢索）
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, this.cableSpanHalfZ * 2 + 0.16), bronzeMat);
      crossBeam.position.set(0, cfg.h, 0);
      crossBeam.castShadow = true;
      foldPivot.add(crossBeam);

      // 前后两对会转动的暖金滑轮
      const wheelGeo = new THREE.TorusGeometry(0.085, 0.022, 8, 16);
      for (const sz of [-this.cableSpanHalfZ, this.cableSpanHalfZ]) {
        const wheel = new THREE.Mesh(wheelGeo, pulleyMat);
        wheel.position.set(0, cfg.h + 0.02, sz);
        foldPivot.add(wheel);
        pulleyOut.push(wheel);
      }
    };

    buildTower(this.leftPagePivot, this.leftTowerFold, this.leftTowerPos, this.leftPulleyWheels);
    buildTower(this.rightPagePivot, this.rightTowerFold, this.rightTowerPos, this.rightPulleyWheels);

    this.leftAnchorLocalA.set(0, this.leftTowerPos.h + 0.06, this.cableSpanHalfZ);
    this.leftAnchorLocalB.set(0, this.leftTowerPos.h + 0.06, -this.cableSpanHalfZ);
    this.rightAnchorLocalA.set(0, this.rightTowerPos.h + 0.06, this.cableSpanHalfZ);
    this.rightAnchorLocalB.set(0, this.rightTowerPos.h + 0.06, -this.cableSpanHalfZ);

    // 2. 前后两股亮暖古铜钢索（在深蓝窗外松林前也清晰可见！）
    const cableMat = new THREE.LineBasicMaterial({
      color: '#dfc69a',
      transparent: true,
      opacity: 0.92,
    });
    for (let s = 0; s < 2; s++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((this.cableSegments + 1) * 3), 3));
      const line = new THREE.Line(geo, cableMat);
      this.cableGroup.add(line);
      this.cableLines.push(line);
    }

    // 3. 两节 100% 手绘水彩复古小红缆车车厢（原图 317x452，比例 0.701，吊点精准对齐顶部滑轮！）
    this.gondolaPair = loadDieCutPair('/assets/props/ski-gondola');
    const aspect = 317 / 452;
    const circleMap = getSoftCircleMap();

    const carConfigs: { h: number; phase: number; dir: 1 | -1; strand: 0 | 1 }[] = [
      { h: 1.24, phase: 0.12, dir: 1, strand: 0 },  // 前索道大号主角缆车（从左雪山顶滑向右山谷）
      { h: 1.08, phase: 0.12, dir: -1, strand: 1 }, // 后索道反向对开缆车（从右山谷稳稳爬向雪山顶，一左一右错落呼应！）
    ];

    for (let i = 0; i < carConfigs.length; i++) {
      const cfg = carConfigs[i];
      const pivot = new THREE.Group();
      pivot.name = `SkiGondola_${i}`;

      const cardW = cfg.h * aspect;
      const cardH = cfg.h;

      // 水平镜像 UV，让顶部滑轮斜角严格顺着左高右低的雪山索道精准咬合钢索（同时保持正面法线朝向正确！）
      const frontGeo = new THREE.PlaneGeometry(cardW, cardH);
      const fUv = frontGeo.getAttribute('uv') as THREE.BufferAttribute;
      for (let vi = 0; vi < fUv.count; vi++) fUv.setX(vi, 1 - fUv.getX(vi));
      fUv.needsUpdate = true;

      const backGeo = new THREE.PlaneGeometry(cardW, cardH);
      const bUv = backGeo.getAttribute('uv') as THREE.BufferAttribute;
      for (let vi = 0; vi < bUv.count; vi++) bUv.setX(vi, 1 - bUv.getX(vi));
      bUv.needsUpdate = true;

      const frontMat = createPaperMaterial({
        color: '#ffffff',
        map: this.gondolaPair.front,
        transparent: true,
        alphaTest: 0.25,
        side: THREE.FrontSide,
        roughness: 0.9,
      });
      const backMat = createPaperMaterial({
        color: '#ffffff',
        map: this.gondolaPair.back,
        transparent: true,
        alphaTest: 0.25,
        side: THREE.FrontSide,
        roughness: 0.93,
      });

      const card = new THREE.Group();
      const fMesh = new THREE.Mesh(frontGeo, frontMat);
      fMesh.position.z = 0.008;
      fMesh.castShadow = true;
      fMesh.receiveShadow = true;
      const bMesh = new THREE.Mesh(backGeo, backMat);
      bMesh.rotation.y = Math.PI;
      bMesh.position.z = -0.008;
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      card.add(fMesh, bMesh);

      // 顶部滑轮精准对齐钢索中心 y = 0
      card.position.set(cardW * 0.05, -cardH * 0.45, 0);
      pivot.add(card);

      // 车厢暖黄窗灯柔光晕
      const glowMat = new THREE.SpriteMaterial({
        map: circleMap,
        color: '#ffd478',
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.position.set(0, -cfg.h * 0.62, 0.04);
      glowSprite.scale.set(cfg.h * 0.62, cfg.h * 0.45, 1);
      glowSprite.userData.skipXRay = true;
      pivot.add(glowSprite);

      // 透明点击碰撞平面
      const hitGeo = new THREE.PlaneGeometry(cfg.h * aspect * 1.05, cfg.h);
      const hitMesh = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
      hitMesh.position.set(0, -cfg.h * 0.48, 0.05);
      hitMesh.name = `SkiGondolaHit_${i}`;
      pivot.add(hitMesh);

      this.cableGroup.add(pivot);
      this.hitMeshes.push(hitMesh);
      this.gondolas.push({
        pivot,
        hitMesh,
        glowSprite,
        phaseOffset: cfg.phase,
        direction: cfg.dir,
        strandIndex: cfg.strand,
        nudgeBoost: 0,
      });
    }

    this.xray = new XRayHelper(this.leftTowerFold, [
      0, 0, 0, 0, this.leftTowerPos.h, 0,
    ]);
  }

  /** 点击缆车触发欢快钟摆轻晃 */
  nudgeCar(index: number): void {
    const car = this.gondolas[index];
    if (car) car.nudgeBoost = 1.0;
  }

  nudgeAll(): void {
    this.gondolas.forEach((c) => {
      c.nudgeBoost = 0.85;
    });
  }

  private sampleCatenary(
    a: THREE.Vector3,
    b: THREE.Vector3,
    u: number,
    sag: number,
    out: THREE.Vector3,
  ): THREE.Vector3 {
    out.lerpVectors(a, b, u);
    out.y -= Math.sin(u * Math.PI) * sag;
    return out;
  }

  updateFold(kin: SpreadKinematics, dt: number, elapsed: number): void {
    const wf = computeWedgeFold(kin.openProgress);
    this.leftTowerFold.visible = wf.visible;
    this.rightTowerFold.visible = wf.visible;
    this.cableGroup.visible = wf.visible && wf.p > 0.36;
    if (!wf.visible) return;

    // 1. 精确同步左右两座高山索道塔架（各自紧贴左页与右页内表面，合书时优雅折平！）
    const leftSurfaceY = syncPagePivot(this.leftPagePivot, 'left', kin, this.leftTowerPos.x);
    this.leftTowerFold.position.y = leftSurfaceY + 0.016;
    this.leftTowerFold.rotation.x = (1 - wf.eased) * (Math.PI * 0.5); // z < 0 → 向 +Z 书心折平
    this.leftTowerFold.scale.set(1, Math.max(0.01, wf.tuckScale), 1);

    const rightSurfaceY = syncPagePivot(this.rightPagePivot, 'right', kin, this.rightTowerPos.x);
    this.rightTowerFold.position.y = rightSurfaceY + 0.016;
    this.rightTowerFold.rotation.x = (1 - wf.eased) * (Math.PI * 0.5);
    this.rightTowerFold.scale.set(1, Math.max(0.01, wf.tuckScale), 1);

    // 2. 展开后驱动滑轮缓转、双股悬链钢索更新与两节复古水彩缆车悠悠往返！
    const rideFactor = THREE.MathUtils.smoothstep(wf.p, 0.72, 1.0);
    if (rideFactor > 0.01) {
      this.travelPhase = (this.travelPhase + dt * 0.058 * rideFactor) % 1;
    }
    const wheelSpin = elapsed * 1.45 * rideFactor;
    for (const w of this.leftPulleyWheels) w.rotation.z = -wheelSpin;
    for (const w of this.rightPulleyWheels) w.rotation.z = -wheelSpin;

    if (!this.cableGroup.visible) return;

    // 实时换算左右塔顶滑轮在 group 局部坐标系下的精确挂点
    this.leftPagePivot.updateMatrix();
    this.leftTowerFold.updateMatrix();
    this.rightPagePivot.updateMatrix();
    this.rightTowerFold.updateMatrix();

    const leftMat = new THREE.Matrix4().multiplyMatrices(this.leftPagePivot.matrix, this.leftTowerFold.matrix);
    const rightMat = new THREE.Matrix4().multiplyMatrices(this.rightPagePivot.matrix, this.rightTowerFold.matrix);

    this.tmpLeftA.copy(this.leftAnchorLocalA).applyMatrix4(leftMat);
    this.tmpLeftB.copy(this.leftAnchorLocalB).applyMatrix4(leftMat);
    this.tmpRightA.copy(this.rightAnchorLocalA).applyMatrix4(rightMat);
    this.tmpRightB.copy(this.rightAnchorLocalB).applyMatrix4(rightMat);

    const cableScale = THREE.MathUtils.smoothstep(wf.p, 0.36, 0.78);
    const sag = 0.24 * cableScale;
    const pt = new THREE.Vector3();

    const pairs: [THREE.Vector3, THREE.Vector3][] = [
      [this.tmpLeftA, this.tmpRightA],
      [this.tmpLeftB, this.tmpRightB],
    ];

    for (let s = 0; s < 2; s++) {
      const [a, b] = pairs[s];
      const posAttr = this.cableLines[s].geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i <= this.cableSegments; i++) {
        const u = i / this.cableSegments;
        this.sampleCatenary(a, b, u, sag, pt);
        posAttr.setXYZ(i, pt.x, pt.y, pt.z);
      }
      posAttr.needsUpdate = true;
    }

    // 3. 沿悬链钢索丝滑来回滑行并轻盈摆动两节水彩缆车
    for (let i = 0; i < this.gondolas.length; i++) {
      const car = this.gondolas[i];
      car.nudgeBoost = Math.max(0, car.nudgeBoost - dt * 1.15);

      // 温柔往返滑行（三角平滑波 u ∈ [0.14, 0.86]，永不生硬瞬移！）
      const rawCycle = (this.travelPhase + car.phaseOffset) % 1;
      const tri = rawCycle < 0.5 ? rawCycle * 2 : (1 - rawCycle) * 2;
      const smoothTri = tri * tri * (3 - 2 * tri);
      const u = car.direction === 1
        ? THREE.MathUtils.lerp(0.14, 0.86, smoothTri)
        : THREE.MathUtils.lerp(0.86, 0.14, smoothTri);

      const [a, b] = pairs[car.strandIndex];
      this.sampleCatenary(a, b, u, sag, pt);
      car.pivot.position.copy(pt);
      car.pivot.scale.setScalar(Math.max(0.01, cableScale));

      const swingAmp = (0.048 + car.nudgeBoost * 0.13) * rideFactor;
      car.pivot.rotation.z = Math.sin(elapsed * 1.65 + i * 2.4) * swingAmp;
      car.pivot.rotation.y = Math.sin(elapsed * 0.7 + i * 1.5) * 0.045 * rideFactor;

      car.glowSprite.material.opacity =
        (0.28 + Math.sin(elapsed * 2.8 + i * 1.7) * 0.08 + car.nudgeBoost * 0.25) * cableScale;
    }
  }

  setXRayMode(enabled: boolean): void {
    this.xray.apply(this.leftTowerFold, enabled);
  }

  dispose(): void {
    this.xray.dispose();
    this.gondolaPair.front.dispose();
    this.gondolaPair.back.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      } else if (obj instanceof THREE.Sprite) {
        obj.material.dispose();
      }
    });
  }
}
