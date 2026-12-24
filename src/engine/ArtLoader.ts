import * as THREE from 'three';
import { PALETTE } from './PaperMaterials';

const loader = new THREE.TextureLoader();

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
  tex.anisotropy = 4;
  return tex;
}

/**
 * 加载整页手绘水彩底图（CanvasTexture 包装，图片异步到达后自动叠加纤细章节印刷字并刷新 GPU）
 */
export function createPaintedPageTexture(
  imageUrl: string,
  overlay?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  width = 1024,
  height = 1316,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // 初始暖米冷压纸底色（加载完成前绝不闪黑）
  ctx.fillStyle = PALETTE.paperIvory;
  ctx.fillRect(0, 0, width, height);
  overlay?.(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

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
