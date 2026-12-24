import * as THREE from 'three';
import { SpreadKinematics } from '../spreads/types';
import { BOOK } from './BookConstants';
import { BookStateMachine } from './BookStateMachine';
import { createBackCoverTexture, createFrontCoverTexture } from './CoverArt';
import { PageMesh } from './PageMesh';
import { createPaperMaterial, PALETTE } from './PaperMaterials';

interface LeafFrameState {
  x: number;
  y: number;
  angle: number;
  halfThickness: number;
  flexAmp: number;
  width: number;
}

/**
 * 动态精装书脊与书页堆叠容器：
 * - 根据注册跨页数 N 自动生成 N+1 张物理书页（Leaf 0=封面 .. Leaf N=封底）
 * - 实时更新左右页堆叠厚度、书脊布艺包边以及封面开合时的水平居中滑移
 */
export class BookSpine {
  readonly group = new THREE.Group();
  readonly leaves: PageMesh[] = [];
  readonly spreadAnchors: THREE.Group[] = [];

  private readonly leafStates: LeafFrameState[] = [];
  private readonly spineMesh: THREE.Mesh;
  private readonly ribbonMesh: THREE.Mesh;
  private readonly coverFrontTex: THREE.CanvasTexture;
  private readonly coverBackTex: THREE.CanvasTexture;
  private readonly spreadCount: number;
  private readonly totalStackHeight: number;

  constructor(spreadCount: number) {
    this.spreadCount = spreadCount;
    this.group.name = 'BookSpineRoot';

    this.coverFrontTex = createFrontCoverTexture();
    this.coverBackTex = createBackCoverTexture();

    const leafCount = spreadCount + 1;
    this.totalStackHeight =
      BOOK.COVER_THICKNESS * 2 + Math.max(1, leafCount - 2) * BOOK.LEAF_THICKNESS + 0.04;

    // 1. 生成 N+1 张物理双面书页
    for (let i = 0; i < leafCount; i++) {
      const isFrontCover = i === 0;
      const isBackCover = i === leafCount - 1;
      const leaf = new PageMesh({
        leafIndex: i,
        isFrontCover,
        isBackCover,
        frontTexture: isFrontCover ? this.coverFrontTex : undefined,
        backTexture: isBackCover ? this.coverBackTex : undefined,
        edgeColor: isFrontCover || isBackCover ? '#d8ccb7' : '#e8decb',
      });
      this.leaves.push(leaf);
      this.leafStates.push({
        x: 0,
        y: BOOK.COVER_THICKNESS * 0.5,
        angle: 0,
        halfThickness: leaf.thickness * 0.5,
        flexAmp: 0,
        width: leaf.width,
      });
      this.group.add(leaf.group);
    }

    // 2. 为每个跨页准备专属定位锚点（精确贴在左右两页交界脊线上）
    for (let s = 0; s < spreadCount; s++) {
      const anchor = new THREE.Group();
      anchor.name = `SpreadAnchor_${s}`;
      this.spreadAnchors.push(anchor);
      this.group.add(anchor);
    }

    // 3. 复古浆果红布艺精装圆脊（与水彩米白封面、红围巾小红花绝配！）
    const spineGeo = new THREE.CylinderGeometry(
      this.totalStackHeight * 0.52,
      this.totalStackHeight * 0.52,
      BOOK.PAGE_HEIGHT + BOOK.COVER_OVERHANG_Z * 2,
      16,
      1,
      false,
      Math.PI * 0.5,
      Math.PI,
    );
    spineGeo.rotateX(Math.PI / 2);
    const spineMat = createPaperMaterial({
      color: PALETTE.berryRed,
      roughness: 0.86,
      normalScale: 0.45,
    });
    this.spineMesh = new THREE.Mesh(spineGeo, spineMat);
    this.spineMesh.position.set(0, this.totalStackHeight * 0.48, 0);
    this.spineMesh.castShadow = true;
    this.spineMesh.receiveShadow = true;
    this.group.add(this.spineMesh);

    // 4. 复古浆果红丝带书签（从书脊底缘自然垂出，绝不在翻开的中缝里露头！）
    const ribbonGeo = new THREE.PlaneGeometry(0.24, 0.88);
    ribbonGeo.rotateX(-Math.PI / 2);
    ribbonGeo.translate(0, 0, 0.44);
    const ribbonMat = createPaperMaterial({
      color: PALETTE.berryRed,
      side: THREE.DoubleSide,
      roughness: 0.88,
    });
    this.ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    this.ribbonMesh.position.set(0.05, 0.008, BOOK.PAGE_HEIGHT * 0.5 + 0.02);
    this.ribbonMesh.rotation.y = 0.09;
    this.ribbonMesh.castShadow = true;
    this.group.add(this.ribbonMesh);
  }

  /**
   * 为第 s 个跨页绑定左右底页水彩贴图：
   * - 左页位于 Leaf s 的背面 (-Y)
   * - 右页位于 Leaf s+1 的正面 (+Y)
   */
  setSpreadPageTextures(spreadIndex: number, leftTex: THREE.Texture, rightTex: THREE.Texture): void {
    const leftLeaf = this.leaves[spreadIndex];
    const rightLeaf = this.leaves[spreadIndex + 1];
    if (leftLeaf) leftLeaf.setBackTexture(leftTex);
    if (rightLeaf) rightLeaf.setFrontTexture(rightTex);
  }

