import * as THREE from 'three';
import { createPaintedPageTexture, loadDieCutPair, loadWatercolorTexture } from '../../engine/ArtLoader';
import { InteractiveWidget } from '../../engine/InputArbiter';
import { PALETTE } from '../../engine/PaperMaterials';
import { LayerCard } from '../../primitives/LayerCard';
import { ParallelFoldGift } from '../../primitives/ParallelFold';
import { PopUpPrimitive } from '../../primitives/PopUpPrimitive';
import { StarTreeMechanism } from '../../primitives/StarTree';
import { SwayingStarCard } from '../../primitives/SwayingStarCard';
import { SpreadBuildContext, SpreadDefinition, SpreadInstance, SpreadKinematics } from '../types';

const WISH_TAGS = [
  { zh: '小红花把所有攒下来的星光，都悄悄挂在了这棵树上', en: 'Xiaohonghua hung every star he ever dreamed of upon this paper tree.' },
  { zh: '就算外面的雪下了一整夜，这棵树也一直为你亮着', en: 'Even if snow falls all night outside, this tree stays lit for you.' },
  { zh: '每一枚彩球里，都藏着一句他没说出口的“圣诞快乐”', en: 'Inside every ornament hides an unspoken Merry Christmas.' },
  { zh: '愿这片纸页里的星海，能替他陪你度过最长的冬夜', en: 'May this paper sky of stars keep you company through the longest winter night.' },
];

