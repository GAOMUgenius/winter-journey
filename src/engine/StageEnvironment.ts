import * as THREE from 'three';
import { loadWatercolorTexture } from './ArtLoader';
import { buildChristmasBedroomDecor, TwinkleBulbGroup } from './BedroomDecor';
import { getSoftCircleMap, PALETTE } from './PaperMaterials';
import { WindowFireworks } from './WindowFireworks';

export interface PageLightSpec {
  color: string;
  intensity: number;
  position: [number, number, number];
  distance: number;
}

export interface StageTheme {
  ambientColor: string;
  keyLightColor: string;
  keyLightIntensity: number;
  accentGlowColor: string;
  skyTint: string;
  snowDensity: number;
  /** 跨页自身主光源（灯笼/极光/圣诞树/蜡烛等，局部照亮书页并让四周卧室维持统一静谧夜色） */
  primaryLight?: PageLightSpec;
  /** 跨页自身辅助光源（第二盏路灯、弯月、冰屋暖门等） */
  secondaryLight?: PageLightSpec;
  /** 窗沿与卧室暖串灯柔和亮度系数 */
  fairyBrightness?: number;
}

/**
 * 统一静谧雪夜圣诞卧室基底主题（封面）：
 * - 全书保持一致的温柔月光暗夜卧室氛围，不再在尾声突然变暗；
 * - 每一页的明亮与色彩，皆由该页自身灯笼/极光/木马/圣诞树/蜡烛等实体光源局部点亮！
 */
export const DEFAULT_STAGE_THEME: StageTheme = {
  ambientColor: '#9fb4cf',
  keyLightColor: '#cddcf0',
  keyLightIntensity: 0.96,
  accentGlowColor: '#ffd996',
  skyTint: '#c5cfde',
  snowDensity: 0.92,
  primaryLight: { color: '#ffd996', intensity: 4.5, position: [0.0, 2.8, 1.3], distance: 8.6 },
  secondaryLight: { color: '#b4d0f8', intensity: 1.5, position: [-2.0, 2.4, -1.2], distance: 7.4 },
  fairyBrightness: 0.56,
};

export const BACK_COVER_STAGE_THEME: StageTheme = {
  ambientColor: '#9fb4cf',
  keyLightColor: '#cddcf0',
  keyLightIntensity: 0.96,
  accentGlowColor: '#ffd68a',
  skyTint: '#c5cfde',
  snowDensity: 0.78,
  primaryLight: { color: '#ffd68a', intensity: 4.3, position: [0.0, 2.6, 1.2], distance: 8.4 },
  secondaryLight: { color: '#9fc2f0', intensity: 0.95, position: [-2.0, 2.2, -1.2], distance: 7.2 },
  fairyBrightness: 0.46,
};

/**
 * 360° 温馨童话书房舞台（StageEnvironment）：
 * - 立体书稳稳放在房间中央的温润蜜色橡木书桌（配绣线亚麻桌旗、烛台与热可可杯）上
 * - 书桌正后方是一扇带多格木棂、奶油麻布窗帘与串灯的复古童话大窗
 * - 窗外是《小王子》同画风手绘水彩冬夜雪村远景，仅在窗外漫天飘雪（室内保持温暖干爽！）
 * - 翻到最后一页（立起来的圣诞树）时，窗外自动燃放绚丽的圣诞夜烟花！
 * - 360° 绕到书本背后欣赏纸艺背面时，后墙自动智能让位，绝不遮挡视角！
 */
export class StageEnvironment {
  readonly group = new THREE.Group();
  readonly ambientLight: THREE.HemisphereLight;
  readonly keyLight: THREE.DirectionalLight;
  readonly windowFillLight: THREE.DirectionalLight;
  readonly bookGlowLight: THREE.PointLight;
  readonly pageAccentLight: THREE.PointLight;

  private readonly backWallGroup = new THREE.Group();
  private readonly outdoorGroup = new THREE.Group();
  private readonly fireworks: WindowFireworks;
  private readonly outdoorPines: { mesh: THREE.Mesh; baseRotZ: number; phase: number }[] = [];
  private vistaMat!: THREE.MeshBasicMaterial;
  private solitudeMode = false;
  private solitudeBlend = 0;
  private epilogueWarmTarget = 0;
  private epilogueWarmBlend = 0;

  private readonly nightAmbientSky = new THREE.Color('#9fb4cf');
  private readonly nightAmbientGround = new THREE.Color('#8a9ab3');
  private readonly warmAmbientSky = new THREE.Color('#fbf6ed');
  private readonly warmAmbientGround = new THREE.Color('#d8c2a0');

  private readonly nightKeyColor = new THREE.Color('#cddcf0');
  private readonly warmKeyColor = new THREE.Color('#fff0d2');

  private readonly nightWindowFillColor = new THREE.Color('#96bbf0');
  private readonly warmWindowFillColor = new THREE.Color('#cfe0f7');

  private readonly warmBookLightColor = new THREE.Color('#ffd98a');
  private readonly warmBookLightPos = new THREE.Vector3(0.0, 3.2, 1.35);
  private readonly tmpPrimaryColor = new THREE.Color();
  private readonly tmpPrimaryPos = new THREE.Vector3();

  private readonly targetPrimaryColor = new THREE.Color('#ffd996');
  private readonly targetPrimaryPos = new THREE.Vector3(0.0, 2.8, 1.3);
  private targetPrimaryIntensity = 4.5;
  private targetPrimaryDistance = 8.6;

  private readonly targetSecondaryColor = new THREE.Color('#b4d0f8');
  private readonly targetSecondaryPos = new THREE.Vector3(-2.0, 2.4, -1.2);
  private targetSecondaryIntensity = 1.5;
  private targetSecondaryDistance = 7.4;

  private targetFairyBrightness = 0.56;
  private currentFairyBrightness = 0.56;

  private readonly nearSnowPoints: THREE.Points;
  private readonly nearSnowPositions: Float32Array;
  private readonly nearSnowSpeeds: Float32Array;

  private readonly farSnowPoints: THREE.Points;
  private readonly farSnowPositions: Float32Array;
  private readonly farSnowSpeeds: Float32Array;

  private readonly stardustPoints: THREE.Points;
  private readonly stardustBase: Float32Array;

  private readonly isMobile: boolean;
  private readonly fairyBulbs: TwinkleBulbGroup[] = [];
  private readonly candleFlame: THREE.Sprite;
  private readonly candleLight: THREE.PointLight | null;
  private readonly cocoaSteam: THREE.Sprite[] = [];
  private readonly fireworkBounceLight: THREE.PointLight | null;

