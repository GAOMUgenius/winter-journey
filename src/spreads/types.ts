import * as THREE from 'three';
import { CameraPreset } from '../engine/CameraRig';
import { InteractiveWidget } from '../engine/InputArbiter';
import { StageTheme } from '../engine/StageEnvironment';
import { PopUpPrimitive } from '../primitives/PopUpPrimitive';

export interface SpreadKinematics {
  openProgress: number;
  leftAngle: number;
  rightAngle: number;
  bisector: number;
  halfAngle: number;
  /** 左页 (Leaf s) 真实书脊坐标、半厚度、弯曲挠度与页宽 */
  leftLeafX: number;
  leftLeafY: number;
  leftLeafHalfThick: number;
  leftLeafFlex: number;
  leftLeafWidth: number;
  /** 右页 (Leaf s+1) 真实书脊坐标、半厚度、弯曲挠度与页宽 */
  rightLeafX: number;
  rightLeafY: number;
  rightLeafHalfThick: number;
  rightLeafFlex: number;
  rightLeafWidth: number;
  /** 左右内页中缝交界点坐标（供 V-Fold / 旋转木马 / 圣诞树 / 极光精确贴合） */
  bisectorX: number;
  bisectorY: number;
  /** 尾声蜡烛点亮后的全屋暖亮过渡因子 [0=暗夜模式(页内灯光光晕开启), 1=全屋暖亮(自动隐去多余光晕避免刺眼)] */
  epilogueWarmBlend?: number;
}

export interface SpreadFeedbackBus {
  playChime(noteIndex?: number): void;
  playRatchet(): void;
  playPaperSlide(): void;
  celebrate(amount?: number): void;
  showToast(zh: string, en: string): void;
  setCarouselSpinning(spinning: boolean): void;
  setEpilogueWarmth?(lit: boolean): void;
  /** 触发尾声蜡烛 33 秒专属音频（正在播放时不重新播放，播完自动接回主 BGM）；返回是否本次新启动了播放 */
  playCandleSpecialAudio?(): boolean;
}

export interface SpreadBuildContext {
  spreadIndex: number;
  bus: SpreadFeedbackBus;
}

export interface SpreadInstance {
  readonly group: THREE.Group;
  readonly leftPageTexture: THREE.Texture;
  readonly rightPageTexture: THREE.Texture;
  readonly primitives: PopUpPrimitive[];
  readonly widgets: InteractiveWidget[];
  update(kin: SpreadKinematics, dt: number, elapsed: number): void;
  triggerPrimaryAction?(): void;
  setXRayMode(enabled: boolean): void;
  dispose(): void;
}

/**
 * 声明式跨页插件契约（见 docs/01-architecture.md §6）
 * 后续扩页只需在 src/spreads/ 下新增子目录并注册到 registry.ts，无需改动引擎核心。
 */
export interface SpreadDefinition {
  id: string;
  chapterNumber: number;
  title: { zh: string; en: string };
  caption: { zh: string; en: string };
  widgetTip: { zh: string; en: string };
  theme: StageTheme;
  cameraPreset: CameraPreset;
  audioMotif: 'aurora' | 'ski' | 'snowman' | 'carousel' | 'fuji' | 'penguins' | 'whale' | 'tree' | 'solitude';
  build(ctx: SpreadBuildContext): SpreadInstance;
}
