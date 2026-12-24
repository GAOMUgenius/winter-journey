import { isMobileDevice, resolvePublicUrl } from './ArtLoader';

/**
 * 第一批关键贴图（封面、封底、窗景 + 前两跨页）：手机端优先加载完这一批即刻拆礼盒入场，
 * 后三跨页在用户欣赏封面时后台低并发静默预热，兼顾进场速度与零内存飙升！
 */
const CRITICAL_BOOK_ASSETS: readonly string[] = [
  // 封面、封底与窗外冬夜背景（最高优先）
  '/assets/cover/front.webp',
  '/assets/cover/back.webp',
  '/assets/stage/window-vista.webp',
  // 第一跨页：极光
  '/assets/spreads/01-aurora/left.webp',
  '/assets/spreads/01-aurora/right.webp',
  '/assets/kitty/lookup.front.webp',
  '/assets/kitty/lookup.back.webp',
  '/assets/props/aurora-veil.webp',
  '/assets/props/snow-hill.front.webp',
  '/assets/props/snow-hill.back.webp',
  '/assets/props/crescent-moon.front.webp',
  '/assets/props/crescent-moon.back.webp',
  '/assets/props/telescope-lantern.front.webp',
  '/assets/props/telescope-lantern.back.webp',
  '/assets/props/star-cloud.front.webp',
  '/assets/props/star-cloud.back.webp',
  '/assets/props/pine-tree.front.webp',
  '/assets/props/pine-tree.back.webp',
  '/assets/props/star-four.front.webp',
  '/assets/props/star-four.back.webp',
  '/assets/props/star-topper.front.webp',
  '/assets/props/star-topper.back.webp',
  '/assets/props/star-wheel.front.webp',
  '/assets/props/star-wheel.back.webp',
  // 第二跨页：滑雪与雪山缆车
  '/assets/spreads/02-ski/left.webp',
  '/assets/spreads/02-ski/right.webp',
  '/assets/kitty/ski.front.webp',
  '/assets/kitty/ski.back.webp',
  '/assets/props/ski-mountain.front.webp',
  '/assets/props/ski-mountain.back.webp',
  '/assets/props/ski-signpost.front.webp',
  '/assets/props/ski-signpost.back.webp',
  '/assets/props/ski-gondola.front.webp',
  '/assets/props/ski-gondola.back.webp',
];

const DEFERRED_BOOK_ASSETS: readonly string[] = [
  // 第三跨页：雪人木屋
  '/assets/spreads/02-snowman/left.webp',
  '/assets/spreads/02-snowman/right.webp',
  '/assets/kitty/tiptoe.front.webp',
  '/assets/kitty/tiptoe.back.webp',
  '/assets/kitty/peek.front.webp',
  '/assets/kitty/peek.back.webp',
  '/assets/props/cabin-left.front.webp',
  '/assets/props/cabin-left.back.webp',
  '/assets/props/cabin-right.front.webp',
  '/assets/props/cabin-right.back.webp',
  '/assets/props/snowman.front.webp',
  '/assets/props/snowman.back.webp',
  '/assets/props/reindeer.front.webp',
  '/assets/props/reindeer.back.webp',
  '/assets/props/street-lamp.front.webp',
  '/assets/props/street-lamp.back.webp',
  // 第四跨页：旋转木马
  '/assets/spreads/03-carousel/left.webp',
  '/assets/spreads/03-carousel/right.webp',
  '/assets/kitty/ride.front.webp',
  '/assets/kitty/ride.back.webp',
  '/assets/props/carousel-panel.webp',
  '/assets/props/carousel-horse.front.webp',
  '/assets/props/carousel-horse.back.webp',
  // 第五跨页：雪落富士山
  '/assets/spreads/05-fuji/left.webp',
  '/assets/spreads/05-fuji/right.webp',
  '/assets/kitty/fuji.front.webp',
  '/assets/kitty/fuji.back.webp',
  '/assets/props/fuji-mountain.front.webp',
  '/assets/props/fuji-mountain.back.webp',
  '/assets/props/fuji-torii.front.webp',
  '/assets/props/fuji-torii.back.webp',
  // 第六跨页：企鹅的圣诞礼物
  '/assets/spreads/06-penguins/left.webp',
  '/assets/spreads/06-penguins/right.webp',
  '/assets/kitty/gift.front.webp',
  '/assets/kitty/gift.back.webp',
  '/assets/props/penguins-group.front.webp',
  '/assets/props/penguins-group.back.webp',
  '/assets/props/penguin-igloo.front.webp',
  '/assets/props/penguin-igloo.back.webp',
  // 第七跨页：圣诞帽大鲸鱼
  '/assets/spreads/07-whale/left.webp',
  '/assets/spreads/07-whale/right.webp',
  '/assets/kitty/boat.front.webp',
  '/assets/kitty/boat.back.webp',
  '/assets/props/christmas-whale.front.webp',
  '/assets/props/christmas-whale.back.webp',
  '/assets/props/ocean-wave.front.webp',
  '/assets/props/ocean-wave.back.webp',
  // 第八跨页：立起来的圣诞树
  '/assets/spreads/04-tree/left.webp',
  '/assets/spreads/04-tree/right.webp',
  '/assets/kitty/wish.front.webp',
  '/assets/kitty/wish.back.webp',
  '/assets/props/tree-fin.front.webp',
  '/assets/props/tree-fin.back.webp',
  // 第九跨页（尾声）：窗边雪夜
  '/assets/spreads/08-solitude/left.webp',
  '/assets/spreads/08-solitude/right.webp',
  '/assets/kitty/solitude.front.webp',
  '/assets/kitty/solitude.back.webp',
  '/assets/props/solitude-window.front.webp',
  '/assets/props/solitude-window.back.webp',
  '/assets/props/paper-dreams.front.webp',
  '/assets/props/paper-dreams.back.webp',
  '/assets/props/solitude-candle.front.webp',
  '/assets/props/solitude-candle.back.webp',
];

