import { resolvePublicUrl } from './ArtLoader';

/**
 * 立体书全量核心水彩贴图清单（共约 4.5 MB，并发预热后整本书每页翻页均零白屏、零闪烁）
 */
const BOOK_IMAGE_ASSETS: readonly string[] = [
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
  // 第五跨页：立起来的圣诞树
  '/assets/spreads/04-tree/left.webp',
  '/assets/spreads/04-tree/right.webp',
  '/assets/kitty/wish.front.webp',
  '/assets/kitty/wish.back.webp',
  '/assets/props/tree-fin.front.webp',
  '/assets/props/tree-fin.back.webp',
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

// 保持轻微引用防止刚解码的贴图在翻页前被浏览器立即回收
const preloadedImages: HTMLImageElement[] = [];

function preloadImage(url: string): Promise<void> {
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
      preloadedImages.push(img);
      if (typeof img.decode === 'function') {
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
 * 真实预加载整本立体书的所有水彩图像、字体与背景音乐元数据，并按并发池持续回报进度
 */
export function preloadBookAssets(
  onProgress: (state: PreloadState) => void,
  signal?: AbortSignal,
): Promise<void> {
  const total = BOOK_IMAGE_ASSETS.length + 2; // +1 字体 +1 音频元数据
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

  // 以 6 并发池加载所有手绘水彩 WebP，既快又让进度条顺滑递增
  const queue = [...BOOK_IMAGE_ASSETS];
  const CONCURRENCY = 6;
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length > 0 && !signal?.aborted) {
      const nextUrl = queue.shift();
      if (!nextUrl) break;
      await preloadImage(nextUrl);
      bump();
    }
  });

  const fontTask = waitFontsWithTimeout(1600).then(bump);
  const bgmTask = warmBgmMetadata(2000).then(bump);

  return Promise.all([...workers, fontTask, bgmTask]).then(() => {
    if (!signal?.aborted) {
      loaded = total;
      emit();
    }
  });
}
