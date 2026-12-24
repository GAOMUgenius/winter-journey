/**
 * 纯《小王子》手绘水彩风格网站分享预览图生成器：
 * - 从 raw-assets 原画无白边柔和抠取，合成 1200x630 横版 Open Graph 预览图、
 *   600x600 微信/移动端方图与 192x192 浏览器图标（favicon.png）
 */
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(process.cwd());
const RAW = path.join(ROOT, 'raw-assets');
const PUBLIC = path.join(ROOT, 'public');

/** 从纯白底原画提取无白边柔和羽化的水彩透明 PNG buffer */
async function extractWatercolor(inputFile, opts = {}) {
  const {
    maxDim = 720,
    whiteThreshold = 236,
    featherRange = 28,
    trimLeftEdge = false,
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

  const out = Buffer.from(data);
  for (let i = 0; i < w * h; i++) {
    if (bgMask[i]) {
      out[i * 4 + 3] = 0;
    }
  }

  // 两圈柔和抗锯齿羽化（消除纯白边缘生硬锯齿，让水彩自然融进雪夜背景）
  const edgeAlpha = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) edgeAlpha[i] = out[i * 4 + 3];

  for (let pass = 0; pass < 2; pass++) {
    const prev = Uint8Array.from(edgeAlpha);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (prev[idx] === 0) continue;
        if (
          prev[idx - 1] < 120 ||
          prev[idx + 1] < 120 ||
          prev[idx - w] < 120 ||
          prev[idx + w] < 120
        ) {
          const p = idx * 4;
          const lum = (out[p] + out[p + 1] + out[p + 2]) / 3;
          if (lum > whiteThreshold - featherRange) {
            const factor = Math.max(0, Math.min(1, (whiteThreshold - lum) / featherRange));
            edgeAlpha[idx] = Math.round(prev[idx] * factor);
          }
        }
      }
    }
  }
  for (let i = 0; i < w * h; i++) {
    out[i * 4 + 3] = edgeAlpha[i];
  }

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (out[(y * w + x) * 4 + 3] > 32) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const cropX = trimLeftEdge ? minX + 4 : Math.max(0, minX - 2);
  const cropY = Math.max(0, minY - 2);
  const cropW = Math.min(w - cropX, maxX - cropX + 3);
  const cropH = Math.min(h - cropY, maxY - cropY + 3);

  const buf = await sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: cropX, top: cropY, width: cropW, height: cropH })
    .png()
    .toBuffer();

  return { buf, width: cropW, height: cropH };
}

