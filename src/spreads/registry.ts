import { auroraSpread } from './01-aurora';
import { skiSpread } from './02-ski';
import { snowmanSpread } from './02-snowman';
import { carouselSpread } from './03-carousel';
import { treeSpread } from './04-tree';
import { fujiSpread } from './05-fuji';
import { penguinsSpread } from './06-penguins';
import { whaleSpread } from './07-whale';
import { solitudeSpread } from './08-solitude';
import { SpreadDefinition } from './types';

/**
 * 全书声明式跨页注册表：
 * - 数组顺序即书本页序，BookEngine 会自动按 length 计算书脊厚度、物理书页数与导航节点
 * - 后续想在中间插入任意新页，只需新增目录并加入此数组，零改引擎！
 */
export const SPREAD_REGISTRY: readonly SpreadDefinition[] = [
  auroraSpread,
  skiSpread,
  snowmanSpread,
  carouselSpread,
  fujiSpread,
  penguinsSpread,
  whaleSpread,
  treeSpread,
  solitudeSpread,
];