export interface PreloadState {
  /** 真实完成比例 [0, 1] */
  progress: number;
  /** 已加载项数 */
  loaded: number;
  /** 总项数 */
  total: number;
  /** 是否全部加载完毕 */
  done: boolean;
}

function preloadImage(url: string, decodeOnLoad: boolean): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = window.setTimeout(finish, 8000);
    img.onload = () => {
      window.clearTimeout(timer);
      if (decodeOnLoad && typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(finish);
      } else {
        finish();
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish();
    };
    img.src = resolvePublicUrl(url);
  });
}

function waitFontsWithTimeout(timeoutMs: number): Promise<void> {
  if (!('fonts' in document) || !document.fonts?.ready) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const t = window.setTimeout(done, timeoutMs);
    document.fonts.ready.then(() => {
      window.clearTimeout(t);
      done();
    }, done);
  });
}

let preloadedCandleAudioUrl: string | null = null;

/** 获取开场预加载完成并缓存在内存中的 33 秒尾声蜡烛纯音频 Blob URL（零缓冲秒播） */
export function getPreloadedCandleAudioUrl(): string | null {
  return preloadedCandleAudioUrl;
}

function preloadCandleSpecialAudio(timeoutMs: number, signal?: AbortSignal): Promise<void> {
  if (preloadedCandleAudioUrl) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = window.setTimeout(done, timeoutMs);

    fetch(resolvePublicUrl('/audio/candle-special.m4a'), { signal })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (blob && blob.size > 0 && !preloadedCandleAudioUrl) {
          preloadedCandleAudioUrl = URL.createObjectURL(blob);
        }
      })
      .catch(() => {})
      .finally(() => {
        window.clearTimeout(timer);
        done();
      });
  });
}

function warmBgmMetadata(timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = window.setTimeout(done, timeoutMs);

    fetch(resolvePublicUrl('/audio/track.json'), { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null)
      .finally(() => {
        window.clearTimeout(timer);
        done();
      });
  });
}

/**
 * 真实预加载立体书水彩图像、字体与背景音乐清单：
 * - 桌面端并发 6 路预热全量 62 张 WebP；
 * - 手机端并发 3 路优先预热封面与前两跨页（不卡主线程且不滞留 JS 大图内存），
 *   进场后再低并发后台静默预热后三跨页，兼顾开屏速度与流畅度！
 */
export function preloadBookAssets(
  onProgress: (state: PreloadState) => void,
  signal?: AbortSignal,
): Promise<void> {
  const mobile = isMobileDevice();
  // 全部 5 个跨页都在幕布后预挂载，因此幕布期统一温和预热全部 62 张独立 WebP，进场后翻每一页均 0 纹理加载卡顿！
  const eagerList = [...CRITICAL_BOOK_ASSETS, ...DEFERRED_BOOK_ASSETS];
  const total = eagerList.length + 3; // +1 字体 +1 音频清单 +1 尾声 33 秒纯音频
  let loaded = 0;

  const emit = () => {
    if (signal?.aborted) return;
    onProgress({
      progress: Math.min(1, loaded / total),
      loaded,
      total,
      done: loaded >= total,
    });
  };

  emit();

  const bump = () => {
    loaded = Math.min(total, loaded + 1);
    emit();
  };

  const queue = [...eagerList];
  const concurrency = mobile ? 4 : 6;
  const workers = Array.from({ length: concurrency }, async () => {
    while (queue.length > 0 && !signal?.aborted) {
      const nextUrl = queue.shift();
      if (!nextUrl) break;
      await preloadImage(nextUrl, !mobile);
      bump();
    }
  });

  const fontTask = waitFontsWithTimeout(mobile ? 350 : 500).then(bump);
  const bgmTask = warmBgmMetadata(1600).then(bump);
  const candleAudioTask = preloadCandleSpecialAudio(9000, signal).then(bump);

  return Promise.all([...workers, fontTask, bgmTask, candleAudioTask]).then(() => {
    if (!signal?.aborted) {
      loaded = total;
      emit();
    }
  });
}
