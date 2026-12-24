import * as THREE from 'three';
import { isMobileDevice, loadDieCutPair } from '../engine/ArtLoader';
import { createPaperMaterial, getSoftCircleMap, PALETTE } from '../engine/PaperMaterials';
import { SpreadKinematics } from '../spreads/types';
import { computeWedgeFold, PopUpPrimitive, XRayHelper } from './PopUpPrimitive';

export interface VFoldCabinOptions {
  name?: string;
  z?: number;
  height?: number;
}

/**
 * 100% 手绘水彩童话积雪木屋 V-Fold 立体机关：
 * - 使用中轴精准拆分的真正手绘水彩木屋左右两翼（/assets/props/cabin-left & cabin-right），
 *   彻底告别纯色方块感！
 * - 沿着屋脊与拱门中缝做真实 3D V-Fold 折叠：摊开时如经典手工立体书般向前立体折出，合书严丝合缝压平
 * - 拉动右侧纸条时，手绘格窗透出摇曳暖黄烛光溢晕，红砖烟囱升起柔和奶白水彩烟云！
 */
export class VFoldCabin implements PopUpPrimitive {
  readonly name: string;
  readonly group = new THREE.Group();

  private readonly bisectorGroup = new THREE.Group();
  private readonly leftWing = new THREE.Group();
  private readonly rightWing = new THREE.Group();
  private readonly windowGlowSprites: THREE.Sprite[] = [];
  private readonly chimneySmoke: THREE.Sprite[] = [];
  private readonly cabinLight: THREE.PointLight | null;
  private readonly xray: XRayHelper;
  private readonly textures: THREE.Texture[] = [];
  private readonly zPos: number;

  private warmth = 0.25;

