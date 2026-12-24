/**
 * 离线水彩纸艺资产后处理管线（docs/02-art-bible.md §4.1）
 *
 * 支持 5 类专业纸艺工艺：
 * 1. processDieCut       — 边界泛洪抠图（保护内部白雪与白猫毛）+ 暖米模切白边 + 360° 背面淡墨剪影
 * 2. processAuroraVeil   — 真实水彩透明分离（White-Matte Pigment Unpremultiply），丝滑无白边极光丝带
 * 3. processVFoldCabin   — 完整童话木屋抠图模切后，精准沿中轴垂线拆分为左翼/右翼双面 V-Fold 纹理
 * 4. processFullArt      — 封面 / 封底 / 无缝伞顶布纹 / 礼盒纸高清 WebP
 * 5. processDoubleSpread — 全景双页底画精准对半切分为 left.webp + right.webp
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(process.cwd());
const RAW_DIR = path.join(ROOT, 'raw-assets');
const OUT_DIR = path.join(ROOT, 'public/assets');

/** 核心工具：边界连通泛洪抠图 + 紧裁 + 暖米模切白边，返回裁剪后的正面/背面 RGBA Buffer */
async function buildDieCutBuffers(inputFile, opts = {}) {
  const {
    maxDim = 768,
    whiteThreshold = 236,
    featherRange = 24,
    borderPx = 6,
    keepLeftFlush = false,
    forceSquareCenter = false,
  } = opts;

  const src = sharp(inputFile).ensureAlpha();
  const meta = await src.metadata();
  const scale = Math.min(1, maxDim / Math.max(meta.width ?? maxDim, meta.height ?? maxDim));
  const w = Math.max(1, Math.round((meta.width ?? maxDim) * scale));
  const h = Math.max(1, Math.round((meta.height ?? maxDim) * scale));

  const { data } = await src.resize(w, h, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });

  // 1. 四边 BFS 泛洪，仅标记外部连通背景白（100% 保护小红花白毛、雪人雪球、松枝积雪！）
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
    return minC >= whiteThreshold && maxC - minC <= 22;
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

  // 边界羽化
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

  // 计算紧裁包围盒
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
  if (maxX <= minX || maxY <= minY) {
    throw new Error(`Empty foreground mask for ${inputFile}`);
  }

  const pad = borderPx + 6;
  let cropX = keepLeftFlush ? minX : Math.max(0, minX - pad);
  let cropY = Math.max(0, minY - pad);
  let cropR = Math.min(w - 1, maxX + pad);
  let cropB = Math.min(h - 1, maxY + pad);

  if (forceSquareCenter) {
    const cx = Math.round((minX + maxX) / 2);
    const cy = Math.round((minY + maxY) / 2);
    const half = Math.ceil(Math.max(maxX - minX, maxY - minY) / 2) + pad;
    cropX = Math.max(0, cx - half);
    cropY = Math.max(0, cy - half);
    cropR = Math.min(w - 1, cx + half);
    cropB = Math.min(h - 1, cy + half);
  }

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
      const inBorder = dilated[ci] === 1;

      const fp = ci * 4;
      if (inBorder) {
        frontBuf[fp] = Math.round(paperR * (1 - a) + data[sp] * a);
        frontBuf[fp + 1] = Math.round(paperG * (1 - a) + data[sp + 1] * a);
        frontBuf[fp + 2] = Math.round(paperB * (1 - a) + data[sp + 2] * a);
        frontBuf[fp + 3] = 255;
      }

      const mx = cw - 1 - x;
      const bp = (y * cw + mx) * 4;
      if (inBorder) {
        const inkStrength = a * 0.16;
        const lum = data[sp] * 0.3 + data[sp + 1] * 0.59 + data[sp + 2] * 0.11;
        const sepiaR = Math.min(255, lum * 0.96);
        const sepiaG = Math.min(255, lum * 0.9);
        const sepiaB = Math.min(255, lum * 0.82);
        backBuf[bp] = Math.round(backR * (1 - inkStrength) + sepiaR * inkStrength);
        backBuf[bp + 1] = Math.round(backG * (1 - inkStrength) + sepiaG * inkStrength);
        backBuf[bp + 2] = Math.round(backB * (1 - inkStrength) + sepiaB * inkStrength);
        backBuf[bp + 3] = 255;
      }
    }
  }

  return { frontBuf, backBuf, cw, ch };
}

async function processDieCut(inputFile, outBasePath, opts = {}) {
  const { frontBuf, backBuf, cw, ch } = await buildDieCutBuffers(inputFile, opts);
  await fs.mkdir(path.dirname(outBasePath), { recursive: true });
  await sharp(frontBuf, { raw: { width: cw, height: ch, channels: 4 } })
    .webp({ quality: 90, alphaQuality: 100 })
    .toFile(`${outBasePath}.front.webp`);

  await sharp(backBuf, { raw: { width: cw, height: ch, channels: 4 } })
    .webp({ quality: 86, alphaQuality: 100 })
    .toFile(`${outBasePath}.back.webp`);

  console.log(`[die-cut] ${path.basename(inputFile)} -> ${cw}x${ch} (${path.relative(ROOT, outBasePath)})`);
}

