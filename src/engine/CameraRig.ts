import * as THREE from 'three';

export interface CameraPreset {
  azimuthDeg: number;
  polarDeg: number;
  distance: number;
  targetOffset: [number, number, number];
}

export const COVER_CAMERA_PRESET: CameraPreset = {
  azimuthDeg: 6,
  polarDeg: 54,
  distance: 11.1,
  targetOffset: [0, 0.35, 0.45],
};

export const BACK_COVER_CAMERA_PRESET: CameraPreset = {
  azimuthDeg: -6,
  polarDeg: 54,
  distance: 11.1,
  targetOffset: [0, 0.35, 0.45],
};

/**
 * 360° 自由环视轨道相机：
 * - 水平 360° 无限丝滑旋转
 * - 俯仰角安全限位 [12°, 78°]，永不穿入桌底
 * - 滚轮 / 双指丝滑缩放，支持近距离赏析水彩与折纸细节
 * - 翻页时柔和过渡到新跨页最佳初见机位，随时可一键复位
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;

  private azimuth = THREE.MathUtils.degToRad(10);
  private polar = THREE.MathUtils.degToRad(44);
  private distance = 9.8;
  private target = new THREE.Vector3(0, 0.4, 0.2);

  private desiredAzimuth = this.azimuth;
  private desiredPolar = this.polar;
  private desiredDistance = this.distance;
  private desiredTarget = this.target.clone();

  private preset: CameraPreset = COVER_CAMERA_PRESET;
  private viewportScale = 1;

  readonly minPolar = THREE.MathUtils.degToRad(14);
  readonly maxPolar = THREE.MathUtils.degToRad(79);
  readonly minDistance = 4.6;
  readonly maxDistance = 14.4;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(38, aspect, 0.1, 140);
    this.updateViewportScale(aspect);
    this.snapToDesired();
  }

  updateViewportScale(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    // 竖屏手机自动温和拉远距离，保证跨页左右两侧完整入画
    this.viewportScale = aspect < 0.85 ? 1.48 : aspect < 1.15 ? 1.22 : 1.0;
  }

  setPreset(preset: CameraPreset, immediate = false): void {
    this.preset = preset;
    // 最短角度路径，避免从 350° 绕一大圈回 10°
    const targetAz = THREE.MathUtils.degToRad(preset.azimuthDeg);
    const diff = Math.atan2(Math.sin(targetAz - this.desiredAzimuth), Math.cos(targetAz - this.desiredAzimuth));
    this.desiredAzimuth = this.desiredAzimuth + diff;
    this.desiredPolar = THREE.MathUtils.clamp(
      THREE.MathUtils.degToRad(preset.polarDeg),
      this.minPolar,
      this.maxPolar,
    );
    this.desiredDistance = THREE.MathUtils.clamp(
      preset.distance * this.viewportScale,
      this.minDistance,
      this.maxDistance,
    );
    this.desiredTarget.set(...preset.targetOffset);

    if (immediate) {
      this.snapToDesired();
    }
  }

  resetToPreset(): void {
    this.setPreset(this.preset, false);
  }

  /** 礼盒开启转场时的丝滑微推镜入场：略微俯视拉远后柔缓滑向封面最佳机位 */
  playIntroGlide(): void {
    this.distance = Math.min(this.maxDistance, this.desiredDistance * 1.13);
    this.polar = THREE.MathUtils.clamp(
      this.desiredPolar - THREE.MathUtils.degToRad(5.5),
      this.minPolar,
      this.maxPolar,
    );
    this.azimuth = this.desiredAzimuth - THREE.MathUtils.degToRad(5);
    this.applyCameraTransform();
  }

  orbitBy(deltaAzimuthRad: number, deltaPolarRad: number): void {
    this.desiredAzimuth += deltaAzimuthRad;
    this.desiredPolar = THREE.MathUtils.clamp(
      this.desiredPolar + deltaPolarRad,
      this.minPolar,
      this.maxPolar,
    );
  }

  zoomBy(delta: number): void {
    this.desiredDistance = THREE.MathUtils.clamp(
      this.desiredDistance + delta,
      this.minDistance,
      this.maxDistance,
    );
  }

  private snapToDesired(): void {
    this.azimuth = this.desiredAzimuth;
    this.polar = this.desiredPolar;
    this.distance = this.desiredDistance;
    this.target.copy(this.desiredTarget);
    this.applyCameraTransform();
  }

  private applyCameraTransform(): void {
    const sinP = Math.sin(this.polar);
    const cosP = Math.cos(this.polar);
    const sinA = Math.sin(this.azimuth);
    const cosA = Math.cos(this.azimuth);

    this.camera.position.set(
      this.target.x + this.distance * sinP * sinA,
      this.target.y + this.distance * cosP,
      this.target.z + this.distance * sinP * cosA,
    );
    this.camera.lookAt(this.target);
  }

  update(dt: number): void {
    const alpha = 1 - Math.exp(-dt * 8.5);
    this.azimuth += (this.desiredAzimuth - this.azimuth) * alpha;
    this.polar += (this.desiredPolar - this.polar) * alpha;
    this.distance += (this.desiredDistance - this.distance) * alpha;
    this.target.lerp(this.desiredTarget, alpha);
    this.applyCameraTransform();
  }

  getAnglesDeg(): { azimuth: number; polar: number; distance: number } {
    const normAz = (((THREE.MathUtils.radToDeg(this.azimuth) % 360) + 540) % 360) - 180;
    return {
      azimuth: Math.round(normAz),
      polar: Math.round(THREE.MathUtils.radToDeg(this.polar)),
      distance: Number(this.distance.toFixed(1)),
    };
  }
}
