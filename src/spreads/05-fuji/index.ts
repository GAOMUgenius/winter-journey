import * as THREE from 'three';
import { createPaintedPageTexture, loadDieCutPair, loadWatercolorTexture } from '../../engine/ArtLoader';
import { InteractiveWidget } from '../../engine/InputArbiter';
import { LayerCard } from '../../primitives/LayerCard';
import { PopUpPrimitive } from '../../primitives/PopUpPrimitive';
import { SwayingStarCard } from '../../primitives/SwayingStarCard';
import { VFoldBackdrop } from '../../primitives/VFoldBackdrop';
import { SpreadBuildContext, SpreadDefinition, SpreadInstance, SpreadKinematics } from '../types';

export const fujiSpread: SpreadDefinition = {
  id: '05-fuji',
  chapterNumber: 5,
  title: { zh: '雪落富士山', en: 'Snowy Mount Fuji' },
  caption: {
    zh: '大雪轻轻落下，小红花停下了脚步，望着远处静静矗立的雪白富士山。',
    en: 'As soft winter snow fell, Xiaohonghua paused its steps to gaze upon snowy Mount Fuji standing quietly in the distance.',
  },
  widgetTip: {
    zh: '轻点雪白富士山、朱红雪顶鸟居或提灯笼的小红花，点亮冬夜微光与飘雪！',
    en: 'Tap snowy Mount Fuji, the vermilion Torii gate, or lantern-holding Xiaohonghua!',
  },
  theme: {
    ambientColor: '#9fb4cf',
    keyLightColor: '#cddcf0',
    keyLightIntensity: 0.96,
    accentGlowColor: '#ffd080',
    skyTint: '#c5cfde',
    snowDensity: 1.2,
    primaryLight: { color: '#ffd080', intensity: 5.6, position: [-0.9, 1.8, 1.0], distance: 9.2 },
    secondaryLight: { color: '#d4e4ff', intensity: 4.3, position: [1.5, 2.5, 0.1], distance: 9.6 },
    fairyBrightness: 0.56,
  },
  cameraPreset: {
    azimuthDeg: -4,
    polarDeg: 66,
    distance: 11.4,
    targetOffset: [0, 1.18, 0.3],
  },
  audioMotif: 'fuji',

  build(ctx: SpreadBuildContext): SpreadInstance {
    const group = new THREE.Group();
    group.name = 'Spread_05_Fuji';

    const leftPageTexture = createPaintedPageTexture('/assets/spreads/05-fuji/left.webp', (c, _w, h) => {
      c.fillStyle = 'rgba(74, 67, 61, 0.58)';
      c.font = 'italic 28px "Cormorant Garamond", serif';
      c.fillText('Chapter V · Snowy Mount Fuji', 72, h - 48);
    });
    const rightPageTexture = createPaintedPageTexture('/assets/spreads/05-fuji/right.webp');

    const primitives: PopUpPrimitive[] = [];
    const widgets: InteractiveWidget[] = [];

    // 1. 宏伟跨中缝 V-Fold 覆雪富士山主景（931x346 原比例 2.691）
    const fujiW = 6.55;
    const fujiH = fujiW / 2.691; // ~2.43
    const fujiPeak = new VFoldBackdrop({
      name: 'SnowyMountFuji',
      assetBase: '/assets/props/fuji-mountain',
      width: fujiW,
      height: fujiH,
      z: -1.32,
      openAngleRad: 0.2,
    });
    primitives.push(fujiPeak);
    group.add(fujiPeak.group);

    // 2. 落雪朱红日本鸟居（484x459 原比例 1.054）矗立于湖岸中右景
    const toriiTex = loadDieCutPair('/assets/props/fuji-torii');
    const cardTorii = new LayerCard({
      name: 'WinterToriiGate',
      pageSide: 'right',
      x: 1.46,
      z: -0.14,
      width: 2.26,
      height: 2.26 / 1.054, // ~2.14
      frontTex: toriiTex.front,
      backTex: toriiTex.back,
      yawRad: -0.16,
      stackLayer: 2,
      swayAmplitude: 0.01,
      glowHalos: [{ nx: 0, ny: 0.5, size: 1.05, color: '#ffd078', opacity: 0.64 }],
    });

    // 3. 提着暖黄纸灯笼仰望富士山的小红花（407x497 原比例 0.819）
    const kittyTex = loadDieCutPair('/assets/kitty/fuji');
    const cardKitty = new LayerCard({
      name: 'XiaohonghuaFuji',
      pageSide: 'left',
      x: -1.16,
      z: 1.06,
      width: 1.46,
      height: 1.46 / 0.819, // ~1.78
      frontTex: kittyTex.front,
      backTex: kittyTex.back,
      yawRad: 0.22,
      stackLayer: 4,
      swayAmplitude: 0.02,
      selfGlow: 0.42,
      glowHalos: [{ nx: 0.36, ny: 0.51, size: 0.88, color: '#ffd37d', opacity: 0.66 }],
    });

    // 4. 湖畔覆雪小丘、日式暖光街灯与冬日雪松群
    const hillTex = loadDieCutPair('/assets/props/snow-hill');
    const hillL = new LayerCard({
      name: 'FujiHillL',
      pageSide: 'left',
      x: -2.62,
      z: -0.45,
      width: 2.55,
      height: 1.18,
      frontTex: hillTex.front,
      backTex: hillTex.back,
      yawRad: 0.22,
      stackLayer: 1,
    });
    const hillR = new LayerCard({
      name: 'FujiHillR',
      pageSide: 'right',
      x: 2.68,
      z: 0.78,
      width: 2.25,
      height: 1.05,
      frontTex: hillTex.front,
      backTex: hillTex.back,
      yawRad: -0.24,
      stackLayer: 3,
    });

    const lampTex = loadDieCutPair('/assets/props/street-lamp');
    const lampL = new LayerCard({
      name: 'FujiLampL',
      pageSide: 'left',
      x: -2.52,
      z: 0.62,
      width: 0.62,
      height: 1.98,
      frontTex: lampTex.front,
      backTex: lampTex.back,
      yawRad: 0.26,
      stackLayer: 3,
      glowHalos: [{ nx: 0, ny: 0.77, size: 0.96, color: '#ffd480', opacity: 0.64 }],
    });
    const lampR = new LayerCard({
      name: 'FujiLampR',
      pageSide: 'right',
      x: 2.98,
      z: -0.58,
      width: 0.62,
      height: 1.98,
      frontTex: lampTex.front,
      backTex: lampTex.back,
      yawRad: -0.26,
      stackLayer: 1,
      glowHalos: [{ nx: 0, ny: 0.77, size: 0.96, color: '#ffd480', opacity: 0.64 }],
    });

    const pineTex = loadDieCutPair('/assets/props/pine-tree');
    const pineSpecs = [
      { side: 'left' as const, x: -3.38, z: -0.95, w: 1.32, h: 1.82, yaw: 0.25, layer: 0 },
      { side: 'left' as const, x: -3.28, z: 1.18, w: 1.05, h: 1.45, yaw: 0.34, layer: 4 },
      { side: 'right' as const, x: 3.36, z: -0.95, w: 1.32, h: 1.82, yaw: -0.25, layer: 0 },
      { side: 'right' as const, x: 3.24, z: 1.15, w: 1.02, h: 1.4, yaw: -0.32, layer: 4 },
    ];
    for (let i = 0; i < pineSpecs.length; i++) {
      const p = pineSpecs[i];
      const pine = new LayerCard({
        name: `FujiPine_${i}`,
        pageSide: p.side,
        x: p.x,
        z: p.z,
        width: p.w,
        height: p.h,
        frontTex: pineTex.front,
        backTex: pineTex.back,
        yawRad: p.yaw,
        stackLayer: p.layer,
      });
      primitives.push(pine);
      group.add(pine.group);
    }

    const cloudTex = loadDieCutPair('/assets/props/star-cloud');
    const cloudL = new LayerCard({
      name: 'FujiCloudL',
      pageSide: 'left',
      x: -2.52,
      z: -1.48,
      width: 1.3,
      height: 1.03,
      frontTex: cloudTex.front,
      backTex: cloudTex.back,
      yawRad: 0.16,
      stackLayer: 0,
      swayAmplitude: 0.02,
    });
    const cloudR = new LayerCard({
      name: 'FujiCloudR',
      pageSide: 'right',
      x: 2.52,
      z: -1.48,
      width: 1.3,
      height: 1.03,
      frontTex: cloudTex.front,
      backTex: cloudTex.back,
      yawRad: -0.16,
      stackLayer: 0,
      swayAmplitude: 0.02,
    });

    const starL = new SwayingStarCard({
      name: 'FujiStarL',
      pageSide: 'left',
      x: -3.02,
      z: -0.42,
      stalkHeight: 2.38,
      stalkWidth: 0.056,
      starSize: 0.78,
      starTexture: loadWatercolorTexture('/assets/props/star-four.front.webp'),
      yawRad: 0.24,
      swaySpeed: 0.82,
      swayAmplitude: 0.068,
      swayPhase: 0.6,
      stackLayer: 4,
    });
    const starR = new SwayingStarCard({
      name: 'FujiStarR',
      pageSide: 'right',
      x: 3.04,
      z: 0.08,
      stalkHeight: 2.28,
      stalkWidth: 0.056,
      starSize: 0.74,
      starTexture: loadWatercolorTexture('/assets/props/star-topper.front.webp'),
      yawRad: -0.24,
      swaySpeed: 0.88,
      swayAmplitude: 0.068,
      swayPhase: 2.4,
      stackLayer: 4,
    });

    for (const item of [cardTorii, cardKitty, hillL, hillR, lampL, lampR, cloudL, cloudR, starL, starR]) {
      primitives.push(item);
      group.add(item.group);
    }

    const triggerFujiMagic = () => {
      fujiPeak.nudge();
      cardKitty.hop();
      starL.nudge();
      starR.nudge();
      ctx.bus.playChime(5);
      ctx.bus.celebrate(0.75);
      ctx.bus.showToast(
        '他把富士山的明信片夹进梦里，想象自己正提着纸灯笼站在雪中',
        'He tucked a Mount Fuji postcard into his dream, picturing himself standing in the snow.',
      );
    };

    widgets.push(
      {
        id: 'fuji-kitty',
        hitObject: cardKitty.hitMesh,
        cursor: 'pointer',
        onClick: triggerFujiMagic,
      },
      {
        id: 'fuji-torii',
        hitObject: cardTorii.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          cardTorii.hop();
          starL.nudge();
          starR.nudge();
          ctx.bus.playChime(3);
          ctx.bus.celebrate(0.5);
          ctx.bus.showToast(
            '如果能穿过覆满白雪的朱红鸟居，铃声一定会替他传到很远的地方吧',
            'If he could walk beneath the snowy Torii gate, maybe the chimes would travel far away.',
          );
        },
      },
      {
        id: 'fuji-peak',
        hitObject: fujiPeak.hitMesh,
        cursor: 'pointer',
        onClick: triggerFujiMagic,
      },
      {
        id: 'fuji-star-l',
        hitObject: starL.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          starL.nudge();
          ctx.bus.playChime(6);
          ctx.bus.celebrate(0.3);
        },
      },
      {
        id: 'fuji-star-r',
        hitObject: starR.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          starR.nudge();
          ctx.bus.playChime(7);
          ctx.bus.celebrate(0.3);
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
        triggerFujiMagic();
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
