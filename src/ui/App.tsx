import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { preloadBookAssets } from '../engine/AssetPreloader';
import { BookApp, BookHudSnapshot } from '../engine/BookApp';
import { SPREAD_REGISTRY } from '../spreads/registry';
import { LoadingCurtain } from './LoadingCurtain';

export const App: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BookApp | null>(null);
  const [snap, setSnap] = useState<BookHudSnapshot | null>(null);

  const [loadProgress, setLoadProgress] = useState(0);
  const [assetsDone, setAssetsDone] = useState(false);
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const [hudRevealed, setHudRevealed] = useState(false);
  const [curtainDone, setCurtainDone] = useState(false);

  // 1. 启动全量水彩插画、字体与背景音乐元数据预加载
  useEffect(() => {
    const ctrl = new AbortController();
    void preloadBookAssets(
      (st) => {
        setLoadProgress(st.progress);
        if (st.done) setAssetsDone(true);
      },
      ctrl.signal,
    );
    return () => ctrl.abort();
  }, []);

  // 2. 在幕布后同步初始化 3D 圣诞卧室与立体书，确保礼盒打开瞬间首帧已 100% 渲染完毕
  useEffect(() => {
    if (!mountRef.current) return;
    const app = new BookApp(
      mountRef.current,
      (next) => setSnap(next),
      () => setFirstFrameReady(true),
    );
    engineRef.current = app;
    return () => {
      app.dispose();
      engineRef.current = null;
    };
  }, []);

  const stop = snap?.stopIndex ?? 0;
  const totalStops = SPREAD_REGISTRY.length + 2; // 封面 + N 跨页 + 封底
  const isCover = stop === 0;
  const isBackCover = stop === SPREAD_REGISTRY.length + 1;
  const activeSpread = snap?.activeSpread ?? null;
  const isSolitude = activeSpread?.id === '08-solitude';
  const isSolitudeCool = isSolitude && !(snap?.epilogueWarmth ?? false);

  return (
    <div
      className={`book-shell ${hudRevealed ? 'is-revealed' : 'is-preloading'} ${isSolitudeCool ? 'is-solitude' : ''} ${isBackCover ? 'is-back-cover' : ''}`}
    >
      {/* 全屏 Three.js 360° 立体书画布 */}
      <div ref={mountRef} className="canvas-stage" />

      {/* 绘本开场加载幕布（小红花扒进度条 + 摇晃拐杖糖 + 圣诞礼盒掀盖） */}
      {!curtainDone && (
        <LoadingCurtain
          realProgress={loadProgress}
          readyToOpen={assetsDone && firstFrameReady}
          onRevealStart={() => {
            setHudRevealed(true);
            engineRef.current?.playWelcomeReveal();
          }}
          onComplete={() => setCurtainDone(true)}
          onUserInteract={() => engineRef.current?.unlockAudio()}
        />
      )}

      {/* 顶部极简绘本栏 */}
      <header className="top-bar">
        <div className="brand-badge">
          <span className="brand-star">✦</span>
          <div className="brand-text">
            <span className="brand-zh">星光圣诞夜 · 冬日旅行</span>
            <span className="brand-en">
              {isCover
                ? 'Front Cover · Watercolor Pop-Up Picture Book'
                : isBackCover
                  ? 'Back Cover · Merry Christmas'
                  : isSolitude
                    ? `Epilogue · ${activeSpread?.title.en}`
                    : `Chapter ${activeSpread?.chapterNumber} · ${activeSpread?.title.en}`}
            </span>
          </div>
        </div>

        <div className="top-actions">
          <button
            className="icon-btn"
            onClick={() => engineRef.current?.resetCamera()}
            title="重置 360° 最佳视角 (R)"
          >
            <RotateCcw size={16} />
            <span className="btn-label">回正视角</span>
          </button>

          <button
            className={`icon-btn ${snap?.muted ? '' : 'is-active'}`}
            onClick={() => engineRef.current?.toggleMute()}
            title="翻页纸声与背景音乐开关 (M) · 放入 public/audio/ 或直接拖入本地音频文件播放配乐"
          >
            {snap?.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            <span className="btn-label">{snap?.muted ? '已静音' : '音效'}</span>
          </button>
        </div>
      </header>

      {/* 彩蛋与祝福 Toast 悬浮笺 */}
      {snap?.toast && (
        <div key={snap.toast.id} className="wish-toast">
          <Sparkles size={16} className="toast-icon" />
          <div className="toast-copy">
            <div className="toast-zh">{snap.toast.zh}</div>
            <div className="toast-en">{snap.toast.en}</div>
          </div>
        </div>
      )}

      {/* 360° 自由环视徽标提示 */}
      <div className="orbit-badge">
        <Compass size={14} />
        <span>拖拽空白处 360° 环视 · 滚轮缩放 · 拖拽书页边缘翻页</span>
      </div>

      {/* 底部绘本双语字幕条 + 章节书签导航 */}
      <footer className="bottom-dock">
        {isCover ? null : isBackCover ? (
          <div className="cover-cta is-epilogue-blessing">
            <p className="cover-whisper">其实他哪里也没有去过，却把整片星光折进了梦里</p>
            <p className="cover-quote">
              Merry Christmas · 愿往后每一个夜晚，你都将不再是孤身一人
            </p>
          </div>
        ) : (
          activeSpread && (
            <div className="caption-card">
              <div className="caption-main">
                <p className="caption-zh">{activeSpread.caption.zh}</p>
                <p className="caption-en">{activeSpread.caption.en}</p>
              </div>
            </div>
          )
        )}

        {/* 章节书签与翻页控制栏 */}
        <nav className="nav-strip" aria-label="书页导航">
          <button
            className="nav-arrow"
            disabled={stop <= 0}
            onClick={() => engineRef.current?.prevPage()}
            title="上一页 (←)"
          >
            <ChevronLeft size={18} />
            <span>上一页</span>
          </button>

          <div className="bookmark-dots">
            {Array.from({ length: totalStops }).map((_, idx) => {
              const spreadDef = idx > 0 && idx < totalStops - 1 ? SPREAD_REGISTRY[idx - 1] : null;
              const label =
                idx === 0
                  ? '封面'
                  : idx === totalStops - 1
                    ? '封底'
                    : spreadDef!.title.zh;
              const isTreeFinale = spreadDef?.id === '04-tree';
              const isEpilogue = spreadDef?.id === '08-solitude';
              return (
                <button
                  key={idx}
                  className={`dot-btn ${stop === idx ? 'current' : ''} ${isTreeFinale ? 'finale' : ''} ${isEpilogue ? 'epilogue' : ''}`}
                  onClick={() => engineRef.current?.goToStop(idx)}
                  title={label}
                >
                  <span className="dot-pip" />
                  <span className="dot-name">
                    {idx === 0
                      ? '封面'
                      : idx === totalStops - 1
                        ? '封底'
                        : isTreeFinale
                          ? '圣诞树'
                          : isEpilogue
                            ? '尾声'
                            : `0${idx}`}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            className="nav-arrow"
            disabled={stop >= totalStops - 1}
            onClick={() => engineRef.current?.nextPage()}
            title="下一页 (→)"
          >
            <span>下一页</span>
            <ChevronRight size={18} />
          </button>
        </nav>
      </footer>
    </div>
  );
};
