import React, { useEffect, useMemo, useRef, useState } from 'react';
import { resolvePublicUrl } from '../engine/ArtLoader';

export type CurtainPhase = 'loading' | 'morph' | 'unboxing' | 'revealing' | 'done';

interface LoadingCurtainProps {
  /** 真实资源预加载进度 [0, 1] */
  realProgress: number;
  /** 资源加载完毕且 3D 首帧已渲染就绪 */
  readyToOpen: boolean;
  /** 当礼盒绽放完、准备揭幕进入 3D 立体书时触发（驱动镜头入场与金星粒子） */
  onRevealStart: () => void;
  /** 幕布完全淡出卸载时触发 */
  onComplete: () => void;
  /** 用户在加载页或礼盒上轻点时提前解锁音频，让钢琴曲随拆礼盒无缝响起 */
  onUserInteract: () => void;
}

interface BurstParticle {
  id: number;
  tx: number;
  ty: number;
  rot: number;
  size: number;
  delay: number;
  kind: 'star' | 'dot' | 'snow';
}

interface AmbientSnow {
  id: number;
  left: number;
  delay: number;
  duration: number;
  size: number;
  drift: number;
  gold: boolean;
}

const BURST_PARTICLES: BurstParticle[] = [
  { id: 0, tx: -148, ty: -142, rot: -48, size: 22, delay: 0.02, kind: 'star' },
  { id: 1, tx: -102, ty: -186, rot: 35, size: 18, delay: 0.06, kind: 'star' },
  { id: 2, tx: -46, ty: -214, rot: -25, size: 25, delay: 0.01, kind: 'star' },
  { id: 3, tx: 16, ty: -222, rot: 42, size: 20, delay: 0.05, kind: 'star' },
  { id: 4, tx: 76, ty: -196, rot: -38, size: 24, delay: 0.03, kind: 'star' },
  { id: 5, tx: 132, ty: -154, rot: 54, size: 19, delay: 0.07, kind: 'star' },
  { id: 6, tx: -168, ty: -82, rot: -65, size: 14, delay: 0.09, kind: 'snow' },
  { id: 7, tx: 168, ty: -90, rot: 60, size: 15, delay: 0.08, kind: 'snow' },
  { id: 8, tx: -76, ty: -135, rot: 20, size: 12, delay: 0.12, kind: 'snow' },
  { id: 9, tx: 88, ty: -128, rot: -20, size: 13, delay: 0.11, kind: 'snow' },
  { id: 10, tx: -124, ty: -110, rot: 0, size: 8, delay: 0.04, kind: 'dot' },
  { id: 11, tx: -22, ty: -166, rot: 0, size: 9, delay: 0.08, kind: 'dot' },
  { id: 12, tx: 46, ty: -164, rot: 0, size: 8, delay: 0.06, kind: 'dot' },
  { id: 13, tx: 116, ty: -116, rot: 0, size: 9, delay: 0.1, kind: 'dot' },
  { id: 14, tx: -142, ty: -42, rot: 30, size: 14, delay: 0.13, kind: 'star' },
  { id: 15, tx: 146, ty: -46, rot: -30, size: 14, delay: 0.14, kind: 'star' },
  { id: 16, tx: 0, ty: -188, rot: 18, size: 16, delay: 0.09, kind: 'snow' },
  { id: 17, tx: -62, ty: -232, rot: -15, size: 13, delay: 0.12, kind: 'dot' },
  { id: 18, tx: 64, ty: -230, rot: 22, size: 13, delay: 0.13, kind: 'dot' },
];

const AMBIENT_SNOW: AmbientSnow[] = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: (i * 19 + 7) % 96 + 2,
  delay: (i * 0.67) % 6,
  duration: 6.5 + (i % 5) * 1.4,
  size: 4 + (i % 4) * 2,
  drift: (i % 2 === 0 ? 1 : -1) * (14 + (i % 3) * 10),
  gold: i % 3 === 0,
}));

function getLoadingCaption(pct: number, phase: CurtainPhase): { zh: string; en: string } {
  if (phase === 'morph' || phase === 'unboxing' || phase === 'revealing') {
    return {
      zh: '一份折满冬日愿望的圣诞礼物，正在为你拆开…',
      en: 'Unwrapping a Christmas gift folded with quiet winter wishes…',
    };
  }
  if (pct < 28) {
    return {
      zh: '小红花正在摊开水彩纸与红围巾…',
      en: 'Xiaohonghua is laying out watercolor paper and its red scarf…',
    };
  }
  if (pct < 64) {
    return {
      zh: '把所有想去的地方，一折一折藏进梦里…',
      en: 'Folding every wished-for place into a quiet paper dream…',
    };
  }
  if (pct < 96) {
    return {
      zh: '正在点亮想象里最暖的那棵圣诞树…',
      en: 'Lighting the warmest Christmas tree it ever dreamed of…',
    };
  }
  return {
    zh: '纸页间的愿望已折好，系上最后一根金色丝带…',
    en: 'Every paper wish is folded—tying the final golden ribbon…',
  };
}

