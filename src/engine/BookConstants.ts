/**
 * 书本物理尺寸与纸张规格常量（世界坐标单位 ≈ 分米）
 */
export const BOOK = {
  /** 单页宽度（展开跨页总宽 = 2 * PAGE_WIDTH = 8.4） */
  PAGE_WIDTH: 4.2,
  /** 单页高度 */
  PAGE_HEIGHT: 5.4,
  /** 硬壳封面比内页外扩的精装护边 */
  COVER_OVERHANG_X: 0.16,
  COVER_OVERHANG_Z: 0.18,
  /** 内页厚卡纸厚度 */
  LEAF_THICKNESS: 0.026,
  /** 精装硬壳封面厚度 */
  COVER_THICKNESS: 0.068,
  /** 翻页柔性弯曲最大挠度 */
  FLEX_AMPLITUDE: 0.34,
  /** 翻页网格 X 方向分段（保证纸张弯曲顺滑） */
  PAGE_SEGMENTS_X: 20,
} as const;