  constructor(opts: VFoldCabinOptions = {}) {
    this.name = opts.name ?? 'VFoldCabin';
    this.zPos = opts.z ?? -0.78;
    const zPos = this.zPos;
    const cabinH = opts.height ?? 2.38;
    // 处理后单翼尺寸 384x652，精确保持 0.589 原始手绘比例！
    const wingW = cabinH * (384 / 652);

    this.group.name = this.name;
    this.bisectorGroup.position.set(0, 0.014, zPos);
    this.group.add(this.bisectorGroup);

    const leftPair = loadDieCutPair('/assets/props/cabin-left');
    const rightPair = loadDieCutPair('/assets/props/cabin-right');
    this.textures.push(leftPair.front, leftPair.back, rightPair.front, rightPair.back);

    const buildWingCard = (
      side: -1 | 1,
      pair: { front: THREE.Texture; back: THREE.Texture },
    ): THREE.Group => {
      const wing = new THREE.Group();

      // 左翼 x ∈ [-wingW, 0]，右翼 x ∈ [0, +wingW]，精准贴合中央脊线 x = 0！
      const geo = new THREE.PlaneGeometry(wingW, cabinH);
      geo.translate(side * (wingW / 2), cabinH / 2, 0);

      const frontMat = createPaperMaterial({
        color: '#ffffff',
        map: pair.front,
        transparent: true,
        alphaTest: 0.25,
        side: THREE.FrontSide,
        roughness: 0.9,
      });
      const backMat = createPaperMaterial({
        color: '#ffffff',
        map: pair.back,
        transparent: true,
        alphaTest: 0.25,
        side: THREE.FrontSide,
        roughness: 0.93,
      });

      const frontMesh = new THREE.Mesh(geo, frontMat);
      frontMesh.position.z = 0.01;
      frontMesh.castShadow = true;
      frontMesh.receiveShadow = true;

      // 背面贴图已经预先镜像，使用反向平移的独立背几何确保中缝严格对齐 x = 0
      const backGeo = new THREE.PlaneGeometry(wingW, cabinH);
      backGeo.translate(-side * (wingW / 2), cabinH / 2, 0);
      const backMesh = new THREE.Mesh(backGeo, backMat);
      backMesh.rotation.y = Math.PI;
      backMesh.position.z = -0.01;
      backMesh.castShadow = true;
      backMesh.receiveShadow = true;

      wing.add(frontMesh, backMesh);

      // 叠加在手绘暖光格窗上的柔和温暖光晕（随推拉条亮起呼吸）
      const glowMat = new THREE.SpriteMaterial({
        map: getSoftCircleMap(),
        color: '#ffcf70',
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const winGlow = new THREE.Sprite(glowMat);
      winGlow.position.set(side * wingW * 0.44, cabinH * 0.25, 0.08);
      winGlow.scale.set(0.75, 0.75, 1);
      winGlow.userData.skipXRay = true;
      wing.add(winGlow);
      this.windowGlowSprites.push(winGlow);

      // 右翼手绘红砖烟囱顶飘出的柔和水彩烟云
      if (side === 1) {
        for (let s = 0; s < 4; s++) {
          const smokeMat = new THREE.SpriteMaterial({
            map: getSoftCircleMap(),
            color: PALETTE.paperIvory,
            transparent: true,
            opacity: 0.45,
            depthWrite: false,
          });
          const puff = new THREE.Sprite(smokeMat);
          puff.position.set(wingW * 0.47 + s * 0.04, cabinH * 0.93 + s * 0.16, 0.04);
          puff.scale.setScalar(0.24 + s * 0.08);
          puff.userData.baseX = wingW * 0.47;
          puff.userData.baseY = cabinH * 0.93;
          puff.userData.phase = s * 0.75;
          puff.userData.skipXRay = true;
          wing.add(puff);
          this.chimneySmoke.push(puff);
        }
      }

      return wing;
    };

    this.leftWing = buildWingCard(-1, leftPair);
    this.rightWing = buildWingCard(1, rightPair);
    this.bisectorGroup.add(this.leftWing, this.rightWing);

    if (!isMobileDevice()) {
      this.cabinLight = new THREE.PointLight('#ffbd59', 0.45, 5.0, 1.7);
      this.cabinLight.position.set(0, 0.9, 0.95);
      this.bisectorGroup.add(this.cabinLight);
    } else {
      this.cabinLight = null;
    }

    this.xray = new XRayHelper(this.bisectorGroup, [
      0, 0, 0, 0, cabinH, 0,
      -wingW, 0, 0.35, 0, 0, 0,
      wingW, 0, 0.35, 0, 0, 0,
    ]);
  }

  setWarmth(level: number): void {
    this.warmth = Math.max(0, Math.min(1, level));
  }

  updateFold(kin: SpreadKinematics, _dt: number, elapsed: number): void {
    const wf = computeWedgeFold(kin.openProgress);
    this.bisectorGroup.visible = wf.visible;
    if (!wf.visible) {
      if (this.cabinLight) this.cabinLight.intensity = 0;
      return;
    }

    this.bisectorGroup.position.set(kin.bisectorX, kin.bisectorY + 0.012, this.zPos);
    this.bisectorGroup.rotation.z = kin.bisector - Math.PI / 2;

    // 真实 V-Fold 两翼折角：合书前完全并拢并平滑收进折痕面！
    const wingOpenRad = THREE.MathUtils.lerp(Math.PI / 2 - 0.01, 0.36, Math.pow(wf.foldT, 1.15));
    this.rightWing.rotation.y = wingOpenRad;
    this.leftWing.rotation.y = -wingOpenRad;
    this.bisectorGroup.scale.set(1, Math.max(0.01, wf.tuckScale), Math.max(0.01, wf.tuckScale));

    const flicker = 0.92 + Math.sin(elapsed * 6.5) * 0.08;
    const glowOp = (0.12 + this.warmth * 0.58) * wf.p * wf.tuckScale * flicker;
    for (const sp of this.windowGlowSprites) {
      sp.material.opacity = glowOp;
    }
    if (this.cabinLight) {
      this.cabinLight.intensity = this.warmth * 1.55 * wf.p * wf.tuckScale * flicker;
    }

    for (const puff of this.chimneySmoke) {
      const cycle = ((elapsed * 0.42 + (puff.userData.phase as number)) % 3) / 3;
      puff.visible = wf.p > 0.6 && this.warmth > 0.15;
      puff.position.x = (puff.userData.baseX as number) + Math.sin(cycle * Math.PI * 2) * 0.09 + cycle * 0.12;
      puff.position.y = (puff.userData.baseY as number) + cycle * 0.85;
      puff.scale.setScalar((0.2 + cycle * 0.34) * wf.p);
      puff.material.opacity = Math.sin(cycle * Math.PI) * (0.2 + this.warmth * 0.62);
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
      } else if (obj instanceof THREE.Sprite) {
        obj.material.dispose();
      }
    });
  }
}
