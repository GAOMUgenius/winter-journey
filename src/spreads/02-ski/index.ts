import * as THREE from 'three';
import { createPaintedPageTexture, loadDieCutPair } from '../../engine/ArtLoader';
import { InteractiveWidget } from '../../engine/InputArbiter';
import { LayerCard } from '../../primitives/LayerCard';
import { PopUpPrimitive } from '../../primitives/PopUpPrimitive';
import { SkiCableCarMechanism } from '../../primitives/SkiCableCar';
import { SkiSlopeMechanism } from '../../primitives/SkiSlope';
import { SpreadBuildContext, SpreadDefinition, SpreadInstance, SpreadKinematics } from '../types';

const SKI_CHEERS = [
  { zh: '风在想象里呼呼吹过，小红花好像真的在雪坡上跃出了弧线', en: 'In its daydream, winter wind rushed past as Xiaohonghua soared across the slope.' },
  { zh: '如果真能戴上雪镜滑一次雪，红围巾一定会迎风飞扬吧', en: 'If it could ever ski down a real hill, its red scarf would surely dance in the breeze.' },
  { zh: '山谷里叮铃铃的缆车声，全藏在小红花闭上眼时的梦里', en: 'The chiming alpine cable cars echoed softly inside Xiaohonghua’s closed-eye dream.' },
];

