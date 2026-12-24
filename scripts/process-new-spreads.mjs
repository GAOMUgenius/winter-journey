/**
 * 批量后处理新增 3 大跨页（雪落富士山、企鹅圣诞礼物、圣诞帽大鲸鱼）的 12 组手绘水彩素材
 * 严格沿用全书统一的暖米纸模切白边 + 360° 背面淡墨剪影，并支持门洞/冰拱内部镂空泛洪！
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(process.cwd());
const RAW_DIR = path.join(ROOT, 'raw-assets');
const OUT_DIR = path.join(ROOT, 'public/assets');

async function processDieCut(inputFile, outBasePath, opts = {}) {
  const {
    maxDim = 760,
    whiteThreshold = 236,
    featherRange = 22,
    borderPx = 6,
    interiorSeeds = [],
  } = opts;

  const src = sharp(inputFile).ensureAlpha();
  const meta = await src.metadata();
  const scale = Math.min(1, maxDim / Math.max(meta.width ?? maxDim, meta.height ?? maxDim));
  const targetW = Math.max(1, Math.round((meta.width ?? maxDim) * scale));
  const targetH = Math.max(1, Math.round((meta.height ?? maxDim) * scale));

  const { data, info } = await src
    .resize(targetW, targetH, { fit: 'inside' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;

  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let qHead = 0;
  let qTail = 0;

  const isNearWhite = (idx) => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    return minC >= whiteThreshold && maxC - minC <= 20;
  };

  const tryEnqueue = (x, y) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (bgMask[idx]) return;
    if (isNearWhite(idx)) {
      bgMask[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryEnqueue(0, y);
    tryEnqueue(w - 1, y);
  }
  // 内部镂空种子点（鸟居门框内孔、冰拱门洞等）
  for (const [nx, ny] of interiorSeeds) {
    tryEnqueue(Math.round(nx * (w - 1)), Math.round(ny * (h - 1)));
  }

  while (qHead < qTail) {
    const cur = queue[qHead++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    tryEnqueue(cx - 1, cy);
    tryEnqueue(cx + 1, cy);
    tryEnqueue(cx, cy - 1);
    tryEnqueue(cx, cy + 1);
  }

  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    alpha[i] = bgMask[i] ? 0 : data[i * 4 + 3];
  }

  // 边界柔和羽化
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (bgMask[idx]) continue;
      if (bgMask[idx - 1] || bgMask[idx + 1] || bgMask[idx - w] || bgMask[idx + w]) {
        const p = idx * 4;
        const lum = (data[p] + data[p + 1] + data[p + 2]) / 3;
        if (lum > whiteThreshold - featherRange) {
          const factor = Math.max(0, Math.min(1, (whiteThreshold - lum) / featherRange));
          alpha[idx] = Math.round(alpha[idx] * factor);
        }
      }
    }
  }

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (alpha[y * w + x] > 35) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const pad = borderPx + 6;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropR = Math.min(w - 1, maxX + pad);
  const cropB = Math.min(h - 1, maxY + pad);
  const cw = cropR - cropX + 1;
  const ch = cropB - cropY + 1;

  const solid = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      solid[y * cw + x] = alpha[(cropY + y) * w + (cropX + x)] > 40 ? 1 : 0;
    }
  }

  const dilated = new Uint8Array(cw * ch);
  const r2 = borderPx * borderPx;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      if (!solid[y * cw + x]) continue;
      for (let dy = -borderPx; dy <= borderPx; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= ch) continue;
        for (let dx = -borderPx; dx <= borderPx; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= cw) continue;
          dilated[ny * cw + nx] = 1;
        }
      }
    }
  }

  const frontBuf = Buffer.alloc(cw * ch * 4);
  const backBuf = Buffer.alloc(cw * ch * 4);
  const paperR = 246;
  const paperG = 239;
  const paperB = 226;
  const backR = 236;
  const backG = 227;
  const backB = 208;

  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const ci = y * cw + x;
      const srcIdx = (cropY + y) * w + (cropX + x);
      const sp = srcIdx * 4;
      const a = alpha[srcIdx] / 255;
      if (dilated[ci] !== 1) continue;

      const fp = ci * 4;
      frontBuf[fp] = Math.round(paperR * (1 - a) + data[sp] * a);
      frontBuf[fp + 1] = Math.round(paperG * (1 - a) + data[sp + 1] * a);
      frontBuf[fp + 2] = Math.round(paperB * (1 - a) + data[sp + 2] * a);
      frontBuf[fp + 3] = 255;

      const mx = cw - 1 - x;
      const bp = (y * cw + mx) * 4;
      const inkStrength = a * 0.16;
      const lum = data[sp] * 0.3 + data[sp + 1] * 0.59 + data[sp + 2] * 0.11;
      backBuf[bp] = Math.round(backR * (1 - inkStrength) + Math.min(255, lum * 0.96) * inkStrength);
      backBuf[bp + 1] = Math.round(backG * (1 - inkStrength) + Math.min(255, lum * 0.9) * inkStrength);
      backBuf[bp + 2] = Math.round(backB * (1 - inkStrength) + Math.min(255, lum * 0.82) * inkStrength);
      backBuf[bp + 3] = 255;
    }
  }

  await fs.mkdir(path.dirname(outBasePath), { recursive: true });
  await sharp(frontBuf, { raw: { width: cw, height: ch, channels: 4 } })
    .webp({ quality: 90, alphaQuality: 100 })
    .toFile(`${outBasePath}.front.webp`);
  await sharp(backBuf, { raw: { width: cw, height: ch, channels: 4 } })
    .webp({ quality: 86, alphaQuality: 100 })
    .toFile(`${outBasePath}.back.webp`);

  console.log(
    `[die-cut] ${path.relative(ROOT, outBasePath)} -> ${cw}x${ch} (aspect ${(cw / ch).toFixed(3)})`,
  );
}

async function processDoubleSpreadBg(inputFile, outDir, pageWidth = 1024, pageHeight = 1316) {
  await fs.mkdir(outDir, { recursive: true });
  const fullBuf = await sharp(inputFile)
    .resize(pageWidth * 2, pageHeight, { fit: 'cover', position: 'center' })
    .toBuffer();
  await sharp(fullBuf)
    .extract({ left: 0, top: 0, width: pageWidth, height: pageHeight })
    .webp({ quality: 88 })
    .toFile(path.join(outDir, 'left.webp'));
  await sharp(fullBuf)
    .extract({ left: pageWidth, top: 0, width: pageWidth, height: pageHeight })
    .webp({ quality: 88 })
    .toFile(path.join(outDir, 'right.webp'));
  console.log(`[spread-bg] ${path.relative(ROOT, outDir)} -> left/right ${pageWidth}x${pageHeight}`);
}

async function main() {
  // 3 张双页底图
  await processDoubleSpreadBg(path.join(RAW_DIR, 'spread-fuji-bg.jpg'), path.join(OUT_DIR, 'spreads/05-fuji'));
  await processDoubleSpreadBg(path.join(RAW_DIR, 'spread-penguins-bg.jpg'), path.join(OUT_DIR, 'spreads/06-penguins'));
  await processDoubleSpreadBg(path.join(RAW_DIR, 'spread-whale-bg.jpg'), path.join(OUT_DIR, 'spreads/07-whale'));

  // 3 张小红花新姿势
  await processDieCut(path.join(RAW_DIR, 'kitty-fuji.jpg'), path.join(OUT_DIR, 'kitty/fuji'), {
    maxDim: 700,
    whiteThreshold: 238,
    borderPx: 6,
  });
  await processDieCut(path.join(RAW_DIR, 'kitty-gift.jpg'), path.join(OUT_DIR, 'kitty/gift'), {
    maxDim: 700,
    whiteThreshold: 238,
    borderPx: 6,
  });
  await processDieCut(path.join(RAW_DIR, 'kitty-boat.jpg'), path.join(OUT_DIR, 'kitty/boat'), {
    maxDim: 760,
    whiteThreshold: 242,
    featherRange: 18,
    borderPx: 6,
  });

  // 6 张新主景道具立片
  await processDieCut(path.join(RAW_DIR, 'fuji-mountain.jpg'), path.join(OUT_DIR, 'props/fuji-mountain'), {
    maxDim: 1024,
    whiteThreshold: 246,
    featherRange: 16,
    borderPx: 6,
  });
  await processDieCut(path.join(RAW_DIR, 'fuji-torii.jpg'), path.join(OUT_DIR, 'props/fuji-torii'), {
    maxDim: 760,
    whiteThreshold: 238,
    borderPx: 5,
    // 镂空鸟居上梁中间左右两个小门洞
    interiorSeeds: [
      [0.39, 0.36],
      [0.61, 0.36],
    ],
  });
  await processDieCut(path.join(RAW_DIR, 'penguins-group.jpg'), path.join(OUT_DIR, 'props/penguins-group'), {
    maxDim: 780,
    whiteThreshold: 242,
    featherRange: 18,
    borderPx: 6,
  });
  await processDieCut(path.join(RAW_DIR, 'penguin-igloo.jpg'), path.join(OUT_DIR, 'props/penguin-igloo'), {
    maxDim: 820,
    whiteThreshold: 245,
    featherRange: 16,
    borderPx: 5,
    // 镂空右侧冰拱门洞中心纯白区域
    interiorSeeds: [[0.67, 0.42]],
  });
  await processDieCut(path.join(RAW_DIR, 'christmas-whale.jpg'), path.join(OUT_DIR, 'props/christmas-whale'), {
    maxDim: 920,
    whiteThreshold: 244,
    featherRange: 18,
    borderPx: 6,
  });
  await processDieCut(path.join(RAW_DIR, 'ocean-wave.jpg'), path.join(OUT_DIR, 'props/ocean-wave'), {
    maxDim: 900,
    whiteThreshold: 244,
    featherRange: 16,
    borderPx: 4,
  });

  console.log('All 12 new spread assets processed!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