  private readonly ownedTextures: THREE.Texture[] = [];

  private snowSpeedMultiplier = 1;
  private stardustBoost = 0;
  private dustAnglePhase = 0;
  private dustRisePhase = 0;

  constructor(isMobile: boolean) {
    this.isMobile = isMobile;
    this.group.name = 'StageEnvironment';

    // 1. 全书统一的静谧月光圣诞夜卧室基底照明（避免翻到尾声时突然整屋变暗）
    this.ambientLight = new THREE.HemisphereLight('#9fb4cf', '#8a9ab3', isMobile ? 1.06 : 0.94);
    this.group.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight('#cddcf0', 0.96);
    this.keyLight.position.set(6.2, 11.4, 7.2);
    this.keyLight.castShadow = true;
    const shadowSize = isMobile ? 512 : 2048;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 30;
    const d = 8.4;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.group.add(this.keyLight);

    // 透过背后木窗洒进来的清澈冬夜月光轮廓补光
    this.windowFillLight = new THREE.DirectionalLight('#96bbf0', isMobile ? 0.76 : 0.84);
    this.windowFillLight.position.set(-2.5, 6.2, -9.5);
    this.group.add(this.windowFillLight);

    // 双枚常驻跨页局部主/辅光源（随翻页平滑游走至各页极光、路灯、纸灯笼、木马、圣诞树与小蜡烛位置，零着色器重编译！）
    this.bookGlowLight = new THREE.PointLight('#ffd996', 4.5, 8.6, 1.45);
    this.bookGlowLight.position.set(0.0, 2.8, 1.3);
    this.group.add(this.bookGlowLight);

    this.pageAccentLight = new THREE.PointLight('#b4d0f8', 1.5, 7.4, 1.45);
    this.pageAccentLight.position.set(-2.0, 2.4, -1.2);
    this.group.add(this.pageAccentLight);

    // 窗外烟花绽放时映在窗台和桌面上的柔和彩光反光（手机端由 bookGlowLight 顺带融合，省一盏整屏 PointLight！）
    if (!isMobile) {
      this.fireworkBounceLight = new THREE.PointLight('#ffd27d', 0, 14, 1.6);
      this.fireworkBounceLight.position.set(0, 3.8, -5.0);
      this.group.add(this.fireworkBounceLight);
    } else {
      this.fireworkBounceLight = null;
    }

    // 2. 搭建温馨 3D 圣诞卧室（实木书桌 + 桌旗 + 烛台热可可 + 圣诞糖果/袜子 + 书桌椅 + 卧室床与书架 + 多格木窗 + 窗帘串灯）
    const { candleFlame, candleLight, oakMat, darkOakMat } = this.buildCozyTableAndProps();
    this.candleFlame = candleFlame;
    this.candleLight = candleLight;
    this.buildCozyRoomAndWindow(oakMat, darkOakMat);

    // 3. 窗外《小王子》手绘深夜松林远景 + 14 棵高大摇曳 3D 覆雪冷松 + 仅在窗外飘落的双层 3D 雪花 + 最后一页烟花！
    this.group.add(this.outdoorGroup);
    this.buildOutdoorVista();
    this.buildOutdoorPineForest();

    const nearSnow = this.buildOutdoorSnowLayer(isMobile ? 120 : 340, 0.3, -8.6, -5.9, 0.96);
    this.nearSnowPoints = nearSnow.points;
    this.nearSnowPositions = nearSnow.positions;
    this.nearSnowSpeeds = nearSnow.speeds;
    this.outdoorGroup.add(this.nearSnowPoints);

    const farSnow = this.buildOutdoorSnowLayer(isMobile ? 80 : 240, 0.19, -11.8, -8.7, 0.82);
    this.farSnowPoints = farSnow.points;
    this.farSnowPositions = farSnow.positions;
    this.farSnowSpeeds = farSnow.speeds;
    this.outdoorGroup.add(this.farSnowPoints);

    this.fireworks = new WindowFireworks();
    this.outdoorGroup.add(this.fireworks.group);

    // 4. 室内温暖烛光中极轻微漂浮的金色浮尘（不含室内雪花！）
    const dustCount = isMobile ? 22 : 52;
    const dustPos = new Float32Array(dustCount * 3);
    this.stardustBase = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.6 + Math.random() * 4.4;
      const y = 0.5 + Math.random() * 4.6;
      dustPos[i * 3] = Math.cos(angle) * radius;
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = Math.sin(angle) * radius * 0.75;
      this.stardustBase[i * 3] = angle;
      this.stardustBase[i * 3 + 1] = radius;
      this.stardustBase[i * 3 + 2] = y;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: '#eab24b',
      size: 0.11,
      map: getSoftCircleMap(),
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.stardustPoints = new THREE.Points(dustGeo, dustMat);
    this.group.add(this.stardustPoints);
  }

  /** 创建手绘水彩质感温润橡木纹理 */
  private createOakWoodTexture(baseHex = '#cfa679', darkHex = '#b5895b'): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // 柔和木纹色带
    for (let y = 0; y < size; y += 3) {
      const wave = Math.sin(y * 0.045) * 0.5 + Math.sin(y * 0.13) * 0.3;
      ctx.fillStyle = wave > 0 ? 'rgba(255, 244, 224, 0.06)' : 'rgba(110, 74, 42, 0.065)';
      ctx.fillRect(0, y, size, 2.5);
    }

