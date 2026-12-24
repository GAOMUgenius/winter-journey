import * as THREE from 'three';
import { isMobileDevice, loadWatercolorTexture } from '../engine/ArtLoader';
import { SpreadKinematics } from '../spreads/types';
import { computeWedgeFold, PopUpPrimitive, XRayHelper } from './PopUpPrimitive';

interface RibbonLayer {
  mesh: THREE.Mesh;
  geometry: THREE.PlaneGeometry;
  baseU: Float32Array;
  baseV: Float32Array;
  span: number;
  maxHeight: number;
  zOffset: number;
  bandHeight: number;
  phaseOffset: number;
  flipX: boolean;
}

/**
 * Spread 1 真正手绘水彩极光丝带原语（AuroraRibbon）：
 * - 使用与小红花同画风的手绘水彩透明极光贴图（/assets/props/aurora-veil.webp）
 * - 三层轻盈错落的水彩丝带拱悬在书页上空，随开合度 p ∈ [0, 1] 精准压平或拱起
 * - 拨动复古星盘时，水彩极光呈温柔淡彩流光呼吸（柔和薄荷青 / 雾粉蓝 / 淡香槟金），彻底告别生硬彩虹 Shader！
 */
export class AuroraRibbon implements PopUpPrimitive {
  readonly name = 'AuroraRibbon';
  readonly group = new THREE.Group();

  private readonly bisectorGroup = new THREE.Group();
  private readonly layers: RibbonLayer[] = [];
  private readonly shaderMaterials: THREE.ShaderMaterial[] = [];
  private readonly auroraTex: THREE.Texture;
  private readonly xray: XRayHelper;
  private colorShift = 0;

