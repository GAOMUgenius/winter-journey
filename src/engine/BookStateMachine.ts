export type BookMode = 'IDLE' | 'DRAG_TURN' | 'AUTO_TURN';

/**
 * 书本翻页状态机：
 * 连续进度 progress ∈ [0, spreadCount + 1]
 *   - 0               : 封面合拢
 *   - 1 .. spreadCount: 第 0 .. N-1 跨页完全打开
 *   - spreadCount + 1 : 封底合拢
 * 支持温润顺滑的弹簧翻页与实时手势拖拽半开合。
 */
export class BookStateMachine {
  readonly spreadCount: number;
  readonly maxProgress: number;

  private _progress = 0;
  private _targetProgress = 0;
  private _velocity = 0;
  private _mode: BookMode = 'IDLE';

  constructor(spreadCount: number) {
    this.spreadCount = spreadCount;
    this.maxProgress = spreadCount + 1;
  }

  get progress(): number {
    return this._progress;
  }

  get targetProgress(): number {
    return this._targetProgress;
  }

  get velocity(): number {
    return this._velocity;
  }

  get mode(): BookMode {
    return this._mode;
  }

  /** 当前最接近的整数停靠页（0=封面, 1..N=跨页, N+1=封底） */
  get nearestStop(): number {
    return Math.round(this._progress);
  }

  /** 目标整数停靠页 */
  get targetStop(): number {
    return Math.round(this._targetProgress);
  }

  goToStop(stopIndex: number): void {
    this._targetProgress = Math.max(0, Math.min(this.maxProgress, Math.round(stopIndex)));
    this._mode = 'AUTO_TURN';
  }

  next(): void {
    this.goToStop(this.targetStop + 1);
  }

  prev(): void {
    this.goToStop(this.targetStop - 1);
  }

  beginDrag(): void {
    this._mode = 'DRAG_TURN';
    this._velocity = 0;
  }

  dragBy(deltaProgress: number): void {
    if (this._mode !== 'DRAG_TURN') return;
    const prev = this._progress;
    this._progress = Math.max(0, Math.min(this.maxProgress, this._progress + deltaProgress));
    this._targetProgress = this._progress;
    this._velocity = this._progress - prev;
  }

  endDrag(velocityHint = 0): void {
    if (this._mode !== 'DRAG_TURN') return;
    const projected = this._progress + velocityHint * 0.25;
    const base = Math.floor(this._progress);
    const frac = this._progress - base;
    let snap = Math.round(projected);
    if (Math.abs(velocityHint) < 0.02) {
      snap = frac >= 0.5 ? base + 1 : base;
    }
    this.goToStop(snap);
  }

  /**
   * 计算某跨页 s (0..N-1) 的精确二面角开合参数
   */
  getSpreadKinematics(spreadIndex: number): {
    openProgress: number;
    leftAngle: number;
    rightAngle: number;
    bisector: number;
    halfAngle: number;
  } {
    const tLeft = Math.max(0, Math.min(1, this._progress - spreadIndex));
    const tRight = Math.max(0, Math.min(1, this._progress - (spreadIndex + 1)));
    const leftAngle = tLeft * Math.PI;
    const rightAngle = tRight * Math.PI;
    const dihedral = Math.max(0, leftAngle - rightAngle);
    return {
      openProgress: dihedral / Math.PI,
      leftAngle,
      rightAngle,
      bisector: (leftAngle + rightAngle) / 2,
      halfAngle: dihedral / 2,
    };
  }

  /**
   * 计算第 i 张书页（0 = 封面 .. N = 封底）的翻页角度 ∈ [0, π]
   */
  getLeafAngle(leafIndex: number): number {
    const t = Math.max(0, Math.min(1, this._progress - leafIndex));
    return t * Math.PI;
  }

  update(dt: number): number {
    if (this._mode === 'AUTO_TURN') {
      const diff = this._targetProgress - this._progress;
      if (Math.abs(diff) < 0.0035 && Math.abs(this._velocity) < 0.008) {
        this._progress = this._targetProgress;
        this._velocity = 0;
        this._mode = 'IDLE';
      } else {
        // 干脆而温润的临界阻尼弹簧，合书收尾利落无拖尾
        const stiffness = 34;
        const damping = 11.8;
        const accel = diff * stiffness - this._velocity * damping;
        this._velocity += accel * dt;
        this._progress = Math.max(0, Math.min(this.maxProgress, this._progress + this._velocity * dt));
      }
    } else if (this._mode !== 'DRAG_TURN') {
      this._velocity *= Math.exp(-dt * 12);
    }
    return this._velocity;
  }
}
