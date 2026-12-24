import * as THREE from 'three';
import { createPaintedPageTexture } from './ArtLoader';
import { PALETTE } from './PaperMaterials';

/**
 * 真正《小王子》手绘水彩精装封面：
 * 底层采用基于参考图精绘的 /assets/cover/front.webp，上层叠加精致暖金/棕墨绘本书名与纤细装饰线框
 */
export function createFrontCoverTexture(): THREE.CanvasTexture {
  return createPaintedPageTexture('/assets/cover/front.webp', (ctx, w, h) => {
    // 左侧精装布艺书脊柔影压痕
    const spineShadow = ctx.createLinearGradient(0, 0, 68, 0);
    spineShadow.addColorStop(0, 'rgba(96, 78, 58, 0.24)');
    spineShadow.addColorStop(0.5, 'rgba(96, 78, 58, 0.08)');
    spineShadow.addColorStop(1, 'rgba(96, 78, 58, 0)');
    ctx.fillStyle = spineShadow;
    ctx.fillRect(0, 0, 68, h);

    ctx.strokeStyle = 'rgba(130, 102, 70, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(54, 0);
    ctx.lineTo(54, h);
    ctx.stroke();

    // 纤细复古金线外框（不挡画心，极具经典精装绘本感）
    ctx.strokeStyle = 'rgba(182, 134, 62, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(86, 54, w - 142, h - 108);
    ctx.strokeStyle = 'rgba(182, 134, 62, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(98, 66, w - 166, h - 132);

    const cx = w * 0.525;

    // 顶部温润手书主标题
    ctx.textAlign = 'center';
    ctx.fillStyle = '#3b322b';
    ctx.font = '600 72px "Noto Serif SC", "Songti SC", serif';
    ctx.fillText('星 光 圣 诞 夜', cx, 168);

    ctx.fillStyle = PALETTE.berryRed;
    ctx.font = '500 31px "Noto Serif SC", "Songti SC", serif';
    ctx.fillText('✦  冬 日 旅 行  ✦', cx, 224);

    // 底部英文古典斜体副标题
    ctx.fillStyle = '#4a3d33';
    ctx.font = 'italic 600 40px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('A Starry Winter Journey', cx, h - 146);

    ctx.fillStyle = 'rgba(122, 98, 74, 0.85)';
    ctx.font = '400 21px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('A HAND-PAINTED 3D POP-UP PICTURE BOOK', cx, h - 104);
  }, 1024, 1320);
}

/**
 * 真正《小王子》手绘水彩精装封底：
 * 小红花蜷缩在红围巾里甜甜打盹 + 小红花复古火漆印章与温柔寄语
 */
export function createBackCoverTexture(): THREE.CanvasTexture {
  return createPaintedPageTexture('/assets/cover/back.webp', (ctx, w, h) => {
    ctx.strokeStyle = 'rgba(182, 134, 62, 0.58)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(64, 58, w - 146, h - 116);

    const cx = w * 0.48;

    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.berryRed;
    ctx.font = 'italic 600 44px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Merry Christmas', cx, 144);

    ctx.fillStyle = 'rgba(104, 96, 88, 0.84)';
    ctx.font = '400 22px "Noto Serif SC", "Songti SC", serif';
    ctx.fillText('一场没离开过窗台的冬日旅行', cx, 190);

    ctx.fillStyle = '#4a3d33';
    ctx.font = '400 28px "Noto Serif SC", "Songti SC", serif';
    ctx.fillText('愿往后每一个夜晚，你都将不再是孤身一人', cx, h - 156);

    ctx.fillStyle = 'rgba(128, 102, 76, 0.82)';
    ctx.font = '400 21px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('A PAPER DREAM FOLDED BY THE WINDOW · 1225BOOK', cx, h - 106);
  }, 1024, 1320);
}
