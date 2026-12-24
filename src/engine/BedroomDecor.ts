import * as THREE from 'three';
import { loadWatercolorTexture } from './ArtLoader';
import { PALETTE } from './PaperMaterials';

export interface TwinkleBulbGroup {
  mat: THREE.MeshBasicMaterial;
  phase: number;
}

export interface BedroomDecorResult {
  group: THREE.Group;
  windowWallExtras: THREE.Group;
  textures: THREE.Texture[];
  twinkleBulbs: TwinkleBulbGroup[];
}

/** 辅助工具：将一批位置/旋转/缩放/颜色直接合批为一个高性能 InstancedMesh（将几十次 Draw Call 压为 1 次！） */
interface InstanceEntry {
  pos: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  color?: string;
}

function buildInstancedBatch(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  entries: InstanceEntry[],
): THREE.InstancedMesh {
  const inst = new THREE.InstancedMesh(geo, mat, entries.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let hasColor = false;

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    dummy.position.set(e.pos[0], e.pos[1], e.pos[2]);
    if (e.rot) dummy.rotation.set(e.rot[0], e.rot[1], e.rot[2]);
    else dummy.rotation.set(0, 0, 0);
    if (e.scale) dummy.scale.set(e.scale[0], e.scale[1], e.scale[2]);
    else dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    if (e.color) {
      hasColor = true;
      color.set(e.color);
      inst.setColorAt(i, color);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  if (hasColor && inst.instanceColor) {
    inst.instanceColor.needsUpdate = true;
  }
  return inst;
}

/** 红白经典斜条纹圣诞拐杖糖贴图（明快鲜亮的薄荷红白螺旋条纹） */
function createCandyCaneTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#d42c2c';
  for (let i = -size; i < size * 2; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 24, 0);
    ctx.lineTo(i + 24 + size, size);
    ctx.lineTo(i + size, size);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.4);
  return tex;
}

/** 圣诞针织毛线纹理（圣诞袜、被褥与靠枕） */
function createKnittedChristmasTexture(baseHex: string, stripeHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 44, size, 18);
  ctx.fillRect(0, 152, size, 22);

  ctx.fillStyle = '#fdf6e7';
  for (let x = 16; x < size; x += 32) {
    ctx.beginPath();
    ctx.arc(x, 102, 5, 0, Math.PI * 2);
    ctx.arc(x, 212, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255, 245, 230, 0.16)';
  ctx.lineWidth = 1.5;
  for (let y = 8; y < size; y += 10) {
    for (let x = 6; x < size; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x - 3, y - 3);
      ctx.lineTo(x, y + 2);
      ctx.lineTo(x + 3, y - 3);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 圣诞苏格兰格纹毛毯纹理（书桌椅坐垫、扶手椅披毯、卧室抱枕） */
function createTartanPlaidTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#a83c3b';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = 'rgba(46, 84, 65, 0.72)';
  for (let i = 0; i < size; i += 64) {
    ctx.fillRect(i, 0, 26, size);
    ctx.fillRect(0, i, size, 26);
  }

  ctx.strokeStyle = 'rgba(246, 224, 172, 0.78)';
  ctx.lineWidth = 3;
  for (let i = 13; i < size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(252, 246, 234, 0.45)';
  ctx.lineWidth = 2;
  for (let i = 45; i < size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 构造一根精致弯曲 3D 红白圣诞拐杖糖 */
function createCandyCaneMesh(
  candyMat: THREE.Material,
  height = 0.92,
  radius = 0.048,
  castShadow = true,
): THREE.Mesh {
  const hookR = height * 0.16;
  const straightH = height * 0.76;
  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, straightH * 0.5, 0),
    new THREE.Vector3(0, straightH, 0),
    new THREE.Vector3(hookR * 0.25, straightH + hookR * 0.85, 0),
    new THREE.Vector3(hookR, straightH + hookR, 0),
    new THREE.Vector3(hookR * 1.75, straightH + hookR * 0.78, 0),
    new THREE.Vector3(hookR * 1.95, straightH + hookR * 0.12, 0),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 18, radius, 8, false);
  const mesh = new THREE.Mesh(geo, candyMat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = castShadow;
  return mesh;
}

/** 构造一只毛绒针织 3D 圣诞袜（带蓬松奶油毛边与可选探出头的小拐杖糖！） */
function createStockingGroup(
  knitMat: THREE.Material,
  cuffMat: THREE.Material,
  loopMat: THREE.Material,
  candyMat?: THREE.Material,
  scale = 1,
  castShadow = true,
): THREE.Group {
  const g = new THREE.Group();

  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.54, 12), knitMat);
  leg.position.set(0, -0.32, 0);
  leg.scale.set(1, 1, 0.68);
  leg.castShadow = castShadow;
  g.add(leg);

  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), knitMat);
  heel.position.set(0, -0.58, 0);
  heel.scale.set(1, 0.95, 0.72);
  g.add(heel);

  const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.26, 6, 10), knitMat);
  foot.rotation.z = Math.PI / 2 - 0.18;
  foot.position.set(0.16, -0.62, 0);
  foot.scale.set(1, 1, 0.72);
  foot.castShadow = castShadow;
  g.add(foot);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.19, 0.18, 12), cuffMat);
  cuff.position.set(0, -0.05, 0);
  cuff.scale.set(1, 1, 0.74);
  cuff.castShadow = castShadow;
  g.add(cuff);

  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 12), loopMat);
  loop.position.set(-0.14, 0.06, 0);
  g.add(loop);

  if (candyMat) {
    const cane = createCandyCaneMesh(candyMat, 0.52, 0.032, castShadow);
    cane.position.set(0.03, -0.14, 0.02);
    cane.rotation.z = -0.26;
    cane.rotation.y = 0.25;
    g.add(cane);
  }

  g.scale.setScalar(scale);
  return g;
}

