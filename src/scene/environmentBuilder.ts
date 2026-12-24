import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface FireplaceFlameSlot {
  worldPos: THREE.Vector3;
  width: number;
  height: number;
  phase: number;
}

export interface EnvironmentAssembly {
  root: THREE.Group;
  matchboxHitMesh: THREE.Mesh;
  fireplaceCenterWorld: THREE.Vector3;
  fireplaceFlames: FireplaceFlameSlot[];
  ensureMediaPlaying: () => void;
  update: (time: number) => void;
  dispose: () => void;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    float h = clamp((vWorldPos.y + 4.0) / 18.0, 0.0, 1.0);
    vec3 horizon = vec3(0.088, 0.155, 0.285);
    vec3 mid = vec3(0.032, 0.068, 0.148);
    vec3 zenith = vec3(0.012, 0.025, 0.062);
    vec3 col = mix(horizon, mid, smoothstep(0.0, 0.45, h));
    col = mix(col, zenith, smoothstep(0.35, 1.0, h));

    vec3 dir = normalize(vWorldPos - vec3(0.0, 1.5, 4.0));
    float moon = max(0.0, dot(dir, normalize(vec3(0.28, 0.36, -0.88))));
    col += vec3(0.11, 0.17, 0.28) * pow(moon, 12.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function createStarShape(outerR: number, innerR: number, points = 5): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/**
 * Builds an authentic double-sided 3D origami pleated Swedish Adventsstjärna paper star
 * with crisp central ridge creases, recessed valleys, and sharp radiating tips.
 * Uses -Math.PI/2 start angle so the bottom ray points straight down like the reference photos.
 */
function createOrigamiStarGeometry(
  outerR: number,
  innerR: number,
  points = 7,
  depth = 0.145
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    a: [number, number, number],
    ua: [number, number],
    b: [number, number, number],
    ub: [number, number],
    c: [number, number, number],
    uc: [number, number]
  ) => {
    positions.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
  };

  for (let i = 0; i < points; i++) {
    const tipAngle = (i / points) * Math.PI * 2 - Math.PI / 2;
    const prevValleyAngle = ((i - 0.5) / points) * Math.PI * 2 - Math.PI / 2;
    const nextValleyAngle = ((i + 0.5) / points) * Math.PI * 2 - Math.PI / 2;

    const tip: [number, number, number] = [Math.cos(tipAngle) * outerR, Math.sin(tipAngle) * outerR, 0];
    const vPrev: [number, number, number] = [
      Math.cos(prevValleyAngle) * innerR,
      Math.sin(prevValleyAngle) * innerR,
      -depth * 0.14,
    ];
    const vNext: [number, number, number] = [
      Math.cos(nextValleyAngle) * innerR,
      Math.sin(nextValleyAngle) * innerR,
      -depth * 0.14,
    ];

    const frontApex: [number, number, number] = [0, 0, depth];
    const backApex: [number, number, number] = [0, 0, -depth * 0.85];

    // Front folded paper pair (sharp ridge crease runs from center apex to tip)
    pushTri(frontApex, [0.5, 0.04], vPrev, [0.06, 0.28], tip, [0.5, 0.98]);
    pushTri(frontApex, [0.5, 0.04], tip, [0.5, 0.98], vNext, [0.94, 0.28]);

    // Back folded paper pair so hanging stars remain fully sculptural from every angle
    pushTri(backApex, [0.5, 0.04], tip, [0.5, 0.98], vPrev, [0.06, 0.28]);
    pushTri(backApex, [0.5, 0.04], vNext, [0.94, 0.28], tip, [0.5, 0.98]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates crisp procedural perforated pinhole, mini-star & scroll filigree maps
 * for the 7-point folded paper Adventsstjärna stars (both 'white' and 'warm' variants).
 */
function createAdventsstjarnaTextures(
  variant: 'white' | 'warm',
  maxAniso: number
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const size = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const ectx = emCanvas.getContext('2d')!;

  // Base pleated paper gradient (brightest near center bulb, cooler/softer toward needle tip)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  if (variant === 'white') {
    grad.addColorStop(0, '#fff7e4');
    grad.addColorStop(0.28, '#f6f0e4');
    grad.addColorStop(0.68, '#ebe8e3');
    grad.addColorStop(1, '#dbd8d5');
  } else {
    grad.addColorStop(0, '#fff4cf');
    grad.addColorStop(0.26, '#ffd28e');
    grad.addColorStop(0.62, '#e8a878');
    grad.addColorStop(1, '#c88d72');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle center ridge crease shading for authentic origami paper fold depth
  const ridgeGrad = ctx.createLinearGradient(0, 0, size, 0);
  ridgeGrad.addColorStop(0, 'rgba(0,0,0,0.08)');
  ridgeGrad.addColorStop(0.47, 'rgba(255,255,255,0.06)');
  ridgeGrad.addColorStop(0.5, 'rgba(0,0,0,0.09)');
  ridgeGrad.addColorStop(0.53, 'rgba(255,255,255,0.12)');
  ridgeGrad.addColorStop(1, 'rgba(0,0,0,0.07)');
  ctx.fillStyle = ridgeGrad;
  ctx.fillRect(0, 0, size, size);

  // Emissive base: soft inner core glow fading quickly out along ray
  ectx.fillStyle = variant === 'white' ? '#12100d' : '#24140a';
  ectx.fillRect(0, 0, size, size);
  const coreEm = ectx.createRadialGradient(size * 0.5, size * 0.04, 6, size * 0.5, size * 0.04, size * 0.58);
  coreEm.addColorStop(0, variant === 'white' ? '#fff4d2' : '#ffe6a3');
  coreEm.addColorStop(0.32, variant === 'white' ? '#5e4b2e' : '#b87638');
  coreEm.addColorStop(1, 'rgba(0,0,0,0)');
  ectx.fillStyle = coreEm;
  ectx.fillRect(0, 0, size, size);

  // Delicate scroll filigree arcs along both folded sides
  const drawScrolls = (c: CanvasRenderingContext2D, stroke: string) => {
    c.strokeStyle = stroke;
    c.lineWidth = 2.6;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(size * 0.5 + side * 46, size * 0.14);
      c.bezierCurveTo(
        size * 0.5 + side * 120,
        size * 0.24,
        size * 0.5 + side * 98,
        size * 0.42,
        size * 0.5 + side * 50,
        size * 0.5
      );
      c.bezierCurveTo(
        size * 0.5 + side * 24,
        size * 0.54,
        size * 0.5 + side * 66,
        size * 0.64,
        size * 0.5 + side * 28,
        size * 0.72
      );
      c.stroke();
    }
  };
  drawScrolls(ctx, variant === 'white' ? 'rgba(220,205,175,0.45)' : 'rgba(255,236,195,0.48)');
  drawScrolls(ectx, variant === 'white' ? 'rgba(180,150,95,0.35)' : 'rgba(255,205,120,0.45)');

  // Rows of crisp luminous pinhole dots & tiny 5-point star cutouts matching the references
  const drawTinyStar = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    for (let p = 0; p < 10; p++) {
      const a = (p / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = p % 2 === 0 ? r : r * 0.45;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (p === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
  };

  for (let row = 0; row < 13; row++) {
    const t = 0.08 + row * 0.068;
    const y = t * size;
    const spread = (1 - t * 0.88) * 145;
    const dotR = Math.max(3.2, 8.2 * (1 - t * 0.55));
    const emColor = variant === 'white' ? '#fff7d6' : '#fff4cb';
    const alColor = '#fffdf5';

    for (const side of [-1, 1]) {
      const cxOuter = size * 0.5 + side * spread * 0.62;
      const cxInner = size * 0.5 + side * spread * 0.28;
      if (row % 3 === 1 && row < 10) {
        drawTinyStar(ctx, cxOuter, y, dotR * 1.45, alColor);
        drawTinyStar(ectx, cxOuter, y, dotR * 1.45, emColor);
      } else {
        ctx.fillStyle = alColor;
        ctx.beginPath();
        ctx.arc(cxOuter, y, dotR, 0, Math.PI * 2);
        ctx.fill();
        ectx.fillStyle = emColor;
        ectx.beginPath();
        ectx.arc(cxOuter, y, dotR * 1.08, 0, Math.PI * 2);
        ectx.fill();
      }
      if (row < 10) {
        ctx.fillStyle = alColor;
        ctx.beginPath();
        ctx.arc(cxInner, y + 10, dotR * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ectx.fillStyle = emColor;
        ectx.beginPath();
        ectx.arc(cxInner, y + 10, dotR * 0.8, 0, Math.PI * 2);
        ectx.fill();
      }
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, maxAniso);
  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = Math.min(8, maxAniso);
  return { map, emissiveMap };
}

/**
 * Generates an illuminated champagne-gold openwork filigree lattice & sparkling LED dot map
 * tailored to the UV triangle of createOrigamiStarGeometry (apex at [0.5, 0.04], tip at [0.5, 0.98]).
 */
function createTreeStarFiligreeTexture(maxAniso: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const size = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const ectx = emCanvas.getContext('2d')!;

  // Soft translucent golden glow fill behind filigree (alpha < 1 creates openwork cutout feel)
  ctx.clearRect(0, 0, size, size);
  const bgGrad = ctx.createRadialGradient(size * 0.5, size * 0.16, 12, size * 0.5, size * 0.42, size * 0.6);
  bgGrad.addColorStop(0, 'rgba(255, 250, 224, 0.94)');
  bgGrad.addColorStop(0.32, 'rgba(255, 232, 168, 0.72)');
  bgGrad.addColorStop(0.75, 'rgba(228, 186, 98, 0.46)');
  bgGrad.addColorStop(1, 'rgba(198, 148, 62, 0.32)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  ectx.fillStyle = '#5a411a';
  ectx.fillRect(0, 0, size, size);
  const coreEm = ectx.createRadialGradient(size * 0.5, size * 0.14, 10, size * 0.5, size * 0.38, size * 0.62);
  coreEm.addColorStop(0, '#fffdf0');
  coreEm.addColorStop(0.35, '#ffe59c');
  coreEm.addColorStop(0.72, '#d99e3e');
  coreEm.addColorStop(1, '#9c6c24');
  ectx.fillStyle = coreEm;
  ectx.fillRect(0, 0, size, size);

  // Delicate crisscrossing golden filigree diamond & scroll lattice
  const drawLattice = (target: CanvasRenderingContext2D, stroke: string, width: number) => {
    target.strokeStyle = stroke;
    target.lineWidth = width;
    target.lineCap = 'round';
    target.beginPath();
    const step = 42;
    for (let o = -size; o <= size * 2; o += step) {
      target.moveTo(o, 0);
      target.lineTo(o + size * 0.9, size);
      target.moveTo(o, 0);
      target.lineTo(o - size * 0.9, size);
    }
    target.stroke();

    // Fine interlocking circular filigree rings along central spine
    target.lineWidth = width * 0.8;
    for (let r = 0; r < 6; r++) {
      const cy = 62 + r * 72;
      const rad = Math.max(10, 26 - r * 2.8);
      target.beginPath();
      target.arc(size * 0.5, cy, rad, 0, Math.PI * 2);
      target.stroke();
      if (r < 4) {
        for (const sx of [-1, 1]) {
          target.beginPath();
          target.arc(size * 0.5 + sx * (rad * 1.45), cy + 16, rad * 0.68, 0, Math.PI * 2);
          target.stroke();
        }
      }
    }

    // Crisp outer border & central ridge crease highlights
    target.lineWidth = width * 2.2;
    target.beginPath();
    target.moveTo(size * 0.5, size * 0.04);
    target.lineTo(size * 0.06, size * 0.28);
    target.lineTo(size * 0.5, size * 0.98);
    target.lineTo(size * 0.94, size * 0.28);
    target.closePath();
    target.moveTo(size * 0.5, size * 0.04);
    target.lineTo(size * 0.5, size * 0.98);
    target.stroke();
  };

  drawLattice(ctx, 'rgba(255, 245, 206, 0.96)', 5.2);
  drawLattice(ectx, '#fff7d6', 6.0);

  // Embedded glowing warm-white LED micro-lights scattered across filigree intersections
  let seed = 4242;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 64; i++) {
    const v = 0.08 + rand() * 0.84;
    const halfW = v < 0.28 ? ((v - 0.04) / 0.24) * 0.42 : ((0.98 - v) / 0.7) * 0.42;
    const u = 0.5 + (rand() * 2 - 1) * Math.max(0.03, halfW * 0.88);
    const px = u * size;
    const py = v * size;
    const rr = 3.2 + rand() * 4.5;

    const dg = ectx.createRadialGradient(px, py, 0.4, px, py, rr * 2.2);
    dg.addColorStop(0, '#ffffff');
    dg.addColorStop(0.45, '#fff0b8');
    dg.addColorStop(1, 'rgba(255, 210, 110, 0)');
    ectx.fillStyle = dg;
    ectx.beginPath();
    ectx.arc(px, py, rr * 2.2, 0, Math.PI * 2);
    ectx.fill();

    ctx.fillStyle = 'rgba(255, 255, 244, 0.98)';
    ctx.beginPath();
    ctx.arc(px, py, rr * 0.95, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, maxAniso);

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.flipY = false;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = Math.min(8, maxAniso);

  return { map, emissiveMap };
}

/**
 * Builds an authentic multi-depth Nordic Christmas living & dining room:
 * - Living room floor sits realistically far below at y = -2.25 with oak planks & area rug
 * - Bounded oak dining table top sits at y = 0.0 on four solid legs & apron skirt
 * - Open walkable space separates the dining table from the background living room
 * - Towering floor-to-ceiling stacked-stone fireplace, snow-flocked Christmas tree,
 *   and cozy Scandinavian sofa bench ALL stand grounded on the living room floor (y = -2.25)
 * - Tall timber-framed panoramic window looks out to snowy twilight pines & bokeh lights
 */
export function buildChristmasEnvironment(
  textures: ProceduralTextureSet,
  maxAniso = 4
): EnvironmentAssembly {
  const root = new THREE.Group();
  root.name = 'NordicChristmasInterior';

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const FLOOR_Y = -2.25;
  const WALL_Z = -6.8;

  // --- 1. Twilight Sky Dome ---
  const skyDome = new THREE.Mesh(
    track(new THREE.SphereGeometry(32, 32, 24)),
    track(
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
      })
    )
  );
  root.add(skyDome);

  // --- 2. Real Living Room Floor (y = -2.25) & Cozy Woven Area Rug ---
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x312116,
      roughness: 0.84,
      metalness: 0.04,
    })
  );
  const roomFloor = new THREE.Mesh(
    track(new THREE.PlaneGeometry(26, 22)).rotateX(-Math.PI / 2),
    floorMat
  );
  roomFloor.position.set(0, FLOOR_Y, -1.0);
  roomFloor.receiveShadow = true;
  root.add(roomFloor);

  // Warm cream/charcoal woven Scandinavian living room rug grounding the sofa & hearth
  const rugMat = track(new THREE.MeshStandardMaterial({ color: 0x5c5347, roughness: 0.96 }));
  const rugBorderMat = track(new THREE.MeshStandardMaterial({ color: 0x3b332b, roughness: 0.96 }));
  const rugBase = new THREE.Mesh(track(new THREE.BoxGeometry(10.8, 0.04, 5.4)), rugBorderMat);
  rugBase.position.set(1.2, FLOOR_Y + 0.02, -4.6);
  rugBase.receiveShadow = true;
  root.add(rugBase);
  const rugInner = new THREE.Mesh(track(new THREE.BoxGeometry(10.1, 0.045, 4.7)), rugMat);
  rugInner.position.set(1.2, FLOOR_Y + 0.022, -4.6);
  rugInner.receiveShadow = true;
  root.add(rugInner);

  // --- 3. Real Bounded Oak Dining Table (top surface at y = 0.0, legs down to y = -2.25!) ---
  const tableTopMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.woodAlbedo,
      roughnessMap: textures.woodRoughness,
      bumpMap: textures.woodBump,
      bumpScale: 0.025,
      roughness: 0.58,
      metalness: 0.05,
    })
  );
  const tableFrameMat = track(new THREE.MeshStandardMaterial({ color: 0x332116, roughness: 0.65 }));

  const TABLE_W = 7.4;
  const TABLE_D = 3.9;
  const TABLE_Z = 0.12;
  const TABLE_THICK = 0.22;

