import * as THREE from 'three';
import { loadWatercolorTexture } from './ArtLoader';
import { PALETTE } from './PaperMaterials';

export interface BedroomDecorResult {
  group: THREE.Group;
  windowWallExtras: THREE.Group;
  textures: THREE.Texture[];
  twinkleBulbs: { mat: THREE.MeshStandardMaterial; phase: number }[];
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

  // 温暖奶油横向圣诞花纹带
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 44, size, 18);
  ctx.fillRect(0, 152, size, 22);

  // 小雪花菱格编织点
  ctx.fillStyle = '#fdf6e7';
  for (let x = 16; x < size; x += 32) {
    ctx.beginPath();
    ctx.arc(x, 102, 5, 0, Math.PI * 2);
    ctx.arc(x, 212, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 细腻针织 V 纹质感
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
  const geo = new THREE.TubeGeometry(curve, 24, radius, 10, false);
  const mesh = new THREE.Mesh(geo, candyMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 构造一只毛绒针织 3D 圣诞袜（带蓬松奶油毛边与可选探出头的小拐杖糖！） */
function createStockingGroup(
  knitMat: THREE.Material,
  cuffMat: THREE.Material,
  candyMat?: THREE.Material,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();

  // 袜筒
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.54, 14), knitMat);
  leg.position.set(0, -0.32, 0);
  leg.scale.set(1, 1, 0.68);
  leg.castShadow = true;
  g.add(leg);

  // 脚踝转弯
  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), knitMat);
  heel.position.set(0, -0.58, 0);
  heel.scale.set(1, 0.95, 0.72);
  g.add(heel);

  // 袜脚与圆润脚尖
  const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.26, 8, 12), knitMat);
  foot.rotation.z = Math.PI / 2 - 0.18;
  foot.position.set(0.16, -0.62, 0);
  foot.scale.set(1, 1, 0.72);
  foot.castShadow = true;
  g.add(foot);

  // 顶部蓬松奶油毛绒袜口
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.19, 0.18, 16), cuffMat);
  cuff.position.set(0, -0.05, 0);
  cuff.scale.set(1, 1, 0.74);
  cuff.castShadow = true;
  g.add(cuff);

  // 挂环
  const loop = new THREE.Mesh(
    new THREE.TorusGeometry(0.06, 0.015, 6, 14),
    new THREE.MeshStandardMaterial({ color: PALETTE.candleGold, roughness: 0.6 }),
  );
  loop.position.set(-0.14, 0.06, 0);
  g.add(loop);

  // 从袜口探出头的可爱小拐杖糖！
  if (candyMat) {
    const cane = createCandyCaneMesh(candyMat, 0.52, 0.032);
    cane.position.set(0.03, -0.14, 0.02);
    cane.rotation.z = -0.26;
    cane.rotation.y = 0.25;
    g.add(cane);
  }

  g.scale.setScalar(scale);
  return g;
}

