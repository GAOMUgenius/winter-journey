import * as THREE from 'three';
import { createPaperMaterial, createXRayPaperMaterial, createXRayWireMaterial, PALETTE } from '../engine/PaperMaterials';
import { SpreadKinematics } from '../spreads/types';

export interface HingeSegment {
  start: THREE.Vector3;
  end: THREE.Vector3;
  label?: string;
}

/**
 * 统一楔形安全折叠参数：
 * - 在书页合拢至 openProgress = 0.22（约 40° 夹角，封面/封底翻过 ~140°）前平滑压平并收纳归零，
 *   确保合书过程中零卡片穿出封面/封底，也绝无合书后延迟消失的突兀感！
 */
export function computeWedgeFold(openProgress: number): {
  visible: boolean;
  p: number;
  foldT: number;
  eased: number;
  tuckScale: number;
} {
  const p = Math.max(0, Math.min(1, openProgress));
  if (p <= 0.22) {
    return { visible: false, p, foldT: 0, eased: 0, tuckScale: 0 };
  }
  const foldT = THREE.MathUtils.clamp((p - 0.26) / 0.74, 0, 1);
  const eased = Math.pow(foldT, 1.45);
  const tuckScale = THREE.MathUtils.smoothstep(p, 0.22, 0.44);
  return { visible: true, p, foldT, eased, tuckScale };
}

/**
 * 将单页原语的 pagePivot 精确对齐到宿主书页 (Leaf s 或 Leaf s+1) 的真实书脊位置与旋转角，
 * 并返回落点 localX 处内页上表面的精确局部 Y 偏移（含真实纸板半厚与翻页柔性弯曲挠度）。
 */
export function syncPagePivot(
  pagePivot: THREE.Group,
  pageSide: 'left' | 'right',
  kin: SpreadKinematics,
  localX: number,
): number {
  if (pageSide === 'right') {
    pagePivot.position.set(kin.rightLeafX, kin.rightLeafY, 0);
    pagePivot.rotation.z = kin.rightAngle;
    const u = THREE.MathUtils.clamp(localX / Math.max(0.01, kin.rightLeafWidth), 0, 1);
    const flexCurve = Math.sin(u * Math.PI) * (0.65 + 0.35 * u);
    return kin.rightLeafHalfThick + Math.max(0, kin.rightLeafFlex * flexCurve);
  }
  pagePivot.position.set(kin.leftLeafX, kin.leftLeafY, 0);
  pagePivot.rotation.z = kin.leftAngle - Math.PI;
  return kin.leftLeafHalfThick;
}

/**
 * 所有纸艺立体机关原语的统一接口：
 * - 接收当前跨页实时二面角运动学参数 (p, β, φ, θ_L, θ_R)
 * - 自动支持 Craft Inspector 的 X-Ray 蓝图透视切换与金色折痕轴线可视化
 */
export interface PopUpPrimitive {
  readonly name: string;
  readonly group: THREE.Group;
  updateFold(kin: SpreadKinematics, dt: number, elapsed: number): void;
  setXRayMode(enabled: boolean): void;
  dispose(): void;
}

/**
 * 辅助类：为任意纸艺原语管理 X-Ray 透视材质替换与金色折痕铰链线显示
 */
export class XRayHelper {
  private readonly savedMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private readonly xrayMat: THREE.MeshBasicMaterial;
  private readonly wireOverlayMeshes: THREE.Mesh[] = [];
  private readonly hingeLines: THREE.LineSegments;
  private enabled = false;