export const treeSpread: SpreadDefinition = {
  id: '04-tree',
  chapterNumber: 8,
  title: { zh: '立起来的圣诞树', en: 'The Pop-Up Christmas Tree' },
  caption: {
    zh: '圣诞夜，小红花把所有向往过的星光都折进纸里，汇聚成一棵为你亮起的圣诞树。',
    en: 'On Christmas Eve, Xiaohonghua folded every star he ever longed for into one Christmas tree glowing just for you.',
  },
  widgetTip: {
    zh: '点击树顶金色大星点亮整棵圣诞树；轻点树上彩球听风铃祝福，或掀开树前红礼盒！',
    en: 'Click the golden star topper to illuminate the tree, tap ornaments for wishes, or open the red gift box!',
  },
  theme: {
    ambientColor: '#9fb4cf',
    keyLightColor: '#cddcf0',
    keyLightIntensity: 0.96,
    accentGlowColor: '#ffd77d',
    skyTint: '#c5cfde',
    snowDensity: 1.3,
    primaryLight: { color: '#ffd77d', intensity: 5.2, position: [0.0, 3.15, 1.45], distance: 11.4 },
    secondaryLight: { color: '#ffbe68', intensity: 3.6, position: [-1.9, 2.2, 1.1], distance: 9.6 },
    fairyBrightness: 0.72,
  },
  cameraPreset: {
    azimuthDeg: 0,
    polarDeg: 70,
    distance: 12.1,
    targetOffset: [0, 1.62, 0.32],
  },
  audioMotif: 'tree',

  build(ctx: SpreadBuildContext): SpreadInstance {
    const group = new THREE.Group();
    group.name = 'Spread_04_Tree';

    const leftPageTexture = createPaintedPageTexture('/assets/spreads/04-tree/left.webp', (c, _w, h) => {
      c.fillStyle = 'rgba(74, 67, 61, 0.58)';
      c.font = 'italic 28px "Cormorant Garamond", serif';
      c.fillText('Finale · The Pop-Up Christmas Tree', 72, h - 48);
    });

    const rightPageTexture = createPaintedPageTexture('/assets/spreads/04-tree/right.webp');

    const primitives: PopUpPrimitive[] = [];
    const widgets: InteractiveWidget[] = [];

    // 1. 放大版压轴旗舰机关：宏伟 8 叶星形折叠 360° 手绘水彩圣诞树！
    const starTree = new StarTreeMechanism();
    primitives.push(starTree);
    group.add(starTree.group);

    // 2. 树脚四周丰盛的 6 个平行折 3D 水彩圣诞礼盒（前右红礼盒支持点击掀盖蹦出金铃铛！）
    const giftFrontRight = new ParallelFoldGift({
      name: 'GiftFrontRight',
      pageSide: 'right',
      x: 2.46,
      z: 1.52,
      size: [0.84, 0.64, 0.78],
      boxColor: PALETTE.berryRed,
      ribbonColor: PALETTE.candleGold,
      yawRad: -0.22,
      hasLiftLid: true,
    });
    const giftBackLeft = new ParallelFoldGift({
      name: 'GiftBackLeft',
      pageSide: 'left',
      x: -1.85,
      z: -0.92,
      size: [0.74, 0.58, 0.72],
      boxColor: PALETTE.pineGreen,
      ribbonColor: PALETTE.paperIvory,
      yawRad: 0.35,
    });
    const giftFrontLeft = new ParallelFoldGift({
      name: 'GiftFrontLeft',
      pageSide: 'left',
      x: -2.18,
      z: 0.92,
      size: [0.68, 0.48, 0.62],
      boxColor: PALETTE.candleGold,
      ribbonColor: PALETTE.berryRed,
      yawRad: 0.18,
    });
    const giftBackRight = new ParallelFoldGift({
      name: 'GiftBackRight',
      pageSide: 'right',
      x: 2.38,
      z: -0.96,
      size: [0.66, 0.54, 0.64],
      boxColor: PALETTE.midnightIndigo,
      ribbonColor: PALETTE.candleGold,
      yawRad: -0.4,
    });
    const giftExtraLeft = new ParallelFoldGift({
      name: 'GiftExtraLeft',
      pageSide: 'left',
      x: -2.62,
      z: 0.32,
      size: [0.54, 0.42, 0.52],
      boxColor: PALETTE.berryRed,
      ribbonColor: PALETTE.paperIvory,
      yawRad: 0.42,
    });
    const giftExtraRight = new ParallelFoldGift({
      name: 'GiftExtraRight',
      pageSide: 'right',
      x: 3.3,
      z: 1.32,
      size: [0.56, 0.44, 0.54],
      boxColor: PALETTE.candleGold,
      ribbonColor: PALETTE.pineGreen,
      yawRad: -0.32,
    });

    for (const g of [
      giftFrontRight,
      giftBackLeft,
      giftFrontLeft,
      giftBackRight,
      giftExtraLeft,
      giftExtraRight,
    ]) {
      primitives.push(g);
      group.add(g.group);
    }

    // 3. 显著放大的压轴主角：树下捧着发光小金星许愿的小红花（410x646 原比例 0.635）
    const kittyTex = loadDieCutPair('/assets/kitty/wish');
    const kittyFinale = new LayerCard({
      name: 'XiaohonghuaUnderTree',
      pageSide: 'left',
      x: -1.24,
      z: 1.58,
      width: 1.16,
      height: 1.82,
      frontTex: kittyTex.front,
      backTex: kittyTex.back,
      yawRad: 0.28,
      stackLayer: 4,
      swayAmplitude: 0.02,
      selfGlow: 0.44,
    });

    // 4. 红围巾小麋鹿陪伴在圣诞树右侧仰望灯光！（与右路灯、礼盒错开呼应小红花）
    const reindeerTex = loadDieCutPair('/assets/props/reindeer');
    const reindeerFinale = new LayerCard({
      name: 'TreeReindeer',
      pageSide: 'right',
      x: 1.76,
      z: 0.98,
      width: 1.06,
      height: 1.78,
      frontTex: reindeerTex.front,
      backTex: reindeerTex.back,
      yawRad: -0.3,
      stackLayer: 3,
      swayAmplitude: 0.016,
    });

    // 5. 左右对称手绘复古暖光路灯 + 小望远镜星灯
    const lampLTex = loadDieCutPair('/assets/props/street-lamp');
    const lampRTex = loadDieCutPair('/assets/props/street-lamp');
    const lampL = new LayerCard({
      name: 'TreeLampLeft',
      pageSide: 'left',
      x: -2.92,
      z: -0.58,
      width: 0.68,
      height: 2.16,
      frontTex: lampLTex.front,
      backTex: lampLTex.back,
      yawRad: 0.28,
      stackLayer: 1,
      glowHalos: [{ nx: 0, ny: 0.77, size: 1.04, color: '#ffd480', opacity: 0.66 }],
    });
    const lampR = new LayerCard({
      name: 'TreeLampRight',
      pageSide: 'right',
      x: 3.12,
      z: -0.45,
      width: 0.68,
      height: 2.16,
      frontTex: lampRTex.front,
      backTex: lampRTex.back,
      yawRad: -0.28,
      stackLayer: 1,
      glowHalos: [{ nx: 0, ny: 0.77, size: 1.04, color: '#ffd480', opacity: 0.66 }],
    });

    const scopeTex = loadDieCutPair('/assets/props/telescope-lantern');
    const scopeL = new LayerCard({
      name: 'TreeLanternLeft',
      pageSide: 'left',
      x: -3.34,
      z: 1.38,
      width: 1.02,
      height: 1.01,
      frontTex: scopeTex.front,
      backTex: scopeTex.back,
      yawRad: 0.34,
      stackLayer: 3,
      glowHalos: [{ nx: 0.14, ny: 0.22, size: 0.62, color: '#ffd178', opacity: 0.5 }],
    });

    // 6. 四棵远景手绘覆雪冷松树衬托中央巨型圣诞树
    const pineSpecs = [
      { side: 'left' as const, x: -3.48, z: -1.18, w: 1.48, h: 2.04, yaw: 0.22, layer: 0 },
      { side: 'left' as const, x: -3.52, z: 0.32, w: 1.12, h: 1.54, yaw: 0.32, layer: 1 },
      { side: 'right' as const, x: 3.48, z: -1.18, w: 1.48, h: 2.04, yaw: -0.22, layer: 0 },
      { side: 'right' as const, x: 3.48, z: 0.45, w: 1.12, h: 1.54, yaw: -0.32, layer: 1 },
    ];
    for (let i = 0; i < pineSpecs.length; i++) {
      const p = pineSpecs[i];
      const tex = loadDieCutPair('/assets/props/pine-tree');
      const card = new LayerCard({
        name: `FinalePine_${i}`,
        pageSide: p.side,
        x: p.x,
        z: p.z,
        width: p.w,
        height: p.h,
        frontTex: tex.front,
        backTex: tex.back,
        yawRad: p.yaw,
        stackLayer: p.layer,
      });
      primitives.push(card);
      group.add(card.group);
    }

    // 7. 四枚大号摇曳手绘水彩金星 + 悬星软云朵点缀终章星光夜空！
    const finaleStars: SwayingStarCard[] = [];
    const starSpecs = [
      { name: 'FinaleStarL1', side: 'left' as const, x: -2.25, z: -1.45, h: 3.05, sz: 0.86, asset: '/assets/props/star-four.front.webp', yaw: 0.2, phase: 0.3 },
      { name: 'FinaleStarL2', side: 'left' as const, x: -3.22, z: -0.78, h: 2.3, sz: 0.72, asset: '/assets/props/star-topper.front.webp', yaw: 0.3, phase: 1.8 },
      { name: 'FinaleStarR1', side: 'right' as const, x: 2.28, z: -1.45, h: 3.05, sz: 0.86, asset: '/assets/props/star-four.front.webp', yaw: -0.2, phase: 3.1 },
      { name: 'FinaleStarR2', side: 'right' as const, x: 3.22, z: -0.78, h: 2.3, sz: 0.72, asset: '/assets/props/star-topper.front.webp', yaw: -0.3, phase: 4.4 },
    ];
    for (const sp of starSpecs) {
      const sc = new SwayingStarCard({
        name: sp.name,
        pageSide: sp.side,
        x: sp.x,
        z: sp.z,
        stalkHeight: sp.h,
        stalkWidth: 0.056,
        starSize: sp.sz,
        starTexture: loadWatercolorTexture(sp.asset),
        yawRad: sp.yaw,
        swaySpeed: 0.82,
        swayAmplitude: 0.068,
        swayPhase: sp.phase,
        stackLayer: 4,
      });
      finaleStars.push(sc);
      primitives.push(sc);
      group.add(sc.group);
    }

    const cloudLTex = loadDieCutPair('/assets/props/star-cloud');
    const cloudRTex = loadDieCutPair('/assets/props/star-cloud');
    const cloudL = new LayerCard({
      name: 'FinaleCloudL',
      pageSide: 'left',
      x: -1.55,
      z: -1.52,
      width: 1.25,
      height: 0.99,
      frontTex: cloudLTex.front,
      backTex: cloudLTex.back,
      yawRad: 0.14,
      stackLayer: 0,
      swayAmplitude: 0.02,
    });
    const cloudR = new LayerCard({
      name: 'FinaleCloudR',
      pageSide: 'right',
      x: 1.55,
      z: -1.52,
      width: 1.25,
      height: 0.99,
      frontTex: cloudRTex.front,
      backTex: cloudRTex.back,
      yawRad: -0.14,
      stackLayer: 0,
      swayAmplitude: 0.02,
    });

    for (const item of [kittyFinale, reindeerFinale, lampL, lampR, scopeL, cloudL, cloudR]) {
      primitives.push(item);
      group.add(item.group);
    }

    // 8. 注册页内交互机关：树顶大星点亮仪式 + 8 枚风铃挂饰 + 掀盖红礼盒！
    const triggerTreeLight = () => {
      const lit = starTree.toggleTreeLights();
      if (lit) {
        finaleStars.forEach((s) => s.nudge());
        ctx.bus.playChime(0);
        window.setTimeout(() => ctx.bus.playChime(2), 140);
        window.setTimeout(() => ctx.bus.playChime(4), 280);
        window.setTimeout(() => ctx.bus.playChime(7), 440);
        ctx.bus.celebrate(1.6);
        ctx.bus.showToast(
          '✦ 梦里最亮的那棵圣诞树点亮了！再往后翻一页，看看圣诞夜的尾声吧',
          '✦ The brightest tree of its dream is lit—turn one more page for the quiet epilogue.',
        );
      } else {
        ctx.bus.playChime(2);
      }
    };

    widgets.push({
      id: 'tree-star-topper',
      hitObject: starTree.starTopperHit,
      cursor: 'pointer',
      onClick: triggerTreeLight,
    });

    for (const { mesh, index } of starTree.ornamentHitMeshes) {
      widgets.push({
        id: `tree-ornament-${index}`,
        hitObject: mesh,
        cursor: 'pointer',
        onClick: () => {
          starTree.pulseOrnament(index);
          starTree.lightUpTree();
          ctx.bus.playChime(index % 8);
          ctx.bus.celebrate(0.45);
          const wish = WISH_TAGS[index % WISH_TAGS.length];
          ctx.bus.showToast(wish.zh, wish.en);
        },
      });
    }

    widgets.push(
      {
        id: 'gift-box-flap',
        hitObject: giftFrontRight.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          const opened = giftFrontRight.toggleLid();
          ctx.bus.playChime(opened ? 5 : 1);
          if (opened) {
            ctx.bus.celebrate(0.5);
            ctx.bus.showToast(
              '礼盒里藏着一枚小小的金铃铛，是他留给翻书人的圣诞回响',
              'A tiny golden bell rests inside—his quiet Christmas echo left for you.',
            );
          }
        },
      },
      {
        id: 'finale-kitty-wish',
        hitObject: kittyFinale.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          kittyFinale.hop();
          starTree.lightUpTree();
          finaleStars.forEach((s) => s.nudge());
          ctx.bus.playChime(4);
          ctx.bus.celebrate(0.8);
          ctx.bus.showToast(
            '小红花捧紧怀里的金星星，在最热闹的梦里悄悄为你许愿',
            'Xiaohonghua hugged its golden star tight, making a quiet wish for you inside the dream.',
          );
        },
      },
      {
        id: 'finale-reindeer',
        hitObject: reindeerFinale.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          reindeerFinale.hop();
          ctx.bus.playChime(3);
        },
      },
    );

    for (let i = 0; i < finaleStars.length; i++) {
      const fs = finaleStars[i];
      widgets.push({
        id: `finale-star-${i}`,
        hitObject: fs.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          fs.nudge();
          ctx.bus.playChime(i + 4);
          ctx.bus.celebrate(0.3);
        },
      });
    }

    return {
      group,
      leftPageTexture,
      rightPageTexture,
      primitives,
      widgets,
      update(kin: SpreadKinematics, dt: number, elapsed: number) {
        for (const prim of primitives) {
          prim.updateFold(kin, dt, elapsed);
        }
      },
      triggerPrimaryAction() {
        triggerTreeLight();
      },
      setXRayMode(enabled: boolean) {
        primitives.forEach((p) => p.setXRayMode(enabled));
      },
      dispose() {
        primitives.forEach((p) => p.dispose());
        leftPageTexture.dispose();
        rightPageTexture.dispose();
      },
    };
  },
};
