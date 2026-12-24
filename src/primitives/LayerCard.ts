import * as THREE from 'three';
import { createPaperMaterial, getSoftCircleMap, PALETTE } from '../engine/PaperMaterials';
import { SpreadKinematics } from '../spreads/types';
import { computeWedgeFold, createDoubleSidedCardMesh, PopUpPrimitive, syncPagePivot, XRayHelper } from './PopUpPrimitive';

export interface LayerCardGlowHalo {
  /** 相对卡片中心的水平归一化坐标 [-0.5, 0.5] */
  nx: number;
  /** 相对卡片底边的竖直归一化坐标 [0, 1] */
  ny: number;
  /** 光晕尺寸（世界单位） */
  size: number;
  /** 光晕颜色 */
  color: string;
  /** 基础透明度（默认 0.55） */
  opacity?: number;
}

export interface LayerCardOptions {
  name: string;
  /** 挂载在左页 (-X) 还是右页 (+X) */
  pageSide: 'left' | 'right';
  /** 在宿主书页平面上的落点 X（左页为负，右页为正）与 Z */
  x: number;
  z: number;
  width: number;
  height: number;
  frontTex: THREE.Texture;
  backTex: THREE.Texture;
  /** 绕自身竖轴的朝向偏角（用于营造自然扇形景深） */
  yawRad?: number;
  /** 层序偏移，防止合书平贴时相邻立片 Z-fighting */
  stackLayer?: number;
  /** 是否在背面生成真实手工立体书风格的三角形纸质支撑折舌（V-brace） */
  withSupportStrut?: boolean;
  /** 开合时的微风轻摆幅度 */
  swayAmplitude?: number;
  /** 挂在手绘路灯/纸灯笼/弯月/冰屋暖门上的呼吸微光光晕 */
  glowHalos?: LayerCardGlowHalo[];
  /** 主角柔和自发光补光系数（保留水彩纹理同时让主角在暗夜氛围里清晰柔和发亮） */
  selfGlow?: number;
}

/**
 * 景深双面纸艺立片原语（LayerCard）：
 * - 精准绑定到左页或右页书页刚体运动中，随翻页从 0° 完全放平到 90° 优雅起立
 * - 背面自带真实手工立体书三角形支撑折舌（V-brace），360° 绕到背后看极具匠心
 */
export class LayerCard implements PopUpPrimitive {
  readonly name: string;
  readonly group = new THREE.Group();
  readonly cardPivot = new THREE.Group();
  readonly hitMesh: THREE.Mesh;