  constructor(root: THREE.Object3D, hingeCoords: number[], accentColor = '#78C5FF') {
    this.xrayMat = createXRayPaperMaterial(accentColor);

    const hingeGeo = new THREE.BufferGeometry();
    hingeGeo.setAttribute('position', new THREE.Float32BufferAttribute(hingeCoords, 3));
    const hingeMat = new THREE.LineBasicMaterial({
      color: PALETTE.candleGold,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    this.hingeLines = new THREE.LineSegments(hingeGeo, hingeMat);
    this.hingeLines.visible = false;
    this.hingeLines.renderOrder = 50;
    root.add(this.hingeLines);
  }

  apply(root: THREE.Object3D, enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.hingeLines.visible = enabled;

    if (enabled) {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !obj.userData.isXRayOverlay && !obj.userData.skipXRay) {
          if (!this.savedMaterials.has(obj)) {
            this.savedMaterials.set(obj, obj.material);
          }
          obj.material = this.xrayMat;
          const wire = new THREE.Mesh(obj.geometry, createXRayWireMaterial(PALETTE.candleGold));
          wire.userData.isXRayOverlay = true;
          wire.scale.setScalar(1.002);
          obj.add(wire);
          this.wireOverlayMeshes.push(wire);
        }
      });
    } else {
      this.savedMaterials.forEach((origMat, mesh) => {
        mesh.material = origMat;
      });
      this.savedMaterials.clear();
      this.wireOverlayMeshes.forEach((w) => {
        w.parent?.remove(w);
        (w.material as THREE.Material).dispose();
      });
      this.wireOverlayMeshes.length = 0;
    }
  }

  dispose(): void {
    this.wireOverlayMeshes.forEach((w) => {
      w.parent?.remove(w);
      (w.material as THREE.Material).dispose();
    });
    this.wireOverlayMeshes.length = 0;
    this.xrayMat.dispose();
    this.hingeLines.geometry.dispose();
    (this.hingeLines.material as THREE.Material).dispose();
  }
}

/**
 * 在纯白底纸片上绘制带暖米色模切白边的双面水彩纹理（含正面 + 360° 背面淡墨剪影）
 */
export function createDieCutTextures(
  width: number,
  height: number,
  drawShape: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): { front: THREE.CanvasTexture; back: THREE.CanvasTexture } {
  // 正面：完整水彩绘制 + 纸质暖米白边
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = width;
  frontCanvas.height = height;
  const fCtx = frontCanvas.getContext('2d')!;
  drawShape(fCtx, width, height);

  // 为非透明轮廓自动加一圈 5px 暖米白模切纸边（Die-cut border）
  const borderedCanvas = document.createElement('canvas');
  borderedCanvas.width = width;
  borderedCanvas.height = height;
  const bCtx = borderedCanvas.getContext('2d')!;

  const silCanvas = document.createElement('canvas');
  silCanvas.width = width;
  silCanvas.height = height;
  const sCtx = silCanvas.getContext('2d')!;
  sCtx.drawImage(frontCanvas, 0, 0);
  sCtx.globalCompositeOperation = 'source-in';
  sCtx.fillStyle = PALETTE.paperBorder;
  sCtx.fillRect(0, 0, width, height);

  const offsets = [
    [-5, 0], [5, 0], [0, -5], [0, 5],
    [-4, -4], [4, -4], [-4, 4], [4, 4],
    [-2, -5], [2, -5], [-2, 5], [2, 5],
  ];
  for (const [ox, oy] of offsets) {
    bCtx.drawImage(silCanvas, ox, oy);
  }
  bCtx.drawImage(frontCanvas, 0, 0);

  // 背面（专供 360° 转到背后看）：暖米水彩纸外形 + 14% 淡棕灰反向透墨轮廓
  const backCanvas = document.createElement('canvas');
  backCanvas.width = width;
  backCanvas.height = height;
  const bkCtx = backCanvas.getContext('2d')!;
  bkCtx.save();
  bkCtx.translate(width, 0);
  bkCtx.scale(-1, 1);
  // 纸形轮廓
  for (const [ox, oy] of offsets) {
    bkCtx.drawImage(silCanvas, ox, oy);
  }
  bkCtx.globalCompositeOperation = 'source-atop';
  bkCtx.fillStyle = PALETTE.paperBack;
  bkCtx.fillRect(0, 0, width, height);
  // 极淡的反向透墨水彩剪影（宛如厚水彩卡纸透出的淡淡背影）
  bkCtx.globalAlpha = 0.16;
  bkCtx.drawImage(frontCanvas, 0, 0);
  bkCtx.restore();

  const front = new THREE.CanvasTexture(borderedCanvas);
  front.colorSpace = THREE.SRGBColorSpace;
  front.anisotropy = 4;

  const back = new THREE.CanvasTexture(backCanvas);
  back.colorSpace = THREE.SRGBColorSpace;
  back.anisotropy = 4;

  return { front, back };
}

/**
 * 绘制主角「小红花」（戴复古红圣诞帽 + 飘逸红围巾的蓝金渐层小猫）手绘水彩立片
 * pose: 'lookup' (仰望极光/圣诞树) | 'tiptoe' (给雪人整理围巾) | 'peek' (致敬参考图歪头探脑!) | 'ride' (坐旋转木马)
 */
