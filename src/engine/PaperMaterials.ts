import * as THREE from 'three';
import { isMobileDevice } from './ArtLoader';

/**
 * 复古《小王子》圣诞绘本调色板（见 docs/02-art-bible.md）
 */
export const PALETTE = {
  paperIvory: '#F7F1E3',
  paperWarm: '#EFE6D2',
  paperBorder: '#F5EFE2',
  paperBack: '#EBE2CE',
  midnightIndigo: '#1B2A4A',
  deepSky: '#111C33',
  candleGold: '#F2C166',
  warmGlow: '#FFD98E',
  berryRed: '#B84A49',
  pineGreen: '#3D6354',
  pineLight: '#547F6D',
  auroraMint: '#6EC4A7',
  auroraLilac: '#8C7BB8',
  inkBrown: '#4A433D',
  kittyBlueGray: '#8C929A',
  kittyCream: '#D8CEBE',
  kittyWhite: '#F3EEE6',
  kittyEye: '#2A4866',
  kittyNose: '#C98C86',
} as const;

let cachedPaperNormalMap: THREE.CanvasTexture | null = null;
let cachedPaperGrainMap: THREE.CanvasTexture | null = null;
let cachedSoftCircleMap: THREE.CanvasTexture | null = null;

/**
 * 程序化生成无缝冷压水彩纸法线贴图（300g Cold-Press Paper Normal Map）
 */
export function getPaperNormalMap(): THREE.CanvasTexture {
  if (cachedPaperNormalMap) return cachedPaperNormalMap;

  const size = 256;
  const heightField = new Float32Array(size * size);

  // 确定性伪随机（保证每次渲染一致的纸纤维颗粒）
  let seed = 1225;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  // 基础细颗粒 + 冷压水彩纸柔和凹凸（通过双层平滑实现）
  const raw = new Float32Array(size * size);
  for (let i = 0; i < raw.length; i++) {
    raw[i] = rand();
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const sx = (x + dx + size) % size;
          const sy = (y + dy + size) % size;
          sum += raw[sy * size + sx];
        }
      }
      const fine = raw[y * size + x] * 0.28;
      const coarse = (sum / 9) * 0.72;
      // 叠加轻微纸纤维横纹
      const fiber = Math.sin((y / size) * Math.PI * 36) * 0.04;
      heightField[y * size + x] = fine + coarse + fiber;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const strength = 1.65;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = heightField[y * size + ((x - 1 + size) % size)];
      const hR = heightField[y * size + ((x + 1) % size)];
      const hU = heightField[((y - 1 + size) % size) * size + x];
      const hD = heightField[((y + 1) % size) * size + x];

      const nx = (hL - hR) * strength;
      const ny = (hU - hD) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(((nx * invLen) * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round(((ny * invLen) * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedPaperNormalMap = tex;
  return tex;
}

/**
 * 程序化生成温暖冷压水彩纸颗粒明暗贴图（用于消除塑料平涂感）
 */
export function getPaperGrainMap(): THREE.CanvasTexture {
  if (cachedPaperGrainMap) return cachedPaperGrainMap;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#faf6ee';
  ctx.fillRect(0, 0, size, size);

  let seed = 20261225;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  // 水彩纸纤维斑点与微弱暖色晕染
  for (let i = 0; i < 4500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 1.8;
    const shade = rand() > 0.5 ? 'rgba(182, 166, 142, 0.09)' : 'rgba(255, 252, 245, 0.14)';
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 34;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(218, 203, 178, 0.07)');
    grad.addColorStop(1, 'rgba(218, 203, 178, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  cachedPaperGrainMap = tex;
  return tex;
}

/**
 * 柔和发光圆形贴图（用于雪花、星尘与微光粒子）
 */
export function getSoftCircleMap(): THREE.CanvasTexture {
  if (cachedSoftCircleMap) return cachedSoftCircleMap;

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 253, 246, 1)');
  grad.addColorStop(0.35, 'rgba(255, 248, 232, 0.72)');
  grad.addColorStop(0.7, 'rgba(255, 244, 214, 0.18)');
  grad.addColorStop(1, 'rgba(255, 244, 214, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSoftCircleMap = tex;
  return tex;
}

export interface PaperMaterialOptions {
  color?: THREE.ColorRepresentation;
  map?: THREE.Texture;
  roughness?: number;
  metalness?: number;
  side?: THREE.Side;
  transparent?: boolean;
  alphaTest?: number;
  emissive?: THREE.ColorRepresentation;
  emissiveMap?: THREE.Texture;
  emissiveIntensity?: number;
  normalScale?: number;
}

/**
 * 创建统一冷压水彩纸质感材质（带 X-Ray 透视切换标记）
 */
export function createPaperMaterial(options: PaperMaterialOptions = {}): THREE.MeshStandardMaterial {
  const mobile = isMobileDevice();
  const mat = new THREE.MeshStandardMaterial({
    color: options.color ?? PALETTE.paperIvory,
    map: options.map ?? getPaperGrainMap(),
    // 手机端关闭极细微的纸纹法线贴图（省去每像素 dFdx/dFdy 切线空间矩阵计算，小屏上肉眼无损却大幅提速！）
    normalMap: mobile ? undefined : getPaperNormalMap(),
    normalScale: mobile
      ? undefined
      : new THREE.Vector2(options.normalScale ?? 0.32, options.normalScale ?? 0.32),
    roughness: options.roughness ?? 0.91,
    metalness: options.metalness ?? 0.02,
    side: options.side ?? THREE.FrontSide,
    transparent: options.transparent ?? false,
    alphaTest: options.alphaTest ?? 0,
    emissive: options.emissive !== undefined ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
    emissiveMap: options.emissiveMap,
    emissiveIntensity: options.emissiveIntensity ?? 0,
  });
  mat.userData.isPaperMaterial = true;
  return mat;
}

/**
 * X-Ray 纸艺蓝图透视材质（Craft Inspector 专用）
 */
export function createXRayPaperMaterial(accent = '#7CC6FE'): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: accent,
    transparent: true,
    opacity: 0.22,
    wireframe: false,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

export function createXRayWireMaterial(accent = '#F2C166'): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: accent,
    transparent: true,
    opacity: 0.7,
    wireframe: true,
    depthWrite: false,
  });
}

/**
 * 辅助工具：绘制水彩风纸页底图 CanvasTexture（Phase 1 白模即具手绘绘本氛围）
 */
export function createWatercolorPageTexture(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  width = 1024,
  height = 1280,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // 底层暖米水彩纸色
  ctx.fillStyle = PALETTE.paperIvory;
  ctx.fillRect(0, 0, width, height);

  // 细微水彩边缘暗角
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    width * 0.2,
    width * 0.5,
    height * 0.5,
    width * 0.85,
  );
  vignette.addColorStop(0, 'rgba(255, 252, 244, 0.2)');
  vignette.addColorStop(1, 'rgba(186, 168, 138, 0.22)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  draw(ctx, width, height);

  // 叠加柔和纸张纤维噪点
  let seed = width * 31 + height * 17;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  ctx.fillStyle = 'rgba(120, 102, 82, 0.035)';
  for (let i = 0; i < 2400; i++) {
    ctx.fillRect(rand() * width, rand() * height, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