/** 生成全对称手绘水彩圣诞树（将 tree-fin 沿直边镜像无缝拼接） */
async function buildFullWatercolorTree(targetHeight) {
  const half = await extractWatercolor(path.join(RAW, 'tree-fin.jpg'), {
    maxDim: 920,
    whiteThreshold: 238,
    featherRange: 26,
    trimLeftEdge: true,
  });

  const rightHalfBuf = await sharp(half.buf)
    .resize({ height: targetHeight })
    .png()
    .toBuffer();
  const rMeta = await sharp(rightHalfBuf).metadata();
  const hw = rMeta.width;
  const hh = rMeta.height;

  const leftHalfBuf = await sharp(rightHalfBuf).flop().png().toBuffer();

  // 中心轻叠 8px 彻底消除任何接缝
  const overlap = 8;
  const fullW = hw * 2 - overlap;

  // 在松枝上点缀柔和暖金小彩灯与浆果红水彩挂球
  const cx = fullW / 2;
  const ornaments = [
    { x: cx - 22, y: hh * 0.24, r: 7.5, c: '#c94c4a' },
    { x: cx + 28, y: hh * 0.30, r: 7.5, c: '#e8b85a' },
    { x: cx - 44, y: hh * 0.42, r: 8.5, c: '#e8b85a' },
    { x: cx + 12, y: hh * 0.46, r: 8.0, c: '#c94c4a' },
    { x: cx + 56, y: hh * 0.54, r: 8.5, c: '#c94c4a' },
    { x: cx - 72, y: hh * 0.60, r: 9.0, c: '#c94c4a' },
    { x: cx - 16, y: hh * 0.64, r: 8.5, c: '#e8b85a' },
    { x: cx + 42, y: hh * 0.70, r: 9.0, c: '#e8b85a' },
    { x: cx - 96, y: hh * 0.76, r: 9.5, c: '#e8b85a' },
    { x: cx + 88, y: hh * 0.79, r: 9.5, c: '#c94c4a' },
    { x: cx - 42, y: hh * 0.82, r: 8.5, c: '#c94c4a' },
  ];
  const bulbs = [
    [cx - 8, hh * 0.19], [cx + 16, hh * 0.23], [cx - 32, hh * 0.32], [cx + 4, hh * 0.36],
    [cx + 38, hh * 0.39], [cx - 56, hh * 0.49], [cx - 12, hh * 0.52], [cx + 28, hh * 0.51],
    [cx + 68, hh * 0.61], [cx - 82, hh * 0.67], [cx - 34, hh * 0.71], [cx + 18, hh * 0.68],
    [cx + 62, hh * 0.74], [cx - 108, hh * 0.81], [cx - 60, hh * 0.84], [cx + 4, hh * 0.82],
    [cx + 52, hh * 0.84], [cx + 102, hh * 0.84],
  ];

  const decoSvg = `<svg width="${fullW}" height="${hh}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="bulbGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fff8d6" stop-opacity="0.98"/>
        <stop offset="35%" stop-color="#ffd97a" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="#ffd97a" stop-opacity="0"/>
      </radialGradient>
    </defs>
    ${ornaments
      .map(
        (o) => `
      <circle cx="${o.x}" cy="${o.y}" r="${o.r}" fill="${o.c}" stroke="#5c4636" stroke-width="1.4" opacity="0.92"/>
      <circle cx="${o.x - o.r * 0.3}" cy="${o.y - o.r * 0.3}" r="${o.r * 0.28}" fill="#fff7e2" opacity="0.72"/>
    `,
      )
      .join('')}
    ${bulbs
      .map(
        ([bx, by]) => `
      <circle cx="${bx}" cy="${by}" r="14" fill="url(#bulbGlow)"/>
      <circle cx="${bx}" cy="${by}" r="2.6" fill="#fffdf2"/>
    `,
      )
      .join('')}
  </svg>`;

  const treeBuf = await sharp({
    create: { width: fullW, height: hh, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: leftHalfBuf, left: 0, top: 0 },
      { input: rightHalfBuf, left: hw - overlap, top: 0 },
      { input: Buffer.from(decoSvg), left: 0, top: 0 },
    ])
    .png()
    .toBuffer();

  return { buf: treeBuf, width: fullW, height: hh };
}