/**
 * 真实水彩透明分离（专用于 Spread 1 极光丝带）：
 * 将白纸上柔和淡彩极光还原为纯正半透明水彩颜料 + 柔边羽化 Alpha，绝无硬白边！
 */
async function processAuroraVeil(inputFile, outFile) {
  const maxW = 1280;
  const src = sharp(inputFile).ensureAlpha();
  const meta = await src.metadata();
  const scale = Math.min(1, maxW / (meta.width ?? maxW));
  const w = Math.round((meta.width ?? maxW) * scale);
  const h = Math.round((meta.height ?? 720) * scale);

  const { data } = await src.resize(w, h).raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(w * h * 4);

  let minY = h;
  let maxY = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      // 颜料浓度 = 距纯白纸底的最大色差
      const ink = Math.max(255 - r, 255 - g, 255 - b) / 255;
      // 柔和阈值映射：纸白(ink<0.025)完全透明，淡彩水彩映射为柔和半透明(0..0.92)
      const alphaF = Math.max(0, Math.min(0.92, (ink - 0.022) / 0.28));
      const aByte = Math.round(alphaF * 255);

      if (aByte > 8) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        // 反向解混还原真实水彩原色，防止半透明发灰
        const inv = Math.max(0.28, alphaF);
        out[i] = Math.max(0, Math.min(255, Math.round(255 - (255 - r) / inv)));
        out[i + 1] = Math.max(0, Math.min(255, Math.round(255 - (255 - g) / inv)));
        out[i + 2] = Math.max(0, Math.min(255, Math.round(255 - (255 - b) / inv)));
        out[i + 3] = aByte;
      }
    }
  }

  const cropTop = Math.max(0, minY - 12);
  const cropH = Math.min(h - cropTop, maxY - minY + 24);
  await fs.mkdir(path.dirname(outFile), { recursive: true });
  await sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: 0, top: cropTop, width: w, height: cropH })
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(outFile);

  console.log(`[aurora-veil] ${path.basename(inputFile)} -> ${w}x${cropH} (${path.relative(ROOT, outFile)})`);
}

/**
 * 童话木屋中轴精准拆分：生成 V-Fold 左翼与右翼双面模切纹理
 */
async function processVFoldCabin(inputFile, outDir) {
  const { frontBuf, backBuf, cw, ch } = await buildDieCutBuffers(inputFile, {
    maxDim: 960,
    whiteThreshold: 235,
    borderPx: 5,
  });

  const halfW = Math.floor(cw / 2);
  const rightW = cw - halfW;

  await fs.mkdir(outDir, { recursive: true });

  const frontImg = sharp(frontBuf, { raw: { width: cw, height: ch, channels: 4 } });
  const backImg = sharp(backBuf, { raw: { width: cw, height: ch, channels: 4 } });

  // 正面左半 (0..halfW) 与右半 (halfW..cw)
  await frontImg.clone().extract({ left: 0, top: 0, width: halfW, height: ch })
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(path.join(outDir, 'cabin-left.front.webp'));

  await frontImg.clone().extract({ left: halfW, top: 0, width: rightW, height: ch })
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(path.join(outDir, 'cabin-right.front.webp'));

  // 注意 backBuf 已水平镜像，故左翼背面在右侧 (rightW..cw)，右翼背面在左侧 (0..rightW)
  await backImg.clone().extract({ left: rightW, top: 0, width: halfW, height: ch })
    .webp({ quality: 86, alphaQuality: 100 })
    .toFile(path.join(outDir, 'cabin-left.back.webp'));

  await backImg.clone().extract({ left: 0, top: 0, width: rightW, height: ch })
    .webp({ quality: 86, alphaQuality: 100 })
    .toFile(path.join(outDir, 'cabin-right.back.webp'));

  console.log(`[vfold-cabin] ${path.basename(inputFile)} -> left(${halfW}x${ch}) + right(${rightW}x${ch})`);
}

async function processFullArt(inputFile, outFile, width, height) {
  await fs.mkdir(path.dirname(outFile), { recursive: true });
  await sharp(inputFile)
    .resize(width, height, { fit: 'cover', position: 'center' })
    .webp({ quality: 90 })
    .toFile(outFile);
  console.log(`[full-art] ${path.basename(inputFile)} -> ${width}x${height} (${path.relative(ROOT, outFile)})`);
}

async function processDoubleSpreadBg(inputFile, outDir, pageWidth = 1024, pageHeight = 1316) {
  await fs.mkdir(outDir, { recursive: true });
  const totalW = pageWidth * 2;
  const fullBuf = await sharp(inputFile)
    .resize(totalW, pageHeight, { fit: 'cover', position: 'center' })
    .toBuffer();

  await sharp(fullBuf)
    .extract({ left: 0, top: 0, width: pageWidth, height: pageHeight })
    .webp({ quality: 90 })
    .toFile(path.join(outDir, 'left.webp'));

  await sharp(fullBuf)
    .extract({ left: pageWidth, top: 0, width: pageWidth, height: pageHeight })
    .webp({ quality: 90 })
    .toFile(path.join(outDir, 'right.webp'));

  console.log(`[spread-bg] ${path.basename(inputFile)} -> left/right ${pageWidth}x${pageHeight}`);
}

