import * as THREE from 'three';
import { loadDieCutPair } from '../engine/ArtLoader';
import { createPaperMaterial, getSoftCircleMap, PALETTE } from '../engine/PaperMaterials';
import { SpreadKinematics } from '../spreads/types';
import {
  computeWedgeFold,
  createDoubleSidedCardMesh,
  PopUpPrimitive,
  syncPagePivot,
  XRayHelper,
} from './PopUpPrimitive';

/**
 * 滑雪跨页核心 3D 纸艺机关（SkiSlopeMechanism）：
 * 1. 中央双翼真 V-Fold 折叠手绘雪山滑道主景（沿书脊对折收纳，展开后宽达 5.6 的微凹雪山全景 + 红金彩旗门）
 * 2. 可互动滑行的小红花立绘：书页展开后在雪坡上轻盈滑行、随弯道压刃微倾并扬起细碎水彩雪花；
 *    点击小红花即可触发欢快的雪坡凌空飞跃与星尘庆祝！
 */
export class SkiSlopeMechanism implements PopUpPrimitive {
  readonly name = 'SkiSlopeMechanism';
  readonly group = new THREE.Group();
  readonly kittyHitMesh: THREE.Mesh;

  private readonly bisectorGroup = new THREE.Group();
  private readonly leftMountainWing = new THREE.Group();
  private readonly rightMountainWing = new THREE.Group();
  private readonly mountainZ = -1.08;

  private readonly kittyPagePivot = new THREE.Group();
  private readonly kittyFoldPivot = new THREE.Group();
  private readonly kittyRideGroup = new THREE.Group();
  private readonly kittyStrutMesh: THREE.Mesh;
  private readonly snowPuffs: THREE.Sprite[] = [];

  private readonly mountainPair: { front: THREE.Texture; back: THREE.Texture };
  private readonly kittyPair: { front: THREE.Texture; back: THREE.Texture };
  private readonly xray: XRayHelper;

  private readonly kittyHomeX = -0.78;
  private readonly kittyHomeZ = 0.72;
  private readonly kittyStackY = 0.036;

  private skiPhase = 0;
  private jumpTimer = 0; // 0 = 正常滑行，>0 正在进行欢快雪坡跳跃动画（总时长 1.05s）
  private readonly jumpDuration = 1.05;

  constructor() {
    this.group.name = 'SkiSlopeMechanism';
    this.group.add(this.bisectorGroup);
    this.group.add(this.kittyPagePivot);

    // 1. 中央双翼 V-Fold 手绘雪山滑道主景（原图 784x354，比例 2.215）
    const totalW = 5.65;
    const halfW = totalW / 2;
    const mountainH = totalW / (784 / 354); // ~2.55

    this.mountainPair = loadDieCutPair('/assets/props/ski-mountain');

    const buildMountainHalf = (side: -1 | 1): THREE.Group => {
      const wing = new THREE.Group();

      // 正面左翼 x ∈ [-halfW, 0], u ∈ [0, 0.5]；正面右翼 x ∈ [0, +halfW], u ∈ [0.5, 1]
      const frontGeo = new THREE.PlaneGeometry(halfW, mountainH);
      frontGeo.translate(side * (halfW / 2), mountainH / 2, 0);
      const fUv = frontGeo.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < fUv.count; i++) {
        const u = fUv.getX(i);
        fUv.setX(i, side === -1 ? u * 0.5 : 0.5 + u * 0.5);
      }
      fUv.needsUpdate = true;

      const frontMat = createPaperMaterial({
        color: '#ffffff',
        map: this.mountainPair.front,
        transparent: true,
        alphaTest: 0.24,
        side: THREE.FrontSide,
        roughness: 0.9,
      });
      const frontMesh = new THREE.Mesh(frontGeo, frontMat);
      frontMesh.position.z = 0.01;
      frontMesh.castShadow = true;
      frontMesh.receiveShadow = true;

      // 背面（back.webp 已水平镜像，旋转 π 后左右翼 UV 精准对齐中缝）
      const backGeo = new THREE.PlaneGeometry(halfW, mountainH);
      backGeo.translate(-side * (halfW / 2), mountainH / 2, 0);
      const bUv = backGeo.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < bUv.count; i++) {
        const u = bUv.getX(i);
        bUv.setX(i, side === -1 ? 0.5 + u * 0.5 : u * 0.5);
      }
      bUv.needsUpdate = true;

