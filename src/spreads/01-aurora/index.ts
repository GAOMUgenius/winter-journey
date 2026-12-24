import * as THREE from 'three';
import { createPaintedPageTexture, loadDieCutPair, loadWatercolorTexture } from '../../engine/ArtLoader';
import { InteractiveWidget } from '../../engine/InputArbiter';
import { AuroraRibbon } from '../../primitives/AuroraRibbon';
import { LayerCard } from '../../primitives/LayerCard';
import { VolvelleWidget } from '../../primitives/PaperWidgets';
import { PopUpPrimitive } from '../../primitives/PopUpPrimitive';
import { SwayingStarCard } from '../../primitives/SwayingStarCard';
import { SpreadBuildContext, SpreadDefinition, SpreadInstance, SpreadKinematics } from '../types';

export const auroraSpread: SpreadDefinition = {
  id: '01-aurora',
  chapterNumber: 1,
  title: { zh: '极光与小星球', en: 'Aurora & The Little Planet' },
  caption: {
    zh: '小红花听说，在很远很远的冬夜雪地，会有漫天的极光。',
    en: 'Xiaohonghua once heard that over a snowy winter field far, far away, the aurora fills the whole sky.',
  },
  widgetTip: {
    zh: '拨动右页复古星盘流转极光与流星；点击空中大星星让它们轻轻摇曳！',
    en: 'Spin the star wheel to shift the aurora, or tap the big swaying stars!',
  },
  theme: {
    ambientColor: '#9fb4cf',
    keyLightColor: '#cddcf0',
    keyLightIntensity: 0.96,
    accentGlowColor: '#7be8ca',
    skyTint: '#c5cfde',
    snowDensity: 0.9,
    primaryLight: { color: '#7eead0', intensity: 4.9, position: [-0.5, 2.6, 0.2], distance: 9.4 },
    secondaryLight: { color: '#ffe09b', intensity: 4.3, position: [2.0, 2.1, 0.7], distance: 8.8 },
    fairyBrightness: 0.56,
  },
  cameraPreset: {
    azimuthDeg: 4,
    polarDeg: 66,
    distance: 11.2,
    targetOffset: [0, 1.15, 0.32],
  },
  audioMotif: 'aurora',

  build(ctx: SpreadBuildContext): SpreadInstance {
    const group = new THREE.Group();
    group.name = 'Spread_01_Aurora';

    const leftPageTexture = createPaintedPageTexture('/assets/spreads/01-aurora/left.webp', (c, _w, h) => {
      c.fillStyle = 'rgba(74, 67, 61, 0.58)';
      c.font = 'italic 28px "Cormorant Garamond", serif';
      c.fillText('Chapter I · The Little Planet', 72, h - 48);
    });

    const rightPageTexture = createPaintedPageTexture('/assets/spreads/01-aurora/right.webp');

    const primitives: PopUpPrimitive[] = [];

    // 1. 宏伟舒展的三层手绘水彩极光丝带
    const aurora = new AuroraRibbon();
    primitives.push(aurora);
    group.add(aurora.group);

    // 2. 放大版手绘覆雪小星球雪丘三层叠景（685x318 原比例 2.15）
    const hillBackLeft = loadDieCutPair('/assets/props/snow-hill');
    const hillBackRight = loadDieCutPair('/assets/props/snow-hill');
    const hillFrontLeft = loadDieCutPair('/assets/props/snow-hill');

    const cardHillL = new LayerCard({
      name: 'PlanetHillBackLeft',
      pageSide: 'left',
      x: -1.72,
      z: -0.92,
      width: 3.35,
      height: 1.56,
      frontTex: hillBackLeft.front,
      backTex: hillBackLeft.back,
      yawRad: 0.16,
      stackLayer: 0,
    });
    const cardHillR = new LayerCard({
      name: 'PlanetHillBackRight',
      pageSide: 'right',
      x: 1.58,
      z: -0.78,
      width: 3.15,
      height: 1.46,
      frontTex: hillBackRight.front,
      backTex: hillBackRight.back,
      yawRad: -0.18,
      stackLayer: 1,
    });
    const cardHillFront = new LayerCard({
      name: 'PlanetHillFront',
      pageSide: 'left',
      x: -1.15,
      z: 0.56,
      width: 2.55,
      height: 1.18,
      frontTex: hillFrontLeft.front,
      backTex: hillFrontLeft.back,
      yawRad: 0.08,
      stackLayer: 2,
    });

    // 3. 显著放大的主角小红花（+32% 更突出！493x593 原比例 0.831）
    const kittyTex = loadDieCutPair('/assets/kitty/lookup');
    const cardKitty = new LayerCard({
      name: 'XiaohonghuaLookup',
      pageSide: 'left',
      x: -1.02,
      z: 1.14,
      width: 1.48,
      height: 1.78,
      frontTex: kittyTex.front,
      backTex: kittyTex.back,
      yawRad: 0.22,
      stackLayer: 3,
      swayAmplitude: 0.018,
      selfGlow: 0.42,
    });

    // 4. 放大版手绘悬星暖金弯月（376x479 原比例 0.785）
    const moonTex = loadDieCutPair('/assets/props/crescent-moon');
    const cardMoon = new LayerCard({
      name: 'CrescentMoon',
      pageSide: 'right',
      x: 2.15,
      z: -1.02,
      width: 2.02,
      height: 2.58,
      frontTex: moonTex.front,
      backTex: moonTex.back,
      yawRad: -0.22,
      stackLayer: 2,
      swayAmplitude: 0.025,
      glowHalos: [{ nx: -0.05, ny: 0.55, size: 1.65, color: '#ffe399', opacity: 0.36 }],
    });

    // 5. 新增《小王子》浪漫小景：复古黄铜星空望远镜 & 暖光星灯 + 红礼盒（383x380 原比例 1.01）
    const scopeTex = loadDieCutPair('/assets/props/telescope-lantern');
    const cardTelescope = new LayerCard({
      name: 'TelescopeLantern',
      pageSide: 'right',
      x: 1.05,
      z: 1.08,
      width: 1.42,
      height: 1.41,
      frontTex: scopeTex.front,
      backTex: scopeTex.back,
      yawRad: -0.25,
      stackLayer: 3,
      glowHalos: [{ nx: 0.14, ny: 0.22, size: 0.72, color: '#ffcf76', opacity: 0.5 }],
    });

    // 6. 新增两朵悬星水彩软云朵（388x307 原比例 1.264），点缀左右前景与侧空
    const cloudLTex = loadDieCutPair('/assets/props/star-cloud');
    const cloudRTex = loadDieCutPair('/assets/props/star-cloud');
    const cardCloudL = new LayerCard({
      name: 'StarCloudLeft',
      pageSide: 'left',
      x: -3.25,
      z: -0.22,
      width: 1.48,
      height: 1.17,
      frontTex: cloudLTex.front,
      backTex: cloudLTex.back,
      yawRad: 0.26,
      stackLayer: 1,
      swayAmplitude: 0.024,
    });
    const cardCloudR = new LayerCard({
      name: 'StarCloudRight',
      pageSide: 'right',
      x: 3.12,
      z: -1.18,
      width: 1.38,
      height: 1.09,
      frontTex: cloudRTex.front,
      backTex: cloudRTex.back,
      yawRad: -0.26,
      stackLayer: 1,
      swayAmplitude: 0.022,
    });

    // 7. 两侧边缘点缀覆雪冷松，让画面前景构图充盈饱满（448x617 原比例 0.726）
    const pineLTex = loadDieCutPair('/assets/props/pine-tree');
    const pineRTex = loadDieCutPair('/assets/props/pine-tree');
    const cardPineL = new LayerCard({
      name: 'AuroraEdgePineLeft',
      pageSide: 'left',
      x: -3.38,
      z: 1.18,
      width: 1.05,
      height: 1.45,
      frontTex: pineLTex.front,
      backTex: pineLTex.back,
      yawRad: 0.34,
      stackLayer: 4,
    });
    const cardPineR = new LayerCard({
      name: 'AuroraEdgePineRight',
      pageSide: 'right',
      x: 3.35,
      z: -0.35,
      width: 0.96,
      height: 1.32,
      frontTex: pineRTex.front,
      backTex: pineRTex.back,
      yawRad: -0.32,
      stackLayer: 2,
    });

    for (const card of [
      cardHillL,
      cardHillR,
      cardHillFront,
      cardKitty,
      cardMoon,
      cardTelescope,
      cardCloudL,
      cardCloudR,
      cardPineL,
      cardPineR,
    ]) {
      primitives.push(card);
      group.add(card.group);
    }

    // 8. 五枚大号手绘水彩星星 + 细长方形水彩卡纸连杆（随微风慢慢摇曳！）
    const starSpecs = [
      {
        name: 'LeftHighStar',
        pageSide: 'left' as const,
        x: -2.75,
        z: -1.48,
        stalkHeight: 2.18,
        stalkWidth: 0.06,
        starSize: 0.88,
        asset: '/assets/props/star-four.front.webp',
        yawRad: 0.24,
        swaySpeed: 0.8,
        swayAmplitude: 0.072,
        swayPhase: 0.0,
        layer: 4,
      },
      {
        name: 'LeftFrontStar',
        pageSide: 'left' as const,
        x: -2.18,
        z: 0.88,
        stalkHeight: 1.65,
        stalkWidth: 0.056,
        starSize: 0.78,
        asset: '/assets/props/star-topper.front.webp',
        yawRad: 0.26,
        swaySpeed: 1.02,
        swayAmplitude: 0.082,
        swayPhase: 1.5,
        layer: 5,
      },
      {
        name: 'MidLeftHighStar',
        pageSide: 'left' as const,
        x: -0.68,
        z: -1.35,
        stalkHeight: 2.48,
        stalkWidth: 0.056,
        starSize: 0.78,
        asset: '/assets/props/star-topper.front.webp',
        yawRad: 0.1,
        swaySpeed: 0.72,
        swayAmplitude: 0.062,
        swayPhase: 2.4,
        layer: 4,
      },
      {
        name: 'CenterRightHighStar',
        pageSide: 'right' as const,
        x: 0.92,
        z: -1.32,
        stalkHeight: 2.44,
        stalkWidth: 0.06,
        starSize: 0.86,
        asset: '/assets/props/star-four.front.webp',
        yawRad: -0.14,
        swaySpeed: 0.76,
        swayAmplitude: 0.066,
        swayPhase: 3.4,
        layer: 4,
      },
      {
        name: 'RightMidStar',
        pageSide: 'right' as const,
        x: 2.98,
        z: 0.25,
        stalkHeight: 1.98,
        stalkWidth: 0.058,
        starSize: 0.8,
        asset: '/assets/props/star-topper.front.webp',
        yawRad: -0.26,
        swaySpeed: 0.94,
        swayAmplitude: 0.078,
        swayPhase: 4.7,
        layer: 5,
      },
    ];

    const widgets: InteractiveWidget[] = [];
    const starCards: SwayingStarCard[] = [];

    for (let i = 0; i < starSpecs.length; i++) {
      const sp = starSpecs[i];
      const starCard = new SwayingStarCard({
        name: sp.name,
        pageSide: sp.pageSide,
        x: sp.x,
        z: sp.z,
        stalkHeight: sp.stalkHeight,
        stalkWidth: sp.stalkWidth,
        starSize: sp.starSize,
        starTexture: loadWatercolorTexture(sp.asset),
        yawRad: sp.yawRad,
        swaySpeed: sp.swaySpeed,
        swayAmplitude: sp.swayAmplitude,
        swayPhase: sp.swayPhase,
        stackLayer: sp.layer,
      });
      primitives.push(starCard);
      starCards.push(starCard);
      group.add(starCard.group);

      widgets.push({
        id: `aurora-star-${i}`,
        hitObject: starCard.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          starCard.nudge();
          ctx.bus.playChime(i + 2);
          ctx.bus.celebrate(0.3);
        },
      });
    }

    let lastWheelStep = 0;

    // 9. 手绘复古水彩旋转星盘（VolvelleWidget）
    const volvelle = new VolvelleWidget(
      (angleRad) => {
        aurora.setColorShift(angleRad * 0.65);
        const step = Math.floor(Math.abs(angleRad) / 0.85);
        if (step !== lastWheelStep) {
          lastWheelStep = step;
          starCards.forEach((s) => s.nudge());
        }
      },
      () => {
        ctx.bus.playChime(Math.floor(Math.random() * 5));
        ctx.bus.celebrate(0.35);
      },
    );
    group.add(volvelle.group);
    widgets.unshift(volvelle);

    // 10. 主角小红花与弯月轻点微互动
    widgets.push(
      {
        id: 'aurora-kitty',
        hitObject: cardKitty.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          cardKitty.hop();
          ctx.bus.playChime(4);
          ctx.bus.celebrate(0.45);
          ctx.bus.showToast(
            '小红花仰起小脑袋悄悄想着：如果有一天，也能亲眼看见极光就好了',
            'Xiaohonghua looked up and whispered: if only I could see the real aurora someday…',
          );
        },
      },
      {
        id: 'aurora-moon',
        hitObject: cardMoon.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          cardMoon.hop();
          starCards.forEach((s) => s.nudge());
          ctx.bus.playChime(6);
          ctx.bus.celebrate(0.5);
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
        volvelle.update(kin, dt, elapsed);
      },
      triggerPrimaryAction() {
        volvelle.onClick();
      },
      setXRayMode(enabled: boolean) {
        primitives.forEach((p) => p.setXRayMode(enabled));
      },
      dispose() {
        primitives.forEach((p) => p.dispose());
        volvelle.dispose();
        leftPageTexture.dispose();
        rightPageTexture.dispose();
      },
    };
  },
};