    // 细腻手绘棕墨木纹纤维
    ctx.strokeStyle = darkHex;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 42; i++) {
      const y0 = (i / 42) * size;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      for (let x = 0; x <= size; x += 32) {
        ctx.lineTo(x, y0 + Math.sin(x * 0.015 + i * 0.9) * 4.5);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 拼板细缝
    ctx.strokeStyle = 'rgba(95, 62, 34, 0.18)';
    ctx.lineWidth = 2;
    for (let p = 1; p < 4; p++) {
      const py = (size / 4) * p;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(size, py);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    this.ownedTextures.push(tex);
    return tex;
  }

  /** 创建奶油水彩灰泥墙面纹理 */
  private createCreamPlasterTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#f3e9d8');
    grad.addColorStop(0.55, '#ede0cb');
    grad.addColorStop(1, '#e3d3ba');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // 温柔水彩壁纸竖条暗纹
    ctx.fillStyle = 'rgba(182, 152, 114, 0.055)';
    for (let x = 0; x < size; x += 32) {
      ctx.fillRect(x, 0, 14, size);
    }

    // 轻柔手绘颗粒
    for (let i = 0; i < 600; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.16)' : 'rgba(148,122,92,0.06)';
      ctx.fillRect(x, y, 3, 3);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    this.ownedTextures.push(tex);
    return tex;
  }

  /** 创建奶油亚麻刺绣桌旗纹理（铺在书桌中央承托立体书） */
  private createLinenRunnerTexture(): THREE.CanvasTexture {
    const w = 1024;
    const h = 640;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#f6efe1';
    ctx.fillRect(0, 0, w, h);

    // 细腻亚麻织纹
    ctx.strokeStyle = 'rgba(154, 130, 98, 0.07)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // 复古金红细线刺绣边框
    ctx.strokeStyle = 'rgba(184, 74, 73, 0.34)';
    ctx.lineWidth = 4;
    ctx.strokeRect(22, 22, w - 44, h - 44);

    ctx.strokeStyle = 'rgba(184, 134, 58, 0.55)';
    ctx.setLineDash([12, 9]);
    ctx.lineWidth = 2.5;
    ctx.strokeRect(36, 36, w - 72, h - 72);
    ctx.setLineDash([]);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.ownedTextures.push(tex);
    return tex;
  }

  /** 创建带四角薄霜水彩效果的窗玻璃透明贴图 */
  private createFrostedGlassTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, size, size);
    // 窗角极轻薄的冬日白霜与微弱室内反光，中央保持 95% 以上通透以凸显窗外雪花与烟花
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.24, size / 2, size / 2, size * 0.72);
    grad.addColorStop(0, 'rgba(235, 244, 255, 0.02)');
    grad.addColorStop(0.72, 'rgba(240, 246, 255, 0.06)');
    grad.addColorStop(1, 'rgba(255, 252, 246, 0.34)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  /** 搭建书房实木书桌、亚麻桌旗以及远角烛台与热可可杯（严格避开翻页半径！） */
  private buildCozyTableAndProps(): {
    candleFlame: THREE.Sprite;
    candleLight: THREE.PointLight | null;
    oakMat: THREE.MeshStandardMaterial;
    darkOakMat: THREE.MeshStandardMaterial;
  } {
    const tableGroup = new THREE.Group();
    tableGroup.name = 'CozyReadingTable';

    const oakTex = this.createOakWoodTexture('#cfa577', '#a67a4d');
    oakTex.repeat.set(2, 1.4);
    const oakMat = new THREE.MeshStandardMaterial({
      map: oakTex,
      roughness: 0.78,
      metalness: 0.04,
    });
    const darkOakMat = new THREE.MeshStandardMaterial({
      color: '#a87d52',
      roughness: 0.84,
    });

    // 1. 宽大温润的实木书桌面（顶面严格在 y = -0.02，稳稳托起立体书）
    const tableW = 14.6;
    const tableD = 8.8;
    const topThick = 0.28;
    const tableZCenter = -0.5; // z ∈ [-4.9, +3.9]，紧靠后方窗墙 z = -5.5！

    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(tableW, topThick, tableD), oakMat);
    tableTop.position.set(0, -0.02 - topThick / 2, tableZCenter);
    tableTop.receiveShadow = true;
    tableTop.castShadow = !this.isMobile;
    tableGroup.add(tableTop);

    // 桌沿倒角木围裙
    const apron = new THREE.Mesh(new THREE.BoxGeometry(tableW - 0.8, 0.42, tableD - 0.8), darkOakMat);
    apron.position.set(0, -0.02 - topThick - 0.21, tableZCenter);
    apron.castShadow = !this.isMobile;
    tableGroup.add(apron);

    // 四根修长微锥的实木桌腿（落到房间地板 y = -4.6）
    const legH = 4.3;
    const legGeo = new THREE.CylinderGeometry(0.19, 0.13, legH, 10);
    const legOffsets: [number, number][] = [
      [-tableW / 2 + 0.75, tableZCenter - tableD / 2 + 0.75],
      [tableW / 2 - 0.75, tableZCenter - tableD / 2 + 0.75],
      [-tableW / 2 + 0.75, tableZCenter + tableD / 2 - 0.75],
      [tableW / 2 - 0.75, tableZCenter + tableD / 2 - 0.75],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, darkOakMat);
      leg.position.set(lx, -0.02 - topThick - legH / 2, lz);
      leg.castShadow = !this.isMobile;
      tableGroup.add(leg);
    }

    // 2. 立体书底部的手绣奶油亚麻桌旗
    const runnerTex = this.createLinenRunnerTexture();
    const runner = new THREE.Mesh(
      new THREE.BoxGeometry(10.6, 0.016, 6.45),
      new THREE.MeshStandardMaterial({
        map: runnerTex,
        roughness: 0.94,
      }),
    );
    runner.position.set(0, -0.012, 0.02);
    runner.receiveShadow = true;
    tableGroup.add(runner);

    // 3. 桌左后远角（x = -5.85, z = -3.55）：温馨复古黄铜小烛台（绝不碰撞翻页！）
    const candleGroup = new THREE.Group();
    candleGroup.position.set(-5.85, -0.02, -3.55);
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#cfa152',
      roughness: 0.42,
      metalness: 0.48,
    });
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.06, 16), brassMat);
    saucer.position.y = 0.03;
    saucer.castShadow = !this.isMobile;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.21, 0.78, 14),
      new THREE.MeshStandardMaterial({ color: '#faf2e1', roughness: 0.78 }),
    );
    pillar.position.y = 0.44;
    pillar.castShadow = !this.isMobile;
    candleGroup.add(saucer, pillar);

    const flameMat = new THREE.SpriteMaterial({
      map: getSoftCircleMap(),
      color: '#ffcf6b',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const candleFlame = new THREE.Sprite(flameMat);
    candleFlame.position.set(0, 0.98, 0);
    candleFlame.scale.set(0.42, 0.56, 1);
    candleGroup.add(candleFlame);

    let candleLight: THREE.PointLight | null = null;
    if (!this.isMobile) {
      candleLight = new THREE.PointLight('#ffbd59', 0.85, 6.5, 1.8);
      candleLight.position.set(0, 1.15, 0);
      candleGroup.add(candleLight);
    }
    tableGroup.add(candleGroup);

    // 4. 桌右后远角（x = +5.95, z = -3.35）：暖红色圣诞陶瓷热可可杯 + 柔和袅袅热气
    const mugGroup = new THREE.Group();
    mugGroup.position.set(5.95, -0.02, -3.35);
    const coaster = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.03, 16), darkOakMat);
    coaster.position.y = 0.015;
    const mugMat = new THREE.MeshStandardMaterial({
      color: PALETTE.berryRed,
      roughness: 0.45,
      metalness: 0.05,
    });
    const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.56, 16), mugMat);
    mugBody.position.y = 0.31;
    mugBody.castShadow = !this.isMobile;
    const cocoaTop = new THREE.Mesh(
      new THREE.CircleGeometry(0.25, 18),
      new THREE.MeshStandardMaterial({ color: '#5c3c28', roughness: 0.6 }),
    );
    cocoaTop.rotation.x = -Math.PI / 2;
    cocoaTop.position.y = 0.58;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.036, 8, 16, Math.PI), mugMat);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.26, 0.32, 0);
    mugGroup.add(coaster, mugBody, cocoaTop, handle);

    const steamMap = getSoftCircleMap();
    for (let s = 0; s < 3; s++) {
      const steamMat = new THREE.SpriteMaterial({
        map: steamMap,
        color: '#fffbf2',
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      });
      const puff = new THREE.Sprite(steamMat);
      puff.userData.phase = s * 0.95;
      mugGroup.add(puff);
      this.cocoaSteam.push(puff);
    }
    tableGroup.add(mugGroup);

    this.group.add(tableGroup);
    return { candleFlame, candleLight, oakMat, darkOakMat };
  }

  /** 搭建完整 3D 温馨圣诞卧室四壁、地板、圣诞家具陈设与书桌正后方多格木窗、亚麻窗帘及暖光串灯 */
  private buildCozyRoomAndWindow(
    oakMat: THREE.MeshStandardMaterial,
    darkOakMat: THREE.MeshStandardMaterial,
  ): void {
    const plasterTex = this.createCreamPlasterTexture();
    plasterTex.repeat.set(3, 2);
    const plasterMat = new THREE.MeshStandardMaterial({
      map: plasterTex,
      roughness: 0.94,
    });
    const plasterSingleSide = new THREE.MeshStandardMaterial({
      map: plasterTex,
      roughness: 0.94,
      side: THREE.FrontSide,
    });

    const wainscotTex = this.createOakWoodTexture('#ddc5a3', '#b89770');
    wainscotTex.repeat.set(4, 1);
    const wainscotMat = new THREE.MeshStandardMaterial({
      map: wainscotTex,
      roughness: 0.86,
    });
    const frameWoodTex = this.createOakWoodTexture('#b68757', '#8b613a');
    const frameWoodMat = new THREE.MeshStandardMaterial({
      map: frameWoodTex,
      roughness: 0.78,
    });

    const roomW = 28;
    const floorY = -4.6;
    const ceilY = 8.4;
    const wallH = ceilY - floorY;
    const wallCenterY = (floorY + ceilY) / 2;

    // A. 房间暖橡木宽板地板 & 奶油天花板
    const floorTex = this.createOakWoodTexture('#bfa07c', '#927250');
    floorTex.repeat.set(6, 5);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(roomW + 4, 24),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.86 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, floorY, 4);
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(roomW + 4, 24),
      new THREE.MeshStandardMaterial({ color: '#f5ede0', roughness: 0.95 }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, ceilY, 4);
    this.group.add(ceiling);

    // B. 左墙 (x=-12)、右墙 (x=+12)、前墙 (z=+15.5) — 全部朝室内单面渲染，360° 环视永不挡镜头！
    const sideDepth = 22;
    const sideCenterZ = 5.0;
    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(sideDepth, wallH), plasterSingleSide);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-roomW / 2, wallCenterY, sideCenterZ);
    this.group.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(sideDepth, wallH), plasterSingleSide);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(roomW / 2, wallCenterY, sideCenterZ);
    this.group.add(rightWall);

    const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(roomW, wallH), plasterSingleSide);
    frontWall.rotation.y = Math.PI;
    frontWall.position.set(0, wallCenterY, 15.8);
    this.group.add(frontWall);

    // 左右及前墙下半部木质护墙板腰线（让 360° 环视细节满满）
    const wainscotH = 4.95;
    const wainscotY = floorY + wainscotH / 2;
    const wainSingle = new THREE.MeshStandardMaterial({
      map: wainscotTex,
      roughness: 0.86,
      side: THREE.FrontSide,
    });
    const leftWain = new THREE.Mesh(new THREE.PlaneGeometry(sideDepth, wainscotH), wainSingle);
    leftWain.rotation.y = Math.PI / 2;
    leftWain.position.set(-roomW / 2 + 0.03, wainscotY, sideCenterZ);
    const rightWain = new THREE.Mesh(new THREE.PlaneGeometry(sideDepth, wainscotH), wainSingle);
    rightWain.rotation.y = -Math.PI / 2;
    rightWain.position.set(roomW / 2 - 0.03, wainscotY, sideCenterZ);
    const frontWain = new THREE.Mesh(new THREE.PlaneGeometry(roomW, wainscotH), wainSingle);
    frontWain.rotation.y = Math.PI;
    frontWain.position.set(0, wainscotY, 15.76);
    this.group.add(leftWain, rightWain, frontWain);

    // C. 书桌正后方窗墙（z = -5.5）：围出宽 10.6 × 高 4.7 的大观景窗洞，让完整木窗顶框、串灯、飘雪与烟花全员入画！
    this.backWallGroup.name = 'BackWindowWall';
    const wallZ = -5.5;
    const wallThick = 0.36;
    const winHalfW = 5.3;
    const winBottomY = 0.35;
    const winTopY = 5.02;
    const winW = winHalfW * 2;
    const winH = winTopY - winBottomY;

    const sideWallW = roomW / 2 - winHalfW; // 6.7
    // 左墙段与右墙段
    const backLeft = new THREE.Mesh(new THREE.BoxGeometry(sideWallW, wallH, wallThick), plasterMat);
    backLeft.position.set(-(winHalfW + sideWallW / 2), wallCenterY, wallZ);
    backLeft.receiveShadow = true;

    const backRight = new THREE.Mesh(new THREE.BoxGeometry(sideWallW, wallH, wallThick), plasterMat);
    backRight.position.set(winHalfW + sideWallW / 2, wallCenterY, wallZ);
    backRight.receiveShadow = true;

    // 窗下墙裙与窗上楣墙
    const lowerH = winBottomY - floorY;
    const backLower = new THREE.Mesh(new THREE.BoxGeometry(winW, lowerH, wallThick), wainscotMat);
    backLower.position.set(0, floorY + lowerH / 2, wallZ);
    backLower.receiveShadow = true;

    const upperH = ceilY - winTopY;
    const backUpper = new THREE.Mesh(new THREE.BoxGeometry(winW, upperH, wallThick), plasterMat);
    backUpper.position.set(0, winTopY + upperH / 2, wallZ);

    // 左右墙段腰线护墙板
    const sideLowerL = new THREE.Mesh(new THREE.BoxGeometry(sideWallW, lowerH, 0.06), wainscotMat);
    sideLowerL.position.set(-(winHalfW + sideWallW / 2), floorY + lowerH / 2, wallZ + wallThick / 2 + 0.03);
    const sideLowerR = new THREE.Mesh(new THREE.BoxGeometry(sideWallW, lowerH, 0.06), wainscotMat);
    sideLowerR.position.set(winHalfW + sideWallW / 2, floorY + lowerH / 2, wallZ + wallThick / 2 + 0.03);

    this.backWallGroup.add(backLeft, backRight, backLower, backUpper, sideLowerL, sideLowerR);

    // D. 复古蜜色实木多格窗框 + 深窗台 + 窗外小雪堆
    const frameThick = 0.24;
    const frameDepth = 0.46;
    const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.9, 0.22, 0.95), frameWoodMat);
    sill.position.set(0, winBottomY - 0.06, wallZ + 0.16);
    sill.receiveShadow = !this.isMobile;
    sill.castShadow = !this.isMobile;

    const topFrame = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.6, frameThick, frameDepth), frameWoodMat);
    topFrame.position.set(0, winTopY + frameThick / 2 - 0.02, wallZ);

    const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(frameThick, winH + 0.2, frameDepth), frameWoodMat);
    leftJamb.position.set(-winHalfW - frameThick / 2 + 0.04, winBottomY + winH / 2, wallZ);

    const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(frameThick, winH + 0.2, frameDepth), frameWoodMat);
    rightJamb.position.set(winHalfW + frameThick / 2 - 0.04, winBottomY + winH / 2, wallZ);

    // 纤细雅致的 3×2 木窗棂（中格开阔宽敞，绝不遮挡圣诞树与烟花！）
    const muntinMat = frameWoodMat;
    const vMuntinL = new THREE.Mesh(new THREE.BoxGeometry(0.11, winH, 0.14), muntinMat);
    vMuntinL.position.set(-1.82, winBottomY + winH / 2, wallZ);
    const vMuntinR = new THREE.Mesh(new THREE.BoxGeometry(0.11, winH, 0.14), muntinMat);
    vMuntinR.position.set(1.82, winBottomY + winH / 2, wallZ);
    const hMuntin = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.1, 0.14), muntinMat);
    hMuntin.position.set(0, 2.74, wallZ);

    // 窗外台面上薄薄的一层蓬松白雪
    const outerSnowMat = new THREE.MeshStandardMaterial({ color: '#f3f7fc', roughness: 0.9 });
    const outerSnowLedge = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.1, 0.16, 0.3), outerSnowMat);
    outerSnowLedge.position.set(0, winBottomY + 0.08, wallZ - 0.26);

    // 微微带霜角反光的通透窗玻璃
    const glassTex = this.createFrostedGlassTexture();
    const glassMat = new THREE.MeshBasicMaterial({
      map: glassTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: false,
    });
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), glassMat);
    glassPane.position.set(0, winBottomY + winH / 2, wallZ - 0.04);
    glassPane.renderOrder = 12;

    this.backWallGroup.add(
      sill,
      topFrame,
      leftJamb,
      rightJamb,
      vMuntinL,
      vMuntinR,
      hMuntin,
      outerSnowLedge,
      glassPane,
    );

    // E. 柔和褶皱奶油亚麻窗帘 + 复古黄铜窗帘杆（轻柔围合左右窗边）
    const rodMat = new THREE.MeshStandardMaterial({ color: '#c4984e', roughness: 0.4, metalness: 0.5 });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, winW + 2.8, 12), rodMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, winTopY + 0.34, wallZ + 0.36);
    const finialL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), rodMat);
    finialL.position.set(-(winHalfW + 1.45), winTopY + 0.34, wallZ + 0.36);
    const finialR = finialL.clone();
    finialR.position.x = winHalfW + 1.45;
    this.backWallGroup.add(rod, finialL, finialR);

    const curtainMat = new THREE.MeshStandardMaterial({
      color: '#f4ebdc',
      roughness: 0.93,
      side: THREE.DoubleSide,
    });
    const tiebackMat = new THREE.MeshStandardMaterial({ color: PALETTE.berryRed, roughness: 0.85 });

    const buildCurtain = (side: -1 | 1) => {
      const cGroup = new THREE.Group();
      const curtainH = 6.9;
      const foldGeo = new THREE.CylinderGeometry(0.24, 0.28, curtainH, 8, 1, false);
      // 4 道竖向波浪褶皱柱体组成自然垂坠麻布窗帘
      for (let f = 0; f < 4; f++) {
        const fold = new THREE.Mesh(foldGeo, curtainMat);
        const xPos = side * (winHalfW - 0.15 + f * 0.34);
        const zOff = (f % 2 === 0 ? 0.06 : -0.04) + 0.34;
        fold.position.set(xPos, winTopY + 0.26 - curtainH / 2, wallZ + zOff);
        fold.scale.set(0.85, 1, 0.55);
        fold.castShadow = !this.isMobile;
        fold.receiveShadow = !this.isMobile;
        cGroup.add(fold);
      }
      // 浆果红丝带窗帘柔和束带（贴合褶皱曲线，细腻精致）
      const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.1, 14), tiebackMat);
      tie.position.set(side * (winHalfW + 0.38), 1.75, wallZ + 0.35);
      tie.scale.set(1.38, 1, 0.42);
      cGroup.add(tie);
      return cGroup;
    };
    this.backWallGroup.add(buildCurtain(-1), buildCurtain(1));

    // F. 窗沿顶部垂挂的 3 弧段暖金圣诞小串灯（合批为 3 组 InstancedMesh，零 PBR 损耗！）
    const wireMat = new THREE.LineBasicMaterial({ color: '#7a5f42' });
    const bulbGeo = new THREE.SphereGeometry(0.062, 6, 6);
    const winBulbGroups: TwinkleBulbGroup[] = [0, 1, 2].map((idx) => ({
      mat: new THREE.MeshBasicMaterial({ color: '#ffdf88' }),
      phase: idx * 1.9 + 0.4,
    }));
    const winBulbCoords: [number, number, number][][] = [[], [], []];
    const segments = [
      [-winHalfW + 0.12, -1.82],
      [-1.82, 1.82],
      [1.82, winHalfW - 0.12],
    ];
    for (let s = 0; s < segments.length; s++) {
      const [x0, x1] = segments[s];
      const pts: THREE.Vector3[] = [];
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = THREE.MathUtils.lerp(x0, x1, u);
        const droop = Math.sin(u * Math.PI) * 0.42;
        const y = winTopY - 0.08 - droop;
        const z = wallZ + 0.24;
        pts.push(new THREE.Vector3(x, y, z));

        if (i > 0 && i < steps && i % 2 === 0) {
          winBulbCoords[(s + i / 2) % 3].push([x, y - 0.05, z]);
        }
      }
      const wireGeo = new THREE.BufferGeometry().setFromPoints(pts);
      this.backWallGroup.add(new THREE.Line(wireGeo, wireMat));
    }
    const dummy = new THREE.Object3D();
    for (let g = 0; g < 3; g++) {
      const list = winBulbCoords[g];
      if (list.length === 0) continue;
      const inst = new THREE.InstancedMesh(bulbGeo, winBulbGroups[g].mat, list.length);
      for (let i = 0; i < list.length; i++) {
        dummy.position.set(list[i][0], list[i][1], list[i][2]);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.backWallGroup.add(inst);
      this.fairyBulbs.push(winBulbGroups[g]);
    }

    this.group.add(this.backWallGroup);

    // G. 装配温馨圣诞卧室家具与桌面圣诞小物（拐杖糖、圣诞袜、书桌椅、卧室大床、扶手椅、书架、窗顶松枝花环带与墙面花环）
    const bedroom = buildChristmasBedroomDecor(
      oakMat,
      darkOakMat,
      wallZ,
      winHalfW,
      winBottomY,
      winTopY,
      this.isMobile,
    );
    this.group.add(bedroom.group);
    this.backWallGroup.add(bedroom.windowWallExtras);
    this.ownedTextures.push(...bedroom.textures);
    this.fairyBulbs.push(...bedroom.twinkleBulbs);
  }

  /** 窗外《小王子》手绘深夜雪林远景画幕（深邃星空夜色 + 高大松林雪村，衬托飘雪与璀璨烟花！） */
  private buildOutdoorVista(): void {
    const vistaTex = loadWatercolorTexture('/assets/stage/window-vista.webp');
    this.ownedTextures.push(vistaTex);

    // 精准高度 vistaH = 10.2 居中于 y = 1.95 → 覆盖 y ∈ [-3.15, +7.05]，深蓝星空与明月稳居窗格上半部，雪村松林在窗台上方！
    const vistaW = 24.6;
    const vistaH = 10.2;
    const vistaGeo = new THREE.PlaneGeometry(vistaW, vistaH, 24, 1);
    const pos = vistaGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const normX = x / (vistaW * 0.5);
      pos.setZ(i, normX * normX * 1.9);
    }
    pos.needsUpdate = true;

    this.vistaMat = new THREE.MeshBasicMaterial({
      map: vistaTex,
      color: new THREE.Color('#c8d4e8'),
      fog: false,
    });
    const vistaMesh = new THREE.Mesh(vistaGeo, this.vistaMat);
    vistaMesh.position.set(0, 1.95, -12.6);
    vistaMesh.renderOrder = 1;
    this.outdoorGroup.add(vistaMesh);
  }

  /** 窗外立体高大覆雪松林（14 棵错落高大的手绘水彩松树在窗玻璃外随冬风轻摇，营造真 3D 视差景深！） */
  private buildOutdoorPineForest(): void {
    const pineTex = loadWatercolorTexture('/assets/props/pine-tree.front.webp');
    this.ownedTextures.push(pineTex);

    // 左右两侧高大茂密（高度 4.6~7.5），中央偏低错落以留出开阔深蓝夜空供明月、飘雪与烟花绽放！
    const specs: { x: number; y: number; z: number; h: number; tint: string; phase: number }[] = [
      // 左侧近中景高大雪松群
      { x: -6.8, y: -1.1, z: -6.7, h: 7.4, tint: '#637d99', phase: 0.2 },
      { x: -5.2, y: -1.0, z: -7.1, h: 6.5, tint: '#5a7490', phase: 1.4 },
      { x: -3.7, y: -0.9, z: -7.8, h: 5.2, tint: '#526b87', phase: 2.3 },
      { x: -2.4, y: -0.8, z: -8.9, h: 4.3, tint: '#465e7a', phase: 3.1 },
      { x: -6.1, y: -0.8, z: -9.6, h: 6.6, tint: '#445b76', phase: 0.9 },
      // 右侧近中景高大雪松群
      { x: 6.8, y: -1.1, z: -6.7, h: 7.5, tint: '#637d99', phase: 4.2 },
      { x: 5.15, y: -1.0, z: -7.2, h: 6.4, tint: '#5a7490', phase: 5.0 },
      { x: 3.65, y: -0.9, z: -7.9, h: 5.1, tint: '#526b87', phase: 1.8 },
      { x: 2.35, y: -0.8, z: -9.0, h: 4.2, tint: '#465e7a', phase: 2.7 },
      { x: 6.0, y: -0.8, z: -9.7, h: 6.5, tint: '#445b76', phase: 3.8 },
      // 远景连绵雪松树冠（铺满窗台上方地平线）
      { x: -4.4, y: -0.6, z: -10.8, h: 5.0, tint: '#3d526b', phase: 0.5 },
      { x: -1.15, y: -0.7, z: -10.6, h: 3.6, tint: '#3f556e', phase: 2.0 },
      { x: 0.95, y: -0.7, z: -10.7, h: 3.7, tint: '#3f556e', phase: 4.7 },
      { x: 4.35, y: -0.6, z: -10.8, h: 5.1, tint: '#3d526b', phase: 5.5 },
    ];

    const aspect = 448 / 617; // pine-tree.front.webp 原比例
    for (const sp of specs) {
      const geo = new THREE.PlaneGeometry(sp.h * aspect, sp.h);
      geo.translate(0, sp.h / 2, 0);
      const mat = new THREE.MeshBasicMaterial({
        map: pineTex,
        color: new THREE.Color(sp.tint),
        transparent: true,
        alphaTest: 0.28,
        fog: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(sp.x, sp.y, sp.z);
      mesh.renderOrder = 2;
      this.outdoorGroup.add(mesh);
      this.outdoorPines.push({ mesh, baseRotZ: 0, phase: sp.phase });
    }
  }

  /** 构建严格位于窗外的 3D 飘雪粒子层 */
  private buildOutdoorSnowLayer(
    count: number,
    size: number,
    zMin: number,
    zMax: number,
    opacity: number,
  ): { points: THREE.Points; positions: Float32Array; speeds: Float32Array } {
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 16.5;
      positions[i * 3 + 1] = Math.random() * 7.2 - 0.4;
      positions[i * 3 + 2] = zMin + Math.random() * (zMax - zMin);
      speeds[i * 2] = 0.55 + Math.random() * 0.65;
      speeds[i * 2 + 1] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#ffffff',
      size,
      map: getSoftCircleMap(),
      transparent: true,
      opacity,
      depthWrite: false,
      fog: false,
    });
    const points = new THREE.Points(geo, mat);
    points.renderOrder = 4;
    return { points, positions, speeds };
  }

  private updateOutdoorSnow(
    points: THREE.Points,
    positions: Float32Array,
    speeds: Float32Array,
    dt: number,
    elapsed: number,
    windX: number,
  ): void {
    const attr = points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const count = attr.count;
    const speedFactor = this.snowSpeedMultiplier;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      const fallSpeed = speeds[i * 2] * speedFactor;
      const phase = speeds[i * 2 + 1];
      positions[idx] += (windX + Math.sin(elapsed * 0.8 + phase) * 0.28) * dt;
      positions[idx + 1] -= fallSpeed * dt;

      if (positions[idx + 1] < -0.5) {
        positions[idx + 1] = 6.8;
        positions[idx] = (Math.random() - 0.5) * 16.5;
      }
      if (positions[idx] > 8.5) positions[idx] = -8.5;
      if (positions[idx] < -8.5) positions[idx] = 8.5;
    }
    attr.needsUpdate = true;
  }

  setTheme(theme: StageTheme): void {
    this.snowSpeedMultiplier = theme.snowDensity;

    const p = theme.primaryLight ?? DEFAULT_STAGE_THEME.primaryLight!;
    this.targetPrimaryColor.set(p.color);
    this.targetPrimaryPos.set(p.position[0], p.position[1], p.position[2]);
    this.targetPrimaryIntensity = p.intensity;
    this.targetPrimaryDistance = p.distance;

    const s = theme.secondaryLight ?? DEFAULT_STAGE_THEME.secondaryLight!;
    this.targetSecondaryColor.set(s.color);
    this.targetSecondaryPos.set(s.position[0], s.position[1], s.position[2]);
    this.targetSecondaryIntensity = s.intensity;
    this.targetSecondaryDistance = s.distance;

    this.targetFairyBrightness = theme.fairyBrightness ?? 0.56;
  }

  /** 控制窗外烟花（翻到第 8 章立起来的圣诞树自动绽放） */
  setFireworksActive(active: boolean): void {
    this.fireworks.setActive(active);
  }

  /** 控制终章孤独雪夜氛围 */
  setSolitudeMode(active: boolean): void {
    this.solitudeMode = active;
  }

  /** 点击尾声小蜡烛后，整间卧室与书页柔缓点亮回原本温暖明亮的圣诞夜光感；未点击则保持静谧暗调 */
  setEpilogueWarmth(lit: boolean): void {
    this.epilogueWarmTarget = lit ? 1 : 0;
  }

  getEpilogueWarmBlend(): number {
    return this.epilogueWarmBlend;
  }

  getSolitudeBlend(): number {
    return this.solitudeBlend;
  }

  /** 点亮圣诞树时追加窗外三连发盛大烟花 */
  triggerFireworksVolley(): void {
    this.fireworks.triggerGrandVolley();
  }

  triggerStardustCelebration(amount = 1): void {
    this.stardustBoost = Math.min(2.2, this.stardustBoost + amount);
  }

  update(dt: number, elapsed: number, camera?: THREE.Camera): void {
    const lerpRate = Math.min(1, dt * 2.8);
    this.solitudeBlend += ((this.solitudeMode ? 1 : 0) - this.solitudeBlend) * Math.min(1, dt * 1.9);
    this.epilogueWarmBlend += (this.epilogueWarmTarget - this.epilogueWarmBlend) * Math.min(1, dt * 1.85);
    const wb = this.epilogueWarmBlend;

    // 卧室环境光与主光：默认保持静谧月光暗调；点亮尾声蜡烛后平滑绽放回原本温暖明亮的圣诞卧室！
    this.ambientLight.color.copy(this.nightAmbientSky).lerp(this.warmAmbientSky, wb);
    this.ambientLight.groundColor.copy(this.nightAmbientGround).lerp(this.warmAmbientGround, wb);
    this.ambientLight.intensity = THREE.MathUtils.lerp(
      this.isMobile ? 1.06 : 0.94,
      this.isMobile ? 1.52 : 1.38,
      wb,
    );

    this.keyLight.color.copy(this.nightKeyColor).lerp(this.warmKeyColor, wb);
    this.keyLight.intensity = THREE.MathUtils.lerp(0.96, this.isMobile ? 1.78 : 1.68, wb);

    this.windowFillLight.color.copy(this.nightWindowFillColor).lerp(this.warmWindowFillColor, wb);
    this.windowFillLight.intensity = THREE.MathUtils.lerp(
      this.isMobile ? 0.76 : 0.84,
      this.isMobile ? 0.56 : 0.62,
      wb,
    );

    // 跨页自身主/辅光源平滑迁徙到本页实体灯源（点亮尾声蜡烛后全屋已经足够明亮，自动柔缓收敛局部过曝，保留各页特色微光）
    const flickerA = 1 + Math.sin(elapsed * 2.5) * 0.045 + Math.sin(elapsed * 6.3) * 0.018;
    const flickerB = 1 + Math.sin(elapsed * 2.1 + 1.4) * 0.04;
    this.tmpPrimaryColor.copy(this.targetPrimaryColor).lerp(this.warmBookLightColor, wb * 0.35);
    this.tmpPrimaryPos.copy(this.targetPrimaryPos).lerp(this.warmBookLightPos, wb * 0.45);
    const goalPInt = THREE.MathUtils.lerp(this.targetPrimaryIntensity, Math.max(0.75, this.targetPrimaryIntensity * 0.24), wb);
    const goalPDist = THREE.MathUtils.lerp(this.targetPrimaryDistance, 12.0, wb);

    this.bookGlowLight.color.lerp(this.tmpPrimaryColor, lerpRate);
    this.bookGlowLight.position.lerp(this.tmpPrimaryPos, lerpRate);
    this.bookGlowLight.distance += (goalPDist - this.bookGlowLight.distance) * lerpRate;
    const targetPInt = goalPInt * flickerA + this.stardustBoost * 1.1;
    this.bookGlowLight.intensity += (targetPInt - this.bookGlowLight.intensity) * lerpRate;

    this.pageAccentLight.color.lerp(this.targetSecondaryColor, lerpRate);
    this.pageAccentLight.position.lerp(this.targetSecondaryPos, lerpRate);
    this.pageAccentLight.distance += (this.targetSecondaryDistance - this.pageAccentLight.distance) * lerpRate;
    const targetSInt =
      THREE.MathUtils.lerp(this.targetSecondaryIntensity, this.targetSecondaryIntensity * 0.16, wb) * flickerB +
      this.stardustBoost * 0.45;
    this.pageAccentLight.intensity += (targetSInt - this.pageAccentLight.intensity) * lerpRate;

    this.stardustBoost = Math.max(0, this.stardustBoost - dt * 0.32);

    // 360° 绕到书本背后欣赏背面折纸时，窗墙与窗外景智能避让，绝不遮挡相机！
    if (camera) {
      const showBackWall = camera.position.z > -4.6;
      this.backWallGroup.visible = showBackWall;
      this.outdoorGroup.visible = showBackWall;
    }

    // 窗外高大雪松随冬夜微风极轻柔摇曳
    for (const pine of this.outdoorPines) {
      pine.mesh.rotation.z = pine.baseRotZ + Math.sin(elapsed * 0.72 + pine.phase) * 0.014;
    }

    // 窗外双层 3D 飘雪（微风斜飘，层次通透）
    this.updateOutdoorSnow(this.nearSnowPoints, this.nearSnowPositions, this.nearSnowSpeeds, dt, elapsed, 0.36);
    this.updateOutdoorSnow(this.farSnowPoints, this.farSnowPositions, this.farSnowSpeeds, dt, elapsed, 0.22);

    // 窗外圣诞烟花与窗台柔和烟花反光；窗外保持深邃圣诞夜空（最后一页略微更深邃静谧衬托烟花！）
    this.fireworks.update(dt, elapsed);
    const fwGlow = this.fireworks.getGlowIntensity();
    if (this.fireworkBounceLight) {
      this.fireworkBounceLight.intensity = fwGlow * 1.55;
    } else if (fwGlow > 0.01) {
      this.bookGlowLight.intensity += fwGlow * 0.45;
    }

    // 窗外保持一致的深邃雪夜远景；点亮尾声蜡烛后窗景同步柔缓提亮回温馨圣诞夜
    if (this.vistaMat) {
      const r = THREE.MathUtils.lerp(0.64, 0.84, wb) + fwGlow * 0.08;
      const g = THREE.MathUtils.lerp(0.72, 0.88, wb) + fwGlow * 0.06;
      const b = THREE.MathUtils.lerp(0.86, 0.95, wb) + fwGlow * 0.05;
      this.vistaMat.color.setRGB(Math.min(1, r), Math.min(1, g), Math.min(1, b));
    }

    // 窗沿与全屋暖金小串灯维持温柔深夜微光；点亮尾声蜡烛时整屋串灯同步璀璨点亮！
    this.currentFairyBrightness += (this.targetFairyBrightness - this.currentFairyBrightness) * Math.min(1, dt * 2.2);
    const effectiveFairy = THREE.MathUtils.lerp(this.currentFairyBrightness, 1.0, wb);
    for (const b of this.fairyBulbs) {
      const pulse = (0.84 + Math.sin(elapsed * 2.6 + b.phase) * 0.16 + fwGlow * 0.16) * effectiveFairy;
      b.mat.color.setRGB(
        Math.min(1, 1.0 * pulse),
        Math.min(1, 0.88 * pulse),
        Math.min(1, 0.54 * pulse),
      );
    }

    // 桌面远角小烛火摇曳 + 热可可袅袅轻烟
    const flicker = 0.92 + Math.sin(elapsed * 7.8) * 0.05 + Math.sin(elapsed * 13.4) * 0.03;
    this.candleFlame.scale.set(0.4 * flicker, 0.54 * (1.03 - (flicker - 0.92)), 1);
    if (this.candleLight) {
      this.candleLight.intensity = 0.85 * flicker;
    }

    for (const puff of this.cocoaSteam) {
      const cycle = ((elapsed * 0.36 + (puff.userData.phase as number)) % 2.4) / 2.4;
      puff.position.set(Math.sin(cycle * Math.PI * 2) * 0.06, 0.68 + cycle * 0.72, 0);
      puff.scale.setScalar(0.16 + cycle * 0.24);
      puff.material.opacity = Math.sin(cycle * Math.PI) * 0.32;
    }

    // 室内微弱暖金色浮尘（使用 dt 增量积分相位）
    const dustAttr = this.stardustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const dustArr = dustAttr.array as Float32Array;
    this.dustAnglePhase += dt * (0.06 + this.stardustBoost * 0.2);
    this.dustRisePhase += dt * 0.14 * (1 + this.stardustBoost * 1.5);
    for (let i = 0; i < dustAttr.count; i++) {
      const baseAngle = this.stardustBase[i * 3];
      const baseRadius = this.stardustBase[i * 3 + 1];
      const baseY = this.stardustBase[i * 3 + 2];
      const a = baseAngle + this.dustAnglePhase;
      const r = baseRadius * (1 - this.stardustBoost * 0.1);
      dustArr[i * 3] = Math.cos(a) * r;
      dustArr[i * 3 + 1] = ((baseY + this.dustRisePhase) % 5.2) + 0.35;
      dustArr[i * 3 + 2] = Math.sin(a) * r * 0.75;
    }
    dustAttr.needsUpdate = true;
    const dustSolFade = THREE.MathUtils.lerp(1, 0.45, this.solitudeBlend * (1 - wb));
    (this.stardustPoints.material as THREE.PointsMaterial).opacity =
      (0.42 + Math.sin(elapsed * 1.8) * 0.1) * dustSolFade +
      this.stardustBoost * 0.22;
  }

  dispose(): void {
    this.fireworks.dispose();
    this.ownedTextures.forEach((t) => t.dispose());
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      } else if (obj instanceof THREE.Sprite) {
        obj.material.dispose();
      }
    });
  }
}
