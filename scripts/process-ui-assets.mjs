/**
 * 开场加载动画专属手绘水彩 UI 透明抠图 + 圣诞礼盒盒盖/盒身精准拆分脚本
 * 输出：
 * - public/assets/ui/kitty-peek-bar.webp
 * - public/assets/ui/candy-cane.webp
 * - public/assets/ui/gift-box-lid.webp
 * - public/assets/ui/gift-box-body.webp
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(process.cwd());
const RAW_DIR = path.join(ROOT, 'raw-assets');
const OUT_DIR = path.join(ROOT, 'public/assets/ui');

/** 边界泛洪抠纯白背景 + 柔滑无白边去底羽化 + 紧裁 */
async function cutOutClean(inputFile, opts = {}) {
  const { maxDim = 640, whiteThreshold = 236, featherRange = 28, pad = 4 } = opts;

  const src = sharp(inputFile).ensureAlpha();
  const meta = await src.metadata();
  const scale = Math.min(1, maxDim / Math.max(meta.width ?? maxDim, meta.height ?? maxDim));
  const w = Math.max(1, Math.round((meta.width ?? maxDim) * scale));
  const h = Math.max(1, Math.round((meta.height ?? maxDim) * scale));

  const { data } = await src.resize(w, h, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });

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

  // 两圈边界抗锯齿去白边（unpremultiply white halo），避免放在暖羊皮纸上出现白边
  for (let pass = 0; pass < 2; pass++) {
    const prevAlpha = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) prevAlpha[i] = out[i * 4 + 3];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (prevAlpha[idx] === 0) continue;
        const touchesBg =
          prevAlpha[idx - 1] === 0 ||
          prevAlpha[idx + 1] === 0 ||
          prevAlpha[idx - w] === 0 ||
          prevAlpha[idx + w] === 0;
        if (!touchesBg) continue;
        const p = idx * 4;
        const lum = (out[p] + out[p + 1] + out[p + 2]) / 3;
        if (lum > whiteThreshold - featherRange) {
          const factor = Math.max(0, Math.min(1, (whiteThreshold - lum) / featherRange));
          out[p + 3] = Math.round(prevAlpha[idx] * factor);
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
      if (out[(y * w + x) * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const left = Math.max(0, minX - pad);
  const top = Math.max(0, minY - pad);
  const cropW = Math.min(w - left, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(h - top, maxY - minY + 1 + pad * 2);

  const cropped = await sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left, top, width: cropW, height: cropH })
    .raw()
    .toBuffer();

  return { buffer: cropped, width: cropW, height: cropH };
}

/** 精准识别正视图礼盒的盒盖底缘接缝行 Y（盒盖宽度比盒身宽，接缝处宽度骤降！） */
function findGiftLidSeamY(buffer, width, height) {
  const rowWidths = new Int32Array(height);
  for (let y = 0; y < height; y++) {
    let lx = width;
    let rx = -1;
    for (let x = 0; x < width; x++) {
      if (buffer[(y * width + x) * 4 + 3] > 100) {
        if (x < lx) lx = x;
        rx = x;
      }
    }
    rowWidths[y] = rx >= lx ? rx - lx + 1 : 0;
  }

  // 在全高 25% ~ 62% 区间里找“前几行最宽（盒盖侧边）→ 后几行收窄（盒身侧边）”的最大落差行
  const startY = Math.floor(height * 0.25);
  const endY = Math.floor(height * 0.62);
  let bestY = Math.floor(height * 0.42);
  let bestDrop = -1;

  for (let y = startY; y < endY; y++) {
    const above = Math.max(rowWidths[y - 3], rowWidths[y - 2], rowWidths[y - 1]);
    const below = Math.min(rowWidths[y + 2], rowWidths[y + 3], rowWidths[y + 4]);
    const drop = above - below;
    if (above > width * 0.88 && drop > bestDrop) {
      bestDrop = drop;
      bestY = y + 5; // 把外扩盒盖底部描边与圆角完整保留在盒盖上，盒身顶部不留外突！
    }
  }

  console.log(
    `[gift-box] Detected lid seam at y=${bestY} / ${height} (${((bestY / height) * 100).toFixed(1)}%), width drop=${bestDrop}px`,
  );
  return bestY;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  // 1. 扒进度条的小红花（保留极细胡须与圆爪细节）
  const kitty = await cutOutClean(path.join(RAW_DIR, 'ui-kitty-peek-bar.jpg'), {
    maxDim: 640,
    whiteThreshold: 238,
    featherRange: 24,
    pad: 4,
  });
  await sharp(kitty.buffer, { raw: { width: kitty.width, height: kitty.height, channels: 4 } })
    .webp({ quality: 92, alphaQuality: 96 })
    .toFile(path.join(OUT_DIR, 'kitty-peek-bar.webp'));
  console.log(`Saved kitty-peek-bar.webp (${kitty.width}x${kitty.height})`);

  // 2. 摇摇晃晃的拐杖糖
  const cane = await cutOutClean(path.join(RAW_DIR, 'ui-candy-cane.jpg'), {
    maxDim: 520,
    whiteThreshold: 238,
    featherRange: 26,
    pad: 4,
  });
  await sharp(cane.buffer, { raw: { width: cane.width, height: cane.height, channels: 4 } })
    .webp({ quality: 92, alphaQuality: 96 })
    .toFile(path.join(OUT_DIR, 'candy-cane.webp'));
  console.log(`Saved candy-cane.webp (${cane.width}x${cane.height})`);

  // 3. 正视图水彩圣诞礼盒：精准沿盒盖接缝切分为同宽的 lid + body 两张无缝拼接图！
  const gift = await cutOutClean(path.join(RAW_DIR, 'ui-gift-box.jpg'), {
    maxDim: 640,
    whiteThreshold: 238,
    featherRange: 26,
    pad: 4,
  });
  const seamY = findGiftLidSeamY(gift.buffer, gift.width, gift.height);

  await sharp(gift.buffer, { raw: { width: gift.width, height: gift.height, channels: 4 } })
    .extract({ left: 0, top: 0, width: gift.width, height: seamY })
    .webp({ quality: 92, alphaQuality: 96 })
    .toFile(path.join(OUT_DIR, 'gift-box-lid.webp'));

  await sharp(gift.buffer, { raw: { width: gift.width, height: gift.height, channels: 4 } })
    .extract({ left: 0, top: seamY, width: gift.width, height: gift.height - seamY })
    .webp({ quality: 92, alphaQuality: 96 })
    .toFile(path.join(OUT_DIR, 'gift-box-body.webp'));

  console.log(
    `Saved gift-box-lid.webp (${gift.width}x${seamY}) + gift-box-body.webp (${gift.width}x${gift.height - seamY})`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
