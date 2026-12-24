import * as THREE from 'three';
import { AudioEngine, AudioMotif } from '../audio/AudioEngine';
import { disposeCachedTextures, isMobileDevice } from './ArtLoader';
import { BookSpine } from './BookSpine';
import { BookStateMachine } from './BookStateMachine';
import { BACK_COVER_CAMERA_PRESET, CameraRig, COVER_CAMERA_PRESET } from './CameraRig';
import { InputArbiter, InteractiveWidget } from './InputArbiter';
import { BACK_COVER_STAGE_THEME, DEFAULT_STAGE_THEME, StageEnvironment } from './StageEnvironment';
import { SPREAD_REGISTRY } from '../spreads/registry';
import { SpreadDefinition, SpreadFeedbackBus, SpreadInstance } from '../spreads/types';

export interface ToastMessage {
  id: number;
  zh: string;
  en: string;
}

export interface BookHudSnapshot {
  stopIndex: number; // 0=封面, 1..N=跨页, N+1=封底
  spreadCount: number;
  activeSpread: SpreadDefinition | null;
  muted: boolean;
  toast: ToastMessage | null;
  epilogueWarmth: boolean;
}

/**
 * 纯 Three.js 3D 立体书主引擎控制器：
 * - 统一调度渲染循环、滑动窗口跨页生命周期 [k-1, k, k+1]、360° 轨道相机、手势仲裁与音频
 */
export class BookApp {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly cameraRig: CameraRig;
  private readonly stage: StageEnvironment;
  private readonly state: BookStateMachine;
  private readonly spine: BookSpine;
  private readonly arbiter: InputArbiter;
  private readonly audio: AudioEngine;
  private readonly spreads: readonly SpreadDefinition[] = SPREAD_REGISTRY;

  /** 全部 5 个跨页在开场幕布后一次性预挂载并预编译着色器，翻页时零新建、零销毁、零着色器重编译！ */
  private readonly mountedSpreads = new Map<number, SpreadInstance>();
  private lastCameraStop = -999;
  private epilogueCandleLit = false;
  private lastSnapWarmth: boolean | null = null;
  private readonly nightStageBg = new THREE.Color('#c5cfde');
  private readonly warmStageBg = new THREE.Color('#eee5d4');

  private toast: ToastMessage | null = null;
  private toastTimerId: number | null = null;
  private toastSeq = 0;

  private rafId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private lastSnapStop = -999;
  private lastSnapMuted: boolean | null = null;
  private lastSnapToastId = -1;

  private readonly onSnapshot: (snap: BookHudSnapshot) => void;
  private readonly onFirstFrameReady?: () => void;
  private firstFrameNotified = false;