/** 构造一只精致的圣诞松枝花环（配红浆果、金色铃珠与大红蝴蝶结） */
function createChristmasWreath(radius = 0.82): THREE.Group {
  const wreath = new THREE.Group();

  const pineMat = new THREE.MeshStandardMaterial({ color: '#2f5844', roughness: 0.9 });
  const pineLightMat = new THREE.MeshStandardMaterial({ color: '#47765c', roughness: 0.88 });
  const berryMat = new THREE.MeshStandardMaterial({ color: '#c43a3a', roughness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#efc463',
    emissive: '#d6992c',
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.4,
  });

  // 松枝环体 + 蓬松绿枝小簇
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.22, 12, 28), pineMat);
  ring.castShadow = true;
  wreath.add(ring);

  const tuftGeo = new THREE.ConeGeometry(radius * 0.18, radius * 0.36, 6);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const tuft = new THREE.Mesh(tuftGeo, i % 2 === 0 ? pineLightMat : pineMat);
    tuft.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0.06);
    tuft.rotation.z = a - Math.PI / 2 + 0.35;
    wreath.add(tuft);
  }

  // 红浆果与金珠环绕点缀
  const berryGeo = new THREE.SphereGeometry(radius * 0.075, 8, 8);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.15;
    const b = new THREE.Mesh(berryGeo, i % 3 === 0 ? goldMat : berryMat);
    b.position.set(Math.cos(a) * radius * 0.98, Math.sin(a) * radius * 0.98, radius * 0.2);
    wreath.add(b);
  }

  // 顶部经典大红丝带蝴蝶结
  const bowMat = new THREE.MeshStandardMaterial({ color: PALETTE.berryRed, roughness: 0.78 });
  const bowL = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.22, radius * 0.06, 8, 16), bowMat);
  bowL.position.set(-radius * 0.2, radius * 0.98, radius * 0.22);
  bowL.rotation.z = 0.45;
  const bowR = bowL.clone();
  bowR.position.x = radius * 0.2;
  bowR.rotation.z = -0.45;
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.12, radius * 0.48, 0.04), bowMat);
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
): THREE.Group {
  const chair = new THREE.Group();
  chair.name = 'BedroomDeskChair';

  // 座面（高度 y = -2.05，刚好自然塞进 y = -0.30 的桌面下方，绝不遮挡正面看书视角！）
  const seatY = -2.05;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.16, 2.2), woodMat);
  seat.position.set(0, seatY, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  chair.add(seat);

  // 蓬松格子布软坐垫
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.22, 1.96), plaidMat);
  cushion.position.set(0, seatY + 0.18, -0.02);
  cushion.castShadow = true;
  chair.add(cushion);

  // 四条稳固木椅腿落到地板 y = -4.6
  const legH = seatY - -4.6; // 2.55
  const legGeo = new THREE.CylinderGeometry(0.095, 0.075, legH, 10);
  for (const [lx, lz] of [
    [-0.98, -0.92],
    [0.98, -0.92],
    [-0.98, 0.92],
    [0.98, 0.92],
  ]) {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(lx, -4.6 + legH / 2, lz);
    leg.castShadow = true;
    chair.add(leg);
  }

  // 优雅栅格木靠背（顶端 y = +0.55，从侧面与背面环视时极具温润书房感，正面不挡书本！）
  const backH = 2.62;
  const postGeo = new THREE.CylinderGeometry(0.085, 0.095, backH, 10);
  const postL = new THREE.Mesh(postGeo, woodMat);
  postL.position.set(-0.98, seatY + backH / 2, 0.96);
  postL.rotation.x = 0.08;
  const postR = postL.clone();
  postR.position.x = 0.98;
  chair.add(postL, postR);

  // 顶部弧形靠背横梁
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.28, 0.16), woodMat);
  topRail.position.set(0, seatY + backH - 0.06, 1.06);
  topRail.castShadow = true;
  chair.add(topRail);

  const midRail = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.14, 0.12), woodMat);
  midRail.position.set(0, seatY + backH * 0.48, 1.01);
  chair.add(midRail);

  // 4 根古典竖木条
  const spindleGeo = new THREE.CylinderGeometry(0.045, 0.045, backH - 0.32, 8);
  for (const sx of [-0.56, -0.19, 0.19, 0.56]) {
    const sp = new THREE.Mesh(spindleGeo, woodMat);
    sp.position.set(sx, seatY + backH * 0.48, 1.01);
    sp.rotation.x = 0.08;
    chair.add(sp);
  }

  // 随意搭在椅背一侧的圣诞针织毛毯
  const throwOver = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.45, 0.26), blanketMat);
  throwOver.position.set(0.45, seatY + backH - 0.55, 1.08);
  throwOver.rotation.z = -0.06;
  throwOver.castShadow = true;
  chair.add(throwOver);

  return chair;
}

