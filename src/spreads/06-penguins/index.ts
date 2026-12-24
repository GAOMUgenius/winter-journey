import * as THREE from 'three';
import { createPaintedPageTexture, loadDieCutPair, loadWatercolorTexture } from '../../engine/ArtLoader';
import { InteractiveWidget } from '../../engine/InputArbiter';
import { PALETTE } from '../../engine/PaperMaterials';
import { LayerCard } from '../../primitives/LayerCard';
import { ParallelFoldGift } from '../../primitives/ParallelFold';
import { PopUpPrimitive } from '../../primitives/PopUpPrimitive';
import { SwayingStarCard } from '../../primitives/SwayingStarCard';
import { SpreadBuildContext, SpreadDefinition, SpreadInstance, SpreadKinematics } from '../types';

export const penguinsSpread: SpreadDefinition = {
  id: '06-penguins',
  chapterNumber: 6,
  title: { zh: '企鹅的圣诞礼物', en: 'Christmas Gifts with Penguins' },
  caption: {
    zh: '在冰雪闪耀的极地冰原，小红花与企鹅们一起交换了圣诞礼物。',
    en: 'Across the sparkling polar icefield, Xiaohonghua exchanged Christmas gifts together with the penguins.',
  },
  widgetTip: {
    zh: '点击小红花或小企鹅一起互换圣诞礼物；轻点前方红色 3D 礼盒还能掀盖拆惊喜！',
    en: 'Tap Xiaohonghua or the penguins to exchange gifts, or open the red 3D gift box!',
  },
  theme: {
    ambientColor: '#9fb4cf',
    keyLightColor: '#cddcf0',
    keyLightIntensity: 0.96,
    accentGlowColor: '#ffdc96',
    skyTint: '#c5cfde',
    snowDensity: 1.05,
    primaryLight: { color: '#ffdc96', intensity: 5.2, position: [-1.4, 2.0, 0.4], distance: 9.4 },
    secondaryLight: { color: '#bce4ff', intensity: 4.8, position: [1.8, 2.4, 0.7], distance: 9.6 },
    fairyBrightness: 0.56,
  },
  cameraPreset: {
    azimuthDeg: 3,
    polarDeg: 66,
    distance: 11.4,
    targetOffset: [0, 1.12, 0.34],
  },
  audioMotif: 'penguins',

  build(ctx: SpreadBuildContext): SpreadInstance {
    const group = new THREE.Group();
    group.name = 'Spread_06_Penguins';

    const leftPageTexture = createPaintedPageTexture('/assets/spreads/06-penguins/left.webp', (c, _w, h) => {
      c.fillStyle = 'rgba(74, 67, 61, 0.58)';
      c.font = 'italic 28px "Cormorant Garamond", serif';
      c.fillText('Chapter VI · Penguin Gift Exchange', 72, h - 48);
    });
    const rightPageTexture = createPaintedPageTexture('/assets/spreads/06-penguins/right.webp');

    const primitives: PopUpPrimitive[] = [];
    const widgets: InteractiveWidget[] = [];

    // 1. 左后温馨手绘雪屋与透空冰拱（724x434 原比例 1.668）
    const iglooTex = loadDieCutPair('/assets/props/penguin-igloo');
    const cardIgloo = new LayerCard({
      name: 'PolarSnowIgloo',
      pageSide: 'left',
      x: -1.96,
      z: -1.04,
      width: 3.35,
      height: 3.35 / 1.668, // ~2.01
      frontTex: iglooTex.front,
      backTex: iglooTex.back,
      yawRad: 0.14,
      stackLayer: 1,
      glowHalos: [{ nx: 0.01, ny: 0.37, size: 1.32, color: '#ffd37d', opacity: 0.56 }],
    });

    // 2. 前景左中：捧着红丝带圣诞礼盒递出的小红花（506x603 原比例 0.839）
    const kittyTex = loadDieCutPair('/assets/kitty/gift');
    const cardKitty = new LayerCard({
      name: 'XiaohonghuaGift',
      pageSide: 'left',
      x: -1.02,
      z: 0.82,
      width: 1.52,
      height: 1.52 / 0.839, // ~1.81
      frontTex: kittyTex.front,
      backTex: kittyTex.back,
      yawRad: 0.2,
      stackLayer: 4,
      swayAmplitude: 0.02,
      selfGlow: 0.42,
    });

    // 3. 前景右中：三只围着围巾毛帽、抱着圣诞礼物的可爱小企鹅（598x512 原比例 1.168）
    const penguinsTex = loadDieCutPair('/assets/props/penguins-group');
    const cardPenguins = new LayerCard({
      name: 'ChristmasPenguinsTrio',
      pageSide: 'right',
      x: 1.32,
      z: 0.68,
      width: 2.38,
      height: 2.38 / 1.168, // ~2.04
      frontTex: penguinsTex.front,
      backTex: penguinsTex.back,
      yawRad: -0.2,
      stackLayer: 4,
      swayAmplitude: 0.018,
      selfGlow: 0.46,
    });

    // 4. 三只 3D 平行折圣诞礼盒（中央前方红礼盒可点击掀盖蹦出金铃铛！）
    const giftCenter = new ParallelFoldGift({
      name: 'PenguinExchangeGiftMain',
      pageSide: 'right',
      x: 0.52,
      z: 1.58,
      size: [0.76, 0.56, 0.72],
      boxColor: PALETTE.berryRed,
      ribbonColor: PALETTE.candleGold,
      yawRad: -0.18,
      hasLiftLid: true,
    });
    const giftLeft = new ParallelFoldGift({
      name: 'PenguinGiftLeft',
      pageSide: 'left',
      x: -2.42,
      z: 1.12,
      size: [0.64, 0.48, 0.6],
      boxColor: PALETTE.pineGreen,
      ribbonColor: PALETTE.paperIvory,
      yawRad: 0.3,
    });
    const giftRight = new ParallelFoldGift({
      name: 'PenguinGiftRight',
      pageSide: 'right',
      x: 2.74,
      z: 1.24,
      size: [0.62, 0.46, 0.58],
      boxColor: PALETTE.candleGold,
      ribbonColor: PALETTE.berryRed,
      yawRad: -0.34,
    });

    // 5. 极地背景雪丘、覆雪松树、悬星云朵与摇曳星星
    const hillTex = loadDieCutPair('/assets/props/snow-hill');
    const hillR = new LayerCard({
      name: 'PolarHillR',
      pageSide: 'right',
      x: 1.88,
      z: -1.08,
      width: 3.15,
      height: 1.46,
      frontTex: hillTex.front,
      backTex: hillTex.back,
      yawRad: -0.16,
      stackLayer: 0,
    });

    const pineTex = loadDieCutPair('/assets/props/pine-tree');
    const pineL = new LayerCard({
      name: 'PolarPineL',
      pageSide: 'left',
      x: -3.38,
      z: 0.35,
      width: 1.1,
      height: 1.52,
      frontTex: pineTex.front,
      backTex: pineTex.back,
      yawRad: 0.3,
      stackLayer: 2,
    });
    const pineR1 = new LayerCard({
      name: 'PolarPineR1',
      pageSide: 'right',
      x: 3.36,
      z: -0.82,
      width: 1.32,
      height: 1.82,
      frontTex: pineTex.front,
      backTex: pineTex.back,
      yawRad: -0.24,
      stackLayer: 1,
    });
    const pineR2 = new LayerCard({
      name: 'PolarPineR2',
      pageSide: 'right',
      x: 3.35,
      z: 0.52,
      width: 1.02,
      height: 1.4,
      frontTex: pineTex.front,
      backTex: pineTex.back,
      yawRad: -0.32,
      stackLayer: 3,
    });

    const cloudTex = loadDieCutPair('/assets/props/star-cloud');
    const cloudR = new LayerCard({
      name: 'PolarCloudR',
      pageSide: 'right',
      x: 1.55,
      z: -1.48,
      width: 1.34,
      height: 1.06,
      frontTex: cloudTex.front,
      backTex: cloudTex.back,
      yawRad: -0.14,
      stackLayer: 0,
      swayAmplitude: 0.022,
    });

    const starL = new SwayingStarCard({
      name: 'PolarStarL',
      pageSide: 'left',
      x: -3.18,
      z: -0.86,
      stalkHeight: 2.38,
      stalkWidth: 0.056,
      starSize: 0.78,
      starTexture: loadWatercolorTexture('/assets/props/star-topper.front.webp'),
      yawRad: 0.24,
      swaySpeed: 0.85,
      swayAmplitude: 0.068,
      swayPhase: 0.9,
      stackLayer: 4,
    });
    const starR = new SwayingStarCard({
      name: 'PolarStarR',
      pageSide: 'right',
      x: 2.88,
      z: -0.18,
      stalkHeight: 2.34,
      stalkWidth: 0.056,
      starSize: 0.8,
      starTexture: loadWatercolorTexture('/assets/props/star-four.front.webp'),
      yawRad: -0.22,
      swaySpeed: 0.78,
      swayAmplitude: 0.068,
      swayPhase: 3.1,
      stackLayer: 4,
    });

    for (const item of [
      cardIgloo,
      cardKitty,
      cardPenguins,
      giftCenter,
      giftLeft,
      giftRight,
      hillR,
      pineL,
      pineR1,
      pineR2,
      cloudR,
      starL,
      starR,
    ]) {
      primitives.push(item);
      group.add(item.group);
    }

    const triggerGiftExchange = () => {
      cardKitty.hop();
      cardPenguins.hop();
      starL.nudge();
      starR.nudge();
      ctx.bus.playChime(4);
      window.setTimeout(() => ctx.bus.playChime(6), 140);
      ctx.bus.celebrate(0.8);
      ctx.bus.showToast(
        '原来和伙伴互相递出圣诞礼物，哪怕只在想象里，也会觉得手心暖暖的',
        'Even if only in its dreams, exchanging gifts with friends made its little paws feel warm.',
      );
    };

    widgets.push(
      {
        id: 'penguins-kitty',
        hitObject: cardKitty.hitMesh,
        cursor: 'pointer',
        onClick: triggerGiftExchange,
      },
      {
        id: 'penguins-trio',
        hitObject: cardPenguins.hitMesh,
        cursor: 'pointer',
        onClick: triggerGiftExchange,
      },
      {
        id: 'penguins-gift-box',
        hitObject: giftCenter.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          const opened = giftCenter.toggleLid();
          ctx.bus.playChime(opened ? 5 : 2);
          if (opened) {
            cardPenguins.hop();
            ctx.bus.celebrate(0.55);
            ctx.bus.showToast(
              '礼盒悄悄打开——里面装着他想象过无数次的星星糖果与金铃铛',
              'Inside the little box are the starry treats and golden bell he imagined so many times.',
            );
          }
        },
      },
      {
        id: 'penguins-igloo',
        hitObject: cardIgloo.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          cardIgloo.hop();
          ctx.bus.playChime(2);
          ctx.bus.celebrate(0.35);
        },
      },
      {
        id: 'penguins-star-l',
        hitObject: starL.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          starL.nudge();
          ctx.bus.playChime(5);
        },
      },
      {
        id: 'penguins-star-r',
        hitObject: starR.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          starR.nudge();
          ctx.bus.playChime(7);
        },
      },
    );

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
        triggerGiftExchange();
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