async function findRaw(stem) {
  for (const ext of ['.png', '.jpg', '.jpeg', '.webp']) {
    const p = path.join(RAW_DIR, `${stem}${ext}`);
    try {
      await fs.access(p);
      return p;
    } catch {
      // continue
    }
  }
  return null;
}

async function main() {
  const jobs = [
    async () => {
      const f = await findRaw('cover-front');
      if (f) await processFullArt(f, path.join(OUT_DIR, 'cover/front.webp'), 1024, 1320);
    },
    async () => {
      const f = await findRaw('cover-back');
      if (f) await processFullArt(f, path.join(OUT_DIR, 'cover/back.webp'), 1024, 1320);
    },
    async () => {
      for (const pose of ['lookup', 'ski', 'tiptoe', 'peek', 'ride', 'wish']) {
        const f = await findRaw(`kitty-${pose}`);
        if (f) {
          await processDieCut(f, path.join(OUT_DIR, `kitty/${pose}`), {
            maxDim: 760,
            whiteThreshold: 234,
            borderPx: 7,
          });
        }
      }
    },
    async () => {
      const f = await findRaw('aurora-veil');
      if (f) await processAuroraVeil(f, path.join(OUT_DIR, 'props/aurora-veil.webp'));
    },
    async () => {
      const f = await findRaw('cabin-facade');
      if (f) await processVFoldCabin(f, path.join(OUT_DIR, 'props'));
    },
    async () => {
      const f = await findRaw('star-wheel');
      if (f) {
        await processDieCut(f, path.join(OUT_DIR, 'props/star-wheel'), {
          maxDim: 640,
          whiteThreshold: 235,
          borderPx: 4,
          forceSquareCenter: true,
        });
      }
    },
    async () => {
      const f = await findRaw('tree-fin');
      if (f) {
        await processDieCut(f, path.join(OUT_DIR, 'props/tree-fin'), {
          maxDim: 1024,
          whiteThreshold: 235,
          borderPx: 4,
          keepLeftFlush: true,
        });
      }
    },
    async () => {
      const f = await findRaw('ski-mountain');
      if (f) {
        await processDieCut(f, path.join(OUT_DIR, 'props/ski-mountain'), {
          maxDim: 1024,
          whiteThreshold: 245,
          featherRange: 18,
          borderPx: 6,
        });
      }
    },
    async () => {
      const props = [
        ['snow-hill', 'props/snow-hill', 900],
        ['crescent-moon', 'props/crescent-moon', 720],
        ['snowman', 'props/snowman', 760],
        ['carousel-horse', 'props/carousel-horse', 680],
        ['pine-tree', 'props/pine-tree', 740],
        ['street-lamp', 'props/street-lamp', 640],
        ['star-topper', 'props/star-topper', 560],
        ['star-four', 'props/star-four', 560],
        ['telescope-lantern', 'props/telescope-lantern', 640],
        ['star-cloud', 'props/star-cloud', 720],
        ['reindeer', 'props/reindeer', 680],
        ['ski-signpost', 'props/ski-signpost', 680],
        ['ski-gondola', 'props/ski-gondola', 640],
        ['gift-pile', 'props/gift-pile', 720],
        ['cocoa-booth', 'props/cocoa-booth', 720],
        ['snow-fence', 'props/snow-fence', 720],
      ];
      for (const [stem, outRel, maxDim] of props) {
        const f = await findRaw(stem);
        if (f) {
          await processDieCut(f, path.join(OUT_DIR, outRel), {
            maxDim,
            whiteThreshold: 234,
            borderPx: 6,
          });
        }
      }
    },
    async () => {
      const f = await findRaw('carousel-panel');
      if (f) await processFullArt(f, path.join(OUT_DIR, 'props/carousel-panel.webp'), 768, 1024);
    },
    async () => {
      const f = await findRaw('gift-wrap');
      if (f) await processFullArt(f, path.join(OUT_DIR, 'props/gift-wrap.webp'), 1024, 1024);
    },
    async () => {
      const f = await findRaw('window-vista');
      if (f) await processFullArt(f, path.join(OUT_DIR, 'stage/window-vista.webp'), 1600, 900);
    },
    async () => {
      const bgs = [
        ['spread1-bg', 'spreads/01-aurora'],
        ['spread-ski-bg', 'spreads/02-ski'],
        ['spread2-bg', 'spreads/02-snowman'],
        ['spread3-bg', 'spreads/03-carousel'],
        ['spread4-bg', 'spreads/04-tree'],
      ];
      for (const [stem, outRel] of bgs) {
        const f = await findRaw(stem);
        if (f) await processDoubleSpreadBg(f, path.join(OUT_DIR, outRel));
      }
    },
  ];

  for (const job of jobs) {
    await job();
  }
  console.log('Asset processing complete!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
