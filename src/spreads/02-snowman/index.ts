import * as THREE from 'three';
import { createPaintedPageTexture, loadDieCutPair, loadWatercolorTexture } from '../../engine/ArtLoader';
import { PALETTE } from '../../engine/PaperMaterials';
import { LayerCard } from '../../primitives/LayerCard';
import { PullTabWidget } from '../../primitives/PaperWidgets';
import { ParallelFoldGift } from '../../primitives/ParallelFold';
import { PopUpPrimitive } from '../../primitives/PopUpPrimitive';
import { CrossSnowman } from '../../primitives/Snowman';
import { SwayingStarCard } from '../../primitives/SwayingStarCard';
import { VFoldCabin } from '../../primitives/VFold';
import { SpreadBuildContext, SpreadDefinition, SpreadInstance, SpreadKinematics } from '../types';

export const snowmanSpread: SpreadDefinition = {
  id: '02-snowman',
  chapterNumber: 3,
  title: { zh: '雪人与冬夜松林', en: 'The Snowman in the Pine Forest' },
  caption: {
    zh: '穿过安静的松林，小红花踮起脚尖，把一半温暖分给刚堆好的雪人。',
    en: 'Through the quiet pine forest, Xiaohonghua stood on tiptoe to share its warmth with a newborn snowman.',
  },
  widgetTip: {
    zh: '拉动右侧红色纸条：点亮童话木屋暖窗、让雪人摇摆，还能发现小红花探头彩蛋！',
    en: 'Pull the red paper tab on the right to light the cabin & reveal Xiaohonghua peeking!',
  },
  theme: {
    ambientColor: '#9fb4cf',
    keyLightColor: '#cddcf0',
    keyLightIntensity: 0.96,
    accentGlowColor: '#ffcf7a',
    skyTint: '#c5cfde',
    snowDensity: 1.1,
    primaryLight: { color: '#ffcf7a', intensity: 5.5, position: [-0.8, 2.2, 0.5], distance: 9.4 },
    secondaryLight: { color: '#ffd992', intensity: 4.4, position: [2.2, 2.1, 0.5], distance: 8.8 },
    fairyBrightness: 0.58,
  },
  cameraPreset: {
    azimuthDeg: -3,
    polarDeg: 65,
    distance: 11.2,
    targetOffset: [0, 1.12, 0.34],
  },
  audioMotif: 'snowman',

  build(ctx: SpreadBuildContext): SpreadInstance {
    const group = new THREE.Group();
    group.name = 'Spread_02_Snowman';

    const leftPageTexture = createPaintedPageTexture('/assets/spreads/02-snowman/left.webp', (c, _w, h) => {
      c.fillStyle = 'rgba(74, 67, 61, 0.58)';
      c.font = 'italic 28px "Cormorant Garamond", serif';
      c.fillText('Chapter III · Pine Forest', 72, h - 48);
    });

    const rightPageTexture = createPaintedPageTexture('/assets/spreads/02-snowman/right.webp');

    const primitives: PopUpPrimitive[] = [];

    // 1. 放大版中央 V-Fold 手绘水彩童话积雪木屋（高度升至 2.98，真正成为森林主角！）
    const cabin = new VFoldCabin({ z: -0.92, height: 2.98 });
    primitives.push(cabin);
    group.add(cabin.group);

    // 2. 放大版手绘水彩雪人（高度升至 2.02，左前景核心互动搭档）
    const snowman = new CrossSnowman(-1.95, 0.72, 2.02);
    primitives.push(snowman);
    group.add(snowman.group);

    // 3. 放大版踮脚举爪帮雪人整理围巾的小红花（508x665 原比例 0.764）
    const tiptoeTex = loadDieCutPair('/assets/kitty/tiptoe');
    const kittyTiptoe = new LayerCard({
      name: 'XiaohonghuaTiptoe',
      pageSide: 'left',
      x: -0.92,
      z: 0.98,
      width: 1.28,
      height: 1.68,
      frontTex: tiptoeTex.front,
      backTex: tiptoeTex.back,
      yawRad: -0.14,
      stackLayer: 3,
      swayAmplitude: 0.022,
      selfGlow: 0.42,
    });

    // 4. 探头彩蛋：未拉纸条时乖乖藏在右前方松树正后方，拉出纸条才悄悄探出小脑袋！（484x622 原比例 0.778）
    const peekTex = loadDieCutPair('/assets/kitty/peek');
    const kittyPeek = new LayerCard({
      name: 'XiaohonghuaPeekEasterEgg',
      pageSide: 'right',
      x: 1.88,
      z: 0.44,
      width: 1.04,
      height: 1.34,
      frontTex: peekTex.front,
      backTex: peekTex.back,
      yawRad: -0.14,
      stackLayer: 2,
      selfGlow: 0.42,
    });
    const peekBaseX = 1.88;

    // 5. 新增手绘红围巾小麋鹿（330x557 原比例 0.592），站在右前景雪地温柔望着木屋！
    const reindeerTex = loadDieCutPair('/assets/props/reindeer');
    const cardReindeer = new LayerCard({
      name: 'ForestReindeer',
      pageSide: 'right',
      x: 2.48,
      z: 1.05,
      width: 1.05,
      height: 1.78,
      frontTex: reindeerTex.front,
      backTex: reindeerTex.back,
      yawRad: -0.32,
      stackLayer: 4,
      swayAmplitude: 0.016,
    });

    // 6. 新增两盏手绘复古暖光路灯夹道守在雪径两旁（151x482 原比例 0.313）
    const lampLTex = loadDieCutPair('/assets/props/street-lamp');
    const lampRTex = loadDieCutPair('/assets/props/street-lamp');
    const lampL = new LayerCard({
      name: 'ForestLampLeft',
      pageSide: 'left',
      x: -1.85,
      z: -0.45,
      width: 0.55,
      height: 1.76,
      frontTex: lampLTex.front,
      backTex: lampLTex.back,
      yawRad: 0.22,
      stackLayer: 1,
      glowHalos: [{ nx: 0, ny: 0.77, size: 0.9, color: '#ffd480', opacity: 0.62 }],
    });
    const lampR = new LayerCard({
      name: 'ForestLampRight',
      pageSide: 'right',
      x: 1.72,
      z: -0.28,
      width: 0.55,
      height: 1.76,
      frontTex: lampRTex.front,
      backTex: lampRTex.back,
      yawRad: -0.24,
      stackLayer: 1,
      glowHalos: [{ nx: 0, ny: 0.77, size: 0.9, color: '#ffd480', opacity: 0.62 }],
    });

    // 7. 六棵前中远三层错落的手绘覆雪冷松林（丰满环抱童话木屋与雪人！）
    const pineConfigs = [
      { side: 'left' as const, x: -3.28, z: -0.55, w: 1.62, h: 2.24, yaw: 0.2, layer: 0 },
      { side: 'left' as const, x: -3.35, z: 0.85, w: 1.24, h: 1.72, yaw: 0.3, layer: 1 },
      { side: 'left' as const, x: -2.65, z: 1.52, w: 0.92, h: 1.26, yaw: 0.36, layer: 4 },
      { side: 'right' as const, x: 2.85, z: -1.18, w: 1.78, h: 2.45, yaw: -0.2, layer: 0 },
      { side: 'right' as const, x: 3.35, z: 0.05, w: 1.32, h: 1.82, yaw: -0.28, layer: 1 },
      { side: 'right' as const, x: 1.78, z: 0.62, w: 1.26, h: 1.74, yaw: -0.14, layer: 3 },
    ];

    for (let i = 0; i < pineConfigs.length; i++) {
      const pc = pineConfigs[i];
      const tex = loadDieCutPair('/assets/props/pine-tree');
      const treeCard = new LayerCard({
        name: `ForestPine_${i}`,
        pageSide: pc.side,
        x: pc.x,
        z: pc.z,
        width: pc.w,
        height: pc.h,
        frontTex: tex.front,
        backTex: tex.back,
        yawRad: pc.yaw,
        stackLayer: pc.layer,
      });
      primitives.push(treeCard);
      group.add(treeCard.group);
    }

    // 8. 门前雪地添置两个 3D 水彩礼盒，呼应圣诞温暖气氛
    const giftL = new ParallelFoldGift({
      name: 'CabinGiftLeft',
      pageSide: 'left',
      x: -0.42,
      z: 1.52,
      size: [0.46, 0.36, 0.44],
      boxColor: PALETTE.berryRed,
      ribbonColor: PALETTE.candleGold,
      yawRad: 0.24,
    });
    const giftR = new ParallelFoldGift({
      name: 'CabinGiftRight',
      pageSide: 'right',
      x: 1.02,
      z: 1.38,
      size: [0.48, 0.38, 0.44],
      boxColor: PALETTE.pineGreen,
      ribbonColor: PALETTE.paperIvory,
      yawRad: -0.26,
    });

    // 9. 两枚高处摇曳手绘金星点缀松林夜空
    const starL = new SwayingStarCard({
      name: 'ForestStarLeft',
      pageSide: 'left',
      x: -2.42,
      z: -1.42,
      stalkHeight: 2.55,
      stalkWidth: 0.052,
      starSize: 0.72,
      starTexture: loadWatercolorTexture('/assets/props/star-four.front.webp'),
      yawRad: 0.2,
      swaySpeed: 0.78,
      swayAmplitude: 0.06,
      stackLayer: 4,
    });
    const starR = new SwayingStarCard({
      name: 'ForestStarRight',
      pageSide: 'right',
      x: 2.15,
      z: -1.45,
      stalkHeight: 2.65,
      stalkWidth: 0.052,
      starSize: 0.68,
      starTexture: loadWatercolorTexture('/assets/props/star-topper.front.webp'),
      yawRad: -0.2,
      swaySpeed: 0.88,
      swayAmplitude: 0.065,
      swayPhase: 2.2,
      stackLayer: 4,
    });

    for (const item of [kittyTiptoe, kittyPeek, cardReindeer, lampL, lampR, giftL, giftR, starL, starR]) {
      primitives.push(item);
      group.add(item.group);
    }

    // 10. 右侧纸质推拉条小机关（PullTabWidget）
    let peekToastShown = false;
    const pullTab = new PullTabWidget(
      (val) => {
        cabin.setWarmth(0.2 + val * 0.8);
        snowman.setCheerLevel(val);
        kittyPeek.cardPivot.position.x = peekBaseX - val * 0.84;
        kittyPeek.setExternalRoll(val * 0.16);
        if (val > 0.82 && !peekToastShown) {
          peekToastShown = true;
          ctx.bus.showToast(
            '他总幻想松树后面藏着伙伴，一探头就能看见谁在等自己',
            'He liked to imagine a friend hiding behind the pines, waiting just to say hello.',
          );
          ctx.bus.playChime(4);
        } else if (val < 0.2) {
          peekToastShown = false;
        }
      },
      () => {
        ctx.bus.playPaperSlide();
      },
    );
    group.add(pullTab.group);

    return {
      group,
      leftPageTexture,
      rightPageTexture,
      primitives,
      widgets: [
        pullTab,
        {
          id: 'forest-snowman',
          hitObject: snowman.hitMesh,
          cursor: 'pointer',
          onClick: () => {
            snowman.cheerBurst();
            kittyTiptoe.hop();
            ctx.bus.playChime(3);
            ctx.bus.celebrate(0.4);
            ctx.bus.showToast(
              '如果雪人不会融化，冬夜是不是就不会那么安静了？',
              'If the snowman never melted, would the winter night feel a little less quiet?',
            );
          },
        },
        {
          id: 'forest-kitty-tiptoe',
          hitObject: kittyTiptoe.hitMesh,
          cursor: 'pointer',
          onClick: () => {
            kittyTiptoe.hop();
            snowman.cheerBurst();
            ctx.bus.playChime(5);
          },
        },
        {
          id: 'forest-reindeer',
          hitObject: cardReindeer.hitMesh,
          cursor: 'pointer',
          onClick: () => {
            cardReindeer.hop();
            ctx.bus.playChime(2);
          },
        },
      ],
      update(kin: SpreadKinematics, dt: number, elapsed: number) {
        for (const prim of primitives) {
          prim.updateFold(kin, dt, elapsed);
        }
        pullTab.update(kin, dt, elapsed);
      },
      triggerPrimaryAction() {
        pullTab.toggle();
      },
      setXRayMode(enabled: boolean) {
        primitives.forEach((p) => p.setXRayMode(enabled));
      },
      dispose() {
        primitives.forEach((p) => p.dispose());
        pullTab.dispose();
        leftPageTexture.dispose();
        rightPageTexture.dispose();
      },
    };
  },
};