export const LoadingCurtain: React.FC<LoadingCurtainProps> = ({
  realProgress,
  readyToOpen,
  onRevealStart,
  onComplete,
  onUserInteract,
}) => {
  const [phase, setPhase] = useState<CurtainPhase>('loading');
  const [displayProgress, setDisplayProgress] = useState(0);

  const realProgressRef = useRef(realProgress);
  const readyRef = useRef(readyToOpen);
  const phaseRef = useRef<CurtainPhase>('loading');
  const displayRef = useRef(0);
  const onRevealStartRef = useRef(onRevealStart);
  const onCompleteRef = useRef(onComplete);

  realProgressRef.current = realProgress;
  readyRef.current = readyToOpen;
  onRevealStartRef.current = onRevealStart;
  onCompleteRef.current = onComplete;

  const uiUrls = useMemo(
    () => ({
      kitty: resolvePublicUrl('/assets/ui/kitty-peek-bar.webp'),
      cane: resolvePublicUrl('/assets/ui/candy-cane.webp'),
      giftLid: resolvePublicUrl('/assets/ui/gift-box-lid.webp'),
      giftBody: resolvePublicUrl('/assets/ui/gift-box-body.webp'),
    }),
    [],
  );

  // 1. 丝滑追踪真实加载进度（兼具最小赏析时长 ~1.7s，不卡顿也不一闪而过）
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (phaseRef.current !== 'loading') return;

      const elapsed = (now - startTime) / 1000;
      // 冷启动网络连接握手期给一点温和起步推进（最高 12%），避免前几百毫秒原地不动；
      // 真实进度未全部完成前最高停在 96%，等所有贴图+3D首帧都就绪后丝滑冲刺到 100%
      const warmupFloor = Math.min(0.12, elapsed * 0.11);
      const target = readyRef.current
        ? 1
        : Math.min(0.96, Math.max(warmupFloor, realProgressRef.current * 0.96));

      // 柔和速度上限：哪怕本地秒开，也留出 ~1.65s 让小红花扒进度条与摇晃拐杖糖顺滑走完全程
      const maxGlideRate = elapsed < 1.35 ? 0.56 : 1.15;
      const diff = target - displayRef.current;
      const desiredStep = diff * (1 - Math.exp(-dt * 6.5));
      const step = Math.min(desiredStep, maxGlideRate * dt);

      if (step > 0) {
        displayRef.current = Math.min(target, displayRef.current + step);
        setDisplayProgress(displayRef.current);
      }

      if (readyRef.current && displayRef.current >= 0.996) {
        displayRef.current = 1;
        setDisplayProgress(1);
        phaseRef.current = 'morph';
        setPhase('morph');
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // 2. 满格后的分阶段独立计时器（每个阶段各持单一计时器，绝不被状态切换误取消）
  useEffect(() => {
    if (phase === 'morph') {
      const timer = window.setTimeout(() => {
        phaseRef.current = 'unboxing';
        setPhase('unboxing');
      }, 480);
      return () => window.clearTimeout(timer);
    }

    if (phase === 'unboxing') {
      const timer = window.setTimeout(() => {
        phaseRef.current = 'revealing';
        setPhase('revealing');
        onRevealStartRef.current();
      }, 1260);
      return () => window.clearTimeout(timer);
    }

    if (phase === 'revealing') {
      const timer = window.setTimeout(() => {
        phaseRef.current = 'done';
        setPhase('done');
        onCompleteRef.current();
      }, 780);
      return () => window.clearTimeout(timer);
    }

    return undefined;
  }, [phase]);

  if (phase === 'done') return null;

  const pct = Math.round(displayProgress * 100);
  const clampedFillPct = Math.max(4, Math.min(100, displayProgress * 100));
  // 小红花随着拐杖糖从左向右前进，微微歪头好奇张望（-4.2° → +4.2°）
  const kittyGazeDeg = ((displayProgress - 0.5) * 8.4).toFixed(2);
  const caption = getLoadingCaption(pct, phase);

  const isLoading = phase === 'loading';
  const showGift = phase === 'morph' || phase === 'unboxing' || phase === 'revealing';
  const isUnboxing = phase === 'unboxing' || phase === 'revealing';

  return (
    <div
      className={`preloader-curtain phase-${phase}`}
      onPointerDown={onUserInteract}
      role="status"
      aria-live="polite"
    >
      {/* 柔和羊皮纸复古金线画框 */}
      <div className="preloader-frame-outer" />
      <div className="preloader-frame-inner" />

      {/* 飘落的暖冬微雪与金星微尘 */}
      <div className="preloader-snow-layer" aria-hidden="true">
        {AMBIENT_SNOW.map((s) => (
          <span
            key={s.id}
            className={`preloader-mote ${s.gold ? 'is-gold' : ''}`}
            style={
              {
                left: `${s.left}%`,
                width: `${s.size}px`,
                height: `${s.size}px`,
                animationDelay: `${s.delay}s`,
                animationDuration: `${s.duration}s`,
                '--drift': `${s.drift}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* 顶部小王子风格绘本书名徽章 */}
      <div className="preloader-header">
        <div className="preloader-title-zh">✦ 星 光 圣 诞 夜 · 冬 日 旅 行 ✦</div>
        <div className="preloader-title-en">A Starry Winter Journey</div>
      </div>

      {/* 中央双幕融合舞台：加载进度条 → 无缝化作手绘圣诞礼盒并掀盖绽放 */}
      <div className="preloader-center-stage">
        {/* 第一幕：小红花扒进度条 + 摇晃拐杖糖 */}
        <div className={`loader-bar-stage ${isLoading ? 'is-active' : 'is-exiting'}`}>
          {/* 小红花漏出圆脑袋，两只毛茸茸小爪扒在进度条上沿！ */}
          <div
            className="kitty-peek-anchor"
            style={{ '--gaze-deg': `${kittyGazeDeg}deg` } as React.CSSProperties}
          >
            <img
              src={uiUrls.kitty}
              alt="小红花"
              className="kitty-peek-img"
              draggable={false}
            />
          </div>

          {/* 暖羊皮纸水彩进度条轨道：红金条与摇晃拐杖糖同帧使用相同百分比，0 延迟严丝合缝 */}
          <div className="progress-track-wrap">
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `calc(${clampedFillPct.toFixed(2)}% + 5px)` }}
              >
                <span className="progress-shimmer" />
              </div>
              <span className="progress-goal-star" aria-hidden="true">
                ✦
              </span>
            </div>

            {/* 进度条头部：摇摇晃晃的手绘水彩圣诞拐杖糖 + 尾迹星光 */}
            <div
              className="candy-cane-rider"
              style={{ left: `${clampedFillPct.toFixed(2)}%` }}
            >
              <span className="cane-sparkle s1" aria-hidden="true">✦</span>
              <span className="cane-sparkle s2" aria-hidden="true">✧</span>
              <span className="cane-sparkle s3" aria-hidden="true">✦</span>
              <img
                src={uiUrls.cane}
                alt=""
                className="candy-cane-img"
                draggable={false}
              />
            </div>
          </div>

          {/* 进度百分比与温柔绘本提示 */}
          <div className="progress-meta">
            <span className="progress-caption-zh">{caption.zh}</span>
            <span className="progress-percent">{pct}%</span>
          </div>
          <div className="progress-caption-en">{caption.en}</div>
        </div>

        {/* 第二幕：手绘水彩圣诞礼盒弹跳登场 → 轻颤蓄力 → 掀盖喷薄金星暖光！ */}
        <div className={`gift-unbox-stage ${showGift ? 'is-visible' : ''} ${isUnboxing ? 'is-opening' : ''}`}>
          {/* 礼盒背后的暖金魔法光晕 */}
          <div className="gift-ambient-halo" aria-hidden="true" />

          {/* 严丝合缝拆分的双层水彩圣诞礼盒（盒盖 + 盒身 + 精准定位在盒口接缝处的金光与星瓣） */}
          <div className="gift-box-assembly">
            {/* 盒口向上喷薄的暖金魔法光柱（严格锚定在盒口接缝 y=42.5%） */}
            <div className="gift-open-beam" aria-hidden="true" />

            {/* 礼盒掀盖时飞扬而出的 19 枚手绘风金星与雪瓣（严格从盒口内部绽放） */}
            <div className="gift-burst-layer" aria-hidden="true">
              {BURST_PARTICLES.map((p) => (
                <span
                  key={p.id}
                  className={`burst-particle is-${p.kind}`}
                  style={
                    {
                      '--tx': `${p.tx}px`,
                      '--ty': `${p.ty}px`,
                      '--rot': `${p.rot}deg`,
                      '--delay': `${p.delay}s`,
                      fontSize: `${p.size}px`,
                      width: p.kind === 'dot' ? `${p.size}px` : undefined,
                      height: p.kind === 'dot' ? `${p.size}px` : undefined,
                    } as React.CSSProperties
                  }
                >
                  {p.kind === 'star' ? '✦' : p.kind === 'snow' ? '❄' : ''}
                </span>
              ))}
            </div>

            {/* 盒盖独立层：先随盒身轻颤，再向上优雅掀飞 */}
            <div className="gift-lid-wrap">
              <img
                src={uiUrls.giftLid}
                alt="圣诞礼盒盖"
                className="gift-lid-img"
                draggable={false}
              />
            </div>

            {/* 盒盖接缝间的暖金微光 */}
            <div className="gift-seam-glow" aria-hidden="true" />

            {/* 盒身独立层 */}
            <div className="gift-body-wrap">
              <img
                src={uiUrls.giftBody}
                alt="圣诞礼盒"
                className="gift-body-img"
                draggable={false}
              />
            </div>

            <div className="gift-ground-shadow" aria-hidden="true" />
          </div>

          <div className="gift-caption-wrap">
            <div className="gift-caption-zh">✦ Merry Christmas · 礼物已为你开启 ✦</div>
            <div className="gift-caption-en">Opening Your Winter Pop-Up Book</div>
          </div>
        </div>
      </div>

      {/* 终幕暖金融屏光环（从礼盒中心柔和漾开，无缝衔接 3D 圣诞书房） */}
      <div className="preloader-reveal-bloom" aria-hidden="true" />
    </div>
  );
};