  constructor() {
    this.group.name = 'AuroraRibbon';
    this.group.add(this.bisectorGroup);

    this.auroraTex = loadWatercolorTexture('/assets/props/aurora-veil.webp');
    this.auroraTex.wrapS = THREE.ClampToEdgeWrapping;
    this.auroraTex.wrapT = THREE.ClampToEdgeWrapping;

    const configs = [
      { span: 3.62, maxHeight: 2.68, zOffset: -1.18, bandHeight: 1.46, phaseOffset: 0.0, flipX: false, tint: '#ffffff' },
      { span: 3.12, maxHeight: 2.15, zOffset: -0.45, bandHeight: 1.24, phaseOffset: 1.9, flipX: true, tint: '#f6f2ff' },
      { span: 2.58, maxHeight: 1.66, zOffset: 0.22, bandHeight: 1.04, phaseOffset: 3.5, flipX: false, tint: '#fff9eb' },
    ];

    const hingeCoords: number[] = [];

    const mobile = isMobileDevice();
    for (const cfg of configs) {
      const segU = mobile ? 20 : 40;
      const segV = mobile ? 2 : 4;
      const geo = new THREE.PlaneGeometry(1, 1, segU, segV);
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
      const baseU = new Float32Array(uv.count);
      const baseV = new Float32Array(uv.count);
      for (let i = 0; i < uv.count; i++) {
        baseU[i] = uv.getX(i);
        baseV[i] = uv.getY(i);
      }

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: this.auroraTex },
          uTime: { value: 0 },
          uPhase: { value: cfg.phaseOffset },
          uFlipX: { value: cfg.flipX ? 1.0 : 0.0 },
          uColorShift: { value: 0 },
          uOpacity: { value: 1 },
          uTint: { value: new THREE.Color(cfg.tint) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          uniform float uTime;
          uniform float uPhase;
          uniform float uFlipX;
          uniform float uColorShift;
          uniform float uOpacity;
          uniform vec3 uTint;
          varying vec2 vUv;

          void main() {
            float uCoord = mix(vUv.x, 1.0 - vUv.x, uFlipX);
            // 极轻微的水彩轻风起伏偏移，保留真实笔触不畸变
            float gentleWave = sin(uCoord * 6.28318 + uTime * 0.55 + uPhase) * 0.025;
            vec2 sampleUv = vec2(uCoord, clamp(vUv.y + gentleWave, 0.02, 0.98));

            vec4 tex = texture2D(uMap, sampleUv);
            if (tex.a < 0.015) discard;

            // 拨动星盘时仅做柔和淡彩冷暖微调（粉薄荷 ↔ 柔紫罗兰 ↔ 暖香槟金），始终保持手绘水彩优雅感
            float shiftWave = 0.5 + 0.5 * sin(uColorShift * 1.4 + uPhase);
            vec3 pastelA = vec3(0.95, 1.02, 0.98);
            vec3 pastelB = vec3(1.03, 0.96, 1.05);
            vec3 tintMod = mix(pastelA, pastelB, shiftWave) * uTint;

            float endFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
            float breath = 0.88 + 0.12 * sin(uTime * 1.1 + uPhase + uCoord * 3.0);
            float alpha = tex.a * endFade * breath * uOpacity * 0.92;

            gl_FragColor = vec4(tex.rgb * tintMod, alpha);
          }
        `,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 10;
      this.bisectorGroup.add(mesh);
      this.shaderMaterials.push(mat);

      this.layers.push({
        mesh,
        geometry: geo,
        baseU,
        baseV,
        span: cfg.span,
        maxHeight: cfg.maxHeight,
        zOffset: cfg.zOffset,
        bandHeight: cfg.bandHeight,
        phaseOffset: cfg.phaseOffset,
        flipX: cfg.flipX,
      });

      hingeCoords.push(-cfg.span, 0.02, cfg.zOffset, cfg.span, 0.02, cfg.zOffset);
    }

    this.xray = new XRayHelper(this.bisectorGroup, hingeCoords, '#8ecdb8');
  }

  setColorShift(shift: number): void {
    this.colorShift = shift;
  }

  updateFold(kin: SpreadKinematics, _dt: number, elapsed: number): void {
    const wf = computeWedgeFold(kin.openProgress);
    this.bisectorGroup.visible = wf.visible;
    if (!wf.visible) return;

    this.bisectorGroup.position.set(kin.bisectorX, kin.bisectorY + 0.012, 0);
    this.bisectorGroup.rotation.z = kin.bisector - Math.PI / 2;

    const sinPhi = Math.sin(kin.halfAngle);
    const cosPhi = Math.cos(kin.halfAngle);
    const archScale = Math.pow(wf.foldT, 1.25);

    for (let li = 0; li < this.layers.length; li++) {
      const layer = this.layers[li];
      const pos = layer.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const count = layer.baseU.length;

      for (let i = 0; i < count; i++) {
        const u = layer.baseU[i];
        const v = layer.baseV[i];

        const s = (u - 0.5) * 2;
        const anchorDist = Math.abs(s) * layer.span * wf.tuckScale;
        const pageX = Math.sign(s) * anchorDist * sinPhi;
        const pageY = anchorDist * cosPhi;

        const archCurve = Math.sin(u * Math.PI);
        const ripple = Math.sin(u * Math.PI * 2.2 + elapsed * 0.9 + layer.phaseOffset) * 0.14 * wf.p;
        const bandOffset = (v - 0.15) * layer.bandHeight * archScale;

        arr[i * 3] = pageX;
        arr[i * 3 + 1] = pageY + archCurve * layer.maxHeight * archScale + bandOffset;
        arr[i * 3 + 2] = layer.zOffset + Math.sin(u * Math.PI * 1.6 + layer.phaseOffset) * 0.22 * archScale + ripple;
      }
      pos.needsUpdate = true;

      const mat = this.shaderMaterials[li];
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uColorShift.value = this.colorShift;
      mat.uniforms.uOpacity.value = Math.min(1, wf.p * 1.45) * wf.tuckScale;
    }
  }

  setXRayMode(enabled: boolean): void {
    this.xray.apply(this.bisectorGroup, enabled);
  }

  dispose(): void {
    this.xray.dispose();
    this.auroraTex.dispose();
    this.layers.forEach((l) => l.geometry.dispose());
    this.shaderMaterials.forEach((m) => m.dispose());
  }
}