      const backMat = createPaperMaterial({
        color: '#ffffff',
        map: this.mountainPair.back,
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

    this.leftMountainWing = buildMountainHalf(-1);
    this.rightMountainWing = buildMountainHalf(1);
    this.bisectorGroup.position.set(0, 0.015, this.mountainZ);
    this.bisectorGroup.add(this.leftMountainWing, this.rightMountainWing);

    // 2. 滑雪小红花主角立绘（头盔+雪镜版原图 566x632，比例 0.896，突出饱满作为全页绝对视觉中心！）
    this.kittyPair = loadDieCutPair('/assets/kitty/ski');
    const kittyH = 1.94;
    const kittyW = kittyH * (566 / 632);

    this.kittyFoldPivot.position.set(this.kittyHomeX, this.kittyStackY, this.kittyHomeZ);
    this.kittyPagePivot.add(this.kittyFoldPivot);
    this.kittyFoldPivot.add(this.kittyRideGroup);

    const kittyCard = createDoubleSidedCardMesh(
      kittyW,
      kittyH,
      this.kittyPair.front,
      this.kittyPair.back,
      true,
      0.42,
    );
    this.kittyRideGroup.add(kittyCard);

    // 背面精致纸质三角支撑折舌（360° 绕到背后看依然是真实立体纸艺）
    const strutShape = new THREE.Shape();
    strutShape.moveTo(0, 0);
    strutShape.lineTo(0.42, 0);
    strutShape.lineTo(0, 0.72);
    strutShape.closePath();
    const strutGeo = new THREE.ShapeGeometry(strutShape);
    strutGeo.rotateY(Math.PI / 2);
    this.kittyStrutMesh = new THREE.Mesh(
      strutGeo,
      createPaperMaterial({ color: PALETTE.paperBack, side: THREE.DoubleSide, roughness: 0.94 }),
    );
    this.kittyStrutMesh.position.set(0, 0.006, -0.014);
    this.kittyStrutMesh.castShadow = true;
    this.kittyRideGroup.add(this.kittyStrutMesh);

    // 宽容透明点击碰撞平面，方便轻松点击小红花触发雪坡跳跃！
    const hitGeo = new THREE.PlaneGeometry(kittyW * 0.95, kittyH * 0.95);
    hitGeo.translate(0, kittyH * 0.5, 0.04);
    this.kittyHitMesh = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
    this.kittyHitMesh.name = 'SkiingXiaohonghuaHit';
    this.kittyRideGroup.add(this.kittyHitMesh);

    // 3. 滑雪板尾扬起的 5 朵柔和淡蓝白水彩雪花雾团
    for (let i = 0; i < 5; i++) {
      const puffMat = new THREE.SpriteMaterial({
        map: getSoftCircleMap(),
        color: i % 2 === 0 ? '#f7fbff' : '#dceaf7',
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const puff = new THREE.Sprite(puffMat);
      puff.userData.phase = i * 0.62;
      puff.userData.skipXRay = true;
      this.kittyRideGroup.add(puff);
      this.snowPuffs.push(puff);
    }

    this.xray = new XRayHelper(this.bisectorGroup, [
      0, 0, 0, 0, mountainH, 0,
      -halfW, 0, 0.25, 0, 0, 0,
      halfW, 0, 0.25, 0, 0, 0,
    ]);
  }

  /** 点击小红花触发欢快的雪坡凌空飞跃 */
  triggerSkiJump(): void {
    this.jumpTimer = this.jumpDuration;
  }

  updateFold(kin: SpreadKinematics, dt: number, elapsed: number): void {
    const wf = computeWedgeFold(kin.openProgress);
    this.bisectorGroup.visible = wf.visible;
    this.kittyFoldPivot.visible = wf.visible;
    if (!wf.visible) return;

    // A. 更新中央双翼 V-Fold 雪山滑道主景
    this.bisectorGroup.position.set(kin.bisectorX, kin.bisectorY + 0.012, this.mountainZ);
    this.bisectorGroup.rotation.z = kin.bisector - Math.PI / 2;

    const wingOpenRad = THREE.MathUtils.lerp(Math.PI / 2 - 0.01, 0.22, Math.pow(wf.foldT, 1.2));
    this.rightMountainWing.rotation.y = wingOpenRad;
    this.leftMountainWing.rotation.y = -wingOpenRad;
    this.bisectorGroup.scale.set(1, Math.max(0.01, wf.tuckScale), Math.max(0.01, wf.tuckScale));

    // B. 更新滑雪小红花（精确绑定左页内表面，展开后沿雪坡轻盈滑行 + 点击凌空跳跃！）
    const surfaceY = syncPagePivot(this.kittyPagePivot, 'left', kin, this.kittyHomeX);
    this.kittyFoldPivot.position.y = surfaceY + this.kittyStackY;
    this.kittyFoldPivot.rotation.x = -(1 - wf.eased) * (Math.PI * 0.5);
    this.kittyFoldPivot.scale.set(1, Math.max(0.01, wf.tuckScale), 1);

    this.kittyStrutMesh.visible = wf.eased > 0.14;
    const strutS = Math.max(0.02, wf.eased);
    this.kittyStrutMesh.scale.set(1, strutS, strutS);

    // 仅在书页舒展后启用滑行轨迹；开始合书时平滑回落到左页停泊位，确保零穿模！
    const rideBlend = THREE.MathUtils.smoothstep(wf.p, 0.82, 1.0);
    if (rideBlend > 0.01) {
      this.skiPhase += dt * 0.92;
    }

    // 沿雪坡左上 → 右下的轻盈 S 形滑行弧线（温和舒缓不眩晕）
    const glide = Math.sin(this.skiPhase); // [-1, 1]
    const glideVel = Math.cos(this.skiPhase); // 速度方向
    const dx = (0.35 + glide * 0.82) * rideBlend; // 世界 X 约在 [-1.25, +0.39] 区间畅滑
    const slopeY = Math.max(0, (0.28 - glide * 0.24) * rideBlend); // 左上高坡 → 右下平缓雪地
    const dz = glide * 0.22 * rideBlend;

    // 凌空跳跃弧线（点击小红花时触发）
    let jumpArc = 0;
    let jumpTilt = 0;
    if (this.jumpTimer > 0) {
      this.jumpTimer = Math.max(0, this.jumpTimer - dt);
      const u = 1 - this.jumpTimer / this.jumpDuration; // 0 → 1
      jumpArc = Math.sin(u * Math.PI) * 0.78 * rideBlend;
      jumpTilt = Math.sin(u * Math.PI * 2) * 0.18 * rideBlend;
    }

    const carvingBob = Math.abs(Math.sin(this.skiPhase * 2)) * 0.045 * rideBlend;
    this.kittyRideGroup.position.set(dx, slopeY + carvingBob + jumpArc, dz);

    // 随滑行方向与压刃节奏自然微倾身体
    this.kittyRideGroup.rotation.y = (0.14 - glideVel * 0.08) * rideBlend;
    this.kittyRideGroup.rotation.z = (-0.07 - glideVel * 0.065) * rideBlend + jumpTilt;

    // 滑雪板尾扬起柔和雪花雾团
    for (let i = 0; i < this.snowPuffs.length; i++) {
      const puff = this.snowPuffs[i];
      const cycle = ((elapsed * 1.35 + (puff.userData.phase as number)) % 1.0);
      puff.visible = rideBlend > 0.3;
      puff.position.set(
        -0.55 - cycle * 0.72,
        0.08 + Math.sin(cycle * Math.PI) * 0.28 + cycle * 0.15,
        -0.06 - cycle * 0.12,
      );
      const boost = this.jumpTimer > 0 ? 1.55 : 1.0;
      puff.scale.setScalar((0.14 + cycle * 0.22) * boost * rideBlend);
      puff.material.opacity = Math.sin(cycle * Math.PI) * 0.58 * rideBlend;
    }
  }

  setXRayMode(enabled: boolean): void {
    this.xray.apply(this.bisectorGroup, enabled);
  }

  dispose(): void {
    this.xray.dispose();
    this.mountainPair.front.dispose();
    this.mountainPair.back.dispose();
    this.kittyPair.front.dispose();
    this.kittyPair.back.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      } else if (obj instanceof THREE.Sprite) {
        obj.material.dispose();
      }
    });
  }
}
