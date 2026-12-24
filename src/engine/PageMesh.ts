import * as THREE from 'three';
import { isMobileDevice } from './ArtLoader';
import { BOOK } from './BookConstants';
import { createPaperMaterial, PALETTE } from './PaperMaterials';

export interface PageMeshOptions {
  leafIndex: number;
  isFrontCover?: boolean;
  isBackCover?: boolean;
  frontTexture?: THREE.Texture;
  backTexture?: THREE.Texture;
  frontColor?: THREE.ColorRepresentation;
  backColor?: THREE.ColorRepresentation;
  edgeColor?: THREE.ColorRepresentation;
}

/**
 * 柔性弯曲双面卡纸书页：
 * - 铰链位于局部 x = 0（书脊），页身向 +X 延伸至 width
 * - 翻页中段呈现真实纸张弹性弧度 y = A * sin(πt) * sin(πu)，落平时严格归零确保机关贴合
 * - 精确校正背面 (-Y) UV，翻到左页后文字与插画完全正向不镜像
 */
export class PageMesh {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly leafIndex: number;
  readonly isCover: boolean;
  readonly width: number;
  readonly height: number;
  readonly thickness: number;

  private readonly geometry: THREE.BoxGeometry;
  private readonly basePositions: Float32Array;
  private readonly materials: THREE.MeshStandardMaterial[];
  private readonly isMobile = isMobileDevice();
  private lastFlexFactor = -1;

  constructor(options: PageMeshOptions) {
    this.leafIndex = options.leafIndex;
    this.isCover = Boolean(options.isFrontCover || options.isBackCover);
    this.width = this.isCover ? BOOK.PAGE_WIDTH + BOOK.COVER_OVERHANG_X : BOOK.PAGE_WIDTH;
    this.height = this.isCover ? BOOK.PAGE_HEIGHT + BOOK.COVER_OVERHANG_Z * 2 : BOOK.PAGE_HEIGHT;
    this.thickness = this.isCover ? BOOK.COVER_THICKNESS : BOOK.LEAF_THICKNESS;

    // 手机端采用 8 段弯曲分段（顶点数直降 60%，弧度依然柔顺）
    const segX = this.isCover ? 4 : this.isMobile ? 8 : BOOK.PAGE_SEGMENTS_X;
    this.geometry = new THREE.BoxGeometry(this.width, this.thickness, this.height, segX, 1, 1);
    // 将左缘对齐到书脊 x = 0
    this.geometry.translate(this.width / 2, 0, 0);

    // 校正背面 (-Y, materialIndex === 3) 的 UV，使其绕 Z 旋转 π 翻至左页后完全正向
    this.fixBackFaceUVs();

    const posAttr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.basePositions = new Float32Array(posAttr.array.length);
    this.basePositions.set(posAttr.array as Float32Array);

    const edgeColor = options.edgeColor ?? (this.isCover ? PALETTE.midnightIndigo : '#e6dac4');
    const edgeMat = createPaperMaterial({
      color: edgeColor,
      roughness: 0.94,
      normalScale: 0.2,
    });

    const frontMat = createPaperMaterial({
      color: options.frontColor ?? (options.frontTexture ? '#ffffff' : PALETTE.paperIvory),
      map: options.frontTexture,
      roughness: options.isFrontCover ? 0.82 : 0.91,
      normalScale: options.isFrontCover ? 0.45 : 0.3,
    });

    const backMat = createPaperMaterial({
      color: options.backColor ?? (options.backTexture ? '#ffffff' : PALETTE.paperIvory),
      map: options.backTexture,
      roughness: options.isBackCover ? 0.82 : 0.91,
      normalScale: options.isBackCover ? 0.45 : 0.3,
    });

    // BoxGeometry 6 个面顺序：+X, -X, +Y(正面), -Y(背面), +Z, -Z
    this.materials = [edgeMat, edgeMat, frontMat, backMat, edgeMat, edgeMat];
    this.mesh = new THREE.Mesh(this.geometry, this.materials);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.name = `BookLeaf_${this.leafIndex}`;
    this.mesh.userData.leafIndex = this.leafIndex;
    this.mesh.userData.isBookPage = true;

    this.group.add(this.mesh);
  }

  private fixBackFaceUVs(): void {
    const groups = this.geometry.groups;
    const index = this.geometry.getIndex();
    const uvAttr = this.geometry.getAttribute('uv') as THREE.BufferAttribute;
    const backGroup = groups[3];
    if (!backGroup || !index) return;

    const visited = new Set<number>();
    for (let i = backGroup.start; i < backGroup.start + backGroup.count; i++) {
      const vi = index.getX(i);
      if (visited.has(vi)) continue;
      visited.add(vi);
      uvAttr.setXY(vi, 1 - uvAttr.getX(vi), 1 - uvAttr.getY(vi));
    }
    uvAttr.needsUpdate = true;
  }

  setFrontTexture(tex: THREE.Texture): void {
    const mat = this.materials[2];
    mat.map = tex;
    mat.color.set('#ffffff');
    mat.needsUpdate = true;
  }

  setBackTexture(tex: THREE.Texture): void {
    const mat = this.materials[3];
    mat.map = tex;
    mat.color.set('#ffffff');
    mat.needsUpdate = true;
  }

  /**
   * 更新书页的翻页旋转角与柔性弯曲形变
   * @param angleRad 绕书脊 Z 轴的翻页角 ∈ [0, π]
   * @param flexStrength 弯曲系数（硬壳封面极小，内页柔和自然）
   */
  setAngle(angleRad: number, flexStrength = 1): void {
    this.group.rotation.z = angleRad;

    const normT = angleRad / Math.PI;
    const amp = this.isCover ? 0.025 : BOOK.FLEX_AMPLITUDE * flexStrength;
    const flexFactor = Math.sin(normT * Math.PI) * amp;

    if (Math.abs(flexFactor - this.lastFlexFactor) < 0.0004) return;
    this.lastFlexFactor = flexFactor;

    const posAttr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const base = this.basePositions;

    for (let i = 0; i < arr.length; i += 3) {
      const bx = base[i];
      const by = base[i + 1];
      const u = Math.max(0, Math.min(1, bx / this.width));
      // 脊部 u=0 严格固定，中段柔和弓起，外缘柔和回落
      const curve = Math.sin(u * Math.PI) * (0.65 + 0.35 * u);
      arr[i] = bx - Math.abs(flexFactor) * u * u * 0.14;
      arr[i + 1] = by + flexFactor * curve;
    }
    posAttr.needsUpdate = true;
    // 手机端省去翻页每帧全网格三角面法线重算与法线缓冲上传，大幅减轻翻页 CPU/GPU 抖动
    if (!this.isMobile) {
      this.geometry.computeVertexNormals();
    }
  }

  dispose(): void {
    this.geometry.dispose();
    const unique = new Set(this.materials);
    unique.forEach((m) => m.dispose());
  }
}
