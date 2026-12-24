import * as THREE from 'three';
import { PALETTE } from './PaperMaterials';

const loader = new THREE.TextureLoader();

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
 * 加载静态手绘水彩贴图（用于立片、松枝、旋转木马等独立 WebP 资产）
 */
export function loadWatercolorTexture(url: string): THREE.Texture {
  const tex = loader.load(resolvePublicUrl(url));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = isMobileDevice() ? 1 : 4;
  return tex;
}

/**
 * 加载整页手绘水彩底图（CanvasTexture 包装，图片异步到达后自动叠加纤细章节印刷字并刷新 GPU）
 * 手机端自动按 0.75× 渲染离屏画布（768×988），节省约 44% 显存且保持文字排版坐标 100% 一致
 */
export function createPaintedPageTexture(
  imageUrl: string,
  overlay?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  width = 1024,
  height = 1316,
): THREE.CanvasTexture {
  const mobile = isMobileDevice();
  const resScale = mobile ? 0.75 : 1;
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