  private readonly pagePivot = new THREE.Group();
  private readonly strutMesh: THREE.Mesh | null = null;
  private readonly pageSide: 'left' | 'right';
  private readonly localX: number;
  private readonly stackYOffset: number;
  private readonly foldDirection: 1 | -1;
  private readonly swayAmplitude: number;
  private readonly swayPhase: number;
  private readonly xray: XRayHelper;
  private readonly frontTex: THREE.Texture;
  private readonly backTex: THREE.Texture;
  private readonly glowQuads: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseSize: number; baseOpacity: number; phase: number }[] = [];
  private hopTimer = 0;
  private externalRoll = 0;

  constructor(opts: LayerCardOptions) {
    this.name = opts.name;
    this.pageSide = opts.pageSide;
    this.localX = opts.x;
    this.stackYOffset = 0.014 + (opts.stackLayer ?? 0) * 0.006;
    // 上半页立片 (z < 0) 朝书心 +Z 放平，下半页立片 (z >= 0) 朝书心 -Z 放平，合书永不伸出封面外！
    this.foldDirection = opts.z < 0 ? 1 : -1;
    this.swayAmplitude = opts.swayAmplitude ?? 0;
    this.swayPhase = opts.x * 1.7 + opts.z * 2.3;
    this.frontTex = opts.frontTex;
    this.backTex = opts.backTex;

    this.group.name = `LayerCard_${opts.name}`;
    this.group.add(this.pagePivot);

    // 底部铰链组，精确紧贴宿主书页内表面
    this.cardPivot.position.set(opts.x, this.stackYOffset, opts.z);
    this.cardPivot.rotation.y = opts.yawRad ?? 0;
    this.pagePivot.add(this.cardPivot);

    const card = createDoubleSidedCardMesh(
      opts.width,
      opts.height,
      opts.frontTex,
      opts.backTex,
      true,
      opts.selfGlow ?? 0,
    );
    this.cardPivot.add(card);
    this.hitMesh = card.children[0] as THREE.Mesh;

    // 可选页内手绘光源呼吸光晕（严格平行贴合在立片正面 z=+0.024 平面，彻底杜绝 billboard 与纸片斜切穿模！仅在暗夜模式亮起，点亮蜡烛后柔缓隐去）
    if (opts.glowHalos && opts.glowHalos.length > 0) {
      const glowMap = getSoftCircleMap();
      for (let i = 0; i < opts.glowHalos.length; i++) {
        const gh = opts.glowHalos[i];
        const geo = new THREE.PlaneGeometry(1, 1);
        const mat = new THREE.MeshBasicMaterial({
          map: glowMap,
          color: new THREE.Color(gh.color),
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.FrontSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(gh.nx * opts.width, gh.ny * opts.height, 0.024);
        mesh.scale.set(gh.size, gh.size, 1);
        mesh.renderOrder = 6;
        mesh.userData.skipXRay = true;
        this.cardPivot.add(mesh);
        this.glowQuads.push({
          mesh,
          mat,
          baseSize: gh.size,
          baseOpacity: (gh.opacity ?? 0.52) * 0.72,
          phase: this.swayPhase + i * 1.9,
        });
      }
    }

    // 背面精致纸质三角支撑折舌（V-brace），合书时一并压平
    if (opts.withSupportStrut !== false) {
      const strutH = Math.min(opts.height * 0.45, 0.85);
      const strutD = Math.min(opts.height * 0.34, 0.52);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(strutD, 0);
      shape.lineTo(0, strutH);
      shape.closePath();

      const strutGeo = new THREE.ShapeGeometry(shape);
      // 放在立片背面 (-Z 方向伸出)
      strutGeo.rotateY(Math.PI / 2);
      const strutMat = createPaperMaterial({
        color: PALETTE.paperBack,
        side: THREE.DoubleSide,
        roughness: 0.94,
      });
      this.strutMesh = new THREE.Mesh(strutGeo, strutMat);
      this.strutMesh.position.set(0, 0.004, -0.012);
      this.strutMesh.castShadow = true;
      this.cardPivot.add(this.strutMesh);
    }

    // 底部折痕铰链线（X-Ray 模式高亮）
    const hw = opts.width * 0.42;
    this.xray = new XRayHelper(this.cardPivot, [-hw, 0.01, 0, hw, 0.01, 0]);
  }

  /** 点击主角或小动物立绘时的轻盈纸艺雀跃微动效 */
  hop(): void {
    this.hopTimer = 0.65;
  }

  /** 供推拉条等联动机关叠加额外侧倾角 */
  setExternalRoll(rad: number): void {
    this.externalRoll = rad;
  }

  updateFold(kin: SpreadKinematics, dt: number, elapsed: number): void {
    const wf = computeWedgeFold(kin.openProgress);
    this.cardPivot.visible = wf.visible;
    if (!wf.visible) return;

    // 精确对齐宿主书页真实位置、旋转角与内表面厚度偏移（绝不穿透封面/封底！）
    const surfaceY = syncPagePivot(this.pagePivot, this.pageSide, kin, this.localX);

    let hopY = 0;
    let hopTilt = 0;
    if (this.hopTimer > 0) {
      this.hopTimer = Math.max(0, this.hopTimer - dt);
      const u = 1 - this.hopTimer / 0.65;
      hopY = Math.sin(u * Math.PI) * 0.24 * wf.eased;
      hopTilt = Math.sin(u * Math.PI * 2) * 0.085 * wf.eased;
    }

    this.cardPivot.position.y = surfaceY + this.stackYOffset + hopY;

    const sway = wf.p > 0.85 && this.swayAmplitude > 0
      ? Math.sin(elapsed * 2.2 + this.swayPhase) * this.swayAmplitude * ((wf.p - 0.85) / 0.15)
      : 0;

    // 向书心内侧平躺折叠，并在合书收尾段平滑收回至零，确保封面/封底合拢零穿模、零延迟消失！
    this.cardPivot.rotation.x = this.foldDirection * (1 - wf.eased) * (Math.PI * 0.5) + sway;
    this.cardPivot.rotation.z = this.externalRoll + hopTilt;
    this.cardPivot.scale.set(1, Math.max(0.01, wf.tuckScale), 1);

    if (this.strutMesh) {
      this.strutMesh.visible = wf.eased > 0.14;
      const s = Math.max(0.02, wf.eased);
      this.strutMesh.scale.set(1, s, s);
    }

    if (this.glowQuads.length > 0) {
      const visFade = THREE.MathUtils.smoothstep(kin.openProgress, 0.36, 0.74);
      // 仅在尾声蜡烛熄灭（暗夜模式）时亮起；点亮蜡烛让全屋暖亮后自动淡出归零，柔和不刺眼
      const nightOnly = Math.max(0, 1 - (kin.epilogueWarmBlend ?? 0));
      const combined = visFade * nightOnly;
      for (const gq of this.glowQuads) {
        if (combined < 0.008) {
          gq.mesh.visible = false;
          continue;
        }
        gq.mesh.visible = true;
        const flicker = 0.92 + Math.sin(elapsed * 3.2 + gq.phase) * 0.06 + Math.sin(elapsed * 6.8 + gq.phase) * 0.02;
        gq.mat.opacity = gq.baseOpacity * flicker * combined;
        const sz = gq.baseSize * (0.96 + (flicker - 0.92) * 0.45);
        gq.mesh.scale.set(sz, sz, 1);
      }
    }
  }

  setXRayMode(enabled: boolean): void {
    this.xray.apply(this.cardPivot, enabled);
  }

  dispose(): void {
    this.xray.dispose();
    this.frontTex.dispose();
    this.backTex.dispose();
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
