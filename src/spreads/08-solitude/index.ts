import * as THREE from 'three';
import { createPaintedPageTexture, loadDieCutPair, loadWatercolorTexture } from '../../engine/ArtLoader';
import { InteractiveWidget } from '../../engine/InputArbiter';
import { getSoftCircleMap } from '../../engine/PaperMaterials';
import { LayerCard } from '../../primitives/LayerCard';
import { PopUpPrimitive } from '../../primitives/PopUpPrimitive';
import { SwayingStarCard } from '../../primitives/SwayingStarCard';
import { VFoldBackdrop } from '../../primitives/VFoldBackdrop';
import { SpreadBuildContext, SpreadDefinition, SpreadInstance, SpreadKinematics } from '../types';

export const solitudeSpread: SpreadDefinition = {
  id: '08-solitude',
  chapterNumber: 9,
  title: { zh: '窗边雪夜', en: 'By the Winter Window' },
  caption: {
    zh: '其实，小红花没有勇气一个人冒险，都只是他守着窗外大雪，在漫长冬夜里悄悄折出的梦。',
    en: 'In truth, Xiaohonghua never had the courage to venture out alone—it was all a quiet paper dream folded beside the snowy window on a long winter night.',
  },
  widgetTip: {
    zh: '轻点窗边的小红花、地上的纸艺明信片或一盏孤灯，听一听他没有说出口的圣诞心声。',
    en: 'Tap Xiaohonghua by the window, the paper dreams on the floor, or the lone candle.',
  },
  theme: {
    ambientColor: '#9fb4cf',
    keyLightColor: '#cddcf0',
    keyLightIntensity: 0.96,
    accentGlowColor: '#ffbd5e',
    skyTint: '#c5cfde',
    snowDensity: 0.62,
    // 尾声不再有漫天梦境灯源，仅剩右前景旧铜碟里的一支孤烛与窗外清冷月光
    primaryLight: { color: '#ffbd5e', intensity: 2.35, position: [2.55, 1.15, 1.32], distance: 4.9 },
    secondaryLight: { color: '#94b8ed', intensity: 0.45, position: [0.0, 2.2, -0.8], distance: 5.5 },
    fairyBrightness: 0.34,
  },
  cameraPreset: {
    azimuthDeg: -3,
    polarDeg: 67,
    distance: 11.4,
    targetOffset: [0, 1.26, 0.24],
  },
  audioMotif: 'solitude',

  build(ctx: SpreadBuildContext): SpreadInstance {
    const group = new THREE.Group();
    group.name = 'Spread_08_Solitude';

    const leftPageTexture = createPaintedPageTexture('/assets/spreads/08-solitude/left.webp', (c, _w, h) => {
      c.fillStyle = 'rgba(72, 82, 98, 0.56)';
      c.font = 'italic 28px "Cormorant Garamond", serif';
      c.fillText('Epilogue · Never Left the Window', 72, h - 48);
    });
    const rightPageTexture = createPaintedPageTexture('/assets/spreads/08-solitude/right.webp', (c, w, h) => {
      c.fillStyle = 'rgba(72, 82, 98, 0.44)';
      c.font = 'italic 24px "Cormorant Garamond", serif';
      c.textAlign = 'right';
      c.fillText('All folded out of quiet longing…', w - 68, h - 48);
    });

    const primitives: PopUpPrimitive[] = [];
    const widgets: InteractiveWidget[] = [];

    // 1. 跨中缝 V-Fold 霜花木窗（472x599 原比例 0.788，中挺严丝合缝对齐书脊折痕）
    const winH = 3.16;
    const winW = winH * 0.788; // ~2.49
    const windowBackdrop = new VFoldBackdrop({
      name: 'SolitudeWindow',
      assetBase: '/assets/props/solitude-window',
      width: winW,
      height: winH,
      z: -1.32,
      openAngleRad: 0.14,
    });
    primitives.push(windowBackdrop);
    group.add(windowBackdrop.group);

    // 2. 独自守在窗边月影里的小红花（415x532 原比例 0.780，摘下圣诞帽放在卷起的尾巴旁，静静望向高处星光）
    const kittyTex = loadDieCutPair('/assets/kitty/solitude');
    const kittyH = 1.66;
    const kittyW = kittyH * 0.78; // ~1.295
    const cardKitty = new LayerCard({
      name: 'XiaohonghuaSolitude',
      pageSide: 'left',
      x: -1.24,
      z: 0.56,
      width: kittyW,
      height: kittyH,
      frontTex: kittyTex.front,
      backTex: kittyTex.back,
      yawRad: 0.22,
      stackLayer: 3,
      swayAmplitude: 0.008,
      selfGlow: 0.38,
    });

    // 3. 散落在地板上的纸艺梦境残片（456x359 原比例 1.270：富士山明信片、纸船、小企鹅、纸蓝鲸、红彩铅与折纸星）
    const dreamsTex = loadDieCutPair('/assets/props/paper-dreams');
    const dreamsW = 1.72;
    const dreamsH = dreamsW / 1.27; // ~1.354
    const cardDreams = new LayerCard({
      name: 'PaperDreamsCluster',
      pageSide: 'right',
      x: 1.38,
      z: 0.68,
      width: dreamsW,
      height: dreamsH,
      frontTex: dreamsTex.front,
      backTex: dreamsTex.back,
      yawRad: -0.22,
      stackLayer: 2,
      swayAmplitude: 0.006,
    });

    // 4. 案头唯一一盏还燃着微光的旧铜碟小蜡烛（270x349 原比例 0.774）
    const candleTex = loadDieCutPair('/assets/props/solitude-candle');
    const candleH = 1.08;
    const candleW = candleH * 0.774; // ~0.836
    const cardCandle = new LayerCard({
      name: 'SolitudeCandle',
      pageSide: 'right',
      x: 2.66,
      z: 1.32,
      width: candleW,
      height: candleH,
      frontTex: candleTex.front,
      backTex: candleTex.back,
      yawRad: -0.28,
      stackLayer: 4,
      swayAmplitude: 0.004,
    });

    // 叠在蜡烛立牌焰心正面的平面贴合柔光（严格平行于纸面 z=+0.024，零穿模零切边！）
    const haloMat = new THREE.MeshBasicMaterial({
      map: getSoftCircleMap(),
      color: new THREE.Color('#ffd382'),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const candleHalo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), haloMat);
    candleHalo.position.set(0, candleH * 0.78, 0.024);
    candleHalo.scale.set(0.68, 0.68, 1);
    candleHalo.renderOrder = 6;
    candleHalo.userData.skipXRay = true;
    cardCandle.cardPivot.add(candleHalo);
    let candleWarmBoost = 0;
    let candleLit = false;
    let candleLitBlend = 0;

    // 5. 空旷夜色留白里孤零零缓慢摇曳的一颗小金星
    const loneStar = new SwayingStarCard({
      name: 'SolitudeLoneStar',
      pageSide: 'left',
      x: -2.72,
      z: -1.16,
      stalkHeight: 2.48,
      stalkWidth: 0.048,
      starSize: 0.6,
      starTexture: loadWatercolorTexture('/assets/props/star-four.front.webp'),
      yawRad: 0.2,
      swaySpeed: 0.5,
      swayAmplitude: 0.042,
      swayPhase: 0.9,
      stackLayer: 4,
    });

    for (const item of [cardKitty, cardDreams, cardCandle, loneStar]) {
      primitives.push(item);
      group.add(item.group);
    }

    const triggerCandleWish = () => {
      candleLit = !candleLit;
      ctx.bus.setEpilogueWarmth?.(candleLit);
      // 点击蜡烛即播放 33 秒纯音频；若已在播放则不中断不重播，播完后自动接回《圣诞快乐劳伦斯先生》
      const startedSpecial = ctx.bus.playCandleSpecialAudio?.() ?? false;
      if (candleLit) {
        candleWarmBoost = 1;
        loneStar.nudge();
        if (!startedSpecial) {
          ctx.bus.playChime(2);
          window.setTimeout(() => ctx.bus.playChime(4), 160);
          window.setTimeout(() => ctx.bus.playChime(7), 320);
        }
        ctx.bus.celebrate(0.85);
        ctx.bus.showToast(
          '一盏微光点亮了整间雪夜小屋——就算这个圣诞夜只有自己，温暖也会照亮你。',
          'One small flame warmed the entire snowy room—even on a quiet night, warmth finds you.',
        );
      } else {
        if (!startedSpecial) {
          ctx.bus.playChime(1);
        }
        ctx.bus.showToast(
          '烛火轻轻收起微光，屋里又回到了安静落雪的冬夜。',
          'The flame softened back down, returning the room to the quiet snowy midnight.',
        );
      }
    };

    widgets.push(
      {
        id: 'solitude-kitty',
        hitObject: cardKitty.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          cardKitty.hop();
          candleWarmBoost = Math.max(candleWarmBoost, 0.6);
          ctx.bus.playChime(1);
          ctx.bus.celebrate(0.3);
          ctx.bus.showToast(
            '他哪里也没去过，却把一整场最温柔的冬日旅行，悄悄留给了翻开这本书的你。',
            'He never left this quiet room, yet he saved his gentlest winter journey for you.',
          );
        },
      },
      {
        id: 'solitude-dreams',
        hitObject: cardDreams.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          cardDreams.hop();
          ctx.bus.playPaperSlide();
          ctx.bus.playChime(3);
          ctx.bus.showToast(
            '一张画着富士山的明信片、一只纸折蓝鲸、和几颗没寄出去的纸星星。',
            'A postcard of Mount Fuji, a folded paper whale, and a handful of unsent paper stars.',
          );
        },
      },
      {
        id: 'solitude-candle',
        hitObject: cardCandle.hitMesh,
        cursor: 'pointer',
        onClick: triggerCandleWish,
      },
      {
        id: 'solitude-window',
        hitObject: windowBackdrop.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          windowBackdrop.nudge();
          loneStar.nudge();
          ctx.bus.playChime(0);
          ctx.bus.showToast(
            '窗外的雪落了一整夜，屋里很安静，只有纸页翻动时轻柔的声响。',
            'Snow fell outside all night; the room stayed quiet, save for the gentle turn of a page.',
          );
        },
      },
      {
        id: 'solitude-lone-star',
        hitObject: loneStar.hitMesh,
        cursor: 'pointer',
        onClick: () => {
          loneStar.nudge();
          ctx.bus.playChime(4);
          ctx.bus.celebrate(0.25);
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
        candleWarmBoost = Math.max(0, candleWarmBoost - dt * 0.55);
        candleLitBlend += ((candleLit ? 1 : 0) - candleLitBlend) * Math.min(1, dt * 2.4);
        const visFade = THREE.MathUtils.smoothstep(kin.openProgress, 0.35, 0.72);
        const flicker = 0.88 + Math.sin(elapsed * 4.6) * 0.08 + Math.sin(elapsed * 9.2) * 0.04;
        const baseOp = THREE.MathUtils.lerp(0.42, 0.56, candleLitBlend);
        const baseSz = THREE.MathUtils.lerp(0.66, 0.92, candleLitBlend);
        haloMat.opacity = (baseOp * flicker + candleWarmBoost * 0.18) * visFade;
        const s = baseSz * flicker + candleWarmBoost * 0.18;
        candleHalo.scale.set(s, s, 1);
      },
      triggerPrimaryAction() {
        triggerCandleWish();
      },
      setXRayMode(enabled: boolean) {
        primitives.forEach((p) => p.setXRayMode(enabled));
      },
      dispose() {
        candleHalo.geometry.dispose();
        haloMat.dispose();
        primitives.forEach((p) => p.dispose());
        leftPageTexture.dispose();
        rightPageTexture.dispose();
      },
    };
  },
};
