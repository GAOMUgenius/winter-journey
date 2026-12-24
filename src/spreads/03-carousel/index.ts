import * as THREE from 'three';
import { createPaintedPageTexture, loadDieCutPair, loadWatercolorTexture } from '../../engine/ArtLoader';
import { PALETTE } from '../../engine/PaperMaterials';
import { CarouselMechanism } from '../../primitives/Carousel';
import { LayerCard } from '../../primitives/LayerCard';
import { CrankWidget } from '../../primitives/PaperWidgets';
import { ParallelFoldGift } from '../../primitives/ParallelFold';
import { PopUpPrimitive } from '../../primitives/PopUpPrimitive';
import { SwayingStarCard } from '../../primitives/SwayingStarCard';
import { SpreadBuildContext, SpreadDefinition, SpreadInstance, SpreadKinematics } from '../types';

export const carouselSpread: SpreadDefinition = {
  id: '03-carousel',
  chapterNumber: 4,
  title: { zh: '星光旋转木马', en: 'The Starlight Carousel' },
  caption: {
    zh: '突然铃声在雪原上转起圈来，木马带着星光，载小红花飞进一场不愿醒来的暖黄色的梦。',
    en: 'Suddenly, bells began to spin across the snow, and the starlit carousel carried Xiaohonghua into a warm golden dream it never wanted to wake from.',
  },
  widgetTip: {
    zh: '点击或拨动右下方金色发条，控制旋转木马转动与暂停欣赏',
    en: 'Click or wind the golden key to spin or pause the carousel',
  },
  theme: {
    ambientColor: '#9fb4cf',
    keyLightColor: '#cddcf0',
    keyLightIntensity: 0.96,
    accentGlowColor: '#ffd67d',
    skyTint: '#c5cfde',
    snowDensity: 0.95,
    primaryLight: { color: '#ffd67d', intensity: 6.4, position: [0.0, 2.6, 0.6], distance: 10.2 },
    secondaryLight: { color: '#ffcb78', intensity: 3.9, position: [-2.2, 2.1, 0.7], distance: 8.8 },
    fairyBrightness: 0.62,
  },
  cameraPreset: {
    azimuthDeg: 5,
    polarDeg: 68,
    distance: 11.6,
    targetOffset: [0, 1.4, 0.32],
  },
  audioMotif: 'carousel',

  build(ctx: SpreadBuildContext): SpreadInstance {
    const group = new THREE.Group();
    group.name = 'Spread_03_Carousel';

    const leftPageTexture = createPaintedPageTexture('/assets/spreads/03-carousel/left.webp', (c, _w, h) => {
      c.fillStyle = 'rgba(74, 67, 61, 0.58)';
      c.font = 'italic 28px "Cormorant Garamond", serif';
      c.fillText('Chapter IV · Starlight Carousel', 72, h - 48);
    });

    const rightPageTexture = createPaintedPageTexture('/assets/spreads/03-carousel/right.webp');

    const primitives: PopUpPrimitive[] = [];

    // 1. 放大版中央 360° 真折叠纸艺旋转木马（气势宏大，白马上的小红花笑容超清晰！）
    const carousel = new CarouselMechanism();
    primitives.push(carousel);
    group.add(carousel.group);

    // 2. 放大版手绘复古暖光路灯（与前景麋鹿、望远镜完全错开视线，轮廓分明）
    const lampLTex = loadDieCutPair('/assets/props/street-lamp');
    const lampRTex = loadDieCutPair('/assets/props/street-lamp');
    const lampLeft = new LayerCard({
      name: 'CarouselLampLeft',
      pageSide: 'left',
      x: -3.08,
      z: -0.28,
      width: 0.72,
      height: 2.28,
      frontTex: lampLTex.front,
      backTex: lampLTex.back,
      yawRad: 0.34,
      stackLayer: 1,
      glowHalos: [{ nx: 0, ny: 0.77, size: 1.05, color: '#ffd47d', opacity: 0.64 }],
    });
    const lampRight = new LayerCard({
      name: 'CarouselLampRight',
      pageSide: 'right',
      x: 3.12,
      z: -0.62,
      width: 0.72,
      height: 2.28,
      frontTex: lampRTex.front,
      backTex: lampRTex.back,
      yawRad: -0.34,
      stackLayer: 1,
      glowHalos: [{ nx: 0, ny: 0.77, size: 1.05, color: '#ffd47d', opacity: 0.64 }],
    });

    // 3. 左前景红围巾小麋鹿在广场边仰望小红花骑木马！（视野完全通透）
    const reindeerTex = loadDieCutPair('/assets/props/reindeer');
    const cardReindeer = new LayerCard({
      name: 'CarouselReindeer',
      pageSide: 'left',
      x: -2.02,
      z: 1.56,
      width: 0.95,
      height: 1.6,
      frontTex: reindeerTex.front,
      backTex: reindeerTex.back,
      yawRad: 0.45,
      stackLayer: 4,
      swayAmplitude: 0.016,
    });

    // 4. 右侧星灯小望远镜摊点（与右路灯、金色发条留出优雅间距）
    const scopeTex = loadDieCutPair('/assets/props/telescope-lantern');
    const cardLantern = new LayerCard({
      name: 'CarouselLanternStand',
      pageSide: 'right',
      x: 2.38,
      z: -0.02,
      width: 1.02,
      height: 1.01,
      frontTex: scopeTex.front,
      backTex: scopeTex.back,
      yawRad: -0.34,
      stackLayer: 2,
      glowHalos: [{ nx: 0.14, ny: 0.22, size: 0.62, color: '#ffd178', opacity: 0.5 }],
    });

    // 5. 四棵环抱游乐场外缘的覆雪水彩冷松（完全避开金色发条）
    const pineSpecs = [
      { side: 'left' as const, x: -3.48, z: -0.82, w: 1.48, h: 2.04, yaw: 0.25, layer: 0 },
      { side: 'left' as const, x: -3.42, z: 0.65, w: 1.15, h: 1.58, yaw: 0.34, layer: 1 },
      { side: 'right' as const, x: 3.48, z: -0.88, w: 1.48, h: 2.04, yaw: -0.25, layer: 0 },
      { side: 'right' as const, x: 3.68, z: 1.68, w: 0.96, h: 1.32, yaw: -0.36, layer: 2 },
    ];
    for (let i = 0; i < pineSpecs.length; i++) {
      const p = pineSpecs[i];
      const tex = loadDieCutPair('/assets/props/pine-tree');
      const card = new LayerCard({
        name: `CarouselPine_${i}`,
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

    // 6. 广场两侧点缀 3 个 3D 水彩圣诞礼盒（绿礼盒远离右下方发条底座）
    const gift1 = new ParallelFoldGift({
      name: 'CarouselGiftL',
      pageSide: 'left',
      x: -3.02,
      z: 1.38,
      size: [0.54, 0.42, 0.5],
      boxColor: PALETTE.berryRed,
      ribbonColor: PALETTE.candleGold,
      yawRad: 0.32,
    });
    const gift2 = new ParallelFoldGift({
      name: 'CarouselGiftBackL',
      pageSide: 'left',
      x: -2.35,
      z: -1.15,
      size: [0.48, 0.38, 0.48],
      boxColor: PALETTE.candleGold,
      ribbonColor: PALETTE.berryRed,
      yawRad: 0.22,
    });
    const gift3 = new ParallelFoldGift({
      name: 'CarouselGiftR',
      pageSide: 'right',
      x: 1.88,
      z: 1.66,
      size: [0.5, 0.38, 0.48],
      boxColor: PALETTE.pineGreen,
      ribbonColor: PALETTE.paperIvory,
      yawRad: -0.25,
    });

    // 7. 三枚背后摇曳的手绘水彩金星，烘托嘉年华童话夜空
    const star1 = new SwayingStarCard({
      name: 'CarouselStarL',
      pageSide: 'left',
      x: -2.55,
      z: -1.42,
      stalkHeight: 2.85,
      stalkWidth: 0.056,
      starSize: 0.8,
      starTexture: loadWatercolorTexture('/assets/props/star-four.front.webp'),
      yawRad: 0.22,
      swaySpeed: 0.84,
      swayAmplitude: 0.068,
      stackLayer: 4,
    });
    const star2 = new SwayingStarCard({
      name: 'CarouselStarR',
      pageSide: 'right',
      x: 2.38,
      z: -1.48,
      stalkHeight: 2.75,
      stalkWidth: 0.056,
      starSize: 0.76,
      starTexture: loadWatercolorTexture('/assets/props/star-topper.front.webp'),
      yawRad: -0.22,
      swaySpeed: 0.92,
      swayAmplitude: 0.072,
      swayPhase: 2.4,
      stackLayer: 4,
    });

    for (const item of [lampLeft, lampRight, cardReindeer, cardLantern, gift1, gift2, gift3, star1, star2]) {
      primitives.push(item);
      group.add(item.group);
    }

    // 8. 复古金色发条拨轮
    const crank = new CrankWidget(
      () => {
        const spinning = carousel.toggleSpin();
        ctx.bus.playRatchet();
        ctx.bus.setCarouselSpinning(spinning);
        ctx.bus.showToast(
          spinning ? '发条轻轻上紧，星光旋转木马伴着铃声缓缓转了起来' : '木马缓缓停驻，暖黄灯光安静落在小红花的红围巾上',
          spinning ? 'Wound gently—the starlit carousel began to spin with soft winter chimes.' : 'The carousel paused softly beneath the warm golden canopy light.',
        );
      },
      () => {
        carousel.boostSpin();
        ctx.bus.playRatchet();
        ctx.bus.setCarouselSpinning(true);
      },
    );
    group.add(crank.group);

    return {
      group,
      leftPageTexture,
      rightPageTexture,
      primitives,
      widgets: [
        crank,
        {
          id: 'carousel-reindeer',
          hitObject: cardReindeer.hitMesh,
          cursor: 'pointer',
          onClick: () => {
            cardReindeer.hop();
            ctx.bus.playChime(4);
          },
        },
        {
          id: 'carousel-star-l',
          hitObject: star1.hitMesh,
          cursor: 'pointer',
          onClick: () => {
            star1.nudge();
            ctx.bus.playChime(5);
          },
        },
        {
          id: 'carousel-star-r',
          hitObject: star2.hitMesh,
          cursor: 'pointer',
          onClick: () => {
            star2.nudge();
            ctx.bus.playChime(7);
          },
        },
      ],
      update(kin: SpreadKinematics, dt: number, elapsed: number) {
        for (const prim of primitives) {
          prim.updateFold(kin, dt, elapsed);
        }
        crank.update(kin, dt, elapsed, carousel.isSpinning());
      },
      triggerPrimaryAction() {
        crank.onClick();
      },
      setXRayMode(enabled: boolean) {
        primitives.forEach((p) => p.setXRayMode(enabled));
      },
      dispose() {
        primitives.forEach((p) => p.dispose());
        crank.dispose();
        leftPageTexture.dispose();
        rightPageTexture.dispose();
      },
    };
  },
};