  /**
   * 根据状态机连续进度更新全部书页旋转角、真实堆叠高度、书脊与居中滑移
   */
  update(state: BookStateMachine): void {
    const leafCount = this.leaves.length;
    const progress = state.progress;

    // 封面合拢时向右居中、摊开时居中、封底合拢时向左居中
    const openRight = Math.min(1, Math.max(0, progress));
    const closeLeft = Math.min(1, Math.max(0, progress - this.spreadCount));
    const centerOffsetX = (-BOOK.PAGE_WIDTH * 0.5) * (1 - openRight) + (BOOK.PAGE_WIDTH * 0.5) * closeLeft;
    this.group.position.x = centerOffsetX;

    // 逐页计算物理堆叠高度（绝无 Z-fighting）与角度，并记录每页精确姿态供机关原语紧贴内表面
    for (let i = 0; i < leafCount; i++) {
      const leaf = this.leaves[i];
      const angle = state.getLeafAngle(i);
      const t = angle / Math.PI;

      // 在右叠时的高度：Leaf 0 最高，Leaf N 最底
      const rightY =
        BOOK.COVER_THICKNESS * 0.5 +
        (leafCount - 1 - i) * BOOK.LEAF_THICKNESS +
        (i === 0 ? BOOK.COVER_THICKNESS * 0.45 : 0);

      // 在左叠时的高度：Leaf N 最高，Leaf 0 最底
      const leftY =
        BOOK.COVER_THICKNESS * 0.5 +
        i * BOOK.LEAF_THICKNESS +
        (i === leafCount - 1 ? BOOK.COVER_THICKNESS * 0.45 : 0);

      // 翻动中段微微抬离脊线形成自然折页弧
      const lift = Math.sin(t * Math.PI) * 0.055;
      const y = rightY * (1 - t) + leftY * t + lift;

      // 书脊处极细腻的 X 折缝偏移（收窄至 0.010，摊开后左右页紧实相接，告别明显灰缝！）
      const spineSpreadX = (0.5 - t) * 0.01;
      leaf.group.position.set(spineSpreadX, y, 0);
      leaf.setAngle(angle, 1.0);

      const amp = leaf.isCover ? 0.025 : BOOK.FLEX_AMPLITUDE;
      const st = this.leafStates[i];
      st.x = spineSpreadX;
      st.y = y;
      st.angle = angle;
      st.flexAmp = Math.sin(t * Math.PI) * amp;
    }

    // 跨页锚点保持于书脊局部原点 (0,0,0)，每个原语按所属书页真实位置与半厚精确贴合内表面
    for (let s = 0; s < this.spreadCount; s++) {
      this.spreadAnchors[s].position.set(0, 0, 0);
    }

    // 精装红布圆脊：合书时饱满包覆书脊外缘，摊开成跨页时自然退到书页底面之下，绝不在雪地中缝露出红条！
    const spineOpen = openRight * (1 - closeLeft);
    this.spineMesh.position.y = THREE.MathUtils.lerp(this.totalStackHeight * 0.48, 0.012, spineOpen);
    this.spineMesh.scale.y = Math.max(0.08, 1 - 0.86 * spineOpen);
    this.spineMesh.visible = spineOpen < 0.94;
  }

  /**
   * 汇总第 spreadIndex 跨页的完整运动学与左右书页精确几何姿态
   */
  getSpreadKinematics(state: BookStateMachine, spreadIndex: number): SpreadKinematics {
    const base = state.getSpreadKinematics(spreadIndex);
    const left = this.leafStates[spreadIndex];
    const right = this.leafStates[spreadIndex + 1];

    // 计算左右两页脊线内表面的真实交界点
    const pxL = left.x + Math.sin(base.leftAngle) * left.halfThickness;
    const pyL = left.y - Math.cos(base.leftAngle) * left.halfThickness;
    const pxR = right.x - Math.sin(base.rightAngle) * right.halfThickness;
    const pyR = right.y + Math.cos(base.rightAngle) * right.halfThickness;

    const midX = (pxL + pxR) * 0.5;
    const midY = (pyL + pyR) * 0.5;
    // 摊开时稳稳贴合较高页上表面（防旋转木马底座半埋左堆），合书时过渡到两内页夹缝中点
    const openBlend = THREE.MathUtils.smoothstep(base.openProgress, 0.32, 0.92);
    const bisectorX = midX * (1 - openBlend);
    const bisectorY = THREE.MathUtils.lerp(midY, Math.max(pyL, pyR), openBlend);

    return {
      ...base,
      leftLeafX: left.x,
      leftLeafY: left.y,
      leftLeafHalfThick: left.halfThickness,
      leftLeafFlex: left.flexAmp,
      leftLeafWidth: left.width,
      rightLeafX: right.x,
      rightLeafY: right.y,
      rightLeafHalfThick: right.halfThickness,
      rightLeafFlex: right.flexAmp,
      rightLeafWidth: right.width,
      bisectorX,
      bisectorY,
    };
  }

  getPageMeshes(): THREE.Object3D[] {
    return this.leaves.map((l) => l.mesh);
  }

  dispose(): void {
    this.leaves.forEach((l) => l.dispose());
    this.spineMesh.geometry.dispose();
    (this.spineMesh.material as THREE.Material).dispose();
    this.ribbonMesh.geometry.dispose();
    (this.ribbonMesh.material as THREE.Material).dispose();
    this.coverFrontTex.dispose();
    this.coverBackTex.dispose();
  }
}
