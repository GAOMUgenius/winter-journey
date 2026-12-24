import * as THREE from 'three';
import { getSoftCircleMap } from './PaperMaterials';

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  r: number;
  g: number;
  b: number;
  drag: number;
  gravity: number;
  twinklePhase: number;
}

interface FireworkRocket {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  targetY: number;
  paletteIndex: number;
  trailAccum: number;
}

interface FlashHalo {
  sprite: THREE.Sprite;
  age: number;
  life: number;
  maxScale: number;
}

// 高饱和度圣诞童话烟花色板（在深蓝暮色窗景前绚丽璀璨！）
const PALETTES: [THREE.Color, THREE.Color][] = [
  [new THREE.Color('#ffd85c'), new THREE.Color('#fff4c4')], // 璀璨香槟金
  [new THREE.Color('#ff5e62'), new THREE.Color('#ffd074')], // 圣诞浆果红 & 暖金
  [new THREE.Color('#5ef2c6'), new THREE.Color('#fff5d1')], // 极光翡翠 & 星光白
  [new THREE.Color('#ff9d47'), new THREE.Color('#ff5c77')], // 琥珀金芯 & 玫粉外环
  [new THREE.Color('#74c7ff'), new THREE.Color('#ffe27a')], // 冬夜星蓝 & 碎金
  [new THREE.Color('#ff84c8'), new THREE.Color('#ffd980')], // 蔷薇粉 & 暖香槟
];

/**
 * 窗外 3D 圣诞夜烟花系统（严格绽放于窗玻璃之外 z ∈ [-10.4, -7.8]）：
 * - 双层渲染：放射状拖尾流光线条（LineSegments）+ 璀璨星芒光点（Points）+ 柔和绽放光晕（Sprite）
 * - 翻到最后一页（立起来的圣诞树）自动在窗外左右窗格与树冠上方绚丽绽放！
 */
export class WindowFireworks {
  readonly group = new THREE.Group();

  private readonly maxParticles = 1050;
  private readonly particles: SparkParticle[] = [];
  private readonly rockets: FireworkRocket[] = [];
  private readonly flashes: FlashHalo[] = [];

  // 光点缓冲
  private readonly posArray: Float32Array;
  private readonly colArray: Float32Array;
  private readonly sizeArray: Float32Array;
  private readonly alphaArray: Float32Array;
  private readonly pointGeo: THREE.BufferGeometry;
  private readonly pointMat: THREE.ShaderMaterial;

  // 烟花流光拖尾线条缓冲（让烟花在静态截图与动态中都极具辨识度！）
  private readonly linePosArray: Float32Array;
  private readonly lineColArray: Float32Array;
  private readonly lineGeo: THREE.BufferGeometry;
  private readonly lineMat: THREE.LineBasicMaterial;

  private active = false;
  private launchCooldown = 0.2;
  private zoneCursor = 0;
  private currentGlow = 0;

