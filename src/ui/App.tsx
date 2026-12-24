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
import { BookApp, BookHudSnapshot } from '../engine/BookApp';
import { SPREAD_REGISTRY } from '../spreads/registry';

export const App: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BookApp | null>(null);
  const [snap, setSnap] = useState<BookHudSnapshot | null>(null);

  useEffect(() => {
    if (!mountRef.current) return;
    const app = new BookApp(mountRef.current, (next) => setSnap(next));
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

  return (
    <div className="book-shell">
      {/* 全屏 Three.js 360° 立体书画布 */}
      <div ref={mountRef} className="canvas-stage" />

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
          <div className="cover-cta">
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
              const label =
                idx === 0
                  ? '封面'
                  : idx === totalStops - 1
                    ? '封底'
                    : SPREAD_REGISTRY[idx - 1].title.zh;
              const isFinale = idx === SPREAD_REGISTRY.length;
              return (
                <button
                  key={idx}
                  className={`dot-btn ${stop === idx ? 'current' : ''} ${isFinale ? 'finale' : ''}`}
                  onClick={() => engineRef.current?.goToStop(idx)}
                  title={label}
                >
                  <span className="dot-pip" />
                  <span className="dot-name">
                    {idx === 0 ? '封面' : idx === totalStops - 1 ? '封底' : isFinale ? '圣诞树' : `0${idx}`}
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
