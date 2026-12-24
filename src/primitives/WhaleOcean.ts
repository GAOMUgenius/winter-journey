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

interface WaveCardSpec {
  pageSide: 'left' | 'right';
  x: number;
  z: number;
  width: number;
  height: number;
  yawRad: number;
  phase: number;
  amp: number;
  stackLayer: number;
}

interface WaveCardRuntime {
  spec: WaveCardSpec;
  pagePivot: THREE.Group;
  foldPivot: THREE.Group;
  swayPivot: THREE.Group;
  foldDir: 1 | -1;
}

/**
 * 圣诞帽大鲸鱼与星海小木船核心动态立体机关（WhaleOceanMechanism）：
 * 1. 右页主角：戴着大红圣诞帽的温柔水彩大鲸鱼随海浪轻盈起伏，点击时优雅跃浪并从头顶喷出闪烁金星水花！
 * 2. 左页主角：坐在挂着暖光黄铜提灯小木船里挥手的小红花，随星海柔波轻轻摇晃，点击时欢快荡漾！
 * 3. 三层错落手绘水彩海浪纸片反向轻摇，营造真实纸艺立体海景视差！
 */
export class WhaleOceanMechanism implements PopUpPrimitive {
  readonly name = 'WhaleOceanMechanism';
  readonly group = new THREE.Group();
  readonly whaleHitMesh: THREE.Mesh;
  readonly boatHitMesh: THREE.Mesh;

  private readonly whalePagePivot = new THREE.Group();
  private readonly whaleFoldPivot = new THREE.Group();
  private readonly whaleMotionPivot = new THREE.Group();

  private readonly boatPagePivot = new THREE.Group();
  private readonly boatFoldPivot = new THREE.Group();
  private readonly boatMotionPivot = new THREE.Group();

  private readonly spraySprites: { sprite: THREE.Sprite; vx: number; vy: number; vz: number; delay: number }[] = [];
  private readonly boatLanternHalo: THREE.Mesh;
  private readonly boatLanternMat: THREE.MeshBasicMaterial;
  private readonly waves: WaveCardRuntime[] = [];

  private readonly whalePair: { front: THREE.Texture; back: THREE.Texture };
  private readonly boatPair: { front: THREE.Texture; back: THREE.Texture };
  private readonly wavePair: { front: THREE.Texture; back: THREE.Texture };
  private readonly xray: XRayHelper;

  private readonly whaleX = 1.66;
  private readonly whaleZ = -0.26;
  private readonly boatX = -1.62;
  private readonly boatZ = 0.72;

  private whaleBreach = 0; // >0 表示正在播放跃浪喷星花演出（1.35s）
  private boatRockBoost = 0;

