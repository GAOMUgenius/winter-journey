import { resolvePublicUrl } from '../engine/ArtLoader';

export type AudioMotif =
  | 'cover'
  | 'aurora'
  | 'ski'
  | 'snowman'
  | 'carousel'
  | 'fuji'
  | 'penguins'
  | 'whale'
  | 'tree'
  | 'solitude'
  | 'back';

// 温润中音五声音阶（Hz，避免刺耳超高频）
const SOFT_CHIME_SCALE = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

/**
 * 极简温润音频引擎（已完全移除刺耳的程序合成循环 BGM）：
 * - 真实背景音乐槽：把喜欢的圣诞钢琴曲（.mp3/.m4a/.wav/.ogg/.flac）放进 public/audio/ 目录即可自动识别并循环播放
 * - 也支持直接把本地音频文件拖进浏览器窗口即刻轻柔循环播放
 * - 极轻柔的纸艺交互音效：低音量翻页纸张沙沙声、发条轻咔嗒、暖低通木琴/风铃交互音
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private bgmAudio: HTMLAudioElement | null = null;
  private bgmAvailable = false;
  private bgmProbed = false;
  private bgmObjectUrl: string | null = null;
  private fadeTimerId: number | null = null;
  private readonly targetBgmVolume = 0.44;

  private muted = false;
  private unlocked = false;
  private lastTurnSoundTime = 0;
  private disposed = false;

  constructor() {
    this.probeBgmFile();
    window.addEventListener('pointerdown', this.onUserGesture, { capture: true, passive: true });
    window.addEventListener('keydown', this.onUserGesture, { capture: true, passive: true });
  }

  private readonly onUserGesture = (): void => {
    if (this.disposed) return;
    this.unlock();
    if (
      this.unlocked &&
      this.bgmProbed &&
      (!this.bgmAvailable || this.muted || (this.bgmAudio && !this.bgmAudio.paused))
    ) {
      window.removeEventListener('pointerdown', this.onUserGesture, true);
      window.removeEventListener('keydown', this.onUserGesture, true);
    }
  };

  get isMuted(): boolean {
    return this.muted;
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }

  get hasBgmTrack(): boolean {
    return this.bgmAvailable;
  }

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
      if (this.bgmAudio && this.bgmAvailable && !this.muted && this.bgmAudio.paused) {
        this.startBgmWithFade();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0.0001 : 0.34;
      this.masterGain.connect(this.ctx.destination);

      // 预生成 1.5 秒柔和粉红噪声缓冲（专供纸张翻页沙沙声）
      const len = Math.floor(this.ctx.sampleRate * 1.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.1) * 0.36;
      }
    }

    this.unlocked = true;
    if (this.bgmAudio && this.bgmAvailable && !this.muted && this.bgmAudio.paused) {
      this.startBgmWithFade();
    }
  }

  private probeBgmFile(): void {
    fetch(resolvePublicUrl('/audio/track.json'), { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { url?: string | null } | null) => {
        this.bgmProbed = true;
        if (this.disposed || !data?.url || this.bgmObjectUrl) return;
        this.attachBgmSource(resolvePublicUrl(data.url));
      })
      .catch(() => {
        this.bgmProbed = true;
        // 未放置本地音频时静默保持无 BGM，只播放轻柔交互纸声
      });
  }

  private attachBgmSource(src: string): void {
    if (this.bgmAudio) {
      this.clearFadeTimer();
      this.bgmAudio.pause();
      this.bgmAudio = null;
    }
    const audio = new Audio(src);
    audio.preload = 'auto';
    audio.loop = true;
    audio.volume = 0;
    this.bgmAudio = audio;
    this.bgmAvailable = true;
    if (!this.muted) {
      this.startBgmWithFade();
    }
  }

  private clearFadeTimer(): void {
    if (this.fadeTimerId !== null) {
      window.clearInterval(this.fadeTimerId);
      this.fadeTimerId = null;
    }
  }

  private startBgmWithFade(): void {
    const audio = this.bgmAudio;
    if (!audio || !this.bgmAvailable || this.muted) return;
    this.clearFadeTimer();
    audio.volume = Math.min(audio.volume, 0.02);
    void audio
      .play()
      .then(() => {
        let vol = audio.volume;
        this.fadeTimerId = window.setInterval(() => {
          if (!this.bgmAudio || this.bgmAudio !== audio || this.muted) {
            this.clearFadeTimer();
            return;
          }
          vol = Math.min(this.targetBgmVolume, vol + 0.025);
          audio.volume = vol;
          if (vol >= this.targetBgmVolume) {
            this.clearFadeTimer();
          }
        }, 55);
      })
      .catch(() => {});
  }

  /** 支持用户直接把本地钢琴曲文件拖入网页立即循环播放 */
  loadLocalFile(file: File): string {
    if (this.muted) {
      this.muted = false;
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0.34, this.ctx.currentTime, 0.06);
      }
    }
    if (!this.unlocked) {
      this.unlock();
    }
    if (this.bgmObjectUrl) {
      URL.revokeObjectURL(this.bgmObjectUrl);
    }
    const url = URL.createObjectURL(file);
    this.bgmObjectUrl = url;
    this.attachBgmSource(url);
    return file.name.replace(/\.[^.]+$/, '');
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.unlocked && !this.muted) {
      this.unlock();
      return this.muted;
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0.0001 : 0.34, this.ctx.currentTime, 0.06);
    }
    if (this.bgmAudio && this.bgmAvailable) {
      if (this.muted) {
        this.clearFadeTimer();
        this.bgmAudio.volume = 0;
        this.bgmAudio.pause();
      } else {
        this.startBgmWithFade();
      }
    }
    return this.muted;
  }

  setMotif(_motif: AudioMotif): void {
    // 预留：接入分章节真实 MP3 曲目时可平滑交叉淡入
  }

  setCarouselSpinning(_spinning: boolean): void {
    // 预留：真实木马音轨启停联动
  }

  /** 极柔和暖低通木琴/绒面风铃交互音（点亮星星、点击彩球、拨动星盘时） */
  playChime(noteIndex = 0): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const freq =
      SOFT_CHIME_SCALE[
        ((noteIndex % SOFT_CHIME_SCALE.length) + SOFT_CHIME_SCALE.length) % SOFT_CHIME_SCALE.length
      ];
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.9);
  }

  /** 轻柔厚卡纸翻页沙沙声 */
  playPageRustle(speedMagnitude: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTurnSoundTime < 0.11) return;
    this.lastTurnSoundTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(780 + Math.min(1100, speedMagnitude * 750), now);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    const vol = Math.min(0.15, 0.035 + speedMagnitude * 0.1);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now, Math.random() * 0.8, 0.17);
  }

  playPaperSlide(): void {
    this.playPageRustle(0.45);
  }

  /** 温润木质发条轻咔嗒 */
  playRatchet(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.032);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener('pointerdown', this.onUserGesture, true);
    window.removeEventListener('keydown', this.onUserGesture, true);
    this.clearFadeTimer();
    if (this.bgmAudio) {
      this.bgmAudio.pause();
      this.bgmAudio = null;
    }
    if (this.bgmObjectUrl) {
      URL.revokeObjectURL(this.bgmObjectUrl);
      this.bgmObjectUrl = null;
    }
    if (this.ctx) void this.ctx.close();
  }
}