/** 构造一只精致且已合批优化的圣诞松枝花环（每只花环从 33 次 Draw Call 压缩至 7 次！） */
function createChristmasWreath(
  radius: number,
  shared: {
    pineMat: THREE.Material;
    tuftBatchMat: THREE.Material;
    ornBatchMat: THREE.Material;
    bowMat: THREE.Material;
  },
  castShadow = false,
): THREE.Group {
  const wreath = new THREE.Group();

  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.22, 10, 22), shared.pineMat);
  ring.castShadow = castShadow;
  wreath.add(ring);

  // 16 簇松枝合并为 1 个 InstancedMesh
  const tuftEntries: InstanceEntry[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    tuftEntries.push({
      pos: [Math.cos(a) * radius, Math.sin(a) * radius, 0.06],
      rot: [0, 0, a - Math.PI / 2 + 0.35],
      color: i % 2 === 0 ? '#47765c' : '#2f5844',
    });
  }
  const tuftGeo = new THREE.ConeGeometry(radius * 0.18, radius * 0.36, 5);
  wreath.add(buildInstancedBatch(tuftGeo, shared.tuftBatchMat, tuftEntries));

  // 12 颗红浆果与金珠合并为 1 个 InstancedMesh
  const berryEntries: InstanceEntry[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.15;
    berryEntries.push({
      pos: [Math.cos(a) * radius * 0.98, Math.sin(a) * radius * 0.98, radius * 0.2],
      color: i % 3 === 0 ? '#efc463' : '#c43a3a',
    });
  }
  const berryGeo = new THREE.SphereGeometry(radius * 0.075, 7, 6);
  wreath.add(buildInstancedBatch(berryGeo, shared.ornBatchMat, berryEntries));

  // 顶部经典大红丝带蝴蝶结
  const bowL = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.22, radius * 0.06, 7, 14), shared.bowMat);
  bowL.position.set(-radius * 0.2, radius * 0.98, radius * 0.22);
  bowL.rotation.z = 0.45;
  const bowR = bowL.clone();
  bowR.position.x = radius * 0.2;
  bowR.rotation.z = -0.45;
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.12, radius * 0.48, 0.04), shared.bowMat);
  tailL.position.set(-radius * 0.12, radius * 0.68, radius * 0.2);
  tailL.rotation.z = 0.22;
  const tailR = tailL.clone();
  tailR.position.x = radius * 0.12;
  tailR.rotation.z = -0.22;
  wreath.add(bowL, bowR, tailL, tailR);

  return wreath;
}

/** 构造一把精致复古蜜色橡木书桌椅（带苏格兰格纹软垫与搭在椅背的暖针织毛毯） */
function createReadingDeskChair(
  woodMat: THREE.Material,
  plaidMat: THREE.Material,
  blanketMat: THREE.Material,
  castShadow: boolean,
): THREE.Group {
  const chair = new THREE.Group();
  chair.name = 'BedroomDeskChair';

  const seatY = -2.05;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.16, 2.2), woodMat);
  seat.position.set(0, seatY, 0);
  seat.castShadow = castShadow;
  seat.receiveShadow = castShadow;
  chair.add(seat);

  const cushion = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.22, 1.96), plaidMat);
  cushion.position.set(0, seatY + 0.18, -0.02);
  cushion.castShadow = castShadow;
  chair.add(cushion);

  // 4 条椅腿合并为 1 个 InstancedMesh
  const legH = seatY - -4.6;
  const legGeo = new THREE.CylinderGeometry(0.095, 0.075, legH, 8);
  chair.add(
    buildInstancedBatch(
      legGeo,
      woodMat,
      [
        [-0.98, -0.92],
        [0.98, -0.92],
        [-0.98, 0.92],
        [0.98, 0.92],
      ].map(([lx, lz]) => ({ pos: [lx, -4.6 + legH / 2, lz] })),
    ),
  );

  const backH = 2.62;
  const postGeo = new THREE.CylinderGeometry(0.085, 0.095, backH, 8);
  const postL = new THREE.Mesh(postGeo, woodMat);
  postL.position.set(-0.98, seatY + backH / 2, 0.96);
  postL.rotation.x = 0.08;
  const postR = postL.clone();
  postR.position.x = 0.98;
  chair.add(postL, postR);

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.28, 0.16), woodMat);
  topRail.position.set(0, seatY + backH - 0.06, 1.06);
  topRail.castShadow = castShadow;
  chair.add(topRail);

  const midRail = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.14, 0.12), woodMat);
  midRail.position.set(0, seatY + backH * 0.48, 1.01);
  chair.add(midRail);

  // 4 根古典竖木条合并为 1 个 InstancedMesh
  const spindleGeo = new THREE.CylinderGeometry(0.045, 0.045, backH - 0.32, 6);
  chair.add(
    buildInstancedBatch(
      spindleGeo,
      woodMat,
      [-0.56, -0.19, 0.19, 0.56].map((sx) => ({
        pos: [sx, seatY + backH * 0.48, 1.01],
        rot: [0.08, 0, 0],
      })),
    ),
  );

  const throwOver = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.45, 0.26), blanketMat);
  throwOver.position.set(0.45, seatY + backH - 0.55, 1.08);
  throwOver.rotation.z = -0.06;
  throwOver.castShadow = castShadow;
  chair.add(throwOver);

  return chair;
}

/**
 * 构造一套完整且深度合批优化的 3D 圣诞温馨卧室装饰：
 * - 所有串灯灯泡、花环枝叶/浆果、彩球挂饰、48 本绘本均通过 InstancedMesh 合批渲染，Draw Call 骤降 75%+
 * - 手机端关闭远处外围家具阴影投射与远处 PointLight（保留自发光暖光灯罩与壁炉火光），大幅提升移动帧率
 */