/** 构造一套完整的 3D 圣诞温馨卧室装饰（桌面糖果袜子、桌后书桌椅、角落单人扶手椅、实木圣诞大床、书架、花环与松枝串灯） */
export function buildChristmasBedroomDecor(
  oakMat: THREE.Material,
  darkOakMat: THREE.Material,
  wallZ: number,
  winHalfW: number,
  winBottomY: number,
  winTopY: number,
): BedroomDecorResult {
  const group = new THREE.Group();
  group.name = 'ChristmasBedroomDecor';

  const windowWallExtras = new THREE.Group();
  windowWallExtras.name = 'WindowWallChristmasExtras';

  const textures: THREE.Texture[] = [];
  const twinkleBulbs: { mat: THREE.MeshStandardMaterial; phase: number }[] = [];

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

  // =========================================================================
  // 1. 书桌上的温馨圣诞小摆件（拐杖糖罐、散落拐杖糖、圣诞袜、松枝浆果、迷你礼盒）
  //    全部严格避开书本开合区域（|x| >= 5.35 或 z <= -3.35）！
  // =========================================================================
  const deskY = -0.02;

  // 1A. 右后桌角（热可可旁 x=5.32, z=-3.88）：装满 3 根红白拐杖糖的奶油陶瓷糖罐！
  const jarGroup = new THREE.Group();
  jarGroup.position.set(5.32, deskY, -3.88);
  const jar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.27, 0.52, 18),
    new THREE.MeshStandardMaterial({ color: '#f7efe0', roughness: 0.55 }),
  );
  jar.position.y = 0.26;
  jar.castShadow = true;
  const jarRibbon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.255, 0.258, 0.08, 18),
    new THREE.MeshStandardMaterial({ color: PALETTE.berryRed, roughness: 0.8 }),
  );
  jarRibbon.position.y = 0.3;
  jarGroup.add(jar, jarRibbon);

  const jarCanes: [number, number, number, number, number][] = [
    [-0.06, 0.08, 0.03, 0.16, 0.2],
    [0.05, 0.08, -0.02, -0.18, 2.3],
    [0.01, 0.12, 0.06, 0.08, -1.1],
  ];
  for (const [cx, cy, cz, rz, ry] of jarCanes) {
    const cane = createCandyCaneMesh(candyMat, 0.92, 0.044);
    cane.position.set(cx, cy, cz);
    cane.rotation.set(0.06, ry, rz);
    jarGroup.add(cane);
  }
  group.add(jarGroup);

  // 1B. 右前桌角（x=5.92, z=1.42）：平放的毛绒针织圣诞袜（袜口探出一根拐杖糖 + 金色小铃球！）
  const deskStocking = createStockingGroup(redKnitMat, cuffMat, candyMat, 1.45);
  deskStocking.position.set(5.92, deskY + 0.17, 1.42);
  deskStocking.rotation.set(-Math.PI / 2 + 0.08, 0.38, -0.45);
  group.add(deskStocking);

  const deskBellR = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), goldOrnMat);
  deskBellR.position.set(5.58, deskY + 0.14, 2.15);
  deskBellR.castShadow = true;
  group.add(deskBellR);

  // 1C. 左前桌角（x=-5.92, z=1.55）：两根交叉平放的红白圣诞拐杖糖 + 圣诞彩球与小松枝！
  const caneFlat1 = createCandyCaneMesh(candyMat, 1.08, 0.052);
  caneFlat1.position.set(-6.18, deskY + 0.055, 1.98);
  caneFlat1.rotation.set(-Math.PI / 2, 0, -0.58);
  const caneFlat2 = createCandyCaneMesh(candyMat, 1.02, 0.052);
  caneFlat2.position.set(-5.68, deskY + 0.085, 1.88);
  caneFlat2.rotation.set(-Math.PI / 2, 0, 0.42);
  group.add(caneFlat1, caneFlat2);

  const deskOrn1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), berryOrnMat);
  deskOrn1.position.set(-5.95, deskY + 0.16, 0.92);
  deskOrn1.castShadow = true;
  const deskOrn2 = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), goldOrnMat);
  deskOrn2.position.set(-6.22, deskY + 0.125, 1.16);
  deskOrn2.castShadow = true;
  group.add(deskOrn1, deskOrn2);

  // 1D. 左后桌角（黄铜烛台旁 x=-6.05, z=-2.28）：包装精致的圣诞小礼盒 + 复古圣诞水晶雪花球
  const miniGift = new THREE.Group();
  miniGift.position.set(-6.05, deskY, -2.28);
  miniGift.rotation.y = 0.28;
  const gBox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.62), greenKnitMat);
  gBox.position.y = 0.26;
  gBox.castShadow = true;
  const gRib1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.54, 0.11), goldOrnMat);
  gRib1.position.y = 0.26;
  const gRib2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.54, 0.64), goldOrnMat);
  gRib2.position.y = 0.26;
  const gBowL = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.028, 8, 14), goldOrnMat);
  gBowL.position.set(-0.08, 0.58, 0);
  gBowL.rotation.set(0.3, 0.4, 0.3);
  const gBowR = gBowL.clone();
  gBowR.position.x = 0.08;
  gBowR.rotation.set(0.3, -0.4, -0.3);
  miniGift.add(gBox, gRib1, gRib2, gBowL, gBowR);
  group.add(miniGift);

  // 1E. 迷你圣诞水晶雪花球（放在黄铜烛台右侧 x=-5.02, z=-3.82）
  const globeGroup = new THREE.Group();
  globeGroup.position.set(-5.02, deskY, -3.82);
  const globeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 0.18, 18), darkOakMat);
  globeBase.position.y = 0.09;
  globeBase.castShadow = true;
  const globeSnow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: '#fbf8f2', roughness: 0.9 }),
  );
  globeSnow.position.y = 0.2;
  const globeTree = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.32, 8),
    new THREE.MeshStandardMaterial({ color: '#2e5d46', roughness: 0.88 }),
  );
  globeTree.position.y = 0.38;
  const globeStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), goldOrnMat);
  globeStar.position.y = 0.56;
  const globeGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 20, 16),
    new THREE.MeshStandardMaterial({
      color: '#eef6ff',
      transparent: true,
      opacity: 0.28,
      roughness: 0.12,
      metalness: 0.1,
    }),
  );
  globeGlass.position.y = 0.4;
  globeGroup.add(globeBase, globeSnow, globeTree, globeStar, globeGlass);
  group.add(globeGroup);

  // 1F. 热可可旁的圣诞姜饼星星曲奇瓷盘（x=+6.32, z=-2.15）
  const plateGroup = new THREE.Group();
  plateGroup.position.set(6.32, deskY, -2.15);
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.32, 0.05, 22),
    new THREE.MeshStandardMaterial({ color: '#fcf7ee', roughness: 0.45 }),
  );
  plate.position.y = 0.025;
  plate.receiveShadow = true;
  plate.castShadow = true;
  const cookieMat = new THREE.MeshStandardMaterial({ color: '#b97b45', roughness: 0.88 });
  const icingMat = new THREE.MeshStandardMaterial({ color: '#fff8ec', roughness: 0.7 });
  for (const [cx, cy, cz, rot] of [
    [-0.1, 0.07, -0.05, 0.2],
    [0.12, 0.07, 0.06, -0.4],
    [0.02, 0.12, -0.02, 0.75],
  ]) {
    const ck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 6), cookieMat);
    ck.position.set(cx, cy, cz);
    ck.rotation.y = rot;
    const ice = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.015, 6), icingMat);
    ice.position.set(cx, cy + 0.024, cz);
    ice.rotation.y = rot;
    plateGroup.add(ck, ice);
  }
  plateGroup.add(plate);
  group.add(plateGroup);

  // =========================================================================
  // 2. 窗墙上的浓郁圣诞装饰（窗边墙挂全只圣诞袜、窗顶松枝花环带、左右墙面圣诞花环）
  // =========================================================================
  // 2A. 挂在窗帘外侧木挂钩上的 3 只完整针织圣诞袜（位于圣诞花环正下方 y=1.68，从袜口到袜尖完整可见！）
  const pegMat = darkOakMat;
  const wallStockings: { x: number; y: number; mat: THREE.Material; hasCandy: boolean }[] = [
    { x: -8.55, y: 1.62, mat: redKnitMat, hasCandy: true },
    { x: -7.75, y: 1.56, mat: greenKnitMat, hasCandy: true },
    { x: 8.15, y: 1.62, mat: redKnitMat, hasCandy: true },
  ];
  for (const st of wallStockings) {
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 10), pegMat);
    peg.rotation.x = Math.PI / 2;
    peg.position.set(st.x - 0.14, st.y + 0.08, wallZ + 0.24);
    windowWallExtras.add(peg);

    const s = createStockingGroup(st.mat, cuffMat, st.hasCandy ? candyMat : undefined, 1.32);
    s.position.set(st.x, st.y, wallZ + 0.36);
    s.rotation.y = st.x < 0 ? 0.12 : -0.12;
    windowWallExtras.add(s);
  }

  // 窗台上方再摆一对迷你圣诞松果蜡烛与红浆果小枝（清晰落在窗台之上，绝不被书桌挡住）
  const sillMiniConeMat = new THREE.MeshStandardMaterial({ color: '#2b5440', roughness: 0.9 });
  for (const sx of [-4.25, 4.25]) {
    const miniTree = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 10), sillMiniConeMat);
    miniTree.position.set(sx, winBottomY + 0.34, wallZ + 0.38);
    miniTree.castShadow = true;
    const starTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), goldOrnMat);
    starTip.position.set(sx, winBottomY + 0.68, wallZ + 0.38);
    windowWallExtras.add(miniTree, starTip);
  }

  // 2B. 窗沿顶部茂密松枝花环带（红浆果、金色小球与 4 只大红蝴蝶结）
  const garlandPineMat = new THREE.MeshStandardMaterial({ color: '#2b5440', roughness: 0.9 });
  const garlandPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const x = THREE.MathUtils.lerp(-winHalfW - 0.25, winHalfW + 0.25, u);
    const wave = Math.sin(u * Math.PI * 3) * 0.14;
    garlandPts.push(new THREE.Vector3(x, winTopY + 0.06 - Math.abs(wave), wallZ + 0.28));
  }
  const garlandCurve = new THREE.CatmullRomCurve3(garlandPts);
  const garlandTube = new THREE.Mesh(
    new THREE.TubeGeometry(garlandCurve, 36, 0.15, 8, false),
    garlandPineMat,
  );
  garlandTube.castShadow = true;
  windowWallExtras.add(garlandTube);

  const garlandOrnGeo = new THREE.SphereGeometry(0.085, 10, 8);
  for (let i = 1; i < 16; i++) {
    const p = garlandCurve.getPoint(i / 16);
    const orn = new THREE.Mesh(garlandOrnGeo, i % 2 === 0 ? berryOrnMat : goldOrnMat);
    orn.position.set(p.x, p.y - 0.05, p.z + 0.12);
    windowWallExtras.add(orn);
  }

  // 2C. 窗帘外侧左右墙面上各挂一只经典圣诞松枝大花环（正面阅读一眼可见！）
  const wreathL = createChristmasWreath(0.86);
  wreathL.position.set(-8.15, 2.85, wallZ + 0.24);
  const wreathR = createChristmasWreath(0.86);
  wreathR.position.set(8.15, 2.85, wallZ + 0.24);
  windowWallExtras.add(wreathL, wreathR);

  // 2D. 窗格上方细金线垂吊的 2 枚温馨手折纸艺星星吊饰（点缀左右窗格，绝不遮挡烟花与雪景！）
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
  // 3. 桌子后面的复古木质书桌椅 + 卧室角落软包阅读扶手椅
  // =========================================================================
  // 3A. 读者位木质书桌椅（位于桌子正前方 +Z，面向立体书；360° 环视书本背后时一眼看到温馨座位！）
  const deskChair = createReadingDeskChair(oakMat, plaidMat, creamKnitMat);
  deskChair.position.set(-0.2, 0, 4.95);
  deskChair.rotation.y = 0.14;
  group.add(deskChair);

  // 3B. 桌子左后方卧室窗边单人扶手椅（靠左后窗角 x=-10.2, z=-2.1，与书桌留出舒适过道！）
  const armchair = new THREE.Group();
  armchair.name = 'BedroomCornerArmchair';
  armchair.position.set(-10.2, -4.6, -2.1);
  armchair.rotation.y = 0.65;

  const armLegGeo = new THREE.CylinderGeometry(0.11, 0.08, 0.9, 10);
  for (const [ax, az] of [
    [-1.1, -1.0],
    [1.1, -1.0],
    [-1.1, 1.0],
    [1.1, 1.0],
  ]) {
    const leg = new THREE.Mesh(armLegGeo, darkOakMat);
    leg.position.set(ax, 0.45, az);
    armchair.add(leg);
  }
  const armSeat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.72, 2.4), creamKnitMat);
  armSeat.position.set(0, 1.22, 0);
  armSeat.castShadow = true;
  const armBack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.75, 0.56), creamKnitMat);
  armBack.position.set(0, 2.65, -0.96);
  armBack.rotation.x = -0.1;
  armBack.castShadow = true;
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
  // 4. 豪华温馨圣诞卧室陈设：
  //    - 后右角落：超宽大四柱实木圣诞双人大床（8.6×8.0！）+ 顶棚松枝暖光串灯 + 5 只抱枕 + 红针织厚被
  //    - 后墙中央：温馨圣诞壁炉壁炉架（摇曳炉火 + 4 只圣诞袜 + 蜡烛松枝花环）
  //    - 后左角落：高大闪亮的室内卧室圣诞树 + 树下礼盒堆
  //    - 侧墙：4 层敞开式绘本书架 + 小红花水彩装饰画框 + 全屋顶部松枝串灯
  // =========================================================================
  const floorY = -4.6;
  const bulbGeo = new THREE.SphereGeometry(0.078, 8, 8);
  const addTwinkleBulb = (parent: THREE.Object3D, x: number, y: number, z: number, phase: number) => {
    const bMat = new THREE.MeshStandardMaterial({
      color: '#fff6d8',
      emissive: '#ffc960',
      emissiveIntensity: 1.12,
      roughness: 0.25,
    });
    const bulb = new THREE.Mesh(bulbGeo, bMat);
    bulb.position.set(x, y, z);
    parent.add(bulb);
    twinkleBulbs.push({ mat: bMat, phase });
  };

  // 4A. 后右角落超宽大四柱实木圣诞双人大床（长 8.6 × 宽 8.0！稳居 x ∈ [+4.95, +13.55], z ∈ [+7.25, +15.25]）
  const bed = new THREE.Group();
  bed.name = 'CozyChristmasKingBed';
  bed.position.set(9.25, floorY, 11.25);

  const bedLen = 8.6;
  const bedWid = 8.0;
  const postH = 7.45;

  // 稳固实木床框 + 典雅高背床头板 + 床尾护板
  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(bedLen, 1.05, bedWid), darkOakMat);
  bedBase.position.set(0, 0.78, 0);
  bedBase.castShadow = true;
  bedBase.receiveShadow = true;
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.35, bedWid + 0.25), oakMat);
  headboard.position.set(bedLen / 2 + 0.12, 2.25, 0);
  headboard.castShadow = true;
  const footboard = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.25, bedWid + 0.2), oakMat);
  footboard.position.set(-bedLen / 2 - 0.12, 1.18, 0);
  bed.add(bedBase, headboard, footboard);

  // 四根高大实木床柱 + 顶部圆球柱头 + 四周顶棚横梁
  const postGeo = new THREE.CylinderGeometry(0.15, 0.17, postH, 12);
  const finialGeo = new THREE.SphereGeometry(0.22, 12, 10);
  const postXs = [-bedLen / 2 + 0.18, bedLen / 2 - 0.18];
  const postZs = [-bedWid / 2 + 0.18, bedWid / 2 - 0.18];
  for (const px of postXs) {
    for (const pz of postZs) {
      const post = new THREE.Mesh(postGeo, darkOakMat);
      post.position.set(px, postH / 2, pz);
      post.castShadow = true;
      const fin = new THREE.Mesh(finialGeo, goldOrnMat);
      fin.position.set(px, postH + 0.16, pz);
      bed.add(post, fin);
    }
  }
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

  // 四柱顶棚绕挂茂密圣诞松枝与 24 颗暖金闪烁小串灯！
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
    addTwinkleBulb(bed, x, postH - 0.52 - Math.abs(droop), postZs[0] - 0.08, i * 0.7);
    const z = THREE.MathUtils.lerp(postZs[0] + 0.3, postZs[1] - 0.3, u);
    addTwinkleBulb(bed, postXs[0] - 0.08, postH - 0.52 - Math.abs(droop), z, i * 0.85 + 2.0);
  }

  // 厚实奶油床垫 + 蓬松大雪白羽绒被 + 超宽圣诞红针织绒毯 + 斜搭苏格兰格纹毛毯
  const mattress = new THREE.Mesh(
    new THREE.BoxGeometry(bedLen - 0.45, 0.82, bedWid - 0.45),
    new THREE.MeshStandardMaterial({ color: '#faf4e8', roughness: 0.94 }),
  );
  mattress.position.set(0, 1.68, 0);
  const duvet = new THREE.Mesh(
    new THREE.BoxGeometry(bedLen - 2.15, 0.58, bedWid - 0.15),
    new THREE.MeshStandardMaterial({ color: '#f8f1e4', roughness: 0.95 }),
  );
  duvet.position.set(-0.78, 2.22, 0);
  duvet.castShadow = true;
  const quilt = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.62, bedWid + 0.02), redKnitMat);
  quilt.position.set(-2.38, 2.26, 0);
  quilt.castShadow = true;
  const bedPlaidThrow = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 3.4), plaidMat);
  bedPlaidThrow.position.set(-1.35, 2.58, -1.65);
  bedPlaidThrow.rotation.y = 0.28;
  bed.add(mattress, duvet, quilt, bedPlaidThrow);

  // 5 只层次丰富的蓬松大枕头与圣诞格纹抱枕＋浆果红圆筒靠枕
  const pillowMat = new THREE.MeshStandardMaterial({ color: '#fdfaf2', roughness: 0.94 });
  for (const pz of [-1.85, 1.85]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.62, 2.75), pillowMat);
    p.position.set(3.22, 2.38, pz);
    p.rotation.z = 0.28;
    p.castShadow = true;
    bed.add(p);
  }
  for (const [pz, mat] of [
    [-1.45, plaidMat],
    [1.45, greenKnitMat],
  ] as [number, THREE.Material][]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.12, 1.38), mat);
    cushion.position.set(2.35, 2.52, pz);
    cushion.rotation.z = 0.36;
    cushion.castShadow = true;
    bed.add(cushion);
  }
  const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.55, 14), redKnitMat);
  bolster.rotation.x = Math.PI / 2;
  bolster.position.set(1.75, 2.42, 0);
  bed.add(bolster);

  // 床头正上方挂置大气圣诞松枝花环
  const bedWreath = createChristmasWreath(1.12);
  bedWreath.rotation.y = -Math.PI / 2;
  bedWreath.position.set(bedLen / 2 + 0.15, 5.75, 0);
  bed.add(bedWreath);
  group.add(bed);

  // 4B. 大床旁实木床头柜与暖黄百褶台灯（x = 12.6, z = 5.95）+ 床脚礼物堆
  const nightstand = new THREE.Group();
  nightstand.position.set(12.6, floorY, 5.95);
  const nsBody = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.35, 2.05), oakMat);
  nsBody.position.y = 1.18;
  nsBody.castShadow = true;
  const lampBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.3, 0.65, 14),
    new THREE.MeshStandardMaterial({ color: '#cfa152', roughness: 0.4, metalness: 0.45 }),
  );
  lampBase.position.y = 2.68;
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.76, 0.88, 18, 1, true),
    new THREE.MeshStandardMaterial({
      color: '#fff2d2',
      emissive: '#ffbe55',
      emissiveIntensity: 0.85,
      side: THREE.DoubleSide,
      roughness: 0.85,
    }),
  );
  lampShade.position.y = 3.28;
  const lampLight = new THREE.PointLight('#ffc46b', 1.15, 12, 1.7);
  lampLight.position.set(-0.35, 3.15, 0);
  nightstand.add(nsBody, lampBase, lampShade, lampLight);
  group.add(nightstand);

  // 辅助函数：快速生成卧室地上/树下的立体包装圣诞礼盒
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
    bx.castShadow = true;
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h + 0.04, d * 0.16), ribMat);
    r1.position.y = h / 2;
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h + 0.04, d + 0.04), ribMat);
    r2.position.y = h / 2;
    const bow = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.18, 0.055, 8, 14), ribMat);
    bow.position.y = h + 0.12;
    gg.add(bx, r1, r2, bow);
    group.add(gg);
  };
  addBedroomGift(3.75, 10.2, 1.35, 1.05, 1.25, redKnitMat, goldOrnMat, 0.25);
  addBedroomGift(3.95, 12.1, 1.05, 0.82, 1.0, greenKnitMat, goldOrnMat, -0.35);

  // 4C. 后墙中央温馨圣诞壁炉（x = -1.6, z = 14.95）：摇曳壁炉暖火 + 4 只圣诞袜 + 松枝蜡烛 + 大花环！
  const fireplace = new THREE.Group();
  fireplace.name = 'CozyChristmasFireplace';
  fireplace.position.set(-1.6, floorY, 15.05);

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
  mantel.castShadow = true;
  fireplace.add(fpLeft, fpRight, fpTop, fpBack, mantel);

  // 壁炉柴火与温暖摇曳炉光
  const logGeo = new THREE.CylinderGeometry(0.16, 0.18, 1.85, 10);
  const log1 = new THREE.Mesh(logGeo, darkOakMat);
  log1.rotation.z = Math.PI / 2;
  log1.rotation.y = 0.22;
  log1.position.set(0, 0.35, 0.05);
  const log2 = log1.clone();
  log2.rotation.y = -0.28;
  log2.position.y = 0.52;
  const ember = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 12, 10),
    new THREE.MeshStandardMaterial({
      color: '#ffbe55',
      emissive: '#ff7b29',
      emissiveIntensity: 1.6,
      roughness: 0.4,
    }),
  );
  ember.scale.set(1.6, 0.9, 0.7);
  ember.position.set(0, 0.85, 0.08);
  const hearthLight = new THREE.PointLight('#ff9c47', 1.45, 13, 1.6);
  hearthLight.position.set(0, 1.25, -0.95);
  fireplace.add(log1, log2, ember, hearthLight);

  // 壁炉架顶松枝花环带 + 闪烁小彩灯 + 4 只垂挂圣诞袜 + 大花环！
  const fpGarland = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.34, 0.42), garlandPineMat);
  fpGarland.position.set(0, 4.82, -0.72);
  fireplace.add(fpGarland);
  for (let i = 0; i < 9; i++) {
    addTwinkleBulb(fireplace, -2.75 + i * 0.69, 4.76 - (i % 2) * 0.1, -0.96, i * 0.65 + 1.2);
  }
  const fpStockMats = [redKnitMat, greenKnitMat, creamKnitMat, redKnitMat];
  for (let i = 0; i < 4; i++) {
    const st = createStockingGroup(fpStockMats[i], cuffMat, i % 2 === 0 ? candyMat : undefined, 1.28);
    st.rotation.y = Math.PI;
    st.position.set(-1.95 + i * 1.3, 4.46, -0.92);
    fireplace.add(st);
  }
  const fpWreath = createChristmasWreath(1.18);
  fpWreath.rotation.y = Math.PI;
  fpWreath.position.set(0, 6.85, 0.45);
  fireplace.add(fpWreath);
  group.add(fireplace);

  // 4D. 后左角落高大闪亮的室内卧室圣诞树（x = -10.6, z = 11.8，高 7.6！）+ 树下丰盛礼盒堆
  const roomTree = new THREE.Group();
  roomTree.name = 'BedroomChristmasTree';
  roomTree.position.set(-10.6, floorY, 11.8);

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.72, 1.05, 16), darkOakMat);
  pot.position.y = 0.52;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.5, 10), darkOakMat);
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
  for (let t = 0; t < tiers.length; t++) {
    const [rad, h, y] = tiers[t];
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 14), t % 2 === 0 ? treePineA : treePineB);
    cone.position.y = y;
    cone.castShadow = true;
    roomTree.add(cone);

    // 每层环绕装饰红金圣诞球与暖金灯珠
    const ornCount = Math.max(4, 8 - t);
    for (let k = 0; k < ornCount; k++) {
      const a = (k / ornCount) * Math.PI * 2 + t * 0.55;
      const r = rad * 0.76;
      const oy = y - h * 0.22;
      if (k % 2 === 0) {
        const ball = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 10, 8),
          k % 4 === 0 ? berryOrnMat : goldOrnMat,
        );
        ball.position.set(Math.cos(a) * r, oy, Math.sin(a) * r);
        roomTree.add(ball);
      } else {
        addTwinkleBulb(roomTree, Math.cos(a) * (r + 0.08), oy + 0.14, Math.sin(a) * (r + 0.08), t * 1.3 + k);
      }
    }
  }
  // 树顶金色大星星
  const roomTreeStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({
      color: '#fff4c4',
      emissive: '#ffd25a',
      emissiveIntensity: 1.4,
      roughness: 0.25,
    }),
  );
  roomTreeStar.position.y = 7.35;
  roomTreeStar.scale.set(1, 1.2, 0.45);
  roomTree.add(roomTreeStar);
  group.add(roomTree);

  addBedroomGift(-8.6, 10.6, 1.25, 0.95, 1.15, redKnitMat, goldOrnMat, 0.35);
  addBedroomGift(-9.2, 9.2, 0.95, 0.75, 0.92, plaidMat, goldOrnMat, -0.22);
  addBedroomGift(-11.8, 9.5, 1.1, 0.85, 1.0, greenKnitMat, berryOrnMat, 0.45);

  // 4E. 左侧卧室开放式实木绘本书架（x = -13.15, z = +2.8）+ 4 层清晰敞开的彩色圣诞绘本与架顶串灯！
  const shelf = new THREE.Group();
  shelf.name = 'BedroomBookshelf';
  shelf.position.set(-13.15, floorY, 2.8);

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
  for (let row = 0; row < 4; row++) {
    const shelfY = 1.15 + row * 1.32;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.14, 4.36), oakMat);
    board.position.set(0.02, shelfY, 0);
    shelf.add(board);

    let bz = -1.92;
    for (let b = 0; b < 12; b++) {
      const bw = 0.24 + ((b * 7 + row * 3) % 4) * 0.04;
      const bh = 0.78 + ((b * 5 + row) % 4) * 0.11;
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, bh, bw),
        new THREE.MeshStandardMaterial({ color: bookColors[(b + row * 2) % bookColors.length], roughness: 0.85 }),
      );
      book.position.set(0.12, shelfY + 0.07 + bh / 2, bz);
      book.castShadow = true;
      shelf.add(book);
      bz += bw + 0.04;
      if (bz > 1.92) break;
    }
  }
  const shelfGarland = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 4.5), garlandPineMat);
  shelfGarland.position.set(0.38, 6.48, 0);
  shelf.add(shelfGarland);

  for (let i = 0; i < 8; i++) {
    addTwinkleBulb(shelf, 0.62, 6.42 - Math.sin((i / 7) * Math.PI * 2) * 0.12, -1.9 + i * 0.54, i * 0.8);
  }
  group.add(shelf);

  // 4F. 卧室两侧墙壁上的温馨小红花水彩装裱画框与上方圣诞串灯（满满的个人圣诞小屋归属感！）
  const artTexL = loadWatercolorTexture('/assets/cover/front.webp');
  const artTexR = loadWatercolorTexture('/assets/cover/back.webp');
  textures.push(artTexL, artTexR);

  const buildFramedArt = (tex: THREE.Texture, w: number, h: number): THREE.Group => {
    const fg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, h + 0.34, 0.14), oakMat);
    const matBoard = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.16),
      new THREE.MeshStandardMaterial({ color: '#fbf5e8', roughness: 0.92 }),
    );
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
        addTwinkleBulb(group, wallX - side * 0.08, y - 0.06, z, side * 1.7 + i * 0.55);
      }
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(lineGeo, threadMat));
  }

  // 4G. 桌下与卧室中央暖色编织大圆地毯（地板 y = -4.57）
  const rug = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 7.25, 0.04, 48),
    new THREE.MeshStandardMaterial({ color: '#e6d8c3', roughness: 0.96 }),
  );
  rug.position.set(0, -4.57, 1.2);
  rug.receiveShadow = true;
  const rugTrim = new THREE.Mesh(
    new THREE.RingGeometry(6.35, 6.85, 48),
    new THREE.MeshStandardMaterial({ color: '#b44f4d', roughness: 0.94, side: THREE.DoubleSide }),
  );
  rugTrim.rotation.x = -Math.PI / 2;
  rugTrim.position.set(0, -4.54, 1.2);
  group.add(rug, rugTrim);

  return { group, windowWallExtras, textures, twinkleBulbs };
}
