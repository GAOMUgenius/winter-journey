import * as THREE from 'three';
import { PALETTE } from './PaperMaterials';

const loader = new THREE.TextureLoader();
const textureCache = new Map<string, THREE.Texture>();

/** 统一判断移动端/触控设备，用于自适应贴图显存与渲染降载 */
export function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const smallViewport = Math.min(window.innerWidth, window.innerHeight) < 768;
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return smallViewport || coarsePointer || 'ontouchstart' in window;
}

/**
 * 将站内静态资源路径（如 `/assets/...`）统一解析为兼容根路径与 GitHub Pages 子路径的 URL
 */
export function resolvePublicUrl(url: string): string {
  if (/^(https?:|blob:|data:)/i.test(url)) return url;
  const clean = url.replace(/^\/+/, '');
  const base = import.meta.env.BASE_URL || './';
  return base.endsWith('/') ? `${base}${clean}` : `${base}/${clean}`;
}

/**
 * 加载静态手绘水彩贴图（全局按 URL 缓存复用，松树/星星/路灯等共享素材只上传一份 GPU 显存！）
 */
export function loadWatercolorTexture(url: string): THREE.Texture {
  const resolved = resolvePublicUrl(url);
  const existing = textureCache.get(resolved);
  if (existing) return existing;

  const tex = loader.load(resolved);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = isMobileDevice() ? 1 : 4;
  // 由全局缓存统一管理生命周期，防止单个跨页 dispose 时误毁其他跨页共享贴图
  tex.dispose = () => {};
  textureCache.set(resolved, tex);
  return tex;
}

/** 在整本立体书引擎彻底卸载时释放所有共享缓存贴图（兼容 React StrictMode 重挂载） */
export function disposeCachedTextures(): void {
  for (const tex of textureCache.values()) {
    THREE.Texture.prototype.dispose.call(tex);
  }
  textureCache.clear();
}

/**
 * 加载整页手绘水彩底图（CanvasTexture 包装，图片异步到达后自动叠加纤细章节印刷字并刷新 GPU）
 * 手机端自动按 0.5× 渲染离屏画布（512×658，对手机单页宽度仍为 2× 超采样，显存直降 75%！）
 */
export function createPaintedPageTexture(
  imageUrl: string,
  overlay?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  width = 1024,
  height = 1316,
): THREE.CanvasTexture {
  const mobile = isMobileDevice();
  const resScale = mobile ? 0.5 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * resScale);
  canvas.height = Math.round(height * resScale);
  const ctx = canvas.getContext('2d')!;
  if (resScale !== 1) {
    ctx.scale(resScale, resScale);
  }

  // 初始暖米冷压纸底色（加载完成前绝不闪黑）
  ctx.fillStyle = PALETTE.paperIvory;
  ctx.fillRect(0, 0, width, height);
  overlay?.(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = mobile ? 1 : 4;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    overlay?.(ctx, width, height);
    tex.needsUpdate = true;
  };
  img.src = resolvePublicUrl(imageUrl);

  return tex;
}

/**
 * 加载带模切暖米白边的双面水彩纸片纹理对（正面 *.front.webp + 360° 背面 *.back.webp）
 */
export function loadDieCutPair(baseUrl: string): { front: THREE.Texture; back: THREE.Texture } {
  return {
    front: loadWatercolorTexture(`${baseUrl}.front.webp`),
    back: loadWatercolorTexture(`${baseUrl}.back.webp`),
  };
}
