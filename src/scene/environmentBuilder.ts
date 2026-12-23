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
 * Builds an authentic multi-depth Nordic Christmas living & dining room:
 * - Living room floor sits realistically far below at y = -2.25 with oak planks & area rug
 * - Bounded oak dining table top sits at y = 0.0 on four solid legs & apron skirt
 * - Open walkable space separates the dining table from the background living room
 * - Towering floor-to-ceiling stacked-stone fireplace, snow-flocked Christmas tree,
 *   and cozy Scandinavian sofa bench ALL stand grounded on the living room floor (y = -2.25)
 * - Tall timber-framed panoramic window looks out to snowy twilight pines & bokeh lights
 */
export function buildChristmasEnvironment(textures: ProceduralTextureSet): EnvironmentAssembly {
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

  // Iconic Nordic white 5-point wall star mounted above mantel
  const wallStar = new THREE.Mesh(
    track(
      new THREE.ExtrudeGeometry(createStarShape(0.68, 0.26, 5), {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.025,
        bevelSegments: 2,
      })
    ),
    track(new THREE.MeshStandardMaterial({ color: 0xf4eee2, roughness: 0.72, metalness: 0.04 }))
  );
  wallStar.position.set(0, 3.85, 0.52);
  hearthGroup.add(wallStar);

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
  for (const vx of [-0.72, 0.62, 1.05, 1.38]) {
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

  // --- 6. Towering Snow-Flocked Scandinavian Christmas Tree (grounded on FLOOR_Y = -2.25!) ---
  const treeGroup = new THREE.Group();
  treeGroup.name = 'NordicChristmasTree';
  treeGroup.position.set(-2.35, FLOOR_Y, -5.55);
  treeGroup.scale.setScalar(1.36);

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

  // Glossy ornaments
  const baubleGeo = track(new THREE.SphereGeometry(0.085, 12, 10));
  for (let b = 0; b < 22; b++) {
    const f = b / 22;
    const ang = b * 2.39;
    const r = 1.48 * (1 - f * 0.8) + 0.05;
    const bm = new THREE.Mesh(baubleGeo, b % 2 === 0 ? baubleRedMat : baubleGoldMat);
    bm.position.set(Math.cos(ang) * r, 0.68 + f * 4.1, Math.sin(ang) * r);
    bm.scale.setScalar(0.85 + (b % 3) * 0.18);
    treeGroup.add(bm);
  }

  // Glowing golden Bethlehem star topper
  const treeTopStar = new THREE.Mesh(
    track(
      new THREE.ExtrudeGeometry(createStarShape(0.32, 0.125, 5), {
        depth: 0.05,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 2,
      })
    ),
    track(new THREE.MeshBasicMaterial({ color: 0xffe9aa }))
  );
  treeTopStar.position.set(0, 5.42, 0);
  treeGroup.add(treeTopStar);

  const topStarGlow = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: 0xffd166,
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );
  topStarGlow.position.set(0, 5.44, 0.08);
  topStarGlow.scale.set(1.48, 1.48, 1);
  treeGroup.add(topStarGlow);
  bokehItems.push({ sprite: topStarGlow, baseOpacity: 0.84, phase: 0.5, speed: 1.5 });

  // Spiral of warm twinkling fairy lights
  const treeLightCount = 68;
  for (let i = 0; i < treeLightCount; i++) {
    const f = i / treeLightCount;
    const angle = f * Math.PI * 14.2;
    const rad = 1.56 * (1 - f * 0.86) + 0.07;
    const sp = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: i % 3 === 0 ? 0xffebb8 : 0xffbd58,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    sp.position.set(Math.cos(angle) * rad, 0.56 + f * 4.6, Math.sin(angle) * rad);
    const sz = 0.24 + (i % 3) * 0.07;
    sp.scale.set(sz, sz, 1);
    treeGroup.add(sp);
    bokehItems.push({ sprite: sp, baseOpacity: 0.72, phase: i * 1.13, speed: 1.1 + (i % 5) * 0.32 });
  }

  // Wrapped festive Christmas gifts resting directly on the floor under the tree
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
  addTreeGift(0.88, 0.85, 0.64, 0.44, 0.54, -0.28, giftRedMat, baubleGoldMat);
  addTreeGift(0.28, 1.15, 0.52, 0.38, 0.48, 0.18, giftCreamMat, giftRedMat);
  addTreeGift(-0.62, 1.05, 0.58, 0.42, 0.5, -0.15, giftGreenMat, baubleGoldMat);
  addTreeGift(1.08, 0.25, 0.46, 0.34, 0.44, 0.42, giftCreamMat, giftGreenMat);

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

  // --- 8. Hanging Swedish Adventsstjärna Glowing Paper Window Stars ---
  const buildAdventsstjarna = (x: number, y: number, z: number, scale: number, phase: number) => {
    const sg = new THREE.Group();
    sg.position.set(x, y, z);

    const cordTopY = FLOOR_Y + WALL_H - 1.2;
    const cord = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.014, 0.014, Math.max(0.5, cordTopY - y), 6)),
      track(new THREE.MeshBasicMaterial({ color: 0x161618 }))
    );
    cord.position.y = (cordTopY - y) * 0.5;
    sg.add(cord);

    const st = new THREE.Mesh(
      track(
        new THREE.ExtrudeGeometry(createStarShape(0.72 * scale, 0.25 * scale, 5), {
          depth: 0.06,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.015,
          bevelSegments: 2,
        })
      ),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xfff0cc,
          emissive: new THREE.Color(0xffc864),
          emissiveIntensity: 0.95,
          roughness: 0.6,
        })
      )
    );
    st.position.z = -0.03;
    sg.add(st);

    const gs = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: 0xffd07c,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    gs.scale.set(1.95 * scale, 1.95 * scale, 1);
    sg.add(gs);
    bokehItems.push({ sprite: gs, baseOpacity: 0.62, phase, speed: 0.9 });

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

  return {
    root,
    matchboxHitMesh,
    fireplaceCenterWorld,
    fireplaceFlames,
    update(time: number) {
      const hFlicker = 0.88 + 0.12 * Math.sin(time * 9.8) + 0.08 * Math.sin(time * 16.3);
      emberMat.emissiveIntensity = 1.65 * hFlicker;
      hearthGlowMat.opacity = 0.65 * hFlicker;
      for (const b of bokehItems) {
        const mat = b.sprite.material as THREE.SpriteMaterial;
        mat.opacity = b.baseOpacity * (0.85 + 0.15 * Math.sin(time * b.speed + b.phase));
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