  constructor(
    container: HTMLElement,
    onSnapshot: (snap: BookHudSnapshot) => void,
    onFirstFrameReady?: () => void,
  ) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.onFirstFrameReady = onFirstFrameReady;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const isMobile = isMobileDevice();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: isMobile ? 'default' : 'high-performance',
    });
    // 手机端按 1.25x 渲染（较 2x 减少约 61% 片元像素，高 PPI 手机上依旧清晰且翻页极其顺滑）
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.25 : 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    // 手机端采用更轻快的 PCFShadowMap 替代 9 采样软阴影，大幅降低阴影带宽消耗
    this.renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // 场景与统一静谧雪夜 360° 圣诞卧室舞台
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c5cfde');
    this.scene.fog = new THREE.FogExp2('#c5cfde', 0.0075);

    this.stage = new StageEnvironment(isMobile);
    this.scene.add(this.stage.group);

    this.cameraRig = new CameraRig(width / height);
    this.state = new BookStateMachine(this.spreads.length);
    this.spine = new BookSpine(this.spreads.length);
    this.scene.add(this.spine.group);

    this.audio = new AudioEngine();

    this.arbiter = new InputArbiter(this.renderer.domElement, this.cameraRig, this.state, {
      getWidgets: () => this.getActiveWidgets(),
      getPageMeshes: () => this.spine.getPageMeshes(),
      onFirstUserInteraction: () => {
        this.audio.unlock();
        this.emitSnapshot(true);
      },
      onWidgetHintChange: () => {},
    });

    this.premountAllSpreads();
    this.syncWindowAndTheme(0, true);

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('dragover', this.onDragOver);
    window.addEventListener('drop', this.onDrop);

    this.animate();
    this.emitSnapshot(true);
  }

  /**
   * 一次性构建全部 5 个跨页并在开场幕布后预先执行一次 renderer.compile()：
   * - 彻底根治翻页瞬间同步建页、传纹理与 NUM_POINT_LIGHTS 变更触发的全场景着色器卡顿！
   */
  private premountAllSpreads(): void {
    const bus = this.createFeedbackBus();
    for (let idx = 0; idx < this.spreads.length; idx++) {
      const def = this.spreads[idx];
      const inst = def.build({ spreadIndex: idx, bus });
      this.spine.setSpreadPageTextures(idx, inst.leftPageTexture, inst.rightPageTexture);
      inst.group.visible = true;
      this.spine.spreadAnchors[idx].add(inst.group);
      this.mountedSpreads.set(idx, inst);
    }

    // 趁礼盒加载幕布遮挡期间一次性编译全部材质与阴影着色器程序
    this.renderer.compile(this.scene, this.cameraRig.camera);

    // 编译完成后立即隐藏非当前页，首帧只渲染封面与书房
    for (const inst of this.mountedSpreads.values()) {
      inst.group.visible = false;
    }
  }

  private createFeedbackBus(): SpreadFeedbackBus {
    return {
      playChime: (noteIndex) => this.audio.playChime(noteIndex),
      playRatchet: () => this.audio.playRatchet(),
      playPaperSlide: () => this.audio.playPaperSlide(),
      celebrate: (amount) => {
        this.stage.triggerStardustCelebration(amount);
        if ((amount ?? 0) >= 1.2) {
          this.stage.triggerFireworksVolley();
        }
      },
      showToast: (zh, en) => this.showToast(zh, en),
      setCarouselSpinning: (spinning) => this.audio.setCarouselSpinning(spinning),
      setEpilogueWarmth: (lit) => {
        this.epilogueCandleLit = lit;
        this.stage.setEpilogueWarmth(lit);
        this.emitSnapshot(true);
      },
      playCandleSpecialAudio: () => this.audio.playCandleSpecial(),
    };
  }

  private showToast(zh: string, en: string): void {
    this.toast = { id: ++this.toastSeq, zh, en };
    if (this.toastTimerId !== null) window.clearTimeout(this.toastTimerId);
    this.toastTimerId = window.setTimeout(() => {
      this.toast = null;
      this.emitSnapshot(true);
    }, 4200);
    this.emitSnapshot(true);
  }

  private syncWindowAndTheme(stopIndex: number, immediateCamera = false): void {
    if (stopIndex !== this.lastCameraStop) {
      this.lastCameraStop = stopIndex;
      if (this.toast !== null) {
        if (this.toastTimerId !== null) window.clearTimeout(this.toastTimerId);
        this.toastTimerId = null;
        this.toast = null;
      }
      if (stopIndex === 0) {
        this.stage.setTheme(DEFAULT_STAGE_THEME);
        this.stage.setFireworksActive(false);
        this.stage.setSolitudeMode(false);
        this.stage.setEpilogueWarmth(this.epilogueCandleLit);
        this.cameraRig.setPreset(COVER_CAMERA_PRESET, immediateCamera);
        this.audio.setMotif('cover');
      } else if (stopIndex > this.spreads.length) {
        this.stage.setTheme(BACK_COVER_STAGE_THEME);
        this.stage.setFireworksActive(false);
        this.stage.setSolitudeMode(false);
        this.stage.setEpilogueWarmth(this.epilogueCandleLit);
        this.cameraRig.setPreset(BACK_COVER_CAMERA_PRESET, immediateCamera);
        this.audio.setMotif('back');
      } else {
        const def = this.spreads[stopIndex - 1];
        this.stage.setTheme(def.theme);
        // 翻到圣诞树跨页时窗外绽放烟花；尾声蜡烛一旦点亮，整本书每一页都会随之温暖明亮起来
        this.stage.setFireworksActive(def.id === '04-tree');
        this.stage.setSolitudeMode(def.id === '08-solitude');
        this.stage.setEpilogueWarmth(this.epilogueCandleLit);
        this.cameraRig.setPreset(def.cameraPreset, immediateCamera);
        this.audio.setMotif(def.audioMotif as AudioMotif);
      }
      this.emitSnapshot(true);
    }
  }

  private getActiveWidgets(): InteractiveWidget[] {
    const stop = this.state.nearestStop;
    const spreadIdx = stop - 1;
    if (spreadIdx < 0 || spreadIdx >= this.spreads.length) return [];
    const inst = this.mountedSpreads.get(spreadIdx);
    if (!inst) return [];
    const kin = this.state.getSpreadKinematics(spreadIdx);
    return kin.openProgress > 0.55 ? inst.widgets : [];
  }

  goToStop(stopIndex: number): void {
    this.audio.unlock();
    this.state.goToStop(stopIndex);
    this.emitSnapshot(true);
  }

  nextPage(): void {
    this.audio.unlock();
    this.state.next();
    this.emitSnapshot(true);
  }

  prevPage(): void {
    this.audio.unlock();
    this.state.prev();
    this.emitSnapshot(true);
  }

  resetCamera(): void {
    this.cameraRig.resetToPreset();
  }

  /** 礼盒掀盖散幕瞬间：微推镜头入场 + 撒出轻柔金星祝贺粒子 */
  playWelcomeReveal(): void {
    this.cameraRig.playIntroGlide();
    this.stage.triggerStardustCelebration(0.95);
    this.audio.playChime(4);
  }

  /** 尝试提前解锁音频（用户在加载或点击礼盒瞬间触发，让背景钢琴无缝响起） */
  unlockAudio(): void {
    this.audio.unlock();
    this.emitSnapshot(true);
  }

  toggleMute(): void {
    this.audio.toggleMute();
    this.emitSnapshot(true);
  }

  triggerCurrentSpreadAction(): void {
    this.audio.unlock();
    const spreadIdx = this.state.nearestStop - 1;
    const inst = this.mountedSpreads.get(spreadIdx);
    inst?.triggerPrimaryAction?.();
  }

  private readonly onResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.cameraRig.updateViewportScale(w / h);
    this.renderer.setSize(w, h);
  };

  private readonly onDragOver = (e: DragEvent): void => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  private readonly onDrop = (e: DragEvent): void => {
    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return;
    const audioFile = Array.from(files).find(
      (f) => f.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|flac|aac)$/i.test(f.name),
    );
    if (!audioFile) return;
    e.preventDefault();
    const title = this.audio.loadLocalFile(audioFile);
    this.showToast(`♪ 已开始播放背景音乐：${title}`, `♪ Now playing: ${title}`);
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'ArrowRight') this.nextPage();
    else if (e.key === 'ArrowLeft') this.prevPage();
    else if (e.key === ' ') {
      e.preventDefault();
      this.triggerCurrentSpreadAction();
    } else if (e.key === 'r' || e.key === 'R') {
      this.resetCamera();
    } else if (e.key === 'm' || e.key === 'M') {
      this.toggleMute();
    }
  };

  private readonly animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    const turnVel = this.state.update(dt);
    if (Math.abs(turnVel) > 0.045) {
      this.audio.playPageRustle(Math.abs(turnVel));
    }

    const targetStop = this.state.mode === 'AUTO_TURN' ? this.state.targetStop : this.state.nearestStop;
    this.syncWindowAndTheme(targetStop);

    this.spine.update(this.state);

    // 合书提前平滑收纳截断（openProgress <= 0.22 时所有立绘已自然收平至零并隐藏，绝不穿透或延迟消失！）
    const epilogueWarmBlend = this.stage.getEpilogueWarmBlend();
    for (const [spreadIdx, inst] of this.mountedSpreads.entries()) {
      const kin = this.spine.getSpreadKinematics(this.state, spreadIdx);
      kin.epilogueWarmBlend = epilogueWarmBlend;
      const visible = kin.openProgress > 0.22;
      inst.group.visible = visible;
      if (visible) {
        inst.update(kin, dt, this.elapsed);
      }
    }

    this.stage.update(dt, this.elapsed, this.cameraRig.camera);
    const wb = this.stage.getEpilogueWarmBlend();
    (this.scene.background as THREE.Color).copy(this.nightStageBg).lerp(this.warmStageBg, wb);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.scene.background as THREE.Color);
    }
    this.cameraRig.update(dt);

    this.renderer.render(this.scene, this.cameraRig.camera);

    if (!this.firstFrameNotified) {
      this.firstFrameNotified = true;
      this.onFirstFrameReady?.();
    }

    // 仅在页码、静音态或提示弹窗真正改变时才同步给 React，彻底消除每秒 10 次无效重绘！
    this.emitSnapshot(false);
  };

  private emitSnapshot(force: boolean): void {
    const stop = this.state.nearestStop;
    const muted = this.audio.isMuted;
    const toastId = this.toast?.id ?? -1;
    const warmth = this.epilogueCandleLit;
    if (
      !force &&
      stop === this.lastSnapStop &&
      muted === this.lastSnapMuted &&
      toastId === this.lastSnapToastId &&
      warmth === this.lastSnapWarmth
    ) {
      return;
    }
    this.lastSnapStop = stop;
    this.lastSnapMuted = muted;
    this.lastSnapToastId = toastId;
    this.lastSnapWarmth = warmth;

    const spreadIdx = stop - 1;
    const activeSpread =
      spreadIdx >= 0 && spreadIdx < this.spreads.length ? this.spreads[spreadIdx] : null;

    this.onSnapshot({
      stopIndex: stop,
      spreadCount: this.spreads.length,
      activeSpread,
      muted,
      toast: this.toast,
      epilogueWarmth: warmth,
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('dragover', this.onDragOver);
    window.removeEventListener('drop', this.onDrop);
    if (this.toastTimerId !== null) window.clearTimeout(this.toastTimerId);

    this.arbiter.dispose();
    this.mountedSpreads.forEach((inst) => inst.dispose());
    this.mountedSpreads.clear();
    this.spine.dispose();
    this.stage.dispose();
    this.audio.dispose();
    disposeCachedTextures();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