export const skiSpread: SpreadDefinition = {
  id: '02-ski',
  chapterNumber: 2,
  title: { zh: '星雪滑雪坡', en: "Xiaohonghua's Snowy Ski Slope" },
  caption: {
    zh: '于是他踩上小小木雪板，顺着雪坡呼啸滑下，在冬风里划出温暖的弧线。',
    en: 'So he stepped onto tiny wooden skis, gliding swiftly down the snowy slope and painting a warm arc in the winter breeze.',
  },
  widgetTip: {
    zh: '轻点滑雪的小红花看她凌空跃起，或轻点空中缆车听清脆高山铃声！',
    en: 'Tap skiing Xiaohonghua for a snowy ski jump, or tap the alpine cable cars!',
  },
  theme: {
    ambientColor: '#9fb4cf',
    keyLightColor: '#cddcf0',
    keyLightIntensity: 0.96,
    accentGlowColor: '#ffd898',
    skyTint: '#c5cfde',
    snowDensity: 1.25,
    primaryLight: { color: '#ffebd0', intensity: 5.2, position: [-0.4, 3.0, 0.6], distance: 9.6 },
    secondaryLight: { color: '#ffcf80', intensity: 4.5, position: [2.2, 1.8, 1.0], distance: 8.6 },
    fairyBrightness: 0.56,
  },
  cameraPreset: {
    azimuthDeg: 3,
    polarDeg: 66,
    distance: 11.3,
    targetOffset: [0, 1.18, 0.32],
  },
  audioMotif: 'ski',

  build(ctx: SpreadBuildContext): SpreadInstance {
    const group = new THREE.Group();
    group.name = 'Spread_02_Ski';

    const leftPageTexture = createPaintedPageTexture('/assets/spreads/02-ski/left.webp', (c, _w, h) => {
      c.fillStyle = 'rgba(74, 67, 61, 0.58)';
      c.font = 'italic 28px "Cormorant Garamond", serif';
      c.fillText('Chapter II · Snowy Ski Slope', 72, h - 48);
    });

    const rightPageTexture = createPaintedPageTexture('/assets/spreads/02-ski/right.webp');

    const primitives: PopUpPrimitive[] = [];
    const widgets: InteractiveWidget[] = [];

    // 1. 核心 3D 机关：中央 V-Fold 手绘雪山滑道主景 + 戴头盔雪镜畅滑并可点击飞跃的小红花！
    const skiSlope = new SkiSlopeMechanism();
    primitives.push(skiSlope);
    group.add(skiSlope.group);

    // 2. 新增 3D 复古高山缆车索道（两座雪山塔架 + 双股钢索 + 两节往返摇曳的手绘水彩小红缆车！）
    const cableCar = new SkiCableCarMechanism();
    primitives.push(cableCar);
    group.add(cableCar.group);

    // 3. 右前景手绘复古木路标 + 载着红礼盒的小木雪橇（416x416 原比例 1.0）
    const signpostTex = loadDieCutPair('/assets/props/ski-signpost');
    const cardSignpost = new LayerCard({
      name: 'SkiSignpostSled',
      pageSide: 'right',
      x: 2.18,
      z: 1.06,
      width: 1.66,
      height: 1.66,
      frontTex: signpostTex.front,
      backTex: signpostTex.back,
      yawRad: -0.26,
      stackLayer: 3,
      swayAmplitude: 0.012,
      glowHalos: [{ nx: 0.06, ny: 0.62, size: 0.85, color: '#ffd37d', opacity: 0.62 }],
    });

    // 4. 左右中景覆雪小雪丘，营造层叠滑道景深（685x318 原比例 2.15）
    const hillLTex = loadDieCutPair('/assets/props/snow-hill');
    const hillRTex = loadDieCutPair('/assets/props/snow-hill');
    const hillLeft = new LayerCard({
      name: 'SkiHillLeft',
      pageSide: 'left',
      x: -2.28,
      z: -0.22,
      width: 2.85,
      height: 1.32,
      frontTex: hillLTex.front,
      backTex: hillLTex.back,
      yawRad: 0.16,
      stackLayer: 1,
    });
    const hillRight = new LayerCard({
      name: 'SkiHillRight',
      pageSide: 'right',
      x: 2.32,
      z: -0.32,
      width: 2.58,
      height: 1.2,
      frontTex: hillRTex.front,
      backTex: hillRTex.back,
      yawRad: -0.18,
      stackLayer: 1,
    });

    // 5. 五棵前中远错落的手绘覆雪冷松形成高山回转雪林
    const pineSpecs = [
      { side: 'left' as const, x: -3.45, z: -0.58, w: 1.56, h: 2.15, yaw: 0.22, layer: 0 },
      { side: 'left' as const, x: -3.38, z: 0.78, w: 1.24, h: 1.7, yaw: 0.32, layer: 2 },
      { side: 'left' as const, x: -2.48, z: 1.5, w: 0.96, h: 1.32, yaw: 0.36, layer: 4 },
      { side: 'right' as const, x: 3.48, z: -0.22, w: 1.48, h: 2.04, yaw: -0.24, layer: 0 },
      { side: 'right' as const, x: 3.38, z: 1.12, w: 1.12, h: 1.54, yaw: -0.34, layer: 2 },
    ];
    for (let i = 0; i < pineSpecs.length; i++) {
      const p = pineSpecs[i];
      const tex = loadDieCutPair('/assets/props/pine-tree');
      const card = new LayerCard({
        name: `SkiPine_${i}`,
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

    // 6. 两朵高空悬星水彩软云朵（柔和点缀缆车远景天空）
    const cloudLTex = loadDieCutPair('/assets/props/star-cloud');
    const cloudRTex = loadDieCutPair('/assets/props/star-cloud');
    const cloudL = new LayerCard({
      name: 'SkiCloudLeft',
      pageSide: 'left',
      x: -2.52,
      z: -1.55,
      width: 1.28,
      height: 1.01,
      frontTex: cloudLTex.front,
      backTex: cloudLTex.back,
      yawRad: 0.2,
      stackLayer: 0,
      swayAmplitude: 0.02,
    });
    const cloudR = new LayerCard({
      name: 'SkiCloudRight',
      pageSide: 'right',
      x: 2.58,
      z: -1.5,
      width: 1.28,
      height: 1.01,
      frontTex: cloudRTex.front,
      backTex: cloudRTex.back,
      yawRad: -0.2,
      stackLayer: 0,
      swayAmplitude: 0.02,
    });

    for (const item of [cardSignpost, hillLeft, hillRight, cloudL, cloudR]) {
      primitives.push(item);
      group.add(item.group);
    }

    // 7. 互动注册：点击滑雪小红花飞跃 + 点击两节复古缆车摇曳报铃 + 点击路标雪橇！
    let cheerIdx = 0;
    const triggerJump = () => {
      skiSlope.triggerSkiJump();
      cableCar.nudgeAll();
      ctx.bus.playChime(2);
      window.setTimeout(() => ctx.bus.playChime(5), 140);
      ctx.bus.celebrate(0.75);
      const cheer = SKI_CHEERS[cheerIdx % SKI_CHEERS.length];
      cheerIdx++;
      ctx.bus.showToast(cheer.zh, cheer.en);
    };

    widgets.push({
      id: 'skiing-xiaohonghua',
      hitObject: skiSlope.kittyHitMesh,
      cursor: 'pointer',
      onClick: triggerJump,
    });

    cableCar.hitMeshes.forEach((mesh, idx) => {
      widgets.push({
        id: `ski-gondola-${idx}`,
        hitObject: mesh,
        cursor: 'pointer',
        onClick: () => {
          cableCar.nudgeCar(idx);
          ctx.bus.playChime(idx === 0 ? 5 : 7);
          ctx.bus.celebrate(0.35);
          ctx.bus.showToast(
            '叮铃铃——在梦里的雪山上，复古小红缆车正载着暖灯慢慢滑过',
            'Ding-a-ling—in its snowy daydream, the vintage red gondola glided gently overhead.',
          );
        },
      });
    });

    widgets.push({
      id: 'ski-signpost',
      hitObject: cardSignpost.hitMesh,
      cursor: 'pointer',
      onClick: () => {
        cardSignpost.hop();
        ctx.bus.playChime(6);
        ctx.bus.celebrate(0.4);
        ctx.bus.showToast(
          '如果真的能滑到山下，小红花想把雪橇上的红礼盒送给遇见的人',
          'If it ever reached the foot of the slope, it wished to share the red gift on the sled.',
        );
      },
    });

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
        triggerJump();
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