  constructor() {
    this.group.name = 'WhaleOceanMechanism';

    this.whalePair = loadDieCutPair('/assets/props/christmas-whale');
    this.boatPair = loadDieCutPair('/assets/kitty/boat');
    this.wavePair = loadDieCutPair('/assets/props/ocean-wave');

    // 1. 巨型戴圣诞帽的大鲸鱼（776x539 比例 1.440）
    const whaleW = 3.55;
    const whaleH = whaleW / 1.44; // ~2.47
    this.group.add(this.whalePagePivot);
    this.whaleFoldPivot.position.set(this.whaleX, 0.024, this.whaleZ);
    this.whaleFoldPivot.rotation.y = -0.18;
    this.whalePagePivot.add(this.whaleFoldPivot);
    this.whaleFoldPivot.add(this.whaleMotionPivot);

    const whaleCard = createDoubleSidedCardMesh(
      whaleW,
      whaleH,
      this.whalePair.front,
      this.whalePair.back,
      true,
    );
    this.whaleMotionPivot.add(whaleCard);

    const whaleHitGeo = new THREE.PlaneGeometry(whaleW * 0.92, whaleH * 0.92);
    whaleHitGeo.translate(0, whaleH * 0.48, 0.04);
    this.whaleHitMesh = new THREE.Mesh(whaleHitGeo, new THREE.MeshBasicMaterial({ visible: false }));
    this.whaleHitMesh.name = 'SantaWhaleHit';
    this.whaleMotionPivot.add(this.whaleHitMesh);

    // 鲸鱼喷水孔的闪烁金星与水花粒子（点击跃浪时喷薄而出！）
    const sprayMap = getSoftCircleMap();
    const sprayAngles = [-0.55, -0.32, -0.12, 0.14, 0.36, 0.58];
    for (let i = 0; i < sprayAngles.length; i++) {
      const spMat = new THREE.SpriteMaterial({
        map: sprayMap,
        color: i % 2 === 0 ? PALETTE.warmGlow : '#e8f6ff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spMat);
      sp.position.set(-0.62, whaleH * 0.78, 0.06);
      sp.scale.setScalar(0.18);
      this.whaleMotionPivot.add(sp);
      this.spraySprites.push({
        sprite: sp,
        vx: Math.sin(sprayAngles[i]) * 0.95,
        vy: 0.9 + (i % 3) * 0.28,
        vz: (i % 2 === 0 ? 1 : -1) * 0.18,
        delay: i * 0.05,
      });
    }

    // 2. 坐在暖灯小木船里挥手的小红花（660x455 比例 1.451）
    const boatW = 2.48;
    const boatH = boatW / 1.451; // ~1.71
    this.group.add(this.boatPagePivot);
    this.boatFoldPivot.position.set(this.boatX, 0.032, this.boatZ);
    this.boatFoldPivot.rotation.y = 0.2;
    this.boatPagePivot.add(this.boatFoldPivot);
    this.boatFoldPivot.add(this.boatMotionPivot);

    const boatCard = createDoubleSidedCardMesh(
      boatW,
      boatH,
      this.boatPair.front,
      this.boatPair.back,
      true,
      0.36,
    );
    this.boatMotionPivot.add(boatCard);

    const boatHitGeo = new THREE.PlaneGeometry(boatW * 0.92, boatH * 0.92);
    boatHitGeo.translate(0, boatH * 0.48, 0.04);
    this.boatHitMesh = new THREE.Mesh(boatHitGeo, new THREE.MeshBasicMaterial({ visible: false }));
    this.boatHitMesh.name = 'KittyBoatHit';
    this.boatMotionPivot.add(this.boatHitMesh);

    // 船头悬挂黄铜提灯的平面贴合呼吸暖光（平行于船身纸面 z=+0.024，零斜切穿模；点亮尾声蜡烛后自动隐去）
    this.boatLanternMat = new THREE.MeshBasicMaterial({
      map: sprayMap,
      color: new THREE.Color('#ffd47e'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.boatLanternHalo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.boatLanternMat);
    this.boatLanternHalo.position.set(boatW * 0.42, boatH * 0.62, 0.024);
    this.boatLanternHalo.scale.set(0.92, 0.92, 1);
    this.boatLanternHalo.renderOrder = 6;
    this.boatLanternHalo.userData.skipXRay = true;
    this.boatMotionPivot.add(this.boatLanternHalo);

    // 小纸撑脚
    const strutMat = createPaperMaterial({ color: PALETTE.paperWarm, roughness: 0.94 });
    const whaleStrut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.015), strutMat);
    whaleStrut.position.set(0, 0.42, -0.05);
    this.whaleFoldPivot.add(whaleStrut);

    // 3. 三层轻柔摇曳的立体水彩冬夜海浪纸片（784x194 比例 4.041）
    const waveSpecs: WaveCardSpec[] = [
      {
        pageSide: 'left',
        x: -1.78,
        z: 1.56,
        width: 3.18,
        height: 3.18 / 4.041,
        yawRad: 0.06,
        phase: 0.0,
        amp: 0.14,
        stackLayer: 5,
      },
      {
        pageSide: 'right',
        x: 1.72,
        z: 0.68,
        width: 3.24,
        height: 3.24 / 4.041,
        yawRad: -0.08,
        phase: 2.1,
        amp: 0.15,
        stackLayer: 4,
      },
      {
        pageSide: 'left',
        x: -1.82,
        z: -0.78,
        width: 3.1,
        height: 3.1 / 4.041,
        yawRad: 0.12,
        phase: 4.0,
        amp: 0.11,
        stackLayer: 1,
      },
    ];

    for (const sp of waveSpecs) {
      const pagePivot = new THREE.Group();
      const foldPivot = new THREE.Group();
      const swayPivot = new THREE.Group();
      foldPivot.position.set(sp.x, 0.012 + sp.stackLayer * 0.006, sp.z);
      foldPivot.rotation.y = sp.yawRad;
      pagePivot.add(foldPivot);
      foldPivot.add(swayPivot);
      this.group.add(pagePivot);

      const waveCard = createDoubleSidedCardMesh(
        sp.width,
        sp.height,
        this.wavePair.front,
        this.wavePair.back,
        false,
      );
      swayPivot.add(waveCard);

      this.waves.push({
        spec: sp,
        pagePivot,
        foldPivot,
        swayPivot,
        foldDir: sp.z < 0 ? 1 : -1,
      });
    }

    this.xray = new XRayHelper(this.group, [-2.5, 0.02, 0, 2.5, 0.02, 0], '#6ea8c9');
  }

  /** 点击大鲸鱼：优雅跃浪并喷出金星水花 */
  triggerWhaleBreach(): void {
    this.whaleBreach = 1.35;
  }

  /** 点击小红花小木船：欢快随波晃动 */
  triggerBoatRock(): void {
    this.boatRockBoost = 1.0;
  }

  updateFold(kin: SpreadKinematics, dt: number, elapsed: number): void {
    const wf = computeWedgeFold(kin.openProgress);
    this.whaleFoldPivot.visible = wf.visible;
    this.boatFoldPivot.visible = wf.visible;
    for (const w of this.waves) {
      w.foldPivot.visible = wf.visible;
    }
    if (!wf.visible) return;

    const active = THREE.MathUtils.smoothstep(wf.p, 0.65, 1.0);
    const tuck = Math.max(0.01, wf.tuckScale);

    // 1. 更新戴圣诞帽的大鲸鱼
    const whaleSurfY = syncPagePivot(this.whalePagePivot, 'right', kin, this.whaleX);
    this.whaleFoldPivot.position.y = whaleSurfY + 0.024;
    this.whaleFoldPivot.rotation.x = (1 - wf.eased) * (Math.PI * 0.5); // z < 0 向 +Z 书心折平
    this.whaleFoldPivot.scale.setScalar(tuck);

    this.whaleBreach = Math.max(0, this.whaleBreach - dt);
    const breachT = this.whaleBreach > 0 ? 1 - this.whaleBreach / 1.35 : 0;
    const breachArc = this.whaleBreach > 0 ? Math.sin(breachT * Math.PI) : 0;

    const whaleBob = Math.sin(elapsed * 1.15) * 0.075 * active;
    const whalePitch = Math.sin(elapsed * 1.15 - 0.6) * 0.032 * active;
    this.whaleMotionPivot.position.y = whaleBob + breachArc * 0.42 * active;
    this.whaleMotionPivot.rotation.z = whalePitch + Math.sin(breachT * Math.PI * 2) * 0.085 * active;

    // 鲸鱼喷泉金星水花
    for (const s of this.spraySprites) {
      if (this.whaleBreach > 0) {
        const localT = Math.max(0, Math.min(1, (breachT - s.delay) / 0.72));
        const vis = localT > 0 && localT < 1;
        s.sprite.visible = vis;
        if (vis) {
          s.sprite.position.set(
            -0.62 + s.vx * localT,
            1.88 + s.vy * localT - localT * localT * 0.75,
            0.06 + s.vz * localT,
          );
          const sc = (0.12 + Math.sin(localT * Math.PI) * 0.24) * active;
          s.sprite.scale.setScalar(sc);
          s.sprite.material.opacity = Math.sin(localT * Math.PI) * 0.92 * active;
        }
      } else {
        s.sprite.visible = false;
      }
    }

    // 2. 更新小红花小木船
    const boatSurfY = syncPagePivot(this.boatPagePivot, 'left', kin, this.boatX);
    this.boatFoldPivot.position.y = boatSurfY + 0.032;
    this.boatFoldPivot.rotation.x = -(1 - wf.eased) * (Math.PI * 0.5); // z > 0 向 -Z 书心折平
    this.boatFoldPivot.scale.setScalar(tuck);

    this.boatRockBoost = Math.max(0, this.boatRockBoost - dt * 1.1);
    const rockAmp = 1 + this.boatRockBoost * 1.5;
    this.boatMotionPivot.position.y =
      (Math.sin(elapsed * 1.55 + 0.8) * 0.055 + Math.sin(this.boatRockBoost * Math.PI) * 0.16) * active;
    this.boatMotionPivot.rotation.z = Math.sin(elapsed * 1.45) * 0.045 * rockAmp * active;

    const lanternVis =
      THREE.MathUtils.smoothstep(kin.openProgress, 0.36, 0.74) * Math.max(0, 1 - (kin.epilogueWarmBlend ?? 0));
    if (lanternVis < 0.008) {
      this.boatLanternHalo.visible = false;
    } else {
      this.boatLanternHalo.visible = true;
      const lanternFlicker = 0.92 + Math.sin(elapsed * 3.8) * 0.06 + Math.sin(elapsed * 7.6) * 0.02;
      this.boatLanternMat.opacity = 0.48 * lanternFlicker * lanternVis;
      const ls = 0.92 * (0.96 + (lanternFlicker - 0.92) * 0.4);
      this.boatLanternHalo.scale.set(ls, ls, 1);
    }

    // 3. 更新三层水彩海浪纸片（左右轻缓漂移与轻摇）
    for (const w of this.waves) {
      const surfY = syncPagePivot(w.pagePivot, w.spec.pageSide, kin, w.spec.x);
      w.foldPivot.position.y = surfY + 0.012 + w.spec.stackLayer * 0.006;
      w.foldPivot.rotation.x = w.foldDir * (1 - wf.eased) * (Math.PI * 0.5);
      w.foldPivot.scale.setScalar(tuck);
      w.swayPivot.position.x = Math.sin(elapsed * 1.05 + w.spec.phase) * w.spec.amp * active;
      w.swayPivot.position.y = Math.cos(elapsed * 1.3 + w.spec.phase) * 0.025 * active;
    }
  }

  setXRayMode(enabled: boolean): void {
    this.xray.apply(this.group, enabled);
  }

  dispose(): void {
    this.xray.dispose();
    this.whalePair.front.dispose();
    this.whalePair.back.dispose();
    this.boatPair.front.dispose();
    this.boatPair.back.dispose();
    this.wavePair.front.dispose();
    this.wavePair.back.dispose();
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
