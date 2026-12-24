import * as THREE from 'three';
import { createPaintedPageTexture, loadDieCutPair, loadWatercolorTexture } from '../../engine/ArtLoader';
import { InteractiveWidget } from '../../engine/InputArbiter';
import { LayerCard } from '../../primitives/LayerCard';
import { PopUpPrimitive } from '../../primitives/PopUpPrimitive';
import { SwayingStarCard } from '../../primitives/SwayingStarCard';
import { WhaleOceanMechanism } from '../../primitives/WhaleOcean';
import { SpreadBuildContext, SpreadDefinition, SpreadInstance, SpreadKinematics } from '../types';

export const whaleSpread: SpreadDefinition = {
  id: '07-whale',
  chapterNumber: 7,
  title: { zh: '圣诞帽大鲸鱼', en: 'The Santa-Hatted Whale' },
  caption: {
    zh: '划着挂满暖灯的小木船驶入星海，一头戴着红圣诞帽的大鲸鱼从雪浪里温柔跃起。',
    en: 'Rowing her lantern-lit wooden boat across the starry sea, Xiaohonghua met a gentle giant whale wearing a Santa hat.',
  },
  widgetTip: {
    zh: '点击戴圣诞帽的大鲸鱼看它跃浪喷出星光水花；轻点小木船让小红花随海浪欢快摇摆！',
    en: 'Tap the Santa-hatted whale for a starry breach, or tap Xiaohonghua’s boat to rock on the waves!',
  },
  theme: {
    ambientColor: '#e4edf6',
    keyLightColor: '#ffefd4',
    keyLightIntensity: 1.66,
    accentGlowColor: '#76b5d4',
    skyTint: '#d0deec',
    snowDensity: 1.0,
  },
  cameraPreset: {
    azimuthDeg: -3,
    polarDeg: 66,
    distance: 11.5,
    targetOffset: [0, 1.15, 0.34],
  },
  audioMotif: 'whale',

  build(ctx: SpreadBuildContext): SpreadInstance {
    const group = new THREE.Group();
    group.name = 'Spread_07_Whale';

    const leftPageTexture = createPaintedPageTexture('/assets/spreads/07-whale/left.webp', (c, _w, h) => {
      c.fillStyle = 'rgba(246, 239, 224, 0.78)';
      c.font = 'italic 28px "Cormorant Garamond", serif';
      c.fillText('Chapter VII · The Santa-Hatted Whale', 72, h - 48);
    });
    const rightPageTexture = createPaintedPageTexture('/assets/spreads/07-whale/right.webp');

    const primitives: PopUpPrimitive[] = [];
    const widgets: InteractiveWidget[] = [];

    // 1. 核心海浪动态机关：戴圣诞帽的大鲸鱼 + 暖灯小木船里挥手的小红花 + 三层摇曳立体水彩海浪！
    const whaleOcean = new WhaleOceanMechanism();
    primitives.push(whaleOcean);
    group.add(whaleOcean.group);

    // 2. 俯瞰星海的手绘暖金弯月与两朵悬星软云朵
    const moonTex = loadDieCutPair('/assets/props/crescent-moon');
    const cardMoon = new LayerCard({
      name: 'OceanCrescentMoon',
      pageSide: 'left',
      x: -2.75,
      z: -1.18,
      width: 1.56,
      height: 1.99,
      frontTex: moonTex.front,
      backTex: moonTex.back,
      yawRad: 0.24,
      stackLayer: 1,
      swayAmplitude: 0.024,
    });

    const cloudTex = loadDieCutPair('/assets/props/star-cloud');
    const cloudL = new LayerCard({
      name: 'OceanCloudL',
      pageSide: 'left',
      x: -1.25,
      z: -1.46,
      width: 1.32,
      height: 1.04,
      frontTex: cloudTex.front,
      backTex: cloudTex.back,
      yawRad: 0.12,
      stackLayer: 0,
      swayAmplitude: 0.022,
    });
    const cloudR = new LayerCard({
      name: 'OceanCloudR',
      pageSide: 'right',
      x: 2.95,
      z: -1.42,
      width: 1.3,
      height: 1.02,
      frontTex: cloudTex.front,
      backTex: cloudTex.back,
      yawRad: -0.2,
      stackLayer: 0,
      swayAmplitude: 0.022,
    });

    // 3. 三枚悬在星海上空的摇曳手绘大金星
    const starL = new SwayingStarCard({
      name: 'OceanStarL',
      pageSide: 'left',
      x: -3.28,
      z: -0.18,
      stalkHeight: 2.25,
      stalkWidth: 0.054,
      starSize: 0.76,
      starTexture: loadWatercolorTexture('/assets/props/star-four.front.webp'),
      yawRad: 0.26,
      swaySpeed: 0.8,
      swayAmplitude: 0.068,
      swayPhase: 0.4,
      stackLayer: 4,
    });
    const starMid = new SwayingStarCard({
      name: 'OceanStarMid',
      pageSide: 'left',
      x: -0.28,
      z: -1.46,
      stalkHeight: 2.68,
      stalkWidth: 0.054,
      starSize: 0.78,
      starTexture: loadWatercolorTexture('/assets/props/star-topper.front.webp'),
      yawRad: 0.04,
      swaySpeed: 0.74,
      swayAmplitude: 0.062,
      swayPhase: 2.1,
      stackLayer: 3,
    });
    const starR = new SwayingStarCard({
      name: 'OceanStarR',
      pageSide: 'right',
      x: 3.36,
      z: 0.24,
      stalkHeight: 2.18,
      stalkWidth: 0.054,
      starSize: 0.74,
      starTexture: loadWatercolorTexture('/assets/props/star-four.front.webp'),
      yawRad: -0.26,
      swaySpeed: 0.9,
      swayAmplitude: 0.072,
      swayPhase: 4.2,
      stackLayer: 4,
    });

    for (const item of [cardMoon, cloudL, cloudR, starL, starMid, starR]) {
      primitives.push(item);
      group.add(item.group);
    }

    const triggerWhaleGreeting = () => {
      whaleOcean.triggerWhaleBreach();
      whaleOcean.triggerBoatRock();
      starL.nudge();
      starMid.nudge();
      starR.nudge();
      ctx.bus.playChime(0);
      window.setTimeout(() => ctx.bus.playChime(4), 160);
      ctx.bus.celebrate(0.95);
      ctx.bus.showToast(
        '呜——戴着圣诞帽的大鲸鱼跃出星海，喷出一道闪亮的金星水花！',
        'Splash! The Santa-hatted whale breached joyfully and sprayed shimmering golden stars!',
      );
    };

    widgets.push(
      {
        id: 'whale-breach',
        hitObject: whaleOcean.whaleHitMesh,
        cursor: 'pointer',
        onClick: triggerWhaleGreeting,
      },
      {
        id: 'whale-kitty-boat',
        hitObject: whaleOcean.boatHitMesh,
        cursor: 'pointer',
        onClick: () => {
          whaleOcean.triggerBoatRock();
          whaleOcean.triggerWhaleBreach();
          ctx.bus.playChime(5);
          ctx.bus.celebrate(0.55);
          ctx.bus.showToast(
            '小红花在小木船里挥挥小爪，向戴圣诞帽的大鲸鱼道一声圣诞快乐！',
            'Xiaohonghua waved warmly from her wooden boat to wish the Santa whale Merry Christmas!',
          );
        },
      },
      {
        id: 'whale-moon',
        hitObject: cardMoon.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          cardMoon.hop();
          starL.nudge();
          starMid.nudge();
          ctx.bus.playChime(6);
          ctx.bus.celebrate(0.35);
        },
      },
      {
        id: 'whale-star-l',
        hitObject: starL.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          starL.nudge();
          ctx.bus.playChime(3);
        },
      },
      {
        id: 'whale-star-mid',
        hitObject: starMid.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          starMid.nudge();
          ctx.bus.playChime(5);
        },
      },
      {
        id: 'whale-star-r',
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
        triggerWhaleGreeting();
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