  constructor() {
    this.group.name = 'WindowFireworks';

    this.posArray = new Float32Array(this.maxParticles * 3);
    this.colArray = new Float32Array(this.maxParticles * 3);
    this.sizeArray = new Float32Array(this.maxParticles);
    this.alphaArray = new Float32Array(this.maxParticles);

    this.linePosArray = new Float32Array(this.maxParticles * 6);
    this.lineColArray = new Float32Array(this.maxParticles * 6);

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: -10,
        prevX: 0,
        prevY: -50,
        prevZ: -10,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 1,
        size: 0,
        r: 1,
        g: 1,
        b: 1,
        drag: 0.96,
        gravity: 0.9,
        twinklePhase: Math.random() * Math.PI * 2,
      });
      this.posArray[i * 3 + 1] = -50;
      this.linePosArray[i * 6 + 1] = -50;
      this.linePosArray[i * 6 + 4] = -50;
    }

    // 1. 璀璨星芒粒子层
    this.pointGeo = new THREE.BufferGeometry();
    this.pointGeo.setAttribute('position', new THREE.BufferAttribute(this.posArray, 3));
    this.pointGeo.setAttribute('aColor', new THREE.BufferAttribute(this.colArray, 3));
    this.pointGeo.setAttribute('aSize', new THREE.BufferAttribute(this.sizeArray, 1));
    this.pointGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphaArray, 1));

    this.pointMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPos;
          gl_PointSize = aSize * (360.0 / max(1.0, -mvPos.z));
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 c = gl_PointCoord - vec2(0.5);
          float d = length(c) * 2.0;
          if (d > 1.0) discard;

          float core = exp(-d * d * 4.5);
          float halo = pow(1.0 - d, 1.85) * 0.78;
          float crossStar = exp(-abs(c.x) * 16.0) * exp(-abs(c.y) * 4.0)
                          + exp(-abs(c.y) * 16.0) * exp(-abs(c.x) * 4.0);
          float intensity = core + halo + crossStar * 0.35;
          vec3 col = mix(vColor, vec3(1.0, 0.99, 0.92), core * 0.45);
          gl_FragColor = vec4(col * intensity * 1.15, clamp(intensity * vAlpha, 0.0, 1.0));
        }
      `,
    });

    const points = new THREE.Points(this.pointGeo, this.pointMat);
    points.frustumCulled = false;
    points.renderOrder = 7;
    this.group.add(points);

    // 2. 放射状烟花流光拖尾线条层
    this.lineGeo = new THREE.BufferGeometry();
    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePosArray, 3));
    this.lineGeo.setAttribute('color', new THREE.BufferAttribute(this.lineColArray, 3));
    this.lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const trails = new THREE.LineSegments(this.lineGeo, this.lineMat);
    trails.frustumCulled = false;
    trails.renderOrder = 6;
    this.group.add(trails);

    // 3. 预分配 5 个柔和烟花绽放瞬光晕
    const circleMap = getSoftCircleMap();
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.SpriteMaterial({
        map: circleMap,
        color: '#ffe18c',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 5;
      this.group.add(sprite);
      this.flashes.push({ sprite, age: 1, life: 0.48, maxScale: 3.6 });
    }
  }

  /** 开启/关闭最后一页窗外烟花表演 */
  setActive(enabled: boolean): void {
    if (this.active === enabled) return;
    this.active = enabled;
    if (enabled) {
      // 翻到最后一页立刻在左右窗格双发迎宾礼花！
      this.launchInZone(0);
      this.launchInZone(1);
      this.launchCooldown = 0.9;
      this.zoneCursor = 2;
    }
  }

  /** 点亮圣诞树顶大星时，窗外追加一场三连发盛大齐放！ */
  triggerGrandVolley(): void {
    if (!this.active) return;
    this.launchInZone(0);
    this.launchInZone(1);
    this.launchInZone(2);
    this.launchCooldown = 1.4;
  }

  getGlowIntensity(): number {
    return this.currentGlow;
  }

  private spawnParticle(cfg: Omit<SparkParticle, 'active' | 'age' | 'twinklePhase' | 'prevX' | 'prevY' | 'prevZ'>): void {
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = cfg.x;
        p.y = cfg.y;
        p.z = cfg.z;
        p.prevX = cfg.x;
        p.prevY = cfg.y;
        p.prevZ = cfg.z;
        p.vx = cfg.vx;
        p.vy = cfg.vy;
        p.vz = cfg.vz;
        p.age = 0;
        p.life = cfg.life;
        p.size = cfg.size;
        p.r = cfg.r;
        p.g = cfg.g;
        p.b = cfg.b;
        p.drag = cfg.drag;
        p.gravity = cfg.gravity;
        p.twinklePhase = Math.random() * Math.PI * 2;
        return;
      }
    }
  }

  /**
   * 精准分区升空（全部落在可见窗格黄金区 y ∈ [2.8, 4.5]，框住圣诞树左右与上方！）：
   * - zone 0: 左窗格 x ∈ [-5.1, -2.5], targetY ∈ [2.9, 4.25]
   * - zone 1: 右窗格 x ∈ [+2.5, +5.1], targetY ∈ [2.9, 4.25]
   * - zone 2: 中上窗格 x ∈ [-2.2, +2.2], targetY ∈ [3.65, 4.45]
   */
  private launchInZone(zone: number): void {
    let targetX = 0;
    let targetY = 3.8;
    if (zone === 0) {
      targetX = -5.0 + Math.random() * 2.4;
      targetY = 2.95 + Math.random() * 1.25;
    } else if (zone === 1) {
      targetX = 2.6 + Math.random() * 2.4;
      targetY = 2.95 + Math.random() * 1.25;
    } else {
      targetX = -2.2 + Math.random() * 4.4;
      targetY = 3.65 + Math.random() * 0.78;
    }

    const z = -9.6 + Math.random() * 1.5;
    const paletteIndex = Math.floor(Math.random() * PALETTES.length);

    this.rockets.push({
      x: targetX + (Math.random() - 0.5) * 0.5,
      y: 0.75,
      z,
      vx: (Math.random() - 0.5) * 0.35,
      vy: 4.5 + Math.random() * 0.9,
      targetY,
      paletteIndex,
      trailAccum: 0,
    });
  }

  private burstRocket(rocket: FireworkRocket): void {
    const [colA, colB] = PALETTES[rocket.paletteIndex];
    const style = Math.floor(Math.random() * 3); // 0=璀璨菊花, 1=双环星爆, 2=金丝垂柳
    const count = style === 1 ? 86 : 74;

    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const cosPhi = Math.random() * 2 - 1;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      const dirX = sinPhi * Math.cos(theta);
      let dirY = cosPhi;
      const dirZ = sinPhi * Math.sin(theta) * 0.45;

      let speed = 1.85 + Math.random() * 1.2;
      let col = i % 3 === 0 ? colB : colA;
      let life = 1.55 + Math.random() * 0.65;
      let gravity = 1.1;
      let drag = 0.962;
      let size = 0.3 + Math.random() * 0.18;

      if (style === 1) {
        const isInner = i < count * 0.36;
        speed = isInner ? 1.05 + Math.random() * 0.35 : 2.35 + Math.random() * 0.55;
        col = isInner ? colB : colA;
        size = isInner ? 0.26 : 0.36;
      } else if (style === 2) {
        speed = 1.55 + Math.random() * 0.95;
        life = 1.95 + Math.random() * 0.65;
        gravity = 1.55;
        drag = 0.956;
        dirY = dirY * 0.78 + 0.26;
      }

      this.spawnParticle({
        x: rocket.x,
        y: rocket.y,
        z: rocket.z,
        vx: dirX * speed,
        vy: dirY * speed,
        vz: dirZ * speed,
        life,
        size,
        r: col.r,
        g: col.g,
        b: col.b,
        drag,
        gravity,
      });
    }

    for (const f of this.flashes) {
      if (f.age >= f.life) {
        f.age = 0;
        f.life = 0.45;
        f.maxScale = 3.2;
        f.sprite.position.set(rocket.x, rocket.y, rocket.z);
        f.sprite.material.color.copy(colA);
        f.sprite.visible = true;
        break;
      }
    }
    this.currentGlow = Math.min(1, this.currentGlow + 0.72);
  }

  update(dt: number, elapsed: number): void {
    this.currentGlow = Math.max(0, this.currentGlow - dt * 1.4);

    if (this.active) {
      this.launchCooldown -= dt;
      if (this.launchCooldown <= 0) {
        const zone = this.zoneCursor % 3;
        this.launchInZone(zone);
        this.zoneCursor++;
        if (Math.random() < 0.42) {
          this.launchInZone((zone + 1) % 3);
        }
        this.launchCooldown = 1.05 + Math.random() * 0.7;
      }
    }

    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const rk = this.rockets[i];
      rk.x += rk.vx * dt;
      rk.y += rk.vy * dt;
      rk.vy *= Math.pow(0.985, dt * 60);
      rk.trailAccum += dt;

      if (rk.trailAccum >= 0.018) {
        rk.trailAccum = 0;
        this.spawnParticle({
          x: rk.x + (Math.random() - 0.5) * 0.04,
          y: rk.y,
          z: rk.z,
          vx: (Math.random() - 0.5) * 0.22,
          vy: -0.65 - Math.random() * 0.35,
          vz: 0,
          life: 0.36,
          size: 0.24,
          r: 1.0,
          g: 0.88,
          b: 0.52,
          drag: 0.94,
          gravity: 0.5,
        });
      }

      if (rk.y >= rk.targetY || rk.vy < 1.15) {
        this.burstRocket(rk);
        this.rockets.splice(i, 1);
      }
    }

    const dragStep = dt * 60;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) {
        this.alphaArray[i] = 0;
        this.linePosArray[i * 6 + 1] = -50;
        this.linePosArray[i * 6 + 4] = -50;
        continue;
      }

      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.alphaArray[i] = 0;
        this.posArray[i * 3 + 1] = -50;
        this.linePosArray[i * 6 + 1] = -50;
        this.linePosArray[i * 6 + 4] = -50;
        continue;
      }

      p.prevX = p.x;
      p.prevY = p.y;
      p.prevZ = p.z;

      const d = Math.pow(p.drag, dragStep);
      p.vx *= d;
      p.vy = p.vy * d - p.gravity * dt;
      p.vz *= d;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = p.age / p.life;
      const fade = Math.pow(1 - t, 1.35);
      const twinkle = t > 0.45 ? 0.65 + 0.35 * Math.sin(elapsed * 18 + p.twinklePhase) : 1.0;
      const alpha = fade * twinkle;

      this.posArray[i * 3] = p.x;
      this.posArray[i * 3 + 1] = p.y;
      this.posArray[i * 3 + 2] = p.z;
      this.colArray[i * 3] = p.r;
      this.colArray[i * 3 + 1] = p.g;
      this.colArray[i * 3 + 2] = p.b;
      this.sizeArray[i] = p.size * (1.15 - t * 0.4);
      this.alphaArray[i] = alpha;

      // 沿速度反向拉出柔和星光流光尾迹（长度随速度衰减，画面瞬间跃动如真烟花！）
      const trailScale = 0.17;
      const tailX = p.x - p.vx * trailScale;
      const tailY = p.y - p.vy * trailScale;
      const tailZ = p.z - p.vz * trailScale;

      const li = i * 6;
      this.linePosArray[li] = p.x;
      this.linePosArray[li + 1] = p.y;
      this.linePosArray[li + 2] = p.z;
      this.linePosArray[li + 3] = tailX;
      this.linePosArray[li + 4] = tailY;
      this.linePosArray[li + 5] = tailZ;

      this.lineColArray[li] = p.r * alpha;
      this.lineColArray[li + 1] = p.g * alpha;
      this.lineColArray[li + 2] = p.b * alpha;
      this.lineColArray[li + 3] = p.r * alpha * 0.12;
      this.lineColArray[li + 4] = p.g * alpha * 0.12;
      this.lineColArray[li + 5] = p.b * alpha * 0.12;
    }

    (this.pointGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.pointGeo.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
    (this.pointGeo.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
    (this.pointGeo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;

    (this.lineGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.lineGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;

    for (const f of this.flashes) {
      if (f.age < f.life) {
        f.age += dt;
        const u = Math.min(1, f.age / f.life);
        f.sprite.scale.setScalar(THREE.MathUtils.lerp(0.6, f.maxScale, Math.sqrt(u)));
        f.sprite.material.opacity = Math.pow(1 - u, 1.8) * 0.45;
        if (u >= 1) f.sprite.visible = false;
      }
    }
  }

  dispose(): void {
    this.pointGeo.dispose();
    this.pointMat.dispose();
    this.lineGeo.dispose();
    this.lineMat.dispose();
    this.flashes.forEach((f) => f.sprite.material.dispose());
  }
}