export function createXiaohonghuaTextures(
  pose: 'lookup' | 'tiptoe' | 'peek' | 'ride',
): { front: THREE.CanvasTexture; back: THREE.CanvasTexture } {
  return createDieCutTextures(512, 512, (ctx, w, h) => {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.88);
    if (pose === 'peek') {
      ctx.rotate(-0.18);
      ctx.translate(22, 10);
    }

    // 蓬松蓝灰尾巴
    if (pose !== 'peek') {
      ctx.strokeStyle = PALETTE.kittyBlueGray;
      ctx.lineWidth = 28;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(46, -42);
      ctx.quadraticCurveTo(112, -52, 118, -116);
      ctx.stroke();
      ctx.strokeStyle = '#5b636e';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(114, -95);
      ctx.lineTo(118, -120);
      ctx.stroke();
    }

    // 蓬松奶白身体与小爪子
    const bodyGrad = ctx.createLinearGradient(0, -180, 0, 0);
    bodyGrad.addColorStop(0, PALETTE.kittyCream);
    bodyGrad.addColorStop(0.45, PALETTE.kittyWhite);
    bodyGrad.addColorStop(1, '#ede5d8');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, -96, 68, 86, 0, 0, Math.PI * 2);
    ctx.fill();

    // 奶白小爪子
    ctx.fillStyle = PALETTE.kittyWhite;
    ctx.strokeStyle = PALETTE.inkBrown;
    ctx.lineWidth = 3;
    if (pose === 'tiptoe') {
      // 举起小爪给雪人整理围巾
      ctx.beginPath();
      ctx.ellipse(-52, -145, 22, 15, -0.5, 0, Math.PI * 2);
      ctx.ellipse(54, -152, 22, 15, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(-28, -18, 24, 15, 0, 0, Math.PI * 2);
    ctx.ellipse(28, -18, 24, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 胸前蓬松白毛高光
    ctx.fillStyle = '#faf7f1';
    ctx.beginPath();
    ctx.ellipse(0, -108, 42, 46, 0, 0, Math.PI * 2);
    ctx.fill();

    // 圆润蓝金渐层脑袋
    const headY = pose === 'lookup' ? -224 : -214;
    const headTilt = pose === 'peek' ? -0.1 : pose === 'lookup' ? -0.06 : 0.04;
    ctx.save();
    ctx.translate(0, headY);
    ctx.rotate(headTilt);

    // 柔和毛绒耳朵（外缘蓝灰，耳内奶白绒毛）
    const drawEar = (sign: number) => {
      ctx.fillStyle = PALETTE.kittyBlueGray;
      ctx.beginPath();
      ctx.moveTo(sign * 22, -52);
      ctx.lineTo(sign * 72, -106);
      ctx.lineTo(sign * 70, -32);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PALETTE.inkBrown;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = PALETTE.kittyWhite;
      ctx.beginPath();
      ctx.moveTo(sign * 32, -52);
      ctx.lineTo(sign * 61, -86);
      ctx.lineTo(sign * 58, -40);
      ctx.closePath();
      ctx.fill();
    };
    drawEar(-1);
    drawEar(1);

    // 蓝灰 → 香槟金 → 奶白 渐层头型
    const headGrad = ctx.createRadialGradient(-8, -32, 10, 0, 4, 88);
    headGrad.addColorStop(0, PALETTE.kittyBlueGray);
    headGrad.addColorStop(0.52, PALETTE.kittyCream);
    headGrad.addColorStop(0.84, PALETTE.kittyWhite);
    headGrad.addColorStop(1, '#eee6da');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 76, 68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.inkBrown;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // 复古浆果红圣诞帽（斜戴在头顶，配暖白毛球）
    ctx.fillStyle = PALETTE.berryRed;
    ctx.beginPath();
    ctx.moveTo(-54, -46);
    ctx.quadraticCurveTo(-8, -148, 72, -108);
    ctx.quadraticCurveTo(44, -64, 48, -46);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.inkBrown;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = PALETTE.paperIvory;
    ctx.beginPath();
    ctx.ellipse(-2, -46, 56, 16, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(76, -106, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 标志性深蓝灰大圆眼（带精致眼线与暖金星光高光）
    const eyeY = pose === 'lookup' ? -10 : -2;
    for (const ex of [-28, 28]) {
      ctx.fillStyle = '#1b2d42';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 17.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.kittyEye;
      ctx.beginPath();
      ctx.arc(ex, eyeY, 14.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#101b29';
      ctx.beginPath();
      ctx.arc(ex, eyeY - (pose === 'lookup' ? 2 : 0), 8.2, 0, Math.PI * 2);
      ctx.fill();

      // 温暖星光眼眸高光
      ctx.fillStyle = '#fff9ec';
      ctx.beginPath();
      ctx.arc(ex - 5, eyeY - 6, 4.6, 0, Math.PI * 2);
      ctx.arc(ex + 4.5, eyeY + 5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 鼻梁一撮柔和雾灰 + 砖粉色小鼻头
    ctx.fillStyle = 'rgba(140, 146, 154, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 11, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.kittyNose;
    ctx.beginPath();
    ctx.moveTo(-8, 13);
    ctx.lineTo(8, 13);
    ctx.lineTo(0, 22);
    ctx.closePath();
    ctx.fill();

    // 小倒 Y 微笑嘴角与纤细白胡须
    ctx.strokeStyle = PALETTE.inkBrown;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.quadraticCurveTo(-7, 32, -16, 28);
    ctx.moveTo(0, 22);
    ctx.quadraticCurveTo(7, 32, 16, 28);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(250, 246, 238, 0.9)';
    ctx.lineWidth = 2.2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 36, 16);
      ctx.lineTo(s * 86, 8);
      ctx.moveTo(s * 38, 25);
      ctx.lineTo(s * 88, 28);
      ctx.stroke();
    }
    ctx.restore();

    // 复古浆果红针织围巾（尾端迎风飘起，带一朵金色小红花刺绣印记！）
    ctx.fillStyle = PALETTE.berryRed;
    ctx.strokeStyle = PALETTE.inkBrown;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -148, 62, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 飘扬的围巾尾端
    ctx.beginPath();
    ctx.moveTo(36, -152);
    ctx.quadraticCurveTo(106, -162, 158, -196);
    ctx.quadraticCurveTo(144, -166, 166, -156);
    ctx.quadraticCurveTo(104, -124, 34, -134);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 围巾一角绣着的小金花印记
    ctx.fillStyle = PALETTE.candleGold;
    const fx = 112;
    const fy = -161;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(a) * 6, fy + Math.sin(a) * 6, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  });
}

/**
 * 创建一个标准双面纸艺立片 Mesh 组（正面 + 微间距背面，确保 360° 环视零穿帮）
 */
export function createDoubleSidedCardMesh(
  width: number,
  height: number,
  frontTex: THREE.Texture,
  backTex: THREE.Texture,
  pivotBottom = true,
  selfGlow = 0,
): THREE.Group {
  const card = new THREE.Group();
  const geo = new THREE.PlaneGeometry(width, height);
  if (pivotBottom) {
    geo.translate(0, height / 2, 0);
  }

  const frontMat = createPaperMaterial({
    color: '#ffffff',
    map: frontTex,
    transparent: true,
    alphaTest: 0.25,
    side: THREE.FrontSide,
    roughness: 0.9,
    ...(selfGlow > 0
      ? {
          emissive: '#fff8ee',
          emissiveMap: frontTex,
          emissiveIntensity: selfGlow,
        }
      : {}),
  });

  const backMat = createPaperMaterial({
    color: '#ffffff',
    map: backTex,
    transparent: true,
    alphaTest: 0.25,
    side: THREE.FrontSide,
    roughness: 0.93,
    ...(selfGlow > 0
      ? {
          emissive: '#fff4e4',
          emissiveMap: backTex,
          emissiveIntensity: selfGlow * 0.45,
        }
      : {}),
  });

  const frontMesh = new THREE.Mesh(geo, frontMat);
  frontMesh.position.z = 0.008;
  frontMesh.castShadow = true;
  frontMesh.receiveShadow = true;

  const backMesh = new THREE.Mesh(geo, backMat);
  backMesh.rotation.y = Math.PI;
  backMesh.position.z = -0.008;
  backMesh.castShadow = true;
  backMesh.receiveShadow = true;

  card.add(frontMesh, backMesh);
  return card;
}