  const tableMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(TABLE_W, TABLE_THICK, TABLE_D)),
    tableTopMat
  );
  tableMesh.position.set(0, -TABLE_THICK * 0.5, TABLE_Z);
  tableMesh.castShadow = true;
  tableMesh.receiveShadow = true;
  root.add(tableMesh);

  // Table underside apron skirt
  const apron = new THREE.Mesh(
    track(new THREE.BoxGeometry(TABLE_W - 0.72, 0.26, TABLE_D - 0.72)),
    tableFrameMat
  );
  apron.position.set(0, -TABLE_THICK - 0.13, TABLE_Z);
  root.add(apron);

  // Four solid tapered oak legs reaching down flush to the living room floor
  const legH = Math.abs(FLOOR_Y) - TABLE_THICK;
  for (const lx of [-TABLE_W * 0.5 + 0.5, TABLE_W * 0.5 - 0.5]) {
    for (const lz of [-TABLE_D * 0.5 + 0.45, TABLE_D * 0.5 - 0.45]) {
      const leg = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.14, 0.095, legH, 12)),
        tableFrameMat
      );
      leg.position.set(lx, -TABLE_THICK - legH * 0.5, TABLE_Z + lz);
      leg.castShadow = true;
      root.add(leg);
    }
  }

  // Subtle dark Nordic woven runner sized to the real dining table with folded front/back overhang!
  const runnerMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.linenAlbedo,
      bumpMap: textures.linenBump,
      bumpScale: 0.015,
      roughness: 0.94,
    })
  );
  const runnerTop = new THREE.Mesh(
    track(new THREE.BoxGeometry(3.2, 0.022, TABLE_D + 0.04)),
    runnerMat
  );
  runnerTop.position.set(0, 0.011, TABLE_Z);
  runnerTop.receiveShadow = true;
  root.add(runnerTop);

  // Draped runner overhang flaps over back & front table edges
  for (const edgeSign of [-1, 1]) {
    const flap = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.52, 0.022)), runnerMat);
    flap.position.set(0, -0.25, TABLE_Z + edgeSign * (TABLE_D * 0.5 + 0.018));
    root.add(flap);
  }

  // Soft contact shadow directly under cake stand
  const cakeShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const cakeShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(4.4, 4.4)).rotateX(-Math.PI / 2),
    cakeShadowMat
  );
  cakeShadow.position.set(0, 0.023, 0);
  root.add(cakeShadow);

  // --- 4. Cozy Nordic Room Architecture (Floor-to-Ceiling Walls, Sidewalls & Panoramic Window) ---
  const plasterMat = track(new THREE.MeshStandardMaterial({ color: 0x202733, roughness: 0.92 }));
  const trimWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x3b271b, roughness: 0.58, metalness: 0.04 }));
  const lightWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x5c3e28, roughness: 0.62 }));

  const WALL_H = 10.6;
  const WALL_MID_Y = FLOOR_Y + WALL_H * 0.5;

  // Back wall left & right piers flanking the tall panoramic window
  const leftBackWall = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, WALL_H, 0.45)), plasterMat);
  leftBackWall.position.set(-7.2, WALL_MID_Y, WALL_Z);
  root.add(leftBackWall);

  const rightBackWall = new THREE.Mesh(track(new THREE.BoxGeometry(5.6, WALL_H, 0.45)), plasterMat);
  rightBackWall.position.set(8.6, WALL_MID_Y, WALL_Z);
  root.add(rightBackWall);

  // Side walls framing the living room so orbiting sideways always feels enclosed & cozy
  const leftSideWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, WALL_H, 18.0)), plasterMat);
  leftSideWall.position.set(-8.6, WALL_MID_Y, 1.5);
  root.add(leftSideWall);

  const rightSideWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, WALL_H, 18.0)), plasterMat);
  rightSideWall.position.set(8.6, WALL_MID_Y, 1.5);
  root.add(rightSideWall);

  // Timber ceiling & exposed beams overhead
  const ceiling = new THREE.Mesh(track(new THREE.BoxGeometry(19.0, 0.4, 18.0)), trimWoodMat);
  ceiling.position.set(0, FLOOR_Y + WALL_H - 0.1, 1.5);
  root.add(ceiling);

  // Window wainscot lower wall panel anchored firmly down to living room floor
  const wainscot = new THREE.Mesh(track(new THREE.BoxGeometry(10.6, 1.45, 0.42)), trimWoodMat);
  wainscot.position.set(1.2, FLOOR_Y + 0.725, WALL_Z);
  root.add(wainscot);

  const sill = new THREE.Mesh(track(new THREE.BoxGeometry(10.8, 0.22, 0.62)), trimWoodMat);
  sill.position.set(1.2, FLOOR_Y + 1.5, WALL_Z + 0.14);
  root.add(sill);

  const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(20.0, 2.2, 0.48)), plasterMat);
  lintel.position.set(0, FLOOR_Y + WALL_H - 1.2, WALL_Z);
  root.add(lintel);

  // Window timber frame & muntin grid
  const winBottom = FLOOR_Y + 1.55;
  const winTop = FLOOR_Y + WALL_H - 2.3;
  const winH = winTop - winBottom;
  const winMidY = (winBottom + winTop) * 0.5;
  const vFrameGeo = track(new THREE.BoxGeometry(0.26, winH + 0.2, 0.34));
  const leftFrame = new THREE.Mesh(vFrameGeo, trimWoodMat);
  leftFrame.position.set(-3.8, winMidY, WALL_Z + 0.05);
  root.add(leftFrame);
  const rightFrame = new THREE.Mesh(vFrameGeo, trimWoodMat);
  rightFrame.position.set(5.9, winMidY, WALL_Z + 0.05);
  root.add(rightFrame);
  const topFrame = new THREE.Mesh(track(new THREE.BoxGeometry(10.0, 0.26, 0.34)), trimWoodMat);
  topFrame.position.set(1.05, winTop, WALL_Z + 0.05);
  root.add(topFrame);

  for (const mx of [-0.6, 2.65]) {
    const mullion = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, winH, 0.16)), trimWoodMat);
    mullion.position.set(mx, winMidY, WALL_Z + 0.04);
    root.add(mullion);
  }
  const hMullion = new THREE.Mesh(track(new THREE.BoxGeometry(9.7, 0.14, 0.16)), trimWoodMat);
  hMullion.position.set(1.05, winBottom + winH * 0.58, WALL_Z + 0.04);
  root.add(hMullion);

  // Frosted winter edge glass pane
  const glassPane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(9.7, winH)),
    track(
      new THREE.MeshBasicMaterial({
        map: textures.frostGlass,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    )
  );
  glassPane.position.set(1.05, winMidY, WALL_Z - 0.05);
  root.add(glassPane);

  // --- 5. Towering Floor-to-Ceiling Stacked-Stone Fireplace (grounded on FLOOR_Y = -2.25!) ---
  const hearthGroup = new THREE.Group();
  hearthGroup.name = 'NordicStoneFireplace';
  hearthGroup.position.set(-5.25, FLOOR_Y, -4.35);
  hearthGroup.rotation.y = 0.52;
  hearthGroup.scale.setScalar(1.32);

  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.stoneWallAlbedo,
      bumpMap: textures.stoneWallBump,
      bumpScale: 0.06,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const darkFireboxMat = track(new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.96 }));
  const castIronMat = track(new THREE.MeshStandardMaterial({ color: 0x222022, metalness: 0.65, roughness: 0.45 }));

  // Raised stone hearth bench resting directly on the floor
  const bench = new THREE.Mesh(track(new THREE.BoxGeometry(3.45, 0.52, 1.85)), stoneMat);
  bench.position.set(0, 0.26, 0.28);
  bench.receiveShadow = true;
  bench.castShadow = true;
  hearthGroup.add(bench);

  // Stone piers flanking firebox
  const leftPier = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 2.05, 1.15)), stoneMat);
  leftPier.position.set(-1.18, 1.54, -0.06);
  hearthGroup.add(leftPier);

  const rightPier = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 2.05, 1.15)), stoneMat);
  rightPier.position.set(1.18, 1.54, -0.06);
  hearthGroup.add(rightPier);

  // Tall chimney breast rising all the way up to the living room ceiling
  const upperChimney = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 5.4, 1.1)), stoneMat);
  upperChimney.position.set(0, 5.25, -0.08);
  hearthGroup.add(upperChimney);

  // Dark recessed firebox interior
  const fbBack = new THREE.Mesh(track(new THREE.BoxGeometry(1.64, 2.05, 0.18)), darkFireboxMat);
  fbBack.position.set(0, 1.54, -0.45);
  hearthGroup.add(fbBack);
  const fbSideL = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 2.05, 0.85)), darkFireboxMat);
  fbSideL.position.set(-0.78, 1.54, -0.08);
  hearthGroup.add(fbSideL);
  const fbSideR = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 2.05, 0.85)), darkFireboxMat);
  fbSideR.position.set(0.78, 1.54, -0.08);
  hearthGroup.add(fbSideR);

  // Cast-iron firebox rim frame
  const ironTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.72, 0.12, 0.12)), castIronMat);
  ironTop.position.set(0, 2.48, 0.44);
  hearthGroup.add(ironTop);
  for (const sx of [-0.8, 0.8]) {
    const ironPost = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 1.98, 0.12)), castIronMat);
    ironPost.position.set(sx, 1.5, 0.44);
    hearthGroup.add(ironPost);
  }

  // Heavy rough-hewn oak mantel beam
  const mantel = new THREE.Mesh(track(new THREE.BoxGeometry(3.68, 0.28, 0.72)), lightWoodMat);
  mantel.position.set(0, 2.7, 0.34);
  hearthGroup.add(mantel);

  // Glowing ember coal bed & burning oak/birch logs
  const emberMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.emberBed,
      emissiveMap: textures.emberBed,
      emissive: new THREE.Color(0xff6b1c),
      emissiveIntensity: 1.8,
      roughness: 0.92,
    })
  );
  const coalBed = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 0.12, 0.72)), emberMat);
  coalBed.position.set(0, 0.58, -0.04);
  hearthGroup.add(coalBed);

  const barkMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2619, roughness: 0.94 }));
  const birchMat = track(new THREE.MeshStandardMaterial({ color: 0xc8baa4, roughness: 0.86 }));
  const charLogMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x201510,
      emissive: new THREE.Color(0xff5212),
      emissiveIntensity: 0.34,
      roughness: 0.95,
    })
  );

  const logDefs: [number, number, number, number, number, number, THREE.Material][] = [
    [-0.18, 0.74, -0.05, 0.12, 0.22, 1.2, charLogMat],
    [0.16, 0.76, -0.02, -0.15, -0.25, -1.1, barkMat],
    [0.0, 0.92, -0.1, 0.26, 0.08, 0.85, charLogMat],
  ];
  for (const [lx, ly, lz, rx, ry, rz, mat] of logDefs) {
    const log = new THREE.Mesh(track(new THREE.CylinderGeometry(0.115, 0.13, 0.96, 10)), mat);
    log.position.set(lx, ly, lz);
    log.rotation.set(rx, ry, rz);
    hearthGroup.add(log);
  }

  const hearthGlowMat = track(
    new THREE.SpriteMaterial({
      map: textures.glowSprite,
      color: 0xff8d2e,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const hearthGlow = new THREE.Sprite(hearthGlowMat);
  hearthGlow.position.set(0, 1.32, 0.08);
  hearthGlow.scale.set(2.4, 1.85, 1);
  hearthGroup.add(hearthGlow);

  // Stacked firewood beside right stone bench edge
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3 - row; col++) {
      const fLog = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.095, 0.1, 0.62, 8)).rotateX(Math.PI / 2),
        (row + col) % 2 === 0 ? birchMat : barkMat
      );
      fLog.position.set(1.12 + col * 0.2 + row * 0.1, 0.62 + row * 0.16, 0.68);
      hearthGroup.add(fLog);
    }
  }

  // Shared perforated 7-pointed origami Adventsstjärna paper star textures
  const whiteStarTex = createAdventsstjarnaTextures('white', maxAniso);
  track(whiteStarTex.map);
  track(whiteStarTex.emissiveMap);
  const warmStarTex = createAdventsstjarnaTextures('warm', maxAniso);
  track(warmStarTex.map);
  track(warmStarTex.emissiveMap);

  // Iconic Nordic white 7-pointed origami pleated wall star above mantel with shimmering LED glitter outline
  const WALL_STAR_OUT_R = 0.9;
  const WALL_STAR_IN_R = 0.38;
  const WALL_STAR_POINTS = 7;
  const WALL_STAR_DEPTH = 0.21;
  const wallStar = new THREE.Mesh(
    track(createOrigamiStarGeometry(WALL_STAR_OUT_R, WALL_STAR_IN_R, WALL_STAR_POINTS, WALL_STAR_DEPTH)),
    track(
      new THREE.MeshStandardMaterial({
        map: whiteStarTex.map,
        emissiveMap: whiteStarTex.emissiveMap,
        emissive: new THREE.Color(0xffe5ae),
        emissiveIntensity: 0.72,
        roughness: 0.74,
        metalness: 0.02,
      })
    )
  );
  wallStar.position.set(0, 3.85, 0.5);
  hearthGroup.add(wallStar);

  // Soft warm backlit aura behind the 7-point star on the stone chimney
  const starBackHaloMat = track(
    new THREE.SpriteMaterial({
      map: textures.glowSprite,
      color: 0xffd584,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const starBackHalo = new THREE.Sprite(starBackHaloMat);
  starBackHalo.position.set(0, 3.85, 0.47);
  starBackHalo.scale.set(2.85, 2.85, 1);
  hearthGroup.add(starBackHalo);

  // Continuous LED fairy-light bulbs & glittering diamond motes outlining all 14 edges of the 7-point star
  const starGlitterItems: {
    sprite: THREE.Sprite;
    baseOpacity: number;
    baseScale: number;
    phase: number;
    speed: number;
  }[] = [];
  const starGlitterMotes: { mesh: THREE.Mesh; phase: number; speed: number }[] = [];
  const starLedWireMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd4b262, metalness: 0.78, roughness: 0.28 })
  );
  const starLedBulbGeo = track(new THREE.SphereGeometry(0.019, 8, 8));
  const starWireJointGeo = track(new THREE.SphereGeometry(0.014, 8, 8));
  const starLedWarmMat = track(new THREE.MeshBasicMaterial({ color: 0xfff7dc }));
  const starLedGoldMat = track(new THREE.MeshBasicMaterial({ color: 0xffcf6a }));
  const starMoteGeo = track(new THREE.OctahedronGeometry(0.022, 0));
  const starMoteMat = track(
    new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: 0.92 })
  );

  const starPts: THREE.Vector3[] = [];
  const totalVerts = WALL_STAR_POINTS * 2;
  const starOutlineR_out = WALL_STAR_OUT_R + 0.02;
  const starOutlineR_in = WALL_STAR_IN_R + 0.018;
  for (let i = 0; i < totalVerts; i++) {
    const a = (i / totalVerts) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? starOutlineR_out : starOutlineR_in;
    starPts.push(new THREE.Vector3(Math.cos(a) * r, 3.85 + Math.sin(a) * r, 0.51));
  }
  // Crisp straight gold wire segments hugging every edge with zero curving overshoot
  for (let e = 0; e < totalVerts; e++) {
    const segCurve = new THREE.LineCurve3(starPts[e], starPts[(e + 1) % totalVerts]);
    hearthGroup.add(
      new THREE.Mesh(track(new THREE.TubeGeometry(segCurve, 2, 0.013, 6, false)), starLedWireMat)
    );
    const joint = new THREE.Mesh(starWireJointGeo, starLedWireMat);
    joint.position.copy(starPts[e]);
    hearthGroup.add(joint);
  }

  let ledIdx = 0;
  for (let e = 0; e < totalVerts; e++) {
    const a = starPts[e];
    const b = starPts[(e + 1) % totalVerts];
    const segSteps = 3;
    for (let s = 0; s < segSteps; s++) {
      const t = s / segSteps;
      const px = THREE.MathUtils.lerp(a.x, b.x, t);
      const py = THREE.MathUtils.lerp(a.y, b.y, t);
      const pz = 0.525 + (ledIdx % 2) * 0.01;
      const isTip = s === 0 && e % 2 === 0;

      const bulb = new THREE.Mesh(
        starLedBulbGeo,
        isTip || ledIdx % 3 === 0 ? starLedWarmMat : starLedGoldMat
      );
      bulb.position.set(px, py, pz);
      bulb.scale.setScalar(isTip ? 1.22 : 0.92);
      hearthGroup.add(bulb);

      const gMat = track(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: isTip ? 0xfff2c6 : ledIdx % 2 === 0 ? 0xffcc64 : 0xffe8b0,
          transparent: true,
          opacity: isTip ? 0.92 : 0.64,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      const sp = new THREE.Sprite(gMat);
      sp.position.set(px, py, pz + 0.016);
      const baseScale = isTip ? 0.34 : 0.2;
      sp.scale.set(baseScale, baseScale, 1);
      hearthGroup.add(sp);
      starGlitterItems.push({
        sprite: sp,
        baseOpacity: isTip ? 0.94 : 0.66,
        baseScale,
        phase: ledIdx * 0.87,
        speed: 2.9 + (ledIdx % 5) * 0.85,
      });

      // Scattered diamond glitter motes floating outside alternate LEDs & every tip
      if (isTip || ledIdx % 2 === 0) {
        const dx = px;
        const dy = py - 3.85;
        const len = Math.max(0.01, Math.hypot(dx, dy));
        const off = isTip ? 0.085 : 0.06 + (ledIdx % 3) * 0.03;
        const mote = new THREE.Mesh(starMoteGeo, starMoteMat);
        mote.position.set(px + (dx / len) * off, py + (dy / len) * off, pz + 0.014);
        mote.scale.setScalar(isTip ? 1.0 : 0.62 + (ledIdx % 3) * 0.24);
        hearthGroup.add(mote);
        starGlitterMotes.push({
          mesh: mote,
          phase: ledIdx * 1.37,
          speed: 3.6 + (ledIdx % 4) * 1.1,
        });
      }
      ledIdx++;
    }
  }

  // Sculpted knitted Christmas stocking hanging cleanly from a brass mantel hook (zero clipping!)
  const stockingGroup = new THREE.Group();
  stockingGroup.position.set(-1.18, 2.54, 0.72);
  stockingGroup.rotation.z = -0.06;

  const hookMat = track(new THREE.MeshStandardMaterial({ color: 0xc99c4a, metalness: 0.9, roughness: 0.25 }));
  const hook = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.2, 0.1)), hookMat);
  hook.position.set(0, 0.08, -0.04);
  stockingGroup.add(hook);

  const stockingShape = new THREE.Shape();
  stockingShape.moveTo(-0.1, 0.0);
  stockingShape.lineTo(0.1, 0.0);
  stockingShape.lineTo(0.12, -0.34);
  stockingShape.quadraticCurveTo(0.13, -0.44, 0.24, -0.48);
  stockingShape.quadraticCurveTo(0.35, -0.52, 0.34, -0.61);
  stockingShape.quadraticCurveTo(0.32, -0.69, 0.18, -0.68);
  stockingShape.lineTo(-0.04, -0.65);
  stockingShape.quadraticCurveTo(-0.15, -0.62, -0.14, -0.46);
  stockingShape.lineTo(-0.1, 0.0);

  const crimsonWoolMat = track(new THREE.MeshStandardMaterial({ color: 0x9b2426, roughness: 0.94 }));
  const creamWoolMat = track(new THREE.MeshStandardMaterial({ color: 0xf1e8d9, roughness: 0.95 }));

  const stockingBody = new THREE.Mesh(
    track(
      new THREE.ExtrudeGeometry(stockingShape, {
        depth: 0.09,
        bevelEnabled: true,
        bevelThickness: 0.045,
        bevelSize: 0.032,
        bevelSegments: 4,
      })
    ),
    crimsonWoolMat
  );
  stockingBody.position.z = -0.045;
  stockingGroup.add(stockingBody);

  const cuffMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.16, 0.2)), creamWoolMat);
  cuffMesh.position.set(0.0, -0.03, 0.0);
  stockingGroup.add(cuffMesh);

  const toeCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.105, 12, 10)), creamWoolMat);
  toeCap.scale.set(0.85, 0.95, 0.92);
  toeCap.position.set(0.27, -0.585, 0.0);
  stockingGroup.add(toeCap);

  hearthGroup.add(stockingGroup);

  // Glowing pillar votives along mantel
  const votiveGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xffe09c }));
  const bokehItems: { sprite: THREE.Sprite; baseOpacity: number; phase: number; speed: number }[] = [];
  for (const vx of [-1.38, -1.05, -0.72, 0.62, 1.05, 1.38]) {
    const cup = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.065, 0.055, 0.14, 12)),
      track(new THREE.MeshStandardMaterial({ color: 0xe6dac5, roughness: 0.55 }))
    );
    cup.position.set(vx, 2.91, 0.5);
    hearthGroup.add(cup);
    const vf = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 8, 8)), votiveGlowMat);
    vf.position.set(vx, 3.01, 0.5);
    hearthGroup.add(vf);

    const vgMat = track(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: 0xffbc58,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const vgs = new THREE.Sprite(vgMat);
    vgs.position.set(vx, 3.02, 0.5);
    vgs.scale.set(0.45, 0.45, 1);
    hearthGroup.add(vgs);
    bokehItems.push({ sprite: vgs, baseOpacity: 0.48, phase: vx * 3.1, speed: 3.4 });
  }

  root.add(hearthGroup);
  hearthGroup.updateMatrixWorld(true);

  const fireplaceCenterWorld = new THREE.Vector3(0, 1.35, 0.06);
  hearthGroup.localToWorld(fireplaceCenterWorld);

  const localFlameDefs: [number, number, number, number, number, number][] = [
    [-0.32, 0.84, 0.02, 0.72, 1.42, 1.1],
    [-0.08, 0.86, 0.06, 0.92, 1.78, 2.7],
    [0.14, 0.85, 0.03, 0.82, 1.62, 4.3],
    [0.34, 0.82, -0.02, 0.62, 1.24, 6.2],
    [0.02, 0.92, -0.08, 0.76, 1.54, 8.1],
  ];
  const fireplaceFlames: FireplaceFlameSlot[] = localFlameDefs.map(([x, y, z, w, h, ph]) => {
    const wp = new THREE.Vector3(x, y, z);
    hearthGroup.localToWorld(wp);
    return { worldPos: wp, width: w, height: h, phase: ph };
  });

  // --- 6. Towering Snow-Flocked Scandinavian Christmas Tree (grounded on FLOOR_Y = -2.25, right side balancing fireplace + TV!) ---
  const treeGroup = new THREE.Group();
  treeGroup.name = 'NordicChristmasTree';
  treeGroup.position.set(4.35, FLOOR_Y, -3.45);
  treeGroup.scale.setScalar(1.04);

  const baubleRedMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0xb02224, metalness: 0.45, roughness: 0.18, clearcoat: 0.9 })
  );
  const baubleGoldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdcb45c, metalness: 0.88, roughness: 0.22 })
  );
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.92 }));
  const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.24, 1.0, 10)), trunkMat);
  trunk.position.y = 0.45;
  treeGroup.add(trunk);

  const makeBranchTierGeo = (radius: number, height: number, points = 12, dark = false): THREE.BufferGeometry => {
    const geo = new THREE.ConeGeometry(radius, height, points * 2, 4);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const deepGreen = new THREE.Color(dark ? 0x0f2a1d : 0x183d2a);
    const frostTip = new THREE.Color(0xaec0d0);
    const tmp = new THREE.Color();

    for (let v = 0; v < pos.count; v++) {
      const y = pos.getY(v);
      const x = pos.getX(v);
      const z = pos.getZ(v);
      const r = Math.hypot(x, z);
      const heightFrac = (y + height * 0.5) / height;
      const bottomFactor = Math.max(0, 1 - heightFrac);

      let isOuterTip = false;
      if (r >= 0.01) {
        const ang = Math.atan2(z, x);
        isOuterTip = Math.sin(ang * points) > 0;
        const scale = isOuterTip ? 1.0 + 0.2 * bottomFactor : 0.72 + 0.08 * (1 - bottomFactor);
        const droop = isOuterTip ? -0.14 * bottomFactor * bottomFactor : 0.02;
        pos.setXYZ(v, x * scale, y + droop, z * scale);
      }

      const tipMask = isOuterTip ? 0.5 * (1 - Math.abs(heightFrac - 0.35)) : 0.06;
      const snowAmount = Math.max(0, Math.min(0.6, tipMask + heightFrac * 0.14 - 0.18));
      tmp.copy(deepGreen).lerp(frostTip, snowAmount);
      colors[v * 3] = tmp.r;
      colors[v * 3 + 1] = tmp.g;
      colors[v * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  };

  const spruceFlockedMat = track(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
  );

  for (let i = 0; i < 9; i++) {
    const f = i / 8;
    const radius = 1.62 * (1 - f * 0.78);
    const h = 1.1 - f * 0.24;
    const ty = 0.85 + i * 0.52;
    const cone = new THREE.Mesh(
      track(makeBranchTierGeo(radius, h, 10 + (i % 3), i % 2 === 0)),
      spruceFlockedMat
    );
    cone.position.y = ty;
    cone.rotation.y = i * 0.62;
    treeGroup.add(cone);
  }

  // --- Refined Christmas Tree Decorations (matching reference photo!) ---
  const velvetRedMat = track(
    new THREE.MeshStandardMaterial({ color: 0x9b111a, roughness: 0.82, metalness: 0.06 })
  );
  const icicleRedMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xb8101c,
      metalness: 0.78,
      roughness: 0.14,
      clearcoat: 1.0,
    })
  );
  const clearGlobeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4f8ff,
      transparent: true,
      opacity: 0.36,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 1.0,
      depthWrite: false,
    })
  );
  const bellGoldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd9b154, metalness: 0.92, roughness: 0.22 })
  );
  const pineconeMat = track(
    new THREE.MeshStandardMaterial({ color: 0x8f6b3e, metalness: 0.25, roughness: 0.68 })
  );
  const hollyLeafMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1d4b2a, roughness: 0.62 })
  );
  const plushCreamMat = track(new THREE.MeshStandardMaterial({ color: 0xe6d4b8, roughness: 0.94 }));
  const feltRedMat = track(new THREE.MeshStandardMaterial({ color: 0xb81a24, roughness: 0.94 }));
  const laceCreamMat = track(new THREE.MeshStandardMaterial({ color: 0xf2ebe0, roughness: 0.96 }));
  const fairyCoreMat = track(new THREE.MeshBasicMaterial({ color: 0xffe8b0 }));

  // 1. Shining 5-Point Illuminated Golden Filigree Star Topper (matching reference photo!)
  const treeStarGroup = new THREE.Group();
  treeStarGroup.name = 'TreeTopShiningStar';
  treeStarGroup.position.set(0, 5.44, 0.04);
  treeStarGroup.rotation.y = -0.35;

  const topperGoldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4d88c,
      metalness: 0.92,
      roughness: 0.16,
      emissive: 0xffc858,
      emissiveIntensity: 0.52,
    })
  );

  // Tapered coiled champagne-gold wire finial stem emerging cleanly from spruce crown
  const coilPts: THREE.Vector3[] = [];
  const coilTurns = 5.5;
  const coilSteps = 56;
  for (let i = 0; i <= coilSteps; i++) {
    const t = i / coilSteps;
    const ang = t * Math.PI * 2 * coilTurns;
    const rad = 0.095 * (1 - t * 0.42);
    coilPts.push(new THREE.Vector3(Math.cos(ang) * rad, -0.26 + t * 0.48, Math.sin(ang) * rad));
  }
  const coilStem = new THREE.Mesh(
    track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 64, 0.014, 8, false)),
    topperGoldMat
  );
  treeStarGroup.add(coilStem);

  // Central gold post & collar socket seated neatly into the bottom inner valley of the star
  const stemPost = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.022, 0.032, 0.56, 12)),
    topperGoldMat
  );
  stemPost.position.y = 0.06;
  treeStarGroup.add(stemPost);
  const stemCollar = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.056, 0.015, 8, 16)).rotateX(Math.PI / 2),
    topperGoldMat
  );
  stemCollar.position.y = 0.34;
  treeStarGroup.add(stemCollar);

  // 5-Pointed faceted filigree star (top point straight UP!)
  const TOP_STAR_Y = 0.6;
  const TOP_STAR_OUT = 0.66;
  const TOP_STAR_IN = 0.25;
  const TOP_STAR_DEPTH = 0.145;

  const topperFiligreeTex = createTreeStarFiligreeTexture(maxAniso);
  track(topperFiligreeTex.map);
  track(topperFiligreeTex.emissiveMap);

  const topperStarBodyMat = track(
    new THREE.MeshStandardMaterial({
      map: topperFiligreeTex.map,
      emissive: new THREE.Color(0xffe6a0),
      emissiveMap: topperFiligreeTex.emissiveMap,
      emissiveIntensity: 2.35,
      roughness: 0.24,
      metalness: 0.45,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
    })
  );

  const starHead = new THREE.Group();
  starHead.position.set(0, TOP_STAR_Y, 0);
  // Rotate by PI so the bottom ray (-PI/2) flips straight UP (+PI/2)
  starHead.rotation.z = Math.PI;

  const topperStarGeo = track(createOrigamiStarGeometry(TOP_STAR_OUT, TOP_STAR_IN, 5, TOP_STAR_DEPTH));
  const topperStarMesh = new THREE.Mesh(topperStarGeo, topperStarBodyMat);
  starHead.add(topperStarMesh);

  // Sculpted 3D metallic gold outer rim wire, inner ridge ribs & vertex beads
  const tipPts: THREE.Vector3[] = [];
  const valleyPts: THREE.Vector3[] = [];
  const rimPts: THREE.Vector3[] = [];
  for (let i = 0; i < 5; i++) {
    const tA = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const vA = ((i + 0.5) / 5) * Math.PI * 2 - Math.PI / 2;
    const tipV = new THREE.Vector3(Math.cos(tA) * TOP_STAR_OUT, Math.sin(tA) * TOP_STAR_OUT, 0);
    const valV = new THREE.Vector3(
      Math.cos(vA) * TOP_STAR_IN,
      Math.sin(vA) * TOP_STAR_IN,
      -TOP_STAR_DEPTH * 0.14
    );
    tipPts.push(tipV);
    valleyPts.push(valV);
    rimPts.push(tipV, valV);
  }
  const rimCurve = new THREE.CatmullRomCurve3(rimPts, true, 'catmullrom', 0.0);
  const rimTube = new THREE.Mesh(track(new THREE.TubeGeometry(rimCurve, 80, 0.017, 7, true)), topperGoldMat);
  starHead.add(rimTube);

  // Front & back metallic ridge ribs converging to each apex
  const ribFrontApex = new THREE.Vector3(0, 0, TOP_STAR_DEPTH);
  const ribBackApex = new THREE.Vector3(0, 0, -TOP_STAR_DEPTH * 0.85);
  const tipBeadGeo = track(new THREE.SphereGeometry(0.026, 8, 8));
  const tipBeadMat = track(new THREE.MeshBasicMaterial({ color: 0xfff8dc }));
  for (let i = 0; i < 5; i++) {
    const fCurve = new THREE.LineCurve3(ribFrontApex, tipPts[i]);
    const bCurve = new THREE.LineCurve3(ribBackApex, tipPts[i]);
    starHead.add(new THREE.Mesh(track(new THREE.TubeGeometry(fCurve, 4, 0.01, 6, false)), topperGoldMat));
    starHead.add(new THREE.Mesh(track(new THREE.TubeGeometry(bCurve, 4, 0.01, 6, false)), topperGoldMat));
    const bead = new THREE.Mesh(tipBeadGeo, tipBeadMat);
    bead.position.copy(tipPts[i]);
    starHead.add(bead);
  }

  // Animated twinkling LED sparkle sprites around the 5 tips, 5 valleys & core
  const addTopperGlint = (pos: THREE.Vector3, baseScale: number, baseOpacity: number, speed: number, phase: number, color: number) => {
    const mat = track(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color,
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const sp = new THREE.Sprite(mat);
    sp.position.copy(pos);
    sp.scale.set(baseScale, baseScale, 1);
    starHead.add(sp);
    starGlitterItems.push({ sprite: sp, baseOpacity, baseScale, phase, speed });
  };

  for (let i = 0; i < 5; i++) {
    const tPos = tipPts[i].clone().add(new THREE.Vector3(0, 0, 0.05));
    addTopperGlint(tPos, 0.34, 0.92, 3.2 + (i % 3) * 0.7, i * 1.37, 0xfff7d6);
    const midPos = tipPts[i].clone().multiplyScalar(0.55).add(new THREE.Vector3(0, 0, 0.095));
    addTopperGlint(midPos, 0.24, 0.85, 4.1 + (i % 2) * 0.9, i * 2.1 + 0.5, 0xffebb0);
    const vPos = valleyPts[i].clone().add(new THREE.Vector3(0, 0, 0.06));
    addTopperGlint(vPos, 0.22, 0.78, 3.8 + (i % 3) * 0.6, i * 1.9 + 0.9, 0xffe296);
  }

  // Bright warm-white inner star core + broad soft golden halo blooming behind the topper
  const starCoreGlow = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: 0xfff5cf,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );
  starCoreGlow.position.set(0, 0, 0.16);
  starCoreGlow.scale.set(1.05, 1.05, 1);
  starHead.add(starCoreGlow);
  bokehItems.push({ sprite: starCoreGlow, baseOpacity: 0.95, phase: 0.3, speed: 2.0 });

  const starOuterHalo = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: 0xffcf72,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );
  starOuterHalo.position.set(0, 0, -0.06);
  starOuterHalo.scale.set(2.35, 2.35, 1);
  starHead.add(starOuterHalo);
  bokehItems.push({ sprite: starOuterHalo, baseOpacity: 0.58, phase: 1.1, speed: 1.4 });

  treeStarGroup.add(starHead);
  treeGroup.add(treeStarGroup);

  // 2. Golden Pinecones & Holly Berry Crown Cluster tucked just below the topper
  for (const [px, py, pz, ry] of [
    [-0.18, 4.78, 0.34, 0.3],
    [0.2, 4.82, 0.3, -0.4],
    [0.02, 4.62, 0.42, 0.0],
    [-0.56, 3.02, 0.86, 0.5],
    [0.64, 2.38, 0.98, -0.45],
  ] as [number, number, number, number][]) {
    const pc = new THREE.Group();
    pc.position.set(px, py, pz);
    pc.rotation.set(0.35, ry, 0.2);
    const cone = new THREE.Mesh(track(new THREE.ConeGeometry(0.105, 0.24, 9)), pineconeMat);
    cone.scale.set(1.0, 1.0, 0.9);
    pc.add(cone);
    const cap = new THREE.Mesh(track(new THREE.SphereGeometry(0.08, 8, 6)), baubleGoldMat);
    cap.position.y = -0.06;
    cap.scale.set(1.15, 0.75, 1.15);
    pc.add(cap);
    treeGroup.add(pc);
  }

  // 3. Slender Glossy Red Metallic Icicle / Teardrop Finials dangling from lower & middle tips
  const iciclePts = [
    new THREE.Vector2(0.0, -0.34),
    new THREE.Vector2(0.022, -0.18),
    new THREE.Vector2(0.062, -0.02),
    new THREE.Vector2(0.056, 0.08),
    new THREE.Vector2(0.024, 0.2),
    new THREE.Vector2(0.012, 0.27),
  ];
  const icicleGeo = track(new THREE.LatheGeometry(iciclePts, 14));
  const icicleCoords: [number, number, number][] = [
    [-1.48, 0.82, 0.76],
    [1.42, 0.8, 0.82],
    [0.12, 0.76, 1.56],
    [-0.92, 0.82, 1.24],
    [0.98, 0.8, 1.18],
    [-0.58, 2.55, 1.04],
    [0.64, 2.48, 1.0],
    [-1.08, 1.65, 0.96],
    [1.12, 1.68, 0.92],
    [0.24, 3.65, 0.68],
  ];
  for (const [ix, iy, iz] of icicleCoords) {
    const ic = new THREE.Mesh(icicleGeo, icicleRedMat);
    ic.position.set(ix, iy - 0.16, iz);
    treeGroup.add(ic);
  }

  // 4. Clear Shimmering Glass Globe Baubles with warm glowing fairy-light dots inside!
  const clearGlobeGeo = track(new THREE.SphereGeometry(0.185, 18, 14));
  const globeCapGeo = track(new THREE.CylinderGeometry(0.036, 0.044, 0.05, 10));
  const globeDotGeo = track(new THREE.SphereGeometry(0.034, 8, 8));
  const globeCoords: [number, number, number, number][] = [
    [-0.64, 1.48, 1.22, 1.08],
    [0.72, 1.24, 1.18, 1.04],
    [-0.22, 2.86, 0.92, 0.96],
    [0.54, 3.22, 0.82, 0.9],
    [-0.96, 2.38, 0.94, 0.92],
    [0.92, 2.15, 0.98, 0.94],
    [0.08, 1.88, 1.24, 1.0],
    [-1.24, 1.12, 0.92, 0.95],
    [1.22, 1.18, 0.88, 0.95],
    [-0.42, 3.92, 0.56, 0.78],
  ];
  for (let i = 0; i < globeCoords.length; i++) {
    const [gx, gy, gz, sc] = globeCoords[i];
    const gg = new THREE.Group();
    gg.position.set(gx, gy, gz);
    gg.scale.setScalar(sc);
    const sphere = new THREE.Mesh(clearGlobeGeo, clearGlobeMat);
    sphere.renderOrder = 2;
    gg.add(sphere);
    const cap = new THREE.Mesh(globeCapGeo, bellGoldMat);
    cap.position.y = 0.19;
    gg.add(cap);
    const dot = new THREE.Mesh(globeDotGeo, fairyCoreMat);
    dot.position.set(0.02, -0.02, 0.01);
    gg.add(dot);
    const gl = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: 0xffd584,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    gl.scale.set(0.42, 0.42, 1);
    gg.add(gl);
    bokehItems.push({ sprite: gl, baseOpacity: 0.48, phase: i * 1.3, speed: 1.9 });
    treeGroup.add(gg);
  }

  // 5. Golden Jingle Bells + Red Satin Mini-Bows & Holly Sprigs
  const bellGeo = track(new THREE.SphereGeometry(0.068, 12, 10));
  for (let b = 0; b < 18; b++) {
    const f = b / 18;
    const ang = b * 2.15 + 0.4;
    const r = 1.54 * (1 - f * 0.82) + 0.06;
    const bx = Math.cos(ang) * r;
    const by = 0.82 + f * 3.85;
    const bz = Math.sin(ang) * r;
    const bell = new THREE.Mesh(bellGeo, bellGoldMat);
    bell.position.set(bx, by, bz);
    treeGroup.add(bell);

    // Every third ornament gets a cute red mini-bow accent
    if (b % 3 === 1) {
      const mb = new THREE.Group();
      mb.position.set(bx * 0.99, by + 0.08, bz * 0.99);
      mb.lookAt(bx * 2, by + 0.08, bz * 2);
      for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(track(new THREE.ConeGeometry(0.055, 0.1, 8)), velvetRedMat);
        wing.rotation.z = sx * (Math.PI / 2);
        wing.position.x = sx * 0.052;
        mb.add(wing);
      }
      const knot = new THREE.Mesh(track(new THREE.SphereGeometry(0.028, 8, 8)), velvetRedMat);
      mb.add(knot);
      treeGroup.add(mb);
    }
  }

  // 6. Adorable Plush Cream Reindeer/Teddy Ornament peeking out front-center-upper!
  const plushOrn = new THREE.Group();
  plushOrn.position.set(0.08, 3.38, 0.86);
  plushOrn.rotation.y = -0.25;
  const pBody = new THREE.Mesh(track(new THREE.SphereGeometry(0.145, 12, 10)), plushCreamMat);
  pBody.scale.set(0.95, 1.15, 0.85);
  plushOrn.add(pBody);
  const pHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.12, 12, 10)), plushCreamMat);
  pHead.position.set(0, 0.2, 0.02);
  plushOrn.add(pHead);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(track(new THREE.SphereGeometry(0.048, 8, 8)), plushCreamMat);
    ear.position.set(sx * 0.11, 0.29, 0.0);
    ear.scale.set(1.2, 0.72, 0.7);
    plushOrn.add(ear);
  }
  const pHat = new THREE.Mesh(track(new THREE.ConeGeometry(0.11, 0.2, 10)), feltRedMat);
  pHat.position.set(0.03, 0.34, 0.0);
  pHat.rotation.z = -0.25;
  plushOrn.add(pHat);
  const pNose = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 8, 8)), feltRedMat);
  pNose.position.set(0, 0.19, 0.13);
  plushOrn.add(pNose);
  const pScarf = new THREE.Mesh(track(new THREE.TorusGeometry(0.1, 0.028, 8, 12)), hollyLeafMat);
  pScarf.rotation.x = Math.PI / 2;
  pScarf.position.set(0, 0.1, 0.02);
  plushOrn.add(pScarf);
  treeGroup.add(plushOrn);

  // 7. Coiled Warm Twinkling Micro-Fairy Light Garland wrapping gracefully around branches
  const treeLightCount = 86;
  const wirePts: THREE.Vector3[] = [];
  for (let i = 0; i < treeLightCount; i++) {
    const f = i / (treeLightCount - 1);
    const angle = f * Math.PI * 16.5;
    const rad = 1.62 * (1 - f * 0.86) + 0.07;
    const pt = new THREE.Vector3(Math.cos(angle) * rad, 0.62 + f * 4.58, Math.sin(angle) * rad);
    wirePts.push(pt);
    const sp = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: i % 3 === 0 ? 0xfff0c4 : 0xffbd58,
          transparent: true,
          opacity: 0.76,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    sp.position.copy(pt);
    const sz = 0.2 + (i % 3) * 0.065;
    sp.scale.set(sz, sz, 1);
    treeGroup.add(sp);
    bokehItems.push({ sprite: sp, baseOpacity: 0.76, phase: i * 1.13, speed: 1.2 + (i % 5) * 0.35 });
  }
  const garlandWireCurve = new THREE.CatmullRomCurve3(wirePts);
  treeGroup.add(
    new THREE.Mesh(
      track(new THREE.TubeGeometry(garlandWireCurve, 120, 0.009, 5, false)),
      track(new THREE.MeshStandardMaterial({ color: 0x3b3328, roughness: 0.75 }))
    )
  );

  // 8. Tree-base Plush Red Felt Stocking (with lace cuff & holly applique) & Folded Santa Hat
  const baseStocking = new THREE.Group();
  baseStocking.position.set(-0.56, 0.56, 0.62);
  baseStocking.rotation.set(0.08, 0.32, -0.05);
  const stShape = new THREE.Shape();
  stShape.moveTo(-0.14, 0.0);
  stShape.lineTo(0.14, 0.0);
  stShape.lineTo(0.16, -0.4);
  stShape.quadraticCurveTo(0.18, -0.52, 0.32, -0.56);
  stShape.quadraticCurveTo(0.45, -0.62, 0.42, -0.73);
  stShape.lineTo(0.05, -0.72);
  stShape.quadraticCurveTo(-0.16, -0.68, -0.15, -0.48);
  stShape.closePath();
  baseStocking.add(
    new THREE.Mesh(
      track(
        new THREE.ExtrudeGeometry(stShape, {
          depth: 0.1,
          bevelEnabled: true,
          bevelThickness: 0.035,
          bevelSize: 0.025,
          bevelSegments: 3,
        })
      ),
      feltRedMat
    )
  );
  const bCuff = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.14, 0.2)), laceCreamMat);
  bCuff.position.set(0.0, 0.02, 0.05);
  baseStocking.add(bCuff);
  const bHolly = new THREE.Mesh(track(new THREE.SphereGeometry(0.075, 8, 8)), hollyLeafMat);
  bHolly.position.set(0.08, -0.45, 0.13);
  bHolly.scale.set(1.4, 0.8, 0.4);
  baseStocking.add(bHolly);
  const bCandle = new THREE.Mesh(track(new THREE.BoxGeometry(0.045, 0.22, 0.045)), laceCreamMat);
  bCandle.position.set(0.08, -0.34, 0.13);
  baseStocking.add(bCandle);
  treeGroup.add(baseStocking);

  // Draped crimson velvet Santa hat with fluffy white trim & pom-pom at tree base
  const santaHatBase = new THREE.Group();
  santaHatBase.position.set(0.18, 0.14, 0.72);
  santaHatBase.rotation.set(0.12, -0.28, -0.18);
  const shCone = new THREE.Mesh(track(new THREE.ConeGeometry(0.38, 0.72, 16)), feltRedMat);
  shCone.rotation.z = -1.12;
  shCone.position.set(0.16, 0.18, 0);
  santaHatBase.add(shCone);
  const shCuff = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.14, 0.42)), laceCreamMat);
  shCuff.position.set(-0.08, 0.0, 0.06);
  santaHatBase.add(shCuff);
  const shPom = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 10, 10)), laceCreamMat);
  shPom.position.set(-0.36, 0.06, 0.18);
  santaHatBase.add(shPom);
  treeGroup.add(santaHatBase);

  // Wrapped festive Christmas gifts resting directly on the floor beside the stocking & Santa hat
  const giftCreamMat = track(new THREE.MeshStandardMaterial({ color: 0xe8dfd0, roughness: 0.72 }));
  const giftGreenMat = track(new THREE.MeshStandardMaterial({ color: 0x1e4d32, roughness: 0.72 }));
  const giftRedMat = track(new THREE.MeshStandardMaterial({ color: 0x9b2426, roughness: 0.68 }));
  const addTreeGift = (gx: number, gz: number, w: number, h: number, d: number, rotY: number, bm: THREE.Material, rm: THREE.Material) => {
    const gg = new THREE.Group();
    gg.position.set(gx, h * 0.5 + 0.02, gz);
    gg.rotation.y = rotY;
    gg.add(new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), bm));
    gg.add(new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.06)), rm));
    gg.add(new THREE.Mesh(track(new THREE.BoxGeometry(0.06, h + 0.02, d + 0.02)), rm));
    treeGroup.add(gg);
  };
  addTreeGift(0.95, 0.75, 0.58, 0.4, 0.5, -0.28, giftRedMat, baubleGoldMat);
  addTreeGift(-0.98, 0.88, 0.52, 0.36, 0.46, -0.15, giftGreenMat, baubleGoldMat);
  addTreeGift(1.08, 0.18, 0.44, 0.32, 0.42, 0.42, giftCreamMat, giftGreenMat);

  root.add(treeGroup);

  // --- 7. Cozy Scandinavian Sofa against the Back Window Wall (grounded on FLOOR_Y = -2.25!) ---
  const sofaGroup = new THREE.Group();
  sofaGroup.name = 'NordicWindowSofaBench';
  sofaGroup.position.set(2.55, FLOOR_Y + 0.03, -5.25);
  sofaGroup.scale.setScalar(1.24);

  const sofaBaseWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x4b3322, roughness: 0.62 }));
  const boucleCreamMat = track(new THREE.MeshStandardMaterial({ color: 0xd9cfc0, roughness: 0.94 }));
  const boucleWarmMat = track(new THREE.MeshStandardMaterial({ color: 0xcec1ae, roughness: 0.95 }));
  const pillowRedMat = track(new THREE.MeshStandardMaterial({ color: 0x8f2424, roughness: 0.9 }));
  const pillowPineMat = track(new THREE.MeshStandardMaterial({ color: 0x204230, roughness: 0.9 }));
  const pillowOatMat = track(new THREE.MeshStandardMaterial({ color: 0xe6dac7, roughness: 0.92 }));

  const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(5.1, 0.2, 1.32)), sofaBaseWoodMat);
  plinth.position.y = 0.28;
  sofaGroup.add(plinth);
  for (const lx of [-2.3, 0, 2.3]) {
    for (const lz of [-0.46, 0.46]) {
      const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.035, 0.26, 8)), sofaBaseWoodMat);
      leg.position.set(lx, 0.11, lz);
      sofaGroup.add(leg);
    }
  }

  for (let c = -1; c <= 1; c++) {
    const seat = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.62, 0.28, 1.2)),
      c === 0 ? boucleCreamMat : boucleWarmMat
    );
    seat.position.set(c * 1.66, 0.5, 0.04);
    sofaGroup.add(seat);

    const backCush = new THREE.Mesh(track(new THREE.BoxGeometry(1.58, 0.88, 0.3)), boucleCreamMat);
    backCush.position.set(c * 1.66, 1.0, -0.5);
    backCush.rotation.x = -0.14;
    sofaGroup.add(backCush);
  }

  for (const ax of [-2.6, 2.6]) {
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.68, 1.28)), sofaBaseWoodMat);
    arm.position.set(ax, 0.62, 0.04);
    sofaGroup.add(arm);
  }

  const addPillow = (px: number, py: number, pz: number, rz: number, ry: number, mat: THREE.Material) => {
    const pil = new THREE.Mesh(track(new THREE.BoxGeometry(0.58, 0.52, 0.17)), mat);
    pil.position.set(px, py, pz);
    pil.rotation.set(-0.22, ry, rz);
    sofaGroup.add(pil);
  };
  addPillow(-1.98, 0.88, -0.26, 0.18, 0.26, pillowRedMat);
  addPillow(-1.42, 0.84, -0.22, -0.12, 0.14, pillowOatMat);
  addPillow(1.38, 0.86, -0.24, 0.15, -0.18, pillowPineMat);
  addPillow(1.98, 0.88, -0.24, -0.16, -0.28, pillowRedMat);

  const blanketTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.1, 1.24)), pillowRedMat);
  blanketTop.position.set(0.45, 0.67, 0.06);
  sofaGroup.add(blanketTop);
  const blanketHang = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.5, 0.1)), pillowRedMat);
  blanketHang.position.set(0.45, 0.42, 0.64);
  sofaGroup.add(blanketHang);

  root.add(sofaGroup);

  // --- 8. Hanging Swedish 7-Pointed Origami Adventsstjärna Glowing Paper Window Stars ---
  const buildAdventsstjarna = (x: number, y: number, z: number, scale: number, phase: number) => {
    const sg = new THREE.Group();
    sg.position.set(x, y, z);

    const innerR = 0.36 * scale;
    const cordTopY = FLOOR_Y + WALL_H - 1.2;
    const cordStartLocalY = innerR * 0.92;
    const cordLen = Math.max(0.5, cordTopY - (y + cordStartLocalY));
    const cord = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.013, 0.013, cordLen, 6)),
      track(new THREE.MeshBasicMaterial({ color: 0x161618 }))
    );
    cord.position.y = cordStartLocalY + cordLen * 0.5;
    sg.add(cord);

    const st = new THREE.Mesh(
      track(createOrigamiStarGeometry(0.94 * scale, innerR, 7, 0.22 * scale)),
      track(
        new THREE.MeshStandardMaterial({
          map: warmStarTex.map,
          emissiveMap: warmStarTex.emissiveMap,
          emissive: new THREE.Color(0xffc96d),
          emissiveIntensity: 1.08,
          roughness: 0.72,
          metalness: 0.02,
        })
      )
    );
    sg.add(st);

    const gs = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: 0xffd07c,
          transparent: true,
          opacity: 0.64,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    gs.scale.set(2.45 * scale, 2.45 * scale, 1);
    gs.position.z = -0.05;
    sg.add(gs);
    bokehItems.push({ sprite: gs, baseOpacity: 0.64, phase, speed: 0.9 });

    root.add(sg);
  };
  buildAdventsstjarna(1.65, 3.85, WALL_Z + 0.26, 0.92, 1.2);
  buildAdventsstjarna(4.15, 3.15, WALL_Z + 0.28, 1.22, 2.9);

  // --- 9. Outdoor Snowbank, Twilight Pine Forest & Bokeh Lights (well outside WALL_Z = -6.8!) ---
  const snowBank = new THREE.Mesh(
    track(new THREE.SphereGeometry(12.5, 32, 16)).scale(1.6, 0.24, 0.65),
    track(new THREE.MeshStandardMaterial({ color: 0xc2d4ec, roughness: 0.92 }))
  );
  snowBank.position.set(1.2, -2.5, -13.2);
  root.add(snowBank);

  const pineMat = track(new THREE.MeshStandardMaterial({ color: 0x0f202c, roughness: 0.9 }));
  const pineCapMat = track(new THREE.MeshStandardMaterial({ color: 0x8ea6c4, roughness: 0.92 }));
  for (const tc of [
    { x: 0.4, z: -13.2, h: 6.8, r: 2.0 },
    { x: 3.4, z: -12.0, h: 7.4, r: 2.1 },
    { x: 6.2, z: -10.8, h: 6.2, r: 1.85 },
  ]) {
    const tg = new THREE.Group();
    tg.position.set(tc.x, -1.5, tc.z);
    for (let tier = 0; tier < 4; tier++) {
      const f = tier / 3;
      const cone = new THREE.Mesh(track(new THREE.ConeGeometry(tc.r * (1 - f * 0.56), tc.h * 0.4, 9)), pineMat);
      cone.position.y = 0.8 + tier * (tc.h * 0.21);
      tg.add(cone);
      const cap = new THREE.Mesh(track(new THREE.ConeGeometry(tc.r * (1 - f * 0.58) * 0.88, tc.h * 0.14, 9)), pineCapMat);
      cap.position.y = 0.8 + tier * (tc.h * 0.21) + tc.h * 0.14;
      tg.add(cap);
    }
    root.add(tg);
  }

  const bokehPalette = [0xffcf78, 0xffb34e, 0xffe4ad, 0xff9b44, 0xd8e8ff];
  const bokehPositions: [number, number, number, number, number][] = [
    [-0.2, 4.4, -8.8, 1.45, 0],
    [1.4, 3.6, -9.6, 1.68, 1],
    [2.8, 4.5, -8.6, 1.25, 2],
    [4.1, 3.8, -9.2, 1.55, 1],
    [5.3, 4.6, -8.4, 1.18, 0],
    [0.2, 1.6, -10.2, 1.62, 0],
    [2.0, 1.8, -10.6, 1.72, 2],
    [3.8, 1.2, -9.8, 1.82, 3],
    [5.0, 2.0, -9.5, 1.42, 1],
    [2.8, 2.8, -10.2, 1.38, 4],
  ];
  bokehPositions.forEach(([x, y, z, scale, cIdx], i) => {
    const mat = track(
      new THREE.SpriteMaterial({
        map: textures.bokehSprite,
        color: bokehPalette[cIdx],
        transparent: true,
        opacity: 0.44 + (i % 3) * 0.12,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.set(scale, scale, 1);
    root.add(sp);
    bokehItems.push({ sprite: sp, baseOpacity: mat.opacity, phase: i * 1.47, speed: 0.8 + (i % 4) * 0.25 });
  });

  // --- 10. Interactive Swedish Wooden Matchbox (on Dining Table left-front) ---
  const boxGroup = new THREE.Group();
  boxGroup.name = 'SwedishMatchbox';
  boxGroup.position.set(-2.52, 0.0, 1.18);
  boxGroup.rotation.y = 0.42;

  const boxShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.45, 0.96)).rotateX(-Math.PI / 2),
    cakeShadowMat
  );
  boxShadow.position.set(0.04, 0.004, 0);
  boxGroup.add(boxShadow);

  const sleeveWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.78 }));
  const strikerMat = track(new THREE.MeshStandardMaterial({ color: 0x4b2421, roughness: 0.96 }));
  const labelMat = track(new THREE.MeshStandardMaterial({ map: textures.matchboxLabel, roughness: 0.68 }));
  const matchWoodMat = track(new THREE.MeshStandardMaterial({ color: 0xd9b88c, roughness: 0.8 }));
  const matchHeadMat = track(new THREE.MeshStandardMaterial({ color: 0xa12622, roughness: 0.62 }));

  const sleeve = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.2, 0.56)), [
    sleeveWoodMat,
    sleeveWoodMat,
    labelMat,
    sleeveWoodMat,
    strikerMat,
    strikerMat,
  ]);
  sleeve.position.y = 0.1;
  sleeve.castShadow = true;
  sleeve.receiveShadow = true;
  boxGroup.add(sleeve);

  const tray = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 0.155, 0.49)), sleeveWoodMat);
  tray.position.set(0.28, 0.088, 0);
  tray.castShadow = true;
  boxGroup.add(tray);

  const spareStickGeo = track(new THREE.BoxGeometry(0.46, 0.028, 0.028));
  const spareHeadGeo = track(new THREE.SphereGeometry(0.026, 8, 6)).scale(1.25, 0.9, 0.9);
  for (let m = 0; m < 6; m++) {
    const mz = -0.17 + m * 0.068;
    const stick = new THREE.Mesh(spareStickGeo, matchWoodMat);
    stick.position.set(0.42 + (m % 2) * 0.02, 0.175, mz);
    boxGroup.add(stick);
    const head = new THREE.Mesh(spareHeadGeo, matchHeadMat);
    head.position.set(0.66 + (m % 2) * 0.02, 0.176, mz);
    boxGroup.add(head);
  }

  const matchboxHitMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.5, 0.55, 1.0)),
    track(new THREE.MeshBasicMaterial({ visible: false }))
  );
  matchboxHitMesh.position.set(0.18, 0.25, 0);
  boxGroup.add(matchboxHitMesh);
  root.add(boxGroup);

  // --- 11. Full Nordic Christmas Dinner Tablescape (matches reference photo!) ---
  const tablescape = new THREE.Group();
  tablescape.name = 'ChristmasDinnerTablescape';

  // Shared materials
  const pineGarlandDark = track(new THREE.MeshStandardMaterial({ color: 0x1a3e28, roughness: 0.78 }));
  const pineGarlandLight = track(new THREE.MeshStandardMaterial({ color: 0x2c5c3b, roughness: 0.74 }));
  const berryRedMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0xb61e20, roughness: 0.18, clearcoat: 0.92 })
  );
  const pomMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0x9c201e, roughness: 0.32, clearcoat: 0.45 })
  );
  const clementineMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd96b27, roughness: 0.44 })
  );
  const pearMat = track(new THREE.MeshStandardMaterial({ color: 0x9d7a4c, roughness: 0.62 }));
  const plumMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0x4b1c2d, roughness: 0.28, clearcoat: 0.55 })
  );
  const walnutMat = track(new THREE.MeshStandardMaterial({ color: 0x4e3220, roughness: 0.58 }));
  const taperWaxMat = track(new THREE.MeshStandardMaterial({ color: 0xf7f1e3, roughness: 0.52 }));
  const treeCandleMat = track(new THREE.MeshStandardMaterial({ color: 0x3b5934, roughness: 0.68 }));
  const flameDotMat = track(new THREE.MeshBasicMaterial({ color: 0xffe49e }));
  const plateWhiteMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0xf8f3e9, roughness: 0.16, clearcoat: 0.85 })
  );
  const plateReindeerMat = track(
    new THREE.MeshPhysicalMaterial({
      map: textures.nordicPlatePattern,
      roughness: 0.18,
      clearcoat: 0.82,
    })
  );
  const napkinMat = track(new THREE.MeshStandardMaterial({ color: 0xdfd5c5, roughness: 0.94 }));
  const silverMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd2d5da, metalness: 0.92, roughness: 0.2 })
  );
  const rubyGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xa81214,
      transparent: true,
      opacity: 0.78,
      roughness: 0.08,
      metalness: 0.08,
      clearcoat: 1.0,
    })
  );
  const clearGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf2f6fa,
      transparent: true,
      opacity: 0.34,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
    })
  );
  const wineLiquidMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x4e0812,
      roughness: 0.12,
      clearcoat: 0.95,
    })
  );

  // 11a. Sweeping Evergreen Garland with crimson berries hugging behind & flanking the cake stand
  const garlandCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.42, 0.045, 0.18),
    new THREE.Vector3(-2.55, 0.055, -0.35),
    new THREE.Vector3(-1.75, 0.05, -1.18),
    new THREE.Vector3(0.0, 0.055, -1.42),
    new THREE.Vector3(1.78, 0.05, -1.16),
    new THREE.Vector3(2.58, 0.055, -0.25),
    new THREE.Vector3(3.45, 0.045, 0.48),
  ]);
  tablescape.add(
    new THREE.Mesh(track(new THREE.TubeGeometry(garlandCurve, 44, 0.036, 6, false)), walnutMat)
  );

  const sprigGeo = track(new THREE.ConeGeometry(0.035, 0.38, 4));
  const berryClusterGeo = track(new THREE.SphereGeometry(0.032, 8, 6));
  const sprigCount = 72;
  const darkSprigs = new THREE.InstancedMesh(sprigGeo, pineGarlandDark, sprigCount * 2);
  const lightSprigs = new THREE.InstancedMesh(sprigGeo, pineGarlandLight, sprigCount);
  const berryInst = new THREE.InstancedMesh(berryClusterGeo, berryRedMat, 56);
  const dummy = new THREE.Object3D();
  let dIdx = 0;
  let lIdx = 0;
  let bIdx = 0;

  for (let i = 0; i < sprigCount; i++) {
    const t = i / (sprigCount - 1);
    const pt = garlandCurve.getPoint(t);
    const tan = garlandCurve.getTangent(t);
    const yaw = Math.atan2(tan.x, tan.z);

    for (const side of [-1, 1]) {
      const fan = 0.72 + Math.sin(i * 2.1 + side) * 0.28;
      dummy.position.set(
        pt.x + side * Math.cos(yaw) * (0.11 + (i % 3) * 0.035),
        0.045 + (i % 2) * 0.025,
        pt.z - side * Math.sin(yaw) * (0.11 + (i % 3) * 0.035)
      );
      dummy.rotation.set(side * 1.28, yaw + side * 0.35 * fan, (i % 2 ? 1 : -1) * 0.22);
      dummy.scale.set(1.0, 0.85 + (i % 3) * 0.16, 1.0);
      dummy.updateMatrix();
      darkSprigs.setMatrixAt(dIdx++, dummy.matrix);
    }

    dummy.position.set(pt.x + Math.sin(i * 1.9) * 0.12, 0.075, pt.z + Math.cos(i * 1.7) * 0.1);
    dummy.rotation.set(1.22, yaw + Math.sin(i * 3.1) * 0.85, 0.18);
    dummy.scale.set(0.85, 0.78 + (i % 2) * 0.22, 0.85);
    dummy.updateMatrix();
    lightSprigs.setMatrixAt(lIdx++, dummy.matrix);

    if (i % 4 === 1 && bIdx + 4 <= 56) {
      for (let k = 0; k < 4; k++) {
        dummy.position.set(
          pt.x + Math.cos(k * 1.57 + i) * 0.09,
          0.095 + (k % 2) * 0.03,
          pt.z + Math.sin(k * 1.57 + i) * 0.09
        );
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.82 + (k % 3) * 0.2);
        dummy.updateMatrix();
        berryInst.setMatrixAt(bIdx++, dummy.matrix);
      }
    }
  }
  darkSprigs.instanceMatrix.needsUpdate = true;
  lightSprigs.instanceMatrix.needsUpdate = true;
  berryInst.instanceMatrix.needsUpdate = true;
  darkSprigs.computeBoundingSphere();
  lightSprigs.computeBoundingSphere();
  berryInst.computeBoundingSphere();
  tablescape.add(darkSprigs, lightSprigs, berryInst);

  // 11b. Whole Festive Winter Fruits nestled naturally inside the evergreen garland
  const addPomegranate = (x: number, z: number, sc = 1.0) => {
    const pg = new THREE.Group();
    pg.position.set(x, 0.135 * sc, z);
    const body = new THREE.Mesh(track(new THREE.SphereGeometry(0.14 * sc, 16, 12)), pomMat);
    body.scale.set(1.06, 0.94, 1.04);
    body.castShadow = true;
    pg.add(body);
    const crown = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032 * sc, 0.044 * sc, 0.06 * sc, 6)), pomMat);
    crown.position.set(0.02 * sc, 0.13 * sc, 0);
    crown.rotation.z = -0.25;
    pg.add(crown);
    tablescape.add(pg);
  };
  const addFruit = (x: number, z: number, r: number, mat: THREE.Material, sy = 0.88) => {
    const m = new THREE.Mesh(track(new THREE.SphereGeometry(r, 14, 10)), mat);
    m.position.set(x, r * sy + 0.01, z);
    m.scale.set(1.0, sy, 1.0);
    m.castShadow = true;
    tablescape.add(m);
  };

  // Left garland fruit cluster
  addPomegranate(-2.35, -0.58, 1.05);
  addFruit(-2.05, -0.92, 0.088, clementineMat, 0.86);
  addFruit(-2.62, -0.22, 0.078, plumMat, 0.92);
  addPomegranate(-1.42, -1.36, 0.92);

  // Right garland fruit cluster
  addPomegranate(2.38, -0.45, 1.12);
  addPomegranate(2.02, -0.95, 0.95);
  addFruit(2.74, -0.05, 0.098, clementineMat, 0.84);
  addFruit(2.58, -0.68, 0.085, pearMat, 1.24);
  addFruit(2.15, -0.55, 0.068, plumMat, 0.9);
  addFruit(2.88, 0.25, 0.074, plumMat, 0.9);

  // 11c. Wooden Taper Candle Holders & Sage-Green Pine Tree Candles with warm glowing flames
  const addTableTaper = (x: number, z: number, h: number, phase: number) => {
    const tg = new THREE.Group();
    tg.position.set(x, 0.01, z);
    const holder = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.062, 0.098, 0.26, 16)),
      walnutMat
    );
    holder.position.y = 0.13;
    holder.castShadow = true;
    tg.add(holder);

    const stick = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.036, h, 12)), taperWaxMat);
    stick.position.y = 0.26 + h * 0.5;
    stick.castShadow = true;
    tg.add(stick);

    const flame = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 8, 8)).scale(0.65, 1.7, 0.65), flameDotMat);
    flame.position.y = 0.26 + h + 0.055;
    tg.add(flame);

    const gs = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: 0xffba52,
          transparent: true,
          opacity: 0.58,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    gs.position.y = 0.26 + h + 0.075;
    gs.scale.set(0.55, 0.65, 1);
    tg.add(gs);
    bokehItems.push({ sprite: gs, baseOpacity: 0.58, phase, speed: 3.1 });
    tablescape.add(tg);
  };

  const addTreeCandle = (x: number, z: number, sc: number, phase: number) => {
    const tg = new THREE.Group();
    tg.position.set(x, 0.02, z);
    for (let t = 0; t < 4; t++) {
      const f = t / 3;
      const tier = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.115 * sc * (1 - f * 0.55), 0.15 * sc, 9)),
        treeCandleMat
      );
      tier.position.y = (0.08 + t * 0.095) * sc;
      tier.castShadow = true;
      tg.add(tier);
    }
    const flame = new THREE.Mesh(track(new THREE.SphereGeometry(0.026, 8, 8)).scale(0.65, 1.6, 0.65), flameDotMat);
    flame.position.y = 0.48 * sc;
    tg.add(flame);
    const gs = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: 0xffbe58,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    gs.position.y = 0.5 * sc;
    gs.scale.set(0.46, 0.52, 1);
    tg.add(gs);
    bokehItems.push({ sprite: gs, baseOpacity: 0.5, phase, speed: 3.6 });
    tablescape.add(tg);
  };

  addTableTaper(-2.82, -0.78, 0.86, 0.8);
  addTableTaper(2.85, -0.72, 0.92, 2.3);
  addTreeCandle(-1.95, -0.68, 1.0, 1.5);
  addTreeCandle(1.98, -0.64, 1.05, 4.1);

  // 11d. Festive Place Settings (Walnut charger, napkin, white dinner plate, red reindeer salad plate, cutlery, ruby glass & red wine goblet)
  const addPlaceSetting = (x: number, z: number, rotY: number) => {
    const ps = new THREE.Group();
    ps.position.set(x, 0.012, z);
    ps.rotation.y = rotY;

    // Warm walnut round wood charger
    const charger = new THREE.Mesh(track(new THREE.CylinderGeometry(0.56, 0.54, 0.032, 36)), walnutMat);
    charger.position.y = 0.016;
    charger.receiveShadow = true;
    ps.add(charger);

    // Folded oatmeal linen napkin peeking underneath plate
    const napkin = new THREE.Mesh(track(new THREE.BoxGeometry(0.58, 0.022, 0.72)), napkinMat);
    napkin.position.set(-0.24, 0.038, 0.06);
    napkin.rotation.y = 0.24;
    ps.add(napkin);

    // Cream ceramic dinner plate
    const dinnerPlate = new THREE.Mesh(track(new THREE.CylinderGeometry(0.46, 0.4, 0.04, 36)), plateWhiteMat);
    dinnerPlate.position.y = 0.055;
    dinnerPlate.receiveShadow = true;
    ps.add(dinnerPlate);

    // Red-and-cream Nordic folk reindeer salad plate
    const saladPlate = new THREE.Mesh(track(new THREE.CylinderGeometry(0.35, 0.31, 0.032, 36)), [
      plateWhiteMat,
      plateReindeerMat,
      plateWhiteMat,
    ]);
    saladPlate.position.y = 0.088;
    saladPlate.rotation.y = 0.35;
    saladPlate.receiveShadow = true;
    ps.add(saladPlate);

    // Silverware (fork on left, knife & spoon on right)
    const fork = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.012, 0.62)), silverMat);
    fork.position.set(-0.68, 0.02, 0.0);
    ps.add(fork);
    const knife = new THREE.Mesh(track(new THREE.BoxGeometry(0.028, 0.012, 0.66)), silverMat);
    knife.position.set(0.66, 0.02, 0.0);
    ps.add(knife);
    const spoon = new THREE.Mesh(track(new THREE.BoxGeometry(0.026, 0.012, 0.54)), silverMat);
    spoon.position.set(0.76, 0.02, 0.02);
    ps.add(spoon);

    // Translucent ruby-red glass tumbler
    const tumbler = new THREE.Mesh(track(new THREE.CylinderGeometry(0.115, 0.095, 0.24, 20)), rubyGlassMat);
    tumbler.position.set(0.5, 0.13, -0.5);
    ps.add(tumbler);

    // Stemmed clear wine glass half-filled with deep ruby glögg / wine
    const wineG = new THREE.Group();
    wineG.position.set(0.24, 0.01, -0.62);
    const foot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.12, 0.018, 20)), clearGlassMat);
    foot.position.y = 0.01;
    wineG.add(foot);
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.012, 0.014, 0.28, 10)), clearGlassMat);
    stem.position.y = 0.15;
    wineG.add(stem);
    const bowl = new THREE.Mesh(track(new THREE.SphereGeometry(0.145, 20, 14, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.72)), clearGlassMat);
    bowl.scale.set(1.0, 1.32, 1.0);
    bowl.position.y = 0.42;
    wineG.add(bowl);
    const wine = new THREE.Mesh(track(new THREE.CylinderGeometry(0.126, 0.068, 0.15, 20)), wineLiquidMat);
    wine.position.y = 0.36;
    wineG.add(wine);
    ps.add(wineG);

    tablescape.add(ps);
  };

  // Two gorgeous place settings framing the dining table clearly around the cake!
  addPlaceSetting(2.65, 1.05, -0.18);
  addPlaceSetting(-2.55, -1.08, Math.PI + 0.16);

  // Subtle standalone ruby glass tumbler peeking near right-front garland
  const frontRuby = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.092, 0.23, 20)), rubyGlassMat);
  frontRuby.position.set(1.78, 0.125, 1.42);
  tablescape.add(frontRuby);

  root.add(tablescape);

  // 11e. Crisp White Slipcovered Nordic Dining Chairs peeking behind left & right table edges
  const chairFabricMat = track(new THREE.MeshStandardMaterial({ color: 0xebe4d8, roughness: 0.92 }));
  const addSlipcoverChair = (cx: number, cz: number, rotY: number) => {
    const cg = new THREE.Group();
    cg.position.set(cx, FLOOR_Y, cz);
    cg.rotation.y = rotY;
    // Slipcovered base skirt resting flush on floor
    const skirt = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 1.65, 1.38)), chairFabricMat);
    skirt.position.y = 0.825;
    cg.add(skirt);
    // Tall angled Nordic dining chair backrest rising above tabletop
    const back = new THREE.Mesh(track(new THREE.BoxGeometry(1.38, 1.95, 0.28)), chairFabricMat);
    back.position.set(0, 2.52, -0.58);
    back.rotation.x = -0.1;
    cg.add(back);
    root.add(cg);
  };
  addSlipcoverChair(-2.55, -2.55, 0.14);
  addSlipcoverChair(2.55, -2.55, -0.14);

  // --- 12. Nordic Walnut-Framed TV & Slatted Oak Media Credenza (placed right next to the Fireplace!) ---
  const tvGroup = new THREE.Group();
  tvGroup.name = 'NordicLoopingTV';
  tvGroup.position.set(-1.82, FLOOR_Y + 0.045, -5.58);
  tvGroup.rotation.y = 0.44;

  const tvOakMat = track(new THREE.MeshStandardMaterial({ color: 0x5d3f2a, roughness: 0.64, metalness: 0.04 }));
  const tvWalnutMat = track(new THREE.MeshStandardMaterial({ color: 0x3f291c, roughness: 0.48, metalness: 0.06 }));
  const tvSlatDarkMat = track(new THREE.MeshStandardMaterial({ color: 0x2a1b12, roughness: 0.8 }));
  const tvBrassMat = track(new THREE.MeshStandardMaterial({ color: 0xc8a04d, metalness: 0.9, roughness: 0.24 }));
  const tvChassisMat = track(new THREE.MeshStandardMaterial({ color: 0x1a1c21, roughness: 0.54, metalness: 0.32 }));
  const tvInnerBezelMat = track(new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.68, metalness: 0.12 }));

  // Soft contact shadow grounded on the woven rug
  const tvShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.55, 1.12)).rotateX(-Math.PI / 2),
    cakeShadowMat
  );
  tvShadow.position.set(0, 0.008, 0);
  tvGroup.add(tvShadow);

  // Splayed tapered mid-century oak legs with brushed brass ferrule tips
  const credLegPositions: [number, number, number, number][] = [
    [-0.9, -0.2, 0.08, 0.06],
    [0.9, -0.2, -0.08, 0.06],
    [-0.9, 0.2, 0.08, -0.06],
    [0.9, 0.2, -0.08, -0.06],
  ];
  for (const [lx, lz, rz, rx] of credLegPositions) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0, lz);
    legPivot.rotation.set(rx, 0, rz);
    const legWood = new THREE.Mesh(track(new THREE.CylinderGeometry(0.056, 0.036, 0.92, 12)), tvOakMat);
    legWood.position.y = 0.6;
    legWood.castShadow = true;
    legPivot.add(legWood);
    const ferrule = new THREE.Mesh(track(new THREE.CylinderGeometry(0.038, 0.034, 0.16, 12)), tvBrassMat);
    ferrule.position.y = 0.08;
    legPivot.add(ferrule);
    tvGroup.add(legPivot);
  }

  // Oak credenza cabinet body (slatted front recess + beveled walnut top overhang)
  const credBody = new THREE.Mesh(track(new THREE.BoxGeometry(2.08, 2.22, 0.58)), tvOakMat);
  credBody.position.set(0, 2.16, 0);
  credBody.castShadow = true;
  credBody.receiveShadow = true;
  tvGroup.add(credBody);

  // Vertical Nordic slatted tambour panels across cabinet face
  const slatPanel = new THREE.Mesh(track(new THREE.BoxGeometry(1.92, 1.98, 0.04)), tvSlatDarkMat);
  slatPanel.position.set(0, 2.16, 0.28);
  tvGroup.add(slatPanel);
  const slatGeo = track(new THREE.BoxGeometry(0.048, 1.94, 0.03));
  const slatCount = 18;
  const slatInst = new THREE.InstancedMesh(slatGeo, tvWalnutMat, slatCount);
  const slatDummy = new THREE.Object3D();
  for (let i = 0; i < slatCount; i++) {
    const sx = -0.88 + (i / (slatCount - 1)) * 1.76;
    slatDummy.position.set(sx, 2.16, 0.305);
    slatDummy.rotation.set(0, 0, 0);
    slatDummy.scale.set(1, 1, 1);
    slatDummy.updateMatrix();
    slatInst.setMatrixAt(i, slatDummy.matrix);
  }
  slatInst.instanceMatrix.needsUpdate = true;
  slatInst.computeBoundingSphere();
  tvGroup.add(slatInst);

  // Twin brushed brass horizontal drawer pulls
  for (const px of [-0.32, 0.32]) {
    const pull = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.034, 0.052)), tvBrassMat);
    pull.position.set(px, 2.48, 0.325);
    tvGroup.add(pull);
  }

  // Overhanging top slab of the credenza
  const credTop = new THREE.Mesh(track(new THREE.BoxGeometry(2.18, 0.09, 0.64)), tvWalnutMat);
  credTop.position.set(0, 3.31, 0);
  credTop.castShadow = true;
  credTop.receiveShadow = true;
  tvGroup.add(credTop);

  // Brushed dark-iron TV stand base & neck
  const standBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.042, 0.3)), tvChassisMat);
  standBase.position.set(0, 3.375, 0.02);
  tvGroup.add(standBase);
  const standNeck = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.22, 0.09)), tvChassisMat);
  standNeck.position.set(0, 3.48, -0.02);
  tvGroup.add(standNeck);

  // Subtle styling props on the credenza top ledges
  const miniBook = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.055, 0.2)), giftCreamMat);
  miniBook.position.set(-0.84, 3.382, 0.18);
  miniBook.rotation.y = 0.22;
  tvGroup.add(miniBook);

  const miniVotive = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.044, 0.1, 12)), tvBrassMat);
  miniVotive.position.set(0.86, 3.405, 0.2);
  tvGroup.add(miniVotive);
  const miniVotiveFlame = new THREE.Mesh(track(new THREE.SphereGeometry(0.022, 8, 8)), votiveGlowMat);
  miniVotiveFlame.position.set(0.86, 3.475, 0.2);
  tvGroup.add(miniVotiveFlame);

  // 16:9 Gallery TV Chassis + Warm Walnut Frame + Looping Uploaded Video Texture
  const SCREEN_W = 1.92;
  const SCREEN_H = 1.08;
  const SCREEN_Y = 4.08;
  const BEZEL_T = 0.085;

  const tvChassis = new THREE.Mesh(
    track(new THREE.BoxGeometry(SCREEN_W + BEZEL_T * 2, SCREEN_H + BEZEL_T * 2, 0.095)),
    tvChassisMat
  );
  tvChassis.position.set(0, SCREEN_Y, -0.03);
  tvChassis.castShadow = true;
  tvGroup.add(tvChassis);

  // Inner matte dark screen liner separating wood frame from video
  const innerLiner = new THREE.Mesh(
    track(new THREE.BoxGeometry(SCREEN_W + 0.05, SCREEN_H + 0.05, 0.02)),
    tvInnerBezelMat
  );
  innerLiner.position.set(0, SCREEN_Y, 0.015);
  tvGroup.add(innerLiner);

  // Four miter-style walnut frame rails forming the Scandinavian "The Frame" bezel
  const topRail = new THREE.Mesh(
    track(new THREE.BoxGeometry(SCREEN_W + BEZEL_T * 2.1, BEZEL_T, 0.125)),
    tvWalnutMat
  );
  topRail.position.set(0, SCREEN_Y + SCREEN_H * 0.5 + BEZEL_T * 0.5, 0.01);
  tvGroup.add(topRail);
  const botRail = new THREE.Mesh(
    track(new THREE.BoxGeometry(SCREEN_W + BEZEL_T * 2.1, BEZEL_T, 0.125)),
    tvWalnutMat
  );
  botRail.position.set(0, SCREEN_Y - SCREEN_H * 0.5 - BEZEL_T * 0.5, 0.01);
  tvGroup.add(botRail);
  const sideRailGeo = track(new THREE.BoxGeometry(BEZEL_T, SCREEN_H + BEZEL_T * 0.2, 0.125));
  const leftRail = new THREE.Mesh(sideRailGeo, tvWalnutMat);
  leftRail.position.set(-SCREEN_W * 0.5 - BEZEL_T * 0.5, SCREEN_Y, 0.01);
  tvGroup.add(leftRail);
  const rightRail = new THREE.Mesh(sideRailGeo, tvWalnutMat);
  rightRail.position.set(SCREEN_W * 0.5 + BEZEL_T * 0.5, SCREEN_Y, 0.01);
  tvGroup.add(rightRail);

  // Tiny static warm power LED dot on bottom bezel chin
  const tvLed = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.014, 8, 8)),
    track(new THREE.MeshBasicMaterial({ color: 0xffd896 }))
  );
  tvLed.position.set(0, SCREEN_Y - SCREEN_H * 0.5 - BEZEL_T * 0.52, 0.078);
  tvGroup.add(tvLed);

  // Looping muted HTMLVideoElement -> Three.js VideoTexture
  let tvVideo: HTMLVideoElement | null = null;
  let tvTexture: THREE.VideoTexture | null = null;
  const ensureMediaPlaying = () => {
    if (tvVideo && tvVideo.paused) {
      tvVideo.play().catch(() => {});
    }
  };

  if (typeof document !== 'undefined') {
    const video = document.createElement('video');
    video.src = '/assets/aistudio/gemini_generated_video_391164d3.mp4';
    video.loop = true;
    video.muted = true;
    video.defaultMuted = true;
    video.autoplay = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.setAttribute('muted', '');
    video.play().catch(() => {});
    tvVideo = video;

    const vTex = new THREE.VideoTexture(video);
    vTex.colorSpace = THREE.SRGBColorSpace;
    vTex.minFilter = THREE.LinearFilter;
    vTex.magFilter = THREE.LinearFilter;
    vTex.generateMipmaps = false;
    vTex.anisotropy = Math.min(8, maxAniso);
    tvTexture = track(vTex);
  }

  const screenMat = track(
    new THREE.MeshBasicMaterial({
      map: tvTexture ?? undefined,
      color: tvTexture ? 0xf2f4f8 : 0x161b26,
      toneMapped: true,
    })
  );
  const screenMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H)), screenMat);
  screenMesh.position.set(0, SCREEN_Y, 0.032);
  tvGroup.add(screenMesh);

  // Subtle cool-winter ambient backlight glow behind the TV screen
  const tvGlowMat = track(
    new THREE.SpriteMaterial({
      map: textures.glowSprite,
      color: 0xaed0ff,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const tvGlow = new THREE.Sprite(tvGlowMat);
  tvGlow.position.set(0, SCREEN_Y, -0.14);
  tvGlow.scale.set(2.8, 1.85, 1);
  tvGroup.add(tvGlow);

  // Gentle local light spill from the glowing winter TV screen
  const tvScreenLight = new THREE.PointLight(0xb8d4ff, 0.45, 3.6, 1.8);
  tvScreenLight.position.set(0, SCREEN_Y, 0.55);
  tvGroup.add(tvScreenLight);

  root.add(tvGroup);

  // --- 13. Picasso-Inspired Cubist Oil Paintings in Gilded Museum Frames on Every Wall ---
  const galleryWalnutMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2f1d13, roughness: 0.48, metalness: 0.08 })
  );
  const galleryGoldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xcfa54b, metalness: 0.88, roughness: 0.24 })
  );
  const galleryBackingMat = track(
    new THREE.MeshBasicMaterial({ color: 0x0b0a09, transparent: true, opacity: 0.48 })
  );
  const galleryBrassLampMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd4ac56, metalness: 0.92, roughness: 0.22 })
  );
  const galleryBulbMat = track(new THREE.MeshBasicMaterial({ color: 0xffeec2 }));

  // Shared soft downward trapezoidal beam texture for switched-on museum picture lamps
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 256;
  beamCanvas.height = 256;
  const bCtx = beamCanvas.getContext('2d')!;
  const bGrad = bCtx.createLinearGradient(0, 0, 0, 256);
  bGrad.addColorStop(0.0, 'rgba(255, 240, 196, 0.92)');
  bGrad.addColorStop(0.18, 'rgba(255, 224, 150, 0.52)');
  bGrad.addColorStop(0.55, 'rgba(255, 204, 118, 0.18)');
  bGrad.addColorStop(1.0, 'rgba(255, 190, 96, 0.0)');
  bCtx.fillStyle = bGrad;
  bCtx.beginPath();
  bCtx.moveTo(86, 0);
  bCtx.lineTo(170, 0);
  bCtx.lineTo(256, 256);
  bCtx.lineTo(0, 256);
  bCtx.closePath();
  bCtx.fill();
  const beamTex = new THREE.CanvasTexture(beamCanvas);
  beamTex.colorSpace = THREE.SRGBColorSpace;
  track(beamTex);
  const galleryBeamMat = track(
    new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );

  const paintingLoader = new THREE.TextureLoader();

  const addPicassoPainting = (opts: {
    name: string;
    url: string;
    width: number;
    height: number;
    position: [number, number, number];
    rotationY: number;
    cropEdge?: boolean;
  }) => {
    const { name, url, width, height, position, rotationY, cropEdge = false } = opts;
    const pg = new THREE.Group();
    pg.name = name;
    pg.position.set(position[0], position[1], position[2]);
    pg.rotation.y = rotationY;

    const frameW = 0.135;
    const frameD = 0.095;
    const linerW = 0.042;
    const outerW = width + (frameW + linerW) * 2;
    const outerH = height + (frameW + linerW) * 2;

    // Soft ambient shadow cast onto the plaster wall behind the frame
    const wallShadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(outerW + 0.14, outerH + 0.14)),
      galleryBackingMat
    );
    wallShadow.position.set(0, -0.02, 0.008);
    pg.add(wallShadow);

    // Textured impasto oil canvas illuminated brightly by its overhead picture lamp
    const artTex = paintingLoader.load(url);
    artTex.colorSpace = THREE.SRGBColorSpace;
    artTex.anisotropy = Math.min(8, maxAniso);
    if (cropEdge) {
      artTex.repeat.set(0.88, 0.88);
      artTex.offset.set(0.06, 0.06);
    }
    track(artTex);

    const artMat = track(
      new THREE.MeshStandardMaterial({
        map: artTex,
        emissive: new THREE.Color(0xfff0d4),
        emissiveMap: artTex,
        emissiveIntensity: 0.56,
        roughness: 0.42,
        metalness: 0.04,
      })
    );
    const canvasMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(width, height)), artMat);
    canvasMesh.position.set(0, 0, 0.048);
    pg.add(canvasMesh);

    // Stepped antique gold inner liner molding
    const lTop = new THREE.Mesh(
      track(new THREE.BoxGeometry(width + linerW * 2, linerW, 0.068)),
      galleryGoldMat
    );
    lTop.position.set(0, height * 0.5 + linerW * 0.5, 0.042);
    pg.add(lTop);
    const lBot = new THREE.Mesh(
      track(new THREE.BoxGeometry(width + linerW * 2, linerW, 0.068)),
      galleryGoldMat
    );
    lBot.position.set(0, -height * 0.5 - linerW * 0.5, 0.042);
    pg.add(lBot);
    const lSideGeo = track(new THREE.BoxGeometry(linerW, height, 0.068));
    const lLeft = new THREE.Mesh(lSideGeo, galleryGoldMat);
    lLeft.position.set(-width * 0.5 - linerW * 0.5, 0, 0.042);
    pg.add(lLeft);
    const lRight = new THREE.Mesh(lSideGeo, galleryGoldMat);
    lRight.position.set(width * 0.5 + linerW * 0.5, 0, 0.042);
    pg.add(lRight);

    // Sculpted dark walnut outer museum frame rails
    const fTop = new THREE.Mesh(track(new THREE.BoxGeometry(outerW, frameW, frameD)), galleryWalnutMat);
    fTop.position.set(0, height * 0.5 + linerW + frameW * 0.5, frameD * 0.5);
    fTop.castShadow = true;
    pg.add(fTop);
    const fBot = new THREE.Mesh(track(new THREE.BoxGeometry(outerW, frameW, frameD)), galleryWalnutMat);
    fBot.position.set(0, -height * 0.5 - linerW - frameW * 0.5, frameD * 0.5);
    fBot.castShadow = true;
    pg.add(fBot);
    const fSideGeo = track(new THREE.BoxGeometry(frameW, height + linerW * 2, frameD));
    const fLeft = new THREE.Mesh(fSideGeo, galleryWalnutMat);
    fLeft.position.set(-width * 0.5 - linerW - frameW * 0.5, 0, frameD * 0.5);
    fLeft.castShadow = true;
    pg.add(fLeft);
    const fRight = new THREE.Mesh(fSideGeo, galleryWalnutMat);
    fRight.position.set(width * 0.5 + linerW + frameW * 0.5, 0, frameD * 0.5);
    fRight.castShadow = true;
    pg.add(fRight);

    // Switched-ON brushed-brass museum picture lamp mounted above the frame
    const lampY = outerH * 0.5 + 0.14;
    const lampRosette = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.065, 0.072, 0.032, 14)).rotateX(Math.PI / 2),
      galleryBrassLampMat
    );
    lampRosette.position.set(0, lampY, 0.016);
    pg.add(lampRosette);
    const lampArm = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.028, 0.028, 0.28)),
      galleryBrassLampMat
    );
    lampArm.position.set(0, lampY + 0.02, 0.15);
    pg.add(lampArm);
    const lampBarLen = Math.min(width * 0.58, 0.96);
    const lampShade = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.038, 0.038, lampBarLen, 12)).rotateZ(Math.PI / 2),
      galleryBrassLampMat
    );
    lampShade.position.set(0, lampY + 0.02, 0.28);
    pg.add(lampShade);
    const lampGlowStrip = new THREE.Mesh(
      track(new THREE.BoxGeometry(lampBarLen * 0.92, 0.028, 0.044)),
      galleryBulbMat
    );
    lampGlowStrip.position.set(0, lampY - 0.016, 0.275);
    pg.add(lampGlowStrip);

    // Glowing halo around the lit brass bulb bar
    const barGlow = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: 0xffe8a8,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    barGlow.position.set(0, lampY - 0.02, 0.28);
    barGlow.scale.set(lampBarLen * 1.45, 0.55, 1);
    pg.add(barGlow);

    // Visible downward gallery light cone angled from the lamp bar across the frame & painting
    const beamH = height * 0.78 + 0.22;
    const beamPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(width * 1.24, beamH)),
      galleryBeamMat
    );
    beamPlane.position.set(0, lampY - 0.04 - beamH * 0.49, 0.19);
    beamPlane.rotation.x = -0.1;
    pg.add(beamPlane);

    // Warm light pool wash grazing the upper oil painting surface
    const wash = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: 0xffe09c,
          transparent: true,
          opacity: 0.46,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    wash.position.set(0, height * 0.3, 0.11);
    wash.scale.set(width * 1.18, height * 0.92, 1);
    pg.add(wash);

    root.add(pg);
  };

  // Back Left Wall (beside the stone fireplace, facing +Z)
  addPicassoPainting({
    name: 'LeftBackWallVanGogh',
    url: '/assets/aistudio/314b096caa34637d4d80515209e9ba5a_d0dff638.jpg',
    width: 1.56,
    height: 2.21,
    position: [-7.22, 2.9, -6.56],
    rotationY: 0,
  });

  // Back Right Wall (beside the panoramic window & behind Christmas tree, facing +Z)
  addPicassoPainting({
    name: 'RightBackWallSantaMug',
    url: '/assets/aistudio/cf54f97adfb3d4864f9bb81b81a2da31_ad32a16e.jpg',
    width: 1.56,
    height: 2.34,
    position: [7.12, 2.85, -6.56],
    rotationY: 0,
  });

  // Left Side Wall (4 evenly spaced framed paintings clear of the fireplace)
  addPicassoPainting({
    name: 'LeftSideWallSantaCloset',
    url: '/assets/aistudio/610020e1b4385df47648d60d4913b41b_21652c3d.jpg',
    width: 1.56,
    height: 2.21,
    position: [-8.36, 2.75, -2.45],
    rotationY: Math.PI / 2,
  });
  addPicassoPainting({
    name: 'LeftSideWallKermit',
    url: '/assets/aistudio/a72bd6849d8ffa95ecf67f374eec5aec_63b5a08c.jpg',
    width: 1.88,
    height: 1.83,
    position: [-8.36, 2.75, -0.02],
    rotationY: Math.PI / 2,
  });
  addPicassoPainting({
    name: 'LeftSideWallNutcracker',
    url: '/assets/aistudio/608b3a9a60c2be9d04d2274edd05aad6_d832a6cb.jpg',
    width: 1.52,
    height: 2.19,
    position: [-8.36, 2.75, 2.38],
    rotationY: Math.PI / 2,
  });

  // Right Side Wall (3 evenly spaced framed paintings clear of the Christmas tree)
  addPicassoPainting({
    name: 'RightSideWallSantaBeach',
    url: '/assets/aistudio/a761b58bd8d26593750681aeae31a707_b6b26b51.jpg',
    width: 1.6,
    height: 2.19,
    position: [8.36, 2.75, -2.45],
    rotationY: -Math.PI / 2,
  });
  addPicassoPainting({
    name: 'RightSideWallGingerbread',
    url: '/assets/aistudio/dcbe15cef9ce53d7cc0b8326d01bc8a5_86adb2fd.jpg',
    width: 1.7,
    height: 2.12,
    position: [8.36, 2.75, -0.02],
    rotationY: -Math.PI / 2,
  });
  addPicassoPainting({
    name: 'RightSideWallSantaToilet',
    url: '/assets/aistudio/f2846349b2a646ae80fb966e9ae48983_8c1cdfc7.jpg',
    width: 1.54,
    height: 2.2,
    position: [8.36, 2.75, 2.38],
    rotationY: -Math.PI / 2,
  });

  // --- 14. Flying Santa Claus Sleigh & Reindeer Fleet Outside the Panoramic Window (every 30s, right -> left!) ---
  const skyFleet = new THREE.Group();
  skyFleet.name = 'NordicSantaSkyFleet';
  skyFleet.visible = false;
  skyFleet.scale.setScalar(0.72);

  // Subtle rim-lit twilight materials with fog disabled so the fleet reads crisply against the starry sky
  const fleetFurMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9c623d,
      emissive: new THREE.Color(0x52311b),
      emissiveIntensity: 0.65,
      roughness: 0.82,
      fog: false,
    })
  );
  const fleetBellyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdab48d,
      emissive: new THREE.Color(0x6e5438),
      emissiveIntensity: 0.45,
      roughness: 0.84,
      fog: false,
    })
  );
  const fleetAntlerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xecd9b8,
      emissive: new THREE.Color(0x6e5b3e),
      emissiveIntensity: 0.45,
      roughness: 0.78,
      fog: false,
    })
  );
  const fleetRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc91e28,
      emissive: new THREE.Color(0x6c0f16),
      emissiveIntensity: 0.62,
      roughness: 0.36,
      metalness: 0.14,
      fog: false,
    })
  );
  const fleetGoldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6be5c,
      emissive: new THREE.Color(0x9b7220),
      emissiveIntensity: 0.58,
      metalness: 0.86,
      roughness: 0.24,
      fog: false,
    })
  );
  const fleetWhiteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf7f2ea,
      emissive: new THREE.Color(0x8a8275),
      emissiveIntensity: 0.55,
      roughness: 0.9,
      fog: false,
    })
  );
  const fleetSkinMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf2c8ad,
      emissive: new THREE.Color(0x5d3f2f),
      emissiveIntensity: 0.4,
      roughness: 0.65,
      fog: false,
    })
  );
  const fleetSackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8f6239,
      emissive: new THREE.Color(0x452b16),
      emissiveIntensity: 0.45,
      roughness: 0.92,
      fog: false,
    })
  );
  const rudolphNoseMat = track(
    new THREE.MeshBasicMaterial({ color: 0xff3b2f, fog: false })
  );
  const fleetHarnessMat = track(
    new THREE.MeshBasicMaterial({ color: 0xffd578, fog: false })
  );

  // Build 6 galloping reindeers in 3 pairs flying toward local -X
  interface FleetDeerAnim {
    group: THREE.Group;
    frontLegs: THREE.Group[];
    backLegs: THREE.Group[];
    baseY: number;
    phase: number;
  }
  const fleetDeers: FleetDeerAnim[] = [];

  const buildSkyReindeer = (x: number, y: number, z: number, isRudolph: boolean, phase: number) => {
    const dg = new THREE.Group();
    dg.position.set(x, y, z);

    // Sleek torso aligned along X axis (head points toward -X)
    const torso = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.18, 0.42, 6, 12)).rotateZ(Math.PI / 2),
      fleetFurMat
    );
    dg.add(torso);

    const chest = new THREE.Mesh(track(new THREE.SphereGeometry(0.19, 10, 8)), fleetBellyMat);
    chest.position.set(-0.22, -0.02, 0);
    chest.scale.set(0.95, 0.88, 0.85);
    dg.add(chest);

    // Fluffy bobtail at rear (+X)
    const tail = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 8, 8)), fleetWhiteMat);
    tail.position.set(0.38, 0.08, 0);
    dg.add(tail);

    // Graceful arched neck & head
    const neck = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.088, 0.125, 0.34, 10)),
      fleetFurMat
    );
    neck.position.set(-0.29, 0.2, 0);
    neck.rotation.z = 0.46;
    dg.add(neck);

    const head = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.13, 12, 10)),
      fleetFurMat
    );
    head.position.set(-0.42, 0.36, 0);
    head.scale.set(1.22, 0.88, 0.88);
    dg.add(head);

    const snout = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.056, 0.08, 0.16, 8)).rotateZ(Math.PI / 2),
      fleetBellyMat
    );
    snout.position.set(-0.56, 0.33, 0);
    dg.add(snout);

    // Nose (Rudolph gets a glowing red beacon nose + additive crimson halo!)
    const nose = new THREE.Mesh(
      track(new THREE.SphereGeometry(isRudolph ? 0.058 : 0.036, 10, 8)),
      isRudolph ? rudolphNoseMat : fleetBellyMat
    );
    nose.position.set(-0.65, 0.34, 0);
    dg.add(nose);
    if (isRudolph) {
      const noseHalo = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: textures.glowSprite,
            color: 0xff4238,
            transparent: true,
            opacity: 0.95,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            fog: false,
          })
        )
      );
      noseHalo.position.set(-0.66, 0.34, 0);
      noseHalo.scale.set(0.75, 0.75, 1);
      dg.add(noseHalo);
    }

    // Sweeping branching ivory antlers & ears
    for (const sz of [-1, 1]) {
      const ear = new THREE.Mesh(track(new THREE.ConeGeometry(0.04, 0.12, 6)), fleetFurMat);
      ear.position.set(-0.34, 0.46, sz * 0.09);
      ear.rotation.set(sz * 0.55, 0, -0.4);
      dg.add(ear);

      const mainBeam = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.015, 0.022, 0.38, 6)),
        fleetAntlerMat
      );
      mainBeam.position.set(-0.34, 0.58, sz * 0.095);
      mainBeam.rotation.set(sz * 0.32, 0, -0.48);
      dg.add(mainBeam);

      for (const tineIdx of [0, 1]) {
        const tine = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.01, 0.014, 0.16, 5)),
          fleetAntlerMat
        );
        tine.position.set(-0.34 + tineIdx * 0.09, 0.62 + tineIdx * 0.06, sz * (0.14 + tineIdx * 0.03));
        tine.rotation.set(sz * 0.15, 0, 0.18 - tineIdx * 0.3);
        dg.add(tine);
      }
    }

    // Golden collar bell strap
    const collar = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.115, 0.02, 6, 14)).rotateY(Math.PI / 2),
      fleetGoldMat
    );
    collar.position.set(-0.26, 0.13, 0);
    collar.rotation.z = 0.46;
    dg.add(collar);

    // Animated galloping legs
    const legGeo = track(new THREE.CylinderGeometry(0.036, 0.024, 0.42, 7));
    const frontLegs: THREE.Group[] = [];
    const backLegs: THREE.Group[] = [];
    for (const sz of [-1, 1]) {
      const fPivot = new THREE.Group();
      fPivot.position.set(-0.2, -0.1, sz * 0.1);
      const fMesh = new THREE.Mesh(legGeo, fleetFurMat);
      fMesh.position.y = -0.18;
      fPivot.add(fMesh);
      dg.add(fPivot);
      frontLegs.push(fPivot);

      const bPivot = new THREE.Group();
      bPivot.position.set(0.24, -0.1, sz * 0.1);
      const bMesh = new THREE.Mesh(legGeo, fleetFurMat);
      bMesh.position.y = -0.18;
      bPivot.add(bMesh);
      dg.add(bPivot);
      backLegs.push(bPivot);
    }

    skyFleet.add(dg);
    fleetDeers.push({ group: dg, frontLegs, backLegs, baseY: y, phase });
  };

  // 3 pairs of reindeer pulling left toward -X
  const deerPairs: [number, number, number][] = [
    [-3.35, 0.18, 0.0], // lead pair (Rudolph on front side)
    [-2.05, 0.08, 1.3], // middle pair
    [-0.78, 0.0, 2.5],  // wheel pair nearest sleigh
  ];
  deerPairs.forEach(([px, py, ph], pIdx) => {
    buildSkyReindeer(px, py, 0.34, pIdx === 0, ph);
    buildSkyReindeer(px, py, -0.34, false, ph + 0.35);
  });

  // Taut golden reins stretching from lead reindeer collars back to sleigh bow
  for (const sz of [-1, 1]) {
    const reinPts = [
      new THREE.Vector3(-3.58, 0.28, sz * 0.34),
      new THREE.Vector3(-2.3, 0.18, sz * 0.34),
      new THREE.Vector3(-1.02, 0.1, sz * 0.34),
      new THREE.Vector3(0.32, 0.16, sz * 0.28),
    ];
    const reinMesh = new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(reinPts), 24, 0.016, 6, false)),
      fleetHarnessMat
    );
    skyFleet.add(reinMesh);
  }

  // Ornate Crimson & Gold Santa Sleigh
  const sleighGroup = new THREE.Group();
  sleighGroup.position.set(1.25, -0.02, 0);

  // Twin curved golden runners
  for (const sz of [-1, 1]) {
    const runnerPts = [
      new THREE.Vector3(-1.12, -0.04, sz * 0.42),
      new THREE.Vector3(-0.88, -0.36, sz * 0.42),
      new THREE.Vector3(0.86, -0.36, sz * 0.42),
      new THREE.Vector3(1.12, -0.18, sz * 0.42),
    ];
    const runner = new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(runnerPts), 28, 0.036, 8, false)),
      fleetGoldMat
    );
    sleighGroup.add(runner);
    for (const sx of [-0.55, 0.55]) {
      const strut = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 6)),
        fleetGoldMat
      );
      strut.position.set(sx, -0.24, sz * 0.42);
      sleighGroup.add(strut);
    }
  }

  // Sleigh body shell, curved high back, and gold trim rails
  const sledBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.28, 0.86)), fleetRedMat);
  sledBase.position.set(0.0, -0.04, 0);
  sleighGroup.add(sledBase);

  const sledFront = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.28, 0.28, 0.86, 12)).rotateX(Math.PI / 2),
    fleetRedMat
  );
  sledFront.position.set(-0.78, 0.16, 0);
  sleighGroup.add(sledFront);

  const sledBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.72, 0.88)), fleetRedMat);
  sledBack.position.set(0.82, 0.34, 0);
  sledBack.rotation.z = -0.22;
  sleighGroup.add(sledBack);

  const sledBackTrim = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.08, 0.94)), fleetGoldMat);
  sledBackTrim.position.set(0.9, 0.7, 0);
  sledBackTrim.rotation.z = -0.22;
  sleighGroup.add(sledBackTrim);

  for (const sz of [-1, 1]) {
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(1.68, 0.06, 0.06)), fleetGoldMat);
    rail.position.set(0.02, 0.24, sz * 0.43);
    sleighGroup.add(rail);
  }

  // Overflowing toy sack & mini wrapped presents in the back of the sleigh
  const sack = new THREE.Mesh(track(new THREE.SphereGeometry(0.42, 12, 10)), fleetSackMat);
  sack.position.set(0.46, 0.38, 0);
  sack.scale.set(0.95, 1.05, 0.92);
  sleighGroup.add(sack);
  const giftColors = [0x1f7a3e, 0xe8b948, 0x2d69b8, 0xd43840];
  giftColors.forEach((gc, idx) => {
    const gm = track(
      new THREE.MeshStandardMaterial({
        color: gc,
        emissive: new THREE.Color(gc),
        emissiveIntensity: 0.35,
        roughness: 0.5,
        fog: false,
      })
    );
    const gift = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.2, 0.22)), gm);
    gift.position.set(0.35 + (idx % 2) * 0.22, 0.68 + Math.floor(idx / 2) * 0.14, (idx % 2 === 0 ? 1 : -1) * 0.15);
    gift.rotation.set(idx * 0.2, idx * 0.5, -0.15);
    sleighGroup.add(gift);
  });

  // Santa Claus sitting proudly at the reins with an animated waving arm!
  const skySanta = new THREE.Group();
  skySanta.position.set(-0.22, 0.22, 0);
  const sBody = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.28, 0.52, 12)), fleetRedMat);
  sBody.position.y = 0.22;
  skySanta.add(sBody);
  const sTrim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.22, 0.055, 8, 16)).rotateX(Math.PI / 2),
    fleetWhiteMat
  );
  sTrim.position.y = 0.44;
  skySanta.add(sTrim);
  const sHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 12, 10)), fleetSkinMat);
  sHead.position.set(-0.02, 0.62, 0);
  skySanta.add(sHead);
  const sBeard = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 10, 8)), fleetWhiteMat);
  sBeard.position.set(-0.1, 0.52, 0);
  sBeard.scale.set(1.15, 0.9, 1.0);
  skySanta.add(sBeard);
  const sHatBrim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.175, 0.048, 8, 14)).rotateX(Math.PI / 2),
    fleetWhiteMat
  );
  sHatBrim.position.set(0, 0.72, 0);
  skySanta.add(sHatBrim);
  const sHatCone = new THREE.Mesh(track(new THREE.ConeGeometry(0.165, 0.36, 12)), fleetRedMat);
  sHatCone.position.set(0.08, 0.88, 0);
  sHatCone.rotation.z = -0.45;
  skySanta.add(sHatCone);
  const sPom = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 8, 8)), fleetWhiteMat);
  sPom.position.set(0.18, 1.02, 0);
  skySanta.add(sPom);

  // Waving front arm facing window viewer (+Z)
  const skySantaWaveArm = new THREE.Group();
  skySantaWaveArm.position.set(-0.04, 0.4, 0.22);
  const armCyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.068, 0.062, 0.32, 8)), fleetRedMat);
  armCyl.position.set(0, 0.14, 0.04);
  armCyl.rotation.z = -0.35;
  skySantaWaveArm.add(armCyl);
  const cuff = new THREE.Mesh(track(new THREE.SphereGeometry(0.072, 8, 8)), fleetWhiteMat);
  cuff.position.set(0.06, 0.28, 0.05);
  skySantaWaveArm.add(cuff);
  skySanta.add(skySantaWaveArm);
  sleighGroup.add(skySanta);

  // Warm glowing brass bow lantern lighting the night flight
  const lanternGlow = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: 0xffd97d,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    )
  );
  lanternGlow.position.set(-0.92, 0.36, 0.44);
  lanternGlow.scale.set(1.25, 1.25, 1);
  sleighGroup.add(lanternGlow);

  skyFleet.add(sleighGroup);

  // Shimmering golden stardust trail trailing gracefully behind the sleigh (+X)
  const stardustTrail: { sprite: THREE.Sprite; baseScale: number; phase: number; speed: number }[] = [];
  for (let i = 0; i < 24; i++) {
    const f = i / 23;
    const mat = track(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: i % 3 === 0 ? 0xfff5cf : 0xffcf70,
        transparent: true,
        opacity: 0.85 * (1 - f * 0.72),
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    const sp = new THREE.Sprite(mat);
    const sx = 2.15 + f * 3.8;
    const sy = -0.18 + Math.sin(i * 1.9) * (0.28 + f * 0.38);
    const sz = Math.cos(i * 2.3) * (0.24 + f * 0.28);
    const baseScale = (0.38 - f * 0.16) * (0.85 + (i % 3) * 0.22);
    sp.position.set(sx, sy, sz);
    sp.scale.set(baseScale, baseScale, 1);
    skyFleet.add(sp);
    stardustTrail.push({ sprite: sp, baseScale, phase: i * 0.72, speed: 3.6 + (i % 4) * 0.9 });
  }

  root.add(skyFleet);

  // Flight timing: occurs ONCE every 30 seconds (first pass begins at t = 2s so it's visible promptly!)
  const FLEET_PERIOD_SEC = 30.0;
  const FLEET_FLIGHT_SEC = 8.5;
  const FLEET_FIRST_OFFSET_SEC = 2.0;

  return {
    root,
    matchboxHitMesh,
    fireplaceCenterWorld,
    fireplaceFlames,
    ensureMediaPlaying,
    update(time: number) {
      const hFlicker = 0.88 + 0.12 * Math.sin(time * 9.8) + 0.08 * Math.sin(time * 16.3);
      emberMat.emissiveIntensity = 1.65 * hFlicker;
      hearthGlowMat.opacity = 0.65 * hFlicker;
      for (const b of bokehItems) {
        const mat = b.sprite.material as THREE.SpriteMaterial;
        mat.opacity = b.baseOpacity * (0.85 + 0.15 * Math.sin(time * b.speed + b.phase));
      }
      starBackHaloMat.opacity = 0.38 + 0.1 * Math.sin(time * 2.1);
      for (const g of starGlitterItems) {
        const tw = 0.5 + 0.5 * Math.sin(time * g.speed + g.phase);
        const glint = Math.pow(tw, 2.2);
        const mat = g.sprite.material as THREE.SpriteMaterial;
        mat.opacity = g.baseOpacity * (0.35 + 0.75 * glint);
        const sc = g.baseScale * (0.72 + 0.55 * glint);
        g.sprite.scale.set(sc, sc, 1);
      }
      for (const m of starGlitterMotes) {
        const tw = 0.5 + 0.5 * Math.sin(time * m.speed + m.phase);
        const sc = 0.35 + 0.95 * Math.pow(tw, 2.5);
        m.mesh.scale.setScalar(sc);
        m.mesh.rotation.z = time * 1.4 + m.phase;
        m.mesh.rotation.y = time * 0.9 + m.phase;
      }
      if (tvTexture && tvVideo && tvVideo.readyState >= tvVideo.HAVE_CURRENT_DATA) {
        tvTexture.needsUpdate = true;
      }

      // Animate Santa Claus & Reindeer sky fleet flying right -> left outside the window every 30s
      const cycleTime = ((time - FLEET_FIRST_OFFSET_SEC) % FLEET_PERIOD_SEC + FLEET_PERIOD_SEC) % FLEET_PERIOD_SEC;
      if (time >= FLEET_FIRST_OFFSET_SEC && cycleTime <= FLEET_FLIGHT_SEC) {
        const u = cycleTime / FLEET_FLIGHT_SEC;
        skyFleet.visible = true;
        // Glide smoothly from off-screen right (+10.8) across the panoramic window to off-screen left (-9.4)
        const fx = THREE.MathUtils.lerp(10.8, -9.4, u);
        const fy = 3.82 + Math.sin(u * Math.PI) * 0.52 + Math.sin(time * 2.2) * 0.08;
        skyFleet.position.set(fx, fy, -10.2);
        // Subtle pitch nose up while ascending, nose down gently while gliding past
        skyFleet.rotation.z = -Math.cos(u * Math.PI) * 0.08;

        for (const d of fleetDeers) {
          d.group.position.y = d.baseY + Math.sin(time * 6.5 + d.phase) * 0.09;
          const stride = Math.sin(time * 10.5 + d.phase);
          d.frontLegs[0].rotation.z = -0.35 + stride * 0.62;
          d.frontLegs[1].rotation.z = -0.35 + Math.sin(time * 10.5 + d.phase + 0.55) * 0.62;
          d.backLegs[0].rotation.z = 0.35 - stride * 0.58;
          d.backLegs[1].rotation.z = 0.35 - Math.sin(time * 10.5 + d.phase + 0.55) * 0.58;
        }
        skySantaWaveArm.rotation.z = -0.15 + Math.sin(time * 8.2) * 0.42;
        for (const st of stardustTrail) {
          const tw = 0.45 + 0.55 * Math.sin(time * st.speed + st.phase);
          const sc = st.baseScale * (0.7 + 0.65 * tw);
          st.sprite.scale.set(sc, sc, 1);
        }
      } else {
        skyFleet.visible = false;
      }
    },
    dispose() {
      if (tvVideo) {
        tvVideo.pause();
        tvVideo.removeAttribute('src');
        tvVideo.load();
        tvVideo = null;
      }
      for (const d of disposables) d.dispose();
    },
  };
}