export function buildChristmasBedroomDecor(
  oakMat: THREE.Material,
  darkOakMat: THREE.Material,
  wallZ: number,
  winHalfW: number,
  winBottomY: number,
  winTopY: number,
  isMobile = false,
): BedroomDecorResult {
  const group = new THREE.Group();
  group.name = 'ChristmasBedroomDecor';

  const windowWallExtras = new THREE.Group();
  windowWallExtras.name = 'WindowWallChristmasExtras';

  const textures: THREE.Texture[] = [];

  // 3 组共享自发光基础材质的串灯相位组（所有卧室与窗墙几十颗小串灯合并为仅 3 个 InstancedMesh！）
  const twinkleBulbs: TwinkleBulbGroup[] = [0, 1, 2].map((idx) => ({
    mat: new THREE.MeshBasicMaterial({ color: '#ffdf88' }),
    phase: idx * 2.1,
  }));
  const roomBulbBuckets: InstanceEntry[][] = [[], [], []];
  const pushRoomBulb = (x: number, y: number, z: number, idx: number) => {
    roomBulbBuckets[Math.abs(idx) % 3].push({ pos: [x, y, z] });
  };

  const candyTex = createCandyCaneTexture();
  const redKnitTex = createKnittedChristmasTexture('#b83e3d', '#f5ebd8');
  const greenKnitTex = createKnittedChristmasTexture('#355f4b', '#f2c166');
  const creamKnitTex = createKnittedChristmasTexture('#efe4d0', '#b84a49');
  const plaidTex = createTartanPlaidTexture();
  textures.push(candyTex, redKnitTex, greenKnitTex, creamKnitTex, plaidTex);

  const candyMat = new THREE.MeshStandardMaterial({
    map: candyTex,
    roughness: 0.32,
    metalness: 0.05,
  });
  const redKnitMat = new THREE.MeshStandardMaterial({ map: redKnitTex, roughness: 0.92 });
  const greenKnitMat = new THREE.MeshStandardMaterial({ map: greenKnitTex, roughness: 0.92 });
  const creamKnitMat = new THREE.MeshStandardMaterial({ map: creamKnitTex, roughness: 0.94 });
  const plaidMat = new THREE.MeshStandardMaterial({ map: plaidTex, roughness: 0.9 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: '#fbf5e8', roughness: 0.96 });
  const loopGoldMat = new THREE.MeshStandardMaterial({ color: PALETTE.candleGold, roughness: 0.6 });
  const goldOrnMat = new THREE.MeshStandardMaterial({
    color: '#efc25b',
    emissive: '#d6972b',
    emissiveIntensity: 0.22,
    roughness: 0.3,
    metalness: 0.45,
  });
  const berryOrnMat = new THREE.MeshStandardMaterial({
    color: '#c84040',
    roughness: 0.36,
    metalness: 0.18,
  });

  // 共享花环材质（避免 4 个花环重复编译 20 个相同材质！）
  const wreathShared = {
    pineMat: new THREE.MeshStandardMaterial({ color: '#2f5844', roughness: 0.9 }),
    tuftBatchMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.89 }),
    ornBatchMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.36, metalness: 0.22 }),
    bowMat: new THREE.MeshStandardMaterial({ color: PALETTE.berryRed, roughness: 0.78 }),
  };

  // 仅桌面端开启桌面小件投影；手机端把阴影预算全部留给立体书本体！
  const deskShadow = !isMobile;

  // =========================================================================
  // 1. 书桌上的温馨圣诞小摆件（拐杖糖罐、散落拐杖糖、圣诞袜、松枝浆果、迷你礼盒）
  // =========================================================================
  const deskY = -0.02;

  // 1A. 右后桌角（热可可旁 x=5.32, z=-3.88）：装满 3 根红白拐杖糖的奶油陶瓷糖罐
  const jarGroup = new THREE.Group();
  jarGroup.position.set(5.32, deskY, -3.88);
  const jar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.27, 0.52, 14),
    new THREE.MeshStandardMaterial({ color: '#f7efe0', roughness: 0.55 }),
  );
  jar.position.y = 0.26;
  jar.castShadow = deskShadow;
  const jarRibbon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.255, 0.258, 0.08, 14),
    wreathShared.bowMat,
  );
  jarRibbon.position.y = 0.3;
  jarGroup.add(jar, jarRibbon);

  const jarCanes: [number, number, number, number, number][] = [
    [-0.06, 0.08, 0.03, 0.16, 0.2],
    [0.05, 0.08, -0.02, -0.18, 2.3],
    [0.01, 0.12, 0.06, 0.08, -1.1],
  ];
  for (const [cx, cy, cz, rz, ry] of jarCanes) {
    const cane = createCandyCaneMesh(candyMat, 0.92, 0.044, deskShadow);
    cane.position.set(cx, cy, cz);
    cane.rotation.set(0.06, ry, rz);
    jarGroup.add(cane);
  }
  group.add(jarGroup);

  // 1B. 右前桌角：平放的毛绒针织圣诞袜 + 金色小铃球
  const deskStocking = createStockingGroup(redKnitMat, cuffMat, loopGoldMat, candyMat, 1.45, deskShadow);
  deskStocking.position.set(5.92, deskY + 0.17, 1.42);
  deskStocking.rotation.set(-Math.PI / 2 + 0.08, 0.38, -0.45);
  group.add(deskStocking);

  const deskBellR = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), goldOrnMat);
  deskBellR.position.set(5.58, deskY + 0.14, 2.15);
  deskBellR.castShadow = deskShadow;
  group.add(deskBellR);

  // 1C. 左前桌角：两根交叉平放的红白圣诞拐杖糖 + 圣诞彩球
  const caneFlat1 = createCandyCaneMesh(candyMat, 1.08, 0.052, deskShadow);
  caneFlat1.position.set(-6.18, deskY + 0.055, 1.98);
  caneFlat1.rotation.set(-Math.PI / 2, 0, -0.58);
  const caneFlat2 = createCandyCaneMesh(candyMat, 1.02, 0.052, deskShadow);
  caneFlat2.position.set(-5.68, deskY + 0.085, 1.88);
  caneFlat2.rotation.set(-Math.PI / 2, 0, 0.42);
  group.add(caneFlat1, caneFlat2);

  const deskOrn1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), berryOrnMat);
  deskOrn1.position.set(-5.95, deskY + 0.16, 0.92);
  deskOrn1.castShadow = deskShadow;
  const deskOrn2 = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), goldOrnMat);
  deskOrn2.position.set(-6.22, deskY + 0.125, 1.16);
  deskOrn2.castShadow = deskShadow;
  group.add(deskOrn1, deskOrn2);

  // 1D. 左后桌角：包装精致的圣诞小礼盒 + 复古圣诞水晶雪花球
  const miniGift = new THREE.Group();
  miniGift.position.set(-6.05, deskY, -2.28);
  miniGift.rotation.y = 0.28;
  const gBox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.62), greenKnitMat);
  gBox.position.y = 0.26;
  gBox.castShadow = deskShadow;
  const gRib1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.54, 0.11), goldOrnMat);
  gRib1.position.y = 0.26;
  const gRib2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.54, 0.64), goldOrnMat);
  gRib2.position.y = 0.26;
  const gBowL = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.028, 7, 12), goldOrnMat);
  gBowL.position.set(-0.08, 0.58, 0);
  gBowL.rotation.set(0.3, 0.4, 0.3);
  const gBowR = gBowL.clone();
  gBowR.position.x = 0.08;
  gBowR.rotation.set(0.3, -0.4, -0.3);
  miniGift.add(gBox, gRib1, gRib2, gBowL, gBowR);
  group.add(miniGift);

  // 1E. 迷你圣诞水晶雪花球
  const globeGroup = new THREE.Group();
  globeGroup.position.set(-5.02, deskY, -3.82);
  const globeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 0.18, 14), darkOakMat);
  globeBase.position.y = 0.09;
  globeBase.castShadow = deskShadow;
  const globeSnow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12),
    cuffMat,
  );
  globeSnow.position.y = 0.2;
  const globeTree = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.32, 8),
    wreathShared.pineMat,
  );
  globeTree.position.y = 0.38;
  const globeStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), goldOrnMat);
  globeStar.position.y = 0.56;
  const globeGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 14, 12),
    new THREE.MeshStandardMaterial({
      color: '#eef6ff',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      roughness: 0.12,
      metalness: 0.1,
    }),
  );
  globeGlass.position.y = 0.4;
  globeGroup.add(globeBase, globeSnow, globeTree, globeStar, globeGlass);
  group.add(globeGroup);

  // 1F. 热可可旁的圣诞姜饼星星曲奇瓷盘
  const plateGroup = new THREE.Group();
  plateGroup.position.set(6.32, deskY, -2.15);
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.32, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: '#fcf7ee', roughness: 0.45 }),
  );
  plate.position.y = 0.025;
  plate.receiveShadow = deskShadow;
  plate.castShadow = deskShadow;
  const cookieMat = new THREE.MeshStandardMaterial({ color: '#b97b45', roughness: 0.88 });
  const icingMat = new THREE.MeshStandardMaterial({ color: '#fff8ec', roughness: 0.7 });
  const cookieGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.04, 6);
  const icingGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.015, 6);
  const cookieSpecs: [number, number, number, number][] = [
    [-0.1, 0.07, -0.05, 0.2],
    [0.12, 0.07, 0.06, -0.4],
    [0.02, 0.12, -0.02, 0.75],
  ];
  plateGroup.add(
    plate,
    buildInstancedBatch(
      cookieGeo,
      cookieMat,
      cookieSpecs.map(([cx, cy, cz, rot]) => ({ pos: [cx, cy, cz], rot: [0, rot, 0] })),
    ),
    buildInstancedBatch(
      icingGeo,
      icingMat,
      cookieSpecs.map(([cx, cy, cz, rot]) => ({ pos: [cx, cy + 0.024, cz], rot: [0, rot, 0] })),
    ),
  );
  group.add(plateGroup);

  // =========================================================================
  // 2. 窗墙上的浓郁圣诞装饰（墙挂圣诞袜、窗顶松枝花环带、左右墙面圣诞花环）
  // =========================================================================
  const pegMat = darkOakMat;
  const wallStockings: { x: number; y: number; mat: THREE.Material; hasCandy: boolean }[] = [
    { x: -8.55, y: 1.62, mat: redKnitMat, hasCandy: true },
    { x: -7.75, y: 1.56, mat: greenKnitMat, hasCandy: true },
    { x: 8.15, y: 1.62, mat: redKnitMat, hasCandy: true },
  ];
  for (const st of wallStockings) {
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 8), pegMat);
    peg.rotation.x = Math.PI / 2;
    peg.position.set(st.x - 0.14, st.y + 0.08, wallZ + 0.24);
    windowWallExtras.add(peg);

    const s = createStockingGroup(st.mat, cuffMat, loopGoldMat, st.hasCandy ? candyMat : undefined, 1.32, false);
    s.position.set(st.x, st.y, wallZ + 0.36);
    s.rotation.y = st.x < 0 ? 0.12 : -0.12;
    windowWallExtras.add(s);
  }

  // 窗台上方迷你圣诞小松树
  const sillMiniConeMat = new THREE.MeshStandardMaterial({ color: '#2b5440', roughness: 0.9 });
  for (const sx of [-4.25, 4.25]) {
    const miniTree = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 8), sillMiniConeMat);
    miniTree.position.set(sx, winBottomY + 0.34, wallZ + 0.38);
    const starTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), goldOrnMat);
    starTip.position.set(sx, winBottomY + 0.68, wallZ + 0.38);
    windowWallExtras.add(miniTree, starTip);
  }

  // 2B. 窗沿顶部茂密松枝花环带 + 15 颗彩球合批为 1 个 InstancedMesh
  const garlandPineMat = sillMiniConeMat;
  const garlandPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    const x = THREE.MathUtils.lerp(-winHalfW - 0.25, winHalfW + 0.25, u);
    const wave = Math.sin(u * Math.PI * 3) * 0.14;
    garlandPts.push(new THREE.Vector3(x, winTopY + 0.06 - Math.abs(wave), wallZ + 0.28));
  }
  const garlandCurve = new THREE.CatmullRomCurve3(garlandPts);
  const garlandTube = new THREE.Mesh(
    new THREE.TubeGeometry(garlandCurve, 28, 0.15, 7, false),
    garlandPineMat,
  );
  windowWallExtras.add(garlandTube);

  const garlandOrnEntries: InstanceEntry[] = [];
  for (let i = 1; i < 16; i++) {
    const p = garlandCurve.getPoint(i / 16);
    garlandOrnEntries.push({
      pos: [p.x, p.y - 0.05, p.z + 0.12],
      color: i % 2 === 0 ? '#c84040' : '#efc25b',
    });
  }
  windowWallExtras.add(
    buildInstancedBatch(
      new THREE.SphereGeometry(0.085, 8, 6),
      wreathShared.ornBatchMat,
      garlandOrnEntries,
    ),
  );

  // 2C. 左右墙面大圣诞花环
  const wreathL = createChristmasWreath(0.86, wreathShared, false);
  wreathL.position.set(-8.15, 2.85, wallZ + 0.24);
  const wreathR = createChristmasWreath(0.86, wreathShared, false);
  wreathR.position.set(8.15, 2.85, wallZ + 0.24);
  windowWallExtras.add(wreathL, wreathR);

  // 2D. 窗格垂吊的 2 枚金纸星吊饰
  const threadMat = new THREE.LineBasicMaterial({ color: '#d8b268' });
  for (const [sx, hangY] of [
    [-3.55, 3.85],
    [3.55, 3.72],
  ]) {
    const tGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(sx, winTopY - 0.04, wallZ + 0.26),
      new THREE.Vector3(sx, hangY + 0.22, wallZ + 0.26),
    ]);
    windowWallExtras.add(new THREE.Line(tGeo, threadMat));
    const starOrn = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldOrnMat);
    starOrn.position.set(sx, hangY, wallZ + 0.26);
    starOrn.scale.set(1, 1.25, 0.36);
    windowWallExtras.add(starOrn);
  }

  // =========================================================================
  // 3. 书桌椅 + 角落扶手椅（外围家具不参与书本阴影投射，极大节省阴影贴图消耗）
  // =========================================================================
  const deskChair = createReadingDeskChair(oakMat, plaidMat, creamKnitMat, false);
  deskChair.position.set(-0.2, 0, 4.95);
  deskChair.rotation.y = 0.14;
  group.add(deskChair);

  const armchair = new THREE.Group();
  armchair.name = 'BedroomCornerArmchair';
  armchair.position.set(-10.2, -4.6, -2.1);
  armchair.rotation.y = 0.65;

  const armLegGeo = new THREE.CylinderGeometry(0.11, 0.08, 0.9, 8);
  armchair.add(
    buildInstancedBatch(
      armLegGeo,
      darkOakMat,
      [
        [-1.1, -1.0],
        [1.1, -1.0],
        [-1.1, 1.0],
        [1.1, 1.0],
      ].map(([ax, az]) => ({ pos: [ax, 0.45, az] })),
    ),
  );
  const armSeat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.72, 2.4), creamKnitMat);
  armSeat.position.set(0, 1.22, 0);
  const armBack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.75, 0.56), creamKnitMat);
  armBack.position.set(0, 2.65, -0.96);
  armBack.rotation.x = -0.1;
  const armLeft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.25, 2.35), creamKnitMat);
  armLeft.position.set(-1.12, 1.85, 0.02);
  const armRight = armLeft.clone();
  armRight.position.x = 1.12;
  const armPillow = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.05, 0.36), plaidMat);
  armPillow.position.set(0.18, 2.08, -0.45);
  armPillow.rotation.set(-0.22, -0.18, -0.12);
  const armThrow = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.35, 0.55), redKnitMat);
  armThrow.position.set(-1.15, 1.78, 0.35);
  armchair.add(armSeat, armBack, armLeft, armRight, armPillow, armThrow);
  group.add(armchair);

  // =========================================================================
  // 4. 豪华温馨圣诞卧室陈设（全部合批并去除视锥外无意义投影）
  // =========================================================================
  const floorY = -4.6;

  // 4A. 后右角落超宽大四柱实木圣诞双人大床（8.6×8.0）
  const bed = new THREE.Group();
  bed.name = 'CozyChristmasKingBed';
  const bedX = 9.25;
  const bedZ = 11.25;
  bed.position.set(bedX, floorY, bedZ);

  const bedLen = 8.6;
  const bedWid = 8.0;
  const postH = 7.45;

  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(bedLen, 1.05, bedWid), darkOakMat);
  bedBase.position.set(0, 0.78, 0);
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.35, bedWid + 0.25), oakMat);
  headboard.position.set(bedLen / 2 + 0.12, 2.25, 0);
  const footboard = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.25, bedWid + 0.2), oakMat);
  footboard.position.set(-bedLen / 2 - 0.12, 1.18, 0);
  bed.add(bedBase, headboard, footboard);

  // 4 根床柱 + 4 个柱头分别合批
  const postXs = [-bedLen / 2 + 0.18, bedLen / 2 - 0.18];
  const postZs = [-bedWid / 2 + 0.18, bedWid / 2 - 0.18];
  const postCoords: [number, number][] = [];
  for (const px of postXs) for (const pz of postZs) postCoords.push([px, pz]);

  bed.add(
    buildInstancedBatch(
      new THREE.CylinderGeometry(0.15, 0.17, postH, 10),
      darkOakMat,
      postCoords.map(([px, pz]) => ({ pos: [px, postH / 2, pz] })),
    ),
    buildInstancedBatch(
      new THREE.SphereGeometry(0.22, 10, 8),
      goldOrnMat,
      postCoords.map(([px, pz]) => ({ pos: [px, postH + 0.16, pz] })),
    ),
  );

  const railXGeo = new THREE.BoxGeometry(bedLen - 0.2, 0.18, 0.18);
  const railZGeo = new THREE.BoxGeometry(0.18, 0.18, bedWid - 0.2);
  for (const pz of postZs) {
    const r = new THREE.Mesh(railXGeo, oakMat);
    r.position.set(0, postH - 0.25, pz);
    bed.add(r);
  }
  for (const px of postXs) {
    const r = new THREE.Mesh(railZGeo, oakMat);
    r.position.set(px, postH - 0.25, 0);
    bed.add(r);
  }

  const canopyGarlandFront = new THREE.Mesh(
    new THREE.BoxGeometry(bedLen - 0.4, 0.26, 0.28),
    garlandPineMat,
  );
  canopyGarlandFront.position.set(0, postH - 0.34, postZs[0]);
  const canopyGarlandSide = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.26, bedWid - 0.4),
    garlandPineMat,
  );
  canopyGarlandSide.position.set(postXs[0], postH - 0.34, 0);
  bed.add(canopyGarlandFront, canopyGarlandSide);

  for (let i = 0; i < 8; i++) {
    const u = i / 7;
    const x = THREE.MathUtils.lerp(postXs[0] + 0.3, postXs[1] - 0.3, u);
    const droop = Math.sin(u * Math.PI * 2) * 0.18;
    pushRoomBulb(bedX + x, floorY + postH - 0.52 - Math.abs(droop), bedZ + postZs[0] - 0.08, i);
    const z = THREE.MathUtils.lerp(postZs[0] + 0.3, postZs[1] - 0.3, u);
    pushRoomBulb(bedX + postXs[0] - 0.08, floorY + postH - 0.52 - Math.abs(droop), bedZ + z, i + 1);
  }

  const mattressMat = new THREE.MeshStandardMaterial({ color: '#faf4e8', roughness: 0.94 });
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(bedLen - 0.45, 0.82, bedWid - 0.45), mattressMat);
  mattress.position.set(0, 1.68, 0);
  const duvet = new THREE.Mesh(
    new THREE.BoxGeometry(bedLen - 2.15, 0.58, bedWid - 0.15),
    new THREE.MeshStandardMaterial({ color: '#f8f1e4', roughness: 0.95 }),
  );
  duvet.position.set(-0.78, 2.22, 0);
  const quilt = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.62, bedWid + 0.02), redKnitMat);
  quilt.position.set(-2.38, 2.26, 0);
  const bedPlaidThrow = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 3.4), plaidMat);
  bedPlaidThrow.position.set(-1.35, 2.58, -1.65);
  bedPlaidThrow.rotation.y = 0.28;
  bed.add(mattress, duvet, quilt, bedPlaidThrow);

  const pillowMat = new THREE.MeshStandardMaterial({ color: '#fdfaf2', roughness: 0.94 });
  for (const pz of [-1.85, 1.85]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.62, 2.75), pillowMat);
    p.position.set(3.22, 2.38, pz);
    p.rotation.z = 0.28;
    bed.add(p);
  }
  for (const [pz, mat] of [
    [-1.45, plaidMat],
    [1.45, greenKnitMat],
  ] as [number, THREE.Material][]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.12, 1.38), mat);
    cushion.position.set(2.35, 2.52, pz);
    cushion.rotation.z = 0.36;
    bed.add(cushion);
  }
  const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.55, 12), redKnitMat);
  bolster.rotation.x = Math.PI / 2;
  bolster.position.set(1.75, 2.42, 0);
  bed.add(bolster);

  const bedWreath = createChristmasWreath(1.12, wreathShared, false);
  bedWreath.rotation.y = -Math.PI / 2;
  bedWreath.position.set(bedLen / 2 + 0.15, 5.75, 0);
  bed.add(bedWreath);
  group.add(bed);

  // 4B. 床头柜与暖黄百褶台灯（手机端靠自发光灯罩呈现暖光，省去整屏多一轮 PBR 光源循环！）
  const nightstand = new THREE.Group();
  nightstand.position.set(12.6, floorY, 5.95);
  const nsBody = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.35, 2.05), oakMat);
  nsBody.position.y = 1.18;
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.65, 10), goldOrnMat);
  lampBase.position.y = 2.68;
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.76, 0.88, 14, 1, true),
    new THREE.MeshStandardMaterial({
      color: '#fff2d2',
      emissive: '#ffbe55',
      emissiveIntensity: isMobile ? 1.15 : 0.85,
      side: THREE.DoubleSide,
      roughness: 0.85,
    }),
  );
  lampShade.position.y = 3.28;
  nightstand.add(nsBody, lampBase, lampShade);
  if (!isMobile) {
    const lampLight = new THREE.PointLight('#ffc46b', 1.15, 12, 1.7);
    lampLight.position.set(-0.35, 3.15, 0);
    nightstand.add(lampLight);
  }
  group.add(nightstand);

  // 卧室地面/树下立体圣诞礼盒
  const addBedroomGift = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    boxMat: THREE.Material,
    ribMat: THREE.Material,
    rotY: number,
  ) => {
    const gg = new THREE.Group();
    gg.position.set(x, floorY, z);
    gg.rotation.y = rotY;
    const bx = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
    bx.position.y = h / 2;
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h + 0.04, d * 0.16), ribMat);
    r1.position.y = h / 2;
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h + 0.04, d + 0.04), ribMat);
    r2.position.y = h / 2;
    const bow = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.18, 0.055, 6, 12), ribMat);
    bow.position.y = h + 0.12;
    gg.add(bx, r1, r2, bow);
    group.add(gg);
  };
  addBedroomGift(3.75, 10.2, 1.35, 1.05, 1.25, redKnitMat, goldOrnMat, 0.25);
  addBedroomGift(3.95, 12.1, 1.05, 0.82, 1.0, greenKnitMat, goldOrnMat, -0.35);

  // 4C. 后墙中央温馨圣诞壁炉
  const fireplace = new THREE.Group();
  fireplace.name = 'CozyChristmasFireplace';
  const fpX = -1.6;
  const fpZ = 15.05;
  fireplace.position.set(fpX, floorY, fpZ);

  const stoneMat = new THREE.MeshStandardMaterial({ color: '#ede3d2', roughness: 0.94 });
  const hearthDarkMat = new THREE.MeshStandardMaterial({ color: '#3b2b24', roughness: 0.96 });
  const fpLeft = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.45, 1.35), stoneMat);
  fpLeft.position.set(-2.35, 2.22, 0);
  const fpRight = fpLeft.clone();
  fpRight.position.x = 2.35;
  const fpTop = new THREE.Mesh(new THREE.BoxGeometry(5.85, 1.25, 1.35), stoneMat);
  fpTop.position.set(0, 3.85, 0);
  const fpBack = new THREE.Mesh(new THREE.BoxGeometry(3.65, 3.35, 0.35), hearthDarkMat);
  fpBack.position.set(0, 1.68, 0.45);
  const mantel = new THREE.Mesh(new THREE.BoxGeometry(6.45, 0.34, 1.65), oakMat);
  mantel.position.set(0, 4.58, -0.08);
  fireplace.add(fpLeft, fpRight, fpTop, fpBack, mantel);

  const logGeo = new THREE.CylinderGeometry(0.16, 0.18, 1.85, 8);
  const log1 = new THREE.Mesh(logGeo, darkOakMat);
  log1.rotation.z = Math.PI / 2;
  log1.rotation.y = 0.22;
  log1.position.set(0, 0.35, 0.05);
  const log2 = log1.clone();
  log2.rotation.y = -0.28;
  log2.position.y = 0.52;
  const ember = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#ffae48' }),
  );
  ember.scale.set(1.6, 0.9, 0.7);
  ember.position.set(0, 0.85, 0.08);
  fireplace.add(log1, log2, ember);
  if (!isMobile) {
    const hearthLight = new THREE.PointLight('#ff9c47', 1.45, 13, 1.6);
    hearthLight.position.set(0, 1.25, -0.95);
    fireplace.add(hearthLight);
  }

  const fpGarland = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.34, 0.42), garlandPineMat);
  fpGarland.position.set(0, 4.82, -0.72);
  fireplace.add(fpGarland);
  for (let i = 0; i < 9; i++) {
    pushRoomBulb(fpX - 2.75 + i * 0.69, floorY + 4.76 - (i % 2) * 0.1, fpZ - 0.96, i + 2);
  }
  const fpStockMats = [redKnitMat, greenKnitMat, creamKnitMat, redKnitMat];
  for (let i = 0; i < 4; i++) {
    const st = createStockingGroup(
      fpStockMats[i],
      cuffMat,
      loopGoldMat,
      i % 2 === 0 ? candyMat : undefined,
      1.28,
      false,
    );
    st.rotation.y = Math.PI;
    st.position.set(-1.95 + i * 1.3, 4.46, -0.92);
    fireplace.add(st);
  }
  const fpWreath = createChristmasWreath(1.18, wreathShared, false);
  fpWreath.rotation.y = Math.PI;
  fpWreath.position.set(0, 6.85, 0.45);
  fireplace.add(fpWreath);
  group.add(fireplace);

  // 4D. 后左角落高大室内卧室圣诞树（挂球合批为 1 个 InstancedMesh，灯珠合批进全屋串灯！）
  const roomTree = new THREE.Group();
  roomTree.name = 'BedroomChristmasTree';
  const treeX = -10.6;
  const treeZ = 11.8;
  roomTree.position.set(treeX, floorY, treeZ);

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.72, 1.05, 12), darkOakMat);
  pot.position.y = 0.52;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.5, 8), darkOakMat);
  trunk.position.y = 1.4;
  roomTree.add(pot, trunk);

  const treePineA = new THREE.MeshStandardMaterial({ color: '#274d3b', roughness: 0.9 });
  const treePineB = new THREE.MeshStandardMaterial({ color: '#34634c', roughness: 0.88 });
  const tiers: [number, number, number][] = [
    [2.55, 2.2, 2.15],
    [2.15, 2.05, 3.35],
    [1.72, 1.9, 4.48],
    [1.25, 1.75, 5.5],
    [0.78, 1.45, 6.42],
  ];
  const treeBallEntries: InstanceEntry[] = [];
  for (let t = 0; t < tiers.length; t++) {
    const [rad, h, y] = tiers[t];
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 12), t % 2 === 0 ? treePineA : treePineB);
    cone.position.y = y;
    roomTree.add(cone);

    const ornCount = Math.max(4, 8 - t);
    for (let k = 0; k < ornCount; k++) {
      const a = (k / ornCount) * Math.PI * 2 + t * 0.55;
      const r = rad * 0.76;
      const oy = y - h * 0.22;
      if (k % 2 === 0) {
        treeBallEntries.push({
          pos: [Math.cos(a) * r, oy, Math.sin(a) * r],
          color: k % 4 === 0 ? '#c84040' : '#efc25b',
        });
      } else {
        pushRoomBulb(
          treeX + Math.cos(a) * (r + 0.08),
          floorY + oy + 0.14,
          treeZ + Math.sin(a) * (r + 0.08),
          t + k,
        );
      }
    }
  }
  roomTree.add(
    buildInstancedBatch(
      new THREE.SphereGeometry(0.16, 8, 6),
      wreathShared.ornBatchMat,
      treeBallEntries,
    ),
  );

  const roomTreeStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshBasicMaterial({ color: '#ffe58f' }),
  );
  roomTreeStar.position.y = 7.35;
  roomTreeStar.scale.set(1, 1.2, 0.45);
  roomTree.add(roomTreeStar);
  group.add(roomTree);

  addBedroomGift(-8.6, 10.6, 1.25, 0.95, 1.15, redKnitMat, goldOrnMat, 0.35);
  addBedroomGift(-9.2, 9.2, 0.95, 0.75, 0.92, plaidMat, goldOrnMat, -0.22);
  addBedroomGift(-11.8, 9.5, 1.1, 0.85, 1.0, greenKnitMat, berryOrnMat, 0.45);

  // 4E. 左侧卧室开放式实木绘本书架（48 本彩色绘本全部合并为 1 个 InstancedMesh！）
  const shelf = new THREE.Group();
  shelf.name = 'BedroomBookshelf';
  const shelfX = -13.15;
  const shelfZ = 2.8;
  shelf.position.set(shelfX, floorY, shelfZ);

  const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 6.4, 4.6), darkOakMat);
  shelfBack.position.set(-0.56, 3.2, 0);
  const shelfSideL = new THREE.Mesh(new THREE.BoxGeometry(1.26, 6.4, 0.16), darkOakMat);
  shelfSideL.position.set(0, 3.2, -2.24);
  const shelfSideR = shelfSideL.clone();
  shelfSideR.position.z = 2.24;
  const shelfTop = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.18, 4.68), oakMat);
  shelfTop.position.set(0.02, 6.35, 0);
  const shelfBottom = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.24, 4.64), darkOakMat);
  shelfBottom.position.set(0.01, 0.12, 0);
  shelf.add(shelfBack, shelfSideL, shelfSideR, shelfTop, shelfBottom);

  const bookColors = [PALETTE.berryRed, PALETTE.pineGreen, '#466185', '#d9a441', '#c97b63', '#e8dec8'];
  const boardGeo = new THREE.BoxGeometry(1.22, 0.14, 4.36);
  const bookEntries: InstanceEntry[] = [];
  for (let row = 0; row < 4; row++) {
    const shelfY = 1.15 + row * 1.32;
    const board = new THREE.Mesh(boardGeo, oakMat);
    board.position.set(0.02, shelfY, 0);
    shelf.add(board);

    let bz = -1.92;
    for (let b = 0; b < 12; b++) {
      const bw = 0.24 + ((b * 7 + row * 3) % 4) * 0.04;
      const bh = 0.78 + ((b * 5 + row) % 4) * 0.11;
      bookEntries.push({
        pos: [0.12, shelfY + 0.07 + bh / 2, bz],
        scale: [0.88, bh, bw],
        color: bookColors[(b + row * 2) % bookColors.length],
      });
      bz += bw + 0.04;
      if (bz > 1.92) break;
    }
  }
  shelf.add(
    buildInstancedBatch(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }),
      bookEntries,
    ),
  );

  const shelfGarland = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 4.5), garlandPineMat);
  shelfGarland.position.set(0.38, 6.48, 0);
  shelf.add(shelfGarland);

  for (let i = 0; i < 8; i++) {
    pushRoomBulb(
      shelfX + 0.62,
      floorY + 6.42 - Math.sin((i / 7) * Math.PI * 2) * 0.12,
      shelfZ - 1.9 + i * 0.54,
      i,
    );
  }
  group.add(shelf);

  // 4F. 卧室两侧墙壁上的温馨小红花水彩装裱画框与上方圣诞串灯
  const artTexL = loadWatercolorTexture('/assets/cover/front.webp');
  const artTexR = loadWatercolorTexture('/assets/cover/back.webp');
  textures.push(artTexL, artTexR);

  const matBoardMat = new THREE.MeshStandardMaterial({ color: '#fbf5e8', roughness: 0.92 });
  const buildFramedArt = (tex: THREE.Texture, w: number, h: number): THREE.Group => {
    const fg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, h + 0.34, 0.14), oakMat);
    const matBoard = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.16), matBoardMat);
    const canvasPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88 }),
    );
    canvasPlane.position.z = 0.095;
    fg.add(frame, matBoard, canvasPlane);
    return fg;
  };

  const wallFrameR = buildFramedArt(artTexR, 2.25, 2.85);
  wallFrameR.rotation.y = -Math.PI / 2;
  wallFrameR.position.set(13.86, 2.65, 1.4);
  const wallFrameL = buildFramedArt(artTexL, 2.15, 2.75);
  wallFrameL.rotation.y = Math.PI / 2;
  wallFrameL.position.set(-13.86, 3.05, -2.1);
  group.add(wallFrameR, wallFrameL);

  // 左右侧墙高处暖金圣诞串灯花环带
  for (const side of [-1, 1]) {
    const wallX = side * 13.72;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      const z = THREE.MathUtils.lerp(-4.2, 14.4, u);
      const y = 6.75 - Math.abs(Math.sin(u * Math.PI * 3)) * 0.55;
      pts.push(new THREE.Vector3(wallX, y, z));
      if (i > 0 && i < 18 && i % 2 === 0) {
        pushRoomBulb(wallX - side * 0.08, y - 0.06, z, i + (side > 0 ? 1 : 0));
      }
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(lineGeo, threadMat));
  }

  // 把全屋几十颗小串灯合并为仅 3 个 InstancedMesh（零 PBR 消耗 + 3 次 Draw Call！）
  const sharedBulbGeo = new THREE.SphereGeometry(0.078, 6, 6);
  for (let b = 0; b < 3; b++) {
    if (roomBulbBuckets[b].length > 0) {
      group.add(buildInstancedBatch(sharedBulbGeo, twinkleBulbs[b].mat, roomBulbBuckets[b]));
    }
  }

  // 4G. 桌下与卧室中央暖色编织大圆地毯
  const rug = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 7.25, 0.04, 32),
    new THREE.MeshStandardMaterial({ color: '#e6d8c3', roughness: 0.96 }),
  );
  rug.position.set(0, -4.57, 1.2);
  rug.receiveShadow = !isMobile;
  const rugTrim = new THREE.Mesh(
    new THREE.RingGeometry(6.35, 6.85, 32),
    new THREE.MeshStandardMaterial({ color: '#b44f4d', roughness: 0.94, side: THREE.DoubleSide }),
  );
  rugTrim.rotation.x = -Math.PI / 2;
  rugTrim.position.set(0, -4.54, 1.2);
  group.add(rug, rugTrim);

  return { group, windowWallExtras, textures, twinkleBulbs };
}