async function main() {
  const W = 1200;
  const H = 630;

  // 1. 手绘星空雪松冬夜底图（window-vista.jpg 柔和微暗，衬托发光圣诞树）
  const bgBuf = await sharp(path.join(RAW, 'window-vista.jpg'))
    .resize(W, H, { fit: 'cover', position: 'center' })
    .modulate({ brightness: 0.86, saturation: 1.04 })
    .png()
    .toBuffer();

  // 2. 构建核心手绘水彩元素（均无白边！）
  const tree = await buildFullWatercolorTree(468);
  const starRaw = await extractWatercolor(path.join(RAW, 'star-topper.jpg'), {
    maxDim: 260,
    whiteThreshold: 242,
    featherRange: 22,
  });
  const starBuf = await sharp(starRaw.buf).resize({ width: 106 }).png().toBuffer();
  const starMeta = await sharp(starBuf).metadata();

  const kittyRaw = await extractWatercolor(path.join(RAW, 'kitty-wish.jpg'), {
    maxDim: 520,
    whiteThreshold: 240,
    featherRange: 22,
  });
  const kittyBuf = await sharp(kittyRaw.buf).resize({ height: 205 }).png().toBuffer();
  const kittyMeta = await sharp(kittyBuf).metadata();

  const giftRaw = await extractWatercolor(path.join(RAW, 'ui-gift-box.jpg'), {
    maxDim: 380,
    whiteThreshold: 240,
    featherRange: 22,
  });
  const giftBigBuf = await sharp(giftRaw.buf).resize({ height: 96 }).png().toBuffer();
  const giftBigMeta = await sharp(giftBigBuf).metadata();
  const giftSmallBuf = await sharp(giftRaw.buf).resize({ height: 70 }).flop().png().toBuffer();
  const giftSmallMeta = await sharp(giftSmallBuf).metadata();

  const reindeerRaw = await extractWatercolor(path.join(RAW, 'reindeer.jpg'), {
    maxDim: 520,
    whiteThreshold: 240,
    featherRange: 22,
  });
  const reindeerBuf = await sharp(reindeerRaw.buf).resize({ height: 215 }).png().toBuffer();
  const reindeerMeta = await sharp(reindeerBuf).metadata();

  const lampRaw = await extractWatercolor(path.join(RAW, 'street-lamp.jpg'), {
    maxDim: 460,
    whiteThreshold: 224,
    featherRange: 32,
  });
  const lampLBuf = await sharp(lampRaw.buf).resize({ height: 245 }).png().toBuffer();
  const lampLMeta = await sharp(lampLBuf).metadata();
  const lampRBuf = await sharp(lampLBuf).flop().png().toBuffer();

  // 3. 柔和暖金光晕与落地柔影（SVG 叠加层）
  const treeX = Math.round(W / 2 - tree.width / 2);
  const treeY = 112;
  const starX = Math.round(W / 2 - (starMeta.width ?? 106) / 2);
  const starY = treeY - Math.round((starMeta.height ?? 102) * 0.62);

  const kittyX = Math.round(W / 2 - 224);
  const kittyY = 398;

  const giftBigX = Math.round(W / 2 + 54);
  const giftBigY = 502;
  const giftSmallX = Math.round(W / 2 - 74);
  const giftSmallY = 524;

  const reindeerX = Math.round(W / 2 + 178);
  const reindeerY = 392;

  const lampLX = 212;
  const lampLY = 318;
  const lampRX = W - 212 - (lampLMeta.width ?? 80);
  const lampRY = 318;

  const underGlowSvg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="treeAura" cx="50%" cy="46%" r="36%">
        <stop offset="0%" stop-color="#ffe096" stop-opacity="0.56"/>
        <stop offset="48%" stop-color="#f7c46b" stop-opacity="0.24"/>
        <stop offset="100%" stop-color="#f7c46b" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="starAura" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fff8d4" stop-opacity="0.92"/>
        <stop offset="42%" stop-color="#ffd878" stop-opacity="0.48"/>
        <stop offset="100%" stop-color="#ffd878" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="lampAura" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fff3c8" stop-opacity="0.82"/>
        <stop offset="45%" stop-color="#ffd075" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#ffd075" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="groundWarm" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffe7b0" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#ffe7b0" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <!-- 圣诞树背后温暖辉光 -->
    <ellipse cx="${W / 2}" cy="330" rx="340" ry="270" fill="url(#treeAura)"/>
    <!-- 树顶大星圣洁金辉 -->
    <circle cx="${W / 2}" cy="${starY + 52}" r="118" fill="url(#starAura)"/>
    <!-- 两侧复古路灯暖晕 -->
    <circle cx="${lampLX + (lampLMeta.width ?? 80) / 2}" cy="${lampLY + 56}" r="76" fill="url(#lampAura)"/>
    <circle cx="${lampRX + (lampLMeta.width ?? 80) / 2}" cy="${lampRY + 56}" r="76" fill="url(#lampAura)"/>
    <!-- 雪地柔影与树下暖反光 -->
    <ellipse cx="${W / 2}" cy="575" rx="285" ry="42" fill="url(#groundWarm)"/>
    <ellipse cx="${W / 2}" cy="576" rx="150" ry="18" fill="#3a4c66" opacity="0.22"/>
    <ellipse cx="${kittyX + (kittyMeta.width ?? 130) / 2}" cy="596" rx="58" ry="12" fill="#3a4c66" opacity="0.24"/>
    <ellipse cx="${reindeerX + (reindeerMeta.width ?? 130) / 2}" cy="602" rx="56" ry="11" fill="#3a4c66" opacity="0.22"/>
    <ellipse cx="${giftBigX + (giftBigMeta.width ?? 90) / 2}" cy="594" rx="44" ry="9" fill="#3a4c66" opacity="0.24"/>
  </svg>`;

  // 4. 前景漫天细雪与柔和金色星尘 + 精致暖色边角暗晕
  let seed = 12252026;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  let snowMarkup = '';
  for (let i = 0; i < 95; i++) {
    const sx = (rand() * W).toFixed(1);
    const sy = (rand() * H).toFixed(1);
    const sr = (1.2 + rand() * 3.0).toFixed(1);
    const isGold = i % 4 === 0;
    const op = (isGold ? 0.45 + rand() * 0.45 : 0.35 + rand() * 0.5).toFixed(2);
    const col = isGold ? '#ffe79e' : '#ffffff';
    snowMarkup += `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="${col}" opacity="${op}"/>`;
  }
  const overSparkleSvg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="vignette" cx="50%" cy="48%" r="64%">
        <stop offset="68%" stop-color="#17243b" stop-opacity="0"/>
        <stop offset="100%" stop-color="#142034" stop-opacity="0.34"/>
      </radialGradient>
      <radialGradient id="kittyStarGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fff4bf" stop-opacity="0.58"/>
        <stop offset="100%" stop-color="#ffd570" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <!-- 小红花怀里小金星的温柔微光 -->
    <circle cx="${kittyX + 44}" cy="${kittyY + 114}" r="42" fill="url(#kittyStarGlow)"/>
    ${snowMarkup}
    <rect width="${W}" height="${H}" fill="url(#vignette)"/>
  </svg>`;

  // 合成高清 1200x630 主图
  const masterPng = await sharp(bgBuf)
    .composite([
      { input: Buffer.from(underGlowSvg), left: 0, top: 0 },
      { input: lampLBuf, left: lampLX, top: lampLY },
      { input: lampRBuf, left: lampRX, top: lampRY },
      { input: tree.buf, left: treeX, top: treeY },
      { input: starBuf, left: starX, top: starY },
      { input: reindeerBuf, left: reindeerX, top: reindeerY },
      { input: giftSmallBuf, left: giftSmallX, top: giftSmallY },
      { input: giftBigBuf, left: giftBigX, top: giftBigY },
      { input: kittyBuf, left: kittyX, top: kittyY },
      { input: Buffer.from(overSparkleSvg), left: 0, top: 0 },
    ])
    .png()
    .toBuffer();

  // 导出 1: 标准 1200x630 Open Graph / Twitter 分享预览图（控制 < 240KB 兼容微信与全平台）
  const ogWidePath = path.join(PUBLIC, 'og-preview.jpg');
  await sharp(masterPng)
    .jpeg({ quality: 88, progressive: true, mozjpeg: true })
    .toFile(ogWidePath);

  // 导出 2: 600x600 中心方图（专为微信转发卡片 / Apple Touch Icon 打造，完整包含圣诞树 + 顶星 + 小红花 + 礼盒！）
  const ogSquarePath = path.join(PUBLIC, 'og-preview-square.jpg');
  await sharp(masterPng)
    .extract({ left: Math.round((W - H) / 2), top: 0, width: H, height: H })
    .resize(600, 600)
    .jpeg({ quality: 88, progressive: true, mozjpeg: true })
    .toFile(ogSquarePath);

  // 导出 3: 192x192 柔和圆角圣诞树浏览器图标（favicon.png）
  const favSize = 192;
  const maskSvg = `<svg width="${favSize}" height="${favSize}" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="${favSize}" height="${favSize}" rx="38" ry="38" fill="#ffffff"/>
  </svg>`;
  const faviconPath = path.join(PUBLIC, 'favicon.png');
  await sharp(masterPng)
    .extract({ left: Math.round(W / 2 - 285), top: 24, width: 570, height: 570 })
    .resize(favSize, favSize)
    .composite([{ input: Buffer.from(maskSvg), blend: 'dest-in' }])
    .png({ quality: 92 })
    .toFile(faviconPath);

  const statWide = await sharp(ogWidePath).metadata();
  const statSq = await sharp(ogSquarePath).metadata();
  console.log(`✅ og-preview.jpg: ${statWide.width}x${statWide.height}`);
  console.log(`✅ og-preview-square.jpg: ${statSq.width}x${statSq.height}`);
  console.log(`✅ favicon.png: ${favSize}x${favSize}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
